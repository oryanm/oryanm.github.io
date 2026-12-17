"""A walking tortoise, head up: a swept shell over four column legs, with its scutes painted per ray hit."""
from sprite3d import *

# Tortoise space: +x is the nose, +y its left, z up. One unit is one sprite pixel.
HORN, SEAM, PALE, SKIN, EYE, CLAW, GLEAM = 1, 2, 3, 4, 5, 6, 7
SHELL, RIM, BELLY, NECK, HEAD, LEG, TAIL = 1, 2, 3, 4, 5, 10, 9
turn = yaw(20)
tortoise = Sculpt()

# The dome: rows of (z, x, y, half length, half width).
tortoise.upright(curve([(5.5, 0, 0, 10.6, 7.2), (6.5, 0, 0, 11.6, 8.2), (8.1, -.1, 0, 11.5, 8.1), (10.1, -.3, 0, 10.9, 7.7),
    (12.3, -.5, 0, 9.5, 6.8), (14.1, -.6, 0, 7.5, 5.4), (15.5, -.7, 0, 4.8, 3.5), (16.2, -.7, 0, 2, 1.5), (16.3, -.7, 0, .2, .2)]), SHELL)
# The rim flares over the legs, most at the back.
tortoise.upright([(5.4, 0, 0, 11.4, 7.8), (5.8, -.1, 0, 12.6, 9), (6.5, 0, 0, 12.5, 8.9), (7.7, 0, 0, 11.6, 8.2), (8.3, 0, 0, 10.6, 7.4)], RIM)
tortoise.upright([(4, .2, 0, 8.4, 5), (4.5, .2, 0, 9.8, 6), (6.3, 0, 0, 10.4, 7)], BELLY)

# Neck and head, lifted clear of the rim.
tortoise.tube([((7, 0, 7.4), 2.9), ((10.8, 0, 8.6), 2.8), ((13.2, 0, 11.4), 2.4), ((14.2, 0, 15.4), 2.05)], NECK)
at_head = np.array([15.5, 0, 17.6])
tilt = np.array(Matrix.Rotation(radians(-6), 3, 'Y'))
def on_head(v):
    return at_head+np.asarray(v, float)@tilt.T
tortoise.ellipsoid(on_head((-.3, 0, .1)), (3.3, 2.7, 2.5), HEAD, tilt)
tortoise.ellipsoid(on_head((2.1, 0, -.4)), (2.2, 1.95, 1.75), HEAD, tilt)

# Legs come out under the rim. The near pair closes while the far pair opens, so all four show.
for side, front, hind in [(-1, 5.4, -5.2), (1, 12.6, -11.6)]:
    code = LEG+(side > 0)
    tortoise.tube([((6.6, 3.4*side, 5.6), 2.2), ((2.6+front*.6, 5.2*side, 3.7), 2.2), ((front, 6*side, 2), 2.05), ((front+.2, 6*side, 1), 2.2)], code)
    tortoise.tube([((-6.6, 3.2*side, 5.6), 2.2), ((-2.8+hind*.6, 5*side, 3.7), 2.3), ((hind, 5.8*side, 2), 2.15), ((hind+.3, 5.8*side, 1), 2.3)], code+2)
tortoise.tube([((-9.5, 0, 5.6), 1.7), ((-12.4, -.6, 4.4), 1.5), ((-14, -1.2, 3), .9)], TAIL)

V = np.asarray(tortoise.V)
V[:, 2] = np.maximum(V[:, 2], 0)
tortoise.V = V@turn.T
body = fuse(tortoise, voxel=.135, smooth=.6, iterations=8)

# Scute centres: a row along the spine and a row on each flank, staggered between them.
spine = [(8.6, 0, 10.5), (4.4, 0, 14.9), (-.7, 0, 16.5), (-5.8, 0, 14.7), (-10, 0, 10.1)]
flank = [(6.9, 6, 10.1), (2, 7.4, 10.9), (-3.2, 7.4, 10.9), (-8, 5.6, 9.7)]
scutes = np.array([*spine, *flank, *[(x, -y, z) for x, y, z in flank]], float)
def cells(p):
    d = np.sort(np.linalg.norm(p[:, None]-scutes, axis=2), axis=1)
    return d[:, 0], d[:, 1]-d[:, 0]
def dome(p):
    """1 on the scutes of the dome, 0 off it."""
    r = np.hypot(p[:, 0]/12.2, p[:, 1]/8.6)
    return (p[:, 2] > 8) & (r < 1.02)

p = body.co@turn
near, edge = cells(p)
raised = np.where(dome(p), .55*np.clip(edge/2.4, 0, 1)-.3, 0)
body.co = body.co+body.normals*raised[:, None]

def mark(hit, part, normals):
    p = hit@turn
    x, y, z = p.T
    m = np.full(len(p), SKIN)
    horn = (part == SHELL) | (part == RIM)
    m[horn] = HORN
    near, edge = cells(p)
    top = horn & dome(p)
    m[top & (near < 1.7)] = PALE
    m[top & (edge < .95)] = SEAM
    m[horn & (abs(z-8) < .42)] = SEAM
    a = np.arctan2(y/8.9, x/12.5)
    m[horn & (z < 7.8) & (abs(np.sin(a*11)) < .3)] = SEAM
    m[part == BELLY] = SEAM
    h = (p-at_head)@tilt
    m[(part == HEAD) & ((h[:, 0]-1.3)**2+(h[:, 2]-.6)**2 < .95**2) & (abs(h[:, 1]) > .8)] = EYE
    m[(part == HEAD) & ((h[:, 0]-.95)**2+(h[:, 2]-.95)**2 < .36**2) & (abs(h[:, 1]) > .8)] = GLEAM
    m[(part >= LEG) & (z < .8) & (np.sin(4.2*y+2*x) > -.2) & (normals@turn[:, 0] > .3)] = CLAW
    return m

render(body, mark, frame=(52, 44), pivot=(25, 31), scale=1, elev=27, colors={
    HORN: (190, 138, 68), SEAM: (60, 38, 30), PALE: (236, 200, 128), SKIN: (140, 128, 112), EYE: (20, 14, 20), CLAW: (216, 200, 170), GLEAM: (255, 246, 221)})
