// 入口。画面の切り替えと操作のつなぎ（元の版と同じ動き）。計算は各モジュール、画面の HTML は views.js。
import { ymd } from './dates.js';
import { figure } from './figures.js';
import { render } from './html.js';
import { loadProblems } from './problems.js';
import { KEY, SKIN_KEY, parseRecord, parseSkin, serializeRecord } from './record.js';
import { buildSession, judgeFirst } from './srs.js';
import { TA_COUNT, TA_KINDS, addTAResult, compareText, fmtSec, makeTA } from './ta.js';
import {
  homeView, laterKey, ngFeedback, okFeedback, questionView, resultView, taResultView, taView,
} from './views.js';

const $app = document.getElementById('app');
// 版の印は、動いているこのモジュールの URL のフォルダ名
const VERSION = new URL('.', import.meta.url).pathname.split('/').filter(Boolean).pop() ?? '';
const today = () => ymd(new Date());

/* ===== 保存（localStorage。使えないときはその場の変数だけ） ===== */
function testSave() {
  try {
    localStorage.setItem(KEY + '.t', '1');
    localStorage.removeItem(KEY + '.t');
    return true;
  } catch {
    return false;
  }
}
function readItem(k) {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
function writeItem(k, v) {
  try {
    localStorage.setItem(k, v);
  } catch {
    // 保存できないブラウザでは、その場の記録だけで動く
  }
}
const canSave = testSave();
// 読めない記録は取っておかない（空の記録で始め、次に保存するときに上書きする）
const record = parseRecord(readItem(KEY));
const save = () => writeItem(KEY, serializeRecord(record));

/* ===== 見た目（スキン） ===== */
let skin = parseSkin(readItem(SKIN_KEY));
function applySkin() {
  document.documentElement.classList.toggle('skin-dot', skin === 'dot');
}
function setSkin(k) {
  skin = parseSkin(k);
  applySkin();
  writeItem(SKIN_KEY, skin);
  for (const b of document.querySelectorAll('.skin-btn')) b.classList.toggle('on', b.dataset.skin === skin);
}
/* ドットの模様（土・石・草・金）：16×16の点を描いて CSS 変数に入れる */
function tile(cols, seed) {
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const x = c.getContext('2d');
  let s = seed;
  for (let i = 0; i < 16; i++) {
    for (let j = 0; j < 16; j++) {
      s = (s * 9301 + 49297) % 233280;
      x.fillStyle = cols[Math.floor((s / 233280) * cols.length)];
      x.fillRect(i, j, 1, 1);
    }
  }
  return 'url(' + c.toDataURL() + ')';
}
const TEXTURES = [
  ['--tex-dirt', ['#79553a', '#6b4a31', '#86603f', '#5e4029', '#79553a', '#8f6a48', '#6b4a31'], 7],
  ['--tex-stone', ['#3d3d3d', '#474747', '#353535', '#505050', '#3d3d3d'], 11],
  ['--tex-grass', ['#5d9b3a', '#4f8a30', '#6aab42', '#58943a', '#467d2b', '#5d9b3a'], 3],
  ['--tex-gold', ['#f2c94c', '#e6b83a', '#ffd86b', '#d9a72e', '#f2c94c'], 5],
];
for (const [name, cols, seed] of TEXTURES) document.documentElement.style.setProperty(name, tile(cols, seed));
applySkin();

/* ===== 画面の部品 ===== */
// play：出題画面（単元の練習・タイムアタック）のときだけ html に .play を付ける
function h(view, play) {
  document.documentElement.classList.toggle('play', !!play);
  render($app, view);
  window.scrollTo(0, 0);
}
const byId = (id) => document.getElementById(id);

/* 結果画面：今回の分を0から伸ばす。レベルが上がった単元は、上がった段ごとに満タン→次のレベルで空から伸ばす */
function setWidth(el, w, ms) {
  el.style.transition = ms ? `width ${ms}ms ease` : 'none';
  el.style.width = w + '%';
}
function barStep(r, L, w, D) {
  const gain = r.querySelector('.seg.gain'), lv = r.querySelector('.lv');
  if (L) {
    setWidth(r.querySelector('.seg.prev'), 0, 0);
    setWidth(gain, 0, 0);
    void gain.offsetWidth;
    lv.textContent = `Lv ${L} ↑`;
    lv.classList.add('up');
  }
  setWidth(gain, w, D);
}
function animateBars() {
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const D = reduce ? 0 : 700, GAP = reduce ? 0 : 250;
  for (const r of document.querySelectorAll('.row[data-anim]')) {
    const a = JSON.parse(r.dataset.anim);
    let t = reduce ? 0 : 300;
    setTimeout(barStep.bind(null, r, 0, a.w1, D), t);
    if (!a.up) continue;
    for (let L = a.from + 1; L <= a.L; L++) {
      t += D + GAP;
      setTimeout(barStep.bind(null, r, L, L === a.L ? a.w2 : 100, D), t);
    }
  }
}

/* 最初の画面。warn：問題データを読めなかったのに練習を押されたとき、ボタンの下に知らせを出す */
function home(warn) {
  h(homeView({ canSave, record, problems, skin, version: VERSION, loadWarn: warn === true }));
  byId('daily').onclick = go.bind(null, startDaily);
  for (const b of document.querySelectorAll('.ta-btn')) b.onclick = startTA.bind(null, b.dataset.k);
  for (const b of document.querySelectorAll('.skin-btn')) b.onclick = setSkin.bind(null, b.dataset.skin);
}

/* 図の大きさを中身に合わせる */
function fitFigure() {
  const svg = document.querySelector('svg.fig');
  if (!svg || !svg.getBBox) return;
  const b = svg.getBBox();
  if (!b.width || !b.height) return;
  svg.setAttribute('viewBox', `${b.x - 6} ${b.y - 6} ${b.width + 12} ${b.height + 12}`);
  // 広い画面で字が大きくなりすぎないよう、拡大は1.25倍まで（字は最大25px）
  svg.style.maxWidth = (b.width + 12) * 1.25 + 'px';
  svg.style.maxHeight = (b.height + 12) * 1.25 + 'px';
}

/* 入力の共通処理：boxes を埋めて決定で onSubmit(値の配列) */
function paint(st) {
  st.boxes.forEach((b, i) => {
    b.textContent = st.vals[i];
    b.classList.toggle('focus', i === st.cur);
  });
}
function pickBox(st, i) {
  st.cur = i;
  paint(st);
}
function pressKey(st, onSubmit, k) {
  if (st.api.locked) return;
  const key = k.dataset.key;
  for (const b of st.boxes) b.classList.remove('ng');
  if (key === '⌫') {
    st.vals[st.cur] = st.vals[st.cur].slice(0, -1);
  } else if (key === '決定') {
    const empty = st.vals.indexOf('');
    if (empty >= 0) st.cur = empty;
    else onSubmit(st.vals.slice(), st.api);
  } else if (st.vals[st.cur].length < 6) {
    st.vals[st.cur] += key;
  }
  paint(st);
}
function clearInput(st) {
  st.vals.fill('');
  st.cur = st.start;
  paint(st);
}
function markBoxes(st, cls) {
  for (const b of st.boxes) {
    b.classList.remove('ok', 'ng');
    void b.offsetWidth;
    b.classList.add(cls);
  }
}
function bindInput(onSubmit) {
  const boxes = [...document.querySelectorAll('.q .box')].sort((a, b) => a.dataset.b - b.dataset.b);
  // 分数の□があるときは、最初（と間違えて消したあと）は分母に当てる
  const start = Math.max(0, boxes.findIndex((b) => b.matches('.frac>span:last-child .box')));
  const st = { boxes, vals: boxes.map(() => ''), start, cur: start };
  st.api = { clear: clearInput.bind(null, st), mark: markBoxes.bind(null, st), locked: false };
  boxes.forEach((b, i) => {
    b.onclick = pickBox.bind(null, st, i);
  });
  for (const k of document.querySelectorAll('.key')) k.onclick = pressKey.bind(null, st, onSubmit, k);
  paint(st);
  // それでも入りきらない画面では、最初の□が見えるところまで問題の欄をスクロールする
  if (boxes[st.cur]) boxes[st.cur].scrollIntoView({ block: 'nearest' });
  return st.api;
}
const norm = (s) => s.replace(/[−ー‐-]/g, '−').replace(/＋/g, '+');

/* ===== 単元の練習 ===== */
let problems = null;
let ds = null, dsTimer = null;
function go(fn) {
  clearTimeout(dsTimer);
  dsTimer = null;
  fn();
}
function startDaily() {
  if (!problems) {
    home(true);
    return;
  }
  const list = buildSession(record, problems, today(), Math.random);
  ds = { queue: list.map((p) => ({ p, first: true })), done: 0, total: list.length, gain: Object.create(null), gainSum: 0 };
  if (!list.length) {
    resultDaily(true);
    return;
  }
  nextDaily();
}
function answeredOk(item) {
  const p = item.p;
  let ago = null, g = 0;
  if (item.first) {
    const r = judgeFirst(record, p, true, today());
    save();
    g = r.gain;
    ago = r.daysAgo;
    if (g > 0) {
      ds.gain[p.unit] = (ds.gain[p.unit] || 0) + g;
      ds.gainSum += g;
    }
    ds.done++;
  }
  render(byId('fb'), okFeedback(p, ago, g));
  ds.queue.shift();
  dsTimer = setTimeout(nextDaily, ago ? 2000 : g > 0 ? 1300 : 800);
}
function laterPressed(t0) {
  if (Date.now() - t0 < 600) return;
  go(nextDaily);
}
function answeredNg(item) {
  const p = item.p;
  if (item.first) {
    judgeFirst(record, p, false, today());
    save();
    ds.done++;
  }
  render(byId('fb'), ngFeedback(p));
  // 式にならない型は、解き方の式の代わりに図に色を付ける
  const old = p.fig && !p.sol ? document.querySelector('svg.fig') : null;
  if (old) {
    const box = document.createElement('div');
    render(box, figure(p.fig, true));
    old.replaceWith(...box.childNodes);
    fitFigure();
  }
  ds.queue.shift();
  ds.queue.splice(Math.min(ds.queue.length, 3), 0, { p, first: false });
  // 決定キーを「次へ（あとでもう一度出します）」に変える（ほかのキーは止めたまま）。
  // 決定の2度押しで正解の表示を読み飛ばさないよう、直後の押下は捨てる
  const goKey = document.querySelector('.key.go');
  render(goKey, laterKey());
  goKey.onclick = laterPressed.bind(null, Date.now());
}
function submitDaily(item, vals, api) {
  const correct = vals.every((v, i) => norm(v) === norm(item.p.ans[i]));
  api.locked = true;
  api.mark(correct ? 'ok' : 'ng');
  if (correct) answeredOk(item);
  else answeredNg(item);
}
function nextDaily() {
  if (!ds.queue.length) {
    resultDaily();
    return;
  }
  const item = ds.queue[0], p = item.p;
  h(questionView(p, Math.min(ds.done + 1, ds.total), ds.total, p.fig ? figure(p.fig) : ''), true);
  fitFigure();
  byId('quit').onclick = go.bind(null, resultDaily);
  bindInput(submitDaily.bind(null, item));
}
function resultDaily(empty) {
  h(resultView({
    empty: empty === true, done: ds ? ds.done : 0, gainSum: ds ? ds.gainSum : 0, record, problems, gain: ds ? ds.gain : Object.create(null),
  }));
  byId('home').onclick = go.bind(null, home);
  byId('again').onclick = go.bind(null, startDaily);
  animateBars();
}

/* ===== タイムアタック ===== */
let ta = null;
const kindOf = (k) => TA_KINDS.find((x) => x.k === k);
function startTA(kind) {
  const qs = [];
  for (let i = 0; i < TA_COUNT; i++) qs.push(makeTA(kind, Math.random));
  ta = { kind, qs, i: 0, t0: null, timer: null };
  showTA();
}
function quitTA() {
  clearInterval(ta.timer);
  home();
}
function tick(clock) {
  clock.textContent = fmtSec(performance.now() - ta.t0);
}
function submitTA(q, vals, api) {
  if (vals[0] !== q.ans) {
    api.mark('ng');
    api.clear();
    return;
  }
  ta.i++;
  if (ta.i < TA_COUNT) {
    showTA();
    return;
  }
  clearInterval(ta.timer);
  finishTA(performance.now() - ta.t0);
}
function showTA() {
  const q = ta.qs[ta.i];
  h(taView(kindOf(ta.kind), ta.i + 1, q), true);
  byId('quit').onclick = quitTA;
  if (ta.t0 === null) ta.t0 = performance.now();
  clearInterval(ta.timer);
  const clock = byId('clock');
  tick(clock);
  ta.timer = setInterval(tick, 100, clock);
  bindInput(submitTA.bind(null, q));
}
function finishTA(ms) {
  const { ref } = addTAResult(record, ta.kind, ms, today());
  save();
  h(taResultView(kindOf(ta.kind), ms, compareText(ref, ms)));
  byId('home').onclick = home;
  byId('again').onclick = startTA.bind(null, ta.kind);
}

// 問題データを読んでから最初の画面を出す（読めなければ null のまま）
problems = await loadProblems(fetch, new URL('problems/math/', import.meta.url));
home();

