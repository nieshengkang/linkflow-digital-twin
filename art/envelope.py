"""Exterior of the dispatch hall. All geometry is relative to WarehouseShell."""
from random import Random

from facility import *
from yard import bark, curb, grass, leaves, mulch


SHELL = 'WarehouseShell'
WEST, EAST, NORTH, SOUTH = -23.5, 28.75, -30.35, 17.85
DOCK, APRON, COLD, OFFICE = 11.27, 16.6, -9.15, 9.9
EAVES = 16.82
cladding = mat('Pearl aluminium cassette', 'e0e8ee', .42, .18)
reveal = mat('Anodised shadow gap', '304961', .36, .48)
trim = mat('Folded zinc', 'b3c5d1', .34, .47)
fascia = mat('Marine blue fascia', '12365b', .35, .22)
enamel = mat('Dispatch cobalt', '1456ae', .34, .24)
low_e = mat('Reflecting grey-blue glass', '365d79', .185, .33)
high_e = mat('Reflected daylight', '6594b2', .22, .26)
roof = mat('Standing seam roof', 'c1cfda', .53, .26)
solar = mat('Monocrystalline cells', '193956', .21, .41)
grid = mat('Cell conductors', '547b97', .315, .42)


def _window(m, x, y, w, h, n, face=.091):
    """Ribbon glazing, cap rails, transom and a recessed head flashing."""
    m.box(reveal,x,y,face,w,h,.155)
    m.box(low_e,x,y,face+.078,w-.138,h-.193,.05)
    m.box(high_e,x,y+h*.251,face+.105,w-.128,h*.391,.016)
    m.box(trim,x,y+h*.061,face+.128,w,.046,.067)
    for j in range(n+1):
        m.box(trim,x+w*(j/n-.5),y,face+.13,.072,h,.118)
    for side in sides:
        m.box(white,x,y+side*h*.5,face+.119,w+.135,.096,.383)
    m.box(reveal,x,y+h*.5+.058,face+.158,w+.203,.046,.445)


def _siding(name, start, end, bottom=0, windows=True):
    # Work in local façade coordinates. Local +Z points outdoors and local
    # +X follows the wall clockwise, including the returns at the dock.
    ax,az = start
    bx,bz = end
    length = math.hypot(bx-ax,bz-az)
    m = Part(name,SHELL,((ax+bx)/2,0,(az+bz)/2))
    # Leave a true high-level opening for the protected QC transfer track.
    portal = name == 'FrontCladding'
    a,b = 5.26-(ax+bx)/2,7.54-(ax+bx)/2
    spans = [(-length/2,a),(b,length/2)] if portal else [(-length/2,length/2)]
    for l,r in spans:
        m.box(cladding,(l+r)/2,(EAVES+bottom)/2,-.102,r-l,EAVES-bottom,.204)
    if portal:
        for lo,hi in ((0,2.84),(5.55,EAVES)):
            m.box(cladding,(a+b)/2,(lo+hi)/2,-.102,b-a,hi-lo,.204)
        for x in (a,b):
            m.box(reveal,x,4.195,.02,.115,2.836,.341)
        for y in (2.84,5.55):
            m.box(reveal,(a+b)/2,y,.02,2.397,.103,.341)
    if bottom == 0:
        m.box(reveal,0,.68,.028,length,1.36,.08)
        m.box(curb,0,.164,.086,length,.324,.122)
        m.box(trim,0,1.376,.071,length,.088,.162)
    # Broad insulated cassettes are punctuated by deeper bay divisions.
    bays = max(1,round(length/6.5))
    for j in range(bays*5):
        x = length*(j/(bays*5)-.5)
        y = 5.55 if portal and a-.16<x<b+.16 else max(1.4,bottom)
        m.box(trim,x,(16.26+y)/2,.007,.032,16.26-y,.018)
        if j%5 == 0:
            m.box(white,x+.06,(EAVES+y)/2,.063,.16,EAVES-y,.15)
    for h in (4.54,9.37,14.82):
        if h>bottom:
            for l,r in spans if portal and h<5.55 else [(-length/2,length/2)]:
                m.box(trim,(l+r)/2,h,.015,r-l,.043,.037)
    if windows:
        for i in range(bays):
            w = length/bays
            x = -length/2+(i+.5)*w
            _window(m,x,12.77,w-.58,1.988,max(2,round(w/1.57)))
            if bottom == 0 and w>4.6:
                _window(m,x,5.87,w-.66,1.474,max(2,round(w/1.76)))
    # Two folds in the eave, a continuous fascia and metal parapet cap.
    for key,y,h,d,z in [(reveal,16.189,.167,.256,.022),(enamel,16.507,.505,.282,.052),
                        (white,16.879,.259,.472,.093),(trim,17.216,.436,.207,-.015),
                        (white,17.464,.079,.369,.013)]:
        m.box(key,0,y,z,length+.018,h,d)
    for s in sides:
        m.box(trim,s*(length/2-.069),(16.2+bottom)/2,.054,.153,16.2-bottom,.138)
    obj = m.finish()
    obj.rotation_euler.z = math.atan2(az-bz,bx-ax)


