// 基準の姿勢の図（横から見た人。いすに座り、背筋を伸ばし、スマホを目の高さ近くに立てて持つ）
export const FILE_VERSION = 'v2-0.8.0';   // 読み込んだファイルの版がそろっているかを、始めに index.html が確かめる
export const FIGURE = `<svg viewBox="0 0 284 204" role="img" aria-label="背筋を伸ばして座り、スマホを目の高さ近くまで上げて立てて持つ図" fill="none" stroke-linecap="round" stroke-linejoin="round">
<path d="M52 92V198M52 148H112M108 148V198" stroke="#56677d" stroke-width="6"/>
<path d="M78 138V80" stroke="#dfe6ee" stroke-width="24"/><path d="M80 138H132V194H146" stroke="#dfe6ee" stroke-width="17"/>
<path d="M79 72V60" stroke="#dfe6ee" stroke-width="12"/><circle cx="82" cy="40" r="21" fill="#dfe6ee"/><path d="M102 38l8 6-8 3z" fill="#dfe6ee"/><circle cx="95" cy="37" r="2.6" fill="#10151d"/>
<path d="M80 86L118 100L172 62" stroke="#9fb0c4" stroke-width="10"/>
<rect x="172" y="22" width="9" height="50" rx="3" fill="#5ad0c8"/>
<path d="M112 38H164" stroke="#5ad0c8" stroke-width="2.5" stroke-dasharray="3 7"/>
<g fill="#5ad0c8" font-size="13" font-weight="700" stroke="none"><text x="188" y="42">目の高さ</text><text x="188" y="59">近くに立てる</text></g><g fill="#dfe6ee" font-size="13" font-weight="700" stroke="none"><text x="2" y="72">背筋を</text><text x="2" y="88">伸ばす</text></g></svg>`;
// 座り方の図：左＝背もたれから離れて座面の前の方（○）、右＝寄りかかっている（×）
const chair = '<path d="M30 74V176M30 132H92M88 132V176" stroke="#56677d" stroke-width="6"/>';
export const SEAT_FIGURE = `<svg viewBox="0 0 300 206" role="img" aria-label="背もたれから背中を離して座る。寄りかからない" fill="none" stroke-linecap="round" stroke-linejoin="round">
<g>${chair}<path d="M76 122V68" stroke="#dfe6ee" stroke-width="22"/><path d="M78 122H118V172H130" stroke="#dfe6ee" stroke-width="15"/><path d="M77 62V50" stroke="#dfe6ee" stroke-width="10"/><circle cx="80" cy="32" r="18" fill="#dfe6ee"/><path d="M37 92H60M37 92l6-5M37 92l6 5M60 92l-6-5M60 92l-6 5" stroke="#5ad0c8" stroke-width="2.5"/><text x="75" y="200" text-anchor="middle" fill="#5ad0c8" font-size="15" font-weight="700">○ 背中を離す</text></g>
<g transform="translate(158 0)">${chair}<path d="M62 122L46 70" stroke="#8b97a6" stroke-width="22"/><path d="M62 122H106V172H118" stroke="#8b97a6" stroke-width="15"/><path d="M44 64L43 52" stroke="#8b97a6" stroke-width="10"/><circle cx="47" cy="34" r="18" fill="#8b97a6"/><text x="66" y="200" text-anchor="middle" fill="#ffb4a9" font-size="15" font-weight="700">× 寄りかかる</text></g></svg>`;
// 最後の質問のカードの絵：左＝ふだん、右＝表示が出たとき
const dots = (x, n, o, move) => { let s = ''; const w = 36 / n; for (let i = 0; i < n; i++) for (let j = 0; j < Math.round(n * 1.6); j++) { const cx = x + 4 + w * (i + .5), cy = 6 + w * (j + .5) + 1; if (Math.hypot((cx - x - 22) / 22, (cy - 36) / 34) < .42) continue; s += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="1.9" fill="#fff" opacity="${o}"/>`; } return s + (move ? `<path d="M${x + 22} 26V44M${x + 22} 46l-5-6M${x + 22} 46l5-6" stroke="#5ad0c8" stroke-width="3"/>` : ''); };
const band = x => `<rect x="${x + 5}" y="8" width="34" height="11" rx="3" fill="#f5f6f8"/><path d="M${x + 10} 13.5H${x + 34}" stroke="#10151d" stroke-width="2.5"/>`;
const pair = (a, b) => `<svg viewBox="0 0 104 72" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="1" width="42" height="70" rx="6" fill="#10151d" stroke="#8b97a6" stroke-width="2"/><rect x="61" y="1" width="42" height="70" rx="6" fill="#10151d" stroke="#8b97a6" stroke-width="2"/><path d="M47 36H57M57 36l-4-4M57 36l-4 4" stroke="#8b97a6" stroke-width="2"/>${a}${b}</svg>`;
export const CARD_FIGURE = { none: pair('', ''), notice: pair('', band(60)), appear: pair('', dots(60, 4, 1, true)), onset: pair(dots(0, 4, .35), dots(60, 4, 1, true)), graded: pair(dots(0, 4, .35), dots(60, 6, 1, true)) };
