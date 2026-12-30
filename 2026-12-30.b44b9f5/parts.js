// 画面の操作の共通の部品。押せるボタンとキー・要素の足し方・書体の先読み（ツッコミトレーニングと国語のデイリートレーニング）、
// 結果の画面（数学と国語のデイリートレーニング）。
import { animateBars } from './bars.js';
import { render } from './html.js';
import { talkActionOf } from './keys.js';
import { unitExp } from './srs.js';
import { resultView } from './views.js';

export const byId = (id) => document.getElementById(id);

/* 指やマウスを置いた時刻。そのあとの押下1回（e.detail が1以上の click）が済むか、スクロールになって押下にならなければ忘れる。
   キーの click では忘れない */
let down;
document.addEventListener('pointerdown', () => {
  down = performance.now();
});
document.addEventListener('click', (e) => {
  if (e.detail) down = undefined;
});
document.addEventListener('pointercancel', () => {
  down = undefined;
});

// いま出したボタンを押せるようにする。出てから ignoreMs 以内の押下は捨て、働くのは全体で1回だけ。
// 指とマウスは、離した時刻でなく置いた時刻で見る（置いた時刻が分からなければ、押した時刻）
export function armButtons(buttons, ignoreMs, act) {
  const at = performance.now();
  let done = false;
  [...buttons].forEach((b, i) => {
    b.onclick = (e) => {
      if (done || ((e.detail && down) || performance.now()) - at <= ignoreMs) return;
      done = true;
      act(i);
    };
    // スペースは離したときに押したことになるので、押し始めで見て捨てる。押したままの繰り返しも
    b.onkeydown = (e) => {
      if (e.code === 'Space' && (e.repeat || performance.now() - at <= ignoreMs)) e.preventDefault();
    };
  });
}

/* 回答中のキー。「次へ」か選択肢の字を返す。何もしないキーなら null */
export function answerKey(e) {
  const action = talkActionOf(e);
  // 「終わる」か選択肢を選んでの Enter は、そのボタンに任せる
  if (action === 'next' && !e.repeat && document.activeElement?.matches('#quit, .tk-opt')) return null;
  // 選ばれているボタンの働きを止める。修飾キーつきの Enter と、押したままの繰り返しも
  if (action || e.key === 'Enter') e.preventDefault();
  return e.repeat ? null : action;
}
export function pressAnswer(action) {
  const button = action === 'next' ? byId('next') : document.querySelectorAll('.tk-opt')['ABCDE'.indexOf(action)];
  button?.click();
}

export function append(parent, view) {
  const box = document.createElement('div');
  render(box, view);
  const el = box.firstElementChild;
  parent.append(el);
  return el;
}

// この問題で出す字の書体を先に読む。答えたあとに書体が届くと、「次へ」の位置がずれる
export function loadFont(root, text) {
  const { fontSize, fontFamily } = getComputedStyle(root);
  Promise.allSettled([document.fonts.load(`${fontSize} ${fontFamily}`, text)]); // 読めなくても、ほかの書体で続ける
}

function showLevelUp(r, L) {
  const lv = r.querySelector('.lv');
  lv.textContent = `Lv ${L} ↑`;
  lv.classList.add('up');
}
// run：今回の分 { total, done, gain, gainSum }。app：{ show, back, again, store, problems, groups, units }
export function showResult(run, app) {
  const { store, problems, groups, units } = app;
  // 途中で記録が消えても、今回の分は単元の今の経験値を超えない
  const gain = Object.create(null);
  for (const n of Object.keys(run.gain)) gain[n] = Math.min(run.gain[n], unitExp(store.record, problems, Number(n)));
  app.show(resultView({ ...run, empty: !run.total, gain, record: store.record, problems, groups, units }));
  byId('home').onclick = app.back;
  byId('again').onclick = app.again;
  animateBars(showLevelUp);
}
