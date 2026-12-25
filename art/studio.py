"""Cycles setup shared by every render: device, colour, lights and cameras."""
import math

import bpy
from mathutils import Vector

import kit


def gpu(scene):
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "CUDA", "HIP", "METAL", "ONEAPI"):
        try:
            prefs.compute_device_type = kind
        except TypeError:
            continue
        prefs.get_devices()
        found = [d for d in prefs.devices if d.type == kind]
        if found:
            for d in prefs.devices:
                d.use = d.type == kind
            scene.cycles.device = "GPU"
            return kind
    return "CPU"


def setup(scene, w, h, samples=128):
    scene.render.engine = "CYCLES"
    print("device", gpu(scene))
    c = scene.cycles
    c.samples, c.use_denoising, c.denoiser = samples, True, "OPENIMAGEDENOISE"
    c.use_adaptive_sampling, c.adaptive_threshold = True, 0.015
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces = 8, 5, 4
    c.sample_clamp_indirect = 6.0
    c.caustics_reflective = c.caustics_refractive = False
    scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = w, h, 100
    scene.render.use_persistent_data = True
    # Khronos Neutral is what three.js applies to the live models, so both halves match.
    scene.view_settings.view_transform = "Khronos PBR Neutral"


def sky(color, strength):
    world = bpy.context.scene.world
    world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs[0].default_value, bg.inputs[1].default_value = kit.rgb(color), strength


def light(kind, name, energy, color, loc=(0, 0, 0), target=None, coll=None, camera=False, **props):
    data = bpy.data.lights.new(name, kind)
    data.energy, data.color = energy, kit.rgb(color)[:3]
    for k, v in props.items():
        setattr(data, k, v)
    ob = kit.link(bpy.data.objects.new(name, data), coll)
    ob.location = loc
    if target is not None:
        ob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    ob.visible_camera = camera
    return ob


def sun(toward, energy, color, angle, coll=None):
    """toward: vector pointing at the sun."""
    return light("SUN", "Sun", energy, color, toward, (0, 0, 0), coll, angle=angle)


def camera(loc, target, lens=35, fstop=None, focus=None):
    cam = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera"))
    kit.link(cam)
    cam.location = loc
    cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    cam.data.lens, cam.data.clip_end = lens, 2000
    if fstop:
        cam.data.dof.use_dof, cam.data.dof.aperture_fstop = True, fstop
        cam.data.dof.focus_distance = focus or (Vector(target) - Vector(loc)).length
    bpy.context.scene.camera = cam
    return cam


def panorama(loc, yaw=0.0):
    """Equirectangular camera; the image centre looks along +Y turned by yaw."""
    cam = bpy.data.objects.new("Pano", bpy.data.cameras.new("Pano"))
    kit.link(cam)
    cam.location, cam.rotation_euler = loc, (math.pi / 2, 0, yaw)
    cam.data.type, cam.data.panorama_type = "PANO", "EQUIRECTANGULAR"
    cam.data.clip_end = 2000
    bpy.context.scene.camera = cam
    return cam


def render(path, fmt="PNG", border=None, transparent=False):
    r = bpy.context.scene.render
    r.filepath, r.film_transparent = path, transparent
    r.image_settings.file_format = fmt
    if fmt == "PNG":
        r.image_settings.color_mode = "RGBA" if transparent else "RGB"
    r.use_border = r.use_crop_to_border = border is not None
    if border:
        r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = border
    bpy.ops.render.render(write_still=True)
