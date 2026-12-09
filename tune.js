// 刺激の調整ページ（0.6.0）。カメラ・記録は使わない。決めた値はプリセットとして端末内に保存し、実験の画面で使う。
import { StimulusRenderer, MODES } from './stimulus.js?v=0.6.0';
import { BASE_PRESET, ROLES, normalize, clonePreset, loadStore, savePreset, deletePreset, setRole, exportJSON, importJSON, renderCfg, rateFor, unitOf as unitRaw } from './presets.js?v=0.6.0';
const unitOf = m => unitRaw(m) === 'deg/s' ? '°/s' : unitRaw(m);

const $ = id => document.getElementById(id);
const PASSAGE = '図書館の窓から見える一本の木は、季節によって姿を変える。春には小さな葉が開き、夏には道に大きな影を落とす。秋になると葉の色が変わり、冬には枝の形がはっきり見える。同じ場所でも、時間を変えて眺めると新しい発見がある。\n\nある日、私は普段と違う道を歩いて駅へ向かった。小さな公園にはベンチがあり、近くの店からパンの香りがした。急いでいると見落としてしまう風景も、少しゆっくり歩くと目に入る。目的地までの時間はほとんど変わらなかったが、その日の道のりはいつもより長く記憶に残った。';
$('passage').textContent = PASSAGE;

// A／B の 2 つの設定。name は読み込んだプリセットの名前、dirty はその後に変えたか
const slots = [{ p: normalize(BASE_PRESET), name: null, dirty: false }, { p: normalize(BASE_PRESET), name: null, dirty: false }];
let active = 0;
const cur = () => slots[active].p;
const renderer = new StimulusRenderer($('stimulus'), renderCfg(cur()), 1);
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
  count:       { get: p => p.count, set: (p, v) => { p.count = clamp(Math.round(num(v, 1400)), 50, 12000); }, rebuild: true },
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
function rebuild() { renderer.configure(renderCfg(cur())); t = 0; }
function liveUpdate() { const c = renderCfg(cur()); Object.assign(renderer.cfg, { dotSize: c.dotSize, clearing: c.clearing, depthFade: c.depthFade, depthSize: c.depthSize, jitter: c.jitter }); }

// 設定欄に今の値を出す
function showValues() {
  const p = cur();
  for (const [id, f] of Object.entries(FIELDS)) $(id).value = f.get(p);
  const m = p.mode, unit = unitOf(m);
  for (const el of document.querySelectorAll('.unit')) el.textContent = unit;
  $('speedAbs').value = fmt(p.speeds[m]); $('speedMax').value = fmt(p.max[m]);
  $('speedPct').value = Math.round(100 * p.speeds[m] / p.max[m]); $('speedPctV').textContent = `${Math.round(100 * p.speeds[m] / p.max[m])}%`;
  $('speedAll').textContent = '各形の速さ：' + Object.keys(MODES).map(k => `${MODES[k].label} ${fmt(p.speeds[k])} ${unitOf(k)}`).join('、');
  $('density').value = ['500', '1400', '3500'].includes(String(p.count)) ? String(p.count) : '';
  for (const id of ['depthFade', 'depthSize', 'clearing']) $(id + 'V').textContent = fmt(p[id]);
  for (const el of document.querySelectorAll('[data-for="wheel"]')) el.hidden = m !== 'wheel';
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
$('density').addEventListener('change', () => { if (!$('density').value) return; cur().count = Number($('density').value); rebuild(); changed(); });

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
  const p = cur(), rate = playing ? rateFor(p, t) : 0;
  renderer.draw(playing ? dt : 0, rate);
  frames++; worst = Math.max(worst, now - (frame.prev ?? now)); frame.prev = now;
  if (now - fpsAt >= 1000) { fps = frames * 1000 / (now - fpsAt); frames = 0; fpsAt = now; frame.worst = worst; worst = 0; }
  $('clock').textContent = `${t.toFixed(1)} 秒`;
  $('info').textContent = now < infoUntil ? infoMsg : `${'AB'[active]}${slots[active].name ? ' ' + slots[active].name : ''} ・ ${MODES[p.mode].label} ${p.dir > 0 ? '前進' : '後退'} ${fmt(rate)} ${unitOf(p.mode)} ・ 描画 ${fps.toFixed(0)} fps（最長 ${(frame.worst ?? 0).toFixed(0)} ms）・ 点 ${renderer.n}`;
  requestAnimationFrame(frame);
}

