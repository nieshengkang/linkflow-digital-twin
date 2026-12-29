"""Section through the three-door cold store. Dimensions in hub Y-up metres."""
from facility import *


ROOT_NODE = 'ColdInterior'
DOORS = (13.61, 19.47, 25.33)
ROWS = (11.96, 15.73, 17.35, 21.59, 23.21, 26.98)
CENTRE_Z = -20.78
PITCH = 1.60
LEVELS = (.26, 1.98, 3.70)
# From front to back. Within a bay, read each address bottom to top.
# W = film, B = insulated bin, K = cartons, S = short load, - = vacant.
STOCK = (
    ('WBW', 'W-K', 'S-W', 'KWS', '-BW'),
    ('K-W', 'WSB', 'BW-', '-SW', 'WKW'),
    ('B-K', 'B-W', '-SK', 'WW-', 'KSB'),  # C12 is the actual WP-2108 shipment.
    ('S-B', 'BWW', 'KW-', 'WSK', 'B-W'),
    ('WSW', 'BK-', 'K-W', 'BWS', '-BK'),
    ('KB-', '-WB', 'SKW', 'W-S', 'BWK'),
)


def _lining():
    foam = mat('Insulation core', 'e8d8aa', .8)
    epoxy = mat('Cold room epoxy', 'a6bdca', .39)
    m = Part('ColdLining', ROOT_NODE)
    m.box(epoxy, 19.47, .017, -19.56, 17.14, .034, 12.4)
    # Insulated sandwich panels. Leave the approach wall off and section
    # the camera-side return at low level, revealing the foam at the cut.
    m.box(wall, 19.47, 4.37, -25.66, 17.14, 8.74, .20)
    for j in range(19):
        x = 11.37+j*.9
        m.box(track, x, 4.4, -25.549, .025, 8.43, .024)
        m.box(white, x+.026, 4.4, -25.547, .018, 8.43, .029)
    m.box(slate, 19.47, .484, -25.506, 16.8, .90, .109)
    m.box(navy, 19.47, 7.974, -25.52, 16.82, .718, .09)
    m.box(blue, 19.47, 7.70, -25.465, 16.83, .093, .024)
    m.box(steel, 19.47, 8.674, -25.609, 17.14, .132, .30)
    for x, sign, high, end in ((11.,1,8.74,-13.36), (27.94,-1,8.74,-22.76),
                                (27.94,-1,1.06,-13.36)):
        start = -22.76 if high < 2 else -25.56
        length, z = end-start, (start+end)/2
        m.box(wall, x, high/2, z, .20, high, length)
        for j in range(1+math.floor((length-.22)/.9)):
            m.box(track, x+sign*.103, high/2, start+.22+j*.9, .015, high-.23, .025)
        m.box(slate, x+sign*.14, .487, z, .085, .9, length)
        m.box(steel, x+sign*.202, .56, z, .063, .162, length)
        m.box(steel, x+sign*.019, high-.046, z, .238, .092, length)
        m.box(foam, x, high+.002, z, .145, .009, length)
        cut = 1.06 if end < -20 else .034
        m.box(foam, x, (high+cut)/2, end-.002, .14, high-cut-.035, .009)
        if high > 2:
            m.box(navy, x+sign*.114, 7.974, z, .033, .718, length)
            for j in range(3 if sign>0 else 1):
                zz = start+1.45+3.82*j
                m.box(slate, x+sign*.186, 7.92, zz, .22, .19, 2.15)
                m.box(lamp, x+sign*.302, 7.909, zz, .044, .112, 2.04)
    for j in range(1, 10):
        m.box(mortar, 19.47, .035, -25.55+j*1.21, 16.8, .002, .018)
    for j in range(1, 12):
        m.box(mortar, 11.10+j*1.395, .035, -19.46, .018, .002, 12.18)
    # Refrigerant headers and clamps behind the evaporators.
    for y, metal in ((5.83,steel), (6.06,slate)):
        m.cyl(metal, 19.47, y, -25.392, .075, 16.12, 'x', 10)
        for i in range(11):
            m.cyl(iron, 11.71+i*1.55, y, -25.392, .09, .071, 'x', 10)
    for x in (11.43, 27.51):
        m.cyl(slate, x, 7.12, -25.39, .093, 2.66, 'y', 10)
        m.cyl(steel, x, 8.453, -25.39, .133, .079, 'y', 10)
    # Three open thresholds match the external shutters in extension.py.
    for n, x in enumerate(DOORS, 1):
        # A flush sill and short transition plate serve the powered C2 route.
        h = .035 if n==2 else .054
        m.box(steel, x, h-.01, -13.54, 3.44, .02, .36)
        for j in range(5):
            m.box(iron, x, h+.001, -13.677+j*.064, 3.42, .002, .018)
        if n==2:
            m.panel(steel, [(x-1.64,.003,-12.78), (x+1.64,.003,-12.78),
                            (x+1.64,h,-13.36), (x-1.64,h,-13.36)])
        cx = x+.217*(2-n)
        for side in sides:
            xx = x+side*1.88
            m.box(navy, xx, .567, -13.53, .232, 1.065, .34)
            m.box(steel, xx, 1.108, -13.53, .247, .034, .343)
            m.box(amber, xx, .549, -13.49, .32, .262, .264)
            m.box(stripe, cx+side*.92, .042, -19.56, .055, .01, 10.67)
            m.box(amber, cx+side*.99, .042, -20.75, .04, .01, 8.29)
        for z in (-15.22, -19.18, -22.47):
            m.box(stripe, cx, .046, z, .14, .012, 1.05)
            for side in sides:
                m.strut(stripe, (cx, .047, z-.534), (cx+.37*side, .047, z-.112), .013, .095)
        text = 'C'+str(n)
        lettering(text, ROOT_NODE, (cx,.055,-14.018), .88, .536, paint)
        nodes['ID '+text].rotation_euler.x = -pi/2
    m.finish()


