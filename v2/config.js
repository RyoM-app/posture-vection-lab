// V2（オンライン実験）の設定。依頼：改修依頼_V2アプリ_オンライン実験_20261220、改修依頼_V2_P99試行の修正_20261222、改修依頼_V2_0.2.0試行の修正_20261222夜、改修依頼_V2_条件と質問の見直し_20261223、改修依頼_V2_0.5.0のあと_20261223夜、改修依頼_V2_0.6.0のあと_20261224
// 本番の値はこのファイルの DEFAULTS。&dev=1（P99 だけ）の設定パネルで変えた値は、その端末の中だけで使う。
export const FILE_VERSION = 'v2-0.8.1';   // 読み込んだファイルの版がそろっているかを、始めに index.html が確かめる
export const VERSION = FILE_VERSION;
export const CONDITIONS = {
  // card：最後の質問のカードの一言。idle：良い姿勢の間も、薄い点が止まって見えている
  none: { label: 'なし', card: '何も出なかった', moving: false },
  notice: { label: '通知', card: '文字のお知らせが出た', moving: false },
  appear: { label: '出現', card: '点が急に現れて動いた', moving: true },
  onset: { label: '動き出し', card: '薄い点が動き出した', moving: true, idle: true },
  graded: { label: '量連動', card: '薄い点が動き出し、だんだん増えた', moving: true, idle: true },   // 0.5.0
};
export const DEFAULTS = Object.freeze({
  // 判定
  method: 'rel',          // 0.6.0：abs → rel（ISO 11226 の頭の傾きは、基準の姿勢からの差で評価するため）。 rel：基準からの変化／abs：重力から見た頭の前傾そのもの
  relOnDeg: 15,           // 相対：基準からこの角度を超えたら「悪い」（0.6.0：10° 以上 → 15° 超）
  relOffDeg: 10,          // 相対：基準からこの角度を下回ったら止める（0.6.0：5° 以内 → 10° 未満）
  absOnDeg: 25,           // 絶対：この角度を超えたら「悪い」
  absOffDeg: 20,          // 絶対：この角度を下回ったら止める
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
  orders: { 1: ['none', 'appear', 'graded', 'onset', 'notice'], 2: ['appear', 'onset', 'none', 'graded', 'notice'], 3: ['onset', 'graded', 'appear', 'none', 'notice'], 4: ['graded', 'none', 'onset', 'appear', 'notice'] },   // 0.5.0：5 条件。通知は最後、ほかの 4 つはラテン方格（前後の並びもつり合う）
  // 時間
  practiceSec: 60, blockSec: 180,   // 0.5.0：240 → 180
  // 刺激（V1 と同じ作り：ホイール上部・格子・点少なめ・起き上がる向き。0.2.0：ランダム → 格子）
  // 向き rise：ω < 0。カメラが後ろへ下がりながら上を向く＝点は奥へ遠ざかり、画面では上から下へ流れる。fall はその逆。V1 の rise・fall と同じ符号
  direction: 'rise', omegaDegS: 15, clearing: 0.6, dmaxMm: 2, density: 0.5, idleOpacity: 0.3, movingOpacity: 1,
  // 量連動：出す角度（方式に合わせて absOnDeg か relOnDeg）を超えた量で、格子の目を細かくする。段 0 は density。1 辺 18 m の中の列は 14・18・21（約 1.3 倍・1.5 倍）
  level1Deg: 4, level2Deg: 8, density1: 1, density2: 1.6,   // 0.7.0：境目 3°・6° → 4°・8°（出てすぐ段 2 に上がり、段 1 がほとんど見えなかったため）
  levelFadeSec: 0.4,      // 段の切り替え（今の格子を消しながら、新しい格子を出す）
  levelHystDeg: 1,        // 段を下げるのは、境目よりこの角度だけ戻ってから（境目で行き来しないように）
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
    ['relOnDeg', '相対：出す角度（°超）', 'number', 1, 60, 0.5], ['relOffDeg', '相対：止める角度（°未満）', 'number', 0, 60, 0.5],
    ['absOnDeg', '絶対：出す角度（°超）', 'number', 1, 80, 0.5], ['absOffDeg', '絶対：止める角度（°未満）', 'number', 0, 80, 0.5],
    ['holdSec', '続いた時間（秒）', 'number', 0, 30, 0.1], ['maxSec', '1 回の最長（秒）', 'number', 1, 240, 1],
    ['restSec', '最長のあとの休み（秒）', 'number', 0, 120, 1], ['gapSec', '戻ったあと次に出せるまで（秒）', 'number', 0, 120, 0.1], ['smoothSec', 'h の平滑化の時定数（秒。直前この秒数の中央値）', 'number', 0, 3, 0.05]]],
  ['基準の姿勢', [['baseTiltMinDeg', 'スマホの傾き（水平から °以上）', 'number', 0, 90, 1], ['baseHeadMaxDeg', '頭の前傾（±° 以下）', 'number', 1, 90, 1], ['baseSpreadMaxDeg', '頭の動き（続く時間の中のばらつき ° 以内）', 'number', 0.5, 45, 0.5], ['baselineSec', '続く時間（秒）', 'number', 1, 30, 0.5], ['baseGraceSec', '数え直さない短い外れ（秒）', 'number', 0, 3, 0.1]]],
  ['時間', [['blockSec', '課題の長さ（秒）', 'number', 10, 900, 5], ['practiceSec', '練習の長さ（秒。0 でとばす）', 'number', 0, 300, 5]]],
  ['刺激', [['direction', '向き', 'select', [['rise', '起き上がる'], ['fall', '前に倒れる']]], ['omegaDegS', '速さ ω（°/秒）', 'number', 1, 60, 0.5], ['density', '点の密度（少なめ 0.5／多め 2）', 'number', 0.1, 4, 0.1], ['dmaxMm', '点の最大（mm）', 'number', 0.5, 5, 0.1], ['clearing', '中央の空き（0〜1）', 'number', 0, 1, 0.05],
    ['idleOpacity', '動き出し・量連動：止まっているときの濃さ', 'number', 0, 1, 0.05], ['movingOpacity', '動き出し・量連動：動いているときの濃さ（V1 は 1）', 'number', 0, 1, 0.05]]],
  ['量連動', [['level1Deg', '段 1 にする角度（出す角度を超えた量 °以上）', 'number', 0, 60, 0.5], ['level2Deg', '段 2 にする角度（出す角度を超えた量 °以上）', 'number', 0, 60, 0.5], ['density1', '段 1 の密度（段 0 は上の「点の密度」）', 'number', 0.1, 2, 0.1], ['density2', '段 2 の密度（V1 の多めは 2）', 'number', 0.1, 2, 0.1], ['levelFadeSec', '段の切り替えにかける時間（秒）', 'number', 0, 2, 0.05], ['levelHystDeg', '段を下げるときの余裕（°）', 'number', 0, 5, 0.5]]],
  ['文', [['noticeText', '通知の文', 'text'], ['baselineText', '基準の姿勢の文', 'text']]],
  ['そのほか', [['debug', '確認用の表示を出す', 'check'], ['sicknessStop', '気分の悪さ：やめる値', 'number', 1, 10, 1], ['minFps', '動作確認：毎秒の回数の下限', 'number', 1, 30, 1], ['questionsUrl', '問題のファイル', 'text']]],
];
const KEY = 'posture-vection-lab.v2.dev4';   // 0.5.0 までの設定（…v2.dev3）は引き継がない（判定と段のはじめの値が変わったため）
export function validOrders(o) {
  if (!o || typeof o !== 'object') return false;
  return [1, 2, 3, 4].every(k => Array.isArray(o[k]) && o[k].length > 0 && o[k].every(c => CONDITIONS[c]));
}
// 量連動の段（0〜2）。over：出す角度を超えた量、now：いまの段。上がるときは境目で、下がるときは境目から levelHystDeg 戻ってから
export function levelFor(c, over, now = 0) {
  let n = 0; [c.level1Deg, c.level2Deg].forEach((d, i) => { if (over >= d - (now > i ? c.levelHystDeg : 0)) n = Math.max(n, i + 1); }); return n;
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
