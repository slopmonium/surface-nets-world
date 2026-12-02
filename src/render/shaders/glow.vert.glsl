attribute float aSeed; attribute float aType;
uniform float uTime; uniform float uPixel;
varying float vA; varying vec3 vW; varying vec3 vC;
void main() {
  vec3 p = position;
  float size;
  if (aType < 0.5) {                     // motes: slow orbits and bobbing, twinkling
    float a = aSeed * 6.283 + uTime * 0.25 * (0.5 + fract(aSeed * 3.1));
    float r = 1.5 + 7.0 * fract(aSeed * 7.31);
    p += vec3(cos(a) * r, 0.5 + 4.5 * fract(aSeed * 3.7) + sin(uTime * 1.3 + aSeed * 20.0) * 0.8, sin(a) * r);
    vA = 0.55 + 0.45 * sin(uTime * 2.6 + aSeed * 40.0);
    vC = mix(vec3(0.45, 1.0, 0.95), vec3(0.85, 0.55, 1.0), step(0.5, fract(aSeed * 5.0)));
    size = 0.42;
  } else {                               // embers: rise, drift downwind, fade
    float t = fract(uTime * 0.22 + aSeed * 3.17);
    p += vec3(sin(aSeed * 20.0 + t * 6.0) * 1.2 + t * t * 5.0, t * 16.0, cos(aSeed * 13.0 + t * 5.0) * 1.2);
    vA = (1.0 - t) * (0.7 + 0.3 * sin(uTime * 17.0 + aSeed * 50.0));
    vC = mix(vec3(1.0, 0.75, 0.3), vec3(1.0, 0.35, 0.1), t);
    size = 0.3;
  }
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_PointSize = clamp(size * uPixel / max(-mv.z, 1.0), 1.5, 26.0);
  vW = p;
  gl_Position = projectionMatrix * mv;
}
