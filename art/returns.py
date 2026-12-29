"""Inbound lane 03. An open steel cage, lifting shoes and captive shuttle."""
from facility import *


LANE = 7.05


def _cage():
    # Local origin on the bearing surface. The base has fork pockets and a
    # pair of continuous lifting ledges, with a fitted shoe below each ledge.
    m = Part('RT-03')
    for z in (-.309,0,.309):
        m.box(iron,0,.044,z,1.016,.088,.127,.009)
        m.box(steel,0,.014,z,1.032,.028,.143)
    m.box(blue,0,.116,0,1.038,.06,.796,.012)
    m.box(iron,0,.153,0,.992,.018,.744)
    for j in range(11):
        m.box(slate,-.453+j*.09,.169,0,.081,.013,.733)
    for s in sides:
        # The lugs are wide enough for a 34 mm bearing on each retractable shoe.
        m.box(orange,s*.49,.238,0,.134,.054,.757,.005)
        m.box(steel,s*.481,.279,0,.051,.042,.763)
        m.box(navy,0,.204,s*.383,1.029,.119,.047)
        m.box(blue,0,.278,s*.386,1.054,.043,.049)
        m.box(blue,0,.792,s*.387,1.095,.05,.054,.008)
        m.box(blue,s*.52,.792,0,.053,.05,.735)
        m.box(sky,s*.514,.573,0,.036,.031,.736)
        m.box(sky,0,.573,s*.379,1.015,.032,.041)
        for k in sides:
            # The base sockets are narrower than the ledges so the clamp
            # slides in below the yellow lip without cutting the upright.
            m.box(iron,s*.472,.181,k*.345,.079,.088,.089)
            m.box(steel,s*.498,.526,k*.366,.05,.511,.052)
            m.box(blue,s*.499,.337,k*.367,.072,.127,.066)
            m.box(amber,s*.501,.726,k*.368,.074,.094,.075)
            m.cyl(chrome,s*.496,.73,k*.406,.017,.017,'z',8)
            m.box(steel,s*.506,.818,k*.375,.083,.019,.074)
            m.cyl(iron,s*.506,.829,k*.375,.022,.005,'y',8)
            m.box(steel,s*.416,.575,k*.399,.061,.068,.016)
            m.cyl(chrome,s*.416,.575,k*.416,.013,.021,'z',8)
        # See-through welded mesh makes the empty interior identifiable in
        # both the cargo close-up and the high three-quarter dock view.
        for i in range(11):
            m.box(slate,-.435+i*.087,.532,s*.377,.012,.468,.01)
        for i in range(7):
            m.box(slate,s*.495,.532,-.286+i*.095,.011,.468,.012)
        for h in (.374,.461,.663):
            m.box(steel,0,h,s*.373,.956,.011,.009)
            m.box(steel,s*.496,h,0,.009,.011,.709)
        for x in (-.321,.321):
            m.box(iron,x,.643,s*.395,.087,.193,.026,.008)
            m.box(orange,x,.651,s*.419,.049,.109,.024)
        m.box(white,0,.381,s*.399,.238,.085,.014)
        for j in range(13):
            m.box(carbon,-.094+.015*j,.385,s*.409,.003*(1+j%3),.049,.006)
    m.finish()
    lettering('RT-03','RT-03',(0,.565,.415),.346,.098,paint,navy)
    # A second identifier is readable through the open top from the dock camera.
    lettering('RETURN','RT-03',(0,.179,.03),.554,.12,paint)
    nodes['ID RETURN'].rotation_euler.x = -pi/2


