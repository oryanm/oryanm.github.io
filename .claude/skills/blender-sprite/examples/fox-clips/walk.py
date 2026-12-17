"""Standing pose and cyclic motion for the garden fox. Coordinates are right, forward, up."""
import numpy as np
from math import cos, sin, pi, sqrt

FRAMES = 16
STRIDE = 20*sqrt(2)/.846
STANCE = .59375
TAU = 2*pi

def structure(upright, sweep, curve, xyz, C, S):
    sweep([xyz(w*C,y,z+d*S) for y,z,w,d in curve([
        (-17.1,19,.4,.4),(-15.9,19.2,4.2,4.1),(-12,19.3,6.22,6.25),
        (-7,19.45,5.76,6.08),(-2,19.45,5.48,6.33),(4.5,19.13,6.21,7.5),
        (9.44,19.48,6.41,8.05),(13.8,20.36,5.25,6.51),(16.84,21.5,1.12,2.5)])],1)
    # Forward-leaning neck joins the ribcage at the withers.
    upright([(12,0,10,2.1,2.44),(15.5,0,11.8,4.57,4.75),(20,0,13.6,5.88,6.4),
             (24.8,0,14.1,6.04,6.53),(28.3,0,14.6,5.07,4.81),(30.35,0,15.7,2,2.85)],4)
    for side in (-1,1):
        # Four separated legs in the bind pose. Paw and ankle heights are identical.
        for front in (True,False):
            center=10 if front else -10
            leg=[(-.23,2.8,center,1.35,1.95),(.6,2.8,center,1.63,2.21),
                 (1.38,2.8,center-.24,1.54,1.95),(2.41,2.85,center-.87,1.18,1.26)]
            if front:
                leg += [(4.12,2.93,9.24,1.23,1.27),(8.8,3.12,9.16,1.48,1.65),
                        (12.3,3.55,8.11,1.74,1.96),(15.76,4.12,8.96,2.37,3.19),
                        (19.65,4.16,9.93,2.69,3.64),(23.8,3.41,8.14,2.11,2.62),(25,2.9,8,.8,1)]
            else:
                leg += [(5.87,3.24,-12.67,1.31,1.49),(7.2,3.42,-12.9,1.37,1.62),
                        (10.1,3.84,-10.98,1.78,2.06),(13.72,4.07,-8.66,2.69,3.57),
                        (17.35,4.1,-9.76,3.11,4.86),(21,3.61,-11,2.92,4.36),
                        (24.3,2.5,-11,1.64,2.1)]
            upright(leg,3 if front else 2,side)
        for x,y,z,l in [(3.2,16.66,20.6,4.85),(4.58,15.1,22.9,5.35),
                        (1.33,16.63,18.12,4.36),(5.19,12.22,23.1,4.12)]:
            upright([(z-l,x+1.35,y-.28,.08,.08),(z-.47*l,x+.58,y,1.16,1.18),
                (z,x-.16,y-.53,1.5,1.69),(z+2.6,x-1,y-.83,.9,1)],4,side)
    # The brush falls from the sacrum, then sweeps up slightly at the tip.
    tail=curve([(-12,20.43,1.67,1.93),(-16.37,19.77,2.5,2.53),
                (-20.54,16.9,3.2,3.47),(-25.1,13.12,4.28,4.43),
                (-30,10.14,4.64,4.68),(-35,8.44,4.06,4.2),
                (-39.61,8.23,2.8,2.95),(-43.6,9.76,1.46,1.52),(-46.14,11.62,.09,.13)],10)
    tangent=np.gradient(tail[:,:2],axis=0)
    tangent/=np.linalg.norm(tangent,axis=1)[:,None]
    sweep([xyz(w*C,y+dz*d*S,z-dy*d*S) for (y,z,w,d),(dy,dz) in zip(tail,tangent)],9)

def markings(m,x,y,z,labels):
    grain=.26*np.sin(3*x+.84*z)+.19*np.sin(4*y-1.07*z+x*.39)
    bib=(y>13.5+grain)&(abs(x)<np.interp(z,[12,14,17,21,25,27],[.6,2.6,4.35,5,4.21,2])+grain)
    m[bib&(labels<=4)&(z<26)&(z>12)]=2
    m[(labels==1)&(z<12.62+.6*np.cos(y*.36)+grain)&(abs(x)<4.3)]=2
    m[(labels==3)&(z<8.07+.48*np.sin(1.42*x)+grain)]=3
    m[(labels==2)&(z<6.72+.52*np.sin(x*.92)+grain)]=3
    m[(labels==9)&(y<-36.5+.44*np.sin(2.1*z-.51*x)+.48*np.sin(x*2)+.28*(z-8))]=2

