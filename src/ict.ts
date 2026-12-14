// ICT school: every concept the Inner Circle Trader framework is built on, computed from the bars the app already
// holds. Pure functions, no I/O. Bars are [time, open, high, low, close, volume].
//
// What each concept needs from the data is declared in CONCEPTS below, so the panel can say it plainly:
//   daily  - computable from the daily bars the stock page already loads
//   intra  - needs 15-minute bars (the app has them for most names, but only for the sessions the feed kept)
//   peer   - needs a second, correlated series, loaded from the same history path as the chart
//   text   - a written read, no drawing
// Nothing here is drawn unless its own switch is on, and nothing is drawn at all while the group is off.
import type { Bar } from './ind'

export type Need = 'daily' | 'intra' | 'peer' | 'text'

export type IctCfg = {
  master: boolean
  swingLen: number; labels: boolean; bos: boolean; choch: boolean
  disp: boolean; dispAtr: number
  eq: boolean; eqTol: number
  pdh: boolean; pwh: boolean
  sweep: boolean; sweepKeep: number
  idm: boolean; soup: boolean
  ob: boolean; obKeep: number; bb: boolean; mb: boolean
  fvg: boolean; fvgMin: number; fvgKeep: number; ce: boolean; ifvg: boolean; bpr: boolean; rej: boolean
  range: boolean; ote: boolean
  kz: boolean; po3: boolean; judas: boolean
  bias: boolean
  smt: boolean; smtSym: string
}

export const ICT_DEF: IctCfg = {
  master: false,
  swingLen: 5, labels: true, bos: true, choch: true,
  disp: true, dispAtr: 1.2,
  eq: true, eqTol: 0.12,
  pdh: true, pwh: false,
  sweep: true, sweepKeep: 4,
  idm: false, soup: false,
  ob: true, obKeep: 3, bb: true, mb: false,
  fvg: true, fvgMin: 0.15, fvgKeep: 3, ce: true, ifvg: false, bpr: false, rej: false,
  range: true, ote: false,
  kz: false, po3: false, judas: false,
  bias: true,
  smt: false, smtSym: '',
}

export type IctGroup = { ar: string; en: string }
export type IctParam = { k: 'swingLen' | 'dispAtr' | 'eqTol' | 'sweepKeep' | 'obKeep' | 'fvgMin' | 'fvgKeep' | 'smtSym'; ar: string; en: string; min: number; max: number; step: number; text?: boolean }
export type IctConcept = { k: keyof IctCfg; doc: string; ar: string; en: string; need: Need; g: number; whyAr?: string; whyEn?: string; p?: IctParam }

export const GROUPS: IctGroup[] = [
  { ar: 'هيكل السوق', en: 'Market structure' },
  { ar: 'السيولة', en: 'Liquidity' },
  { ar: 'مناطق الدخول PD Arrays', en: 'PD arrays' },
  { ar: 'Premium / Discount و OTE', en: 'Premium, discount and OTE' },
  { ar: 'الوقت (يحتاج شموع 15 دقيقة)', en: 'Time (needs 15-minute bars)' },
  { ar: 'القراءة والتباعد', en: 'Read and divergence' },
]

