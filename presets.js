// 刺激のプリセット（0.6.0）。調整ページ（tune.html）で作り、実験（index.html）で使う。
// 端末内（localStorage）に保存し、JSON で書き出し・読み込みできる。
// 速さは形ごとに持つ（ドラム・ホイール：°/s、ストリーム：m/s）。V1 は「本番の基準」の形・動き方・向きだけを条件ごとに上書きするので、
// 形を変えたときはその形の速さを使う。
import { MODES, MOTION_DEFAULTS, motionFactor } from './stimulus.js?v=0.15.0';

export const PRESET_FORMAT = 'S-20261209';
export const STORE_KEY = 'posture-vection-lab.presets.v1';
// 0.10.4：形ごとの粒の半径の上限（ドラムだけ別）
export const dotCap = (P, mode) => mode === 'drum' && P.dotMaxPxDrum > 0 ? P.dotMaxPxDrum : P.dotMaxPx;
export const ROLES = { main: '本番の基準', demo: '見本', v2: 'V2 用' };

// 既定値は 0.5.0 までの実験の既定（速さ 50%、密度「中」＝1400 個、直径 2.5 px、画角 90°、中央の空き 0.55、R 3 m）と同じ見え方
export const BASE_PRESET = Object.freeze({
  format: PRESET_FORMAT,
  mode: 'wheel', dir: 1, hub: 'down', R: 3,   // 0.10.0：本番のホイールは上部（hub = down）
  speeds: { drum: 30, wheel: 22.5, stream: 3 },          // 各形の速さ（絶対値）
  max: { drum: MODES.drum.max, wheel: MODES.wheel.max, stream: MODES.stream.max },  // % 表示の 100% にあたる値
  motion: 'const', motionParams: { ...MOTION_DEFAULTS },
  jitter: { axis: 'none', ampCm: 2, periodSec: 1 },
  count: 1400, dotSize: 2.5, layout: 'random', shape: 'cloud',
  // 0.7.0：粒の数（見える範囲の数の目安）をパターンごとに「少なめ」「多め」で持つ。V1 の「量」はこれで変える。count は旧版との互換用
  counts: { drum: { low: 700, high: 1400 }, wheel: { low: 700, high: 1400 }, stream: { low: 700, high: 1400 } },
  drumRadius: 5, drumLength: 20,                          // 0.7.0：ドラムの筒（m）。0.11.0：1.5 → 5 m、8 → 20 m（設計担当の回答 12/15）
  pxPerCm: 63, viewDistCm: 35,                            // 0.7.0：画面上の速さを視角にするための値（画面 1 cm あたりの CSS px、視距離 cm）
  near: 0.4, far: 9, depthFade: 1, depthSize: 1,
  fov: 90, clearing: 0.55, blend: 'difference',
  text: { show: true, sizePx: 16 },
  // 0.8.0：V2 で使う量・提示のしかた（調整ページの「いま見ている量」「提示のしかた」「加速の時間」を保存する）
  amount: 'high', style: 'appear', onsetSec: 2.5,
  // 0.10.0（V1 v20）：画面上の粒の数と平均の速さの目標（全パターン共通）。実験の開始前に、各パターン・各量の粒の数と速さをこの目標に合わせて自動で決める
  screenDots: { low: 60, high: 400 }, screenSpeedDegS: 4, dotMaxPx: 1.25, dotMaxPxDrum: null,   // 0.10.2：粒の半径の上限 4 → 1.25 px（被覆率の差を約 2 倍に）。0.10.4：ドラムだけ別の上限（点が全部近くにあり上限いっぱいに揃うため）
});
// 見本の既定：ストリーム・前進・速め（最大の 75%）
export const DEMO_PRESET = Object.freeze({ ...BASE_PRESET, mode: 'stream', dir: 1, speeds: { ...BASE_PRESET.speeds, stream: 4.5 } });

