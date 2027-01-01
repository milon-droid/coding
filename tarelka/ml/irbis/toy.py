"""Барсик из частей для движения: голова, туловище, лапы, хвост, вещи. python toy.py <куда.bin>
Формат: uint32 длина заголовка, заголовок JSON, затем на вершину 20 байт: int16 xyz/256 (в единицах фигурки), uint16 кость,
int8 нормаль xyz0, uint8 цвет rgb, uint8 длина шерсти, int16 запас; затем индексы uint16: сначала шерсть, потом гладкое."""
import bpy, sys, math, json, struct, random
import numpy as np
from mathutils import Vector, noise
from mathutils.kdtree import KDTree
random.seed(4); bpy.ops.wm.read_factory_settings(use_empty=True)
BONES = ['torso', 'head', 'armL', 'handL', 'armR', 'handR', 'thighL', 'shinL', 'thighR', 'shinR', 'tail', 'hat', 'chair', 'wall', 'gearL', 'gearR', 'lids']
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(max(0, min(1, (x - a) / (b - a))))
G, W, K = Vector((.70, .73, .80)), Vector((.97, .96, .95)), Vector((.16, .16, .22))
out = {True: [], False: []}
def ball(loc, r, rot=(0, 0, 0), seg=32):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, location=loc, rotation=rot); o = bpy.context.object; o.scale = r if isinstance(r, tuple) else (r,) * 3; return o
def tube(pts, rad, res=10):
    c = bpy.data.curves.new('t', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = 1; c.bevel_resolution = 5; c.use_fill_caps = True; s = c.splines.new('BEZIER'); s.bezier_points.add(len(pts) - 1)
    for p, (v, q) in zip(s.bezier_points, zip(pts, rad if isinstance(rad, list) else [rad] * len(pts))): p.co = v; p.radius = q; p.handle_left_type = p.handle_right_type = 'AUTO'
    c.resolution_u = res; o = bpy.data.objects.new('t', c); bpy.context.collection.objects.link(o); return o
def mesh(obs, voxel=0, count=0):
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]; bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.convert(target='MESH'); (len(obs) > 1 and bpy.ops.object.join()); o = bpy.context.object; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if voxel:
        m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel; m = o.modifiers.new('s', 'SMOOTH'); m.factor = .6; m.iterations = 10
        bpy.ops.object.convert(target='MESH'); o = bpy.context.object
    if count: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, count / max(1, len(o.data.vertices))); bpy.ops.object.convert(target='MESH'); o = bpy.context.object
    bpy.ops.object.shade_smooth(); return o
def put(o, bone, color, fur=0.0, scale=1.0):
    """В местных осях кости: x вправо, y вдоль кости, z вперёд (к лицу). В Blender это x, z, -y."""
    me = o.data; me.calc_loop_triangles(); v = [((p.co.x * scale, p.co.z * scale, -p.co.y * scale), (p.normal.x, p.normal.z, -p.normal.y)) for p in me.vertices]
    c = [color(p.co) if callable(color) else color for p in me.vertices]; f = [fur(p.co) if callable(fur) else fur for p in me.vertices]
    out[bool(fur)].append((BONES.index(bone), v, c, f, [tuple(t.vertices) for t in me.loop_triangles])); print(bone, len(v), flush=True); bpy.data.objects.remove(o)
def coat(o, white, skip=lambda c: False, gap=.3, size=.09, nz=9):
    vs = [v.co.copy() for v in o.data.vertices]; cand = vs[:]; random.shuffle(cand); s = []
    for c in cand:
        if not skip(c) and all((c - q).length > gap for q, _ in s): s.append((c, size * random.uniform(.8, 1.2)))
    kd = KDTree(len(s) or 1); [kd.insert(q, i) for i, (q, _) in enumerate(s)]; kd.balance()
    def f(c):
        w = white(c); col = G.lerp(W, w)
        if s: q, k, d = kd.find(c); r = s[k][1]; d += size * .25 * noise.noise(c * nz); col = col.lerp(K, sm(r * 1.3, r * .8, d) * .9 * (1 - w * .9))
        return col
    return f
