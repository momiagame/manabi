// 図（型ごとにコードで描く）。元の版の figure() と同じ SVG を返す。数値と単位の字は20（図の座標での大きさ）。
// hl が true のときは、答えの三角形・辺・面に色を付ける（式にならない型の不正解のとき）。
// 図の字はすべて html で逃がす。形の合わない値で計算が止まったときは、図を出さない。
import { html } from './html.js';

const ST = html`stroke="#1d1d1f" stroke-width="2" fill="none"`;
const DASH = html`stroke="#1d1d1f" stroke-dasharray="5 4"`;
const DSH = html`${DASH} fill="none"`;
const THIN = html`stroke="#1d1d1f" stroke-width="1"`;
// 立体の見取図：奥行き1あたりの画面上のずれ
const OB = [0.5, -0.35];

// Math.min・Math.max と同じ結果を、引数の展開を使わずに返す（並びが長くても止まらない）。
function extreme(list, pick) {
  let m = pick === 'max' ? -Infinity : Infinity;
  for (const v of list) {
    const n = +v;
    if (Number.isNaN(n)) return NaN;
    if (pick === 'max' ? n > m : n < m) m = n;
  }
  return m;
}
const maxOf = (list) => extreme(list, 'max');
const minOf = (list) => extreme(list, 'min');

function T(x, y, s, a = 'middle', cls = '') {
  const c = cls ? html` class="${cls}"` : '';
  return html`<text${c} x="${x}" y="${y}" font-size="20" text-anchor="${a}" fill="#1d1d1f">${String(s)}</text>`;
}
// 線に重なりやすい字は、地の色の縁取りを付けて読めるようにする
const Th = (x, y, s, a = 'middle') => T(x, y, s, a, 'halo');

const unitOf = (f) => f.u || 'cm';
const deg = (a) => (a * Math.PI) / 180;
const pts = (list) => list.map((v) => v.join(',')).join(' ');
const dot = (x, y) => html`<circle cx="${x}" cy="${y}" r="3" fill="#1d1d1f"/>`;
// a は数学の向きの角（反時計回り）
const pol = (cx, cy, r, a) => [cx + r * Math.cos(deg(a)), cy - r * Math.sin(deg(a))];
const ln = (p, q, d, cls) => html`<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" ${d ? DASH : ST}${cls ? html` class="${cls}"` : ''}/>`;

function arcP(cx, cy, r, a0, a1) {
  const [x0, y0] = pol(cx, cy, r, a0);
  const [x1, y1] = pol(cx, cy, r, a1);
  return html`<path d="M${x0},${y0} A${r},${r} 0 ${a1 - a0 > 180 ? 1 : 0} 0 ${x1},${y1}" ${ST} stroke-width="1.5"/>`;
}

// 角の字：頂点 V から単位ベクトル (ux,uy) の向きへ、角 ang（度）の2辺に字が触れない距離に置く（mn より近づけない）
function angLabel(V, ux, uy, ang, s, mn = 0, cls = '') {
  const w = String(s).length * 11;
  const d = Math.max(mn, Math.min(Math.hypot(w / 2, 8) / Math.sin(deg(Math.min(ang, 179)) / 2) + 8, 95));
  return T(V[0] + ux * d, V[1] + uy * d + 7, s, 'middle', cls);
}
const angH = (V, ux, uy, ang, s, mn) => angLabel(V, ux, uy, ang, s, mn, 'halo');

function unit(a, b) {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
}

// 頂点 V で、V→p と V→q のあいだの角に弧を描く（画面の座標）。cls を付けると色を付けられる
function arcAt(V, p, q, r, cls) {
  let a1 = Math.atan2(p[1] - V[1], p[0] - V[0]);
  let a2 = Math.atan2(q[1] - V[1], q[0] - V[0]);
  let d = a2 - a1;
  while (d <= -Math.PI) d += 2 * Math.PI;
  while (d > Math.PI) d -= 2 * Math.PI;
  if (d < 0) {
    [a1, a2] = [a2, a1];
  }
  return html`<path d="M${V[0] + r * Math.cos(a1)},${V[1] + r * Math.sin(a1)} A${r},${r} 0 0 1 ${V[0] + r * Math.cos(a2)},${V[1] + r * Math.sin(a2)}" ${ST} stroke-width="1.5"${cls ? html` class="${cls}"` : ''}/>`;
}

function bis(V, p, q) {
  const e1 = unit(V, p);
  const e2 = unit(V, q);
  const x = e1[0] + e2[0];
  const y = e1[1] + e2[1];
  const l = Math.hypot(x, y);
  return [x / l, y / l];
}

function right(V, p, q, s = 10) {
  const e1 = unit(V, p);
  const e2 = unit(V, q);
  return html`<polyline points="${V[0] + s * e1[0]},${V[1] + s * e1[1]} ${V[0] + s * (e1[0] + e2[0])},${V[1] + s * (e1[1] + e2[1])} ${V[0] + s * e2[0]},${V[1] + s * e2[1]}" fill="none" stroke="#1d1d1f" stroke-width="1.5"/>`;
}

// 中身の点から枠を決める（画面の側がさらに詰める）
function wrap(list, body) {
  const xs = list.map((p) => p[0]);
  const ys = list.map((p) => p[1]);
  const x0 = minOf(xs) - 60;
  const y0 = minOf(ys) - 40;
  return html`<svg class="fig" viewBox="${x0} ${y0} ${maxOf(xs) - x0 + 60} ${maxOf(ys) - y0 + 45}">${body}</svg>`;
}

