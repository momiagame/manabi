// 画面の HTML（元の版と同じ部品・同じ文言）。値はすべて html で逃がす。DOM には触れない。
import { dayText, summaryOf } from './backup.js';
import { html } from './html.js';
import { SKINS, SPEEDS } from './record.js';
import { levelOf, squareOf, unitExp } from './srs.js';
import { TA_COUNT, TA_KINDS, bestOf, fmtSec } from './ta.js';
import { ME, talkExp } from './tsukkomi.js';
import { GROUPS, GROUPS8, UNITS, UNITS8 } from './units.js';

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

// 棒の今と伸び方。結果画面は、伸びる前の姿（前のレベル・今回の分は幅0）で描き、画面の側（bars.js）が data-anim のとおりに伸ばす
function growth(e, gain) {
  const now = levelOf(e), before = levelOf(e - gain), up = now.L > before.L;
  const prevW = (before.into / before.need) * 100;
  const anim = gain > 0
    ? html` data-anim="${JSON.stringify({ up, from: before.L, w1: up ? 100 - prevW : ((now.into - before.into) / now.need) * 100, L: now.L, w2: (now.into / now.need) * 100 })}"`
    : '';
  return { now, before, up, prevW, anim };
}

// 単元の行。gain（今回の分）があれば結果の画面の形で、数字は経験値の代わりに今回の分
function barRow(u, e, gain) {
  const { before, prevW, anim } = growth(e, gain);
  return html`<div class="row" data-unit="${u.n}"${anim}><span class="lb">${u.name}</span>
        <span class="lv">Lv ${before.L}</span>
        <span class="track"><span class="seg prev" style="width:${prevW}%"></span><span class="seg gain" style="width:0%"></span></span>
        <span class="v">${gain > 0 ? '＋' + gain : e}</span></div>`;
}

/* ここから3つの部品は数学と国語で同じ。groups と units は、その教科の分野の並びと単元 */
const unitsOf = (units, g) => units.filter((u) => u.group === g);

/* 単元ごとの経験値の棒グラフ */
function barChart({ record, problems, groups, units }) {
  const list = groups.map((g) => {
    const rows = unitsOf(units, g).map((u) => barRow(u, unitExp(record, problems, u.n), 0));
    return html`<div class="grp"><div class="grp-name">${g}</div>${rows}</div>`;
  });
  return html`<div class="card">${list}</div>`;
}

/* 結果の画面の、今回のびた単元だけの棒グラフ。gain は単元の番号→今回の分 */
function grownChart({ record, problems, gain, groups, units }) {
  const rows = groups.flatMap((g) => unitsOf(units, g)).filter((u) => gain[u.n]).map((u) => barRow(u, unitExp(record, problems, u.n), gain[u.n]));
  if (!rows.length) return html`<div class="card">今回のびた単元はありません。</div>`;
  return html`<div class="card"><div class="legend"><span><i style="background:var(--bar)"></i>これまで</span><span><i style="background:var(--gain)"></i>今回</span></div>${rows}</div>`;
}

/* 進み具合の表（ADR-0010）。印とその動きは app.css。「↑」の矢印も CSS で描くので、字は「Lv」だけ */
const MARKS = {
  '': { sign: '', say: '' },
  up: { sign: html`<i class="pm-lv"></i>`, say: '、今回のびた' },
  lv: { sign: html`<i class="pm-lv">Lv</i>`, say: '、今回レベルが上がった' },
};
const BANDS = ['まだ', 'Lv 1〜3', 'Lv 4〜9', 'Lv 10〜19', 'Lv 20'];