def _rail():
    # Low profile steel rails and rail clamps. The wheel tread runs at y=.075.
    m = Part('ReturnBay')
    for i in range(11):
        x = 5.39+.557*i
        m.box(slate,x,.017,LANE,.116,.034,1.11)
        for side in sides:
            m.box(iron,x,.038,LANE+side*.44,.172,.017,.203)
            m.cyl(steel,x,.047,LANE+side*.513,.019,.021,'y',6)
    for side in sides:
        z = LANE+side*.417
        m.box(iron,8.175,.052,z,5.76,.031,.096)
        m.box(chrome,8.175,.067,z,5.76,.016,.063)
        for x,sign in ((5.307,1),(11.044,-1)):
            m.box(iron,x,.118,z,.153,.236,.218)
            m.box(amber,x,.266,z,.162,.091,.218,.009)
            m.cyl(rubber,x+sign*.094,.213,z,.067,.05,'x',12)
        m.box(amber,8.176,.014,LANE+side*.953,6.135,.009,.055)
        for j in range(17):
            m.box(slate,5.462+j*.339,.012,LANE+side*.833,.193,.007,.079)
        # Low barriers leave the deck and the identifier clear from the aisle.
        for x in (5.19,7.96,11.17):
            zz = LANE+side*1.118
            m.box(iron,x,.04,zz,.169,.08,.151)
            m.cyl(amber,x,.352,zz,.043,.627,'y',10)
            m.cyl(carbon,x,.491,zz,.047,.084,'y',10)
            m.cyl(iron,x,.673,zz,.046,.029,'y',10)
        for h in (.273,.625):
            m.cyl(amber,8.18,h,LANE+side*1.118,.026,6.,'x',10)
    # A waist-height pod is set back from the left stop, out of the carriage
    # envelope and outside the AGVs' charging and manoeuvring envelope.
    m.box(iron,5.03,.055,LANE,.346,.11,.536)
    m.box(navy,5.03,.514,LANE,.236,.834,.371)
    m.box(white,5.03,1.003,LANE,.361,.477,.457,.043)
    m.box(glass,5.03,1.053,LANE+.234,.287,.192,.025,.017)
    m.box(ice,5,1.098,LANE+.249,.164,.017,.006)
    for j in range(3):
        m.box(sky,4.989,1.068-.028*j,LANE+.249,.121+.025*j,.013,.007)
    m.cyl(amber,5.107,.886,LANE+.239,.051,.029,'z',12)
    m.cyl(red,5.107,.886,LANE+.269,.036,.036,'z',12)
    m.cyl(green,4.958,.886,LANE+.239,.026,.029,'z',12)
    m.box(iron,5.03,1.28,LANE,.172,.083,.158)
    m.cyl(steel,5.03,1.394,LANE,.024,.186,'y',10)
    m.cyl(green,5.03,1.534,LANE,.058,.143,'y',12)
    m.cyl(iron,5.03,1.619,LANE,.063,.028,'y',12)
    m.finish()


def _cart():
    m = Part('ReturnShuttle')
    m.box(iron,0,.272,0,1.267,.18,.697,.022)
    m.box(blue,0,.393,0,1.536,.097,1.127,.018)
    m.box(steel,0,.451,0,1.444,.021,1.018)
    for z in (-.309,0,.309):
        m.box(rubber,0,.476,z,1.134,.028,.145)
    for s in sides:
        m.box(navy,0,.283,s*.55,1.261,.123,.05)
        m.box(iron,0,.295,s*.579,.69,.171,.042,.014)
        m.box(ice,0,.386,s*.574,.593,.018,.021)
        m.box(amber,s*.708,.447,0,.101,.072,1.007)
        for d in sides:
            # Raised stops guide the pallet while clearing the lifting shoes.
            m.box(amber,s*.592,.511,d*.448,.117,.106,.093,.009)
            m.box(iron,s*.482,.312,d*.571,.286,.065,.026)
            m.box(green,s*.48,.311,d*.588,.167,.022,.011)
    m.finish()
    lettering('RC-03','ReturnShuttle',(0,.301,.603),.433,.098,paint)
    for suffix in ('L','R'):
        if suffix == 'R':
            instance('ReturnAxleL','ReturnAxleR',(0,0,0),'ReturnShuttle')
            continue
        wheel = Part('ReturnAxleL','ReturnShuttle')
        wheel.cyl(iron,0,0,0,.041,.86,'z',10)
        for side in sides:
            wheel.cyl(steel,0,0,side*.371,.124,.017,'z',18)
            wheel.cyl(rubber,0,0,side*.417,.119,.078,'z',20)
            wheel.cyl(chrome,0,0,side*.472,.089,.034,'z',16)
            wheel.cyl(iron,0,0,side*.492,.047,.017,'z',10)
            for j in range(5):
                a = j*2*pi/5
                wheel.cyl(steel,.067*cos(a),.067*sin(a),side*.494,.01,.012,'z',6)
        wheel.finish()


def returns():
    # Offset the fixed frame to clear the existing pedestrian handrail end.
    # The bridge, trolley and hook all have independent world-space roots.
    gantry(3,LANE)
    nodes['Track3'].location.x = 1.12
    lettering('03   /   RETURNS','Track3',(10.066,6.125,LANE+2.61),2.04,.244,paint,navy)
    for side, suffix in ((-1,'L'),(1,'R')):
        m = Part('ReturnJaw'+suffix,'Grip3')
        m.box(steel,0,0,0,.058,.082,.558)
        m.box(iron,0,-.022,0,.059,.022,.543)
        for z in (-.212,.212):
            m.cyl(chrome,.041*side,0,z,.018,.066,'x',10)
        m.finish()
    _rail()
    _cart()
    _cage()
