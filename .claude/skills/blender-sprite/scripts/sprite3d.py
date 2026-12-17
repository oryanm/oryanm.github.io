"""Model an object in headless Blender and render the passes that pixelize.mjs reads.

build.mjs and animate.mjs put this file on sys.path, so a model.py starts with `from sprite3d import *`.
Space is Z up with the ground at z=0. One unit is one sprite pixel at scale=1.
"""
import bpy, bmesh, json, struct, sys, zlib
import numpy as np
from pathlib import Path
from math import sin, cos, radians, pi, hypot
from mathutils import Euler, Matrix, Vector
from mathutils.bvhtree import BVHTree

ARGV = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def arg(name, default=None):
    return ARGV[ARGV.index(name) + 1] if name in ARGV else default

OUT = Path(arg('--out', 'passes')).resolve()
SS = 8                                  # subpixels per sprite pixel, along each axis
SUN = (-.57, .73, .48)                  # toward the light, in screen space: right, up, viewer
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def norm(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-10)

def xyz(x, y, z):
    return np.stack(np.broadcast_arrays(x, y, z), axis=-1)

def yaw(deg):
    c, s = cos(radians(deg)), sin(radians(deg))
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])

def curve(rows, steps=6):
    """Catmull-Rom through every row. A row holds any numbers, such as (z, x, y, half_width, half_depth)."""
    rows = np.asarray(rows, float)
    a = np.vstack([rows[0]*2 - rows[1], rows, rows[-1]*2 - rows[-2]])
    points = []
    for p, q, r, s in zip(a, a[1:], a[2:], a[3:]):
        for u in np.arange(steps)/steps:
            points.append(q + .5*u*((r-p) + u*(2*p-5*q+4*r-s + u*(3*(q-r)+s-p))))
    return np.vstack([*points, rows[-1]])

ring = np.arange(48)*2*pi/48
C, S = np.cos(ring), np.sin(ring)       # the 48 points round one section of a sweep


# ---------------------------------------------------------------- modelling
class Sculpt:
    """Closed volumes, each face tagged with a part code from 1 to 255."""
    def __init__(self):
        self.V, self.F, self.parts = [], [], []
        self.data = None                # for a clip: one row of numbers for each vertex, see Body.carried

    def sweep(self, rings, part):
        """A closed skin through a list of rings, each with the same number of points."""
        V, F, start, n = self.V, self.F, len(self.V), len(rings[0])
        for i, points in enumerate(rings):
            k = len(V)
            V.extend(points)
            if i:
                for j in range(n):
                    l = (j+1) % n
                    F.append((k-n+j, k-n+l, k+l, k+j))
                    self.parts.append(part)
        F.extend([tuple(reversed(range(start, start+n))), tuple(range(k, k+n))])
        self.parts.extend([part, part])

    def upright(self, rows, part, side=1):
        """A sweep up the z axis from rows of (z, x, y, half_width, half_depth). side=-1 mirrors it in x."""
        self.sweep([xyz(side*(x+w*C), y+d*S, z) for z, x, y, w, d in curve(rows)], part)

    def lathe(self, profile, part, at=(0, 0, 0), rot=None, shape=None, cols=96):
        """Revolve (radius, z) rows, bottom to top. shape(r, z, angle) may change the radius."""
        t = np.arange(cols)*2*pi/cols
        turn = np.eye(3) if rot is None else np.array(rot)
        rings = []
        for r, z in profile:
            rr = np.array([shape(r, z, a) for a in t]) if shape else r
            rings.append(xyz(rr*np.cos(t), rr*np.sin(t), z) @ turn.T + np.asarray(at, float))
        self.sweep(rings, part)

    def tube(self, path, part, cols=24, twist=None):
        """A round-ended tube through ((x, y, z), radius) rows. twist=(depth, ridges, rate) ropes it."""
        d = curve([(*p, r) for p, r in path], 8)
        p, r = d[:, :3], d[:, 3]
        a, b = norm(p[1]-p[0]), norm(p[-1]-p[-2])
        low, high = [.15, .6, 1, 1.3], [1.3, 1, .6, .15]
        p = np.vstack([[p[0]-a*r[0]*cos(t) for t in low], p, [p[-1]+b*r[-1]*cos(t) for t in high]])
        r = np.concatenate([[r[0]*sin(t) for t in low], r, [r[-1]*sin(t) for t in high]])
        t = np.arange(cols)*2*pi/cols
        rings, along = [], norm(np.gradient(p, axis=0))
        n = np.cross(along[0], (0, 0, 1) if abs(along[0][2]) < .9 else (1, 0, 0))
        for i, tangent in enumerate(along):
            n = norm(n-tangent*(n@tangent))     # carried along the path, so a bend never twists the skin
            rr = r[i] + (twist[0]*np.cos(twist[1]*t+twist[2]*i) if twist and 3 < i < len(p)-4 else 0)
            rings.append(p[i] + (np.outer(np.cos(t), n)+np.outer(np.sin(t), np.cross(tangent, n)))*np.reshape(rr, (-1, 1)))
        self.sweep(rings, part)

    def ellipsoid(self, at, radii, part, rot=None):
        self.lathe([(sin(a), -cos(a)) for a in np.linspace(.02, pi-.02, 24)], part,
                   at, (np.eye(3) if rot is None else np.array(rot)) @ np.diag(radii), cols=48)

    def box(self, low, high, part):
        (a, b, c), (d, e, f) = low, high
        self.sweep([np.array([(a, b, z), (d, b, z), (d, e, z), (a, e, z)], float) for z in (c, f)], part)

    def mesh(self, me, parts):
        """Append a Blender mesh. parts is one part code, or one for each face."""
        k = len(self.V)
        self.V.extend(np.array([v.co[:] for v in me.vertices]))
        self.F.extend(tuple(k+i for i in p.vertices) for p in me.polygons)
        self.parts.extend(np.broadcast_to(parts, len(me.polygons)).tolist())


