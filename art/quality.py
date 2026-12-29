"""RT-03 receiving, suspended transfer, optical inspection and isolated rework."""
from facility import *
from envelope import cladding, enamel, fascia, high_e, low_e, reveal, roof, trim
from packing import _tube


SHELL = 'QualityShell'
ROOM = 'QualityInterior'
Z = 22.48
teal = mat('Inspection teal','047f80',.39,.19)
hold = mat('Quarantine vermilion','d84b24',.414,.15)
fog = mat('Inspection floor','d2dce2',.54)


def _building():
    m = Part('QualityFacade',SHELL)
    # The north face is split around the elevated slot. The low wall and
    # loading side of the tunnel stay visible in the interior section.
    for x,width in ((-1.77,14.06),(7.87,.66)):
        m.box(cladding,x,4.761,20.721,width,1.978,.191)
    m.box(cladding,6.4,5.65,20.721,2.29,.202,.191)
    for x in (-8.8,8.2):
        s = 1 if x>0 else -1
        m.box(cladding,x,2.869,25.151,.215,5.738,8.861)
        m.box(fascia,x+s*.11,.458,25.151,.087,.914,8.84)
        m.box(reveal,x+s*.114,2.258,25.151,.079,2.239,7.933)
        m.box(low_e,x+s*.148,2.258,25.151,.048,2.089,7.78)
        m.box(high_e,x+s*.169,2.94,25.151,.031,.672,7.78)
        for i in range(6):
            m.box(trim,x+s*.207,2.258,21.237+i*1.564,.086,2.164,.069)
    m.box(cladding,-.3,2.858,29.498,17.011,5.716,.171)
    m.box(fascia,-.3,.389,29.587,17.019,.779,.085)
    # Continuous viewing windows and glazed personnel entrance.
    for x,w,n in ((-2.969,10.937,7),(6.901,1.764,1)):
        m.box(reveal,x,2.068,29.61,w,2.25,.144)
        m.box(low_e,x,2.064,29.696,w-.149,2.092,.067)
        m.box(high_e,x,2.777,29.731,w-.151,.609,.029)
        m.box(white,x,2.478,29.766,w,.044,.068)
        for i in range(n+1):
            m.box(trim,x+(i/n-.5)*w,2.079,29.77,.067,2.178,.098)
    m.box(fascia,4.262,1.549,29.634,3.084,3.088,.182)
    for s in sides:
        x = 4.262+.728*s
        m.box(steel,x,1.483,29.754,1.408,2.911,.108)
        m.box(low_e,x,1.524,29.824,1.276,2.759,.043)
        m.box(white,x,1.198,29.864,1.257,.071,.043)
        m.box(steel,4.262+.155*s,1.391,29.922,.067,.908,.079)
    m.box(fascia,-.302,4.17,29.632,17.152,1.513,.225)
    m.box(teal,-.302,3.366,29.671,17.162,.157,.242)
    m.box(white,4.235,3.203,30.182,4.769,.157,1.34)
    m.box(lamp,4.235,3.111,30.479,4.12,.043,.119)
    m.box(white,-.304,5.543,25.131,17.569,.109,9.46)
    m.box(teal,-.304,5.642,25.131,17.633,.09,9.528)
    m.box(roof,-.304,5.779,25.131,17.671,.184,9.592)
    for n in range(22):
        m.box(white,-8.511+n*.776,5.898,25.131,.054,.067,9.352)
    for x in (-5.46,-.433):
        m.box(trim,x,6.026,24.69,4.421,.233,2.054)
        m.box(high_e,x,6.161,24.69,4.291,.057,1.934)
        for n in range(5):
            m.box(white,x-2.101+n*1.051,6.213,24.69,.064,.083,2.)
    m.box(cladding,5.333,6.212,25.526,3.331,.59,2.36)
    for s in sides:
        x = 5.333+s*.769
        m.cyl(iron,x,6.517,25.526,.669,.106)
        for i in range(5):
            a,b = .621*cos(i*pi/5),.621*sin(i*pi/5)
            m.strut(steel,(x-a,6.593,25.526-b),(x+a,6.593,25.526+b),.033)
        m.cyl(steel,x,6.608,25.526,.113,.073)
    m.finish()
    lettering('QC   /   01',SHELL,(-6.833,4.172,29.781),2.933,.517,paint)
    lettering('RETURNS',SHELL,(6.434,4.153,29.781),2.38,.379,paint)

    room = Part('QualityRoom',ROOM)
    room.box(fog,-.3,.022,25.15,17.218,.039,8.977)
    for i in range(8):
        room.box(track,-7.663+i*2.049,.043,25.1,.018,.004,8.702)
    for i in range(4):
        room.box(track,-.3,.043,21.857+i*2.101,16.954,.004,.018)
    for x,w,h in ((-1.77,14.06,3.78),(6.4,2.28,2.84),(7.87,.66,3.78)):
        room.box(board,x,h/2,20.723,w,h,.18)
        room.box(slate,x,.357,20.846,w,.709,.088)
    room.box(fascia,0,3.26,20.875,8.201,.981,.114)
    room.box(teal,0,2.749,20.904,8.216,.066,.114)
    for i in range(6):
        x = -8.441+i*2.639
        room.box(white,x,1.646,20.852,.082,2.211,.111)
        room.box(amber,x,.591,20.896,.118,1.103,.129)
    for x in (-8.594,7.994):
        room.box(slate,x,.451,25.124,.158,.829,8.687)
        room.box(steel,x,.888,25.124,.181,.067,8.676)
    room.box(safety,3.831,.046,28.43,7.168,.008,1.123)
    for z in (27.898,28.962):
        room.box(stripe,3.831,.055,z,7.148,.008,.067)
    for x in (2.177,5.61):
        room.box(stripe,x,.055,28.43,.697,.008,.104)
        for s in sides:
            room.strut(stripe,(x-.386,.056,28.43),(x-.113,.056,28.43+.245*s),.008,.089)
    for x in (-2.257,1.387):
        for j in range(10):
            z = 25.165+j*.331
            room.strut(amber,(x-.133,.053,z),(x+.133,.053,z+.184),.009,.132)
    for z in (21.419,23.528):
        room.box(amber,-.103,.047,z,14.814,.009,.069)
    for x in (-7.528,7.319):
        room.box(amber,x,.047,Z,.068,.009,2.18)
    room.finish()