// Every property of the school, in the order a session is read: structure, then liquidity, then where to enter,
// then where in the range, then when.
export const CONCEPTS: IctConcept[] = [
  { k: 'labels', doc: 'SWING', ar: 'قمم وقيعان (HH / HL / LH / LL)', en: 'Swings (HH / HL / LH / LL)', need: 'daily', g: 0,
    p: { k: 'swingLen', ar: 'طول السوينج', en: 'Swing length', min: 2, max: 20, step: 1 } },
  { k: 'bos', doc: 'BOS', ar: 'كسر الهيكل BOS', en: 'Break of structure (BOS)', need: 'daily', g: 0 },
  { k: 'choch', doc: 'CHoCH', ar: 'تغير الهيكل CHoCH / MSS', en: 'Change of character (CHoCH / MSS)', need: 'daily', g: 0 },
  { k: 'disp', doc: 'DISP', ar: 'الحركة القوية Displacement', en: 'Displacement', need: 'daily', g: 0,
    p: { k: 'dispAtr', ar: 'أقل جسم × ATR', en: 'Min body x ATR', min: 0.5, max: 3, step: 0.1 } },

  { k: 'eq', doc: 'EQ', ar: 'قمم/قيعان متساوية (برك سيولة)', en: 'Equal highs/lows (liquidity pools)', need: 'daily', g: 1,
    p: { k: 'eqTol', ar: 'تسامح × ATR', en: 'Tolerance x ATR', min: 0.02, max: 0.6, step: 0.02 } },
  { k: 'pdh', doc: 'PD', ar: 'أعلى/أدنى الجلسة السابقة PDH/PDL', en: 'Previous day high/low (PDH/PDL)', need: 'daily', g: 1 },
  { k: 'pwh', doc: 'PW', ar: 'أعلى/أدنى الأسبوع السابق PWH/PWL', en: 'Previous week high/low (PWH/PWL)', need: 'daily', g: 1 },
  { k: 'sweep', doc: 'SWEEP', ar: 'كنس السيولة Liquidity sweep', en: 'Liquidity sweep', need: 'daily', g: 1,
    p: { k: 'sweepKeep', ar: 'عدد الـ Sweep', en: 'Sweeps kept', min: 0, max: 12, step: 1 } },
  { k: 'idm', doc: 'IDM', ar: 'الإغراء Inducement', en: 'Inducement (IDM)', need: 'daily', g: 1 },
  { k: 'soup', doc: 'SOUP', ar: 'Turtle Soup (كسر كاذب)', en: 'Turtle soup (failed breakout)', need: 'daily', g: 1 },

  { k: 'ob', doc: 'OB', ar: 'Order Block', en: 'Order block', need: 'daily', g: 2,
    p: { k: 'obKeep', ar: 'عدد الـ OB', en: 'OBs kept', min: 0, max: 8, step: 1 } },
  { k: 'bb', doc: 'BB', ar: 'Breaker Block', en: 'Breaker block', need: 'daily', g: 2 },
  { k: 'mb', doc: 'MB', ar: 'Mitigation Block', en: 'Mitigation block', need: 'daily', g: 2 },
  { k: 'fvg', doc: 'FVG', ar: 'فجوة القيمة العادلة FVG', en: 'Fair value gap (FVG)', need: 'daily', g: 2,
    p: { k: 'fvgKeep', ar: 'عدد الـ FVG', en: 'FVGs kept', min: 0, max: 8, step: 1 } },
  { k: 'ce', doc: 'CE', ar: 'منتصف الفجوة CE', en: 'Consequent encroachment (CE)', need: 'daily', g: 2,
    p: { k: 'fvgMin', ar: 'أقل حجم × ATR', en: 'Min size x ATR', min: 0, max: 1, step: 0.05 } },
  { k: 'ifvg', doc: 'IFVG', ar: 'الفجوة المعكوسة IFVG', en: 'Inversion FVG', need: 'daily', g: 2 },
  { k: 'bpr', doc: 'BPR', ar: 'النطاق المتوازن BPR', en: 'Balanced price range (BPR)', need: 'daily', g: 2 },
  { k: 'rej', doc: 'REJ', ar: 'Rejection Block (ذيل الكنس)', en: 'Rejection block (sweep wick)', need: 'daily', g: 2 },

  { k: 'range', doc: 'RANGE', ar: 'المدى ونصفه (Premium / Discount)', en: 'Dealing range, premium and discount', need: 'daily', g: 3 },
  { k: 'ote', doc: 'OTE', ar: 'الدخول الأمثل OTE 62–79%', en: 'Optimal trade entry (OTE 62-79%)', need: 'daily', g: 3 },

  { k: 'kz', doc: 'KZ', ar: 'نوافذ الوقت (جلسة البورصة)', en: 'Session windows', need: 'intra', g: 4,
    whyAr: 'نوافذ ICT الأصلية (آسيا/لندن/نيويورك) كلها خارج ساعات البورصة المصرية، فالمعروض هنا نوافذ الجلسة نفسها.',
    whyEn: "ICT's own killzones (Asia, London, New York) all fall outside EGX hours, so these are the session's own windows." },
  { k: 'po3', doc: 'PO3', ar: 'Power of 3 (تجميع / تلاعب / توزيع)', en: 'Power of three (AMD)', need: 'intra', g: 4 },
  { k: 'judas', doc: 'JUDAS', ar: 'Judas Swing', en: 'Judas swing', need: 'intra', g: 4 },

  { k: 'bias', doc: 'BIAS', ar: 'الانحياز اليومي وهدف السيولة', en: 'Daily bias and draw on liquidity', need: 'text', g: 5 },
  { k: 'smt', doc: 'SMT', ar: 'تباعد SMT مع سهم تاني', en: 'SMT divergence against another stock', need: 'peer', g: 5,
    p: { k: 'smtSym', ar: 'رمز السهم للمقارنة', en: 'Comparison ticker', min: 0, max: 0, step: 0, text: true },
    whyAr: 'مؤشر EGX30 مش محفوظ عندنا كسلسلة يومية، فالمقارنة بتتم مع سهم تاني بنفس مسار بيانات الشارت.',
    whyEn: "The EGX30 index isn't stored as a daily series, so the comparison runs against another stock from the same data path." },
]

// ---------- helpers ----------
export function atrSeries(b: Bar[], len = 14): number[] {
  const o: number[] = []
  let a = 0
  for (let i = 0; i < b.length; i++) {
    const tr = i === 0 ? b[0][2] - b[0][3] : Math.max(b[i][2] - b[i][3], Math.abs(b[i][2] - b[i - 1][4]), Math.abs(b[i][3] - b[i - 1][4]))
    if (i < len) { a += tr; o.push(a / (i + 1)) } else { a = (a * (len - 1) + tr) / len; o.push(a) }
  }
  return o
}
type Pv = { i: number; p: number }
function pivots(b: Bar[], len: number): { ph: Pv[]; pl: Pv[] } {
  const H = b.map(x => x[2]), L = b.map(x => x[3]), n = b.length, ph: Pv[] = [], pl: Pv[] = []
  for (let p = len; p + len < n; p++) {
    let hOk = true, lOk = true
    for (let k = p - len; k <= p + len; k++) {
      if (k === p) continue
      if (H[k] >= H[p]) hOk = false
      if (L[k] <= L[p]) lOk = false
      if (!hOk && !lOk) break
    }
    if (hOk) ph.push({ i: p, p: H[p] })
    if (lOk) pl.push({ i: p, p: L[p] })
  }
  return { ph, pl }
}
const dkey = (t: number) => new Date(t * 1000).toISOString().slice(0, 10)
const wkey = (t: number) => { const d = new Date(t * 1000); return dkey(t - ((d.getUTCDay() + 6) % 7) * 86400) }
function groupsOf(b: Bar[], key: (t: number) => string) {
  const g: { k: string; f: number; t: number; hi: number; lo: number }[] = []
  b.forEach((x, i) => { const k = key(x[0]); const l = g[g.length - 1]
    if (l && l.k === k) { l.t = i; l.hi = Math.max(l.hi, x[2]); l.lo = Math.min(l.lo, x[3]) } else g.push({ k, f: i, t: i, hi: x[2], lo: x[3] }) })
  return g
}

