"""Racking, lift, painted floor, loading bays and the outside yard."""
from geometry import *


def racking(zones):
    # Racks are individual components, with an open bay for the fork.
    rack = Part('BayB', location=(-8, 1.72, -2.04))
    for j in range(5):
        x = (j-1.5)*2.16
        for z in (-.818, .818):
            rack.box(blue,x,2.654,z,.125,5.308,.135,.013)
            rack.box(navy,x,.061,z,.198,.122,.232)
            if z > 0:
                front(rack,cargo,x-.061,.16,x+.061,5.26,z+.069,rect(94,31,112,890))
                for y in (.182,1.796,3.505,5.201):
                    rack.box(blue,x,y,.901,.169,.266,.048,.009)
                    for n in sides:
                        rack.cyl(chrome,x+.045*n,y+.055,.934,.019,.017,'z',8)
                        rack.cyl(chrome,x+.045*n,y-.077,.934,.019,.017,'z',8)
        for i in range(3):
            y = .194+i*1.69
            rack.strut(blue,(x,y,-.762),(x,y+1.52,.762),.052,.045)
            rack.strut(navy,(x,y,.762),(x,y+1.52,-.762),.052,.045)
    for level, y in enumerate([.16,1.88,3.60,5.27]):
        for z in (-.817,.817):
            rack.box(blue,1.08,y-.09,z,8.64,.149,.112)
            rack.box(sky,1.08,y-.016,z,8.64,.025,.115)
            rack.box(navy,1.08,y-.159,z,8.64,.025,.124)
        if level==3:
            break
        for j in range(4):
            cx = (j-1)*2.16
            for dx in (-.656,0,.656):
                rack.box(steel,cx+dx,y-.048,0,.30,.073,1.56)
            rack.box(white,cx,y-.085,.881,.622,.093,.022)
    rack.finish()
    instance('BayB', 'AisleA', (-15.1,0,-7.5))
    instance('BayB', 'AisleC', (-5.57,0,-7.5))
    # B has a ground-level protected transfer lane under the first shelf.
    # Its first tier lines up with the stacker at 1.88 m.
    base = Part('BaseB', 'BayB')
    for j in range(5):
        x = (j-1.5)*2.16
        for z in (-.818, .818):
            base.box(blue,x,-.83,z,.125,1.79,.135,.013)
            base.box(navy,x,-1.67,z,.221,.1,.24)
            base.box(amber,x,-1.33,z,.155,.67,.16,.012)
        if j < 4:
            x += 1.08
            base.box(steel,x,-.91,.71,2.03,1.54,.059,.012)
            for k in range(9):
                base.box(iron,x,-.85+.045*k,.742,1.42,.014,.018)
            base.box(amber,x,-1.58,.744,2.02,.06,.02)
    base.finish()
    for i, (x,z) in enumerate([(-15.4,-3.47),(-13.2,-3.47),(1.6,-4.1),(3.83,-4.1),
                                 (6.12,-5.22),(11.44,-4.85),(13.6,-4.85)]):
        if i<2:
            p = Part('Staged'+str(i), location=(x,0,z))
            pallet(p,0,0,0,i==1)
            p.finish()
        else:
            instance('Staged'+str(i%2),'Staged'+str(i),(x,0,z))

    # Keep meshes instanced but give every selectable unit its own identity.
    roots = {'rack-a': 'AisleA', 'rack-b': 'BayB', 'rack-c': 'AisleC'}
    for zone in zones:
        parent = roots[zone['id']]
        for bay in zone['bays']:
            pos = ((bay['col']-1)*2.16, (3.60, 1.88, .16)[bay['row']], 0)
            if bay['status'] == 'occupied':
                src = 'Staged1' if bay['cargoType'] == 'white-wrapped' else 'Staged0'
                instance(src, 'Stock_'+bay['bayCode'], pos, parent)
            elif bay['status'] == 'empty-pallet':
                empty = Part('Tray_'+bay['bayCode'], parent, pos)
                tray(empty, 0, 0, 0)
                empty.finish()


def tray(p, x, y, z):
    for dx in (-.727, 0, .727):
        p.box(blue, x+dx, y+.094, z, .24, .168, 1.389)
    p.box(blue,x,y+.181,z,1.782,.053,1.435)
    p.box(navy,x,y+.018,z,1.781,.025,1.434)


def pallet(p, x, y, z, wrapped):
    tray(p, x, y, z)
    # UVs occupy only the carton or wrapped white freight in rack-zone-b.
    for i in sides:
        l = x + .431*i - .419
        w = .837
        for k in range(2):
            b = y+.209+k*.587
            t = b+.581
            p.box(wall if wrapped else paper,l+w/2,(b+t)/2,z,w,t-b,1.268)
            pic = rect(162,96,278,180) if wrapped else rect(517,91,645,184)
            front(p,cargo,l,b,l+w,t,z+.636,pic)
            e = l+w+.001 if i>0 else l-.001
            p.panel(cargo,[(e,b,z+i*.635),(e,b,z-i*.635),(e,t,z-i*.635),(e,t,z+i*.635)], pic)
            top(p,cargo,l,z-.635,l+w,z+.635,t+.001,rect(157,141,285,178) if wrapped else rect(518,129,644,145))
            p.box(sky if wrapped else tape,l+w/2,t+.004,z,.077,.006,1.27)