const prj = (k) => (v) => [(v[0] + v[1] * OB[0]) * k, (-v[2] + v[1] * OB[1]) * k];
const lab = (f, key, v) => (f.x === key ? 'x' : v + unitOf(f));
const centroid = (t) => [(t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3];

/* ===== 単元16 の線と三角形 ===== */
function lineArc(cx, cy, r0, a0, a1) {
  const p = (a) => [cx + r0 * Math.cos((a * Math.PI) / 180), cy - r0 * Math.sin((a * Math.PI) / 180)];
  const [x0, y0] = p(a0);
  const [x1, y1] = p(a1);
  return html`<path d="M${x0},${y0} A${r0},${r0} 0 0 0 ${x1},${y1}" ${ST} stroke-width="1.5"/>`;
}

function figLine(f) {
  const cx = 160, cy = 150, r = 120, rad = ((180 - f.a) * Math.PI) / 180;
  const ex = cx + r * Math.cos(rad), ey = cy - r * Math.sin(rad);
  const m = 180 - f.a;
  return html`<svg class="fig" viewBox="0 0 320 180"><line x1="10" y1="${cy}" x2="310" y2="${cy}" ${ST}/><line x1="${cx}" y1="${cy}" x2="${ex}" y2="${ey}" ${ST}/>
      ${lineArc(cx, cy, 28, m, 180)}${lineArc(cx, cy, 40, 0, m)}
      ${T(cx + 58 * Math.cos((((m + 180) / 2) * Math.PI) / 180), cy - 58 * Math.sin((((m + 180) / 2) * Math.PI) / 180) + 7, f.a + '°')}
      ${T(cx + 62 * Math.cos(((m / 2) * Math.PI) / 180), cy - 62 * Math.sin(((m / 2) * Math.PI) / 180) + 7, 'x')}</svg>`;
}

function figTri(f) {
  const A = [40, 200], AB = 230, a = (f.a * Math.PI) / 180, b = (f.b * Math.PI) / 180, c = Math.PI - a - b;
  const AC = (AB * Math.sin(b)) / Math.sin(c), C = [A[0] + AC * Math.cos(a), A[1] - AC * Math.sin(a)], Bp = [A[0] + AB, A[1]];
  // 角の字は、角の二等分線の上で、字が2辺に触れない距離に置く（角が小さいほど頂点から離す）
  const BC = (AB * Math.sin(a)) / Math.sin(c), per = AB + AC + BC;
  const I = [(BC * A[0] + AC * Bp[0] + AB * C[0]) / per, (BC * A[1] + AC * Bp[1] + AB * C[1]) / per];
  const L = (V, ang, s) => {
    const w = s.length * 11, d = Math.hypot(w / 2, 8) / Math.sin(ang / 2) + 8, n = Math.hypot(I[0] - V[0], I[1] - V[1]);
    return T(V[0] + ((I[0] - V[0]) / n) * d, V[1] + ((I[1] - V[1]) / n) * d + 7, s);
  };
  return html`<svg class="fig" viewBox="0 0 310 225"><polygon points="${String(A)} ${String(Bp)} ${String(C)}" ${ST}/>
      ${L(A, a, f.a + '°')}${L(Bp, b, f.b + '°')}${L(C, c, 'x')}</svg>`;
}

/* ===== 面積の図。長さは値に合わせて縮め（1めもりは最大30）、単位は f.u（無ければ cm） ===== */
const sc = (w, hh) => Math.min(230 / w, 150 / hh, 30);
const sq = (x, y) => html`<rect x="${x}" y="${y}" width="10" height="10" fill="none" stroke="#1d1d1f"/>`;
const svg = (b) => html`<svg class="fig" viewBox="0 0 360 260">${b}</svg>`;

function figRect(f) {
  const u = unitOf(f);
  const square = f.t === 'square';
  const w = square ? f.a : f.w, hh = square ? f.a : f.h, s = sc(w, hh), x0 = 70, y0 = 20;
  return svg(html`<rect x="${x0}" y="${y0}" width="${w * s}" height="${hh * s}" ${ST}/>
      ${square ? '' : T(x0 - 8, y0 + (hh * s) / 2 + 7, f.x === 'h' ? 'x' : hh + u, 'end')}${T(x0 + (w * s) / 2, y0 + hh * s + 25, f.x === 'w' ? 'x' : w + u)}`);
}

function figTriArea(f) {
  const u = unitOf(f);
  // apex は頂点の横の位置（底辺の左端から、底辺と同じめもり）。0 なら直角三角形、底辺より大きければ高さが外に出る
  const ap = f.apex === undefined ? f.base * 0.32 : f.apex, s = sc(Math.max(f.base, ap), f.h), x0 = 40, y0 = 20 + f.h * s;
  const bx = x0 + f.base * s, ax = x0 + ap * s, ay = y0 - f.h * s;
  const out = ap > f.base, isRight = ap === 0;
  return svg(html`<polygon points="${x0},${y0} ${bx},${y0} ${ax},${ay}" ${ST}/>
      ${isRight ? '' : html`<line x1="${ax}" y1="${ay}" x2="${ax}" y2="${y0}" ${DASH}/>`}${out ? html`<line x1="${bx}" y1="${y0}" x2="${ax}" y2="${y0}" ${DASH}/>` : ''}
      ${sq(out ? ax - 10 : ax, y0 - 10)}
      ${T((x0 + bx) / 2, y0 + 25, f.base + u)}${isRight ? T(ax - 8, (ay + y0) / 2 + 7, f.h + u, 'end') : T(ax + 8, (ay + y0) / 2 + (out ? 7 : 22), f.h + u, 'start')}`);
}

function figPara(f) {
  const u = unitOf(f);
  // side があれば斜めの辺の長さも見せる（面積には使わない長さ）
  const off = f.side ? Math.sqrt(f.side * f.side - f.h * f.h) : Math.max(1.5, f.h * 0.4);
  const s = sc(f.base + off, f.h), x0 = f.side ? 80 : 30, y0 = 20 + f.h * s, ty = y0 - f.h * s, tx = x0 + off * s;
  return svg(html`<polygon points="${x0},${y0} ${x0 + f.base * s},${y0} ${tx + f.base * s},${ty} ${tx},${ty}" ${ST}/>
      <line x1="${tx}" y1="${ty}" x2="${tx}" y2="${y0}" ${DASH}/>${sq(tx, y0 - 10)}
      ${T(x0 + (f.base * s) / 2, y0 + 25, f.base + u)}${T(tx + 8, (ty + y0) / 2 + 7, f.h + u, 'start')}${f.side ? T((x0 + tx) / 2 - 10, (ty + y0) / 2 + 7, f.side + u, 'end') : ''}`);
}

// 寸法線（端に短い線）
function dim(x1, y1, x2, y2) {
  const v = x1 === x2;
  const ends = [[x1, y1], [x2, y2]].map(([x, y]) =>
    v ? html`<line x1="${x - 5}" y1="${y}" x2="${x + 5}" y2="${y}" ${THIN}/>` : html`<line x1="${x}" y1="${y - 5}" x2="${x}" y2="${y + 5}" ${THIN}/>`,
  );
  return html`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${THIN}/>${ends}`;
}

function figRhombus(f) {
  const u = unitOf(f);
  // 対角線の長さは、図の外に引いた寸法線で端から端までを示す
  const s = sc(f.d1, f.d2), x0 = 90, y0 = 20, cx = x0 + (f.d1 * s) / 2, cy = y0 + (f.d2 * s) / 2, rx = x0 + f.d1 * s, by = y0 + f.d2 * s;
  return svg(html`<polygon points="${x0},${cy} ${cx},${y0} ${rx},${cy} ${cx},${by}" ${ST}/>
      <line x1="${x0}" y1="${cy}" x2="${rx}" y2="${cy}" ${DASH}/><line x1="${cx}" y1="${y0}" x2="${cx}" y2="${by}" ${DASH}/>
      ${dim(x0, by + 14, rx, by + 14)}${dim(x0 - 14, y0, x0 - 14, by)}
      ${T(cx, by + 40, f.d1 + u)}${T(x0 - 24, cy + 7, f.d2 + u, 'end')}`);
}

function figTrap(f) {
  const u = unitOf(f);
  const s = sc(f.bottom, f.h), x0 = 30, y0 = 38 + f.h * s, bx = x0 + f.bottom * s;
  const tx0 = x0 + (f.bottom - f.top) * 0.33 * s, tx1 = tx0 + f.top * s, ty = y0 - f.h * s;
  return svg(html`<polygon points="${x0},${y0} ${bx},${y0} ${tx1},${ty} ${tx0},${ty}" ${ST}/>
      <line x1="${tx0}" y1="${ty}" x2="${tx0}" y2="${y0}" ${DASH}/>${sq(tx0, y0 - 10)}
      ${T((tx0 + tx1) / 2, ty - 9, f.top + u)}${T((x0 + bx) / 2, y0 + 25, f.bottom + u)}${T(tx0 + 8, (ty + y0) / 2 + 7, f.h + u, 'start')}`);
}

/* ===== 単元16・18・19・25・26 の図 ===== */
function figLines(f) {
  // 点から出る線。line2 は一直線の上に右から a・x・b、full は一回転で a の角を順に置いたあとが x
  const line2 = f.t === 'line2', cx = 170, cy = 150, r = line2 ? 135 : 115, vals = line2 ? [f.a, null, f.b] : [...f.a, null];
  const total = line2 ? 180 : 360, xv = total - vals.reduce((s, v) => s + (v || 0), 0), start = line2 ? 0 : 15, b = [start];
  vals.forEach((v) => b.push(b[b.length - 1] + (v === null ? xv : v)));
  const o = [line2 ? ln([cx - r, cy], [cx + r, cy]) : ''];
  for (const t of line2 ? b.slice(1, -1) : b.slice(0, -1)) o.push(ln([cx, cy], pol(cx, cy, r, t)));
  vals.forEach((v, i) => {
    const m = (b[i] + b[i + 1]) / 2;
    o.push(arcP(cx, cy, i % 2 ? 34 : 24, b[i], b[i + 1]), angLabel([cx, cy], Math.cos(deg(m)), -Math.sin(deg(m)), b[i + 1] - b[i], v === null ? 'x' : v + '°', line2 ? 50 : 58));
  });
  return html`<svg class="fig" viewBox="0 0 340 300">${o}${line2 ? '' : dot(cx, cy)}</svg>`;
}

function figPoly(f) {
  // 角を順に回りながら辺を1ずつ置き、最後の2辺の長さで閉じる。n だけなら正多角形で、角の字は出さない
  const n = f.n || f.a.length, A = f.a || Array(n).fill((180 * (n - 2)) / n);
  let th = 0;
  const dirs = A.map((a, k) => {
    if (k) th += 180 - a;
    return [Math.cos(deg(th)), Math.sin(deg(th))];
  });
  const S = dirs.slice(0, n - 2).reduce((s, d) => [s[0] + d[0], s[1] + d[1]], [0, 0]), [ux1, uy1] = dirs[n - 2], [ux2, uy2] = dirs[n - 1], det = ux1 * uy2 - ux2 * uy1;
  const L = Array(n - 2).fill(1).concat([(-S[0] * uy2 + S[1] * ux2) / det, (-ux1 * S[1] + uy1 * S[0]) / det]);
  let V = [[0, 0]];
  for (let k = 0; k < n - 1; k++) V.push([V[k][0] + L[k] * dirs[k][0], V[k][1] + L[k] * dirs[k][1]]);
  const xs = V.map((v) => v[0]), ys = V.map((v) => v[1]), mnx = minOf(xs), mxy = maxOf(ys);
  const s = Math.min(240 / (maxOf(xs) - mnx), 190 / (mxy - minOf(ys)));
  V = V.map(([x, y]) => [40 + (x - mnx) * s, 20 + (mxy - y) * s]);
  const o = [html`<polygon points="${pts(V)}" ${ST}/>`];
  if (f.a) {
    V.forEach((v, k) => {
      const [bx, by] = bis(v, V[(k + n - 1) % n], V[(k + 1) % n]);
      o.push(angLabel(v, bx, by, A[k], k === f.x ? 'x' : A[k] + '°'));
    });
  }
  return html`<svg class="fig" viewBox="0 0 320 250">${o}</svg>`;
}

function figCirc(f) {
  const u = unitOf(f);
  // d があれば直径、なければ半径を引いて長さを見せる（f.x なら長さの代わりに x）
  const R = 90, cx = 150, cy = 110;
  const o = [html`<circle cx="${cx}" cy="${cy}" r="${R}" ${ST}/>${dot(cx, cy)}`];
  if (f.d !== undefined) {
    o.push(ln([cx - R, cy], [cx + R, cy]), T(cx, cy - 12, f.x ? 'x' : f.d + u));
  } else {
    const e = pol(cx, cy, R, 30);
    o.push(ln([cx, cy], e), T((cx + e[0]) / 2 - 6, (cy + e[1]) / 2 - 8, f.r + u, 'end'));
  }
  return html`<svg class="fig" viewBox="0 0 300 220">${o}</svg>`;
}

function figRow(f) {
  // 同じ円 n 個が長方形にぴったり並ぶ。左の円に上向きの半径（長さは長方形の上）、下に長方形の横の長さ
  const n = f.n, R = Math.min(150 / n, 60), x0 = 20, y0 = 20, w = 2 * R * n, cy = y0 + R;
  const o = [html`<rect x="${x0}" y="${y0}" width="${w}" height="${2 * R}" ${ST}/>`];
  for (let i = 0; i < n; i++) o.push(html`<circle cx="${x0 + R + 2 * R * i}" cy="${cy}" r="${R}" ${ST}/>`);
  o.push(dot(x0 + R, cy), ln([x0 + R, cy], [x0 + R, y0]), T(x0 + R, y0 - 10, lab(f, 'r', f.r)));
  const yd = y0 + 2 * R + 14;
  o.push(html`<line x1="${x0}" y1="${yd}" x2="${x0 + w}" y2="${yd}" ${THIN}/><line x1="${x0}" y1="${yd - 5}" x2="${x0}" y2="${yd + 5}" ${THIN}/><line x1="${x0 + w}" y1="${yd - 5}" x2="${x0 + w}" y2="${yd + 5}" ${THIN}/>`, T(x0 + w / 2, yd + 26, lab(f, 'w', f.w)));
  return html`<svg class="fig" viewBox="0 -20 ${w + 40} ${2 * R + 100}">${o}</svg>`;
}

function figSemi(f) {
  const u = unitOf(f);
  const R = 110, cx = 140, cy = 140, e = pol(cx, cy, R, 60);
  return html`<svg class="fig" viewBox="0 0 280 170"><path d="M${cx - R},${cy} A${R},${R} 0 0 1 ${cx + R},${cy} Z" ${ST}/>${dot(cx, cy)}${ln([cx, cy], e)}${T((cx + e[0]) / 2 + 10, (cy + e[1]) / 2 + 14, f.r + u, 'start')}</svg>`;
}

function figBox(f) {
  // 直方体：a 横・b 奥行き（たて）・c 高さ。見えない辺は点線。立方体は1辺だけ長さを見せる
  const k = Math.min(220 / (f.a + f.b * OB[0]), 170 / (f.c - f.b * OB[1]), 30), p = prj(k), a = f.a, b = f.b, c = f.c;
  const A = p([0, 0, c]), B = p([a, 0, c]), C = p([a, b, c]), D = p([0, b, c]), E = p([0, 0, 0]), F = p([a, 0, 0]), G = p([a, b, 0]), H = p([0, b, 0]);
  const o = [[A, B], [B, C], [C, D], [D, A], [E, F], [F, G], [A, E], [B, F], [C, G]].map((e) => ln(...e));
  o.push([[D, H], [E, H], [G, H]].map((e) => ln(...e, 1)));
  o.push(T((E[0] + F[0]) / 2, E[1] + 26, lab(f, 'a', a)));
  if (!f.cube) o.push(T(E[0] - 8, (A[1] + E[1]) / 2 + 7, lab(f, 'c', c), 'end'), T((F[0] + G[0]) / 2 + 10, (F[1] + G[1]) / 2 + 16, lab(f, 'b', b), 'start'));
  return wrap([A, B, C, D, E, F, G, H], o);
}

function figPrism3(f) {
  const u = unitOf(f);
  // 三角柱（立てた形）：底面は直角三角形で、直角をはさむ辺が a（手前）と b（右の奥行き）。c があれば斜めの辺の長さも見せる
  const a = f.a, b = f.b, h = f.h, k = Math.min(220 / (a + b * OB[0]), 170 / (h - b * OB[1]), 30), p = prj(k);
  const P0 = p([0, 0, 0]), P1 = p([a, 0, 0]), P2 = p([a, b, 0]), Q0 = p([0, 0, h]), Q1 = p([a, 0, h]), Q2 = p([a, b, h]);
  const o = [[P0, P1], [P1, P2], [Q0, Q1], [Q1, Q2], [Q2, Q0], [P0, Q0], [P1, Q1], [P2, Q2]].map((e) => ln(...e));
  o.push(ln(P0, P2, 1), right(P1, P0, P2, 9));
  o.push(T((P0[0] + P1[0]) / 2, P0[1] + 26, a + u), T((P1[0] + P2[0]) / 2 + 10, (P1[1] + P2[1]) / 2 + 16, b + u, 'start'), T(P0[0] - 8, (P0[1] + Q0[1]) / 2 + 7, h + u, 'end'));
  if (f.c) o.push(T((Q0[0] + Q2[0]) / 2 - 8, (Q0[1] + Q2[1]) / 2 - 8, f.c + u, 'end'));
  return wrap([P0, P1, P2, Q0, Q1, Q2], o);
}

function figCyl(f) {
  const u = unitOf(f);
  const k = Math.min(110 / f.r, 170 / f.h, 30), rx = f.r * k, ry = rx * 0.32, cx = 0, top = 0, bot = f.h * k;
  const o = html`<ellipse cx="${cx}" cy="${top}" rx="${rx}" ry="${ry}" ${ST}/><path d="M${cx - rx},${bot} A${rx},${ry} 0 0 0 ${cx + rx},${bot}" ${ST}/><path d="M${cx - rx},${bot} A${rx},${ry} 0 0 1 ${cx + rx},${bot}" ${DSH}/>${ln([cx - rx, top], [cx - rx, bot])}${ln([cx + rx, top], [cx + rx, bot])}${dot(cx, top)}${ln([cx, top], [cx + rx, top])}${Th(cx + rx / 2, top - 8, f.r + u)}${T(cx + rx + 8, (top + bot) / 2 + 7, f.h + u, 'start')}`;
  return wrap([[cx - rx, top - ry], [cx + rx, bot + ry]], o);
}

function figPrismS(f) {
  const u = unitOf(f);
  // 底面積だけを見せる角柱（五角柱の形）。底面に色を敷き、底面積を下に書く
  const Q = [[0, 0], [4, 0], [5, 2], [2.5, 3.6], [-0.5, 2]], p = prj(28), hz = 5;
  const bt = Q.map((q) => p([q[0], q[1], 0])), tp = Q.map((q) => p([q[0], q[1], hz]));
  const o = [html`<polygon points="${pts(bt)}" fill="#e6e6e3" stroke="none"/><polygon points="${pts(tp)}" ${ST}/>`];
  o.push([[0, 1], [1, 2], [4, 0]].map(([i, j]) => ln(bt[i], bt[j])), [[2, 3], [3, 4]].map(([i, j]) => ln(bt[i], bt[j], 1)));
  o.push([0, 1, 2, 4].map((i) => ln(bt[i], tp[i])), ln(bt[3], tp[3], 1));
  o.push(T((bt[0][0] + bt[1][0]) / 2 + 20, bt[0][1] + 28, '底面積 ' + f.s + u + '²'), T(bt[2][0] + 8, (bt[2][1] + tp[2][1]) / 2 + 7, f.h + u, 'start'));
  return wrap([...bt, ...tp], o);
}

// 正方形を8つの合同な三角形に分ける並び。from の三角形に薄い色を敷く
const G8 = [[[0, 0], [0, -2], [-2, -2]], [[0, 0], [-2, -2], [-2, 0]], [[0, 0], [-2, 0], [-2, 2]], [[0, 0], [-2, 2], [0, 2]], [[0, 0], [0, 2], [2, 2]], [[0, 0], [2, 2], [2, 0]], [[0, 0], [2, 0], [2, -2]], [[0, 0], [2, -2], [0, -2]]];
const G8_AXES = new Map(Object.entries({ v: [[0, -2.6], [0, 2.6]], h: [[-2.6, 0], [2.6, 0]], d1: [[-2.5, -2.5], [2.5, 2.5]], d2: [[2.5, -2.5], [-2.5, 2.5]] }));

function figGrid8(f, hl) {
  const s = 50, cx = 160, cy = 125, N = '①②③④⑤⑥⑦⑧';
  const q = (v) => [cx + v[0] * s, cy + v[1] * s];
  const o = G8.map((t, i) => {
    const P = t.map(q), g = [(P[0][0] + P[1][0] + P[2][0]) / 3, (P[0][1] + P[1][1] + P[2][1]) / 3];
    return html`<polygon points="${pts(P)}" stroke="#1d1d1f" stroke-width="2" fill="${i + 1 === f.from ? '#e6e6e3' : 'none'}"${hl && i + 1 === f.to ? html` class="hl"` : ''}/>${T(g[0], g[1] + 7, N[i])}`;
  });
  if (f.ax && G8_AXES.has(f.ax)) {
    const e = G8_AXES.get(f.ax).map(q);
    o.push(html`<line x1="${e[0][0]}" y1="${e[0][1]}" x2="${e[1][0]}" y2="${e[1][1]}" stroke="#1d1d1f" stroke-width="3.5"/>`, T(e[0][0] + (f.ax === 'h' ? -14 : 14), e[0][1] + (f.ax === 'h' ? 7 : 4), 'ℓ'));
  }
  if (f.o) o.push(dot(cx, cy), T(cx + 14, cy - 6, 'O', 'start'));
  return html`<svg class="fig" viewBox="0 0 320 250">${o}</svg>`;
}

// △ABC の頂点（B を原点・C を右に置き、A は3辺の長さか、2辺と B か C の角から作る）
function moveApex(f) {
  if (f.B !== undefined) return [f.ab * Math.cos(deg(f.B)), f.ab * Math.sin(deg(f.B))];
  if (f.C !== undefined) return [f.bc - f.ca * Math.cos(deg(f.C)), f.ca * Math.sin(deg(f.C))];
  const Ax = (f.ab * f.ab - f.ca * f.ca + f.bc * f.bc) / (2 * f.bc);
  return [Ax, Math.sqrt(f.ab * f.ab - Ax * Ax)];
}

// 移し方（tr 平行移動・ref 対称移動・rot 点対称・ほかは90°回転）
function moveTransform(f, mx, mn, mid) {
  if (f.m === 'tr') return { O: null, ax: null, tf: (v) => [v[0] + mx - mn + 60, v[1] + 30] };
  if (f.m === 'ref') {
    const ax = mx + 45;
    return { O: null, ax, tf: (v) => [2 * ax - v[0], v[1]] };
  }
  if (f.m === 'rot') {
    const O = [mx + 40, mid];
    return { O, ax: null, tf: (v) => [2 * O[0] - v[0], 2 * O[1] - v[1]] };
  }
  const O = [mx + 60, mid];
  return { O, ax: null, tf: (v) => [O[0] - (v[1] - O[1]), O[1] + (v[0] - O[0])] };
}

function triWithNames(t, nm) {
  const g = centroid(t);
  const names = t.map((v, i) => {
    const e = unit(g, v);
    return T(v[0] + e[0] * 18, v[1] + e[1] * 18 + 7, nm[i]);
  });
  return html`<polygon points="${pts(t)}" ${ST}/>${names}`;
}

// 辺の長さの字（三角形の外側、辺の中点から離して置く）
function sideLabel(g, p, q, w) {
  const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], e = unit(g, m), d = 10 + Math.abs(e[0]) * w.length * 5.5 + Math.abs(e[1]) * 10;
  return T(m[0] + e[0] * d, m[1] + e[1] * d + 7, w);
}

