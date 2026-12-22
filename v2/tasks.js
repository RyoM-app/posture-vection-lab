// 課題の問題（第 2 版）：ブロックと組の対応はランダム。ブロックの中の順番と選択肢の並びもランダム。ほかの組からは借りない（平行形式を崩さないため）
export function shuffle(a, rnd = Math.random) { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }
// 「確実に言えること」の問題は、選択肢の並びを変えない
export const fixedChoices = q => q.choices.some(c => /確実|決まらない/.test(c));
export function checkQuestions(d) {
  if (!d || !Array.isArray(d.sets)) throw Error('問題のファイルの形が違います');
  const ids = new Set();
  for (const s of d.sets) for (const q of s.items) {
    if (ids.has(q.id)) throw Error(`問題の番号が重なっています（${q.id}）`); ids.add(q.id);
    if (!Array.isArray(q.choices) || q.choices.length < 2 || !Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.choices.length) throw Error(`問題 ${q.id} の答えが正しくありません`);
  }
  if (!d.sets.some(s => s.set === 0) || d.sets.length < 2) throw Error('練習の組（set 0）かブロック用の組がありません');
  return d;
}
export class TaskBank {
  // used：この人に、この端末で前に出した問題（読み込み直したとき用）
  constructor(data, used = [], rnd = Math.random) {
    this.rnd = rnd; this.used = new Set(used); this.practice = shuffle(data.sets.find(s => s.set === 0).items, rnd);
    this.sets = new Map(data.sets.filter(s => s.set !== 0).map(s => [s.set, shuffle(s.items, rnd)]));
    this.assign = shuffle([...this.sets.keys()], rnd);
  }
  // block：0 始まり。-1 は練習。その組を解き終えたら null
  next(block) {
    const set = block < 0 ? 0 : this.assign[block], q = (block < 0 ? this.practice : this.sets.get(set) || []).find(x => !this.used.has(x.id));
    if (!q) return null;
    this.used.add(q.id); const idx = q.choices.map((_, i) => i);
    return { q, set, perm: fixedChoices(q) ? idx : shuffle(idx, this.rnd) };
  }
}
// 予備の問題（filler）：組を解き終えたあとに出す、やさしい暗算（2 桁＋1 桁、2 桁−1 桁）。条件の比較には使わない
export function filler(n, rnd = Math.random) {
  const int = (a, b) => a + Math.floor(rnd() * (b - a + 1)), plus = rnd() < 0.5, a = int(21, 89), b = int(2, 9), ans = plus ? a + b : a - b;
  const near = shuffle([1, -1, 2, -2, 10, -10], rnd).slice(0, 3).map(d => ans + d), choices = shuffle([ans, ...near], rnd).map(String);
  return { id: `F-${n}`, type: '予備', filler: true, text: '', q: `${a} ${plus ? '＋' : '−'} ${b} ＝ ？`, choices, answer: choices.indexOf(String(ans)) };
}
// 種類ごとの正答率と回答時間。answers は 1 ブロック分
export function statsByType(answers) {
  const out = {};
  for (const type of [...new Set(answers.map(a => a.type))]) {
    const all = answers.filter(a => a.type === type), a = all.filter(x => x.choice !== null), ms = a.map(x => x.answeredAt - x.shownAt).sort((x, y) => x - y), n = a.length;
    out[type] = { shown: all.length, answered: n, correct: a.filter(x => x.correct).length, accuracy: n ? +(a.filter(x => x.correct).length / n).toFixed(3) : null, meanMs: n ? Math.round(ms.reduce((x, y) => x + y, 0) / n) : null, medianMs: n ? Math.round((ms[(n - 1) >> 1] + ms[n >> 1]) / 2) : null };
  }
  return out;
}
