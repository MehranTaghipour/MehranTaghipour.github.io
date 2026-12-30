// Three linked slices through the open MNI152 average brain. Each image holds the whole volume, one horizontal slice per tile.
const X = 151, Y = 187, Z = 158, TILES = 13;
const at = [70, 78, 72], size = [X, Y, Z], volumes = {};
const views = [ // canvas, axis it cuts through, axis across, axis up
  ['side', 0, 1, 2], ['front', 1, 0, 2], ['top', 2, 0, 1],
];
let tissue = 'brain', asked = 0;

function load(name) {
  return volumes[name] ??= new Promise((done, fail) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
      const px = g.getImageData(0, 0, c.width, c.height).data, v = new Uint8Array(X * Y * Z);
      for (let z = 0, i = 0; z < Z; z++) for (let y = 0; y < Y; y++) {
        let p = (((z / TILES | 0) * Y + y) * c.width + z % TILES * X) * 4;
        for (let x = 0; x < X; x++, p += 4) v[i++] = px[p];
      }
      done(v);
    };
    img.onerror = () => { delete volumes[name]; fail(new Error(name)); };
    img.src = `../images/mni-${name}.jpg`;
  });
}
const step = [1, X, X * Y];
function draw(v) {
  for (const [id, cut, across, up] of views) {
    const c = $(id), g = c.getContext('2d'), w = size[across], h = size[up], out = g.createImageData(w, h);
    for (let r = 0, p = 0; r < h; r++) for (let q = 0; q < w; q++, p += 4) {
      out.data[p] = out.data[p + 1] = out.data[p + 2] = v[at[cut] * step[cut] + q * step[across] + (h - 1 - r) * step[up]];
      out.data[p + 3] = 255;
    }
    g.putImageData(out, 0, 0);
    g.fillStyle = 'rgba(255,138,102,.6)';
    g.fillRect(at[across], 0, 0.7, h); g.fillRect(0, h - 1 - at[up], w, 0.7);
    $(`${id}Slice`).value = at[cut];
  }
}
async function show() {
  const id = ++asked;
  try { const v = await load(tissue); if (id === asked) { draw(v); $('viewerNote').hidden = true; } }
  catch { if (id === asked) { $('viewerNote').hidden = false; $('viewerNote').textContent = 'The brain images could not be loaded. Please reload the page.'; } }
}
for (const [id, cut, across, up] of views) {
  const c = $(id), slider = $(`${id}Slice`);
  slider.max = size[cut] - 1;
  slider.addEventListener('input', () => { at[cut] = +slider.value; show(); });
  const move = e => {
    const b = c.getBoundingClientRect(), clamp = (t, n) => Math.min(n - 1, Math.max(0, Math.floor(t * n)));
    at[across] = clamp((e.clientX - b.left) / b.width, size[across]);
    at[up] = size[up] - 1 - clamp((e.clientY - b.top) / b.height, size[up]);
    show();
  };
  c.addEventListener('click', move);
  c.addEventListener('pointermove', e => { if (e.buttons && e.pointerType === 'mouse') move(e); });
}
for (const b of document.querySelectorAll('[data-tissue]')) b.addEventListener('click', () => {
  tissue = b.dataset.tissue;
  for (const o of document.querySelectorAll('[data-tissue]')) o.setAttribute('aria-pressed', o === b);
  show();
});
show();