def _evaporators():
    # One shared twin axial fan unit per aisle. Drip pan and drain are
    # below the heat exchanger, leaving the discharge clear of the stock.
    m = Part('ColdAir1', ROOT_NODE, (DOORS[0],6.792,-24.82))
    m.box(white, 0, 0, 0, 3.396, 1.256, 1.114, .053)
    m.box(steel, 0, -.681, 0, 3.44, .113, 1.141)
    m.box(slate, 0, -.678, .573, 3.433, .044, .027)
    for side in sides:
        m.box(steel, side*1.29, .334, -.647, .127, .783, .195)
        m.box(iron, side*1.7, .039, -.09, .025, .985, .77)
        for j in range(10):
            m.box(steel, side*1.722, -.367+j*.092, -.09, .024, .033, .764)
        m.cyl(steel, side*1.58, -.79, -.119, .032, .232, 'y', 8)
        m.cyl(steel, side*1.58, -.895, -.375, .032, .573, 'z', 8)
        x = side*.771
        m.cyl(slate, x, 0, .559, .578, .067, 'z', 28)
        m.cyl(carbon, x, 0, .602, .517, .046, 'z', 28)
        # The grille stays on the casing. A separate impeller spins behind it.
        for r in (.251,.401,.503):
            m.lathe(steel, x, 0, .687, ((-.008,r),(.008,r),(.008,r-.014),
                                        (-.008,r-.014)), 'z', 24, False)
        for j in range(4):
            u, v = .529*cos(j*pi/4), .529*sin(j*pi/4)
            m.strut(iron, (x-u,-v,.684), (x+u,v,.684), .019)
        m.cyl(steel, x, 0, .685, .11, .086, 'z', 16)
        m.cyl(navy, x, 0, .737, .073, .021, 'z', 12)
    m.box(blue, -1.539, .4, .565, .162, .24, .032)
    m.cyl(green, -1.538, .415, .59, .042, .028, 'z', 10)
    m.finish()
    for i, x in enumerate(DOORS, 1):
        if i>1:
            instance('ColdAir1','ColdAir'+str(i),(x,6.792,-24.82),ROOT_NODE)
        for side, suffix in ((-1,'L'),(1,'R')):
            name = 'ColdFan'+str(i)+suffix
            parent = 'ColdAir'+str(i)
            pos = (side*.771,0,.648)
            if name == 'ColdFan1L':
                blade = Part(name, parent, pos)
                for j in range(6):
                    a = j*pi/3
                    blade.panel(slate, [(r*cos(a+b),r*sin(a+b),d) for r,b,d in
                                ((.082,-.28,-.01),(.474,-.15,-.012),(.484,.38,.012),(.13,.52,.014))])
                blade.finish()
            else:
                instance('ColdFan1L', name, pos, parent)
        lettering('EV-0'+str(i), ROOT_NODE, (x,8.011,-25.462), 1.372,.319,paint)
    light = Part('ColdFixtures', ROOT_NODE)
    for x in (16.54, 22.40):
        light.box(steel, x, 8.005, -25.344, 2.44, .194, .309)
        light.box(lamp, x, 7.968, -25.159, 2.36, .11, .075)
        light.box(ice, x, 7.892, -25.267, 2.37, .051, .143)
    light.finish()


