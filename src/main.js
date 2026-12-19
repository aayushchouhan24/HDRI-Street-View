import './styles.css'
import * as THREE from 'three'
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader'

// Street-view walk through HDRI panoramas: drag to look, scroll to zoom,
// W/S, arrow keys or the on-screen arrows to step between spots (crossfade + push-in).
const HDRI = (name) => `https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/${name}_1k.hdr`
const spots = [
  { name: 'Warm restaurant', url: HDRI('warm_restaurant') },
  { name: 'Warm bar', url: HDRI('warm_bar') },
  { name: 'Street', url: HDRI('urban_street_01') },
  { name: 'Alley', url: HDRI('urban_alley_01') },
]

const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.1, 1000)
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.toneMapping = THREE.ACESFilmicToneMapping
document.body.appendChild(renderer.domElement)

const material = new THREE.ShaderMaterial({
  uniforms: { uA: { value: null }, uB: { value: null }, uMix: { value: 0 }, uPush: { value: 0 } },
  side: THREE.BackSide,
  depthWrite: false,
  vertexShader: /* glsl */ `
    varying vec3 vDir;
    void main() {
      vDir = normalize(position);
      gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D uA, uB;
    uniform float uMix, uPush;
    varying vec3 vDir;
    vec2 equirect(vec3 d) { return vec2(atan(d.z, d.x) / 6.2831853 + .5, asin(clamp(d.y, -1., 1.)) / 3.1415926 + .5); }
    void main() {
      // the outgoing spot zooms toward the view direction while the next one fades in
      vec3 d = normalize(vDir);
      vec3 fwd = vec3(0., 0., -1.);
      vec3 da = normalize(mix(d, fwd, uPush * .35));
      vec4 a = texture2D(uA, equirect(da));
      vec4 b = texture2D(uB, equirect(d));
      gl_FragColor = vec4(mix(a.rgb, b.rgb, uMix), 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
})
const sphere = new THREE.Mesh(new THREE.SphereGeometry(100, 64, 32), material)
scene.add(sphere)

// UI
const ui = document.createElement('div')
ui.className = 'ui'
ui.innerHTML = `
  <div class="title"><span data-name></span><small data-count></small></div>
  <button class="nav prev" aria-label="Previous spot">&#8592;</button>
  <button class="nav next" aria-label="Next spot">&#8594;</button>
  <div class="hint">Drag to look · scroll to zoom · W/S or arrows to walk</div>
  <div class="loading" data-loading>Loading…</div>`
document.body.append(ui)
const $ = (s) => ui.querySelector(s)

const loader = new RGBELoader()
const cache = new Map()
const load = (i) => {
  if (!cache.has(i)) cache.set(i, loader.loadAsync(spots[i].url).then((t) => { t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; return t }))
  return cache.get(i)
}

let current = 0
let busy = false
const label = () => {
  $('[data-name]').textContent = spots[current].name
  $('[data-count]').textContent = `${current + 1} / ${spots.length}`
}

async function go(step) {
  if (busy) return
  busy = true
  const next = (current + step + spots.length) % spots.length
  $('[data-loading]').hidden = false
  const tex = await load(next)
  $('[data-loading]').hidden = true
  material.uniforms.uB.value = tex
  const start = performance.now(), dur = 900
  await new Promise((done) => {
    const step = (now) => {
      const t = Math.min(1, (now - start) / dur), e = t * t * (3 - 2 * t)
      material.uniforms.uMix.value = e
      material.uniforms.uPush.value = e
      t < 1 ? requestAnimationFrame(step) : done()
    }
    requestAnimationFrame(step)
  })
  material.uniforms.uA.value = tex
  material.uniforms.uMix.value = material.uniforms.uPush.value = 0
  current = next
  label()
  load((current + 1) % spots.length) // warm the next spot
  busy = false
}

// Look around
let yaw = 0, pitch = 0, vYaw = 0, vPitch = 0, dragging = false, lx = 0, ly = 0
const el = renderer.domElement
el.addEventListener('pointerdown', (e) => { dragging = true; lx = e.clientX; ly = e.clientY; el.setPointerCapture(e.pointerId) })
el.addEventListener('pointerup', () => (dragging = false))
el.addEventListener('pointermove', (e) => {
  if (!dragging) return
  const k = camera.fov / innerHeight * 0.0175
  vYaw = (e.clientX - lx) * k; vPitch = (e.clientY - ly) * k
  lx = e.clientX; ly = e.clientY
})
el.addEventListener('wheel', (e) => {
  camera.fov = THREE.MathUtils.clamp(camera.fov + e.deltaY * 0.03, 30, 95)
  camera.updateProjectionMatrix()
}, { passive: true })
el.addEventListener('dblclick', () => go(1))
$('.prev').onclick = () => go(-1)
$('.next').onclick = () => go(1)
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase()
  if (k === 'w' || k === 'arrowup' || k === 'arrowright') go(1)
  if (k === 's' || k === 'arrowdown' || k === 'arrowleft') go(-1)
})

const fit = () => {
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(innerWidth, innerHeight)
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
}
addEventListener('resize', fit)
fit()

renderer.setAnimationLoop(() => {
  yaw += vYaw; pitch = THREE.MathUtils.clamp(pitch + vPitch, -1.4, 1.4)
  vYaw *= dragging ? 0 : 0.92; vPitch *= dragging ? 0 : 0.92 // keep a little glide after release
  camera.rotation.set(pitch, yaw, 0, 'YXZ')
  renderer.render(scene, camera)
})

load(0).then((tex) => {
  material.uniforms.uA.value = material.uniforms.uB.value = tex
  $('[data-loading]').hidden = true
  label()
  load(1)
})
