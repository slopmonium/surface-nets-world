varying float vA; varying vec3 vW;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float a = vA * pow(max(1.0 - length(d) * 2.0, 0.0), 1.6) * 1.25;
  if (a < 0.01) discard;
  vec3 c = light(toLin(vec3(0.80, 0.79, 0.77)), normalize(vec3(d.x * 0.5, 0.8, -d.y * 0.5)));
  gl_FragColor = vec4(finish(fog(c, vW)), a * (1.0 - fogF(vW)));
}
