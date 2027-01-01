"""Барсик: объёмный котёнок снежного барса. python cub.py <куда> <размер> <сэмплы> <волос> имя:параметры..."""
import bpy, math, sys, random
from mathutils import Vector, noise
OUT, SIZE, SPP, HAIR = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4])
ONLY = False
def wipe(): bpy.ops.wm.read_factory_settings(use_empty=True)
def mat(name, rgb, rough=.5, coat=0, sub=0, emit=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Coat Weight'].default_value = coat
    if sub: b.inputs['Subsurface Weight'].default_value = sub; b.inputs['Subsurface Radius'].default_value = (.12, .05, .04)
    if emit: b.inputs['Emission Color'].default_value = (*rgb, 1); b.inputs['Emission Strength'].default_value = emit
    return m
def ball(loc, r, m=None, rot=(0, 0, 0), seg=48):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, location=loc, rotation=rot); o = bpy.context.object
    o.scale = r if isinstance(r, tuple) else (r, r, r); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); bpy.ops.object.shade_smooth()
    if m: o.data.materials.append(m)
    return o
def tube(pts, rad, m, cap=True):
    c = bpy.data.curves.new('t', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = 1; c.bevel_resolution = 8; c.use_fill_caps = cap; s = c.splines.new('BEZIER'); s.bezier_points.add(len(pts) - 1)
    for p, (v, q) in zip(s.bezier_points, zip(pts, rad if isinstance(rad, list) else [rad] * len(pts))): p.co = v; p.radius = q; p.handle_left_type = p.handle_right_type = 'AUTO'
    c.resolution_u = 24; o = bpy.data.objects.new('t', c); bpy.context.collection.objects.link(o); o.data.materials.append(m); return o
def join(obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.convert(target='MESH'); bpy.ops.object.join(); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); return bpy.context.object

def build(mood, over, dry, lazy, hat):
    wipe(); random.seed(4); sc = bpy.context.scene
    fat = 1.34 if over else 1.0; slump = -.10 if lazy and mood != 'joy' else 0
    skin = mat('skin', (.8, .8, .8)); dark = mat('dark', (.012, .010, .014), .12, 1); pink = mat('pink', (.86, .30, .34), .45, .3, .3); tongue = mat('tongue', (.93, .25, .32), .3, .5, .3)
    white = mat('white', (1, 1, 1), .2, 1); iris = mat('iris', (.10, .48, .70), .15, 1); line = mat('line', (.05, .03, .04), .5); red = mat('red', (.56, .008, .016), .8); fluff = mat('fluff', (.95, .95, .97), .9)
    # Тело одним куском: шары и сужающиеся лапы сливаются и сглаживаются.
    H = Vector((0, -.10, 2.38 + slump)); parts = [ball((0, .05, .78), (.74 * (1 + (fat - 1) * .95), .68 * fat, .80 * (1 + (fat - 1) * .3)), seg=32), ball((0, 0, 1.38), (.60 * (1 + (fat - 1) * .45), .54, .55), seg=32)]
    head = [ball(H, (1.03, .88, .88), seg=32), ball(H + Vector((-.50, -.34, -.27)), (.46, .44, .40), seg=32), ball(H + Vector((.50, -.34, -.27)), (.46, .44, .40), seg=32), ball(H + Vector((0, -.62, -.25)), (.38, .32, .27), seg=32)]
    drop = .30 if dry else (.14 if lazy or mood == 'sleep' else 0)
    for s in (-1, 1):
        head.append(ball(H + Vector((s * (.74 + drop * .45), .10, .74 - drop)), (.33, .17, .33), rot=(0, s * (.35 + drop * 1.6), 0), seg=32))
        # передние лапы
        up = mood == 'joy'
        if up: parts.append(tube([(s * .42, -.18, 1.32), (s * .88, -.38, 1.42), (s * 1.16, -.50, 1.86)], [.25, .23, .25], skin)); parts.append(ball((s * 1.18, -.52, 1.90), .27, seg=32))
        elif over: parts.append(tube([(s * .50, -.25, 1.34), (s * .84, -.66, 1.08), (s * .50, -1.02, .90)], [.24, .22, .22], skin)); parts.append(ball((s * .48, -1.02, .88), .24, seg=32))
        else: parts.append(tube([(s * .36, -.30, 1.25), (s * .40, -.62, .70), (s * .38, -.74, .20)], [.25, .22, .24], skin)); parts.append(ball((s * .38, -.84, .17), (.28, .33, .19), seg=32))
        # задние
        w = .62 + (fat - 1) * .7
        parts.append(ball((s * w, -.18, .42), (.40, .56, .40), seg=32)); parts.append(ball((s * (w + .12), -.74, .19), (.27, .40, .20), rot=(0, 0, s * .22), seg=32))
    tail = [(.35, .55, .30), (1.15, .55, .28), (1.72, .05, .34), (1.80, -.35, .80), (1.52, -.30, 1.18)] if not (lazy and mood != 'joy') else [(.35, .55, .25), (1.15, .50, .22), (1.72, .02, .22), (1.62, -.62, .22), (1.15, -.98, .22)]
    parts.append(tube(tail, [.20, .24, .26, .27, .22], skin))
    body = join(parts + head); m = body.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = .035; m.use_smooth_shade = True
    m = body.modifiers.new('s', 'SMOOTH'); m.factor = .6; m.iterations = 12; bpy.ops.object.convert(target='MESH'); body = bpy.context.object
    # Окрас: светлый живот, серая спина, розетки.
    ca = body.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); G = Vector((.42, .46, .55)); W = Vector((.96, .95, .94)); K = Vector((.045, .045, .06)); spots = []
    vs = body.data.vertices; cand = [v.co.copy() for v in vs]; random.shuffle(cand)
    for c in cand:
        hd = (c - H).length < 1.35 and c.z > 1.75 + slump
        if hd and (c.y < -.50 and abs(c.x) < .86 and c.z < H.z + .36): continue
        if not hd and abs(c.x) < .46 * fat and c.y < -.1 and .35 < c.z < 1.9: continue
        gap = .25 if hd else .34
        if all((c - q).length > gap for q, _ in spots): spots.append((c, (.055 if hd else .095) * random.uniform(.8, 1.2)))
    from mathutils.kdtree import KDTree
    kd = KDTree(len(spots)); [kd.insert(q, i) for i, (q, _) in enumerate(spots)]; kd.balance()
    sm = lambda a, b, x: max(0, min(1, (x - a) / (b - a))) ** 2 * (3 - 2 * max(0, min(1, (x - a) / (b - a))))
    for i, v in enumerate(vs):
        c = v.co; n = v.normal; hd = (c - H).length < 1.35 and c.z > 1.75 + slump; d = c - H
        if hd: w = max(sm(-.05, -.42, d.z) * sm(.25, -.2, d.y), sm(.46, .26, math.hypot(d.x * .9, (d.z + .33) * 1.15)) * sm(-.3, -.55, d.y), max(sm(.26, .15, math.hypot(abs(d.x) - .42, d.z - .33)) * sm(-.3, -.6, d.y), 0))
        else: w = sm(.62 * fat, .38 * fat, abs(c.x)) * sm(.1, -.25, c.y); w = max(w, sm(.34, .22, c.z) * sm(0, -.5, c.y))
        col = G.lerp(W, w); q, k, dist = kd.find(c); r = spots[k][1]; dist += .022 * noise.noise(c * 9)
        ring = sm(r * 1.25, r * .9, dist) * (1 if hd else (.35 + .65 * sm(r * .15, r * .6, dist))); col = col.lerp(K, ring * .92 * (1 - w * .85))
        if hd and d.z > .40: # полоски на лбу
            for x0 in (-.16, 0, .16): col = col.lerp(K, .9 * sm(.045, .022, abs(d.x - x0 * (1 + d.z * .5))) * sm(.42, .52, d.z) * sm(.86, .76, d.z) * sm(0, -.2, d.y))
        t = Vector(tail[-1]); col = col.lerp(K, sm(.42, .28, (c - t).length))
        ca.data[i].color = (*col, 1)
    fur = bpy.data.materials.new('fur'); fur.use_nodes = True; nt = fur.node_tree; b = nt.nodes['Principled BSDF']; a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'
    b.inputs['Roughness'].default_value = .75; b.inputs['Sheen Weight'].default_value = .35; nt.links.new(a.outputs['Color'], b.inputs['Base Color']); body.data.materials.clear(); body.data.materials.append(fur)
    vg = body.vertex_groups.new(name='len'); vd = body.vertex_groups.new(name='den')
    for v in vs:
        d = v.co - H; near = min(math.hypot(abs(d.x) - .40, d.z - .03), math.hypot(d.x * .8, d.z + .22)) if d.y < -.45 and v.co.z > 1.7 else 9
        vg.add([v.index], max(.30, min(1, .30 + near * 1.5)) if near < 9 else 1, 'REPLACE'); vd.add([v.index], 0 if near < .17 else 1, 'REPLACE')
    if HAIR:
        # Шерсть красим цветом корня: для частиц нужен слой на развёртке, поэтому делаем её сами — по короткой кисти на волосок.
        import numpy as np
        me = body.data; me.calc_loop_triangles(); nT = len(me.loop_triangles); tri = np.empty(nT * 3, 'i'); me.loop_triangles.foreach_get('vertices', tri); tri = tri.reshape(-1, 3); P = np.empty(len(vs) * 3, 'f'); vs.foreach_get('co', P); P = P.reshape(-1, 3); N = np.empty(len(vs) * 3, 'f'); me.vertices.foreach_get('normal', N); N = N.reshape(-1, 3)
        C = np.empty(len(vs) * 4, 'f'); ca.data.foreach_get('color', C); C = C.reshape(-1, 4); L = np.array([max(.3, min(1, vg.weight(i))) for i in range(len(vs))]); D = np.array([vd.weight(i) for i in range(len(vs))])
        rg = np.random.default_rng(7); A = np.linalg.norm(np.cross(P[tri[:, 1]] - P[tri[:, 0]], P[tri[:, 2]] - P[tri[:, 0]]), axis=1); t = rg.choice(nT, HAIR, p=A / A.sum()); u = rg.random((HAIR, 2)); f = u.sum(1) > 1; u[f] = 1 - u[f]; bc = np.c_[1 - u.sum(1), u]
        mix = lambda X: (X[tri[t]] * (bc[..., None] if X.ndim > 1 else bc)).sum(1); p, n, c, l, den = mix(P), mix(N), mix(C), mix(L), mix(D); keep = den > .5; p, n, c, l = p[keep], n[keep], c[keep], l[keep]; k = len(p)
        n /= np.linalg.norm(n, axis=1, keepdims=True); dn = np.tile([0, .10, -1.0], (k, 1)); dn -= (dn * n).sum(1, keepdims=True) * n; ln = (.135 * l * rg.uniform(.6, 1.15, k))[:, None]; jit = rg.normal(0, .26, (k, 3)); d1 = n * .75 + dn * .45 + jit; d2 = n * .35 + dn * .85 + jit * 1.4
        pts = np.stack([p - n * .01, p + d1 * ln * .5, p + d1 * ln * .5 + d2 * ln * .5], 1); cv = bpy.data.hair_curves.new('fur'); cv.add_curves([3] * k); cv.attributes['position'].data.foreach_set('vector', pts.reshape(-1).astype('f'))
        ra = cv.attributes.new('radius', 'FLOAT', 'POINT'); ra.data.foreach_set('value', np.tile([.0062, .0048, .0008], k).astype('f')); cc = cv.attributes.new('Col', 'FLOAT_COLOR', 'CURVE'); c[:, :3] *= rg.uniform(.86, 1.12, (k, 1)); cc.data.foreach_set('color', np.clip(c, 0, 1).reshape(-1).astype('f'))
        hm = bpy.data.materials.new('hair'); hm.use_nodes = True; nt = hm.node_tree; nt.nodes.clear(); o = nt.nodes.new('ShaderNodeOutputMaterial'); h = nt.nodes.new('ShaderNodeBsdfHairPrincipled'); at = nt.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'Col'; h.inputs['Roughness'].default_value = .5; h.inputs['Radial Roughness'].default_value = .7; nt.links.new(at.outputs['Color'], h.inputs['Color']); nt.links.new(h.outputs[0], o.inputs[0]); cv.materials.append(hm); ho = bpy.data.objects.new('fur', cv); bpy.context.collection.objects.link(ho)
    # Лицо
    F = lambda x, y, z: H + Vector((x, y, z))
    for s in (-1, 1):
        if mood in ('sleep',) or (mood == 'joy'):
            k = -1 if mood == 'sleep' else 1; tube([F(s * .40 - .17, -.845, .02), F(s * .40, -.90, .02 + k * .12), F(s * .40 + .17, -.845, .02)], .027, line)
        else:
            e = ball(F(s * .40, -.745, .04), (.205, .13, .245), dark); ball(F(s * .395, -.835, .005), (.145, .055, .165), iris); ball(F(s * .395, -.872, .01), (.092, .035, .115), dark); ball(F(s * .40 + .065, -.895, .10), (.055, .03, .065), white); ball(F(s * .40 - .055, -.893, -.065), (.026, .018, .03), white)
            if lazy: # тяжёлые веки
                lid = ball(F(s * .40, -.755, .055), (.222, .150, .262), mat('lid', (.50, .53, .62), .8)); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.bisect(plane_co=F(s * .40, 0, .085), plane_no=(s * .16, 0, 1), clear_inner=True, use_fill=True); bpy.ops.object.mode_set(mode='OBJECT')
        ear = F(s * (.735 + drop * .45), -.045, .74 - drop); ball(ear, (.19, .06, .20), pink, rot=(0, s * (.35 + drop * 1.6), 0))
        for z in (0, .09): tube([F(s * .36, -.84, -.27 - z), F(s * .75, -.92, -.24 - z * 1.8), F(s * 1.12, -.80, -.21 - z * 2.8)], [.008, .006, .002], white)
    n = ball(F(0, -.945, -.15), (.115, .075, .08), pink); tube([F(0, -.955, -.21), F(0, -.955, -.30)], .015, line)
    if mood == 'joy' or (mood == 'calm' and not (over or dry or lazy)):
        ball(F(0, -.865, -.385), (.15, .075, .115), mat('mouth', (.25, .02, .04), .6)); ball(F(0, -.90, -.43), (.095, .055, .06), tongue)
        tube([F(-.20, -.925, -.285), F(-.10, -.945, -.33), F(0, -.95, -.295), F(.10, -.945, -.33), F(.20, -.925, -.285)], .018, line)
    elif dry: tube([F(-.17, -.915, -.335), F(0, -.945, -.30), F(.17, -.915, -.335)], .018, line); tube([F(.02, -.90, -.31), F(.03, -.965, -.40), F(.03, -.955, -.54)], [.07, .085, .07], tongue)
    elif over: tube([F(-.10, -.935, -.345), F(-.03, -.95, -.315), F(.04, -.95, -.345), F(.11, -.935, -.315)], .019, line)
    else: tube([F(-.14, -.93, -.305), F(-.07, -.945, -.335), F(0, -.95, -.30), F(.07, -.945, -.335), F(.14, -.93, -.305)], .018, line)
    if over:
        for s in (-1, 1): ball(F(s * .64, -.68, -.20), (.15, .06, .10), mat('blush', (.95, .38, .42), .9), rot=(0, 0, s * .6))
    # Шарф
    bpy.ops.mesh.primitive_torus_add(major_radius=.56, minor_radius=.155, location=(0, -.06, 1.66 + slump * .7), rotation=(.10, 0, 0), major_segments=64, minor_segments=24); t = bpy.context.object; t.scale = (1.14, 1.06, .95); t.data.materials.append(red); bpy.ops.object.shade_smooth()
    w = red.node_tree; wv = w.nodes.new('ShaderNodeTexWave'); wv.inputs['Scale'].default_value = 9; wv.inputs['Distortion'].default_value = 1; bm = w.nodes.new('ShaderNodeBump'); bm.inputs['Strength'].default_value = .5; bm.inputs['Distance'].default_value = .03; w.links.new(wv.outputs['Fac'], bm.inputs['Height']); w.links.new(bm.outputs['Normal'], w.nodes['Principled BSDF'].inputs['Normal'])
    for i, (x, z) in enumerate([(.30, 1.02), (.50, 1.12)]):
        y = -.62 * (1 + (fat - 1) * .5); o = tube([(.34, -.60, 1.60 + slump * .7), (.36 + x * .2, y - .08, 1.36), (.22 + x * .6, y - .10 * fat, z)], [.13, .125, .15], red); o.scale = (1, 1, 1)
    if hat: # мягкий колпак: один цвет, плавный сгиб
        tube([F(.02, .02, .74), F(.06, .03, 1.16), F(.34, 0, 1.46), F(.72, -.08, 1.34), F(.90, -.14, 1.02)], [.60, .44, .28, .17, .09], mat('cap', (.56, .008, .016), .85))['hat'] = 1; ball(F(.92, -.15, .92), .19, fluff)['hat'] = 1
        bpy.ops.mesh.primitive_torus_add(major_radius=.56, minor_radius=.155, location=F(.02, .02, .80), rotation=(.06, .04, 0), major_segments=64, minor_segments=24); q = bpy.context.object; q.data.materials.append(fluff); q['hat'] = 1; bpy.ops.object.shade_smooth()
        tx = bpy.data.textures.new('n', 'CLOUDS'); tx.noise_scale = .09
        for o in (q,): s = o.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = 2; d = o.modifiers.new('d', 'DISPLACE'); d.texture = tx; d.strength = .07
    # Миска с водой
    bw = mat('bowl', (.05, .30, .48), .25, 1); bx = -1.42; 
    o = ball((bx, -.95, .24), (.44, .44, .36), bw); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.bisect(plane_co=(bx, 0, .36), plane_no=(0, 0, 1), clear_outer=True); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.bisect(plane_co=(bx, 0, .02), plane_no=(0, 0, 1), clear_inner=True, use_fill=True); bpy.ops.object.mode_set(mode='OBJECT'); s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .05; s.offset = -1
    if not dry: wt = mat('water', (.20, .62, .86), .04, 1); bpy.ops.mesh.primitive_cylinder_add(radius=.395, depth=.02, location=(bx, -.95, .315), vertices=64); bpy.context.object.data.materials.append(wt)
    # Свет, камера
    bpy.ops.mesh.primitive_plane_add(size=40); g = bpy.context.object; g.is_shadow_catcher = True
    if ONLY:
        for o in list(bpy.data.objects):
            if o.type != 'LIGHT' and not o.get('hat'): bpy.data.objects.remove(o)
    def area(loc, size, e, col): bpy.ops.object.light_add(type='AREA', location=loc); l = bpy.context.object; l.data.size = size; l.data.energy = e; l.data.color = col; l.rotation_euler = (Vector((0, 0, 1.5)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    area((-4, -5, 6), 4, 560, (1, .95, .88)); area((5, -4, 3), 5, 170, (.75, .86, 1)); area((2.5, 5, 5), 3, 620, (.8, .9, 1))
    sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True; sc.world.node_tree.nodes['Background'].inputs[0].default_value = (.80, .88, 1, 1); sc.world.node_tree.nodes['Background'].inputs[1].default_value = .55
    bpy.ops.object.camera_add(location=(0, -12, 2.55)); cam = bpy.context.object; cam.data.lens = 81; cam.rotation_euler = (Vector((.06, 0, 1.76)) - cam.location).to_track_quat('-Z', 'Y').to_euler(); sc.camera = cam
    if ONLY: cam.location.z = 3.4; cam.data.lens = 200; cam.rotation_euler = (Vector((.30, 0, 3.45)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    r = sc.render; r.engine = 'CYCLES'; r.resolution_x = r.resolution_y = SIZE; r.film_transparent = True; sc.cycles.samples = SPP; sc.cycles.use_denoising = True;  sc.cycles.max_bounces = 6; r.threads_mode = 'FIXED'; r.threads = 3; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - High Contrast'; sc.view_settings.exposure = -.05; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'
for job in sys.argv[5:]:
    name, fl = job.split(':'); ONLY = 'H' in fl; build('joy' if 'j' in fl else 'sleep' if 's' in fl else 'calm', 'o' in fl, 'd' in fl, 'l' in fl, 'h' in fl or ONLY); bpy.context.scene.render.filepath = f'{OUT}/{name}.png'; bpy.ops.render.render(write_still=True); print('готово', name, flush=True)