# Голова: те же формы, что у нарисованного Барсика.
Z = 17.0; HW = lambda d: max(sm(-.05, -.42, d.z) * sm(.25, -.2, d.y), sm(.46, .26, math.hypot(d.x * .9, (d.z + .33) * 1.15)) * sm(-.3, -.55, d.y), sm(.26, .15, math.hypot(abs(d.x) - .42, d.z - .33)) * sm(-.3, -.6, d.y))
parts = [ball((0, 0, 0), (1.0, .86, .86))] + [ball((s * .48, -.34, -.27), (.45, .44, .40)) for s in (-1, 1)] + [ball((0, -.62, -.25), (.38, .32, .27))] + [ball((s * .72, .10, .70), (.33, .17, .33), rot=(0, s * .35, 0)) for s in (-1, 1)]
h = mesh(parts, .05, 5200); base = coat(h, HW, lambda d: d.y < -.45 and abs(d.x) < .86 and d.z < .36, .27, .075)
def hc(d):
    c = base(d)
    if d.z > .40:
        for x0 in (-.17, 0, .17): c = c.lerp(K, .9 * sm(.06, .03, abs(d.x - x0 * (1 + d.z * .5))) * sm(.42, .52, d.z) * sm(.86, .76, d.z) * sm(0, -.2, d.y))
    return c
def hf(d):
    n = min(math.hypot(abs(d.x) - .40, d.z - .03), math.hypot(d.x * .8, d.z + .22)) if d.y < -.45 else 9
    return 0.02 if n < .17 else min(1, .25 + (n - .17) * 1.6)
put(h, 'head', hc, hf, Z)
DARK, IRIS, WHITE, PINK, RED = Vector((.03, .025, .035)), Vector((.16, .55, .78)), Vector((1, 1, 1)), Vector((.93, .48, .52)), Vector((.80, .07, .09))
S = lambda o: mesh([o], 0, 0)
for s in (-1, 1):
    put(S(ball((s * .40, -.745, .04), (.205, .13, .245), seg=24)), 'head', DARK, 0, Z); put(S(ball((s * .395, -.835, .005), (.145, .055, .165), seg=20)), 'head', IRIS, 0, Z); put(S(ball((s * .395, -.872, .01), (.092, .035, .115), seg=16)), 'head', DARK, 0, Z)
    put(S(ball((s * .40 + .065, -.895, .10), (.055, .03, .065), seg=12)), 'head', WHITE, 0, Z); put(S(ball((s * .40 - .055, -.893, -.065), (.026, .018, .03), seg=8)), 'head', WHITE, 0, Z)
    put(S(ball((s * .40, -.765, .04), (.222, .165, .262), seg=20)), 'lids', Vector((.60, .63, .71)), 0, Z)
    put(S(ball((s * .715, -.045, .70), (.19, .07, .20), rot=(0, s * .35, 0), seg=20)), 'head', PINK, 0, Z)
put(S(ball((0, -.945, -.15), (.115, .075, .08), seg=20)), 'head', PINK, 0, Z); put(S(ball((0, -.865, -.385), (.15, .075, .115), seg=16)), 'head', Vector((.42, .05, .09)), 0, Z); put(S(ball((0, -.90, -.43), (.095, .055, .06), seg=12)), 'head', Vector((.95, .38, .45)), 0, Z)
put(mesh([tube([(-.20, -.925, -.285), (-.10, -.945, -.33), (0, -.95, -.295), (.10, -.945, -.33), (.20, -.925, -.285)], .018, 4)], 0, 90), 'head', DARK, 0, Z)
# Туловище малыша: таз в нуле, шея на 17. Животик круглый и белый, лапы короткие.
b = mesh([ball((0, .3, 2.5), (12.2, 11, 10)), ball((0, -.3, 8), (11.4, 10.6, 9)), ball((0, 0, 13.5), (8.8, 7.8, 7))], .5, 3600)
put(b, 'torso', coat(b, lambda c: sm(8.6, 5.8, abs(c.x)) * sm(1, -3, c.y), lambda c: abs(c.x) < 8.5 and c.y < 0, 6.4, 1.75, .8), .9)
L = lambda a, r0, r1, n, extra=[]: mesh([tube([(0, 0, -.5), (0, 0, a * .5), (0, 0, a)], [r0, (r0 + r1) / 2, r1])] + extra, .45, n)
for s in 'LR':
    a = L(8, 5.2, 4.9, 800); put(a, 'arm' + s, coat(a, lambda c: 0, gap=6.5, size=1.6, nz=.8), .8)
    a = L(6, 4.9, 4.9, 1000, [ball((0, -.3, 7.6), (5.7, 5.8, 5.3))]); put(a, 'hand' + s, coat(a, lambda c: sm(4.5, 7.5, c.z), lambda c: c.z > 3, 6, 1.5, .8), .8)
    a = L(9, 7.4, 6.4, 1000); put(a, 'thigh' + s, coat(a, lambda c: 0, gap=7, size=1.8, nz=.8), .8)
    a = L(8, 6.3, 5.9, 1500, [ball((0, -3.2, 8.4), (6.5, 8.6, 5))]); put(a, 'shin' + s, coat(a, lambda c: sm(4.5, 7.5, c.z), lambda c: c.z > 2.5, 6.5, 1.7, .8), .8)
