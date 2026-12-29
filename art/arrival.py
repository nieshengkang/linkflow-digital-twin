"""Build only the receiving station. Run with Blender 4.5 in background mode."""
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from facility import *
from machines import carton, lorry
from preview import light


def _vehicle():
    lorry(open_top=True)
    nodes['Lorry'].location = (0, 0, 0)
    for name in ['Bridge', 'Sill'] + ['Shutter'+str(i) for i in range(4)]:
        bpy.data.objects.remove(nodes.pop(name), do_unlink=True)
    for name in ['Chassis', 'Cab', 'Trailer', 'Curtain']:
        nodes[name].scale = (1.258, 1.347, 1)
    for i in range(4):
        wheel = nodes['Wheel'+str(i)]
        wheel.scale = (1, 1.347, 1)
        wheel.location.x *= 1.258
    # The nearside panel and roof are cut away. The far wall has an insulated
    # lining. Three independently driven strips sit over the original rollers.
    m = Part('CargoBed','Lorry')
    m.box(board,4.04,2.456,-1.44,7.987,2.17,.048)
    m.box(steel,4.038,2.419,-1.389,7.988,.128,.055)
    m.box(white,4.038,3.267,-1.401,7.988,.267,.034)
    for i in range(22):
        m.box(steel,.28+i*.361,2.518,-1.408,.039,1.973,.017)
    m.box(carbon,4.041,1.362,0,8.082,.046,2.841)
    for row in (-1,0,1):
        for s in sides:
            z = row*.918+.282*s
            m.box(rubber,4.02,1.395,z,8.032,.03,.207)
            for i in range(33):
                m.box(iron,.101+i*.242,1.407,z,.029,.006,.205)
        for i in range(6):
            x = .79+i*1.304
            for s in sides:
                m.box(amber,x+.586*s,1.392,row*.918,.028,.011,.322)
    for s in sides:
        m.box(iron,4.035,1.363,s*1.511,8.042,.065,.13)
        for k in range(6):
            m.box(amber,.79+k*1.304,1.393,s*1.511,.523,.031,.119)
    m.finish()
    reefer = Part('ArrivalCooler','Lorry')
    reefer.box(white,8.298,3.454,0,.564,.608,2.439,.078)
    reefer.box(iron,8.588,3.468,0,.03,.351,1.971)
    for i in range(6):
        reefer.box(steel,8.614,3.324+i*.056,0,.043,.033,1.962)
    reefer.finish()
    # The receiving deck is 780 mm short of the door. The leveller slides
    # below the cassette and cannot extend until the shutter has cleared.
    b = Part('DockBridge',location=(-.781,1.41,0))
    b.box(iron,.39,-.071,0,.78,.122,2.924)
    for row in (-1,0,1):
        for i in range(6):
            b.cyl(chrome,.065+i*.13,-.061,row*.918,.061,.878,'z',12)
    for s in sides:
        b.box(amber,.39,-.028,s*1.456,.78,.055,.086)
        for i in range(4):
            b.box(iron,.098+i*.196,-.022,s*1.456,.086,.047,.089)
    b.finish()