class Metaballs:
    """Balls whose fields add up, so near neighbours blend. Balls in separate Metaballs never blend."""
    VISIBLE = .575                      # surface radius / field radius for a lone ball (threshold .6, stiffness 2)

    def __init__(self):
        self.balls = []

    def ellipsoid(self, at, radii, part, rot=(0, 0, 0), k=1.):
        turn = Euler([radians(a) for a in rot]).to_matrix()
        self.balls.append((part, Vector(at), turn, Vector(radii)*(k/self.VISIBLE)))

    def chain(self, rows, part, gap=.35):
        """A tube of balls through (x, y, z, radius) rows."""
        d = curve(rows, 24)
        length = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(d[:, :3], axis=0), axis=1))])
        s = 0.
        while s <= length[-1]:
            x, y, z, r = [np.interp(s, length, d[:, i]) for i in range(4)]
            field = self._field_radius(r, gap*r)
            self.balls.append((part, Vector((x, y, z)), Matrix.Identity(3), Vector((field,)*3)))
            s += max(.12, gap*r)

    @staticmethod
    def _field_radius(r, spacing):
        """The field radius that puts the surface of an endless chain of balls at distance r."""
        lo, hi = r, r/Metaballs.VISIBLE
        for _ in range(40):
            R = .5*(lo+hi)
            i = np.arange(-int(R/spacing)-2, int(R/spacing)+3)
            q = (r*r+(i*spacing)**2)/(R*R)
            lo, hi = (lo, R) if (2*np.clip(1-q, 0, None)**3).sum() > .6 else (R, hi)
        return .5*(lo+hi)

    def add_to(self, sculpt, resolution=.12):
        data = bpy.data.metaballs.new('balls')
        data.resolution = data.render_resolution = resolution
        data.threshold = .6
        for _, at, turn, radii in self.balls:
            e = data.elements.new(type='ELLIPSOID')
            e.co, e.radius, e.stiffness = at, 1, 2
            e.size_x, e.size_y, e.size_z = radii
            e.rotation = turn.to_quaternion()
        ob = bpy.data.objects.new('balls', data)
        scene.collection.objects.link(ob)
        deps = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(deps))
        bpy.data.objects.remove(ob)
        centre = np.array([p.center[:] for p in me.polygons])
        field = [np.clip(1-((((centre-np.array(at))@np.array(turn))/np.array(radii))**2).sum(1), 0, None)
                 for _, at, turn, radii in self.balls]
        sculpt.mesh(me, np.array([b[0] for b in self.balls])[np.argmax(field, axis=0)])


