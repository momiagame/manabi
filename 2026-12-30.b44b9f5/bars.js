// 結果の画面の棒の動き（数学・国語のデイリートレーニング・ツッコミトレーニングで同じ動きと時刻）。
function setWidth(el, w, ms) {
  el.style.transition = ms ? `width ${ms}ms ease` : 'none';
  el.style.width = w + '%';
}

function barStep(r, L, w, D, onLevel) {
  const gain = r.querySelector('.seg.gain');
  if (L) {
    setWidth(r.querySelector('.seg.prev'), 0, 0);
    setWidth(gain, 0, 0);
    void gain.offsetWidth;
    onLevel(r, L);
  }
  setWidth(gain, w, D);
}

// 今回の分を0から伸ばす。レベルが上がったものは、上がった段ごとに満タン→次のレベルで空から伸ばす。
// onLevel(r, L)：棒が空に戻るとき、レベルの字を L に替える
export function animateBars(onLevel) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const D = reduce ? 0 : 700, GAP = 250;
  const at = (t, step) => (reduce ? step() : setTimeout(step, t)); // 動きを減らす設定では、すぐに出来上がりの姿
  for (const r of document.querySelectorAll('[data-anim]')) {
    const a = JSON.parse(r.dataset.anim);
    let t = 300;
    at(t, barStep.bind(null, r, 0, a.w1, D, onLevel));
    if (!a.up) continue;
    for (let L = a.from + 1; L <= a.L; L++) {
      t += D + GAP;
      at(t, barStep.bind(null, r, L, L === a.L ? a.w2 : 100, D, onLevel));
    }
  }
}
