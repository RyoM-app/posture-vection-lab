// 0.10.0：画面上の粒の数と平均の速さを、パターン間でそろえる（V1 v20）。
// 各パターン・各量について、見えないところで 1 秒ぶん描かずに計算し、画面上の粒の数と平均の速さ（°/s）が
// プリセットの目標（screenDots.low／high、screenSpeedDegS）の ±10% に入るよう、置く粒の数（count）と速さを比例で直す（最大 3 回）。
// 実験（experiment.js）と調整ページ（tune.js）で同じ計算を使う。
import { StimulusRenderer } from './stimulus.js?v=0.16.0';
import { renderCfg, screenMetrics, dotCap } from './presets.js?v=0.16.0';

export const EQ_VERSION = 'E-20261213';
// V1 v20 のパターン。ホイール上部（hub = down）と下部（hub = up）は別のパターンとして扱う。ホイールは管の壁（tube）
export const PATTERNS = {
  wheelT: { label: 'ホイール上部', over: { mode: 'wheel', hub: 'down', shape: 'tube' } },
  wheelB: { label: 'ホイール下部', over: { mode: 'wheel', hub: 'up', shape: 'tube' } },
  drum:   { label: 'ドラム',       over: { mode: 'drum' } },
  stream: { label: 'ストリーム',   over: { mode: 'stream' } },
};
export const ALL_COMBOS = Object.keys(PATTERNS).flatMap(k => ['low', 'high'].map(a => [k, a]));

// 1 回の測定：count 個（見える範囲の目安）・速さ speed で seconds 秒ぶん描かずに計算し、画面上の量の平均を返す
export function measure(P, pattern, count, speed, size, seed, seconds = 1, fps = 60) {
  const cfg = renderCfg(P, { ...PATTERNS[pattern].over, count: Math.round(count), dotMaxPx: dotCap(P, PATTERNS[pattern].over.mode) });
  const r = new StimulusRenderer(document.createElement('canvas'), cfg, seed, size);
  let n = 0, dots = 0, cov = 0, deg = 0, rad = 0, rn = 0;
  for (let k = 0; k <= seconds * fps; k++) {
    r.draw(1 / fps, speed, false);
    if (!k) continue;   // 最初のフレームは前の位置がないので速さを測れない
    const sm = screenMetrics(r.stats, P); n++; dots += sm.dots; cov += sm.coveragePct; deg += sm.meanSpeedDegS ?? 0; if (sm.meanRadiusPx !== null) { rad += sm.meanRadiusPx; rn++; }
  }
  return { dots: dots / n, coveragePct: cov / n, meanSpeedDegS: deg / n, meanRadiusPx: rn ? rad / rn : null };
}

// P：プリセット（normalize 済み）、size：粒を描く範囲の大きさ {W, H}（CSS px）、seed：実験と同じ乱数の種
export function equalize(P, { size, seed = 1, combos = ALL_COMBOS, iterations = 3, tol = 0.1 } = {}) {
  const t0 = performance.now(), out = {};
  for (const [pat, amount] of combos) {
    const mode = PATTERNS[pat].over.mode, target = { dots: P.screenDots[amount], speedDegS: P.screenSpeedDegS };
    let count = P.counts[mode]?.[amount] ?? 700, speed = P.speeds[mode] > 0 ? P.speeds[mode] : P.max[mode] / 2;
    let m = measure(P, pat, count, speed, size, seed), it = 0;
    const within = x => Math.abs(x.dots / target.dots - 1) <= tol && Math.abs(x.meanSpeedDegS / target.speedDegS - 1) <= tol;
    while (it < iterations && !within(m)) {
      if (m.dots > 0) count = Math.min(60000, Math.max(3, count * target.dots / m.dots));
      if (m.meanSpeedDegS > 0) speed = speed * target.speedDegS / m.meanSpeedDegS;
      m = measure(P, pat, count, speed, size, seed); it++;
    }
    const r3 = v => Math.round(v * 1000) / 1000;
    (out[pat] ??= {})[amount] = { pattern: pat, amount, mode, count: Math.round(count), speed: r3(speed), target,
      dots: r3(m.dots), coveragePct: r3(m.coveragePct), meanSpeedDegS: r3(m.meanSpeedDegS), meanRadiusPx: m.meanRadiusPx === null ? null : r3(m.meanRadiusPx), iterations: it, ok: within(m) };
  }
  // 同じ量どうしの被覆率の比（最大 ÷ 最小）。1.5 以内を目安にする
  const covRatio = {};
  for (const a of ['low', 'high']) {
    const v = Object.values(out).map(x => x[a]?.coveragePct).filter(x => x > 0);
    covRatio[a] = v.length > 1 ? Math.round(1000 * Math.max(...v) / Math.min(...v)) / 1000 : null;
  }
  return { version: EQ_VERSION, size: { W: Math.round(size.W), H: Math.round(size.H) }, seed, tolerance: tol, maxIterations: iterations, measureSeconds: 1,
    targets: { screenDots: { ...P.screenDots }, screenSpeedDegS: P.screenSpeedDegS, dotMaxPx: P.dotMaxPx, dotMaxPxDrum: P.dotMaxPxDrum }, results: out, coverageRatio: covRatio,
    allOk: Object.values(out).every(x => Object.values(x).every(y => y.ok)), computeMs: Math.round(performance.now() - t0) };
}
