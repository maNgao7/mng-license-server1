shader_type spatial;
render_mode cull_disabled, depth_prepass_alpha;

void fragment() {
	ALBEDO = COLOR.rgb;
	ROUGHNESS = 0.72;
	SPECULAR = 0.25;
	ALPHA = COLOR.a;
}
