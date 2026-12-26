// 3D virtual office (game-style): a round hall, glossy floor, a glowing core in the middle and
// every staff member as a character at their own desk. Talks to the page through window.Office3D.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const canvas = document.getElementById('scene');
const mobile = () => window.innerWidth < 700;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(mobile() ? 1.5 : 2, window.devicePixelRatio || 1));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = !mobile();
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x020911);
scene.fog = new THREE.Fog(0x020911, 30, 90);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.45, 0.4, 0.62);
composer.addPass(bloom);
composer.addPass(new OutputPass());

const CYAN = new THREE.Color('#22d3ee');
const clock = new THREE.Clock();
let level = 0, selected = null, pickCb = () => {};
const agents = new Map();

// ---------- lights ----------
scene.add(new THREE.HemisphereLight(0x8fd3ea, 0x0a1a24, 0.9));
const key = new THREE.DirectionalLight(0xe6faff, 2.0);
key.position.set(8, 16, 6); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 50 });
scene.add(key);
const coreLight = new THREE.PointLight(0x22d3ee, 40, 22, 1.6);
coreLight.position.set(0, 3, 0); scene.add(coreLight);

// ---------- hall ----------
const floor = new THREE.Mesh(new THREE.CircleGeometry(80, 96), new THREE.MeshStandardMaterial({ color: 0x06121b, metalness: 0.7, roughness: 0.28 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const grid = new THREE.PolarGridHelper(34, 24, 18, 96, 0x0e7490, 0x0a3346);
grid.position.y = 0.005; grid.material.transparent = true; grid.material.opacity = 0.35; scene.add(grid);
const wall = new THREE.Group(); scene.add(wall);
function buildWall(radius) {
  wall.clear();
  const n = 28;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(radius * 0.2, 7), new THREE.MeshStandardMaterial({ color: 0x0b2a3b, metalness: 0.4, roughness: 0.3, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
    panel.position.set(Math.cos(a) * radius, 3.5, Math.sin(a) * radius); panel.lookAt(0, 3.5, 0);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 7, 0.06), new THREE.MeshBasicMaterial({ color: i % 4 === 0 ? 0x67e8f9 : 0x0e7490 }));
    strip.position.set(Math.cos(a + Math.PI / n) * radius, 3.5, Math.sin(a + Math.PI / n) * radius);
    wall.add(panel, strip);
  }
  const top = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.05, 6, 160), new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
  top.rotation.x = Math.PI / 2; top.position.y = 7; wall.add(top);
  const base = top.clone(); base.position.y = 0.04; wall.add(base);
}

// ---------- core ----------
const core = new THREE.Group(); scene.add(core); core.position.y = 2.7;
const coreSphere = new THREE.Mesh(new THREE.SphereGeometry(0.9, 48, 48), new THREE.MeshStandardMaterial({ color: 0x0a3a4d, emissive: 0x22d3ee, emissiveIntensity: 1.2, metalness: 0.2, roughness: 0.2 }));
const coreWire = new THREE.Mesh(new THREE.IcosahedronGeometry(1.35, 2), new THREE.MeshBasicMaterial({ color: CYAN, wireframe: true, transparent: true, opacity: 0.45 }));
core.add(coreSphere, coreWire);
const coreRings = [0, 1, 2].map(i => {
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.9 + i * 0.45, 0.025, 8, 160), new THREE.MeshBasicMaterial({ color: i === 1 ? 0xfbbf24 : 0x22d3ee }));
  ring.rotation.set(Math.PI / 2 + (i - 1) * 0.4, i * 0.7, 0); core.add(ring); return ring;
});
const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.8, 0.5, 48), new THREE.MeshStandardMaterial({ color: 0x0b1f2c, metalness: 0.8, roughness: 0.25 }));
pedestal.position.y = 0.25; pedestal.castShadow = pedestal.receiveShadow = true; scene.add(pedestal);
const pedRing = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.04, 8, 96), new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
pedRing.rotation.x = Math.PI / 2; pedRing.position.y = 0.5; scene.add(pedRing);
const beamCore = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.2, 2.2, 32, 1, true), new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false }));
beamCore.position.y = 1.5; scene.add(beamCore);
// dust
const P = mobile() ? 300 : 700, pos = new Float32Array(P * 3);
for (let i = 0; i < P; i++) { const r = 2 + Math.random() * 16, a = Math.random() * 6.283; pos.set([Math.cos(a) * r, Math.random() * 7, Math.sin(a) * r], i * 3); }
const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0x67e8f9, size: 0.04, transparent: true, opacity: 0.6, depthWrite: false }));
scene.add(dust);