const MOVE_SIDES = new Map(Object.entries({ DE: [0, 1], EF: [1, 2], DF: [0, 2] }));

function moveMarks(f, src, img, hl) {
  const u = unitOf(f);
  if (f.q.length === 2) {
    const [i, j] = MOVE_SIDES.get(f.q), g = centroid(src);
    const o = [[0, 1, f.ab], [1, 2, f.bc], [0, 2, f.ca]].map(([a, b, v]) => sideLabel(g, src[a], src[b], String(v + u)));
    if (hl) o.push(ln(src[i], src[j], 0, 'hl'), ln(img[i], img[j], 0, 'hl'));
    return o;
  }
  const i = 'DEF'.indexOf(f.q), a = (i + 1) % 3, b = (i + 2) % 3, val = f.B !== undefined ? f.B : f.C, [ux, uy] = bis(src[i], src[a], src[b]);
  return [arcAt(src[i], src[a], src[b], 22, hl ? 'hl' : ''), arcAt(img[i], img[a], img[b], 22, hl ? 'hl' : ''), angLabel(src[i], ux, uy, val, val + '°', 38)];
}

function moveArrow(p, q) {
  const e = unit(p, q), n = [-e[1], e[0]], h = [q[0] - e[0] * 20, q[1] - e[1] * 20];
  return html`<line x1="${p[0] + e[0] * 20}" y1="${p[1] + e[1] * 20}" x2="${h[0]}" y2="${h[1]}" stroke="#1d1d1f" stroke-width="1.5"/><polygon points="${h[0]},${h[1]} ${h[0] - e[0] * 10 + n[0] * 5},${h[1] - e[1] * 10 + n[1] * 5} ${h[0] - e[0] * 10 - n[0] * 5},${h[1] - e[1] * 10 - n[1] * 5}" fill="#1d1d1f"/>`;
}

