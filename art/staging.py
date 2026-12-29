"""Outbound marshalling lanes, shuttle PT-01 and rear-steered lift truck FL-01."""
from facility import *
from packing import _tube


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
    for centre, half in ((7.64,.812), (10.81,2.218)):
        for a in sides:
            for b in sides:
                x, z = centre+half*a, 11.4+.879*b
                marks.box(stripe, x-.194*a, .009, z, .46, .008, .064)
                marks.box(stripe, x, .009, z-.213*b, .064, .008, .361)
    for s in sides:
        marks.box(track, 6.55, .008, 11.4+s*.429, 3.511, .009, .137)
    for i in range(6):
        marks.box(slate, 5.46+.436*i, .008, 11.4, .156, .008, .097)
    for i in range(5):
        marks.strut(amber, (14.81+i*.16,.01,10.31), (15.12+i*.16,.01,10.86), .012,.064)
    marks.finish()

    # Keep the floor numbers in the clear between the posts and the loads.
    guard = Part('StagingBarrier', 'Staging')
    for a, b, intervals in [(-1.55, 4.96, 3), (5.57, 15.85, 5)]:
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
    # course meshes are shared across the five fixed pallets and PL-03.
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
        ('E', 1.702, 12.81, cartons, 2, .345),
        # One independent root stays with the packet throughout the transfer.
        # The empty front cell in S-03 is its destination, not a second copy.
        ('F', 5.46, 11.4, cartons, 3, .345),
    ]:
        parent = 'BufferLoad'+name
        make_node(parent, 'Staging', (x, .38 if name == 'F' else 0, z))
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
    lettering('PL-03', 'BufferLoadF', (0, .607, .497), .339, .089, paint, navy)


def _shuttle():
    make_node('TransferCart', 'Staging', (5.46,0,11.4))
    m = Part('TransferChassis','TransferCart')
    m.box(iron, 0,.172,0,1.27,.183,.74,.045)
    m.box(blue, 0,.271,0,1.351,.126,1.094,.044)
    m.box(steel, 0,.344,0,1.296,.036,1.065,.012)
    for r in [-.52,0,.52]:
        m.box(rubber,r,.371,0,.17,.018,1.017)
    for s in sides:
        m.box(seal, 0,.21,s*.525,1.265,.034,.053)
        m.box(amber,s*.64,.188,0,.095,.122,.867,.022)
        m.box(iron,s*.682,.219,0,.026,.129,.259)
        m.box(glass,s*.699,.241,0,.015,.069,.171)
        m.box(green,s*.551,.281,.551,.149,.038,.015)
        m.box(white,s*.381,.281,.551,.114,.022,.011)
    m.finish()
    lettering('PT-01','TransferCart',(0,.272,.551),.307,.077,paint)
    axle = Part('CartAxleL', 'TransferCart', (-.407,.1275,0))
    axle.cyl(steel,0,0,0,.041,.91,'z',10)
    for s in sides:
        axle.cyl(rubber,0,0,s*.429,.115,.092,'z',20)
        axle.cyl(chrome,0,0,s*.481,.077,.023,'z',14)
        axle.cyl(iron,0,0,s*.498,.035,.018,'z',8)
        axle.box(orange,0,.047,s*.495,.023,.038,.009)
    axle.finish()
    instance('CartAxleL','CartAxleR',(.407,.1275,0),'TransferCart')


def _wheels():
    # A shared solid tyre, machined dish, separate hub and six lug nuts.
    for axle, x, radius in [('Drive', -.749, .345), ('Steer', .866, .27)]:
        for side in (1, -1):
            # The tread crowns project 10 mm past the 345 mm carcass.
            pos = (x, radius*(.355/.345), .48*side)
            suffix = 'R' if side > 0 else 'L'
            parent = 'Forklift'
            if axle == 'Steer':
                parent = make_node('SteerKnuckle'+suffix, parent, pos).name
                pos = (0,0,0)
            roller = make_node(axle+'Roll'+suffix, parent, pos)
            key = axle+'Tyre'
            if axle == 'Drive' and side > 0:
                tyre = Part(key+'R', roller.name)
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
                obj = instance('DriveTyreR', key+suffix, (0,0,0), roller.name)
                obj.rotation_euler.z = pi if side < 0 else 0
                obj.scale = (radius/.345, .94 if axle=='Steer' else 1, radius/.345)


