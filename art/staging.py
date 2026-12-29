"""Outbound marshalling lanes, unit loads and a parked electric counterbalance truck."""
from facility import *


def _markings():
    marks = Part('MarshallingLines', 'Staging')
    for x in [-1.55, .62, 2.79, 4.96]:
        marks.box(amber, x, .011, 12.265, .084, .008, 3.91)
    for z in [10.35, 14.18]:
        marks.box(amber, 1.705, .010, z, 6.51, .008, .08)
    for i, x in enumerate([-.465, 1.705, 3.875]):
        for dx in [-.83, .83]:
            marks.box(amber, x+dx, .01, 12.02, .37, .008, .064)
        # Rotate the glyphs from the warehouse sign plane onto the floor.
        label = 'S-0'+str(i+1)
        marks.box(slate, x, .012, 13.806, 1.416, .01, .515)
        lettering(label, 'Staging', (x, .023, 13.806), 1.085, .321, paint)
        nodes['ID '+label].rotation_euler.x = -pi/2
    # A separate vehicle parking apron. Its open corner marks do not extend
    # into the pedestrian aisle or designate an additional staging location.
    for a in sides:
        for b in sides:
            x, z = 7.86+2.288*a, 12.35+1.436*b
            marks.box(stripe, x-.303*a, .009, z, .68, .008, .074)
            marks.box(stripe, x, .009, z-.284*b, .074, .008, .511)
    marks.finish()

    # Keep the floor numbers in the clear between the posts and the loads.
    guard = Part('StagingBarrier', 'Staging')
    for a, b, intervals in [(-1.55, 4.96, 3), (5.57, 10.15, 2)]:
        for n in range(intervals+1):
            x = a+(b-a)*n/intervals
            guard.box(carbon, x, .041, 14.61, .229, .082, .23)
            guard.cyl(amber, x, .365, 14.61, .073, .686, count=10)
            guard.cyl(iron, x, .136, 14.61, .077, .115, count=10)
            guard.cyl(carbon, x, .698, 14.61, .074, .04, count=10)
        for y in [.32, .602]:
            guard.cyl(amber, (a+b)/2, y, 14.61, .041, b-a, 'x', 10)
            for x in [a+.164, b-.164]:
                guard.cyl(carbon, x, y, 14.61, .043, .13, 'x', 10)
    guard.finish()


