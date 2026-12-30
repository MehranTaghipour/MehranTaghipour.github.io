// A simplified 2D microwave breast scan: simulate the signals, rebuild an image, choose a frequency band.
// Everything here is synthetic. Lengths are in mm and frequencies in GHz.
const FREQS = Array.from({ length: 17 }, (_, i) => 1 + i / 2);
const RADIUS = 60, RING = 70, TX = 8, RX = 60, LESION = 5;
const tissues = {
  fatty: { eps: 5, loss: f => (3 + 2 * f) / 1000, clutter: 0.25, spots: 30 },
  dense: { eps: 9, loss: f => (4 + 5 * f) / 1000, clutter: 0.17, spots: 60 },
};
const NOISE = 0.1, SPEED = 0.10; // receiver noise; spread of the wave speed between patients
const ring = n => Array.from({ length: n }, (_, i) => [RING * Math.cos(2 * Math.PI * i / n), RING * Math.sin(2 * Math.PI * i / n)]);
const antennas = [...ring(TX), ...ring(RX)];
const wave = (f, eps) => 2 * Math.PI * f * Math.sqrt(eps) / 299.79;

function random(seed) {
  const next = () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  next.normal = () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next());
  return next;
}
function inDisc(rand, r) {
  const d = r * Math.sqrt(rand()), a = 2 * Math.PI * rand();
  return [d * Math.cos(a), d * Math.sin(a)];
}
function newPatient(seed, tissue) {
  const rand = random(seed), t = tissues[tissue];
  return {
    seed, tissue, lesion: inDisc(rand, RADIUS - 15), eps: t.eps * (1 + SPEED * (2 * rand() - 1)) ** 2,
    spots: Array.from({ length: t.spots }, () => [...inDisc(rand, RADIUS - 6), t.clutter * rand.normal()]),
  };
}

// Signals between every transmitter and receiver at every frequency.
function scan(p) {
  const rand = random(p.seed + 99991), t = tissues[p.tissue], points = [...p.spots];
  for (let i = 0; i < 7; i++) {
    const a = i * Math.PI / 3, r = i < 6 ? LESION * 0.7 : 0;
    points.push([p.lesion[0] + r * Math.cos(a), p.lesion[1] + r * Math.sin(a), 1 / 7]);
  }
  return FREQS.map(f => {
    const k = wave(f, p.eps), loss = t.loss(f), re = new Float64Array(TX * RX), im = new Float64Array(TX * RX);
    for (const [x, y, s] of points) {
      const g = antennas.map(a => {
        const d = Math.hypot(a[0] - x, a[1] - y), m = Math.exp(-loss * d) / Math.sqrt(d / RING);
        return [m * Math.cos(k * d), -m * Math.sin(k * d)];
      });
      const w = s * (f / 5) ** 2;
      for (let i = 0; i < TX; i++) for (let j = 0; j < RX; j++) {
        const a = g[i], b = g[TX + j];
        re[i * RX + j] += w * (a[0] * b[0] - a[1] * b[1]);
        im[i * RX + j] += w * (a[0] * b[1] + a[1] * b[0]);
      }
    }
    for (let i = 0; i < re.length; i++) { re[i] += NOISE * rand.normal(); im[i] += NOISE * rand.normal(); }
    return [re, im];
  });
}

