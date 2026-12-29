"""Seven-deep AS/RS aisles behind the picking racks, in the hub's Y-up metres."""
from facility import *


ROW_X = (-19.5, -15, -10.5, -6, -1.5, 3, 7.5)
MID_Z = -19.90
PITCH = 1.70
TIERS = tuple(.62 + 1.63 * i for i in range(7))
STACKERS = ((-12.75, -16.50, 7.14), (.75, -23.30, 3.88))
# One-based addresses in the same order as reserveTasks in reserve.ts.
RETRIEVALS = ((3, 3, 6), (6, 4, 4))
PORT_Z = -12.05
TABLE_Y = .84

# Each shared mesh represents one vertical stack. A full-height opening
# between two rack frames contains seven pallet addresses, including gaps.
# F/f = stretch film, K/k = cartons, B = returnable totes, - = vacant.
STACKS = (
    'FkKFFBK', 'K-FkFKF', 'BKfFK-k', 'kFfKKBK',
    'FKB-kFF', 'KFfkB-K', 'KkF-KfB', 'fBFKkKF',
    'kKFf-FK', 'fKKBFkF', 'KB-FkFK', 'FfKKBf-',
)
PATTERNS = (
    (2, 9, 5, 4, 10, 7, 1),
    (6, 4, 3, 8, 5, 11, 10),
    (8, 2, 7, 0, 3, 5, 6),
    (3, 10, 4, 6, 11, 2, 7),
    (0, 6, 11, 1, 9, 8, 5),
    (1, 5, 8, 2, 7, 4, 9),
    (9, 7, 10, 11, 2, 1, 4),
)


def _rack(name, pos, enamel):
    rack = Part(name, 'HighBay', pos)
    # Eight vertical frames define seven storage positions in depth.
    for i in range(8):
        z = (i - 3.5) * PITCH
        end = i in (0, 7)
        for side in sides:
            x = side * .74
            rack.box(navy, x, 6.125, z, .117, 12.25, .121)
            rack.box(blue, x + side * .06, 6.125, z, .032, 12.25, .145)
            rack.box(iron, x, .039, z, .305, .078, .264)
            if end:
                # End-of-aisle impact protectors and two reflective bands.
                rack.box(amber, x, .436, z, .206, .802, .244)
                for y in (.275, .57):
                    rack.box(iron, x, y, z, .214, .09, .25)
        for level, y in enumerate(TIERS):
            sign = -1 if level % 2 else 1
            rack.strut(navy, (sign * .71, y - .07, z),
                       (-sign * .71, y + 1.56, z), .051, .043)
            if end:
                rack.strut(blue, (-sign * .71, y - .07, z + .034),
                           (sign * .71, y + 1.56, z + .034), .045, .038)
                rack.box(navy, 0, y - .084, z, 1.49, .087, .072)
        rack.box(navy, 0, 12.1, z, 1.5, .103, .096)

    for side in sides:
        # Orange load beams seat the pallet precisely at the lift height.
        for y in (*TIERS, 12.03):
            rack.box(enamel, side * .651, y - .08, 0, .154, .16, 11.9)
            rack.box(orange, side * .651, y - .018, 0, .17, .032, 11.89)
        rack.box(steel, side * .74, 12.21, 0, .083, .09, 11.915)
        for z in (-6.14, 6.14):
            rack.box(amber, side * .86, .445, z, .11, .89, .111)
            rack.box(iron, side * .86, .04, z, .259, .079, .205)
    for z in (-6.14, 6.14):
        rack.box(amber, 0, .395, z, 1.72, .106, .105)
    rack.finish()


