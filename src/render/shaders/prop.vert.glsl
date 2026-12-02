// Modes: 0 still, 1 sways, 2 waves (banner), 3 turns (sails), 4 flickers (flames), 5 part 1 glows, 6 walks (villagers)
attribute float part; attribute vec3 iPos; attribute vec3 iScale; attribute float iRot; attribute vec3 iCol;
uniform float uTime; uniform float uMode; uniform float uSway;
varying vec3 vW; varying vec3 vCol; varying float vPart;
void main() {
  vec3 p = position;
  float seed = iPos.x * 0.21 + iPos.z * 0.17;
  if (uMode == 2.0 && part > 0.5) {          // flag ripples more toward its free end
    float u = max(p.x, 0.0);
    p.z += sin(uTime * 3.2 - u * 1.8 + seed) * 0.22 * u;
    p.y += sin(uTime * 2.1 - u * 1.3 + seed) * 0.05 * u;
  }
  if (uMode == 3.0) {                        // sails turn about the hub
    float a = uTime * 0.6 + seed, c = cos(a), s = sin(a);
    p.xy = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  }
  if (uMode == 4.0) {                        // flames flicker
    p.y *= 0.75 + 0.35 * sin(uTime * 11.0 + seed + p.x * 5.0);
    p.xz *= 0.9 + 0.15 * sin(uTime * 7.0 + seed * 2.0);
  }
  vec3 sc = iScale, off = vec3(0.0);
  float rot = iRot;
  if (uMode == 6.0) {                        // villagers stroll back and forth along a street; legs swing as they go
    sc = vec3(iScale.x);
    float hw = iScale.z, moving = step(0.01, hw);
    float u = fract(uTime * 0.3 / max(hw, 0.5) + seed * 1.7);
    float w = u < 0.5 ? 4.0 * u - 1.0 : 3.0 - 4.0 * u;
    off = vec3(-sin(iRot), iScale.y, cos(iRot)) * (w * hw * moving);
    rot += moving * (u < 0.5 ? 0.0 : 3.14159);
    float st = uTime * 7.0 + seed * 5.0;
    if (part < 0.5 && position.y < 0.8) p.z += sin(st) * (0.8 - position.y) * 0.55 * sign(position.x) * moving;
    if (part > 0.5 && part < 1.5 && abs(position.x) > 0.3) p.z -= sin(st) * (1.45 - position.y) * 0.35 * sign(position.x) * moving;
    p.y += abs(sin(st)) * 0.05 * moving + sin(uTime * 1.5 + seed * 3.0) * 0.012;
  }
  p *= sc;
  float c = cos(rot), s = sin(rot);
  p.xz = vec2(c * p.x - s * p.z, s * p.x + c * p.z);
  float sway = sin(uTime * 1.3 + seed) * uSway * position.y * position.y;
  p.x += sway; p.z += sway * 0.6;
  vW = p + iPos.xyz + off; vCol = iCol; vPart = part;
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}
