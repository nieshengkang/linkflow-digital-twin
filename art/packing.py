"""Paired order packing cells. Coordinates are in the same metres as the hub."""
from facility import *


def _transfer(n, root, x):
    unit = Part('Transfer'+str(n), root, (0,.985,8.03))
    cx = -17.5 + (13 if n==1 else 76)*14/92 - x
    for dx in (-28/92,0,28/92):
        unit.box(amber,cx+dx,-.058,0,.123,.09,1.552)
        unit.box(rubber,cx+dx,-.009,0,.103,.018,1.533)
        for s in sides:
            unit.cyl(carbon,cx+dx,-.05,.756*s,.049,.115,'x',10)
        for j in range(14):
            unit.box(steel,cx+dx,.0005,-.711+.108*j,.087,.001,.008)
    unit.box(iron,cx,-.211,0,.937,.084,1.47)
    for dx in (-28/92,0,28/92):
        unit.box(slate,cx+dx,-.131,0,.113,.093,1.19)
    unit.finish()


def _spur(m):
    # The first roller touches the long edge of the loop. Side guides start
    # downstream of the diverter so the existing return lane remains clear.
    for i in range(28):
        m.cyl(chrome, 0, .989, 8.909+i*.128, .061, 1.205, 'x', 12)
    for s in sides:
        x = s*.63
        m.box(blue, x, .864, 10.665, .09, .265, 3.65, .009)
        m.box(navy, x, .743, 10.665, .096, .048, 3.65)
        m.box(steel, x, 1.013, 10.665, .084, .052, 3.65)
        m.box(steel, x, 1.128, 10.272, .048, .055, 2.24)
        for z in (9.18, 10.304, 11.38, 12.32):
            m.box(iron, x, .398, z, .071, .796, .086)
            m.box(steel, x, .041, z, .164, .082, .163)
            if z < 12:
                m.box(blue, x, 1.026, z, .057, .196, .039)
            m.cyl(chrome, s*.679, .862, z, .031, .018, 'x', 6)
        for z in (9.36, 12.12):
            m.box(iron, x, 1.07, z, .061, .194, .077)
            m.box(amber, x, 1.156, z, .103, .105, .08)
            m.cyl(glass, s*.572, 1.155, z, .031, .022, 'x', 10)
            m.box(green, x, 1.212, z, .067, .008, .026)
        m.strut(steel, (x,.28,9.18), (x,.745,9.66), .044)
    for z in (9.18, 10.304, 11.38, 12.32):
        m.box(navy, 0, .26, z, 1.25, .071, .066)
    m.box(blue, 0, .877, 12.415, 1.353, .281, .166)
    m.box(iron, 0, 1.052, 12.45, 1.35, .097, .068)
    m.box(rubber, 0, 1.085, 12.397, 1.22, .127, .062)
    for s in sides:
        m.box(amber, s*.485, 1.072, 12.49, .298, .063, .019)
        m.box(iron, s*.542, .875, 12.507, .16, .154, .03)
        m.cyl(red if s < 0 else green, s*.542, .875, 12.536, .044, .045, 'z', 12)
    m.box(iron, 0, .635, 11.4, .716, .175, .425)
    m.cyl(steel, 0, .495, 11.4, .127, .491, 'x', 12)
    for i in range(6):
        m.cyl(iron, -.201+i*.08, .495, 11.4, .134, .019, 'x', 12)


def _bin(m):
    # Reusable rigid tote with open top, moulded stacking lip and document holder.
    m.box(navy, 0, .02, 0, .74, .04, .515)
    for s in sides:
        m.box(blue, .362*s, .184, 0, .036, .343, .526)
        m.box(blue, 0, .184, .249*s, .72, .343, .033)
        for y in (.069, .293, .355):
            m.box(sky, 0, y, .268*s, .786, .025, .028)
            m.box(sky, .377*s, y, 0, .034, .025, .54)
        for k in (-.335, -.27, .27, .335):
            m.box(sky, k, .181, .27*s, .021, .225, .018)
        for k in (-.188, .188):
            m.box(sky, .382*s, .181, k, .018, .224, .024)
        m.box(navy, 0, .28, s*.276, .229, .074, .014)
        m.box(glass, 0, .279, s*.286, .185, .042, .007)
    m.box(white, 0, .167, .27, .271, .122, .012)
    for i, w in enumerate((2, 1, 1, 3, 2, 3, 1, 2, 1, 2, 3, 1)):
        m.box(carbon, -.107+.019*i, .182, .278, .004*w, .063, .003)
    m.box(iron, -.032, .129, .278, .145, .009, .003)