function square(u, exp, gain) {
  const { level, band, mark, from, fromBand } = squareOf(exp, gain);
  // fresh：初めて経験値が入った。data-from：数字が前のレベルから替わる。lvup：印が「↑」から「Lv↑」に変わる
  const changes = from > 0 && mark === 'lv';
  const cls = `pm-c b${band}${gain && !from ? ' fresh' : ''}${mark === 'lv' ? ' lvup' : ''}${changes ? ` f${fromBand}` : ''}`;
  const label = `${u.name} ${level ? `Lv ${level}` : 'まだ'}${MARKS[mark].say}`;
  return html`<span class="${cls}" data-unit="${u.n}" role="img" aria-label="${label}"${changes ? html` data-from="${from}"` : ''}>${level ? html`<b>${level}</b>` : ''}${MARKS[mark].sign}</span>`;
}

// gain は、数学の画面では null、結果の画面では単元の番号→今回の分
function progressMap({ record, problems, gain, groups, units }) {
  const rows = groups.map((g) => {
    const squares = unitsOf(units, g).map((u) => square(u, unitExp(record, problems, u.n), gain?.[u.n] ?? 0));
    return html`<div class="pm-r" role="group" aria-label="${g}"><span class="pm-g" aria-hidden="true">${g}</span>${squares}</div>`;
  });
  const colors = BANDS.map((name, i) => html`<span><span class="pm-c b${i}"></span>${name}</span>`);
  const marks = gain ? html`<span class="pm-br"></span><span>${MARKS.up.sign}今回のびた</span><span>${MARKS.lv.sign}レベルが上がった</span>` : '';
  return html`<h2>全体の進み具合</h2><div class="card pm-card">${rows}<div class="pm-key">${colors}${marks}</div></div>`;
}

function taButton(record, x) {
  const b = bestOf(record, x.k);
  const op = x.op.length > 1 ? html`<span style="font-size:16px">${x.op}</span>` : x.op;
  return html`<button class="ta-btn" data-k="${x.k}">
     <span class="op">${op}</span><span class="nm">${x.name}</span>
     <span class="best">${b == null ? '—' : fmtSec(b) + '秒'}</span></button>`;
}

/* 最初の画面。out：書き出した日、ask：書き出しを促すか、note：したことの知らせ */
export function homeView({ canSave, skin, version, out, ask, note }) {
  const skins = SKINS.map((x) => html`<button class="ghost skin-btn${x.k === skin ? ' on' : ''}" data-skin="${x.k}">${x.name}</button>`);
  return html`
  ${canSave ? '' : NO_SAVE}
  ${ask ? html`<div class="warn ask"><span>1週間、記録を書き出していません。</span><button class="ghost" id="export-now">書き出す</button></div>` : ''}
  ${note ? html`<p class="warn done" role="status">${note}</p>` : ''}
  <button class="primary subj" id="math">数学</button>
  <button class="primary subj" id="japanese">国語</button>
  <h2>見た目</h2>
  <div class="skins">${skins}</div>
  <div class="rec"><div><h2>記録</h2><p class="rec-state">${out ? html`最後の書き出し：<span>${dayText(out, false)}</span>` : 'まだ書き出していません'}</p></div>
    <button class="ghost" id="export">書き出す</button><button class="ghost" id="restore">読み戻す</button></div>
  <p class="sign">created with Claude</p>
  <p class="ver">ver. ${version}</p>`;
}

/* 読み戻しを確かめる画面。file と now は { practiced, math, talk, units8 } */
const COMPARED = ['練習した日', '数学の経験値の合計', 'ツッコミトレーニングのレベル', '国語の経験値の合計'];
function comparedValues(data, problems) {
  const { math, talk, units8 } = summaryOf(data, problems);
  return [dayText(data.practiced, false), math, talk, units8];
}
export function confirmView({ file, now, problems }) {
  const a = comparedValues(file, problems), b = comparedValues(now, problems);
  const rows = COMPARED.map((name, i) => html`<tr><th scope="row">${name}</th><td>${a[i]}</td><td>${b[i]}</td></tr>`);
  return html`
  <div class="top"><h1>記録を読み戻す</h1></div>
  <p class="note">今の記録を、ファイルの記録に置き換えます。今の記録は消えます。</p>
  <div class="card"><table class="cmp"><tr><td></td><th scope="col">ファイルの記録</th><th scope="col">今の記録</th></tr>${rows}</table></div>
  <button class="primary" id="replace" style="margin-top:12px">置き換える</button>
  <button class="ghost" id="cancel">やめる</button>`;
}