def _lift():
    make_node('Forklift', 'Staging', (11.42, 0, 11.40))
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
    # A tilted steering ring and three spokes.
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
    inner = Part('MastRunner', 'Forklift')
    forks = Part('ForkCarriage', 'Forklift')
    for s in sides:
        z = .395*s
        mast.box(seal, -1.123, 1.204, z, .143, 2.19, .136)
        mast.box(iron, -1.173, 1.243, z+s*.079, .138, 2.101, .038)
        inner.box(steel, -1.214, 1.169, z, .049, 2.058, .067)
        mast.cyl(carbon, -1.114, .748, s*.255, .065, 1.221)
        inner.cyl(chrome, -1.114, 1.547, s*.255, .035, 1.091)
        inner.cyl(steel, -1.177, 2.09, s*.253, .092, .049, 'z')
        inner.box(iron, -1.244, 1.389, s*.252, .028, 1.524, .039)
        mast.strut(steel, (-1.076,.896,z), (-.899,.577,z), .052)
        forks.box(carbon, -1.281, .766, s*.552, .064, 1.143, .053)
        # Tines are centred between the rows of pallet blocks. Upper contact
        # with the timber deck is 128 mm from its foot, not the top surface.
        z = s*.238
        forks.box(iron, -1.354, .386, z, .081, .676, .126)
        forks.box(iron, -1.864, .064, z, 1.092, .058, .129)
        forks.strut(iron, (-2.403,.063,z), (-2.584,.043,z), .033, .121)
    for y in [.209, 2.271]:
        mast.box(carbon, -1.127, y, 0, .158, .113, .919)
    for y in [.306,.681,1.319]:
        forks.box(carbon, -1.277, y, 0, .087, .068, 1.148)
    for i in range(-3,4):
        forks.box(iron, -1.277, .989, .134*i, .031, .614, .029)
    inner.box(iron, -1.197, 2.144, 0, .107, .069, .778)
    mast.finish()
    inner.finish()
    forks.finish()


def _driver():
    # Match the packers' uniform. The arms rest on the tilted wheel, both
    # boots reach the pedals and the harness runs over the high-vis vest.
    cloth, vest = 'Workwear twill', 'Lime high visibility'
    skin, band = 'Warm skin', 'Reflective webbing'
    worker = Part('LiftOperator', 'Forklift')
    for s in sides:
        z = s*.123
        worker.box(iron,-.553,.611,z,.201,.048,.137,.018)
        worker.box(seal,-.529,.668,z,.276,.089,.125,.032)
        _tube(worker,cloth,[
            (-.469,.683,z,.067),(-.452,.759,z,.071),(-.371,1.035,z,.078),
            (-.324,1.136,z,.081),(-.281,1.191,z,.094),(-.192,1.222,z,.099),
            (.019,1.265,z,.104),(.207,1.281,s*.098,.095)])
        _tube(worker,cloth,[
            (.161,1.641,.135*s,.061),(.101,1.606,.218*s,.074),
            (-.045,1.486,.241*s,.063),(-.116,1.451,.236*s,.056),
            (-.183,1.437,.227*s,.053),(-.326,1.414,.193*s,.041)])
        _tube(worker,rubber,[(-.305,1.418,.201*s,.044),(-.402,1.424,.178*s,.046),
                             (-.448,1.435,.159*s,.034)],8)
        worker.strut(rubber,(-.37,1.439,.183*s),(-.389,1.456,.131*s),.034)
    worker.shell(cloth,[(1.204,.278,.364,.086,.161),(1.304,.302,.397,.112,.182),
                        (1.407,.218,.357,.097,.196)],3)
    worker.shell(vest,[(1.321,.287,.411,.105,.193),(1.426,.256,.359,.108,.203),
                       (1.571,.241,.405,.11,.17),(1.648,.208,.393,.097,.152),
                       (1.714,.166,.229,.079,.171)],3)
    worker.shell(band,[(1.395,.279,.388,.108,.201),(1.435,.271,.377,.108,.201)],3)
    for s in sides:
        worker.strut(band,(.092,1.674,.132*s),(.269,1.645,.126*s),.019,.047)
        worker.strut(band,(.091,1.68,.132*s),(.046,1.527,.119*s),.018,.042)
    worker.strut(carbon,(.256,1.679,-.234),(.031,1.346,.186),.053,.022)
    worker.strut(carbon,(.031,1.346,.186),(.115,1.176,.306),.045,.022)
    worker.cyl(cloth,.173,1.704,0,.081,.068)
    worker.cyl(skin,.207,1.757,0,.064,.105)
    worker.finish()

    head = Part('DriverHead','Forklift',(.22,1.79,0))
    head.shell(skin,[(-.042,.104,.102,.044,-.099),(.002,.183,.135,.065,-.071),
                     (.066,.209,.168,.077,-.053),(.128,.172,.17,.071,-.041)],3)
    head.shell(rubber,[(-.017,.105,.114,.043,.014),(.065,.124,.173,.06,.002),
                       (.125,.133,.172,.064,-.006)],3)
    for s in sides:
        head.box(skin,-.037,.024,s*.086,.041,.057,.029,.012)
        head.box(glass,-.154,.051,s*.039,.023,.04,.076,.009)
        head.strut(carbon,(-.154,.055,.074*s),(-.033,.056,.094*s),.011)
    head.box(skin,-.157,.016,0,.04,.039,.031,.01)
    head.shell(amber,[(.078,.282,.217,.097,-.082),(.092,.281,.223,.1,-.08),
                      (.101,.224,.211,.094,-.051),(.154,.207,.192,.09,-.049),
                      (.195,.145,.134,.061,-.048),(.201,.091,.085,.039,-.048)],4)
    head.box(orange,-.051,.197,0,.141,.022,.051,.009)
    head.finish()


def staging_area():
    make_node('Staging', None, (0,0,0))
    _markings()
    _loads()
    _shuttle()
    _lift()
    _driver()