class Body:
    """The finished mesh. Edit `co` to displace it, with `normals` to push along."""
    def __init__(self, mesh, source=None, parts=None, hard=False):
        self.mesh, self.source, self.parts, self.hard, self._co = mesh, source, parts, hard, None
        self.rest = None                # the points before pose(), for painting in rest coordinates
        self.cage = None                # (V, F, data) of the volumes, to carry data from them to the skin

    def _read(self, attr):
        a = np.empty(len(self.mesh.vertices)*3, 'f')
        self.mesh.vertices.foreach_get(attr, a)
        return a.reshape(-1, 3).astype(float)

    @property
    def normals(self):
        return self._read('normal')

    @property
    def co(self):
        return self._read('co') if self._co is None else self._co.copy()

    @co.setter
    def co(self, v):
        self._co = np.array(v, float)
        self.mesh.vertices.foreach_set('co', np.ascontiguousarray(v, dtype='f').ravel())
        self.mesh.update()

    def pose(self, v):
        """Move the skin for one frame of a clip. mark() and the part lookup still see the points from before."""
        self.rest = self.co
        self.co = v

    def carried(self, points):
        """For each point, the nearest volume's part, its `Sculpt.data` blended over that face, and the gap to it."""
        V, F, data = self.cage
        near = [self.source.find_nearest(p) for p in points.tolist()]
        at, face = np.array([n[0][:] for n in near]), [n[2] for n in near]
        quad = np.array([F[f] if len(F[f]) == 4 else (F[f][0],)*4 for f in face])
        out, best = np.zeros((len(points), data.shape[1])), np.full(len(points), -np.inf)
        for corner in ([0, 1, 2], [0, 2, 3]):       # the half of the quad that holds the point
            k = quad[:, corner]
            a, b, c = V[k].transpose(1, 0, 2)
            n = np.cross(b-a, c-a)
            area = np.maximum((n*n).sum(1), 1e-12)
            v, w = [(np.cross(p, q)*n).sum(1)/area for p, q in ((at-a, c-a), (b-a, at-a))]
            share = np.stack([1-v-w, v, w], axis=1)
            inside = share.min(axis=1)
            share = np.clip(share, 0, 1)
            share /= share.sum(axis=1, keepdims=True)
            take = inside > best
            out[take], best[take] = (data[k]*share[:, :, None]).sum(1)[take], inside[take]
        for i, f in enumerate(face):                # a cap, flat and hidden inside a joint
            if len(F[f]) != 4:
                out[i] = data[list(F[f])].mean(0)
        return np.array(self.parts)[face], out, points-at

    def part_at(self, points, faces=None):
        if self.source is None:
            return np.asarray(self.parts)[faces]
        return np.array([self.parts[self.source.find_nearest(p)[2]] for p in points.tolist()])


def _mesh(sculpt, name):
    me = bpy.data.meshes.new(name)
    me.from_pydata(np.asarray(sculpt.V).tolist(), [], sculpt.F)
    me.update()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(me)
    bm.free()
    return me


def fuse(sculpt, voxel=.135, smooth=.88, iterations=41):
    """Merge every volume into one closed skin. Fails when a piece floats free of the rest."""
    me = _mesh(sculpt, 'fused')
    ob = bpy.data.objects.new('fused', me)
    scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    m = ob.modifiers.new('Fuse', 'REMESH')
    m.mode, m.voxel_size = 'VOXEL', voxel
    bpy.ops.object.modifier_apply(modifier=m.name)
    if iterations:
        m = ob.modifiers.new('Smooth', 'SMOOTH')
        m.factor, m.iterations = smooth, iterations
        bpy.ops.object.modifier_apply(modifier=m.name)
    me = ob.data
    bpy.data.objects.remove(ob)
    body = Body(me, BVHTree.FromPolygons(np.asarray(sculpt.V).tolist(), sculpt.F), sculpt.parts)
    if sculpt.data is not None:
        body.cage = np.asarray(sculpt.V), sculpt.F, np.asarray(sculpt.data)
    check_closed(body)
    return body


