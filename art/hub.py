"""Build the live floor independently of the BX-4028 archive. See README."""
import sys
from pathlib import Path
sys.dont_write_bytecode = True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from machines import carton, robot, lorry, conveyors
from facility import *
from preview import studio, light
from extension import services, refrigerated_store
from envelope import warehouse_envelope
from cold_room import cold_interior
from checkpoint import checkpoint
from quality import quality_center
from cold_transfer import cold_transfer
from yard import yard
from returns import returns
import bmesh
from highbay import high_bay
from packing import packing_area
from staging import staging_area

plan = json.loads(subprocess.check_output([
    'node','--experimental-strip-types',str(ROOT/'art'/'hub_frames.mjs')
], cwd=ROOT))
first = plan['samples'][0]
carton()
robot()
conveyors()
lorry(open_top=True)
racking([])


# Split the archive's shared axle mesh into tyres with local pivots.
# Only the body uses the stretched wheelbase. Wheel rims stay circular.
for suffix, sign in [('L', -1), ('R', 1)]:
    mesh = nodes['Wheel0'].data.copy()
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.y*sign > 0], context='VERTS')
    for v in bm.verts:
        v.co.y = (v.co.y + sign*.967)*1.347
    bm.to_mesh(mesh)
    bm.free()
    make_node('Tyre'+suffix, None, (0,0,0), mesh)

stop_light = mat('Brake lights', 'ff190f', .21, .15, 3.4)


def fleet(n):
    a, b = 'AGV'+str(n), 'Truck'+str(n)
    make_node(a,None,(0,0,0))
    for name in ['Bumper','PearlFascia','Jack','Deck','Caster0','Caster1']:
        key = name[:-1]+str(n)+'_'+name[-1] if name.startswith('Caster') else name+str(n)
        instance(name,key,(0,0,0),a)
    fork = Part('Fork'+str(n),a)
    inner = Part('Stage'+str(n),a)
    for s in sides:
        fork.box(chrome,.371*s,-.038,0,.157,.076,1.417,.014)
        inner.box(iron,.371*s,-.121,0,.229,.101,2.113,.011)
    fork.finish()
    inner.finish()
    lettering('AGV-0'+str(n),a,(0,.317,.867),.363,.076)
    make_node(b,None,(0,0,0))
    for k in range(4):
        for side in ('L','R'):
            instance('Tyre'+side,'Wheel'+str(n)+'_'+str(k)+side,(0,0,0),b)
    for key, color, span in [('Stop',stop_light,1.24), ('Back',lamp,.848)]:
        lights=Part(key+str(n),b)
        for sign in sides:
            lights.box(color,0,0,span*sign,.041,.128,.307,.009)
        lights.finish()
    parent = b
    b = 'Body'+str(n)
    make_node(b,parent,(0,0,0)).scale=(1.258,1.347,1)
    for name in ['Chassis','Cab','Trailer','Curtain']:
        src=nodes[name]
        instance(name,name+str(n),(0,0,0),b).location=src.location
    id_code = ('A 83921','A 61047','B 45209')[n-1]
    lettering(id_code,b,(9.104,.755,0),.437,.099,navy)
    nodes['ID '+id_code].rotation_euler.z = pi/2
    lettering('DC  /  0'+str(n),b,(-.097,2.606,0),1.21,.257,paint)
    nodes['ID DC  /  0'+str(n)].rotation_euler.z = -pi/2
    pads = Part('SlotPads'+str(n), b)
    for row in (-1,0,1):
        for col in range(6):
            for dx in (-.36,.36):
                pads.box(rubber,(.79+1.304*col+dx)/1.258,1.377,row*.918/1.347,.119,.066,.586)
    pads.finish()
    cover = Part('Canvas'+str(n),b)
    skin = white if n == 2 else blue
    cover.box(skin,-3.24,0,0,6.48,.107,2.377,.02)
    for j in range(29):
        cover.box(steel if n==2 else sky,-.114-j*.223,.052,0,.042,.029,2.29)
    cover.finish()
    # Hinged side wall remains an independent object for the browser cutaway.
    side = Part('Side'+str(n),b)
    side.box(blue, 3.237,3.561,1.151,6.471,.123,.112)
    side.box(skin,3.24,2.472,1.139,6.175,2.134,.064,.016)
    if n == 2:
        # Insulated flat panels and a cab-end refrigeration module on lane 02.
        for k in range(5):
            side.box(steel,1.12+k*1.066,2.47,1.173,.025,2.043,.016)
        for y,c,h in [(1.603,navy,.229),(1.796,sky,.078),(3.366,blue,.125)]:
            side.box(c,3.24,y,1.192,6.172,h,.036)
        cooler=Part('Cooler',b)
        cooler.box(white,6.61,3.449,0,.52,.564,1.774,.087)
        cooler.box(iron,6.871,3.471,0,.021,.317,1.378)
        for j in range(6):
            cooler.box(steel,6.892,3.345+.05*j,0,.045,.019,1.337)
        cooler.finish()
    else:
        for k in range(27):
            side.box(blue,.31+k*.224,2.47,1.183,.092,2.04,.069,.015)
    side.finish()
    if n==2:
        lettering('LINKFLOW    /    COLD','Side2',(3.233,2.51,1.222),3.964,.358,navy)
    else:
        lettering('LINKFLOW','Side'+str(n),(3.233,2.51,1.222),3.216,.415,paint)
    lettering('TRK-0'+str(n),b,(7.074,1.59,1.153),.526,.111)
    # The outside face also needs its own livery when entering from the east.
    other=instance('Side'+str(n),'FarSide'+str(n),(6.48,0,0),b)
    other.rotation_euler.z=pi
    decal='ID '+('LINKFLOW    /    COLD' if n==2 else 'LINKFLOW')
    instance(decal,'FarLogo'+str(n),(3.233,2.51,1.222),other.name)
    if n==3:
        returns()
    else:
        gantry(n,plan['docks'][n-1])


