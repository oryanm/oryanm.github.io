"""The fox as named stacks of rings, standing and sitting. Coordinates are right, forward, up.

The numbers are the prototype's: the standing body is walk.structure(), the sitting one and the head are sculpt.py's.
Both models share the head. Each stack is an array of (rings, 48 points, xyz).
"""
from sprite3d import *
import walk

HEAD_SCALE = np.array([1.12, 1.11, 1.045])


def upright(rows, side=1):
    return np.array([xyz(side*(x+w*C), y+d*S, z) for z, x, y, w, d in curve(rows)])


def nod(pitch, turn):
    """The head's rotation, for row vectors: a slight upward tilt after a yaw."""
    p = radians(pitch)
    return np.array([[1, 0, 0], [0, cos(p), sin(p)], [0, -sin(p), cos(p)]]) @ yaw(turn)


def standing():
    """The bind pose of the walk, in the order that walk.structure() builds it."""
    found = []
    walk.structure(lambda rows, part, side=1: found.append((part, upright(rows, side))),
                   lambda rings, part: found.append((part, np.array(rings))), curve, xyz, C, S)
    names = ['torso', 'neck']
    for s in 'LR':
        names += ['fore'+s, 'hind'+s] + [f'lock{i}{s}' for i in range(4)]
    names.append('tail')
    assert len(names) == len(found)
    return {n: rings for n, (_, rings) in zip(names, found)}, [p for p, _ in found]


SPINE = [(-.22, 0, -4.6, 3.7, 3.2), (.45, 0, -4.5, 5.4, 4.7), (3.3, 0, -4.5, 6.8, 6),
         (7.7, 0, -3.9, 7.1, 7.25), (12, 0, -2, 6.9, 8.1), (17, 0, .4, 6.4, 7.95),
         (21.8, 0, 2.2, 6.65, 7.8), (26, 0, 3.2, 6.35, 6.75), (30, 0, 4.2, 5.6, 5.4),
         (33.8, 0, 4.6, 4.25, 3.95), (35.4, 0, 4.7, 1.2, 1.2)]
BRUSH = [(0, -8, 4.1, 1.85, 1.86), (4, -10.4, 3.39, 2.41, 2.42),
         (9, -9, 3.13, 3.14, 3.01), (12.22, -4.6, 3.38, 3.87, 3.54),
         (12.86, 1.15, 3.66, 4.42, 3.9), (12.68, 6.95, 3.79, 4.64, 4.03),
         (11.37, 11.8, 3.26, 4.22, 3.49), (8.42, 15.89, 2.85, 3.35, 3.1),
         (5.25, 18.06, 2.12, 2.6, 2.21), (1.9, 19.1, 1.48, 1.92, 1.68),
         (-3.76, 18.48, 2.34, .16, .22)]


def sitting():
    """The seated model. Its one spine loft is cut into a torso and a neck that overlap, so each can follow its own joint."""
    spine = upright(SPINE)
    out = {'torso': spine[:49], 'neck': spine[30:]}
    for s, side in (('L', -1), ('R', 1)):
        out['haunch'+s] = upright([(-.18, 5, -3, 2.2, 4.2), (.7, 5.25, -3.3, 3, 5.55), (3.5, 5.2, -3.2, 3.8, 6.25),
            (7.7, 5.34, -1.96, 4.64, 6.69), (11.8, 5.08, -1.95, 4.27, 5.43),
            (15, 3.97, -1.2, 2.83, 3.58), (18, 3, -.6, .8, 1.7)], side)
        out['foot'+s] = upright([(-.15, 5.2, 2.3, 1.7, 3.3), (.5, 5.2, 2.45, 1.9, 3.7), (1.4, 5.3, 2, 1.7, 3.6),
            (2.5, 5.4, .2, 1.35, 2.45), (4.2, 5.2, -.4, .65, 1)], side)
        shift = side*.09
        out['fore'+s] = upright([(-.23, 2.67, 8.68+shift, 1.32, 1.9), (.52, 2.64, 8.68+shift, 1.62, 2.15),
            (1.38, 2.64, 8.4+shift, 1.48, 1.93), (2.38, 2.62, 7.65+shift, 1.16, 1.21),
            (4.6, 2.82, 7.32+shift, 1.21, 1.22), (8.1, 3.08, 6.8+shift, 1.45, 1.52),
            (12.3, 3.18, 5.62, 1.99, 2.32), (15.5, 3.59, 4.47, 2.63, 3.62),
            (19.8, 3.45, 4.18, 3, 4.3), (24.3, 3.22, 3.55, 1.78, 2.5), (26, 3, 3, .45, .5)], side)
        for i, (x, y, z, l) in enumerate([(3.3, 9.27, 20, 4.8), (4.24, 8.1, 22.93, 5.02), (1.47, 10.32, 18.8, 4.98),
                                          (5.15, 6.3, 26.5, 4.63), (5.29, 3.2, 25.46, 4.9), (4.93, -.38, 23.15, 4.6)]):
            out[f'lock{i}{s}'] = upright([(z-l, x+1.37, y+.21, .09, .09), (z-.47*l, x+.64, y, 1.17, 1.18),
                (z, x-.16, y-.53, 1.54, 1.68), (z+2.61, x-1, y-.83, .9, 1)], side)
    out['bib'] = upright([(10.5, 0, 5.65, .55, .6), (13.4, 0, 6.4, 2.65, 1.85), (16, 0, 6.55, 4.12, 3.23),
        (20.5, 0, 6.88, 5.34, 4.24), (24, 0, 6.93, 5.4, 4.15), (27.4, 0, 6.48, 4.94, 3.45),
        (30.6, 0, 6.2, 4.55, 2.7), (32, 0, 6, 2, 1.9)])
    tail = curve(BRUSH, 12)
    out['tail'] = np.array([xyz(x+w*ty*C, y-w*tx*C, z+h*S)
                            for (x, y, z, w, h), (tx, ty) in zip(tail, norm(np.gradient(tail[:, :2], axis=0)))])
    return out


