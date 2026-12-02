extends TextureRect
## Render the view-model at output pixels, independently of the logical HUD size.
## A stretched SubViewportContainer otherwise draws 720p into a 1440p window.

@onready var view: SubViewport = $SubViewport

func _ready() -> void:
	expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	stretch_mode = TextureRect.STRETCH_SCALE
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR
	texture = view.get_texture()
	view.render_target_update_mode = SubViewport.UPDATE_WHEN_VISIBLE
	get_viewport().size_changed.connect(sync_output)
	sync_output()

func sync_output() -> void:
	var parent_view := get_viewport()
	# ViewportTexture.get_size() includes the canvas stretch transform again;
	# the native Window.size is the actual output size, including HiDPI pixels.
	var pixels := get_window().size
	view.size = pixels.max(Vector2i(2, 2))
	view.msaa_3d = parent_view.msaa_3d
	view.scaling_3d_scale = 1.0
	view.anisotropic_filtering_level = parent_view.anisotropic_filtering_level
