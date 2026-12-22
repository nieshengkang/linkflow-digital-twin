"""Mechanical assemblies. All pivots and contact heights follow the web timeline."""
from geometry import *


def carton():
    # Six individual surfaces use the photographed face boundaries, including
    # the actual handling icons, paper grain, shipping labels and tape seams.
    m = Part('Parcel', location=(-15.5, 1.05, 0))
    a, b, h = .74, .575, 1.05
    m.box(paper, 0, h*.5, 0, 2*a, h, 2*b, .019)
    face = [(411, 1000), (1358, 903), (1356, 175), (413, 244)]
    side = [(105, 820), (396, 992), (396, 239), (105, 137)]
    for s in sides:
        front(m, stock, -s*(a-.009), .009, s*(a-.009), h-.009, s*(b+.0005), face)
        x = -s*(a+.0005)
        m.panel(stock, [(x, .009, -s*b), (x, .009, s*b), (x, h-.009, s*b), (x, h-.009, -s*b)], side)
    top(m, stock, -a+.009, -b+.009, a-.009, b-.009, h+.0004,
        [(416, 232), (1343, 164), (969, 64), (112, 124)])
    # Raised, glossy packing tape with a gap where the cardboard flaps meet.
    m.box(tape, -.009, h+.002, 0, .201, .004, 2*b+.004)
    m.box(tape, 0, h+.004, .04, 2*a+.003, .004, .166)
    for s in sides:
        m.box(tape, -.009, h-.149, s*(b+.002), .201, .304, .004)
        m.box(tape, s*(a+.002), h-.149, .04, .004, .302, .166)
    m.box(navy, 0, h+.0065, .04, .004, .001, .162)
    m.finish()


