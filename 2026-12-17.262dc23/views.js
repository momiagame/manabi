// 画面の HTML（元の版と同じ部品・同じ文言）。値はすべて html で逃がす。DOM には触れない。
import { html } from './html.js';
import { SKINS } from './record.js';
import { levelOf, unitExp } from './srs.js';
import { TA_COUNT, TA_KINDS, bestOf, fmtSec } from './ta.js';
import { GROUPS, UNITS } from './units.js';

const NO_SAVE = html`<p class="warn">このブラウザでは記録が保存されません。閉じると記録が消えます。</p>`;
const LOAD_WARN = html`<p class="warn">問題を読み込めませんでした。電波のあるところで開き直してください。</p>`;
const SP = '\u3000'; // タイムアタックの上の段の区切り（全角の空白）
const KEYS = ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '0', '⌫', '+', '決定'];

/* テンキー：演算子は右の1列。0 は2列分、決定はいちばん下の段いっぱい */
export function keypad() {
  const keys = KEYS.map(
    (k) => html`<button class="key ${'÷×−+'.includes(k) ? 'op' : ''} ${k === '0' ? 'wide' : ''} ${k === '決定' ? 'go' : ''}" data-key="${k}">${k}</button>`,
  );
  return html`<div class="keys">${keys}</div>`;
}

/* 式の描画 */
export function renderPart(x) {
  if (typeof x === 'string') return html`<span>${x}</span>`;
  if (x.b !== undefined) return html`<span class="box" data-b="${x.b}"></span>`;
  return html`${x.w ? renderPart(x.w) : ''}<span class="frac"><span>${renderPart(x.f[0])}</span><span>${renderPart(x.f[1])}</span></span>`;
}

function barRow(u, e, gainMap) {
  const gain = gainMap ? gainMap[u.n] || 0 : 0;
  const now = levelOf(e), before = levelOf(e - gain), up = now.L > before.L;
  // 結果画面は、伸びる前の姿（前のレベル・今回の分は幅0）で描き、画面の側で伸ばす
  const L = gainMap ? before.L : now.L, prevW = (gainMap ? before.into / before.need : now.into / now.need) * 100;
  const anim = gainMap && gain > 0
    ? html` data-anim="${JSON.stringify({ up, from: before.L, w1: up ? 100 - prevW : ((now.into - before.into) / now.need) * 100, L: now.L, w2: (now.into / now.need) * 100 })}"`
    : '';
  return html`<div class="row" data-unit="${u.n}"${anim}><span class="lb">${u.name}</span>
        <span class="lv">Lv ${L}</span>
        <span class="track"><span class="seg prev" style="width:${prevW}%"></span><span class="seg gain" style="width:0%"></span></span>
        <span class="v">${e}</span></div>`;
}

/* 単元ごとの経験値の棒グラフ。gainMap（単元の番号→今回の分）があれば結果画面の形 */
export function barChart(record, problems, gainMap) {
  const legend = gainMap
    ? html`<div class="legend"><span><i style="background:var(--bar)"></i>これまで</span><span><i style="background:var(--gain)"></i>今回</span></div>`
    : '';
  const groups = GROUPS.map((g) => {
    const rows = UNITS.filter((u) => u.group === g).map((u) => barRow(u, unitExp(record, problems, u.n), gainMap));
    return html`<div class="grp"><div class="grp-name">${g}</div>${rows}</div>`;
  });
  return html`<div class="card">${legend}${groups}</div>`;
}

function taButton(record, x) {
  const b = bestOf(record, x.k);
  const op = x.op.length > 1 ? html`<span style="font-size:16px">${x.op}</span>` : x.op;
  return html`<button class="ta-btn" data-k="${x.k}">
     <span class="op">${op}</span><span class="nm">${x.name}</span>
     <span class="best">${b == null ? '—' : fmtSec(b) + '秒'}</span></button>`;
}

/* 最初の画面。problems が null（問題データを読めなかった）ならグラフの代わりに知らせ */
export function homeView({ canSave, record, problems, skin, version, loadWarn }) {
  const skins = SKINS.map((x) => html`<button class="ghost skin-btn${x.k === skin ? ' on' : ''}" data-skin="${x.k}">${x.name}</button>`);
  return html`
  ${canSave ? '' : NO_SAVE}
  <button class="primary" id="daily">デイリートレーニング</button>${loadWarn ? LOAD_WARN : ''}
  <h2>タイムアタック</h2>
  <div class="ta-grid">${TA_KINDS.map((x) => taButton(record, x))}</div>
  <h2>単元ごとの経験値</h2>
  ${problems ? barChart(record, problems, null) : LOAD_WARN}
  <h2>見た目</h2>
  <div class="skins">${skins}</div>
  <p>created with Claude</p>
  <p class="ver">版 ${version}</p>`;
}