function figMove(f, hl) {
  // △ABC（左）と、移した△DEF
  const k = 24, [Ax, Ay] = moveApex(f);
  const src = [[Ax * k, -Ay * k], [0, 0], [f.bc * k, 0]];
  const xs = src.map((v) => v[0]), mx = maxOf(xs), mn = minOf(xs), mid = (-Ay * k) / 2;
  const { O, ax, tf } = moveTransform(f, mx, mn, mid);
  const img = src.map(tf), all = [...src, ...img];
  const o = [triWithNames(src, ['A', 'B', 'C']), triWithNames(img, ['D', 'E', 'F']), moveMarks(f, src, img, hl)];
  if (ax !== null) {
    const ys = all.map((v) => v[1]);
    o.push(html`<line x1="${ax}" y1="${minOf(ys) - 25}" x2="${ax}" y2="${maxOf(ys) + 20}" ${ST}/>`, T(ax + 10, minOf(ys) - 16, 'ℓ', 'start'));
  }
  if (O) o.push(dot(O[0], O[1]), T(O[0] + 8, O[1] - 8, 'O', 'start'));
  if (f.m === 'tr') o.push(moveArrow(src[0], img[0]));
  return wrap(all, o);
}

// 直方体ABCD-EFGH（上の面がABCD）か三角柱ABC-DEF（上の面がABC）
const SOLID_BOX = { V3: { A: [0, 0, 3], B: [6, 0, 3], C: [6, 4, 3], D: [0, 4, 3], E: [0, 0, 0], F: [6, 0, 0], G: [6, 4, 0], H: [0, 4, 0] }, hide: 'H', Es: ['AB', 'BC', 'CD', 'DA', 'EF', 'FG', 'GH', 'HE', 'AE', 'BF', 'CG', 'DH'] };
const SOLID_PRISM = { V3: { A: [0, 0, 4], B: [6, 0, 4], C: [2, 4.5, 4], D: [0, 0, 0], E: [6, 0, 0], F: [2, 4.5, 0] }, hide: 'F', Es: ['AB', 'BC', 'CA', 'DE', 'EF', 'FD', 'AD', 'BE', 'CF'] };

