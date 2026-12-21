"""Build the replay with Blender 4.5 LTS in a factory-startup background session.

Metric authoring coordinates match motion.ts: travel X, height Y, aisle Z.
The glTF exporter converts Blender's Z-up coordinates back to that frame.
"""
import json
import math
import subprocess
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "public" / "assets"
OUT = ASSETS / "replay"
OUT.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.render.fps = 25
scene.frame_start, scene.frame_end = 1, 901
pi, sin, cos = math.pi, math.sin, math.cos
sides = (-1, 1)
materials, pictures, nodes = {}, {}, {}


def coord(p):
    x, y, z = p
    return (x, -z, y)


def linear(hexval):
    return tuple(((int(hexval[i:i+2], 16) / 255 + .055) / 1.055) ** 2.4 for i in (0, 2, 4)) + (1,)


def mat(key, color, rough=.44, metal=0., light=0., source=None):
    m = bpy.data.materials.new(key)
    m.use_nodes = True
    m.use_backface_culling = True
    m.diffuse_color = linear(color)
    m.metallic, m.roughness = metal, rough
    shader = m.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = m.diffuse_color
    shader.inputs['Metallic'].default_value = metal
    shader.inputs['Roughness'].default_value = rough
    if light:
        shader.inputs['Emission Color'].default_value = m.diffuse_color
        shader.inputs['Emission Strength'].default_value = light
    if source:
        tex = m.node_tree.nodes.new('ShaderNodeTexImage')
        tex.image = bpy.data.images.load(str(ASSETS / source), check_existing=True)
        tex.location = (-520, 300)
        m.node_tree.links.new(tex.outputs['Color'], shader.inputs['Base Color'])
        pictures[key] = tuple(tex.image.size)
    materials[key] = m
    return key


def make_node(name, parent, location, mesh=None):
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    if parent is not None:
        obj.parent = nodes[parent]
    obj.location = coord(location)
    if mesh is None:
        obj.empty_display_type = 'PLAIN_AXES'
        obj.empty_display_size = .18
    nodes[name] = obj
    return obj


class Part:
    """Batch surfaces on each rigid part, keeping local origins at the joints."""
    def __init__(self, name, parent=None, location=(0, 0, 0)):
        self.name, self.parent, self.pos = name, parent, location
        self.v, self.faces, self.slots, self.uv = [], [], [], []
        self.keys = {}

    def verts(self, pts):
        first = len(self.v)
        self.v.extend(coord(p) for p in pts)
        return list(range(first, len(self.v)))

    def face(self, key, ids, pixels=None):
        self.faces.append(ids)
        self.slots.append(self.keys.setdefault(key, len(self.keys)))
        if pixels is not None:
            w, h = pictures[key]
            self.uv.extend((u/w, 1-v/h) for u, v in pixels)
        else:
            self.uv.extend([(0, 0)] * len(ids))

    def panel(self, key, pts, pixels=None):
        self.face(key, self.verts(pts), pixels)

    def solid(self, key, rings, caps=True):
        # Rings are clockwise seen from the positive end of the axis.
        ids = [self.verts(row) for row in rings]
        if caps:
            self.face(key, ids[0])
            self.face(key, ids[-1][::-1])
        for a, b in zip(ids, ids[1:]):
            for i in range(len(a)):
                self.face(key, [a[i-1], b[i-1], b[i], a[i]])

    def shell(self, key, profiles, n=4):
        # Height, width, depth, corner radius, optional X and Z offsets.
        rings = []
        for y, w, d, r, *offset in profiles:
            x, z = (offset + [0, 0])[:2]
            ring = []
            for k, (a, b) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
                for j in range(n + 1):
                    t = (k + j / n) * pi * .5
                    ring.append((x + a*(w/2-r) + r*cos(t), y, z + b*(d/2-r) + r*sin(t)))
            rings.append(ring)
        self.solid(key, rings)

    def box(self, key, x, y, z, w, h, d, bevel=0):
        if bevel:
            b = min(bevel, w*.44, h*.44, d*.44)
            self.shell(key, [
                (y-h/2, w-b*1.4, d-b*1.4, b*.29, x, z),
                (y-h/2+b*.7, w, d, b, x, z),
                (y+h/2-b*.7, w, d, b, x, z),
                (y+h/2, w-b*1.4, d-b*1.4, b*.29, x, z)], 2)
            return
        self.solid(key, [[(x+i*w/2, y+k*h/2, z+j*d/2)
                          for i, j in [(1, 1), (-1, 1), (-1, -1), (1, -1)]] for k in sides])

    def lathe(self, key, x, y, z, profile, axis='y', count=24, caps=True):
        def point(a, b, c):
            if axis == 'x':
                return (x+b, y-a, z+c)
            if axis == 'z':
                return (x+a, y-c, z+b)
            return (x+a, y+b, z+c)
        self.solid(key, [[point(r*cos(i*2*pi/count), h, r*sin(i*2*pi/count))
                          for i in range(count)] for h, r in profile], caps)

    def cyl(self, key, x, y, z, r, h, axis='y', count=16):
        self.lathe(key, x, y, z, [(-h*.5, r), (h*.5, r)], axis, count)

    def strut(self, key, start, end, w, d=None):
        u, v = Vector(start), Vector(end)
        axis = (v-u).normalized()
        a = axis.cross(Vector((0, 0, 1) if abs(axis.z) < .97 else (0, 1, 0))).normalized()
        b = a.cross(axis)
        self.solid(key, [[p + i*a*w*.5 + j*b*(d or w)*.5
                           for i, j in [(1, 1), (-1, 1), (-1, -1), (1, -1)]] for p in (u, v)])

    def finish(self, angle=39):
        data = bpy.data.meshes.new(self.name)
        data.from_pydata(self.v, [], self.faces)
        data.materials.clear()
        for key in self.keys:
            data.materials.append(materials[key])
        data.polygons.foreach_set('material_index', self.slots)
        if any(k in pictures for k in self.keys):
            layer = data.uv_layers.new(name='SourceUV')
            layer.data.foreach_set('uv', [n for pair in self.uv for n in pair])
        data.polygons.foreach_set('use_smooth', [True] * len(data.polygons))
        data.update()
        data.set_sharp_from_angle(angle=math.radians(angle))
        return make_node(self.name, self.parent, self.pos, data)


