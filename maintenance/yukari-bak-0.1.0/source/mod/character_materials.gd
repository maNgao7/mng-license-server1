extends RefCounted
## GLB carries linear COLOR_0 paint. Enable it explicitly after scene import.

static func apply(actor: Node3D) -> void:
	var painted: Dictionary = {}
	for mesh_node: MeshInstance3D in actor.find_children("*", "MeshInstance3D", true, false):
		if not mesh_node.mesh is ArrayMesh:
			continue
		for index in range(mesh_node.mesh.get_surface_count()):
			if not mesh_node.mesh.surface_get_format(index) & Mesh.ARRAY_FORMAT_COLOR:
				continue
			var material := mesh_node.mesh.surface_get_material(index) as StandardMaterial3D
			if material == null:
				continue
			if not painted.has(material):
				var copy := material.duplicate() as StandardMaterial3D
				copy.vertex_color_use_as_albedo = true
				copy.vertex_color_is_srgb = false
				painted[material] = copy
			mesh_node.set_surface_override_material(index, painted[material])