// ---------- characters ----------
function faceTexture(a) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 110, 20, 128, 128, 140);
  grad.addColorStop(0, a.color || '#22d3ee'); grad.addColorStop(1, '#06202d');
  g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#02101b'; g.font = 'bold 120px Segoe UI, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(a.name || '?').slice(0, 1).toUpperCase(), 128, 136);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function label(a) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 150;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(3,20,31,0.82)'; g.strokeStyle = a.color || '#22d3ee'; g.lineWidth = 4;
  g.beginPath(); g.roundRect(6, 6, 500, 138, 28); g.fill(); g.stroke();
  g.fillStyle = '#ffffff'; g.font = 'bold 56px Segoe UI, sans-serif'; g.textAlign = 'center'; g.fillText(a.name, 256, 70);
  g.fillStyle = '#9cc7d9'; g.font = '32px Segoe UI, sans-serif'; g.fillText(a.titleShown || '', 256, 116);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
  s.scale.set(2.1, 0.62, 1); return s;
}

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, metalness: 0.5, roughness: 0.35, ...extra });

function station(a) {
  const color = new THREE.Color(a.color || '#22d3ee');
  const g = new THREE.Group();
  const shadowy = o => { o.castShadow = true; o.receiveShadow = true; return o; };
  const plat = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.45, 0.12, 48), mat(0x0b1c27, { metalness: 0.8, roughness: 0.25 })));
  plat.position.y = 0.06;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.035, 8, 96), new THREE.MeshBasicMaterial({ color }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.13;
  const desk = shadowy(new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 0.85), mat(0x0e2533, { metalness: 0.6, roughness: 0.2 })));
  desk.position.set(0, 0.86, 0.62);
  const legL = shadowy(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.8, 0.7), mat(0x0a1a24))); legL.position.set(-0.88, 0.46, 0.62);
  const legR = legL.clone(); legR.position.x = 0.88;
  const edge = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.025, 0.02), new THREE.MeshBasicMaterial({ color })); edge.position.set(0, 0.86, 1.05);
  const mon = shadowy(new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.46, 0.04), mat(0x05121a)));
  mon.position.set(0, 1.22, 0.82); mon.rotation.x = -0.12;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.4), new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(0.8) }));
  screen.position.set(0, 1.22, 0.799); screen.rotation.set(-0.12, Math.PI, 0);
  const seat = shadowy(new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 0.6), mat(0x111b24))); seat.position.set(0, 0.55, -0.12);
  const back = shadowy(new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.75, 0.08), mat(0x111b24))); back.position.set(0, 0.95, -0.42);
  const body = new THREE.Group(); body.position.set(0, 0.6, -0.12);
  const suit = mat(0x1a2a36, { roughness: 0.6, metalness: 0.2 });
  const torso = shadowy(new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.42, 6, 16), suit)); torso.position.y = 0.48;
  const trim = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.018, 6, 40), new THREE.MeshBasicMaterial({ color })); trim.rotation.x = Math.PI / 2; trim.position.y = 0.3;
  const armL = shadowy(new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.42, 4, 10), suit)); armL.position.set(-0.33, 0.5, 0.18); armL.rotation.x = -1.1;
  const armR = armL.clone(); armR.position.x = 0.33;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.1, 12), mat(0xd9b38c, { metalness: 0, roughness: 0.7 })); neck.position.y = 0.83;
  const headMat = new THREE.MeshStandardMaterial({ map: faceTexture(a), roughness: 0.55, metalness: 0.05, emissive: 0x111111 });
  const headGeo = new THREE.SphereGeometry(0.23, 40, 40);
  headGeo.rotateY(-Math.PI / 2); // put the middle of the photo on +z, so lookAt() shows the face
  const head = shadowy(new THREE.Mesh(headGeo, headMat)); head.position.y = 1.08;
  body.add(torso, trim, armL, armR, neck, head);
  body.scale.setScalar(1.25);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.3, 3, 32, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
  beam.position.y = 1.6;
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.015, 6, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }));
  halo.rotation.x = Math.PI / 2; halo.position.set(0, 2.3, -0.12);
  const tag = label(a); tag.position.set(0, 2.85, -0.12);
  const lamp = new THREE.PointLight(color, 0, 4, 2); lamp.position.set(0, 2.2, 0.2);
  g.add(plat, ring, desk, legL, legR, edge, mon, screen, seat, back, body, beam, halo, tag, lamp);
  g.traverse(o => { o.userData.id = a.id; });
  if (a.photo) {
    new THREE.TextureLoader().load(`/api/photo?id=${encodeURIComponent(a.id)}&v=${a.photo}`, t => {
      t.colorSpace = THREE.SRGBColorSpace; headMat.map = t; headMat.needsUpdate = true;
    });
  }
  return { g, ring, beam, halo, body, head, armL, armR, lamp, screen, state: null, phase: Math.random() * 6 };
}

