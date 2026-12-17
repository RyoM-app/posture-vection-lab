// 刺激の版 S-20261216（0.14.0）：V1 v22s の 22 試行の条件と、画面上の量の測り方（実験と調整ページで同じものを使う）。
// 画面上の量はそろえない。測って記録する（粒の数・被覆率・平均の速さ °/s・平均の直径）
import { StimulusRenderer } from './stimulus2.js?v=0.17.0';
import { renderCfg, screenMetrics, dirFor } from './presets2.js?v=0.17.0';

export const PAT2 = {
  wheelT: { label: 'ホイール上部', over: { mode: 'wheel', hub: 'down' } },
  wheelB: { label: 'ホイール下部', over: { mode: 'wheel', hub: 'up' } },
  drum:   { label: 'ドラム',       over: { mode: 'drum', hub: 'down' } },
  stream: { label: 'ストリーム',   over: { mode: 'stream', hub: 'down' } },
};
// 22 試行（依頼書の表 4.）。静止は #1 の空間（ホイール上部・ランダム）で ω = 0
export function v22sCells() {
  const L = [], add = (pattern, layout, label, dirLevel, amount, style, isStatic = false) => L.push({ label, pattern, layout, dirLevel, amount, style, isStatic });
  for (const d of ['fall', 'rise']) for (const st of ['appear', 'onset']) for (const a of ['low', 'high']) add('wheelT', 'random', `wheel_${d}_${a}_${st}`, d, a, st);
  for (const d of ['fall', 'rise']) add('wheelT', 'grid', `wheelGrid_${d}_high_appear`, d, 'high', 'appear');
  for (const d of ['fall', 'rise']) add('wheelB', 'random', `wheelB_${d}_high_appear`, d, 'high', 'appear');
  for (const m of ['drum', 'stream']) for (const d of ['fall', 'rise']) for (const st of ['appear', 'onset']) add(m, 'random', `${m}_${d}_high_${st}`, d, 'high', st);
  add('wheelT', 'random', 'static_appear_high', 'rise', 'high', 'appear', true); add('wheelT', 'random', 'static_onset_low', 'rise', 'low', 'onset', true);
  return L;
}
// 0.15.0（2026-12-16 19:15）：V1 v26s。v22s にドラム・格子とストリーム・格子（fall／rise、多め、出現）の 4 試行を足した
export function v26sCells() {
  const L = v22sCells(), at = L.findIndex(c => c.isStatic);
  const add = [];
  for (const m of ['drum', 'stream']) for (const d of ['fall', 'rise']) add.push({ label: `${m}Grid_${d}_high_appear`, pattern: m, layout: 'grid', dirLevel: d, amount: 'high', style: 'appear', isStatic: false });
  L.splice(at, 0, ...add); return L;
}
// 0.16.0（2026-12-16 21:05）：V1 v20e。提示のしかたは全部「出現」。何を出すか（パターン・配置・量）だけを比べる
export const PAT_LABEL = { wheelT: 'ホイール上部', wheelB: 'ホイール下部', drum: 'ドラム', stream: 'ストリーム' };
export const DIR_LABEL = { fall: '前に倒れる', rise: '起き上がる' };
export function cellText(c) {   // 「ホイール上部・格子・少なめ・前に倒れる」
  if (c.isStatic) return `静止（${PAT_LABEL[c.pattern]}の点・${c.layout === 'grid' ? '格子' : 'ランダム'}・${c.amount === 'low' ? '少なめ' : '多め'}）`;
  const d = c.pattern === 'stream' ? (c.dirLevel === 'fall' ? '前進' : '後退') : DIR_LABEL[c.dirLevel];
  return `${PAT_LABEL[c.pattern]}・${c.layout === 'grid' ? '格子' : 'ランダム'}・${c.amount === 'low' ? '少なめ' : '多め'}・${d}`;
}
export function v20eCells() {
  const L = [], add = (pattern, layout, label, dirLevel, amount, isStatic = false) => L.push({ label, pattern, layout, dirLevel, amount, style: 'appear', isStatic });
  for (const lay of ['random', 'grid']) for (const d of ['fall', 'rise']) for (const a of ['high', 'low']) add('wheelT', lay, `${lay === 'grid' ? 'wheelGrid' : 'wheel'}_${d}_${a}_appear`, d, a);
  for (const d of ['fall', 'rise']) add('wheelB', 'random', `wheelB_${d}_high_appear`, d, 'high');
  for (const m of ['drum', 'stream']) for (const lay of ['random', 'grid']) for (const d of ['fall', 'rise']) add(m, lay, `${m}${lay === 'grid' ? 'Grid' : ''}_${d}_high_appear`, d, 'high');
  add('wheelT', 'random', 'static_appear_high', 'rise', 'high', true); add('wheelT', 'grid', 'staticGrid_appear_high', 'rise', 'high', true);
  return L;
}
export function cellCfg(P, cell) { return renderCfg(P, { ...PAT2[cell.pattern].over, layout: cell.layout, amount: cell.amount }); }
// 1 つの条件を seconds 秒ぶん（等速 ω、静止は 0）描かずに計算し、画面上の量の平均を返す
export function measureCell(P, cell, size, seed, seconds = 1, fps = 60) {
  const r = new StimulusRenderer(document.createElement('canvas'), cellCfg(P, cell), seed, size);
  const rate = cell.isStatic ? 0 : dirFor(cell.dirLevel) * P.omega;
  let n = 0, dots = 0, cov = 0, deg = 0, dn = 0, dia = 0, rn = 0;
  for (let k = 0; k <= seconds * fps; k++) {
    r.draw(1 / fps, rate, false); if (!k) continue;
    const sm = screenMetrics(r.stats, P); n++; dots += sm.dots; cov += sm.coveragePct;
    if (sm.meanSpeedDegS !== null) { deg += sm.meanSpeedDegS; dn++; }
    if (sm.meanDiameterPx !== null) { dia += sm.meanDiameterPx; rn++; }
  }
  const r3 = v => Math.round(v * 1000) / 1000;
  return { dots: r3(dots / n), coveragePct: r3(cov / n), meanSpeedDegS: dn ? r3(deg / dn) : null, meanDiameterPx: rn ? r3(dia / rn) : null, space: r.space };
}
export function measureTable(P, size, seed, cells = v20eCells()) {
  const t0 = performance.now();
  const rows = cells.map(c => { const m = measureCell(P, c, size, seed); const { space, ...rest } = m;
    return { label: c.label, pattern: c.pattern, layout: c.layout, dirLevel: c.dirLevel, amount: c.amount, style: c.style, isStatic: c.isStatic, density: space.density, ...rest }; });
  return { size: { W: Math.round(size.W), H: Math.round(size.H) }, fovDeg: P.fov, R: P.R, clearing: P.clearing, seed, measureSeconds: 1, fps: 60, rule: 'each condition drawn for 1 s at full omega (static: 0) without painting; mean over frames of screenMetrics', rows, computeMs: Math.round(performance.now() - t0) };
}
