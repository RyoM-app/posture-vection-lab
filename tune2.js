// 調整ページ（刺激の版 S-20261216、0.14.0）。項目は依頼書 7. のとおり（パターン・向き・配置・量と各密度・ω・R・点の最大の直径・最大になる距離・中央の空き・far）
import { StimulusRenderer } from './stimulus2.js?v=0.16.0';
import { BASE_PRESET, normalize, loadStore, savePreset, deletePreset, setRole, exportJSON, importJSON, renderCfg, screenMetrics, dirFor, ROLES } from './presets2.js?v=0.16.0';
import { PAT2, measureTable } from './measure2.js?v=0.16.0';

const $ = id => document.getElementById(id);
const SEED = 1;   // 調整ページの空間の種（実験では被験者 ID から決める）
let P = normalize(BASE_PRESET), pattern = 'wheelT', dirLevel = 'fall', playing = true, t = 0, last = performance.now(), renderer = null, hist = [];

function cfgNow() { const pat = pattern === 'static' ? 'wheelT' : pattern; return renderCfg(P, { ...PAT2[pat].over, layout: P.layout, amount: P.amount }); }
const READY_SEC = 5;   // 本番の準備（新の版の V1）と同じ
const tStim = () => t - ($('showReady').checked ? READY_SEC : 0);   // 提示の始まりからの時間（準備中は負）
function rateNow() { const ts = tStim(); if (pattern === 'static' || ts < 0) return 0; return dirFor(dirLevel) * P.omega * (P.style === 'onset' ? Math.min(1, ts / P.onsetSec) : 1); }
const blankNow = () => tStim() < 0 && P.style === 'appear';   // 出現の準備は点なし
function rebuild() { renderer.configure(cfgNow()); t = 0; hist = []; showNotes(); }
function showNotes() {
  const v = P.omega * Math.PI / 180 * P.R;
  $('vNote').textContent = `ストリームの速さ v = ω × R = ${v.toFixed(2)} m/s。点の最大の直径 ${P.dmaxMm} mm ＝ ${(P.dmaxMm / 10 * P.pxPerCm).toFixed(1)} px（${P.pxPerCm} px/cm で換算）`;
  const sp = renderer.space;
  $('spaceNote').textContent = `空間：1 辺 B = ${(2 * P.far).toFixed(1)} m の立方体を周期でつなぐ。点 ${sp.count} 個、密度 ${sp.density.toFixed(3)} 個/m³${sp.spacing ? `、格子の間隔 ${sp.spacing.toFixed(3)} m` : ''}`;
}
const fields = { densHigh: ['densities', 'high'], densLow: ['densities', 'low'], omega: ['omega'], R: ['R'], dmaxMm: ['dmaxMm'], d0: ['d0'], clearing: ['clearing'], fov: ['fov'], far: ['far'], onsetSec: ['onsetSec'] };
function toForm() {
  for (const [id, path] of Object.entries(fields)) $(id).value = path.length === 2 ? P[path[0]][path[1]] : P[path[0]];
  $('layout').value = P.layout; $('amount').value = P.amount; $('style').value = P.style;
  $('pattern').value = pattern; $('dir').value = dirLevel;
}
function fromForm() {
  const q = JSON.parse(JSON.stringify(P));
  for (const [id, path] of Object.entries(fields)) { const v = Number($(id).value); if (!Number.isFinite(v)) continue; if (path.length === 2) q[path[0]][path[1]] = v; else q[path[0]] = v; }
  q.layout = $('layout').value; q.amount = $('amount').value; q.style = $('style').value;
  pattern = $('pattern').value; dirLevel = $('dir').value;
  const pat = pattern === 'static' ? 'wheelT' : pattern; Object.assign(q, PAT2[pat].over); q.dir = dirFor(dirLevel);
  P = normalize(q);
}
$('onset25').onclick = () => { $('onsetSec').value = 2.5; $('onsetSec').dispatchEvent(new Event('change')); };
$('onset5').onclick = () => { $('onsetSec').value = 5; $('onsetSec').dispatchEvent(new Event('change')); };
$('showReady').onchange = rebuild;
for (const id of [...Object.keys(fields), 'layout', 'amount', 'style', 'pattern', 'dir']) $(id).addEventListener('change', () => { try { fromForm(); rebuild(); } catch (e) { $('presetMsg').textContent = e.message; } });

