// V2：オンライン実験（被験者が自分のスマホで一人で行う）。URL：?pid=…&order=1〜4&send=https://…（P99 だけ &dev=1）
import { VERSION, CONDITIONS, DEFAULTS, FIELDS, loadDev, saveDev, clearDev, sanitize, validOrders } from './config.js?v=0.1.0';
import { relTrigger, absTrigger } from './trigger.js?v=0.1.0';
import { TaskBank, checkQuestions } from './tasks.js?v=0.1.0';
import { Sensor, isPortrait, IMU } from './sensor.js?v=0.1.0';
import { StimulusRenderer, STIM_VERSION } from '../stimulus2.js?v=0.17.0';

const $ = id => document.getElementById(id), sleep = ms => new Promise(r => setTimeout(r, ms));
const median = a => { const b = a.filter(Number.isFinite).sort((x, y) => x - y), n = b.length; return n ? (b[(n - 1) >> 1] + b[n >> 1]) / 2 : null; };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const button = (text, cls, fn) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; };
const r = (x, d = 2) => typeof x === 'number' && Number.isFinite(x) ? +x.toFixed(d) : null;

// ---------------------------------------------------------------- URL
const Q = new URLSearchParams(location.search);
const pid = /^[A-Za-z0-9_-]{1,24}$/.test(Q.get('pid') || '') ? Q.get('pid') : null;
const orderNo = ['1', '2', '3', '4'].includes(Q.get('order')) ? Number(Q.get('order')) : null;
const isTest = pid === 'P99', dev = isTest && Q.get('dev') === '1';
const local = h => h === 'localhost' || h === '127.0.0.1';
const sendUrl = (() => { try { const u = new URL(Q.get('send')); return u.protocol === 'https:' || (u.protocol === 'http:' && local(u.hostname) && local(location.hostname)) ? u.href : null; } catch { return null; } })();
let cfg = dev ? loadDev() : sanitize(null);

// ---------------------------------------------------------------- 記録
const COLS = ['t', 'h', 'hSmooth', 'dh', 'pitch', 'yaw', 'roll', 'tiltFB', 'tiltLR', 'face', 'faceValid', 'imu', 'relOver', 'absOver', 'relOn', 'absOn', 'shown', 'moving', 'phase', 'block', 'irisPx', 'ipdPx', 'inferenceMs'];
const PHASES = ['check', 'baseline', 'practice', 'task', 'questions', 'survey', 'other'];
const clock = { dateNowMs: Date.now(), perfNowMs: performance.now() };
const rec = { frames: [], events: [], answers: [], reading: [], baselines: [], blocks: [], survey: null, started: false };
const S = { phase: 'other', block: -1, h0: null, buf: [], rel: null, abs: null, shown: 0, moving: 0, cond: null, latest: null, lostSince: null, ended: false, skip: null, taskOn: false, collect: null };
const log = (type, d = {}) => { if (rec.started) rec.events.push({ t: r(performance.now(), 1), type, phase: S.phase, block: S.block, ...d }); };
const phase = p => { S.phase = p; $('debug').hidden = true; document.body.classList.toggle('in-task', p === 'task' || p === 'practice'); log('phase'); };   // 確認用の表示は、基準・練習・課題の間だけ（次のフレームで出る）
window.__v2 = { rec, S, get cfg() { return cfg; } };   // 動作確認用（値を見るだけ）