def _bridge():
    rail = Part('QualitySkyway',ROOM)
    # Both rails clear the travelling hoists. The catch tray spans the fork
    # and pedestrian crossings and ends short of both vertical lift zones.
    for s in sides:
        x = 6.4+.413*s
        rail.box(reveal,x,5.187,14.819,.118,.103,16.993)
        rail.box(steel,x,4.909,14.819,.192,.042,16.993)
        rail.box(blue,x,5.273,14.819,.194,.075,16.993)
        for z in (6.641,22.943):
            rail.box(amber,x,5.002,z,.197,.199,.085)
        xx = 6.4+.77*s
        rail.box(blue,xx,3.054,14.763,.094,.25,14.352)
        for y in (3.29,3.63,4.106):
            rail.box(steel,xx,y,14.763,.037,.052,14.325)
        for z in (9.138,14.966,21.149):
            rail.box(blue,xx,2.69,z,.158,5.38,.136)
            rail.box(iron,xx,.073,z,.319,.146,.312)
            rail.box(amber,xx,.646,z,.191,1.016,.173)
            for y in (.424,.937):
                rail.box(iron,xx,y,z,.197,.157,.179)
            rail.strut(steel,(xx,4.476,z),(xx,5.279,z+.541),.061)
        for i in range(13):
            rail.box(trim,xx,3.579,7.647+i*1.183,.047,1.091,.046)
        for i in range(7):
            rail.box(lamp,xx,2.922,8.768+i*1.982,.072,.027,1.228)
    for z in (9.138,14.966,21.149):
        rail.box(iron,6.4,5.344,z,1.777,.142,.204)
    rail.box(reveal,6.4,3.002,14.761,1.494,.079,14.348)
    # Weatherproof link between the two real high-level wall openings.
    rail.box(cladding,6.4,5.474,19.289,2.017,.119,3.391)
    for s in sides:
        x = 6.4+s*.96
        rail.box(teal,x,3.034,19.289,.106,.238,3.376)
        rail.box(high_e,x,4.282,19.289,.042,2.227,3.277)
        for z in (17.756,18.773,19.799,20.718):
            rail.box(white,x,4.284,z,.131,2.349,.092)
    rail.finish()
    carriage = Part('QualityCarriage',ROOM)
    carriage.box(enamel,0,0,0,1.176,.159,.717,.039)
    carriage.box(white,0,-.057,0,.633,.123,.761,.033)
    for s in sides:
        carriage.box(iron,s*.561,.176,0,.087,.295,.266)
        carriage.box(orange,s*.472,.018,.376,.207,.092,.049)
    carriage.finish()
    wheels = Part('QualityBogies',ROOM)
    wheels.cyl(steel,0,0,0,.029,1.205,'x',10)
    for s in sides:
        wheels.cyl(iron,.413*s,0,0,.095,.178,'x',16)
        wheels.cyl(amber,.611*s,0,0,.073,.052,'x',12)
        wheels.box(steel,.642*s,.033,0,.019,.047,.023)
    wheels.finish()
    lines = Part('QualityCable',ROOM)
    head = Part('QualityHead',ROOM)
    head.box(orange,0,.169,0,.906,.086,.117,.019)
    head.box(iron,0,.215,0,.199,.056,.225)
    for s in sides:
        x = s*.225
        head.box(steel,x,.134,0,.324,.074,.425,.018)
        head.box(green,x,.18,.158,.154,.028,.042)
        for j in sides:
            lines.cyl(steel,s*.368,-.5,j*.183,.017,1.,count=8)
            head.cyl(iron,s*.368,.202,j*.183,.035,.075,count=10)
            for d in sides:
                a,b = x+d*.081,j*.123
                head.cyl(chrome,a,.081,b,.023,.079,count=10)
                head.lathe(rubber,a,0,b,[(0,.045),(.014,.052),(.041,.027),(.054,.034)],count=10)
    lines.finish()
    head.finish()