def _identity():
    # The eastern half of this sign accepts the browser's Chinese site name
    # at world (6.05, 12.15, 18.17), facing +Z. Keep it free of mullions.
    m = Part('WarehouseIdentity',SHELL)
    m.box(trim,-3.46,12.15,17.931,37.41,3.948,.222)
    m.box(fascia,-3.46,12.15,18.065,37.22,3.731,.181)
    m.box(enamel,-3.46,10.326,18.131,37.231,.112,.089)
    m.box(white,-3.46,14.084,18.113,37.473,.123,.492)
    m.box(lamp,-3.46,14.005,18.286,37.035,.042,.083)
    m.box(trim,-2.168,12.15,18.18,.057,2.142,.05)
    # Three interleaved chevrons cut from folded ACM sheets.
    for i,key in enumerate((sky,ice,white)):
        x = -20.84+i*.846
        for side in sides:
            m.strut(key,(x,12.15+side*1.103,18.255),(x+.768,12.15,18.255),.42,.178)
    m.finish()
    other = nodes.get('ID LINKFLOW')
    lettering('LINKFLOW',SHELL,(-10.212,12.168,18.257),12.632,1.853,paint)
    mark = nodes.pop('ID LINKFLOW')
    mark.name = 'WarehouseWordmark'
    nodes[mark.name] = mark
    if other:
        nodes['ID LINKFLOW'] = other