def shipments():
    # Each root has its own identity. The freight meshes are shared instances.
    empty = Part('Returnable')
    empty.box(paper,0,.015,0,1.12,.03,.84)
    for s in sides:
        empty.box(paper,s*.547,.234,0,.027,.468,.84)
        empty.box(paper,0,.234,s*.41,1.12,.468,.027)
        empty.strut(paper,(0,.46,s*.41),(0,.679,s*.526),1.114,.025)
    empty.finish()
    for item in plan['goods']:
        key=item['id'].upper()
        make_node(key,None,item['point'])
        src,scale={'brown-sealed':('Parcel',(.755,.734,.775)),
                   'white-wrapped':('Staged1',(.625,.583,.59)),
                   'brown-empty':('Returnable',(1,1,1))}[item['type']]
        obj=instance(src,'Load_'+key,(0,0,0),key)
        obj.scale=scale
    for i,row in enumerate(plan['racks']):
        name=['AisleA','BayB','AisleC'][i]
        instance('BayB',name+'_Frame',(0,0,0),make_node(name+'_Zone',None,(row['x']-1.08,0,row['z'])).name)
        lettering('ZONE    '+'ABC'[i],name+'_Zone',(1.08,5.587,.911),1.624,.303,paint,navy)
    tray_part=Part('VacantPallet')
    tray(tray_part,8.24,1.88,-8.5)
    tray_part.finish()


def pose(key,value):
    obj=nodes[key]
    obj.location=coord(value['p'])
    if 'scale' in value:
        x,y,z=value['scale']
        obj.scale=(x,z,y)
    if 'roll' in value:
        obj.rotation_euler.y=-value['roll']
    if 'pitch' in value:
        obj.rotation_euler.x=value['pitch']
    if 'yaw' in value:
        obj.rotation_euler.z=value['yaw']


prototypes=list(nodes)
building_shell(plan['docks'])
yard()
checkpoint()
services()
refrigerated_store()
warehouse_envelope()
cold_interior()
high_bay()
intake()
packing_area()
staging_area()
for i in range(1,4):
    fleet(i)
