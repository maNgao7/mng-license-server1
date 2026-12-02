shader_type spatial;
render_mode unshaded, cull_back, depth_draw_never, shadows_disabled;
varying vec3 puff_position;

float hash3(vec3 p) {
	return fract(sin(dot(p, vec3(17.13, 113.7, 37.71))) * 43758.5453);
}

float noise3(vec3 p) {
	vec3 i = floor(p);
	vec3 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x),
		mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
		mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x),
		mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
}

void vertex() {
	puff_position = VERTEX;
}

void fragment() {
	float facing = max(dot(normalize(NORMAL), normalize(VIEW)), 0.0);
	float edge = smoothstep(0.0, 0.7, facing);
	float cloud = noise3(puff_position * 3.2 + vec3(0.0, TIME * 1.5, 0.0));
	ALBEDO = COLOR.rgb * mix(0.72, 1.0, cloud);
	ALPHA = COLOR.a * edge * mix(0.40, 0.85, cloud);
}
