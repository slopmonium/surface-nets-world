uniform float uTime;
varying vec3 vW;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
void main() {
  vec3 d = normalize(vW - cameraPosition);
  vec3 c = skyCol(d);
  float s = dot(d, uSunDir);
  c += uSunCol * smoothstep(0.99955, 0.9998, s) * 5.0;
  if (d.y > 0.0) {
    vec2 uv = d.xz / (d.y + 0.1) * 1.4 + vec2(uTime * 0.004, uTime * 0.0015);
    float cl = smoothstep(0.52, 0.8, fbm(uv)) * smoothstep(0.0, 0.2, d.y);
    vec3 lit = mix(uSkyAmb * 1.5 + uHorizon * 0.3, uSunCol * 0.55 + uHorizon * 0.6, 0.35 + 0.65 * pow(max(s, 0.0), 2.0));
    c = mix(c, lit, cl * 0.85);
  }
  gl_FragColor = vec4(finish(c), 1.0);
}