// Image points and the phase from each antenna to each point.
const grids = {};
function grid(step, tissue) {
  return grids[step + tissue] ??= (() => {
    const pts = [];
    for (let y = -RADIUS; y <= RADIUS; y += step) for (let x = -RADIUS; x <= RADIUS; x += step) if (Math.hypot(x, y) <= RADIUS - 4) pts.push([x, y]);
    const n = antennas.length;
    const phase = FREQS.map(f => {
      const k = wave(f, tissues[tissue].eps), c = new Float32Array(pts.length * n), s = new Float32Array(pts.length * n);
      pts.forEach((p, i) => antennas.forEach((a, j) => {
        const d = k * Math.hypot(a[0] - p[0], a[1] - p[1]);
        c[i * n + j] = Math.cos(d); s[i * n + j] = Math.sin(d);
      }));
      return [c, s];
    });
    return { pts, phase };
  })();
}
// Send the signals back to where they came from, one image per frequency, each scaled to the same mean.
function images(signals, g) {
  const n = antennas.length;
  return signals.map(([re, im], q) => {
    const [c, s] = g.phase[q], out = new Float32Array(g.pts.length);
    let total = 0;
    for (let i = 0; i < out.length; i++) {
      let sr = 0, si = 0;
      for (let t = 0; t < TX; t++) {
        let ar = 0, ai = 0;
        for (let r = 0, u = t * RX, v = i * n + TX; r < RX; r++, u++, v++) {
          ar += re[u] * c[v] - im[u] * s[v];
          ai += re[u] * s[v] + im[u] * c[v];
        }
        const tc = c[i * n + t], ts = s[i * n + t];
        sr += ar * tc - ai * ts; si += ar * ts + ai * tc;
      }
      total += out[i] = sr * sr + si * si;
    }
    for (let i = 0; i < out.length; i++) out[i] *= out.length / total;
    return out;
  });
}
function combine(imgs, from, to) {
  const out = new Float32Array(imgs[0].length);
  for (let q = from; q <= to; q++) for (let i = 0; i < out.length; i++) out[i] += imgs[q][i];
  return out;
}
// Distance from the brightest point to the lesion.
function miss(img, pts, lesion) {
  let best = 0;
  for (let i = 1; i < img.length; i++) if (img[i] > img[best]) best = i;
  return Math.hypot(pts[best][0] - lesion[0], pts[best][1] - lesion[1]);
}
const FOUND = 10, START = 12;
// For one scan: was the lesion found with each possible band?
function tryBands(p) {
  const g = grid(3, p.tissue), imgs = images(scan(p), g), result = [];
  for (let a = 0; a < FREQS.length; a++) {
    const sum = new Float32Array(g.pts.length);
    for (let b = a; b < FREQS.length; b++) {
      for (let i = 0; i < sum.length; i++) sum[i] += imgs[b][i];
      if (b - a >= 2) result.push([a, b, miss(sum, g.pts, p.lesion)]);
    }
  }
  return result;
}

