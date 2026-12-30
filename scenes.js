// The moving drawings on the skill panels. Each scene draws into a w by h area; t is in seconds
// and p is the pointer position (0 to 1 in each direction), or null when there is no pointer.
(() => {
  const line = a => `rgba(200,214,255,${a})`, hot = '#ff8a66', TAU = 2 * Math.PI;
  const scenes = {
    // Microwaves from a ring of antennas meeting at one point. The point follows the pointer.
    waves() {
      const N = 110, ANT = 20, small = document.createElement('canvas');
      small.width = small.height = N;
      const sctx = small.getContext('2d'), img = sctx.createImageData(N, N), re = new Float32Array(N * N), im = new Float32Array(N * N);
      const ring = Array.from({ length: ANT }, (_, i) => [Math.cos(TAU * i / ANT), Math.sin(TAU * i / ANT)]);
      let at = [9, 9];
      const focus = (fx, fy) => {
        at = [fx, fy]; re.fill(0); im.fill(0);
        for (const [ax, ay] of ring) {
          const far = Math.hypot(fx - ax, fy - ay);
          for (let j = 0, q = 0; j < N; j++) for (let i = 0; i < N; i++, q++) {
            const a = 24 * (Math.hypot(2 * (i + 0.5) / N - 1 - ax, 2 * (j + 0.5) / N - 1 - ay) - far);
            re[q] += Math.cos(a) / ANT; im[q] += Math.sin(a) / ANT;
          }
        }
      };
      return (c, w, h, t, p) => {
        const r = Math.min(w * 0.42, h * 0.4), cx = w / 2, cy = h / 2;
        let x = 0.3, y = -0.25;
        if (p) { x = (p[0] * w - cx) / r; y = (p[1] * h - cy) / r; const d = Math.hypot(x, y); if (d > 0.7) { x *= 0.7 / d; y *= 0.7 / d; } }
        if (Math.hypot(x - at[0], y - at[1]) > 0.01) focus(x, y);
        const ct = Math.cos(4 * t), st = Math.sin(4 * t);
        for (let q = 0; q < N * N; q++) {
          const v = re[q] * ct - im[q] * st;
          img.data[4 * q] = 200; img.data[4 * q + 1] = 214; img.data[4 * q + 2] = 255;
          img.data[4 * q + 3] = 255 * Math.min(1, Math.max(0, 0.16 + 0.9 * v));
        }
        sctx.putImageData(img, 0, 0);
        c.save(); c.beginPath(); c.arc(cx, cy, r * 0.93, 0, TAU); c.clip(); c.drawImage(small, cx - r, cy - r, 2 * r, 2 * r); c.restore();
        c.fillStyle = '#fff';
        for (const [ax, ay] of ring) { c.beginPath(); c.arc(cx + ax * r, cy + ay * r, 3, 0, TAU); c.fill(); }
        c.strokeStyle = hot; c.lineWidth = 3; c.beginPath(); c.arc(cx + x * r, cy + y * r, 11, 0, TAU); c.stroke();
      };
    },
    // Claims checked against their sources. One has no source.
    evidence() {
      const claims = [0.9, 0.7, 1, 0.6, 0.8], link = [1, 3, -1, 0, 4], source = [0.8, 1, 0.7, 0.9, 0.6];
      return (c, w, h, t) => {
        const bw = Math.min(w * 0.34, 210), gap = h * 0.17, left = w / 2 - bw * 1.35, right = w / 2 + bw * 0.35, bar = 12, step = (t * 0.8) % 8;
        c.lineCap = 'round';
        claims.forEach((v, i) => {
          const y = h * 0.16 + i * gap, done = Math.min(1, Math.max(0, step - i)), miss = link[i] < 0;
          c.fillStyle = miss && done >= 1 ? hot : line(0.35 + 0.6 * done); c.fillRect(left, y, bw * v, bar);
          c.fillStyle = line(0.35); c.fillRect(right, y, bw * source[i], bar);
          if (miss || !done) return;
          const y2 = h * 0.16 + link[i] * gap + bar / 2, x1 = left + bw * v + 8, x2 = right - 8;
          c.save(); c.beginPath(); c.rect(x1 - 4, 0, (x2 - x1 + 8) * done, h); c.clip();
          c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(x1, y + bar / 2);
          c.bezierCurveTo((x1 + x2) / 2, y + bar / 2, (x1 + x2) / 2, y2, x2, y2); c.stroke(); c.restore();
        });
      };
    },
    // A dog's head as a turning cloud of 3D points, seen by five cameras.
    scan() {
      const parts = [[0, 0, 0, 0.55, 0.52, 0.56, 500], [0, -0.2, 0.62, 0.26, 0.22, 0.38, 260], [0, -0.1, 1, 0.1, 0.08, 0.06, 50],
        [0.58, -0.22, -0.05, 0.13, 0.55, 0.28, 260], [-0.58, -0.22, -0.05, 0.13, 0.55, 0.28, 260], [0, -0.75, -0.3, 0.36, 0.45, 0.34, 200]];
      const pts = [];
      for (const [x, y, z, a, b, d, n] of parts) for (let i = 0; i < n; i++) {
        const v = 1 - 2 * (i + 0.5) / n, s = Math.sqrt(1 - v * v), f = i * 2.39996;
        pts.push([x + a * s * Math.cos(f), y + b * v, z + d * s * Math.sin(f)]);
      }
      const cams = [[0, 0.2, 1.7], [1.7, 0.2, 0], [0, 0.2, -1.7], [-1.7, 0.2, 0], [0, -0.95, 1.5]];
      return (c, w, h, t, p) => {
        const a = p ? (p[0] - 0.5) * 3.4 + 0.4 : 0.5 + 0.5 * Math.sin(t * 0.5), k = Math.min(Math.max(w * 0.25, 74), h * 0.34), sin = Math.sin(a), cos = Math.cos(a);
        const at = ([x, y, z]) => { const X = x * cos + z * sin, Z = z * cos - x * sin, m = 5 / (5 - Z); return [w / 2 + X * k * m, h * 0.45 - (y + 0.12 * Z) * k * m, Z]; };
        for (const q of pts) { const [x, y, z] = at(q), f = (z + 1.1) / 2.2; c.fillStyle = line(0.12 + 0.85 * Math.max(0, f)); const s = 1.4 + 1.6 * Math.max(0, f); c.fillRect(x, y, s, s); }
        for (const q of cams) {
          const [x, y] = at(q), [ox, oy] = at([0, 0, 0]);
          c.strokeStyle = line(0.22); c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); c.lineTo(ox + (x - ox) * 0.45, oy + (y - oy) * 0.45); c.stroke();
          c.fillStyle = hot; c.fillRect(x - 8, y - 5, 16, 10);
        }
      };
    },
    // A swarm of trial settings searching a map of model error for its lowest point.
    swarm() {
      const birds = Array.from({ length: 16 }, (_, i) => ({ x: Math.cos(i * 2.4) * (0.4 + i / 27), y: Math.sin(i * 2.4) * (0.4 + i / 27), a: 0, b: 0 }));
      const start = birds.map(q => [q.x, q.y]);
      return (c, w, h, t, p) => {
        const cx = w / 2, cy = h / 2, R = Math.min(Math.max(w * 0.42, 120), h * 0.46), turn = Math.floor(t / 7);
        let x = 0.35 * Math.cos(turn * 2.1 + 0.6), y = 0.3 * Math.sin(turn * 2.1 - 0.7);
        if (p) { x = Math.max(-1, Math.min(1, (p[0] * w - cx) / R)); y = Math.max(-1, Math.min(1, (p[1] * h - cy) / R)); }
        c.lineWidth = 1.5;
        for (let r = 1; r < 9; r++) {
          c.strokeStyle = line(0.62 - r * 0.06); c.beginPath();
          for (let k = 0; k <= 80; k++) { const f = TAU * k / 80, d = r * 0.14 * (1 + 0.16 * Math.sin(2 * f + 0.7) + 0.09 * Math.sin(3 * f)); c.lineTo(cx + (x + d * Math.cos(f)) * R, cy + (y + d * 0.8 * Math.sin(f)) * R); }
          c.stroke();
        }
        birds.forEach((q, i) => {
          if (t) {
            q.a = q.a * 0.96 + (x + 0.05 * start[i][0] - q.x) * 0.0022 * (1 + i % 3); q.b = q.b * 0.96 + (y + 0.05 * start[i][1] - q.y) * 0.0022 * (1 + i % 4);
            q.x += q.a; q.y += q.b;
          }
          c.fillStyle = hot; c.beginPath(); c.arc(cx + q.x * R, cy + q.y * R, 5, 0, TAU); c.fill();
        });
      };
    },
    // Code moving through test, build and deploy. A run that fails a test goes no further.
    pipeline() {
      const names = ['Code', 'Test', 'Build', 'Deploy'];
      return (c, w, h, t) => {
        const span = Math.max(150, Math.min(w * 0.8, 520)), wide = w > 260, s = wide ? Math.min(78, span * 0.2) : 26, x0 = w / 2 - span / 2 + s / 2, gap = (span - s) / 3;
        c.font = '600 14px "Segoe UI", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        for (let r = 0; r < 3; r++) {
          const y = h * (0.2 + 0.3 * r), at = (t * 0.7 + r * 1.7) % 5, fails = r === 1, stop = fails ? 1 : 3, pos = Math.min(at, stop);
          c.strokeStyle = line(0.35); c.lineWidth = 3; c.beginPath(); c.moveTo(x0, y); c.lineTo(x0 + 3 * gap, y); c.stroke();
          c.strokeStyle = '#fff'; c.beginPath(); c.moveTo(x0, y); c.lineTo(x0 + pos * gap, y); c.stroke();
          names.forEach((n, i) => {
            const on = pos >= i, bad = fails && i === 1 && at >= 1;
            c.fillStyle = bad ? hot : on ? '#fff' : '#4a64bd'; c.beginPath(); c.roundRect(x0 + i * gap - s / 2, y - 19, s, 38, 6); c.fill();
            if (wide) { c.fillStyle = on || bad ? '#11215f' : '#fff'; c.fillText(bad ? 'Failed' : n, x0 + i * gap, y + 1); }
          });
        }
      };
    },
    // The people behind the numbers: 7 PhD projects in the inner ring and about 20 MSc projects in the outer ring.
    people() {
      return (c, w, h, t, p) => {
        const cx = w / 2, cy = h / 2, r = Math.max(70, Math.min(w * 0.4, h * 0.42));
        const ring = (n, d, size, speed) => { for (let i = 0; i < n; i++) {
          const f = TAU * i / n + t * speed, x = cx + d * Math.cos(f), y = cy + d * Math.sin(f), near = p && Math.hypot(p[0] * w - x, p[1] * h - y) < 45;
          c.strokeStyle = near ? hot : line(0.3); c.lineWidth = near ? 3 : 1.2; c.beginPath(); c.moveTo(cx, cy); c.lineTo(x, y); c.stroke();
          c.fillStyle = near ? hot : line(n < 10 ? 1 : 0.7); c.beginPath(); c.arc(x, y, size, 0, TAU); c.fill();
        } };
        ring(20, r, r * 0.05, 0.05); ring(7, r * 0.55, r * 0.1, -0.09);
        c.fillStyle = hot; c.beginPath(); c.arc(cx, cy, r * 0.17, 0, TAU); c.fill();
      };
    },
    // An automatic door that opens when someone comes near.
    door() {
      let open = 0;
      return (c, w, h, t, p) => {
        const near = p ? Math.abs(p[0] - 0.5) < 0.32 : t === 0 || Math.sin(t * 0.9) > -0.1;
        open += ((near ? 1 : 0) - open) * (t === 0 ? 0.7 : 0.07);
        const W = Math.min(w * 0.7, 340), H = h * 0.76, x = w / 2 - W / 2, y = h * 0.14, leaf = W / 2, shift = open * leaf * 0.82;
        c.fillStyle = line(0.1); c.fillRect(x, y, W, H);
        c.fillStyle = `rgba(255,138,102,${0.1 + 0.3 * open})`; c.beginPath(); c.moveTo(w / 2, y); c.lineTo(w / 2 + W * 0.42, y + H); c.lineTo(w / 2 - W * 0.42, y + H); c.fill();
        c.save(); c.beginPath(); c.rect(x, y, W, H); c.clip();
        for (const side of [-1, 1]) {
          const lx = side < 0 ? x - shift : x + leaf + shift;
          c.fillStyle = line(0.38); c.fillRect(lx, y, leaf, H); c.strokeStyle = '#fff'; c.lineWidth = 3; c.strokeRect(lx + 2, y + 2, leaf - 4, H - 4);
          c.fillStyle = '#fff'; c.fillRect(side < 0 ? lx + leaf - 20 : lx + 14, y + H * 0.45, 5, H * 0.16);
        }
        c.restore();
        c.fillStyle = '#fff'; c.fillRect(x - 10, y - 14, W + 20, 14);
        c.fillStyle = hot; c.beginPath(); c.arc(w / 2, y - 7, 5, 0, TAU); c.fill();
      };
    },
  };
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  for (const canvas of document.querySelectorAll('canvas[data-scene]')) {
    const ctx = canvas.getContext('2d'), scene = scenes[canvas.dataset.scene](), host = canvas.closest('.path') || canvas;
    let pointer = null, clock = 0, last = 0, seen = false, frame = 0;
    const paint = () => {
      const w = canvas.clientWidth, h = canvas.clientHeight, d = Math.min(2, devicePixelRatio || 1);
      if (!w || !h) return;
      if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); }
      ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, w, h); scene(ctx, w, h, clock, pointer);
    };
    const live = () => seen && !still.matches && (host === canvas || host.classList.contains('on') || host.parentNode.dataset.stacked);
    const tick = now => { frame = 0; if (!live()) return; clock += Math.min(0.05, (now - last) / 1000); last = now; paint(); frame = requestAnimationFrame(tick); };
    const wake = () => { if (!frame && live()) { last = performance.now(); frame = requestAnimationFrame(tick); } };
    host.addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; const b = canvas.getBoundingClientRect(); pointer = [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height]; if (still.matches) paint(); });
    host.addEventListener('pointerleave', () => pointer = null);
    host.addEventListener('wake', wake);
    new ResizeObserver(paint).observe(canvas);
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; wake(); }).observe(canvas);
    paint();
  }

  // The panels: pointing at one or focusing it opens it. A tap opens a closed panel, and a second tap follows its link.
  const list = document.querySelector('.paths');
  if (!list) return;
  const panels = [...list.children], narrow = matchMedia('(max-width: 1240px)');
  const open = panel => {
    if (panel.classList.contains('on')) return;
    for (const q of panels) q.classList.toggle('on', q === panel);
    panel.dispatchEvent(new Event('wake'));
  };
  const layout = () => { narrow.matches ? list.dataset.stacked = '1' : delete list.dataset.stacked; panels.forEach(q => q.dispatchEvent(new Event('wake'))); };
  for (const panel of panels) {
    let touched = false;
    panel.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') open(panel); });
    panel.addEventListener('pointerdown', e => touched = e.pointerType === 'touch' && !narrow.matches && !panel.classList.contains('on'));
    panel.addEventListener('focusin', () => { if (!touched) open(panel); });
    panel.addEventListener('click', e => { if (touched) { e.preventDefault(); touched = false; open(panel); } });
  }
  narrow.addEventListener('change', layout); layout();
})();