def _front():
    m = Part('WarehouseFront',SHELL,(0,0,SOUTH))
    # Continuous, shaded upper gallery. Two banks of louvres flank the
    # service access below; the glazed lobby opens onto the real green walk.
    for x in (-17.737,-5.923,5.891):
        _window(m,x,7.419,11.483,2.372,7,.18)
    _window(m,14.113,7.419,4.28,2.372,3,.18)
    for x in (-12.558,-6.432,-.306):
        m.box(reveal,x,3.246,.067,4.879,2.156,.171)
        for i in range(12):
            m.box(trim,x,2.281+i*.174,.207,4.737,.068,.172)
        m.box(steel,x,3.245,.262,.055,2.143,.19)
    # Double egress doors with vision panels, lever bars and exit lamps.
    x = -18.915
    m.box(reveal,x,1.348,.09,2.774,2.696,.241)
    for s in sides:
        xx = x+s*.634
        m.box(enamel,xx,1.258,.218,1.231,2.516,.114)
        m.box(steel,xx,1.767,.298,.602,.768,.059)
        m.box(low_e,xx,1.767,.335,.521,.686,.03)
        m.box(steel,xx,1.092,.334,.968,.073,.123)
        m.strut(steel,(x+1.251*s,3.893,.1),(x+1.251*s,3.183,1.24),.056)
    m.box(fascia,x,3.089,.733,3.363,.164,1.586)
    m.box(white,x,3.186,.733,3.442,.069,1.616)
    m.box(green,x,2.814,.188,.691,.216,.232)
    # Fire service riser, standpipe and hose cabinet at grade.
    m.box(red,-16.458,1.099,.281,.971,1.391,.433)
    m.box(white,-16.458,1.117,.504,.674,.752,.031)
    for w,h in ((.46,.127),(.127,.46)):
        m.box(red,-16.458,1.117,.539,w,h,.041)
    for x in (-21.944,-9.555,2.704,15.826):
        m.cyl(trim,x,5.041,.472,.094,10.077,count=10)
        for y in (.622,3.284,6.24,9.31):
            m.cyl(reveal,x,y,.472,.111,.076,count=10)
            m.box(reveal,x,y,.244,.087,.081,.394)
    # A mullioned, projecting glass entrance with separate fixed sidelights.
    m.box(fascia,11.642,2.737,.343,7.388,5.473,.719)
    _window(m,11.642,2.772,7.052,5.063,5,.713)
    for x in (8.024,15.262):
        m.box(white,x,2.654,.762,.327,5.308,.418)
    for s in sides:
        x = 10.055+.829*s
        m.box(trim,x,1.514,.952,1.642,3.027,.158)
        m.box(low_e,x,1.512,1.041,1.492,2.859,.048)
        m.box(steel,10.055+s*.165,1.308,1.103,.058,1.087,.094)
        m.box(white,x,1.227,1.075,1.493,.101,.021)
        for k in range(3):
            m.box(trim,12.047+3*s,3.658,1.11+k*1.14,.114,.182,1.191)
        m.strut(steel,(12.047+3*s,5.534,.526),(12.047+3*s,3.88,3.644),.069)
    for y,h,key,w in ((3.712,.118,iron,6.891),(3.836,.173,enamel,6.973),(3.967,.09,white,7.088)):
        m.box(key,12.047,y,2.192,w,h,3.782)
    m.box(lamp,12.047,3.638,3.819,6.482,.049,.096)
    m.box(green,10.055,3.247,.945,.781,.149,.218)
    m.finish()
    lettering('ENTRANCE',SHELL,(10.055,3.822,21.946),2.161,.167,paint)


