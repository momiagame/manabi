// 記録の書き出しと読み戻しの計算（docs/contract.md「書き出しの日付と読み戻し」「書き出すファイル」、ADR-0016）。DOM には触れない。
import { daysBetween } from './dates.js';
import { hasShape } from './problems.js';
import { isDate, isDateOrNull, readRecord, readTalkRecord, readText } from './record.js';
import { levelOf } from './srs.js';
import { talkExp } from './tsukkomi.js';

export const BACKUP_KEY = 'manabi.backup.v1';
export const RESTORED_KEY = 'manabi.restored';
export const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ASK_DAYS = 7;
const UNKNOWN = '—';

/* ===== 日付3つ（書き出した日・練習した日・最初に記録が変わった日） ===== */
const DATE_KEYS = ['out', 'practiced', 'since'];

export const emptyDates = () => ({ out: null, practiced: null, since: null });
const readDates = (v) => (hasShape(v, DATE_KEYS) && DATE_KEYS.every((k) => isDateOrNull(v[k])) ? v : null);
export const isDatesReadable = (text) => readText(text, readDates) !== null;
export const parseDates = (text) => readText(text, readDates) ?? emptyDates();
export const serializeDates = ({ out, practiced, since }) => JSON.stringify({ out, practiced, since });

export function noteChange(dates, day) {
  dates.practiced = day;
  dates.since ??= day;
}
export function noteExport(dates, day) {
  dates.out = day;
  dates.since = null;
}
// 先の日付（端末の時計を戻したとき）も促せるよう、差の絶対値で見る
export function needsExport({ out, since }, today) {
  return since !== null && Math.abs(daysBetween(out ?? since, today)) >= ASK_DAYS;
}

/* ===== 画面とファイルに出す字 ===== */
export function dayText(ymd, withYear) {
  if (ymd === null) return UNKNOWN;
  const [y, m, d] = ymd.split('-').map(Number);
  return `${withYear ? `${y}年` : ''}${m}月${d}日`;
}
const expText = (record, problems) => (problems ? talkExp(record, problems).toLocaleString('en-US') : UNKNOWN);

// 問題を読み込めなかったものは「—」
export function summaryOf(records, problems) {
  return {
    math: expText(records.math, problems.math),
    talk: problems.talk ? `Lv ${levelOf(talkExp(records.talk, problems.talk)).L}` : UNKNOWN,
    units8: expText(records.units8, problems.units8),
  };
}

/* ===== ファイル ===== */
const SEPARATOR = '--- ここから下はアプリが読む部分です。書き換えないでください ---';
const BODY_KEYS = ['v', 'out', 'practiced', 'math', 'talk', 'units8'];

export const fileName = (day) => `manabiの記録-${day}.txt`;

export function buildFile({ out, practiced, math, talk, units8 }, problems) {
  const sum = summaryOf({ math, talk, units8 }, problems);
  const lines = [
    'これは、学習アプリ manabi（https://momiagame.github.io/manabi/）の',
    '練習の記録を書き出したファイルです。',
    '',
    '・記録が消えたときや、端末を替えたときに、アプリの「読み戻す」で選ぶと元に戻せます。',
    '・要らなくなったら、消してかまいません。消しても、アプリの中の記録は消えません。',
    '',
    `書き出した日：${dayText(out, true)}`,
    `練習した日：${dayText(practiced, true)}`,
    `数学の経験値の合計：${sum.math}`,
    `ツッコミトレーニングのレベル：${sum.talk}`,
    `国語の経験値の合計：${sum.units8}`,
    '',
    SEPARATOR,
    JSON.stringify({ v: 1, out, practiced, math, talk, units8 }),
    '',
  ];
  return '\uFEFF' + lines.join('\r\n');
}

function readBody(b) {
  if (!hasShape(b, BODY_KEYS) || b.v !== 1 || !isDate(b.out) || !isDateOrNull(b.practiced)) return null;
  const math = readRecord(b.math), talk = readTalkRecord(b.talk), units8 = readTalkRecord(b.units8);
  return math && talk && units8 ? { out: b.out, practiced: b.practiced, math, talk, units8 } : null;
}

// 最後の区切りの行より下だけを読む。読めなければ null
export function parseFile(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const at = lines.lastIndexOf(SEPARATOR);
  const body = lines.slice(at + 1).filter((l) => l.trim());
  return at >= 0 && body.length === 1 ? readText(body[0], readBody) : null;
}
