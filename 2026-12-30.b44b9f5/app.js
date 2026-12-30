// 入口。画面の切り替えと操作のつなぎ（元の版と同じ動き）。計算は各モジュール、画面の HTML は views.js。
import {
  BACKUP_KEY, MAX_FILE_SIZE, RESTORED_KEY, buildFile, fileName, isDatesReadable, needsExport, noteChange, noteExport,
  parseDates, parseFile, serializeDates,
} from './backup.js';
import { onDaily8Key, startDaily8 } from './daily8.js';
import { ymd } from './dates.js';
import { figure } from './figures.js';
import { render } from './html.js';
import { actionOf } from './keys.js';
import { byId, showResult } from './parts.js';
import { loadProblems } from './problems.js';
import {
  KEY, SKIN_KEY, SPEED_KEY, TALK_KEY, UNITS8_KEY, isReadable, isTalkReadable, parseRecord, parseSkin, parseSpeed, parseTalkRecord,
  serializeRecord, serializeTalkRecord,
} from './record.js';
import { answerFirst, buildSession } from './srs.js';
import { makeChoice, makeStore, replaceAll } from './storage.js';
import { TA_COUNT, TA_KINDS, addTAResult, compareText, fmtSec, makeTA } from './ta.js';
import { leaveTalk, onTalkKey, startTalk } from './talk.js';
import { loadTalkProblems } from './tsukkomi.js';
import { GROUPS, UNITS } from './units.js';
import { loadUnits8Problems } from './units8.js';
import {
  confirmView, homeView, japaneseView, laterKey, mathView, ngFeedback, okFeedback, questionView, taResultView, taView, talkHomeView,
} from './views.js';

const $app = document.getElementById('app');
// 版の印は、動いているこのモジュールの URL のフォルダ名
const VERSION = new URL('.', import.meta.url).pathname.split('/').filter(Boolean).pop() ?? '';
const today = () => ymd(new Date());

/* ===== 保存（storage.js）。3つの記録と書き出しの日付は別々に読み書きする ===== */
const dates = makeStore(BACKUP_KEY, { isReadable: isDatesReadable, parse: parseDates, serialize: serializeDates });
function practiced() {
  const day = today();
  dates.change((d) => noteChange(d, day));
}
const math = makeStore(KEY, { isReadable, parse: parseRecord, serialize: serializeRecord }, practiced);
const talkFormat = { isReadable: isTalkReadable, parse: parseTalkRecord, serialize: serializeTalkRecord };
const talk = makeStore(TALK_KEY, talkFormat, practiced);
const units8 = makeStore(UNITS8_KEY, talkFormat, practiced);
const skin = makeChoice(SKIN_KEY, parseSkin);
const speed = makeChoice(SPEED_KEY, parseSpeed);
// 保存されない知らせだけは、3つの記録を合わせて決める
const allSaved = () => math.saved && talk.saved && units8.saved;
function loadRecords() {
  for (const store of [math, talk, units8, dates]) store.load();
}
// 今の記録。書き出すファイルと、読み戻しを確かめる画面で使う
const current = () => ({ practiced: dates.record.practiced, math: math.record, talk: talk.record, units8: units8.record });
// 最初の画面・数学・国語・ツッコミトレーニングの4画面と、読み戻しを確かめる画面を出す前に読み直す
function reload() {
  loadRecords();
  speed.load();
  loadSkin();
}

