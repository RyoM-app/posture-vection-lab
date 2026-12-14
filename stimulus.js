// 回転軸のずれ R で統一したベクション刺激。
//   ドラム    R = 0   : その場で回転（純粋な回転）。0.7.0 から筒の内壁（左右方向を軸にした円柱の内側）に粒を張る
//   ホイール  R 有限  : 半径Rの円軌道（回転 + 並進）= タイヤの内側にいる感じ
//   ストリーム R = ∞  : 並進のみ（放射状オプティカルフロー）
// 世界は静止したドット群で、カメラだけが動く。座標は x:右, y:上, z:前。

export const MODES = {
  drum:   { label: 'ドラム',     R: 0,        unit: 'deg/s', max: 60 },
  wheel:  { label: 'ホイール',   R: 3,        unit: 'deg/s', max: 45 },
  stream: { label: 'ストリーム', R: Infinity, unit: 'm/s',   max: 6 },
};
export const DENSITY = { 1: 500, 2: 1400, 3: 3500 };           // 見える範囲のおよそのドット数（疎・中・密）
export const MOTIONS = { const: '等速', accel: '加速', reverse: '急反転', osc: '往復' };

// 動き方のパラメータ（0.6.0 で調整ページから変えられるようにした。既定は 0.5.0 までと同じ）
export const MOTION_DEFAULTS = { accelStart: 0.2, accelSec: 6, reverseSec: 4, oscPeriod: 4 };
// 動き方：時間 t（秒）に対する速さの倍率（符号つき）。p を省くと既定値。
export function motionFactor(kind, t, p = MOTION_DEFAULTS) {
  const q = { ...MOTION_DEFAULTS, ...p };
  switch (kind) {
    case 'accel':   return q.accelStart + (1 - q.accelStart) * Math.min(1, t / Math.max(0.01, q.accelSec));   // 始めの速さから accelSec 秒で100%まで加速し、以後は一定
    case 'reverse': return t < q.reverseSec ? 1 : -1;                                              // reverseSec 秒で逆向きに急反転（加速度は瞬間的）
    case 'osc':     return Math.sin(2 * Math.PI * t / Math.max(0.1, q.oscPeriod));                 // 周期 oscPeriod 秒の往復
    default:        return 1;
  }
}
export const REVERSE_AT = MOTION_DEFAULTS.reverseSec;

// count（見える範囲のドット数）を与えると density より優先。near / far は奥行きの範囲（m）。
// depthFade・depthSize は「遠いほど薄く・小さく」の度合い（1 = 0.5.0 までと同じ、0 = 距離によらず一定）。
// jitter は視点の小さな揺れ（axis: 'none'／'vertical'／'horizontal'、ampCm：振幅 cm、periodSec：周期 秒）。
const DEFAULTS = { mode: 'wheel', R: 3, hub: 'up', layout: 'random', shape: 'cloud', density: 2, count: null, dotSize: 2.5, fov: 90, clearing: 0.55,
  near: 0.4, far: 9, depthFade: 1, depthSize: 1, jitter: { axis: 'none', ampCm: 0, periodSec: 1 }, drumRadius: 5, drumLength: 20, dotMaxPx: null };   // 0.11.0：ドラムの筒 1.5 → 5 m、長さ 8 → 20 m
const LV = 10, MAXN = 40000, MAXWORLD = 45000, MAXWORLD_COUNT = 150000;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;

export class StimulusRenderer {
  // size = {W, H}（CSS px）を渡すと、キャンバスの見た目の大きさではなくその大きさで計算する（0.10.0：見えないところで粒の数・速さを測るため）
  constructor(cv, cfg, seed = 1, size = null) {
    this.size = size; this.cv = cv; this.ctx = cv.getContext('2d'); this.seed = seed >>> 0;
    this.W = 1; this.H = 1; this.theta = 0; this.Z = 0; this.time = 0; this.n = 0;
    this.bx = new Float32Array(MAXN); this.by = new Float32Array(MAXN); this.br = new Float32Array(MAXN); this.bl = new Uint8Array(MAXN); this.bn = 0;
    this.cfg = { ...DEFAULTS, ...cfg };
    this.resize();
  }

