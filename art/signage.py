"""Cut equipment identification and fleet lettering from Blender's built-in font."""
from geometry import *

ink = mat('Marking ink', '10315a', .68)
paint = mat('Marking paint', 'f5faff', .49)


def lettering(value, parent, centre, width, height, color=ink, plate=None):
    # Layout the glyphs before making a mesh, so the browser needs no font files.
    text = bpy.data.curves.new(value, type='FONT')
    text.body = value
    text.align_x = 'CENTER'
    text.align_y = 'CENTER'
    text.resolution_u = 4
    text.offset = .008
    text.materials.append(materials[color])
    ref = bpy.data.objects.new(value, text)
    scene.collection.objects.link(ref)
    graph = bpy.context.evaluated_depsgraph_get()
    data = bpy.data.meshes.new_from_object(ref.evaluated_get(graph))
    bpy.data.objects.remove(ref, do_unlink=True)
    bpy.data.curves.remove(text)
    xs = [v.co.x for v in data.vertices]
    ys = [v.co.y for v in data.vertices]
    mx, my = (min(xs)+max(xs))/2, (min(ys)+max(ys))/2
    sx, sy = width/(max(xs)-min(xs)), height/(max(ys)-min(ys))
    for v in data.vertices:
        x, y = v.co.x, v.co.y
        v.co = coord(((x-mx)*sx, (y-my)*sy, 0))
    data.update()
    make_node('ID '+value, parent, centre, data)
    if plate:
        x, y, z = centre
        part = Part('Plate '+value, parent, (x, y, z-.008))
        part.box(plate, 0, 0, 0, width*1.37, height*1.68, .011, .004)
        part.finish()


def markings():
    lettering('AGV-02', 'Robot', (0, .315, .866), .356, .064)
    lettering('BX-4028', 'Parcel', (-.49, .357, .580), .253, .047)
    lettering('SC-01', 'Lift', (0, -.162, .846), .357, .067, paint)
    lettering('B-1-02', 'BayB', (0, 1.794, .901), .469, .082)
    lettering('TRK-06', 'Lorry', (6.98, 1.59, 1.155), .43, .085)
    lettering('T6-A3', 'Lorry', (3.98, 1.239, 1.22), .465, .082, paint, navy)
    lettering('LINKFLOW', 'Shutter2', (3.261, .271, .083), 3.49, .427, paint)
    lettering('LF   /   06', 'Shutter0', (5.711, .19, .083), .686, .102, paint)