def join(sculpt, sharp=40):
    """Keep every volume separate, with hard edges where faces meet at more than `sharp` degrees."""
    me = _mesh(sculpt, 'joined')
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), dtype=bool))
    me.set_sharp_from_angle(angle=radians(sharp))
    return Body(me, parts=sculpt.parts, hard=True)


def check_closed(body):
    bm = bmesh.new()
    bm.from_mesh(body.mesh)
    assert all(e.is_manifold for e in bm.edges), 'The fused mesh has an open or non-manifold edge'
    left, sizes, pieces = set(bm.verts), [], []
    while left:
        todo, n = [left.pop()], 0
        piece = []
        while todo:
            v = todo.pop()
            n += 1
            piece.append(v)
            for e in v.link_edges:
                w = e.other_vert(v)
                if w in left:
                    left.remove(w)
                    todo.append(w)
        sizes.append(n)
        pieces.append(piece)
    small = [v for piece in pieces if len(piece) < 1e-3*len(bm.verts) for v in piece]
    if small:                           # a moving joint can leave a voxel-sized crumb or bubble
        bmesh.ops.delete(bm, geom=small, context='VERTS')
        bm.to_mesh(body.mesh)
        body.mesh.update()
        print('WARNING: dropped', len(small), 'vertices in crumbs', flush=True)
        sizes = [n for n in sizes if n >= 1e-3*sum(sizes)]
    bm.free()
    assert len(sizes) == 1, f'The fused mesh has {len(sizes)} separate pieces, by vertex count: {sorted(sizes)}'
    print('fused into one closed mesh,', sizes[0], 'vertices', flush=True)