def _rack(row, x):
    rack = Part('ColdRow'+row, ROOT_NODE, (x,0,CENTRE_Z))
    for j in range(6):
        z = (j-2.5)*PITCH
        for side in sides:
            x = side*.624
            rack.box(navy, x, 2.683, z, .103, 5.298, .108)
            rack.box(blue, x+side*.047, 2.68, z, .027, 5.298, .121)
            rack.box(iron, x, .072, z, .241, .076, .248)
            if j in (0,5):
                rack.box(amber, x, .454, z, .174, .816, .174)
                for h in (.307,.581):
                    rack.box(iron, x, h, z, .178, .093, .183)
        for k,y in enumerate(LEVELS):
            if row=='C' and j==5 and k==1:
                # Clear the end frame at C12 for a longitudinal fork entry.
                # Two carrier angles support the load outside the blades.
                for s in sides:
                    rack.box(orange, s*.525, y-.047, z-.80, .166, .10049, 1.6)
                    rack.box(blue, s*.603, y+.058, z-.80, .022, .11, 1.6)
                continue
            side = 1 if k%2 else -1
            rack.strut(blue, (-side*.6, y-.081, z), (side*.6, y+1.513, z), .045, .039)
            if j in (0,5):
                rack.strut(slate, (side*.6, y-.081, z+.042), (-side*.6, y+1.513, z+.042), .039)
            rack.box(navy, 0, y-.087, z, 1.27, .086, .078)
        rack.box(blue, 0, 5.267, z, 1.30, .116, .09)
    for side in sides:
        for y in LEVELS:
            rack.box(orange, side*.61, y-.066, 0, .13, .132, 8.02)
            rack.box(amber, side*.613, y-.012, 0, .135, .024, 8.024)
            for j in range(5):
                rack.box(white, side*.679, y-.075, (j-2)*PITCH, .012, .07, .244)
        rack.box(steel, side*.617, 5.26, 0, .083, .078, 8.)
    # Front face protection, row sign and rack-end sensor.
    rack.box(amber, 0, .391, 4.169, 1.438, .124, .123)
    for side in sides:
        rack.box(amber, side*.624, .381, 4.124, .101, .59, .13)
    rack.box(blue, 0, 4.983, 4.09, 1.283, .589, .096)
    rack.box(white, 0, 4.729, 4.144, 1.153, .047, .02)
    # Offset the C12 sensor to clear the outside of the outgoing pallet.
    receiver = .691 if row=='C' else .621
    rack.box(white, receiver, 2.05, 4.115, .193, .309, .137)
    rack.box(glass, receiver, 2.074, 4.189, .152, .124, .023)
    rack.box(green, receiver-.008, 2.075, 4.205, .089, .026, .01)
    rack.finish()


def _pallet(name, parent, pos, code):
    # Blue washable three-runner skids span the two load beams. Open fork
    # pockets face the aisle. UV rectangles reuse the warehouse rack atlas.
    m = Part(name, parent, pos)
    for z in (-.54,0,.54):
        m.box(navy, 0, .058, z, 1.25, .116, .139)
    m.box(blue, 0, .133, 0, 1.289, .048, 1.288)
    if code == 'B':
        for j in range(3):
            y = .157+j*.36
            m.box(sky, 0, y+.157, 0, 1.138, .314, 1.178)
            m.box(white, 0, y+.337, 0, 1.172, .046, 1.218)
            for s in sides:
                m.box(navy, 0, y+.213, s*.594, .331, .077, .021)
                m.box(white, s*.575, y+.13, -.251, .022, .116, .277)
        m.finish()
        return
    h = {'W':1.208, 'K':1.076, 'S':.683}[code]
    tex = {'W':(156,678,423,874), 'K':(156,389,426,582), 'S':(516,390,791,483)}[code]
    a, d, b = .574, .59, .157
    for s in sides:
        front(m,cargo,-s*a,b,s*a,b+h,s*d,rect(*tex))
        m.panel(cargo, [(s*a,b,s*d),(s*a,b,-s*d),(s*a,b+h,-s*d),(s*a,b+h,s*d)], rect(*tex))
    if code=='K':
        for start in (-a,0):
            top(m, stock, start,-d,start+a,d,b+h,[(416,232),(1343,164),(969,64),(112,124)])
    else:
        top(m, cargo, -a,-d,a,d,b+h,rect(164,681,210,719))
        for s in sides:
            x = s*.317
            m.box(tape, x,b+h+.003,0,.044,.006,1.188)
            m.box(tape, x,b+h*.5,.594,.044,h,.009)
    m.box(white, -.176,b+.34,.6,.256,.165,.019)
    m.box(slate, -.176,b+.377,.613,.184,.029,.009)
    m.finish()