/* 単元の練習の問題 */
export function questionView(p, n, total, fig) {
  return html`<div class="top"><button class="ghost" id="quit">終える</button><span class="info"><span class="pid">${p.id}</span>${n} / ${total}</span></div>
    <div class="q">${p.text ? html`<div class="text">${p.text}</div>` : ''}${fig}<div class="expr">${p.expr.map(renderPart)}</div></div>
    <div class="fb" id="fb"></div>${keypad()}`;
}

function fillPart(x, ans) {
  if (typeof x === 'string') return x;
  if (x.b !== undefined) return ans[x.b];
  return (x.w ? fillPart(x.w, ans) + ' ' : '') + fillPart(x.f[0], ans) + '/' + fillPart(x.f[1], ans);
}

// 式の□に正解を入れた形。「6 . 3」とならないよう小数点の前後は詰め、「4 π cm」とならないよう π は係数に詰める
export function answerText(p) {
  return p.expr
    .map((x) => fillPart(x, p.ans))
    .join(' ')
    .replace(/ \. /g, '.')
    .replace(/ π/g, 'π');
}

// 解き方の式：手順ごとに1行。2行目から「→ 」で始め、最後の計算結果は行を分けず前の行に「 ＝ 」でつなぐ
function solSteps(sol) {
  const a = sol.slice();
  if (a.length >= 3) {
    const r = a.pop();
    a[a.length - 1] += ' ＝ ' + r;
  }
  return a.map((x, i) => html`<div>${i ? '→ ' : ''}${x}</div>`);
}

/* 正解の表示。ago は「◯日前に間違えた」の日数、gain は増えた経験値 */
export function okFeedback(p, ago, gain) {
  const msg = ago ? html`<span class="ago">${ago}日前に間違えた問題です。</span>正解` : '正解';
  const sol = p.res ? html`<div class="sol">${answerText(p)} ＝ ${p.res}</div>` : '';
  const extra = gain > 0 ? html`<span class="exp pop" id="exp">＋${gain} EXP</span>` : '';
  return html`<div class="msg ok">${msg}</div>${sol}${extra}`;
}

/* 不正解の表示 */
export function ngFeedback(p) {
  const steps = p.sol ? html`<div class="sol steps">${solSteps(p.sol)}</div>` : '';
  return html`<div class="msg ng">正解は ${answerText(p)}${p.res ? ' ＝ ' + p.res : ''}</div>${steps}`;
}

export const laterKey = () => html`次へ<span class="later">（あとでもう一度出します）</span>`;

/* 単元の練習の結果 */
export function resultView({ empty, done, gainSum, record, problems, gain }) {
  return html`<div class="center" style="margin-top:8px">${empty ? html`<p>今日の分は終わっています。</p>` : ''}
    <div class="stat"><div><b>${done}</b><span>解いた問題</span></div><div><b class="exp">＋${gainSum}</b><span>EXP</span></div></div></div>
    <h2>単元ごとの経験値</h2>${barChart(record, problems, gain)}
    <div class="btns"><button class="ghost" id="home">最初の画面へ</button><button class="primary" id="again" style="font-size:17px">もう1回</button></div>`;
}

/* タイムアタックの問題 */
export function taView(K, n, q) {
  return html`<div class="top"><button class="ghost" id="quit">やめる</button><span class="info ta">${K.name}${SP}${n} / ${TA_COUNT}${SP}<b id="clock">0.0</b>秒</span></div>
    <div class="q"><div class="expr" style="font-size:40px"><span>${q.s}</span><span>=</span><span class="box" data-b="0"></span></div></div>
    <div class="fb" id="fb"></div>${keypad()}`;
}

/* タイムアタックの結果 */
export function taResultView(K, ms, cmp) {
  return html`<div class="center"><div class="ta-name">${K.name}</div>
    <div class="big">${fmtSec(ms)}秒</div><div class="ta-cmp">${cmp}</div></div>
    <div class="btns"><button class="ghost" id="home">最初の画面へ</button><button class="primary" id="again" style="font-size:17px">もう1回</button></div>`;
}
