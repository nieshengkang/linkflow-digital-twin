"""Static architecture and material-handling systems for the overview, in metres."""
from hall import *
from signage import lettering, paint

stripe = mat('Lane marking', 'e5f2ff', .61)
orange = mat('Lift enamel', 'ed8d14', .35, .4)
track = mat('Robot track', 'adbdc8', .56)
safety = mat('Pedestrian green', '439b99', .57)
basalt = mat('Dock bed', '687b8b', .71)
slate = mat('Steel blue', '547199', .41, .51)


def building_shell(docks):
    m = Part('Floor')
    m.box(floor, 3, -.105, 0, 129, .206, 115)
    for z in range(-15, 29, 3):
        m.box(mortar, 3, .0, z, 89, .002, .014)
    for x in range(-32, 48, 3):
        m.box(mortar, x, .0, 0, .014, .002, 51)
    for i, z in enumerate(docks):
        m.box(basalt, 32.6, .006, z, 43.36, .01, 5.36)
        for side in sides:
            m.box(amber, 32.6, .012, z+side*2.5, 43.2, .006, .054)
            for j in range(20):
                m.box(stripe, 12+j*2.09, .013, z+side*2.08, .86, .008, .075)
            for j in range(6):
                m.box(amber, 10.996, .017, z+side*(.36+j*.327), .21, .009, .211)
            for x in (25,32,39):
                m.strut(stripe, (x,.019,z), (x-.64,.019,z+side*.47), .02, .148)
        if i != 2:
            m.box(track, -4.37, .004, z, 30.54, .006, 2.28)
            for side in sides:
                m.box(stripe, -4.37, .011, z+1.14*side, 30.51, .004, .064)
            for j in range(44):
                m.box(sky, -19.12+j*.67, .011, z, .286, .008, .037)
    for i in range(10):
        m.box(stripe, 6.98, .015, -5.62+i*.93, 1.69, .009, .43)
    for x in (-17.04,-3.32):
        for i in range(10):
            m.box(amber, x, .014, -6.53+i*.61, .051, .004, .31)
    for s in sides:
        m.box(white, -10.5,.01,6.55+s*3.05,19.58,.005,.072)
    m.box(safety, -5.97,.012,10.57,33.3,.009,1.239)
    for s in sides:
        m.box(white, -5.97,.02,10.57+s*.59,33.25,.004,.048)
    for x in (-10.5,.35,3.3):
        z = -4.15 if x < 0 else 7.05
        for s in sides:
            m.box(amber, x, .017, z+1.11*s, 2.46,.01,.086)
            m.box(amber, x+1.19*s, .017, z, .08,.011,2.23)
    m.finish()

    m = Part('Facade')
    for i in range(23):
        x = -30+i*3.6
        m.box(wall,x,5.58,-11.32,3.587,11.16,.3)
        m.box(slate,x,.59,-11.09,3.582,1.19,.16)
        m.box(glazing,x,7.95,-11.11,3.41,2.4,.16)
        m.box(white,x,7.96,-11,3.42,.069,.064)
        for dx in (-.854,0,.854):
            m.box(steel,x+dx,7.96,-11,.054,2.4,.07)
        for h in (6.578,9.262):
            m.box(steel,x,h,-10.94,3.59,.198,.27)
        if i%2 == 0:
            m.box(white,x-1.78,5.51,-10.87,.373,11.02,.62)
            m.box(amber,x-1.78,.749,-10.52,.429,1.528,.286)
            for h in (.43,.99):
                m.box(iron,x-1.78,h,-10.37,.433,.213,.029)
            m.strut(steel,(x-1.78,8.79,-10.59),(x-1.78,10.43,-8.3),.169,.233)
        for dx in (-1.21,-.61,0,.61,1.21):
            m.box(board,x+dx,4.05,-11.154,.036,5.45,.037)
        if x>10:
            m.box(iron,x,2.604,-10.938,3.171,5.203,.222)
            m.box(board,x,2.524,-10.795,2.88,4.976,.094)
            for j in range(18):
                m.box(mortar,x,.166+j*.269,-10.728,2.864,.023,.05)
            m.box(blue,x,5.184,-10.715,3.23,.432,.52)
            m.box(lamp,x,4.91,-10.481,2.84,.07,.06)
            for dx in (-.86,0,.86):
                m.box(glass,x+dx,3.436,-10.674,.732,.399,.083,.036)
    for h, key, size in [(5.91,red,.086),(6.18,steel,.116)]:
        m.cyl(key,8,h,-10.37,size,83,'x')
        for i in range(24):
            m.cyl(iron,-29+i*3.6,h,-10.37,size+.02,.126,'x')
    m.box(white,7.85,10.34,-9.51,82,.3,.341)
    for j in range(15):
        m.box(lamp,-27+j*5.38,10.15,-9.51,4.59,.101,.256)
    m.finish()
    side = Part('WestWall')
    side.box(wall,-23.12,5.31,1.1,.25,10.62,24.7)
    for j in range(6):
        side.box(glazing,-22.964,6.77,-9.1+j*4.12,.22,3.22,3.68)
        side.box(white,-22.82,4.905,-11+j*4.12,.37,9.81,.29)
        side.box(blue,-22.833,.58,-9.15+j*4.12,.25,1.17,4.09)
    side.finish()
    guard = Part('Guards')
    for x in (-20.8,-18.4,-14.8,-11.21,-7.62,-4.03,-.44,5.32,8.95):
        guard.cyl(amber,x,.53,9.46,.057,1.06)
        guard.box(iron,x,.051,9.46,.245,.1,.215)
    for h in (.543,1.033):
        guard.cyl(amber,-10.62,h,9.46,.041,20.34,'x')
        guard.cyl(amber,7.12,h,9.46,.041,3.67,'x')
    for x in (.35,3.3):
        guard.box(navy,x,.73,8.617,1.15,1.475,.52,.07)
        guard.box(white,x,.954,8.52,1.157,1.08,.51,.036)
        guard.box(glass,x,1.12,8.241,.88,.439,.068)
        guard.box(green,x,1.11,8.198,.61,.174,.026)
        guard.box(white,x,.99,8.896,1.13,.877,.061,.029)
        guard.box(iron,x,1.091,8.938,.774,.264,.046,.023)
        guard.box(ice,x,1.113,8.97,.441,.068,.018)
        for i in range(5):
            guard.box(steel,x,.666+.049*i,8.934,.705,.019,.016)
        for s in sides:
            guard.box(iron,x+s*.32,.309,8.11,.18,.224,.614)
    guard.finish()