def _loads():
    # Every load is a separate editable root. One deck and three modular
    # course meshes are shared across the five pallets.
    templates = {}

    def deck(p):
        for x in [-.52, 0, .52]:
            p.box(paper, x, .011, 0, .16, .022, .994)
            for z in [-.421, 0, .421]:
                p.box(paper, x, .066, z, .145, .09, .142)
        for z in [-.421, 0, .421]:
            p.box(paper, 0, .119, z, 1.205, .018, .155)
        for n in range(7):
            p.box(paper, (n-3)*.179, .14, 0, .128, .024, 1.0)
        # Dark stamp on the centre block and a pair of timber lashing holes.
        p.box(iron, 0, .067, .493, .084, .04, .003)
        for s in sides:
            p.box(paper, s*.518, .096, .494, .095, .016, .003)

    def cartons(p):
        for i in sides:
            for j in sides:
                x, z = i*.294, j*.244
                p.box(paper, x, .17, z, .579, .34, .48, .008)
                top(p, stock, x-.282, z-.236, x+.282, z+.236, .341,
                    [(416, 232), (1343, 164), (969, 64), (112, 124)])
                if j > 0:
                    front(p, stock, x-.282, .006, x+.282, .334, .485,
                          [(411, 1000), (1358, 903), (1356, 175), (413, 244)])
                p.panel(stock, [(i*.584, .006, z+i*.234), (i*.584, .006, z-i*.234),
                               (i*.584, .334, z-i*.234), (i*.584, .334, z+i*.234)],
                        [(105, 820), (396, 992), (396, 239), (105, 137)])

    def film(p):
        p.box(wall, 0, .129, 0, 1.16, .258, .953, .022)
        for s in sides:
            x = s*.284
            front(p, cargo, x-.281, .009, x+.281, .248, .478, rect(162, 110, 278, 168))
            p.panel(cargo, [(s*.581, .009, s*.458), (s*.581, .009, -s*.458),
                            (s*.581, .247, -s*.458), (s*.581, .247, s*.458)],
                    rect(162, 114, 278, 163))
        for h in [.062, .232]:
            p.box(white, 0, h, 0, 1.166, .013, .962)

    def totes(p):
        for x in [-.292, .292]:
            for z in [-.237, .237]:
                p.shell(blue, [(0, .533, .425, .038, x, z),
                               (.259, .565, .448, .03, x, z)], 1)
                p.box(navy, x, .259, z, .575, .02, .458)
                p.box(sky, x, .28, z, .578, .025, .46)
                p.box(blue, x, .296, z, .53, .014, .406)
                for dx in [-.223, .223]:
                    p.box(sky, x+dx, .145, z, .02, .204, .454)
                if z > 0:
                    p.box(navy, x, .203, .462, .168, .055, .012)
                    p.box(paint, x-.058, .111, .462, .146, .076, .012)

    for name, x, z, kind, count, pitch in [
        ('A', -.486, 11.13, cartons, 4, .345),
        ('B', -.451, 12.81, film, 3, .26),
        ('C', 1.724, 11.17, totes, 2, .305),
        ('D', 3.884, 11.19, film, 5, .26),
        ('E', 3.846, 12.81, cartons, 2, .345),
    ]:
        parent = 'BufferLoad'+name
        make_node(parent, 'Staging', (x, 0, z))
        for i in range(count+1):
            build = deck if i == 0 else kind
            level = (0, .152+(i-1)*pitch if i else 0, 0)
            key = parent+'_'+str(i)
            if build in templates:
                instance(templates[build], key, level, parent)
            else:
                piece = Part(key, parent, level)
                build(piece)
                piece.finish()
                templates[build] = key
        # PET strapping loops over the whole stack, not each carton.
        if kind is not totes:
            straps = Part('Binding'+name, parent)
            h = .152+count*pitch
            color = carbon if kind == cartons else sky
            depth = .978 if kind == cartons else .97
            for i in sides:
                straps.box(color, i*.298, h, 0, .026, .008, depth)
                for j in sides:
                    straps.box(color, i*.298, (h+.149)/2, j*depth*.5, .026, h-.149, .008)
            straps.box(paint, .126, h-.125, depth/2+.002, .18, .113, .005)
            for k in range(8):
                straps.box(carbon, .063+k*.017, h-.139, depth/2+.006, .005+k%3*.002, .052, .003)
            straps.finish()


def _wheels():
    # A shared solid tyre, machined dish, separate hub and six lug nuts.
    for axle, x, radius in [('Drive', -.749, .345), ('Steer', .866, .27)]:
        for side in (1, -1):
            # The tread crowns project 10 mm past the 345 mm carcass.
            pos = (x, radius*(.355/.345), .48*side)
            key = axle+'Tyre'
            if axle == 'Drive' and side > 0:
                tyre = Part(key+'R', 'Forklift', pos)
                tyre.lathe(rubber, 0, 0, 0, [(-.106,.305), (-.086,.345), (.086,.345),
                                             (.111,.318), (.115,.267), (.114,.21)], 'z', 28)
                tyre.lathe(iron, 0, 0, 0, [(.102,.221), (.119,.209), (.122,.183),
                                           (.106,.157)], 'z', 24)
                tyre.cyl(steel, 0, 0, .117, .157, .018, 'z', 20)
                tyre.cyl(amber, 0, 0, .132, .089, .039, 'z', 18)
                tyre.cyl(iron, 0, 0, .154, .048, .013, 'z', 14)
                for k in range(6):
                    a = k*pi/3
                    tyre.cyl(carbon, .12*cos(a), .12*sin(a), .133, .018, .019, 'z', 6)
                for k in range(28):
                    a = k*pi/14
                    tyre.strut(seal, (.342*cos(a), .342*sin(a), -.087),
                               (.342*cos(a+.072), .342*sin(a+.072), .087), .012, .026)
                tyre.finish()
            else:
                obj = instance('DriveTyreR', key+('L' if side < 0 else 'R'), pos, 'Forklift')
                obj.rotation_euler.z = pi if side < 0 else 0
                obj.scale = (radius/.345, .94 if axle=='Steer' else 1, radius/.345)