// ---- 「感じた」 ----
const felt = []; let feltOn = false;
$('feltBtn').addEventListener('click', () => {
  feltOn = !feltOn;
  $('feltBtn').setAttribute('aria-pressed', String(feltOn)); $('feltBtn').textContent = feltOn ? '消えた' : '感じた';
  const s = slots[active], e = { n: felt.length + 1, kind: feltOn ? 'felt_on' : 'felt_off', t: Number(t.toFixed(3)), at: new Date().toISOString(), slot: 'AB'[active], preset: s.name ?? '', modified: s.dirty, playing, settings: clonePreset(s.p) };
  felt.push(e);
  const li = document.createElement('li');
  li.textContent = `${e.t.toFixed(1)} 秒 ${feltOn ? '感じた' : '消えた'} ・ ${e.slot}${e.preset ? ' ' + e.preset : ''}${e.modified ? '（変更あり）' : ''} ・ ${MODES[e.settings.mode].label} ${fmt(e.settings.speeds[e.settings.mode])} ${unitOf(e.settings.mode)} ${e.settings.motion}`;
  $('feltLog').prepend(li);
});
// 再生をやり直したら「感じた」も戻す
$('restartBtn').addEventListener('click', () => { if (feltOn) $('feltBtn').click(); });
const csvCell = v => { const s = String(v ?? ''); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
const stamp = () => new Date().toISOString().replace(/[:.]/g, '-');
$('feltCsv').addEventListener('click', () => {
  if (!felt.length) { msg('記録がありません。'); return; }
  const keys = ['n', 'kind', 't', 'at', 'slot', 'preset', 'modified', 'mode', 'dir', 'speed', 'unit', 'motion', 'count', 'jitterAxis', 'settingsJson'];
  const rows = felt.map(e => [e.n, e.kind, e.t, e.at, e.slot, e.preset, e.modified, e.settings.mode, e.settings.dir, e.settings.speeds[e.settings.mode], unitOf(e.settings.mode), e.settings.motion, e.settings.count, e.settings.jitter.axis, JSON.stringify(e.settings)]);
  download(`vection-tune-felt-${stamp()}.csv`, '﻿' + [keys, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
});
$('feltClear').addEventListener('click', () => { if (felt.length && confirm('「感じた」の記録を消しますか？')) { felt.length = 0; $('feltLog').replaceChildren(); } });

// ---- プリセット ----
function msg(s) { $('presetMsg').textContent = s; }
function showPresets() {
  const s = loadStore(), names = Object.keys(s.presets).sort();
  const opts = (sel, withBuiltin) => { const el = $(sel), keep = el.value; el.replaceChildren(); if (withBuiltin) el.add(new Option(withBuiltin, '')); for (const n of names) el.add(new Option(n, n)); el.value = names.includes(keep) ? keep : (el.options[0]?.value ?? ''); };
  opts('presetList', names.length ? null : '（保存したプリセットはありません）');
  opts('roleMain', '（指定なし：組み込みの既定）'); opts('roleDemo', '（指定なし：組み込みの既定＝ストリーム・前進・速め）');
  $('roleMain').value = s.roles.main ?? ''; $('roleDemo').value = s.roles.demo ?? '';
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
for (const [id, role] of [['roleMain', 'main'], ['roleDemo', 'demo']]) $(id).addEventListener('change', () => { setRole(role, $(id).value || null); showPresets(); msg(`${ROLES[role]}：${$(id).value || '組み込みの既定'}`); });
$('presetExport').addEventListener('click', () => download(`vection-presets-${stamp()}.json`, exportJSON(), 'application/json'));
$('presetImport').addEventListener('change', async () => {
  const f = $('presetImport').files[0]; if (!f) return;
  try { const n = importJSON(await f.text()); showPresets(); msg(`${n} 件を読み込みました（同じ名前は上書き）。`); } catch (e) { msg(`読み込めませんでした：${e.message}`); }
  $('presetImport').value = '';
});

showPresets(); showValues(); keepAwake(); requestAnimationFrame(frame);