def _loading_bays():
    # The whole hoist can pass the facade at any trolley position. The top
    # of its travelling beam is 6.711 m and the outside of its wheels runs
    # 2.651 m off centre. Avoid intermediate full-height posts on the rails.
    m = Part('WarehouseDocks',SHELL)
    m.box(cladding,DOCK-.102,3.64,-8.122,.204,7.28,2.056)
    m.box(reveal,DOCK+.035,.739,-8.122,.134,1.478,2.051)
    for z in (-7.169,9.838):
        m.box(steel,DOCK,3.649,z,.374,7.298,.174)
        m.box(amber,DOCK,.841,z,.427,1.682,.207)
        for y in (.49,1.197):
            m.box(iron,DOCK,y,z,.431,.209,.218)
    # Lightweight steel cantilever. The first five metres are weatherproof,
    # the outer purlins are open to keep the loading operations visible.
    m.box(roof,13.972,7.908,1.45,5.429,.138,17.054)
    for i in range(20):
        m.box(white,13.973,8.003,-6.863+i*.874,5.438,.064,.047)
    for z in (-6.941,-1.35,4.25,9.841):
        m.box(reveal,16.837,7.499,z,11.279,.299,.154)
        for y in (7.329,7.676):
            m.box(steel,16.837,y,z,11.285,.054,.315)
        m.strut(steel,(11.461,10.013,z),(18.846,7.743,z),.088)
        for x in (11.494,18.77):
            m.box(iron,x,9.984 if x<12 else 7.801,z,.252,.266,.198)
    for x in (16.749,18.624,20.528):
        m.box(trim,x,7.794,1.45,.176,.185,16.983)
    m.box(enamel,22.372,7.536,1.45,.235,.747,17.198)
    m.box(white,22.374,7.951,1.45,.331,.103,17.273)
    m.box(reveal,22.372,7.116,1.45,.266,.099,17.232)
    for i,z in enumerate((-4.15,1.45,7.05)):
        for x in (12.971,15.196,20.545):
            m.box(iron,x,7.594,z,.193,.146,3.965)
            m.box(lamp,x,7.503,z,.136,.042,3.781)
        m.box(fascia,22.498,7.556,z,.061,.681,2.399)
        for s in sides:
            m.box(amber,22.531,7.556,z+1.286*s,.048,.536,.104)
        label = 'BAY   0'+str(i+1)
        lettering(label,SHELL,(22.541,7.563,z),1.862,.411,paint)
        nodes['ID '+label].rotation_euler.z = pi/2
    # Throat separators below the rails lie midway between adjacent bays.
    for z in (-1.35,4.25):
        m.box(reveal,DOCK+.023,2.7,z,.239,5.4,.18)
        m.box(amber,DOCK+.023,.86,z,.302,1.72,.248)
        for y in (.384,1.033,1.58):
            m.box(iron,DOCK+.023,y,z,.308,.176,.259)
    m.box(fascia,11.353,10.117,1.45,.238,1.663,12.181)
    m.box(white,11.412,11.035,1.45,.384,.14,12.349)
    m.finish()
    lettering('LINKFLOW   /   DISPATCH',SHELL,(11.493,10.112,1.45),10.103,.776,paint)
    nodes['ID LINKFLOW   /   DISPATCH'].rotation_euler.z = pi/2


def _solar_bank(m, x, z, count):
    # Each string tilts to the south. Keep the inter-module reveals visible
    # without modelling every cell or requiring a new texture in the GLB.
    width = count*1.193
    for i in range(3):
        a = z+i*2.592
        for y, dz in ((17.394,.165),(17.284,1.991)):
            m.box(reveal,x+width*.5,y,a+dz,width-.08,2*(y-17.166),.083)

        def panel(key,left,right,lo,hi,h):
            m.panel(key, [(xx,17.684-.123*offset+h,a+offset)
                          for xx,offset in ((left,hi),(right,hi),(right,lo),(left,lo))])

        m.strut(steel,(x+width*.5,17.636,a),(x+width*.5,17.37,a+2.17),width,.065)
        for j in range(count):
            left = x+j*1.193
            panel(solar,left+.023,left+1.17,.031,2.144,0)
            panel(grid,left+.591,left+.602,.043,2.137,.005)
        for k in range(1,6):
            dz = k*.356
            panel(grid,x+.033,x+width-.033,dz,dz+.016,.006)


def _monitor(m,x,z,w):
    m.box(reveal,x,17.385,z,w,.416,2.267)
    m.box(low_e,x,17.668,z,w-.066,.522,2.041)
    for s in sides:
        dz = 1.07*s
        m.strut(high_e,(x,18.284,z),(x,17.915,z+dz),w,.083)
        m.box(white,x,17.899,z+dz,w+.083,.104,.098)
        xx = x+s*w/2
        m.panel(trim,[(xx,17.892,z+1.071*s),(xx,17.892,z-1.071*s),(xx,18.306,z)])
        for j in range(7):
            xx = x-w/2+j*w/6
            m.strut(white,(xx,18.327,z),(xx,17.934,z+dz),.079,.064)
            m.box(trim,xx,17.681,z+s*1.025,.081,.462,.121)
    m.box(white,x,18.376,z,w+.111,.125,.152)