def smooth(a,b,x):
    t=np.clip((x-a)/(b-a),0.,1.)
    return t*t*(3-2*t)

def foot(phase):
    # Ground-relative velocity is zero on contact, including the join between cycles.
    p=phase%1
    u=max(0.,(p-STANCE)/(1-STANCE))
    travel=STRIDE*(STANCE/2-p+u-sin(TAU*u)/TAU)
    lift=3.36*sin(pi*u)**2*(1+.24*sin(TAU*u))
    return travel,lift,u

def pose(rest,t):
    phase=TAU*(t%1)
    x,y,z=rest.T
    hind=smooth(6,-8,y)
    # Highest when the supporting leg is under the body. The two girdles alternate.
    rock=cos(2*(phase-pi*STANCE))
    dz=.71*rock*(1-2*hind)
    sway=.59*sin(phase-.35)*(1-2*hind)
    dy=.24*sin(2*phase-1.14)
    out=rest.copy()
    out[:,0]+=sway
    out[:,1]+=dy
    out[:,2]+=dz
    # The neck damps the vertical travel of the shoulders. Let the nose nod gently.
    head=smooth(13,19,y+.91*(z-20))*smooth(13,20,z)
    nod=.039*sin(2*phase-2.22)
    out[:,0]+=head*(.21*sin(phase-1)-sway)
    out[:,1]+=head*(.28*cos(2*phase-.8)-dy-nod*(z-25))
    out[:,2]+=head*(.35*cos(2*phase+1.64)-dz+nod*(y-17.8))
    # Travel the tip later than the root. The lower amplitude vertical wave has two beats.
    brush=smooth(-14,-43,y)
    out[:,0]+=brush*(3.47*np.sin(phase-2.61*brush)-sway)
    out[:,2]+=brush*(1.32*np.sin(2*phase-2.94*brush+.4)-dz)
    out[:,1]+=brush*(.48*np.cos(2*phase-2.2*brush)-dy)
    paws=[]
    for front in (True,False):
        for side in (1,-1):
            offset=(0 if front else .25)+(.5 if side<0 else 0)
            stride,lift,u=foot(t+offset)
            center=10 if front else -10
            paws.append([side*(2.8+.32*sin(pi*u)**2),center+stride,lift])
            mask=(x*side>0)&(z<25)&(abs(y-center)<8.5)
            h=z[mask]
            # Pin the paw throughout stance, flex the carpus on recovery and leave
            # the point of the hock behind the hind paw as the stifle comes through.
            reach=smooth(.65,20.5,h)
            lower=1-smooth(1.6,7 if front else 9,h)
            weight=(1-smooth(10,23,h))*smooth(0,2.86,side*x[mask])*smooth(8.5,3.9,abs(y[mask]-center))
            # Keep the loose bib over the moving shoulder, independent of the leg.
            if front:
                weight*=smooth(14,9.3,y[mask])
            weight=np.maximum(weight,1-smooth(8,12.9,h))
            bend=np.sin(pi*u)**2
            if front:
                limb=stride*(1-reach)+bend*(2.01*np.exp(-((h-5.3)/2.7)**2)-1.7*np.exp(-((h-11)/3.86)**2))
            else:
                limb=stride*(1-reach)+bend*(2.25*np.exp(-((h-12.3)/3.32)**2)-1.45*np.exp(-((h-6)/2.58)**2))
            joint=lift*(1-.57*reach)+.009*stride**2*np.sin(pi*reach)
            out[mask,0]+=weight*(-sway[mask]*lower+side*.32*bend)
            out[mask,1]+=weight*(limb-dy*lower)
            out[mask,2]+=weight*(joint-dz[mask]*lower)
            # The paw hangs toe-down after push-off and extends again at landing.
            angle=-.55*bend*(.86+sin(TAU*u))
            tip=1-smooth(1.25,3.9,h)
            along=y[mask]-center+.66
            height=h-1.75
            out[mask,1]+=tip*((cos(angle)-1)*along-sin(angle)*height)
            out[mask,2]+=tip*(sin(angle)*along+(cos(angle)-1)*height)
    return out,paws
