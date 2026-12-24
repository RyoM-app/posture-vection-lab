// 課題の問題（第 4 版。5 組）：ブロックと組の対応はランダム。ブロックの中の順番と選択肢の並びもランダム。ほかの組からは借りない（平行形式を崩さないため）
export const FILE_VERSION = 'v2-0.8.0';   // 読み込んだファイルの版がそろっているかを、始めに index.html が確かめる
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
// 組の 14 問を解き終えたあとに出す問題。第 3 版と同じ型・同じ数の範囲で、その場で作る（generated: true）。本番の 14 問とは分けて集計する
// avoid：もう出した問題の文（第 3 版の問題も含む）。同じ問題は出さない
const yen = n => `${n.toLocaleString('en-US')}円`, range = (a, b, d) => Array.from({ length: Math.floor((b - a) / d) + 1 }, (_, i) => a + i * d);
const KINDS = {   // [種類, 文, 問い, 正解, 間違いの間隔, 表示]。null は作り直し（答えがきりのよい値にならない）
  割引: p => { const a = p(range(1000, 5000, 500)), r = p([10, 20, 25, 30, 50]), v = a * (100 - r) / 100; return v % 50 ? null : ['計算', `定価 ${yen(a)} の品物を ${r}% 引きで買った。`, '支払った金額はいくらか。', v, 100, yen]; },
  割合: p => { const a = p(range(100, 400, 50)), r = p([10, 20, 30, 40, 50]); return ['計算', `ある学年の ${a} 人のうち ${r}% が自転車で通学している。`, '自転車で通学しているのは何人か。', a * r / 100, 5, x => `${x}人`]; },
  損益: p => { const a = p(range(600, 1500, 100)), r = p([20, 25, 30, 50]), v = a * (100 + r) / 100; return v % 10 ? null : ['計算', `原価 ${yen(a)} の品物に、原価の ${r}% の利益を見込んで定価をつけた。`, '定価はいくらか。', v, 50, yen]; },
  速さ: p => { const a = p(range(6, 15, 1)), m = p([20, 30]); return ['計算', `${a} km の道のりを ${m} 分で走った。`, '平均の速さはどれか。', a * 60 / m, 3, x => `時速 ${x} km`]; },
  精算: p => { const n = p([3, 4]), one = p(range(800, 2000, 100).filter(x => n * x >= 3000 && n * x <= 6000)), pre = p(range(100, one - 100, 100)); return ['計算', `${n} 人で ${yen(n * one)} の食事をし、同じ額ずつ払うことにした。A は先に ${yen(pre)} だけ出している。`, 'A はあといくら払えばよいか。', one - pre, 100, yen]; },
  階差: p => { const v = [p(range(1, 9, 1))]; for (let i = 0, d = p([1, 2, 3, 4]); i < 5; i++) v.push(v[i] + d + i); return ['数列', `${v.slice(0, 5).join('、')}、（　）`, '（　）に入る数はどれか。', v[5], 1, String]; },
  等比: p => { const r = p([2, 3]), n = 4, a = p(range(1, Math.floor(200 / r ** n), 1)), v = range(0, n, 1).map(i => a * r ** i); return ['数列', `${v.slice(0, n).join('、')}、（　）`, '（　）に入る数はどれか。', v[n], Math.max(1, Math.round(v[n] / (r === 2 ? 4 : 6))), String]; },
};
export class Generator {
  constructor(avoid = [], rnd = Math.random) { this.avoid = new Set(avoid); this.rnd = rnd; this.deck = []; this.n = 0; }
  next(block) {
    if (!this.deck.length) this.deck = shuffle(Object.keys(KINDS), this.rnd);   // 7 つの型を 1 回ずつ、順番を入れ替えて出す
    const kind = this.deck.pop(), pick = a => a[Math.floor(this.rnd() * a.length)]; let g = null;
    for (let i = 0; i < 300; i++) { const x = KINDS[kind](pick); if (!x) continue; g = x; if (!this.avoid.has(x[1])) break; }
    const [type, text, q, ans, step, fmt] = g; this.avoid.add(text);
    const low = pick([0, 1, 2, 3].filter(k => ans - k * step > 0)), choices = [0, 1, 2, 3].map(i => fmt(ans + (i - low) * step));   // 正解の前後の近い値。正解が何番目に大きいかもランダム
    return { id: `G-${block + 1}-${++this.n}`, type, kind, generated: true, text, q, choices, answer: low };
  }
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