def _lift():
    truck_root = make_node('Forklift', 'Staging', (8.27, 0, 12.14))
    truck_root.rotation_euler.z = math.radians(18)
    body = Part('Counterweight', 'Forklift')
    body.box(carbon, .091, .319, 0, 2.257, .309, .818, .063)
    body.box(iron, -.159, .504, 0, 1.815, .192, 1.021, .041)
    body.shell(orange, [(.195,.491,.688,.108,1.012), (.396,.636,.8,.109,.983),
                        (.617,.927,1.127,.171,.863), (.939,.866,1.144,.178,.852),
                        (1.044,.727,1.081,.198,.879)], 4)
    body.shell(amber, [(.392,.91,.932,.061,.062), (.655,1.168,1.122,.072,.073),
                       (.921,1.046,1.069,.077,.092), (.99,1.015,1.04,.089,.095)], 3)
    body.box(seal, .433, 1.03, 0, 1.14, .076, 1.031, .054)
    body.box(amber, .91, 1.027, 0, .461, .093, 1.026, .042)
    body.box(iron, 1.289, .748, 0, .055, .257, .651, .028)
    for i in range(5):
        body.box(seal, 1.319, .666+i*.041, 0, .02, .021, .563)
    body.box(carbon, 1.257, .43, 0, .145, .199, .654, .046)
    for s in sides:
        body.box(red, 1.273, .914, s*.34, .084, .078, .18, .014)
        body.box(iron, -.724, .735, s*.403, .718, .102, .436, .026)
        body.box(amber, -.724, .784, s*.403, .702, .037, .433)
        body.box(carbon, -.194, .323, s*.526, .476, .07, .151)
        for j in range(6):
            body.box(steel, -.376+j*.075, .367, s*.546, .02, .019, .102)
        for j in range(4):
            body.box(iron, .697+j*.072, .804, s*.574, .028, .119, .016)
        body.box(red, .975, .908, s*.568, .172, .062, .024)
        body.box(paint, .187, .688, s*.563, .34, .021, .008)
    body.finish()
    _wheels()
    lettering('FL-01', 'Forklift', (.188, .804, .565), .343, .108, carbon)

    cage = Part('OverheadGuard', 'Forklift')
    for s in sides:
        z = .484*s
        cage.strut(carbon, (-.902,.734,z), (-.582,2.098,z), .093, .081)
        cage.strut(carbon, (.648,.984,z), (.565,2.106,z), .094, .084)
        cage.box(carbon, -.008, 2.097, z, 1.411, .117, .094)
        cage.box(amber, -.008, 2.16, z, 1.452, .055, .113)
        cage.box(iron, -.691, 2.028, z, .176, .157, .178, .032)
        cage.box(lamp, -.781, 2.03, z, .023, .101, .137)
        cage.box(red, .699, 2.08, z, .029, .067, .088)
        cage.strut(iron, (-.692,1.685,z), (-.68,1.744,s*.654), .03)
        cage.box(carbon, -.666, 1.738, s*.663, .069, .199, .108, .022)
        cage.box(chrome, -.628, 1.738, s*.663, .01, .169, .088)
        cage.strut(iron, (.548,1.011,z), (.232,1.232,z), .039)
        cage.strut(carbon, (.592,1.232,z), (.182,1.232,z), .054)
    for x in [-.633,.631]:
        cage.box(seal, x, 2.105, 0, .087, .084, .951)
    for z in [-.335, -.167, 0, .167, .335]:
        cage.box(iron, 0, 2.125, z, 1.194, .041, .076)
    cage.box(amber, .405, 2.158, 0, .451, .052, .912)
    cage.cyl(iron, .483, 2.21, -.235, .103, .066)
    cage.lathe(orange, .483, 2.24, -.235, [(0,.081),(.121,.075),(.146,.049)], count=12)
    cage.cyl(amber, .483, 2.296, -.235, .084, .043, count=12)
    cage.finish()

    cab = Part('OperatorConsole', 'Forklift')
    cab.box(rubber, .161, 1.13, 0, .56, .142, .562, .056)
    cab.strut(seal, (.364,1.118,0), (.471,1.622,0), .128, .576)
    cab.box(rubber, .465, 1.603, 0, .139, .099, .556, .047)
    cab.box(iron, .476, 1.694, 0, .037, .203, .181)
    cab.box(carbon, .472, 1.773, 0, .137, .152, .327, .044)
    cab.box(iron, -.784, .88, 0, .274, .301, .86, .036)
    cab.strut(carbon, (-.761,.855,0), (-.453,1.351,0), .114, .115)
    cab.strut(steel, (-.516,1.246,0), (-.41,1.42,0), .043)
    # A tilted steering ring and three spokes, facing the empty driver's seat.
    rim = [(-.41+.153*cos(a), 1.42-.094*cos(a), .18*sin(a))
           for a in [k*pi/9 for k in range(18)]]
    for i, point in enumerate(rim):
        cab.strut(seal, rim[i-1], point, .023)
        if i%6 == 0:
            cab.strut(iron, (-.41,1.42,0), point, .025)
    for i in range(3):
        z = -.275-i*.074
        cab.strut(steel, (-.589,.946,z), (-.36,1.249,z), .022)
        cab.cyl(carbon, -.36, 1.263, z, .031, .07, count=8)
    cab.box(red, .112, 1.167, .313, .083, .123, .04)
    cab.finish()

    mast = Part('LiftMast', 'Forklift')
    for s in sides:
        z = .395*s
        mast.box(seal, -1.123, 1.204, z, .143, 2.19, .136)
        mast.box(iron, -1.173, 1.243, z+s*.079, .138, 2.101, .038)
        mast.box(steel, -1.214, 1.205, z, .049, 2.13, .067)
        mast.cyl(carbon, -1.114, .748, s*.255, .065, 1.221)
        mast.cyl(chrome, -1.114, 1.729, s*.255, .035, .812)
        mast.cyl(steel, -1.177, 2.141, s*.253, .092, .049, 'z')
        mast.box(iron, -1.264, 1.295, s*.252, .028, 1.713, .039)
        mast.strut(steel, (-1.076,.896,z), (-.899,.577,z), .052)
        mast.box(carbon, -1.281, .766, s*.552, .064, 1.143, .053)
        z = s*.295
        mast.box(iron, -1.354, .386, z, .081, .676, .126)
        mast.box(iron, -1.864, .064, z, 1.092, .058, .129)
        mast.strut(iron, (-2.403,.063,z), (-2.584,.043,z), .033, .121)
    for y in [.209, 2.271]:
        mast.box(carbon, -1.127, y, 0, .158, .113, .919)
    for y in [.306,.681,1.319]:
        mast.box(carbon, -1.277, y, 0, .087, .068, 1.148)
    for i in range(-3,4):
        mast.box(iron, -1.277, .989, .134*i, .031, .614, .029)
    mast.finish()


def staging_area():
    make_node('Staging', None, (0,0,0))
    _markings()
    _loads()
    _lift()