# ---------------------------------------------------------------- imported meshes
def load_glb(path):
    """Load a .glb as one bmesh, scaled to height 1 with its feet centred on the origin."""
    bpy.ops.import_scene.gltf(filepath=str(path))
    bm = bmesh.new()
    for o in [o for o in scene.objects if o.type == 'MESH']:
        part = bmesh.new()
        part.from_mesh(o.data)
        part.transform(o.matrix_world)
        me = bpy.data.meshes.new('part')
        part.to_mesh(me)
        part.free()
        bm.from_mesh(me)
    for o in list(scene.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    co = np.array([v.co[:] for v in bm.verts])
    low, height = co[:, 2].min(), np.ptp(co[:, 2])
    foot = co[co[:, 2]-low < .06*height].mean(axis=0)
    for v, p in zip(bm.verts, (co-[foot[0], foot[1], low])/height):
        v.co = p
    bm.verts.ensure_lookup_table()
    bm.normal_update()
    return bm


def geodesic(bm, seeds):
    """The distance along the surface from the nearest seed vertex to each vertex."""
    import heapq
    dist = np.full(len(bm.verts), np.inf)
    dist[seeds] = 0
    queue = [(0., s) for s in seeds]
    while queue:
        d, i = heapq.heappop(queue)
        if d > dist[i]:
            continue
        for e in bm.verts[i].link_edges:
            j, n = e.other_vert(bm.verts[i]).index, d+e.calc_length()
            if n < dist[j]:
                dist[j] = n
                heapq.heappush(queue, (n, j))
    return dist


def bend(bm, weight, pivot, deg, axis='X'):
    """Rotate vertices about a pivot by weight*deg. Fade weight from 1 to 0 to bend without a rig."""
    turn, pivot = Matrix.Rotation(radians(deg), 3, axis), Vector(pivot)
    for v, w in zip(bm.verts, np.clip(weight, 0, 1)):
        w = float(w*w*(3-2*w))
        v.co = v.co.lerp(pivot+turn@(v.co-pivot), w)
    bm.normal_update()


# ---------------------------------------------------------------- camera and passes
class View:
    """The garden camera. `anchor` is the model point that lands on the sprite's pivot pixel."""
    def __init__(self, frame, pivot, scale, elev, anchor, distance=80):
        self.frame, self.pivot, self.scale, self.elev = frame, pivot, scale, elev
        self.anchor, self.distance, e = np.asarray(anchor, float), distance, radians(elev)
        self.toward = np.array([cos(e)/2**.5, -cos(e)/2**.5, sin(e)])
        self.right = np.array([2**-.5, 2**-.5, 0])
        self.up = np.cross(self.toward, self.right)
        self.sun = norm(SUN[0]*self.right+SUN[1]*self.up+SUN[2]*self.toward)

    def pixel(self, p):
        d = np.asarray(p, float)-self.anchor
        return [float(self.pivot[0]+d@self.right*self.scale), float(self.pivot[1]-d@self.up*self.scale)]

    def camera(self):
        (w, h), (px, py), s = self.frame, self.pivot, self.scale
        data = bpy.data.cameras.new('Garden')
        data.type, data.sensor_fit, data.ortho_scale, data.clip_end = 'ORTHO', 'VERTICAL', h/s, 1000
        ob = bpy.data.objects.new('Garden', data)
        scene.collection.objects.link(ob)
        scene.camera = ob
        ob.location = self.anchor+self.toward*self.distance+self.up*(py-h/2)/s-self.right*(px-w/2)/s
        ob.rotation_euler = Vector(-self.toward).to_track_quat('-Z', 'Y').to_euler()
        scene.render.resolution_x, scene.render.resolution_y = w*SS, h*SS
        scene.render.resolution_percentage = 100
        return ob


def _painter(mark):
    if callable(mark):
        return mark
    table = np.zeros(256, int)
    for part, material in mark.items():
        table[part] = material
    return lambda p, part, n: table[part]


def _write_png(path, w, h, idx, rgb):
    data = np.zeros((h*w, 4), dtype='u1')
    data[idx, :3] = np.rint(np.clip(rgb, 0, 255)).astype('u1')
    data[idx, 3] = 255
    def chunk(t, b):
        return struct.pack('>I', len(b))+t+b+struct.pack('>I', zlib.crc32(t+b))
    path.write_bytes(b'\x89PNG\r\n\x1a\n' +
        chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0)) +
        chunk(b'IDAT', zlib.compress(b''.join(b'\0'+r.tobytes() for r in data.reshape(h, -1)))) +
        chunk(b'IEND', b''))


def render(body, mark, frame, pivot, scale=1., elev=27, anchor=(0, 0, 0), colors=None,
           landmarks=None, layer='', ao_distance=5.5, ao_samples=48):
    """Write id, normal, depth, light and ao at 8x, plus beauty.png, turnaround.png and meta.json.

    mark maps each surface point to a material code: a {part: material} dict, or a function
    mark(points, parts, normals) that returns one code for each point.
    """
    out = OUT/layer
    out.mkdir(parents=True, exist_ok=True)
    view, paint = View(frame, pivot, scale, elev, anchor), _painter(mark)
    colors = np.array([(colors or {}).get(i, (128+90*cos(i*2.4), 128+90*cos(i*2.4+2), 128+90*cos(i*2.4+4))) for i in range(256)])
    method = {'raycast': _raycast, 'cycles': _cycles}[arg('--passes', 'raycast')]
    method(body, paint, view, out, colors, ao_distance, ao_samples)
    v = body.co
    foot = np.array([view.pixel(p) for p in v[v[:, 2] < v[:, 2].min()+.1*np.ptp(v[:, 2])]])
    (x0, y0), (x1, y1) = foot.min(axis=0), foot.max(axis=0)
    (out/'meta.json').write_text(json.dumps(dict(
        frame=frame, pivot=pivot, scale=scale, elev=elev, sun=norm(np.array(SUN)).tolist(),
        footprint=[(x0+x1)/2, (y0+y1)/2, (x1-x0)/2, (y1-y0)/2],
        landmarks={k: view.pixel(p) for k, p in (landmarks or {}).items()}), indent=1))
    if '--no-turnaround' not in ARGV:   # animate.mjs passes it: the turnaround doubles the time of a frame
        _colour(body, paint, colors)
        _turnaround(body, out)
    if '--save-model' in ARGV:
        _save_model(body, view, out/'model.blend')