export type IctZone = { k: string; label: string; dir: 1 | -1 | 0; lo: number; hi: number; a: number; b: number; d: string }
export type IctLine = { k: string; label: string; p: number; a: number; b: number; strong?: boolean; d: string }
export type IctMark = { i: number; up: boolean; label: string; k: string; d: string }
export type IctNote = { k: string; ar: string; en: string; state: 'ok' | 'intra' | 'peer' | 'text' | 'off' }
export type IctOut = {
  trend: 0 | 1 | -1
  zones: IctZone[]; lines: IctLine[]; marks: IctMark[]; bands: { a: number; b: number; label: string; d: string }[]
  biasAr: string; biasEn: string
  notes: IctNote[]
}

const empty = (): IctOut => ({ trend: 0, zones: [], lines: [], marks: [], bands: [], biasAr: '', biasEn: '', notes: [] })

// A break: a close beyond the last confirmed swing in that direction.
type Brk = { k: 'BOS' | 'CHoCH'; dir: 1 | -1; p: number; a: number; b: number; disp: boolean }
function structure(b: Bar[], len: number, A: number[], dispAtr: number) {
  const n = b.length, C = b.map(x => x[4]), O = b.map(x => x[1])
  const { ph, pl } = pivots(b, len)
  const phAt = new Map(ph.map(x => [x.i, x])), plAt = new Map(pl.map(x => [x.i, x]))
  const tags: { i: number; p: number; k: 'HH' | 'HL' | 'LH' | 'LL' }[] = []
  const brks: Brk[] = []
  let lastH: (Pv & { done: boolean }) | null = null, lastL: (Pv & { done: boolean }) | null = null
  let prevH: Pv | null = null, prevL: Pv | null = null, trend: 0 | 1 | -1 = 0
  for (let i = 0; i < n; i++) {
    const p = i - len
    if (p >= len) {
      const h = phAt.get(p), l = plAt.get(p)
      if (h) { if (prevH) tags.push({ i: p, p: h.p, k: h.p > prevH.p ? 'HH' : 'LH' }); prevH = h; lastH = { ...h, done: false } }
      if (l) { if (prevL) tags.push({ i: p, p: l.p, k: l.p > prevL.p ? 'HL' : 'LL' }); prevL = l; lastL = { ...l, done: false } }
    }
    if (lastH && !lastH.done && C[i] > lastH.p) {
      brks.push({ k: trend === -1 ? 'CHoCH' : 'BOS', dir: 1, p: lastH.p, a: lastH.i, b: i, disp: Math.abs(C[i] - O[i]) >= dispAtr * A[i] })
      lastH.done = true; trend = 1
    }
    if (lastL && !lastL.done && C[i] < lastL.p) {
      brks.push({ k: trend === 1 ? 'CHoCH' : 'BOS', dir: -1, p: lastL.p, a: lastL.i, b: i, disp: Math.abs(C[i] - O[i]) >= dispAtr * A[i] })
      lastL.done = true; trend = -1
    }
  }
  return { tags, brks, trend, ph, pl }
}