// ---------------------------------------------------------------- 画面
const ABORT = Symbol('abort'); let rejectAbort = () => {}, aborted = new Promise((_, ng) => { rejectAbort = () => ng(ABORT); }); aborted.catch(() => {});
const until = p => Promise.race([p, aborted]);   // どこで待っていても「中止」で抜ける
function show(...nodes) { $('task').hidden = true; $('screen').hidden = false; $('screen').replaceChildren(...nodes); scrollTo(0, 0); }
const press = (text, cls = 'primary') => { let b; const p = new Promise(ok => { b = button(text, cls, () => { b.disabled = true; ok(); }); }); return [b, p]; };
function say(text) { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'ja-JP'; speechSynthesis.speak(u); } catch { /* 音声が使えない端末では文字だけ */ } }
function ask(text, yes, no) { return new Promise(ok => { $('dialogText').textContent = text; $('dialogYes').textContent = yes; $('dialogNo').textContent = no; $('dialog').hidden = false; const f = v => () => { $('dialog').hidden = true; ok(v); }; $('dialogYes').onclick = f(true); $('dialogNo').onclick = f(false); }); }
$('abort').onclick = async () => {
  if (S.ended || !$('dialog').hidden) return;
  log('abort_pressed'); S.paused = true; applyOutput();
  const yes = await ask('実験を中止しますか？ ここまでの記録を送って終わります。', '中止する', '続ける');
  S.paused = false; if (yes) { log('abort'); rejectAbort(); } else { log('abort_cancelled'); applyOutput(); }
};
function checkRotate() { $('rotate').hidden = isPortrait() || !rec.started || S.ended; }
addEventListener('resize', () => { checkRotate(); if (stim && S.taskOn) { stim.resize(); S.still = false; } }); screen.orientation?.addEventListener?.('change', checkRotate);