/* 数学の画面。problems が null（問題データを読めなかった）ならグラフの代わりに知らせ */
export function mathView({ canSave, record, problems, loadWarn }) {
  const state = { record, problems, gain: null, groups: GROUPS, units: UNITS };
  return html`
  <div class="top"><h1>数学</h1><button class="ghost" id="back">戻る</button></div>
  ${canSave ? '' : NO_SAVE}
  <button class="primary" id="daily">デイリートレーニング</button>${loadWarn ? LOAD_WARN : ''}
  <h2>タイムアタック</h2>
  <div class="ta-grid">${TA_KINDS.map((x) => taButton(record, x))}</div>
  ${problems ? progressMap(state) : ''}
  <h2>単元ごとの経験値</h2>
  ${problems ? barChart(state) : LOAD_WARN}`;
}

/* 単元の練習の問題 */
export function questionView(p, n, total, fig) {
  return html`<div class="top"><button class="ghost" id="quit">終わる</button><span class="info"><span class="pid">${p.id}</span>${n} / ${total}</span></div>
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

/* 単元の練習の結果（数学と国語のデイリートレーニング）。state は上の3つの部品が受けるもの */
export function resultView({ empty, done, gainSum, ...state }) {
  return html`<div class="center" style="margin-top:8px">${empty ? html`<p>今日の分は終わっています。</p>` : ''}
    <div class="stat"><div><b>${done}</b><span>解いた問題</span></div><div><b class="exp">＋${gainSum}</b><span>EXP</span></div></div></div>
    ${progressMap(state)}<h2>今回のびた単元</h2>${grownChart(state)}
    <div class="btns"><button class="ghost" id="home">戻る</button><button class="primary" id="again" style="font-size:17px">もう1回</button></div>`;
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
    <div class="btns"><button class="ghost" id="home">戻る</button><button class="primary" id="again" style="font-size:17px">もう1回</button></div>`;
}

/* ===== 国語とツッコミトレーニング ===== */
const RANK = html`<span class="tk-rank">ブロンズ</span>`;

// levelOf が返すものを受ける（満タンなのは最大レベルのときだけ）
export const leftText = ({ into, need }) => (into === need ? '最大レベル' : `次のレベルまで あと ${need - into}`);

function levelBar({ L, into, need }) {
  return html`<span class="tk-lv"><span class="tk-lv-head">${RANK}<b class="tk-num">Lv ${L}</b></span>
    <span class="tk-track"><span class="seg prev" style="width:${(into / need) * 100}%"></span></span></span>`;
}

// 見出しの段と、保存できないときの知らせ
function talkTop(title, canSave) {
  return html`<div class="top"><h1>${title}</h1><button class="ghost" id="back">戻る</button></div>
  ${canSave ? '' : NO_SAVE}`;
}
// 問題データの知らせ。problems は、読み終わる前は undefined、読めなければ null
function loadNote(problems) {
  if (problems === undefined) return html`<p>問題を読み込んでいます。</p>`;
  return problems ? '' : LOAD_WARN;
}

