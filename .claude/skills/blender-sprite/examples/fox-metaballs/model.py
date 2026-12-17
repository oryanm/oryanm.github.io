"""A sitting fox from metaballs: the balls give the soft masses, and swept shapes give the snout and ears."""
from sprite3d import *

# Fox space: +x is the nose, +y the fox's left, z up.
FUR, CREAM, DARK, NOSE, EYE = 1, 2, 3, 4, 5
TORSO, HEAD, LEG_N, LEG_F, HAUNCH_N, HAUNCH_F, TAIL, EAR_N, EAR_F = range(1, 10)
neck = np.array([2.5, 0, 22])
head = np.array(Matrix.Rotation(radians(-12), 3, 'Z') @ Matrix.Rotation(radians(4), 3, 'Y'))

def on_head(v):
    return np.asarray(v, float)@head.T+neck

# Legs and tail are separate groups, so they can't web into the chest.
body, legs, tail = Metaballs(), Metaballs(), Metaballs()
body.ellipsoid((.3, 0, 12), (3.2, 3, 5.6), TORSO, (0, 20, 0), .97)
body.ellipsoid((2.3, 0, 13), (2.2, 2.8, 4.8), TORSO, (0, 16, 0), .97)
body.ellipsoid((2.4, 0, 8.2), (1.7, 2, 2.6), TORSO, k=.95)
body.ellipsoid((1.4, 0, 18.4), (2.7, 2.8, 3), TORSO, k=.95)
body.ellipsoid((0, 0, 20.2), (2.3, 2.5, 2.4), TORSO, k=.92)
body.ellipsoid((2.9, 0, 17.4), (1.8, 2.3, 2.4), TORSO, k=.95)
body.ellipsoid((-2.3, 0, 9.4), (2.9, 2.9, 3.6), TORSO, k=.95)
body.ellipsoid((-3.7, 0, 4.4), (2.9, 3.1, 4), TORSO, k=.95)
body.ellipsoid(on_head((0, 0, 0)), (2.9, 2.6, 2.5), HEAD, k=.97)
body.ellipsoid(on_head((-.6, 0, .6)), (2.3, 2.3, 2.2), HEAD, k=.9)
for side, haunch, leg in [(1, HAUNCH_N, LEG_N), (-1, HAUNCH_F, LEG_F)]:
    body.ellipsoid((-1.8, 2.7*side, 4.8), (4.3, 2.7, 4.4), haunch, (0, -12, 0), .95)
    body.chain([(-3.2, 2.9*side, 1.2, 1.05), (-.5, 3*side, .9, .95), (2.3, 3*side, .75, .8)], haunch)
    body.ellipsoid(on_head((-.1, 2*side, -1.2)), (1.5, 1.05, 1.15), HEAD, (0, 20, 0), .95)
    y = 1.7*side
    legs.chain([(2.1, y*1.15, 11, 1.6), (2.8, y, 8, 1.1), (3.25, y, 4.5, .85), (3.55, y, 1.4, .78), (3.9, y, .7, .82)], leg)
    legs.ellipsoid((4.25, y, .64), (1.35, .9, .66), leg, k=.95)
tail.chain([(-5.2, .6, 3.4, 1.5), (-6.7, 2.4, 2.6, 2), (-6.3, 4.7, 2.3, 2.4), (-4, 6.1, 2.3, 2.6),
            (-.8, 6.6, 2.2, 2.55), (2.2, 6.1, 2, 2.25), (4.4, 4.7, 1.7, 1.8), (5.7, 3.1, 1.3, 1.15)], TAIL, .33)

fox = Sculpt()
for balls in (body, legs, tail):
    balls.add_to(fox)

t = np.linspace(0, 1, 19)[:, None]
width, height, low = 1.6-1.15*t, 1.42-.87*t**1.15, -.45-.5*t
y, z = np.sign(C)*abs(C)**(2/2.6), np.sign(S)*abs(S)**(2/2.6)
fox.sweep(list(on_head(xyz(.8+5*t, width*y*(1-.28*np.maximum(z, 0)), low+height*z))), HEAD)
for side, part in [(1, EAR_N), (-1, EAR_F)]:
    base, tip = np.array([-.5, 1.6*side, 1.5]), np.array([-1, 3.05*side, 6.3])
    up = norm(tip-base)
    front = yaw(32*side)@[1, 0, 0]
    front = norm(front-up*(front@up))
    across = np.cross(up, front)
    rings = []
    for u in np.linspace(0, 1, 15):
        cup = np.where(S > 0, -.35*(1-u)*S*S, 0)
        rings.append(on_head(base+(tip-base)*u+np.outer(C*(1.85*(1-u)**.85+.22), across)
                             + np.outer((.72*(1-u)+.26)*S+cup, front)))
    fox.sweep(rings, part)

V = np.asarray(fox.V)
V[:, 2] = np.maximum(V[:, 2], 0)
foot = V[V[:, 2] < 1]
centre = np.array([*(foot.min(axis=0)+foot.max(axis=0))[:2]/2, 0])
turn = yaw(-90)
fox.V = (V-centre)@turn.T
skin = fuse(fox, voxel=.15, smooth=.5, iterations=6)

def mark(hit, part, normal):
    p, n = hit@turn+centre, normal@turn
    h, hn = (p-neck)@head, n@head
    m = np.full(len(p), FUR)
    x, y, z = p.T
    hx, hy, hz = h.T
    m[(part == TORSO) & (x > 1) & (abs(y) < np.where(z > 10, 2.4, 1.9)) & (n[:, 0] > -.05) & (z > 5) & (z < 20.8)] = CREAM
    m[(part == HEAD) & (hz < -.7) & (hx > -1.6)] = CREAM
    snout = (part == HEAD) & (hx > 1.4)
    u = np.clip((hx-.8)/5, 0, 1)
    m[snout] = FUR
    m[snout & (hz < -.45-.5*u)] = CREAM
    m[snout & (hx > 5.25) & (hz > -.7-.5*u)] = NOSE
    m[(part == HEAD) & (((hx-2.05)/.62)**2+((hz-.35)/.36)**2 < 1) & (abs(hy) > .8)] = EYE
    m[((part == LEG_N) | (part == LEG_F)) & (z < 8.6)] = DARK
    m[((part == HAUNCH_N) | (part == HAUNCH_F)) & (z < 1.9) & (x > -2.6)] = DARK
    m[(part == TAIL) & (x > 3.4)] = CREAM
    ear = (part == EAR_N) | (part == EAR_F)
    facing = (hn*np.where((hy > 0)[:, None], yaw(32)@[1, 0, 0], yaw(-32)@[1, 0, 0])).sum(axis=1)
    m[ear & (facing > .75) & (hz > 2.2) & (hz < 3.9)] = CREAM
    m[ear & ((hz > 5) | ((facing < -.15) & (hz > 3.4)))] = DARK
    return m

render(skin, mark, frame=(64, 56), pivot=(32, 42), scale=1.3, elev=30, ao_distance=4.6)