  configure(cfg) { this.cfg = { ...DEFAULTS, ...cfg }; this.theta = 0; this.Z = 0; this.time = 0; this.build(); }
  reset() { this.theta = 0; this.Z = 0; this.time = 0; }

  resize() {
    const cv = this.cv, box = this.size ? { width: this.size.W, height: this.size.H } : cv.getBoundingClientRect(), dpr = this.size ? 1 : Math.min(devicePixelRatio || 1, 2);
    this.W = Math.max(1, box.width); this.H = Math.max(1, box.height);
    cv.width = Math.round(this.W * dpr); cv.height = Math.round(this.H * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.build();
  }

  build() {
    const { cfg, W, H } = this;
    let rs = this.seed || 1;
    const rnd = () => { rs = (Math.imul(1664525, rs) + 1013904223) >>> 0; return rs / 4294967296; };
    const ZN = this.ZN = clamp(Number(cfg.near) || 0.4, 0.05, 5), ZF = this.ZF = clamp(Number(cfg.far) || 9, ZN + 0.5, 60);
    const f = (H / 2) / Math.tan(cfg.fov * Math.PI / 360);
    this.f = f; this.cx = W / 2; this.cy = H / 2;
    const tH = (W / 2) / f, tV = (H / 2) / f;
    const visVol = 4 / 3 * tH * tV * (ZF ** 3 - ZN ** 3);
    const nVis = cfg.count > 0 ? cfg.count : DENSITY[cfg.density] ?? DENSITY[2];
    const MAXW = cfg.count > 0 ? MAXWORLD_COUNT : MAXWORLD;
    const grid = cfg.layout === 'grid';
    const mode = MODES[cfg.mode] ? cfg.mode : 'wheel';
    this.kind = mode;
    this.R = mode === 'drum' ? 0 : mode === 'wheel' ? Math.max(0.5, cfg.R) : Infinity;
    const pts = [];                                        // flat x,y,z

    if (mode === 'stream') {
      const hx = ZF * tH * 1.15, hy = ZF * tV * 1.15, L = ZF - ZN;
      this.L = L;
      const boxVol = 4 * hx * hy * L;
      const n = Math.min(MAXW, Math.round(nVis * boxVol / visVol));
      if (grid) {
        const s = Math.cbrt(boxVol / n), nx = Math.max(2, Math.round(2 * hx / s)), ny = Math.max(2, Math.round(2 * hy / s)), nz = Math.max(2, Math.round(L / s));
        for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++)
          pts.push(-hx + (i + 0.5) * 2 * hx / nx, -hy + (j + 0.5) * 2 * hy / ny, ZN + (k + 0.5) * L / nz);
      } else {
        for (let i = 0; i < n; i++) pts.push((rnd() * 2 - 1) * hx, (rnd() * 2 - 1) * hy, ZN + rnd() * L);
      }
    } else if (mode === 'drum') {
      // 筒の内壁。軸は左右（x）、観測者は軸の上（原点）。半径 drumRadius、長さ drumLength（m）
      const r = clamp(Number(cfg.drumRadius) || 5, 0.3, 20), Ld = clamp(Number(cfg.drumLength) || 20, 0.5, 100);
      const fracPhi = Math.min(1, 2 * Math.atan(tV) / TAU), fracX = Math.min(1, 2 * r * tH / Ld);
      const n = Math.min(MAXW, Math.round(nVis / Math.max(1e-3, fracPhi * fracX)));
      if (grid) {
        const area = TAU * r * Ld, sp = Math.sqrt(area / n), np = Math.max(8, Math.round(TAU * r / sp)), nx = Math.max(2, Math.round(Ld / sp));
        for (let i = 0; i < np; i++) for (let j = 0; j < nx; j++) { const phi = i * TAU / np; pts.push(-Ld / 2 + (j + 0.5) * Ld / nx, r * Math.cos(phi), r * Math.sin(phi)); }
      } else {
        for (let i = 0; i < n; i++) { const phi = rnd() * TAU; pts.push((rnd() - 0.5) * Ld, r * Math.cos(phi), r * Math.sin(phi)); }
      }
    } else if (mode === 'wheel' && cfg.shape === 'tube') {
      // タイヤの管。観測者は管の中心線上（半径Rの円）にいて、壁にドットが張りついている。
      const R = this.R, rt = Math.min(1.6, 0.45 * R);
      const phiMax = 2 * Math.asin(Math.min(1, ZF / (2 * R)));
      const n = Math.min(MAXW, Math.round(nVis * 1.5 * TAU / phiMax));
      const P = (phi, psi) => { const q = R + rt * Math.cos(psi); pts.push(rt * Math.sin(psi), -q * Math.cos(phi), q * Math.sin(phi)); };
      if (grid) {
        const area = TAU * R * TAU * rt, s = Math.sqrt(area / n), np = Math.max(8, Math.round(TAU * R / s)), nq = Math.max(6, Math.round(TAU * rt / s));
        for (let i = 0; i < np; i++) for (let j = 0; j < nq; j++) P(i * TAU / np, j * TAU / nq);
      } else {
        for (let i = 0; i < n; i++) {
          let psi; for (;;) { psi = rnd() * TAU; if (rnd() * (R + rt) <= R + rt * Math.cos(psi)) break; }
          P(rnd() * TAU, psi);
        }
      }
    } else {
      // 軸（ハブ）を中心とする球状の点群。回転軸のずれ R が大きいほど球も大きくなる。
      const R = this.R, Rb = R + ZF, ballVol = 4 / 3 * Math.PI * Rb ** 3;
      const n = Math.min(MAXW, Math.round(nVis * ballVol / visVol));
      if (grid) {
        const s = Math.cbrt(ballVol / n), m = Math.ceil(Rb / s);
        for (let i = -m; i <= m; i++) for (let j = -m; j <= m; j++) for (let k = -m; k <= m; k++) {
          const x = i * s, y = j * s, z = k * s;
          if (x * x + y * y + z * z <= Rb * Rb) pts.push(x, y, z);
        }
      } else {
        while (pts.length < 3 * n) {
          const x = (rnd() * 2 - 1) * Rb, y = (rnd() * 2 - 1) * Rb, z = (rnd() * 2 - 1) * Rb;
          if (x * x + y * y + z * z <= Rb * Rb) pts.push(x, y, z);
        }
      }
    }
    this.n = pts.length / 3;
    this.w = Float32Array.from(pts);
    // 画面上の速さを測るため、各粒の前のフレームの画面位置を持つ（0.7.0）
    this.px = new Float32Array(this.n); this.py = new Float32Array(this.n); this.pf = new Uint32Array(this.n); this.frameNo = 1;
    this.stats = { dots: 0, coverage: 0, meanSpeedPx: null };
    // ホイールでカメラが上部（軸がカメラの下）なら上下反転。ドラム・ストリームには位置の区別がないので反転しない
    this.flip = mode === 'wheel' && cfg.hub === 'down' ? -1 : 1;
  }

