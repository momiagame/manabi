// 数学の問題データ（1ファイル1単元、1行1問の JSON）。形を許可リストで確かめ、合わない行だけを捨てる。
// 終わりの方に、国語の問題データ（1つの JSON 配列。tsukkomi.js・units8.js）と共通の部品を置く。
// 形の正は docs/contract.md「問題データ」。

const UNIT_COUNT = 35;
const ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
// 式の部品・図の並びの入れ子の深さの上限（深い入れ子で止まらないため）。
const MAX_DEPTH = 16;

const PROBLEM_KEYS = new Set(['id', 'unit', 'type', 'lv', 'expr', 'ans', 'text', 'res', 'sol', 'x', 'fig']);

// 図の型ごとの項目と型（n＝数、s＝字、b＝真偽、l＝並び）。
const FIG_FIELDS = new Map(
  Object.entries({
    line: 'a:n',
    line2: 'a:n b:n',
    tri: 'a:n b:n',
    full: 'a:l',
    sim: 'd:l ld:l ls:l s:l',
    poly: 'a:l n:n x:n',
    rect: 'h:n w:n u:s x:s',
    square: 'a:n u:s',
    triArea: 'apex:n base:n h:n u:s',
    para: 'base:n h:n side:n u:s',
    rhombus: 'd1:n d2:n u:s',
    trap: 'bottom:n top:n h:n u:s',
    circ: 'd:n r:n x:b',
    row: 'n:n r:n w:n x:s',
    semi: 'r:n',
    box: 'a:n b:n c:n cube:b u:s x:s',
    prism3: 'a:n b:n c:n h:n',
    cyl: 'h:n r:n',
    prismS: 'h:n s:n',
    tbl: 'k:s x:l y:l',
    graph: 'a:l k:s pt:l q:s',
    grid8: 'ax:s from:n o:b to:n',
    move: 'B:n C:n ab:n bc:n ca:n m:s q:s',
    solid: 'hl:l k:s ref:s',
    tan: 'm:s p:n q:n x:s',
    sec: 'a:n r:n',
    net: 'l:n r:n',
    pyr4: 'a:n h:n s:n',
    cone: 'h:n l:n r:n',
    sph: 'r:n',
  }).map(([t, spec]) => [t, new Map(spec.split(' ').map((f) => f.split(':')))]),
);

const isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isStr = (v) => typeof v === 'string';
const hasOnly = (o, allowed) => Object.keys(o).every((k) => allowed.has(k));

function isList(v, depth) {
  if (!Array.isArray(v) || depth > MAX_DEPTH) return false;
  return v.every((x) => isNum(x) || isStr(x) || isList(x, depth + 1));
}

const KIND_CHECKS = {
  n: isNum,
  s: isStr,
  b: (v) => typeof v === 'boolean',
  l: (v) => isList(v, 0),
};

function isValidFig(f) {
  if (!isObj(f) || !isStr(f.t) || !FIG_FIELDS.has(f.t)) return false;
  const fields = FIG_FIELDS.get(f.t);
  return Object.keys(f).every((k) => k === 't' || (fields.has(k) && KIND_CHECKS[fields.get(k)](f[k])));
}

const BOX_KEYS = new Set(['b']);
const FRAC_KEYS = new Set(['f', 'w']);

// □：{b: 0 以上の整数}。番号を boxes に集める。
function isValidBox(x, boxes) {
  if (!hasOnly(x, BOX_KEYS) || !Number.isInteger(x.b) || x.b < 0) return false;
  boxes.push(x.b);
  return true;
}

// 分数・帯分数：{f: [部品, 部品]} か {f: [部品, 部品], w: 部品}。
function isValidFrac(x, boxes, depth) {
  if (!hasOnly(x, FRAC_KEYS) || !Array.isArray(x.f) || x.f.length !== 2) return false;
  if (Object.hasOwn(x, 'w') && !isValidPart(x.w, boxes, depth + 1)) return false;
  return isValidPart(x.f[0], boxes, depth + 1) && isValidPart(x.f[1], boxes, depth + 1);
}

// 式の部品を確かめ、□の番号を boxes に集める。
function isValidPart(x, boxes, depth) {
  if (isStr(x)) return true;
  if (!isObj(x) || depth > MAX_DEPTH) return false;
  return Object.hasOwn(x, 'b') ? isValidBox(x, boxes) : isValidFrac(x, boxes, depth);
}