def robot():
    make_node('Robot', None, (.75, 0, 1.68))
    base = Part('Bumper', 'Robot')
    base.shell(carbon, [(.10, 1.83, 1.51, .27), (.39, 1.92, 1.61, .25)], 7)
    base.shell(sky, [(.105, 1.92, 1.62, .26), (.12, 2.014, 1.695, .28),
                     (.146, 2.043, 1.72, .285), (.225, 2.043, 1.72, .285),
                     (.24, 2.027, 1.705, .28)], 9)
    base.shell(blue, [(.22, 2.028, 1.7, .28), (.294, 2., 1.68, .28),
                      (.305, 1.976, 1.652, .27)], 9)
    base.shell(ice, [(.234, 2.03, 1.703, .28), (.25, 2.031, 1.701, .28),
                     (.282, 2.015, 1.693, .28)], 9)
    base.shell(seal, [(.3, 1.91, 1.55, .28), (.404, 1.89, 1.54, .27)], 8)
    base.finish()
    shell = Part('PearlFascia', 'Robot')
    shell.shell(white, [(.357, 1.937, 1.60, .205), (.368, 1.99, 1.655, .227),
                        (.389, 2.0, 1.665, .236), (.51, 1.98, 1.649, .237),
                        (.526, 1.973, 1.643, .237), (.616, 1.851, 1.535, .208),
                        (.631, 1.824, 1.512, .212), (.639, 1.785, 1.475, .217)], 10)
    for s in sides:
        shell.box(white, 0, .367, s*.819, .921, .309, .082, .03)
        shell.box(iron, 0, .199, s*.847, .884, .018, .032, .006)
        for dx in (-.418, .418):
            shell.cyl(steel, dx, .29, s*.862, .023, .011, 'z')
            shell.cyl(carbon, dx, .29, s*.868, .011, .006, 'z', 6)
        # Lidar bay, centre lens, status LEDs and bumper covers.
        shell.box(iron, s*.996, .274, 0, .062, .20, .68, .03)
        shell.box(seal, s*1.019, .269, 0, .048, .175, .576, .024)
        shell.cyl(glass, s*1.018, .268, 0, .089, .152, 'y', 28)
        shell.cyl(iron, s*1.018, .353, 0, .096, .018)
        for z in (-.216, .216):
            shell.cyl(steel, s*1.048, .27, z, .034, .017, 'x')
            shell.cyl(glass, s*1.057, .27, z, .027, .007, 'x')
        for x in (-.71, .71):
            shell.cyl(carbon, x, .178, s*.864, .019, .012, 'z')
        shell.box(blue, .01, .386, s*.861, .339, .028, .004)
        shell.box(ice, -.245, .383, s*.863, .072, .027, .005)
        for j in range(5):
            shell.box(iron, .322+j*.017, .378, s*.86, .007, .092, .006)
    shell.finish()
    for i, x in enumerate([-.62, .62]):
        w = Part('Caster'+str(i), 'Robot', (x, .139, 0))
        for s in sides:
            w.lathe(rubber, 0, 0, .692*s, [(-.085, .113), (-.064, .14), (.064, .14), (.085, .113)], 'z', 32)
            w.cyl(steel, 0, 0, .778*s, .088, .012, 'z', 24)
            w.cyl(iron, 0, 0, .785*s, .059, .014, 'z', 24)
            w.cyl(chrome, 0, 0, .798*s, .035, .017, 'z', 6)
        w.finish()
    up = Part('Deck', 'Robot', (0, .72, 0))
    up.shell(carbon, [(-.076, 1.728, 1.418, .189), (-.048, 1.767, 1.46, .198)], 7)
    up.shell(sky, [(-.052, 1.765, 1.459, .198), (-.041, 1.788, 1.477, .202),
                   (-.014, 1.788, 1.477, .202), (-.004, 1.766, 1.454, .199)], 8)
    up.shell(iron, [(-.01, 1.683, 1.38, .17), (0, 1.66, 1.36, .162)], 6)
    top(up, agv, -.731, -.614, .731, .614, .0002,
        [(721, 563), (1067, 455), (746, 338), (395, 438)])
    for s in sides:
        for x in (-.762, .762):
            up.cyl(chrome, x, .001, .559*s, .023, .004, 'y', 12)
            up.cyl(iron, x, .004, .559*s, .009, .004, 'y', 6)
    up.finish()
    lifts = Part('Jack', 'Robot', (0, .628, 0))
    for s in sides:
        lifts.box(iron, 0, .5, s*.408, 1.26, 1., .122)
        for x in (-.59, .59):
            lifts.cyl(chrome, x, .5, s*.49, .042, 1)
    lifts.finish()
    for i in range(5):
        b = Part('Bellows'+str(i), 'Robot', (0, .631, 0))
        b.box(carbon, 0, 0, 0, 1.34, .021, 1.024, .007)
        b.finish()


