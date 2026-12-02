uniform vec3 uPart0; uniform vec3 uPart2; uniform float uMode;
varying vec3 vW; varying vec3 vCol; varying float vPart;
void main() {
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
  vec3 alb = vPart < 0.5 ? uPart0 : vPart > 1.5 ? uPart2 : toLin(vCol);
  vec3 c = uMode == 4.0 ? alb * 4.0 : light(alb, n);
  if (uMode == 5.0 && vPart > 0.5 && vPart < 1.5) c = mix(c, alb * 2.1, 0.6);   // glowing caps, crystals, lantern lights
  gl_FragColor = vec4(finish(fog(c, vW)), 1.0);
}
