"""The garden fox, one frame of one clip.

animate.mjs runs this once for each frame with `--clip walk|sit|idle --frame N`.

The walk fuses the standing volumes once and moves that skin. The sit and the idle move the volumes themselves and
fuse them again for each frame, because the two ends of a sit have no skin in common. See sit.py for the motion.
"""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from sprite3d import *
import coat
import parts
import walk

CLIP, FRAME = arg('--clip', 'idle'), int(arg('--frame', '0'))
MIRROR = np.diag([1, -1, 1])            # the fox faces -y in the model, +y in its own space
COLORS = {1: (220, 97, 39), 2: (255, 239, 205), 3: (59, 44, 46), 4: (35, 27, 35), 5: (23, 13, 20),
          10: (164, 83, 56), 11: (243, 158, 54), 12: (255, 252, 221)}
COLORS |= {far: COLORS[near] for near, far in coat.FAR.items()} | {coat.LINING: COLORS[2]}


def settle(v):
    """Ease everything that would sink through the ground to just above it."""
    v[:, 2] = np.where(v[:, 2] < .21, .21*np.exp(np.minimum(0, v[:, 2]/.21-1)), v[:, 2])
    return v


def finish(body, mark, samples, paws, spots, shut=0):
    """Render the passes. `paws` is each paw's (x, y, lift) for the shadow and the checks, `spots` is coat.SPOTS posed."""
    render(body, mark, frame=(64, 56), pivot=(32, 42), scale=.846, elev=27, colors=COLORS, ao_samples=samples,
           landmarks={n: p@MIRROR for n, p in zip(coat.SPOTS, spots)})
    view = View((64, 56), (32, 42), .846, 27, (0, 0, 0))
    paws = {n: [*view.pixel(np.array([x, y, 0])@MIRROR), z] for n, (x, y, z) in paws.items()}
    (OUT/'motion.json').write_text(json.dumps(dict(paws=paws, shut=shut)))


def walking(t):
    turn, neck = parts.nod(1, -6), np.array([0, 17.85, 25.32])
    stacks, codes = parts.standing()
    fox = Sculpt()
    for rings, code in zip(stacks.values(), codes):
        fox.sweep(list(rings), code)
    for _, code, rings in parts.head():
        fox.sweep(list((rings*parts.HEAD_SCALE)@turn+neck), code)
    fox.V = np.asarray(fox.V)@MIRROR
    body = fuse(fox, voxel=.17, smooth=.88, iterations=26)

    def spaces(p):
        a = p@MIRROR
        return a, ((a-neck)@turn.T)/parts.HEAD_SCALE
    v = body.co
    a, h = spaces(v)
    body.co = settle(v+body.normals*coat.ripples(a, a, h, 0.)[:, None])
    moved, paws = walk.pose(body.co@MIRROR, t)
    body.pose(moved@MIRROR)

    def mark(points, part, normals):
        a, h = spaces(points)
        return coat.paint(a, a, h, part, np.zeros(len(a), int), 0.)
    spots = np.array(list(coat.SPOTS.values()))*parts.HEAD_SCALE@turn+neck
    finish(body, mark, 16, dict(zip(['foreR', 'foreL', 'hindR', 'hindL'], paws)), walk.pose(spots, t)[0])


def volumes(pose):
    """Fuse the posed volumes of a sit.Pose, with the coat's coordinates carried over from them."""
    fox, data = Sculpt(), []
    for part in pose.parts:
        fox.sweep(list(part.rings), part.code)
        data.append(np.concatenate([part.data, np.full((*part.rings.shape[:2], 1), part.kind)], axis=2).reshape(-1, 10))
    fox.V, fox.data = np.asarray(fox.V)@MIRROR, np.vstack(data)
    body = fuse(fox)

    def spaces(points):
        part, d, gap = body.carried(points)
        gap = gap@MIRROR                # how far the smoothing moved the skin off its volume
        return (d[:, :3]+gap, d[:, 3:6]+gap@pose.seat.T, d[:, 6:9]+gap@pose.head.T/parts.HEAD_SCALE,
                part, np.rint(d[:, 9]).astype(int))
    v = body.co
    a, b, h, _, _ = spaces(v)
    body.co = settle(v+body.normals*coat.ripples(a, b, h, pose.coat)[:, None])

    def mark(points, part, normals):
        a, b, h, part, kind = spaces(points)
        return coat.paint(a, b, h, part, kind, pose.coat, pose.shut)
    finish(body, mark, 48, pose.paws, pose.spots*parts.HEAD_SCALE@pose.head+pose.neck, pose.shut)


if CLIP == 'walk':
    walking(FRAME/walk.FRAMES)
else:
    import sit
    volumes(sit.sit(FRAME) if CLIP == 'sit' else sit.idle(FRAME))