// ---- 描画 ----
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (playing) { t += dt; if (blankNow()) { renderer.ctx.clearRect(0, 0, renderer.W, renderer.H); hist = []; } else { renderer.draw(dt, rateNow()); const sm = screenMetrics(renderer.stats, P); hist.push([now, sm]); } while (hist.length && hist[0][0] < now - 1000) hist.shift(); }
  { const ts = tStim(); $('clock').textContent = ts < 0 ? `準備 ${ts.toFixed(1)} 秒` : `${ts.toFixed(1)} 秒${P.style === 'onset' && ts < P.onsetSec ? '（加速中）' : ''}`; }
  if (!hist.length && blankNow()) { $('liveMetrics').textContent = '準備中（点なし）'; $('info').textContent = ''; }
  if (hist.length) {
    const m = k => { const v = hist.map(h => h[1][k]).filter(x => x !== null && Number.isFinite(x)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
    const f = (v, d = 1) => v === null ? '—' : v.toFixed(d);
    const txt = `粒の数 ${f(m('dots'), 0)} ／ 被覆率 ${f(m('coveragePct'), 2)} % ／ 平均の速さ ${f(m('meanSpeedDegS'), 2)} °/s ／ 平均の直径 ${f(m('meanDiameterPx'), 1)} px`;
    $('liveMetrics').textContent = txt; $('info').textContent = txt;
  }
  requestAnimationFrame(loop);
}
$('playBtn').onclick = () => { playing = !playing; $('playBtn').textContent = playing ? '停止' : '再生'; $('playBtn').classList.toggle('on', playing); };
$('restartBtn').onclick = rebuild;
$('fsBtn').onclick = () => { const el = document.documentElement; (document.fullscreenElement ? document.exitFullscreen() : el.requestFullscreen?.())?.catch?.(() => {}); };
$('panelBtn').onclick = () => { const on = $('panel').hidden; $('panel').hidden = !on; $('panelBtn').setAttribute('aria-pressed', String(on)); };
addEventListener('resize', () => { renderer.resize(); });

// ---- 全パターンを測る ----
$('measureAll').onclick = () => {
  $('measureNote').textContent = '計算しています…';
  setTimeout(() => {
    const mt = measureTable(P, { W: renderer.W, H: renderer.H }, SEED), f = (v, d) => v === null ? '—' : v.toFixed(d);
    const head = '<tr><th>条件</th><th>画角 °</th><th>密度</th><th>粒の数</th><th>被覆率 %</th><th>速さ °/s</th><th>直径 px</th></tr>';
    $('cmpTable').innerHTML = head + mt.rows.map(r => `<tr><td>${r.label}</td><td>${mt.fovDeg}</td><td>${f(r.density, 2)}</td><td>${f(r.dots, 0)}</td><td>${f(r.coveragePct, 2)}</td><td>${f(r.meanSpeedDegS, 2)}</td><td>${f(r.meanDiameterPx, 1)}</td></tr>`).join('');
    $('measureNote').textContent = `画面 ${mt.size.W}×${mt.size.H} px、画角（縦）${mt.fovDeg}°、R ${mt.R} m、中央の空き ${mt.clearing}、空間の種 ${SEED}、各条件 1 秒（60 フレーム、等速 ω）。計算 ${mt.computeMs} ms。実験では被験者 ID の種で同じ計算をして記録に入れます。`;
  }, 30);
};

// ---- プリセット ----
function refreshPresets() {
  const s = loadStore(), names = Object.keys(s.presets).sort();
  $('presetList').replaceChildren(...names.map(n => new Option(n, n)));
  for (const [id, role] of [['roleMain', 'main'], ['roleDemo', 'demo'], ['roleV2', 'v2']]) { $(id).replaceChildren(new Option('（指定なし）', ''), ...names.map(n => new Option(n, n))); $(id).value = s.roles[role] ?? ''; }
}
$('presetSave').onclick = () => { const name = $('presetName').value.trim(); if (!name) { $('presetMsg').textContent = '名前を入れてください。'; return; } fromForm(); savePreset(name, P); refreshPresets(); $('presetList').value = name; $('presetMsg').textContent = `「${name}」を保存しました。`; };
$('presetLoad').onclick = () => { const s = loadStore(), name = $('presetList').value; if (!s.presets[name]) return; P = normalize(s.presets[name]); pattern = P.mode === 'wheel' ? (P.hub === 'up' ? 'wheelB' : 'wheelT') : P.mode; dirLevel = P.dir > 0 ? 'fall' : 'rise'; toForm(); rebuild(); $('presetName').value = name; $('presetMsg').textContent = `「${name}」を読み込みました。`; };
$('presetDelete').onclick = () => { const name = $('presetList').value; if (!name || !confirm(`「${name}」を消しますか？`)) return; deletePreset(name); refreshPresets(); $('presetMsg').textContent = `「${name}」を消しました。`; };
for (const [id, role] of [['roleMain', 'main'], ['roleDemo', 'demo'], ['roleV2', 'v2']]) $(id).onchange = () => { setRole(role, $(id).value || null); refreshPresets(); $('presetMsg').textContent = `${ROLES[role]}を「${$(id).value || '指定なし'}」にしました。`; };
$('presetExport').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([exportJSON()], { type: 'application/json' })); a.download = `vection-presets-S-20261216-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
$('presetImport').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const n = importJSON(await f.text()); refreshPresets(); $('presetMsg').textContent = `${n} 件読み込みました。`; } catch (err) { $('presetMsg').textContent = err.message; } e.target.value = ''; };
$('resetDefault').onclick = () => { P = normalize(BASE_PRESET); pattern = 'wheelT'; dirLevel = 'fall'; toForm(); rebuild(); };

// ---- 文章（実験と同じ文章集の 2 本） ----
fetch('passages_R-20261218.json?v=0.16.0').then(r => r.json()).then(d => { $('passage').textContent = d.passages.t01; }).catch(() => {});

// 0.16.0：「本番と同じ画面で見る」。いまの値と条件を sessionStorage に置き、実験の画面（index.html?try=tune）で再生する。戻ったら値を戻す
const TUNE_DRAFT_KEY = 'posture-vection-lab.tuneDraft';
function cellNow() { const st = pattern === 'static'; return { pattern: st ? 'wheelT' : pattern, layout: P.layout, amount: P.amount, dirLevel, style: P.style, isStatic: st }; }
$('liveView').onclick = () => { fromForm(); sessionStorage.setItem(TUNE_DRAFT_KEY, JSON.stringify({ preset: P, cell: cellNow(), pattern, savedAt: Date.now() })); location.href = 'index.html?try=tune&v=0.16.0'; };
try { const d = JSON.parse(sessionStorage.getItem(TUNE_DRAFT_KEY) || 'null'); if (d?.preset) { P = normalize(d.preset); pattern = d.pattern ?? pattern; dirLevel = d.cell?.dirLevel ?? dirLevel; } } catch {}
renderer = new StimulusRenderer($('stimulus'), cfgNow(), SEED);
toForm(); refreshPresets(); showNotes(); requestAnimationFrame(loop);
window.__tune2 = { get P() { return P; }, renderer: () => renderer };
