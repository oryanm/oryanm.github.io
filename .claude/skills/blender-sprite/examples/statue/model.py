"""A water-bearer on a fluted plinth: separate hard-edged volumes, seen by two cameras.

The plinth keeps the garden's 30 degrees, so its base sits on the tiles. The figure is seen from 15 degrees, because
from 30 an upright head is a squashed blob. sprite.mjs lays the figure over the plinth.
"""
from sprite3d import *

MARBLE, CLAY, BRONZE = 1, 2, 3
material = {}
def part(code, m=MARBLE):
    material[code] = m
    return code

tall = 1/cos(radians(30))               # a height of 1 px on screen at 30 degrees
plinth = Sculpt()
steps = [15, 15, 15, 14, 12, 11, 11, 11, 11, 11, 11, 11, 11, 12, 13, 15, 15, 15, 15]
top = len(steps)*tall
def flutes(r, z, a):
    return r-.9*max(0, cos(a*16))**.6 if 5*tall < z < 12.5*tall else r
plinth.lathe([(.01, 0), *[(r, j*tall) for j, r in enumerate(steps)], (14.8, top), (.01, top)], part(1), shape=flutes, cols=192)

# The figure stands on z=0 and faces -y. The last step turns her toward the camera.
she = Sculpt()
def pleat(a, n, phase=0):
    c = cos(a*n+phase+.5*sin(a*2))
    return np.sign(c)*abs(c)**.6
def sway(z):
    return 1.6*np.sin(pi*np.clip(np.asarray(z)/52, 0, 1))**1.5
def cloth(profile, depth, code, shape, hem=None):
    start = len(she.V)
    she.lathe(profile, code, shape=shape, cols=200)
    v = np.array(she.V[start:])
    v[:, 1] *= depth
    if hem:
        v[:, 2] += hem(v)
    v[:, 0] += sway(v[:, 2])
    she.V[start:] = list(v)

def skirt(r, z, a):
    k = z/40
    knee = 2.6*max(0, cos(a-radians(-115)))**5*np.exp(-((k-.45)/.26)**2)
    return r+1.5*(1-.55*k)*pleat(a, 11)+knee
cloth([(10.4-3.6*k**.7, .2+k*40) for k in np.linspace(0, 1, 36)], .78, part(2), skirt)
she.ellipsoid((-3.4, -8.6, 1), (1.8, 2.6, 1.3), part(3))
she.ellipsoid((sway(34), 0, 34), (7, 5, 6), part(4))
she.ellipsoid((.6, 0, 48), (5.8, 3.6, 6), 4)
she.tube([((0, 0, 54), 2.3), ((0, -.3, 61), 2.1)], part(5))
def scallop(v):
    a = np.arctan2(v[:, 1], v[:, 0])
    c = np.cos(a*9+.9+.5*np.sin(a*2))
    return np.where(v[:, 2] < 31.2, .9-.9*np.sign(c)*abs(c)**.6+.22*v[:, 0], 0)
cloth([(9.8, 31), (9.1, 35), (8.1, 39.5), (7.6, 43), (8, 46), (8.5, 49.5), (8.4, 52.4), (7.4, 54.6), (5.4, 56.1), (3.4, 56.8), (2.4, 57)],
      .74, part(6), lambda r, z, a: r+1.1*np.clip((54-z)/6, 0, 1)*pleat(a, 9, .9), scallop)
she.tube([((x+sway(z), y, z), r) for x, y, z, r in [
    (-5.6, 1.5, 55.6, 2), (-4.6, -4.4, 52, 2.2), (-.6, -6.4, 46.2, 2.4), (4.6, -6.4, 40, 2.5),
    (8.8, -4, 35, 2.5), (10.2, -1.4, 29, 2.2), (10, -1, 21, 1.8)]], part(14), cols=32, twist=(.45, 4, .55))

# The head is 1.2 times life size, so the face keeps a few pixels at 1x.
big, middle = 1.2, np.array([0, -.4, 65])
look = np.array(Euler((radians(6), 0, radians(-70))).to_matrix())
def on_head(v):
    return middle+np.asarray(v, float)@look.T*big