def _load(m, x, y, code, moving=False):
    """A wooden skid, fork slots and one of five different load profiles."""
    if code == '-':
        return
    if not moving:
        m.box(paper, x, y + .018, 0, 1.406, .036, 1.338)
    # Runners are parallel to X, leaving two unobstructed side-entry tunnels.
    for dz in (-.58, 0, .58):
        # Three open skids leave room for the fixed guide rails on the lift
        # when the pallet is fully retracted. Static stock uses a flat base.
        if moving:
            m.box(paper, x, y + .018, dz, 1.406, .036, .178)
        m.box(paper, x, y + .082, dz, 1.401, .092, .162)
    m.box(paper, x, y + .149, 0, 1.403, .042, 1.339)
    b = y + .17
    if code == 'B':
        # Three blue reusable containers with projecting rims and ID labels.
        for i in range(3):
            u = b + .336 * i
            m.box(blue, x, u + .149, 0, 1.209, .298, 1.16)
            m.box(navy, x, u + .317, 0, 1.263, .038, 1.22)
            front(m, white, x + .17, u + .1, x + .478, u + .248, .582, None)
        return

    # Reuse the packed rack photography for real seams, bindings, handling
    # labels and film creases. No new texture files or alpha cutouts.
    film = code in 'Ff'
    h = {'F': 1.22, 'f': .73, 'K': 1.115, 'k': .62}[code]
    tex = {
        'F': rect(156, 678, 423, 874), 'f': rect(516, 390, 791, 483),
        'K': rect(156, 389, 426, 582), 'k': rect(516, 90, 793, 184),
    }[code]
    a, d = (.646, .593) if film else (.669, .618)
    for sign in sides:
        front(m, cargo, x - sign*a, b, x + sign*a, b+h, sign*d, tex)
        edge = x + sign*a
        m.panel(cargo, [(edge, b, sign*d), (edge, b, -sign*d),
                        (edge, b+h, -sign*d), (edge, b+h, sign*d)], tex)
    if film:
        top(m, cargo, x-a, -d, x+a, d, b+h, rect(164, 681, 210, 719))
        for s in sides:
            cx = x + s*a*.5
            top(m, sky, cx-.018, -d, cx+.018, d, b+h+.003, None)
    else:
        # Two taped lids meet along the same seam as the front carton faces.
        lid = [(416, 232), (1343, 164), (969, 64), (112, 124)]
        for dx in (-a, 0):
            top(m, stock, x+dx, -d, x+dx+a, d, b+h, lid)


def _runway(name, x):
    rail = Part(name, 'HighBay', (x, 0, MID_Z))
    extension = PORT_Z - (MID_Z + 3 * PITCH)
    # Rail head, web, foot and upper guide, all parallel to Z.
    for y, width, height, material in (
        (.023, .324, .044, iron), (.077, .065, .064, steel),
        (.119, .146, .036, chrome), (12.395, .147, .196, steel),
        (12.507, .261, .034, navy),
    ):
        rail.box(material, 0, y, extension / 2, width, height, 13.59 + extension)
    for z in (-5.95, -.85, 5.95):
        rail.box(navy, 0, 12.589, z, 3.15, .155, .184)
        for s in sides:
            rail.box(steel, s*1.51, 12.36, z, .168, .432, .176)
    for i in range(28):
        rail.box(steel, 0, .017, -6.49 + i*.59, .621, .028, .131)
    for s in sides:
        rail.box(amber, s*1.301, .012, extension / 2, .079, .008, 13.52 + extension)
        rail.strut(navy, (s*1.49, 12.59, 5.95), (0, 12.56, 9.14), .108, .089)
        offset = extension if s > 0 else 0
        # Oleo buffers leave clearance for the bogies at both end stops.
        rail.box(amber, 0, .243, s*6.63 + offset, .376, .467, .17)
        rail.cyl(iron, 0, .31, s*6.464 + offset, .11, .231, 'z', 10)
        for j in range(5):
            dx = .394 + j*.174
            rail.strut(amber, (s*dx, .018, 6.436+extension),
                       (s*(dx+.184), .018, 6.773+extension), .013, .089)
    rail.finish()


