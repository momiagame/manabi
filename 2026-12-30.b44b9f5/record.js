// 記録・スキン・会話の速さの保存の形（localStorage）。形の正は docs/contract.md「保存（localStorage）」。
// 読めない記録（形・型・範囲のどれかが外れたもの）は、空の記録として扱う。
import { INTERVALS } from './srs.js';
import { TA_KINDS } from './ta.js';

export const KEY = 'mathRelearning.v1';
export const SKIN_KEY = 'mathRelearning.skin';
export const SKINS = [
  { k: 'std', name: 'スタンダード' },
  { k: 'dot', name: 'ドット' },
];
export const TALK_KEY = 'manabi.tsukkomi.v1';
export const UNITS8_KEY = 'manabi.units8.v1'; // 値の形と読み書きは TALK_KEY と同じ
export const SPEED_KEY = 'manabi.tsukkomi.speed';
export const SPEEDS = [
  { k: 'slow', name: 'ゆっくり' },
  { k: 'normal', name: 'ふつう' },
  { k: 'fast', name: 'はやい' },
  { k: 'fastest', name: 'とてもはやい' },
];

// 記録の入れ物はプロトタイプを持たない（問題の id が constructor などでも取り違えない）。
export function emptyRecord() {
  return { p: Object.create(null), ta: Object.create(null) };
}
export function emptyTalkRecord() {
  return { p: Object.create(null) };
}

const TOP_KEYS = new Set(['p', 'ta']);
const ENTRY_KEYS = ['box', 'due', 'max', 'lastWrong', 'pending', 'mastered'];
const TA_ENTRY_KEYS = new Set(['d', 't']);
const TA_KIND_SET = new Set(TA_KINDS.map((x) => x.k));
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

const isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

// 実在する日付の "YYYY-MM-DD" か。
export function isDate(v) {
  const m = typeof v === 'string' ? DATE_RE.exec(v) : null;
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}

export const isDateOrNull = (v) => v === null || isDate(v);

// 問題ごとの記録の6項目の確かめ。
const ENTRY_CHECKS = {
  box: (v) => Number.isInteger(v) && v >= 0 && v < INTERVALS.length,
  due: isDateOrNull,
  max: (v) => INTERVALS.includes(v),
  lastWrong: isDateOrNull,
  pending: (v) => typeof v === 'boolean',
  mastered: (v) => typeof v === 'boolean',
};

function isEntry(e) {
  if (!isObj(e) || Object.keys(e).length !== ENTRY_KEYS.length) return false;
  return ENTRY_KEYS.every((k) => Object.hasOwn(e, k) && ENTRY_CHECKS[k](e[k]));
}

const isTaEntry = (x) =>
  isObj(x) && Object.keys(x).every((k) => TA_ENTRY_KEYS.has(k)) && isDate(x.d) && Number.isInteger(x.t) && x.t >= 0;

function readP(v) {
  const out = Object.create(null);
  if (v === undefined) return out;
  if (!isObj(v)) return null;
  for (const [id, e] of Object.entries(v)) {
    if (!isEntry(e)) return null;
    out[id] = { box: e.box, due: e.due, max: e.max, lastWrong: e.lastWrong, pending: e.pending, mastered: e.mastered };
  }
  return out;
}

function readTa(v) {
  const out = Object.create(null);
  if (v === undefined) return out;
  if (!isObj(v)) return null;
  for (const [k, list] of Object.entries(v)) {
    if (!TA_KIND_SET.has(k) || !Array.isArray(list)) return null;
    const copy = new Array(list.length);
    for (let i = 0; i < list.length; i++) {
      if (!isTaEntry(list[i])) return null;
      copy[i] = { d: list[i].d, t: list[i].t };
    }
    out[k] = copy;
  }
  return out;
}

export function readRecord(v) {
  if (!isObj(v) || !Object.keys(v).every((k) => TOP_KEYS.has(k))) return null;
  const p = readP(Object.hasOwn(v, 'p') ? v.p : undefined);
  const ta = readTa(Object.hasOwn(v, 'ta') ? v.ta : undefined);
  return p && ta ? { p, ta } : null;
}

// ツッコミトレーニングと国語のデイリートレーニングの記録。p の1件の形は数学と同じ
export function readTalkRecord(v) {
  if (!isObj(v) || !Object.keys(v).every((k) => k === 'p')) return null;
  const p = readP(Object.hasOwn(v, 'p') ? v.p : undefined);
  return p && { p };
}

// 保存の文字列を read で読む。読めない記録なら null
export function readText(text, read) {
  if (typeof text !== 'string') return null;
  try {
    return read(JSON.parse(text));
  } catch {
    return null;
  }
}

export const isReadable = (text) => readText(text, readRecord) !== null;
export const isTalkReadable = (text) => readText(text, readTalkRecord) !== null;

export function parseRecord(text) {
  return readText(text, readRecord) ?? emptyRecord();
}
export function parseTalkRecord(text) {
  return readText(text, readTalkRecord) ?? emptyTalkRecord();
}

export function serializeRecord(record) {
  return JSON.stringify({ p: record.p, ta: record.ta });
}
export function serializeTalkRecord(record) {
  return JSON.stringify({ p: record.p });
}

export function parseSkin(v) {
  return v === 'dot' ? 'dot' : 'std';
}
export function parseSpeed(v) {
  return SPEEDS.some((x) => x.k === v) ? v : 'normal';
}
