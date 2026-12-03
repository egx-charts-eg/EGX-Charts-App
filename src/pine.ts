// Small client-side Pine Script (v4/v5) subset: vectorised evaluator, own code, no network.
// Supported: indicator(), input.*, assignments, single-line functions, series indexing x[n], arithmetic/logic/ternary,
// ta.* (sma ema rma wma vwma rsi atr tr stdev highest lowest change mom roc crossover crossunder macd bb stoch cci),
// math.*, nz, na, plot, hline, plotshape, color.*. Anything else (if/for/while blocks, arrays, strategy, labels) gets a clear message.
export type Bar = number[]
export type Plot = { title: string; values: (number | null)[]; color: string; hist: boolean; width: number }
export type Shape = { i: number; up: boolean; text: string; color: string }
export type PineOut = { title: string; overlay: boolean; plots: Plot[]; hlines: { price: number; color: string }[]; shapes: Shape[] }
export class PineError extends Error { line: number; constructor(m: string, line = 0) { super(m); this.line = line } }

type V = any
class Tup { v: V[]; constructor(v: V[]) { this.v = v } }
type Tok = { k: 'n' | 's' | 'i' | 'o' | 'c'; v: string }
type Ast = any

const COLORS: Record<string, string> = { red: '#f23645', green: '#089981', blue: '#2962ff', orange: '#ff9800', yellow: '#fdd835', purple: '#9c27b0', aqua: '#00bcd4', teal: '#00897b', lime: '#00e676', fuchsia: '#e040fb', maroon: '#880e4f', navy: '#311b92', olive: '#808000', silver: '#b2b5be', gray: '#787b86', white: '#ffffff', black: '#000000' }