t = mesh([tube([(0, 0, 0), (0, 7, .5), (0, 14, 4), (0, 17, 11), (0, 13.5, 17)], [4.3, 4.8, 5.3, 5.5, 4.7])], .5, 1400)
put(t, 'tail', lambda c: G.lerp(K, max(sm(5, 2.8, (c - Vector((0, 13, 18))).length), .85 * sm(.35, .7, math.sin((math.atan2(c.z - 7, c.y - 5) + 2) * 6)) * sm(5, 8, c.y))), 1)
# Шарф.
bpy.ops.mesh.primitive_torus_add(major_radius=8.2, minor_radius=2.5, location=(0, -.3, 15.6), rotation=(.08, 0, 0), major_segments=40, minor_segments=12); t = bpy.context.object; t.scale = (1.08, 1.05, 1)
put(mesh([t]), 'torso', lambda c: RED * (.86 + .14 * math.sin(math.atan2(c.y, c.x) * 34)), 0)
put(mesh([tube([(4, -8.6, 15.6), (5, -12, 12.5), (5.4, -12.8, 6.5)], [1.9, 2.2, 2.6], 6)], 0, 220), 'torso', lambda c: RED * (.86 + .14 * math.sin(c.z * 3.4)), 0)
# Колпак: один красный, белая опушка.
put(mesh([tube([(.02, .02, .68), (.06, .03, 1.10), (.34, 0, 1.40), (.72, -.08, 1.28), (.90, -.14, .98)], [.60, .44, .28, .17, .09])], .05, 900), 'hat', RED, 0, Z)
q = ball((.92, -.15, .88), .19); bpy.ops.mesh.primitive_torus_add(major_radius=.57, minor_radius=.15, location=(.02, .02, .74), rotation=(.06, .04, 0), major_segments=40, minor_segments=12); put(mesh([q, bpy.context.object], .05, 1300), 'hat', WHITE, .7, Z)
# Вещи: стул, стена, бутылки-гантели.
def box(c, s, r=.6):
    bpy.ops.mesh.primitive_cube_add(size=1, location=c); o = bpy.context.object; o.scale = s; bpy.ops.object.transform_apply(location=False, scale=True); m = o.modifiers.new('b', 'BEVEL'); m.width = r; m.segments = 2; return o
WOOD = Vector((.80, .52, .28))
put(mesh([box((0, 0, 23), (20, 22, 3)), box((-9, 0, 38), (2.5, 22, 30))] + [box((x, y, 11), (2.4, 2.4, 22)) for x in (-8, 8) for y in (-9, 9)]), 'chair', WOOD, 0)
put(mesh([box((0, 0, 47), (4, 46, 94), 1)]), 'wall', Vector((.86, .90, .93)), 0)
for s in 'LR':
    put(mesh([tube([(-6, 0, 0), (6, 0, 0)], 1.1, 2)]), 'gear' + s, Vector((.75, .78, .82)), 0)
    for x in (-6.6, 6.6):
        bpy.ops.mesh.primitive_cylinder_add(radius=3.5, depth=3, location=(x, 0, 0), rotation=(0, math.pi / 2, 0), vertices=20); m = bpy.context.object.modifiers.new('b', 'BEVEL'); m.width = .6; m.segments = 2; put(mesh([bpy.context.object]), 'gear' + s, Vector((.16, .45, .68)), 0)
V, I, n, fur = [], [], 0, 0
for kind in (True, False):
    for bone, v, c, f, t in out[kind]:
        for (p, m), q, l in zip(v, c, f): V.append(struct.pack('<hhhHbbbbBBBBhh', *[round(x * 256) for x in p], bone, *[max(-127, min(127, round(x * 127))) for x in m], 0, *[max(0, min(255, round(x * 255))) for x in q], round(l * 255), 0, 0))
        I += [i + n for a in t for i in a]; n += len(v)
    if kind: fur = len(I)
assert n < 65536
head = json.dumps({'bones': BONES, 'verts': n, 'index': len(I), 'fur': fur}).encode(); head += b' ' * (-len(head) % 4)
open(sys.argv[1], 'wb').write(struct.pack('<I', len(head)) + head + b''.join(V) + np.array(I, '<u2').tobytes()); print('вершин', n, 'треугольников', len(I) // 3, 'из них с шерстью', fur // 3)
