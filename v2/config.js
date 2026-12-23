// V2（オンライン実験）の設定。依頼：改修依頼_V2アプリ_オンライン実験_20261220、改修依頼_V2_P99試行の修正_20261222、改修依頼_V2_0.2.0試行の修正_20261222夜
// 本番の値はこのファイルの DEFAULTS。&dev=1（P99 だけ）の設定パネルで変えた値は、その端末の中だけで使う。
export const VERSION = 'v2-0.4.0';
export const CONDITIONS = {
  none: { label: 'なし', rank: '何も出なかった回', moving: false },
  notice: { label: '通知', rank: '画面の上に文字の帯が出た回', moving: false },
  appear: { label: '出現', rank: '点が急に現れて動いた回', moving: true },
  onset: { label: '動き出し', rank: 'うすく見えていた点が動き出した回', moving: true },
};
export const DEFAULTS = Object.freeze({
  // 判定
  method: 'rel',          // rel：基準からの変化／abs：重力から見た頭の前傾そのもの
  relOnDeg: 10,           // 相対：基準からこの角度以上で「悪い」
  relOffDeg: 5,           // 相対：基準からこの角度以内に戻ったら止める
  absOnDeg: 25,           // 絶対：この角度を超えたら「悪い」
  absOffDeg: 20,          // 絶対：この角度以下に戻ったら止める（依頼書に指定がないので、相対と同じ 5° の差にした）
  holdSec: 1.5,           // 続いた時間（0.2.0：3 → 1.5）
  maxSec: 20,             // 1 回の最長
  restSec: 10,            // 最長で止めたあとの休み
  gapSec: 0.5,            // 戻って止まったあと、次に出せるまで（0.4.0：10 → 0.5）。このほかに、続いた時間も 0 から数え直す
  smoothSec: 0.3,         // 判定に使う h は、直前この秒数の中央値（遅れはこの約半分）。0.2.0：0.5 → 0.3。生の値も記録する
  // 基準の姿勢（この状態が baselineSec 続くまで進めない）
  baseTiltMinDeg: 60,     // スマホの傾き：水平からこの角度以上立っている
  baseHeadMaxDeg: 15,     // 頭の前傾 h の絶対値がこの角度以下
  baseSpreadMaxDeg: 3,    // その間の h のばらつき（10〜90% の幅）がこの角度以内
  baselineSec: 5,
  baseGraceSec: 0.5,      // これより短い外れ・見失いでは数え直さない
  // 順番（order の番号 → ブロックの条件）
  orders: { 1: ['none', 'appear', 'onset', 'notice'], 2: ['appear', 'onset', 'none', 'notice'], 3: ['onset', 'none', 'appear', 'notice'], 4: ['none', 'onset', 'appear', 'notice'] },
  // 時間
  practiceSec: 60, blockSec: 240,
  // 刺激（V1 と同じ作り：ホイール上部・格子・点少なめ・起き上がる向き。0.2.0：ランダム → 格子）
  // 向き rise：ω < 0。カメラが後ろへ下がりながら上を向く＝点は奥へ遠ざかり、画面では上から下へ流れる。fall はその逆。V1 の rise・fall と同じ符号
  direction: 'rise', omegaDegS: 15, clearing: 0.6, dmaxMm: 2, density: 0.5, idleOpacity: 0.3, movingOpacity: 1,
  // そのほか
  minFps: 10, targetFps: 15, sicknessStop: 7,
  noticeText: '姿勢を直しましょう',
  baselineText: 'カメラの調整をします。背もたれと机から離れて背筋を伸ばし、スマホを目の高さ近くまで上げてください。',
  questionsUrl: './questions.json',
  debug: true,            // 確認用の表示（&dev=1 のときだけ効く）
});
// 設定パネルの項目：[キー, 表示, 種類, 最小, 最大, 刻み]
export const FIELDS = [
  ['判定', [['method', '判定の方式', 'select', [['rel', '相対（基準からの変化）'], ['abs', '絶対（頭の前傾）']]],
    ['relOnDeg', '相対：出す角度（°以上）', 'number', 1, 60, 0.5], ['relOffDeg', '相対：止める角度（°以内）', 'number', 0, 60, 0.5],
    ['absOnDeg', '絶対：出す角度（°超）', 'number', 1, 80, 0.5], ['absOffDeg', '絶対：止める角度（°以下）', 'number', 0, 80, 0.5],
    ['holdSec', '続いた時間（秒）', 'number', 0, 30, 0.1], ['maxSec', '1 回の最長（秒）', 'number', 1, 240, 1],
    ['restSec', '最長のあとの休み（秒）', 'number', 0, 120, 1], ['gapSec', '戻ったあと次に出せるまで（秒）', 'number', 0, 120, 0.1], ['smoothSec', 'h の平滑化の時定数（秒。直前この秒数の中央値）', 'number', 0, 3, 0.05]]],
  ['基準の姿勢', [['baseTiltMinDeg', 'スマホの傾き（水平から °以上）', 'number', 0, 90, 1], ['baseHeadMaxDeg', '頭の前傾（±° 以下）', 'number', 1, 90, 1], ['baseSpreadMaxDeg', '頭の動き（続く時間の中のばらつき ° 以内）', 'number', 0.5, 45, 0.5], ['baselineSec', '続く時間（秒）', 'number', 1, 30, 0.5], ['baseGraceSec', '数え直さない短い外れ（秒）', 'number', 0, 3, 0.1]]],
  ['時間', [['blockSec', '課題の長さ（秒）', 'number', 10, 900, 5], ['practiceSec', '練習の長さ（秒。0 でとばす）', 'number', 0, 300, 5]]],
  ['刺激', [['direction', '向き', 'select', [['rise', '起き上がる'], ['fall', '前に倒れる']]], ['omegaDegS', '速さ ω（°/秒）', 'number', 1, 60, 0.5], ['density', '点の密度（少なめ 0.5／多め 2）', 'number', 0.1, 4, 0.1], ['dmaxMm', '点の最大（mm）', 'number', 0.5, 5, 0.1], ['clearing', '中央の空き（0〜1）', 'number', 0, 1, 0.05],
    ['idleOpacity', '動き出し：止まっているときの濃さ', 'number', 0, 1, 0.05], ['movingOpacity', '動き出し：動いているときの濃さ（V1 は 1）', 'number', 0, 1, 0.05]]],
  ['文', [['noticeText', '通知の文', 'text'], ['baselineText', '基準の姿勢の文', 'text']]],
  ['そのほか', [['debug', '確認用の表示を出す', 'check'], ['sicknessStop', '気分の悪さ：やめる値', 'number', 1, 10, 1], ['minFps', '動作確認：毎秒の回数の下限', 'number', 1, 30, 1], ['questionsUrl', '問題のファイル', 'text']]],
];
const KEY = 'posture-vection-lab.v2.dev2';   // 0.1.0 の設定（…v2.dev）は引き継がない
export function validOrders(o) {
  if (!o || typeof o !== 'object') return false;
  return [1, 2, 3, 4].every(k => Array.isArray(o[k]) && o[k].length > 0 && o[k].every(c => CONDITIONS[c]));
}
// 保存した値や貼り付けた値を、型と範囲を確かめて DEFAULTS に重ねる
export function sanitize(over) {
  const out = structuredClone(DEFAULTS); if (!over || typeof over !== 'object') return out;
  for (const [, fs] of FIELDS) for (const [k, , type, a, b] of fs) {
    if (!(k in over)) continue; const v = over[k];
    if (type === 'number') { if (v !== '' && v !== null && Number.isFinite(Number(v))) out[k] = Math.min(b, Math.max(a, Number(v))); }
    else if (type === 'check') out[k] = !!v;
    else if (type === 'select') { if (a.some(([x]) => x === v)) out[k] = v; }
    else if (typeof v === 'string' && v.trim()) out[k] = v.slice(0, 300);
  }
  if (validOrders(over.orders)) out.orders = structuredClone(over.orders);
  return out;
}
// はじめの値と違う項目だけを保存する（はじめの値を版で変えたとき、古い値が残らないように）
export function loadDev() { try { return sanitize(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch { return sanitize(null); } }
export function saveDev(c) { try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(Object.entries(c).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(DEFAULTS[k]))))); return true; } catch { return false; } }
export function clearDev() { try { localStorage.removeItem(KEY); } catch { /* なくてよい */ } }