def _storage():
    _rack('A', ROWS[0])
    _rack('C', ROWS[2])
    templates = {}
    for row, x, pattern in zip('ABCDEF', ROWS, STOCK):
        parent = 'ColdRow'+row
        if row not in ('A','C'):
            instance('ColdRowA', parent, (x,0,CENTRE_Z), ROOT_NODE)
        lettering('CR-'+row, parent, (0,5.021,4.146), .843,.276,paint)
        for j, stack in enumerate(pattern):
            for k, code in enumerate(stack):
                if code=='-':
                    continue
                name = 'ColdPallet'+row+str(j+1)+str(k+1)
                pos = (0,LEVELS[k],(2-j)*PITCH)
                if code not in templates:
                    _pallet(name, parent, pos, code)
                    templates[code] = name
                else:
                    instance(templates[code], name, pos, parent)


def _service_equipment():
    # Temperature controller and local alarm. No fictitious sensor readings.
    m = Part('ColdControls', ROOT_NODE, (11.10,1.784,-15.22))
    m.box(slate, .123,0,0,.246,1.312,.946,.025)
    m.box(white, .266,0,0,.071,1.258,.918,.023)
    m.box(iron, .309,.194,0,.031,.432,.646)
    m.box(glass, .332,.191,0,.022,.362,.568)
    for j in range(5):
        m.box(ice,.345,.102,-.197+.062*j,.009,.047+.035*j,.042)
    for j,key in enumerate((green,amber,red)):
        z = (j-1)*.205
        m.cyl(iron,.328,-.184,z,.062,.056,'x',10)
        m.cyl(key,.373,-.184,z,.049,.052,'x',10)
    for j in range(4):
        m.box(slate,.308,-.358-j*.042,0,.019,.021,.547)
    for side in sides:
        m.cyl(steel,.117,3.29,.172*side,.025,5.41,'y',8)
        m.cyl(iron,.117,.713,.172*side,.051,.154,'y',8)
    m.box(slate,.108,5.982,0,.194,.178,.499)
    m.box(iron,.135,.711,.374,.115,.198,.127)
    m.cyl(green,.135,.88,.374,.062,.148,'y',10)
    m.cyl(slate,.135,.964,.374,.067,.032,'y',10)
    m.finish()

    # A parked manual pallet truck between C1 and C2 leaves the full
    # width of the transverse approach aisle clear behind its fork tips.
    m = Part('ColdHandTruck', ROOT_NODE, (16.54,.034,-14.224))
    for s in sides:
        m.box(stripe,0,.009,s*.438,1.724,.01,.046)
        m.box(stripe,s*.84,.009,0,.043,.01,.903)
        z = s*.217
        m.box(amber,-.232,.109,z,1.04,.052,.162,.019)
        m.box(orange,-.24,.079,z,1.014,.021,.14)
        for x in (-.659,-.551):
            m.cyl(rubber,x,.043,z,.043,.135,'z',10)
            m.cyl(steel,x,.043,z,.019,.139,'z',8)
        m.cyl(rubber,.496,.095,s*.082,.095,.073,'z',14)
        m.cyl(steel,.496,.095,s*.082,.065,.078,'z',12)
        m.strut(amber,(.182,.102,z),(.393,.381,z*.80),.118,.128)
        m.strut(iron,(.478,.095,s*.038),(.444,.324,s*.038),.047,.045)
    m.box(amber,.338,.315,0,.181,.147,.49,.02)
    m.cyl(iron,.443,.302,0,.078,.27,'y',12)
    m.cyl(chrome,.443,.49,0,.047,.139,'y',10)
    m.box(amber,.436,.544,0,.19,.072,.216,.014)
    m.strut(iron,(.515,.292,0),(.684,1.054,0),.067,.061)
    for s in sides:
        m.strut(rubber,(.684,1.054,0),(.73,1.163,s*.188),.042)
        m.strut(rubber,(.73,1.163,s*.188),(.755,1.253,s*.153),.042)
    m.cyl(rubber,.755,1.253,0,.025,.345,'z',10)
    m.cyl(red,.742,1.196,0,.013,.134,'z',8)
    m.finish()


def cold_interior():
    make_node(ROOT_NODE, None, (0,0,0))
    _lining()
    _evaporators()
    _storage()
    _service_equipment()
