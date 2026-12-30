// ツッコミトレーニングの回答中と結果の画面の操作（docs/contract.md「国語とツッコミトレーニングの画面」）。
// 計算は tsukkomi.js、画面の HTML は views.js。
import { animateBars } from './bars.js';
import { answerKey, append, armButtons, byId, loadFont, pressAnswer } from './parts.js';
import { LV_NEEDS, answerFirst, levelOf } from './srs.js';
import { ME, buildTalkSession, talkExp, waitMs } from './tsukkomi.js';
import { answerView, leftText, nextButton, optionsView, sayView, talkResultView, talkView } from './views.js';

const IGNORE_MS = 300; // 選択肢と「次へ」が出てすぐの押下を捨てる長さ

let run = null; // 今の1回：main.js から受けたもの・出す問題・答えた分・増えた経験値
// 今の問題。回答中の画面でなければ null。
// timer と step：待ちの時計と、待ちが終わったらすること
let live = null;

// 画面を替えるときに必ず呼ぶ
export function leaveTalk() {
  clearTimeout(live?.timer);
  live = null;
}

/* 待ち。時計は1本だけで、鳴っても押しても1つ進む */
function wait(ms, step) {
  live.step = step;
  live.timer = setTimeout(goOn, ms);
}
function goOn() {
  clearTimeout(live.timer);
  const step = live.step;
  live.step = null;
  step?.();
}

// 出したものがはみ出すときだけ画面を動かす。動きの飾りは、位置がずれないよう動かしたあとに付ける
function reveal(el) {
  el.scrollIntoView({ block: 'nearest' });
  el.classList.add('tk-pop');
}

// 吹き出しを1つずつ出し、最後のあとは share（割合）だけ待って end へ
function speak([line, ...rest], share, end) {
  reveal(append(live.log, sayView(line)));
  const ms = waitMs(line.text, run.app.speed);
  if (rest.length) wait(ms, speak.bind(null, rest, share, end));
  else wait(ms * share, end);
}

function ask() {
  const p = run.list[run.done.length];
  run.app.show(talkView(run.done.length + 1, run.list.length));
  const root = document.querySelector('.tk');
  live = { p, root, log: root.querySelector('.tk-talk') };
  loadFont(root, JSON.stringify(p));
  byId('quit').onclick = quit;
  root.onclick = (e) => {
    if (!e.target.closest('button')) goOn();
  };
  wait(400, speak.bind(null, p.talk, 1 / 4, showOptions));
}
function showOptions() {
  const box = append(live.root, optionsView(live.p));
  armButtons(box.children, IGNORE_MS, choose);
  reveal(box);
}
function choose(n) {
  const { p, root } = live;
  const { text, reply } = p.options[n];
  const correct = n === p.answer, day = run.app.today();
  run.gain += run.app.store.change((rec) => answerFirst(rec, p, correct, day)).gain;
  run.done.push({ p, correct });
  root.querySelector('.tk-opts').remove();
  speak([{ who: ME, text }, { who: p.talk.at(-1).who, text: reply }], 1, showAnswer);
}
function showAnswer() {
  const ans = append(live.log, answerView(run.done.at(-1)));
  const last = run.done.length === run.list.length;
  const next = append(live.root, nextButton(last));
  armButtons([next], IGNORE_MS, last ? result : ask);
  next.focus({ preventScroll: true });
  next.scrollIntoView({ block: 'nearest' });
  // 収まりきらなければ、正解か不正解かが見えるところまで戻す
  if (ans.getBoundingClientRect().top < 0) ans.scrollIntoView({ block: 'start' });
  ans.classList.add('tk-pop');
}
function quit() {
  if (run.done.length) result();
  else run.app.back();
}

/* 回答中のキー。待っているあいだの Enter は、待たずに先へ進む */
export function onTalkKey(e) {
  if (!live) return;
  const action = answerKey(e);
  if (action === 'next' && live.step) goOn();
  else if (action) pressAnswer(action);
}

function result() {
  const { app, list, done } = run;
  const exp = talkExp(app.store.record, app.problems);
  // 途中で記録が消えても、今回の分は今の経験値を超えない
  app.show(talkResultView({ empty: !list.length, done, exp, gain: Math.min(run.gain, exp) }));
  byId('home').onclick = app.back;
  byId('again').onclick = startTalk.bind(null, app);
  const now = levelOf(exp);
  animateBars((r, L) => {
    r.querySelector('.tk-num').textContent = `Lv ${L}`;
    r.querySelector('.tk-sub').textContent = leftText(L === now.L ? now : { into: 0, need: LV_NEEDS[L - 1] });
    r.querySelector('.tk-tag').hidden = L !== now.L;
  });
}

// app：{ show: 画面を出す, back: ツッコミトレーニングの画面に戻る, store: 記録, problems, speed, today }
export function startTalk(app) {
  app.store.load();
  run = { app, list: buildTalkSession(app.store.record, app.problems, app.today(), Math.random), done: [], gain: 0 };
  if (run.list.length) ask();
  else result();
}
