// 3D hologram office: each staff member stands at a glowing desk around a central core.
// The page talks to it through window.Office3D (setAgents, setState, setLevel, onPick).
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x020a12, 0.028);
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);

const CYAN = new THREE.Color('#22d3ee');
const clock = new THREE.Clock();
let level = 0;
const agents = new Map(); // id -> { group, ring, beam, holo, label, state, color }
let pickCb = () => {};

// ---------- floor ----------
{
  const grid = new THREE.GridHelper(80, 80, 0x0e7490, 0x0b3a4c);
  grid.material.transparent = true; grid.material.opacity = 0.35;
  scene.add(grid);
  const glow = new THREE.Mesh(new THREE.CircleGeometry(30, 64), new THREE.MeshBasicMaterial({ color: 0x06364a, transparent: true, opacity: 0.35 }));
  glow.rotation.x = -Math.PI / 2; glow.position.y = 0.01; scene.add(glow);
}

// ---------- central core ----------
const core = new THREE.Group();
scene.add(core);
const coreBall = new THREE.Mesh(new THREE.IcosahedronGeometry(1.25, 2), new THREE.MeshBasicMaterial({ color: CYAN, wireframe: true, transparent: true, opacity: 0.55 }));
const coreInner = new THREE.Mesh(new THREE.SphereGeometry(0.8, 32, 32), new THREE.MeshBasicMaterial({ color: 0x0891b2, transparent: true, opacity: 0.35 }));
core.add(coreBall, coreInner);
const coreRings = [];
for (let i = 0; i < 3; i++) {
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.9 + i * 0.45, 0.018, 8, 128), new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.6 - i * 0.15 }));
  ring.rotation.x = Math.PI / 2 + (i - 1) * 0.35; ring.rotation.y = i * 0.6;
  core.add(ring); coreRings.push(ring);
}
core.position.y = 2.6;
// particles around the core
const pGeo = new THREE.BufferGeometry();
const P = 600, pos = new Float32Array(P * 3);
for (let i = 0; i < P; i++) {
  const r = 2.5 + Math.random() * 9, a = Math.random() * Math.PI * 2;
  pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = Math.random() * 6; pos[i * 3 + 2] = Math.sin(a) * r;
}
pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
const particles = new THREE.Points(pGeo, new THREE.PointsMaterial({ color: 0x67e8f9, size: 0.05, transparent: true, opacity: 0.7 }));
scene.add(particles);
const corePad = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.2, 64), new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.25, side: THREE.DoubleSide }));
corePad.rotation.x = -Math.PI / 2; corePad.position.y = 0.02; scene.add(corePad);

