uniform float uTime; uniform vec3 uWaterCol;
varying vec3 vW;
void main() {
  vec2 p = vW.xz; float t = uTime;
  vec2 g = 0.09 * vec2(cos(p.x * 0.09 + t * 0.8), cos(p.y * 0.11 + t * 0.6));
  g += 0.06 * cos(dot(p, vec2(0.8, 0.6)) * 0.23 + t * 1.3) * vec2(0.8, 0.6);
  g += 0.04 * cos(dot(p, vec2(-0.5, 0.86)) * 0.41 + t * 1.7) * vec2(-0.5, 0.86);
  g += 0.025 * cos(dot(p, vec2(0.97, -0.24)) * 0.83 + t * 2.3) * vec2(0.97, -0.24);
  float dist = length(vW - cameraPosition);
  g /= 1.0 + dist * 0.006;
  vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
  vec3 v = normalize(vW - cameraPosition);
  float fres = 0.03 + 0.97 * pow(1.0 - max(dot(-v, n), 0.0), 5.0);
  vec3 r = reflect(v, n); r.y = abs(r.y);
  vec3 body = uWaterCol * (uSkyAmb + uSunCol * 0.18);
  vec3 c = mix(body, skyCol(r), fres);
  c += uSunCol * pow(max(dot(r, uSunDir), 0.0), 260.0) * 3.5;
  c = fog(c, vW);
  gl_FragColor = vec4(finish(c), mix(0.6, 0.97, fres));
}
