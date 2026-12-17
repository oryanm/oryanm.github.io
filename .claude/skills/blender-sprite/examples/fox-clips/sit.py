"""The sit: from the first frame of the walk to the seated fox. Coordinates are right, forward, up.

Frame 0 is the walk's own frame 0, the picture that would follow a whole loop. The near forepaw has just landed ahead
of the body, and it never moves again. The rest follows a fox on film (refs/NOTES.md): the body rolls up over that
paw, the far forepaw squares up beside it, the hind feet step in under the body one after the other, the haunches
fold and drop, the back tips up, and the tail comes round last.

Every volume runs from its ring on the standing fox to its ring on the seated one, so both ends are exact. Between
them, joints carry the volumes: each clip frame sets the joints, and the rings follow.
"""
from sprite3d import *
import coat
import parts
import walk
from math import degrees, sqrt

FRAMES = 14
END = FRAMES-1


# ---------------------------------------------------------------- time
def ease(a, b, t):
    u = np.clip((t-a)/(b-a), 0., 1.)
    return u*u*(3-2*u)


def keys(t, *rows):
    """A smooth curve through (frame, value) rows. Flat past the last one, and it leaves the first at `rows[0][2]` a frame."""
    x = np.array([r[0] for r in rows], float)
    y = np.array([r[1] for r in rows], float)
    m = np.gradient(y, x) if len(x) > 2 else np.zeros(2)
    m[0], m[-1] = rows[0][2] if len(rows[0]) > 2 else 0., 0.
    for i in range(1, len(x)-1):        # no overshoot past a key where the curve turns
        if (y[i]-y[i-1])*(y[i+1]-y[i]) <= 0:
            m[i] = 0.
    if t <= x[0]:
        return float(y[0])
    if t >= x[-1]:
        return float(y[-1])
    i = int(np.searchsorted(x, t)-1)
    h = x[i+1]-x[i]
    u = (t-x[i])/h
    return float((1+2*u)*(1-u)**2*y[i]+u*(1-u)**2*h*m[i]+u*u*(3-2*u)*y[i+1]+u*u*(u-1)*h*m[i+1])


def lerp(a, b, u):
    return np.asarray(a)*(1-u)+np.asarray(b)*u


def pitch(a):
    """Nose up by `a` radians, for row vectors."""
    c, s = np.cos(a), np.sin(a)
    return np.array([[1, 0, 0], [0, c, s], [0, -s, c]])


# ---------------------------------------------------------------- the two ends
class Part:
    def __init__(self, rings, code, data, kind=0):
        self.rings, self.code, self.data, self.kind = rings, code, data, kind


NEAR_PAW = np.array([2.8, 10+walk.foot(0)[0]])          # where the walk plants it
SEAT = yaw(5)                                           # the seated model's own turn, for row vectors
_stand, _ = parts.standing()
_sit = parts.sitting()
# A whole number of pixels, 7 left and 3 down, so the seated fox keeps the pixels it was approved with. It puts the
# seated forepaw .27 from the planted one, and PLANT takes that out.
_right, _down = .846*2**-.5, .846*2**-.5*sin(radians(27))
SHIFT = np.array([(3/_down-7/_right)/2, (3/_down+7/_right)/2, 0.])
_paw = _sit['foreR'][:12].mean(axis=(0, 1))
PLANT = np.array([*NEAR_PAW, 0])@SEAT.T-SHIFT@SEAT.T-[*_paw[:2], 0]
_sit['foreR'] = _sit['foreR']+(1-np.clip(_sit['foreR'].mean(axis=1)[:, 2]/12, 0, 1))[:, None, None]*PLANT


def seated(p):
    return p@SEAT+SHIFT


def walked(p, t=0.):
    return walk.pose(p.reshape(-1, 3), t)[0].reshape(p.shape)


A = {n: walked(r) for n, r in _stand.items()}           # standing, in the walk's first frame
B = {n: seated(r) for n, r in _sit.items()}
REST_A, REST_B = _stand, _sit                           # the same rings where the coat rules expect them
mid = lambda rings: rings.mean(axis=1)

NECK_REST = np.array([0, 17.85, 25.32])
NECK_A = NECK_REST+[.21*sin(-1), .28*cos(-.8), .35*cos(1.64)]   # the walk moves the head this far at phase 0
NECK_B = seated(np.array([0, 5.74, 32.05]))
SHOULDER = 36                                           # the torso ring over the forelegs
SHOULDER_A, SHOULDER_B = mid(A['torso'])[SHOULDER], mid(B['torso'])[SHOULDER]
NOD_A = .039*sin(-2.22)                                 # the walk's nod at phase 0, about (17.8, 25)


