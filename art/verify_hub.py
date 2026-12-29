"""Read-only Blender 4.5 LTS check for the LINKFLOW full warehouse animation."""
import json
import math
from pathlib import Path
import subprocess
import sys

sys.dont_write_bytecode = True
import bpy


def require(ok, reason):
    if not ok:
        raise RuntimeError(reason)


def check_images(repo):
    paths = {
        "cutouts/agv-idle.png", "cutouts/box-brown-sealed.png",
        "cutouts/rack-zone-b.png", "tracking/sorter.png",
        "cutouts/truck-cutaway.png", "cutouts/truck-side.png",
    }
    images = [i for i in bpy.data.images if i.source == "FILE" and i.filepath]
    require(len(images) == len(paths), f"Expected six file images, got {len(images)}")
    found = set()
    directory = (repo / "public" / "assets").resolve()
    for image in images:
        source = Path(bpy.path.abspath(image.filepath)).resolve()
        name = source.relative_to(directory).as_posix()
        require(name in paths, f"Unrecognized image {name}")
        require(image.packed_file is not None, f"Missing packed data for {name}")
        require(image.packed_file.data == source.read_bytes(),
                f"Packed file differs from original asset {name}")
        found.add(name)
    require(found == paths, f"Missing images: {sorted(paths-found)}")
    print("Packed PNGs verified byte-for-byte:", len(images), ", ".join(sorted(found)))


def expected_channels(pose):
    # These are the local transforms, not world positions. X,Y,Z (web) maps
    # to X,-Z,Y (Blender), with unsigned axis permutation for scale.
    x, y, z = pose["p"]
    channels = {"location": (x, -z, y)}
    if "scale" in pose:
        x, y, z = pose["scale"]
        channels["scale"] = (x, z, y)
    if any(key in pose for key in ("roll", "yaw", "pitch")):
        channels["rotation_euler"] = (pose.get("pitch", 0.), -pose.get("roll", 0.), pose.get("yaw", 0.))
    return channels


def verify():
    file = Path(bpy.data.filepath).resolve()
    require(file.name == "Linkflow-Hub.blend", f"Wrong project: {file}")
    repo = file.parents[1]
    scene = bpy.context.scene
    plan = json.loads(subprocess.check_output(
        ["node", "--experimental-strip-types", "art/hub_frames.mjs"], cwd=repo))
    samples, stride, fps = plan["samples"], plan["stride"], plan["fps"]
    duration = (len(samples)-1)*stride
    require((len(samples), stride, fps) == (3751, 1, 25), "Unexpected web sample grid")
    require(scene.render.fps/scene.render.fps_base == fps, "Incorrect frame rate")
    require((scene.frame_start, scene.frame_end, scene.frame_step) == (1, duration, 1),
            "Expected frames 1 through 3750, every frame")
    print(f"Blender {bpy.app.version_string}: {len(scene.objects)} objects, "
          f"{duration} frames at {fps} fps = {duration/fps:g} s, "
          f"{len(scene.timeline_markers)} markers")
    check_images(repo)
    for name, camera, target in [
        ('01 园区全景', 'Park panorama', 'WarehouseShell'),
        ('02 全仓剖面', 'Overview', 'ColdStore'),
        ('03 冷链库内部', 'Cold room', 'ColdInterior'),
        ('04 退货质检中心', 'Returns QC', 'QualityInterior'),
    ]:
        layer = scene.view_layers[name]
        require(scene.objects[camera].type == 'CAMERA', f"Missing {camera}")
        require(target in layer.objects, f"Missing {target} in {name}")
        require(('WarehouseShell' in layer.objects) == (target == 'WarehouseShell'), name)
        require(('ColdInterior' in layer.objects) == (target == 'ColdInterior'), name)
        require(('ColdStore' in layer.objects) != (target == 'ColdInterior'), name)
        require(('QualityShell' in layer.objects) != (target == 'QualityInterior'), name)
        require('Weighbridge' in layer.objects and 'ScaleTerminal' in layer.objects, name)
        internal = {o.name for o in scene.objects['ColdInterior'].children_recursive}
        expected = set(samples[0]) - (internal if target != 'ColdInterior' else set())
        require(expected.issubset({o.name for o in layer.objects}), f"Missing moving element in {name}")
    # The panorama excludes cold-room machines from its dependency graph.
    # Evaluate all moving joints together in a temporary verification layer.
    bpy.context.window.view_layer = scene.view_layers.new('Full animation check')
    ids = set(samples[0])
    animated = {o.name for o in scene.objects if o.animation_data and o.animation_data.action}
    require(ids == animated, f"Tracks missing={sorted(ids-animated)}, extra={sorted(animated-ids)}")
    curves = {}
    for name in sorted(ids):
        obj = scene.objects[name]
        action = obj.animation_data.action
        expected = {(field, index) for field in expected_channels(samples[0][name])
                    for index in range(3)}
        tracks = {(c.data_path, c.array_index): c for c in action.fcurves}
        require(len(tracks) == len(action.fcurves) and set(tracks) == expected,
                f"Wrong or duplicate channels: {name}, {set(tracks)^expected}")
        for key, track in tracks.items():
            points = track.keyframe_points
            # The terminal sample at 106.0 s is a sentinel for interpolation.
            # Frame 3751 lies one frame past the rendered range.
            require(not track.mute and track.is_valid and len(points) >= 2 and
                    points[0].co.x == 1 and points[-1].co.x == duration+1 and
                    all(p.interpolation == "LINEAR" for p in points),
                    f"Invalid or incomplete channel {name} {key}")
        curves[name] = tracks
    maximum = {field: 0. for field in ("location", "rotation_euler", "scale")}
    checks = 0
    previous_angles = {}
    for n, sample in enumerate(samples):
        frame = 1+n*stride
        require(set(sample) == ids, f"Object list changed at sample {n}")
        # Check actual scene evaluation too. In Blender 4.5 an action without
        # an assigned slot can contain correct keys yet leave its object still.
        evaluate = n % 100 == 0 or n == plan['lead']+426
        if evaluate:
            scene.frame_set(frame)
            graph = bpy.context.evaluated_depsgraph_get()
        for name, pose in sample.items():
            for field, values in expected_channels(pose).items():
                for axis, expected in enumerate(values):
                    value = curves[name][field, axis].evaluate(frame)
                    if evaluate:
                        actual = getattr(scene.objects[name].evaluated_get(graph), field)[axis]
                        require(abs(value-actual) < 1e-4, f"Inactive track: {name} {field} at {frame} ({value} vs {actual})")
                    # Blender unwraps the tote yaw across +/-pi. Wheel roll is
                    # cumulative and must preserve the full number of turns.
                    if field == "rotation_euler" and axis == 2 and "yaw" in pose:
                        previous = previous_angles.get(name, expected)
                        expected += math.tau*round((previous-expected)/math.tau)
                        previous_angles[name] = expected
                    error = abs(value-expected)
                    if not math.isfinite(error) or error > 1e-4:
                        raise RuntimeError(f"frame {frame} {name} {field}[{axis}]: "
                                           f"actual {value}, expected {expected}, delta {error}")
                    maximum[field] = max(maximum[field], error)
                    checks += 1
    count = sum(map(len, curves.values()))
    require(checks == count*len(samples), "Incomplete sample coverage")
    print("Max absolute errors:", ", ".join(f"{key}={v:.9g}" for key, v in maximum.items()))
    print(f"PASS: {len(ids)} animated objects, {count} F-curves, "
          f"{len(samples)} samples, {checks} scalar comparisons")


verify()
