// Shared by every material: sky gradient, soft wrapped sun light, height-aware fog, filmic tone curve.
uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uZenith; uniform vec3 uMid; uniform vec3 uHorizon;
uniform vec3 uSkyAmb; uniform vec3 uGroundAmb; uniform float uFog; uniform float uFogK; uniform float uWater; uniform float uExposure; uniform vec3 uHaze;
vec3 toLin(vec3 c) { return pow(c, vec3(2.2)); }
vec3 finish(vec3 c) {
  c *= uExposure;
  c = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
  return pow(c, vec3(1.0 / 2.2));
}
vec3 skyCol(vec3 d) {
  float h = clamp(d.y, -1.0, 1.0);
  float u = max(h, 0.0);
  vec3 c = mix(mix(uHorizon, uMid, smoothstep(0.0, 0.22, u)), uZenith, smoothstep(0.12, 0.85, u));
  float s = max(dot(d, uSunDir), 0.0);
  c += uSunCol * (pow(s, 4.0) * 0.10 + pow(s, 32.0) * 0.22);
  if (h < 0.0) c = mix(c, uHorizon * 0.8, clamp(-h * 3.0, 0.0, 1.0));
  return c;
}
vec3 light(vec3 albedo, vec3 n) {
  float wrap = clamp((dot(n, uSunDir) + 0.25) / 1.25, 0.0, 1.0);
  vec3 amb = mix(uGroundAmb, uSkyAmb, 0.5 + 0.5 * n.y);
  return albedo * (amb + uSunCol * wrap * wrap);
}
float fogF(vec3 w) {
  float dist = length(w - cameraPosition);
  float low = exp(-max(w.y - uWater, 0.0) / 120.0);
  float k = dist * uFog * uFogK * (0.75 + 1.4 * low);
  return 1.0 - exp(-k * k);
}
vec3 fog(vec3 c, vec3 w) {
  vec3 v = normalize(w - cameraPosition);
  vec3 fc = skyCol(normalize(vec3(v.x, max(v.y, 0.0) * 0.25, v.z))) * uHaze;
  return mix(c, fc, fogF(w));
}