def _accumulator():
    # Six accumulation zones per row. The final pallet clears the optical
    # read head even on a full six-column load.
    m = Part('Receiver')
    for i in range(7):
        x = -9.12+i*1.353
        m.box(navy,x,.702,0,.153,.103,3.161)
        for s in sides:
            z = s*1.493
            m.box(blue,x,.943,z,.128,.662,.136)
            m.box(iron,x,.621,z,.264,.047,.263)
            m.box(steel,x,1.193,z,.265,.123,.172)
            m.cyl(chrome,x,1.198,z+s*.104,.04,.052,'z',8)
    m.box(carbon,-5.013,1.274,0,8.472,.094,2.965)
    for s in sides:
        z = 1.493*s
        m.box(blue,-5.03,1.293,z,8.496,.234,.137)
        m.box(steel,-5.03,1.401,z,8.485,.056,.141)
        m.box(navy,-5.012,1.177,z,8.535,.048,.133)
        m.box(steel,-5.037,1.501,z,8.457,.058,.075)
        for i in range(14):
            x = -9.072+i*.626
            m.box(iron,x,1.433,z,.039,.176,.097)
            m.cyl(chrome,x,1.305,z+s*.073,.025,.024,'z',8)
    m.box(iron,-9.284,1.429,0,.087,.266,3.14)
    m.box(amber,-9.28,1.57,0,.109,.035,3.182)
    for z in (-.459,.459):
        m.box(steel,-5.019,1.369,z,8.461,.071,.037)
    for row in (-1,0,1):
        z = .918*row
        for i in range(64):
            if i == 60:
                continue
            x = -9.191+i*.132
            m.cyl(chrome,x,1.348,z,.062,.866,'z',12)
            if i%10 == 0:
                m.cyl(iron,x,1.345,z,.062,.878,'z',12)
        roller = Part('Drive'+str(row+1),location=(-1.271,1.348,z))
        roller.cyl(iron,0,0,0,.062,.883,'z',16)
        for s in sides:
            roller.cyl(orange,0,0,s*.358,.0625,.078,'z',16)
            roller.box(steel,0,.059,s*.357,.014,.007,.077)
        roller.finish()
    for i in range(6):
        x = -8.55+i*1.34
        m.box(iron,x,1.289,1.572,.483,.16,.058)
        m.box(white,x,1.291,1.605,.332,.096,.019)
        m.cyl(steel,x,.947,-1.559,.164,.473,'x',12)
        for s in sides:
            m.cyl(iron,x+.249*s,.947,-1.559,.171,.067,'x',12)
    m.finish()

    reader = Part('ReadPortal',location=(-1.22,0,0))
    for s in sides:
        z = s*1.781
        reader.box(iron,0,.662,z,.543,.104,.361)
        reader.box(blue,0,1.729,z,.281,2.117,.194,.027)
        reader.box(navy,0,1.046,z,.321,.695,.263)
        reader.box(steel,0,1.971,z,.131,1.194,.216)
        reader.box(ice,0,1.972,z+s*.112,.046,.814,.024)
        reader.box(white,0,2.668,z,.457,.268,.28,.036)
    reader.box(white,0,2.774,0,.502,.274,3.843,.066)
    reader.box(blue,0,2.927,0,.411,.048,3.744)
    for z in (-.918,0,.918):
        reader.box(iron,0,2.552,z,.337,.176,.611,.035)
        reader.box(carbon,0,2.451,z,.229,.04,.39)
        reader.box(red,0,2.426,z,.057,.012,.354)
    reader.cyl(iron,0,3,1.54,.137,.116)
    reader.cyl(green,0,3.162,1.54,.124,.215)
    reader.cyl(steel,0,3.282,1.54,.129,.04)
    reader.finish()
    lettering('RF-01','ReadPortal',(0,2.767,1.928),.358,.093,navy)


def _apron():
    p = Part('DockSlab')
    p.box(floor,0,-.126,0,62,.245,49)
    p.box(road,11.44,-.011,0,23.52,.039,5.56)
    p.box(board,-11.463,.295,0,21.774,.604,31.92)
    p.box(steel,-.542,.519,0,.088,.155,31.92)
    for z in (-2.492,2.492):
        p.box(amber,11.431,.015,z,23.514,.008,.102)
        for i in range(19):
            p.box(stripe,.354+i*1.233,.016,z*.873,.659,.008,.067)
    for x in range(-19,0,3):
        p.box(mortar,x,.596,0,.018,.009,29.7)
    for z in range(-12,14,3):
        p.box(mortar,-10.79,.598,z,20.25,.008,.016)
    for x in range(2,20,3):
        for s in sides:
            p.box(mortar,x,0,s*7.1,.017,.004,8.64)
    for z in (-4.15,4.15):
        for i in range(34):
            p.box(amber,-.694,.608,z+(i-17)*.232,.368,.009,.232)
            p.box(iron,-.694,.616,z+(i-17)*.232,.366,.012,.11)
    for z in (-2.179,2.179):
        p.box(amber,-5.631,.611,z,8.911,.016,.069)
        for i in range(7):
            p.box(stripe,-9.22+i*1.34,.611,z*.893,.047,.019,.468)
        for x in (-10.12,-9.19,-4.67,-2.541):
            p.cyl(iron,x,.649,z,.146,.084,count=10)
            p.cyl(amber,x,1.013,z,.075,.72,count=10)
            for h in (.939,1.217):
                p.cyl(iron,x,h,z,.078,.127,count=10)
    for s in sides:
        p.box(iron,-.371,.766,s*2.097,.47,1.531,.467,.068)
        p.box(amber,-.379,1.49,s*2.097,.481,.135,.469,.031)
        p.box(amber,-.379,.932,s*2.097,.481,.145,.469)
        p.box(iron,.04,.355,s*1.379,.144,.71,.431,.023)
    # Walkway, pedestrian rails and numbered accumulation footprints.
    p.box(safety,-8.21,.612,3.45,12.87,.014,1.24)
    for z in (2.851,4.049):
        p.box(stripe,-8.21,.622,z,12.87,.008,.058)
    for x in (-12.94,-8.58,-4.22):
        for s in sides:
            p.strut(stripe,(x,.62,3.45),(x-.418,.62,3.45+.353*s),.01,.127)
    for i in range(6):
        code = 'R0'+str(i+1)
        x = -8.55+i*1.34
        p.box(slate,x,.617,2.497,.936,.015,.389)
        lettering(code,None,(x,.637,2.497),.638,.224,paint)
        nodes['ID '+code].rotation_euler.x = -pi/2
    for i in range(8):
        x = -14.93+1.929*i
        p.cyl(amber,x,1.138,4.553,.055,1.078,count=10)
        p.box(iron,x,.639,4.553,.207,.078,.221)
    for h in (1.133,1.669):
        p.cyl(amber,-8.178,h,4.553,.041,13.502,'x',10)
    p.finish()


