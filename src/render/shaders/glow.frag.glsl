varying float vA; varying vec3 vW; varying vec3 vC;
void main() {
  float r = length(gl_PointCoord - 0.5);
  float a = vA * smoothstep(0.5, 0.0, r) * (1.0 - fogF(vW));
  if (a < 0.01) discard;
  gl_FragColor = vec4(vC * 1.6, a);
}