def _raycast(body, paint, view, out, colors, ao_distance, ao_samples):
    """One ray for each subpixel, so all five passes describe the same surface point."""
    (w, h), (px, py), s = view.frame, view.pivot, view.scale
    W, H = w*SS, h*SS
    me, v = body.mesh, body.co
    me.calc_loop_triangles()
    n = len(me.loop_triangles)
    tris, polys = np.empty(n*3, 'i'), np.empty(n, 'i')
    me.loop_triangles.foreach_get('vertices', tris)
    me.loop_triangles.foreach_get('polygon_index', polys)
    tris = tris.reshape(-1, 3)
    if body.hard:
        loops, flat = np.empty(n*3, 'i'), np.empty(len(me.loops)*3, 'f')
        me.loop_triangles.foreach_get('loops', loops)
        me.corner_normals.foreach_get('vector', flat)
        corner = flat.reshape(-1, 3).astype(float)[loops.reshape(-1, 3)]
    else:
        corner = body.normals[tris]
    tree = BVHTree.FromPolygons(v.tolist(), tris.tolist(), all_triangles=True)

    row, col = np.indices((H, W))
    starts = (((col+.5)/SS-px)[..., None]*view.right/s+(py-(row+.5)/SS)[..., None]*view.up/s
              + view.toward*view.distance+view.anchor)
    idx, hit, face = [], [], []
    ahead = Vector(-view.toward)
    for i, o in enumerate(starts.reshape(-1, 3).tolist()):
        point, _, j, _ = tree.ray_cast(o, ahead)
        if point is not None:
            idx.append(i)
            hit.append(tuple(point))
            face.append(j)
    assert hit, 'No ray hit the model. Check anchor, pivot and scale'
    hit = np.array(hit)
    edge = np.array(idx)
    if (edge % W == 0).any() or (edge % W == W-1).any() or (edge < W).any() or (edge >= W*(H-1)).any():
        print('WARNING: the model touches the edge of the frame', flush=True)
    A, B, D = v[tris[face]].transpose(1, 0, 2)
    def area(a, b):
        return np.linalg.norm(np.cross(a-hit, b-hit), axis=1)
    weights = np.stack([area(B, D), area(D, A), area(A, B)], axis=1)
    N = norm((corner[face]*weights[:, :, None]).sum(axis=1))
    bind = hit                          # paint a posed skin where it was before the pose
    if body.rest is not None:
        bind = (body.rest[tris[face]]*weights[:, :, None]).sum(axis=1)/weights.sum(axis=1)[:, None]
    part = body.part_at(bind, polys[face])
    M = paint(bind, part, N)
    depth = view.distance-(hit-view.anchor)@view.toward
    assert depth.min() >= 0 and depth.max() < 256, 'The model is too deep for depth.png'

    orig = (hit+.043*N).tolist()
    def visible(d, limit):
        if d.ndim == 1:
            ray = Vector(d)
            return np.array([tree.ray_cast(o, ray, limit)[0] is None for o in orig])
        return np.array([tree.ray_cast(o, r, limit)[0] is None for o, r in zip(orig, d.tolist())])
    light = np.maximum(N@view.sun, 0)*visible(view.sun, 60)

    T = norm(np.cross(N, np.where((abs(N[:, 2]) < .92)[:, None], [0., 0., 1.], [0., 1., 0.])))
    B = np.cross(N, T)
    ao = np.zeros(len(hit))
    for j in range(ao_samples):
        t, phi = (j+.5)/ao_samples, j*2.39996323
        d = N*(1-t)**.5+(T*cos(phi)+B*sin(phi))*t**.5
        ground = np.clip(1+np.minimum(0, hit[:, 2]+ao_distance*d[:, 2])/ao_distance, 0, 1)
        ao += visible(d, ao_distance)*ground
    ao /= ao_samples

    def png(name, rgb):
        _write_png(out/(name+'.png'), W, H, idx, rgb)
    png('id', xyz(M, part, 0))
    png('normal', (N@np.stack([view.right, view.up, view.toward]).T+1)*127.5)
    png('depth', xyz(np.floor(depth), (depth % 1)*255, 0))
    png('light', light[:, None]*255)
    png('ao', ao[:, None]*255)
    illum = (.32+.42*(.5+.5*N[:, 2])+.48*light+.14*np.maximum(N@view.right, 0))*(.53+.47*ao)
    png('beauty', colors[M]*illum[:, None]+(1-light[:, None])*[0, 1, 8])
    print('raycast', len(hit), 'hits', flush=True)