function tokenize(src: string, ln: number): Tok[] {
  const out: Tok[] = []; let i = 0
  while (i < src.length) {
    const c = src[i]
    if (c === ' ' || c === '\t') { i++; continue }
    if (c === '/' && src[i + 1] === '/') break
    let m: RegExpExecArray | null
    const rest = src.slice(i)
    if ((m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(rest))) { out.push({ k: 'n', v: m[0] }); i += m[0].length; continue }
    if (c === '"' || c === "'") { let j = i + 1, s = ''; while (j < src.length && src[j] !== c) { if (src[j] === '\\') j++; s += src[j]; j++ } out.push({ k: 's', v: s }); i = j + 1; continue }
    if ((m = /^#[0-9a-fA-F]{6,8}/.exec(rest))) { out.push({ k: 'c', v: m[0] }); i += m[0].length; continue }
    if ((m = /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)*/.exec(rest))) { out.push({ k: 'i', v: m[0] }); i += m[0].length; continue }
    if ((m = /^(:=|==|!=|<=|>=|=>|\+=|-=|\*=|\/=)/.exec(rest))) { out.push({ k: 'o', v: m[0] }); i += 2; continue }
    if ('+-*/%<>=?:()[],'.includes(c)) { out.push({ k: 'o', v: c }); i++; continue }
    throw new PineError(`رمز غير مفهوم "${c}"`, ln)
  }
  return out
}

class Parser {
  p = 0
  t: Tok[]; ln: number; constructor(t: Tok[], ln: number) { this.t = t; this.ln = ln }
  peek() { return this.t[this.p] }
  next() { return this.t[this.p++] }
  isO(v: string) { const t = this.peek(); return !!t && t.k === 'o' && t.v === v }
  isI(v: string) { const t = this.peek(); return !!t && t.k === 'i' && t.v === v }
  exp(v: string) { if (!this.isO(v)) throw new PineError(`متوقع "${v}"`, this.ln); this.p++ }
  expr(): Ast { return this.tern() }
  tern(): Ast { const c = this.or(); if (this.isO('?')) { this.p++; const a = this.tern(); this.exp(':'); const b = this.tern(); return { t: 'tern', c, a, b } } return c }
  or(): Ast { let a = this.and(); while (this.isI('or')) { this.p++; a = { t: 'bin', op: 'or', a, b: this.and() } } return a }
  and(): Ast { let a = this.not(); while (this.isI('and')) { this.p++; a = { t: 'bin', op: 'and', a, b: this.not() } } return a }
  not(): Ast { if (this.isI('not')) { this.p++; return { t: 'un', op: 'not', a: this.not() } } return this.cmp() }
  cmp(): Ast { let a = this.add(); while (this.peek() && this.peek().k === 'o' && ['==', '!=', '<', '>', '<=', '>='].includes(this.peek().v)) { const op = this.next().v; a = { t: 'bin', op, a, b: this.add() } } return a }
  add(): Ast { let a = this.mul(); while (this.isO('+') || this.isO('-')) { const op = this.next().v; a = { t: 'bin', op, a, b: this.mul() } } return a }
  mul(): Ast { let a = this.un(); while (this.isO('*') || this.isO('/') || this.isO('%')) { const op = this.next().v; a = { t: 'bin', op, a, b: this.un() } } return a }
  un(): Ast { if (this.isO('-')) { this.p++; return { t: 'un', op: '-', a: this.un() } } if (this.isO('+')) { this.p++; return this.un() } return this.post() }
  post(): Ast {
    let a = this.prim()
    while (this.isO('[')) { this.p++; const i = this.expr(); this.exp(']'); a = { t: 'idx', a, i } }
    return a
  }
  prim(): Ast {
    const t = this.next(); if (!t) throw new PineError('تعبير ناقص', this.ln)
    if (t.k === 'n') return { t: 'num', v: parseFloat(t.v) }
    if (t.k === 's' || t.k === 'c') return { t: 'str', v: t.v }
    if (t.k === 'o' && t.v === '(') { const e = this.expr(); this.exp(')'); return e }
    if (t.k === 'i') {
      if (this.isO('(')) {
        this.p++; const args: { name?: string; e: Ast }[] = []
        while (!this.isO(')')) {
          let name: string | undefined
          if (this.peek()?.k === 'i' && this.t[this.p + 1]?.k === 'o' && this.t[this.p + 1].v === '=') { name = this.next().v; this.p++ }
          args.push({ name, e: this.expr() }); if (this.isO(',')) this.p++; else break
        }
        this.exp(')'); return { t: 'call', n: t.v, args }
      }
      return { t: 'id', n: t.v }
    }
    throw new PineError(`رمز غير متوقع "${t.v}"`, this.ln)
  }
}

export function run(code: string, bars: Bar[], sym = '', lang = 'ar'): PineOut {
  const N = bars.length, ar = lang === 'ar'
  const col = (i: number) => bars.map(b => b[i])
  const T = col(0), O = col(1), H = col(2), L = col(3), C = col(4), Vv = col(5)
  const env: Record<string, V> = {}
  const fns: Record<string, { params: string[]; body: Ast }> = {}
  const out: PineOut = { title: '', overlay: false, plots: [], hlines: [], shapes: [] }
  let ln = 0
  const bad = (m: string) => new PineError(m, ln)
  const unsup = (what: string) => bad(ar ? `غير مدعوم: ${what}. المدعوم: مؤشرات بسيطة (indicator, input, ta.*, math.*, plot, hline, plotshape، ومتغيرات ودوال سطر واحد).` : `Not supported: ${what}. Supported: simple indicators (indicator, input, ta.*, math.*, plot, hline, plotshape, variables, one-line functions).`)

  const isArr = (v: V) => Array.isArray(v)
  const S = (v: V): number[] => isArr(v) ? v : new Array(N).fill(v)
  const at = (v: V, i: number) => isArr(v) ? v[i] : v
  const map2 = (a: V, b: V, f: (x: V, y: V) => V): V => { if (!isArr(a) && !isArr(b)) return f(a, b); const o = new Array(N); for (let i = 0; i < N; i++) o[i] = f(at(a, i), at(b, i)); return o }
  const map1 = (a: V, f: (x: number) => V): V => isArr(a) ? a.map(f) : f(a)
  const num = (v: V, what = ''): number => { if (isArr(v) || typeof v !== 'number') throw bad(ar ? `${what || 'القيمة'} لازم تكون رقم ثابت` : `${what || 'value'} must be a constant number`); return v }
  const nan = (x: V) => typeof x !== 'number' || Number.isNaN(x)
  const truthy = (x: V) => !nan(x) && x !== 0

  const roll = (src: number[], n: number, f: (w: number[]) => number) => { const o = new Array(N).fill(NaN); for (let i = n - 1; i < N; i++) { const w = src.slice(i - n + 1, i + 1); if (w.some(Number.isNaN)) continue; o[i] = f(w) } return o }
  const sma = (s: number[], n: number) => roll(s, n, w => w.reduce((a, b) => a + b, 0) / n)
  const wma = (s: number[], n: number) => roll(s, n, w => { let a = 0, d = 0; w.forEach((v, k) => { a += v * (k + 1); d += k + 1 }); return a / d })
  const recur = (s: number[], n: number, alpha: number) => { const o = new Array(N).fill(NaN); let first = -1; for (let i = 0; i < N; i++) { if (first < 0) { if (i >= n - 1 && s.slice(i - n + 1, i + 1).every(v => !Number.isNaN(v))) { o[i] = s.slice(i - n + 1, i + 1).reduce((a, b) => a + b, 0) / n; first = i } } else { const v = s[i]; o[i] = Number.isNaN(v) ? o[i - 1] : alpha * v + (1 - alpha) * o[i - 1] } } return o }
  const ema = (s: number[], n: number) => recur(s, n, 2 / (n + 1))
  const rma = (s: number[], n: number) => recur(s, n, 1 / n)
  const shift = (s: number[], k: number) => { const o = new Array(N).fill(NaN); for (let i = 0; i < N; i++) if (i - k >= 0 && i - k < N) o[i] = s[i - k]; return o }
  const trr = () => C.map((_, i) => i === 0 ? H[0] - L[0] : Math.max(H[i] - L[i], Math.abs(H[i] - C[i - 1]), Math.abs(L[i] - C[i - 1])))
  const sub = (a: number[], b: number[]) => a.map((v, i) => v - b[i])
  const crossO = (a: V, b: V, up: boolean) => { const x = S(a), y = S(b), px = shift(x, 1), py = shift(y, 1); return x.map((v, i) => Number.isNaN(v) || Number.isNaN(px[i]) || Number.isNaN(y[i]) || Number.isNaN(py[i]) ? 0 : up ? (v > y[i] && px[i] <= py[i] ? 1 : 0) : (v < y[i] && px[i] >= py[i] ? 1 : 0)) }
  const rsiF = (s: number[], n: number) => { const up = rma(s.map((v, i) => i ? Math.max(v - s[i - 1], 0) : NaN), n), dn = rma(s.map((v, i) => i ? Math.max(s[i - 1] - v, 0) : NaN), n); return up.map((u, i) => dn[i] === 0 ? 100 : 100 - 100 / (1 + u / dn[i])) }
  const named = (args: V[], nm: Record<string, V>, order: string[]) => { const o: Record<string, V> = {}; order.forEach((k, i) => { if (i < args.length) o[k] = args[i] }); Object.assign(o, nm); return o }
  const color = (v: V): string => typeof v === 'string' ? v : '#2962ff'

  const F: Record<string, (a: V[], nm: Record<string, V>) => V> = {
    'ta.sma': a => sma(S(a[0]), num(a[1], 'length')), 'ta.ema': a => ema(S(a[0]), num(a[1], 'length')), 'ta.rma': a => rma(S(a[0]), num(a[1], 'length')), 'ta.wma': a => wma(S(a[0]), num(a[1], 'length')),
    'ta.vwma': a => { const n = num(a[1], 'length'), x = sma(S(a[0]).map((v, i) => v * Vv[i]), n), y = sma(Vv, n); return x.map((v, i) => v / y[i]) },
    'ta.rsi': a => rsiF(S(a[0]), num(a[1], 'length')),
    'ta.atr': a => rma(trr(), num(a[0], 'length')),
    'ta.stdev': a => { const n = num(a[1], 'length'); return roll(S(a[0]), n, w => { const m = w.reduce((x, y) => x + y, 0) / n; return Math.sqrt(w.reduce((x, y) => x + (y - m) ** 2, 0) / n) }) },
    'ta.highest': a => a.length === 1 ? roll(H, num(a[0], 'length'), w => Math.max(...w)) : roll(S(a[0]), num(a[1], 'length'), w => Math.max(...w)),
    'ta.lowest': a => a.length === 1 ? roll(L, num(a[0], 'length'), w => Math.min(...w)) : roll(S(a[0]), num(a[1], 'length'), w => Math.min(...w)),
    'ta.change': a => { const s = S(a[0]), k = a.length > 1 ? num(a[1]) : 1; return sub(s, shift(s, k)) },
    'ta.mom': a => { const s = S(a[0]); return sub(s, shift(s, num(a[1], 'length'))) },
    'ta.roc': a => { const s = S(a[0]), p = shift(s, num(a[1], 'length')); return s.map((v, i) => 100 * (v - p[i]) / p[i]) },
    'ta.crossover': a => crossO(a[0], a[1], true), 'ta.crossunder': a => crossO(a[0], a[1], false), 'ta.cross': a => { const u = crossO(a[0], a[1], true), d = crossO(a[0], a[1], false); return u.map((v, i) => v || d[i]) },
    'ta.macd': a => { const s = S(a[0]), m = sub(ema(s, num(a[1], 'fast')), ema(s, num(a[2], 'slow'))), sg = ema(m, num(a[3], 'signal')); return new Tup([m, sg, sub(m, sg)]) },
    'ta.bb': a => { const s = S(a[0]), n = num(a[1], 'length'), k = num(a[2], 'mult'), b = sma(s, n), sd = F['ta.stdev']([s, n], {}) as number[]; return new Tup([b, b.map((v, i) => v + k * sd[i]), b.map((v, i) => v - k * sd[i])]) },
    'ta.stoch': a => { const s = S(a[0]), h = S(a[1]), l = S(a[2]), n = num(a[3], 'length'); const hh = roll(h, n, w => Math.max(...w)), ll = roll(l, n, w => Math.min(...w)); return s.map((v, i) => 100 * (v - ll[i]) / (hh[i] - ll[i])) },
    'ta.cci': a => { const s = S(a[0]), n = num(a[1], 'length'), m = sma(s, n); const dev = roll(s, n, w => { const mm = w.reduce((x, y) => x + y, 0) / n; return w.reduce((x, y) => x + Math.abs(y - mm), 0) / n }); return s.map((v, i) => (v - m[i]) / (0.015 * dev[i])) },
    'math.abs': a => map1(a[0], Math.abs), 'math.sqrt': a => map1(a[0], Math.sqrt), 'math.log': a => map1(a[0], Math.log), 'math.log10': a => map1(a[0], Math.log10), 'math.exp': a => map1(a[0], Math.exp),
    'math.round': a => map1(a[0], Math.round), 'math.floor': a => map1(a[0], Math.floor), 'math.ceil': a => map1(a[0], Math.ceil), 'math.sign': a => map1(a[0], Math.sign),
    'math.pow': a => map2(a[0], a[1], (x, y) => x ** y), 'math.max': a => a.reduce((x, y) => map2(x, y, Math.max)), 'math.min': a => a.reduce((x, y) => map2(x, y, Math.min)), 'math.avg': a => map1(a.reduce((x, y) => map2(x, y, (p, q) => p + q)), v => v / a.length),
    nz: a => map2(a[0], a.length > 1 ? a[1] : 0, (x, d) => nan(x) ? d : x), na: a => map1(a[0], x => nan(x) ? 1 : 0), fixnan: a => { const s = S(a[0]).slice(); for (let i = 1; i < N; i++) if (Number.isNaN(s[i])) s[i] = s[i - 1]; return s },
    'color.new': a => { const c = color(a[0]); const t = typeof a[1] === 'number' ? a[1] : 0; return c.startsWith('#') && c.length === 7 ? c + Math.round(255 * (1 - t / 100)).toString(16).padStart(2, '0') : c },
    'color.rgb': a => '#' + [a[0], a[1], a[2]].map(v => Math.max(0, Math.min(255, Math.round(num(v)))).toString(16).padStart(2, '0')).join(''),
  }
  const alias: Record<string, string> = { sma: 'ta.sma', ema: 'ta.ema', rma: 'ta.rma', wma: 'ta.wma', vwma: 'ta.vwma', rsi: 'ta.rsi', atr: 'ta.atr', stdev: 'ta.stdev', highest: 'ta.highest', lowest: 'ta.lowest', change: 'ta.change', mom: 'ta.mom', roc: 'ta.roc', crossover: 'ta.crossover', crossunder: 'ta.crossunder', cross: 'ta.cross', macd: 'ta.macd', stoch: 'ta.stoch', cci: 'ta.cci', abs: 'math.abs', sqrt: 'math.sqrt', max: 'math.max', min: 'math.min', round: 'math.round', pow: 'math.pow', log: 'math.log', exp: 'math.exp', floor: 'math.floor', ceil: 'math.ceil' }
  const consts: Record<string, V> = {
    open: O, high: H, low: L, close: C, volume: Vv, time: T, hl2: H.map((h, i) => (h + L[i]) / 2), hlc3: H.map((h, i) => (h + L[i] + C[i]) / 3), ohlc4: H.map((h, i) => (O[i] + h + L[i] + C[i]) / 4), hlcc4: H.map((h, i) => (h + L[i] + 2 * C[i]) / 4),
    bar_index: C.map((_, i) => i), tr: trr(), na: NaN, true: 1, false: 0, 'syminfo.tickerid': sym, 'syminfo.ticker': sym,
    'plot.style_histogram': 'hist', 'plot.style_columns': 'hist', 'plot.style_line': 'line', 'shape.triangleup': 'up', 'shape.arrowup': 'up', 'shape.labelup': 'up', 'shape.triangledown': 'down', 'shape.arrowdown': 'down', 'shape.labeldown': 'down', 'location.abovebar': 'above', 'location.belowbar': 'below',
  }
  Object.entries(COLORS).forEach(([k, v]) => { consts['color.' + k] = v })

  const ev = (a: Ast, loc: Record<string, V> = {}): V => {
    switch (a.t) {
      case 'num': return a.v
      case 'str': return a.v
      case 'id': {
        if (a.n in loc) return loc[a.n]
        if (a.n in env) return env[a.n]
        if (a.n in consts) return consts[a.n]
        throw bad(ar ? `متغير غير معروف أو غير مدعوم: ${a.n}` : `Unknown or unsupported name: ${a.n}`)
      }
      case 'un': { const x = ev(a.a, loc); return a.op === '-' ? map1(x, v => -v) : map1(x, v => truthy(v) ? 0 : 1) }
      case 'bin': {
        const x = ev(a.a, loc), y = ev(a.b, loc), op = a.op
        const f: Record<string, (p: V, q: V) => V> = {
          '+': (p, q) => typeof p === 'string' || typeof q === 'string' ? String(p) + String(q) : p + q, '-': (p, q) => p - q, '*': (p, q) => p * q, '/': (p, q) => p / q, '%': (p, q) => p % q,
          '==': (p, q) => p === q ? 1 : 0, '!=': (p, q) => p !== q ? 1 : 0, '<': (p, q) => nan(p) || nan(q) ? 0 : p < q ? 1 : 0, '>': (p, q) => nan(p) || nan(q) ? 0 : p > q ? 1 : 0, '<=': (p, q) => nan(p) || nan(q) ? 0 : p <= q ? 1 : 0, '>=': (p, q) => nan(p) || nan(q) ? 0 : p >= q ? 1 : 0,
          and: (p, q) => truthy(p) && truthy(q) ? 1 : 0, or: (p, q) => truthy(p) || truthy(q) ? 1 : 0,
        }
        return map2(x, y, f[op])
      }
      case 'tern': { const c = ev(a.c, loc), x = ev(a.a, loc), y = ev(a.b, loc); if (!isArr(c)) return truthy(c) ? x : y; const o = new Array(N); for (let i = 0; i < N; i++) o[i] = truthy(c[i]) ? at(x, i) : at(y, i); return o }
      case 'idx': { const s = ev(a.a, loc), k = num(ev(a.i, loc), 'index'); return isArr(s) ? shift(s, k) : s }
      case 'call': return call(a, loc)
    }
    throw bad('?')
  }
  const call = (a: Ast, loc: Record<string, V>): V => {
    let n: string = a.n
    const args: V[] = [], nm: Record<string, V> = {}
    for (const x of a.args as { name?: string; e: Ast }[]) { const v = ev(x.e, loc); if (x.name) nm[x.name] = v; else args.push(v) }
    if (n in fns) { const f = fns[n]; const l2: Record<string, V> = { ...loc }; f.params.forEach((p, i) => { l2[p] = args[i] }); return ev(f.body, l2) }
    if (/^input(\.|$)/.test(n)) { const d = args.length ? args[0] : nm.defval; return d === undefined ? 0 : d }
    if (n === 'indicator' || n === 'study') { out.title = String(args[0] ?? nm.title ?? ''); out.overlay = truthy(nm.overlay); return 0 }
    if (n === 'plot') {
      const o = named(args, nm, ['series', 'title', 'color', 'linewidth', 'style']); const s = S(o.series)
      out.plots.push({ title: String(o.title ?? 'plot ' + (out.plots.length + 1)), values: s.map(v => Number.isNaN(v) || v === undefined ? null : v), color: isArr(o.color) ? ((o.color as V[]).find(c => typeof c === 'string') as string || '#2962ff') : color(o.color), hist: o.style === 'hist', width: typeof o.linewidth === 'number' ? o.linewidth : 2 }); return 0
    }
    if (n === 'hline') { out.hlines.push({ price: num(args[0] ?? nm.price, 'hline'), color: color(nm.color ?? args[2]) }); return 0 }
    if (n === 'plotshape') {
      const o = named(args, nm, ['series', 'title', 'style', 'location', 'color']); const s = S(o.series)
      const isUp = o.style === 'up' || o.location === 'below' || (o.style == null && o.location !== 'above')
      s.forEach((v, i) => { if (truthy(v)) out.shapes.push({ i, up: isUp, text: String(nm.text ?? ''), color: color(o.color) }) }); return 0
    }
    if (alias[n]) n = alias[n]
    if (n in F) return F[n](args, nm)
    throw unsup(n + '()')
  }

  // --- statements ---
  const rawLines = code.replace(/\r/g, '').split('\n')
  const lines: { s: string; n: number; indent: boolean }[] = []
  let buf = '', startN = 0, depth = 0, bufIndent = false
  rawLines.forEach((rl, idx) => {
    const t = rl.replace(/\/\/.*$/, '').replace(/\s+$/, '')
    if (!t.trim()) return
    if (!buf) { startN = idx + 1; bufIndent = /^\s+/.test(t) }
    buf += (buf ? ' ' : '') + t.trim()
    for (const ch of t) { if (ch === '(' || ch === '[') depth++; else if (ch === ')' || ch === ']') depth-- }
    if (depth > 0 || /([+\-*/,?:(]|\band|\bor)$/.test(t.trim())) return
    lines.push({ s: buf, n: startN, indent: bufIndent }); buf = ''; depth = 0
  })
  if (buf) lines.push({ s: buf, n: startN, indent: bufIndent })

  const parseExpr = (toks: Tok[]) => { const p = new Parser(toks, ln); const e = p.expr(); if (p.p < toks.length) throw bad(ar ? `رمز زيادة: ${toks[p.p].v}` : `Unexpected: ${toks[p.p].v}`); return e }
  const refs = (a: Ast, name: string): boolean => {
    if (!a || typeof a !== 'object') return false
    if (a.t === 'id') return a.n === name
    return Object.values(a).some(v => Array.isArray(v) ? v.some(x => refs(x && x.e ? x.e : x, name)) : refs(v as Ast, name))
  }
  for (const L0 of lines) {
    ln = L0.n; const s = L0.s.trim()
    if (L0.indent) throw unsup(ar ? 'كتل بإزاحة (if / for / دوال متعددة الأسطر)' : 'indented blocks (if / for / multi-line functions)')
    if (s.startsWith('@')) continue
    if (/^(if|for|while|switch|else|import|export|type|method|library)\b/.test(s)) throw unsup(s.split(/\s/)[0])
    if (/^strategy\s*\(/.test(s)) throw unsup(ar ? 'strategy (الاستراتيجيات)' : 'strategy')
    const toks = tokenize(s, ln)
    let m: RegExpExecArray | null
    if ((m = /^\[([^\]]+)\]\s*=\s*(.+)$/.exec(s))) {
      const names = m[1].split(',').map(x => x.trim()), v = ev(parseExpr(tokenize(m[2], ln)))
      if (!(v instanceof Tup)) throw bad(ar ? 'الدالة لا ترجع عدة قيم' : 'function does not return a tuple')
      names.forEach((nme, i) => { env[nme] = v.v[i] }); continue
    }
    if (!/^(plot|hline|indicator|study|plotshape)\b/.test(s) && (m = /^([A-Za-z_]\w*)\s*\(([^)]*)\)\s*=>\s*(.+)$/.exec(s))) { fns[m[1]] = { params: m[2].split(',').map(x => x.trim()).filter(Boolean), body: parseExpr(tokenize(m[3], ln)) }; continue }
    if (!/^(plot|hline|indicator|study|plotshape)\b/.test(s) && (m = /^(?:(?:var|varip)\s+)?(?:(?:float|int|bool|string|color|series)\s+)?([A-Za-z_]\w*)\s*(:=|=|\+=|-=|\*=|\/=)\s*(.+)$/.exec(s))) {
      const name = m[1], op = m[2], ast = parseExpr(tokenize(m[3], ln))
      if (op !== '=' && !(name in env)) throw bad(ar ? `${name} ما اتعرفش` : `${name} is not defined`)
      if (op === ':=' && refs(ast, name)) throw unsup(ar ? 'متغير يعتمد على قيمته السابقة (:=)' : 'self-referencing series (:=)')
      let v = ev(ast)
      if (op === '+=') v = map2(env[name], v, (p, q) => p + q); else if (op === '-=') v = map2(env[name], v, (p, q) => p - q); else if (op === '*=') v = map2(env[name], v, (p, q) => p * q); else if (op === '/=') v = map2(env[name], v, (p, q) => p / q)
      env[name] = v; continue
    }
    ev(parseExpr(toks))
  }
  if (!out.plots.length && !out.shapes.length && !out.hlines.length) throw bad(ar ? 'السكريبت ما رسمش حاجة. استخدم plot(...)' : 'The script draws nothing. Use plot(...)')
  return out
}

export const EXAMPLES: { name: string; code: string }[] = [
  { name: 'EMA 20 / 50', code: '//@version=5\nindicator("EMA 20/50", overlay=true)\nfast = input.int(20, "Fast")\nslow = input.int(50, "Slow")\nplot(ta.ema(close, fast), "EMA fast", color=color.orange)\nplot(ta.ema(close, slow), "EMA slow", color=color.blue)' },
  { name: 'RSI', code: '//@version=5\nindicator("RSI")\nlen = input.int(14, "Length")\nr = ta.rsi(close, len)\nplot(r, "RSI", color=color.purple)\nhline(70)\nhline(30)' },
  { name: 'MACD', code: '//@version=5\nindicator("MACD")\n[m, s, h] = ta.macd(close, 12, 26, 9)\nplot(h, "Hist", style=plot.style_histogram, color=color.gray)\nplot(m, "MACD", color=color.blue)\nplot(s, "Signal", color=color.orange)' },
  { name: 'Bollinger + signals', code: '//@version=5\nindicator("BB signals", overlay=true)\n[mid, up, lo] = ta.bb(close, 20, 2)\nplot(mid, "Mid", color=color.gray)\nplot(up, "Upper", color=color.red)\nplot(lo, "Lower", color=color.green)\nplotshape(ta.crossover(close, lo), "Buy", style=shape.triangleup, location=location.belowbar, color=color.green)\nplotshape(ta.crossunder(close, up), "Sell", style=shape.triangledown, location=location.abovebar, color=color.red)' },
]
