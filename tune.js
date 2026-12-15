// 刺激の調整ページ（0.6.0、0.7.0 で画面の量・パターンごとの粒の数・3 パターンの比較を追加）。カメラ・記録は使わない。決めた値はプリセットとして端末内に保存し、実験の画面で使う。
import { StimulusRenderer, MODES } from './stimulus.js?v=0.12.0';
import { BASE_PRESET, ROLES, normalize, clonePreset, loadStore, savePreset, deletePreset, setRole, exportJSON, importJSON, renderCfg, rateFor, unitOf as unitRaw, screenMetrics, dirFor } from './presets.js?v=0.12.0';
const unitOf = m => unitRaw(m) === 'deg/s' ? '°/s' : unitRaw(m);
import { equalize, PATTERNS } from './equalize.js?v=0.12.0';

const $ = id => document.getElementById(id);
const PASSAGE = '図書館の窓から見える一本の木は、季節によって姿を変える。春には小さな葉が開き、夏には道に大きな影を落とす。秋になると葉の色が変わり、冬には枝の形がはっきり見える。同じ場所でも、時間を変えて眺めると新しい発見がある。\n\nある日、私は普段と違う道を歩いて駅へ向かった。小さな公園にはベンチがあり、近くの店からパンの香りがした。急いでいると見落としてしまう風景も、少しゆっくり歩くと目に入る。目的地までの時間はほとんど変わらなかったが、その日の道のりはいつもより長く記憶に残った。';
$('passage').textContent = PASSAGE;

// A／B の 2 つの設定。name は読み込んだプリセットの名前、dirty はその後に変えたか
const slots = [{ p: normalize(BASE_PRESET), name: null, dirty: false }, { p: normalize(BASE_PRESET), name: null, dirty: false }];
let active = 0;
const cur = () => slots[active].p;
// 0.8.0：量・提示のしかた・加速の時間はプリセットに保存する（V2 はこの値で提示する）
const cfgOf = (p, over = {}) => renderCfg(p, { amount: p.amount, ...over });
const renderer = new StimulusRenderer($('stimulus'), cfgOf(cur()), 1);
const newAcc = () => ({ n: 0, dots: 0, cov: 0, px: 0, deg: 0, flow: 0, v: 0 });
let acc = newAcc(), shown = null;
let playing = true, t = 0, last = performance.now(), frames = 0, fpsAt = last, fps = 0, worst = 0;

