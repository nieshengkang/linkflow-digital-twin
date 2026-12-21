"""Build an editable Blender timeline from the browser's motion and camera tracks."""
from geometry import *


def light(name, location, power, size, color, target=None):
    data = bpy.data.lights.new(name, 'AREA')
    data.energy, data.color = power, color
    data.shape, data.size, data.size_y = 'RECTANGLE', size, size * .42
    lamp = make_node(name, None, location, data)
    if target is not None:
        lamp.rotation_euler = (Vector(coord(target)) - lamp.location).to_track_quat('-Z', 'Y').to_euler()


def studio():
    scene.world = bpy.data.worlds.new('Skylight')
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes.get('Background')
    bg.inputs['Color'].default_value = (.72, .83, 1., 1.)
    bg.inputs['Strength'].default_value = .7
    for i, x in enumerate(range(-15, 29, 7)):
        light('Softbox %02d' % i, (x, 7.3, 1.6), 1400, 6., (1., .966, .90))
        light('Bounce %02d' % i, (x, 5., -3.2), 880, 4., (.73, .85, 1.), (x, 1., 0.))
        light('Fill %02d' % i, (x, 4., 5.8), 600, 5., (.93, .97, 1.), (x, 1., 0.))
    data = bpy.data.lights.new('Daylight', 'SUN')
    data.energy, data.angle = 1.65, .18
    make_node('Daylight', None, (0, 10, 0), data).rotation_euler = (.42, -.53, -.2)
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 32
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 5
    scene.render.resolution_x, scene.render.resolution_y = 1920, 1080
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.view_settings.exposure = -1.55


def animate(cam, track):
    lens = cam.data
    lens.sensor_fit, lens.sensor_height = 'VERTICAL', 24
    lens.lens = lens.sensor_height / (2 * math.tan(math.radians(track['frames'][0]['camera']['fov']) / 2))
    lens.dof.use_dof, lens.dof.aperture_fstop = True, 1.4
    scene.frame_end = len(track['frames']) - 1
    for i, title in enumerate(['入库', '上架', '分拣', 'AGV 搬运', '装车', '发运']):
        scene.timeline_markers.new(title, frame=1 + i * track['step'])
    # The extra endpoint keeps the full 36 s trajectory when previewing at 25 Hz.
    for i, sample in enumerate(track['frames'], 1):
        for name, pose in sample['rig'].items():
            # Keep the two ends of each hold editable without 25 duplicate keys per second.
            if 1 < i < len(track['frames']) and (
                    track['frames'][i-2]['rig'][name] == pose == track['frames'][i]['rig'][name]):
                continue
            obj = nodes[name]
            if 'position' in pose:
                obj.location = coord(pose['position'])
                obj.keyframe_insert('location', frame=i)
            if 'pitch' in pose:
                obj.rotation_euler.x = pose['pitch']
                obj.keyframe_insert('rotation_euler', index=0, frame=i)
            if 'yaw' in pose:
                obj.rotation_euler.z = pose['yaw']
                obj.keyframe_insert('rotation_euler', index=2, frame=i)
            if 'roll' in pose:
                obj.rotation_euler.y = -pose['roll']
                obj.keyframe_insert('rotation_euler', index=1, frame=i)
            if 'height' in pose:
                obj.scale.z = pose['height']
                obj.keyframe_insert('scale', index=2, frame=i)
            if 'length' in pose:
                obj.scale.x = pose['length']
                obj.keyframe_insert('scale', index=0, frame=i)
        shot = sample['camera']
        cam.location = coord(shot['eye'])
        axis = Vector(coord(shot['aim'])) - cam.location
        cam.rotation_euler = axis.to_track_quat('-Z', 'Y').to_euler()
        cam.keyframe_insert('location', frame=i)
        cam.keyframe_insert('rotation_euler', frame=i)
        lens.dof.focus_distance = shot['distance']
        lens.keyframe_insert('dof.focus_distance', frame=i)
    for obj in [*nodes.values(), lens]:
        if obj.animation_data and obj.animation_data.action:
            for curve in obj.animation_data.action.fcurves:
                for point in curve.keyframe_points:
                    point.interpolation = 'LINEAR'
    scene.frame_set(1 + round(20.85 * scene.render.fps))


def save_preview():
    track = json.loads(subprocess.check_output([
        'node', '--experimental-strip-types', str(ROOT / 'art' / 'frames.mjs'), str(scene.render.fps)
    ], cwd=ROOT))
    studio()
    scene.camera = make_node('Follow', None, (0, 0, 0), bpy.data.cameras.new('Follow'))
    animate(scene.camera, track)
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            view = area.spaces.active
            view.region_3d.view_perspective = 'CAMERA'
            view.region_3d.view_camera_zoom = 9
            view.overlay.show_overlays = False
            view.shading.color_type = 'TEXTURE'
            view.shading.show_cavity = True
            view.shading.show_shadows = True
    for image in bpy.data.images:
        if image.source == 'FILE' and image.filepath:
            source = Path(image.filepath).resolve()
            image.pack()
            image.filepath_raw = '//../' + source.relative_to(ROOT).as_posix()
            for entry in image.packed_files:
                entry.filepath = image.filepath_raw
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / 'art' / 'Linkflow.blend'),
                                compress=True, relative_remap=False)
