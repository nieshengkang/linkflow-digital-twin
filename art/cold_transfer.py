"""CT-01, the C2 release station and the flow-through slot at A-2-01."""
from facility import *


def _receiving_slot():
    # The stock rack beam runs through the fork tunnels. Shorten just the
    # six longitudinal strips at A-2-01 on a private copy of the rack mesh.
    # Carry this slot on low crossmembers with three raised bearing strips
    # so the shuttle can put from the rear and AGV-02 pick from the front.
    rack = nodes['AisleA_Frame']
    mesh = rack.data.copy()
    rack.data = mesh
    changed = 0
    for edge in mesh.edges:
        a,b = (mesh.vertices[i].co for i in edge.vertices)
        if a.x>b.x:
            a,b = b,a
        if abs(a.x+3.24)<.001 and abs(b.x-5.4)<.001 and 1.70<a.z<1.88:
            a.x = -1.08
            changed += 1
    assert changed==24, 'Check the C2 handover beam against the rack model'
    mesh.update()
    table = Part('ColdThroughSlot', rack.name, (-2.16,1.88,0))
    for s in sides:
        table.box(blue,0,-.298,s*.817,2.16,.104,.122)
        table.box(sky,0,-.263,s*.817,2.156,.023,.138)
        for x in (-.80,0,.80):
            table.box(navy,x,-.171,s*.805,.16,.187,.124)
            table.box(steel,x,-.07,s*.805,.159,.04,.124)
        table.box(orange,0,-.087,s*.809,.239,.107,.137)
    for x in (-.537,0,.537):
        table.box(steel,x,-.138,0,.111,.222,1.707)
        table.box(rubber,x,-.0118775,0,.113,.030245,1.506)
    table.finish()


def _logger():
    # One radio logger stays on the physical WP-2108 shipment, including
    # the yard animation. Leave both hoist shoes clear at the sides.
    m = Part('ColdLogger','WP-2108',(.266,.471,.374))
    m.box(navy,0,0,.011,.304,.23,.024,.011)
    m.box(white,0,0,.035,.268,.194,.034,.009)
    m.box(glass,-.031,.019,.055,.146,.093,.009)
    m.box(ice,-.048,.031,.062,.08,.014,.006)
    m.box(ice,-.032,.005,.062,.112,.011,.006)
    m.cyl(green,.085,.02,.057,.026,.017,'z',10)
    for j in range(4):
        m.box(slate,-.056+j*.033,-.058,.054,.018,.018,.008)
    m.finish()


def _probe():
    # Two-way reader carriage mounted between the posts. The opening is
    # wide enough for both the skid and the chassis at travel height.
    m = Part('ColdProbe','ColdInterior',(19.47,0,-14.675))
    for s in sides:
        x = s*.93
        m.box(iron,x,.079,0,.29,.09,.49)
        m.box(blue,x,1.164,0,.151,2.192,.23)
        m.box(white,x,1.463,.116,.136,1.338,.033)
        m.box(amber,x,.382,0,.198,.559,.283)
        m.box(iron,x,.403,0,.203,.106,.289)
        m.box(slate,x,2.184,0,.222,.166,1.277)
        m.box(steel,x-s*.101,2.155,0,.065,.074,1.243)
        m.box(iron,x,1.328,.131,.262,.513,.147,.014)
        m.box(glass,x,1.386,.209,.213,.264,.019)
        for j in range(4):
            m.box(ice,x-.023+j*.007,1.466-.044*j,.221,.103+.015*j,.013,.008)
        m.box(white,x,1.161,.213,.175,.041,.011)
        for dz in (-.546,.546):
            m.strut(slate,(x,1.782,0),(x,2.155,dz),.063,.052)
        m.box(iron,0,2.212,s*.57,1.787,.089,.105)
    m.box(navy,0,2.343,-.54,1.519,.239,.09)
    m.box(iron,.93,2.402,0,.074,.384,.076)
    for y in (2.318,2.46,2.594):
        m.cyl(slate,.93,y,0,.085,.025,'y',12)
    m.finish()
    lettering('C2   /   QC',m.name,(0,2.344,-.49),.877,.127,paint)
    for key, name in ((amber,'ColdAmber'), (green,'ColdReady')):
        bulb = Part(name,m.name)
        bulb.cyl(key,0,0,0,.071,.116,'y',12)
        bulb.finish()
    beam = Part('ColdReader',m.name)
    beam.box(steel,0,0,0,1.788,.074,.082)
    beam.box(white,0,-.056,0,.862,.158,.156,.019)
    beam.box(iron,0,-.151,0,.776,.059,.12)
    beam.box(ice,0,-.186,0,.72,.02,.027)
    beam.cyl(glass,.279,-.04,.085,.045,.046,'z',10)
    beam.finish()
    scan = Part('ColdScan', beam.name)
    scan.box(ice,0,0,0,.97,.005,.017)
    scan.finish()