def _hall():
    m = Part('ReceivingHall')
    for j in range(13):
        x = -20+j*3.38
        m.box(wall,x,4.76,-7.21,3.367,9.53,.233)
        m.box(slate,x,.686,-7.01,3.357,1.37,.176)
        m.box(iron,x,5.872,-7.032,3.34,2.389,.14)
        m.box(glazing,x,5.872,-6.961,3.212,2.245,.063)
        m.box(white,x,5.912,-6.914,3.267,.068,.083)
        for dx in (-.795,.795):
            m.box(steel,x+dx,5.86,-6.914,.078,2.281,.092)
        if j%2==0:
            m.box(steel,x-1.681,4.775,-6.953,.214,9.55,.431)
            m.box(amber,x-1.681,.967,-6.942,.325,1.938,.478)
            m.strut(steel,(x-1.68,7.3,-6.71),(x-1.68,8.81,-4.581),.126,.14)
        for dx in (-.912,-.303,.303,.912):
            m.box(board,x+dx,2.922,-7.073,.015,3.112,.054)
    for h,k in ((4.305,red),(4.537,steel),(7.21,steel)):
        m.cyl(k,.67,h,-6.736,.064,43.31,'x',10)
        for j in range(14):
            m.cyl(iron,-20.761+j*3.303,h,-6.736,.083,.14,'x',10)
    for x in (-11.854, 9.428,14.04):
        m.box(iron,x,2.109,-6.87,4.012,4.227,.292)
        m.box(blue,x,4.072,-6.691,4.139,.367,.332)
        m.box(lamp,x,3.849,-6.671,3.746,.029,.088)
        for i in range(18):
            m.box(steel,x,.207+i*.203,-6.665,3.664,.195,.122)
        for s in sides:
            m.box(iron,x+.89*s,2.203,-6.588,1.028,.586,.105,.047)
            m.box(glass,x+.89*s,2.203,-6.531,.926,.494,.037,.035)
            m.box(amber,x+1.967*s,.941,-6.361,.184,1.891,.225)
    for x in (-9.47,6.621):
        m.box(red,x,1.583,-6.837,.813,1.158,.307)
        m.box(white,x,1.59,-6.67,.459,.482,.052)
        m.box(red,x,1.59,-6.631,.354,.119,.036)
        m.box(red,x,1.59,-6.631,.119,.354,.036)
    # Recessed destination sign. The browser fits the actual Chinese station
    # name on this face. The physical frame and lighting stay in the GLB.
    m.box(iron,-3.795,3.034,-6.834,8.06,1.312,.432)
    m.box(navy,-3.795,3.034,-6.593,7.94,1.192,.096)
    m.box(sky,-3.795,2.414,-6.573,8.039,.059,.145)
    for s in sides:
        m.box(ice,-3.795+s*3.88,3.038,-6.526,.067,.964,.023)
    m.box(white,2.884,2.355,-6.864,4.24,3.548,.33)
    m.box(slate,2.884,2.363,-6.681,3.928,3.264,.15)
    m.box(window_glass,2.884,2.623,-6.564,3.662,1.791,.096)
    for x in (1.942,2.884,3.826):
        m.box(steel,x,2.614,-6.483,.054,1.782,.084)
    m.box(white,2.884,1.687,-6.402,3.972,.095,.526)
    m.box(blue,2.884,3.857,-6.555,4.269,.544,.409)
    m.finish()
    lettering('LINKFLOW   /   INBOUND','ReceivingHall',(2.884,3.871,-6.339),3.642,.263,paint)
    lettering('DOCK    02','ReceivingHall',(9.428,4.07,-6.513),1.623,.233,paint)
    lettering('DOCK    03','ReceivingHall',(14.04,4.07,-6.513),1.623,.233,paint)
    rack = Part('StockRack')
    for i in range(4):
        x = -14.771+i*2.145
        for z in (-5.422,-3.723):
            rack.box(blue,x,2.457,z,.114,3.813,.098)
            rack.box(amber,x,.965,z,.162,.752,.164)
        if i == 3:
            continue
        for h in (.824,2.463):
            for z in (-5.422,-3.723):
                rack.box(orange,x+1.072,h-.108,z,2.127,.214,.119)
                rack.box(white,x+1.072,h-.102,z+.064,.442,.124,.019)
            rack.box(steel,x+1.072,h-.042,-4.573,2.041,.08,1.661)
            if i!=1 or h<1:
                pallet(rack,x+1.072,h,-4.573,i==2)
    rack.finish()
    # Separate HMI cabinet, push buttons, plant isolator and amber beacon.
    cabinet = Part('LevelControl',location=(-2.384,.602,-3.58))
    cabinet.box(iron,0,.081,0,1.267,.162,.695)
    cabinet.box(white,0,.911,0,1.211,1.561,.645,.038)
    cabinet.box(iron,-.095,1.238,.343,.792,.495,.06)
    cabinet.box(glass,-.095,1.238,.382,.742,.438,.028)
    for i in range(5):
        cabinet.box(green if i%2 else ice,-.274+i*.092,1.259,.401,.061,.122+i*.032,.018)
    for i in range(4):
        cabinet.cyl(iron,-.38+.173*i,.789,.357,.062,.065,'z',12)
        cabinet.cyl(red if i==3 else green,-.38+.173*i,.789,.396,.041,.037,'z',12)
    cabinet.cyl(amber,.377,.831,.358,.128,.058,'z')
    cabinet.cyl(red,.377,.831,.407,.071,.095,'z')
    cabinet.cyl(iron,.398,1.852,0,.055,.324)
    cabinet.cyl(orange,.398,2.049,0,.083,.183)
    cabinet.finish()


