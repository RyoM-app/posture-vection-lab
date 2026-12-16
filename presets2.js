// 刺激のプリセット（形式 S-20261216、0.14.0）。新しい刺激（stimulus2.js）用。旧の版（presets.js）とは別の場所に保存する。
// 関数の名前と形は presets.js と同じにしてある（experiment.js が版で入れ替えて使う）。
import { MODES, STIM_VERSION } from './stimulus2.js?v=0.16.0';

export const PRESET_FORMAT = 'S-20261216';
export const STORE_KEY = 'posture-vection-lab.presets.S-20261216';
export const ROLES = { main: '本番の基準', demo: '見本', v2: 'V2 用' };
export const dotCap = () => null;

// 既定（依頼書 S-20261216 の初期値）。ω はドラム・ホイール・ストリーム共通（speeds の 3 つは同じ値にそろえる。ストリームは v = ω × R）
export const BASE_PRESET = Object.freeze({
  format: PRESET_FORMAT, stimulusVersion: STIM_VERSION,
  mode: 'wheel', hub: 'down', dir: 1, R: 2,   // 0.15.0：3 → 2 m
  omega: 15, speeds: { drum: 15, wheel: 15, stream: 15 },   // 0.16.0：22.5 → 15 °/s（P07 を受けて）
  max: { drum: 60, wheel: 60, stream: 60 },
  motion: 'const', motionParams: { accelStart: 0.2, accelSec: 6, reverseSec: 4, oscPeriod: 4 },
  jitter: { axis: 'none', ampCm: 0, periodSec: 1 },
  layout: 'random', densities: { low: 0.5, high: 2 },   // 1 m³ あたりの点の数
  dmaxMm: 2.0, d0: 1.0, pxPerCm: 63, viewDistCm: 35,
  near: 0.4, far: 9, fov: 90, clearing: 0.6, blend: 'difference',   // 0.15.0：中央の空き 0.8 → 0.6
  text: { show: true, sizePx: 16 },
  amount: 'high', style: 'appear', onsetSec: 2.5,
});
// 見本：ストリームの前進
export const DEMO_PRESET = Object.freeze({ ...BASE_PRESET, mode: 'stream', dir: 1 });

const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
function merge(base, over) {
  const out = { ...base }; if (!isObj(over)) return out;
  for (const [k, v] of Object.entries(over)) out[k] = isObj(base[k]) && isObj(v) ? merge(base[k], v) : v;
  return out;
}
export const clonePreset = p => JSON.parse(JSON.stringify(p));
const num = (v, d, a, b) => { const x = Number(v); return Number.isFinite(x) ? Math.max(a, Math.min(b, x)) : d; };
export function normalize(p) {
  const q = merge(clonePreset(BASE_PRESET), p);
  q.format = PRESET_FORMAT; q.stimulusVersion = STIM_VERSION;
  if (!MODES[q.mode]) q.mode = 'wheel';
  q.hub = q.hub === 'up' ? 'up' : 'down';
  q.dir = Number(q.dir) < 0 ? -1 : 1;
  q.omega = num(q.omega, 15, 0, 120); q.speeds = { drum: q.omega, wheel: q.omega, stream: q.omega };
  q.R = num(q.R, 2, 0.2, 50);
  q.layout = q.layout === 'grid' ? 'grid' : 'random';
  q.densities = { low: num(q.densities?.low, 0.5, 0.01, 20), high: num(q.densities?.high, 2, 0.01, 20) };
  q.dmaxMm = num(q.dmaxMm, 2, 0.2, 20); q.d0 = num(q.d0, 1, 0.1, 20);
  q.pxPerCm = num(q.pxPerCm, 63, 10, 400); q.viewDistCm = num(q.viewDistCm, 35, 5, 200);
  q.near = num(q.near, 0.4, 0.05, 5); q.far = num(q.far, 9, q.near + 0.5, 30); q.fov = num(q.fov, 90, 30, 150); q.clearing = num(q.clearing, 0.6, 0, 1);
  q.motion = 'const';
  if (!['low', 'high'].includes(q.amount)) q.amount = 'high';
  if (!['appear', 'onset'].includes(q.style)) q.style = 'appear';
  q.onsetSec = num(q.onsetSec, 2.5, 0.5, 10);
  return q;
}