function solidEdge(V, e, f, H, hl, hide) {
  const on = hl && H.includes(e), w = e === f.ref ? 4.5 : e.includes(hide) ? 1.5 : 2;
  return html`<line x1="${V[e[0]][0]}" y1="${V[e[0]][1]}" x2="${V[e[1]][0]}" y2="${V[e[1]][1]}" stroke="#1d1d1f" stroke-width="${w}"${e.includes(hide) ? html` stroke-dasharray="5 4"` : ''}${on ? html` class="hl"` : ''}/>`;
}

function figSolid(f, hl) {
  // ref の辺は太く、面は薄い色。hl のときは答えの辺・面に色を付ける
  const { V3, hide, Es } = f.k === 'box' ? SOLID_BOX : SOLID_PRISM, p = prj(34);
  const V = {};
  Object.keys(V3).forEach((n) => (V[n] = p(V3[n])));
  const face = (nm, fill, cls) => html`<polygon points="${[...nm].map((c) => V[c].join(',')).join(' ')}" fill="${fill}" stroke="none"${cls ? html` class="${cls}"` : ''}/>`;
  const H = f.hl || [];
  const o = [];
  if (f.ref.length > 2) o.push(face(f.ref, '#e6e6e3'));
  if (hl) H.filter((x) => x.length > 2).forEach((x) => o.push(face(x, 'none', 'hlf')));
  o.push(Es.map((e) => solidEdge(V, e, f, H, hl, hide)));
  const list = Object.values(V), g = [list.reduce((s, v) => s + v[0], 0) / list.length, list.reduce((s, v) => s + v[1], 0) / list.length];
  Object.keys(V).forEach((n) => {
    if (n === hide) {
      o.push(Th(V[n][0] + 8, V[n][1] - 8, n, 'start'));
      return;
    }
    const e = unit(g, V[n]);
    o.push(T(V[n][0] + e[0] * 18, V[n][1] + e[1] * 18 + 7, n));
  });
  return wrap(list, o);
}