/* ===== 見た目（スキン） ===== */
function applySkin() {
  document.documentElement.classList.toggle('skin-dot', skin.value === 'dot');
}
function setSkin(k) {
  skin.set(k);
  applySkin();
  for (const b of document.querySelectorAll('.skin-btn')) b.classList.toggle('on', b.dataset.skin === skin.value);
  drawn = shown();
}
function loadSkin() {
  skin.load();
  applySkin();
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
loadSkin();

/* ===== 画面の部品 ===== */
// 今の問題の入力（bindInput の st）。キーの受け口が見る。出題画面でなければ null
let input = null;
// 開いている画面を描き直す関数と、描いたときの値（shown）。reload をする5画面のときだけ入れる
let redraw = null, drawn = null;
function keepDrawn(screen) {
  redraw = screen;
  drawn = shown();
}
// play：出題画面（単元の練習・タイムアタック）のときだけ html に .play を付ける
function h(view, play) {
  input = null;
  redraw = null;
  leaveTalk();
  document.documentElement.classList.toggle('play', !!play);
  render($app, view);
  window.scrollTo(0, 0);
}

/* 最初の画面（教科を選ぶ）。note：したことの知らせ */
const asks = () => needsExport(dates.record, today());
function home(note) {
  reload();
  h(homeView({ canSave: allSaved(), skin: skin.value, version: VERSION, out: dates.record.out, ask: asks(), note }));
  keepDrawn(home);
  byId('math').onclick = mathHome;
  byId('japanese').onclick = japaneseHome;
  for (const b of document.querySelectorAll('.skin-btn')) b.onclick = setSkin.bind(null, b.dataset.skin);
  for (const b of document.querySelectorAll('#export, #export-now')) b.onclick = exportRecords;
  byId('restore').onclick = pickFile;
}

/* ===== 記録の書き出しと読み戻し ===== */
const allProblems = () => ({ math: problems, talk: talkProblems, units8: units8Problems });
// 待っているあいだに別の画面へ移っていたら、画面を替えない
function tell(note) {
  if (redraw === home) home(note);
}
// iPhone・iPad だけ共有の画面を使う（ADR-0016）
const canShareFile = (file) =>
  'standalone' in navigator && navigator.maxTouchPoints > 0 && navigator.canShare?.({ files: [file] });
function download(file) {
  const a = document.createElement('a');
  // この URL は消さない。保存が終わる時はアプリに分からず、先に消すと保存できないブラウザがある（ページを閉じれば消える）
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
}
// 共有は、押した処理の中で待たずに始める（あいだに await を挟むとブラウザが断る）
async function exportRecords() {
  loadRecords();
  const day = today();
  try {
    const file = new File([buildFile({ out: day, ...current() }, allProblems())], fileName(day), { type: 'text/plain' });
    if (canShareFile(file)) await navigator.share({ files: [file] });
    else download(file);
  } catch (e) {
    // 途中でやめたときと、共有の画面が開いているあいだの2度押し。前の知らせも残さない
    if (['AbortError', 'InvalidStateError'].includes(e.name)) document.querySelector('.done')?.remove();
    else tell('書き出せませんでした。もう一度押してください。');
    return;
  }
  dates.change((d) => noteExport(d, day));
  tell('記録を書き出しました。');
}

const fileInput = document.createElement('input');
Object.assign(fileInput, { id: 'restore-file', type: 'file', accept: '.txt,text/plain', hidden: true, onchange: readPicked });
document.body.append(fileInput);
function pickFile() {
  fileInput.value = ''; // 同じファイルをもう一度選べるように
  fileInput.click();
}
let picked = null; // 確かめる画面に出しているファイルの中身
async function readPicked() {
  let data = null;
  try {
    const [file] = fileInput.files;
    if (file.size <= MAX_FILE_SIZE) data = parseFile(await file.text());
  } catch {
    // 読み込みの失敗も、読めないファイルとして知らせる
  }
  if (!data) {
    tell('このファイルは読めませんでした。今の記録はそのままです。');
  } else if (redraw === home) {
    picked = data;
    confirmRestore();
  }
}
function confirmRestore() {
  reload();
  h(confirmView({ file: picked, now: current(), problems: allProblems() }));
  keepDrawn(confirmRestore);
  byId('replace').onclick = replaceRecords;
  byId('cancel').onclick = () => home();
}
function replaceRecords() {
  const ok = replaceAll([
    [KEY, serializeRecord(picked.math)],
    [TALK_KEY, serializeTalkRecord(picked.talk)],
    [UNITS8_KEY, serializeTalkRecord(picked.units8)],
    [BACKUP_KEY, serializeDates({ ...picked, since: null })],
    [RESTORED_KEY, String(Date.now())],
  ]);
  home(ok ? '記録を読み戻しました。' : '読み戻せませんでした。今の記録はそのままです。');
}

/* 数学の画面。warn：問題データを読めなかったのに練習を押されたとき、ボタンの下に知らせを出す */
function mathHome(warn) {
  reload();
  h(mathView({ canSave: allSaved(), record: math.record, problems, loadWarn: warn === true }));
  keepDrawn(mathHome);
  byId('back').onclick = () => home();
  byId('daily').onclick = go.bind(null, startDaily);
  for (const b of document.querySelectorAll('.ta-btn')) b.onclick = startTA.bind(null, b.dataset.k);
}

/* 国語の画面。デイリートレーニングの問題と結果の画面は daily8.js */
// 2つの問題データ。読み終わる前は undefined、読めなければ null
let talkProblems, units8Problems;
function japaneseHome() {
  reload();
  h(japaneseView({
    canSave: allSaved(),
    talk: { record: talk.record, problems: talkProblems },
    daily: { record: units8.record, problems: units8Problems },
  }));
  keepDrawn(japaneseHome);
  byId('back').onclick = () => home();
  byId('daily').onclick = () => {
    if (units8Problems) startDaily8({ show: h, back: japaneseHome, store: units8, problems: units8Problems, today });
  };
  byId('tsukkomi').onclick = talkHome;
}

/* ツッコミトレーニングの画面。回答中と結果の画面は talk.js */
function talkHome() {
  reload();
  h(talkHomeView({ canSave: allSaved(), record: talk.record, problems: talkProblems, speed: speed.value }));
  keepDrawn(talkHome);
  byId('back').onclick = japaneseHome;
  byId('bronze').onclick = () => {
    if (talkProblems) startTalk({ show: h, back: talkHome, store: talk, problems: talkProblems, speed: speed.value, today });
  };
  for (const x of document.querySelectorAll('input[name=speed]')) x.onchange = setSpeed.bind(null, x.value);
}
function setSpeed(k) {
  speed.set(k);
  drawn = shown();
}

// 開いている画面のまま描き直し、スクロールの位置を y に戻す
function redrawAt(y) {
  redraw();
  window.scrollTo(0, y);
}

/* 5画面のどれかのまま戻ってきたとき：もう片方の画面が記録・日付・スキン・会話の速さを変えていれば描き直す（ADR-0012）。
   最初の画面では、日をまたいで書き出しを促すかが変わったときも */
const shown = () => [skin.value, speed.value, math.text, talk.text, units8.text, dates.text, redraw === home && asks()].join();
function onVisible() {
  if (document.visibilityState !== 'visible' || !redraw) return;
  const y = window.scrollY; // スキンを替えると位置がずれうるので、先に読む
  reload();
  if (shown() !== drawn) redrawAt(y);
}
document.addEventListener('visibilitychange', onVisible);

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
  input = st;
  paint(st);
  // それでも入りきらない画面では、最初の□が見えるところまで問題の欄をスクロールする
  if (boxes[st.cur]) boxes[st.cur].scrollIntoView({ block: 'nearest' });
  return st.api;
}

