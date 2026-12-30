// 国語のデイリートレーニングの問題と結果の画面の操作（docs/contract.md「国語のデイリートレーニングの画面」）。
// 計算は units8.js、画面の HTML は views.js。時計で進む動きは無い。
import { render } from './html.js';
import { answerKey, append, armButtons, byId, loadFont, pressAnswer, showResult } from './parts.js';
import { answerFirst } from './srs.js';
import { GROUPS8, UNITS8 } from './units.js';
import { buildUnits8Session } from './units8.js';
import { nextButton, optionsView, quizView, verdictView, whysView } from './views.js';

const OPTIONS_IGNORE_MS = 300; // 選択肢が出てすぐの押下を捨てる長さ（前の画面の二度押し）
const NEXT_IGNORE_MS = 600; // 「次へ」が出てすぐの押下を捨てる長さ（理由の読み飛ばし）

let app = null; // main.js から受けたもの
let run = null; // 今の1回：出す問題の列（first：最初の答えか）・答えた数・増えた経験値

const result = () => showResult(run, { ...app, again: startDaily8.bind(null, app), groups: GROUPS8, units: UNITS8 });

function ask() {
  const { p } = run.queue[0];
  app.show(quizView(p, Math.min(run.done + 1, run.total), run.total));
  const root = document.querySelector('.tk');
  append(root, optionsView(p));
  // 答えたあとに出る字も、いま読む
  loadFont(root, [JSON.stringify(p), verdictView(true), verdictView(false), whysView(p, 0), nextButton(true), nextButton(false, true)].join(''));
  byId('quit').onclick = result;
  armButtons(root.querySelectorAll('.tk-opt'), OPTIONS_IGNORE_MS, choose);
}

// 最初の答えだけを、記録・答えた数・経験値に入れる
function count(p, correct) {
  const day = app.today();
  const { gain } = app.store.change((rec) => answerFirst(rec, p, correct, day));
  run.done++;
  run.gain[p.unit] = (run.gain[p.unit] ?? 0) + gain;
  run.gainSum += gain;
}
function choose(n) {
  const { p, first } = run.queue.shift();
  const correct = n === p.answer;
  if (first) count(p, correct);
  if (!correct) run.queue.splice(3, 0, { p, first: false }); // 3問あと。残りが少なければ最後
  const last = !run.queue.length;
  const root = document.querySelector('.tk');
  root.querySelector('.tk-opts').remove();
  render(root.querySelector('.tk-res'), verdictView(correct));
  append(root, whysView(p, n));
  const next = append(root, nextButton(last, !correct));
  armButtons([next], NEXT_IGNORE_MS, last ? result : ask);
  next.focus({ preventScroll: true });
}

export function onDaily8Key(e) {
  if (!document.querySelector('.tk-quiz')) return;
  const action = answerKey(e);
  if (action) pressAnswer(action);
}

// from：{ show: 画面を出す, back: 国語の画面に戻る, store: 記録, problems, today }
export function startDaily8(from) {
  app = from;
  app.store.load();
  const list = buildUnits8Session(app.store.record, app.problems, app.today(), Math.random);
  run = { queue: list.map((p) => ({ p, first: true })), total: list.length, done: 0, gain: Object.create(null), gainSum: 0 };
  if (list.length) ask();
  else result();
}
