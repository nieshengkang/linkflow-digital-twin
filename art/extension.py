"""Roof cutaway, insulated store and the receiving apron in metric Y-up space."""
from facility import *


def services():
    # A partial roof only above the far aisle. Nothing spans the main camera cone.
    truss = Part('RoofTruss')
    for y in [13.84, 15.52]:
        truss.box(slate,6.1,y,-26.96,57.65,.168,.23)
        truss.box(steel,6.1,y+.084,-26.96,57.65,.04,.325)
    for k in range(36):
        x=-22.65+k*1.60
        truss.strut(steel,(x,13.84+1.68*(k%2),-26.96),(x+1.6,15.52-1.68*(k%2),-26.96),.141,.152)
        if k%2==0:
            truss.box(slate,x,14.68,-26.96,.11,1.68,.14)
            truss.box(steel,x,15.64,-28.28,.168,.184,2.96)
        if k%3==0:
            truss.box(iron,x+1.56,13.55,-26.96,3,.175,.5)
            truss.box(lamp,x+1.56,13.44,-26.96,2.94,.078,.46)
            for dx in [.42,2.64]:
                truss.box(steel,x+dx,13.69,-26.96,.042,.31,.042)
    for z,key in [(-26.54,red),(-27.41,steel)]:
        truss.cyl(key,6,13.74,z,.097,57.42,'x',12)
        for i in range(15):
            x=-22.0+3.86*i
            truss.cyl(iron,x,13.74,z,.132,.12,'x',10)
            truss.strut(slate,(x,14.03,-26.96),(x,13.74,z),.042,.06)
    for x in (-22.61,9.7,26.8):
        truss.box(steel,x,7.03,-26.96,.356,14.06,.425)
        truss.box(amber,x,.72,-26.96,.436,1.44,.521)
    truss.finish()
    pipes = Part('FireMain')
    for y,key in [(9.23,red),(9.54,steel)]:
        pipes.cyl(key,-22.49,y,-6.8,.094,44.62,'z',12)
        for i in range(11):
            pipes.cyl(iron,-22.49,y,-27.16+4.18*i,.121,.108,'z',10)
    for i in range(5):
        z=-20+7*i
        pipes.box(red,-22.48,1.06,z,.31,1.08,.83)
        pipes.box(white,-22.315,1.21,z,.022,.53,.62)
        pipes.box(red,-22.293,1.21,z,.029,.41,.5)
        pipes.box(white,-22.268,1.21,z,.025,.256,.094)
        pipes.box(white,-22.268,1.21,z,.025,.094,.256)
    pipes.finish()