def _bench(m):
    # Lower deck with folded blanks and picked orders; anti-fatigue mat in front.
    for s in sides:
        for z in (-.476, .476):
            m.box(steel, 1.112*s, .474, z, .071, .868, .071)
            m.cyl(rubber, 1.112*s, .04, z, .062, .08, count=10)
        m.box(steel, 1.112*s, .814, 0, .067, .143, .976)
        m.box(iron, 0, .863, .476*s, 2.237, .113, .046)
    m.box(steel, 0, .162, 0, 2.279, .055, .951)
    m.box(white, 0, .928, 0, 2.42, .064, 1.062, .012)
    m.box(steel, 0, .915, .532, 2.397, .027, .011)
    m.box(rubber, 0, .015, .93, 1.38, .026, .717, .012)
    for i in range(10):
        m.box(iron, 0, .029, .633+i*.066, 1.294, .004, .016)
    for i in range(9):
        m.box(paper, .711, .209+i*.043, .035, .689, .037, .75-.012*(i%3))
    for s in sides:
        m.box(board, .711+.206*s, .391, .414, .041, .404, .014)
        m.box(board, .711+.206*s, .596, .04, .041, .009, .757)

    # Task display on an adjustable riser, with a keyboard and scale pad.
    m.box(iron, -.127, .975, -.382, .362, .03, .248)
    m.box(iron, -.127, 1.236, -.409, .068, .51, .065)
    m.box(carbon, -.127, 1.467, -.349, .593, .357, .068, .019)
    m.box(glass, -.127, 1.469, -.312, .556, .316, .01)
    m.box(tape, -.127, 1.592, -.305, .537, .05, .006)
    m.box(lamp, -.297, 1.592, -.3, .156, .013, .004)
    for i, width in enumerate((.19, .152, .234, .164)):
        m.box(steel, -.365+width*.5, 1.533-i*.05, -.304, width, .014, .006)
        m.box(ice if i == 0 else sky, -.06, 1.533-i*.05, -.304, .066, .025, .006)
    m.box(green, .074, 1.449, -.304, .083, .102, .007)
    m.box(iron, -.121, .979, -.155, .454, .037, .177)
    for i in range(4):
        m.box(road, -.132, 1.001, -.217+i*.04, .39, .009, .026)
    m.box(chrome, 0, .975, .25, .586, .03, .432)

    # Direct thermal printer, feed slot, protruding label and a tape dispenser.
    m.box(iron, .813, 1.107, -.212, .417, .291, .46, .032)
    m.box(white, .813, 1.253, -.211, .425, .159, .469, .033)
    m.box(glass, .813, 1.334, -.236, .292, .009, .215)
    m.box(seal, .813, 1.157, .022, .33, .077, .022)
    m.box(white, .813, 1.148, .071, .203, .01, .106)
    m.box(white, .813, 1.096, .123, .203, .109, .012)
    for j in range(11):
        m.box(iron, .738+j*.015, 1.111, .131, .004*(1+j%3), .039, .003)
    m.box(green, .945, 1.247, .027, .058, .022, .009)
    m.box(blue, .667, .995, .337, .369, .069, .143)
    m.cyl(amber, .756, 1.091, .337, .101, .092, 'z', 18)
    m.cyl(board, .756, 1.091, .337, .059, .106, 'z', 16)
    m.cyl(iron, .756, 1.091, .337, .042, .126, 'z', 14)
    m.box(chrome, .515, 1.068, .337, .025, .106, .132)
    m.strut(amber, (.758,1.19,.337), (.51,1.119,.337), .007, .079)

    # Mount a small rack for consumables and the station's signal tower.
    for x in (-1.083, 1.083):
        m.box(iron, x, 1.42, -.475, .052, .944, .052)
    m.box(steel, 0, 1.875, -.467, 2.21, .063, .091)
    m.box(lamp, 0, 1.832, -.46, 2.08, .027, .064)
    m.cyl(iron, 1.083, 1.938, -.47, .05, .115)
    for i, key in enumerate((green, amber, red)):
        h = 2.036+i*.111
        m.cyl(key, 1.083, h, -.47, .049, .091)
        m.cyl(carbon, 1.083, h+.054, -.47, .052, .018)