def _templates():
    carton()
    nodes['Parcel'].scale = (.755,.775,.734)
    p = Part('Wrapped')
    # The wooden foot in hall.tray starts 5.5 mm above its origin.
    pallet(p,0,-.0055,0,True)
    p.finish().scale = (.625,.59,.583)
    p = Part('Returnable')
    p.box(paper,0,.015,0,1.12,.03,.84)
    for s in sides:
        p.box(paper,s*.547,.234,0,.027,.468,.84)
        p.box(paper,0,.234,s*.41,1.12,.468,.027)
        # Fold the top flaps inboard before sending the returnable down the
        # common roller lane. Outward flaps overhang the next load position.
        p.strut(paper,(0,.46,s*.41),(0,.693,s*.322),1.114,.025)
    p.finish()
    make_node('TemplateLibrary',None,(0,-3,0))
    for name in ('Parcel','Wrapped','Returnable'):
        nodes[name].parent = nodes['TemplateLibrary']
        nodes[name].location = (0,0,0)


def _animation():
    # Bake the first dispatched vehicle from exactly the same sparse manifest
    # and motion function used in the browser. Playback stays offline.
    program = """
import { TRUCK_UNITS } from './src/data/mockData.ts';
import { arrivalManifest, arrivalFrame } from './src/transit/arrivalMotion.ts';
const items = arrivalManifest(TRUCK_UNITS[0]);
const ticks = 200;
const states = Array.from({length:(items.length + 2)*ticks+1}, (_,i)=>arrivalFrame(items,i/ticks-1));
process.stdout.write(JSON.stringify({items,states,ticks}));
"""
    plan = json.loads(subprocess.check_output(['node','--experimental-strip-types',
                       '--input-type=module','-e',program],cwd=ROOT))
    items,states,ticks = plan['items'], plan['states'],plan['ticks']
    scene.frame_start,scene.frame_end = 1,len(states)
    scene.render.fps = 25
    scene.timeline_markers.new('开门搭板',frame=1)
    make_node('ArrivalFreight',None,(0,0,0))
    for i,item in enumerate(items):
        obj = instance(item['mesh'],item['id'].upper(),(item['start'],1.41,item['z']),'ArrivalFreight')
        obj.scale = nodes[item['mesh']].scale
        scene.timeline_markers.new(item['label']+'  '+obj.name,frame=1+(i+1)*ticks)
    scene.timeline_markers.new('收板关门',frame=1+(len(items)+1)*ticks)

    def track(name, channel, axis, values):
        ob = nodes[name]
        for i,v in enumerate(values):
            if 0<i<len(values)-1 and v==values[i-1]==values[i+1]:
                continue
            getattr(ob,channel)[axis] = v
            ob.keyframe_insert(channel,index=axis,frame=i+1)
        for fcurve in ob.animation_data.action.fcurves:
            for point in fcurve.keyframe_points:
                point.interpolation = 'LINEAR'

    for i,item in enumerate(items):
        track(item['id'].upper(),'location',0,[s['positions'][i] for s in states])
    for row in range(3):
        track('Drive'+str(row),'rotation_euler',1,[-s['turns'][row] for s in states])
    track('Curtain','scale',2,[s['curtain'] for s in states])
    track('DockBridge','scale',0,[s['bridge'] for s in states])
    scene.frame_set(1)
    return ticks


