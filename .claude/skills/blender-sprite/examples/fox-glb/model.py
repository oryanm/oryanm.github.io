"""A sitting fox from an imported sculpt. Pass it with --mesh <fox.glb>.

Every number in mark() and the two bends fits one mesh: "Fox Sit" by xyang, CC BY 4.0, Objaverse uid
75df21d5523b4474932cda4f40e968cd in shard 000-113. Another mesh needs its own seeds and limits.
"""
from sprite3d import *

FUR, CREAM, DARK, NOSE, EYE = 1, 2, 3, 4, 5
BODY, RUFF, LEG_L, LEG_R, HIND, HEAD, EAR_L, EAR_R, TAIL = range(1, 10)
bm = load_glb(arg('--mesh'))            # nose toward -y, height 1
co = np.array([v.co[:] for v in bm.verts])
n = np.array([v.normal[:] for v in bm.verts])
x, y, z = co.T

# Distance along the skin finds a region that a box in space would cut through.
nose = int(y.argmin())
from_nose = geodesic(bm, [nose])
from_tail = geodesic(bm, [int(from_nose.argmax())])
eyes = []
for side in (1, -1):
    near = np.flatnonzero((x*side > 0) & (np.hypot(y+.645, z-.842) < .02))
    eyes.append(int(near[abs(x[near]).argmax()]))
from_eye = geodesic(bm, eyes)

part, coat = np.full(len(co), BODY), np.full(len(co), FUR)
def region(where, p, m=FUR):
    part[where], coat[where] = p, m
region((z > .36) & (z < .8) & (n[:, 1] < -.4) & (abs(n[:, 0]) < .6) & (abs(x) < .075), RUFF, CREAM)
region(z < .36, HIND)
region(z < .07, HIND, DARK)
for side, leg in [(1, LEG_L), (-1, LEG_R)]:
    front = (y < -.12) & (z < .36) & (x*side > 0)
    region(front, leg)
    region(front & (z < .3), leg, DARK)
face = (from_nose < .36) | (z > .885)
region(face, HEAD)
region(face & ((z < z[nose]-.04+(y-y[nose])*.3) | (n[:, 2] < -.45)), HEAD, CREAM)
for side, ear in [(1, EAR_L), (-1, EAR_R)]:
    here = face & (z > .885) & (from_nose > .2) & (x*side > 0)
    region(here, ear)
    region(here & (n[:, 1] < -.55) & (z < .93), ear, CREAM)
    region(here & ((n[:, 1] > .15) | (z > .965)), ear, DARK)
region(face & (from_eye < .022), HEAD, EYE)
region(face & (from_nose < .035), HEAD, NOSE)
region(from_tail < .72, TAIL)
region(from_tail < .14, TAIL, CREAM)

bend(bm, 1-(from_nose-.3)/.25, (0, -.4, .7), 32)                             # level the muzzle
bend(bm, np.where(part == TAIL, 0, (z-.3)/.28), (0, .1, .28), -18)           # sit upright

# Mirrored, so the side that shows faces the light at the upper left.
for v in bm.verts:
    v.co.x = -v.co.x
bmesh.ops.reverse_faces(bm, faces=bm.faces)
me = bpy.data.meshes.new('fox')
bm.to_mesh(me)

# A face takes its rarest corner, so the eye and nose keep their full size.
corner = np.array([p.vertices[:3] for p in me.polygons])
best = np.array([0, 0, 1, 1, 3, 3])[coat[corner]].argmax(axis=1)
pick = corner[np.arange(len(corner)), best]
fox = Sculpt()
fox.mesh(me, coat[pick]*16+part[pick])
fox.V = 30*np.asarray(fox.V)@yaw(115).T
body = join(fox, sharp=180)
render(body, lambda p, code, n: code//16, frame=(64, 56), pivot=(32, 42), elev=26)