// ---- 設定欄と値の対応 ----
// rebuild：点群を作り直す値（時間は 0 に戻る）。live：描画中にそのまま変えられる値
const FIELDS = {
  mode:        { get: p => p.mode, set: (p, v) => { p.mode = v; }, rebuild: true },
  dir:         { get: p => String(p.dir), set: (p, v) => { p.dir = Number(v); } },
  hub:         { get: p => p.hub, set: (p, v) => { p.hub = v; }, rebuild: true },
  R:           { get: p => p.R, set: (p, v) => { p.R = num(v, 3); }, rebuild: true },
  motion:      { get: p => p.motion, set: (p, v) => { p.motion = v; } },
  accelStart:  { get: p => Math.round(p.motionParams.accelStart * 100), set: (p, v) => { p.motionParams.accelStart = clamp(num(v, 20) / 100, 0, 1); } },
  accelSec:    { get: p => p.motionParams.accelSec, set: (p, v) => { p.motionParams.accelSec = num(v, 6); } },
  reverseSec:  { get: p => p.motionParams.reverseSec, set: (p, v) => { p.motionParams.reverseSec = num(v, 4); } },
  oscPeriod:   { get: p => p.motionParams.oscPeriod, set: (p, v) => { p.motionParams.oscPeriod = num(v, 4); } },
  jitterAxis:  { get: p => p.jitter.axis, set: (p, v) => { p.jitter.axis = v; }, live: true },
  jitterAmp:   { get: p => p.jitter.ampCm, set: (p, v) => { p.jitter.ampCm = num(v, 0); }, live: true },
  jitterPeriod:{ get: p => p.jitter.periodSec, set: (p, v) => { p.jitter.periodSec = num(v, 1); }, live: true },
  count:       { get: p => p.counts[p.mode][p.amount], set: (p, v) => { p.counts[p.mode][p.amount] = clamp(Math.round(num(v, 1400)), 10, 12000); }, rebuild: true },
  drumRadius:  { get: p => p.drumRadius, set: (p, v) => { p.drumRadius = num(v, 5); }, rebuild: true },
  drumLength:  { get: p => p.drumLength, set: (p, v) => { p.drumLength = num(v, 20); }, rebuild: true },
  pxPerCm:     { get: p => p.pxPerCm, set: (p, v) => { p.pxPerCm = clamp(num(v, 63), 10, 200); } },
  viewDistCm:  { get: p => p.viewDistCm, set: (p, v) => { p.viewDistCm = clamp(num(v, 35), 10, 100); } },
  dotSize:     { get: p => p.dotSize, set: (p, v) => { p.dotSize = num(v, 2.5); }, live: true },
  layout:      { get: p => p.layout, set: (p, v) => { p.layout = v; }, rebuild: true },
  shape:       { get: p => p.shape, set: (p, v) => { p.shape = v; }, rebuild: true },
  near:        { get: p => p.near, set: (p, v) => { p.near = num(v, 0.4); }, rebuild: true },
  far:         { get: p => p.far, set: (p, v) => { p.far = num(v, 9); }, rebuild: true },
  depthFade:   { get: p => p.depthFade, set: (p, v) => { p.depthFade = num(v, 1); }, live: true },
  depthSize:   { get: p => p.depthSize, set: (p, v) => { p.depthSize = num(v, 1); }, live: true },
  fov:         { get: p => p.fov, set: (p, v) => { p.fov = num(v, 90); }, rebuild: true },
  clearing:    { get: p => p.clearing, set: (p, v) => { p.clearing = num(v, 0.55); }, live: true },
  blend:       { get: p => p.blend, set: (p, v) => { p.blend = v; } },
  textShow:    { get: p => p.text.show ? '1' : '0', set: (p, v) => { p.text.show = v === '1'; } },
  textSize:    { get: p => p.text.sizePx, set: (p, v) => { p.text.sizePx = num(v, 16); } },
  // 0.10.0：V1 v20 の画面上の量の目標
  eqLow:       { get: p => p.screenDots.low, set: (p, v) => { p.screenDots.low = clamp(Math.round(num(v, 60)), 5, 5000); } },
  eqHigh:      { get: p => p.screenDots.high, set: (p, v) => { p.screenDots.high = clamp(Math.round(num(v, 400)), 5, 5000); } },
  eqSpeed:     { get: p => p.screenSpeedDegS, set: (p, v) => { p.screenSpeedDegS = clamp(num(v, 4), 0.1, 60); } },
  eqDotMax:    { get: p => p.dotMaxPx, set: (p, v) => { p.dotMaxPx = clamp(num(v, 1.25), 0.5, 20); } },
  eqDotMaxDrum: { get: p => p.dotMaxPxDrum ?? '', set: (p, v) => { p.dotMaxPxDrum = v === '' || !(Number(v) > 0) ? null : clamp(Number(v), 0.5, 20); } },   // 空欄 ＝ 全体と同じ
};
function num(v, d) { const x = Number(v); return Number.isFinite(x) ? x : d; }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
const fmt = v => (Math.round(v * 100) / 100).toString();

function applyLook() {
  const p = cur();
  $('stimulus').classList.toggle('normal', p.blend === 'normal');
  $('textArea').hidden = !p.text.show;
  $('passage').style.fontSize = p.text.sizePx + 'px';
}
function rebuild() { renderer.configure(cfgOf(cur())); t = 0; }
function liveUpdate() { const c = cfgOf(cur()); Object.assign(renderer.cfg, { dotSize: c.dotSize, clearing: c.clearing, depthFade: c.depthFade, depthSize: c.depthSize, jitter: c.jitter }); }