def _rooftop():
    m = Part('WarehouseRoof',SHELL)
    for left,right,back,front in [(WEST,DOCK,NORTH,SOUTH),
                                  (DOCK,EAST,NORTH,COLD),(DOCK,APRON,OFFICE,SOUTH)]:
        w,d = right-left,front-back
        m.box(roof,left+w/2,16.983,back+d/2,w,.354,d)
        for i in range(round(w/.63)):
            m.box(trim,left+.317+i*.63,17.189,back+d/2,.046,.064,d-.277)
        for s in sides:
            m.box(steel,left+w/2,17.211,back+d/2+s*(d/2-.29),w-.283,.11,.286)
    for x,z,count in [(-21.67,-28.224,11),(-7.208,-28.224,11),(7.21,-28.224,8),
                      (-21.67,-7.42,11),(-7.208,-7.42,11),(-21.67,2.099,11),
                      (-7.208,2.099,11)]:
        _solar_bank(m,x,z,count)
    for x in (-15.183,-.647):
        for z in (-15.163,13.673):
            _monitor(m,x,z,10.852)
    _monitor(m,11.115,-15.163,7.619)
    # Walkable maintenance strip from the hatch to the refrigeration plant.
    for x,z,w,d in [(-3.204,-10.509,32.879,1.029),(8.892,1.211,.997,22.433),
                    (12.991,12.451,3.86,2.427)]:
        m.box(cladding,x,17.255,z,w,.091,d)
    m.box(steel,12.981,17.366,12.489,2.415,.215,1.47)
    m.box(reveal,12.981,17.499,12.489,2.272,.066,1.38)
    m.box(trim,12.981,17.571,12.489,2.149,.111,1.232)
    m.finish()
    plant = Part('WarehouseAirPlant',SHELL)
    for x in (20.19,24.651):
        for z in (-25.59,-20.026,-14.462):
            for s in sides:
                plant.box(reveal,x+s*1.151,17.338,z,.187,.296,3.991)
            plant.box(wall,x,17.817,z,3.176,.782,3.762,.058)
            for s in sides:
                plant.box(reveal,x,17.794,z+1.894*s,2.848,.503,.051)
                for k in range(4):
                    plant.box(steel,x,17.609+k*.124,z+s*1.926,2.86,.039,.027)
            for s in sides:
                a = z+.878*s
                plant.cyl(iron,x,18.229,a,.787,.11,count=20)
                plant.cyl(seal,x,18.297,a,.694,.063,count=20)
                for j in range(5):
                    u,v = .687*cos(j*pi/5),.687*sin(j*pi/5)
                    plant.strut(steel,(x-u,18.341,a-v),(x+u,18.341,a+v),.034)
                plant.cyl(trim,x,18.389,a,.127,.091,count=10)
    for x in (21.995,22.53):
        plant.cyl(steel,x,17.483,-19.78,.123,15.391,'z',12)
        for i in range(7):
            plant.cyl(iron,x,17.483,-26.95+i*2.394,.142,.103,'z',10)
    for x,z in [(-20,-10.54),(-13,-10.54),(-5.96,-10.54),(1.08,-10.54),
                (6.931,3.865),(6.931,8.898),(6.931,13.928)]:
        plant.box(trim,x,17.302,z,1.399,.184,1.399)
        plant.cyl(reveal,x,17.608,z,.55,.476,count=14)
        plant.lathe(white,x,17.817,z,[(0,.721),(.108,.754),(.31,.476),(.362,.319)],count=14)
        for k in range(3):
            plant.cyl(steel,x,17.492+k*.105,z,.564,.043,count=14)
    plant.finish()


