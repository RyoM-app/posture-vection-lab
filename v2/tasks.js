// 課題の問題：ブロックと組の対応はランダム、選択肢の並びは表示のたびに入れ替え、同じ人に同じ問題を 2 回出さない
export function shuffle(a, rnd = Math.random) { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }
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
  left(set) { return (this.sets.get(set) || []).filter(q => !this.used.has(q.id)); }
  // block：0 始まり。-1 は練習。自分の組 → 終わったブロックの残り → 使わない組 → 後のブロックの組（最後のほうから）
  next(block) {
    let q = null, from = 0;
    if (block < 0) q = this.practice.find(x => !this.used.has(x.id)) || null;
    else {
      const n = this.assign.length, order = [block, ...[...Array(Math.min(block, n)).keys()], ...[...Array(n).keys()].reverse()].filter(i => i < n);
      for (const i of order) { const s = this.assign[i], l = this.left(s); if (l.length) { q = l[0]; from = s; break; } }
    }
    if (!q) return null;
    this.used.add(q.id);
    const perm = shuffle(q.choices.map((_, i) => i), this.rnd);
    return { q, set: from, borrowed: block >= 0 && from !== this.assign[block], perm };
  }
}
