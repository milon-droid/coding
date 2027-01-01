"""Фон: горы, ели, домик. python scene.py <куда> <ширина> <сэмплы> winter|summer:day|night ..."""
import bpy, math, sys, random
from mathutils import Vector, noise
OUT, W, SPP = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
def mat(n, rgb, rough=.8, emit=0):
    m = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Roughness'].default_value = rough
    if emit: b.inputs['Emission Color'].default_value = (*rgb, 1); b.inputs['Emission Strength'].default_value = emit
    return m
def cone(loc, r1, r2, h, m, v=40, smooth=True):
    bpy.ops.mesh.primitive_cone_add(vertices=v, radius1=r1, radius2=r2, depth=h, location=loc); o = bpy.context.object; o.data.materials.append(m)
    if smooth: bpy.ops.object.shade_auto_smooth(angle=.6)
    return o
def land(w, d, y0, n, f, colour, name):
    vs, fs = [], []
    for j in range(n + 1):
        for i in range(n + 1): x = (i / n - .5) * w; y = y0 + j / n * d; vs.append((x, y, f(x, y)))
    for j in range(n):
        for i in range(n): a = j * (n + 1) + i; fs.append((a, a + 1, a + n + 2, a + n + 1))
    me = bpy.data.meshes.new(name); me.from_pydata(vs, [], fs); me.update(); ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    for i, v in enumerate(me.vertices): ca.data[i].color = (*colour(v.co, v.normal), 1)
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); m = mat(name, (1, 1, 1), .85); a = m.node_tree.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; m.node_tree.links.new(a.outputs['Color'], m.node_tree.nodes['Principled BSDF'].inputs['Base Color']); me.materials.append(m); me.shade_smooth(); return o
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(max(0, min(1, (x - a) / (b - a))))
for job in sys.argv[4:]:
    season, hour = job.split(':'); winter, night = season == 'winter', hour == 'night'; bpy.ops.wm.read_factory_settings(use_empty=True); random.seed(11); sc = bpy.context.scene
    peaks = [(-17, 62, 23, 17), (3, 74, 29, 20), (21, 62, 21, 16), (-35, 68, 24, 18), (38, 70, 24, 18)]
    def mount(x, y):
        h = max(pz * max(0, 1 - math.hypot((x - px) * .95, y - py) / pr) ** .92 for px, py, pz, pr in peaks); return h * (1 + .30 * noise.noise(Vector((x, y, 0)) * .16)) + (1.7 * abs(noise.noise(Vector((x, y, 3)) * .30)) + .6 * noise.noise(Vector((x, y, 5)) * .85)) * min(1, h / 3) - .5
    rock, snow = (.16, .21, .30), (.90, .94, 1)
    def mc(c, n):
        line = (1.5 if winter else 11) + 2.2 * noise.noise(c * .5); k = sm(line - 1, line + 1.6, c.z) * sm(.46, .66, n.z + .18 * noise.noise(c * 1.1)); base = rock if winter else tuple(a + (b - a) * sm(10, 3, c.z) for a, b in zip(rock, (.10, .22, .09))); return tuple(a + (b - a) * k for a, b in zip(base, snow))
    land(110, 46, 42, 260, mount, mc, 'mount')
    hill = lambda x, y: .9 * noise.noise(Vector((x, y, 9)) * .11) * sm(2, 12, y) + 2.6 * sm(12, 40, y) * (.6 + .5 * noise.noise(Vector((x * .05, y * .03, 2)))) + .05 * noise.noise(Vector((x, y, 1)) * .9)
    g1, g2 = ((.86, .91, .98), (.93, .96, 1)) if winter else ((.13, .34, .05), (.30, .50, .09))
    land(120, 62, -14, 300, hill, lambda c, n: tuple(a + (b - a) * (.5 + .5 * noise.noise(c * .35)) for a, b in zip(g1, g2)), 'hill')
    green = mat('fir', (.016, .085, .055) if winter else (.018, .13, .045)); cap = mat('cap', (.93, .96, 1)); trunk = mat('trunk', (.13, .06, .03))
    for _ in range(95):
        y = random.uniform(13, 40); x = random.uniform(-.60, .60) * (y + 8)
        if y < 20 and x < -3 or (y < 17 and abs(x) < 3): continue
        z = hill(x, y); k = random.uniform(.75, 1.35); cone((x, y, z + .2 * k), .13 * k, .11 * k, .6 * k, trunk, 10)
        for i, (r, h, zz) in enumerate([(.95, 1.35, .95), (.76, 1.2, 1.65), (.54, 1.05, 2.3)]):
            cone((x, y, z + zz * k), r * k, .02, h * k, green, 18)
            if winter: cone((x, y, z + (zz + .22) * k), r * .70 * k, .01, h * .82 * k, cap, 18)
    # бревенчатый домик
    yx, yy = -7.9, 11.5; z = hill(yx, yy) - .05; R = 1.7; log = mat('log', (.34, .15, .055), .7); roof = mat('roof', (.11, .20, .24) if not winter else (.16, .09, .06)); trim = mat('trim', (.86, .83, .76)); wood = mat('wood', (.16, .055, .02)); stone = mat('stone', (.30, .31, .34)); pane = mat('glow', (1, .50, .14), .5, 6) if night else mat('pane', (.30, .52, .66), .2)
    dr = Vector((.42, -1, 0)).normalized(); ang = math.atan2(dr.y, dr.x) + math.pi / 2; ca, sa = math.cos(ang), math.sin(ang); at = lambda x, y, h: (yx + x * ca - y * sa, yy + x * sa + y * ca, z + h)
    def box(x, y, h, sx, sy, sz, m, tilt=0): bpy.ops.mesh.primitive_cube_add(size=1, location=at(x, y, h), rotation=(0, tilt, ang)); q = bpy.context.object; q.scale = (sx, sy, sz); q.data.materials.append(m); return q
    LW, LD, LH = 2.1, 1.55, 1.9
    box(0, 0, LH / 2, LW * 2, LD * 2, LH, log)
    for i in range(7):
        for side in (-1, 1):
            bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=.15, depth=LW * 2 + .5, location=at(0, side * LD, .14 + i * .27), rotation=(0, math.pi / 2, ang)); bpy.context.object.data.materials.append(log); bpy.ops.object.shade_auto_smooth()
            bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=.15, depth=LD * 2 + .5, location=at(side * LW, 0, .27 + i * .27), rotation=(math.pi / 2, 0, ang)); bpy.context.object.data.materials.append(log); bpy.ops.object.shade_auto_smooth()
    gv = [at(x, y, h) for y in (-LD - .06, LD + .06) for x, h in ((-LW - .1, LH), (LW + .1, LH), (0, LH + 1.5))]; gm = bpy.data.meshes.new('gable'); gm.from_pydata(gv, [], [(0, 1, 2), (5, 4, 3), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)]); gm.materials.append(log); bpy.context.collection.objects.link(bpy.data.objects.new('gable', gm))
    ra = math.atan2(1.5, LW + .1); rl = math.hypot(1.5, LW + .1) + .5
    for side in (-1, 1):
        box(side * (LW + .55) / 2, 0, LH + .70, rl, LD * 2 + .9, .14, roof, side * ra)
        if winter: box(side * (LW + .45) / 2, 0, LH + .88, rl - .06, LD * 2 + .84, .26, cap, side * ra)
    box(-1.05, .3, LH + 1.35, .55, .55, 1.3, stone); box(-1.05, .3, LH + 2.03, .68, .68, .14, cap if winter else stone)
    box(0, -LD - .12, .72, .98, .12, 1.50, trim); box(0, -LD - .17, .70, .78, .12, 1.34, wood)
    for x in (-1.35, 1.35): box(x, -LD - .12, 1.05, .86, .12, .86, trim); box(x, -LD - .17, 1.05, .68, .12, .68, pane); box(x, -LD - .22, 1.05, .07, .10, .68, trim); box(x, -LD - .22, 1.05, .68, .10, .07, trim)
    box(0, -LD - .05, LH + .62, .56, .12, .56, trim, math.pi / 4); box(0, -LD - .10, LH + .62, .42, .12, .42, pane, math.pi / 4)
    if night: bpy.ops.object.light_add(type='POINT', location=Vector((yx, yy, z + 1)) + dr * (R + 1.2)); l = bpy.context.object.data; l.energy = 420; l.color = (1, .55, .2); l.shadow_soft_size = .5
    if not winter:
        cols = [mat('f%d' % i, c, .6) for i, c in enumerate([(.85, .04, .05), (.95, .60, .05), (.95, .9, .95), (.45, .15, .75)])]
        for _ in range(420): y = random.uniform(-3, 16); x = random.uniform(-.55, .55) * (y + 10); bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=random.uniform(.035, .07), location=(x, y, hill(x, y) + .09)); bpy.context.object.data.materials.append(random.choice(cols))
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; nt = w.node_tree; bg = nt.nodes['Background']; tc = nt.nodes.new('ShaderNodeTexCoord'); sp = nt.nodes.new('ShaderNodeSeparateXYZ'); cr = nt.nodes.new('ShaderNodeValToRGB'); nt.links.new(tc.outputs['Generated'], sp.inputs[0]); nt.links.new(sp.outputs['Z'], cr.inputs[0]); nt.links.new(cr.outputs[0], bg.inputs[0])
    lo, hi = ((.10, .17, .38), (.010, .025, .090)) if night else ((.98, .72, .55), (.20, .48, .86)) if winter else ((.72, .90, 1), (.10, .42, .90)); cr.color_ramp.elements[0].position = .02; cr.color_ramp.elements[0].color = (*lo, 1); cr.color_ramp.elements[1].position = .42; cr.color_ramp.elements[1].color = (*hi, 1); bg.inputs[1].default_value = .9 if night else 1
    if night:
        st = mat('star', (1, .97, .85), .5, 7)
        for _ in range(130): a = random.uniform(-.33, .33); e = random.uniform(.20, .62); d = 150; bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=random.choice([.11, .15, .24]), location=(math.sin(a) * d, math.cos(a) * d - 14, 3 + math.tan(e) * d)); bpy.context.object.data.materials.append(st)
        bpy.ops.mesh.primitive_uv_sphere_add(radius=4.2, location=(24, 130, 62), segments=48); bpy.context.object.data.materials.append(mat('moon', (1, .93, .74), .5, 3))
    bpy.ops.object.light_add(type='SUN', rotation=(math.radians(58), 0, math.radians(-48 if not night else 40))); l = bpy.context.object.data; l.energy = .55 if night else 3.6; l.color = (.55, .70, 1) if night else (1, .86, .70) if winter else (1, .96, .88); l.angle = .05
    bpy.ops.object.camera_add(location=(0, -14, 3.1)); cam = bpy.context.object; cam.data.lens = 34; cam.rotation_euler = (Vector((0, 20, 3.4)) - cam.location).to_track_quat('-Z', 'Y').to_euler(); cam.data.clip_end = 400; sc.camera = cam
    cam.data.dof.use_dof = True; cam.data.dof.focus_distance = 22; cam.data.dof.aperture_fstop = 1.2
    r = sc.render; r.engine = 'CYCLES'; r.resolution_x = W; r.resolution_y = round(W * 1.12); sc.cycles.samples = SPP; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 4; r.threads_mode = 'FIXED'; r.threads = 3; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - High Contrast'; sc.view_settings.exposure = .25 if night else 0; r.filepath = f'{OUT}/{season}-{hour}.png'; bpy.ops.render.render(write_still=True); print('готово', job, flush=True)
