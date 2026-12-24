// 記録を端末の中（IndexedDB）に一時保存する。送信か保存が終わったら消す。使えない端末でも、実験は止めない（すべて時間切れつき）
export const FILE_VERSION = 'v2-0.8.1';   // 読み込んだファイルの版がそろっているかを、始めに index.html が確かめる
const NAME = 'posture-vection-lab-v2', limit = (p, ms) => Promise.race([p, new Promise((_, ng) => setTimeout(() => ng(Error('端末の一時保存が返ってきません')), ms))]);
let db = null, queue = Promise.resolve();
const open = () => db ??= new Promise((ok, ng) => { const q = indexedDB.open(NAME, 1); q.onupgradeneeded = () => q.result.createObjectStore('runs', { keyPath: 'id' }); q.onsuccess = () => ok(q.result); q.onerror = () => ng(q.error); }).catch(e => { db = null; throw e; });
const run = (mode, fn) => { const p = queue.then(async () => { const d = await limit(open(), 5000); return limit(new Promise((ok, ng) => { const t = d.transaction('runs', mode), q = fn(t.objectStore('runs')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => ng(t.error); }), 10000); }); queue = p.catch(() => {}); return p; };
// item：{ id, pid, name, text, finished, startedAt, blocks, updatedAt }
export const put = item => run('readwrite', s => s.put(item));
export const remove = id => run('readwrite', s => s.delete(id));
export const list = async pid => (await run('readonly', s => s.getAll())).filter(x => x.pid === pid).sort((a, b) => a.startedAt - b.startedAt);
