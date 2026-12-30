// 間隔反復（箱と間隔）・経験値とレベル・出題の組み立て（stories/math-order.md）。
// 時計（today）と乱数（random）は引数で受け取る。
import { addDays, daysBetween } from './dates.js';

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
export function entryOf(record, id) {
  return Object.hasOwn(record.p, id) ? record.p[id] : undefined;
}

export function unitExp(record, problems, n) {
  let e = 0;
  for (const p of problems) {
    if (p.unit !== n) continue;
    const s = entryOf(record, p.id);
    if (s) e += s.max;
  }
  return e;
}

// ■の色の段：0＝まだ、1＝Lv 1〜3、2＝Lv 4〜9、3＝Lv 10〜19、4＝Lv 20
const bandOf = (level) => [1, 4, 10, 20].filter((min) => level >= min).length;

// 進み具合の表の■。exp は今回の分（gain）を足したあとの経験値。レベルは、経験値が無ければ 0（まだ）
export function squareOf(exp, gain) {
  const level = exp && levelOf(exp).L, from = exp - gain && levelOf(exp - gain).L;
  const grown = levelOf(exp).L > levelOf(exp - gain).L ? 'lv' : 'up';
  return { level, band: bandOf(level), mark: gain ? grown : '', from, fromBand: bandOf(from) };
}

export function isDue(record, p, today) {
  const s = entryOf(record, p.id);
  if (!s) return true;
  if (s.mastered) return false;
  return !s.due || s.due <= today;
}

export function shuffle(a, random) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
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

// 新しい問題を出す単元の順番（stories/math-order.md の「列」）。単元の番号。
const COLUMNS = [
  [1, 2, 3, 4, 5, 6, 20, 21, 22, 23],
  [7, 10, 8, 9, 11, 12],
  [15, 14, 13, 24],
  [16, 17, 18, 19, 25, 26],
  [27, 28, 33, 30, 31, 29, 32, 34, 35],
];
const OPEN_LEVEL = 4; // すぐ前の単元がこのレベル以上なら次の単元が開く

// 列を、開いた単元と次の単元（列の全部が開いていれば undefined）に分ける
function splitColumn(record, problems, col) {
  let k = 1;
  while (k < col.length && levelOf(unitExp(record, problems, col[k - 1])).L >= OPEN_LEVEL) k++;
  return { open: col.slice(0, k), next: col[k] };
}

// 単元ごとの新しい問題（記録に項目の無い問題）
export function freshByUnit(record, problems) {
  const byUnit = new Map();
  for (const p of problems) {
    if (entryOf(record, p.id)) continue;
    if (!byUnit.has(p.unit)) byUnit.set(p.unit, []);
    byUnit.get(p.unit).push(p);
  }
  return byUnit;
}

const pickOne = (list, random) => list[Math.floor(random() * list.length)];
const takeOne = (list, random) => list.splice(Math.floor(random() * list.length), 1)[0];
const withFresh = (fresh, units) => units.filter((n) => fresh.get(n)?.length > 0);

// 新しい問題が残る次の単元から、無作為に1単元・その中から1問
function takeNext(cols, fresh, random) {
  const units = withFresh(fresh, cols.map((c) => c.next));
  return units.length ? [takeOne(fresh.get(pickOne(units, random)), random)] : [];
}

// 開いた単元の新しい問題を列に1問ずつ配る。始めの列は新しい問題の残る列から無作為、そのあとは列の表の順に巡る
export function dealOpen(cols, fresh, room, random) {
  const out = [];
  const starts = cols.flatMap((c, k) => (withFresh(fresh, c.open).length ? [k] : []));
  if (!starts.length) return out;
  let i = pickOne(starts, random);
  let skipped = 0;
  while (out.length < room && skipped < cols.length) {
    const units = withFresh(fresh, cols[i].open);
    if (units.length) {
      out.push(takeOne(fresh.get(pickOne(units, random)), random));
      skipped = 0;
    } else {
      skipped++;
    }
    i = (i + 1) % cols.length;
  }
  return out;
}

// 期限の来た復習（最大14問）を先に、次の単元の1問と開いた単元の新しい問題を後に出す。枠が余れば残りの復習で埋める
export function buildSession(record, problems, today, random) {
  const reviews = shuffle(problems.filter((p) => entryOf(record, p.id) && isDue(record, p, today)), random);
  const nReview = Math.min(reviews.length, SESSION_SIZE - 1);
  const fresh = freshByUnit(record, problems);
  const cols = COLUMNS.map((c) => splitColumn(record, problems, c));
  const next = takeNext(cols, fresh, random);
  const news = next.concat(dealOpen(cols, fresh, SESSION_SIZE - nReview - next.length, random));
  const review = reviews.slice(0, SESSION_SIZE - news.length);
  return alternate(review, random).concat(alternate(news, random));
}

// 最初の答えで箱を動かす（記録を書き換える）。
export function judgeFirst(record, p, correct, today) {
  let s = entryOf(record, p.id);
  if (!s) {
    // 新しい問題に最初の答えで正解したら箱2（箱1から1つ進める）
    s = { box: correct ? 1 : 0, due: null, max: 0, lastWrong: null, pending: false, mastered: false };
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

// もう片方の画面で先に答えた問題（今日はもう出ない問題）への後の答えは数えない（ADR-0012）。
export function answerFirst(record, p, correct, today) {
  return isDue(record, p, today) ? judgeFirst(record, p, correct, today) : { gain: 0, daysAgo: null };
}