def _grounds():
    # The green walk is part of the interior floor and remains continuous
    # through the entrance. Two level aprons flank it without painting over it.
    p = Part('WarehouseForecourt',SHELL)
    for a,b in ((-26.179,9.429),(10.681,16.931)):
        p.box(board,(a+b)/2,.008,23.8,b-a,.013,11.89)
        for j in range(1,round((b-a)/1.65)):
            p.box(mortar,a+j*1.65,.018,23.801,.024,.005,11.86)
        for j in range(1,8):
            p.box(mortar,(a+b)/2,.018,17.86+1.486*j,b-a,.005,.022)
    p.box(curb,-7.578,.036,30.46,37.156,.103,1.426)
    for x in range(-25,11,2):
        p.box(mortar,x,.089,30.46,.022,.008,1.397)
    # Planter beds and benches frame a straight approach to the lobby.
    for x,z,w,d in [(-12.91,24.988,5.943,5.757),(14.294,25.177,3.741,5.629),
                    (-22.953,25.117,4.738,6.096),(-28.778,-.478,4.273,58.618),
                    (-7.64,34.583,37.28,6.801),(2.54,-34.059,54.982,5.728)]:
        p.box(curb,x,.097,z,w,.177,d)
        p.box(grass,x,.117,z,w-.293,.173,d-.291)
    for x,w in [(-13.577,4.012),(14.22,3.354)]:
        p.shell(leaves[1],[(.189,w,.914,.126,x,22.912),(.738,w,.913,.184,x,22.912),
                          (.865,w-.093,.781,.171,x,22.912)],2)
    for x in (-13.684,-10.871):
        for s in sides:
            p.box(reveal,x+.806*s,.216,20.652,.109,.427,.557)
        for j in range(5):
            p.box(paper,x,.458,20.434+j*.121,2.148,.071,.104)
    for x in (8.873,12.813):
        p.cyl(reveal,x,.403,22.255,.115,.803,count=12)
        p.cyl(lamp,x,.852,22.255,.111,.107,count=12)
        p.cyl(steel,x,.926,22.255,.125,.049,count=12)
    # Continue the same fence and pilaster rhythm as the truck court.
    z = 35.62
    p.box(curb,-9.51,.157,z,40.813,.315,.279)
    for h in (.534,1.524):
        p.box(iron,-9.51,h,z,40.913,.068,.072)
    for i in range(132):
        x = -29.887+i*.3098
        if i%33 == 0:
            p.box(curb,x,.955,z,.368,1.914,.369)
            p.box(white,x,1.949,z,.431,.086,.429)
        elif i%11 == 0:
            p.box(iron,x,1.014,z,.088,1.453,.097)
        else:
            p.box(iron,x,1.016,z,.038,1.391,.042)
    p.finish()

    m = Part('WarehouseGarden',SHELL)
    rng = Random(637)
    for x,z,s in [(-22.994,25.576,.832),(-14.021,25.58,.765),(-11.43,25.625,.679),
                  (14.214,25.313,.639),
                  *[(-28.639,k,rng.uniform(.85,1.13)) for k in range(-26,28,9)],
                  *[(k,33.541,rng.uniform(.72,.93)) for k in range(-25,10,10)],
                  *[(k,-34.335,rng.uniform(.93,1.21)) for k in range(-21,29,10)]]:
        m.cyl(mulch,x,.2,z,.643*s,.034,count=10)
        m.lathe(bark,x,0,z,[(.211,.194*s),(.697,.137*s),(4.013*s,.078*s)],count=7)
        start = rng.random()*pi
        tone = rng.randint(0,1)
        for i in range(5):
            a = start+i*pi/2
            radius = 0 if i==4 else rng.uniform(.814,1.219)*s
            xx = x+radius*cos(a)
            zz = z+radius*sin(a)
            h = s*(4.446 if i==4 else rng.uniform(3.056,3.869))
            m.strut(bark,(x,h-s*1.226,z),(xx,h,zz),.107*s)
            rings = []
            for dy,r in [(-1.073,.356),(-.35,1),(.482,1.072),(1.129,.568),(1.317,.207)]:
                ring = []
                for j in range(7):
                    phi = a+2*pi*j/7+.28*dy
                    dr = r*s*rng.uniform(.824,1.24)
                    ring.append((xx+dr*cos(phi),h+s*dy+r*rng.uniform(-.139,.139),zz+dr*sin(phi)))
                rings.append(ring)
            m.solid(leaves[tone+(2 if i==4 else i%2)],rings)
    m.finish(56)