shipments()
quality_center()
cold_transfer()
for key in prototypes+['Returnable']:
    bpy.data.objects.remove(nodes.pop(key),do_unlink=True)
# The browser opens at the outbound wave. Blender includes its cold prelude.
for key, value in plan['samples'][plan['lead']].items():
    pose(key,value)
bpy.ops.export_scene.gltf(filepath=str(OUT/'hub.glb'),export_format='GLB',
                         export_image_format='JPEG',export_jpeg_quality=91,
                         export_animations=False,export_apply=True,export_yup=True,
                         export_cameras=False,export_lights=False)

# Blender uses its own curve lettering. The web version renders the Chinese
# station name in the same space using the system's native fonts.
lettering('PUDONG   /   DC  01','WarehouseShell',(6.05,12.15,18.17),12.65,1.5,paint)
lettering('RETURN   /   QC','QualityShell',(0,4.17,29.77),8.04,.785,paint)
studio()
for i,x in enumerate((-17,-7,3,15,24)):
    light('High bay %02d'%i,(x,16.4,-17.2),2400,8.5,(.95,.978,1.))
    light('Packing %02d'%i,(x,8.4,12.2),1540,6.,(1.,.94,.82))
scene.camera=make_node('Overview',None,(16.07,31.28,52.72),bpy.data.cameras.new('Overview'))
scene.camera.rotation_euler=(Vector(coord((.75,2.3,-3)))-scene.camera.location).to_track_quat('-Z','Y').to_euler()
scene.camera.data.lens=37
outdoor=make_node('Yard overview',None,(72,55,73),bpy.data.cameras.new('Yard overview'))
outdoor.rotation_euler=(Vector(coord((38,1,10)))-outdoor.location).to_track_quat('-Z','Y').to_euler()
outdoor.data.lens=37
def inspection_camera(name, eye, target, lens):
    camera = make_node(name,None,eye,bpy.data.cameras.new(name))
    camera.rotation_euler=(Vector(coord(target))-camera.location).to_track_quat('-Z','Y').to_euler()
    camera.data.lens=lens
    camera.data.clip_end=500.
    return camera


scene.camera=inspection_camera('Park panorama',(74,92,128),(17,3,5),39)
inspection_camera('Cold room',(29,20,11),(19.47,3.6,-19.56),45)
inspection_camera('Returns QC',(5,16,41),(0,1.4,24.8),37)
inspection_camera('Gatehouse',(79,15,48),(62,1.5,23),41)
light('Yard daylight',(40,32,12),15500,36.,(1.,.97,.94))
scene.frame_end=(len(plan['samples'])-1)*plan['stride']
scene.render.fps=plan['fps']
for sec,title in [(-44,'冷库出库'),(-38,'CT-01 接托'),(-30,'C2 测温复核'),(-3,'冷链暂存'),
                  (2.1,'地磅称重'),(81,'退回件转运'),(93,'外观质检'),(104,'回库与隔离'),
                  (0,'取货'),(6,'移载车到位'),(10,'一号机伸叉'),(12.2,'叉车接货'),
                  (13,'P-01 分流'),(15.6,'一号机离架'),(16,'P-02 分流'),(23,'一号月台'),
                  (26,'包装复核'),(28,'二号机伸叉'),(32,'包装送出'),(37,'二号月台'),
                  (41,'B 区取货'),(42.8,'OUT-01 交接'),(46,'叉车落托'),(58,'补装'),
                  (60.8,'OUT-02 交接'),(3.2,'门禁放行'),(9,'双车排队'),(22.6,'二号车倒车'),
                  (36,'冷链车靠台'),(40.6,'三号车倒车'),(53,'三号车靠台'),(60,'返空起吊'),
                  (70,'返空交接 / 一号车发车'),(76,'返空进仓'),(86,'一号车过闸'),
                  (94,'二号车过闸'),(102,'三号车过闸')]:
    scene.timeline_markers.new(title,frame=plan['lead']+round(sec*scene.render.fps)+1)