def _fence(m):
    # A mesh return along the outside, leaving the front completely walkable.
    for z in (-1.76, 0, 1.76):
        m.box(amber, 0, .611, z, .078, 1.214, .082)
        m.box(iron, 0, .038, z, .185, .076, .17)
        m.box(iron, 0, 1.223, z, .086, .019, .088)
    for y in (.14, 1.18):
        m.box(amber, 0, y, 0, .073, .062, 3.517)
    for i in range(28):
        m.box(road, 0, .66, -1.69+i*.125, .009, 1.035, .009)
    for i in range(7):
        m.box(road, 0, .27+i*.125, 0, .009, .009, 3.5)


def _tube(m, key, sections, n=10):
    """A tapered sleeve or trouser leg with rings normal to the bend."""
    path = [Vector(row[:3]) for row in sections]
    rings = []
    for i, p in enumerate(path):
        axis = (path[min(i+1,len(path)-1)]-path[max(0,i-1)]).normalized()
        u = axis.cross(Vector((1,0,0) if abs(axis.x)<.93 else (0,0,1))).normalized()
        v = u.cross(axis)
        r = sections[i][3]
        rings.append([p+r*(u*cos(j*2*pi/n)+v*sin(j*2*pi/n)) for j in range(n)])
    m.solid(key, rings)


def _operator(m):
    cloth = mat('Workwear twill', '20385a', .86)
    vest = mat('Lime high visibility', 'd1ec17', .68)
    band = mat('Reflective webbing', 'eaf1f6', .32, .35)
    skin = mat('Warm skin', 'ac6b49', .78)
    # Alternating feet, one knee flexed, tightened ankle cuffs and toe guards.
    for s in sides:
        x, z = s*.153, s*.061
        m.shell(rubber, [
            (.028,.117,.305,.044,x,z-.059), (.068,.128,.302,.05,x,z-.059),
            (.099,.132,.257,.054,x,z-.04), (.155,.132,.152,.052,x,z+.001),
            (.184,.118,.145,.048,x,z+.003)], 2)
        m.box(seal, x, .074, z-.149, .124, .063, .116, .025)
        _tube(m, cloth, [(x,.134,z,.065), (x,.177,z,.084),
            (x,.213,z,.078), (x,.235,z,.086), (.146*s,.366,z*.54,.082),
            (.125*s,.469,z*.42-.044,.076), (.122*s,.503,z*.43-.048,.088),
            (.122*s,.533,z*.43-.046,.084), (.116*s,.693,z*.36-.013,.103),
            (.10*s,.847,.016,.113), (.097*s,.905,.019,.103)])
        m.box(cloth, s*.201,.682,-.005,.041,.153,.13,.012)
        m.box(iron, s*.206,.743,-.007,.039,.026,.137)
    m.shell(cloth, [(.796,.364,.225,.098,0,.021), (.871,.403,.253,.104,0,.021),
                    (.97,.358,.247,.102,0,.01)], 3)
    # Form-fitting fabric follows the forward lean. Separate webbing bands
    # run around the waist and continue from the back over each shoulder.
    m.shell(vest, [(.907,.412,.278,.105,0,.022), (.942,.418,.279,.106,0,.02),
        (1.06,.356,.267,.108,0,-.012), (1.235,.385,.266,.109,0,-.049),
        (1.356,.429,.241,.095,0,-.083), (1.422,.394,.219,.097,0,-.102),
        (1.473,.235,.169,.072,0,-.119)], 3)
    m.shell(band, [(.974,.411,.284,.112,0,.012), (1.022,.383,.28,.11,0,0)], 3)
    m.shell(band, [(1.097,.37,.278,.11,0,-.02), (1.147,.379,.279,.11,0,-.031)], 3)
    for s in sides:
        x = s*.111
        m.panel(band, [(x-.023,1.142,.107),(x+.023,1.142,.107),
                       (x+.023,1.353,.041),(x-.023,1.353,.041)])
        m.panel(band, [(x-.023,1.353,.041),(x+.023,1.353,.041),
                       (x+.023,1.423,.005),(x-.023,1.423,.005)])
        m.strut(band, (x,1.425,.004), (x,1.467,-.122), .044, .009)
        m.strut(band, (x,1.467,-.122), (x,1.31,-.207), .042, .012)
    m.box(cloth, 0,1.283,.081,.139,.056,.014)
    m.box(band, 0,1.289,.089,.109,.014,.003)
    m.cyl(cloth, 0,1.467,-.126,.087,.061)
    m.cyl(skin, 0,1.503,-.132,.062,.089)
    # Jaw, temples, hair, ears, safety glasses and a ribbed hard hat.
    m.shell(skin, [(1.507,.089,.107,.042,0,-.206), (1.552,.145,.179,.063,0,-.183),
        (1.613,.172,.207,.073,0,-.173), (1.693,.171,.176,.079,0,-.166)], 3)
    m.shell(rubber, [(1.54,.131,.095,.042,0,-.104), (1.601,.173,.126,.058,0,-.119),
                     (1.698,.178,.141,.067,0,-.118)], 3)
    m.box(skin,0,1.564,-.279,.032,.04,.032,.009)
    for s in sides:
        m.box(skin, s*.083,1.573,-.155,.032,.056,.044,.014)
        m.box(glass, s*.037,1.607,-.271,.076,.042,.023,.009)
        m.strut(carbon, (.078*s,1.6,-.267), (.094*s,1.604,-.157), .011)
    m.shell(amber, [(1.622,.223,.292,.108,0,-.2),(1.639,.228,.29,.109,0,-.197),
                    (1.643,.219,.269,.103,0,-.188)], 4)
    m.shell(amber, [(1.634,.199,.234,.098,0,-.169),(1.688,.191,.23,.09,0,-.17),
                    (1.726,.156,.191,.069,0,-.174),(1.746,.091,.131,.042,0,-.176)], 4)
    m.box(orange, 0,1.742,-.174,.064,.022,.149,.009)
    m.box(band, 0,1.669,-.053,.102,.019,.008)


