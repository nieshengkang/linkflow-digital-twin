"""Outdoor truck court and two access controls, in the hub's metric Y-up frame."""
from random import Random

from facility import *


ENTRY, EXIT = 25.45, -4.15
GATE = 60.
END = 153
asphalt = mat('Wearing course', '515d69', .94)
repair = mat('Resurfaced asphalt', '56636e', .91)
joint = mat('Sealed expansion joint', '747f88', .91)
slabs = [mat('Apron concrete '+str(i), key, .91)
         for i, key in enumerate(('a2adb5', 'a6afb7', 'a4afb8', 'a0abb4'))]
curb = mat('Granite kerb', 'bac4c9', .89)
grass = mat('Mown verge', '7aa566', .96)
mulch = mat('Tree pit', '604b3b', .99)
bark = mat('Bark', '735d4b', .94)
leaves = [mat('Foliage '+str(i), key, .87)
          for i, key in enumerate(('316650', '417c55', '599452', '76a550', '90b75c'))]
window = mat('Guardhouse low-e glass', '345573', .17, .34)
reflection = mat('Reflected sky', '567b99', .22, .35)


def _line(m, key, x, z, xx, zz, width=.12, h=.021):
    """Road paint is one upward-facing quad, including on the curved guides."""
    r = width/(2*math.hypot(xx-x, zz-z))
    a, b = (z-zz)*r, (xx-x)*r
    m.panel(key, [(x+a,h,z+b),(xx+a,h,zz+b),(xx-a,h,zz-b),(x-a,h,z-b)])


def _arrow(m, x, z, angle, scale=1):
    c, s = cos(angle)*scale, sin(angle)*scale
    m.panel(stripe, [(x+a*c-b*s,.025,z+a*s+b*c) for a,b in [
        (-1.63,.168),(.25,.168),(.25,.704),(1.71,0),
        (.25,-.704),(.25,-.168),(-1.63,-.168)]])


def _stencil(label, parent, x, z, w, h):
    lettering(label, parent, (x,.033,z), w, h, paint)
    nodes['ID '+label].rotation_euler.x = -pi/2


