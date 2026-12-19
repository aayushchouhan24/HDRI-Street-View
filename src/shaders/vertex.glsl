varying vec2 vUv;
uniform float time;
void main() {
  vec3 pos = position;
  pos.y += sin(time);

  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);

  vUv = uv;
}