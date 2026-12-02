shader_type spatial;
render_mode cull_back, shadows_disabled;

varying float exposure;

void vertex() {
	// Inward-facing rubber receives less sky fill between adjacent balloons.
	exposure = smoothstep(-0.9, 0.45, dot(NORMAL, INSTANCE_CUSTOM.rgb * 2.0 - 1.0));
}

void fragment() {
	float facing = clamp(dot(normalize(NORMAL), normalize(VIEW)), 0.0, 1.0);
	float rim = pow(1.0 - facing, 2.7);
	vec3 reflection = mat3(INV_VIEW_MATRIX) * reflect(-normalize(VIEW), normalize(NORMAL));
	// A broad reflected patch of sky and a little light carried through the
	// stretched edge of the latex; keep the center saturated in shadow.
	float sky_patch = smoothstep(0.84, 0.985, dot(reflection, normalize(vec3(-0.4, 0.84, 0.32))));
	ALBEDO = COLOR.rgb * (0.86 + 0.14 * facing) * mix(0.65, 1.0, exposure);
	EMISSION = COLOR.rgb * rim * 0.10 + vec3(0.58, 0.72, 0.86) * sky_patch * (0.045 + 0.10 * rim);
	ROUGHNESS = 0.265;
	SPECULAR = 0.50;
	CLEARCOAT = 0.18;
	CLEARCOAT_ROUGHNESS = 0.24;
}