// □の番号が 0 から ans の数−1 までをちょうど1回ずつ使う。
function boxesMatch(boxes, count) {
  if (boxes.length !== count) return false;
  const seen = new Set(boxes);
  return seen.size === count && boxes.every((b) => b < count);
}

function isValidExpr(expr, ans) {
  if (!Array.isArray(expr) || expr.length === 0) return false;
  if (!Array.isArray(ans) || !ans.every(isStr)) return false;
  const boxes = [];
  return expr.every((x) => isValidPart(x, boxes, 0)) && boxesMatch(boxes, ans.length);
}

// 任意の項目：あれば型を見る。
const OPTIONAL_CHECKS = {
  text: isStr,
  res: isStr,
  sol: (v) => Array.isArray(v) && v.length === 3 && v.every(isStr),
  x: Number.isInteger,
  fig: isValidFig,
};
const isValidOptional = (p) => Object.entries(OPTIONAL_CHECKS).every(([k, check]) => !Object.hasOwn(p, k) || check(p[k]));

// 必須の項目
const isPositiveInt = (v) => Number.isInteger(v) && v >= 1;
const isUnit = (v, unitNo) => Number.isInteger(v) && v >= 1 && v <= UNIT_COUNT && v === unitNo;
const isRequiredValid = (p, unitNo) =>
  isStr(p.id) && ID_RE.test(p.id) && isUnit(p.unit, unitNo) && isPositiveInt(p.type) && (p.lv === 1 || p.lv === 2);

function checkProblem(p, unitNo) {
  if (!isObj(p) || !hasOnly(p, PROBLEM_KEYS)) return false;
  return isRequiredValid(p, unitNo) && isValidExpr(p.expr, p.ans) && isValidOptional(p);
}

export function isValidProblem(p, unitNo) {
  try {
    return checkProblem(p, unitNo);
  } catch {
    return false;
  }
}

function parseLine(line) {
  try {
    return JSON.parse(line);
  } catch {
    return undefined;
  }
}

// 1ファイルを読む。合わない行・空行は捨て、同じ id は最初のものだけを使う。
export function parseUnitFile(text, unitNo) {
  const out = [];
  const ids = new Set();
  for (const raw of String(text).split('\n')) {
    const line = raw.trim();
    if (line === '') continue;
    const p = parseLine(line);
    if (!isValidProblem(p, unitNo) || ids.has(p.id)) continue;
    ids.add(p.id);
    out.push(p);
  }
  return out;
}

const fileName = (n) => `u${String(n).padStart(2, '0')}.json`;

async function fetchUnit(fetchFn, baseUrl, n) {
  const res = await fetchFn(new URL(fileName(n), baseUrl).href);
  if (res.status !== 200) throw new Error('unreadable');
  return parseUnitFile(await res.text(), n);
}

// 35本を読み、単元の番号順・行順に並べる。1本でも読めなければ null。
export async function loadProblems(fetchFn, baseUrl) {
  let files;
  try {
    files = await Promise.all(Array.from({ length: UNIT_COUNT }, (_, i) => fetchUnit(fetchFn, baseUrl, i + 1)));
  } catch {
    return null;
  }
  const out = [];
  const ids = new Set();
  for (const p of files.flat()) {
    if (ids.has(p.id)) continue;
    ids.add(p.id);
    out.push(p);
  }
  return out;
}

/* ===== 国語の問題データの共通の部品 ===== */
export const isText = (v) => isStr(v) && v !== '';
export const isId = (v) => isStr(v) && ID_RE.test(v);
// 決めた項目をちょうど持つか
export const hasShape = (o, keys) => isObj(o) && Object.keys(o).length === keys.length && keys.every((k) => Object.hasOwn(o, k));
export const isTexts = (o, keys) => hasShape(o, keys) && keys.every((k) => isText(o[k]));

// 1つの JSON 配列。合わない問題は捨て、同じ id は最初のものだけを使う。使える問題が無ければ null
export function parseList(text, isValid) {
  const list = parseLine(text);
  if (!Array.isArray(list)) return null;
  const ids = new Set();
  const out = [];
  for (const p of list) {
    if (!isValid(p) || ids.has(p.id)) continue;
    ids.add(p.id);
    out.push(p);
  }
  return out.length ? out : null;
}

// 1本を読む。読めなければ null
export async function loadList(fetchFn, url, parse) {
  try {
    const res = await fetchFn(url);
    return res.status === 200 ? parse(await res.text()) : null;
  } catch {
    return null;
  }
}