def _mast(name, pos):
    crane = Part(name, location=pos)
    # Powered bogies and stabiliser beam. Floor wheels contact the rail at .137.
    crane.box(amber, 0, .307, 0, .699, .202, 2.368, .026)
    crane.box(iron, 0, .392, 0, 1.911, .082, 1.312)
    for sign in sides:
        z = sign * .953
        crane.cyl(iron, 0, .279, z, .142, .764, 'x')
        for s in sides:
            crane.cyl(steel, s*.388, .279, z, .094, .032, 'x', 12)
        crane.box(orange, 0, .287, sign*1.166, .641, .15, .084)
        crane.box(ice, 0, .301, sign*1.212, .304, .045, .012)

    # Twin uprights leave the load exposed to both oblique and front views.
    for s in sides:
        z = s*.536
        crane.box(amber, -.878, 6.172, z, .336, 11.949, .216)
        crane.box(orange, -1.047, 6.173, z, .06, 11.93, .263)
        crane.box(chrome, -.699, 6.167, z, .048, 11.73, .148)
        crane.box(carbon, -.877, 6.155, s*.397, .147, 11.618, .059)
        crane.cyl(iron, -.858, 11.97, z, .157, .299, 'x', 12)
        crane.cyl(chrome, -.861, 11.97, z, .075, .32, 'x', 10)
        crane.box(iron, -1.075, 6.168, s*.21, .043, 11.715, .057)
    for i in range(37):
        crane.box(steel, -1.102, .696 + i*.304, 0, .041, .032, .464)
    for y in (.63, 3.487, 6.349, 9.21, 11.799):
        crane.box(amber, -.929, y, 0, .18, .142, 1.184)
    crane.box(amber, -.357, 12.095, 0, 1.591, .216, 1.528)
    for s in sides:
        for z in (-.49, .49):
            crane.cyl(iron, s*.162, 12.326, z, .088, .249, 'y', 12)
            crane.cyl(chrome, s*.162, 12.453, z, .047, .024, 'y', 10)
    # Control cabinet, vents, three-state indicator and status beacon.
    crane.box(amber, -.848, .326, .806, .642, .248, .893)
    crane.box(white, -.836, 1.074, .967, .549, 1.263, .391, .025)
    crane.box(iron, -.836, 1.339, 1.17, .361, .235, .041)
    crane.box(green, -.842, 1.315, 1.194, .248, .037, .013)
    for i in range(5):
        crane.box(steel, -.836, .631 + i*.067, 1.166, .356, .031, .013)
    crane.cyl(iron, -.841, 1.817, .96, .044, .233, 'y', 10)
    for i, key in enumerate((green, orange, red)):
        crane.cyl(key, -.841, 1.973 + i*.089, .96, .066, .078, 'y', 10)
    crane.finish()


def _carriage(index, height):
    lift = Part('Carriage' + str(index), 'Stacker' + str(index), (0, height, 0))
    stage = Part('ReserveStage' + str(index), lift.name)
    fork = Part('ReserveFork' + str(index), lift.name)
    lift.box(amber, .087, -.105, 0, 1.544, .146, 1.484)
    for s in sides:
        # The extended blades sit between the skid's lower (.036) and upper
        # (.128) boards. Minimum height above the rack beam is .065-.025 m.
        z = s * .317
        lift.box(iron, .14, .013, z, 1.594, .104, .219)
        stage.box(steel, .197, .0775, z, 1.469, .025, .19)
        fork.box(chrome, .197, .109, z, 1.303, .038, .164)
        fork.box(orange, .832, .109, z, .036, .036, .169)
        lift.box(orange, -.637, .275, s*.536, .122, .923, .265)
        for u in (-.035, .615):
            lift.cyl(iron, -.683, u, s*.536, .089, .34, 'z', 10)
        lift.strut(amber, (-.586, .615, s*.71), (.177, -.091, s*.71), .064)
        lift.box(ice, .749, -.096, s*.748, .151, .039, .018)
    lift.finish()
    stage.finish()
    fork.finish()