def _studio():
    scene.world = bpy.data.worlds.new('Daylight')
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes.get('Background')
    bg.inputs['Color'].default_value = (.739,.855,.994,1.)
    bg.inputs['Strength'].default_value = .81
    sun = bpy.data.lights.new('Sun','SUN')
    sun.energy,sun.angle = 1.81,.169
    make_node('Sun',None,(0,9,0),sun).rotation_euler = (-.485,-.48,-.13)
    for i,x in enumerate((-8,-2,4,9)):
        light('Softbox '+str(i),(x,8,-3),731,6.,(.928,.973,1.))
    scene.camera = make_node('ReceivingView',None,(10.963,15.341,26.228),bpy.data.cameras.new('ReceivingView'))
    scene.camera.rotation_euler = (Vector(coord((1.,1.62,0)))-scene.camera.location).to_track_quat('-Z','Y').to_euler()
    scene.camera.data.lens = 44
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.render.resolution_x,scene.render.resolution_y = 1536,900
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.view_settings.exposure = -.56


window_glass = mat('Dispatch window','2b5279',.17,.38)
_vehicle()
_accumulator()
_apron()
_hall()
_templates()
ticks = _animation()
bpy.ops.export_scene.gltf(filepath=str(OUT/'arrival.glb'),export_format='GLB',
                          export_image_format='JPEG',export_jpeg_quality=90,
                          export_animations=False,export_apply=True,export_yup=True,
                          export_cameras=False,export_lights=False)
nodes['ArrivalCooler'].hide_render = True
nodes['ArrivalCooler'].hide_set(True)
nodes['TemplateLibrary'].hide_set(True)
lettering('SHANGHAI    /    JIADING','ReceivingHall',(-3.795,3.048,-6.528),6.273,.548,paint)
lettering('TRK-01','Lorry',(8.893,1.59,1.554),.721,.127,navy)
_studio()
for image in bpy.data.images:
    if image.source=='FILE' and image.users and image.filepath:
        original = Path(image.filepath).resolve()
        image.pack()
        image.filepath_raw = '//../'+original.relative_to(ROOT).as_posix()
        for entry in image.packed_files:
            entry.filepath = image.filepath_raw
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        area.spaces.active.region_3d.view_perspective = 'CAMERA'
        area.spaces.active.overlay.show_overlays = False
        area.spaces.active.shading.color_type = 'TEXTURE'
scene.frame_set(1+round(ticks*4.37))
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'art'/'Linkflow-Arrival.blend'),compress=True,relative_remap=False)
print('ARRIVAL',scene.frame_end,'frames',len(nodes),'nodes',(OUT/'arrival.glb').stat().st_size,'bytes')