def _surrounds():
    # Outside the dock court the original epoxy floor stops abruptly. Extend
    # the verge beyond the camera's far plane, never over an active lane.
    base = Part('SurroundGround',SHELL)
    meadow = mat('Meadow grass','819e71',.99)
    for left,right,back,front in [(-520,-26.16,-530,530),(-26.16,530,38,530),
                                  (-26.16,530,-530,-31.16),(28.79,60,-31.16,-28.59),
                                  (153,530,-31.16,38)]:
        top(base,grass,left,back,right,front,.093,None)
    for bounds in [(-520,-530,-44.88,530),(-44.88,-530,530,-59.54),(-44.88,49.68,530,530)]:
        top(base,meadow,*bounds,.106,None)
    # A paved fire access path runs from the lobby around the west wall.
    top(base,curb,-26.64,-31.2,-23.48,17.91,.117,None)
    top(base,curb,-23.48,-31.2,28.8,-30.34,.119,None)
    for i in range(24):
        z = -30.91+i*2.056
        top(base,mortar,-26.624,z,-23.506,z+.024,.121,None)
    top(base,grass,-26.2,31.2,11.08,38.1,.104,None)
    base.finish()

    # Join the last masonry pilaster in the south fence to the existing
    # service-bay fence. The bars are square tubes, batched as one object.
    fence = Part('SurroundFence',SHELL)
    def run(x,z,bx,bz):
        dx,dz = bx-x,bz-z
        spans = round(math.hypot(dx,dz)/3.33)
        for h,t,w,key in ((.242,.292,.289,curb),(.555,.063,.062,iron),(1.535,.066,.068,iron)):
            fence.box(key,(x+bx)*.5,h,(z+bz)*.5,abs(dx) or w,t,abs(dz) or w)
        for i in range(1,spans*10):
            f = i/(spans*10)
            px,pz = x+f*dx,z+f*dz
            if i%40 == 0:
                fence.box(curb,px,1.037,pz,.373,1.826,.371)
                fence.box(white,px,1.996,pz,.428,.092,.428)
            else:
                w = .097 if i%10 == 0 else .038
                fence.box(iron,px,1.026,pz,w,1.356,w)
    run(-29.887,35.62,-29.887,-36.2)
    run(-29.887,-36.2,52,-36.2)
    run(52,-36.2,52,-28.58)
    for x in (-29.887,52):
        fence.box(curb,x,1.037,-36.2,.373,1.826,.371)
        fence.box(white,x,1.996,-36.2,.428,.092,.428)
    fence.finish()

    # Offset one centreline to keep the two lanes, kerbs, footways and
    # planting strips concentric at both corners. No overlap with the gates.
    street = Part('SurroundStreet',SHELL)
    bend_x,radius = -30.65,10.6
    stations = [(500,46.05,0,1)]
    for z,angle in ((35.45,pi/2),(-45.32,pi)):
        for i in range(15):
            a = angle+i*pi/28
            stations.append((bend_x+radius*cos(a),z+radius*sin(a),cos(a),sin(a)))
    stations.append((500,-55.92,0,-1))

    def strip(key,lo,hi,y):
        edge = street.verts([(x+r*nx,y,z+r*nz) for x,z,nx,nz in stations for r in (lo,hi)])
        for i in range(0,len(edge)-2,2):
            street.face(key,[edge[i],edge[i+2],edge[i+3],edge[i+1]])
    strip(road,-3.61,3.61,.126)
    strip(curb,-8.04,-6.171,.188)
    strip(curb,3.61,5.46,.188)
    strip(mortar,-8.047,-7.946,.191)
    strip(mortar,5.361,5.469,.191)
    for s in sides:
        strip(stripe,s*3.281-.049,s*3.281+.049,.142)
        strip(board,s*3.63-.114,s*3.63+.114,.196)
    for x in range(-29,224,5):
        for z in (46.05,-55.92):
            top(street,stripe,x,z-.059,x+2.32,z+.059,.143,None)
    for z in range(-45,34,5):
        top(street,stripe,-41.31,z,-41.19,z+2.32,.143,None)
    for i in (1,5,9,13,16,20,24,28):
        for j in (i,i+1):
            x,z,nx,nz = stations[j]
            xx,zz,u,v = stations[j+1]
            street.panel(stripe,[(x-.06*nx,.143,z-.06*nz),(xx-.06*u,.143,zz-.06*v),
                                 (xx+.06*u,.143,zz+.06*v),(x+.06*nx,.143,z+.06*nz)])
    for x in range(-29,152,3):
        for z in (38.014,49.71,-61.371,-49.746):
            top(street,mortar,x,z,x+.024,z+1.745,.194,None)
    for z in range(-44,34,3):
        for x in (-46.689,-35.047):
            top(street,mortar,x,z,x+1.766,z+.024,.194,None)
    street.finish()

    # Keep the distant crown geometry lighter than the individual courtyard
    # trees. The gaps on the south verge preserve the front entrance sightline.
    woods = Part('SurroundAvenue',SHELL)
    rng = Random(4207)
    trees = [(x,40.97,.728) for x in (-26,-16,4,18,45,56,71,84,95,112,125,142)]
    trees += [(-36.36,z,.923) for z in range(-42,36,11)]
    trees += [(x,-43.051,.982) for x in range(-24,54,9)]
    trees += [(-51.08,z,1.083) for z in range(-56,52,10)]
    trees += [(x,-65.82,1.132) for x in range(-42,133,11)]
    trees += [(x,56.39,.913) for x in range(-38,121,14)]
    for x,z,scale in trees:
        x += rng.uniform(-.392,.392)
        z += rng.uniform(-.396,.396)
        s = rng.uniform(.847,1.143)*scale
        tone = rng.randrange(3)
        woods.cyl(bark,x,.11+1.533*s,z,.128*s,3.071*s,count=5)
        rings = []
        for h,r in ((2.073,.794),(3.409,1.912),(4.861,1.393),(5.49,.481)):
            pts = []
            for j in range(7):
                a = 2*j*pi/7+h*.175
                k = r*s*rng.uniform(.765,1.22)
                pts.append((x+k*cos(a),h*s+rng.uniform(-.217,.217),z+k*sin(a)))
            rings.append(pts)
        woods.solid(leaves[tone+1],rings)
    for x,z,w,d in [(-32.064,-3,1.346,59),(-6.7,-38.76,36,1.438),
                    (34.517,-38.76,27,1.438),(38,53.23,32.48,1.2),(-7.46,53.23,24,1.2)]:
        woods.shell(leaves[1],[(.1,w,d,.253,x,z),(.948,w,d,.251,x,z),
                              (1.056,w-.148,d-.136,.177,x,z)],2)
    woods.finish(61)


def warehouse_envelope():
    make_node(SHELL,None,(0,0,0))
    _siding('FrontCladding',(WEST,SOUTH),(APRON,SOUTH),windows=False)
    _siding('OfficeEast',(APRON,SOUTH),(APRON,OFFICE))
    _siding('OfficeNorth',(APRON,OFFICE),(DOCK,OFFICE),windows=False)
    _siding('DockHeader',(DOCK,OFFICE),(DOCK,COLD),bottom=7.28)
    _siding('WingSouth',(DOCK,COLD),(EAST,COLD))
    _siding('WingEast',(EAST,COLD),(EAST,NORTH))
    _siding('NorthCladding',(EAST,NORTH),(WEST,NORTH))
    _siding('WestCladding',(WEST,NORTH),(WEST,SOUTH))
    _front()
    _identity()
    _loading_bays()
    _rooftop()
    _grounds()
    _surrounds()
