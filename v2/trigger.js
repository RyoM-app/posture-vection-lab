// 姿勢の判定（出す・止める）。画面やカメラに依存しない。時刻は ms。
// update(t, v)：v は判定に使う角度（相対なら h − h0、絶対なら h）。顔を見失っているときは null（直前の状態を保つ。続いた時間は足さず、消しもしない）
//   idle → on：v が onDeg 以上（strict なら超）の時間が holdSec 続き、休みが終わっている
//   on → idle：v が offDeg 以下（strict なら未満。reason recovered、次まで gapSec）／maxSec たった（reason max、次まで restSec。見失っていても止める）
//   休みの間も「続いた時間」は数えるので、休みが終わってもまだ悪ければすぐ出す
export const FILE_VERSION = 'v2-0.7.0';   // 読み込んだファイルの版がそろっているかを、始めに index.html が確かめる
export class Trigger {
  constructor(c) { this.c = c; this.reset(); }
  reset() { this.on = false; this.overMs = 0; this.since = null; this.until = -Infinity; this.last = null; this.over = false; this.count = 0; }
  update(t, v) {
    const c = this.c, dt = this.last === null ? 0 : Math.max(0, Math.min(500, t - this.last)); this.last = t;
    const seen = typeof v === 'number' && Number.isFinite(v);
    if (seen) { const was = this.over; this.over = c.strict ? v > c.onDeg : v >= c.onDeg; this.overMs = this.over ? (was ? this.overMs + dt : 0) : 0; }
    if (this.on) {
      if (seen && (c.strict ? v < c.offDeg : v <= c.offDeg)) return this.stop(t, 'recovered', c.gapSec);
      if (t - this.since >= c.maxSec * 1000) return this.stop(t, 'max', c.restSec);
      return null;
    }
    if (seen && this.over && this.overMs >= c.holdSec * 1000 && t >= this.until) { this.on = true; this.since = t; this.count++; return { type: 'on', overMs: this.overMs }; }
    return null;
  }
  stop(t, reason, rest) { const durationMs = t - this.since; this.on = false; this.until = t + rest * 1000; if (reason === 'recovered') this.overMs = 0; return { type: 'off', reason, durationMs }; }
}
export const relTrigger = c => new Trigger({ onDeg: c.relOnDeg, offDeg: c.relOffDeg, strict: true, holdSec: c.holdSec, maxSec: c.maxSec, restSec: c.restSec, gapSec: c.gapSec });
export const absTrigger = c => new Trigger({ onDeg: c.absOnDeg, offDeg: c.absOffDeg, strict: true, holdSec: c.holdSec, maxSec: c.maxSec, restSec: c.restSec, gapSec: c.gapSec });