const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
function merge(base, over) {
  const out = { ...base };
  if (!isObj(over)) return out;
  for (const [k, v] of Object.entries(over)) out[k] = isObj(base[k]) && isObj(v) ? merge(base[k], v) : v;
  return out;
}
export const clonePreset = p => JSON.parse(JSON.stringify(p));
export function normalize(p) {
  const q = merge(clonePreset(BASE_PRESET), p);
  // 0.6.0 のプリセット（counts が無い）は count を「多め」、その半分を「少なめ」とする
  if (isObj(p) && !isObj(p.counts) && Number(p.count) > 0) for (const m of Object.keys(MODES)) q.counts[m] = { low: Math.round(p.count / 2), high: Math.round(p.count) };
  q.format = PRESET_FORMAT;
  if (!MODES[q.mode]) q.mode = 'wheel';
  q.dir = Number(q.dir) < 0 ? -1 : 1;
  for (const m of Object.keys(MODES)) {
    q.speeds[m] = Math.max(0, Number(q.speeds[m]) || 0); q.max[m] = Math.max(0.1, Number(q.max[m]) || MODES[m].max);
    for (const a of ['low', 'high']) q.counts[m][a] = Math.max(10, Math.round(Number(q.counts[m][a]) || 700));
  }
  if (!['low', 'high'].includes(q.amount)) q.amount = 'high';
  if (!['appear', 'onset'].includes(q.style)) q.style = 'appear';
  q.onsetSec = Math.min(10, Math.max(0.5, Number(q.onsetSec) || 2.5));
  for (const a of ['low', 'high']) q.screenDots[a] = Math.max(5, Math.min(5000, Math.round(Number(q.screenDots[a]) || BASE_PRESET.screenDots[a])));
  q.screenSpeedDegS = Math.max(0.1, Math.min(60, Number(q.screenSpeedDegS) || BASE_PRESET.screenSpeedDegS));
  q.dotMaxPx = Math.max(0.5, Math.min(20, Number(q.dotMaxPx) || BASE_PRESET.dotMaxPx));
  q.dotMaxPxDrum = Number(q.dotMaxPxDrum) > 0 ? Math.max(0.5, Math.min(20, Number(q.dotMaxPxDrum))) : null;   // 0.11.0：null ＝ 全体の上限と同じ
  return q;
}

// ---- 保存 ----
export function loadStore() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
    if (isObj(s) && isObj(s.presets)) return { presets: s.presets, roles: { main: null, demo: null, v2: null, ...(s.roles || {}) } };
  } catch { /* 壊れていたら空から */ }
  return { presets: {}, roles: { main: null, demo: null, v2: null } };
}
export function saveStore(store) { localStorage.setItem(STORE_KEY, JSON.stringify(store)); }
export function savePreset(name, p) {
  const s = loadStore(); s.presets[name] = { ...normalize(p), name, savedAt: new Date().toISOString() }; saveStore(s); return s;
}
export function deletePreset(name) {
  const s = loadStore(); delete s.presets[name];
  for (const r of Object.keys(s.roles)) if (s.roles[r] === name) s.roles[r] = null;
  saveStore(s); return s;
}
export function setRole(role, name) { const s = loadStore(); s.roles[role] = name && s.presets[name] ? name : null; saveStore(s); return s; }
// 役割（main／demo）に指定されたプリセット。無ければ組み込みの既定。返す preset は複製。
export function resolveRole(role) {
  const s = loadStore(), name = s.roles[role];
  if (name && s.presets[name]) return { role, name, source: 'stored', preset: normalize(s.presets[name]) };
  // V2 用が無ければ本番の基準（それも無ければ組み込みの既定）
  if (role === 'v2') { const m = resolveRole('main'); return { ...m, role, fallback: 'main' }; }
  return { role, name: null, source: 'builtin', preset: normalize(role === 'demo' ? DEMO_PRESET : BASE_PRESET) };
}
export function resolveName(name) {
  const s = loadStore();
  return name && s.presets[name] ? { name, source: 'stored', preset: normalize(s.presets[name]) } : null;
}
export function exportJSON() {
  const s = loadStore();
  return JSON.stringify({ format: PRESET_FORMAT, kind: 'posture-vection-lab presets', exportedAt: new Date().toISOString(), ...s }, null, 2);
}
// 読み込み：同じ名前は上書き。役割は読み込んだファイルに指定があればそれに合わせる。
export function importJSON(text) {
  const d = JSON.parse(text);
  if (!isObj(d) || !isObj(d.presets)) throw Error('プリセットの JSON ではありません。');
  const s = loadStore(); let n = 0;
  for (const [name, p] of Object.entries(d.presets)) { if (!isObj(p)) continue; s.presets[name] = { ...normalize(p), name }; n++; }
  for (const r of Object.keys(ROLES)) if (d.roles?.[r] && s.presets[d.roles[r]]) s.roles[r] = d.roles[r];
  saveStore(s); return n;
}