def _parcels():
    # One intact and one crushed-corner return; both have an undamaged
    # central suction patch and fit between the corner posts of RT-03.
    for index,name in enumerate(('RQ-031','RQ-032')):
        m = Part(name,ROOM)
        shape = [(.203,.271),(-.203,.271),(-.203,-.271),(.203,-.271),(.203,.174)]
        dent = [(.129,.243),(-.203,.271),(-.203,-.271),(.203,-.271),(.203,.159)]
        if not index:
            m.box(paper,0,.177,0,.406,.354,.542,.009)
        else:
            m.solid(paper,[[(x,y,z) for x,z in ring] for y,ring in ((0,shape),(.124,shape),(.354,dent))])
            m.strut(iron,(.163,.252,.244),(.123,.344,.248),.012)
            m.strut(iron,(.198,.229,.21),(.151,.294,.236),.009)
        top(m,stock,-.188,-.259,.185,.167 if index else .258,.355,
            [(416,232),(1343,164),(969,64),(112,124)])
        if not index:
            front(m,stock,-.195,.008,.195,.343,.272,[(411,1000),(1358,903),(1356,175),(413,244)])
        m.box(tape if not index else orange,0,.358,-.014,.046,.004,.507)
        m.box(paint,-.094,.357,-.026,.111,.004,.171)
        for k in range(8):
            m.box(iron,-.136+k*.011,.359,-.042,.004+(k%2)*.002,.002,.081)
        # Thin contact patches under all four vacuum cups, clear of the label.
        for s in sides:
            for j in sides:
                m.cyl(paper,.081*s,.357,.123*j,.053,.006,count=10)
        m.finish()
        lettering(name,name,(0,.084,.277),.291,.061,paint,teal if not index else hold)