def animate_part(name, initial):
    # Use the actual 25 Hz control positions, including hand contacts and the
    # exact moment a fork takes the weight. Only redundant flat keys are removed.
    obj = nodes[name]
    action = bpy.data.actions.new('Hub · '+name)
    tracks = {'location': []}
    if 'scale' in initial:
        tracks['scale'] = []
    if any(key in initial for key in ('yaw','roll','pitch')):
        tracks['rotation_euler'] = []
    previous = None
    for sample in plan['samples']:
        pose = sample[name]
        tracks['location'].append(coord(pose['p']))
        if 'scale' in tracks:
            x,y,z = pose['scale']
            tracks['scale'].append((x,z,y))
        if 'rotation_euler' in tracks:
            yaw = pose.get('yaw',0)
            if previous is not None:
                yaw += round((previous-yaw)/(2*pi))*2*pi
            previous = yaw
            tracks['rotation_euler'].append((pose.get('pitch',0),-pose.get('roll',0),yaw))
    for path,values in tracks.items():
        for axis,series in enumerate(zip(*values)):
            points = []
            for i,value in enumerate(series):
                if 0<i<len(series)-1 and series[i-1]==value==series[i+1]:
                    continue
                points.extend((1+i*plan['stride'], value))
            curve = action.fcurves.new(data_path=path,index=axis)
            curve.keyframe_points.add(len(points)//2)
            curve.keyframe_points.foreach_set('co',points)
            for point in curve.keyframe_points:
                point.interpolation='LINEAR'
            curve.update()
    obj.animation_data_create().action = action


for name,initial in first.items():
    animate_part(name,initial)
for image in bpy.data.images:
    if image.source=='FILE' and image.filepath:
        original=Path(image.filepath).resolve()
        image.pack()
        image.filepath_raw='//../'+original.relative_to(ROOT).as_posix()
        for entry in image.packed_files:
            entry.filepath=image.filepath_raw
# Keep the authored interiors fully editable. View layers control visibility
# independently of the timeline and never duplicate the equipment animation.
def part_collection(name, *roots):
    group = bpy.data.collections.new(name)
    scene.collection.children.link(group)
    for key in roots:
        parent = nodes[key]
        for obj in [parent, *parent.children_recursive]:
            for collection in list(obj.users_collection):
                collection.objects.unlink(obj)
            group.objects.link(obj)
    return group.name


shell = part_collection('DC 01 | Exterior', 'WarehouseShell')
rear = part_collection('DC 01 | Section walls', 'Facade', 'RoofTruss', 'FireMain', 'WestWall')
store = part_collection('DC 01 | Cold enclosure', 'ColdStore')
interior = part_collection('DC 01 | Cold interior', 'ColdInterior')
quality_shell = part_collection('QC | Exterior', 'QualityShell')
scene.view_layers[0].name = '01 园区全景'
for name, hidden in [('01 园区全景', (rear, interior)),
                     ('02 全仓剖面', (shell, interior)),
                     ('03 冷链库内部', (shell, store)),
                     ('04 退货质检中心', (shell, interior, quality_shell))]:
    layer = scene.view_layers.get(name) or scene.view_layers.new(name)
    layer.use = layer == scene.view_layers[0]
    for collection in hidden:
        layer.layer_collection.children[collection].exclude = True
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        view=area.spaces.active
        view.region_3d.view_perspective='CAMERA'
        view.region_3d.view_camera_zoom=8
        view.overlay.show_overlays=False
        view.shading.color_type='TEXTURE'
        view.shading.show_cavity=True
        view.shading.show_shadows=True
scene.frame_set(plan['lead']+1+17*scene.render.fps)
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'art'/'Linkflow-Hub.blend'),compress=True,relative_remap=False)
print('HUB',len(nodes),'objects',scene.frame_end,'frames',(OUT/'hub.glb').stat().st_size,'bytes')