// ---- 描画・速さ ----
// StimulusRenderer に渡す設定。over で mode・hub・shape・amount（low／high）などを上書きできる（V1 の条件）。
// 粒の数は over.count、なければ counts[形][amount]（amount の既定は high）
export function renderCfg(p, over = {}) {
  const q = { ...p, ...over }, amount = over.amount ?? 'high';
  const count = over.count ?? q.counts?.[q.mode]?.[amount] ?? q.count;
  return { mode: q.mode, R: q.R, hub: q.hub, layout: q.layout, shape: q.shape, count, dotSize: q.dotSize, fov: q.fov, clearing: q.clearing,
    near: q.near, far: q.far, depthFade: q.depthFade, depthSize: q.depthSize, jitter: { ...q.jitter }, drumRadius: q.drumRadius, drumLength: q.drumLength,
    dotMaxPx: over.dotMaxPx ?? null };   // 0.10.0：粒の半径の上限は V1（v20）と調整ページの表だけで使う
}
// 0.7.0：見え方の向き（前に倒れる／起き上がる）から、回転・並進の符号を決める。
// ドラム・ホイール：rate > 0 で景色が下へ流れる（起き上がる回転）。ホイールのカメラ上部（hub = down）は上下が反転する。
// ストリーム：前に倒れる ＝ 広がる流れ（前進）、起き上がる ＝ 縮む流れ（後退）
export const DIR_LEVELS = { fall: '前に倒れる（ストリームは広がる）', rise: '起き上がる（ストリームは縮む）' };
export function dirFor(level, mode, hub) {
  if (mode === 'stream') return level === 'fall' ? 1 : -1;
  const flip = mode === 'wheel' && hub === 'down' ? -1 : 1;
  return (level === 'fall' ? -1 : 1) * flip;
}
// 0.7.0：画面の量。被覆率 = 描いた粒の面積の合計 ÷ 画面の面積（重なりは引かない）。
// 平均の速さ = 画面に写っている粒の画面上の速さの平均。視角は 視距離 D（cm）と 1 cm あたりの px から：°/s = px/s ÷ (px/cm) ÷ D × 180/π
// 流量 = 被覆率（%）× 平均の速さ（°/s）
export function screenMetrics(stats, p) {
  if (!stats) return null;
  const pxPerCm = p?.pxPerCm || 63, D = p?.viewDistCm || 35;
  const deg = stats.meanSpeedPx === null ? null : stats.meanSpeedPx / pxPerCm / D * 180 / Math.PI;
  const cov = stats.coverage * 100;
  return { dots: stats.dots, coveragePct: cov, meanRadiusPx: stats.meanRadiusPx ?? null, meanSpeedPxS: stats.meanSpeedPx, meanSpeedDegS: deg, flow: deg === null ? null : cov * deg };
}
// 時刻 t（秒）の速さ（符号つき、＋＝前進）。tt = {mode, dir, motion, speedScale}（speedScale：静止対照は 0）
export function rateFor(p, t, tt = {}) {
  const mode = tt.mode ?? p.mode, dir = tt.dir ?? p.dir, motion = tt.motion ?? p.motion, scale = tt.speedScale ?? 1;
  return dir * scale * (p.speeds[mode] ?? 0) * motionFactor(motion, t, p.motionParams);
}
export const unitOf = mode => MODES[mode]?.unit ?? '';

// 0.11.0：プリセットの中身から作る短い識別子（キーを並べ替えた JSON の FNV-1a 32 bit）。同じ刺激の設定かを機械的に比べるため
const stable = v => Array.isArray(v) ? '[' + v.map(stable).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}' : JSON.stringify(v ?? null);
export function presetHash(p) {
  const { name, savedAt, updatedAt, ...body } = p || {}; const str = stable(body); let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return 'S-' + h.toString(16).padStart(8, '0');
}