export function loadStore() {
  try { const s = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); if (isObj(s) && isObj(s.presets)) return { presets: s.presets, roles: { main: null, demo: null, v2: null, ...(s.roles || {}) } }; } catch { /* 空から */ }
  return { presets: {}, roles: { main: null, demo: null, v2: null } };
}
export function saveStore(store) { localStorage.setItem(STORE_KEY, JSON.stringify(store)); }
export function savePreset(name, p) { const s = loadStore(); s.presets[name] = { ...normalize(p), name, savedAt: new Date().toISOString() }; saveStore(s); return s; }
export function deletePreset(name) { const s = loadStore(); delete s.presets[name]; for (const r of Object.keys(s.roles)) if (s.roles[r] === name) s.roles[r] = null; saveStore(s); return s; }
export function setRole(role, name) { const s = loadStore(); s.roles[role] = name && s.presets[name] ? name : null; saveStore(s); return s; }
export function resolveRole(role) {
  const s = loadStore(), name = s.roles[role];
  if (name && s.presets[name]) return { role, name, source: 'stored', preset: normalize(s.presets[name]) };
  if (role === 'v2') { const m = resolveRole('main'); return { ...m, role, fallback: 'main' }; }
  if (role === 'demo') { const m = resolveRole('main'); return { role, name: null, source: 'builtin', preset: normalize({ ...m.preset, mode: 'stream', dir: 1, name: undefined, savedAt: undefined }) }; }   // 見本：本番の基準と同じ空間・ω のストリーム前進
  return { role, name: null, source: 'builtin', preset: normalize(BASE_PRESET) };
}
export function resolveName(name) { const s = loadStore(); return name && s.presets[name] ? { name, source: 'stored', preset: normalize(s.presets[name]) } : null; }
export function exportJSON() { const s = loadStore(); return JSON.stringify({ format: PRESET_FORMAT, kind: 'posture-vection-lab presets', exportedAt: new Date().toISOString(), ...s }, null, 2); }
export function importJSON(text) {
  const d = JSON.parse(text); if (!isObj(d) || !isObj(d.presets)) throw Error('プリセットの JSON ではありません。');
  if (d.format && d.format !== PRESET_FORMAT) throw Error(`形式が違います（${d.format}）。旧の版のプリセットは tune_old.html で読み込んでください。`);
  const s = loadStore(); let n = 0;
  for (const [name, p] of Object.entries(d.presets)) { if (!isObj(p)) continue; s.presets[name] = { ...normalize(p), name }; n++; }
  for (const r of Object.keys(ROLES)) if (d.roles?.[r] && s.presets[d.roles[r]]) s.roles[r] = d.roles[r];
  saveStore(s); return n;
}

// StimulusRenderer（stimulus2.js）に渡す設定。over で mode・hub・layout・amount（low／high）を上書きできる
export function renderCfg(p, over = {}) {
  const q = { ...p, ...over }, amount = over.amount ?? 'high';
  return { mode: q.mode, hub: q.hub, R: q.R, layout: q.layout, amount, density: over.density ?? q.densities?.[amount] ?? 2,
    dmaxMm: q.dmaxMm, d0: q.d0, pxPerCm: q.pxPerCm, fov: q.fov, near: q.near, far: q.far, clearing: q.clearing };
}
// 向き：fall（前に倒れる ＝ カメラの向きが前に倒れる回転。ストリームは前進）は ω > 0、rise は ω < 0。すべてのパターンで同じ
export const DIR_LEVELS = { fall: '前に倒れる（ストリームは前進）', rise: '起き上がる（ストリームは後退）' };
export function dirFor(level) { return level === 'fall' ? 1 : -1; }
export function screenMetrics(stats, p) {
  if (!stats) return null;
  const pxPerCm = p?.pxPerCm || 63, D = p?.viewDistCm || 35;
  const deg = stats.meanSpeedPx === null || stats.meanSpeedPx === undefined ? null : stats.meanSpeedPx / pxPerCm / D * 180 / Math.PI;
  const cov = stats.coverage * 100;
  return { dots: stats.dots, coveragePct: cov, meanRadiusPx: stats.meanRadiusPx ?? null, meanDiameterPx: stats.meanRadiusPx == null ? null : 2 * stats.meanRadiusPx, meanSpeedPxS: stats.meanSpeedPx, meanSpeedDegS: deg, flow: deg === null ? null : cov * deg };
}
export function rateFor(p, t, tt = {}) { const dir = tt.dir ?? p.dir, scale = tt.speedScale ?? 1; return dir * scale * p.omega; }
export const unitOf = () => 'deg/s';
const stable = v => Array.isArray(v) ? '[' + v.map(stable).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}' : JSON.stringify(v ?? null);
export function presetHash(p) {
  const { name, savedAt, updatedAt, ...body } = p || {}; const str = stable(body); let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return 'S-' + h.toString(16).padStart(8, '0');
}