def refrigerated_store():
    # Insulated, separately enclosed storage against the rear loading wall.
    make_node('ColdStore',None,(0,0,0))
    hall=Part('ColdEnvelope','ColdStore')
    cold = mat('Insulated slate','3c5771',.5,.22)
    hall.box(wall,19.47,4.37,-19.56,17.14,8.74,12.4)
    hall.box(cold,19.47,.452,-13.34,17.23,.9,.138)
    hall.box(white,19.47,8.81,-19.56,17.38,.24,12.6)
    for x in [10.84,28.1]:
        hall.box(steel,x,8.99,-19.56,.18,.39,12.6)
    for z in [-13.3,-25.83]:
        hall.box(steel,19.47,8.99,z,17.4,.39,.18)
    for i in range(22):
        x=11+i*.8
        hall.box(board,x,4.84,-13.351,.038,7.8,.045)
        hall.box(board,x,8.945,-19.56,.055,.058,12.48)
    for i in range(14):
        hall.box(board,10.891,4.46,-13.6-i*.9,.052,8.7,.054)
    # Frosted observation gallery with mullions.
    hall.box(cold,19.47,6.942,-13.26,17.18,2.16,.159)
    for i in range(12):
        x=11.79+i*1.389
        hall.box(glass,x,6.954,-13.147,1.315,1.623,.098)
        hall.box(slate,x,7.45,-13.092,1.294,.522,.048)
        hall.box(steel,x,7.183,-13.046,1.309,.04,.034)
    hall.box(blue,19.47,5.748,-13.17,17.4,.327,.26)
    for i,x in enumerate((13.61,19.47,25.33)):
        hall.box(iron,x,2.321,-13.15,4.16,4.642,.462)
        hall.box(seal,x,2.18,-12.88,3.83,4.36,.26)
        hall.box(steel,x,2.094,-12.745,3.44,4.188,.07)
        for j in range(16):
            hall.box(board,x,.128+j*.259,-12.689,3.437,.23,.048)
        for dx in (-.98,0,.98):
            hall.box(iron,x+dx,2.725,-12.647,.89,.476,.069)
            hall.box(glass,x+dx,2.725,-12.592,.802,.362,.046)
        for s in sides:
            xx=x+s*2.05
            hall.box(amber,xx,.48,-12.27,.152,.96,.16)
            hall.box(iron,xx,.72,-12.27,.16,.19,.165)
            hall.box(iron,xx,.043,-12.27,.312,.086,.313)
        hall.box(blue,x,4.7,-12.924,4.37,.53,.88)
        hall.box(lamp,x,4.392,-12.69,3.02,.058,.134)
        hall.box(iron,x+2.239,2.92,-12.917,.228,.71,.27)
        hall.cyl(green if i==1 else red,x+2.239,2.92,-12.76,.084,.05,'z',12)
        for dx in (-1.931,1.931):
            hall.box(stripe,x+dx,.014,-10.75,.072,.021,3.3)
        lettering('COLD   /   0'+str(i+1),'ColdStore',(x,4.719,-12.46),1.894,.254,paint)
    hall.finish()
    # Condenser banks, recessed fan guards and exposed insulated lines.
    plant=Part('Condenser','ColdStore',(14.33,8.98,-20.61))
    for dx in sides:
        plant.box(iron,dx*1.62,.113,0,.175,.216,2.97)
    plant.box(white,0,.744,0,4.79,1.11,2.6,.064)
    plant.box(iron,0,.784,1.309,4.44,.866,.041)
    for j in range(8):
        plant.box(steel,0,.421+j*.105,1.34,4.45,.032,.055)
    for x in (-1.15,1.15):
        plant.cyl(iron,x,1.284,0,.995,.18,'y',24)
        plant.cyl(carbon,x,1.385,0,.893,.055,'y',24)
        for j in range(5):
            angle=j*pi/5
            a,b=.86*cos(angle),.86*sin(angle)
            plant.strut(slate,(x-a,1.44,-b),(x+a,1.44,b),.06,.05)
        plant.cyl(steel,x,1.461,0,.183,.10,'y',12)
    plant.finish()
    for i in (1,2):
        instance('Condenser','Condenser'+str(i),(14.33+i*5.15,8.98,-20.61),'ColdStore')
    manifold=Part('CoolingPipes','ColdStore')
    for j in (0,1):
        z=-17.2+.52*j
        manifold.cyl(steel,19.53,9.34,z,.155,13.52,'x',10)
        for x in (14.33,19.48,24.63):
            manifold.cyl(slate,x-.47+.94*j,9.34,(z-19.36)*.5,.108,19.36+z,'z',10)
    manifold.finish()


def inspection_bay(z):
    # Bay 03 receives a preloaded truck. Only lanes 01 and 02 require hoists.
    m=Part('Track3')
    for s in sides:
        zz=z+s*2.36
        for x in (11.25,22.22):
            m.box(iron,x,2.48,zz,.215,4.96,.26)
            m.box(amber,x,.684,zz,.372,1.368,.41,.025)
            m.box(iron,x,.766,zz,.38,.21,.426)
            m.box(iron,x-.17,3.43,zz,.26,.66,.225)
            m.cyl(green,x-.17,3.432,zz+.137,.081,.095,'z',10)
        for k in range(9):
            x=12.2+k*1.17
            m.box(amber if k%2==0 else carbon,x,.091,zz,1.06,.178,.158)
    for x in (11.25,22.22):
        m.box(slate,x,4.98,z,.48,.4,5.21)
        m.box(white,x,5.221,z,.689,.139,5.28)
        m.box(lamp,x,4.761,z,.16,.072,3.9)
    m.finish()
    lettering('03    /    CHECK','Track3',(11.29,5.05,z+2.75),1.98,.283,paint,navy)