// ---------------------------------------------------------------- 刺激と帯（課題の文字の後ろ）
let stim = null, lastDraw = 0;
const seed = (() => { let h = 0x811c9dc5; for (const c of pid || '') { h ^= c.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h || 1; })();
const stimCfg = () => ({ mode: 'wheel', hub: 'down', R: 2, layout: 'random', density: cfg.density, dmaxMm: cfg.dmaxMm, d0: 1, pxPerCm: 63, fov: 90, near: 0.4, far: 9, clearing: cfg.clearing });
// 判定の状態から、いま出すものを決める。shown：帯か動く刺激が出ている／moving：点が動いている
function applyOutput() {
  const on = S.taskOn && !S.paused && !document.hidden && !!S[cfg.method]?.on, c = S.cond;
  const shown = on && c !== 'none' && !!c ? 1 : 0, moving = shown && CONDITIONS[c].moving ? 1 : 0;
  $('notice').hidden = !(shown && c === 'notice');
  const cv = $('stim'), visible = S.taskOn && !S.paused && (c === 'onset' || (c === 'appear' && moving));
  S.visible = visible; cv.style.visibility = visible ? 'visible' : 'hidden'; cv.style.opacity = c === 'onset' ? (moving ? cfg.movingOpacity : cfg.idleOpacity) : 1;
  if (shown !== S.shown) { S.shown = shown; S.moving = moving; log(shown ? 'stim_start' : 'stim_end', { condition: c }); if (shown && c === 'appear') lastDraw = 0; }
}
let frameReq = 0;
function drawLoop(t) {
  if (!S.taskOn) return; frameReq = requestAnimationFrame(drawLoop);
  const dt = lastDraw ? (t - lastDraw) / 1000 : 0; lastDraw = t;
  if (stim && S.visible && (S.moving || !S.still)) { stim.draw(S.moving ? dt : 0, S.moving ? -cfg.omegaDegS : 0); S.still = !S.moving; }   // 起き上がる向き（rise）＝ ω が負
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
}
function onFrame(f) {
  const seen = f.h !== null; let hs = null;
  if (seen) { S.buf.push([f.t, f.h]); while (S.buf.length && S.buf[0][0] < f.t - cfg.smoothSec * 1000) S.buf.shift(); hs = median(S.buf.map(x => x[1])); }
  if (!seen && S.lostSince === null) { S.lostSince = f.t; log('lost_start', { reason: !f.face ? 'face' : !f.portrait ? 'landscape' : 'imu' }); }
  else if (seen && S.lostSince !== null) { log('lost_end', { durationMs: r(f.t - S.lostSince, 0) }); S.lostSince = null; }
  evaluate(f.t, hs); S.lastFrameAt = performance.now();
  const dh = hs !== null && S.h0 !== null ? hs - S.h0 : null;
  S.latest = { ...f, hs, dh }; S.collect?.push(f);
  if (rec.started) rec.frames.push([r(f.t, 1), r(f.h), r(hs), r(dh), r(f.pitch), r(f.yaw), r(f.roll), r(f.tiltFB), r(f.tiltLR), +f.face, +f.faceValid, f.imu,
    dh === null ? null : +(dh >= cfg.relOnDeg), hs === null ? null : +(hs > cfg.absOnDeg), S.taskOn ? +S.rel.on : null, S.taskOn ? +S.abs.on : null, S.shown, S.moving, PHASES.indexOf(S.phase), S.block, r(f.irisPx), r(f.ipdPx), r(f.inferenceMs, 1)]);
  debugView();
}
// フレームが来ないとき（カメラが止まったなど）も、最長の時間で必ず止める
setInterval(() => { if (S.taskOn && performance.now() - (S.lastFrameAt || 0) > 300) evaluate(performance.now(), null); }, 200);
function debugView() {
  const d = $('debug'); if (!dev || !cfg.debug || !S.latest || !['baseline', 'practice', 'task'].includes(S.phase)) { d.hidden = true; return; } d.hidden = false;
  const L = S.latest, f = x => x === null || x === undefined ? '—' : x.toFixed(1), st = k => { const g = S[k]; return g ? `${g.on ? 'ON ' : g.until > performance.now() ? '休 ' : '−  '}続${(g.overMs / 1000).toFixed(1)}s ${g.count}回` : '−'; };
  if (!d.firstChild) { d.append(el('span'), button('この区間をとばす', '', () => { log('dev_skip'); S.skip?.(); })); }
  d.firstChild.textContent = `h ${f(L.hs)}  基準 ${f(S.h0)}  差 ${f(L.dh)}\n相対 ${st('rel')}${cfg.method === 'rel' ? ' ◀' : ''}\n絶対 ${st('abs')}${cfg.method === 'abs' ? ' ◀' : ''}\n${S.cond ? CONDITIONS[S.cond].label : S.phase} ${S.shown ? '表示中' : ''} 残${S.remain === undefined ? '—' : Math.ceil(S.remain / 1000)}s ${sensor.fps.toFixed(0)}回/s${L.face ? '' : ' 顔なし'}`;
}

// ---------------------------------------------------------------- 画面を離れたとき・カメラ
let sensor = null, wake = null;
async function keepAwake() { try { wake = await navigator.wakeLock?.request('screen'); } catch { /* 使えない端末もある */ } }
document.addEventListener('visibilitychange', async () => {
  if (!rec.started || S.ended) return; log(document.hidden ? 'page_hidden' : 'page_visible'); applyOutput();
  if (document.hidden) return; keepAwake(); await sleep(800);
  if (sensor && !document.hidden && !S.ended && !sensor.cameraAlive()) { try { await sensor.openCamera(); log('camera_restarted'); } catch (e) { log('camera_restart_failed', { message: String(e.message || e) }); } }
});

// ---------------------------------------------------------------- 1 説明と同意
async function consent() {
  $('where').textContent = '';
  const [b, pressed] = press('同意して始める'), box = el('div');
  box.append(el('h1', '', 'スマホの画面の見せ方についての実験'),
    el('p', '', 'スマホで短い問題を解いてもらい、画面の見せ方による違いを調べます。時間は 30 分ほどです。'));
  const ul = el('ul'); for (const t of ['前面カメラとスマホの傾きのセンサーを使います。', 'カメラの映像は、スマホの中で顔の向きを計算するためだけに使います。映像は保存せず、送りません。', '記録して送るのは、顔とスマホの向きの数値、問題と質問への答え、端末とブラウザの種類です。', '画面に点が出て動くことがあります。乗り物酔いのように、気分が悪くなることがあります。', '光や画面の動きで体調が悪くなったことがある人、いま体調の悪い人は、参加しないでください。', 'いつでも、右上の「中止」でやめられます。やめても不利益はありません。']) ul.append(el('li', '', t));
  box.append(ul, el('p', '', '明るい部屋で、椅子に座り、スマホを縦向きに手で持って行ってください。音が出ます。'), b);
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
  const t = el('textarea'); t.dataset.key = 'orders'; t.value = [1, 2, 3, 4].map(k => `${k}: ${cfg.orders[k].join(', ')}`).join('\n');
  t.onchange = () => { const o = {}; for (const m of t.value.matchAll(/^\s*([1-4])\s*[:：]\s*(.+)$/gm)) o[m[1]] = m[2].split(/[,、\s]+/).filter(Boolean); if (validOrders(o)) set('orders', o); else msg.textContent = '順番の書き方が正しくありません（保存していません）'; };
  const l = el('label', 'wide', `条件の順番（いまの URL は order=${orderNo}）。none なし／notice 通知／appear 出現／onset 動き出し。1 つだけ書くと、その条件だけを試せます`); l.append(t);
  const out = button('いまの設定をコピー', '', async () => { const s = JSON.stringify(cfg, null, 1); try { await navigator.clipboard.writeText(s); msg.textContent = 'コピーしました'; } catch { prompt('コピーしてください', s); } });
  const reset = button('はじめの値に戻す', 'plain', () => { clearDev(); cfg = sanitize(null); d.replaceWith(devPanel()); });
  const row = el('div', 'row'); row.append(out, reset); d.append(el('h2', '', '順番'), l, msg, row); return d;
}

// ---------------------------------------------------------------- 2 許可と動作の確認
async function startCheck() {
  for (;;) {
    const box = el('div'), info = el('p', 'note', '「開始」を押すと、カメラと動きのセンサーの許可を聞かれます。どちらも「許可」を押してください。');
    let motion, b; const pressed = new Promise(ok => { b = button('開始', 'primary', () => { b.disabled = true; motion = Sensor.askMotion(); say('動作を確認します。画面を見てください。'); ok(); }); });   // 許可は、押した処理の中で求める
    box.append(el('h1', '', '準備'), el('p', '', 'スマホを縦向きに持ち、顔が画面の正面にくるようにしてください。'), info, b); show(box); await until(pressed);
    rec.started = true; phase('check'); checkRotate();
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
    const again = press('もう一度試す'), end = press('終了する（端末の情報だけ送る）', 'plain');
    show(el('h1', '', 'このままでは始められません'), el('p', 'err', reason), again[0], end[0]);
    if (await until(Promise.race([again[1].then(() => 'again'), end[1].then(() => 'end')])) === 'end') { const e = Error('check'); e.check = code; throw e; }
  }
}

// ---------------------------------------------------------------- 3 基準
async function baseline(block) {
  S.block = block; phase('baseline');
  for (let attempt = 1; ; attempt++) {
    const n = el('p', 'count', ''), box = el('div', 'center'); box.append(el('p', 'big', cfg.baselineText), n); show(box); say(cfg.baselineText);
    await until(sleep(cfg.baselineGuideSec * 1000)); log('baseline_start', { attempt }); S.collect = []; const t0 = performance.now();
    for (let i = cfg.baselineSec; i > 0; i--) { n.textContent = i; await until(sleep(1000)); }
    const all = S.collect, hs = all.filter(f => f.h !== null); S.collect = null; const sec = (performance.now() - t0) / 1000, need = Math.max(5, all.length * 0.6);
    if (hs.length >= need && hs.length / sec >= 3) {
      const h0 = median(hs.map(f => f.h)), v = hs.map(f => f.h).sort((a, b) => a - b), b = { block, attempt, t: r(performance.now(), 1), h0: r(h0, 3), spreadDeg: r(v[Math.floor(.9 * (v.length - 1))] - v[Math.floor(.1 * (v.length - 1))]), frames: hs.length, framesAll: all.length, tiltFB: r(median(hs.map(f => f.tiltFB))), pitch: r(median(hs.map(f => f.pitch))), irisPx: r(median(hs.map(f => f.irisPx))) };
      S.h0 = h0; rec.baselines.push(b); log('baseline', b); return;
    }
    log('baseline_failed', { attempt, frames: hs.length, framesAll: all.length });
    const [b, p] = press('もう一度'); show(el('h1', '', '顔がうまく映りませんでした'), el('p', '', '顔全体がカメラに映るように持ち、「もう一度」を押してください。'), b); await until(p);
  }
}

// ---------------------------------------------------------------- 4・5 課題
let bank = null, passages = [], readAt = 0;
const usedKey = `posture-vection-lab.v2.used.${pid}`;
const loadUsed = () => { if (isTest) return []; try { return JSON.parse(localStorage.getItem(usedKey) || '[]'); } catch { return []; } };
const saveUsed = () => { if (!isTest) try { localStorage.setItem(usedKey, JSON.stringify([...bank.used].filter(id => !bank.practice.some(q => q.id === id)))); } catch { /* 読み込み直したときの重複を防ぐだけ */ } };
async function runTask(block, cond, sec) {
  S.block = block; S.cond = cond; S.rel = relTrigger(cfg); S.abs = absTrigger(cfg); S.buf = []; S.still = false;
  $('screen').hidden = true; $('task').hidden = false; $('notice').textContent = cfg.noticeText;
  const moving = cond && CONDITIONS[cond].moving;
  if (moving) { stim ??= new StimulusRenderer($('stim'), stimCfg(), seed); stim.cfg = { ...stim.cfg, ...stimCfg() }; stim.reset(); stim.resize(); }
  phase(block < 0 ? 'practice' : 'task'); S.taskOn = !!cond; S.shown = S.moving = 0; applyOutput();
  if (cond) { lastDraw = 0; frameReq = requestAnimationFrame(drawLoop); }
  log('task_start', { condition: cond, set: block < 0 ? 0 : bank.assign[block] ?? null, plannedSec: sec });
  // 残り時間は、画面が見えていて、確認の画面が出ていない間だけ減らす
  let left = sec * 1000, prev = performance.now(), over = false, timer; const done = new Promise(ok => {
    timer = setInterval(() => { const now = performance.now(), dt = now - prev; prev = now; if (!document.hidden && !S.paused && dt < 1500) left -= dt; S.remain = left; if (left <= 0) ok('time'); }, 100); S.skip = () => ok('skip');
  }).then(x => { over = true; return x; });
  const item = async () => {   // 1 問（または読む文章 1 つ）
    const got = bank.next(block), box = el('div'), shownAt = performance.now();
    if (!got) {
      if (block >= 0 && !S.exhausted) { S.exhausted = true; log('questions_exhausted'); }
      const p = passages.length ? passages[readAt++ % passages.length] : ['', '次の文章の準備ができませんでした。このままお待ちください。'];
      let b; const next = new Promise(ok => { b = button('次へ', 'primary', ok); }); box.append(el('p', '', p[1]), b); $('taskBody').replaceChildren(box); $('taskBody').scrollTop = 0;
      const row = { passageId: p[0], block, condition: cond, shownAt: r(shownAt, 1), nextAt: null }; rec.reading.push(row); await Promise.race([next, done]); if (!over) row.nextAt = r(performance.now(), 1); return;
    }
    saveUsed(); const { q, set, borrowed, perm } = got, row = { id: q.id, type: q.type, set, block, condition: cond, borrowed, order: perm, shownAt: r(shownAt, 1), answeredAt: null, choice: null, correct: null }; rec.answers.push(row);
    const mark = el('div', 'mark'), list = el('div', 'choices');
    const picked = new Promise(ok => { for (const i of perm) { const b = button(q.choices[i], '', () => { if (row.choice !== null || over) return; row.answeredAt = r(performance.now(), 1); row.choice = i; row.correct = i === q.answer; b.classList.add('sel'); if (row.correct) mark.textContent = '○'; setTimeout(ok, 450); }); b.dataset.i = i; list.append(b); } });
    box.append(el('p', '', q.text), el('p', 'q', q.q), list, mark); $('taskBody').replaceChildren(box); $('taskBody').scrollTop = 0; await Promise.race([picked, done]);
  };
  let why;
  try { while (!over) await until(item()); why = await done; }
  finally { clearInterval(timer); S.taskOn = false; cancelAnimationFrame(frameReq); applyOutput(); S.skip = null; S.remain = undefined; $('task').hidden = true; $('taskBody').replaceChildren(); }
  log('task_end', { condition: cond, reason: why, judged: cond ? { rel: S.rel.count, abs: S.abs.count } : null });
  const sum = { counts: cond ? { rel: S.rel.count, abs: S.abs.count } : null, reason: why, taskSec: r((sec * 1000 - Math.max(0, left)) / 1000, 1) }; S.cond = null; return sum;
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
async function blockQuestions(block, cond) {
  phase('questions'); const t0 = performance.now(), [b, p] = press('次へ'); b.disabled = true; const items = {}, ready = () => { b.disabled = Object.values(items).some(x => x.value === null); };
  items.noticed = choice('問題を解いているあいだに、画面に何か出たり動いたりしたことに気づきましたか。', [[true, 'はい'], [false, 'いいえ']], ready);
  items.selfMotion = slider('自分が動いているように感じましたか。', '0 まったく', '10 とても強く', ready);
  items.interference = slider('問題を解くじゃまになりましたか。', '0 まったく', '10 とても', ready);
  items.sickness = slider('いま、気分の悪さはどのくらいですか。', '0 まったくない', '10 とても悪い', ready);
  show(el('h1', '', '質問'), el('p', 'note', 'つまみを動かして答えてください。'), ...Object.values(items), b); await until(p);
  const a = Object.fromEntries(Object.entries(items).map(([k, x]) => [k, x.value])); a.ms = r(performance.now() - t0, 0); log('block_questions', { condition: cond, ...a }); return a;
}
async function survey() {
  S.block = -1; phase('survey'); $('where').textContent = '最後の質問'; const t0 = performance.now(), [b, p] = press('答えを送る'); b.disabled = true;
  const conds = rec.blocks.map((x, i) => ({ ...x, i })), rank = [], box = el('div', 'item'), g = el('div', 'col'); let unsure = false;
  const items = {}, ready = () => { b.disabled = !(conds.length < 2 || unsure || rank.length === conds.length) || items.grip.value === null || items.glasses.value === null; };
  const paint = () => { [...g.children].forEach((x, i) => { if (i < conds.length) { const k = rank.indexOf(i); x.textContent = `${k < 0 ? '　' : `${k + 1} 位`}　${i + 1} 回目：${CONDITIONS[conds[i].condition].rank}`; x.classList.toggle('on', k >= 0); } else x.classList.toggle('on', unsure); }); ready(); };
  conds.forEach((_, i) => g.append(button('', '', () => { unsure = false; const k = rank.indexOf(i); if (k >= 0) rank.splice(k, 1); else rank.push(i); paint(); }))); g.append(button('分からない', '', () => { unsure = !unsure; rank.length = 0; paint(); }));
  box.append(el('p', '', 'どの回がよかったですか。よかった順に押してください（もう一度押すと取り消せます）。'), g);
  items.grip = choice('ふだん、スマホをどのように持って使いますか。', [['one', '片手で持ち、その手で操作する'], ['one_other', '片手で持ち、もう片方の手で操作する'], ['both', '両手で持つ'], ['desk', '机や台に置く'], ['lying', '寝ころんで使うことが多い'], ['other', 'その他']], ready);
  items.glasses = choice('いま、眼鏡やコンタクトレンズをつけていますか。', [['none', 'つけていない'], ['glasses', '眼鏡'], ['contacts', 'コンタクトレンズ']], ready);
  const free = el('div', 'item'), t = el('textarea'); t.rows = 4; t.maxLength = 1000; free.append(el('p', '', '気づいたこと、感じたことがあれば書いてください（なくてもかまいません）。'), t);
  paint(); show(el('h1', '', '最後の質問'), ...(conds.length > 1 ? [box] : []), items.grip, items.glasses, free, b); await until(p);
  rec.survey = { ranking: unsure || conds.length < 2 ? null : rank.map(i => ({ block: conds[i].block, condition: conds[i].condition })), rankingUnsure: unsure, grip: items.grip.value, glasses: items.glasses.value, free: t.value, ms: r(performance.now() - t0, 0) }; log('survey');
}

// ---------------------------------------------------------------- 6 送信
function payload(result) {
  return { app: 'posture-vection-lab/v2', version: VERSION, pid, test: isTest, dev, order: orderNo, sequence: cfg.orders[orderNo], result, createdAt: new Date(clock.dateNowMs).toISOString(), finishedAt: new Date().toISOString(), clock: { ...clock, note: '実際の時刻[ms] = dateNowMs + (t − perfNowMs)' },
    config: cfg, configChanged: Object.keys(DEFAULTS).filter(k => JSON.stringify(DEFAULTS[k]) !== JSON.stringify(cfg[k])), stimulus: { version: STIM_VERSION, seed, pattern: 'wheel_rise_low（ホイール上部・ランダム・点少なめ・起き上がる向き）', ...stimCfg() },
    judge: { h: '推定法②：頭の前傾（顔の向き＋スマホの傾き、重力基準、下向きが＋、度）。posture-lab の headInclinationRaw と同じ関数', smoothing: '判定には hSmooth（直前 smoothSec 秒の中央値）を使う', imu },
    device: { userAgent: navigator.userAgent, platform: navigator.userAgentData?.platform ?? navigator.platform ?? null, model: deviceModel, language: navigator.language, screen: [screen.width, screen.height], viewport: [innerWidth, innerHeight], devicePixelRatio, ...(sensorInfo ?? {}) },
    questions: { version: qVersion, assignment: bank?.assign ?? null, exhausted: !!S.exhausted }, baselines: rec.baselines, blocks: rec.blocks, survey: rec.survey, answers: rec.answers, reading: rec.reading, events: rec.events, phases: PHASES, frameColumns: COLS, frames: rec.frames };
}
const imu = { ...IMU, codes: '0 なし／1 方向（deviceorientation）／2 加速度の重力成分' }; let qVersion = null, sensorInfo = null, deviceModel = null;
navigator.userAgentData?.getHighEntropyValues?.(['model', 'platformVersion']).then(x => { deviceModel = `${x.model || ''} ${x.platformVersion || ''}`.trim() || null; }).catch(() => {});
// 本文は JSON（Content-Type は text/plain。事前の問い合わせ（CORS preflight）を起こさないため）。受け取り側は {"ok":true} を返すこと。返らなければ失敗として扱う
async function post(text) {
  const c = new AbortController(), to = setTimeout(() => c.abort(), 60000);
  try { const x = await fetch(sendUrl, { method: 'POST', body: text, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, signal: c.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!x.ok) throw Error(`HTTP ${x.status}`); if ((await x.json())?.ok !== true) throw Error('受け取りの返事がありません'); } finally { clearTimeout(to); }
}
const warnLeave = e => { e.preventDefault(); e.returnValue = ''; };
async function finish(result) {
  S.ended = true; S.taskOn = false; applyOutput(); cancelAnimationFrame(frameReq); phase('other'); log('end', { result });
  sensorInfo = sensor?.info() ?? null; sensor?.close(); wake?.release?.().catch?.(() => {}); try { speechSynthesis.cancel(); } catch { /* なくてよい */ }
  $('abort').hidden = true; $('debug').hidden = true; $('rotate').hidden = true; $('dialog').hidden = true; $('where').textContent = '';
  const text = JSON.stringify(payload(result)), name = `${pid}_v2_${new Date(clock.dateNowMs).toISOString().replace(/[:.]/g, '-')}.json`; window.__v2.text = text;
  addEventListener('beforeunload', warnLeave);
  const thanks = extra => { removeEventListener('beforeunload', warnLeave); const b = el('div', 'center'); b.append(el('p', 'big', 'ありがとうございました'), el('p', '', extra)); show(b); window.__v2.done = true; };
  for (;;) {
    if (sendUrl) {
      const b = el('div', 'center'), m = el('p', '', '画面を閉じないでください。'); b.append(el('p', 'big', '記録を送っています…'), m); show(b); let err = null;
      for (let i = 1; i <= 3; i++) { try { await post(text); err = null; break; } catch (e) { err = e; m.textContent = `画面を閉じないでください。送り直しています（${i}/3）`; if (i < 3) await sleep(1500 * i); } }
      if (!err) { thanks('記録を送りました。この画面を閉じてかまいません。'); return; }
    }
    const again = sendUrl ? press('もう一度送る', 'plain') : null, msg = el('p', 'note'), saved = new Promise(ok => {
      const b = button('ファイルを保存', 'primary', async () => { const x = await SAVE_GATE.saveText(name, text); if (x === 'cancelled') { msg.textContent = '保存されていません。もう一度「ファイルを保存」を押してください。'; return; } msg.textContent = `ファイル名：${name}`; if (!done.isConnected) b.after(done); });
      const done = button('保存して、ファイルがあるのを確かめた', 'plain', () => ok('saved')); done.style.width = '100%'; done.style.marginTop = '12px';
      show(el('h1', '', sendUrl ? '記録を送れませんでした' : '記録を保存してください'), el('p', '', 'まだ画面を閉じないでください。「ファイルを保存」を押し（iPhone は「"ファイル"に保存」を選ぶ）、保存したファイルを、この実験の案内が届いた連絡先へ送ってください。'), b, msg, ...(again ? [again[0]] : []));
    });
    if (await Promise.race([saved, ...(again ? [again[1].then(() => 'again')] : [])]) === 'saved') { thanks('保存したファイルを、この実験の案内が届いた連絡先へ送ってください。'); return; }
  }
}

// ---------------------------------------------------------------- 全体の流れ
async function main() {
  if (!pid || !orderNo) { $('abort').hidden = true; show(el('h1', '', 'URL が正しくありません'), el('p', '', '実験の案内にある URL を、そのまま開いてください。')); return; }
  let result = 'completed';
  try {
    await consent();
    // 問題と、問題が切れたときの文章（V1 の読書の文章）
    try { const j = async u => { const x = await fetch(u, { cache: 'no-cache' }); if (!x.ok) throw Error(`HTTP ${x.status}`); return x.json(); };
      const q = checkQuestions(await until(j(cfg.questionsUrl))); qVersion = q.version ?? null; bank = new TaskBank(q, loadUsed());
      try { passages = (await until(j('../passages_R-20261218.json'))).passages; passages = (Array.isArray(passages) ? passages.map(x => Array.isArray(x) ? x : [x.id, x.text]) : Object.entries(passages)).filter(x => /^t/.test(x[0]) && typeof x[1] === 'string').sort(() => Math.random() - 0.5); } catch (e) { if (e === ABORT) throw e; }
    } catch (e) { if (e === ABORT) throw e; $('abort').hidden = true; show(el('h1', '', '問題を読み込めませんでした'), el('p', 'err', String(e.message || e)), el('p', '', '通信の状態を確かめて、ページを読み込み直してください。')); return; }
    await startCheck();
    const seq = cfg.orders[orderNo];
    if (cfg.practiceSec > 0) {
      $('where').textContent = '練習'; await baseline(-1);
      const [b, p] = press('練習を始める'); show(el('h1', '', '練習'), el('p', '', '短い文章と問題が 1 問ずつ出ます。答えを 1 つ選んで押すと、次の問題に進みます。'), el('p', '', `まず ${Math.round(cfg.practiceSec / 60 * 10) / 10} 分、練習します。`), b); await until(p);
      await runTask(-1, null, cfg.practiceSec);
    }
    for (let i = 0; i < seq.length; i++) {
      $('where').textContent = `${i + 1} / ${seq.length} 回目`; S.block = i; phase('other');
      const [b, p] = press('次へ'); show(el('h1', '', `${i + 1} 回目`), el('p', '', `問題を ${Math.round(cfg.blockSec / 60 * 10) / 10} 分解いてもらいます。そのあと、短い質問に答えてください。`), el('p', '', '先にカメラの調整をします。準備ができたら「次へ」を押してください。'), b); await until(p);
      await baseline(i);
      const row = { block: i, condition: seq[i], h0: r(S.h0, 3), questions: null }; rec.blocks.push(row);
      Object.assign(row, await runTask(i, seq[i], cfg.blockSec)); row.questions = await blockQuestions(i, seq[i]);
      if (row.questions.sickness >= cfg.sicknessStop && i < seq.length - 1) { log('sickness_stop', { value: row.questions.sickness, skipped: seq.slice(i + 1) }); result = 'sickness_stop'; break; }
    }
    await survey();
  } catch (e) {
    if (e === ABORT) result = 'aborted'; else if (e?.check) result = `check_failed:${e.check}`; else { console.error(e); result = 'error'; log('error', { message: String(e?.message || e) }); }
    if (!rec.started) { $('abort').hidden = true; S.ended = true; const b = el('div', 'center'); b.append(el('p', 'big', '終了しました'), el('p', '', '記録はしていません。この画面を閉じてかまいません。')); show(b); return; }
  }
  await finish(result);
}
main();