def _outfeed(index, x):
    """Roller conveyor outside the rack end frames, running along positive X."""
    name = 'ReserveLine' + str(index)
    pos = (x + 2.25, 0, PORT_Z)
    if index == 1:
        rail = Part(name, 'HighBay', pos)
        for s in sides:
            rail.box(navy, 1.3, .681, s*.759, 4.16, .221, .086)
            rail.box(amber, 1.3, .787, s*.759, 4.16, .054, .095)
            for dx in (-.567, 1.3, 3.167):
                rail.box(blue, dx, .325, s*.694, .113, .65, .112)
                rail.box(iron, dx, .038, s*.694, .242, .076, .242)
                rail.strut(steel, (dx, .271, s*.694),
                           (dx + (.325 if dx < 1.3 else -.325), .615, s*.694), .056)
            for dx in (1.24, 1.57, 1.90):
                rail.strut(white, (dx, .614, s*.807), (dx+.108, .676, s*.807), .018)
                rail.strut(white, (dx, .738, s*.807), (dx+.108, .676, s*.807), .018)
        for dx in (-.567, 1.3, 3.167):
            rail.box(steel, dx, .304, 0, .092, .105, 1.388)
        # The end stop and its photoeye lie beyond the pallet's final edge.
        rail.box(amber, 3.351, .802, 0, .066, .364, 1.579)
        rail.box(rubber, 3.316, .916, 0, .026, .095, 1.343)
        rail.box(iron, 3.21, .879, .759, .087, .144, .115)
        rail.box(green, 3.21, .879, .819, .056, .034, .014)
        rail.box(iron, 2.616, .475, .583, .452, .267, .364, .022)
        rail.cyl(steel, 2.346, .476, .578, .114, .153, 'x')
        rail.finish()
    else:
        instance('ReserveLine1', name, pos, 'HighBay')
    lettering('OUT-0' + str(index), name, (.293, .677, .823), .591, .116, paint)
    for j in range(21):
        drum = 'ReserveDrum%d_%d' % (index, j)
        centre = (-.66 + j*.196, TABLE_Y-.074, 0)
        if index == 1 and j == 0:
            wheel = Part(drum, name, centre)
            wheel.cyl(chrome, 0, 0, 0, .074, 1.443, 'z', 24)
            for s in sides:
                wheel.cyl(iron, 0, 0, s*.767, .034, .118, 'z', 12)
                wheel.box(white, 0, .015, s*.827, .012, .029, .005)
                wheel.cyl(iron, 0, 0, s*.558, .0745, .044, 'z', 24)
            wheel.finish()
        else:
            instance('ReserveDrum1_0', drum, centre, name)


def high_bay():
    """Extract the two moving pallets from their original grouped meshes."""
    make_node('HighBay', None, (0, 0, 0))
    enamel = mat('High bay orange', 'f36c16', .33, .23)
    templates = {}
    for row, x in enumerate(ROW_X):
        name = 'RackBank' + str(row + 1)
        pos = (x, 0, MID_Z)
        if row == 0:
            _rack(name, pos, enamel)
        else:
            instance('RackBank1', name, pos, 'HighBay')
        lettering('H0' + str(row+1), 'HighBay', (x, 12.026, MID_Z + 6.061),
                  .92, .224, paint, navy)
        for col, pattern in enumerate(PATTERNS[row]):
            pos = (x, 0, MID_Z + (col-3)*PITCH)
            name = 'HighStock%d_%d' % (row+1, col+1)
            codes = STACKS[pattern]
            for n, (bank, address, level) in enumerate(RETRIEVALS, 1):
                if (bank, address) != (row+1, col+1):
                    continue
                code = codes[level-1]
                assert code in ('K', 'F'), 'Missing reserve pallet at ' + name
                load = Part('ReserveLoad' + str(n), location=(x, TIERS[level-1], pos[2]))
                _load(load, 0, 0, code, moving=True)
                load.finish()
                lettering('RS-0' + str(n), load.name, (.27, .51, .632 if code == 'K' else .607),
                          .374, .093, paint, navy)
                codes = codes[:level-1] + '-' + codes[level:]
            # Key by actual contents. Reusing the uncut template here would
            # leave a second, immobile copy in the slot after the pick.
            if codes in templates:
                instance(templates[codes], name, pos, 'HighBay')
            else:
                batch = Part(name, 'HighBay', pos)
                for y, code in zip(TIERS, codes):
                    _load(batch, 0, y, code)
                batch.finish()
                templates[codes] = name
    for i, (x, z, height) in enumerate(STACKERS, 1):
        if i == 1:
            _runway('StackerTrack1', x)
            _mast('Stacker1', (x, 0, z))
        else:
            instance('StackerTrack1', 'StackerTrack2', (x, 0, MID_Z), 'HighBay')
            instance('Stacker1', 'Stacker2', (x, 0, z))
        _carriage(i, height)
        _outfeed(i, x)