export function computeIct(b: Bar[], c: IctCfg, intra: boolean, peer?: Bar[] | null): IctOut {
  const out = empty()
  const n = b.length
  if (!c.master || n < 20) return out
  const O = b.map(x => x[1]), H = b.map(x => x[2]), L = b.map(x => x[3]), C = b.map(x => x[4])
  const A = atrSeries(b)
  const len = Math.max(2, Math.min(20, Math.round(c.swingLen)))
  const S = structure(b, len, A, c.dispAtr)
  out.trend = S.trend as 0 | 1 | -1
  const far = n - 1 + 6
  const note = (k: string, ar: string, en: string, state: IctNote['state']) => out.notes.push({ k, ar, en, state })

  // ---- structure: swings, BOS, CHoCH, displacement
  if (c.labels) for (const t of S.tags.slice(-8)) out.marks.push({ i: t.i, up: t.k === 'HH' || t.k === 'HL', label: t.k, k: 'label', d: 'SWING' })
  for (const e of S.brks.slice(-4)) {
    if (e.k === 'BOS' && !c.bos) continue
    if (e.k === 'CHoCH' && !c.choch) continue
    out.lines.push({ k: 'brk', label: e.k, p: e.p, a: e.a, b: e.b, strong: e.disp, d: e.k })
    out.marks.push({ i: e.b, up: e.dir === 1, label: e.k, k: 'brk', d: e.k })
  }
  if (c.disp) {
    for (let i = Math.max(0, n - 40); i < n; i++) if (Math.abs(C[i] - O[i]) >= c.dispAtr * A[i]) out.marks.push({ i, up: C[i] > O[i], label: 'DISP', k: 'disp', d: 'DISP' })
  }

  // ---- liquidity: equal highs/lows, previous day/week, sweeps, inducement, turtle soup
  const pools: { hi: boolean; p: number; a: number }[] = []
  if (c.eq) {
    const scan = (pv: Pv[], hi: boolean) => pv.forEach((q, qi) => {
      const tol = c.eqTol * A[q.i]
      for (let pi = qi - 1; pi >= Math.max(0, qi - 6); pi--) {
        const p = pv[pi]
        if (q.i - p.i < 3 || Math.abs(p.p - q.p) > tol) continue
        let mid = hi ? -Infinity : Infinity
        for (let x = p.i + 1; x < q.i; x++) { if (hi) mid = Math.max(mid, H[x]); else mid = Math.min(mid, L[x]) }
        if (hi ? mid > Math.max(p.p, q.p) : mid < Math.min(p.p, q.p)) continue
        pools.push({ hi, p: (p.p + q.p) / 2, a: p.i })
        out.lines.push({ k: 'pool', label: hi ? 'EQH' : 'EQL', p: (p.p + q.p) / 2, a: p.i, b: q.i, d: hi ? 'EQH' : 'EQL' })
        break
      }
    })
    scan(S.ph, true); scan(S.pl, false)
    note('eq', 'قمم/قيعان متساوية', 'Equal highs and lows', 'ok')
  }
  const prevOf = (key: (t: number) => string, hi: string, lo: string) => {
    const g = groupsOf(b, key)
    if (g.length < 2) return
    const p = g[g.length - 2]
    out.lines.push({ k: 'lv', label: hi, p: p.hi, a: p.f, b: far, d: hi })
    out.lines.push({ k: 'lv', label: lo, p: p.lo, a: p.f, b: far, d: lo })
    pools.push({ hi: true, p: p.hi, a: p.f }, { hi: false, p: p.lo, a: p.f })
  }
  if (c.pdh) prevOf(dkey, 'PDH', 'PDL')
  if (c.pwh) prevOf(wkey, 'PWH', 'PWL')

  const sweepBars: { i: number; up: boolean; p: number; name: string }[] = []
  if (c.sweep) {
    const src: { hi: boolean; p: number; a: number; name: string }[] = [
      ...S.ph.map(x => ({ hi: true, p: x.p, a: x.i, name: 'SWEEP' })),
      ...S.pl.map(x => ({ hi: false, p: x.p, a: x.i, name: 'SWEEP' })),
      ...pools.map(x => ({ hi: x.hi, p: x.p, a: x.a, name: x.hi ? 'EQH SWEEP' : 'EQL SWEEP' })),
    ]
    const seen = new Set<string>()
    for (const q of src) {
      for (let x = q.a + len + 1; x < n; x++) {
        const through = q.hi ? H[x] > q.p : L[x] < q.p
        if (!through) continue
        if (q.hi ? C[x] < q.p : C[x] > q.p) {
          const key = x + (q.hi ? 'h' : 'l')
          if (!seen.has(key)) { seen.add(key); sweepBars.push({ i: x, up: q.hi, p: q.p, name: q.name }) }
        }
        break
      }
    }
    sweepBars.sort((p, q) => q.i - p.i)
    for (const s of sweepBars.slice(0, c.sweepKeep)) {
      out.lines.push({ k: 'sweep', label: s.name, p: s.p, a: Math.max(0, s.i - 3), b: s.i, d: 'SWEEP' })
      out.marks.push({ i: s.i, up: !s.up, label: s.name, k: 'sweep', d: 'SWEEP' })
    }
    note('sweep', 'كنس السيولة', 'Liquidity sweeps', 'ok')
  }
  if (c.idm) {
    for (const e of S.brks.slice(-2)) {
      const pv = e.dir === 1 ? S.pl : S.ph
      const q = pv.find(x => x.i > e.a && x.i <= e.b)
      if (!q) continue
      let end = far
      for (let x = q.i + len + 1; x < n; x++) if (e.dir === 1 ? L[x] < q.p : H[x] > q.p) { end = x; break }
      out.lines.push({ k: 'idm', label: 'IDM', p: q.p, a: q.i, b: end, d: 'IDM' })
    }
  }
  if (c.soup) {
    // a sweep that fails to follow through and closes back inside is the failed breakout
    for (const s of sweepBars.slice(0, 4)) {
      const back = s.up ? C[s.i] < s.p : C[s.i] > s.p
      if (back) out.marks.push({ i: s.i, up: !s.up, label: 'SOUP', k: 'soup', d: 'SOUP' })
    }
  }

  // ---- PD arrays: order blocks, breakers, mitigation blocks, FVGs, CE, IFVG, BPR, rejection
  type Z = { k: string; label: string; dir: 1 | -1 | 0; lo: number; hi: number; a: number; b: number; src: number }
  const zs: Z[] = []
  for (const e of S.brks.slice(-6)) {
    let j = e.a
    for (let x = e.a; x <= e.b; x++) if (e.dir === 1 ? L[x] < L[j] : H[x] > H[j]) j = x
    let k = j
    for (let x = j; x >= e.a; x--) if (e.dir === 1 ? C[x] < O[x] : C[x] > O[x]) { k = x; break }
    if (k >= e.b) continue
    const lo = L[k], hi = H[k]
    let dead = -1
    for (let x = e.b + 1; x < n; x++) if (e.dir === 1 ? C[x] < lo : C[x] > hi) { dead = x; break }
    if (c.ob && dead < 0) zs.push({ k: 'OB', label: 'OB', dir: e.dir, lo, hi, a: k, b: far, src: e.b })
    if (c.bb && dead > 0) zs.push({ k: 'BB', label: 'BB', dir: e.dir === 1 ? -1 : 1, lo, hi, a: dead, b: far, src: dead })
  }
  if (c.mb) {
    // a swing that fails to pass the prior swing, then structure breaks the other way: the failed swing's candle is the block
    for (let q = 1; q < S.ph.length; q++) {
      const a = S.ph[q - 1], z = S.ph[q]
      if (z.p >= a.p) continue
      const brk = S.brks.find(e => e.dir === 1 && e.b > z.i && e.p >= a.p)
      if (!brk) continue
      const k = z.i
      zs.push({ k: 'MB', label: 'MB', dir: 1, lo: L[k], hi: H[k], a: k, b: far, src: brk.b })
    }
    for (let q = 1; q < S.pl.length; q++) {
      const a = S.pl[q - 1], z = S.pl[q]
      if (z.p <= a.p) continue
      const brk = S.brks.find(e => e.dir === -1 && e.b > z.i && e.p <= a.p)
      if (!brk) continue
      const k = z.i
      zs.push({ k: 'MB', label: 'MB', dir: -1, lo: L[k], hi: H[k], a: k, b: far, src: brk.b })
    }
  }
  const gaps: { dir: 1 | -1; lo: number; hi: number; a: number; src: number; filled: number }[] = []
  if (c.fvg || c.ce || c.ifvg || c.bpr) {
    for (let i = 2; i < n; i++) {
      const min = c.fvgMin * A[i]
      let g: { dir: 1 | -1; lo: number; hi: number } | null = null
      if (L[i] > H[i - 2] && L[i] - H[i - 2] >= min) g = { dir: 1, lo: H[i - 2], hi: L[i] }
      else if (H[i] < L[i - 2] && L[i - 2] - H[i] >= min) g = { dir: -1, lo: H[i], hi: L[i - 2] }
      if (!g) continue
      let filled = -1, top = g.hi, bot = g.lo
      for (let m = i + 1; m < n; m++) {
        if (g.dir === 1) { if (L[m] < top) { top = Math.max(L[m], bot); if (L[m] <= bot) { filled = m; break } } }
        else { if (H[m] > bot) { bot = Math.min(H[m], top); if (H[m] >= top) { filled = m; break } } }
      }
      gaps.push({ dir: g.dir, lo: bot, hi: top, a: i - 1, src: i, filled })
      if (c.fvg && filled < 0) zs.push({ k: 'FVG', label: 'FVG', dir: g.dir, lo: bot, hi: top, a: i - 1, b: far, src: i })
      if (c.ifvg && filled > 0) zs.push({ k: 'IFVG', label: 'IFVG', dir: g.dir === 1 ? -1 : 1, lo: g.lo, hi: g.hi, a: filled, b: far, src: filled })
    }
    if (c.ce) for (const g of gaps.filter(x => x.filled < 0).slice(-3)) out.lines.push({ k: 'ce', label: 'CE', p: (g.lo + g.hi) / 2, a: g.a, b: far, d: 'CE' })
    if (c.bpr) {
      const open = gaps.filter(x => x.filled < 0)
      for (let i = 0; i < open.length; i++) for (let j = i + 1; j < open.length; j++) {
        const p = open[i], q = open[j]
        if (p.dir === q.dir) continue
        const lo = Math.max(p.lo, q.lo), hi = Math.min(p.hi, q.hi)
        if (hi - lo > 0) zs.push({ k: 'BPR', label: 'BPR', dir: 0, lo, hi, a: Math.min(p.a, q.a), b: far, src: Math.max(p.src, q.src) })
      }
    }
  }
  if (c.rej) for (const s of sweepBars.slice(0, 3)) {
    const k = s.i, body = s.up ? Math.min(O[k], C[k]) : Math.max(O[k], C[k])
    zs.push({ k: 'REJ', label: 'REJ', dir: s.up ? -1 : 1, lo: s.up ? body : L[k], hi: s.up ? H[k] : body, a: k, b: far, src: k })
  }
  // keep the most recent of each kind and drop near-duplicates
  const keep = (k: string, lim: number) => zs.filter(z => z.k === k).sort((p, q) => q.src - p.src).slice(0, lim)
  const kept: Z[] = [...keep('OB', c.obKeep), ...keep('BB', 2), ...keep('MB', 2), ...keep('FVG', c.fvgKeep), ...keep('IFVG', 2), ...keep('BPR', 1), ...keep('REJ', 2)]
  for (const z of kept) out.zones.push({ k: z.k, label: z.label, dir: z.dir, lo: z.lo, hi: z.hi, a: z.a, b: z.b, d: z.k })

  // ---- dealing range, premium/discount, OTE
  const hiP = S.ph[S.ph.length - 1], loP = S.pl[S.pl.length - 1]
  let range: { hi: number; lo: number; eq: number; a: number; up: boolean } | null = null
  if (hiP && loP && hiP.p > loP.p) {
    range = { hi: hiP.p, lo: loP.p, eq: (hiP.p + loP.p) / 2, a: Math.min(hiP.i, loP.i), up: hiP.i > loP.i }
    if (c.range) {
      out.lines.push({ k: 'range', label: 'PREMIUM', p: range.hi, a: range.a, b: far, d: 'RANGE' })
      out.lines.push({ k: 'range', label: 'EQUILIBRIUM 0.5', p: range.eq, a: range.a, b: far, d: 'RANGE' })
      out.lines.push({ k: 'range', label: 'DISCOUNT', p: range.lo, a: range.a, b: far, d: 'RANGE' })
    }
    if (c.ote) {
      const d = range.hi - range.lo, up = range.up
      const a1 = up ? range.hi - d * 0.62 : range.lo + d * 0.62
      const a2 = up ? range.hi - d * 0.79 : range.lo + d * 0.79
      out.zones.push({ k: 'OTE', label: 'OTE 62-79', dir: up ? 1 : -1, lo: Math.min(a1, a2), hi: Math.max(a1, a2), a: range.a, b: far, d: 'OTE' })
    }
  }

  // ---- time: session windows, power of three, Judas swing (15-minute bars only)
  if (intra && (c.kz || c.po3 || c.judas)) {
    const g = groupsOf(b, dkey).slice(-3)
    const sess = g[g.length - 1]
    if (sess) {
      if (c.kz) {
        const per = Math.max(1, Math.round((sess.t - sess.f + 1) / 3))
        const names = ['OPEN', 'MID', 'CLOSE']
        for (let i = 0; i < 3; i++) out.bands.push({ a: sess.f + i * per, b: Math.min(sess.t, sess.f + (i + 1) * per), label: names[i], d: 'KZ' })
      }
      const dir = C[sess.t] >= O[sess.f] ? 1 : -1
      if (c.po3) {
        let ext = sess.f
        for (let x = sess.f; x <= sess.t; x++) if (dir === 1 ? L[x] < L[ext] : H[x] > H[ext]) ext = x
        out.marks.push({ i: sess.f, up: dir === 1, label: 'ACC', k: 'po3', d: 'PO3' })
        out.marks.push({ i: ext, up: dir !== 1, label: 'MANIP', k: 'po3', d: 'PO3' })
        out.marks.push({ i: sess.t, up: dir === 1, label: 'DIST', k: 'po3', d: 'PO3' })
      }
      if (c.judas) {
        const first = sess.f + Math.max(1, Math.round((sess.t - sess.f + 1) * 0.25))
        let e = sess.f
        for (let x = sess.f; x <= first; x++) if (dir === 1 ? L[x] < L[e] : H[x] > H[e]) e = x
        const falseMove = dir === 1 ? L[e] < O[sess.f] : H[e] > O[sess.f]
        if (falseMove) out.marks.push({ i: e, up: dir !== 1, label: 'JUDAS', k: 'judas', d: 'JUDAS' })
      }
    }
  }
  note('kz', 'نوافذ الجلسة', 'Session windows', intra ? 'ok' : 'intra')
  note('po3', 'Power of 3', 'Power of three', intra ? 'ok' : 'intra')
  note('judas', 'Judas Swing', 'Judas swing', intra ? 'ok' : 'intra')

  // ---- daily bias and draw on liquidity: a written read of the structure above
  if (c.bias) {
    const px = C[n - 1]
    const pool = range ? (range.up ? 'PDH' : 'PDL') : ''
    const where = range ? (px > range.eq ? (out.trend === -1 ? 'premium' : 'premium') : 'discount') : ''
    const drawUp = [...S.ph].reverse().find(x => x.p > px), drawDn = [...S.pl].reverse().find(x => x.p < px)
    const draw = out.trend === 1 ? drawUp : out.trend === -1 ? drawDn : drawUp || drawDn
    const dirAr = out.trend === 1 ? 'صاعد' : out.trend === -1 ? 'هابط' : 'غير واضح'
    const dirEn = out.trend === 1 ? 'up' : out.trend === -1 ? 'down' : 'unclear'
    out.biasAr = `الاتجاه ${dirAr}${where ? ' · السعر في ' + (where === 'premium' ? 'البريميوم' : 'الديسكاونت') : ''}${draw ? ' · هدف السيولة ' + draw.p.toFixed(2) : ''}${pool ? ' · ' + pool : ''}`
    out.biasEn = `Trend ${dirEn}${where ? ' · price in ' + where : ''}${draw ? ' · draw ' + draw.p.toFixed(2) : ''}${pool ? ' · ' + pool : ''}`
    note('bias', 'الانحياز اليومي', 'Daily bias', 'text')
  }

  // ---- SMT divergence against a second series: one takes the extreme, the other refuses
  if (c.smt && peer && peer.length > 20) {
    const last = (x: Bar[]) => x.slice(-60)
    const pb = last(b), qb = last(peer)
    const m = Math.min(pb.length, qb.length)
    if (m > 20) {
      const p1 = pb.slice(pb.length - m), q1 = qb.slice(qb.length - m)
      const hI = p1.reduce((best, x, i) => x[2] > p1[best][2] ? i : best, 0)
      const lI = p1.reduce((best, x, i) => x[3] < p1[best][3] ? i : best, 0)
      const qHi = q1.reduce((best, x, i) => x[2] > q1[best][2] ? i : best, 0)
      const qLo = q1.reduce((best, x, i) => x[3] < q1[best][3] ? i : best, 0)
      const bear = hI > m - 6 && qHi < m - 6
      const bull = lI > m - 6 && qLo < m - 6
      if (bear) out.marks.push({ i: n - m + hI, up: false, label: 'SMT', k: 'smt', d: 'SMT' })
      if (bull) out.marks.push({ i: n - m + lI, up: true, label: 'SMT', k: 'smt', d: 'SMT' })
      note('smt', bear || bull ? 'تباعد SMT مع ' + c.smtSym : 'مفيش تباعد SMT مع ' + c.smtSym, bear || bull ? 'SMT divergence against ' + c.smtSym : 'No SMT divergence against ' + c.smtSym, 'peer')
    }
  } else note('smt', 'يحتاج سهم مقارنة', 'Needs a comparison ticker', 'peer')

  // anything switched on that the data cannot carry says so once, in the panel
  const missing = CONCEPTS.filter(x => x.need === 'intra' && !intra && c[x.k as 'kz'] === true)
  for (const m2 of missing) note(m2.k as string, m2.ar + ' · يحتاج شموع 15 دقيقة', m2.en + ' · needs 15-minute bars', 'intra')
  return out
}

