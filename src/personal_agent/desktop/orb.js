/* uz0 orb: a JARVIS-style particle sphere that breathes, listens and pulses with the voice.
   Shares #voice-avatar with the robot (avatar.js); the "Ko'rinish" button switches between them. */
(() => {
  const canvas = document.querySelector('#voice-avatar');
  const stage = document.querySelector('#assistant-stage');
  if (!canvas || !stage || !window.voiceAvatar) return;
  const ctx = canvas.getContext('2d');
  const root = document.documentElement;
  const still = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : {matches: false};
  const KEY = 'uz0-avatar';

  // Points on three shells, spread evenly with a golden-angle spiral.
  const SHELLS = [[1100, 1], [550, 1.2], [260, 1.45]];
  const points = [];
  for (const [count, radius] of SHELLS) {
    for (let i = 0; i < count; i++) {
      const y = 1 - (2 * (i + .5)) / count, r = Math.sqrt(1 - y * y), a = i * 2.399963;
      points.push({x: Math.cos(a) * r, y, z: Math.sin(a) * r, radius, seed: Math.random() * 6.283, size: .6 + Math.random() * .9});
    }
  }
  const motes = Array.from({length: 70}, () => ({a: Math.random() * 6.283, d: 1.6 + Math.random() * 1.1, s: .2 + Math.random() * .5}));

  const COLORS = {
    idle: [70, 200, 235], listening: [90, 230, 255], speaking: [130, 235, 255],
    thinking: [120, 150, 255], connecting: [255, 190, 90], error: [255, 95, 110],
  };
  let level = 0, smooth = 0, energy = .3, color = [...COLORS.idle];

  const forward = window.voiceAvatar.setPose;
  window.voiceAvatar.setPose = (open, spread) => { level = Math.max(0, Math.min(1, Number(open) || 0)); forward(open, spread); };

  function mood() {
    const error = document.querySelector('#live-error');
    if (error && !error.hidden && error.textContent.trim()) return 'error';
    if (stage.hasAttribute('data-speaking')) return 'speaking';
    const phase = stage.dataset.phase || 'idle';
    if (phase === 'connecting' || phase === 'stopping') return 'connecting';
    if (phase === 'live') return 'listening';
    return 'idle';
  }

  function draw(now) {
    const bounds = canvas.getBoundingClientRect();
    const w = bounds.width, h = bounds.height;
    if (!w || !h) return;
    const ratio = canvas.width / w;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const state = mood(), target = COLORS[state];
    for (let i = 0; i < 3; i++) color[i] += (target[i] - color[i]) * .06;
    smooth += (level - smooth) * .25;
    const wantEnergy = {idle: .28, listening: .5, speaking: .7 + smooth * .9, thinking: .6, connecting: .55, error: .45}[state];
    energy += (wantEnergy - energy) * .05;

    const t = now / 1000, cx = w / 2, cy = h * .48, base = Math.min(w, h) * .26;
    const breathe = 1 + Math.sin(t * (state === 'connecting' ? 4 : 1.4)) * .03 + smooth * .22;
    const spin = t * (.15 + energy * .25), cosA = Math.cos(spin), sinA = Math.sin(spin), tilt = .35;
    const [r, g, b] = color.map(Math.round);

    // Core glow
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, base * 1.6 * breathe);
    glow.addColorStop(0, `rgba(${r},${g},${b},${.22 + energy * .25})`);
    glow.addColorStop(.45, `rgba(${r},${g},${b},${.06 + energy * .08})`);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    ctx.globalCompositeOperation = 'lighter';
    for (const p of points) {
      const wobble = 1 + Math.sin(p.seed + t * (1.2 + energy * 3) + p.y * 4) * (.04 + energy * .09) + smooth * .35 * Math.sin(p.seed * 3 + t * 9);
      let x = p.x * cosA - p.z * sinA, z = p.x * sinA + p.z * cosA, y = p.y;
      const y2 = y * Math.cos(tilt) - z * Math.sin(tilt); z = y * Math.sin(tilt) + z * Math.cos(tilt); y = y2;
      const scale = base * p.radius * wobble * breathe, depth = (z + 1.6) / 2.6;
      const px = cx + x * scale, py = cy + y * scale;
      ctx.fillStyle = `rgba(${r},${g},${b},${Math.min(1, (.25 + depth * .8) * (.6 + energy * .5) / p.radius)})`;
      ctx.fillRect(px, py, p.size * depth * 1.9, p.size * depth * 1.9);
    }
    // Holographic rings
    ctx.lineWidth = 1;
    for (let i = 0; i < 2; i++) {
      ctx.strokeStyle = `rgba(${r},${g},${b},${.12 + energy * .18})`;
      ctx.beginPath();
      ctx.ellipse(cx, cy, base * (1.75 + i * .22) * breathe, base * (.34 + i * .08) * breathe, spin * (i ? -1 : 1) * .4, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Voice waveform inside the orb
    const span = base * .95 * breathe, amp = base * (.03 + energy * .05 + smooth * .42);
    for (let k = 0; k < 3; k++) {
      ctx.strokeStyle = `rgba(${Math.min(255, r + 70)},${Math.min(255, g + 50)},${b},${.55 - k * .14 + smooth * .3})`;
      ctx.lineWidth = 2.2 - k * .6;
      ctx.beginPath();
      for (let s = 0; s <= 96; s++) {
        const u = s / 96, x = cx - span + u * span * 2, env = Math.sin(Math.PI * u) ** 1.6;
        const y = cy + env * amp * (Math.sin(u * (9 + k * 3) + t * (5 + k * 1.7) + k) * .65
          + Math.sin(u * (21 - k * 4) - t * (8 + k)) * .35) * (1 - k * .22);
        s ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
    // Dust motes
    for (const m of motes) {
      m.a += .002 + m.s * .004 * (1 + energy);
      ctx.fillStyle = `rgba(${r},${g},${b},${.25 * m.s})`;
      ctx.fillRect(cx + Math.cos(m.a) * base * m.d, cy + Math.sin(m.a * 1.3) * base * m.d * .55, 1.2, 1.2);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function frame(now) {
    if (root.dataset.avatar === 'orb' && !document.hidden) draw(still.matches ? 0 : now);
    requestAnimationFrame(frame);
  }

  // "Ko'rinish" toggle next to the voice controls; the choice is remembered on this computer.
  function apply(style) {
    root.dataset.avatar = style;
    canvas.setAttribute('aria-label', style === 'orb' ? 'Yordamchining ovozga mos zarracha shari' : 'Yordamchining ovozga mos harakatlanuvchi yuzi');
    button.textContent = style === 'orb' ? 'Ko‘rinish: Shar' : 'Ko‘rinish: Robot';
    try { localStorage.setItem(KEY, style); } catch {}
  }
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'button';
  button.id = 'avatar-style';
  button.addEventListener('click', () => apply(root.dataset.avatar === 'orb' ? 'robot' : 'orb'));
  const anchor = document.querySelector('#live-float');
  if (anchor) anchor.before(button);
  // Walking desktop robotcha on/off.
  const pet = document.createElement('button');
  pet.type = 'button';
  pet.className = 'button';
  pet.id = 'pet-toggle';
  pet.textContent = 'Robotcha';
  async function petCall(action) {
    try {
      const reply = await window.pywebview.api.invoke(action, {});
      if (reply && reply.ok) {
        pet.textContent = reply.result.enabled ? 'Robotcha: yoniq' : 'Robotcha: o‘chiq';
        pet.setAttribute('aria-pressed', String(!!reply.result.enabled));
      }
    } catch {}
  }
  pet.addEventListener('click', () => petCall('pet-toggle'));
  button.after(pet);
  window.addEventListener('pywebviewready', () => petCall('pet-status'));
  if (window.pywebview && window.pywebview.api) petCall('pet-status');
  setInterval(() => window.pywebview && window.pywebview.api && petCall('pet-status'), 5000);
  let saved = 'orb';
  try { saved = localStorage.getItem(KEY) || 'orb'; } catch {}
  apply(saved);
  requestAnimationFrame(frame);
})();