def _court():
    m = Part('YardRoad', 'Yard')
    # The concrete turning apron is flush with the existing dock strips.
    # The two long asphalt legs continue past the last truck sample.
    for z in (ENTRY, EXIT):
        left = 31 if z == ENTRY else 23
        top(m,asphalt,left,z-3.5,END,z+3.5,.011,None)
        for s in sides:
            top(m,repair,left,z+s*1.09-.38,END,z+s*1.09+.38,.013,None)
            _line(m,stripe,55 if z == EXIT else 58.55,z+s*2.43,END,z+s*2.43)
        for x in range(71,END,16):
            _arrow(m,x,z,pi if z == ENTRY else 0)
    # A variable slab pattern with saw cuts and sealed construction joints.
    rng = Random(329)
    for x0, x1, z0, z1, nx, nz in [
        (23,55,-.65,21.95,6,4), (17,23,9.74,21.95,1,2),
        (17,31,21.95,28.95,3,1), (28.2,55,-28.6,-7.65,5,4),
        (23,28.2,-9.4,-7.65,1,1), (11,23,-9.4,-6.83,3,1)]:
        dx, dz = (x1-x0)/nx, (z1-z0)/nz
        for i in range(nx):
            a = x0+i*dx
            for j in range(nz):
                b = z0+j*dz
                top(m,rng.choice(slabs),a,b,a+dx,b+dz,.011,None)
            _line(m,joint,a,z0,a,z1,.021,.013)
        for j in range(nz):
            _line(m,joint,x0,z0+j*dz,x1,z0+j*dz,.021,.014)
    # Recessed linear drains, cast covers and wheel-stop hatching.
    for z in (-7.32,28.71):
        _line(m,iron,23,z,63,z,.225,.017)
        for i in range(190):
            x = 23.1+i*.21
            _line(m,steel,x,z-.106,x,z+.106,.079,.019)
    for x,z in [(25.7,10.87),(48.12,18.57),(54.24,3.6),(37.4,-8.5)]:
        m.cyl(iron,x,.012,z,.38,.013,count=16)
        m.cyl(joint,x,.019,z,.338,.005,count=16)
        for k in range(-2,3):
            _line(m,iron,x-.217,z+k*.094,x+.217,z+k*.094,.022,.024)
    # Keep the swept paths free of kerbs. Both guides follow the rear axle.
    for radius in (12,9.2):
        def arc(t):
            return 38-radius*sin(t), ENTRY-radius+radius*cos(t)
        n = round(radius*pi/2.35)
        for j in range(1,n):
            a = pi*j/n
            if abs(a-pi/2) < .18:
                continue
            _line(m,stripe,*arc(a-.51/radius),*arc(a+.51/radius),.104)
        _arrow(m,*arc(pi/2),-pi/2,.74)
    _line(m,amber,23,EXIT-2.5,55,EXIT-2.5)
    for i in range(14):
        _line(m,stripe,23.2+2.23*i,EXIT+2.5,24.49+2.23*i,EXIT+2.5)
    for z in (1.45,7.05):
        for s in sides:
            for i in range(6):
                x = 23.16+2.43*i
                _line(m,stripe,x,z+2.42*s,x+1.28,z+2.42*s,.114)
    for x in (28.4,41.5,51.7):
        _arrow(m,x,EXIT,0)
    # Short merge taper and exclusion strip before the checkpoint.
    for i in range(8):
        x = 41.8+i*1.51
        _line(m,stripe,x,10.15-(x-41.8)*.84,x+.82,10.15-(x+.82-41.8)*.84)
    for i in range(10):
        x = 54.83-i*.77
        z = .61+i*.625
        _line(m,amber,x,z,x+.53,z+.49,.145)
    # Yellow box at the crossing: no staging between the two turning guides
    # and the guardhouse. Clip the diagonal lines at the painted edges.
    for z in (12,17.4):
        _line(m,amber,33,z,47.4,z,.134)
    for x in (33,47.4):
        _line(m,amber,x,12,x,17.4,.134,.022)
    for i in range(-2,8):
        x = 33+i*1.8
        a, b = max(0,33-x), min(5.4,47.4-x)
        _line(m,amber,x+a,12+a,x+b,12+b,.088,.023)
        _line(m,amber,x+a,17.4-a,x+b,17.4-b,.088,.024)
    # Maintenance apron at the insulated store.
    for i in range(5):
        x = 31.35+4.68*i
        for s in sides:
            _line(m,stripe,x+s*1.96,-27.93,x+s*1.96,-18.66,.103)
        _line(m,stripe,x-1.96,-27.93,x+1.96,-27.93,.108,.022)
        for j in range(6):
            xx = x-1.71+j*.577
            _line(m,amber,xx,-26.31,xx+.43,-25.78)
    m.finish()

    q = Part('Queue','Yard')
    for i, left in enumerate((31.78,45.78)):
        # The tractor noses stop at x=32.4 / 46.4. Keep the painted ID
        # visible next to the truck even while both slots are occupied.
        _line(q,stripe,left,ENTRY-2.43,left,ENTRY+2.43,.274)
        for s in sides:
            z = ENTRY+s*2.43
            _line(q,amber,left,z,left+12.77,z,.137,.024)
            _line(q,amber,left+12.77,z,left+12.77,z-.74*s,.14,.025)
        _arrow(q,left+6.57,ENTRY,pi)
        _stencil('Q0'+str(i+1),'Yard',left+5.1,ENTRY+2.84,1.97,.521)
    q.finish()