def head_space(p, turn, neck):
    return ((p-neck)@turn.T)/parts.HEAD_SCALE


def local(rings, turns=None):
    """Each ring about its own centre, turned back by its joint."""
    off = rings-mid(rings)[:, None]
    return off if turns is None else np.array([o@t.T for o, t in zip(off, turns)])


# ---------------------------------------------------------------- the spine
def chain(points):
    d = np.diff(points[:, 1:], axis=0)
    return np.hypot(*d.T), np.unwrap(np.arctan2(d[:, 1], d[:, 0]))


def spine(shoulder, bend, arch):
    """Rings of the torso hung from the shoulder. `bend` runs from 0, level, to 1, seated, for each ring."""
    a, b = A['torso'], B['torso']
    (la, ta), (lb, tb) = chain(mid(a)), chain(mid(b))
    joint = (bend[1:]+bend[:-1])/2
    n = len(ta)
    hump = np.sin(np.linspace(0, 2*pi, n))*arch         # the loin rises, the rump tucks under
    length, angle = lerp(la, lb, joint), lerp(ta, tb, joint)+hump
    step = np.column_stack([length*np.cos(angle), length*np.sin(angle)])
    yz = np.vstack([[0, 0], np.cumsum(step, axis=0)])
    yz += shoulder[1:]-yz[SHOULDER]
    x = lerp(mid(a)[:, 0]-SHOULDER_A[0], mid(b)[:, 0]-SHOULDER_B[0], bend)+shoulder[0]
    centre = np.column_stack([x, yz])
    turns = [pitch(v*pi/2+h) for v, h in zip(bend, np.interp(np.arange(n+1), np.arange(n)+.5, hump))]
    flat = [pitch(pi/2)]*(n+1)
    b_turned = np.roll(local(b)[:, ::-1], 1, axis=1)    # the two lofts wind opposite ways round
    off = lerp(local(a), local(b_turned+mid(b)[:, None], flat), bend[:, None, None])
    return centre, turns, np.array([o@t for o, t in zip(off, turns)])+centre[:, None]


def wind(rings):
    """Number the points of a ring the other way round, to match a ring that the sit turns upright."""
    return np.roll(rings[:, ::-1], 1, axis=1)


# ---------------------------------------------------------------- limbs
def strut(a, b, along, ends_a, ends_b, ends, f):
    """Volumes slung between two joints. `along` is 0 at the first joint and 1 at the second."""
    v = np.asarray(along)[:, None]
    base = lambda e: lerp(e[0], e[1], v)
    centre = base(ends)+lerp(mid(a)-base(ends_a), mid(b)-base(ends_b), f)
    return lerp(local(a), local(b), f)+centre[:, None]


HIP, KNEE, HOCK, ANKLE = [np.array(v, float) for v in ((-11., 21.5), (-8.66, 13.7), (-12.85, 6.9), (-10.5, 1.5))]


def hind(side, paw, hip, lean, splay, fold):
    """The hind leg as a tube over three bones. `lean` is how far the hock falls back behind the paw, in degrees.
    `fold` shortens the two upper bones, which keeps the knee inside the haunch that takes over from them."""
    name = 'hind'+side
    rest = _stand[name]
    c = mid(rest)
    h = c[:, 2]
    bone = np.array([np.linalg.norm(HOCK-ANKLE), np.linalg.norm(KNEE-HOCK), np.linalg.norm(HIP-KNEE)])
    bone[1:] *= 1-.5*fold

    def joints(paw, hip, lean):
        ankle = paw[1:]+ANKLE-[-10, 0]
        hock = ankle+bone[0]*np.array([-sin(radians(lean)), cos(radians(lean))])
        to = hip-hock
        d = min(np.linalg.norm(to), (bone[1]+bone[2])*.995)
        u = to/np.linalg.norm(to)
        along = (bone[1]**2-bone[2]**2+d*d)/(2*d)
        out = sqrt(max(0., bone[1]**2-along**2))
        knee = hock+u*along+np.array([u[1], -u[0]])*out    # the stifle points forward
        return ankle, hock, knee, hock+u*d

    def angle(p, q):
        return np.arctan2(q[1]-p[1], q[0]-p[0])
    now, was = joints(paw, hip, lean), (ANKLE, HOCK, KNEE, HIP)
    turns = [0.]+[angle(now[i], now[i+1])-angle(was[i], was[i+1]) for i in range(3)]
    turns = [(t+pi) % (2*pi)-pi for t in turns]
    s1, s2, s3 = [ease(a, b, h) for a, b in ((1.4, 3.2), (5.2, 8.6), (11.8, 15.6))]
    share = np.array([1-s1, s1*(1-s2), s2*(1-s3), s3])
    yz = np.zeros((len(h), 2))
    for w, t, origin, at in zip(share, turns, (np.array([-10., 0]), ANKLE, HOCK, KNEE), (paw[1:], *now[:3])):
        r = c[:, 1:]-origin
        yz += w[:, None]*(at+np.column_stack([r[:, 0]*cos(t)-r[:, 1]*sin(t), r[:, 0]*sin(t)+r[:, 1]*cos(t)]))
    angles = sum(w*t for w, t in zip(share, turns))
    reach = ease(.65, 20.5, h)
    x = (c[:, 0]+lerp(paw[0]-np.sign(paw[0])*2.8, splay, reach))*(1-.4*fold*ease(12, 19, h))
    return np.column_stack([x, yz]), angles


