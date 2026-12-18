/* ==========================================================================
   Blob tracker
   frame -> downsample + gray -> running-average background -> |diff| > T
   -> dilate -> connected components -> boxes -> greedy centroid tracking
   Draws onto an overlay canvas that matches the video's object-fit: cover.
   ========================================================================== */
(function () {
  class BlobTracker {
    constructor(video, canvas, hud, opts = {}) {
      this.video = video;
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.hud = hud;
      this.o = Object.assign(
        {
          procWidth: 320,   // processing resolution (width); height follows aspect
          alpha: 0.04,      // background learning rate
          threshold: 20,    // gray-level difference to count as foreground
          minArea: 5,       // in processing pixels
          maxBlobs: 24,
          matchDist: 22,    // max centroid jump (processing px) to keep an ID
          maxMissed: 6,     // frames a track survives without a match
          trail: 18,
          color: [255, 255, 255], // box colour (r, g, b)
          lineWidth: 2,
        },
        opts
      );
      this.proc = document.createElement("canvas");
      this.pctx = this.proc.getContext("2d", { willReadFrequently: true });
      this.bg = null;
      this.tracks = [];
      this.nextId = 1;
      this.running = false;
      this.enabled = true;
      this.failed = false;
      this.lastT = 0;
      this.fps = 0;
      this.lastVideoTime = -1;
      this._loop = this._loop.bind(this);
      this._resize = this._resize.bind(this);
      window.addEventListener("resize", this._resize);
      // Timelapse loops / seeks would look like "everything moved": reset.
      video.addEventListener("seeked", () => this.reset());
    }

    reset() { this.bg = null; this.tracks = []; }

    start() {
      if (this.running || this.failed) return;
      this.running = true;
      this._resize();
      requestAnimationFrame(this._loop);
    }

    stop() { this.running = false; }

    setEnabled(on) {
      this.enabled = on;
      this.canvas.style.opacity = on ? 1 : 0;
      this.hud.style.opacity = on ? 1 : 0;
      if (!on) this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }

    _resize() {
      const r = this.canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.max(1, Math.round(r.width * dpr));
      this.canvas.height = Math.max(1, Math.round(r.height * dpr));
      this.dpr = dpr;
    }

    _loop(t) {
      if (!this.running) return;
      requestAnimationFrame(this._loop);
      const v = this.video;
      if (!this.enabled || v.readyState < 2 || !v.videoWidth) return;
      // Only process when the video has a new frame (and cap at ~30fps).
      if (v.currentTime === this.lastVideoTime || t - this.lastT < 30) return;
      if (v.currentTime < this.lastVideoTime) this.reset(); // looped
      this.lastVideoTime = v.currentTime;
      const dt = t - this.lastT;
      this.lastT = t;
      this.fps = this.fps * 0.9 + (1000 / Math.max(dt, 1)) * 0.1;

      // Keep overlay sized to its element (the frame animates between layouts).
      const r = this.canvas.getBoundingClientRect();
      if (Math.abs(r.width * this.dpr - this.canvas.width) > 2 || Math.abs(r.height * this.dpr - this.canvas.height) > 2) this._resize();

      try {
        this._process();
      } catch (e) {
        // Cross-origin video without CORS headers taints the canvas.
        console.warn("[tracker] cannot read video pixels (CORS?) — tracker disabled.", e);
        this.failed = true;
        this.stop();
        this.setEnabled(false);
        this.hud.textContent = "";
        this.onFail && this.onFail();
        return;
      }
      this._draw();
    }

    _process() {
      const v = this.video, o = this.o;
      const W = o.procWidth, H = Math.round((W * v.videoHeight) / v.videoWidth);
      if (this.proc.width !== W || this.proc.height !== H) {
        this.proc.width = W; this.proc.height = H; this.bg = null;
      }
      this.W = W; this.H = H;
      this.pctx.drawImage(v, 0, 0, W, H);
      const px = this.pctx.getImageData(0, 0, W, H).data;
      const N = W * H;

      const gray = new Float32Array(N);
      for (let i = 0, j = 0; i < N; i++, j += 4) gray[i] = 0.299 * px[j] + 0.587 * px[j + 1] + 0.114 * px[j + 2];

      if (!this.bg) { this.bg = gray; this.mask = new Uint8Array(N); this.blobs = []; return; }

      const bg = this.bg, a = o.alpha, T = o.threshold;
      const raw = new Uint8Array(N);
      for (let i = 0; i < N; i++) {
        const d = gray[i] - bg[i];
        raw[i] = d > T || d < -T ? 1 : 0;
        bg[i] += a * (gray[i] - bg[i]);
      }
      // 3x3 dilation to glue fragments together
      const mask = new Uint8Array(N);
      for (let y = 1; y < H - 1; y++) {
        for (let x = 1; x < W - 1; x++) {
          const i = y * W + x;
          if (raw[i] || raw[i - 1] || raw[i + 1] || raw[i - W] || raw[i + W] || raw[i - W - 1] || raw[i - W + 1] || raw[i + W - 1] || raw[i + W + 1]) mask[i] = 1;
        }
      }
      this.mask = mask;

      // Connected components (4-connectivity), iterative flood fill
      const label = new Int32Array(N);
      const stack = new Int32Array(N);
      let blobs = [], cur = 0;
      for (let s = 0; s < N; s++) {
        if (!mask[s] || label[s]) continue;
        cur++;
        let sp = 0, area = 0, sx = 0, sy = 0, x0 = W, y0 = H, x1 = 0, y1 = 0;
        stack[sp++] = s; label[s] = cur;
        while (sp) {
          const i = stack[--sp], x = i % W, y = (i / W) | 0;
          area++; sx += x; sy += y;
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
          if (x > 0 && mask[i - 1] && !label[i - 1]) { label[i - 1] = cur; stack[sp++] = i - 1; }
          if (x < W - 1 && mask[i + 1] && !label[i + 1]) { label[i + 1] = cur; stack[sp++] = i + 1; }
          if (y > 0 && mask[i - W] && !label[i - W]) { label[i - W] = cur; stack[sp++] = i - W; }
          if (y < H - 1 && mask[i + W] && !label[i + W]) { label[i + W] = cur; stack[sp++] = i + W; }
        }
        // Ignore blobs that cover a huge part of the frame (lighting change / camera shake)
        const edge = y0 <= 2 || x0 <= 1 || x1 >= W - 2;
        if (!edge && area >= o.minArea && area < N * 0.25) blobs.push({ area, cx: sx / area, cy: sy / area, x0, y0, x1, y1 });
      }
      blobs.sort((p, q) => q.area - p.area);
      blobs = blobs.slice(0, o.maxBlobs);
      this.blobs = blobs;
      this._track(blobs);
    }

    _track(blobs) {
      const o = this.o;
      const pairs = [];
      this.tracks.forEach((tr, ti) =>
        blobs.forEach((b, bi) => {
          const d = Math.hypot(tr.cx - b.cx, tr.cy - b.cy);
          if (d < o.matchDist) pairs.push([d, ti, bi]);
        })
      );
      pairs.sort((p, q) => p[0] - q[0]);
      const usedT = new Set(), usedB = new Set();
      for (const [, ti, bi] of pairs) {
        if (usedT.has(ti) || usedB.has(bi)) continue;
        usedT.add(ti); usedB.add(bi);
        const tr = this.tracks[ti], b = blobs[bi];
        tr.vx = b.cx - tr.cx; tr.vy = b.cy - tr.cy;
        Object.assign(tr, b, { missed: 0, age: tr.age + 1 });
        tr.trail.push([b.cx, b.cy]);
        if (tr.trail.length > o.trail) tr.trail.shift();
      }
      this.tracks.forEach((tr, ti) => { if (!usedT.has(ti)) tr.missed++; });
      this.tracks = this.tracks.filter((tr) => tr.missed <= o.maxMissed);
      blobs.forEach((b, bi) => {
        if (!usedB.has(bi)) this.tracks.push(Object.assign({ id: this.nextId++, missed: 0, age: 0, vx: 0, vy: 0, trail: [[b.cx, b.cy]] }, b));
      });
    }

    _draw() {
      const ctx = this.ctx, c = this.canvas, v = this.video;
      ctx.clearRect(0, 0, c.width, c.height);
      if (!this.W) return;
      // object-fit: cover mapping from processing space to canvas space
      const s = Math.max(c.width / v.videoWidth, c.height / v.videoHeight);
      const k = (v.videoWidth / this.W) * s;
      const ox = (c.width - v.videoWidth * s) / 2, oy = (c.height - v.videoHeight * s) / 2;
      const X = (x) => ox + x * k, Y = (y) => oy + y * k;
      const d = this.dpr;

      ctx.lineWidth = this.o.lineWidth * d;
      const [R, G, B] = this.o.color;
      const col = (a) => `rgba(${R},${G},${B},${a})`;
      ctx.font = `${10 * d}px "JetBrains Mono", ui-monospace, monospace`;
      ctx.textBaseline = "bottom";

      for (const tr of this.tracks) {
        if (tr.missed && tr.age < 2) continue; // drop stale one-frame flickers
        const alpha = tr.missed ? 0.35 : 0.95;
        const x = X(tr.x0), y = Y(tr.y0), w = X(tr.x1 + 1) - x, h = Y(tr.y1 + 1) - y;

        // trail
        if (tr.trail.length > 1) {
          ctx.strokeStyle = col(alpha * 0.5);
          ctx.beginPath();
          tr.trail.forEach(([tx, ty], i) => (i ? ctx.lineTo(X(tx), Y(ty)) : ctx.moveTo(X(tx), Y(ty))));
          ctx.stroke();
        }
        // box + heavier corners
        ctx.strokeStyle = col(alpha * 0.55);
        ctx.strokeRect(x, y, w, h);
        const L = Math.min(9 * d, w / 2.5, h / 2.5);
        ctx.strokeStyle = col(alpha);
        ctx.lineWidth = (this.o.lineWidth + 1) * d;
        ctx.beginPath();
        ctx.moveTo(x, y + L); ctx.lineTo(x, y); ctx.lineTo(x + L, y);
        ctx.moveTo(x + w - L, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + L);
        ctx.moveTo(x + w, y + h - L); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w - L, y + h);
        ctx.moveTo(x + L, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + h - L);
        ctx.stroke();
        ctx.lineWidth = this.o.lineWidth * d;
        // centroid
        ctx.fillStyle = col(alpha);
        ctx.fillRect(X(tr.cx) - 2 * d, Y(tr.cy) - 2 * d, 4 * d, 4 * d);
        // label
        const id = String(tr.id).padStart(3, "0");
        const lbl = `#${id} ${tr.area}px`;
        const tw = ctx.measureText(lbl).width;
        ctx.fillStyle = `rgba(0,0,0,${alpha * 0.8})`;
        ctx.fillRect(x, y - 13 * d, tw + 6 * d, 12 * d);
        ctx.fillStyle = `rgba(255,255,255,${alpha})`;
        ctx.fillText(lbl, x + 3 * d, y - 2 * d);
      }

      const live = this.tracks.filter((t) => !t.missed).length;
      this.hud.textContent =
        `blob tracker · bg-sub α=${this.o.alpha} T=${this.o.threshold} · ${this.W}×${this.H}\n` +
        `tracks ${String(live).padStart(2, "0")} · next id ${this.nextId} · ${this.fps.toFixed(0)} fps`;
    }
  }

  window.BlobTracker = BlobTracker;
})();