/* 国語の画面。talk と daily は、ツッコミトレーニングとデイリートレーニングの { record, problems } */
export function japaneseView({ canSave, talk, daily }) {
  const units = daily.problems ? barChart({ ...daily, groups: GROUPS8, units: UNITS8 }) : LOAD_WARN;
  return html`<div class="tk tk-japanese">${talkTop('国語', canSave)}
  <button class="tk-pick" id="daily"><b class="tk-name">デイリートレーニング</b><span class="tk-sub">根拠を確かめ、筋の通った意見を言う</span>
    <span class="primary">はじめる</span></button>${loadNote(daily.problems)}
  <button class="tk-pick" id="tsukkomi"><b class="tk-name">ツッコミトレーニング</b><span class="tk-sub">相手の話の穴を見つける</span>
    ${talk.problems ? levelBar(levelOf(talkExp(talk.record, talk.problems))) : ''}</button>${loadNote(talk.problems)}
  ${daily.problems === undefined ? '' : html`<h2>単元ごとの経験値</h2>${units}`}</div>`;
}

/* ツッコミトレーニングの画面 */
export function talkHomeView({ canSave, record, problems, speed }) {
  const now = problems && levelOf(talkExp(record, problems));
  const later = ['ゴールド', 'マスター'].map(
    (name) => html`<button class="tk-pick" disabled><b class="tk-name">${name}</b><span class="tk-sub">準備中</span></button>`,
  );
  const speeds = SPEEDS.map(
    (x) => html`<label><input type="radio" name="speed" value="${x.k}"${x.k === speed ? ' checked' : ''}><span>${x.name}</span></label>`,
  );
  return html`<div class="tk">${talkTop('ツッコミトレーニング', canSave)}${loadNote(problems)}
  <button class="tk-pick" id="bronze">${now ? html`${levelBar(now)}<span class="tk-sub">${leftText(now)}</span>` : RANK}
    <span class="primary">はじめる</span></button>
  ${later}
  <fieldset class="tk-speed"><legend>会話の速さ</legend>${speeds}</fieldset></div>`;
}

// 回答中のいちばん上の段
const liveTop = (n, total) => html`<div class="top tk-bar"><button class="ghost" id="quit">終わる</button><span class="info">${n} / ${total}</span>${RANK}</div>`;

/* ツッコミトレーニングの回答中。始めは吹き出しも選択肢も無く、talk.js が足していく */
export function talkView(n, total) {
  return html`<div class="tk tk-live">
    ${liveTop(n, total)}
    <div class="tk-talk" role="log"></div></div>`;
}

export function sayView({ who, text }) {
  return who === ME
    ? html`<div class="tk-say me"><span class="tk-sr">自分</span><p>${text}</p></div>`
    : html`<div class="tk-say"><span class="tk-who">${who}</span><p>${text}</p></div>`;
}

export function optionsView(p) {
  return html`<div class="tk-opts">${p.options.map((o, i) => html`<button class="tk-opt"><b>${'ABCDE'[i]}</b><span>${o.text}</span></button>`)}</div>`;
}

// 正解のツッコミと、それへの相手の言い返し
function rightSays(p) {
  const { text, reply } = p.options[p.answer];
  return [{ who: ME, text }, { who: p.talk.at(-1).who, text: reply }].map(sayView);
}

/* 答えの欄 */
export function answerView({ p, correct }) {
  const verdict = correct
    ? html`<h2 class="tk-verdict ok"><span class="tk-mark" aria-hidden="true">○</span>正解</h2>`
    : html`<h2 class="tk-verdict"><span class="tk-mark" aria-hidden="true">×</span>不正解</h2>
      <div class="tk-right"><span class="tk-sub">正解のツッコミ</span>${rightSays(p)}</div>`;
  return html`<section class="card tk-ans">${verdict}
    <p class="tk-type">${p.type}</p><p class="tk-note">${p.note}</p><p class="tk-memo">備考：${p.name}</p></section>`;
}

// later：間違えて、あとで出し直すとき（国語のデイリートレーニング）
export const nextButton = (last, later) => html`<button class="primary" id="next">${last ? '結果を見る' : '次へ'}${later ? html`<span class="later">この問題は、あとでもう一度出します</span>` : ''}</button>`;