let camDist = 18, camAngle = 0.3, mx = 0, my = 0, R = 7;
function layout() {
  const list = [...agents.values()];
  const n = list.length;
  R = Math.max(6, n * 1.05);
  list.forEach((st, i) => {
    const ang = (i / Math.max(1, n)) * Math.PI * 2 + Math.PI / 2;
    st.g.position.set(Math.cos(ang) * R, 0, Math.sin(ang) * R);
    st.g.lookAt(0, 0, 0);
  });
  camDist = R * 2.1 + 6;
  buildWall(camDist * 1.3 + 6); // the camera stays inside the hall
}

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false); composer.setSize(w, h); bloom.setSize(w, h);
  camera.aspect = w / h; camera.fov = w < 700 ? 58 : 42;
  if (w < 1000) camera.setViewOffset(w, h, 0, h * 0.2, w, h); else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
window.addEventListener('pointermove', e => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; });

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
canvas.addEventListener('click', e => {
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects([...agents.values()].map(s => s.g), true).find(h => h.object.userData.id);
  if (hit) pickCb(hit.object.userData.id);
});

function frame() {
  const t = clock.getElapsedTime();
  camAngle += 0.0008;
  const ca = camAngle + mx * 0.5, dist = camDist * (mobile() ? 1.3 : 1);
  camera.position.set(Math.sin(ca) * dist, dist * 0.55 - my * 3, Math.cos(ca) * dist);
  camera.lookAt(0, 1.5, 0);
  coreWire.rotation.y = t * 0.3; coreWire.rotation.x = t * 0.12;
  coreRings.forEach((r, i) => { r.rotation.z = t * (0.35 + i * 0.12) * (i % 2 ? -1 : 1); });
  core.position.y = 2.7 + Math.sin(t * 1.2) * 0.08;
  core.scale.setScalar(1 + level * 0.3);
  coreSphere.material.emissiveIntensity = 0.8 + level * 2.2 + Math.sin(t * 2) * 0.15;
  coreLight.intensity = 35 + level * 60;
  beamCore.material.opacity = 0.03 + level * 0.12;
  dust.rotation.y = t * 0.02;
  for (const st of agents.values()) {
    const speaking = st.state === 'speaking', thinking = st.state === 'thinking', sel = selected === st.g.userData.id;
    const p = st.phase;
    st.body.position.y = 0.6 + Math.sin(t * 1.6 + p) * 0.012;
    st.head.lookAt(camera.position); // faces always turn to the viewer
    st.head.rotateZ(speaking ? Math.sin(t * 9) * 0.06 : Math.sin(t * 0.7 + p) * 0.04);
    st.head.position.y = 1.08 + (speaking ? Math.abs(Math.sin(t * 12)) * 0.02 * (1 + level * 3) : 0);
    st.armL.rotation.x = -1.1 + (thinking ? Math.sin(t * 14) * 0.15 : 0);
    st.armR.rotation.x = -1.1 + (thinking ? Math.sin(t * 14 + 1.5) * 0.15 : 0);
    st.beam.material.opacity = speaking ? 0.1 + level * 0.25 : thinking ? 0.05 + 0.04 * Math.sin(t * 8) : sel ? 0.05 : 0;
    st.lamp.intensity = speaking ? 6 + level * 12 : sel ? 3 : 0;
    st.halo.position.y = 2.3 + Math.sin(t * 2 + p) * 0.05;
    st.halo.rotation.z = t;
    st.halo.scale.setScalar(speaking ? 1.2 + level * 0.6 : sel ? 1.15 : 1);
    st.ring.scale.setScalar(speaking ? 1 + level * 0.12 : 1);
    st.screen.material.color.setHSL(0.52, 0.8, 0.25 + 0.08 * Math.sin(t * 3 + p));
  }
  composer.render();
  requestAnimationFrame(frame);
}

window.Office3D = {
  setAgents(list) {
    const keep = new Set(list.map(a => a.id));
    for (const [id, st] of agents) if (!keep.has(id)) { scene.remove(st.g); agents.delete(id); }
    for (const a of list) {
      const sig = [a.name, a.titleShown, a.color, a.photo].join('|');
      const old = agents.get(a.id);
      if (old && old.sig === sig) continue;
      if (old) scene.remove(old.g);
      const st = station(a); st.sig = sig; agents.set(a.id, st); scene.add(st.g);
    }
    layout();
  },
  setState(id, s) { const st = agents.get(id); if (st) st.state = s; },
  setLevel(v) { level = v; },
  select(id) { selected = id; },
  onPick(cb) { pickCb = cb; },
};
resize();
requestAnimationFrame(frame);
window.dispatchEvent(new Event('office3d-ready'));
