// Expressions as the worksheet writes them: numbers, single letters, + − × ÷, parentheses and ² (or ³).
// A small parser and evaluator; nothing is ever passed to eval().

const OPS = { '+': 1, '−': 1, '×': 2, '÷': 2 };
const ALIASES = { '-': '−', '*': '×', '/': '÷', 'x': null }; // 'x' is a letter, never "times"

/** Split a written expression into tokens: "2 × n² + 4" -> ['2','×','n','²','+','4']. */
export function tokenize(src) {
  const out = [];
  const s = String(src ?? '');
  for (let i = 0; i < s.length;) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9]/.test(c)) {
      let j = i; while (j < s.length && /[0-9,.]/.test(s[j])) j++;
      out.push(s.slice(i, j).replace(',', '.')); i = j; continue;
    }
    if (/[a-z]/.test(c)) { out.push(c); i++; continue; }
    if (c in ALIASES && ALIASES[c]) { out.push(ALIASES[c]); i++; continue; }
    if ('+−×÷()²³'.includes(c)) { out.push(c); i++; continue; }
    throw new SyntaxError(`caractère inattendu « ${c} »`);
  }
  return out;
}

const isNum = (t) => /^\d+(\.\d+)?$/.test(t);
const isLetter = (t) => /^[a-z]$/.test(t);

/** Parse tokens into a tree. Throws SyntaxError on anything malformed (e.g. "4 n", "× 3", "(2 + n"). */
export function parse(tokens) {
  let i = 0;
  const peek = () => tokens[i];
  function primary() {
    const t = tokens[i];
    if (t === undefined) throw new SyntaxError('expression incomplète');
    if (isNum(t)) { i++; return post({ num: Number(t) }); }
    if (isLetter(t)) { i++; return post({ letter: t }); }
    if (t === '(') {
      i++; const e = sum();
      if (tokens[i] !== ')') throw new SyntaxError('parenthèse non fermée');
      i++; return post({ paren: e });
    }
    throw new SyntaxError(`« ${t} » mal placé`);
  }
  function post(node) {
    let n = node;
    while (peek() === '²' || peek() === '³') { const p = tokens[i++] === '²' ? 2 : 3; n = { pow: n, p }; }
    return n;
  }
  function product() {
    let left = primary();
    while (peek() === '×' || peek() === '÷') { const op = tokens[i++]; left = { op, left, right: primary() }; }
    return left;
  }
  function sum() {
    let left = product();
    while (peek() === '+' || peek() === '−') { const op = tokens[i++]; left = { op, left, right: product() }; }
    return left;
  }
  if (!tokens.length) throw new SyntaxError('expression vide');
  const tree = sum();
  if (i !== tokens.length) throw new SyntaxError(`« ${tokens[i]} » mal placé`);
  return tree;
}

/** Evaluate a tree with letter values from `env`. Returns a number, or NaN if a letter is missing or ÷ 0. */
export function evaluate(node, env = {}) {
  if ('num' in node) return node.num;
  if ('letter' in node) return node.letter in env ? env[node.letter] : NaN;
  if ('paren' in node) return evaluate(node.paren, env);
  if ('pow' in node) return evaluate(node.pow, env) ** node.p;
  const a = evaluate(node.left, env), b = evaluate(node.right, env);
  switch (node.op) {
    case '+': return a + b;
    case '−': return a - b;
    case '×': return a * b;
    case '÷': return b === 0 ? NaN : a / b;
  }
  return NaN;
}

export const lettersOf = (src) => [...new Set(tokenize(src).filter(isLetter))].sort();
export const isLiteral = (src) => lettersOf(src).length > 0;

/** Value of an expression written as text. */
export function valueOf(src, env = {}) { return evaluate(parse(tokenize(src)), env); }

/** Parse safely: { ok, tree } or { ok:false, message }. */
export function tryParse(src) {
  try { return { ok: true, tree: parse(Array.isArray(src) ? src : tokenize(src)) }; } catch (e) { return { ok: false, message: e.message }; }
}

const TEST_VALUES = [0, 1, 2, 3, 5, 7, 10, 13];
/**
 * Do two expressions always give the same number? Checked by evaluating both at many values of
 * every letter (plenty for the polynomials at this level). Different letters -> not equivalent.
 */
