// 画面の HTML を組む部品。差し込む値は必ず逃がし、html が返したものだけをそのまま入れる。
// innerHTML へ入れる口は render の1か所だけで、Trusted Types の方針を通す。

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

// html が返す値。中身は外から読めず、JSON や物の写しで同じものを作れない。
class Html {
  #text;
  constructor(text) {
    this.#text = text;
  }
  static textOf(v) {
    return #text in v ? v.#text : null;
  }
  toString() {
    return this.#text;
  }
}

function piece(v) {
  if (typeof v === 'object' && v !== null) {
    const own = Html.textOf(v);
    if (own !== null) return own;
    if (Array.isArray(v)) return v.map(piece).join('');
  }
  return esc(v);
}

export function html(strings, ...values) {
  let out = strings[0];
  for (let i = 0; i < values.length; i++) out += piece(values[i]) + strings[i + 1];
  return new Html(out);
}

let policy;
function trusted(text) {
  if (policy === undefined) {
    const tt = globalThis.trustedTypes;
    policy = tt ? tt.createPolicy('manabi', { createHTML: (s) => s }) : null;
  }
  return policy ? policy.createHTML(text) : text;
}

// el の中身を、html が返したもので置き換える。それ以外の値は文字として入れる。
export function render(el, value) {
  const text = piece(value);
  // eslint-disable-next-line no-unsanitized/property -- html が逃がした文字列だけを入れる唯一の口
  el.innerHTML = trusted(text);
}
