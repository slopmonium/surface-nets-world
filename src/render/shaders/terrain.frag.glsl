uniform vec3 uTint; uniform float uTintOn; uniform vec3 uDeepCol;
varying vec3 vN; varying vec4 vCol; varying vec3 vW;
float hash3f(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
void main() {
  // Block faces (flag in alpha) take a flat normal from screen-space derivatives.
  vec3 flatN = normalize(cross(dFdx(vW), dFdy(vW)));
  vec3 n = normalize(mix(normalize(vN), flatN, step(0.5, vCol.a)));
  vec3 alb = toLin(vCol.rgb);
  if (vCol.a > 0.5) {
    // A tone per block, and lines along block edges that fade out with distance:
    // mortar all round for stone, horizontal courses for timber, tiles, thatch and plaster.
    vec3 bp = vW + 0.5, an = abs(flatN), fw = fwidth(bp), f = abs(fract(bp) - 0.5);
    float stone = step(0.9, vCol.a), hb = hash3f(floor(bp - flatN * 0.5));
    alb *= mix(0.95 + 0.08 * hb, 0.84 + 0.3 * hb, stone);
    float e = 0.0;
    if (an.y < 0.5) e = max(e, smoothstep(0.455 - fw.y, 0.455, f.y));
    if (stone > 0.5 && an.x < 0.5) e = max(e, smoothstep(0.455 - fw.x, 0.455, f.x));
    if (stone > 0.5 && an.z < 0.5) e = max(e, smoothstep(0.455 - fw.z, 0.455, f.z));
    alb *= 1.0 - 0.4 * e * clamp(1.0 - max(max(fw.x, fw.y), fw.z) * 2.5, 0.0, 1.0);
  }
  // Cobbles on town streets and squares (alpha ~0.06): offset courses of stones with dark joints, fading with distance.
  float cob = step(0.035, vCol.a) * (1.0 - step(0.09, vCol.a));
  if (cob > 0.0) {
    vec2 q = vW.xz * vec2(1.45, 1.9);
    q.x += 0.5 * mod(floor(q.y), 2.0);
    vec2 cf = abs(fract(q) - 0.5), fq = fwidth(q);
    float joint = max(smoothstep(0.5 - 0.09 - fq.x, 0.5 - 0.02, cf.x), smoothstep(0.5 - 0.12 - fq.y, 0.5 - 0.03, cf.y));
    float near = clamp(1.0 - max(fq.x, fq.y) * 1.6, 0.0, 1.0) * smoothstep(0.035, 0.06, vCol.a);
    alb *= mix(1.0, mix(0.86 + 0.26 * hash3f(vec3(floor(q), 3.0)), 0.55, joint), near);
  }
  float depth = uWater - vW.y;
  if (depth > 0.0) alb = mix(alb, uDeepCol, clamp(depth / 9.0, 0.0, 1.0) * 0.9);   // seabed fades into deep water
  alb = mix(alb, toLin(uTint) * (0.35 + 1.6 * dot(alb, vec3(0.3, 0.55, 0.15))), uTintOn);
  // Glow (lava, fae flowers, emberglass) rides in the colour alpha at ~0.4.
  float glow = smoothstep(0.08, 0.36, vCol.a) * (1.0 - step(0.45, vCol.a));
  vec3 c = fog(mix(light(alb, n), alb * 3.2, glow), vW);
  gl_FragColor = vec4(finish(c), 1.0);
}