/* キー操作：受け口はページに1つ。今の画面の同じボタンを押す（ADR-0009） */
function moveBox(st, step) {
  const i = st.cur + step;
  if (st.api.locked || !st.boxes[i]) return;
  pickBox(st, i);
  st.boxes[i].scrollIntoView({ block: 'nearest' });
}
function onMathKey(e) {
  const action = actionOf(e);
  if (!action) return;
  // 「終わる」「やめる」を選んでの Enter は、そのボタンに任せる
  if (action === '決定' && !e.repeat && document.activeElement === byId('quit')) return;
  e.preventDefault();
  if (e.repeat) return;
  if (action === 'next') moveBox(input, 1);
  else if (action === 'prev') moveBox(input, -1);
  else document.querySelector(`.key[data-key="${action}"]`).click();
}
document.addEventListener('keydown', (e) => {
  if (input) {
    onMathKey(e);
    return;
  }
  onTalkKey(e);
  onDaily8Key(e);
});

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
    mathHome(true);
    return;
  }
  math.load();
  const list = buildSession(math.record, problems, today(), Math.random);
  ds = { queue: list.map((p) => ({ p, first: true })), done: 0, total: list.length, gain: Object.create(null), gainSum: 0 };
  if (!list.length) {
    resultDaily();
    return;
  }
  nextDaily();
}
// 最初の答えを記録に当てる
function saveAnswer(p, correct) {
  const day = today();
  return math.change((rec) => answerFirst(rec, p, correct, day));
}
function answeredOk(item) {
  const p = item.p;
  let ago = null, g = 0;
  if (item.first) {
    const r = saveAnswer(p, true);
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
    saveAnswer(p, false);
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
function resultDaily() {
  showResult(ds, {
    show: h, back: go.bind(null, mathHome), again: go.bind(null, startDaily), store: math, problems, groups: GROUPS, units: UNITS,
  });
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
  mathHome();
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
  const kind = ta.kind, day = today();
  const { ref } = math.change((rec) => addTAResult(rec, kind, ms, day));
  h(taResultView(kindOf(kind), ms, compareText(ref, ms)));
  byId('home').onclick = mathHome;
  byId('again').onclick = startTA.bind(null, kind);
}

// 問題データを読んでから最初の画面を出す（読めなければ null のまま）
problems = await loadProblems(fetch, new URL('problems/math/', import.meta.url));
home();

// 国語の2つの問題データは、最初の画面を出したあとに、互いを待たずに読む。その問題を使う画面で待っていれば描き直す
const bronzeUrl = (dir) => new URL(`problems/${dir}/bronze.json`, import.meta.url).href;
loadTalkProblems(fetch, bronzeUrl('tsukkomi')).then((list) => {
  talkProblems = list;
  if ([japaneseHome, talkHome, confirmRestore].includes(redraw)) redrawAt(window.scrollY);
});
loadUnits8Problems(fetch, bronzeUrl('units8')).then((list) => {
  units8Problems = list;
  if ([japaneseHome, confirmRestore].includes(redraw)) redrawAt(window.scrollY);
});