  emit(sx, sy, r, a) {
    const { W, H } = this;
    if (a <= 0.03 || this.bn >= MAXN || sx < -r || sx > W + r || sy < -r || sy > H + r) return false;
    const k = this.bn++;
    this.bx[k] = sx; this.by[k] = sy; this.br[k] = r; this.bl[k] = Math.min(LV - 1, (a * LV) | 0);
    return true;
  }

  flush() {
    const { ctx, bx, by, br, bl, bn } = this;
    ctx.fillStyle = '#fff';
    for (let l = 0; l < LV; l++) {
      ctx.globalAlpha = (l + 1) / LV;
      ctx.beginPath();
      for (let k = 0; k < bn; k++) {
        if (bl[k] !== l) continue;
        ctx.moveTo(bx[k] + br[k], by[k]); ctx.arc(bx[k], by[k], br[k], 0, TAU);
      }
      ctx.fill();
    }
    ctx.globalAlpha = 1; this.bn = 0;
  }

  // rate: 回転系は度/秒（符号つき、＋＝前進）、ストリームは m/秒。
  // paint = false：描かずに画面の量（stats）だけ計算する（0.10.0）
  draw(dt, rate, paint = true) {
    const { ctx, W, H, cfg, w, n, f, cx, cy } = this;
    if (paint) ctx.clearRect(0, 0, W, H);
    dt = Math.min(dt, 0.05);
    const clearing = clamp(cfg.clearing ?? 0, 0, 1), r0 = clearing * 0.8, r1 = r0 + 0.3, rad0 = cfg.dotSize / 2;
    const stream = this.kind === 'stream', ZN = this.ZN, ZF = this.ZF;
    const fade = clamp(cfg.depthFade ?? 1, 0, 1), sz = clamp(cfg.depthSize ?? 1, 0, 1);
    this.time += dt;
    // 視点の揺れ：カメラを上下または左右に正弦波で動かす（流れの向きとは独立）
    const jt = cfg.jitter || {}, jA = jt.axis && jt.axis !== 'none' ? (Number(jt.ampCm) || 0) / 100 : 0;
    const jOff = jA ? jA * Math.sin(TAU * this.time / Math.max(0.05, Number(jt.periodSec) || 1)) : 0;
    const jx = jt.axis === 'horizontal' ? jOff : 0, jy = jt.axis === 'vertical' ? jOff : 0;
    let s = 0, c = 1, cyw = 0, czw = 0;
    if (stream) {
      this.Z = (this.Z + rate * dt) % this.L;
    } else {
      this.theta = (this.theta + rate * Math.PI / 180 * dt) % TAU;
      s = Math.sin(this.theta); c = Math.cos(this.theta);
      cyw = -this.R * c; czw = this.R * s;                   // カメラ位置（軸は原点）
    }
    const fl = this.flip, L = this.L, Z = this.Z;
    // 画面の量（0.7.0）：描いた粒の数、被覆率 = Σπr² ÷ 画面の面積、平均の速さ = 前のフレームにも描いた粒の画面上の速さの平均（px/s）
    const fno = ++this.frameNo, prevF = fno - 1, ppx = this.px, ppy = this.py, pf = this.pf, jump = 0.25 * Math.min(W, H);
    let nd = 0, area = 0, sumR = 0, vs = 0, vn = 0;
    for (let i = 0; i < n; i++) {
      const px = w[3 * i], py = w[3 * i + 1], pz = w[3 * i + 2];
      let xc = px, yc, zc;
      if (stream) {
        yc = py;
        zc = ZN + ((((pz - Z - ZN) % L) + L) % L);
      } else {
        const dy = py - cyw, dz = pz - czw;
        yc = (dy * c - dz * s) * fl; zc = dy * s + dz * c;
      }
      xc -= jx; yc -= jy;
      if (zc < ZN || zc > ZF) continue;
      const sx = cx + f * xc / zc, sy = cy - f * yc / zc;
      if (sx < -10 || sx > W + 10 || sy < -10 || sy > H + 10) continue;
      const d = Math.sqrt(xc * xc + yc * yc + zc * zc);
      // 遠いほど薄く・小さく、近いほどはっきり・大きく（奥行き感）
      let a = (1 - fade + fade * clamp(2 * (1 - d / ZF), 0, 1)) * clamp((zc - ZN) / 0.5, 0, 1);
      if (clearing > 0) {
        const rho = Math.hypot((sx - cx) / (W / 2), (sy - cy) / (H / 2));
        a *= smooth(r0, r1, rho);                            // 中央をなだらかに空ける
      }
      let rr = rad0 * (1 - sz + sz * clamp(4 / d, 0.6, 3.5));
      if (cfg.dotMaxPx > 0 && rr > cfg.dotMaxPx) rr = cfg.dotMaxPx;   // 0.10.0：画面上の粒の半径の上限（V1）
      if (this.emit(sx, sy, rr, a)) {
        nd++; area += Math.PI * rr * rr; sumR += rr;
        if (dt > 0 && pf[i] === prevF) { const dd = Math.hypot(sx - ppx[i], sy - ppy[i]); if (dd < jump) { vs += dd / dt; vn++; } }
        ppx[i] = sx; ppy[i] = sy; pf[i] = fno;
      }
    }
    this.stats = { dots: nd, coverage: area / (W * H), meanRadiusPx: nd ? sumR / nd : null, meanSpeedPx: vn ? vs / vn : (dt > 0 ? 0 : null) };
    if (paint) this.flush(); else this.bn = 0;
  }
}
