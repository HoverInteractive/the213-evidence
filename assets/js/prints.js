/* Fingerprints drawn out of a number: the same number always gives the same finger, `touch` is how it came off (0 = rolled on the scanner, clean).
   The flow of the ridges round one or two cores, and ridges grown out of noise along that flow. */
const fingerprint = (() => {
  const W = 200, H = 264, PERIOD = 6.2, BINS = 24, done = new Map();
  const dice = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  // soft noise: n dots across, smoothed in between
  function blot(r, n) {
    const m = Math.ceil((n * H) / W) + 2, g = Float32Array.from({ length: (n + 2) * m }, r), out = new Float32Array(W * H), s = (v) => v * v * (3 - 2 * v);
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
      const u = (x / W) * n, v = (y / W) * n, a = u | 0, b = v | 0, p = s(u - a), q = s(v - b), k = b * (n + 2) + a;
      out[i] = (g[k] * (1 - p) + g[k + 1] * p) * (1 - q) + (g[k + n + 2] * (1 - p) + g[k + n + 3] * p) * q;
    }
    return out;
  }
  function flow(r) {
    const pick = r(), kind = pick < 0.33 ? "left" : pick < 0.64 ? "right" : pick < 0.94 ? "whorl" : "arch", to = (a, b) => a + (b - a) * r(), th = new Float32Array(W * H);
    const cx = W * (0.5 + to(-0.05, 0.05)), cy = H * (0.44 + to(-0.04, 0.04));
    let cores = [], deltas = [], k = to(1, 1.5);
    if (kind === "whorl") { const d = H * to(0.045, 0.09), sx = W * to(-0.03, 0.03); cores = [[cx + sx, cy - d], [cx - sx, cy + d]]; deltas = [[cx - W * to(0.4, 0.48), cy + H * to(0.25, 0.32)], [cx + W * to(0.4, 0.48), cy + H * to(0.25, 0.32)]]; }
    else if (kind !== "arch") { const s = kind === "left" ? -1 : 1; cores = [[cx, cy]]; deltas = [[cx - s * W * to(0.19, 0.27), cy + H * to(0.29, 0.36)]]; }
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
      if (kind === "arch") { const t = Math.min(1, Math.max(0, (y / H - 0.18) * 1.5)) * Math.min(1, Math.max(0, (1.12 - y / H) * 2.2)); th[i] = Math.atan(k * t * Math.sin(((cx - x) / W) * 2 * Math.PI * 0.82)); continue; }
      let a = 0;
      for (const c of cores) a += Math.atan2(c[1] - y, x - c[0]);
      for (const d of deltas) a -= Math.atan2(d[1] - y, x - d[0]);
      th[i] = a / 2;
    }
    return th;
  }
  const taps = Array.from({ length: BINS }, (_, b) => {
    const a = (Math.PI * b) / BINS, c = Math.cos(a), s = Math.sin(a), l = new Map();
    let sum = 0;
    for (let n = -7; n <= 7; n++) for (let t = -4; t <= 4; t++) {
      const w = Math.exp(-(n * n + t * t) / (2 * (PERIOD * 0.5) ** 2)) * Math.cos((2 * Math.PI * n) / PERIOD), dx = Math.round(-n * s + t * c), dy = Math.round(-n * c - t * s), k = `${dx} ${dy}`;
      l.set(k, { dx, dy, w: (l.get(k)?.w || 0) + w });
    }
    const list = [...l.values()], mean = list.reduce((x, e) => x + e.w, 0) / list.length;
    for (const e of list) { e.w -= mean; sum += Math.abs(e.w); }
    return { at: Int32Array.from(list, (e) => e.dy * W + e.dx), w: Float32Array.from(list, (e) => e.w / sum) };
  });
  function ridges(seed) {
    const r = dice(seed), th = flow(r), bin = Uint8Array.from(th, (a) => Math.round((((a / Math.PI) % 1) + 1) * BINS) % BINS), E = 8;
    let im = Float32Array.from({ length: W * H }, () => r() * 2 - 1), out = new Float32Array(W * H);
    for (let turn = 0; turn < 12; turn++) {
      for (let y = E; y < H - E; y++) for (let x = E, i = y * W + E; x < W - E; x++, i++) {
        const t = taps[bin[i]], a = t.at, w = t.w;
        let v = 0;
        for (let j = 0; j < a.length; j++) v += im[i + a[j]] * w[j];
        v *= 9; out[i] = v > 3 ? 1 : v < -3 ? -1 : (v * (27 + v * v)) / (27 + 9 * v * v);
      }
      [im, out] = [out, im];
    }
    return im;
  }
  function paint(seed, touch) {
    const im = ridges(seed), r = dice(touch * 7919 + 13), cv = document.createElement("canvas"), g = cv.getContext("2d"), clean = !touch, to = (a, b) => a + (b - a) * r();
    cv.width = W; cv.height = H;
    const px = g.createImageData(W, H), ox = clean ? 0 : to(-0.05, 0.05), oy = clean ? 0 : to(-0.06, 0.06), sx = clean ? 0.46 : to(0.38, 0.45), sy = clean ? 0.47 : to(0.38, 0.46), edge = blot(r, 4), press = blot(r, 5), fine = blot(r, 44), fade = blot(r, 4), k = clean ? 0.35 : 1;
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
      const u = (x / W - 0.5 - ox) / sx, v = (y / H - 0.5 - oy) / sy, mask = Math.min(1, Math.max(0, (1 - Math.sqrt(u * u + v * v) + 0.16 * (edge[i] - 0.5)) * 7));
      let ink = 1 / (1 + Math.exp(-(im[i] * 3.2 - 0.4 + k * (1.6 * (press[i] - 0.42) + (fine[i] - 0.5)))));
      if (fine[i] > 0.84 && im[i] > 0.5) ink *= 0.5;
      px.data[i * 4] = 26; px.data[i * 4 + 1] = 25; px.data[i * 4 + 2] = 28; px.data[i * 4 + 3] = 235 * ink * mask * Math.min(1, 1 - k + k * (0.55 + 0.8 * fade[i]));
    }
    g.putImageData(px, 0, 0);
    return cv.toDataURL();
  }
  // an <img> that gets its picture as soon as there is time for it
  let queue = Promise.resolve();
  return (seed, touch) => {
    const key = `${seed} ${touch}`, img = new Image(W, H);
    img.alt = "";
    if (done.has(key)) img.src = done.get(key);
    else queue = queue.then(() => new Promise((ok) => setTimeout(() => { if (!done.has(key)) done.set(key, paint(seed, touch)); img.src = done.get(key); ok(); }, 0)));
    return img;
  };
})();
