// タイムアタック。元の版と同じ計算。時計（today）と乱数（random）は引数で受け取る。
import { daysBetween } from './dates.js';

export const TA_KINDS = [
  { k: 'add', op: '＋', name: 'たし算' }, { k: 'sub', op: '−', name: 'ひき算' }, { k: 'mul', op: '×', name: 'かけ算' },
  { k: 'div', op: '÷', name: 'わり算' }, { k: 'mix', op: '＋−×÷', name: '全部入り' }];
export const TA_COUNT = 10;

export function fmtSec(ms) {
  return (ms / 1000).toFixed(1);
}

function rnd(a, b, random) {
  return a + Math.floor(random() * (b - a + 1));
}

export function makeTA(kind, random) {
  const k = kind === 'mix' ? ['add', 'sub', 'mul', 'div'][rnd(0, 3, random)] : kind;
  const a = rnd(1, 9, random);
  const b = rnd(1, 9, random);
  if (k === 'add') return { s: `${a} + ${b}`, ans: String(a + b) };
  if (k === 'sub') return { s: `${a + b} − ${b}`, ans: String(a) };
  if (k === 'mul') return { s: `${a} × ${b}`, ans: String(a * b) };
  return { s: `${a * b} ÷ ${b}`, ans: String(a) };
}

// 最小の時間（引数の展開を使わない。記録が多くても止まらない）。
function minT(records) {
  let m = records[0].t;
  for (const r of records) if (r.t < m) m = r.t;
  return m;
}

function recordsOf(record, kind) {
  return Object.hasOwn(record.ta, kind) ? record.ta[kind] : [];
}

export function bestOf(record, kind) {
  const r = recordsOf(record, kind);
  return r.length ? minT(r) : null;
}

// 7日以上前の記録の最速。無ければ最初の記録
export function compareRef(records, today) {
  const old = records.filter((r) => daysBetween(r.d, today) >= 7);
  if (old.length) return minT(old);
  return records.length ? records[0].t : null;
}

// 記録に足し、足す前の比べる値を返す。
export function addTAResult(record, kind, ms, today) {
  if (!Object.hasOwn(record.ta, kind)) record.ta[kind] = [];
  const recs = record.ta[kind];
  const ref = compareRef(recs, today);
  recs.push({ d: today, t: Math.round(ms) });
  return { ref };
}

export function compareText(ref, ms) {
  if (ref == null || !(ms < ref)) return '';
  const diff = ref - ms;
  return `先週のベストより ${fmtSec(diff)}秒（${Math.round((diff / ref) * 100)}％）速い`;
}
