"""A sitting red fox: swept volumes fused into one skin, with its coat painted per ray hit."""
from sprite3d import *

# Right, forward, up in fox space. Head has a separate yaw and a slight upward tilt.
pose = yaw(5) @ np.diag([1,-1,1])
p = radians(6)
neck = np.array([0,5.74,32.05])
turn = np.array([[1,0,0],[0,cos(p),sin(p)],[0,-sin(p),cos(p)]]) @ yaw(-13)
head_scale=np.array([1.12,1.11,1.045])
fox = Sculpt()
def head(v):
    return (v*head_scale)@turn+neck

# A single continuous spine loft carries the weight back onto the pelvis.
fox.upright([
 (-.22,0,-4.6,3.7,3.2),(.45,0,-4.5,5.4,4.7),(3.3,0,-4.5,6.8,6),
 (7.7,0,-3.9,7.1,7.25),(12,0,-2,6.9,8.1),(17,0,.4,6.4,7.95),
 (21.8,0,2.2,6.65,7.8),(26,0,3.2,6.35,6.75),(30,0,4.2,5.6,5.4),
 (33.8,0,4.6,4.25,3.95),(35.4,0,4.7,1.2,1.2)],1)

for side in [-1,1]:
    # Bent knee and folded hock. Lower outer thigh is widest just above the ground.
    fox.upright([(-.18,5,-3,2.2,4.2),(.7,5.25,-3.3,3,5.55),(3.5,5.2,-3.2,3.8,6.25),
        (7.7,5.34,-1.96,4.64,6.69),(11.8,5.08,-1.95,4.27,5.43),
        (15,3.97,-1.2,2.83,3.58),(18,3,-.6,.8,1.7)],2,side)
    fox.upright([(-.15,5.2,2.3,1.7,3.3),(.5,5.2,2.45,1.9,3.7),(1.4,5.3,2,1.7,3.6),
             (2.5,5.4,.2,1.35,2.45),(4.2,5.2,-.4,.65,1)],2,side)
    shift = side*.09
    fox.upright([(-.23,2.67,8.68+shift,1.32,1.9),(.52,2.64,8.68+shift,1.62,2.15),
         (1.38,2.64,8.4+shift,1.48,1.93),(2.38,2.62,7.65+shift,1.16,1.21),
         (4.6,2.82,7.32+shift,1.21,1.22),(8.1,3.08,6.8+shift,1.45,1.52),
         (12.3,3.18,5.62,1.99,2.32),(15.5,3.59,4.47,2.63,3.62),
         (19.8,3.45,4.18,3,4.3),(24.3,3.22,3.55,1.78,2.5),(26,3,3,.45,.5)],3,side)

# Deep bib with a trailing point between the elbows.
fox.upright([(10.5,0,5.65,.55,.6),(13.4,0,6.4,2.65,1.85),(16,0,6.55,4.12,3.23),
         (20.5,0,6.88,5.34,4.24),(24,0,6.93,5.4,4.15),(27.4,0,6.48,4.94,3.45),
         (30.6,0,6.2,4.55,2.7),(32,0,6,2,1.9)],4)

# Transverse skull sections narrow through the brow and nasal bridge to the black pad.
skull = [(-5.95,.0,.5,.55),(-5.45,.4,3.22,3.15),(-3.4,.53,5.75,4.97),
 (-.5,.35,6.86,5.76),(1.75,-.05,6.24,5.35),(3.46,-.5,4.96,4.46),
 (4.9,-.99,3.58,3.38),(6.5,-1.54,2.68,2.36),(8.3,-1.8,2.07,1.74),
 (9.64,-1.78,1.53,1.34),(10.1,-1.56,.84,.84),(10.25,-1.55,.18,.2)]
rings=[]
for y,z,w,h in curve(skull):
    zz=z+h*S
    inset=np.exp(-((zz-.65)/1.05)**2-((y-4.35)/1.25)**2)
    rings.append(head(xyz((w-.48*inset)*C,y,zz)))