// ---- page ----
if (document.getElementById('breast')) {
  const $ = id => document.getElementById(id), css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const canvas = $('breast'), ctx = canvas.getContext('2d'), VIEW = 76, STEP = 2;
  const px = v => (v + VIEW) / (2 * VIEW) * canvas.width;
  const small = document.createElement('canvas'), side = small.width = small.height = 2 * RADIUS / STEP + 1;
  const names = { fatty: 'Fatty', dense: 'Dense' };
  let patient = newPatient(START, 'dense'), imgs, queued = false;

  const band = () => [+$('from').value, +$('to').value].map(f => FREQS.indexOf(f));
  const ghz = q => FREQS[q].toFixed(1);

  function draw() {
    const [a, b] = band(), g = grid(STEP, patient.tissue), img = combine(imgs, a, b);
    const top = img.reduce((m, v) => Math.max(m, v), 0);
    const low = css('--low').split(',').map(Number), mid = css('--mid').split(',').map(Number);
    const sctx = small.getContext('2d'), data = sctx.createImageData(side, side);
    let best = 0;
    g.pts.forEach(([x, y], i) => {
      if (img[i] > img[best]) best = i;
      const o = 4 * (Math.round((y + RADIUS) / STEP) * side + Math.round((x + RADIUS) / STEP)), v = img[i] / top;
      for (let c = 0; c < 3; c++) data.data[o + c] = low[c] + (mid[c] - low[c]) * v;
      data.data[o + 3] = 255;
    });
    sctx.putImageData(data, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.beginPath(); ctx.arc(px(0), px(0), px(RADIUS - 5) - px(0), 0, 7); ctx.clip();
    ctx.drawImage(small, px(-RADIUS - STEP / 2), px(-RADIUS - STEP / 2), px(side * STEP) - px(0), px(side * STEP) - px(0));
    ctx.restore();
    ctx.fillStyle = css('--mute');
    for (const [x, y] of ring(RX)) { ctx.beginPath(); ctx.arc(px(x), px(y), 3, 0, 7); ctx.fill(); }
    ctx.lineWidth = 4; ctx.strokeStyle = css('--ink');
    ctx.beginPath(); ctx.arc(px(patient.lesion[0]), px(patient.lesion[1]), px(FOUND) - px(0), 0, 7); ctx.stroke();
    const [x, y] = g.pts[best].map(px);
    ctx.lineWidth = 6; ctx.strokeStyle = css('--hot');
    ctx.beginPath(); ctx.moveTo(x - 13, y - 13); ctx.lineTo(x + 13, y + 13); ctx.moveTo(x + 13, y - 13); ctx.lineTo(x - 13, y + 13); ctx.stroke();
    const d = miss(img, g.pts, patient.lesion);
    $('found').textContent = d <= FOUND ? 'Lesion found' : 'Lesion missed';
    $('found').className = d <= FOUND ? 'verdict' : 'verdict bad';
    $('distance').textContent = `The brightest point is ${Math.round(d)} mm from the lesion’s centre.`;
    $('fromOut').textContent = ghz(a) + ' GHz'; $('toOut').textContent = ghz(b) + ' GHz';
  }
  function rescan() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; imgs = images(scan(patient), grid(STEP, patient.tissue)); draw(); });
  }
  function setBand(a, b) { $('from').value = FREQS[a]; $('to').value = FREQS[b]; }
  function slide(moved) {
    let a = +$('from').value, b = +$('to').value;
    if (b - a < 1) moved === 'from' ? a = b - 1 : b = a + 1; // a band is at least 1 GHz wide
    $('from').value = a; $('to').value = b;
    draw();
  }
  $('from').addEventListener('input', () => slide('from'));
  $('to').addEventListener('input', () => slide('to'));
  for (const r of document.querySelectorAll('[name=tissue]')) r.addEventListener('change', () => {
    patient = { ...newPatient(patient.seed, r.value), lesion: patient.lesion };
    rescan();
  });
  $('next').addEventListener('click', () => { patient = newPatient(Math.floor(Math.random() * 1e6) + 1e6, patient.tissue); rescan(); });

  function moveTo(x, y) {
    const r = Math.hypot(x, y), m = Math.min(1, (RADIUS - 15) / (r || 1));
    patient.lesion = [x * m, y * m];
    rescan();
  }
  const place = e => {
    const r = canvas.getBoundingClientRect();
    moveTo((e.clientX - r.left) / r.width * 2 * VIEW - VIEW, (e.clientY - r.top) / r.height * 2 * VIEW - VIEW);
  };
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); place(e); });
  canvas.addEventListener('pointermove', e => { if (e.buttons) place(e); });
  canvas.addEventListener('keydown', e => {
    const d = { ArrowLeft: [-4, 0], ArrowRight: [4, 0], ArrowUp: [0, -4], ArrowDown: [0, 4] }[e.key];
    if (!d) return;
    e.preventDefault();
    moveTo(patient.lesion[0] + d[0], patient.lesion[1] + d[1]);
  });

  // Choose the band on one set of simulated scans, then test it on another.
  const COUNT = 60, pause = () => new Promise(r => setTimeout(r));
  async function sample(tissue, seed, label) {
    const runs = [];
    for (let i = 0; i < COUNT; i++) {
      runs.push(tryBands(newPatient(seed + i, tissue)));
      if (i % 4 === 3) { $('progress').textContent = `${label} ${i + 1} of ${COUNT}`; await pause(); }
    }
    return runs;
  }
  $('search').addEventListener('click', async () => {
    const controls = [$('search'), $('next'), $('from'), $('to'), ...document.querySelectorAll('[name=tissue]')];
    controls.forEach(c => c.disabled = true);
    const tissue = patient.tissue, train = await sample(tissue, 1000, 'Choosing the band: scan');
    const score = j => train.reduce((s, r) => s + (r[j][2] <= FOUND) - r[j][2] / 1e5, 0); // most found, then nearest
    let best = 0;
    for (let j = 1; j < train[0].length; j++) if (score(j) > score(best)) best = j;
    const test = await sample(tissue, 5000, 'Testing on new scans:');
    const [a, b] = train[0][best], full = train[0].findIndex(r => r[0] === 0 && r[1] === FREQS.length - 1);
    const hits = j => test.filter(r => r[j][2] <= FOUND).length;
    const cells = $('row-' + tissue).cells;
    cells[1].textContent = `${ghz(a)} to ${ghz(b)} GHz`;
    cells[2].textContent = `${hits(best)} of ${COUNT}`;
    cells[3].textContent = `${hits(full)} of ${COUNT}`;
    $('progress').textContent = `${names[tissue]} tissue: the chosen band found ${hits(best)} of ${COUNT} lesions in new scans, the full range ${hits(full)}.`;
    controls.forEach(c => c.disabled = false);
    setBand(a, b);
    draw();
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', draw);
  setBand(0, FREQS.length - 1);
  rescan();
}
