// V2：オンライン実験（被験者が自分のスマホで一人で行う）。URL：?pid=…&order=1〜4&send=https://…（P99 だけ &dev=1）。広く配る入り口：?open=1&send=…（番号は自動、order はなければくじ）
import { FILE_VERSION as V_CONFIG, VERSION, CONDITIONS, DEFAULTS, FIELDS, loadDev, saveDev, clearDev, sanitize, validOrders, levelFor } from './config.js?v=0.8.1';
import { FILE_VERSION as V_TRIGGER, relTrigger, absTrigger } from './trigger.js?v=0.8.1';
import { FILE_VERSION as V_TASKS, TaskBank, checkQuestions, statsByType, shuffle, Generator } from './tasks.js?v=0.8.1';
import * as store from './store.js?v=0.8.1';
import { FILE_VERSION as V_FIGURE, FIGURE, SEAT_FIGURE, CARD_FIGURE } from './figure.js?v=0.8.1';
import { FILE_VERSION as V_SENSOR, Sensor, isPortrait, IMU } from './sensor.js?v=0.8.1';
import { StimulusRenderer, STIM_VERSION } from '../stimulus2.js?v=0.17.0';

export const FILE_VERSION = 'v2-0.8.1';
// 実際に動いているファイルの版（index.html が確かめ、記録にも残す）
export const fileVersions = () => ({ 'v2.js': FILE_VERSION, 'config.js': V_CONFIG, 'trigger.js': V_TRIGGER, 'tasks.js': V_TASKS, 'store.js': store.FILE_VERSION, 'figure.js': V_FIGURE, 'sensor.js': V_SENSOR, 'v2.css': getComputedStyle(document.documentElement).getPropertyValue('--file-version').replace(/["'\s]/g, '') || null });
let loaded = null;   // index.html の版と、確かめた結果

const $ = id => document.getElementById(id), sleep = ms => new Promise(r => setTimeout(r, ms));
const median = a => { const b = a.filter(Number.isFinite).sort((x, y) => x - y), n = b.length; return n ? (b[(n - 1) >> 1] + b[n >> 1]) / 2 : null; };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const button = (text, cls, fn) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; };
const r = (x, d = 2) => typeof x === 'number' && Number.isFinite(x) ? +x.toFixed(d) : null;

// ---------------------------------------------------------------- URL
const Q = new URLSearchParams(location.search);
// 広く配る入り口（0.8.0）：pid がなく open=1 のとき。番号とくじの order は、同じ端末で開き直したときは同じものを使う（名前を入れたときに端末へ保存）
const OPEN_KEY = 'posture-vection-lab.v2.open', open = !Q.has('pid') && Q.get('open') === '1';
const pick = n => { const a = new Uint32Array(1), top = 2 ** 32 - 2 ** 32 % n; do crypto.getRandomValues(a); while (a[0] >= top); return a[0] % n; };   // 0〜n−1。どれも同じ確率
const ticket = (() => {
  if (!open) return null; let x = null; try { x = JSON.parse(localStorage.getItem(OPEN_KEY)); } catch { /* 使えない端末では毎回新しい番号 */ }
  if (x && /^F-[A-Z0-9]{6}$/.test(x.pid) && [1, 2, 3, 4].includes(x.order)) return { pid: x.pid, order: x.order, name: typeof x.name === 'string' ? x.name.slice(0, 20) : '', returning: true };
  const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; return { pid: 'F-' + Array.from({ length: 6 }, () => L[pick(L.length)]).join(''), order: 1 + pick(4), name: '', returning: false };   // 読み違えやすい I・O・0・1 は使わない
})();
const pid = open ? ticket.pid : /^[A-Za-z0-9_-]{1,24}$/.test(Q.get('pid') || '') ? Q.get('pid') : null;
const orderNo = open && !Q.has('order') ? ticket.order : ['1', '2', '3', '4'].includes(Q.get('order')) ? Number(Q.get('order')) : null;
const isTest = pid === 'P99', dev = isTest && Q.get('dev') === '1';
const local = h => h === 'localhost' || h === '127.0.0.1';
const sendUrl = (() => { try { const u = new URL(Q.get('send')); return u.protocol === 'https:' || (u.protocol === 'http:' && local(u.hostname) && local(location.hostname)) ? u.href : null; } catch { return null; } })();
let cfg = dev ? loadDev() : sanitize(null);

// ---------------------------------------------------------------- 記録
const COLS = ['t', 'h', 'hSmooth', 'dh', 'pitch', 'yaw', 'roll', 'tiltFB', 'tiltLR', 'face', 'faceValid', 'imu', 'relOver', 'absOver', 'relOn', 'absOn', 'shown', 'moving', 'phase', 'block', 'irisPx', 'ipdPx', 'inferenceMs', 'level', 'density', 'opacity'];
const PHASES = ['check', 'baseline', 'practice', 'task', 'questions', 'survey', 'other', 'waiting', 'filler'];
const clock = { dateNowMs: Date.now(), perfNowMs: performance.now() };
const rec = { frames: [], events: [], answers: [], reading: [], baselines: [], blocks: [], away: [], survey: null, started: false };
const S = { phase: 'other', block: -1, h0: null, buf: [], rel: null, abs: null, shown: 0, moving: 0, cond: null, latest: null, lostSince: null, ended: false, skip: null, taskOn: false, collect: null };
const log = (type, d = {}) => { if (rec.started) rec.events.push({ t: r(performance.now(), 1), type, phase: S.phase, block: S.block, ...d }); };
const phase = p => { S.phase = p; document.body.classList.toggle('in-task', ['task', 'practice', 'filler'].includes(p)); log('phase'); };
window.__v2 = { rec, S, get cfg() { return cfg; } };   // 動作確認用（値を見るだけ）

// ---------------------------------------------------------------- 画面
const ABORT = Symbol('abort'); let rejectAbort = () => {}, aborted = new Promise((_, ng) => { rejectAbort = () => ng(ABORT); }); aborted.catch(() => {});
const until = p => Promise.race([p, aborted]);   // どこで待っていても「中止」で抜ける
function show(...nodes) { $('task').hidden = true; $('screen').hidden = false; $('screen').replaceChildren(...nodes, el('p', 'ver', VERSION)); scrollTo(0, 0); }
const press = (text, cls = 'primary') => { let b; const p = new Promise(ok => { b = button(text, cls, () => { b.disabled = true; ok(); }); }); return [b, p]; };
function say(text) { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'ja-JP'; speechSynthesis.speak(u); } catch { /* 音声が使えない端末では文字だけ */ } }
function ask(text, yes, no) { return new Promise(ok => { $('dialogText').textContent = text; $('dialogYes').textContent = yes; $('dialogNo').textContent = no; $('dialog').hidden = false; const f = v => () => { $('dialog').hidden = true; ok(v); }; $('dialogYes').onclick = f(true); $('dialogNo').onclick = f(false); }); }
$('abort').onclick = async () => {
  if (S.ended || !$('dialog').hidden) return;
  log('abort_pressed'); S.paused = true; applyOutput(); const t0 = performance.now();   // S.paused の間は、残り時間・判定・基準の姿勢を止める
  const yes = await ask(`実験を中止しますか？ ここまでの記録を${sendUrl ? '送って' : '保存して'}終わります。`, '中止する', '続ける');
  S.paused = false; log('abort_confirm', { shownAt: r(t0, 1), choice: yes ? 'abort' : 'continue', durationMs: r(performance.now() - t0, 0) });
  if (yes) { log('abort'); rejectAbort(); } else { log('abort_cancelled'); applyOutput(); }
};
function checkRotate() { $('rotate').hidden = isPortrait() || !rec.started || S.ended; }
addEventListener('resize', () => { checkRotate(); if (stim && S.taskOn) { fitStim(); S.still = false; paintLayers(); } }); screen.orientation?.addEventListener?.('change', checkRotate);

// ---------------------------------------------------------------- 刺激と帯（課題の文字の後ろ）
let stim = null, lastDraw = 0, layers = [];   // layers：段ごとの格子（0 は stim と同じ）。量連動のときだけ 3 枚、ほかは 1 枚
const seed = (() => { let h = 0x811c9dc5; for (const c of pid || '') { h ^= c.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h || 1; })();
const levelDensity = i => [cfg.density, cfg.density1, cfg.density2][i];
const stimCfg = (i = 0) => ({ mode: 'wheel', hub: 'down', R: 2, layout: 'grid', density: levelDensity(i), dmaxMm: cfg.dmaxMm, d0: 1, pxPerCm: 63, fov: 90, near: 0.4, far: 9, clearing: cfg.clearing });
// 焦点距離を V1 の刺激の高さ（画面の高さ − 上下の帯。#v1area が V1 の CSS と同じ計算）から決め、見える範囲を V1 と同じにする。刺激は画面いっぱいに描く
let fit = null;
function fitStim() {
  const H = $('stim').clientHeight, h1 = $('v1area').clientHeight || H;
  for (const s of layers) { s.cfg.fov = 2 * Math.atan(H / h1) * 180 / Math.PI; s.resize(); }   // V1：縦 h1 px が 90°
  // 列の数が奇数の段は、点の列がカメラの真正面（左右の真ん中）を通ってしまうので、横に半目ずらす。偶数の段（段 0 は 14）と同じく、カメラが列と列の間を通る
  for (const s of layers.slice(1)) if (s.space.perSide % 2) { s.w = s.w.slice(); for (let k = 0; k < s.w.length; k += 3) s.w[k] += s.space.spacing / 2; }
  fit = { canvasPx: [Math.round(stim.W), Math.round(stim.H)], v1HeightPx: h1, focalPx: r(stim.f, 1), fovVerticalDeg: r(stim.cfg.fov, 1), fovHorizontalDeg: r(2 * Math.atan(stim.W / 2 / stim.f) * 180 / Math.PI, 1) };
}
const omega = () => (cfg.direction === 'fall' ? 1 : -1) * cfg.omegaDegS;   // 符号つきの ω。V1 の dirFor と同じ
// 量連動の段。now：いまの段、from：消えていく段（切り替えの間だけ）、want：行きたい段。1 段ずつ、切り替えが終わってから次へ
const LV = { now: 0, from: null, t0: 0, want: 0, max: 0 };
const resetLevel = () => Object.assign(LV, { now: 0, from: null, t0: 0, want: 0, max: 0 });
function layerWeights(t) {
  const w = [0, 0, 0], k = LV.from === null ? 1 : cfg.levelFadeSec > 0 ? Math.min(1, Math.max(0, t - LV.t0) / cfg.levelFadeSec / 1000) : 1;
  if (k >= 1) LV.from = null; else w[LV.from] = 1 - k; w[LV.now] = k; return w;
}
function stepLevel(t) {
  layerWeights(t); if (LV.from !== null || LV.want === LV.now) return false;
  LV.from = LV.now; LV.now += Math.sign(LV.want - LV.now); LV.t0 = t; if (S.moving) LV.max = Math.max(LV.max, LV.now);
  log('level', { from: LV.from, level: LV.now, want: LV.want, moving: S.moving, h: r(S.latest?.hs) }); return true;
}
// 格子の濃さを画面に反映し、記録用の値（濃さ・密度）を残す
function paintLayers() {
  const c = S.cond, base = CONDITIONS[c]?.idle ? (S.moving ? cfg.movingOpacity : cfg.idleOpacity) : 1, w = layerWeights(performance.now()); let den = 0;
  ['stim', 'stim1', 'stim2'].forEach((id, i) => { const cv = $(id), on = S.visible && !!layers[i] && w[i] > 0; cv.style.visibility = on ? 'visible' : 'hidden'; cv.style.opacity = +(base * w[i]).toFixed(3); if (on) den += w[i] * layers[i].space.density; });
  S.opacity = S.visible ? base : 0; S.density = den;
}
// 判定の状態から、いま出すものを決める。shown：帯か動く刺激が出ている／moving：点が動いている
function applyOutput() {
  const on = S.taskOn && !S.paused && !document.hidden && !!S[cfg.method]?.on, c = S.cond;
  const shown = on && c !== 'none' && !!c ? 1 : 0, moving = shown && CONDITIONS[c].moving ? 1 : 0;
  $('notice').hidden = !(shown && c === 'notice');
  S.visible = S.taskOn && !S.paused && !!(CONDITIONS[c]?.idle || (c === 'appear' && moving));
  if (shown !== S.shown) { S.shown = shown; S.moving = moving; if (shown) S.presented++; log(shown ? 'stim_start' : 'stim_end', { condition: c, ...(CONDITIONS[c]?.moving ? { direction: cfg.direction, omegaDegS: omega() } : {}) }); if (shown && c === 'appear') lastDraw = 0; }
  if (!moving) LV.want = 0;   // 止まったら、いちばん粗い格子へ戻す
  paintLayers();
}
let frameReq = 0;
function drawLoop(t) {
  if (!S.taskOn) return; frameReq = requestAnimationFrame(drawLoop);
  const dt = lastDraw ? (t - lastDraw) / 1000 : 0; lastDraw = t;
  if (!stim || !S.visible) return;
  const stepped = S.cond === 'graded' && stepLevel(performance.now()); if (stepped) S.still = false;
  if (LV.from !== null || stepped || S.fading) paintLayers(); S.fading = LV.from !== null;
  if (!S.moving && S.still) return;
  const theta = S.theta; for (const [i, s] of layers.entries()) if (i === LV.now || i === LV.from) { s.theta = theta; s.draw(S.moving ? dt : 0, S.moving ? omega() : 0); S.theta = s.theta; }   // どの段も同じカメラの動き
  S.still = !S.moving;
}

// ---------------------------------------------------------------- フレームごとの判定と記録
function evaluate(t, hs) {
  if (!S.taskOn || S.paused) return;
  const dh = hs !== null && S.h0 !== null ? hs - S.h0 : null;
  for (const [k, v] of [['rel', dh], ['abs', hs]]) {
    const e = S[k].update(t, v); if (!e) continue;
    log(e.type === 'on' ? 'judge_start' : 'judge_end', { method: k, active: k === cfg.method, h: r(hs), dh: r(dh), ...(e.type === 'on' ? { overMs: r(e.overMs, 0) } : { reason: e.reason, durationMs: r(e.durationMs, 0) }) });
  }
  applyOutput();
  const over = cfg.method === 'abs' ? (hs === null ? null : hs - cfg.absOnDeg) : dh === null ? null : dh - cfg.relOnDeg;   // 出す角度を超えた量。見失っている間は、段をそのままにする
  if (S.cond === 'graded' && S.moving && over !== null) LV.want = levelFor(cfg, over, LV.want);
}
function onFrame(f) {
  const seen = f.h !== null; let hs = null;
  if (seen) { S.buf.push([f.t, f.h]); while (S.buf.length && S.buf[0][0] < f.t - cfg.smoothSec * 1000) S.buf.shift(); hs = median(S.buf.map(x => x[1])); }
  if (!seen && S.lostSince === null) { S.lostSince = f.t; log('lost_start', { reason: !f.face ? 'face' : !f.portrait ? 'landscape' : 'imu' }); }
  else if (seen && S.lostSince !== null) { log('lost_end', { durationMs: r(f.t - S.lostSince, 0) }); S.lostSince = null; }
  evaluate(f.t, hs); S.lastFrameAt = performance.now();
  const dh = hs !== null && S.h0 !== null ? hs - S.h0 : null;
  S.latest = { ...f, hs, dh }; S.collect?.push(f); S.watch?.(S.latest);
  if (rec.started) rec.frames.push([r(f.t, 1), r(f.h), r(hs), r(dh), r(f.pitch), r(f.yaw), r(f.roll), r(f.tiltFB), r(f.tiltLR), +f.face, +f.faceValid, f.imu,
    dh === null ? null : +(dh > cfg.relOnDeg), hs === null ? null : +(hs > cfg.absOnDeg), S.taskOn ? +S.rel.on : null, S.taskOn ? +S.abs.on : null, S.shown, S.moving, PHASES.indexOf(S.phase), S.block, r(f.irisPx), r(f.ipdPx), r(f.inferenceMs, 1), S.taskOn && S.cond === 'graded' ? LV.now : null, S.taskOn ? r(S.density, 3) : null, S.taskOn ? r(S.opacity) : null]);
  if (rec.started) imuFrames[f.imu]++;
  debugView();
}
// フレームが来ないとき（カメラが止まったなど）も、最長の時間で必ず止める
setInterval(() => { if (S.taskOn && performance.now() - (S.lastFrameAt || 0) > 300) evaluate(performance.now(), null); }, 200);
// 確認用の表示（P99 の &dev=1 だけ）。センサーが動いている間、いつも出す
const PHASE_NAME = { check: '動作の確認', baseline: '基準の姿勢', practice: '練習', questions: '質問', survey: '最後の質問', other: '説明' };
function stateText(k) {
  const g = S[k], now = performance.now(), s = ms => (Math.max(0, ms) / 1000).toFixed(1); if (!g) return '';
  if (g.on) return `提示中 ${s(now - g.since)}秒${S.cond === 'none' ? '（出さない）' : ''}`;
  const count = g.over ? `悪い姿勢 ${s(g.overMs)}/${cfg.holdSec}秒` : '';
  return g.until > now ? `休み中 ${s(g.until - now)}秒${count ? `・${count}` : ''}` : count || 'ふつう';
}
function debugView() {
  const d = $('debug'), on = dev && cfg.debug && !!S.latest && !S.ended; d.hidden = !on; document.body.classList.toggle('with-debug', on); if (!on) return;
  const L = S.latest, f = x => x === null || x === undefined ? '—' : x.toFixed(1);
  if (!d.firstChild) d.append(el('span'), button('とばす', '', () => { log('dev_skip'); S.skip?.(); }));
  d.lastChild.hidden = !S.skip;
  const one = (k, name, on, off) => `${cfg.method === k ? '▶' : ''}${name}${on}/${off}° ${stateText(k)}`;
  d.firstChild.textContent = `${S.cond ? CONDITIONS[S.cond].label : PHASE_NAME[S.phase] ?? S.phase} 残${S.remain === undefined ? '—' : Math.max(0, Math.ceil(S.remain / 1000))}秒 ${sensor?.fps.toFixed(0) ?? '—'}回/秒${L.face ? '' : ' 顔なし'}\nh ${f(L.hs)}　顔の向き ${f(L.pitch)}　スマホの傾き ${f(L.tiltFB)}（立ち ${f(upright(L))}）　基準 ${f(S.h0)}　差 ${f(L.dh)}${S.taskOn && S.cond === 'graded' ? `\n段 ${LV.now}　密度 ${S.density.toFixed(2)}　濃さ ${S.opacity.toFixed(1)}` : ''}${S.taskOn ? `\n${one('rel', '相対', cfg.relOnDeg, cfg.relOffDeg)}　${one('abs', '絶対', cfg.absOnDeg, cfg.absOffDeg)}` : ''}`;
}
// スマホの画面が水平から何度立っているか（垂直 = 90°）
const upright = f => f.tiltFB === null ? null : 90 - Math.abs(f.tiltFB);

// ---------------------------------------------------------------- 画面を離れたとき・カメラ
let sensor = null, wake = null;
async function keepAwake() { try { wake = await navigator.wakeLock?.request('screen'); } catch { /* 使えない端末もある */ } }
document.addEventListener('visibilitychange', async () => {
  if (!rec.started || S.ended) return; log(document.hidden ? 'page_hidden' : 'page_visible'); applyOutput(); if (document.hidden) { S.awayAt = performance.now(); snapshot('hidden'); } else if (S.awayAt) { rec.away.push({ t: r(S.awayAt, 1), block: S.block, phase: S.phase, durationMs: r(performance.now() - S.awayAt, 0) }); S.awayAt = null; }
  if (document.hidden) return; keepAwake(); await sleep(800);
  if (sensor && !document.hidden && !S.ended && !sensor.cameraAlive()) { try { await sensor.openCamera(); log('camera_restarted'); } catch (e) { log('camera_restart_failed', { message: String(e.message || e) }); } }
});

// ---------------------------------------------------------------- 1 説明と同意
const card = (title, text, big) => { const c = el('section', 'card'); c.append(el('h2', '', title)); if (big) c.append(el('p', 'cardBig', big)); c.append(el('p', '', text)); return c; };
// 広く配る入り口だけ：名前を入れてもらう
async function askName() {
  $('where').textContent = ''; const i = el('input'), err = el('p', 'err'), form = el('form'), b = el('button', 'primary', '次へ'), l = el('label'); i.type = 'text'; i.id = 'nickname'; i.setAttribute('aria-label', 'ニックネーム'); i.maxLength = 20; i.autocomplete = 'off'; i.value = ticket.name; l.append(i); b.type = 'submit'; form.noValidate = true;
  const p = new Promise(ok => { form.onsubmit = e => { e.preventDefault(); const v = i.value.trim(); if (!v) { err.textContent = 'ニックネームを入力してください。'; i.focus(); return; } b.disabled = true; i.blur(); ok(v); }; });
  form.append(l, el('p', 'note', '実験者が、誰の記録かを見分けるためだけに使います'), err, b); show(el('h1', '', 'ニックネーム（本名でなくてかまいません）'), form);
  ticket.name = await until(p); try { localStorage.setItem(OPEN_KEY, JSON.stringify({ pid: ticket.pid, order: ticket.order, name: ticket.name })); } catch { /* 保存できなくても続ける */ }
}
const CONSENT = 'C-20261225';   // 同意の文の版。「参加について」か説明のカードの文を変えたら上げる
const JOIN = ['この実験への参加は自由です。いつでも右上の「中止」でやめられ、やめても不利益はありません', '対象は 18 歳以上の方です', '記録するのは、顔の向き・スマホの傾きなどの数値と、質問への答えです。カメラの映像は保存も送信もしません', '記録は実験者の Google ドライブに保存し、修士論文の研究にだけ使います。論文では、個人が分からない形（集計した数値）だけを示します', '送った記録を取り消したいときや質問があるときは、このリンクを送った実験者に連絡してください'];
async function consent() {
  $('where').textContent = '';
  const box = el('div'), join = el('section', 'card'), ul = el('ul'), err = el('p', 'err'), lab = el('label', 'check item'), ck = el('input'); let b;
  join.append(el('h2', '', '参加について'), ul); ul.append(...JOIN.map(t => el('li', '', t))); err.setAttribute('role', 'alert'); ck.type = 'checkbox'; ck.id = 'agree'; lab.append(ck, el('span', '', '18 歳以上で、上の内容に同意します')); ck.onchange = () => { if (ck.checked) { err.textContent = ''; lab.classList.remove('miss'); } };
  const pressed = new Promise(ok => { b = button('同意して始める', 'primary', () => { if (!ck.checked) { err.textContent = '始めるには、チェックを入れてください。'; lab.classList.add('miss'); return; } b.disabled = true; ok(); }); });
  box.append(el('h1', '', '姿勢と画面の表示についての実験'),
    card('所要時間', `途中で ${cfg.orders[orderNo].length} 回、短い質問があります。`, '約 25〜30 分'),
    card('概要', 'スマートフォンを使っているときの姿勢と、画面の表示についての実験です。画面の問題に答えていると、ときどき画面に何かが表示されることがあります。表示されても、気にせず問題を続けてください。どう反応してもかまいません。'),
    card('実験環境', '自分のスマホで、いすに座って行います。明るい部屋で、顔に強い光が当たらない場所を選んでください。眼鏡・コンタクトはふだんどおりで構いません。背もたれのあるいすでは、背中を背もたれから離して、座面の前の方に座ってください。机に肘をつかず、スマホは手で持ってください。ソファーやベッドは使わないでください。'),
    card('問題の解き方', '電卓・メモ・ほかのアプリは使わず、頭の中で解いてください。分からない問題は、考え込まずに直感で選んでかまいません。正解の数で何かが決まることはありません。'),
    card('記録するもの', `カメラで顔の向きを、スマホのセンサーで傾きを測ります。映像は保存も送信もしません。記録するのは、${open ? 'ニックネーム、' : ''}顔とスマホの向きの数値、問題と質問への答え、機種の情報だけです。`),
    card('途中でやめるとき', '右上の「中止」でいつでもやめられます。気分が悪くなったらすぐにやめてください。'), join,
    el('p', 'note', '光や画面の動きで体調が悪くなったことがある人、いま体調の悪い人は、参加しないでください。'), lab, err, b);
  show(...(dev ? [devPanel()] : []), box); await until(pressed);
}

// ---------------------------------------------------------------- 設定パネル（P99 の &dev=1 だけ）
function devPanel() {
  const d = el('details', 'dev'); d.open = true; d.append(el('summary', '', '設定パネル（P99 の確認用）'), el('p', 'note', '変えるとすぐ保存され、この端末で次に始める回から効きます。'));
  const msg = el('p', 'note');
  const set = (k, v) => { cfg = sanitize({ ...cfg, [k]: v }); msg.textContent = saveDev(cfg) ? '保存しました' : '保存できません（この回だけ効きます）'; };
  for (const [name, fs] of FIELDS) {
    d.append(el('h2', '', name));
    for (const [k, label, type, a, b, step] of fs) {
      const l = el('label', type === 'text' ? 'wide' : '', label); let i;
      if (type === 'select') { i = el('select'); for (const [v, t] of a) { const o = el('option', '', t); o.value = v; i.append(o); } i.value = cfg[k]; i.onchange = () => set(k, i.value); }
      else { i = el('input'); i.type = type === 'check' ? 'checkbox' : type; if (type === 'number') { i.min = a; i.max = b; i.step = step; i.inputMode = 'decimal'; } if (type === 'check') i.checked = cfg[k]; else i.value = cfg[k]; i.onchange = () => { set(k, type === 'check' ? i.checked : i.value); if (type !== 'check') i.value = cfg[k]; }; }
      i.dataset.key = k; l.append(i); d.append(l);
    }
  }
  d.append(el('p', 'note', '向き：「起き上がる」＝点が奥へ遠ざかる（画面では、点が上から下へ流れる）。「前に倒れる」＝点が手前へ近づく（画面では、下から上へ流れる）。V1 の rise・fall と同じです。'));
  const t = el('textarea'); t.dataset.key = 'orders'; t.value = [1, 2, 3, 4].map(k => `${k}: ${cfg.orders[k].join(', ')}`).join('\n');
  t.onchange = () => { const o = {}; for (const m of t.value.matchAll(/^\s*([1-4])\s*[:：]\s*(.+)$/gm)) o[m[1]] = m[2].split(/[,、\s]+/).filter(Boolean); if (validOrders(o)) set('orders', o); else msg.textContent = '順番の書き方が正しくありません（保存していません）'; };
  const l = el('label', 'wide', `条件の順番（いまの URL は order=${orderNo}）。none なし／notice 通知／appear 出現／onset 動き出し／graded 量連動。1 つだけ書くと、その条件だけを試せます`); l.append(t);
  const out = button('いまの設定をコピー', '', async () => { const s = JSON.stringify(cfg, null, 1); try { await navigator.clipboard.writeText(s); msg.textContent = 'コピーしました'; } catch { prompt('コピーしてください', s); } });
  const reset = button('はじめの値に戻す', 'plain', () => { clearDev(); cfg = sanitize(null); d.replaceWith(devPanel()); });
  const row = el('div', 'row'); row.append(out, reset); d.append(el('h2', '', '順番'), l, msg, row); return d;
}

// ---------------------------------------------------------------- 2 許可と動作の確認
async function startCheck() {
  let seated = false;
  for (;;) {
    const box = el('div'), info = el('p', 'note', '「開始」を押すと、カメラと動きのセンサーの許可を聞かれます。どちらも「許可」を押してください。');
    let motion, b; const err = el('p', 'err'), lab = el('label', 'check item'), ck = el('input'), fig = el('div', 'figure seat'); err.setAttribute('role', 'alert'); fig.innerHTML = SEAT_FIGURE; ck.type = 'checkbox'; ck.id = 'seated'; ck.checked = seated; lab.append(ck, el('span', '', '背もたれに寄りかからず、机に肘をつかずに座っています')); ck.onchange = () => { seated = ck.checked; if (seated) { err.textContent = ''; lab.classList.remove('miss'); } };
    const pressed = new Promise(ok => { b = button('開始', 'primary', () => { if (!seated) { err.textContent = '座り方を確かめて、チェックを入れてください。'; lab.classList.add('miss'); return; } b.disabled = true; motion = Sensor.askMotion(); say('動作を確認します。画面を見てください。'); ok(); }); });   // 許可は、押した処理の中で求める
    box.append(el('h1', '', '準備'), el('p', '', 'スマホを縦向きに持ち、顔が画面の正面にくるようにしてください。音が出ます。'), fig, lab, info, err, b); show(box); await until(pressed);
    rec.started = true; phase('check'); log('seated_confirmed'); checkRotate();
    const items = { camera: 'カメラが動く', model: '顔を見つける準備（初回は少し時間がかかります）', face: '顔が見える', imu: 'スマホの傾きが分かる', fps: '処理の速さ' }, ul = el('ul', 'checks'), li = {};
    for (const [k, t] of Object.entries(items)) { li[k] = el('li', 'wait', t); ul.append(li[k]); }
    show(el('h1', '', '動作を確認しています'), el('p', '', '顔を画面の正面に向けて、お待ちください。'), ul);
    const ok = k => { li[k].className = 'ok'; }; let reason = null, code = null; const fail = (c, m) => { code = c; reason = m; };
    sensor?.close(); sensor = new Sensor({ targetFps: cfg.targetFps, onFrame, onEvent: log });
    try {
      sensor.listen();
      if (!isSecureContext || !navigator.mediaDevices?.getUserMedia) fail('no_camera_api', 'このブラウザではカメラが使えません。iPhone は Safari、Android は Chrome で開いてください。');
      else {
        const perm = await until(motion); log('permission', perm);
        try { await until(sensor.openCamera()); ok('camera'); } catch (e) { if (e === ABORT) throw e; log('camera_error', { name: e.name, message: e.message }); fail('camera', 'カメラが使えません。カメラの許可を確かめてください。LINE などのアプリの中で開いているときは、Safari か Chrome で開き直してください。'); }
        if (!code) try { await until(sensor.loadModel()); ok('model'); sensor.start(); } catch (e) { if (e === ABORT) throw e; log('model_error', { message: String(e.message || e) }); fail('model', '顔を見つける準備ができませんでした。通信の状態を確かめてください。'); }
        if (!code) {
          const t0 = performance.now(); S.collect = []; let good = 0;
          while (performance.now() - t0 < 20000) {   // 3 つがそろうまで、最長 20 秒
            await until(sleep(200)); const now = performance.now(), w = S.collect.filter(f => now - f.t < 2000), L = w[w.length - 1];
            const face = w.length > 5 && w.filter(f => f.face).length / w.length > 0.7, imu = !!L && L.imu > 0, fps = sensor.fps;
            li.face.className = face ? 'ok' : 'wait'; li.imu.className = imu ? 'ok' : 'wait'; const speed = now - t0 > 3500 && fps >= cfg.minFps; li.fps.className = speed ? 'ok' : 'wait'; good = { face, imu, fps: r(fps, 1), speed };
            if (face && imu && speed) break;
          }
          S.collect = null; log('check_result', good);
          if (!good.imu) fail('imu', perm.motion === 'denied' || perm.orientation === 'denied' ? '動きのセンサーが許可されていません。ブラウザを閉じて、このページを開き直し、「許可」を押してください。' : 'スマホの傾きが分かりません。スマホで、Safari か Chrome を使って開いてください。');
          else if (!good.face) fail('face', '顔が見つかりません。明るい場所で、顔全体がカメラに映るようにしてください。');
          else if (!good.speed) fail('fps', `処理の速さが足りません（毎秒 ${good.fps} 回）。ほかのアプリを閉じ、省電力モードを切ってください。`);
        }
      }
    } finally { S.collect = null; }
    if (!code) { keepAwake(); log('check_ok'); await until(sleep(600)); return; }
    log('check_failed', { code }); sensor.close();
    const again = press('もう一度試す'), end = press(sendUrl ? '終了する（端末の情報だけ送る）' : '終了する（端末の情報だけ保存する）', 'plain');
    show(el('h1', '', 'このままでは始められません'), el('p', 'err', reason), again[0], end[0]);
    if (await until(Promise.race([again[1].then(() => 'again'), end[1].then(() => 'end')])) === 'end') { const e = Error('check'); e.check = code; throw e; }
  }
}

// ---------------------------------------------------------------- 3 基準
// スマホの傾きと頭の前傾の条件を満たした状態が baselineSec 続くまで進めない。基準 h0 は、その間の h の中央値
async function baseline(block) {
  S.block = block; phase('baseline'); S.buf = []; S.h0 = null;
  const fig = el('div', 'figure'), list = el('ul', 'checks'), li = { face: el('li'), tilt: el('li'), head: el('li'), still: el('li') }, guide = el('p', 'guide'), bar = el('div', 'bar'), fill = el('i'); fig.innerHTML = FIGURE; bar.append(fill); list.append(...Object.values(li));
  show(el('p', 'baseText', cfg.baselineText), fig, guide, bar, list); say(cfg.baselineText);
  const t0 = performance.now(); let since = null, lastOk = 0, movedAt = -Infinity, win = [], missing = null, all = 0, finishOk; const done = new Promise(ok => { finishOk = ok; });
  log('baseline_start', { baseTiltMinDeg: cfg.baseTiltMinDeg, baseHeadMaxDeg: cfg.baseHeadMaxDeg, baseSpreadMaxDeg: cfg.baseSpreadMaxDeg, sec: cfg.baselineSec });
  const spread = w => { const v = w.map(f => f.h).filter(x => x !== null).sort((a, b) => a - b); return v.length ? v[Math.floor(.9 * (v.length - 1))] - v[Math.floor(.1 * (v.length - 1))] : 0; };
  const look = L => {   // L = null：フレームが来ていない
    if (S.paused) { since = null; win = []; return; }   // 中止の確認の間は進めない。続けたら、5 秒を数え直す
    const now = L ? L.t : performance.now(), up = L ? upright(L) : null, h = L ? L.hs : null, seen = h !== null && up !== null; all++;
    const okTilt = seen && up >= cfg.baseTiltMinDeg, okHead = seen && Math.abs(h) <= cfg.baseHeadMaxDeg, good = okTilt && okHead, posture = !seen ? 'face' : !okTilt ? (okHead ? 'tilt' : 'tilt+head') : !okHead ? 'head' : '';
    if (good) { since ??= now; lastOk = now; win.push(L);
      if (spread(win) > cfg.baseSpreadMaxDeg) { movedAt = now; while (spread(win) > cfg.baseSpreadMaxDeg) win.shift(); since = win[0].t; }   // 頭が動いたら、動く前の分を捨てて、止まってからの時間を数える
    } else if (since !== null && now - lastOk > cfg.baseGraceSec * 1000) { since = null; win = []; }
    const moving = good && now - movedAt < 700, miss = posture || (moving ? 'still' : '');
    const set = (e, ok, t) => { e.className = ok ? 'ok' : 'wait'; e.textContent = t; }, deg = x => `${Math.round(x)}°`;
    set(li.face, seen, seen ? '顔が見えている' : '顔が見えていない'); set(li.tilt, okTilt, `スマホの傾き：${seen ? deg(up) : '—'}（${cfg.baseTiltMinDeg}° 以上）`); set(li.head, okHead, `頭の傾き：${seen ? deg(h) : '—'}（${cfg.baseHeadMaxDeg}° 以下）`); set(li.still, good && !moving, moving ? '頭が動いている' : good ? '頭が止まっている' : '頭を止める');
    if (moving) guide.textContent = '頭を動かさずに画面を見てください。'; else if (since !== null) guide.textContent = `そのまま動かないでください（あと ${Math.max(0, Math.ceil(cfg.baselineSec - (now - since) / 1000))} 秒）`;
    else guide.textContent = !seen ? '顔全体がカメラに映るようにしてください。' : [okTilt ? '' : 'スマホをもっと立てて、目の高さ近くまで上げてください。', okHead ? '' : h > 0 ? '顔が下を向いています。背筋を伸ばして、顔を起こしてください。' : '顔が上を向いています。あごを少し引いてください。'].join('');
    guide.classList.toggle('good', since !== null && !moving); fill.style.width = `${since === null ? 0 : Math.min(100, (now - since) / cfg.baselineSec / 10)}%`;
    if (miss !== missing) { missing = miss; log('baseline_state', { missing: miss || null, h: r(h), uprightDeg: r(up) }); }
    if (good && now - since >= cfg.baselineSec * 1000) finishOk(now);
  };
  let last = 0; S.watch = L => { if (L.t < t0) return; last = performance.now(); look(L); };   /* 画面が出る前に撮ったフレームは使わない */ const timer = setInterval(() => { if (performance.now() - last > 500) look(null); }, 250);
  let at; try { at = await until(done); } finally { S.watch = null; clearInterval(timer); }
  const v = win.map(f => f.h).filter(x => x !== null).sort((a, b) => a - b), h0 = median(v), m = k => r(median(win.map(k)));
  const b = { block, attempt: 1, t: r(at, 1), h0: r(h0, 3), spreadDeg: r(v[Math.floor(.9 * (v.length - 1))] - v[Math.floor(.1 * (v.length - 1))]), frames: v.length, framesAll: all, tiltFB: m(f => f.tiltFB), pitch: m(f => f.pitch), irisPx: m(f => f.irisPx), uprightDeg: m(upright), waitSec: r((since - t0) / 1000), totalSec: r((at - t0) / 1000), baseTiltMinDeg: cfg.baseTiltMinDeg, baseHeadMaxDeg: cfg.baseHeadMaxDeg, baseSpreadMaxDeg: cfg.baseSpreadMaxDeg };
  S.h0 = h0; rec.baselines.push(b); log('baseline', b);
}

// ---------------------------------------------------------------- 4・5 課題
let bank = null, gen = null; const made = {};
const usedKey = `posture-vection-lab.v2.used.${pid}`;
const loadUsed = () => { if (isTest) return []; try { return JSON.parse(localStorage.getItem(usedKey) || '[]'); } catch { return []; } };
const saveUsed = () => { if (!isTest) try { localStorage.setItem(usedKey, JSON.stringify([...bank.used].filter(id => !bank.practice.some(q => q.id === id)))); } catch { /* 読み込み直したときの重複を防ぐだけ */ } };
async function runTask(block, cond, sec) {
  const away0 = rec.away.length;
  S.block = block; S.cond = cond; S.rel = relTrigger(cfg); S.abs = absTrigger(cfg); S.buf = []; S.still = false; S.theta = 0; S.presented = 0; S.density = S.opacity = 0; resetLevel();
  $('screen').hidden = true; $('task').hidden = false; $('notice').textContent = cfg.noticeText;
  const moving = cond && CONDITIONS[cond].moving;
  if (moving) { layers = (cond === 'graded' ? ['stim', 'stim1', 'stim2'] : ['stim']).map((id, i) => made[id] ? Object.assign(made[id], { cfg: { ...made[id].cfg, ...stimCfg(i) } }) : (made[id] = new StimulusRenderer($(id), stimCfg(i), seed))); stim = layers[0]; for (const s of layers) s.reset(); fitStim(); log('stim_fit', { ...fit, levels: layers.map(s => ({ perSide: s.space.perSide, density: r(s.space.density, 3) })) }); } else layers = [];
  phase(block < 0 ? 'practice' : 'task'); S.taskOn = !!cond; S.shown = S.moving = 0; applyOutput();
  if (cond) { lastDraw = 0; frameReq = requestAnimationFrame(drawLoop); }
  log('task_start', { condition: cond, set: block < 0 ? 0 : bank.assign[block] ?? null, plannedSec: sec });
  const where = $('where').textContent, showLeft = () => { const n = Math.max(0, Math.ceil(left / 1000)), t = `${where}　残り ${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; if ($('where').textContent !== t) $('where').textContent = t; };
  // 残り時間は、画面が見えていて、確認の画面が出ていない間だけ減らす
  let left = sec * 1000, prev = performance.now(), over = false, timer, finishedAtSec = null, stop; const done = new Promise(ok => { stop = ok;
    timer = setInterval(() => { const now = performance.now(), dt = now - prev; prev = now; if (!document.hidden && !S.paused && dt < 1500) left -= dt; S.remain = left; showLeft(); if (left <= 0) ok('time'); }, 100); S.skip = () => ok('skip');
  }).then(x => { over = true; return x; });
  showLeft(); let fillers = 0; const item = async () => {   // 1 問。その組を解き終えたら、練習は終わり、ブロックは残りの時間、同じ型の問題をその場で作って出し続ける
    let got = bank.next(block); const box = el('div'), shownAt = performance.now();
    if (!got) {
      if (block < 0) { stop('all_answered'); await done; return; }
      if (!fillers) { finishedAtSec = r((sec * 1000 - left) / 1000, 1); log('questions_finished', { sec: finishedAtSec }); phase('filler'); }
      fillers++; const q = gen.next(block); got = { q, set: null, perm: shuffle([0, 1, 2, 3]) };
    } else saveUsed();
    const { q, set, perm } = got, row = { id: q.id, type: q.type, filler: !!q.generated, generated: !!q.generated, set, block, condition: cond, borrowed: false, order: perm, shownAt: r(shownAt, 1), answeredAt: null, choice: null, correct: null, ...(q.generated ? { kind: q.kind, text: q.text, q: q.q, choices: q.choices, answer: q.answer } : {}) }; rec.answers.push(row);
    const mark = el('div', 'mark'), list = el('div', 'choices');
    const picked = new Promise(ok => { for (const i of perm) { const b = button(q.choices[i], '', () => { if (row.choice !== null || over) return; row.answeredAt = r(performance.now(), 1); row.choice = i; row.correct = i === q.answer; b.classList.add('sel'); if (row.correct) mark.textContent = '○'; setTimeout(ok, 450); }); b.dataset.i = i; list.append(b); } });
    if (q.text) box.append(el('p', '', q.text)); box.append(el('p', 'q', q.q), list, mark); $('taskBody').replaceChildren(box); $('taskBody').scrollTop = 0; await Promise.race([picked, done]);
  };
  let why;
  try { while (!over) await until(item()); why = await done; }
  finally { clearInterval(timer); $('where').textContent = where; S.taskOn = false; cancelAnimationFrame(frameReq); applyOutput(); S.skip = null; S.remain = undefined; $('task').hidden = true; $('taskBody').replaceChildren(); }
  log('task_end', { condition: cond, reason: why, judged: cond ? { rel: S.rel.count, abs: S.abs.count } : null });
  const sum = { presented: S.presented, maxLevel: cond === 'graded' ? LV.max : null, counts: cond ? { rel: S.rel.count, abs: S.abs.count } : null, reason: why, taskSec: r((sec * 1000 - Math.max(0, left)) / 1000, 1), finishedAll: finishedAtSec !== null, finishedAtSec, byType: statsByType(rec.answers.filter(a => a.block === block && !a.filler)), filler: statsByType(rec.answers.filter(a => a.block === block && a.generated).map(a => ({ ...a, type: '全部' })))['全部'] ?? null, generatedByType: statsByType(rec.answers.filter(a => a.block === block && a.generated)), away: { count: rec.away.length - away0, ms: rec.away.slice(away0).reduce((a, x) => a + x.durationMs, 0) } }; S.cond = null; return sum;
}

// ---------------------------------------------------------------- 質問
function slider(label, lo, hi, changed) {
  const box = el('div', 'item'), row = el('div', 'slider'), i = el('input', 'untouched'), o = el('output', '', '—'), ends = el('div', 'ends'); i.type = 'range'; i.min = 0; i.max = 10; i.step = 1; i.value = 5; i.setAttribute('aria-label', label);
  const touch = () => { i.classList.remove('untouched'); o.textContent = i.value; box.value = Number(i.value); changed(); }; box.value = null;
  for (const e of ['input', 'change', 'pointerup', 'click']) i.addEventListener(e, touch);
  ends.append(el('span', '', lo), el('span', '', hi)); row.append(i, o); box.append(el('p', '', label), row, ends); return box;
}
function choice(label, options, changed) {
  const box = el('div', 'item'), g = el('div', options.length < 3 ? 'row' : 'col'); box.value = null;
  for (const [v, t] of options) { const b = button(t, '', () => { box.value = v; for (const x of g.children) x.classList.toggle('on', x === b); changed(); }); g.append(b); } box.append(el('p', '', label), g); return box;
}
// ボタンはいつでも押せる。答えていない質問があれば、どれかを文で出し、そこまで動かす
function submit(text, missing) {
  const msg = el('p', 'err'); msg.setAttribute('role', 'alert'); let b; const p = new Promise(ok => { b = button(text, 'primary', () => {
    const m = missing(); for (const x of document.querySelectorAll('.item.miss')) x.classList.remove('miss'); if (!m.length) { b.disabled = true; ok(); return; }
    log('submit_blocked', { missing: m.map(x => x[0]) }); msg.textContent = `まだ答えていない質問が ${m.length} つあります：${m.map(x => x[1]).join('、')}`; for (const x of m) x[2].classList.add('miss'); m[0][2].scrollIntoView({ behavior: 'smooth', block: 'center' });
  }); }); return [b, p, msg];
}
async function blockQuestions(block, cond) {
  phase('questions'); const t0 = performance.now(), items = {}, names = { noticed: '気づいたか', selfMotion: '動いている感じ', interference: 'じゃまになったか', sickness: '気分の悪さ' }, [b, p, msg] = submit('次へ', () => Object.entries(items).filter(([, x]) => x.value === null).map(([k, x]) => [k, names[k], x])), ready = () => {};
  items.noticed = choice('問題を解いているあいだに、画面に何か出たり動いたりしたことに気づきましたか。', [[true, 'はい'], [false, 'いいえ']], ready);
  if (CONDITIONS[cond].moving) items.selfMotion = slider('点の動きを見ているとき、自分の体が動いているように感じましたか。', '0 まったく感じなかった', '10 はっきり感じた', ready);   // 点が動く条件だけ（0.6.0）
  items.interference = slider('問題を解くじゃまになりましたか。', '0 まったく', '10 とても', ready);
  items.sickness = slider('いま、気分の悪さはどのくらいですか。', '0 まったくない', '10 とても悪い', ready);
  show(el('h1', '', '質問'), el('p', 'note', 'つまみを動かして答えてください。'), ...Object.values(items), msg, b); await until(p);
  const a = Object.fromEntries(Object.entries(items).map(([k, x]) => [k, x.value])); a.selfMotion ??= null; a.ms = r(performance.now() - t0, 0); log('block_questions', { condition: cond, ...a }); return a;
}
// 1 問 1 画面。選んだら次へ。options：[値, ボタンに入れる要素か文字, クラス]。back：「戻る」を出す（戻り値の value は BACK）。now：前に選んだ答え
const BACK = Symbol('back');
function askOne(title, options, { back = false, now = null } = {}) {
  return new Promise(ok => {
    const g = el('div', 'recall'), t0 = performance.now(), end = (v, ms) => { if (done) return; done = true; setTimeout(() => ok({ value: v, ms: r(performance.now() - t0, 0) }), ms); }; let done = false;
    for (const [v, body, cls] of options) { const b = button('', cls ?? '', () => { if (done) return; for (const x of g.children) x.classList.toggle('on', x === b); end(v, 350); }); if (v === now) b.classList.add('on'); b.append(...(Array.isArray(body) ? body : [body])); g.append(b); }
    show(el('h1', 'ask', title), g, ...(back ? [button('戻る', 'plain back', () => end(BACK, 0))] : []));
  });
}
const RECALL = [['prompted', '姿勢を直すきっかけになったのは、どれですか。', true], ['interfering', '問題を解くじゃまになったのは、どれですか。', false], ['keepUsing', 'ふだんスマホを使うときに出るとしたら、使い続けてもよいのはどれですか。', true]];
async function survey() {
  S.block = -1; phase('survey'); $('where').textContent = '最後の質問'; const t0 = performance.now();
  // はじめに持ち方など（姿勢の話が出る質問より前に答えてもらう）
  const items = {}, ready = () => {}, [b, p, msg] = submit('次へ', () => [['grip', '持ち方'], ['glasses', '眼鏡やコンタクトレンズ'], ['backrest', '背もたれ'], ['elbow', '机に肘']].filter(([k]) => items[k].value === null).map(([k, t]) => [k, t, items[k]]));
  items.grip = choice('ふだん、スマホをどのように持って使いますか。', [['one', '片手で持ち、その手で操作する'], ['one_other', '片手で持ち、もう片方の手で操作する'], ['both', '両手で持つ'], ['desk', '机や台に置く'], ['lying', '寝ころんで使うことが多い'], ['other', 'その他']], ready);
  items.glasses = choice('いま、眼鏡やコンタクトレンズをつけていますか。', [['none', 'つけていない'], ['glasses', '眼鏡'], ['contacts', 'コンタクトレンズ']], ready);
  items.backrest = choice('実験中、背もたれに寄りかかりましたか。', [['no', 'いいえ'], ['sometimes', 'ときどき'], ['mostly', 'ほとんど']], ready);
  items.elbow = choice('実験中、机に肘をつきましたか。', [['no', 'いいえ'], ['sometimes', 'ときどき'], ['mostly', 'ほとんど']], ready);
  const free = el('div', 'item'), t = el('textarea'); t.rows = 4; t.maxLength = 1000; free.append(el('p', '', '気づいたこと、感じたことがあれば書いてください（なくてもかまいません）。'), t);
  show(el('h1', '', '最後の質問'), items.grip, items.glasses, items.backrest, items.elbow, free, msg, b); await until(p);
  rec.survey = { ranking: null, rankingUnsure: null, grip: items.grip.value, glasses: items.glasses.value, backrest: items.backrest.value, elbow: items.elbow.value, free: t.value, rule: null, prompted: null, interfering: null, keepUsing: null, relation: null, notPresented: [], ms: null };
  // きまりを感じたか。姿勢の話が出る 3 問より前に聞く。あとから変えられないよう、3 問からここへは戻れない
  const q = await until(askOne('実験中、点や文字が出るタイミングに、何かきまりがあると感じましたか。', [['yes', 'はい', 'none'], ['midway', '途中から感じた', 'none'], ['no', 'いいえ', 'none']])); rec.survey.rule = { choice: q.value, text: null, ms: q.ms };
  if (q.value !== 'no') { const x = el('textarea'), [n, np] = press('次へ'); x.rows = 4; x.maxLength = 1000; x.id = 'ruleText'; show(el('h1', 'ask', 'どんなきまりだと思いましたか。'), el('p', 'note', '書かなくてもかまいません。'), x, n); await until(np); rec.survey.rule.text = x.value; }
  log('survey_answer', { key: 'rule', ...rec.survey.rule });
  // 条件を 1 つずつ選ぶ 3 問。姿勢が悪くならず一度も出なかった回は、本人が見ていないのでカードを出さない
  const cards = rec.blocks.filter(x => x.condition === 'none' || x.presented > 0); rec.survey.notPresented = rec.blocks.filter(x => !cards.includes(x)).map(x => ({ block: x.block, condition: x.condition }));
  if (rec.blocks.length > 1) for (let k = 0, chosen = [], times = [0, 0, 0]; k <= RECALL.length;) {
    if (k === RECALL.length) {   // 3 問目も直せるように、終わりの前に 1 画面はさむ
      const [n, np] = press('次へ'); let bk; const bp = new Promise(ok => { bk = button('戻る', 'plain back', () => ok(BACK)); }); show(el('h1', 'ask', '質問は以上です'), el('p', '', '答えを直すときは「戻る」を、よければ「次へ」を押してください。'), n, bk);
      if (await until(Promise.race([np, bp])) === BACK) { k--; continue; } break;
    }
    const [key, title, withNone] = RECALL[k], opts = cards.filter(x => withNone || x.condition !== 'none').map(x => { const pic = el('span'), text = el('span'); pic.innerHTML = CARD_FIGURE[x.condition]; text.append(el('b', '', CONDITIONS[x.condition].card), el('small', '', `${x.block + 1} 回目`)); return [x, [pic.firstChild, text]]; });
    const a = await until(askOne(title, [...opts, ['none_apply', 'どれも当てはまらない', 'none'], ['not_remember', '覚えていない', 'none']], { back: k > 0, now: chosen[k] ?? null }));
    if (a.value === BACK) { log('survey_back', { key }); k--; continue; }
    const hit = typeof a.value === 'object'; chosen[k] = a.value; times[k]++;
    rec.survey[key] = { choice: hit ? 'block' : a.value, block: hit ? a.value.block : null, condition: hit ? a.value.condition : null, options: opts.map(([x]) => x.condition), answeredTimes: times[k], ms: a.ms }; log('survey_answer', { key, ...rec.survey[key] }); k++;
  }
  rec.survey.ms = r(performance.now() - t0, 0); log('survey');
}

// ---------------------------------------------------------------- 6 送信
function payload(result) {
  return { app: 'posture-vection-lab/v2', version: VERSION, files: { ...loaded, ...fileVersions(), shared: { 'stimulus2.js': STIM_VERSION, requested: '0.17.0' } }, pid, consent: CONSENT, nickname: open ? ticket.name : null, entry: { mode: open ? 'open' : 'link', autoPid: open, orderFrom: open && !Q.has('order') ? 'lottery' : 'url', returning: open ? ticket.returning : null }, test: isTest, dev, order: orderNo, sequence: cfg.orders[orderNo], result, createdAt: new Date(clock.dateNowMs).toISOString(), finishedAt: new Date().toISOString(), clock: { ...clock, note: '実際の時刻[ms] = dateNowMs + (t − perfNowMs)' },
    config: cfg, configChanged: Object.keys(DEFAULTS).filter(k => JSON.stringify(DEFAULTS[k]) !== JSON.stringify(cfg[k])), stimulus: { version: STIM_VERSION, seed, levels: [0, 1, 2].map(i => ({ level: i, overDeg: [0, cfg.level1Deg, cfg.level2Deg][i], density: levelDensity(i) })), pattern: `wheel_${cfg.direction}_low_grid（ホイール上部・格子・点少なめ・${cfg.direction === 'fall' ? '前に倒れる向き：点は手前へ近づき、画面では下から上へ流れる' : '起き上がる向き：点は奥へ遠ざかり、画面では上から下へ流れる'}）`, ...stimCfg(), direction: cfg.direction, omegaDegS: omega(), movingOpacity: cfg.movingOpacity, idleOpacity: cfg.idleOpacity, fit },
    judge: { h: '推定法②：頭の前傾（顔の向き＋スマホの傾き、重力基準、下向きが＋、度）。posture-lab の headInclinationRaw と同じ関数', smoothing: '判定には hSmooth（直前 smoothSec 秒の中央値）を使う', imu },
    device: { userAgent: navigator.userAgent, ...osBrowser(), imuSource: imuSource(), platform: navigator.userAgentData?.platform ?? navigator.platform ?? null, model: deviceModel, language: navigator.language, screen: [screen.width, screen.height], viewport: [innerWidth, innerHeight], devicePixelRatio, ...(sensorInfo ?? {}) },
    questions: { version: qVersion, assignment: bank?.assign ?? null, exhausted: rec.blocks.some(b => b.finishedAll) }, baselines: rec.baselines, blocks: rec.blocks, survey: rec.survey, answers: rec.answers, away: { count: rec.away.length, totalMs: rec.away.reduce((a, x) => a + x.durationMs, 0), list: rec.away }, reading: rec.reading, events: rec.events, phases: PHASES, frameColumns: COLS, frames: rec.frames };
}
const imu = { ...IMU, codes: '0 なし／1 方向（deviceorientation）／2 加速度の重力成分' }; let qVersion = null, sensorInfo = null, deviceModel = null;
// OS とブラウザ。userAgent から読む。Android の版は userAgentData で分かればそちら。iPhone の新しい Safari は OS の版を固定の値で名乗るので、Safari の版も見る
const osBrowser = () => {
  const u = navigator.userAgent, m = re => u.match(re)?.[1]?.replace(/_/g, '.') ?? null, ios = /iPhone|iPad|iPod/.test(u), and = /Android/.test(u);
  const [name, version] = [['LINE', /Line\/([\d.]+)/], ['Edge', /Edg(?:A|iOS)?\/([\d.]+)/], ['Samsung Internet', /SamsungBrowser\/([\d.]+)/], ['Firefox', /(?:Firefox|FxiOS)\/([\d.]+)/], ['Chrome', /(?:Chrome|CriOS)\/([\d.]+)/], ['Safari', /Version\/([\d.]+)/]].map(([n, re]) => [n, m(re)]).find(x => x[1]) ?? [null, null];
  return { os: { name: ios ? 'iOS' : and ? 'Android' : 'other', version: ios ? m(/OS ([\d_]+)/) : and ? osVersion ?? m(/Android ([\d.]+)/) : null, from: and && osVersion ? 'userAgentData' : 'userAgent' }, browser: { name, version } };
};
// 傾きをどこから取ったか（フレームの多いほう）
const imuFrames = [0, 0, 0]; let osVersion = null;
const imuSource = () => ({ main: imuFrames[1] + imuFrames[2] === 0 ? 'none' : imuFrames[1] >= imuFrames[2] ? 'deviceorientation' : 'accelerationIncludingGravity', frames: { none: imuFrames[0], deviceorientation: imuFrames[1], accelerationIncludingGravity: imuFrames[2] } });
navigator.userAgentData?.getHighEntropyValues?.(['model', 'platformVersion']).then(x => { osVersion = x.platformVersion || null; deviceModel = `${x.model || ''} ${x.platformVersion || ''}`.trim() || null; }).catch(() => {});
// 本文は JSON（Content-Type は text/plain。事前の問い合わせ（CORS preflight）を起こさないため）。受け取り側は {"ok":true} を返すこと。返らなければ失敗として扱う
async function post(text) {
  const c = new AbortController(), to = setTimeout(() => c.abort(), 40000);
  try { const x = await fetch(sendUrl, { method: 'POST', body: text, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, signal: c.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!x.ok) throw Error(`HTTP ${x.status}`); if ((await x.json())?.ok !== true) throw Error('受け取りの返事がありません'); } finally { clearTimeout(to); }
}
const runId = `${pid}|${clock.dateNowMs}`, fileName = `${pid}_v2_${new Date(clock.dateNowMs).toISOString().replace(/[:.]/g, '-')}.json`;
// 端末の中に一時保存する（ブロックの終わり・質問のあと・画面を離れたとき・最後）
async function snapshot(why, result = 'in_progress') {
  if (!rec.started || (S.ended && result === 'in_progress')) return null;
  sensorInfo = sensor?.info() ?? sensorInfo; const text = JSON.stringify(payload(result));
  try { await store.put({ id: runId, pid, name: fileName, text, finished: result !== 'in_progress', result, startedAt: clock.dateNowMs, blocks: rec.blocks.length, updatedAt: Date.now() }); log('stored', { why, bytes: text.length }); } catch (e) { log('store_failed', { why, message: String(e?.message || e) }); }
  return text;
}
// 「結果を送信」と「ファイルを保存」の画面。どちらも最初から押せる。送れなければ自動で保存に切り替える。戻り値：sent｜saved｜later
function deliver(name, text, { title, lead, auto = false, later = null }) {
  return new Promise(ok => {
    let sending = false, ended = false; const end = x => { if (!ended) { ended = true; ok(x); } }, msg = el('p', 'note gap'), extra = el('div'); msg.setAttribute('role', 'status');
    const confirm = button('ファイルがあるのを確かめた', 'plain wide', () => end('saved'));
    const save = async before => {
      const x = await SAVE_GATE.saveText(name, text).catch(e => { log('save_error', { message: String(e?.message || e) }); return 'error'; }); if (ended) return;
      if (x === 'cancelled' || x === 'error') { msg.textContent = `${before}ファイルはまだ保存されていません。「ファイルを保存」を押してください。`; return; }
      msg.textContent = `${before}ファイル名：${name}。保存したファイルを、この実験の案内が届いた連絡先へ送ってください。`; extra.replaceChildren(confirm);
    };
    const send = async () => {
      if (sending) return;
      sending = true; sendB.textContent = '送っています…'; let err = null;
      for (let i = 1; i <= 3 && !ended; i++) { msg.textContent = i > 1 ? `画面を閉じないでください。送り直しています（${i}/3）` : '画面を閉じないでください。'; try { await post(text); err = null; break; } catch (e) { err = e; if (i < 3) await sleep(1500 * i); } }
      if (ended) return; sending = false; if (!err) { end('sent'); return; }
      sendB.textContent = 'もう一度送信'; await save('送れませんでした。ファイルに保存します。');
    };
    const sendB = button('結果を送信', 'primary', send), saveB = button('ファイルを保存', sendUrl ? 'primary second' : 'primary', () => save(''));
    show(el('h1', '', title), el('p', '', lead), ...(sendUrl ? [sendB] : []), saveB, msg, extra, ...(later ? [button(later, 'plain wide', () => end('later'))] : [])); if (auto && sendUrl) send();
  });
}
const PURPOSE = 'この実験では、姿勢が前に傾いたときに画面に表示を出し、その出し方によって姿勢がどう変わるかを調べました。はじめに目的をくわしく伝えなかったのは、ふだんどおりの姿勢を測るためです。';
function thanks(how, purpose) {
  show(el('h1', '', 'ありがとうございました'), el('p', '', how === 'sent' ? '記録を送りました。' : '保存したファイルを、この実験の案内が届いた連絡先へ送ってください。'), ...(purpose ? [card('実験の目的', PURPOSE)] : []), el('p', 'note', 'この画面を閉じて終わりです。')); window.__v2.done = true;
}
const warnLeave = e => { e.preventDefault(); e.returnValue = ''; };
async function finish(result) {
  phase('other'); log('end', { result }); S.ended = true; S.taskOn = false; applyOutput(); cancelAnimationFrame(frameReq); debugView();
  $('abort').hidden = true; $('rotate').hidden = true; $('dialog').hidden = true; $('where').textContent = '';
  addEventListener('beforeunload', warnLeave); show(el('p', 'center', '記録をまとめています…'));
  const text = await snapshot('end', result); window.__v2.text = text; sensor?.close(); wake?.release?.().catch?.(() => {}); try { speechSynthesis.cancel(); } catch { /* なくてよい */ }
  const early = result === 'aborted' || result.startsWith('check_failed');   // 送って終わると伝えて押してもらったので、すぐ送り始める
  const how = await deliver(fileName, text, { title: early ? (sendUrl ? '記録を送ります' : '記録を保存してください') : 'あと少しです', lead: `まだ画面を閉じないでください。${sendUrl ? '「結果を送信」を押すと、記録を送って終わります。' : '「ファイルを保存」を押してください（iPhone は「"ファイル"に保存」を選ぶ）。'}`, auto: early });
  await store.remove(runId).catch(() => {}); removeEventListener('beforeunload', warnLeave); thanks(how, !result.startsWith('check_failed'));
}
// 前に途中で閉じた・送れていない記録。戻り値：true なら、ここで終わり（最後まで終えた人）
async function recover() {
  let items = []; try { items = await store.list(pid); } catch { return false; }
  for (const [i, x] of items.entries()) {
    let text = x.text; if (!x.finished) { const d = JSON.parse(text); d.result = 'interrupted'; d.recoveredAt = new Date().toISOString(); text = JSON.stringify(d); }
    $('abort').hidden = true; const d = new Date(x.startedAt), how = await deliver(x.name, text, { title: '保存されていない記録があります', lead: `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')} に始めた記録（${x.finished ? '終わりまで' : `途中まで・${x.blocks} 回目まで`}）${items.length > 1 ? `　${i + 1} / ${items.length} 件` : ''}`, later: 'あとにする' });
    if (how !== 'later') { await store.remove(x.id).catch(() => {}); if (x.finished && !isTest) { thanks(how, !x.result.startsWith('check_failed')); return true; } }
  }
  $('abort').hidden = false; return false;
}

// ---------------------------------------------------------------- 全体の流れ
async function main() {
  if (!pid || !orderNo) { $('abort').hidden = true; show(el('h1', '', 'URL が正しくありません'), el('p', '', '実験の案内にある URL を、そのまま開いてください。')); return; }
  if (await recover()) return;
  let result = 'completed';
  try {
    if (open) await askName();
    await consent();
    // 問題
    try { const j = async u => { const x = await fetch(u, { cache: 'no-cache' }); if (!x.ok) throw Error(`HTTP ${x.status}`); return x.json(); };
      const q = checkQuestions(await until(j(cfg.questionsUrl))); qVersion = q.version ?? null; bank = new TaskBank(q, loadUsed()); gen = new Generator(q.sets.flatMap(s => s.items.map(x => x.text)));
    } catch (e) { if (e === ABORT) throw e; $('abort').hidden = true; show(el('h1', '', '問題を読み込めませんでした'), el('p', 'err', String(e.message || e)), el('p', '', '通信の状態を確かめて、ページを読み込み直してください。')); return; }
    await startCheck();
    const seq = cfg.orders[orderNo];
    if (cfg.practiceSec > 0) {
      $('where').textContent = '練習'; await baseline(-1);
      const [b, p] = press('練習を始める'); show(el('h1', '', '練習'), el('p', '', '計算・推論・数列・知識の問題が 1 問ずつ出ます。答えを 1 つ選んで押すと、次の問題に進みます。'), el('p', '', `まず ${Math.round(cfg.practiceSec / 60 * 10) / 10} 分、練習します。`), b); await until(p);
      await runTask(-1, null, cfg.practiceSec);
    }
    for (let i = 0; i < seq.length; i++) {
      $('where').textContent = `${i + 1} / ${seq.length} 回目`; S.block = i; phase('other');
      const [b, p] = press('次へ'); show(el('h1', '', `${i + 1} 回目`), el('p', '', `問題を ${Math.round(cfg.blockSec / 60 * 10) / 10} 分解いてもらいます。そのあと、短い質問に答えてください。`), el('p', '', '先にカメラの調整をします。準備ができたら「次へ」を押してください。'), b); await until(p);
      await baseline(i);
      const row = { block: i, condition: seq[i], h0: r(S.h0, 3), questions: null }; rec.blocks.push(row);
      Object.assign(row, await runTask(i, seq[i], cfg.blockSec)); snapshot('block_end'); row.questions = await blockQuestions(i, seq[i]); snapshot('block_questions');
      if (row.questions.sickness >= cfg.sicknessStop && i < seq.length - 1) { log('sickness_stop', { value: row.questions.sickness, skipped: seq.slice(i + 1) }); result = 'sickness_stop'; break; }
    }
    await survey();
  } catch (e) {
    if (e === ABORT) result = 'aborted'; else if (e?.check) result = `check_failed:${e.check}`; else { console.error(e); result = 'error'; log('error', { message: String(e?.message || e) }); }
    if (!rec.started) { $('abort').hidden = true; S.ended = true; const b = el('div', 'center'); b.append(el('p', 'big', '終了しました'), el('p', '', '記録はしていません。この画面を閉じてかまいません。')); show(b); return; }
  }
  await finish(result);
}
// 版がそろっていることを確かめてから、index.html が呼ぶ
export function start(info) { loaded = info; return main(); }