def conveyors():
    for j, (l, r, width) in enumerate([(-18., -9., 1.51), (-7., -3.18, 1.51), (-3.18, -.36, 3.19)]):
        m = Part('RollerLine'+str(j))
        length, cx, mid = r-l, (l+r)/2, (width-1.51)*.5
        for s in sides:
            z = mid + s*(width*.5+.036)
            m.box(blue, cx, .834, z, length, .192, .114, .02)
            m.box(steel, cx, .934, z, length, .152, .104, .009)
            m.box(chrome, cx, 1.014, z, length, .018, .103)
            m.box(iron, cx, .845, z+s*.06, length, .012, .008)
            m.box(navy, cx, .748, z, length, .03, .136)
            for i in range(int(length/.35)):
                px = l+.15+i*.35
                m.cyl(iron, px, .935, z+s*.055, .027, .017, 'z', 10)
                m.cyl(chrome, px, .935, z+s*.067, .019, .016, 'z', 6)
        for k in range(math.ceil(length/1.64)+1):
            x = l+.16+(length-.32)*k/math.ceil(length/1.64)
            m.box(blue, x, .43, mid, .108, .081, width)
            for s in sides:
                z = mid + s*(width*.5-.032)
                m.box(blue, x, .435, z, .147, .802, .152, .014)
                m.box(navy, x, .044, z, .291, .056, .272, .012)
                m.box(rubber, x, .011, z, .27, .022, .25)
                m.box(blue, x, .756, z+s*.092, .202, .21, .043, .011)
                for a in sides:
                    m.cyl(steel, x+a*.109, .08, z+.091, .025, .042, 'y', 6)
                    m.cyl(chrome, x+a*.066, .784, z+s*.13, .022, .021, 'z', 8)
        m.box(carbon, cx, .84, mid, length, .072, width)
        m.finish()
        rolls = Part('Rollers'+str(j))
        count = round(length/.154)
        for i in range(count):
            x = l + (i+.5)*length/count
            rolls.cyl(chrome, x, .977, mid, .073, width-.065, 'z', 18)
            for s in sides:
                rolls.cyl(iron, x, .977, mid+s*(width*.5-.017), .057, .072, 'z', 10)
        rolls.finish()

    sc = Part('Reader', location=(-11.62, 0, 0))
    sc.shell(white, [(2.611,.545,2.10,.042), (2.74,.545,2.1,.046),
                     (2.971,.36,1.82,.064), (2.981,.339,1.8,.069)], 3)
    sc.box(carbon, 0, 2.556, 0, .364, .161, .536, .045)
    sc.box(red, 0, 2.47, 0, .118, .032, .39, .012)
    for s in [-1]:
        sc.box(blue, 0, 1.779, s*.954, .262, 1.884, .182, .024)
        sc.box(navy, 0, .931, s*.918, .405, .28, .20, .022)
        sc.box(blue, 0, 2.718, s*.986, .56, .24, .216, .03)
        sc.box(steel, 0, 2.619, s*1.099, .492, .021, .012)
        sc.box(ice, 0, 1.941, s*.855, .051, 1.168, .012)
        for dx in (-.085, .085):
            for y in (.875, 1.005, 2.702):
                sc.cyl(chrome, dx, y, s*(1.099 if y>2 else 1.024), .024, .014, 'z', 12)
    sc.cyl(iron, 0, 2.909, .94, .128, .16)
    sc.cyl(carbon, 0, 3.015, .94, .129, .055)
    sc.lathe(green, 0, 3.034, .94, [(0,.105),(.203,.105),(.227,.09)], 'y', 24)
    for y in (3.065, 3.20):
        sc.cyl(green, 0, y, .94, .11, .016)
    sc.box(blue, 0, 2.718, .986, .56, .24, .216, .03)
    front(sc, sorter, -.253, 2.612, .253, 2.827, 1.099, [(989,333),(1090,324),(1092,264),(990,273)])
    sc.finish()
    instance('Reader', 'SortReader', (-4.5, 0, 0))

    unit = Part('DiverterRail')
    unit.box(navy, -1.87, 1.084, -1.28, 2.02, .28, .866, .034)
    unit.box(white, -1.87, 1.315, -1.298, 1.994, .273, .87, .032)
    for x in [-2.49, -1.25]:
        unit.box(blue, x, .512, -1.47, .133, 1.018, .138)
        unit.cyl(steel, x, 1.243, -1.763, .112, 1.94, 'z')
    unit.finish()
    p = Part('Pusher')
    p.box(amber, -1.87, 1.253, -.663, 1.626, .386, .142, .02)
    p.box(rubber, -1.87, 1.253, -.587, 1.557, .289, .012)
    for x in (-2.49, -1.25):
        p.cyl(chrome, x, 1.243, -1.746, .062, 2.07, 'z')
        p.cyl(iron, x, 1.243, -.753, .114, .048, 'z')
    p.finish()

