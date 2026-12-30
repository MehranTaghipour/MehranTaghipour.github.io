// Counting boxes on a synthetic shelf. The detections are simulated; the filtering is the real algorithm.
const W = 900, H = 560, SHELVES = 3, NAMES = ['A', 'B', 'C', 'D'];
const SIZES = [[64, 120], [92, 96], [54, 88], [80, 132]]; // width and height of each product
let shelf;

function newShelf(seed) {
  const rand = random(seed), boxes = [], raw = [];
  for (let s = 0; s < SHELVES; s++) {
    const floor = (s + 1) * H / SHELVES - 16;
    let x = 24 + 20 * rand(), kind = Math.floor(4 * rand());
    while (true) {
      if (rand() < 0.35) kind = Math.floor(4 * rand());
      const [w, h] = SIZES[kind];
      if (x + w > W - 20) break;
      boxes.push({ x, y: floor - h, w, h, kind });
      x += w * (rand() < 0.2 ? 0.72 : 1.05) + (rand() < 0.12 ? 50 : 0); // some boxes hide part of the previous one
    }
  }
  const add = (b, spread, score, kind = b.kind) => raw.push({
    x: b.x + spread * b.w * rand.normal(), y: b.y + spread * b.h * rand.normal(),
    w: b.w * (1 + spread * rand.normal()), h: b.h * (1 + spread * rand.normal()),
    kind, score: Math.min(0.99, Math.max(0.03, score)),
  });
  boxes.forEach((b, i) => {
    const n = boxes[i + 1], hidden = n && n.y + n.h === b.y + b.h && n.x < b.x + b.w ? 0.12 : 0;
    add(b, 0.012, 0.93 - hidden + 0.04 * rand.normal());
    for (let k = 0; k < 4; k++) add(b, 0.06, 0.74 - hidden + 0.1 * rand.normal());
  });
  for (let k = 0; k < 16; k++) { // mistakes on the background
    const kind = Math.floor(4 * rand()), [w, h] = SIZES[kind];
    add({ x: rand() * (W - w), y: rand() * (H - h), w, h, kind }, 0.1, 0.3 + 0.13 * rand.normal());
  }
  return { boxes, raw };
}
function iou(a, b) {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  if (w <= 0 || h <= 0) return 0;
  return w * h / (a.w * a.h + b.w * b.h - w * h);
}
// Keep confident detections, best first, and drop any that overlap a kept one too much.
function filter(raw, confidence, overlap) {
  const kept = [];
  for (const d of raw.filter(d => d.score >= confidence).sort((a, b) => b.score - a.score))
    if (kept.every(k => iou(k, d) <= overlap)) kept.push(d);
  return kept;
}
// Match detections to the real boxes: how many boxes were missed, and how many detections are extra?
function judge(boxes, kept) {
  const free = new Set(boxes);
  let extra = 0;
  for (const d of kept) {
    let best = null;
    for (const b of free) if (b.kind === d.kind && iou(b, d) >= 0.5 && (!best || iou(b, d) > iou(best, d))) best = b;
    best ? free.delete(best) : extra++;
  }
  return { missed: free.size, extra };
}

if (document.getElementById('shelf')) {
  const ctx = $('shelf').getContext('2d');
  const draw = () => {
    const confidence = +$('confidence').value, overlap = +$('overlap').value, kept = filter(shelf.raw, confidence, overlap);
    const low = rgb('--low'), mid = rgb('--mid');
    ctx.fillStyle = css('--bg'); ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = css('--mute');
    for (let s = 1; s <= SHELVES; s++) ctx.fillRect(0, s * H / SHELVES - 16, W, 6);
    ctx.font = '600 26px "Segoe UI", system-ui, sans-serif'; ctx.textAlign = 'center';
    for (const b of shelf.boxes) {
      ctx.fillStyle = blend(low, mid, 0.18 + 0.12 * b.kind); ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeStyle = css('--bg'); ctx.lineWidth = 2; ctx.strokeRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = css('--ink'); ctx.fillText(NAMES[b.kind], b.x + 20, b.y + 34);
    }
    ctx.strokeStyle = css('--hot'); ctx.lineWidth = 3;
    for (const d of kept) ctx.strokeRect(d.x, d.y, d.w, d.h);
    const { missed, extra } = judge(shelf.boxes, kept), ok = !missed && !extra;
    $('count').textContent = ok ? `All ${shelf.boxes.length} boxes counted correctly` : `Counted ${kept.length}, but there are ${shelf.boxes.length}`;
    if (!ok && kept.length === shelf.boxes.length) $('count').textContent = `Counted ${kept.length}, but not the right boxes`;
    $('count').className = ok ? 'verdict' : 'verdict bad';
    $('mistakes').textContent = `Missed boxes: ${missed}. Extra or double counts: ${extra}.`;
    $('confidenceOut').textContent = confidence.toFixed(2); $('overlapOut').textContent = overlap.toFixed(2);
    NAMES.forEach((n, i) => {
      const cells = $('products').rows[i].cells;
      cells[1].textContent = shelf.boxes.filter(b => b.kind === i).length;
      cells[2].textContent = kept.filter(b => b.kind === i).length;
    });
  };
  const renew = seed => { shelf = newShelf(seed); draw(); };
  $('confidence').addEventListener('input', draw); $('overlap').addEventListener('input', draw);
  $('next').addEventListener('click', () => renew(Math.floor(Math.random() * 1e6)));
  onTheme(draw); renew(4);
}