def _cycles(body, paint, view, out, colors, ao_distance, ao_samples):
    """The same passes from Cycles. Materials are per face, and ao leaves out the ground."""
    me = body.mesh
    centre = np.array([p.center[:] for p in me.polygons])
    normal = np.array([p.normal[:] for p in me.polygons])
    part = body.part_at(centre, np.arange(len(centre)))
    M = paint(centre, part, normal)
    codes, slot = np.unique(M*256+part, return_inverse=True)
    if not body.hard:
        me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), dtype=bool))

    def material(name, build):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        nodes, link = m.node_tree.nodes, m.node_tree.links.new
        nodes.clear()
        def node(kind, *inputs, **props):
            n = nodes.new('ShaderNode'+kind)
            for k, value in props.items():
                setattr(n, k, value)
            for i, value in enumerate(inputs):
                if isinstance(value, bpy.types.NodeSocket):
                    link(value, n.inputs[i])
                elif value is not None:
                    n.inputs[i].default_value = value
            return n.outputs[0]
        link(build(node), nodes.new('ShaderNodeOutputMaterial').inputs['Surface'])
        return m

    def flat(rgb):
        return lambda node: node('Emission', (*rgb, 1), 1)
    def normals(node):
        n = node('VectorTransform', node_normal(node), vector_type='NORMAL', convert_from='WORLD', convert_to='CAMERA')
        return node('Emission', node('VectorMath', n, (.5, .5, -.5), (.5, .5, .5), operation='MULTIPLY_ADD'), 1)
    def node_normal(node):
        return node('NewGeometry').node.outputs['Normal']
    def depth(node):
        p = node('VectorTransform', node('NewGeometry').node.outputs['Position'], vector_type='POINT', convert_from='WORLD', convert_to='CAMERA')
        z = node('Math', node('SeparateXYZ', p).node.outputs['Z'], operation='ABSOLUTE')
        whole = node('Math', node('Math', z, operation='FLOOR'), 255, operation='DIVIDE')
        return node('Emission', node('CombineXYZ', whole, node('Math', z, operation='FRACT'), 0), 1)
    def ao(node):
        n = node('AmbientOcclusion', (1, 1, 1, 1), ao_distance, samples=16)
        return node('Emission', n, 1)
    def beauty(node):
        return node('BsdfDiffuse', node('VertexColor', layer_name='Coat'), 1)

    ob = bpy.data.objects.new('body', me)
    scene.collection.objects.link(ob)
    view.camera()
    lamp = bpy.data.lights.new('Sun', 'SUN')
    lamp.energy, lamp.angle = pi, radians(2)
    sun = bpy.data.objects.new('Sun', lamp)
    sun.rotation_euler = Vector(-view.sun).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(sun)
    scene.world = bpy.data.worlds.new('Dark')
    scene.world.use_nodes = True
    sky = scene.world.node_tree.nodes['Background'].inputs['Color']
    r, c = scene.render, scene.cycles
    r.engine, r.film_transparent, r.dither_intensity = 'CYCLES', True, 0
    r.image_settings.file_format, r.image_settings.color_mode = 'PNG', 'RGBA'
    scene.view_settings.view_transform, scene.view_settings.look = 'Raw', 'None'
    c.device, c.filter_width, c.use_denoising, c.use_adaptive_sampling = 'CPU', .01, False, False
    c.max_bounces = c.diffuse_bounces = c.glossy_bounces = c.transparent_max_bounces = 0

    _colour(body, paint, colors)
    for code in codes:
        me.materials.append(material(f'id{code}', flat((code//256/255, code % 256/255, 0))))
    me.polygons.foreach_set('material_index', slot.astype('i'))
    builds = {'id': None, 'normal': normals, 'depth': depth, 'ao': ao, 'beauty': beauty,
              'light': lambda node: node('BsdfDiffuse', (1, 1, 1, 1))}
    for name, build in builds.items():
        bpy.context.view_layer.material_override = build and material(name, build)
        sun.hide_render = name not in ('light', 'beauty')
        sky.default_value = (.5, .5, .5, 1) if name == 'beauty' else (0, 0, 0, 1)
        scene.view_settings.view_transform = 'Standard' if name == 'beauty' else 'Raw'
        c.samples = {'ao': 64, 'light': 16, 'beauty': 32}.get(name, 1)
        r.filepath = str(out/(name+'.png'))
        bpy.ops.render.render(write_still=True)
    bpy.context.view_layer.material_override = None
    me.materials.clear()
    for o in (ob, sun, scene.camera):
        bpy.data.objects.remove(o)
    print('cycles', len(codes), 'material and part pairs', flush=True)


# ---------------------------------------------------------------- looking at the model
def _colour(body, paint, colors):
    """Store the painted colours on the mesh as the `Coat` attribute."""
    me, v = body.mesh, body.co
    if 'Coat' in me.color_attributes:
        return
    if body.source is None:
        corner = np.empty(len(me.loops), 'i')
        me.loops.foreach_get('vertex_index', corner)
        face = np.repeat(np.arange(len(me.polygons)), [p.loop_total for p in me.polygons])
        where, points, normal, part = 'CORNER', v[corner], body.normals[corner], body.part_at(None, face)
    else:
        where, points, normal, part = 'POINT', v, body.normals, body.part_at(v)
    rgb = colors[paint(points, part, normal)]/255
    coat = me.color_attributes.new(name='Coat', type='BYTE_COLOR', domain=where)
    coat.data.foreach_set('color_srgb', np.column_stack((rgb, np.ones(len(rgb)))).astype('f').ravel())
    me.color_attributes.active_color = coat


def _turnaround(body, out):
    """turnaround.png: the model from the garden's side, then turned 90, 180 and 270 degrees."""
    v = body.co
    size = 2*np.hypot(v[:, 0], v[:, 1]).max()*1.04
    height, step = np.ptp(v[:, 2]), size/2**.5
    shots = []
    for i in range(4):
        o = bpy.data.objects.new('turn', body.mesh)
        o.rotation_euler.z = i*pi/2
        o.location = (i*step, i*step, 0)
        scene.collection.objects.link(o)
        shots.append(o)
    view = View((1, 1), (0, 0), 1, 12, (1.5*step, 1.5*step, v[:, 2].min()+height/2), 400)
    cam = view.camera()
    cam.location = view.anchor+view.toward*400
    tall = height*1.08+size*sin(radians(12))
    cam.data.ortho_scale = tall
    r = scene.render
    r.resolution_x, r.resolution_y = int(420*4*size/tall), 420
    r.engine, r.film_transparent, r.filepath = 'BLENDER_WORKBENCH', False, str(out/'turnaround.png')
    r.image_settings.file_format, r.image_settings.color_mode = 'PNG', 'RGBA'
    scene.view_settings.view_transform = 'Standard'
    sh = scene.display.shading
    sh.light, sh.color_type, sh.show_cavity, sh.background_type = 'STUDIO', 'VERTEX', True, 'VIEWPORT'
    sh.background_color = (.32, .38, .26)
    bpy.ops.render.render(write_still=True)
    for o in [*shots, cam]:
        bpy.data.objects.remove(o)


def _save_model(body, view, path):
    ob = bpy.data.objects.new('model', body.mesh)
    scene.collection.objects.link(ob)
    view.camera()
    coat = bpy.data.materials.new('Coat')
    coat.use_nodes = True
    nodes = coat.node_tree.nodes
    colour = nodes.new('ShaderNodeVertexColor')
    colour.layer_name = 'Coat'
    coat.node_tree.links.new(colour.outputs['Color'], nodes['Principled BSDF'].inputs['Base Color'])
    body.mesh.materials.append(coat)
    bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True)
