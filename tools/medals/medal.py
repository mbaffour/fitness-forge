"""Renders the badge medals. Run through render.mjs, which makes the icon
images; needs Python 3.13 with `bpy` (Blender as a module) and numpy.

  python medal.py jobs.json     [[icon.png, metal, out.png], ...]

A medal is one height field: a raised rim with a reeded edge, a slightly dished
face, and the icon standing out of it. What is raised is polished metal; the
face is the same metal gone dark, so it sits on the app's graphite.
"""
import bpy, numpy as np, sys, math, json
from mathutils import Vector

SIZE, SAMPLES = 320, 40
METAL = {'bronze': ((.62,.29,.11), .30), 'silver': ((.62,.63,.65), .27), 'gold': ((.95,.60,.13), .22), 'platinum': ((.90,.95,1.0), .25)}
# The top tier gets an enamel face: next to silver, bare platinum reads as a duller coin.
ENAMEL = {'platinum': (.002, .032, .075)}

def render(icon, metal, out):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    img = bpy.data.images.load(f'{icon}'); w, h = img.size
    px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)[..., 0]
    def blur(a, k):
        ker = np.exp(-np.linspace(-2, 2, 2*k+1)**2); ker /= ker.sum()
        for ax in (0, 1): a = np.apply_along_axis(lambda m: np.convolve(m, ker, 'same'), ax, a)
        return a
    ic = blur(px, 7); ic = np.sqrt(np.clip((ic - .16) / .74, 0, 1))
    N = 640
    g = np.linspace(-1.02, 1.02, N); X, Y = np.meshgrid(g, g); R = np.hypot(X, Y); A = np.arctan2(Y, X)
    step = lambda r, a, b: (lambda t: t*t*(3-2*t))(np.clip((r - a) / (b - a), 0, 1))
    H = 0.10 * step(R, .80, .835) - 0.11 * step(R, .955, 1.0)            # raised rim, rolled edge
    H += 0.022 * np.clip(np.cos(A * 72), 0, 1) ** .5 * step(R, .85, .865) * (1 - step(R, .925, .94))  # reeding
    H += 0.018 * np.exp(-((R - .745) / .012) ** 2)                      # inner line
    H -= 0.035 * (1 - (R / .8) ** 2) * (R < .8)                         # dished face
    u = (X * .93 + 1) / 2 * (w - 1); v = (Y * .93 + 1) / 2 * (h - 1)
    IC = ic[np.clip(v, 0, h-1).astype(int), np.clip(u, 0, w-1).astype(int)] * (R < .74)
    H += 0.115 * IC
    M = np.clip(IC * 1.6, 0, 1) + step(R, .80, .82) + np.exp(-((R - .745) / .010) ** 2)
    idx = -np.ones(N*N, int); keep = (R.ravel() <= 1.0); idx[keep] = np.arange(keep.sum())
    V = np.stack([X.ravel()[keep], Y.ravel()[keep], H.ravel()[keep]], 1)
    q = np.arange(N*N).reshape(N, N); F = np.stack([q[:-1,:-1], q[:-1,1:], q[1:,1:], q[1:,:-1]], -1).reshape(-1, 4); F = idx[F]; F = F[(F >= 0).all(1)]
    me = bpy.data.meshes.new('m'); me.from_pydata(V.tolist(), [], F.tolist()); me.polygons.foreach_set('use_smooth', [True]*len(me.polygons)); ob = bpy.data.objects.new('m', me); sc.collection.objects.link(ob)
    mat = bpy.data.materials.new('m'); mat.use_nodes = True; n = mat.node_tree; bs = n.nodes['Principled BSDF']
    col, rough = METAL[metal]; bs.inputs['Base Color'].default_value = (*col, 1); bs.inputs['Metallic'].default_value = 1; bs.inputs['Roughness'].default_value = rough
    ao = n.nodes.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = .12; mix = n.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.inputs[6].default_value = (*[c*.16 for c in col], 1); mix.inputs[7].default_value = (*col, 1)
    pw = n.nodes.new('ShaderNodeMath'); pw.operation = 'POWER'; pw.inputs[1].default_value = 1.6; n.links.new(ao.outputs['AO'], pw.inputs[0]); n.links.new(pw.outputs[0], mix.inputs[0]); n.links.new(mix.outputs[2], bs.inputs['Base Color'])
    ns = n.nodes.new('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value = 60; bp = n.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .035; n.links.new(ns.outputs[0], bp.inputs['Height']); n.links.new(bp.outputs[0], bs.inputs['Normal'])
    at = me.attributes.new('raised', 'FLOAT', 'POINT'); at.data.foreach_set('value', np.clip(M.ravel()[keep], 0, 1).astype(np.float32))
    an = n.nodes.new('ShaderNodeAttribute'); an.attribute_name = 'raised'
    face = n.nodes.new('ShaderNodeMix'); face.data_type = 'RGBA'; face.inputs[6].default_value = (*ENAMEL.get(metal, [.010 + c*.018 for c in col]), 1); n.links.new(an.outputs['Fac'], face.inputs[0]); n.links.new(mix.outputs[2], face.inputs[7]); n.links.new(face.outputs[2], bs.inputs['Base Color'])
    rm = n.nodes.new('ShaderNodeMapRange'); rm.inputs['To Min'].default_value = .30 if metal in ENAMEL else .42; rm.inputs['To Max'].default_value = rough; n.links.new(an.outputs['Fac'], rm.inputs[0]); n.links.new(rm.outputs[0], bs.inputs['Roughness'])
    me.materials.append(mat)
    wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; bg = wd.node_tree.nodes['Background']; bg.inputs[0].default_value = (.09, .10, .12, 1); bg.inputs[1].default_value = 1
    def area(loc, sx, sy, e, c=(1,1,1)):
        l = bpy.data.lights.new('a', 'AREA'); l.shape = 'RECTANGLE'; l.size = sx; l.size_y = sy; l.energy = e; l.color = c; o = bpy.data.objects.new('a', l); o.location = loc
        o.rotation_euler = (-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o)
    area((-2.8, 3.4, 2.6), 3.6, 1.4, 420); area((3.6, 1.2, 1.6), .8, 4, 130, (.85,.92,1)); area((.6, -3.8, 1.5), 4, .6, 90, (1,.88,.74)); area((-.9, 1.5, 6.5), 3.4, 2.2, 185)
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 2.06; co = bpy.data.objects.new('c', cam); co.location = (0, 0, 5); sc.collection.objects.link(co); sc.camera = co
    sc.render.engine = 'CYCLES'; sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = True; sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = SIZE
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.filepath = out
    bpy.ops.render.render(write_still=True)

for job in json.load(open(sys.argv[1])):
    render(*job)
    print(job[2], flush=True)