function tanTwo(f, R, O) {
  const d = R / Math.sin(deg(f.p / 2)), th = 90 - f.p / 2, A = [R * Math.cos(deg(th)), -R * Math.sin(deg(th))], B = [A[0], -A[1]], P = [d, 0];
  const o = [ln(O, A), ln(O, B), ln(P, A), ln(P, B), right(A, O, P), right(B, O, P), arcAt(P, A, B, 24), arcAt(O, A, B, 20)];
  o.push(angH(P, -1, 0, f.p, f.x === 'P' ? 'x' : f.p + '°', 40), angH(O, 1, 0, 180 - f.p, f.x === 'O' ? 'x' : 180 - f.p + '°', 48));
  o.push(T(-10, 7, 'O', 'end'), T(A[0], A[1] - 12, 'A'), T(B[0], B[1] + 28, 'B'), T(P[0] + 10, 7, 'P', 'start'));
  return { o, pts: [O, A, B, P, [-R, -R], [-R, R]] };
}

function tanOne(f, R, O) {
  const d = R / Math.cos(deg(f.q)), A = [R * Math.cos(deg(f.q)), -R * Math.sin(deg(f.q))], P = [d, 0];
  const e = unit(P, A), A2 = [A[0] + e[0] * 45, A[1] + e[1] * 45], [bx, by] = bis(P, A, O);
  const o = [ln(O, A), ln(O, P), ln(P, A2), right(A, O, P), arcAt(O, A, P, 20), arcAt(P, A, O, 24)];
  o.push(angH(O, Math.cos(deg(f.q / 2)), -Math.sin(deg(f.q / 2)), f.q, f.x === 'O' ? 'x' : f.q + '°', 48), angH(P, bx, by, 90 - f.q, f.x === 'P' ? 'x' : 90 - f.q + '°', 40));
  o.push(T(-10, 7, 'O', 'end'), T(A[0] - 6, A[1] - 12, 'A', 'end'), T(P[0] + 10, 7, 'P', 'start'));
  return { o, pts: [O, A, A2, P, [-R, -R], [-R, R]] };
}

function figTan(f) {
  // 円Oの接線。two は点Pから2本（接点A・B）、one は1本（接点A）。接点には直角の印
  const R = f.m === 'one' ? 100 : 80, O = [0, 0]; // 1本のときは角が狭く字が近づくので、円を大きくする
  const r = f.m === 'two' ? tanTwo(f, R, O) : tanOne(f, R, O);
  return wrap(r.pts, html`<circle cx="0" cy="0" r="${R}" ${ST}/>${dot(0, 0)}${r.o}`);
}

const EIGHT = [0, 45, 90, 135, 180, 225, 270, 315];