# ---------------------------------------------------------------- the tail
TAIL_A = curve(np.arange(9)[:, None], 10)[:, 0]
TAIL_TO = [0, 1, 2.1, 3.4, 5, 6.4, 7.5, 8.8, 10]        # the seated brush's row for each standing one
_tail_rows = np.interp(np.linspace(0, 8, 81), np.arange(9), TAIL_TO)
_tb = curve(parts.BRUSH, 12)
_tail_b = np.column_stack([np.interp(_tail_rows, np.linspace(0, 10, 121), col) for col in _tb.T])
_fan = norm(np.gradient(_tail_b[:, :2], axis=0))
REST_B['tail'] = np.array([xyz(x-w*ty*C, y+w*tx*C, z+h*S) for (x, y, z, w, h), (tx, ty) in zip(_tail_b, _fan)])
B['tail'] = seated(REST_B['tail'])


def heading(points):
    """Length, compass turn from straight back, and climb of each step along the tail."""
    d = np.diff(points, axis=0)
    flat = np.hypot(d[:, 0], d[:, 1])
    return np.linalg.norm(d, axis=1), np.unwrap(np.arctan2(d[:, 0], -d[:, 1])), np.arctan2(d[:, 2], flat)


def tail(root, curl, drop, droop, floor):
    a, b = A['tail'], B['tail']
    (la, ha, ca), (lb, hb, cb) = heading(mid(a)), heading(mid(b))
    n = len(la)
    j = (curl[1:]+curl[:-1])/2
    k = (drop[1:]+drop[:-1])/2
    length, turn, climb = lerp(la, lb, j**3), lerp(ha, hb, j), lerp(ca, cb, k)-droop
    step = np.column_stack([np.sin(turn)*np.cos(climb), -np.cos(turn)*np.cos(climb), np.sin(climb)])*length[:, None]
    centre = np.vstack([root, root+np.cumsum(step, axis=0)])

    def frames(h, c):
        h, c = [np.interp(np.arange(n+1), np.arange(n)+.5, v) for v in (h, c)]
        along = np.column_stack([np.sin(h)*np.cos(c), -np.cos(h)*np.cos(c), np.sin(c)])
        across = np.column_stack([np.cos(h), np.sin(h), 0*h])
        return np.stack([across, along, np.cross(across, along)], axis=1)
    off_a = np.einsum('nki,nji->nkj', local(a), frames(ha, ca))
    off_b = np.einsum('nki,nji->nkj', local(b), frames(hb, cb))
    off = lerp(off_a, off_b, curl[:, None, None])
    under = abs(off[:, :, 2]).max(axis=1)*.95-centre[:, 2]
    centre[:, 2] += floor*np.where(under > 1, under, np.clip(under+1, 0, None)**2/4)    # it lies on the ground
    return np.einsum('nkj,nji->nki', off, frames(turn, climb))+centre[:, None]


# ---------------------------------------------------------------- one frame
class Pose:
    pass