// 結果の一覧の1問。押すと開く
function doneItem({ p, correct }) {
  const mark = correct
    ? html`<span class="tk-mark" role="img" aria-label="正解">○</span>`
    : html`<span class="tk-mark" role="img" aria-label="不正解">×</span>`;
  return html`<li class="${correct ? 'ok' : 'ng'}"><details><summary>${mark}<span class="tk-line"><b>${p.type}</b><span class="tk-sub">${p.title}</span><span class="tk-memo">備考：${p.name}</span></span><span class="tk-arw"></span></summary>
    <div class="tk-back">${p.talk.map(sayView)}${rightSays(p)}<p class="tk-note">${p.note}</p></div></details></li>`;
}

/* ツッコミトレーニングの結果。empty：出せる問題が無かった。done は答えた順、exp は今回の分（gain）を足したあとの経験値 */
export function talkResultView({ empty, done, exp, gain }) {
  const { now, before, up, prevW, anim } = growth(exp, gain);
  const score = html`<b>${done.filter((x) => x.correct).length}</b> / ${done.length}問 正解`;
  return html`<div class="tk"><p class="tk-sum">${RANK}${empty ? '今日の分は終わっています。' : score}</p>
  <div class="btns"><button class="ghost" id="home">戻る</button><button class="primary" id="again">もう1回</button></div>
  <section class="card tk-grow"${anim}>
    <div class="tk-lv-head"><b class="tk-num">Lv ${before.L}</b>${up ? html`<span class="tk-tag" hidden>レベルアップ！</span>` : ''}<b class="tk-plus">＋${gain} EXP</b></div>
    <div class="tk-track"><span class="seg prev" style="width:${prevW}%"></span><span class="seg gain" style="width:0%"></span></div>
    <span class="tk-sub">${leftText(up ? before : now)}</span></section>
  ${empty ? '' : html`<ul class="card tk-list">${done.map(doneItem)}</ul>`}</div>`;
}

/* ===== 国語のデイリートレーニング ===== */
// 「文章1 」「文章2 」で始まる段落は、その頭を小見出しにする
function paragraph(text) {
  const [, head, rest] = /^(文章[12]) (.*)$/s.exec(text) ?? [];
  return head ? html`<p><b>${head}</b>${rest}</p>` : html`<p>${text}</p>`;
}

/* 問題。選択肢（optionsView）と、答えたあとの理由（whysView）は、daily8.js が .tk-res のあとに足す */
export function quizView(p, n, total) {
  return html`<div class="tk tk-quiz">
    ${liveTop(n, total)}
    <p class="tk-meta"><span class="tk-unit">${UNITS8[p.unit - 1].name}</span><span class="tk-no">${p.no}</span></p>
    <div class="tk-read">${p.passage.map(paragraph)}</div>
    <p class="tk-ask">${p.question}</p>
    <div class="tk-res" role="status"></div></div>`;
}

export function verdictView(correct) {
  return html`<p class="tk-verdict${correct ? ' ok' : ''}"><span class="tk-mark" aria-hidden="true">${correct ? '○' : '×'}</span>${correct ? '正解' : '不正解'}</p>`;
}

// 選択肢1つの、正解か・選んだものかの字
function whyLabel(ok, mine) {
  if (ok) return mine ? '正解（選んだ答え）' : '正解';
  return mine ? '選んだ答え' : '';
}

/* 答えたあとの4つの理由。chosen は選んだ番号 */
export function whysView(p, chosen) {
  const items = p.options.map((o, i) => {
    const ok = i === p.answer, mine = i === chosen;
    const label = whyLabel(ok, mine);
    return html`<li class="${ok ? 'ok' : ''}${mine ? ' mine' : ''}">${label ? html`<em>${label}</em>` : ''}<strong><b>${'ABCD'[i]}</b><span>${o.text}</span></strong><div class="tk-why">${o.why}</div></li>`;
  });
  return html`<ul class="tk-whys">${items}</ul>`;
}