function figSec(f) {
  const u = unitOf(f);
  // おうぎ形：上向きに開き、右の半径に長さ、中心に中心角
  const R = 110, cx = 0, cy = 0, a0 = 90 - f.a / 2, a1 = 90 + f.a / 2, p0 = pol(cx, cy, R, a0), p1 = pol(cx, cy, R, a1), m = pol(cx, cy, R / 2, a0);
  const nx = Math.cos(deg(a0 - 90)), ny = -Math.sin(deg(a0 - 90));
  const o = html`<path d="M${cx},${cy} L${p0[0]},${p0[1]} A${R},${R} 0 ${f.a > 180 ? 1 : 0} 0 ${p1[0]},${p1[1]} Z" ${ST}/>${arcP(cx, cy, 22, a0, a1)}${T(m[0] + nx * 14, m[1] + ny * 14 + 7, f.r + u, nx > 0.3 ? 'start' : nx < -0.3 ? 'end' : 'middle')}${angLabel([cx, cy], 0, -1, f.a, f.a + '°', 38)}`;
  return wrap([[cx, cy], p0, p1, ...EIGHT.filter((t) => (t - a0 + 360) % 360 <= f.a).map((t) => pol(cx, cy, R, t))], o);
}

function figNet(f) {
  const u = unitOf(f);
  // 円錐の展開図：頂点を上にした側面のおうぎ形（半径が母線）と、その弧に接する底面の円
  const x = (360 * f.r) / f.l, L = 110, rr = (L * f.r) / f.l, cx = 0, cy = 0, a0 = 270 - x / 2, a1 = 270 + x / 2;
  const p0 = pol(cx, cy, L, a0), p1 = pol(cx, cy, L, a1), cc = [cx, cy + L + rr];
  const m = pol(cx, cy, L / 2, a0), nx = Math.cos(deg(a0 - 90)), ny = -Math.sin(deg(a0 - 90));
  const o = html`<path d="M${cx},${cy} L${p0[0]},${p0[1]} A${L},${L} 0 ${x > 180 ? 1 : 0} 0 ${p1[0]},${p1[1]} Z" ${ST}/><circle cx="${cc[0]}" cy="${cc[1]}" r="${rr}" ${ST}/>${dot(cc[0], cc[1])}${ln(cc, [cc[0] + rr, cc[1]])}${T(cc[0] + rr + 8, cc[1] + 7, f.r + u, 'start')}${T(m[0] + nx * 14, m[1] + ny * 14 + 7, f.l + u, nx < 0 ? 'end' : 'start')}${arcP(cx, cy, 22, a0, a1)}${angLabel([cx, cy], 0, 1, x, 'x', 38)}`;
  return wrap([[cx, cy], p0, p1, [cc[0] - rr, cc[1] + rr], [cc[0] + rr, cc[1] - rr], ...EIGHT.filter((t) => (t - a0 + 720) % 360 <= x).map((t) => pol(cx, cy, L, t))], o);
}

function figPyr4(f) {
  const u = unitOf(f);
  // 正四角錐：底面は1辺 a の正方形。s があれば側面の三角形の高さ、h があれば錐の高さを点線で見せる
  const a = f.a, hh = f.h || Math.sqrt(f.s * f.s - (a * a) / 4), k = Math.min(200 / (a * (1 + OB[0])), 180 / (hh - a * OB[1]), 30), p = prj(k);
  const P0 = p([0, 0, 0]), P1 = p([a, 0, 0]), P2 = p([a, a, 0]), P3 = p([0, a, 0]), Tp = p([a / 2, a / 2, hh]);
  const o = [[[P0, P1], [P1, P2], [Tp, P0], [Tp, P1], [Tp, P2]].map((e) => ln(...e)), [[P2, P3], [P3, P0], [Tp, P3]].map((e) => ln(...e, 1)), T((P0[0] + P1[0]) / 2, P0[1] + 26, a + u)];
  if (f.s) {
    const M = p([a / 2, 0, 0]);
    o.push(ln(Tp, M, 1), right(M, P1, Tp, 8), Th(Tp[0] + (M[0] - Tp[0]) * 0.7 + 6, Tp[1] + (M[1] - Tp[1]) * 0.7 + 7, f.s + u, 'start'));
  } else {
    const Cc = p([a / 2, a / 2, 0]);
    o.push(ln(Tp, Cc, 1), Th(Cc[0] + 6, Tp[1] + (Cc[1] - Tp[1]) * 0.75 + 7, f.h + u, 'start'));
  }
  return wrap([P0, P1, P2, P3, Tp], o);
}

function figCone(f) {
  const u = unitOf(f);
  // 円錐：l があれば母線、h があれば高さ（点線）を見せる。底面の半径は下に書く
  const hh = f.h || Math.sqrt(f.l * f.l - f.r * f.r), k = Math.min(110 / f.r, 180 / hh, 30), rx = f.r * k, ry = rx * 0.32, ty = -hh * k;
  const o = [html`<path d="M${-rx},0 A${rx},${ry} 0 0 0 ${rx},0" ${ST}/><path d="M${-rx},0 A${rx},${ry} 0 0 1 ${rx},0" ${DSH}/>`, ln([0, ty], [-rx, 0]), ln([0, ty], [rx, 0]), dot(0, 0), ln([0, 0], [rx, 0]), T(rx / 2, ry + 24, f.r + u)];
  if (f.l) o.push(Th(rx / 2 + 12, ty / 2 + 7, f.l + u, 'start'));
  else o.push(ln([0, ty], [0, 0], 1), right([0, 0], [0, ty], [rx, 0], 8), Th(6, ty * 0.25 + 7, f.h + u, 'start'));
  return wrap([[-rx, ty], [rx, ry]], o);
}

function figSph(f) {
  const u = unitOf(f);
  const R = 90;
  const o = html`<circle cx="0" cy="0" r="${R}" ${ST}/><path d="M${-R},0 A${R},${R * 0.3} 0 0 0 ${R},0" ${ST} stroke-width="1.5"/><path d="M${-R},0 A${R},${R * 0.3} 0 0 1 ${R},0" ${DSH}/>${dot(0, 0)}${ln([0, 0], [R, 0])}${Th(R / 2, -10, f.r + u)}`;
  return wrap([[-R, -R], [R, R]], o);
}

/* ===== 単元13・24 の図 ===== */
function simTri(sd, x0, k) {
  const [ab, bc, ca] = sd, Ax = (ab * ab - ca * ca + bc * bc) / (2 * bc), Ay = Math.sqrt(Math.max(ab * ab - Ax * Ax, 0));
  return [[x0 + Ax * k, -Ay * k], [x0, 0], [x0 + bc * k, 0]];
}

function simPut(t, nm, labels, u) {
  const g = centroid(t);
  const o = [triWithNames(t, nm)];
  [[0, 1], [1, 2], [2, 0]].forEach(([a, b], i) => {
    const s = labels[i];
    if (!s) return;
    o.push(sideLabel(g, t[a], t[b], s === 'x' ? 'x' : s + u));
  });
  return o;
}