// ---------- hologram material (scanlines + flicker + rim) ----------
function holoMaterial(texture, color) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { map: { value: texture }, time: { value: 0 }, color: { value: new THREE.Color(color) }, boost: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D map; uniform float time; uniform vec3 color; uniform float boost; varying vec2 vUv;
      void main(){
        vec2 c = vUv - 0.5; float d = length(c); if (d > 0.5) discard;
        vec4 tex = texture2D(map, vUv);
        float lum = dot(tex.rgb, vec3(0.3,0.59,0.11));
        float scan = 0.75 + 0.25 * sin(vUv.y * 220.0 - time * 6.0);
        float flick = 0.92 + 0.08 * sin(time * 23.0 + vUv.y * 7.0);
        vec3 col = mix(tex.rgb, color * (0.35 + lum * 1.3), 0.45) * scan * flick;
        float rim = smoothstep(0.38, 0.5, d);
        col += color * rim * (1.2 + boost * 2.0);
        gl_FragColor = vec4(col, (0.88 - rim * 0.2) * (0.85 + boost * 0.15));
      }`,
  });
}

function initialsTexture(name, color) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 100, 20, 128, 128, 128);
  grad.addColorStop(0, color); grad.addColorStop(1, '#03141f');
  g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#02101b'; g.font = 'bold 120px Segoe UI, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(name || '?').slice(0, 1).toUpperCase(), 128, 140);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function labelSprite(name, title) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 160;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(3,20,31,0.78)'; g.strokeStyle = 'rgba(34,211,238,0.7)'; g.lineWidth = 3;
  g.beginPath(); g.roundRect(6, 6, 500, 148, 26); g.fill(); g.stroke();
  g.fillStyle = '#e6fbff'; g.font = 'bold 56px Segoe UI, sans-serif'; g.textAlign = 'center'; g.fillText(name, 256, 72);
  g.fillStyle = '#7aa3b8'; g.font = '34px Segoe UI, sans-serif'; g.fillText(title, 256, 122);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
  s.scale.set(2.2, 0.69, 1);
  return s;
}

function makeStation(a) {
  const color = a.color || '#22d3ee';
  const group = new THREE.Group();
  // desk: glowing edges
  const deskGeo = new THREE.BoxGeometry(1.8, 0.75, 0.8);
  const desk = new THREE.LineSegments(new THREE.EdgesGeometry(deskGeo), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85 }));
  desk.position.set(0, 0.38, 0.55);
  const deskTop = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.8), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.12, side: THREE.DoubleSide }));
  deskTop.rotation.x = -Math.PI / 2; deskTop.position.set(0, 0.76, 0.55);
  // a little monitor
  const mon = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.42), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, side: THREE.DoubleSide }));
  mon.position.set(0, 1.05, 0.75);
  // wireframe body
  const bodyMat = new THREE.MeshBasicMaterial({ color, wireframe: true, transparent: true, opacity: 0.45 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.7, 4, 10), bodyMat);
  body.position.set(0, 0.95, -0.1);
  // hologram face disc above the body
  const holo = new THREE.Mesh(new THREE.CircleGeometry(0.55, 48), holoMaterial(initialsTexture(a.name, color), color));
  holo.position.set(0, 2.15, -0.1);
  // platform ring and beam
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.12, 64), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02;
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.95, 2.6, 32, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false }));
  beam.position.y = 1.3;
  const label = labelSprite(a.name, a.titleShown || '');
  label.position.set(0, 3.0, -0.1);
  group.add(desk, deskTop, mon, body, holo, ring, beam, label);
  group.userData.id = a.id;
  for (const o of [desk, deskTop, mon, body, holo, ring]) o.userData.id = a.id;
  if (a.photo) {
    new THREE.TextureLoader().load(`/api/photo?id=${encodeURIComponent(a.id)}&v=${a.photo}`, t => {
      t.colorSpace = THREE.SRGBColorSpace; holo.material.uniforms.map.value = t;
    });
  }
  return { group, ring, beam, holo, body, label, state: null, color };
}

function layout() {
  const list = [...agents.values()];
  const n = list.length;
  const R = Math.max(5.2, n * 0.95);
  list.forEach((st, i) => {
    const ang = (i / Math.max(1, n)) * Math.PI * 2 + Math.PI / 2;
    st.group.position.set(Math.cos(ang) * R, 0, Math.sin(ang) * R);
    st.group.lookAt(0, 0, 0);
  });
  camDist = R * 2.35 + 7;
}

let camDist = 16, camAngle = 0, mouseX = 0, mouseY = 0;
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  // phones: step back so everyone fits
  camera.fov = w < 700 ? 58 : 42;
  // phones: the chat covers the lower part, so lift the scene into the upper half
  if (w < 1000) camera.setViewOffset(w, h, 0, h * 0.2, w, h); else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
window.addEventListener('pointermove', e => { mouseX = e.clientX / window.innerWidth - 0.5; mouseY = e.clientY / window.innerHeight - 0.5; });

// click / tap to pick a staff member
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
canvas.addEventListener('click', e => {
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hits = ray.intersectObjects([...agents.values()].flatMap(s => s.group.children), false);
  const id = hits.find(h => h.object.userData.id)?.object.userData.id;
  if (id) pickCb(id);
});

let selected = null;
function frame() {
  const t = clock.getElapsedTime();
  camAngle += 0.0009;
  const ca = camAngle + mouseX * 0.6;
  const dist = camDist * (window.innerWidth < 700 ? 1.3 : 1);
  camera.position.set(Math.sin(ca) * dist, dist * 0.62 - mouseY * 3, Math.cos(ca) * dist);
  camera.lookAt(0, 1.4, 0);
  coreBall.rotation.y = t * 0.25; coreBall.rotation.x = t * 0.1;
  coreRings.forEach((r, i) => { r.rotation.z = t * (0.3 + i * 0.15) * (i % 2 ? -1 : 1); });
  const pulse = 1 + level * 0.35 + Math.sin(t * 2) * 0.03;
  core.scale.setScalar(pulse);
  coreInner.material.opacity = 0.3 + level * 0.5;
  particles.rotation.y = t * 0.03;
  for (const st of agents.values()) {
    st.holo.lookAt(camera.position);
    st.holo.material.uniforms.time.value = t;
    const speaking = st.state === 'speaking', thinking = st.state === 'thinking';
    const sel = selected === st.group.userData.id;
    st.holo.material.uniforms.boost.value = speaking ? 0.6 + level : sel ? 0.35 : 0;
    st.beam.material.opacity = speaking ? 0.12 + level * 0.25 : thinking ? 0.06 + 0.05 * Math.sin(t * 8) : sel ? 0.05 : 0;
    st.ring.material.opacity = speaking ? 0.95 : thinking ? 0.55 + 0.4 * Math.sin(t * 10) : sel ? 0.9 : 0.5;
    const s = speaking ? 1 + level * 0.25 : 1;
    st.ring.scale.setScalar(s);
    st.holo.position.y = 2.15 + Math.sin(t * 1.6 + st.group.position.x) * 0.05;
    st.body.rotation.y = t * 0.4;
  }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

window.Office3D = {
  setAgents(list) {
    const keep = new Set(list.map(a => a.id));
    for (const [id, st] of agents) if (!keep.has(id)) { scene.remove(st.group); agents.delete(id); }
    for (const a of list) {
      const old = agents.get(a.id);
      const sig = [a.name, a.titleShown, a.color, a.photo].join('|');
      if (old && old.sig === sig) continue;
      if (old) scene.remove(old.group);
      const st = makeStation(a); st.sig = sig;
      agents.set(a.id, st); scene.add(st.group);
    }
    layout();
  },
  setState(id, state) { const st = agents.get(id); if (st) st.state = state; },
  setLevel(v) { level = v; },
  select(id) { selected = id; },
  onPick(cb) { pickCb = cb; },
};
resize();
requestAnimationFrame(frame);
window.dispatchEvent(new Event('office3d-ready'));
