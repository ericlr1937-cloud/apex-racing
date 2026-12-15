"""Bake CC0 Poly Haven glTF foliage in Blender 4.5. See README for the input layout."""
import sys
from random import Random
from pathlib import Path
import bpy
from mathutils import Vector


def render(root, species, views):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 8
    scene.cycles.max_bounces = 2
    scene.cycles.transparent_max_bounces = 14
    scene.cycles.use_denoising = False
    scene.render.film_transparent = True
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "Khronos PBR Neutral"
    scene.world = bpy.data.worlds.new("Skylight")
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (0.64, 0.77, 1, 1)
    bg.inputs["Strength"].default_value = 1.25
    folder = root / species
    bpy.ops.import_scene.gltf(filepath=str(folder / (species + ".gltf")))
    meshes = [o for o in scene.objects if o.type == "MESH"]
    if species == "shrub_03":
        # Fill the verge with mixed clumps; the glTF presents four single stems in a row.
        rng = Random(217)
        for i in range(180):
            plant = meshes[i % 4].copy()
            x = rng.uniform(-.25, 1.6)
            plant.location = (x, rng.uniform(-.34, .35), rng.uniform(-.075, 0))
            plant.rotation_euler.z = rng.uniform(0, 6.28)
            plant.scale *= rng.uniform(.42, 1.48) * (1 - .43 * abs(x - .68))
            scene.collection.objects.link(plant)
            meshes.append(plant)
        bpy.context.view_layer.update()
    # The Poly Haven GLTF uses JPEG base colours. Wire the separate cutout
    # map to exactly the same UV set so the twig cards don't cast rectangles.
    for mat in bpy.data.materials:
        if not mat.use_nodes or (species != "shrub_03" and "leaves" not in mat.name):
            continue
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
        color = bsdf.inputs["Base Color"].links[0].from_node
        alpha = nodes.new("ShaderNodeTexImage")
        alpha.image = bpy.data.images.load(str(folder / "alpha.jpg"))
        alpha.image.colorspace_settings.name = "Non-Color"
        if color.inputs["Vector"].is_linked:
            links.new(color.inputs["Vector"].links[0].from_socket, alpha.inputs["Vector"])
        links.new(alpha.outputs[0], bsdf.inputs["Alpha"])
        bsdf.inputs["Specular IOR Level"].default_value = .16
    bpy.ops.object.light_add(type="SUN", location=(-6, -4, 9))
    sun = bpy.context.object
    sun.rotation_euler = Vector((.63, .32, -.56)).to_track_quat("-Z", "Y").to_euler()
    sun.data.energy = 5.2
    sun.data.color = (1, .86, .61)
    sun.data.angle = .12
    bpy.ops.object.camera_add()
    camera = scene.camera = bpy.context.object
    camera.data.type = "ORTHO"
    for frame, direction in views:
        forward = Vector(direction).normalized()
        camera.rotation_euler = forward.to_track_quat("-Z", "Y").to_euler()
        orientation = camera.rotation_euler.to_matrix()
        bounds = [orientation.transposed() @ (obj.matrix_world @ Vector(c)) for obj in meshes for c in obj.bound_box]
        lo = Vector([min(v[k] for v in bounds) for k in range(3)])
        hi = Vector([max(v[k] for v in bounds) for k in range(3)])
        camera.location = orientation @ ((lo + hi) * .5) - forward * 35
        scene.render.resolution_x = 832
        scene.render.resolution_y = round(832 * (hi.y - lo.y) / (hi.x - lo.x))
        camera.data.ortho_scale = 1.025 * max(hi.x - lo.x, hi.y - lo.y)
        scene.render.filepath = str(root / (frame + ".png"))
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    directory = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
    render(directory, "shrub_03", [("hedge", (0, 1, -.06))])
    if "--hedge-only" not in sys.argv:
        render(directory, "island_tree_02", [("island", (0, 1, -.08))])
        render(directory, "tree_small_02", [("broadleaf", (0, 1, -.04)), ("canopy", (0, .16, -1))])