// 設定欄に今の値を出す
function showValues() {
  const p = cur();
  for (const [id, f] of Object.entries(FIELDS)) $(id).value = f.get(p);
  const m = p.mode, unit = unitOf(m);
  for (const el of document.querySelectorAll('.unit')) el.textContent = unit;
  $('speedAbs').value = fmt(p.speeds[m]); $('speedMax').value = fmt(p.max[m]);
  $('speedPct').value = Math.round(100 * p.speeds[m] / p.max[m]); $('speedPctV').textContent = `${Math.round(100 * p.speeds[m] / p.max[m])}%`;
  $('speedAll').textContent = '各形の速さ：' + Object.keys(MODES).map(k => `${MODES[k].label} ${fmt(p.speeds[k])} ${unitOf(k)}`).join('、');
  $('density').value = ['500', '1400', '3500'].includes(String(p.counts[m][p.amount])) ? String(p.counts[m][p.amount]) : '';
  $('amount').value = p.amount; $('countWhich').textContent = `${MODES[m].label}・${p.amount === 'high' ? '多め' : '少なめ'}`;
  $('style').value = p.style; $('onsetSec').value = p.onsetSec;
  const lv = dirFor('fall', m, p.hub) === p.dir ? 'fall' : 'rise';
  $('dirMeaning').textContent = `見え方：${m === 'stream' ? (lv === 'fall' ? '広がる流れ（前に倒れる向き）' : '縮む流れ（起き上がる向き）') : (lv === 'fall' ? '景色が上へ流れる＝前に倒れる回転' : '景色が下へ流れる＝起き上がる回転')}`;
  $('ruler').firstElementChild.style.width = `${5 * p.pxPerCm}px`;
  showCompareSettings();
  for (const id of ['depthFade', 'depthSize', 'clearing']) $(id + 'V').textContent = fmt(p[id]);
  for (const el of document.querySelectorAll('[data-for]')) el.hidden = el.dataset.for !== m;
  for (const el of document.querySelectorAll('[data-motion]')) el.hidden = el.dataset.motion !== p.motion;
  for (const el of document.querySelectorAll('[data-jitter]')) el.hidden = p.jitter.axis === 'none';
  $('slotName').textContent = `${'AB'[active]}${slots[active].name ? `（${slots[active].name}${slots[active].dirty ? '・変更あり' : ''}）` : ''}`;
  $('slotA').setAttribute('aria-pressed', String(active === 0)); $('slotB').setAttribute('aria-pressed', String(active === 1));
  applyLook();
}
function changed() { slots[active].dirty = true; showValues(); }

for (const [id, f] of Object.entries(FIELDS)) {
  const el = $(id), ev = el.type === 'range' ? 'input' : 'change';
  el.addEventListener(ev, () => {
    f.set(cur(), el.value);
    if (f.rebuild) rebuild(); else if (f.live) liveUpdate();
    changed();
  });
}
// 速さ：絶対値・割合・最大速度のどれを変えても、今の形の速さ（絶対値）に保存する
$('speedAbs').addEventListener('change', () => { const p = cur(); p.speeds[p.mode] = Math.max(0, num($('speedAbs').value, 0)); changed(); });
$('speedPct').addEventListener('input', () => { const p = cur(); p.speeds[p.mode] = p.max[p.mode] * Number($('speedPct').value) / 100; changed(); });
$('speedMax').addEventListener('change', () => { const p = cur(); p.max[p.mode] = Math.max(0.1, num($('speedMax').value, MODES[p.mode].max)); changed(); });
$('density').addEventListener('change', () => { if (!$('density').value) return; const p = cur(); p.counts[p.mode][p.amount] = Number($('density').value); rebuild(); changed(); });
$('amount').addEventListener('change', () => { cur().amount = $('amount').value; rebuild(); showValues(); changed(); });
$('style').addEventListener('change', () => { cur().style = $('style').value; t = 0; changed(); });
$('onsetSec').addEventListener('change', () => { cur().onsetSec = Math.min(10, Math.max(0.5, num($('onsetSec').value, 2.5))); changed(); });