def _barrier(name, z, direction):
    """The gate arm and each lit lens have their own world-space origin."""
    pivot = z+2.85
    g = Part(name+'Hardware','Yard')
    for side in sides:
        zz = z+side*2.894
        g.box(curb,GATE,.085,zz,5.61,.17,.698,.082)
        for k in range(8):
            g.box(amber if k%2 else iron,57.56+k*.697,.113,zz-side*.348,.69,.113,.014)
        for x in (57.62,62.38):
            g.cyl(iron,x,.55,zz,.078,.78,count=10)
            for h in (.61,.853):
                g.cyl(amber,x,h,zz,.08,.101,count=10)
    # Motor enclosure, spindle and rubber-topped receiver opposite the hinge.
    g.box(iron,59.78,.247,pivot,.455,.164,.47,.016)
    g.box(amber,59.78,.74,pivot,.339,1.008,.37,.053)
    g.box(carbon,59.78,1.171,pivot,.347,.309,.386,.052)
    g.cyl(steel,59.93,1.16,pivot,.101,.194,'x')
    g.box(iron,59.78,.757,pivot+.189,.226,.57,.018)
    for i in range(5):
        g.box(steel,59.78,.534+i*.042,pivot+.204,.177,.013,.022)
    g.box(amber,60,.626,z-2.59,.126,.938,.124)
    g.box(iron,60,1.04,z-2.59,.179,.058,.178)
    arm = Part(name,'Yard',(GATE,1.16,pivot))
    arm.box(white,0,0,-2.73,.079,.148,5.583)
    arm.box(carbon,0,-.081,-2.73,.081,.019,5.57)
    for j in range(9):
        arm.box(red,0,0,-.391-j*.585,.083,.151,.296)
    arm.cyl(iron,0,0,0,.148,.123,'x')
    arm.cyl(amber,0,0,0,.091,.143,'x')
    arm.finish()
    # LED signals face the approaching driver. The shell stays in place
    # when the timeline scales an inactive lens down to zero.
    x = GATE+direction
    g.cyl(steel,x,1.135,pivot,.066,1.989,count=12)
    g.box(iron,x,2.175,pivot,.222,.841,.419,.053)
    for h, key, suffix in ((2.35,red,'Red'),(2.,green,'Green')):
        g.cyl(seal,x,h,pivot,.164,.247,'x',16)
        for side in sides:
            g.box(carbon,x+side*.164,h+.156,pivot,.117,.028,.326)
        bulb = Part(name+suffix,'Yard',(x,h,pivot))
        bulb.cyl(key,0,0,0,.131,.259,'x',20)
        bulb.finish()
    # Two ANPR features: long-lens camera above, paired IR illuminator below.
    x = GATE-1.38*direction
    for side in sides:
        zz = z+side*2.91
        g.cyl(steel,x,1.25,zz,.073,2.24,count=12)
        g.box(iron,x,.228,zz,.327,.128,.326)
        for h in (1.73,2.309):
            g.box(iron,x,h,zz,.311,.096,.232)
            g.box(white,x,h+.153,zz,.435,.209,.247,.034)
            g.box(white,x+.083*direction,h+.278,zz,.551,.047,.282)
            g.cyl(carbon,x+.22*direction,h+.153,zz,.086,.125,'x',12)
            g.cyl(glass if h>2 else lamp,x+.288*direction,h+.153,zz,.063,.029,'x',12)
    # Flush induction loops and stop bar.
    for x in (56.32,63.68):
        for s in sides:
            _line(g,iron,x-.72,z+1.424*s,x+.72,z+1.424*s,.056)
            _line(g,iron,x+.72*s,z-1.424,x+.72*s,z+1.424,.056,.022)
    x = GATE+2.43*direction
    _line(g,stripe,x,z-2.36,x,z+2.36,.296)
    g.finish()


