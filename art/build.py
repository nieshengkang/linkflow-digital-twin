"""Run blender --background --factory-startup --python-exit-code 1 --python art/build.py"""
import sys
from pathlib import Path
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from machines import *
from hall import racking, hoist, building, exterior
from preview import save_preview
from signage import markings

track = json.loads(subprocess.check_output([
    'node', '--experimental-strip-types', str(ROOT / 'art' / 'frames.mjs'), str(scene.render.fps)
], cwd=ROOT))

carton()
robot()
conveyors()
lorry()
hoist()
racking(track['racks'])
building()
exterior()
markings()

nodes['Jack'].scale.z = .02
nodes['Curtain'].scale.z = .001
nodes['Bridge'].scale.x = .001

bpy.ops.export_scene.gltf(filepath=str(OUT / 'warehouse.glb'), export_format='GLB',
                          export_image_format='JPEG', export_jpeg_quality=93,
                          export_animations=False, export_apply=True, export_yup=True,
                          export_cameras=False, export_lights=False)
print("GLB", (OUT / 'warehouse.glb').stat().st_size, len(nodes), "parts")

# Embed textures and motion only after the lightweight web export.
save_preview(track)