// ---- A／B ----
function selectSlot(i) { active = i; rebuild(); showValues(); }
$('slotA').addEventListener('click', () => selectSlot(0));
$('slotB').addEventListener('click', () => selectSlot(1));
$('copyAB').addEventListener('click', () => { const o = 1 - active; slots[o] = { p: clonePreset(cur()), name: slots[active].name, dirty: slots[active].dirty }; msg(`${'AB'[active]} を ${'AB'[o]} にコピーしました。`); });
$('resetDefault').addEventListener('click', () => { slots[active] = { p: normalize(BASE_PRESET), name: null, dirty: false }; rebuild(); showValues(); });

// ---- 再生 ----
function setPlaying(v) { playing = v; $('playBtn').textContent = v ? '停止' : '再生'; $('playBtn').classList.toggle('on', v); last = performance.now(); if (v) keepAwake(); }
$('playBtn').addEventListener('click', () => setPlaying(!playing));
$('restartBtn').addEventListener('click', () => { t = 0; renderer.reset(); });
$('panelBtn').addEventListener('click', () => { const h = !$('panel').hidden; $('panel').hidden = h; $('panelBtn').setAttribute('aria-pressed', String(!h)); });
$('fsBtn').addEventListener('click', async () => {
  const d = document, el = d.documentElement;
  try {
    if (d.fullscreenElement || d.webkitFullscreenElement) await (d.exitFullscreen?.() ?? d.webkitExitFullscreen?.());
    else if (el.requestFullscreen) await el.requestFullscreen(); else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
    else msgInfo('この端末のブラウザは全画面に対応していません（iPhone は「ホーム画面に追加」で開くと全画面に近くなります）。');
  } catch { msgInfo('全画面にできませんでした。'); }
  keepAwake();
});
// 画面を消さない（Wake Lock。対応していないブラウザでは何もしない）
let wakeLock = null;
async function keepAwake() { try { if (!wakeLock && navigator.wakeLock && document.visibilityState === 'visible') { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } } catch { /* optional */ } }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { last = performance.now(); keepAwake(); } });
addEventListener('pointerdown', keepAwake, { once: true });
addEventListener('resize', () => renderer.resize());
let infoMsg = '', infoUntil = 0;
function msgInfo(s) { infoMsg = s; infoUntil = performance.now() + 4000; }

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  const loop = num($('loopSec').value, 0);
  if (playing) { t += dt; if (loop > 0 && t >= loop) { t = 0; renderer.reset(); } }
  const p = cur(), onset = p.style === 'onset' ? Math.min(1, t / Math.max(0.1, p.onsetSec)) : 1;
  const rate = playing ? rateFor(p, t) * onset : 0;
  renderer.draw(playing ? dt : 0, rate);
  // 画面の量（1 秒ごとの平均）
  const sm = screenMetrics(renderer.stats, p);
  if (sm && playing && dt > 0) { acc.n++; acc.dots += sm.dots; acc.cov += sm.coveragePct; if (sm.meanSpeedDegS !== null) { acc.px += sm.meanSpeedPxS; acc.deg += sm.meanSpeedDegS; acc.flow += sm.flow; acc.v++; } }
  frames++; worst = Math.max(worst, now - (frame.prev ?? now)); frame.prev = now;
  if (now - fpsAt >= 1000) { fps = frames * 1000 / (now - fpsAt); frames = 0; fpsAt = now; frame.worst = worst; worst = 0;
    shown = acc.n ? { dots: acc.dots / acc.n, cov: acc.cov / acc.n, px: acc.v ? acc.px / acc.v : 0, deg: acc.v ? acc.deg / acc.v : 0, flow: acc.v ? acc.flow / acc.v : 0 } : shown; acc = newAcc(); }
  $('clock').textContent = `${t.toFixed(1)} 秒`;
  $('info').textContent = now < infoUntil ? infoMsg : `${'AB'[active]}${slots[active].name ? ' ' + slots[active].name : ''} ・ ${MODES[p.mode].label} ${p.dir > 0 ? '前進' : '後退'} ${fmt(rate)} ${unitOf(p.mode)} ・ 描画 ${fps.toFixed(0)} fps（最長 ${(frame.worst ?? 0).toFixed(0)} ms）${shown ? `\n画面 ${shown.dots.toFixed(0)} 粒 ・ 平均の速さ ${shown.deg.toFixed(1)}°/s（${shown.px.toFixed(0)} px/s）・ 被覆率 ${shown.cov.toFixed(2)}% ・ 流量 ${shown.flow.toFixed(1)}` : ''}`;
  requestAnimationFrame(frame);
}