def _checkpoint():
    # Low, glazed gate lodge with two opposite access doors, deep solar
    # shading and a recessed plant deck. The lift arms remain in clear view.
    b = Part('Gatehouse','Yard',(GATE,0,10.65))
    b.box(curb,0,.147,0,5.23,.293,8.68,.088)
    b.box(iron,0,.379,0,4.31,.235,8.09)
    b.box(wall,0,.739,0,4.2,.626,8.)
    b.box(window,0,1.955,0,4.178,1.871,7.969)
    b.box(steel,0,1.074,0,4.337,.074,8.143)
    for s in sides:
        # Full-height doors in the middle of the east and west elevations.
        x = s*2.096
        b.box(iron,x,1.526,0,.122,2.495,1.325)
        b.box(window,x+.073*s,1.591,0,.039,2.159,1.131)
        b.box(steel,x+.105*s,1.376,.447,.071,.62,.054)
        b.box(steel,x+.095*s,.462,0,.047,.18,1.12)
        b.box(steel,x+.104*s,2.33,0,.056,.051,1.14)
        b.box(curb,s*2.819,.087,0,.599,.174,1.821)
        for a in sides:
            b.box(white,x,1.65,3.955*a,.173,2.739,.162)
            for z in (1.746,2.846):
                b.box(iron,x,1.962,z*a,.092,1.79,.064)
            b.box(reflection,s*2.091,2.531,2.302*a,.014,.611,3.244)
            b.box(steel,s*2.113,2.234,2.302*a,.075,.07,3.274)
            b.box(iron,1.031*a,1.96,s*3.994,.071,1.779,.087)
        b.box(reflection,0,2.531,s*3.988,4.131,.611,.011)
        b.box(steel,0,2.234,s*4.026,4.184,.07,.081)
        b.box(steel,0,1.94,s*4.021,.067,1.82,.077)
        b.box(iron,0,1.027,s*4.167,2.069,.085,.423)
        for j in range(5):
            b.box(steel,-1.46+j*.73,.741,s*4.002,.016,.467,.015)
        for k in range(4):
            b.box(blue,2.107*s,.659+.079*k,2.734,.033,.039,1.117)
        # Recessed linear soffit light and a stainless rainwater downpipe.
        b.box(lamp,s*2.456,2.868,0,.079,.048,7.811)
        b.cyl(steel,s*2.222,1.551,-3.858,.069,2.706,count=10)
    for y,w,h,d,key in [(2.923,5.83,.099,9.38,iron),(3.014,5.786,.122,9.31,white),
                         (3.352,5.811,.568,9.357,blue),(3.652,5.854,.041,9.404,ice),
                         (3.742,5.942,.161,9.49,white),(3.821,5.722,.03,9.297,curb)]:
        b.box(key,0,y,0,w,h,d,.046)
    for s in sides:
        b.box(steel,s*2.874,3.904,0,.083,.214,9.339)
        b.box(steel,0,3.904,s*4.634,5.69,.214,.084)
    # Two solar strings, a small packaged AC unit and the radio aerial.
    for s in sides:
        for z in (-.71,1.031,2.772):
            x = 1.106*s
            b.box(iron,x,3.916,z,1.987,.147,1.642)
            b.box(glass,x,3.998,z,1.932,.034,1.586)
            for i in range(-2,3):
                b.box(slate,x+.323*i,4.017,z,.018,.011,1.58)
            for i in (-1,0,1):
                b.box(slate,x,4.025,z+.397*i,1.934,.012,.02)
    b.box(wall,-.72,4.176,-3.041,2.07,.648,1.414,.082)
    for i in range(5):
        b.box(iron,-.72,3.995+i*.086,-2.329,1.796,.039,.026)
    for x in (-1.199,-.241):
        b.cyl(iron,x,4.52,-3.041,.407,.08)
        for k in range(4):
            a = k*pi/4
            u,v = .376*cos(a),.376*sin(a)
            b.strut(steel,(x-u,4.569,-3.041-v),(x+u,4.569,-3.041+v),.026)
        b.cyl(steel,x,4.592,-3.041,.071,.07)
    b.cyl(iron,1.947,4.893,-3.733,.044,2.194,count=10)
    b.cyl(red,1.947,6.021,-3.733,.062,.139,count=10)
    b.finish()
    lettering('LINKFLOW   /   SECURITY','Gatehouse',(0,3.349,4.692),4.373,.302,paint)
    lettering('SECURITY','Gatehouse',(2.919,3.349,0),2.247,.361,paint)
    nodes['ID SECURITY'].rotation_euler.z = pi/2

    pad = Part('CheckpointApron','Yard')
    pad.box(curb,59.5,.054,10.65,9.,.114,22.546)
    for i in range(1,6):
        _line(pad,mortar,55+i*1.5,-.61,55+i*1.5,21.91,.022,.112)
    for i in range(1,15):
        _line(pad,mortar,55,-.61+i*1.5,64,-.61+i*1.5,.022,.113)
    for z in (.25,4.1,6.46,8.6,12.7,14.84,17.2,21.05):
        pad.cyl(iron,55.48,.569,z,.092,.914,count=10)
        for h in (.554,.919):
            pad.cyl(amber,55.48,h,z,.094,.149,count=10)
    # Pedestrian walk through the planted median. Wearing-course joints
    # continue at a wider spacing beyond the gate apron.
    pad.box(curb,(64+END)/2,.049,10.65,END-64,.104,2.73)
    for i in range(30):
        _line(pad,mortar,64.4+i*2.93,9.285,64.4+i*2.93,12.015,.024,.104)
    for z in (2.58,18.72):
        pad.box(white,57.422,.392,z,1.38,.571,3.8,.065)
        pad.box(mulch,57.422,.687,z,1.217,.042,3.64)
        pad.box(steel,57.422,.231,z,1.388,.094,3.812)
    # Two-sided, driver-height lane boards on the centre island.
    for z, label, verso in ((.67,'OUT','OUT   /   02'),(20.63,'IN','IN   /   01')):
        for x in (58.893,61.107):
            pad.box(iron,x,1.058,z,.093,1.893,.108)
        pad.box(white,60,2.173,z,3.348,1.016,.155,.061)
        pad.box(navy,60,2.173,z,3.239,.912,.164,.046)
        lettering(label,'Yard',(60,2.173,z+.085),1.079,.468,paint)
        lettering(verso,'Yard',(60,2.173,z-.085),2.168,.392,paint)
        nodes['ID '+verso].rotation_euler.z = pi
        for s in sides:
            dx = .314 if label=='IN' else -.314
            x = 60-1.123*s
            pad.strut(lamp,(x-dx*.5,2.154,z+.09),(x+dx*.5,2.154,z+.09),.072,.02)
            for dy in (-.181,.181):
                pad.strut(lamp,(x-dx*.54,2.154,z+.09),(x+dx*.12,2.154+dy,z+.09),.072,.02)
    pad.finish()