def _conveyors():
    m = Part('QualityConveyor',ROOM)
    # Leave two real gaps in the main roller bed for the pop-up belts.
    for lo,hi,count in [(-6.728,-4.568,16),(-4.284,-.849,25),(-.063,4.55,33),(4.838,6.998,16)]:
        for i in range(count+1):
            x = lo+(hi-lo)*i/count
            m.cyl(chrome,x,.85,Z,.06,.747,'z',12)
    for x in (-.707,-.45,-.193):
        m.cyl(chrome,x,.85,Z,.06,.747,'z',12)
    for key in ('QualityFeedWheel','QualityRackWheel','QualitySpurWheel'):
        roller = Part(key,ROOM)
        turn = key == 'QualitySpurWheel'
        axis,width = ('x',.131) if turn else ('z',.746)
        roller.cyl(steel,0,0,0,.06,width,axis,14)
        roller.box(orange,0,.059,0,width if turn else .022,.002,.022 if turn else width)
        roller.finish()
    # The isolation line lowers both straps onto a stationary bed of rollers.
    for i in range(35):
        z = 22.967+i*.135
        for s in sides:
            m.cyl(chrome,-.45+s*.232,.85,z,.06,.133,'x',10)
        if i!=9:
            m.cyl(chrome,-.45,.85,z,.06,.137,'x',10)
    for side in sides:
        for x0,x1 in ([(-6.829,7.087)] if side<0 else [(-6.829,-.852),(-.048,7.087)]):
            x = (x0+x1)*.5
            m.box(blue,x,.782,Z+side*.402,x1-x0,.192,.073)
            m.box(steel,x,.881,Z+side*.402,x1-x0,.024,.073)
            m.box(reveal,x,.721,Z+side*.448,x1-x0,.047,.029)
        for x in (-6.646,-5.401,-4.16,-2.922,-1.681,.716,1.945,3.934,5.487,6.842):
            z = Z+side*.383
            m.box(blue,x,.388,z,.088,.675,.088)
            m.box(iron,x,.078,z,.202,.071,.176)
            m.cyl(chrome,x,.809,z+side*.073,.027,.031,'z',8)
        x = -.45+side*.342
        m.box(hold,x,.791,25.318,.071,.202,4.981)
        m.box(steel,x,.887,25.318,.081,.031,4.989)
        for z in (23.07,24.547,26.025,27.612):
            m.box(iron,x,.424,z,.073,.77,.073)
            m.box(reveal,x,.077,z,.198,.076,.183)
    m.box(iron,-6.813,.913,Z,.074,.242,.854)
    m.box(teal,-6.813,1.056,Z,.086,.041,.87)
    # Fixed end bay. The open side faces the incoming package and the
    # sensor stems sit outside the clear roller width.
    m.box(teal,-6.41,1.058,Z-.384,.779,.351,.074)
    m.box(teal,-6.41,.972,Z+.384,.779,.151,.074)
    for x in (-6.78,-6.041):
        m.box(reveal,x,1.254,Z-.434,.049,.905,.076)
        m.box(steel,x,1.033,Z+.401,.07,.231,.071)
    m.box(teal,-6.411,1.717,Z-.437,1.148,.364,.109)
    m.box(lamp,-6.411,1.928,Z-.437,1.162,.052,.123)
    m.box(hold,-.45,.975,27.795,.772,.164,.095)
    m.finish()
    turn = Part('QualityTransfer',ROOM)
    for s in sides:
        x = s*.125
        turn.box(rubber,x,-.019,2.353,.076,.038,5.376)
        turn.box(orange,x,-.077,2.353,.065,.087,5.339)
        for z in (-.311,5.022):
            turn.cyl(steel,x,-.061,z,.05,.085,'x',12)
    turn.finish()
    lettering('A-01',ROOM,(-6.411,1.716,Z-.371),.79,.207,paint)
    lettering('H-01',ROOM,(-.45,.917,27.863),.412,.108,paint,hold)