def _carrier():
    m = Part('ColdCarrier')
    m.box(iron,0,.258,0,1.39,.048,.735,.019)
    m.box(blue,0,.303,0,1.456,.134,.77,.037)
    m.box(sky,0,.337,0,1.462,.041,.784,.018)
    m.box(slate,0,.373,0,1.315,.049,.73)
    m.box(carbon,0,.146,0,.531,.191,.67,.021)
    for side in sides:
        m.box(iron,0,.399,side*.252,1.172,.036,.14)
        m.box(navy,0,.409,side*.312,1.132,.048,.028)
        m.box(white,0,.29,side*.386,.681,.144,.028,.013)
        m.box(ice,0,.197,side*.366,.543,.019,.024)
        m.box(carbon,side*.724,.253,0,.052,.178,.398,.018)
        m.box(lamp,side*.751,.27,0,.011,.04,.213)
        for s in sides:
            m.box(amber,side*.56,.293,s*.387,.151,.052,.018)
            m.cyl(iron,side*.625,.409,s*.238,.075,.087,'y',12)
            m.cyl(ice,side*.625,.46,s*.238,.068,.028,'y',12)
            m.cyl(steel,side*.625,.482,s*.238,.078,.022,'y',12)
    m.finish()
    lettering('CT-01',m.name,(0,.295,.404),.448,.092,navy)
    for j in range(4):
        name = 'ColdBogie'+str(j)
        if j:
            instance('ColdBogie0',name,(0,0,0),m.name)
            instance('ColdTyre0','ColdTyre'+str(j),(0,0,0),name)
            continue
        bogie = Part(name,m.name)
        bogie.box(iron,0,.126,0,.138,.045,.171)
        tyre = Part('ColdTyre0',name)
        tyre.cyl(rubber,0,0,0,.112,.103,'z',22)
        tyre.cyl(steel,0,0,0,.081,.113,'z',18)
        tyre.cyl(navy,0,0,0,.039,.127,'z',12)
        for s in sides:
            bogie.box(iron,0,.053,s*.074,.052,.141,.027)
            bogie.cyl(chrome,0,0,s*.082,.027,.024,'z',10)
            for j in range(5):
                a = j*2*pi/5
                tyre.cyl(iron,.056*cos(a),.056*sin(a),s*.056,.009,.009,'z',6)
        bogie.finish()
        tyre.finish()


def _lift():
    # Three equal scissor stages share the same physical link lengths.
    for suffix, z in (('L',.212),('R',.291)):
        arm = Part('ColdLink1'+suffix,'ColdCarrier')
        for side in sides:
            arm.box(orange,0,0,side*z,.798,.047,.047)
            for x in (-.399,0,.399):
                arm.cyl(steel,x,0,side*z,.025,.082,'z',10)
                arm.cyl(navy,x,0,side*z,.014,.096,'z',8)
        arm.finish()
        for k in (2,3):
            instance(arm.name,'ColdLink'+str(k)+suffix,(0,0,0),'ColdCarrier')
    platform = Part('ColdPlatform','ColdCarrier')
    platform.box(iron,0,-.213,0,1.152,.067,.76,.018)
    for side in sides:
        platform.box(steel,0,-.25,side*.253,1.026,.043,.141)
        platform.box(orange,side*.562,-.197,0,.059,.083,.754)
        platform.box(steel,side*.311,-.178,0,.192,.023,.749)
    platform.finish()
    # Each stage travels one quarter of the full stroke relative to its
    # parent stage, keeping the backing rails engaged at maximum reach.
    for k in range(1,5):
        beam = Part('ColdFork'+str(k),platform.name)
        y = (k-4)*.042-.021
        for s in sides:
            x = s*.311
            beam.box(iron if k%2 else chrome,x,y,0,.197-.017*k,.042,.747)
            if k==4:
                beam.box(amber,x,y,-.367,.137,.042,.031)
                beam.box(amber,x,y,.367,.137,.042,.031)
        beam.finish()


def cold_transfer():
    # Call after cold_interior() and shipments(). CT-01 has no room parent
    # because it passes between the cold store and the dispatch racks.
    _receiving_slot()
    _logger()
    _probe()
    _carrier()
    _lift()