def gantry(n,z):
    trackway = Part('Track'+str(n))
    for s in sides:
        zz = z+s*2.39
        for x in (8.32, 20.44):
            trackway.box(iron,x,3.012,zz,.188,6.024,.224)
            for a in sides:
                trackway.box(slate,x+a*.126,3.051,zz,.071,6.102,.364)
                trackway.strut(steel,(x,5.103,zz),(x+.783*a,5.94,zz),.11,.137)
            trackway.box(navy,x,.075,zz,.616,.15,.548,.032)
            trackway.box(amber,x,.752,zz,.374,1.387,.429,.031)
            for h in (.323,.742,1.163):
                trackway.box(iron,x,h,zz,.385,.151,.44,.024)
        for h, key, w, d in [(5.96,iron,.34,.084),(6.102,steel,.148,.227),(6.25,iron,.353,.062),(6.317,chrome,.122,.084)]:
            trackway.box(key,14.38,h,zz,12.867,d,w)
        for j in range(6):
            trackway.box(lamp,9.23+j*2.046,5.894,zz,1.678,.052,.085)
    trackway.finish()
    beam = Part('Crane'+str(n))
    for s in sides:
        beam.box(orange,.322*s,6.502,0,.202,.362,5.24,.017)
        beam.box(amber,.322*s,6.694,0,.276,.033,5.23)
        beam.box(iron,0,6.434,s*2.376,1.048,.229,.441)
        for x in (-.384,.384):
            beam.cyl(steel,x,6.428,s*2.57,.102,.162,'z',16)
    beam.box(steel,0,5.903,0,1.13,.279,3.949,.016)
    for s in sides:
        beam.box(iron,0,6.188,s*1.84,1.09,.34,.218,.014)
    beam.finish()
    trolley = Part('Trolley'+str(n))
    trolley.box(iron,0,0,0,1.172,.218,.914,.023)
    for s in sides:
        trolley.box(orange,s*.568,.162,0,.112,.258,.785,.011)
        trolley.box(amber,0,-.091,s*.37,1.133,.062,.066)
        for x in (-.44,.44):
            trolley.cyl(chrome,x,-.091,s*.287,.071,.133)
    trolley.finish()
    struts = Part('Winch'+str(n))
    grip = Part('Grip'+str(n))
    for s in sides:
        for x in (-.44,.44):
            struts.cyl(chrome,x,-.5,s*.287,.036,1.)
            grip.cyl(carbon,x,.92,s*.287,.073,.103)
        grip.box(orange,0,.928,s*.378,1.463,.135,.071,.012)
        grip.box(iron,.634*s,.541,0,.066,.793,.656)
        grip.box(amber,.627*s,.163,0,.092,.205,.706,.024)
        grip.box(green,.634*s,.932,.406,.125,.056,.037)
    grip.box(iron,0,.917,0,1.41,.118,.72,.024)
    struts.finish()
    grip.finish()
    lettering('0'+str(n),'Track'+str(n),(19.44,6.135,z+2.623),.849,.499,paint,navy)


def intake():
    belt=Part('Loop')
    for side in sides:
        for i in range(93):
            x=-17.5+i*14/92
            z=6.55+side*1.48
            belt.cyl(chrome,x,.974,z,.076,1.57,'z',12)
        for s in sides:
            zz=z+s*.815
            belt.box(blue,-10.5,.826,zz,14,.275,.113,.018)
            belt.box(steel,-10.5,.966,zz,14,.052,.113)
            for i in range(9):
                xx=-17.5+i*1.75
                belt.box(blue,xx,.373,zz,.118,.736,.107)
                belt.box(iron,xx,.05,zz,.246,.09,.208)
        for i in range(38):
            t=(i+.5)/38*pi
            def arc(r,h,a=t):
                return (-10.5+side*(7+r*sin(a)),h,6.55+r*cos(a))
            belt.strut(steel,arc(.69,.978),arc(2.27,.978),.139,.13)
            for r in (.665,2.3):
                belt.strut(blue,arc(r,.826,t-pi/76),arc(r,.826,t+pi/76),.107,.277)
                belt.strut(chrome,arc(r,.966,t-pi/76),arc(r,.966,t+pi/76),.109,.055)
        for x in (-18.98,-2.02):
            belt.box(iron,x,.392,6.55+side*.296,.222,.781,.206)
    belt.finish()
    for i,(x,z) in enumerate(((-12.04,5.07),(-7.83,8.03))):
        instance('Reader','Portal'+str(i),(x,0,z))
    for i in range(12):
        obj=instance('Parcel' if i%3 else 'Staged1','Tote'+str(i),(0,0,0))
        obj.scale=(.72,.72,.72)
    lettering('LINKFLOW    /    INBOUND',None,(-10.55,.827,8.913),3.36,.172,paint,navy)