def sit(frame, shut=0, ear=0., twitch=0.):
    """One frame. The last three move the seated fox: closed eyes, the near ear's swing and the tail tip's lift, in degrees."""
    t = float(frame)
    p = Pose()
    p.seat, p.shut = SEAT, shut

    # Where each joint is. The planted forepaw is the fixed point that the body moves over.
    far_a, far_b = np.array([-2.8, 10+walk.foot(.5)[0], 0]), seated(np.array([-2.64, 8.59, 0]))
    far = lerp(far_a, far_b, ease(1.2, 5, t))
    far[2] = 3.4*sin(pi*np.clip((t-1.2)/3.8, 0, 1))**1.5
    roll = SHOULDER_B-SHOULDER_A
    shoulder = SHOULDER_A+[lerp(0, roll[0], ease(0, 8, t)),
                           keys(t, (0, 0, 2.2), (2, 3.6), (4, 5.4), (6, 5.8), (9, 4.8), (11.5, roll[1]), (END, roll[1])),
                           keys(t, (0, 0), (2.5, -.7), (5, -.3), (9.5, roll[2]+.3), (12, roll[2]), (END, roll[2]))]
    nose = NECK_B-NECK_A
    neck = NECK_A+[lerp(0, nose[0], ease(0, 8, t)),
                   keys(t, (0, 0, 2.), (2, 2.7), (4, 3.3), (7, 1.6), (10, nose[1]-.3), (12, nose[1]), (END, nose[1])),
                   keys(t, (0, 0), (2.5, -1.2), (4.5, -.6), (9.5, nose[2]+.5), (12, nose[2]), (END, nose[2]))]
    tilt = keys(t, (0, 1+degrees(NOD_A)), (3, -3.), (6, 1.), (10, 7.), (END, 6.))
    p.head = parts.nod(tilt, -6)@yaw(-2*ease(3, 11, t))
    p.neck = neck
    bow = ease(2, 11, t)                                # how far the front half has changed shape

    # The back tips up from the shoulder. The rump leads and the withers follow.
    lag = np.linspace(0, 1.2, 49)
    bend = ease(2.2+lag, 10.2+lag, t)
    arch = radians(20)*sin(pi*np.clip((t-.5)/9.5, 0, 1))**2
    centre, turns, torso = spine(shoulder, bend, arch)

    # The hips ride on the torso.
    ring = 12
    stood, sat = np.array([0, 1., 2.2]), np.array([0, 3.2, -.4])     # along the back and out of it
    hip = centre[ring]+lerp(stood, sat, ease(2, 6, t))@turns[ring]

    p.parts = []
    p.paws = {'foreR': (*NEAR_PAW, 0.), 'foreL': tuple(far)}

    def add(rings, code, rest_a, rest_b, kind=0):
        data = np.concatenate([rest_a, rest_b, head_space(rest_b, parts.nod(6, -13), np.array([0, 5.74, 32.05]))], axis=2)
        p.parts.append(Part(rings, code, data, kind))

    add(torso, 1, REST_A['torso'], wind(REST_B['torso']))
    along = np.linspace(0, 1, 31)
    ends = (SHOULDER_A, NECK_A), (SHOULDER_B, NECK_B), (shoulder, neck)
    add(strut(A['neck'], B['neck'], along, *ends, bow), 1, REST_A['neck'], REST_B['neck'], coat.NECK)
    # The bib and the rear locks have no match on the standing fox. They grow out of its neck.
    hidden = {'bib': REST_B['bib']*[.5, .5, .62]+[0, 10.3, 7.2]}
    for s in 'LR':
        for i in (4, 5):
            r = REST_B[f'lock{i}{s}']
            hidden[f'lock{i}{s}'] = (r-mid(r).mean(0))*[.4, .4, .6]+[np.sign(mid(r).mean(0)[0])*2.6, 13.2, 23]
    for n in ['bib']+[f'lock{i}{s}' for s in 'LR' for i in range(6)]:
        rest = hidden.get(n, REST_A.get(n))
        a = walked(rest) if n in hidden else A[n]
        z = mid(REST_B[n])[:, 2]
        add(strut(a, B[n], np.clip((z-21.8)/10.25, 0, 1), *ends, bow), 4, rest, REST_B[n])

    for s, side in (('L', -1), ('R', 1)):
        # Forelegs: from the paw, which the ground holds, to the shoulder.
        n = 'fore'+s
        was, will = (NEAR_PAW, NEAR_PAW) if side > 0 else (far_a[:2], far_b[:2])
        paw = np.array([*NEAR_PAW, 0.]) if side > 0 else far
        reach = ease(.65, 20.5, mid(REST_A[n])[:, 2])
        leg = strut(A[n], B[n], reach, (np.array([*was, 0]), SHOULDER_A), (np.array([*will, 0]), SHOULDER_B),
                    (paw, shoulder), bow)
        add(leg, 3, REST_A[n], REST_B[n])

        # Hind legs: a step in under the body, then a fold.
        n = 'hind'+s
        stride, lift, _ = walk.foot(.25 if side > 0 else .75)
        start = np.array([side*2.8, -10+stride, lift])
        land = seated(np.array([side*5.2, 3.9, 0]))
        lift0, down = (3.6, 7.2) if side > 0 else (-2.6, 4.6)
        swing = ease(lift0, down, t)
        begun = ease(lift0, down, 0)
        foot = lerp(start, land, (swing-begun)/(1-begun))
        u = np.clip((t-lift0)/(down-lift0), 0, 1)
        foot[2] = 3.6*sin(pi*u)**1.3
        p.paws[n] = tuple(foot)
        lean = 24-14*np.exp(-((t-lift0-.3)/1.3)**2)*(side > 0)+58*ease(down-1.2, 10.6, t)
        splay = lerp(0, side*1.6, ease(3, 10, t))
        fold = ease(3, 8, t)
        c, angles = hind(s, foot, hip[1:], lean, splay, fold)
        if t == 0:
            _first[s] = mid(A[n])-c, angles
        gap, turned = _first[s]
        c = c+gap*(1-ease(0, 4, t))
        turns_now = [pitch(v) for v in angles]
        off = local(A[n], [pitch(v) for v in turned])
        high = mid(REST_A[n])[:, 2]
        thin = 1-fold*(.5*ease(8, 12, high)+.25*ease(15, 20, high))
        tube = np.array([o@r for o, r in zip(off, turns_now)])*thin[:, None, None]+c[:, None]
        add(tube, 2, REST_A[n], REST_A[n], coat.LEG)

        # The haunch swells out of the thigh as the leg folds, and the hock's pad out of the paw.
        n = 'haunch'+s
        grow = ease(2.5, 10.4, t)
        pick = np.linspace(38, 58, 37).astype(int)
        thigh = (tube[pick]-mid(tube[pick])[:, None])*.85+mid(tube[pick])[:, None]
        ride = centre[ring]-mid(B['torso'])[ring]
        add(lerp(thigh, B[n]+ride, grow), 2, REST_A['hind'+s][pick], REST_B[n], coat.HAUNCH)
        n = 'foot'+s
        flat = ease(6, 10.6, t)
        pad = B[n]-land
        small = pad*[.55, .5, .5]+[0, 0, .3]
        add(lerp(small, pad, flat)+foot, 2, REST_A['hind'+s][:1].mean(axis=1)+REST_B[n]*0, REST_B[n], coat.FOOT)

    # The brush hangs off the sacrum, falls with it, then sweeps round over the ground.
    q = np.linspace(0, 1, 81)
    curl = ease(4+1.2*q, 11+2*q, t)
    drop = ease(1.5+1.5*q, 8+2*q, t)
    mids = (q[1:]+q[:-1])/2
    droop = radians(30)*(1-mids*.35)*sin(pi*np.clip((t-1.5)/9, 0, 1))-radians(24)*mids*np.exp(-((t-9.8)/1.4)**2)
    root_a = (mid(A['tail'])[0]-mid(A['torso'])[ring])
    root_b = (mid(B['tail'])[0]-mid(B['torso'])[ring])@pitch(pi/2).T
    root = centre[ring]+lerp(root_a, root_b, bend[ring])@turns[ring]
    droop = droop-radians(twitch)*ease(.58, .88, mids)
    add(tail(root, curl, drop, droop, ease(0, 4, t)*(1-ease(10.5, END, t))), 9, REST_A['tail'], REST_B['tail'])

    for n, code, r in parts.head():
        stood = r*parts.HEAD_SCALE@parts.nod(1, -6)+NECK_REST
        miss = walked(stood)-(r*parts.HEAD_SCALE@parts.nod(1+degrees(NOD_A), -6)+NECK_A)
        moved = parts.flicked(r, 1, ear) if n == 'earR' else r
        rings = moved*parts.HEAD_SCALE@p.head+neck+miss*(1-ease(0, 4, t))
        b = r*parts.HEAD_SCALE@parts.nod(6, -13)+[0, 5.74, 32.05]
        p.parts.append(Part(rings, code, np.concatenate([stood, b, r], axis=2)))

    p.coat = float(ease(2, 10.5, t))
    p.spots = np.array(list(coat.SPOTS.values()))
    p.spots[2] = parts.flicked(p.spots[2:], 1, ear)[0]
    return p


_first = {}


# The seated fox, then a blink, two ends of an ear flick and a twitch that runs through the tail tip.
IDLE = [{}, {'shut': 1}, {'ear': 22.}, {'ear': -10.}, {'twitch': 10.}, {'twitch': 24.}, {'twitch': 15.}]


def idle(frame):
    return sit(END, **IDLE[frame])


sit(0)
