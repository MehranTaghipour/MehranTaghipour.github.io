// Affinity propagation (Frey and Dueck, 2007) choosing representative examples from synthetic points.
const COUNT = 110;
function newGroup(seed) {
  const rand = random(seed), centres = Array.from({ length: 6 }, () => [0.16 + 0.68 * rand(), 0.16 + 0.68 * rand(), 0.03 + 0.05 * rand()]);
  return Array.from({ length: COUNT }, () => {
    const c = centres[Math.floor(6 * rand())];
    return [0, 1].map(i => Math.min(0.97, Math.max(0.03, c[i] + c[2] * rand.normal())));
  });
}
function propagation(pts, detail) {
  const n = pts.length, s = pts.map(a => pts.map(b => -((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2)));
  const all = s.flatMap((r, i) => r.filter((_, j) => j !== i)).sort((a, b) => a - b), median = all[all.length >> 1];
  for (let i = 0; i < n; i++) s[i][i] = median * 10 ** (1.2 - 0.24 * detail) * (1 + i * 1e-9); // the preference sets how many are chosen
  const r = pts.map(() => new Float64Array(n)), a = pts.map(() => new Float64Array(n)), keep = 0.8;
  return {
    step() {
      for (let i = 0; i < n; i++) {
        let m1 = -Infinity, m2 = -Infinity, at = -1;
        for (let k = 0; k < n; k++) { const v = a[i][k] + s[i][k]; if (v > m1) { m2 = m1; m1 = v; at = k; } else if (v > m2) m2 = v; }
        for (let k = 0; k < n; k++) r[i][k] = keep * r[i][k] + (1 - keep) * (s[i][k] - (k === at ? m2 : m1));
      }
      for (let k = 0; k < n; k++) {
        let sum = 0;
        for (let i = 0; i < n; i++) if (i !== k) sum += Math.max(0, r[i][k]);
        for (let i = 0; i < n; i++) {
          const v = i === k ? sum : Math.min(0, r[k][k] + sum - Math.max(0, r[i][k]));
          a[i][k] = keep * a[i][k] + (1 - keep) * v;
        }
      }
    },
    chosen: () => pts.map((_, k) => k).filter(k => r[k][k] + a[k][k] > 0),
  };
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const nearest = (p, pts, chosen) => chosen.reduce((m, k) => dist(p, pts[k]) < dist(p, pts[m]) ? k : m);
const average = v => v.reduce((a, b) => a + b, 0) / v.length;

if (document.getElementById('brains')) {
  const canvas = $('brains'), ctx = canvas.getContext('2d'), S = canvas.width;
  let pts = newGroup(3), chosen = [], run = 0;
  const draw = () => {
    ctx.clearRect(0, 0, S, S);
    ctx.strokeStyle = css('--accent'); ctx.lineWidth = 2; ctx.globalAlpha = 0.45;
    if (chosen.length) for (const p of pts) { const t = pts[nearest(p, pts, chosen)]; ctx.beginPath(); ctx.moveTo(p[0] * S, p[1] * S); ctx.lineTo(t[0] * S, t[1] * S); ctx.stroke(); }
    ctx.globalAlpha = 1; ctx.fillStyle = css('--accent');
    for (const p of pts) { ctx.beginPath(); ctx.arc(p[0] * S, p[1] * S, 6, 0, 7); ctx.fill(); }
    ctx.fillStyle = css('--hot');
    for (const k of chosen) { ctx.beginPath(); ctx.arc(pts[k][0] * S, pts[k][1] * S, 14, 0, 7); ctx.fill(); }
  };
  async function start() {
    const id = ++run, ap = propagation(pts, +$('detail').value), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    $('templates').textContent = 'Choosing…';
    for (let i = 1; i <= 240; i++) {
      ap.step();
      if (i % 4) continue;
      chosen = ap.chosen(); draw();
      if (!still) await new Promise(requestAnimationFrame);
      if (id !== run) return;
    }
    const centre = [0, 1].map(i => average(pts.map(p => p[i])));
    const one = average(pts.map(p => dist(p, centre))), many = average(pts.map(p => dist(p, pts[nearest(p, pts, chosen)])));
    $('templates').textContent = `${chosen.length} templates chosen`;
    $('gain').textContent = `On average, a scan is ${Math.round(100 * (1 - many / one))}% closer to its nearest template than to one average brain.`;
  }
  $('detail').addEventListener('input', start);
  $('next').addEventListener('click', () => { pts = newGroup(Math.floor(Math.random() * 1e6)); start(); });
  onTheme(draw); start();
}
