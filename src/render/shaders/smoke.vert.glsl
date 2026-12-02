attribute float aPhase; attribute float aSeed; attribute float aSize;
uniform float uTime; uniform float uPixel;
varying float vA; varying vec3 vW;
void main() {
  float t = fract(uTime * 0.07 + aPhase + aSeed * 0.13);
  vec3 p = position;
  p.y += t * 30.0 * aSize;
  p.x += sin(aSeed * 6.28 + t * 4.0) * 1.2 * t + t * t * 9.0;
  p.z += cos(aSeed * 4.7 + t * 3.0) * t + t * t * 4.0;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_PointSize = clamp((2.2 + t * 10.0) * aSize * uPixel / max(-mv.z, 1.0), 1.5, 320.0);
  vA = smoothstep(0.0, 0.06, t) * pow(1.0 - t, 1.3) * 0.7;
  vW = p;
  gl_Position = projectionMatrix * mv;
}
