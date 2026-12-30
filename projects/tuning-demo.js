// Particle swarm optimisation tuning two settings of a kernel ridge regression model, on synthetic data.
const POINTS = 45, SWARM = 12, ROUNDS = 12, RANGE = [[-2.2, 0.3], [-5, 1]]; // log10 of the width and of the smoothing
const truth = x => Math.sin(9 * x) * (1 - 0.5 * x) + 0.6 * x;
function newData(seed) {
  const rand = random(seed), x = Array.from({ length: POINTS }, () => rand());
  return { x, y: x.map(v => truth(v) + 0.25 * rand.normal()), seed };
}
const toLog = u => u.map((v, i) => 10 ** (RANGE[i][0] + v * (RANGE[i][1] - RANGE[i][0]))); // settings are searched as 0 to 1
function fit(x, y, u) {
  const [width, smooth] = toLog(u), n = x.length, k = (a, b) => Math.exp(-((a - b) ** 2) / (2 * width * width));
  const L = x.map(() => new Float64Array(n)), c = new Float64Array(n), mean = y.reduce((a, b) => a + b) / n;
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { // Cholesky factor of the kernel matrix
    let s = k(x[i], x[j]) + (i === j ? smooth + 1e-9 : 0);
    for (let m = 0; m < j; m++) s -= L[i][m] * L[j][m];
    L[i][j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / L[j][j];
  }
  for (let i = 0; i < n; i++) { let s = y[i] - mean; for (let m = 0; m < i; m++) s -= L[i][m] * c[m]; c[i] = s / L[i][i]; }
  for (let i = n - 1; i >= 0; i--) { let s = c[i]; for (let m = i + 1; m < n; m++) s -= L[m][i] * c[m]; c[i] = s / L[i][i]; }
  return v => { let s = mean; for (let i = 0; i < n; i++) s += c[i] * k(v, x[i]); return s; };
}
// Five-fold cross-validation error.
function cv({ x, y }, u) {
  let sum = 0;
  for (let f = 0; f < 5; f++) {
    const model = fit(x.filter((_, i) => i % 5 !== f), y.filter((_, i) => i % 5 !== f), u);
    for (let i = f; i < x.length; i += 5) sum += (model(x[i]) - y[i]) ** 2;
  }
  return Math.sqrt(sum / x.length);
}
function newError(data, u) { // error against 200 new measurements
  const rand = random(data.seed + 777), model = fit(data.x, data.y, u);
  let sum = 0;
  for (let i = 0; i < 200; i++) { const x = rand(); sum += (model(x) - truth(x) - 0.25 * rand.normal()) ** 2; }
  return Math.sqrt(sum / 200);
}
function swarm(data, seed) {
  const rand = random(seed), birds = Array.from({ length: SWARM }, () => ({ u: [rand(), rand()], v: [0, 0], best: null, score: Infinity }));
  const top = { u: null, score: Infinity };
  const measure = () => { for (const b of birds) {
    const e = cv(data, b.u);
    if (e < b.score) { b.score = e; b.best = [...b.u]; }
    if (e < top.score) { top.score = e; top.u = [...b.u]; }
  } };
  measure();
  return { birds, top, step() {
    for (const b of birds) for (let i = 0; i < 2; i++) {
      b.v[i] = 0.65 * b.v[i] + 1.5 * rand() * (b.best[i] - b.u[i]) + 1.5 * rand() * (top.u[i] - b.u[i]);
      b.u[i] += b.v[i];
      if (b.u[i] < 0 || b.u[i] > 1) { b.u[i] = Math.min(1, Math.max(0, b.u[i])); b.v[i] = 0; }
    }
    measure();
  } };
}
function gridSearch(data) {
  let top = { score: Infinity };
  for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) { const u = [i / 11, j / 11], score = cv(data, u); if (score < top.score) top = { u, score }; }
  return top;
}
const START_AT = [0.95, 0.9];

if (document.getElementById('land')) {
  const land = $('land'), lctx = land.getContext('2d'), curve = $('curve'), cctx = curve.getContext('2d'), CELLS = 36;
  let data, map, birds = [], best;
  const survey = () => map = Array.from({ length: CELLS ** 2 }, (_, i) => cv(data, [(i % CELLS + 0.5) / CELLS, (Math.floor(i / CELLS) + 0.5) / CELLS]));
  function draw() {
    const S = land.width, c = S / CELLS, min = Math.min(...map), max = Math.min(Math.max(...map), min * 4), low = rgb('--low'), mid = rgb('--mid');
    map.forEach((e, i) => {
      lctx.fillStyle = blend(low, mid, 1 - Math.min(1, Math.log(e / min) / Math.log(max / min)) ** 0.5);
      lctx.fillRect(i % CELLS * c, S - (Math.floor(i / CELLS) + 1) * c, c + 1, c + 1);
    });
    for (const b of birds) {
      lctx.beginPath(); lctx.arc(b.u[0] * S, S - b.u[1] * S, 10, 0, 7);
      lctx.fillStyle = css('--hot'); lctx.fill(); lctx.lineWidth = 3; lctx.strokeStyle = css('--bg'); lctx.stroke();
    }
    const w = curve.width, h = curve.height, X = v => v * w, Y = v => h / 2 - v * h / 4.2, model = fit(data.x, data.y, best);
    cctx.clearRect(0, 0, w, h); cctx.fillStyle = css('--mute');
    data.x.forEach((v, i) => { cctx.beginPath(); cctx.arc(X(v), Y(data.y[i]), 5, 0, 7); cctx.fill(); });
    cctx.beginPath(); cctx.lineWidth = 5; cctx.strokeStyle = css('--accent');
    for (let i = 0; i <= 200; i++) cctx.lineTo(X(i / 200), Y(model(i / 200)));
    cctx.stroke();
  }
  const row = (id, u) => { const c = $(id).cells; c[1].textContent = u ? cv(data, u).toFixed(3) : 'Not run'; c[2].textContent = u ? newError(data, u).toFixed(3) : ''; };
  function reset(seed) {
    data = newData(seed); birds = []; best = START_AT; survey(); draw();
    row('row-start', START_AT); row('row-swarm'); row('row-grid');
    $('state').textContent = 'Untuned model';
    $('detail').textContent = 'Its settings are too stiff, so the curve ignores the pattern in the points.';
  }
  $('tune').addEventListener('click', async () => {
    $('tune').disabled = $('next').disabled = true;
    const s = swarm(data, data.seed + 5);
    birds = s.birds;
    for (let i = 1; i <= ROUNDS; i++) {
      if (i > 1) s.step();
      best = s.top.u; $('state').textContent = `Round ${i} of ${ROUNDS}`; draw();
      await new Promise(r => setTimeout(r, 220));
    }
    const g = gridSearch(data);
    row('row-swarm', s.top.u); row('row-grid', g.u);
    $('state').textContent = 'Tuned model';
    $('detail').textContent = 'The swarm and the grid each tried 144 settings.';
    $('tune').disabled = $('next').disabled = false;
  });
  $('next').addEventListener('click', () => reset(Math.floor(Math.random() * 1e6)));
  onTheme(draw); reset(8);
}