def _inspection():
    station = Part('InspectionCell',ROOM)
    for s in sides:
        z = Z+s*.605
        for d in sides:
            x = 2.95+.895*d
            station.box(iron,x,.12,z,.297,.154,.239)
            station.box(blue,x,1.205,z,.137,2.112,.138)
            station.box(white,x,1.942,z,.184,.478,.167)
            station.box(ice,x,1.438,z-s*.077,.05,.438,.038)
            station.box(iron,x,.866,z,.226,.27,.222)
            station.cyl(steel,x,.866,z+.114*s,.046,.052,'z',10)
        station.box(fascia,2.95,2.222,z,2.113,.306,.147)
        station.box(white,2.95,2.405,z,2.148,.087,.229)
        station.cyl(chrome,2.95,2.004,Z+s*.399,.043,1.803,'x',12)
        for x in (2.325,3.575):
            station.cyl(iron,x,2.278,z+s*.064,.115,.096,'z',14)
    station.finish()
    lettering('QC-01',ROOM,(2.95,2.226,23.167),.626,.141,paint)
    reader = Part('QualityReader',ROOM)
    reader.box(teal,0,.04,0,.291,.137,.879,.032)
    reader.box(iron,0,-.071,0,.223,.106,.766)
    reader.box(seal,0,-.145,0,.137,.051,.644)
    reader.box(ice,0,-.176,0,.081,.012,.61)
    for s in sides:
        reader.box(steel,0,0,s*.401,.248,.153,.112)
        reader.cyl(glass,0,-.183,.171*s,.039,.018)
    reader.finish()
    beam = Part('QualityBeam',ROOM)
    beam.box(ice,0,0,0,.021,.542,.014)
    beam.box(ice,0,-.269,0,.032,.009,.543)
    beam.finish()
    for name,key in (('QualityPass',green),('QualityReject',red)):
        led = Part(name,ROOM)
        led.cyl(key,0,0,0,.081,.107,'z',16)
        led.finish()


def _isolation():
    cage = Part('Quarantine',ROOM)
    cage.box(hold,-.45,.052,26.824,2.996,.011,3.295)
    cage.box(slate,-.45,.063,26.824,2.79,.009,3.097)
    for s in sides:
        x = -.45+s*1.308
        for z in (25.273,28.269):
            cage.box(iron,x,.09,z,.257,.112,.256)
            cage.box(hold,x,.83,z,.123,1.588,.123)
            cage.box(white,x,1.278,z,.128,.156,.128)
        for y in (.211,.826,1.522):
            cage.box(hold,x,y,26.767,.065,.07,3.034)
        for i in range(18):
            cage.box(iron,x,.851,25.409+i*.156,.014,1.31,.018)
        for i in range(7):
            cage.box(iron,x,.337+.169*i,26.774,.016,.013,2.962)
        cage.box(iron,-.45+.554*s,1.224,25.27,.089,2.368,.115)
        cage.box(hold,-.45+.929*s,.81,25.27,.729,1.42,.065)
        cage.box(iron,x,1.671,25.271,.106,.274,.097)
        cage.cyl(red,x,1.867,25.27,.089,.146,count=12)
    for y in (.191,1.137):
        cage.box(hold,-.45,y,28.269,2.649,.093,.073)
    for i in range(15):
        cage.box(iron,-1.665+.173*i,.623,28.269,.012,.91,.017)
    cage.box(hold,-.45,2.371,25.269,1.289,.221,.179)
    cage.finish()
    lettering('HOLD',ROOM,(-.45,2.38,25.369),.704,.143,paint)
    shutter = Part('QualityShutter',ROOM)
    for s in sides:
        shutter.box(hold,s*.469,.211,0,.041,.452,.079)
    for y in (.033,.417):
        shutter.box(orange,0,y,0,.984,.068,.081)
    for i in range(6):
        shutter.box(iron,-.374+i*.15,.216,0,.017,.36,.022)
    shutter.finish()
    rack = Part('QualityStorage',ROOM)
    rack.box(teal,-5.819,.052,24.931,4.864,.009,1.593)
    for i in range(4):
        for s in sides:
            x = -7.94+i*1.413
            rack.box(blue,x,1.177,24.924+s*.489,.088,2.263,.116)
            rack.box(amber,x,.273,24.924+s*.489,.109,.413,.139)
    for j,y in enumerate((.24,1.002,1.764)):
        rack.box(steel,-5.82,y,24.923,4.284,.063,1.035)
        for s in sides:
            rack.box(teal,-5.82,y-.017,24.923+s*.5,4.277,.108,.089)
        for i in range(3):
            if (i+2*j)%4 == 1:
                continue
            for k in sides:
                x = -7.232+i*1.413+k*.307
                rack.box(slate,x,y+.291,24.93,.579,.517,.831,.021)
                rack.box(teal,x,y+.553,24.93,.608,.061,.86)
                rack.box(white,x,y+.32,25.355,.308,.154,.022)
                rack.box(reveal,x,y+.408,25.362,.164,.048,.024)
    rack.finish()
    lettering('RESTOCK',ROOM,(-5.816,1.763,25.495),1.337,.201,paint,teal)