def hoist():
    stand = Part('Stacker')
    stand.box(navy,-8,.093,0,1.833,.186,1.488,.042)
    for i in sides:
        for s in sides:
            x, z = -8+i*.664,s*.52
            stand.cyl(iron,x,.408,z,.119,.646)
            stand.cyl(steel,x,.714,z,.128,.061)
            stand.cyl(seal,x,.751,z,.111,.023)
        stand.box(blue,-8+i*.927,1.01,-.831,.113,2.02,.138,.021)
        stand.box(steel,-8+i*.927,1.06,-.748,.05,1.91,.029)
        stand.box(amber,-8+i*.927,.339,-.831,.178,.666,.213,.021)
    stand.finish()
    lift = Part('Lift', location=(-8,1.05,0))
    for i in sides:
        for s in sides:
            lift.cyl(chrome,i*.664,-.66,s*.52,.082,1.196)
        lift.box(steel,i*.738,-.074,0,.277,.138,1.56,.026)
        lift.box(iron,i*.738,-.017,0,.251,.022,1.43)
    lift.box(blue,0,-.177,0,1.89,.188,1.654,.028)
    lift.box(navy,0,-.251,.836,1.778,.03,.018)
    for x in [-.822,-.671,.671,.822]:
        lift.cyl(chrome,x,-.139,.839,.021,.018,'z',8)
    for x in [-.521,.521]:
        lift.box(iron,x,-.072,0,.162,.082,1.549)
    for i in range(13):
        lift.cyl(steel,-.814+i*.138,-.089,0,.053,1.39,'z',14)
    lift.finish()
    carriage = Part('Extension',location=(-8,1.05,0))
    fork = Part('Fork',location=(-8,1.05,0))
    for s in sides:
        carriage.box(iron,s*.367,-.096,-.22,.192,.09,1.991)
        fork.box(chrome,s*.367,-.038,.063,.155,.076,1.583,.016)
    carriage.finish()
    fork.finish()


mortar = mat('Joint', '96a5b7', .75)
smoke = mat('Smoked glass', '7b9cbb', .25, .32)
glazing = mat('Skylights', 'd7eaff', .27, .22, .63)
leaf = mat('Hedge', '42836d', .78)


def dock():
    m = Part('DockDoors')
    for n,x in enumerate((3.65,9.29,14.93)):
        m.box(iron,x,2.1,-8.86,4.221,4.186,.206)
        m.box(steel,x,2.093,-8.691,3.8,4.176,.1)
        for i in range(16):
            m.box(mortar,x,.169+i*.254,-8.62,3.753,.025,.068)
        for i in range(4):
            m.box(iron,x-1.27+i*.84,2.89,-8.535,.757,.41,.082,.035)
            m.box(glass,x-1.27+i*.84,2.89,-8.49,.676,.334,.026,.013)
        for side in sides:
            cx=x+2.09*side
            m.box(blue,cx,2.205,-8.581,.238,4.404,.578)
            m.box(iron,cx-side*.158,2.078,-8.392,.16,4.156,.337,.039)
            m.box(steel,cx,1.53,-8.235,.17,.41,.133,.028)
            for h, key in [(1.42,red),(1.54,amber),(1.66,green)]:
                m.cyl(key,cx,h,-8.155,.034,.029,'z',10)
            m.box(amber, cx, 2.2, -8.267, .149, .21, .027, .012)
            m.cyl(amber,cx, .596,-7.921,.098,1.185)
            for dy in (.37,.861):
                m.cyl(iron,cx,dy,-7.921,.099,.127)
        m.box(white,x,4.409,-8.481,4.58,.42,1.04)
        m.box(lamp,x,4.17,-8.269,3.691,.085,.198)
    m.finish()