function figSim(f) {
  const u = unitOf(f);
  // 三角形ABC（左）と、その拡大図・縮図の三角形DEF（右、同じ向き・同じめもり）。辺の字は ls・ld（AB・BC・CA／DE・EF・FD の順。"" は見せない）
  const k = Math.min(190 / maxOf([...f.s, ...f.d]), 30);
  const P = simTri(f.s, 0, k), Q = simTri(f.d, maxOf(P.map((v) => v[0])) + 110, k);
  return wrap([...P, ...Q], html`${simPut(P, ['A', 'B', 'C'], f.ls, u)}${simPut(Q, ['D', 'E', 'F'], f.ld, u)}`);
}

function figTbl(f) {
  // 比例・反比例の表。1行目が x、2行目が y。「ア」が空欄
  const n = f.x.length, cw = maxOf([48, ...[...f.x, ...f.y].map((v) => String(v).length * 12 + 18)]), ch = 44;
  const o = [['x', f.x], ['y', f.y]].map(([nm, row], r) => {
    const y = r * ch;
    const cells = row.map((v, i) => {
      const x = cw * (i + 1);
      return html`<rect x="${x}" y="${y}" width="${cw}" height="${ch}" fill="none" stroke="#1d1d1f" stroke-width="1.5"/>${T(x + cw / 2, y + ch / 2 + 7, v)}`;
    });
    return html`<rect x="0" y="${y}" width="${cw}" height="${ch}" fill="#e6e6e3" stroke="#1d1d1f" stroke-width="1.5"/>${T(cw / 2, y + ch / 2 + 7, nm)}${cells}`;
  });
  return html`<svg class="fig" viewBox="-4 -4 ${cw * (n + 1) + 8} ${ch * 2 + 8}">${o}</svg>`;
}

const GRID_N = 5;
const gX = (v) => v * 30;
const gY = (v) => -v * 30;
const small = (x, y, s, an) => html`<text x="${x}" y="${y}" font-size="20" text-anchor="${an}" fill="#1d1d1f">${s}</text>`;

// 座標平面（−5〜5）の目もり・軸・矢印・数
function graphAxes() {
  const N = GRID_N, E = N + 0.6, g = html`stroke="#cfcfca" stroke-width="1"`;
  const o = [];
  for (let i = -N; i <= N; i++) o.push(html`<line x1="${gX(i)}" y1="${gY(-N)}" x2="${gX(i)}" y2="${gY(N)}" ${g}/><line x1="${gX(-N)}" y1="${gY(i)}" x2="${gX(N)}" y2="${gY(i)}" ${g}/>`);
  o.push(html`<line x1="${gX(-E)}" y1="0" x2="${gX(E)}" y2="0" stroke="#1d1d1f" stroke-width="1.5"/><line x1="0" y1="${gY(-E)}" x2="0" y2="${gY(E)}" stroke="#1d1d1f" stroke-width="1.5"/>`);
  o.push(html`<polygon points="${gX(E)},0 ${gX(E) - 9},-4.5 ${gX(E) - 9},4.5" fill="#1d1d1f"/><polygon points="0,${gY(E)} -4.5,${gY(E) + 9} 4.5,${gY(E) + 9}" fill="#1d1d1f"/>`);
  for (let i = -N; i <= N; i++) {
    if (!i) continue;
    const t = i < 0 ? '−' + -i : String(i);
    o.push(small(gX(i) + (i < 0 ? -3 : 0), 21, t, 'middle'), small(-6, gY(i) + 7, t, 'end'));
  }
  o.push(small(-7, 26, 'O', 'end'), T(gX(E) + 4, 7, 'x', 'start'), T(8, gY(E) + 4, 'y', 'start'));
  return o;
}

// 比例は原点を通る直線、反比例は双曲線の2本
function graphCurve(f, a) {
  const L = GRID_N + 0.4, sw = html`stroke="#1d1d1f" stroke-width="2.5" fill="none"`;
  if (f.k === 'p') {
    const xm = Math.min(L, L / Math.abs(a));
    return html`<line x1="${gX(-xm)}" y1="${gY(-a * xm)}" x2="${gX(xm)}" y2="${gY(a * xm)}" ${sw}/>`;
  }
  return [1, -1].map((sg) => {
    const x0 = Math.abs(a) / L, list = [];
    for (let j = 0; j <= 80; j++) {
      const x = x0 + ((L - x0) * j) / 80;
      list.push(gX(sg * x) + ',' + gY(a / (sg * x)));
    }
    return html`<polyline points="${list.join(' ')}" ${sw}/>`;
  });
}

function figGraph(f, hl) {
  // pt の点に印（q が "pt" なら名前 A）。hl のときは点から x 軸・y 軸への読む道すじに色を付ける
  const c = 30, N = GRID_N, a = f.a[0] / f.a[1];
  const o = [graphAxes(), graphCurve(f, a)];
  const [px, py] = f.pt;
  if (hl) o.push(html`<polyline points="${gX(px)},0 ${gX(px)},${gY(py)} 0,${gY(py)}" fill="none" stroke-dasharray="6 4" class="hl"/>`);
  o.push(html`<circle cx="${gX(px)}" cy="${gY(py)}" r="5" fill="#1d1d1f"/>`);
  if (f.q === 'pt') o.push(Th(gX(px) + (px >= 0 ? 10 : -10), gY(py) + (py >= 0 ? -8 : 22), 'A', px >= 0 ? 'start' : 'end'));
  return html`<svg class="fig graph" viewBox="${gX(-N - 1.5)} ${gY(N + 1.5)} ${c * (2 * N + 3)} ${c * (2 * N + 3)}">${o}</svg>`;
}

const FIGS = new Map(
  Object.entries({
    line: figLine, tri: figTri, rect: figRect, square: figRect, triArea: figTriArea, para: figPara, rhombus: figRhombus, trap: figTrap,
    line2: figLines, full: figLines, poly: figPoly, circ: figCirc, row: figRow, semi: figSemi, box: figBox, prism3: figPrism3,
    cyl: figCyl, prismS: figPrismS, grid8: figGrid8, move: figMove, solid: figSolid, tan: figTan, sec: figSec, net: figNet,
    pyr4: figPyr4, cone: figCone, sph: figSph, sim: figSim, tbl: figTbl, graph: figGraph,
  }),
);

export function figure(f, hl) {
  const draw = FIGS.get(f.t);
  if (!draw) return html``;
  try {
    return draw(f, hl);
  } catch {
    return html``;
  }
}