export function equivalent(a, b) {
  const ta = tryParse(a), tb = tryParse(b);
  if (!ta.ok || !tb.ok) return false;
  const la = lettersOf(Array.isArray(a) ? a.join(' ') : a), lb = lettersOf(Array.isArray(b) ? b.join(' ') : b);
  if (la.join() !== lb.join()) return false;
  const combos = la.length ? TEST_VALUES.flatMap((v, k) => [Object.fromEntries(la.map((l, j) => [l, TEST_VALUES[(k + j * 3) % TEST_VALUES.length] + j]))]) : [{}];
  return combos.every(env => {
    const x = evaluate(ta.tree, env), y = evaluate(tb.tree, env);
    return Number.isFinite(x) && Number.isFinite(y) && Math.abs(x - y) < 1e-9;
  });
}

/** Tidy spacing: "2×n²+4" -> "2 × n² + 4". */
export function format(src) {
  const t = Array.isArray(src) ? src : tokenize(src);
  let out = '';
  t.forEach((tok, k) => {
    if (tok === '²' || tok === '³' || tok === ')') out += tok;
    else if (k > 0 && t[k - 1] === '(') out += tok;
    else out += (k ? ' ' : '') + tok;
  });
  return out.replace(/\./g, ',');
}

/** The steps of substituting values and computing, respecting priorities. ["2 × 3² + 4", "2 × 9 + 4", "18 + 4", "22"]. */
export function substitutionSteps(src, env) {
  let tree = parse(tokenize(src));
  const show = (n) => {
    if ('num' in n) return String(n.num).replace('.', ',');
    if ('letter' in n) return n.letter in env ? String(env[n.letter]) : n.letter;
    if ('paren' in n) return `(${show(n.paren)})`;
    if ('pow' in n) return `${show(n.pow)}${n.p === 2 ? '²' : '³'}`;
    return `${show(n.left)} ${n.op} ${show(n.right)}`;
  };
  const lines = [show(tree)];
  // replace letters, then repeatedly do the first operation that has priority
  const sub = (n) => ('letter' in n ? { num: env[n.letter] } : 'paren' in n ? { paren: sub(n.paren) } : 'pow' in n ? { pow: sub(n.pow), p: n.p } : 'op' in n ? { op: n.op, left: sub(n.left), right: sub(n.right) } : n);
  tree = sub(tree);
  const leaf = (n) => 'num' in n;
  function stepOnce(n) {
    if (leaf(n)) return null;
    if ('paren' in n) { if (leaf(n.paren)) return n.paren; const r = stepOnce(n.paren); return r && (leaf(r) ? r : { paren: r }); }
    if ('pow' in n) { if (leaf(n.pow)) return { num: n.pow.num ** n.p }; const r = stepOnce(n.pow); return r && { pow: r, p: n.p }; }
    // parentheses and powers first anywhere in this subtree
    const inner = findPriority(n);
    if (inner) return inner;
    if (leaf(n.left) && leaf(n.right)) return { num: evaluate(n) };
    const l = stepOnce(n.left); if (l) return { ...n, left: l };
    const r = stepOnce(n.right); return r && { ...n, right: r };
  }
  function findPriority(n) {
    // does this subtree contain a paren/pow not yet reduced? reduce the leftmost one first
    const walk = (m) => {
      if (leaf(m)) return null;
      if ('paren' in m || 'pow' in m) return stepOnce(m);
      if ('op' in m) {
        const l = walk(m.left); if (l) return { ...m, left: l };
        const r = walk(m.right); if (r) return { ...m, right: r };
      }
      return null;
    };
    if (!('op' in n)) return null;
    const l = walk(n.left); if (l) return { ...n, left: l };
    const r = walk(n.right); if (r) return { ...n, right: r };
    // then × and ÷ (left to right) before + and −
    if (n.op === '+' || n.op === '−') {
      const lm = mult(n.left); if (lm) return { ...n, left: lm };
      const rm = mult(n.right); if (rm) return { ...n, right: rm };
    }
    return null;
  }
  function mult(m) {
    if (leaf(m) || !('op' in m)) return null;
    if (m.op === '×' || m.op === '÷') return stepOnce(m);
    const l = mult(m.left); if (l) return { ...m, left: l };
    const r = mult(m.right); return r && { ...m, right: r };
  }
  let guard = 0;
  while (!leaf(tree) && guard++ < 50) {
    const next = stepOnce(tree);
    if (!next) break;
    tree = next;
    const line = show(tree);
    if (line !== lines[lines.length - 1]) lines.push(line);
  }
  return lines;
}