def head(ears=(0, 0)):
    """The head's volumes in its own space, as (name, part, rings). `ears` turns the left and right ear, in degrees."""
    out, rings = [], []
    for y, z, w, h in curve([(-5.95, .0, .5, .55), (-5.45, .4, 3.22, 3.15), (-3.4, .53, 5.75, 4.97),
            (-.5, .35, 6.86, 5.76), (1.75, -.05, 6.24, 5.35), (3.46, -.5, 4.96, 4.46),
            (4.9, -.99, 3.58, 3.38), (6.5, -1.54, 2.68, 2.36), (8.3, -1.8, 2.07, 1.74),
            (9.64, -1.78, 1.53, 1.34), (10.1, -1.56, .84, .84), (10.25, -1.55, .18, .2)]):
        zz = z+h*S
        inset = np.exp(-((zz-.65)/1.05)**2-((y-4.35)/1.25)**2)
        rings.append(xyz((w-.48*inset)*C, y, zz))
    out.append(('skull', 5, rings))
    out.append(('nose', 6, [xyz(w*C, y, z+h*S) for y, z, w, h in curve([
        (9.03, -1.3, .45, .55), (9.68, -1.21, 1.46, 1.05), (10.38, -1.17, 1.22, .89), (10.86, -1.1, .36, .36)])]))
    for s, side, flick in (('L', -1, ears[0]), ('R', 1, ears[1])):
        out.append(('cheek'+s, 7, [xyz(side*x, y+S*d, z+C*h) for x, y, z, d, h in curve([
            (2, 1, -1.4, 3.45, 3.35), (4.8, 1, -1.3, 3.92, 3.2), (6.6, .45, -1.3, 3.28, 2.84),
            (7.75, -.25, -1.32, 2.11, 2.15), (9.63, -1.84, -1.18, .1, .11)])]))
        for i, (dx, dz) in enumerate([(0, .72), (-.4, -.62), (-1.4, -1.84)]):
            out.append((f'ruff{i}{s}', 7, [xyz(side*(x+dx), y+S*d, z+C*h+dz) for x, y, z, d, h in curve([
                (4.6, 1, -1.32, 2.35, 1.26), (6.8, .8, -1.28, 2.24, 1.33),
                (8.37, -.36, -1.41, 1.23, .85), (9.94, -1.84, -1.67, .09, .12)])]))
        rings = []
        for z, x, y, w, d in curve([(2, 3.86, -.8, 2.82, 1.94), (4.5, 4.51, -.92, 3.04, 1.9),
                (6.6, 5.13, -1.2, 2.61, 1.63), (9.45, 5.98, -1.48, 1.43, 1.11),
                (10.94, 6.42, -1.65, .68, .68), (11.44, 6.52, -1.71, .08, .09)]):
            front = np.where(S > 0, S*(1-.99*S**4), S)
            rings.append(xyz(side*(x+C*w), y+d*front-.32*C*w, z))
        out.append(('ear'+s, 8, rings))
    return [(n, p, np.array(r)) for n, p, r in out]


def flicked(rings, side, deg, root=3.2):
    """Swing an ear out and back about its root. Nothing at or below the root moves, so the scalp stays shut."""
    a = np.radians(deg)*np.clip((rings[..., 2]-root)/2.5, 0, 1)
    x, y, z = side*rings[..., 0]-4.1, rings[..., 1]+.9, rings[..., 2]-root
    out = rings.copy()
    out[..., 0] = side*(4.1+x*np.cos(a)+z*np.sin(a))
    out[..., 2] = root+z*np.cos(a)-x*np.sin(a)
    out[..., 1] = -.9+y-.5*z*np.sin(a)
    return out
