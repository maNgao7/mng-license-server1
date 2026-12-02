shader_type spatial;
render_mode cull_back, specular_disabled, shadows_disabled;

// Godot 4 Compatibility: opaque, static, zero texture fetches or screen copies.
// Broad world-space variation stays quiet at the real 400/500 m camera ranges.
uniform vec4 grass_color : source_color = vec4(0.37, 0.46, 0.35, 1.0);
uniform vec4 rock_color : source_color = vec4(0.43, 0.46, 0.48, 1.0);
uniform vec4 warm_rock_color : source_color = vec4(0.56, 0.55, 0.51, 1.0);
uniform vec4 snow_color : source_color = vec4(0.83, 0.87, 0.87, 1.0);
uniform vec4 haze_color : source_color = vec4(0.67, 0.79, 0.85, 1.0);
uniform float haze_amount : hint_range(0.0, 0.6) = 0.15;
uniform float snow_height : hint_range(35.0, 180.0) = 66.0;
uniform float texture_strength : hint_range(0.0, 0.2) = 0.08;

varying vec3 terrain_position;
varying vec3 terrain_normal;

float mountain_hash(vec2 point) {
	vec3 p = fract(vec3(point.xyx) * 0.1031);
	p += dot(p, p.yzx + 33.33);
	return fract((p.x + p.y) * p.z);
}

float mountain_noise(vec2 point) {
	vec2 cell = floor(point);
	vec2 f = fract(point);
	f = f * f * (3.0 - 2.0 * f);
	return mix(
		mix(mountain_hash(cell), mountain_hash(cell + vec2(1.0, 0.0)), f.x),
		mix(mountain_hash(cell + vec2(0.0, 1.0)), mountain_hash(cell + vec2(1.0)), f.x), f.y);
}

void vertex() {
	// Geometry remains fixed; only the surface material varies with height/slope.
	terrain_position = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	terrain_normal = normalize(mat3(MODEL_MATRIX) * NORMAL);
}

void fragment() {
	vec3 point = terrain_position;
	float slope = 1.0 - clamp(normalize(terrain_normal).y, 0.0, 1.0);
	float broad = mountain_noise(point.xz * 0.036 + vec2(point.y * 0.015));
	vec2 grain_uv = point.xz * 0.23 + vec2(point.y * 0.11, -point.y * 0.08);
	float grain = mountain_noise(grain_uv);
	// Fade the smallest markings when their footprint is below a pixel.
	float grain_visibility = 1.0 - smoothstep(0.35, 1.2, length(fwidth(grain_uv)));
	float strata = mountain_noise(vec2(point.x * 0.04 + point.z * 0.023, point.y * 0.26 + broad * 1.8));
	float exposed_rock = smoothstep(0.14, 0.43, slope + (broad - 0.5) * 0.16);
	exposed_rock = max(exposed_rock, smoothstep(24.0, 65.0, point.y) * 0.6);
	vec3 stone = mix(rock_color.rgb, warm_rock_color.rgb, broad * 0.65);
	stone *= 1.0 + (strata - 0.5) * texture_strength;
	vec3 surface = mix(grass_color.rgb * (0.94 + broad * 0.12), stone, exposed_rock);
	surface *= 1.0 + (grain - 0.5) * texture_strength * grain_visibility;
	// Broken snow collects above an uneven snowline on shelves, leaving cliffs
	// exposed. Foothills use a snowline higher than their tallest summit.
	float snowline = snow_height + (broad - 0.5) * 14.0 + (grain - 0.5) * 3.0 * grain_visibility;
	float snow = smoothstep(snowline, snowline + 7.0, point.y);
	snow *= 1.0 - smoothstep(0.35, 0.66, slope);
	surface = mix(surface, snow_color.rgb, snow * 0.9);
	// A small unlit atmospheric contribution separates the three ranges under
	// the existing daylight/fog and buries their toes into the distant horizon.
	float haze = clamp(haze_amount + (1.0 - smoothstep(0.0, 28.0, point.y)) * 0.12, 0.0, 0.6);
	ALBEDO = surface * (1.0 - haze);
	EMISSION = haze_color.rgb * haze;
	ROUGHNESS = 0.96;
	SPECULAR = 0.0;
}
