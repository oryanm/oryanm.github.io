"""The fox's fur and markings. Every rule reads rest coordinates, so the coat travels with the body.

The standing and the sitting fox have their own rules for the bib, the stockings and the tail tip. Each rule is a
signed field, positive inside the marking, and `w` blends one field into the other. A colour edge then creeps from
its place on one fox to its place on the other, instead of jumping.
"""
import numpy as np

NECK, LEG, FOOT, HAUNCH = 1, 2, 3, 4     # `kind` of a volume, where its part code alone is too coarse


def both(*fields):
    return np.minimum.reduce(np.broadcast_arrays(*fields))


def either(*fields):
    return np.maximum.reduce(np.broadcast_arrays(*fields))


def only(where, field):
    return np.where(where, field, -3.)


def ripples(a, b, h, w):
    """How far the fur lifts the skin. Directional ripples form locks rather than isotropic noise."""
    cheek = np.exp(-((h[:, 2]+1.8)/2.8)**4-((h[:, 1]-.1)/4)**4)*np.clip((abs(h[:, 0])-4)/2, 0, 1)
    ruff = np.sin(h[:, 2]*4-.9*abs(h[:, 0])+np.sin(h[:, 1]*1.2))*.66+.34*np.sin(h[:, 2]*6.5+1.4*h[:, 0])

    def lift(p, mane, brush, grain):
        x, y, z = p.T
        flow = 2.75*x+.9*y+.56*z+1.2*np.sin(.83*x+.48*z)
        flick = np.sin(flow)*.55+np.sin(1.61*flow+.84*y)*.26+.19*np.sin(x*5+y*3-z*.95)
        return .118*mane*flick+.081*brush*grain

    x, y, z = a.T
    out = (1-w)*lift(a, np.exp(-((z-20)/6)**4)*np.clip((y-10)/5, 0, 1), np.clip((-y-16)/5, 0, 1),
                     .49*np.sin(3.6*x+.53*y+.87*z)+.31*np.sin(2.6*z-.7*y+np.sin(.62*x)))
    x, y, z = b.T
    out += w*lift(b, np.exp(-((z-21)/7.8)**4)*np.clip((y-3)/4, 0, 1),
                  np.clip((np.hypot(x, y)-10)/2.8, 0, 1)*np.clip((9-z)/3, 0, 1),
                  np.sin(z*3.8+.6*y+.52*x+np.sin(.78*x))*.7+.3*np.sin(z*6.1-.84*x))
    return out+.081*cheek*ruff


def standing(p, part, kind):
    x, y, z = p.T
    grain = .26*np.sin(3*x+.84*z)+.19*np.sin(4*y-1.07*z+x*.39)
    width = np.interp(z, [12, 14, 17, 21, 25, 27], [.6, 2.6, 4.35, 5, 4.21, 2])
    cream = either(
        only(part <= 4, both(y-13.5-grain, width+grain-abs(x), 26-z, z-12)),
        only((part == 1) & (kind != NECK), both(12.62+.6*np.cos(y*.36)+grain-z, 4.3-abs(x))),
        only(part == 9, -36.5+.44*np.sin(2.1*z-.51*x)+.48*np.sin(x*2)+.28*(z-8)-y))
    dark = either(
        only(part == 3, 8.07+.48*np.sin(1.42*x)+grain-z),
        only(part == 2, 6.72+.52*np.sin(x*.92)+grain-z))
    return cream, dark


def sitting(p, part, kind):
    x, y, z = p.T
    locks = .28*np.sin(3.1*x+.7*z)+.21*np.sin(4*y-1.22*z+.31*x)
    width = np.interp(z, [11, 14, 19, 24, 28, 31], [.6, 2.6, 4.83, 5.18, 4.92, 3.35])
    cream = either(
        both(z-11.2, 30.3-z, y-6.2-.075*abs(z-22), width+locks-abs(x)),
        only(part == 4, both(y-7.42-locks*.64, 29.7-z)),
        only(kind == HAUNCH, both(11.9-.55*(abs(x)-6)**2+locks-z, y-3-.36*(z-6)-locks)),
        only(part == 9, both(y-9, 7.95+.41*(y-14)+.21*(z-3)+.54*np.sin(y*2.5-z)+.21*np.sin(4*z)-x)))
    dark = either(
        only(part == 3, 7.65-.49*(y-7)+.72*np.sin(1.35*x)+locks-z),
        only(kind == FOOT, 1.))
    return cream, dark


SPOTS = {'near': (3.35, 4.16, .65), 'far': (-3.35, 4.16, .65), 'ear': (5.15, -1.2, 6.5)}    # in head space, for sprite.mjs
FAR = {2: 13, 5: 14, 11: 15, 12: 16}     # the same colours on the far side of the face, where 1x has no room for them
LINING = 17                              # the white in the near ear


def head(m, h, part, shut=0.):
    """The face, the ears, the nose and the eyes. `shut` from 0 to 1 draws the lids together."""
    hx, hy, hz = h.T
    u = abs(hx)
    face = (part == 5) | (part == 7) | (part == 6)
    limit = np.interp(hy, [-6, -2, 1, 3.6, 5.7, 7, 10.5], [-3.7, -1.44, -.61, -.49, -1.09, -1.49, -1.78])
    m[face & (hz < limit+.12*np.sin(3*hy+hz)+.09*np.sin(u*4)+.82*np.clip((u-5.6)*.38, 0, 1))] = 2
    m[face & (hy > 5.4) & (abs(hz-(-2.07-.44*np.sin((hy-5.4)*.64))) < .13)] = 3
    m[(part == 6) | ((hy > 9.4) & (hz > -1.87) & face)] = 4
    ear = part == 8
    across = u-(4.5+.308*(hz-4.5))
    inside = hy+.92+.117*(hz-4.5)+.32*across
    m[ear & ((inside < -.3) | (hz > 9.71))] = 3
    m[ear & (inside >= -.3) & (abs(across) < (10.55-hz)*.378) & (hz > 4.98)] = 10
    m[ear & (inside >= -.3) & (abs(across) < (8.85-hz)*.25) & (hz > 4.9)] = 2
    # Sloping eyelid and small amber iris painted in local surface coordinates.
    t = .74*(u-3.35)-.73*(hy-4.16)
    v = hz-.65-.285*t
    eye = face & (hy > 2) & (hy < 6) & (u > 1.4)
    m[eye & ((t/1.61)**2+((v+.5*shut)/(.72*(1-.6*shut)))**2 < 1)] = 5
    if shut < .5:
        m[eye & ((t/.78)**2+(v/.52)**2 < 1)] = 11
        m[eye & (((t+.15)/.36)**2+(v/.55)**2 < 1)] = 5
        m[eye & (((t+.42)/.22)**2+((v-.24)/.19)**2 < 1)] = 12
    far = (face & (hx < -3.2)) | (ear & (hx < 0))
    for near, code in FAR.items():
        m[far & (m == near)] = code
    m[ear & (m == 2)] = LINING
    return m


def paint(a, b, h, part, kind, w, shut=0.):
    (c0, d0), (c1, d1) = standing(a, part, kind), sitting(b, part, kind)
    w = np.where(kind == LEG, 0., np.where(kind == HAUNCH, w**5, w))    # the thigh's white waits until there is room for it
    m = np.ones(len(a), int)
    m[(1-w)*c0+w*c1 > 0] = 2
    dark = (1-w)*d0+w*d1 > 0
    m[dark & (part != 2)] = 3
    m[dark & (part == 2) & ((1-w)*c0+w*c1 <= 0)] = 3
    return head(m, h, part, shut)