fox.sweep(rings,5)
fox.sweep([head(xyz(w*C,y,z+h*S)) for y,z,w,h in curve([
    (9.03,-1.3,.45,.55),(9.68,-1.21,1.46,1.05),(10.38,-1.17,1.22,.89),
    (10.86,-1.1,.36,.36)])],6)
for side in [-1,1]:
    # Swept cheek fans taper backwards, below the ears.
    rings=[]
    for x,y,z,d,h in curve([(2,1,-1.4,3.45,3.35),(4.8,1,-1.3,3.92,3.2),
         (6.6,.45,-1.3,3.28,2.84),(7.75,-.25,-1.32,2.11,2.15),(9.63,-1.84,-1.18,.1,.11)]):
        rings.append(head(xyz(side*x,y+S*d,z+C*h)))
    fox.sweep(rings,7)
    for dx,dz in [(0,.72),(-.4,-.62),(-1.4,-1.84)]:
        fox.sweep([head(xyz(side*(x+dx),y+S*d,z+C*h+dz)) for x,y,z,d,h in curve([
            (4.6,1,-1.32,2.35,1.26),(6.8,.8,-1.28,2.24,1.33),
            (8.37,-.36,-1.41,1.23,.85),(9.94,-1.84,-1.67,.09,.12)])],7)
    # Tapered locks pulled down and out from the neck.
    for x,y,z,l in [(3.3,9.27,20,4.8),(4.24,8.1,22.93,5.02),(1.47,10.32,18.8,4.98),
                     (5.15,6.3,26.5,4.63),(5.29,3.2,25.46,4.9),(4.93,-.38,23.15,4.6)]:
        fox.upright([(z-l,x+1.37,y+.21,.09,.09),(z-.47*l,x+.64,y,1.17,1.18),
            (z,x-.16,y-.53,1.54,1.68),(z+2.61,x-1,y-.83,.9,1)],4,side)
    # Tapered ear shells. A concave front, a rolled rim, and a convex dark back.
    rings=[]
    for z,x,y,w,d in curve([(2,3.86,-.8,2.82,1.94),(4.5,4.51,-.92,3.04,1.9),
        (6.6,5.13,-1.2,2.61,1.63),(9.45,5.98,-1.48,1.43,1.11),
        (10.94,6.42,-1.65,.68,.68),(11.44,6.52,-1.71,.08,.09)]):
        front=np.where(S>0,S*(1-.99*S**4),S)
        rings.append(head(xyz(side*(x+C*w),y+d*front-.32*C*w,z)))
    fox.sweep(rings,8)

# Brush sweeps from the sacrum around the near haunch, then crosses in front of the paws.
tail = curve([(0,-8,4.1,1.85,1.86),(4,-10.4,3.39,2.41,2.42),
    (9,-9,3.13,3.14,3.01),(12.22,-4.6,3.38,3.87,3.54),
    (12.86,1.15,3.66,4.42,3.9),(12.68,6.95,3.79,4.64,4.03),
    (11.37,11.8,3.26,4.22,3.49),(8.42,15.89,2.85,3.35,3.1),
    (5.25,18.06,2.12,2.6,2.21),(1.9,19.1,1.48,1.92,1.68),
    (-3.76,18.48,2.34,.16,.22)],12)
rings=[]
for (x,y,z,w,h),(tx,ty) in zip(tail,norm(np.gradient(tail[:,:2],axis=0))):
    rings.append(xyz(x+w*ty*C,y-w*tx*C,z+h*S))
fox.sweep(rings,9)

fox.V = np.asarray(fox.V)@pose
body = fuse(fox, voxel=.135, smooth=.88, iterations=41)

