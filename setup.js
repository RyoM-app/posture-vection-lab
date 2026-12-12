// 0.9.0：V1 用のスタンドの設置補助（改修依頼 2026-12-12 の 1.・2.）
// 端末の条件が「固定」のときだけ表示する。判定はスマホの IMU とカメラの値だけで行い、スタンドの種類には依存しない。
//   ・前後の傾き deviceTiltFBDeg：目標 40° ± 2°（＋＝画面の上端が奥へ倒れる。posture-lab と同じ定義）
//   ・左右の傾き deviceTiltLRDeg：0° ± 2°
//   ・目の上下のずれ eyeOffsetYCm：± 2 cm（＋＝目が画像の中央より下）
//   ・推定の距離：35 ± 2 cm（推定の基準ができる前は虹彩径の zFocalCm、できた後は眼間距離の zIpdCm）
//   ・虹彩が見えている（irisOccluded が false）
// 表示は直近 1 秒の中央値。一度緑になった項目は、許容の 1.5 倍を超えるまで緑のまま（posture-lab 0.3.1 と同じ。ちらつき防止）。
// 全部が 1 秒続けて緑なら「設置 OK」。設置 OK でなくても基準姿勢は取れる（基準姿勢の 5 秒の値は meta.setup に残す）。
const $ = id => document.getElementById(id);
export const SETUP_V1 = { fbDeg: 40, tiltTolDeg: 2, lrDeg: 0, eyeTolCm: 2, distanceCm: 35, distanceTolCm: 2, releaseFactor: 1.5, smoothMs: 1000, stableMs: 1000 };
const n = v => typeof v === 'number' && Number.isFinite(v);
const median = a => { const v = a.filter(n).sort((x, y) => x - y); if (!v.length) return null; const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
const f1 = v => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1);
const isStand = () => $('subjectCondition')?.value === 'fixed';
const isV1Stand = () => isStand() && $('runMode')?.value === 'v1';

function targets() {
  const g = (id, d) => { const v = Number($(id)?.value); return $(id)?.value !== '' && Number.isFinite(v) ? v : d; };
  return { fbDeg: g('setupFb', SETUP_V1.fbDeg), distanceCm: g('setupDist', SETUP_V1.distanceCm), tiltTolDeg: g('setupTiltTol', SETUP_V1.tiltTolDeg), eyeTolCm: g('setupEyeTol', SETUP_V1.eyeTolCm), distanceTolCm: g('setupDistTol', SETUP_V1.distanceTolCm), lrDeg: SETUP_V1.lrDeg };
}
const distOf = r => n(r.zIpdCm) ? { cm: r.zIpdCm, source: 'zIpdCm' } : n(r.zFocalCm) ? { cm: r.zFocalCm, source: 'zFocalCm' } : { cm: null, source: null };