def lump(at, radii, code, tip=0):
    she.ellipsoid(on_head(at), np.array(radii)*big, code, look@np.array(Matrix.Rotation(radians(tip), 3, 'X')))
lump((0, .5, .4), (4.3, 4.8, 5.2), part(7))
lump((0, -1.5, -1.4), (3.3, 3.5, 4.3), 7)
lump((0, -4.5, -.9), (.8, 1.3, 1.5), 7, -25)
lump((0, -3.2, -4.1), (1.7, 1.5, 1.4), 7)
crown = norm(np.array([0, .55, .83]))
e1, e2 = np.array([1, 0, 0]), np.cross(crown, [1, 0, 0])
a = np.arange(72)*2*pi/72
rings = []
for i in range(20):
    th = (.02+((.5+.12*np.sin(a))*pi-.02)*i/19)[:, None]
    d = crown*np.cos(th)+(np.outer(np.cos(a), e1)+np.outer(np.sin(a), e2))*np.sin(th)
    rings.append(on_head([0, .6, .6]+d*[4.9, 5.1, 5]*(1+.04*np.cos(17*a)[:, None]*np.minimum(1, th/.6))))
she.sweep(rings, part(8))
lump((0, 5.6, 1.2), (2.9, 2.6, 2.9), 8)
lean = np.array(Vector((0, 0, 1)).rotation_difference(Vector((0, .3, .95))).to_matrix())
fillet = np.diag([5.6, 5.9, 1.2])
she.lathe([(1, -.5), (1.06, 0), (1, .5)], part(9, BRONZE), on_head(np.array([0, .6, .6])+norm(np.array([0, .3, .95]))*2.2),
          look@lean@fillet)

axis = norm(np.array([.4, .15, .9]))
jar = np.array(Vector((0, 0, 1)).rotation_difference(Vector(axis)).to_matrix())
foot = np.array([10.6, 2.6, 60.2])-axis*8.7
she.lathe([(r*1.15, z*1.15) for r, z in [
    (.01, 0), (1.9, 0), (2, .7), (1.5, 1.5), (2.8, 3.2), (4.2, 5.4), (4.7, 7.6), (4.4, 9.6), (3.5, 11.2), (2.1, 12.6),
    (1.5, 13.6), (1.4, 15), (2.1, 15.6), (2.1, 16.4), (1.4, 16.6), (.01, 16.6)]], part(10, CLAY), foot, jar, cols=72)
for s in (-1, 1):
    she.tube([(foot+jar@[s*x, 0, z], r) for x, z, r in [(4.1, 12.2, .75), (5.5, 15, .7), (4.1, 17.2, .65), (1.8, 17, .6)]], 10)
she.tube([((6.8, 0, 52.8), 3), ((11.8, -1.2, 53.8), 2.7), ((16.4, -2.2, 56.6), 2.3), ((16.2, -1.6, 67.2), 1.9)], part(11))
she.ellipsoid((15.6, -1.8, 68.4), (2, 1.8, 2.4), 11)
she.tube([((-6.8, .2, 52.6), 3), ((-11.6, -.4, 43.4), 2.4), ((-16.4, -5.4, 41.4), 1.9)], part(12))
she.ellipsoid((-17.2, -6.2, 41.4), (2, 1.8, 1.4), 12)
she.lathe([(.01, -.8), (2.2, -.8), (3.8, .2), (4.5, 1.3), (4.1, 1.4), (2.2, .2), (.01, .2)], part(13, BRONZE),
          (-18.4, -7.6, 42.7), np.array(Euler((radians(14), radians(-12), 0)).to_matrix()), cols=72)
she.V = np.asarray(she.V)@yaw(24).T

render(join(plinth), material, frame=(66, 110), pivot=(33, 96.5), elev=30, layer='plinth')
render(join(she), material, frame=(66, 110), pivot=(33, 77.5), elev=15, layer='figure', landmarks={
    'eye': on_head((-1.6, -4.4, .6))@yaw(24).T})