def _arms(m, scan):
    # A gloved hand stabilises the package. The free arm positions either
    # the hand scanner or a printed label on the top face.
    for s in sides:
        raised = scan and s > 0
        h = 1.321 if raised else 1.26
        _tube(m, 'Workwear twill', [(s*.146,1.384,-.10,.061),(s*.206,1.37,-.099,.085),
            (s*.236,1.298,-.123,.078), (s*.258,1.176,-.178,.061),
            (s*.247,1.146,-.202,.064), (s*.224,1.156,-.269,.057),
            (s*.158,h-.02,-.385,.043)])
        _tube(m, iron, [(s*.17,h-.028,-.36,.05), (s*.148,h-.01,-.402,.043)], 8)
        _tube(m, rubber, [(s*.153,h-.012,-.39,.036), (s*.125,h,-.437,.045),
                          (s*.098,h,-.485,.039), (s*.088,h-.006,-.507,.027)], 8)
        _tube(m, rubber, [(s*.113,h+.014,-.424,.023), (s*.066,h+.011,-.45,.016)], 7)
    if scan:
        m.strut(carbon, (.123,1.245,-.443), (.109,1.408,-.482), .052, .037)
        m.box(blue,.111,1.411,-.507,.094,.068,.147,.014)
        m.box(glass,.111,1.411,-.583,.083,.048,.015)
        m.box(green,.111,1.449,-.461,.05,.008,.013)
    else:
        m.box(white,0,1.242,-.494,.161,.006,.116)
        for j in range(8):
            m.box(iron,-.047+j*.013,1.247,-.507,.005,.003,.05)