// 1 項目の判定と、どちらにどれだけ動かすかの文
function judge(rows, T, latch) {
  const sm = k => median(rows.map(r => r[k]));
  const within = (key, v, tol) => { const ok = Math.abs(v) <= tol * (latch[key] ? SETUP_V1.releaseFactor : 1); latch[key] = ok; return ok; };
  const out = {};
  const fb = sm('fb'), lr = sm('lr');
  if (fb === null || lr === null) {
    latch.fb = latch.lr = false;
    out.fb = { ok: false, value: '—', hint: 'スマホの傾きを受け取れていません（IMU）' };
    out.lr = { ok: false, value: '—', hint: 'スマホの傾きを受け取れていません（IMU）' };
  } else {
    const dfb = fb - T.fbDeg, okFb = within('fb', dfb, T.tiltTolDeg);
    out.fb = { ok: okFb, value: `${fb.toFixed(1)}°`, hint: okFb ? `目標 ${T.fbDeg}° です` : `スマホの上端を あと ${Math.abs(dfb).toFixed(1)}° ${dfb < 0 ? '奥へ倒す' : '手前へ起こす'}`, raw: fb };
    const dlr = lr - T.lrDeg, okLr = within('lr', dlr, T.tiltTolDeg);
    out.lr = { ok: okLr, value: `${f1(lr)}°`, hint: okLr ? 'まっすぐです' : `上端が${lr > 0 ? '左' : '右'}に傾いています。あと ${Math.abs(dlr).toFixed(1)}° ${lr > 0 ? '右' : '左'}へ`, raw: lr };
  }
  const dy = sm('dy');
  if (dy === null) { latch.eye = false; out.eye = { ok: false, value: '—', hint: '両目が見えません' }; }
  else {
    const ok = within('eye', dy, T.eyeTolCm);
    // ＋＝目が画像の中央より下 → 目を上へ（椅子を上げる、またはスマホを下げる）
    out.eye = { ok, value: `${f1(dy)} cm`, hint: ok ? '目が中央です' : `目を あと ${Math.abs(dy).toFixed(1)} cm ${dy > 0 ? '上へ（椅子を上げる／スマホを下げる）' : '下へ（椅子を下げる／スマホを上げる）'}`, raw: dy };
  }
  const z = sm('z');
  if (z === null) { latch.dist = false; out.dist = { ok: false, value: '—', hint: '両目が見えません' }; }
  else {
    const dz = z - T.distanceCm, ok = within('dist', dz, T.distanceTolCm);
    out.dist = { ok, value: `${z.toFixed(1)} cm`, hint: ok ? `目標 ${T.distanceCm} cm です` : `あと ${Math.abs(dz).toFixed(1)} cm ${dz > 0 ? '近づく（前へ）' : '離れる（後ろへ）'}`, raw: z };
  }
  const occ = rows.map(r => r.occ).filter(v => v !== null && v !== undefined);
  if (!occ.length) { out.iris = { ok: false, value: '—', hint: '目が見えません' }; }
  else {
    const share = occ.filter(Boolean).length / occ.length, ok = share < 0.5;
    out.iris = { ok, value: ok ? '✓' : '×', hint: ok ? '虹彩が見えています' : 'まぶたで虹彩が隠れています。目を開いて画面を見てください', raw: share };
  }
  return out;
}

const live = { buf: [], latch: {}, passSince: null, passed: false, last: null, big: false };
let audio = null;
function beep(freq, ms) { try { audio ??= new (window.AudioContext || window.webkitAudioContext)(); const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = freq; o.connect(g); g.connect(audio.destination); g.gain.setValueAtTime(.25, audio.currentTime); g.gain.exponentialRampToValueAtTime(.001, audio.currentTime + ms / 1000); o.start(); o.stop(audio.currentTime + ms / 1000); } catch { } }

const ITEMS = [['fb', '① 前後の傾き'], ['lr', '② 左右の傾き'], ['eye', '③ 目の上下'], ['dist', '④ 距離'], ['iris', '⑤ 虹彩']];
function render(res) {
  const T = targets(), lab = { fb: `① 前後の傾き（${T.fbDeg}° ± ${T.tiltTolDeg}°）`, lr: `② 左右の傾き（0° ± ${T.tiltTolDeg}°）`, eye: `③ 目の上下（中央 ± ${T.eyeTolCm} cm）`, dist: `④ 距離（${T.distanceCm} ± ${T.distanceTolCm} cm）`, iris: '⑤ 虹彩が見えている' };
  for (const [k] of ITEMS) {
    const el = $(`su_${k}`); if (!el) continue;
    el.querySelector('span').textContent = lab[k];
    el.className = `su-item ${res ? (res[k].ok ? 'ok' : 'ng') : ''}`;
    el.querySelector('b').textContent = res ? res[k].value : '—';
    el.querySelector('small').textContent = res ? res[k].hint : 'カメラを開始すると表示します';
  }
  const st = $('setupV1Status');
  if (st) { st.textContent = live.passed ? '設置 OK' : '赤い項目を合わせてください'; st.className = live.passed ? 'ok' : ''; }
}

