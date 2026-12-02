attribute vec3 nrm;
attribute vec4 col;
varying vec3 vN; varying vec4 vCol; varying vec3 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz; vN = nrm; vCol = col;
  gl_Position = projectionMatrix * viewMatrix * w;
}