def instance(source, name, pos, parent=None):
    return make_node(name, parent, pos, nodes[source].data)


def rect(l, t, r, b):
    return [(l, b), (r, b), (r, t), (l, t)]


def front(m, key, l, b, r, t, z, pixels):
    m.panel(key, [(l, b, z), (r, b, z), (r, t, z), (l, t, z)], pixels)


def top(m, key, l, back, r, near, y, pixels):
    m.panel(key, [(l, y, near), (r, y, near), (r, y, back), (l, y, back)], pixels)


# White powder coat, blue anodised aluminium, machined/painted steel and elastomer.
blue = mat('Cobalt paint', '0964d3', .28, .36)
navy = mat('Dark blue paint', '103c80', .35, .42)
sky = mat('Azure enamel', '087bc6', .25, .40)
white = mat('Porcelain housing', 'f5f7fc', .27, .15)
steel = mat('Brushed steel', 'c0cbd7', .31, .76)
chrome = mat('Turned aluminium', 'dee4ec', .235, .86)
iron = mat('Graphite', '354456', .36, .64)
carbon = mat('Carbon black', '191f28', .42, .34)
rubber = mat('Tyre wall', '1d2027', .77)
seal = mat('Rubber seal', '101521', .64)
glass = mat('Solar glass', '162d44', .105, .51)
amber = mat('Safety yellow', 'f8ad20', .36, .22)
red = mat('Stop lamp', 'cb2621', .23, .15, .35)
ice = mat('Ice diode', '68e8ff', .18, .2, 2.8)
green = mat('Ready diode', '00dc8d', .29, .2, 1.4)
lamp = mat('Strip light', 'd9f2ff', .2, .05, 2.5)
paper = mat('Kraft edges', 'b6865c', .84)
tape = mat('PET tape', '529df1', .24, .11)
stock = mat('Carton UV', 'ffffff', .79, source='cutouts/box-brown-sealed.png')
cargo = mat('Pallet contents UV', 'ffffff', .61, source='cutouts/rack-zone-b.png')
truck = mat('Cab UV', 'ffffff', .34, .12, source='cutouts/truck-side.png')
inside = mat('Trailer UV', 'ffffff', .54, .15, source='cutouts/truck-cutaway.png')
sorter = mat('Scanner UV', 'ffffff', .32, .58, source='tracking/sorter.png')
agv = mat('AMR platform UV', 'ffffff', .38, .38, source='cutouts/agv-idle.png')
board = mat('Concrete', 'dfe6ee', .72)
wall = mat('Insulated panel', 'eef2f7', .51, .15)
floor = mat('Epoxy', 'c6d1de', .29, .09)
road = mat('Asphalt', '697580', .86)
