// 保存（localStorage。使えないときはその場の変数だけ）。決まりは docs/contract.md「2つの画面で開いているとき」
// 「書き出しの日付と読み戻し」、ADR-0012・ADR-0014・ADR-0016。
import { RESTORED_KEY } from './backup.js';
import { KEY } from './record.js';

// 保存が無ければ null、読めないブラウザなら undefined
function readItem(k) {
  try {
    return localStorage.getItem(k);
  } catch {
    return undefined;
  }
}
// 書けたか
function writeItem(k, v) {
  try {
    localStorage.setItem(k, v);
    return true;
  } catch {
    return false;
  }
}
function testSave() {
  try {
    localStorage.setItem(KEY + '.t', '1');
    localStorage.removeItem(KEY + '.t');
    return true;
  } catch {
    return false;
  }
}
let canSave = testSave(); // 保存できなかったあとも、書けたら真に戻す

// 記録1つ分の読み書き（数学・ツッコミトレーニング・国語のデイリートレーニングと、書き出しの日付で1つずつ作る）。
// 持つのは lastText・unsaved・restored の3つだけで、record はそこから作り直す。
// onChange は、記録の値が変わった操作のあとに呼ぶ（日付には渡さない）
export function makeStore(key, { isReadable, parse, serialize }, onChange) {
  let lastText = null; // 最後に正しく読み書きできた保存の文字列（null は空の記録）
  const unsaved = []; // まだ保存できていない操作（記録を受けて書き換える関数。答えた日の日付を抱える）
  let restored = readItem(RESTORED_KEY); // 前に見た、読み戻しの印
  let record;
  // 読み直す：保存先の記録に、まだ保存できていない操作を順に当てる。
  // 前に見たあとで読み戻しがあれば、その前の操作は捨てる
  function load() {
    const mark = readItem(RESTORED_KEY);
    if (typeof mark === 'string' && mark !== restored) {
      restored = mark;
      unsaved.length = 0;
    }
    const text = readItem(key);
    if (text === null || isReadable(text)) lastText = text;
    record = parse(lastText);
    for (const op of unsaved) op(record);
  }
  // 記録が変わる操作：読み直した記録に当てて、続けて書く。書けなければ、次の操作のときに当て直す
  function change(op) {
    load();
    const before = serialize(record);
    const result = op(record);
    const text = serialize(record);
    unsaved.push(op);
    if (writeItem(key, text)) {
      lastText = text;
      unsaved.length = 0;
      if (onChange) canSave = true; // 日付が書けただけでは、保存されない知らせを消さない
    }
    if (text !== before) onChange?.();
    return result;
  }
  return {
    load,
    change,
    get record() { return record; },
    get text() { return serialize(record); },
    get saved() { return canSave && !unsaved.length; },
  };
}

// [名前, 文字列] の並びを順に全部書く。1つでも書けなければ、全部を前のままにして偽を返す
export function replaceAll(entries) {
  const old = entries.map(([k]) => [k, readItem(k)]);
  if (old.some(([, v]) => v === undefined)) return false;
  const failed = entries.findIndex(([k, v]) => !writeItem(k, v));
  if (failed < 0) {
    canSave = true;
    return true;
  }
  // 空きが足りずに戻せないことが無いよう、書いた分を先に全部消す
  const written = old.slice(0, failed);
  for (const [k] of written) localStorage.removeItem(k);
  for (const [k, v] of written) if (v !== null) writeItem(k, v);
  return false;
}

// 選んだ値1つ分の読み書き（見た目と会話の速さ）。保存できなかった値は、読み直しで戻さない
export function makeChoice(key, parse) {
  let value = parse(null);
  let saved = true;
  return {
    get value() { return value; },
    load() {
      const text = readItem(key);
      if (saved && text !== undefined) value = parse(text);
    },
    set(v) {
      value = parse(v);
      saved = writeItem(key, value);
    },
  };
}
