// 間隔反復（箱と間隔）・経験値とレベル・出題の組み立て。元の版と同じ計算。
// 時計（today）と乱数（random）は引数で受け取る。
import { addDays, daysBetween } from './dates.js';
import { UNIT } from './units.js';

export const INTERVALS = [0, 1, 3, 7, 14, 30, 60, 120, 180]; // 箱の値（日）
export const SESSION_SIZE = 15; // 1回の問題数

// レベル：最初の区切りは10 EXP、19段の合計が9000（Lv20 は満タンのまま止まる）
export const LV_NEEDS = [10, 14, 18, 25, 34, 46, 62, 84, 113, 154, 208, 282, 382, 518, 702, 951, 1288, 1745, 2364];

export function levelOf(e) {
  let base = 0;
  for (let i = 0; i < LV_NEEDS.length; i++) {
    const need = LV_NEEDS[i];
    if (e < base + need) return { L: i + 1, into: e - base, need };
    base += need;
  }
  return { L: LV_NEEDS.length + 1, into: 1, need: 1 };
}

// その問題の記録（自分の項目だけを見る）。無ければ undefined。
function entryOf(record, id) {
  return Object.hasOwn(record.p, id) ? record.p[id] : undefined;
}

const catOf = (p) => UNIT[p.unit]?.cat;

export function unitExp(record, problems, n) {
  let e = 0;
  for (const p of problems) {
    if (p.unit !== n) continue;
    const s = entryOf(record, p.id);
    if (s) e += s.max;
  }
  return e;
}

export function isDue(record, p, today) {
  const s = entryOf(record, p.id);
  if (!s) return true;
  if (s.mastered) return false;
  return !s.due || s.due <= today;
}

function shuffle(a, random) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function advRatio(record, problems) {
  let base = 0;
  let adv = 0;
  for (const p of problems) {
    if (catOf(p) !== 'base') continue;
    base++;
    const s = entryOf(record, p.id);
    if (s && s.box >= 2) adv++;
  }
  return base ? adv / base : 0;
}

// 簡単な問題と難しい問題を交互に
function alternate(list, random) {
  const e = shuffle(list.filter((p) => p.lv === 1), random);
  const h = shuffle(list.filter((p) => p.lv !== 1), random);
  const out = [];
  for (let i = 0; i < Math.max(e.length, h.length); i++) {
    if (i < e.length) out.push(e[i]);
    if (i < h.length) out.push(h[i]);
  }
  return out;
}

// 期限の来た復習（一度出した問題）を先に出し、残りの枠に新しい問題を入れる。中1・文章題の割合は新しい問題にだけ効かせる
export function buildSession(record, problems, today, random) {
  const due = problems.filter((p) => isDue(record, p, today));
  const review = shuffle(due.filter((p) => entryOf(record, p.id)), random).slice(0, SESSION_SIZE);
  const room = SESSION_SIZE - review.length;
  const fresh = due.filter((p) => !entryOf(record, p.id));
  const base = shuffle(fresh.filter((p) => catOf(p) === 'base'), random);
  const adv = shuffle(fresh.filter((p) => catOf(p) !== 'base'), random);
  const nAdv = Math.min(adv.length, Math.round(room * advRatio(record, problems)));
  const nBase = Math.min(base.length, room - nAdv);
  return alternate(review, random).concat(alternate(base.slice(0, nBase).concat(adv.slice(0, nAdv)), random));
}

// 最初の答えで箱を動かす（記録を書き換える）。
export function judgeFirst(record, p, correct, today) {
  let s = entryOf(record, p.id);
  if (!s) {
    s = { box: 0, due: null, max: 0, lastWrong: null, pending: false, mastered: false };
    record.p[p.id] = s;
  }
  if (!correct) {
    s.box = Math.max(0, s.box - 1);
    s.due = addDays(today, INTERVALS[s.box]);
    s.lastWrong = today;
    s.pending = true;
    return { gain: 0, daysAgo: null };
  }
  let daysAgo = null;
  if (s.pending && s.lastWrong && s.lastWrong < today) daysAgo = daysBetween(s.lastWrong, today);
  s.pending = false;
  const oldMax = s.max;
  if (s.box >= INTERVALS.length - 1) {
    s.mastered = true;
  } else {
    s.box += 1;
    s.max = Math.max(s.max, INTERVALS[s.box]);
    s.due = addDays(today, INTERVALS[s.box]);
  }
  return { gain: s.max - oldMax, daysAgo };
}