def _perimeter():
    m = Part('YardBoundary','Yard')

    def fence(x,z,xx,zz):
        # Reinforced precast plinth, galvanized panels and masonry piers.
        length = math.hypot(xx-x,zz-z)
        n = math.ceil(length/3.13)
        dx,dz = (xx-x)/n,(zz-z)/n
        for h,height,width,key in ((.144,.292,.32,curb),(.322,.072,.367,board),
                                   (.539,.066,.067,iron),(1.539,.066,.067,iron)):
            m.box(key,(x+xx)/2,h,(z+zz)/2,abs(xx-x) or width,height,abs(zz-z) or width)
        for j in range(n+1):
            a,b = x+dx*j,z+dz*j
            if j%4==0 or j==n:
                m.box(curb,a,.953,b,.374,1.908,.375)
                m.box(white,a,1.951,b,.427,.084,.426)
                m.box(slate,a,1.82,b,.381,.083,.383)
            else:
                m.box(iron,a,1.024,b,.103,1.428,.104)
            if j<n:
                for k in range(1,10):
                    m.box(iron,a+dx*k/10,1.026,b+dz*k/10,.033,1.353,.041)

    fence(11,35.62,60,35.62)
    fence(52,-28.58,60,-28.58)
    fence(60.21,-15.85,END,-15.85)
    for start,end in [(-28.32,-7.824),(-.324,6.607),(14.693,21.627),(29.124,35.352)]:
        fence(60,start,60,end)
    m.finish()

    p = Part('YardLights','Yard')
    poles = [(31,-10.47,1),(48,-10.47,1),(19,31.64,-1),(40.6,31.64,-1),
             (55.2,31.64,-1),(66,5.8,-1),(66,15.5,1)]
    poles.extend((x,-9.6,1) for x in range(70,END,19))
    poles.extend((x,31.64,-1) for x in range(75,END,19))
    for x,z,s in poles:
        p.box(curb,x,.204,z,.548,.411,.548)
        p.box(iron,x,.437,z,.362,.086,.362)
        p.lathe(iron,x,0,z,[(.43,.139),(.89,.139),(.97,.098),(6.15,.062)],count=10)
        p.cyl(steel,x,1.061,z,.102,.085,count=10)
        p.strut(iron,(x,6.088,z),(x,6.563,z+1.292*s),.095)
        p.box(iron,x,6.576,z+s*1.59,.486,.114,1.064)
        p.box(lamp,x,6.508,z+s*1.727,.415,.032,.711)
        for side in sides:
            p.box(steel,x+side*.236,6.569,z+s*1.59,.038,.146,1.065)
    p.finish()