// ---- 「感じた」 ----
const felt = []; let feltOn = false;
$('feltBtn').addEventListener('click', () => {
  feltOn = !feltOn;
  $('feltBtn').setAttribute('aria-pressed', String(feltOn)); $('feltBtn').textContent = feltOn ? '消えた' : '感じた';
  const s = slots[active], e = { n: felt.length + 1, kind: feltOn ? 'felt_on' : 'felt_off', t: Number(t.toFixed(3)), at: new Date().toISOString(), slot: 'AB'[active], preset: s.name ?? '', modified: s.dirty, playing, settings: clonePreset(s.p), amount: s.p.amount, style: s.p.style };
  felt.push(e);
  const li = document.createElement('li');
  li.textContent = `${e.t.toFixed(1)} 秒 ${feltOn ? '感じた' : '消えた'} ・ ${e.slot}${e.preset ? ' ' + e.preset : ''}${e.modified ? '（変更あり）' : ''} ・ ${MODES[e.settings.mode].label} ${fmt(e.settings.speeds[e.settings.mode])} ${unitOf(e.settings.mode)} ${e.amount === 'high' ? '多め' : '少なめ'} ${e.style === 'onset' ? '動き出し' : '出現'}`;
  $('feltLog').prepend(li);
});
// 再生をやり直したら「感じた」も戻す
$('restartBtn').addEventListener('click', () => { if (feltOn) $('feltBtn').click(); });
const csvCell = v => { const s = String(v ?? ''); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
const stamp = () => new Date().toISOString().replace(/[:.]/g, '-');
$('feltCsv').addEventListener('click', () => {
  if (!felt.length) { msg('記録がありません。'); return; }
  const keys = ['n', 'kind', 't', 'at', 'slot', 'preset', 'modified', 'mode', 'dir', 'speed', 'unit', 'motion', 'count', 'jitterAxis', 'settingsJson', 'amount', 'style'];
  const rows = felt.map(e => [e.n, e.kind, e.t, e.at, e.slot, e.preset, e.modified, e.settings.mode, e.settings.dir, e.settings.speeds[e.settings.mode], unitOf(e.settings.mode), e.settings.motion, e.settings.counts[e.settings.mode][e.amount], e.settings.jitter.axis, JSON.stringify(e.settings), e.amount, e.style]);
  download(`vection-tune-felt-${stamp()}.csv`, '﻿' + [keys, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
});
$('feltClear').addEventListener('click', () => { if (felt.length && confirm('「感じた」の記録を消しますか？')) { felt.length = 0; $('feltLog').replaceChildren(); } });

// ---- プリセット ----
function msg(s) { $('presetMsg').textContent = s; }
function showPresets() {
  const s = loadStore(), names = Object.keys(s.presets).sort();
  const opts = (sel, withBuiltin) => { const el = $(sel), keep = el.value; el.replaceChildren(); if (withBuiltin) el.add(new Option(withBuiltin, '')); for (const n of names) el.add(new Option(n, n)); el.value = names.includes(keep) ? keep : (el.options[0]?.value ?? ''); };
  opts('presetList', names.length ? null : '（保存したプリセットはありません）');
  opts('roleMain', '（指定なし：組み込みの既定）'); opts('roleDemo', '（指定なし：組み込みの既定＝ストリーム・前進・速め）'); opts('roleV2', '（指定なし：本番の基準と同じ）');
  $('roleMain').value = s.roles.main ?? ''; $('roleDemo').value = s.roles.demo ?? ''; $('roleV2').value = s.roles.v2 ?? '';
}
$('presetSave').addEventListener('click', () => {
  const name = $('presetName').value.trim();
  if (!name) { msg('名前を入れてください。'); return; }
  if (loadStore().presets[name] && !confirm(`「${name}」を上書きしますか？`)) return;
  savePreset(name, cur()); slots[active].name = name; slots[active].dirty = false; showPresets(); $('presetList').value = name; showValues();
  msg(`「${name}」を保存しました。`);
});
$('presetLoad').addEventListener('click', () => {
  const name = $('presetList').value, p = loadStore().presets[name];
  if (!p) return;
  slots[active] = { p: normalize(p), name, dirty: false }; $('presetName').value = name; rebuild(); showValues(); msg(`「${name}」を ${'AB'[active]} に読み込みました。`);
});
$('presetDelete').addEventListener('click', () => {
  const name = $('presetList').value;
  if (!name || !confirm(`「${name}」を削除しますか？（本番の基準・見本に指定していた場合は、指定も外れます）`)) return;
  deletePreset(name); for (const s of slots) if (s.name === name) { s.name = null; s.dirty = true; } showPresets(); showValues(); msg(`「${name}」を削除しました。`);
});
for (const [id, role] of [['roleMain', 'main'], ['roleDemo', 'demo'], ['roleV2', 'v2']]) $(id).addEventListener('change', () => { setRole(role, $(id).value || null); showPresets(); msg(`${ROLES[role]}：${$(id).value || '組み込みの既定'}`); });
$('presetExport').addEventListener('click', () => download(`vection-presets-${stamp()}.json`, exportJSON(), 'application/json'));
$('presetImport').addEventListener('change', async () => {
  const f = $('presetImport').files[0]; if (!f) return;
  try { const n = importJSON(await f.text()); showPresets(); msg(`${n} 件を読み込みました（同じ名前は上書き）。`); } catch (e) { msg(`読み込めませんでした：${e.message}`); }
  $('presetImport').value = '';
});

// ---- 3 パターンの比較：画面と同じ大きさの見えないキャンバスで、各パターン×量を 1.5 秒ぶん描いて測る ----
const cmp = {};
function showCompareSettings() {
  const p = cur(), f = v => v === undefined || v === null ? '—' : v;
  const row = m => { const lo = cmp[m + '/low'], hi = cmp[m + '/high'];
    return `<tr><td>${MODES[m].label}</td><td>${fmt(p.speeds[m])} ${unitOf(m)}</td><td>${p.counts[m].low}／${p.counts[m].high}</td><td>${f(lo?.dots)}／${f(hi?.dots)}</td><td>${f(hi?.deg)}</td><td>${f(lo?.cov)}／${f(hi?.cov)}</td><td>${f(lo?.flow)}／${f(hi?.flow)}</td></tr>`; };
  $('cmpTable').innerHTML = '<tr><th>パターン</th><th>速さ</th><th>設定の数 少／多</th><th>画面の粒 少／多</th><th>平均 °/s</th><th>被覆率 % 少／多</th><th>流量 少／多</th></tr>' + Object.keys(MODES).map(row).join('');
}
function measureAll() {
  const p = cur(), cv = document.createElement('canvas');
  cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;visibility:hidden;pointer-events:none';
  $('stage').append(cv);
  try {
    for (const m of Object.keys(MODES)) for (const a of ['low', 'high']) {
      const r = new StimulusRenderer(cv, renderCfg(p, { mode: m, amount: a }), 1), rate = Math.abs(p.speeds[m]);
      let n = 0, dots = 0, cov = 0, deg = 0, flow = 0;
      for (let k = 0; k < 91; k++) { r.draw(1 / 60, rate); if (!k) continue; const sm = screenMetrics(r.stats, p); n++; dots += sm.dots; cov += sm.coveragePct; deg += sm.meanSpeedDegS ?? 0; flow += sm.flow ?? 0; }
      cmp[m + '/' + a] = { dots: Math.round(dots / n), cov: (cov / n).toFixed(2), deg: (deg / n).toFixed(1), flow: (flow / n).toFixed(1) };
    }
  } finally { cv.remove(); }
  $('cmpNote').textContent = `測った条件：今の ${'AB'[active]} の設定、画面 ${Math.round(renderer.W)}×${Math.round(renderer.H)} px、等速、1.5 秒の平均（${new Date().toLocaleTimeString()}）。速さ・粒の数を変えたら測り直してください。`;
  showCompareSettings();
}
$('cmpRun').addEventListener('click', measureAll);

// ---- 0.10.0：V1 v20 のそろえた値。実験の画面と同じく、上下に同じ高さの帯（画面の高さの 11%、最小 60 px）を除いた範囲で計算する ----
function eqRun() {
  const p = cur(), W = innerWidth, band = Math.max(60, 0.11 * innerHeight), H = Math.max(100, innerHeight - 2 * band);
  const r = equalize(p, { size: { W, H }, seed: 1 }), f = (v, d = 1) => v === null || v === undefined ? '—' : Number(v).toFixed(d);
  const row = k => { const x = r.results[k];
    return `<tr><td>${PATTERNS[k].label}</td>${['low', 'high'].map(a => `<td>${x[a].count}</td><td>${f(x[a].speed, 2)} ${unitOf(x[a].mode)}</td><td class="${x[a].ok ? '' : 'bad'}">${f(x[a].dots, 0)}</td><td class="${x[a].ok ? '' : 'bad'}">${f(x[a].meanSpeedDegS, 2)}</td><td>${f(x[a].coveragePct, 2)}</td><td>${f(x[a].meanRadiusPx, 2)}</td>`).join('')}</tr>`; };
  $('eqTable').innerHTML = '<tr><th rowspan="2">パターン</th><th colspan="6">少</th><th colspan="6">多</th></tr><tr>' + '<th>置く数</th><th>速さ</th><th>画面の粒</th><th>平均 °/s</th><th>被覆率 %</th><th>平均の半径 px</th>'.repeat(2) + '</tr>' + Object.keys(PATTERNS).map(row).join('');
  const cr = a => r.coverageRatio[a] === null ? '—' : `${r.coverageRatio[a].toFixed(2)} 倍（${r.coverageRatio[a] <= 2.5 ? '2.5 倍以内' : '2.5 倍を超える'}）`;
  $('eqNote').textContent = `目標：画面の粒 少 ${p.screenDots.low}・多 ${p.screenDots.high}（${(p.screenDots.high / p.screenDots.low).toFixed(1)} 倍）、平均の速さ ${p.screenSpeedDegS} °/s、粒の半径の上限 ${p.dotMaxPx} px（ドラム ${p.dotMaxPxDrum ?? '全体と同じ'}${p.dotMaxPxDrum ? ' px' : ''}）。` +
    `${r.allOk ? 'すべて目標の ±10% に入りました。' : '赤い値は ±10% に入っていません（置く数の上限などのため）。'}同じ量での被覆率の差（最大 ÷ 最小）：少 ${cr('low')}、多 ${cr('high')}。` +
    `計算した範囲 ${r.size.W}×${r.size.H} px、${r.computeMs} ms（${new Date().toLocaleTimeString()}）。実験では使うプリセット・画面の大きさで開始のたびに計算し直し、記録に残します。`;
}
$('eqRun').addEventListener('click', eqRun);

showPresets(); showValues(); measureAll(); keepAwake(); requestAnimationFrame(frame);