# Directional ripples form locks rather than isotropic surface noise.
v=body.co
x,y,z=(v@pose.T).T
hx,hy,hz=((v@pose.T-neck)@turn.T/head_scale).T
mane=np.exp(-((z-21)/7.8)**4)*np.clip((y-3)/4,0,1)
cheek=np.exp(-((hz+1.8)/2.8)**4-((hy-.1)/4)**4)*np.clip((abs(hx)-4)/2,0,1)
brush=np.clip((np.hypot(x,y)-10)/2.8,0,1)*np.clip((9-z)/3,0,1)
flow=2.75*x+.9*y+.56*z+1.2*np.sin(.83*x+.48*z)
flick=np.sin(flow)*.55+np.sin(1.61*flow+.84*y)*.26+.19*np.sin(x*5+y*3-z*.95)
ruff=np.sin(hz*4-.9*abs(hx)+np.sin(hy*1.2))*.66+.34*np.sin(hz*6.5+1.4*hx)
tgrain=np.sin(z*3.8+.6*y+.52*x+np.sin(.78*x))*.7+.3*np.sin(z*6.1-.84*x)
v+=body.normals*(.118*mane*flick+.081*cheek*ruff+.081*brush*tgrain)[:,None]
v[:,2]=np.where(v[:,2]<.21,.21*np.exp(np.minimum(0,v[:,2]/.21-1)),v[:,2])
body.co = v

def mark(hit, labels, normals):
    x,y,z=(hit@pose.T).T
    hx,hy,hz=((hit@pose.T-neck)@turn.T/head_scale).T
    u=abs(hx)
    m=np.ones(len(x),int)
    # The bib follows the sternum, narrowing to a V. Break the colour boundary
    # along the growth of the fur, preserving larger uninterrupted colour masses.
    locks=.28*np.sin(3.1*x+.7*z)+.21*np.sin(4*y-1.22*z+.31*x)
    bib=(z>11.2)&(z<30.3)&(y>6.2+.075*abs(z-22))&(abs(x)<np.interp(z,[11,14,19,24,28,31],[.6,2.6,4.83,5.18,4.92,3.35])+locks)
    m[bib|((labels==4)&(y>7.42+locks*.64)&(z<29.7))]=2
    m[(labels==3)&(z<7.65-.49*(y-7)+.72*np.sin(1.35*x)+locks)]=3
    m[(labels==2)&(z<2.65)&(y>2)]=3
    m[(labels==2)&(z<11.9-.55*(abs(x)-6)**2+locks)&(y>3+.36*(z-6)+locks)]=2
    m[(labels==9)&(y>9)&(x<7.95+.41*(y-14)+.21*(z-3)+.54*np.sin(y*2.5-z)+.21*np.sin(4*z))]=2
    face=(labels==5)|(labels==7)|(labels==6)
    limit=np.interp(hy,[-6,-2,1,3.6,5.7,7,10.5],[-3.7,-1.44,-.61,-.49,-1.09,-1.49,-1.78])
    m[face&(hz<limit+.12*np.sin(3*hy+hz)+.09*np.sin(u*4)+.82*np.clip((u-5.6)*.38,0,1))]=2
    m[face&(hy>5.4)&(abs(hz-(-2.07-.44*np.sin((hy-5.4)*.64)))<.13)]=3
    m[(labels==6)|((hy>9.4)&(hz>-1.87)&face)]=4
    ear=(labels==8)
    across=u-(4.5+.308*(hz-4.5))
    inside=hy+.92+.117*(hz-4.5)+.32*across
    m[ear&((inside<-.3)|(hz>9.71))]=3
    m[ear&(inside>=-.3)&(abs(across)<(10.55-hz)*.378)&(hz>4.98)]=10
    m[ear&(inside>=-.3)&(abs(across)<(8.85-hz)*.25)&(hz>4.9)]=2
    # Sloping eyelid and small amber iris painted in local surface coordinates.
    t=.74*(u-3.35)-.73*(hy-4.16)
    h=hz-.65-.285*t
    eye=face&(hy>2)&(hy<6)&(u>1.4)
    m[eye&((t/1.61)**2+(h/.72)**2<1)]=5
    m[eye&((t/.78)**2+(h/.52)**2<1)]=11
    m[eye&(((t+.15)/.36)**2+(h/.55)**2<1)]=5
    m[eye&(((t+.42)/.22)**2+((h-.24)/.19)**2<1)]=12
    return m

render(body, mark, frame=(64, 56), pivot=(32, 42), scale=.846, elev=27, colors={
    1: (220, 97, 39), 2: (255, 239, 205), 3: (59, 44, 46), 4: (35, 27, 35), 5: (23, 13, 20),
    10: (164, 83, 56), 11: (243, 158, 54), 12: (255, 252, 221)})