// ---------- the read: the school's own analysis of the stock on screen ----------
// Every line is computed from the same output the chart draws, so the panel and the drawing cannot disagree, and
// every line names the property it comes from so tapping it opens that property's explanation.
export type ReadLine = { k: string; ar: string; en: string; tone: 'up' | 'dn' | 'mut' }

export function readIct(b: Bar[], c: IctCfg, o: IctOut, intra: boolean): ReadLine[] {
  const L: ReadLine[] = []
  const n = b.length
  if (!c.master || n < 20) return L
  const px = b[n - 1][4]
  const dt = (i: number) => (i >= 0 && i < n ? new Date(b[i][0] * 1000).toISOString().slice(0, 10) : '')
  const money = (v: number) => v.toFixed(2)
  // how far a level sits from price, and on which side, so nothing reads as "nearest" when it is 15% away
  const side = (v: number) => Math.abs((v - px) / px * 100).toFixed(1) + '% ' + (v >= px ? 'فوق السعر' : 'تحت السعر')
  const sideEn = (v: number) => Math.abs((v - px) / px * 100).toFixed(1) + '% ' + (v >= px ? 'above' : 'below')
  const fromLevel = (v: number) => Math.abs((v - px) / px * 100).toFixed(1) + '% ' + (v >= px ? 'تحت المستوى' : 'فوق المستوى')
  const fromLevelEn = (v: number) => Math.abs((v - px) / px * 100).toFixed(1) + '% ' + (v >= px ? 'below the level' : 'above the level')
  // how long ago a bar was, in sessions, so a six-week-old sweep is not read as this week's
  const age = (i: number) => n - 1 - i
  const freshAr = (i: number) => age(i) <= 10 ? 'حديث' : `قديم (${age(i)} شمعة)`
  const freshEn = (i: number) => age(i) <= 10 ? 'recent' : `old (${age(i)} bars)`
  const tone = o.trend === 1 ? 'up' : o.trend === -1 ? 'dn' : 'mut'

  // 1. structure and its last shift
  const brks = o.lines.filter(l => l.k === 'brk')
  const last = brks[brks.length - 1]
  const trendAr = o.trend === 1 ? 'صاعد' : o.trend === -1 ? 'هابط' : 'مش واضح'
  const trendEn = o.trend === 1 ? 'up' : o.trend === -1 ? 'down' : 'unclear'
  if (last) {
    L.push({ k: last.label, tone, ar: `الهيكل ${trendAr}: آخر ${last.label === 'BOS' ? 'كسر هيكل' : 'تغير هيكل'} عند ${money(last.p)} بتاريخ ${dt(last.b)}، ${freshAr(last.b)}${last.strong ? '، ومصحوب بحركة قوية' : ''}، والسعر ${fromLevel(last.p)}.`, en: `Structure is ${trendEn}: last ${last.label} at ${money(last.p)} on ${dt(last.b)}, ${freshEn(last.b)}${last.strong ? ', with displacement' : ''}; price is ${fromLevelEn(last.p)}.` })
  } else L.push({ k: 'BOS', tone, ar: `الهيكل ${trendAr}: مفيش كسر مؤكد على الشموع المعروضة.`, en: `Structure is ${trendEn}: no confirmed break on the bars shown.` })

  // 2. liquidity already taken
  const sw = o.marks.filter(m => m.k === 'sweep')[0]
  if (sw) L.push({ k: 'SWEEP', tone: 'mut', ar: `آخر سيولة اتكنست: ${sw.up ? 'قاع' : 'قمة'} عند ${money(b[sw.i][sw.up ? 3 : 2])} بتاريخ ${dt(sw.i)}، ${freshAr(sw.i)}، والسعر قفل راجع جوّه المستوى.`, en: `Last liquidity taken: a ${sw.up ? 'low' : 'high'} at ${money(b[sw.i][sw.up ? 3 : 2])} on ${dt(sw.i)}, ${freshEn(sw.i)}, with the close back inside the level.` })

  // 3. the liquidity it is drawing toward
  const pools = o.lines.filter(l => (l.k === 'pool' || l.k === 'lv') && Math.abs(l.p - px) / px <= 0.25)
  const above = pools.filter(l => l.p > px).sort((a, q) => a.p - q.p)[0]
  const below = pools.filter(l => l.p < px).sort((a, q) => q.p - a.p)[0]
  if (above || below) L.push({ k: (above || below)!.label.replace(' ', ''), tone: 'mut',
    ar: `السيولة الجاية: ${above ? above.label + ' عند ' + money(above.p) + ' (' + side(above.p) + ')' : 'مفيش مستوى قريب فوق السعر'}${below ? ' · ' + below.label + ' عند ' + money(below.p) + ' (' + side(below.p) + ')' : ''}.`,
    en: `Liquidity ahead: ${above ? above.label + ' at ' + money(above.p) + ' (' + sideEn(above.p) + ')' : 'nothing near above price'}${below ? ' · ' + below.label + ' at ' + money(below.p) + ' (' + sideEn(below.p) + ')' : ''}.` })

  // 4. imbalance and the blocks that matter, with their price ranges
  const zOf = (k: string) => o.zones.filter(z => z.k === k).sort((a, q) => Math.abs((a.hi + a.lo) / 2 - px) - Math.abs((q.hi + q.lo) / 2 - px))[0]
  const fv = zOf('FVG'), ob = zOf('OB')
  if (fv) L.push({ k: 'FVG', tone: 'mut', ar: `أقرب فجوة قيمة عادلة: ${money(fv.lo)} – ${money(fv.hi)} (${fv.dir === 1 ? 'صاعدة' : 'هابطة'})، ${side((fv.lo + fv.hi) / 2)}، ولسه متملتش.`, en: `Nearest fair value gap: ${money(fv.lo)} – ${money(fv.hi)} (${fv.dir === 1 ? 'bullish' : 'bearish'}), ${sideEn((fv.lo + fv.hi) / 2)}, still unfilled.` })
  if (ob) L.push({ k: 'OB', tone: ob.dir === 1 ? 'up' : 'dn', ar: `أقرب Order Block: ${money(ob.lo)} – ${money(ob.hi)} (${ob.dir === 1 ? 'طلب' : 'عرض'})، ${side((ob.lo + ob.hi) / 2)}${ob.dir === o.trend ? '، ومتفق مع اتجاه الهيكل' : '، وعكس اتجاه الهيكل'}.`, en: `Nearest order block: ${money(ob.lo)} – ${money(ob.hi)} (${ob.dir === 1 ? 'demand' : 'supply'}), ${sideEn((ob.lo + ob.hi) / 2)}${ob.dir === o.trend ? ', in line with the structure' : ', against the structure'}.` })

  // 5. premium or discount
  const rl = o.lines.filter(l => l.k === 'range')
  const hi = rl.find(l => l.label === 'PREMIUM'), eq = rl.find(l => l.label.startsWith('EQUILIBRIUM')), lo = rl.find(l => l.label === 'DISCOUNT')
  if (hi && lo && eq) {
    const where = px > eq.p ? 'premium' : 'discount'
    L.push({ k: 'RANGE', tone: px > eq.p ? 'dn' : 'up', ar: `المدى ${money(lo.p)} – ${money(hi.p)} من آخر قمة وقاع مؤكدين، ${freshAr(hi.a)}، والتوازن ${money(eq.p)}، والسعر في ${where === 'premium' ? 'البريميوم (غالي)' : 'الديسكاونت (رخيص)'}.`, en: `Range ${money(lo.p)} – ${money(hi.p)} from the last confirmed swing high and low, ${freshEn(hi.a)}, equilibrium ${money(eq.p)}; price is in ${where}.` })
  }

  // 6. is price in an entry zone, and what cancels it
  const inside = o.zones.filter(z => px <= z.hi && px >= z.lo && z.dir !== 0).sort((a, q) => (q.hi - q.lo) - (a.hi - a.lo))[0]
  if (inside) {
    const inv = inside.dir === 1 ? inside.lo : inside.hi
    L.push({ k: inside.k, tone: inside.dir === 1 ? 'up' : 'dn',
      ar: `السعر جوه ${inside.label} ${money(inside.lo)} – ${money(inside.hi)}${inside.dir === o.trend ? ' ومتفق مع اتجاه الهيكل' : ' وعكس اتجاه الهيكل'}. اللي يلغيها إغلاق ${inside.dir === 1 ? 'تحت' : 'فوق'} ${money(inv)}.`,
      en: `Price is inside the ${inside.label} ${money(inside.lo)} – ${money(inside.hi)}, ${inside.dir === o.trend ? 'in line with the structure' : 'against the structure'}. A close ${inside.dir === 1 ? 'below' : 'above'} ${money(inv)} cancels it.` })
  } else {
    const near = ob || fv
    if (near) L.push({ k: near.k, tone: 'mut', ar: `السعر مش جوه منطقة دخول دلوقتي؛ أقرب منطقة ${near.label} ${money(near.lo)} – ${money(near.hi)}.`, en: `Price is not inside an entry zone; the nearest is the ${near.label} at ${money(near.lo)} – ${money(near.hi)}.` })
  }

  // 7. timing: what the data can and cannot say
  if (intra) {
    const jd = o.marks.filter(m => m.k === 'judas').slice(-1)[0]
    const po = o.marks.filter(m => m.k === 'po3')
    L.push({ k: 'KZ', tone: 'mut', ar: `التوقيت على شموع 15 دقيقة: ${o.bands.length} نوافذ جلسة${po.length ? '، و Power of 3 مقسومة على آخر جلسة' : ''}${jd ? '، وفيه Judas swing في أول الجلسة' : '، ومفيش Judas swing واضح'}.`, en: `Timing on 15-minute bars: ${o.bands.length} session windows${po.length ? ', power of three split over the last session' : ''}${jd ? ', with a Judas swing early in the session' : ', with no clear Judas swing'}.` })
  } else {
    L.push({ k: 'KZ', tone: 'mut', ar: `التوقيت: القراءة فوق كلها على الشموع اليومية، وهي اللي بتحدد الاتجاه والسيولة والمناطق. توقيت الجلسة نفسها (نوافذ الافتتاح والمنتصف والإغلاق، وتلاعب أول الجلسة) بيتقرأ على شموع 15 دقيقة: حوّل الإطار الزمني لـ 15m من تحت الشارت وهتلاقي النوافذ و Power of 3 و Judas مرسومين على آخر جلسة.`, en: `Timing: everything above is read on the daily bars, which set the direction, the liquidity and the zones. The session's own timing (the open, mid and close windows, and the manipulation early in the session) is read on 15-minute bars: switch the timeframe to 15m under the chart and the windows, power of three and the Judas swing are drawn on the last session.` })
  }
  return L
}
