// キーと画面のボタンの対応（ADR-0009）。DOM に触れない。返すのは .key の data-key の字か、矢印の next・prev。

// キーの字 → ボタン
const BUTTONS = {
  __proto__: null,
  0: '0', 1: '1', 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9',
  '+': '+', '-': '−', '*': '×', '/': '÷', Backspace: '⌫', Enter: '決定',
  ArrowRight: 'next', ArrowDown: 'next', ArrowLeft: 'prev', ArrowUp: 'prev',
};
// キーの位置 → キーの字（数字と英字は CHAR で読む。ここに無い位置は、位置の名前がそのまま字の名前）
const CODES = {
  __proto__: null,
  Minus: '-', Slash: '/', NumpadAdd: '+', NumpadSubtract: '-', NumpadMultiply: '*', NumpadDivide: '/', NumpadEnter: 'Enter',
};
const CHAR = /^(Digit|Numpad|Key)(?=[\dA-Z]$)/;
// Shift つきで読む位置（日本語配列の ; と :、英語配列の = と 8）
const SHIFT_CODES = { __proto__: null, Semicolon: '+', Quote: '*', Equal: '+', Digit8: '*' };
// 日本語入力がオンのときにブラウザが渡す key（Process か、かな・全角の字）
const IME = /^(Process|[\u3000-\uffef])$/;

const charAt = (code) => CODES[code] ?? code.replace(CHAR, '');
const keyAt = ({ code, shiftKey }) => (shiftKey ? SHIFT_CODES[code] : charAt(code));

export function actionOf(e) {
  if (e.ctrlKey || e.altKey || e.metaKey) return null;
  return BUTTONS[IME.test(e.key) ? keyAt(e) : e.key] ?? null;
}

// ツッコミトレーニングと国語のデイリートレーニングの回答中のキー → 選択肢の字か、next（先へ進む・「次へ」）
const TALK_ACTIONS = {
  __proto__: null,
  1: 'A', 2: 'B', 3: 'C', 4: 'D', 5: 'E', A: 'A', B: 'B', C: 'C', D: 'D', E: 'E', ENTER: 'next',
};

export function talkActionOf(e) {
  if (e.ctrlKey || e.altKey || e.metaKey) return null;
  const key = IME.test(e.key) ? charAt(e.code) : e.key;
  if (e.shiftKey && /^\d$/.test(key)) return null;
  return TALK_ACTIONS[key.toUpperCase()] ?? null;
}
