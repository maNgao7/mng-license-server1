shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled, depth_draw_opaque;
uniform float addition_pulse = 0.0;
uniform float latex_roughness = 0.23;
uniform float edge_light = 0.15;
void vertex() {
    float s = length(MODEL_MATRIX[0].xyz);
    float phase = INSTANCE_CUSTOM.a * 6.2831853;
    float tilt = 0.025*sin(phase) + 0.008*sin(TIME*0.8+phase);
    vec3 right = INV_VIEW_MATRIX[0].xyz*cos(tilt)+INV_VIEW_MATRIX[1].xyz*sin(tilt);
    vec3 up = INV_VIEW_MATRIX[1].xyz*cos(tilt)-INV_VIEW_MATRIX[0].xyz*sin(tilt);
    vec4 center = MODEL_MATRIX[3];
    // Tiny independent motion stays within the analytic hit/spacing margin.
    center.xyz += INV_VIEW_MATRIX[0].xyz*0.006*sin(TIME*0.7+phase);
    center.xyz += INV_VIEW_MATRIX[1].xyz*0.004*sin(TIME*0.9+phase*1.7);
    MODELVIEW_MATRIX = VIEW_MATRIX * mat4(vec4(right*s,0.0),vec4(up*s,0.0),vec4(INV_VIEW_MATRIX[2].xyz*s,0.0),center);
}
void fragment() {
    vec2 p = (UV-vec2(0.5))*2.0;
    float lower = max(p.y,0.0);
    float waist = 1.0-0.58*lower*lower*lower;
    float d = p.x*p.x/(waist*waist)+p.y*p.y;
    if(d>1.0) { discard; }
    vec3 n=normalize(vec3(p.x/waist,-p.y,sqrt(max(0.0,1.0-d))));
    float light=0.48+0.52*max(dot(n,normalize(vec3(-0.5,0.8,1.1))),0.0);
    float gloss=pow(max(dot(n,normalize(vec3(-0.35,0.55,1.5))),0.0),42.0);
    float edge=pow(1.0-n.z,3.0);
    ALBEDO=COLOR.rgb*light+vec3(0.88,0.96,1.0)*gloss*0.52+COLOR.rgb*edge*edge_light+COLOR.rgb*addition_pulse*0.1;
}