def lorry(open_top=False):
    make_node('Lorry', None, (8, 0, 0))
    m = Part('Chassis', 'Lorry')
    m.box(iron, 4.45, .925, 0, 8.67, .378, 1.654, .048)
    m.box(carbon, 4.26, 1.116, 0, 8.389, .165, 2.145, .044)
    m.box(steel, 4.13, .741, 0, 2.106, .618, 1.846, .108)
    for s in sides:
        for x in (3.36, 4.93, 6.43, 7.01):
            m.box(carbon, x, .726, s*.973, .087, .684, .064)
        m.box(iron, 6.704, .722, s*.909, .826, .578, .336, .057)
        for y in (.548,.906):
            m.box(chrome, 4.144, y, s*1.101, 2.189, .108, .101, .026)
        for x in (.336, 2.862, 5.065, 6.337):
            m.box(carbon, x, 1.11, s*1.107, .206, .11, .106, .01)
            m.box(amber, x, 1.116, s*1.168, .131, .061, .016)
        for x, length in [(1.83, 2.178), (5.888, 1.03), (8.146, 1.073)]:
            m.box(iron, x, 1.053, s*.963, length, .087, .45, .023)
            for k in sides:
                a = x + k*(length*.5-.154)
                m.strut(iron, (a, 1.05, s*.965), (a+k*.26, .803, s*.965), .084, .441)
        m.box(carbon, .538, .544, s*.956, .073, .664, .49)
        m.box(red, .024, .927, s*.9, .10, .135, .356)
    m.finish()

    # Use the side photograph on the cab door, fairing and recessed equipment
    # panels. The profile follows the wheel arch to keep the tyre independent.
    cab = Part('Cab', 'Lorry')
    cab.shell(white, [(1.10, 2.26, 2.13, .14, 7.8),
                      (1.33, 2.36, 2.255, .151, 7.808),
                      (1.774, 2.327, 2.241, .15, 7.786),
                      (2.702, 2.019, 2.199, .136, 7.646),
                      (2.84, 1.972, 2.178, .17, 7.636),
                      (3.112, 1.795, 2.138, .169, 7.575),
                      (3.203, 1.64, 2.081, .174, 7.535)], 6)
    cab.shell(white, [(3.119, 1.52, 2.059, .137, 7.454),
                      (3.32, 1.246, 2.048, .159, 7.343),
                      (3.489, .885, 1.97, .186, 7.157),
                      (3.548, .511, 1.914, .193, 7.003)], 6)
    cab.box(white, 8.793, .72, 0, .494, .616, 2.26,.085)
    cab.box(iron, 8.768, .389, 0, .538, .114, 2.233, .036)
    cab.box(white, 7.034, 1.025, 0, .86, .503, 2.182, .071)
    cab.box(carbon, 6.578, 2.177, 0, .125, 1.85, 1.84,.032)
    for s in sides:
        contour = [(431, 376), (430, 616), (314, 616), (267, 623), (237, 637),
                   (204, 672), (189, 713), (132, 713), (128,535), (161,392),
                   (197, 377)]
        pts = [(9.19-u*.00597, (838-v)*.00583, s*1.147) for u,v in contour]
        if s == -1:
            pts, contour = pts[::-1], contour[::-1]
        cab.panel(truck, pts, contour)
        cab.box(white, 7.977, 2.293, s*1.109, 1.21, .799, .038,.017)
        cab.box(white, 7.102, 2.014, s*1.099, .94, 1.347, .062, .026)
        cab.box(white, 8.288, 1.357, s*1.085, .89, .529, .081,.024)
        cab.strut(iron, (8.441, 1.742, s*1.143), (8.524, 1.817, s*1.394), .054)
        cab.strut(iron, (8.423, 2.57, s*1.116), (8.535, 2.559, s*1.378), .045)
        cab.strut(iron, (8.524, 1.817, s*1.376), (8.535, 2.591, s*1.378), .041)
        for y, h in [(2.32,.451), (1.961,.221)]:
            cab.box(carbon, 8.546, y, s*1.378, .142, h, .238, .057)
        cab.box(white, 8.912, 1.373, s*.889, .178, .638, .455, .045)
        cab.box(iron, 9.027, .781, s*.878, .064, .31, .377, .033)
        cab.box(lamp, 9.067, .804, s*.872, .038, .165, .287, .026)
        cab.box(amber, 9.065, .906, s*.89, .034, .038, .277)
        cab.box(iron, 8.743, .615, s*1.11, .461, .065, .116)
        cab.box(chrome, 8.726, .572, s*1.124, .438, .029, .106)
        cab.box(amber, 8.74, .865, s*1.139, .144, .059, .027, .012)
        # Fairing over the front axle; match the curve of the photographed cab.
        for j in range(16):
            u, v = j*pi/16, (j+1)*pi/16
            cab.strut(iron, (8.146+.558*cos(u), .496+.558*sin(u), 1.134*s),
                      (8.146+.558*cos(v), .496+.558*sin(v), 1.134*s), .052, .092)
        cab.box(steel,7.355,.603,1.045*s,.22,.34,.155,.026)
    for key, dw, dh, off in [(seal,1.063,.029,.008), (glass,1.021,0,.021)]:
        cab.panel(key, [(8.964+off, 1.788-dh, dw), (8.964+off, 1.788-dh, -dw),
                        (8.65+off, 2.707+dh, -dw), (8.65+off, 2.707+dh, dw)])
    for z in (-.417, .465):
        cab.strut(iron, (8.998,1.793,z+.287), (8.921,2.015,z-.149),.032)
        cab.strut(carbon,(8.923,2.011,z-.391),(8.906,2.046,z+.301),.025)
    cab.box(carbon, 9.014, 1.328, 0, .112, .515, 1.557, .032)
    for i in range(6):
        cab.box(iron, 9.068, 1.11+i*.082, 0, .035, .026, 1.554-i*.041)
    for y in (1.24, 1.541):
        cab.box(chrome, 9.071, y, 0, .062, .049, 1.595,.02)
    cab.box(iron, 9.047, .74, 0, .05, .334, 1.155, .023)
    cab.box(amber, 9.08, .755, 0, .024, .145, .512)
    for z in (-.595,.595):
        cab.box(carbon,8.432,2.082,z,.109,.812,.059,.017)
    cab.box(iron,8.682,2.75,0,.156,.069,2.121,.023)
    cab.finish()
    # Independent four-axle wheel centres, tread rings, hubs, studs and rims.
    wheel = Part('Wheel0', 'Lorry', (1.274, .503, 0))
    for s in sides:
        wheel.lathe(rubber, 0, 0, s*.967,
                    [(-.178,.387),(-.171,.463),(-.151,.49),(-.126,.503),
                     (.126,.503),(.15,.49),(.17,.462),(.178,.387)], 'z', 44)
        wheel.cyl(seal, 0, 0, s*1.147, .398, .009, 'z', 44)
        wheel.cyl(rubber, 0, 0, s*1.155, .38, .012, 'z', 44)
        wheel.cyl(chrome, 0, 0, s*1.16, .298, .035, 'z', 40)
        wheel.cyl(iron, 0, 0, s*1.179, .247, .017, 'z', 40)
        wheel.cyl(steel, 0, 0, s*1.19, .215, .018, 'z', 40)
        wheel.cyl(iron, 0, 0, s*1.203, .109, .051, 'z', 28)
        wheel.cyl(carbon, 0, 0, s*1.232, .077, .015, 'z', 20)
        for i in range(10):
            a = i*.2*pi
            wheel.cyl(seal,.25*cos(a),.25*sin(a),s*1.189,.031,.019,'z',10)
            wheel.cyl(chrome,.146*cos(a),.146*sin(a),s*1.216,.017,.031,'z',6)
    wheel.finish()
    for i, x in enumerate([2.394, 5.888, 8.146], 1):
        instance('Wheel0', 'Wheel'+str(i), (x,.503,0), 'Lorry')

    m = Part('Trailer', 'Lorry')
    m.box(blue, 3.24, 1.242, 0, 6.48, .19, 2.378,.017)
    m.box(iron, 3.24, 1.331, 0, 6.457, .021, 2.252)
    top(m, inside, .021, -1.08, 6.4, 1.076, 1.344, rect(576,573,1664,599))
    # Powered conveyor tracks recessed into the vehicle floor.
    for s in sides:
        m.box(iron, 2.55, 1.345, s*.392, 5.12, .026, .232)
        for i in range(45):
            m.cyl(chrome, .061+.113*i, 1.332, s*.392, .048, .198, 'z', 12)
        m.box(steel, 2.55, 1.351, s*.682, 5.12, .02, .047)
        if not open_top:
            m.box(amber, 4.826, 1.407, s*.38, .067, .106, .291, .014)
    bridge = Part('Bridge', 'Lorry', (.008, 1.376, 0))
    bridge.box(steel, -.132, -.039, 0, .268, .078, 1.31)
    for z in (-.63, .63):
        bridge.box(amber, -.133, -.022, z, .27, .047, .047)
    bridge.finish()
    m.box(steel, 3.24, 2.529, -1.128, 6.477, 2.307,.077)
    front(m, inside, .055,1.38,6.385,3.524,-1.086,rect(615,259,1577,557))
    if not open_top:
        for i in range(12):
            m.box(steel, .178+i*.551, 3.546,0,.058,.061,2.181)
        m.box(blue, 3.239, 3.627, 0, 6.494, .106, 2.363,.021)
    m.box(blue, 6.411, 2.469, 0, .09, 2.326, 2.38)
    for s in sides:
        if not open_top or s < 0:
            m.box(blue, 3.237, 3.561, 1.151*s, 6.471,.123,.112)
        for x in (.092,6.38):
            m.box(blue, x,2.406,1.147*s,.159,2.444,.104,.016)
            for y in (1.268,3.563):
                m.box(navy,x,y,1.15*s,.162,.167,.138,.021)
                m.box(carbon,x,y,1.222*s,.061,.086,.019,.009)
        for i in range(12):
            m.box(white if i%2 else red, .366+i*.524,1.244,1.197*s,.21,.041,.011)
            if not open_top or s < 0:
                m.cyl(steel, .366+i*.524, 3.567, 1.211*s, .016, .021, 'z', 8)
        for dx in (.244, 6.225):
            m.box(amber, dx, 3.564, 1.216*s, .117, .047, .021)
            m.box(white, dx, 1.216, 1.216*s, .079, .075, .021)
        for x in (.372, 5.928):
            m.box(red, x, 1.131, 1.151*s, .232, .06, .055, .018)
        for y in (1.45,1.86,2.55,3.23):
            m.box(chrome,.081,y,1.218*s,.137,.089,.041,.009)
    m.finish()
    # Four hinged, rigid panels run along the underside of the roof. The
    # separate rear roller screen unrolls vertically behind the bridge.
    panel = 2.182 / 4
    side = Part('Shutter0', 'Lorry', (0, 3.54, 1.121))
    side.box(blue, 3.234, panel/2, 0, 6.185, panel-.003, .059, .007)
    for i in range(24):
        side.box(blue, .267+i*.257, panel/2, .042, .113, panel-.012, .072, .011)
    side.finish()
    for j in range(1,4):
        instance('Shutter0', 'Shutter'+str(j), (0, 3.54, 1.121-panel*j), 'Lorry')
    for j in range(4):
        nodes['Shutter'+str(j)].rotation_euler.x = -pi/2
    d = Part('Curtain', 'Lorry', (0, 3.535, 0))
    d.box(blue,.027,-1.087,0,.064,2.174,2.246)
    for i in range(12):
        d.box(blue,-.019,-1.087,-1.023+.185*i,.054,2.172,.084)
    for z in [-.891,-.367,.367,.891]:
        d.cyl(steel,-.062,-1.09,z,.023,2.14)
    d.finish()
    # The aluminium sill and catches move down as a rigid part of the shutter.
    sill = Part('Sill', 'Lorry', (0, 3.54, 0))
    sill.box(iron, 3.237, 0, 1.19, 6.17, .092, .063, .009)
    sill.box(chrome, 3.237, .022, 1.227, 6.17, .038, .019)
    for i in range(7):
        x = .477 + .925*i
        sill.box(steel, x, .001, 1.235, .097, .126, .019, .01)
        sill.box(iron, x, -.006, 1.249, .05, .067, .011)
        sill.cyl(chrome, x, -.001, 1.257, .012, .012, 'z', 6)
    sill.box(steel, -.055, .004, 0, .098, .103, 2.26, .019)
    sill.finish()