function onFrame(e) {
  if (!isStand()) return;
  const r = e.detail, now = performance.now(), T = targets(), d = distOf(r);
  live.buf = live.buf.filter(x => x.t >= now - SETUP_V1.smoothMs);
  live.buf.push({ t: now, fb: r.deviceTiltFBDeg, lr: r.deviceTiltLRDeg, dy: r.eyeOffsetYCm, z: d.cm, occ: r.irisOccluded });
  const res = judge(live.buf, T, live.latch);
  const all = ITEMS.every(([k]) => res[k].ok);
  if (all) live.passSince ??= now; else live.passSince = null;
  const passed = all && now - live.passSince >= SETUP_V1.stableMs;
  if (passed && !live.passed) { beep(880, 120); setTimeout(() => beep(1320, 180), 160); }
  live.passed = passed;
  live.last = { at: now, passed, distanceSource: d.source, ...Object.fromEntries(ITEMS.map(([k]) => [k, { ok: res[k].ok, value: res[k].raw ?? null }])) };
  render(res);
}

// 基準姿勢の 5 秒の行から、各値の中央値と判定を作る（meta.setup に入る）
function summarize(rows) {
  if (!isStand()) return null;
  const T = targets(), md = k => median(rows.map(r => r[k]));
  const z = median(rows.map(r => distOf(r).cm)), occ = rows.map(r => r.irisOccluded).filter(v => v !== null && v !== undefined);
  const fb = md('deviceTiltFBDeg'), lr = md('deviceTiltLRDeg'), dy = md('eyeOffsetYCm'), occPct = occ.length ? occ.filter(Boolean).length / occ.length * 100 : null;
  const ok = (v, c, tol) => v === null ? null : Math.abs(v - c) <= tol;
  return {
    purpose: $('runMode')?.value === 'v1' ? 'v1_stand' : 'stand', targets: { ...T }, version: 'S-20261212',
    passedAtStart: live.passed, liveAtStart: live.last,
    tiltFBDeg: fb, tiltLRDeg: lr, eyeOffsetYCm: dy, distanceCm: z, distanceSource: (() => { const src = rows.map(r => distOf(r).source).filter(Boolean); return src.length ? (src.filter(x => x === 'zIpdCm').length > src.length / 2 ? 'zIpdCm' : 'zFocalCm') : null; })(), irisOccludedPct: occPct,
    fbOK: ok(fb, T.fbDeg, T.tiltTolDeg), lrOK: ok(lr, T.lrDeg, T.tiltTolDeg), eyeOK: ok(dy, 0, T.eyeTolCm), distanceOK: ok(z, T.distanceCm, T.distanceTolCm), irisOK: occPct === null ? null : occPct < 50,
  };
}

// 表示の切り替え：固定のときだけ設置補助を出す。固定で V1 のときは基準姿勢の文を変える
const BASE_TEXT_V1 = '楽な姿勢で、画面を見てください。そのまま 5 秒じっとしていてください';
let baseTextOrig = null;
function updateVisibility() {
  const card = $('setupV1'); if (!card) return;
  card.hidden = !isStand();
  if (!isStand()) { live.buf = []; live.passed = false; live.passSince = null; setBig(false); }
  const p = $('baselineText'); if (!p) return;
  baseTextOrig ??= p.textContent;
  p.textContent = isV1Stand() ? BASE_TEXT_V1 : baseTextOrig;
  p.classList.toggle('v1-stand', isV1Stand());
}
function setBig(on) {
  live.big = on; $('setupV1')?.classList.toggle('big', on); document.body.classList.toggle('setup-big', on);
  if ($('setupBig')) $('setupBig').textContent = on ? '閉じる' : '大きく表示';
}

function init() {
  if (!$('setupV1')) return;
  // V2 を選ぶと experiment.js が端末の条件を手持ちに変える（change は出ない）ので、その後で見直す
  for (const id of ['subjectCondition', 'runMode']) $(id)?.addEventListener('change', () => setTimeout(updateVisibility, 0));
  $('setupBig')?.addEventListener('click', () => setBig(!live.big));
  $('baseline')?.addEventListener('click', () => setBig(false));
  window.addEventListener('posture-frame', onFrame);
  updateVisibility(); render(null);
}
window.__vectionSetup = { summarize, targets, live: () => live.last };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
