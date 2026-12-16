// 刺激の版 S-20261216（0.14.0）：「一様な密度で点を置いた 1 つの空間の中で、カメラの動きだけを変える」
//   点の空間：1 辺 B（= 2 × far）の立方体を周期的につないだもの。カメラから見た相対位置を B で割った余りで [-B/2, B/2) に戻す
//   カメラ：回転軸は左右（x 軸、原点を通る）。角度 θ（前に倒れる向きが＋）
//     ドラム     ：カメラは軸の上（原点）で、その場で前後に回る
//     ホイール上部：カメラは軸から R 上（θ = 0 で (0, R, 0)）。軸のまわりを回り、向きも一緒に回る（前に倒れる向きでは前へ進む）
//     ホイール下部：カメラは軸から R 下（θ = 0 で (0, −R, 0)）。向きの回り方は上部と同じ（前に倒れる向きでは、位置は後ろへ動く）
//     ストリーム  ：カメラは前を向いたまま、v = ω × R（m/s）でまっすぐ進む（前に倒れる向き ＝ 前進）
//   描き方：透視投影。不透明度 = (1 − d / far) × 手前の現れ（奥行き near〜near + 0.5 m）× 中央の空き。画面上の直径 = min(Dmax, Dmax × d0 / d)
//   rate（draw の引数）は角速度 ω（°/s、符号つき、＋ ＝ 前に倒れる向き）。ストリームはこれを v = ω × R に直して使う
// 座標は x：右、y：上、z：前。

export const STIM_VERSION = 'S-20261216';
export const MODES = {
  drum:   { label: 'ドラム',     unit: 'deg/s', max: 60 },
  wheel:  { label: 'ホイール',   unit: 'deg/s', max: 60 },
  stream: { label: 'ストリーム', unit: 'deg/s', max: 60 },   // ストリームも ω（°/s）で持ち、v = ω × R に直す
};
export const MOTIONS = { const: '等速' };
export const MOTION_DEFAULTS = { accelStart: 0.2, accelSec: 6, reverseSec: 4, oscPeriod: 4 };
export function motionFactor() { return 1; }   // 新しい版は等速だけ（動き出しの加速は実験側の ramp）
export const REVERSE_AT = MOTION_DEFAULTS.reverseSec;

const DEFAULTS = { mode: 'wheel', hub: 'down', R: 2, layout: 'random', density: 2, dmaxMm: 2.0, d0: 1.0, pxPerCm: 63, fov: 90, near: 0.4, far: 9, clearing: 0.6 };   // 0.15.0：R 3 → 2、中央の空き 0.8 → 0.6
const LV = 10, MAXN = 40000, MAXPTS = 120000;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2, RAD = Math.PI / 180;

// 点の空間をつくる（同じ seed・配置・密度なら同じ点）。ランダムは同じ乱数の列から先頭の N 個を使うので、少なめの空間は多めの空間の一部になる
const spaceCache = new Map();
export function buildSpace(seed, layout, density, far) {
  const B = 2 * far, key = `${seed >>> 0}|${layout}|${density}|${B}`;
  if (spaceCache.has(key)) return spaceCache.get(key);
  let pts, info;
  if (layout === 'grid') {
    const a0 = Math.cbrt(1 / density), n = Math.max(2, Math.round(B / a0)), a = B / n;   // B が間隔の整数倍になるように間隔を少し直す
    const N = n * n * n; if (N > MAXPTS) throw Error(`点が多すぎます（${N}）。密度か奥の限界を下げてください。`);
    pts = new Float32Array(3 * N); let k = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let l = 0; l < n; l++) { pts[k++] = -B / 2 + (i + 0.5) * a; pts[k++] = -B / 2 + (j + 0.5) * a; pts[k++] = -B / 2 + (l + 0.5) * a; }
    info = { layout, B, densityRequested: density, spacingRequested: a0, spacing: a, perSide: n, count: N, density: N / B ** 3 };
  } else {
    const N = Math.round(density * B ** 3); if (N > MAXPTS) throw Error(`点が多すぎます（${N}）。密度か奥の限界を下げてください。`);
    let rs = (seed >>> 0) || 1; const rnd = () => { rs = (Math.imul(1664525, rs) + 1013904223) >>> 0; return rs / 4294967296; };
    pts = new Float32Array(3 * N); for (let k = 0; k < 3 * N; k++) pts[k] = (rnd() - 0.5) * B;
    info = { layout, B, densityRequested: density, spacing: null, count: N, density: N / B ** 3 };
  }
  const out = { pts, info }; spaceCache.set(key, out); if (spaceCache.size > 12) spaceCache.delete(spaceCache.keys().next().value);
  return out;
}
export function patternOf(cfg) { return cfg.mode === 'wheel' ? (cfg.hub === 'up' ? 'wheelB' : 'wheelT') : cfg.mode; }

