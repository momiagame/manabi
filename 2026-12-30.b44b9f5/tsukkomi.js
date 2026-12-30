// ツッコミトレーニングの問題データ（1つの JSON 配列）・1回の組み立て・経験値・会話の待ち時間。
// 形と決まりの正は docs/contract.md。時計（today）と乱数（random）は引数で受け取る。
import { hasShape, isId, isText, isTexts, loadList, parseList } from './problems.js';
import { entryOf, isDue, shuffle } from './srs.js';

export const ME = '自分'; // 話す人がこの名前なら、解く人の吹き出し
const SESSION_SIZE = 10; // 1回の問題数
const OPTION_COUNT = 5;

const PROBLEM_KEYS = ['id', 'title', 'talk', 'options', 'answer', 'type', 'name', 'note'];
const TEXT_KEYS = ['title', 'type', 'name', 'note'];

const isTalk = (v) =>
  Array.isArray(v) && (v.length === 1 || v.length === 2) && v.every((x) => isTexts(x, ['who', 'text'])) && v.at(-1).who !== ME;
const isOptions = (v) => Array.isArray(v) && v.length === OPTION_COUNT && v.every((x) => isTexts(x, ['text', 'reply']));
const isAnswer = (v) => Number.isInteger(v) && v >= 0 && v < OPTION_COUNT;

export function isValidTalkProblem(p) {
  if (!hasShape(p, PROBLEM_KEYS) || !isId(p.id)) return false;
  return TEXT_KEYS.every((k) => isText(p[k])) && isTalk(p.talk) && isOptions(p.options) && isAnswer(p.answer);
}

export const parseTalkFile = (text) => parseList(text, isValidTalkProblem);
export const loadTalkProblems = (fetchFn, url) => loadList(fetchFn, url, parseTalkFile);

// ブロンズ全体の経験値
export function talkExp(record, problems) {
  return problems.reduce((e, p) => e + (entryOf(record, p.id)?.max ?? 0), 0);
}

// 復習（新しい問題があれば最大9問）→ 新しい問題（データの順）→ 早い問題（次に出す日の近い順）
export function buildTalkSession(record, problems, today, random) {
  const news = problems.filter((p) => !entryOf(record, p.id));
  const seen = problems.filter((p) => entryOf(record, p.id));
  const reviews = shuffle(seen.filter((p) => isDue(record, p, today)), random);
  const dueOf = (p) => entryOf(record, p.id).due;
  const early = seen
    .filter((p) => !entryOf(record, p.id).mastered && !isDue(record, p, today))
    .sort((a, b) => dueOf(a).localeCompare(dueOf(b)));
  const nReview = Math.max(SESSION_SIZE - 1, SESSION_SIZE - news.length);
  return [...reviews.slice(0, nReview), ...news, ...early].slice(0, SESSION_SIZE);
}

const MS_PER_CHAR = { slow: 120, normal: 80, fast: 50, fastest: 25 };

export function waitMs(text, speed) {
  return 300 + [...text].length * MS_PER_CHAR[speed];
}