def _returns():
    # Roll containers for the reusable totes. Leave a clear aisle on both sides.
    frame=Part('ReturnCart', None, (-11.26,0,10.98))
    frame.box(steel,0,.21,0,1.03,.068,.85)
    frame.box(blue,0,.172,0,1.045,.045,.861)
    for s in sides:
        for k in sides:
            frame.cyl(rubber,.437*s,.084,.34*k,.084,.073,'x',10)
            frame.cyl(steel,.437*s,.084,.34*k,.033,.094,'x',10)
            frame.box(iron,.438*s,.132,.34*k,.105,.063,.043)
            frame.cyl(chrome,.496*s,.979,.41*k,.019,1.513,'y',8)
        for j in range(10):
            frame.box(steel,.499*s,.343+.147*j,0,.012,.013,.82)
        for j in range(7):
            frame.box(steel,.491*s,.963,-.322+.108*j,.011,1.48,.013)
        frame.cyl(chrome,.495*s,1.72,0,.026,.831,'z',8)
        frame.cyl(blue,.495*s,1.72,0,.029,.487,'z',8)
    for j in range(10):
        frame.box(steel,0,.348+.147*j,-.408,1.0,.013,.013)
        frame.box(steel,-.444+j*.099,.977,-.411,.012,1.467,.013)
    frame.cyl(chrome,0,1.72,-.41,.023,1.,'x',8)
    frame.box(amber,0,.937,.421,1.023,.059,.031)
    frame.box(white,0,.937,.439,.244,.105,.01)
    frame.finish()
    instance('ReturnCart','ReturnCart2',(-9.93,0,10.98))
    for n,count in enumerate((4,2)):
        parent='ReturnCart' if n==0 else 'ReturnCart2'
        for j in range(count):
            instance('PackBin1','ReturnBin%d_%d'%(n,j),(0,.246+.361*j,0),parent)
    paintwork=Part('CartMarkings')
    for x in (-11.943,-10.599,-9.255):
        paintwork.box(amber,x,.017,10.99,.053,.008,1.51)
    for z in (10.26,11.72):
        paintwork.box(amber,-10.6,.017,z,2.739,.008,.05)
    paintwork.finish()


def packing_area():
    # Shared meshes on independently addressable station roots. The two
    # moving loads stay in world space for the common browser / Blender rig.
    for n, (x, side) in enumerate(((-15.5,-1), (-6.,1)), 1):
        suffix = str(n)
        root = 'PackingLine'+suffix
        make_node(root, None, (x,0,0))
        _transfer(n, root, x)
        def shared(key, build, at):
            if n == 1:
                part = Part(key+suffix,root,at)
                build(part)
                return part.finish()
            return instance(key+'1',key+suffix,at,root)

        cx = 1.95*side
        shared('Spur', _spur, (0,0,0))
        shared('PackTable', _bench, (cx,0,11.94))
        shared('PackGuard', _fence, (side*3.421,0,11.38))
        shared('PackBin', _bin, (cx-.776,.96,11.859)).scale=(.774,.774,.768)
        lettering('P-0'+suffix,root,(0,.869,12.519),.463,.123,paint,navy)
        lettering('PACK   /   0'+suffix,root,(cx-.688,1.867,11.541),.533,.091,paint,navy)
        for j, (dx,y,z,scale) in enumerate([
            (0,.99,12.218,(.287,.264,.236)), (-.686,.19,12.013,(.428,.496,.344)),
            (-.031,.19,11.986,(.386,.464,.308)), (-.686,.554,12.013,(.343,.392,.241)),
            (-.773,.991,11.851,(.29,.264,.24))]):
            instance('Parcel','PackStock'+suffix+'_'+str(j),(cx+dx,y,z),root).scale=scale
        operator=shared('Packer', _operator, (cx+side*.085,0,12.711))
        operator.rotation_euler.z=side*.174
        arms=Part('PackSleeves'+suffix,operator.name)
        _arms(arms,n==1)
        arms.finish()
        moving='PackLoad'+suffix
        make_node(moving,None,(x,1.05,10.5))
        if n == 1:
            instance('Parcel','PackParcel1',(0,0,0),moving).scale=(.525,.523,.478)
        else:
            instance('PackBin1','PackCrate2',(0,0,0),moving)
            instance('Parcel','PackParcel2',(0,.04,0),moving).scale=(.39,.345,.321)
    _returns()