def building():
    tile = Part('Slab')
    tile.box(floor,0,-.094,0,85,.182,64)
    tile.finish()
    m = Part('Hall')
    m.box(wall,-7.5,4.52,-9.167,52.92,9.04,.301)
    m.box(board,-7.5,.534,-8.99,52.92,1.068,.178)
    for i in range(18):
        x = 17.165-i*3.02
        m.box(glazing,x,5.896,-8.975,2.808,1.424,.177)
        m.box(white,x,5.9,-8.838,.061,1.5,.068)
        m.box(white,x,5.9,-8.838,2.808,.058,.069)
        m.box(steel,x+1.484,4.5,-8.971,.024,9,.105)
        if i%2==1:
            m.box(white,x+1.484,4.507,-8.875,.238,9,.368)
    for i in range(-11,14):
        m.box(mortar,i*3.056,.0002,0,.008,.001,39)
    for i in range(-6,6):
        m.box(mortar,0,.0002,i*3.056,83,.001,.008)
    for z in [-1.425,3.33]:
        m.box(white,-6.742,.003,z,25.464,.004,.074)
    for x in [-17.3,-12.2,-9.1,-6.9,-3.78,.253,2.25,4.378,6.64]:
        m.box(amber,x,.008,3.335,.57,.008,.095)
        for s in sides:
            m.box(amber,x+.245*s,.008,3.191,.08,.008,.193)
    for i in range(15):
        m.box(white,.5+i*.526,.005,2.742,.246,.003,.036)
    for i in range(5):
        m.box(white,7.781+i*.531,.003,4.63,.314,.004,2.118)
    # Guard rails and steel curb surrounding the picking aisle.
    for x in (-16.8,1.54,4.31,7.12,10.98,14.79):
        for z in (-2.995,):
            m.cyl(amber,x,.58,z,.052,1.13)
            m.box(iron,x,.039,z,.241,.078,.202)
    for h in (.544,1.105):
        m.cyl(amber,8.174,h,-2.997,.044,13.28,'x')
    m.box(wall,-18.856,3,-2.904,.249,6.0,10.71)
    m.box(iron,-18.716,1.929,0,.116,2.443,2.305)
    m.box(blue,-18.631,3.251,0,.27,.242,2.711)
    m.finish()
    dock()


def exterior():
    m = Part('Gate')
    for s in sides:
        z = s*2.326
        m.box(iron,19,2.813,z,.371,5.636,.438,.029)
        m.box(white,19,3.193,z,.425,4.349,.472,.038)
        m.box(amber,19,.584,z,.479,1.168,.514,.021)
        for i in range(3):
            m.box(carbon,19,.237+i*.333,z,.491,.129,.533)
        m.box(blue,19,4.994,z,.497,.274,.585)
        m.cyl(green,19,5.937,z,.083,.211)
    m.box(white,19,5.503,0,.86,.637,5.15,.071)
    m.box(navy,19,5.006,0,.32,.389,4.251)
    m.box(lamp,19,4.79,0,.195,.062,3.847)
    m.finish()
    m = Part('Apron')
    m.box(road,26,.005,0,37,.009,5.577)
    for s in sides:
        for i in range(17):
            m.box(white,8.22+2.144*i,.012,s*2.185,1.185,.003,.08)
        m.box(amber,25.5,.012,s*2.609,35.99,.004,.066)
        m.box(board,31,.056,s*2.911,24,.108,.236)
        for i in range(12):
            m.box(carbon,20+i*2.0,.112,s*2.911,.887,.01,.235)
            m.box(amber,21+i*2.0,.112,s*2.911,.887,.01,.235)
    for x in [20.46,24.094,27.728,31.362,34.996]:
        m.box(wall,x,3.6,-10.04,3.601,7.2,.243)
        m.box(smoke,x,3.929,-9.79,3.543,3.744,.195)
        for n in range(4):
            m.box(steel,x,4.759+n*.274,-9.639,3.662,.027,.224)
        m.box(white,x,6.241,-9.825,3.658,.514,.751)
        m.box(blue,x,5.988,-9.389,3.67,.055,.119)
        for k in range(3):
            m.box(iron,x-1.8+k*1.2,3.93,-9.665,.059,3.807,.107)
        m.box(iron,x,3.731,-9.665,3.66,.056,.104)
        m.box(white,x,1.845,-9.52,3.633,.242,.992)
        m.box(glass,x,.832,-9.795,3.475,1.635,.13)
        m.box(wall,x,.331,-6.31,3.62,.662,1.372)
        m.box(leaf,x,.831,-6.32,3.615,.63,1.218,.134)
        for i in range(17):
            dx = x - 1.689 + .211*i
            dy = .067*sin(dx*3.61) + .04*cos(dx*18.7)
            m.shell(leaf, [(.69,.365,.84,.18,dx,-6.06),
                           (1.05+dy,.367,1.012,.136,dx,-6.12),
                           (1.211+dy,.211,.754,.105,dx,-6.03)],2)
    for x in [21.28,28.33,33.56]:
        m.cyl(iron,x,2.329,-5.13,.064,4.658,'y',12)
        m.cyl(steel,x,.423,-5.13,.117,.846)
        m.strut(steel,(x,4.548,-5.13),(x,4.939,-4.1),.095)
        m.box(iron,x,4.957,-3.911,.335,.104,.841,.041)
        m.box(lamp,x,4.891,-3.849,.299,.042,.614,.01)
    for i in range(49):
        m.box(iron,19.3+.36*i,.552,-4.073,.039,1.104,.054)
    for y in (.207,1.02):
        m.box(steel,28,y,-4.073,17.64,.061,.075)
    m.finish()
