varying vec2 vUv;
uniform float time;
void main() {
  gl_FragColor = vec4(vUv,sin(time), 1.0);

  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}