def _planting():
    p = Part('Landscaping','Yard')
    rng = Random(675)
    p.box(curb,35.5,.04,30.46,49,.093,1.426)
    for x in range(11,60,2):
        _line(p,mortar,x,29.75,x,31.17,.025,.09)
    # Kerbed beds separate service doors, the security desk and public roads.
    for x,xx,z,zz in [(11,60,31.18,38),(60,END,29.15,38),
                      (60,END,-30,-7.77),(64,END,-.55,9.28),
                      (64,END,12.02,21.85),(29.33,53.72,-11.99,-8.42),
                      (55.16,60,-28.39,-7.91)]:
        cx,cz = (x+xx)/2,(z+zz)/2
        p.box(curb,cx,.083,cz,xx-x,.169,zz-z)
        p.box(grass,cx,.105,cz,xx-x-.312,.151,zz-z-.301)

    def crown(x,y,z,rx,ry,rz,tone,n=8):
        # Offset the courses and vary each radial section for a branching
        # silhouette. Smooth the canopy without smoothing the bark into it.
        angle = rng.random()*pi
        rings = []
        for a,r in [(-.91,.34),(-.36,.9),(.31,1),(.85,.55),(.98,.192)]:
            ring = []
            for j in range(n):
                t = angle+j*2*pi/n
                f = r*rng.uniform(.72,1.23)
                ring.append((x+f*rx*cos(t), y+ry*(a+rng.uniform(-.159,.159)*r), z+f*rz*sin(t)))
            rings.append(ring)
            angle += .235
        p.solid(leaves[tone],rings)

    def tree(x,z,size):
        # Single planted pit, tapered trunk and a staggered whorl of branches.
        p.cyl(mulch,x,.178,z,.705*size,.031,count=10)
        p.lathe(bark,x,0,z,[(.167,.207*size),(.594,.132*size),
                            (3.644*size,.069*size)],count=7)
        tone = rng.randint(0,2)
        twist = rng.random()*pi
        for j in range(5):
            a = j*2*pi/5+twist
            r = size*rng.uniform(.86,1.379)
            xx, zz = x+r*cos(a), z+r*sin(a)
            h = (3.16+rng.uniform(-.325,.75))*size
            p.strut(bark,(x,h-1.15*size,z),(xx,h,zz),.103*size)
            crown(xx,h,zz,1.092*size,1.195*size,1.013*size,tone+j%2,6)
        crown(x,4.221*size,z,1.37*size,1.361*size,1.263*size,tone+2)

    for x,z,size in [(14.41,33.68,.84),(24.2,33.27,.928),(48.5,33.4,.87),
                     (57.5,33.183,.825),(35.4,-10.117,1.04),(43.45,-10.28,.994),
                     (51.23,-10.413,.899),(57.485,-11.205,.95),(57.41,-19.617,1.23),
                     (57.155,-25.633,1.061),(67.6,2.37,.998),(68.35,18.756,1.08)]:
        tree(x,z,size)
    for x in range(66,END,11):
        tree(x,-12.77,rng.uniform(.841,1.215))
        tree(x-.41,33.5,rng.uniform(.733,1.024))
    for x in range(78,END,14):
        for z in (5.15,16.05):
            tree(x,z,rng.uniform(.923,1.19))
    # Clipped hedges with scattered lower shrubs, kept below the sight lines.
    for x,z,w,d in [(20.1,34.52,6.2,.88),(36.58,34.38,18.7,.918),
                    (51.7,34.327,4.1,.762),(64.973,5.107,.933,6.48),
                    (64.973,16.193,.933,6.484),(38.068,-11.2,14.733,.694)]:
        p.shell(leaves[1],[(.172,w,d,.139,x,z),(.746,w,d,.163,x,z),
                          (.886,w-.156,d-.139,.15,x,z)],2)
    for x,z in [(16,33.3),(21.4,33.5),(50.45,33),(32.26,-9.681),
                (46.58,-9.64),(66.55,7.85),(66.55,13.49)]:
        for i in range(4):
            crown(x+i*.638,.562,z+rng.uniform(-.33,.33),.571,.506,.519,rng.randint(1,4),6)
    for z in (2.58,18.72):
        for i in range(5):
            crown(57.422,1.023,z-1.41+i*.71,.594,.54,.528,2+i%2,7)
    p.finish(54)