def _desk():
    desk = Part('QualityDesk',ROOM,(3.923,.041,25.288))
    desk.box(white,0,.933,0,3.371,.098,1.118,.017)
    desk.box(teal,0,.881,0,3.361,.067,1.117)
    for x in (-1.436,1.436):
        desk.box(steel,x,.447,0,.137,.871,.893)
        desk.box(iron,x,.057,0,.275,.112,1.033)
    for x in (-.51,.538):
        desk.box(steel,x,1.028,-.224,.536,.063,.379)
        desk.box(iron,x,1.229,-.224,.111,.478,.087)
        desk.box(carbon,x,1.508,-.171,.971,.647,.082,.019)
        desk.box(glass,x,1.508,-.119,.893,.578,.026)
        for k in range(6):
            h = .073+.03*((k*3+1)%7)
            desk.box(ice if x<0 else green,x-.335+k*.129,1.328+h/2,-.101,.074,h,.021)
        desk.box(steel,x,1.691,-.106,.681,.039,.018)
    desk.box(iron,0,1.009,.333,.786,.069,.263)
    for i in range(4):
        desk.box(steel,0,1.047,.249+i*.052,.716,.012,.031)
    desk.box(blue,1.314,1.154,.158,.41,.338,.38,.049)
    desk.box(paint,1.314,1.322,.158,.281,.023,.251)
    desk.box(iron,1.314,1.198,.355,.306,.066,.023)
    desk.finish()
    # Reuse the packing team's uniform and PPE; the inspector's forearms
    # extend to this desk's keyboard instead of using the packing tool pose.
    from packing import _operator, _torso, _head
    for name,source,build,h in [('QCOperator','Packer1',_operator,.013),
                                ('QCVest','PackTorso1',_torso,.93),
                                ('QCHelmet','PackHead1',_head,1.495)]:
        p = (3.923,h,26.217-(.122 if build==_head else 0))
        if source in nodes:
            instance(source,name,p,ROOM)
        else:
            person = Part(name,ROOM,p)
            build(person)
            person.finish()
    arm = Part('QCOperatorArms',ROOM,(3.923,.013,26.217))
    for s in sides:
        _tube(arm,'Workwear twill',[(s*.182,1.38,-.076,.081),(s*.231,1.287,-.096,.077),
              (s*.265,1.116,-.206,.066),(s*.243,1.089,-.304,.062),(s*.199,1.122,-.482,.044)])
        arm.box(rubber,s*.194,1.11,-.541,.106,.063,.183,.026)
    arm.finish()


def quality_center():
    make_node(SHELL,None,(0,0,0))
    make_node(ROOM,None,(0,0,0))
    _building()
    _bridge()
    _parcels()
    _conveyors()
    _inspection()
    _isolation()
    _desk()