export class StimulusRenderer {
  constructor(cv, cfg, seed = 1, size = null) {
    this.size = size; this.cv = cv; this.ctx = cv.getContext('2d'); this.seed = seed >>> 0;
    this.W = 1; this.H = 1; this.theta = 0; this.Z = 0; this.time = 0; this.n = 0;
    this.bx = new Float32Array(MAXN); this.by = new Float32Array(MAXN); this.br = new Float32Array(MAXN); this.bl = new Uint8Array(MAXN); this.bn = 0;
    this.cfg = { ...DEFAULTS, ...cfg };
    this.resize();
  }
  configure(cfg) { this.cfg = { ...DEFAULTS, ...cfg }; this.reset(); this.build(); }
  reset() { this.theta = 0; this.Z = 0; this.time = 0; }
  resize() {
    const cv = this.cv, box = this.size ? { width: this.size.W, height: this.size.H } : cv.getBoundingClientRect(), dpr = this.size ? 1 : Math.min(devicePixelRatio || 1, 2);
    this.W = Math.max(1, box.width); this.H = Math.max(1, box.height);
    cv.width = Math.round(this.W * dpr); cv.height = Math.round(this.H * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.build();
  }
  build() {
    const c = this.cfg;
    this.ZN = clamp(Number(c.near) || 0.4, 0.05, 5); this.ZF = clamp(Number(c.far) || 9, this.ZN + 0.5, 40);
    this.f = (this.H / 2) / Math.tan(c.fov * Math.PI / 360); this.cx = this.W / 2; this.cy = this.H / 2;
    this.kind = ['drum', 'wheel', 'stream'].includes(c.mode) ? c.mode : 'wheel';
    this.pattern = patternOf({ ...c, mode: this.kind });
    this.R = Math.max(0, Number(c.R) || 0);
    this.B = 2 * this.ZF;
    const sp = buildSpace(this.seed, c.layout === 'grid' ? 'grid' : 'random', Math.max(0.01, Number(c.density) || 2), this.ZF);
    this.w = sp.pts; this.space = sp.info; this.n = sp.info.count;
    this.dmaxPx = (Number(c.dmaxMm) || 2) / 10 * (Number(c.pxPerCm) || 63);
    this.px = new Float32Array(this.n); this.py = new Float32Array(this.n); this.pf = new Uint32Array(this.n); this.frameNo = 1;
    this.stats = { dots: 0, coverage: 0, meanRadiusPx: null, meanSpeedPx: null };
  }
  // カメラの位置（m）。θ はラジアン、Z はストリームの進んだ距離（m）
  camera() {
    const s = Math.sin(this.theta), c = Math.cos(this.theta), R = this.R;
    if (this.kind === 'stream') return { p: [0, 0, this.Z], s: 0, c: 1 };
    if (this.kind === 'drum') return { p: [0, 0, 0], s, c };
    const k = this.pattern === 'wheelB' ? -1 : 1;
    return { p: [0, k * R * c, k * R * s], s, c };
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
      ctx.globalAlpha = (l + 1) / LV; ctx.beginPath();
      for (let k = 0; k < bn; k++) { if (bl[k] !== l) continue; ctx.moveTo(bx[k] + br[k], by[k]); ctx.arc(bx[k], by[k], br[k], 0, TAU); }
      ctx.fill();
    }
    ctx.globalAlpha = 1; this.bn = 0;
  }
  // rate：角速度 ω（°/s、符号つき、＋ ＝ 前に倒れる向き）。paint = false：描かずに画面の量（stats）だけ計算する
  draw(dt, rate, paint = true) {
    const { ctx, W, H, cfg, w, n, f, cx, cy, B } = this;
    if (paint) ctx.clearRect(0, 0, W, H);
    dt = Math.min(dt, 0.05); this.time += dt;
    if (this.kind === 'stream') this.Z = (this.Z + rate * RAD * this.R * dt) % B;   // v = ω × R
    else this.theta = (this.theta + rate * RAD * dt) % TAU;
    const { p, s, c } = this.camera(), [px0, py0, pz0] = p;
    const ZN = this.ZN, ZF = this.ZF, hB = B / 2;
    const clearing = clamp(cfg.clearing ?? 0, 0, 1), r0 = clearing * 0.8, r1 = r0 + 0.3;
    const dmax = this.dmaxPx, d0 = Math.max(0.05, Number(cfg.d0) || 1);
    const fno = ++this.frameNo, prevF = fno - 1, ppx = this.px, ppy = this.py, pf = this.pf, jump = 0.25 * Math.min(W, H);
    let nd = 0, area = 0, sumR = 0, vs = 0, vn = 0;
    for (let i = 0; i < n; i++) {
      let rx = w[3 * i] - px0, ry = w[3 * i + 1] - py0, rz = w[3 * i + 2] - pz0;
      rx -= B * Math.floor((rx + hB) / B); ry -= B * Math.floor((ry + hB) / B); rz -= B * Math.floor((rz + hB) / B);   // 周期でつなぐ
      // カメラの向き：前 f = (0, −sinθ, cosθ)、上 u = (0, cosθ, sinθ)
      const zc = -ry * s + rz * c; if (zc < ZN || zc > ZF) continue;
      const yc = ry * c + rz * s, xc = rx;
      const sx = cx + f * xc / zc, sy = cy - f * yc / zc;
      if (sx < -10 || sx > W + 10 || sy < -10 || sy > H + 10) continue;
      const d = Math.sqrt(xc * xc + yc * yc + zc * zc); if (d >= ZF) continue;
      let a = (1 - d / ZF) * clamp((zc - ZN) / 0.5, 0, 1);
      if (clearing > 0) a *= smooth(r0, r1, Math.hypot((sx - cx) / (W / 2), (sy - cy) / (H / 2)));
      const rr = Math.min(dmax, dmax * d0 / d) / 2;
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