def _neighbours():
    # Across the fence, a second industrial block and its service road
    # give the outdoor cameras depth without adding live traffic.
    m = Part('IndustrialPark','Yard')
    m.box(grass,84,.04,-41,156,.08,21.95)
    m.box(grass,87,.04,47,152,.08,17.96)
    m.box(asphalt,107,.195,-25.3,94,.052,7.12)
    for side in sides:
        _line(m,stripe,60,-25.3+side*3.23,END,-25.3+side*3.23,.101,.232)
    for x in range(61,END,5):
        _line(m,stripe,x,-25.3,x+2.54,-25.3,.113,.232)
    for j in range(3):
        x=74+j*30
        y=[8,10,7][j]
        m.box(board,x,y/2,-40,27,y,15)
        m.box(steel,x,y,-40,27.52,.41,15.5)
        m.box(slate,x,1.7,-32.417,27,3.4,.21)
        m.box(blue,x,5.91,-32.392,27.02,.52,.22)
        m.box(window,x,y-1.14,-32.386,26,.802,.22)
        m.box(curb,x,.095,-30.74,27,.149,3.67)
        for i in range(7):
            a=x-11.4+i*3.8
            m.box(white,a,y*.5,-32.24,.226,y,.211)
            m.box(white,a,3.71,-32.23,2.734,1.16,.143)
            m.box(window,a,3.71,-32.144,2.52,1,.085)
            m.box(steel,a,3.71,-32.079,.087,1.03,.096)
        for a in (x-7,x+7):
            m.box(mortar,a,y+.71,-37,4,.997,3)
            for k in sides:
                m.cyl(iron,a+k,y+1.21,-37,.83,.21,'y',14)
    # Company vans in the service bays north of the separate truck court.
    for i,skin in [(0,white),(2,white),(3,slate)]:
        x,z=31.35+4.68*i,-22.07
        m.box(iron,x,.461,z,1.9,.396,5.48,.092)
        m.box(skin,x,1.241,z-.73,2.026,1.582,4.047,.099)
        m.box(skin,x,.907,z+1.935,2.02,.76,1.81,.147)
        m.box(window,x,1.56,z+1.88,1.947,.806,1.312,.17)
        m.box(white,x,1.968,z+1.83,2.013,.158,1.487,.073)
        m.box(iron,x,.849,z+2.843,.841,.451,.062)
        for sign in sides:
            m.box(blue,x+sign*1.016,1.273,z-.689,.028,.309,3.84)
            m.box(lamp,x+sign*.69,.883,z+2.842,.369,.174,.087)
            for dz in (-1.85,1.799):
                m.cyl(rubber,x+sign*.933,.356,z+dz,.349,.292,'x',12)
                m.cyl(steel,x+sign*1.083,.356,z+dz,.203,.016,'x',12)
    m.finish()


def yard():
    make_node('Yard',None,(0,0,0))
    _court()
    _checkpoint()
    _barrier('GateIn',ENTRY,1)
    _barrier('GateOut',EXIT,-1)
    _perimeter()
    _planting()
    _neighbours()
