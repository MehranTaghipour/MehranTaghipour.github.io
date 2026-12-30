// Simulated five-camera scan. Each camera starts with a wrong pose; simulated annealing
// recovers it from noisy views of a calibration object. All data here are synthetic. Units: mm.
(() => {
  const canvas = document.getElementById('scan'), ctx = canvas.getContext('2d');
  const $ = id => document.getElementById(id);
  const W = canvas.width, H = canvas.height, CAMS = 5;
  const COLORS = [[58, 104, 236], [232, 98, 46], [20, 158, 140], [196, 72, 176], [214, 158, 20]];

  // Seeded random numbers, so every visitor sees the same starting point.
  let seed = 7;
  const rnd = () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());

  // ---- synthetic dog head: ellipsoids [centre, radii, dark?] with x forward, y up ----
  const parts = [
    [[0, 0, 0], [62, 52, 50]], [[26, -14, 20], [38, 32, 28]], [[26, -14, -20], [38, 32, 28]],
    [[72, -16, 0], [50, 23, 25]], [[62, -36, 0], [44, 13, 18]], [[119, -7, 0], [9, 9, 12], 1],
    [[49, 15, 25], [9, 9, 9], 1], [[49, 15, -25], [9, 9, 9], 1],
    [[-10, -14, 56], [27, 56, 9]], [[-10, -14, -56], [27, 56, 9]], [[-52, -58, 0], [46, 66, 40]]
  ];
  const inside = (p, [c, r]) => ((p[0] - c[0]) / r[0]) ** 2 + ((p[1] - c[1]) / r[1]) ** 2 + ((p[2] - c[2]) / r[2]) ** 2 < .985;
  const head = [];
  for (const part of parts) {
    const [c, r, dark] = part, n = Math.round((r[0] * r[1] + r[1] * r[2] + r[0] * r[2]) * 2);
    for (let i = 0; i < n; i++) {
      const y = 1 - 2 * (i + .5) / n, q = Math.sqrt(1 - y * y), a = i * 2.399963;
      const u = [q * Math.cos(a), y, q * Math.sin(a)];
      const p = u.map((v, k) => c[k] + v * r[k]);
      if (p[1] < -92 || parts.some(o => o !== part && inside(p, o))) continue;
      const m = u.map((v, k) => v / r[k]), l = Math.hypot(...m);
      head.push({ p, n: m.map(v => v / l), dark });
    }
  }
  // ---- calibration object: five columns, each with four markers repeated on its four sides ----
  const markers = [];
  for (const [x, z] of [[0, 0], [75, 75], [75, -75], [-75, 75], [-75, -75]]) {
    for (const y of [-84, -28, 28, 84]) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      markers.push({ p: [x + 20 * a, y, z + 20 * b], n: [a, 0, b] });
    }
  }

  // As in the published system: four cameras at 90 degrees, and a fifth below the front one.
  const cams = [[600, 180, 0], [0, 180, 600], [-600, 180, 0], [0, 180, -600], [560, -230, 0]];
  const sees = (cam, o) => {
    const d = cam.map((v, k) => v - o.p[k]);
    return (d[0] * o.n[0] + d[1] * o.n[1] + d[2] * o.n[2]) / Math.hypot(...d) > .22;
  };

  // pose = [rx, ry, rz, tx, ty, tz]
  function matrix([x, y, z]) {
    const [a, b, c, d, e, f] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)];
    return [c * e, -c * f, d, b * d * e + a * f, a * e - b * d * f, -b * c, b * f - a * d * e, a * d * f + b * e, a * c];
  }
  const rot = (m, p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2], m[3] * p[0] + m[4] * p[1] + m[5] * p[2], m[6] * p[0] + m[7] * p[1] + m[8] * p[2]];
  const back = (m, p) => [m[0] * p[0] + m[3] * p[1] + m[6] * p[2], m[1] * p[0] + m[4] * p[1] + m[7] * p[2], m[2] * p[0] + m[5] * p[1] + m[8] * p[2]];

  let views, poses, state;
  function setup() {
    seed = 7;
    views = cams.map(cam => {
      const side = () => (rnd() < .5 ? -1 : 1);
      const wrong = [0, 0, 0].map(() => side() * (.06 + .1 * rnd())).concat([0, 0, 0].map(() => side() * (12 + 18 * rnd())));
      const m = matrix(wrong);
      // What the camera reports: the inverse of the pose that calibration has to find, plus depth noise.
      const observe = (o, noise) => ({ q: back(m, o.p.map((v, k) => v - wrong[3 + k])).map(v => v + noise * gauss()), n: back(m, o.n), dark: o.dark, p: o.p });
      return { marks: markers.filter(o => sees(cam, o)).map(o => observe(o, 1)), head: head.filter(o => sees(cam, o)).map(o => observe(o, .7)) };
    });
    poses = views.map(() => [0, 0, 0, 0, 0, 0]);
    state = null;
  }
  function cost(view, pose) {
    const m = matrix(pose);
    let s = 0;
    for (const { q, p } of view.marks) {
      const r = rot(m, q);
      s += (r[0] + pose[3] - p[0]) ** 2 + (r[1] + pose[4] - p[1]) ** 2 + (r[2] + pose[5] - p[2]) ** 2;
    }
    return Math.sqrt(s / view.marks.length);
  }
  const error = () => views.reduce((s, v, i) => s + cost(v, poses[i]), 0) / CAMS;

  // ---- simulated annealing, a slice per animation frame ----
  const FRAMES = 110, STEPS = 130;
  function anneal(frame) {
    const heat = Math.pow(.004, frame / FRAMES);
    views.forEach((view, i) => {
      const st = state[i];
      for (let k = 0; k < STEPS; k++) {
        const next = st.pose.slice(), j = Math.floor(rnd() * 6);
        next[j] += gauss() * (j < 3 ? .07 : 9) * heat;
        const c = cost(view, next);
        // Always accept a better pose; sometimes accept a worse one while still hot.
        if (c < st.cost || rnd() < Math.exp((st.cost - c) / (4 * heat))) { st.pose = next; st.cost = c; }
        if (st.cost < st.bestCost) { st.best = st.pose; st.bestCost = st.cost; }
      }
      poses[i] = frame >= FRAMES ? st.best : st.pose;
    });
  }

  // ---- drawing: coloured points with a depth buffer ----
  let yaw = .7, pitch = .2, object = 'head', running = false, done = false;
  const img = ctx.createImageData(W, H), zbuf = new Float32Array(W * H);
  function draw() {
    img.data.fill(0); zbuf.fill(-1e9);
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const byCam = $('tint').checked, shift = object === 'head' ? [-10, 22, 0] : [0, 0, 0], R = object === 'head' ? 2 : 5;
    views.forEach((v, i) => {
      const m = matrix(poses[i]), t = poses[i];
      for (const o of object === 'head' ? v.head : v.marks) {
        const p = rot(m, o.q), n = rot(m, o.n);
        const x = p[0] + t[3] + shift[0], y = p[1] + t[4] + shift[1], z = p[2] + t[5];
        const X = x * cy - z * sy, Z = x * sy + z * cy, Y = y * cp - Z * sp, D = y * sp + Z * cp;
        const nz = n[1] * sp + (n[0] * sy + n[2] * cy) * cp, nl = n[1] * cp - (n[0] * sy + n[2] * cy) * sp;
        if (nz < -.1) continue;
        const f = 2.5 * 900 / (900 - D), u = Math.round(W / 2 + X * f), w = Math.round(H / 2 - Y * f);
        const light = (.5 + .35 * Math.max(0, nz) + .25 * Math.max(0, nl)) * (o.dark ? .35 : 1), c = byCam ? COLORS[i] : [214, 176, 140];
        for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) {
          if (a * a + b * b > R * R + 1) continue;
          const px = u + a, py = w + b;
          if (px < 0 || py < 0 || px >= W || py >= H) continue;
          const k = py * W + px;
          if (D <= zbuf[k]) continue;
          zbuf[k] = D;
          for (let e = 0; e < 3; e++) img.data[k * 4 + e] = Math.min(255, c[e] * light);
          img.data[k * 4 + 3] = 255;
        }
      }
    });
    ctx.putImageData(img, 0, 0);
    $('err').textContent = error().toFixed(1) + ' mm';
  }

  function finish() {
    running = false; done = true;
    $('run').disabled = false; $('run').textContent = 'Start again';
    $('status').textContent = `Calibrated: average marker error is now ${error().toFixed(1)} mm.`;
    draw();
  }
  $('run').addEventListener('click', () => {
    if (running) return;
    if (done) {
      done = false; setup(); draw();
      $('run').textContent = 'Calibrate the cameras'; $('status').textContent = '';
      return;
    }
    running = true;
    $('run').disabled = true; $('run').textContent = 'Calibrating…';
    state = views.map((v, i) => { const c = cost(v, poses[i]); return { pose: poses[i], cost: c, best: poses[i], bestCost: c }; });
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (let f = 1; f <= FRAMES; f++) anneal(f);
      return finish();
    }
    let f = 0;
    const step = () => { anneal(++f); if (f >= FRAMES) finish(); else { draw(); requestAnimationFrame(step); } };
    requestAnimationFrame(step);
  });

  let queued = false;
  const redraw = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; draw(); }); } };
  const turn = (dx, dy) => { yaw += dx; pitch = Math.max(-1.2, Math.min(1.2, pitch + dy)); redraw(); };
  let last = null;
  canvas.addEventListener('pointerdown', e => { last = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (!last) return;
    turn((e.clientX - last[0]) * -.01, (e.clientY - last[1]) * .01);
    last = [e.clientX, e.clientY];
  });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { last = null; });
  canvas.addEventListener('keydown', e => {
    const k = { ArrowLeft: [.12, 0], ArrowRight: [-.12, 0], ArrowUp: [0, -.12], ArrowDown: [0, .12] }[e.key];
    if (k) { e.preventDefault(); turn(...k); }
  });
  $('tint').addEventListener('change', redraw);
  for (const r of document.querySelectorAll('input[name=object]')) r.addEventListener('change', () => { object = r.value; redraw(); });
  setup(); draw();
})();
