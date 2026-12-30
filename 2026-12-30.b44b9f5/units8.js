// 国語のデイリートレーニングの問題データ（1つの JSON 配列）と1回の組み立て。
// 形と決まりの正は docs/contract.md。時計（today）と乱数（random）は引数で受け取る。
import { hasShape, isId, isText, isTexts, loadList, parseList } from './problems.js';
import { dealOpen, entryOf, freshByUnit, isDue, shuffle } from './srs.js';
import { UNITS8 } from './units.js';

const SESSION_SIZE = 10; // 1回の問題数
const OPTION_COUNT = 4;

const PROBLEM_KEYS = ['id', 'no', 'unit', 'title', 'passage', 'question', 'options', 'answer'];
const TEXT_KEYS = ['no', 'title', 'question'];

const isPassage = (v) => Array.isArray(v) && v.length > 0 && v.every(isText);
const isOptions = (v) => Array.isArray(v) && v.length === OPTION_COUNT && v.every((x) => isTexts(x, ['text', 'why']));
const isAnswer = (v) => Number.isInteger(v) && v >= 0 && v < OPTION_COUNT;
const isUnit = (v) => UNITS8.some((u) => u.n === v);

export function isValidUnits8Problem(p) {
  if (!hasShape(p, PROBLEM_KEYS) || !isId(p.id) || !isUnit(p.unit)) return false;
  return TEXT_KEYS.every((k) => isText(p[k])) && isPassage(p.passage) && isOptions(p.options) && isAnswer(p.answer);
}

export const parseUnits8File = (text) => parseList(text, isValidUnits8Problem);
export const loadUnits8Problems = (fetchFn, url) => loadList(fetchFn, url, parseUnits8File);

// 8つの単元を、はじめから開いている1単元ずつの列とみなして配る
const COLUMNS = UNITS8.map((u) => ({ open: [u.n] }));

// 復習（最大9問）を先に、単元を巡って選んだ新しい問題を後に出す。枠が余れば残りの復習で埋める
export function buildUnits8Session(record, problems, today, random) {
  const reviews = shuffle(problems.filter((p) => entryOf(record, p.id) && isDue(record, p, today)), random);
  const nReview = Math.min(reviews.length, SESSION_SIZE - 1);
  const news = dealOpen(COLUMNS, freshByUnit(record, problems), SESSION_SIZE - nReview, random);
  return reviews.slice(0, SESSION_SIZE - news.length).concat(shuffle(news, random));
}
