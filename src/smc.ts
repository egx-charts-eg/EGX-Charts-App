// TradinGo Chart: structure / liquidity / zone engine. Pure functions, no I/O, deterministic for the same bars and settings.
// Bars are [time, open, high, low, close, volume]. Everything here is computed from the bars the app already loads.
export type Bar = number[]

export type Params = {
  majorOn: boolean; majorLen: number; minorOn: boolean; minorLen: number; keep: number; trendLine: boolean; tags: boolean
  eqOn: boolean; eqTol: number; sweepOn: boolean; sweepKeep: number; idmOn: boolean
  obOn: boolean; obKeep: number; ahead: number; mobOn: boolean; mobKeep: number; bbOn: boolean; bbKeep: number
  fvgOn: boolean; fvgMin: number; fvgKeep: number
  pdOn: boolean
  lvDay: boolean; lvWeek: boolean; lvMonth: boolean
  tradeOn: boolean
}
export const DEF: Params = {
  majorOn: true, majorLen: 20, minorOn: false, minorLen: 5, keep: 10, trendLine: true, tags: true,
  eqOn: false, eqTol: 0.15, sweepOn: true, sweepKeep: 6, idmOn: false,
  obOn: true, obKeep: 4, ahead: 20, mobOn: true, mobKeep: 3, bbOn: false, bbKeep: 3,
  fvgOn: true, fvgMin: 0.2, fvgKeep: 6,
  pdOn: true,
  lvDay: true, lvWeek: true, lvMonth: false,
  tradeOn: true,
}

export type Tag = { i: number; p: number; k: 'HH' | 'HL' | 'LH' | 'LL'; lvl: 'major' | 'minor' }
export type Brk = { k: 'BOS' | 'MSS'; dir: 1 | -1; lvl: 'major' | 'minor'; p: number; a: number; b: number; ox: number; op: number }
export type Zone = { k: 'OB' | 'MOB' | 'BB' | 'FVG'; dir: 1 | -1; lo: number; hi: number; a: number; b: number; src: number }
export type Eq = { k: 'EQH' | 'EQL'; a: number; b: number; p: number }
export type Sweep = { dir: 1 | -1; i: number; p: number; a: number; name: string }
export type Idm = { dir: 1 | -1; p: number; a: number; b: number }
export type Level = { k: 'PDH' | 'PDL' | 'PWH' | 'PWL' | 'PMH' | 'PML'; p: number }
export type Trade = { dir: 1 | -1; lo: number; hi: number; stop: number; target: number; rr: number; a: number }
export type Out = {
  n: number; atr: number; trend: 0 | 1 | -1
  tags: Tag[]; brks: Brk[]; zones: Zone[]; eqs: Eq[]; sweeps: Sweep[]; idms: Idm[]; levels: Level[]
  pd: { hi: number; lo: number; eq: number; a: number } | null
  trade: Trade | null
  info: { major: number; minor: number; shortened: boolean }
}

type Pv = { i: number; p: number }
const maxR = (a: number[], f: number, t: number) => { let m = -Infinity; for (let i = f; i <= t; i++) if (a[i] > m) m = a[i]; return m }
const minR = (a: number[], f: number, t: number) => { let m = Infinity; for (let i = f; i <= t; i++) if (a[i] < m) m = a[i]; return m }

export function atrOf(b: Bar[], len = 14): number[] {
  const o: number[] = []; let s = 0
  for (let i = 0; i < b.length; i++) {
    const tr = i === 0 ? b[i][2] - b[i][3] : Math.max(b[i][2] - b[i][3], Math.abs(b[i][2] - b[i - 1][4]), Math.abs(b[i][3] - b[i - 1][4]))
    if (i < len) { s += tr; o.push(s / (i + 1)) } else o.push((o[i - 1] * (len - 1) + tr) / len)
  }
  return o
}

function pivots(H: number[], L: number[], len: number): { ph: Pv[]; pl: Pv[] } {
  const n = H.length, ph: Pv[] = [], pl: Pv[] = []
  for (let p = len; p + len < n; p++) {
    if (H[p] > maxR(H, p - len, p - 1) && H[p] >= maxR(H, p + 1, p + len)) ph.push({ i: p, p: H[p] })
    if (L[p] < minR(L, p - len, p - 1) && L[p] <= minR(L, p + 1, p + len)) pl.push({ i: p, p: L[p] })
  }
  return { ph, pl }
}

function structure(b: Bar[], len: number, lvl: 'major' | 'minor') {
  const n = b.length, H = b.map(x => x[2]), L = b.map(x => x[3]), C = b.map(x => x[4])
  const { ph, pl } = pivots(H, L, len)
  const phAt = new Map(ph.map(x => [x.i, x])), plAt = new Map(pl.map(x => [x.i, x]))
  const tags: Tag[] = [], brks: Brk[] = []
  let lastH: (Pv & { crossed: boolean }) | null = null, lastL: (Pv & { crossed: boolean }) | null = null, prevH: Pv | null = null, prevL: Pv | null = null, trend: 0 | 1 | -1 = 0
  for (let i = 0; i < n; i++) {
    const p = i - len
    if (p >= len) {
      const h = phAt.get(p), l = plAt.get(p)
      if (h) { if (prevH) tags.push({ i: p, p: h.p, k: h.p > prevH.p ? 'HH' : 'LH', lvl }); prevH = h; lastH = { ...h, crossed: false } }
      if (l) { if (prevL) tags.push({ i: p, p: l.p, k: l.p > prevL.p ? 'HL' : 'LL', lvl }); prevL = l; lastL = { ...l, crossed: false } }
    }
    if (lastH && !lastH.crossed && C[i] > lastH.p) {
      brks.push({ k: trend === -1 ? 'MSS' : 'BOS', dir: 1, lvl, p: lastH.p, a: lastH.i, b: i, ox: lastL ? lastL.i : lastH.i, op: lastL ? lastL.p : lastH.p })
      lastH.crossed = true; trend = 1
    }
    if (lastL && !lastL.crossed && C[i] < lastL.p) {
      brks.push({ k: trend === 1 ? 'MSS' : 'BOS', dir: -1, lvl, p: lastL.p, a: lastL.i, b: i, ox: lastH ? lastH.i : lastL.i, op: lastH ? lastH.p : lastL.p })
      lastL.crossed = true; trend = -1
    }
  }
  return { tags, brks, trend, ph, pl }
}

const dkey = (t: number) => new Date(t * 1000).toISOString().slice(0, 10)
const wkey = (t: number) => { const d = new Date(t * 1000); const dow = (d.getUTCDay() + 6) % 7; return dkey(t - dow * 86400) }
const mkey = (t: number) => dkey(t).slice(0, 7)
function groupsOf(b: Bar[], key: (t: number) => string) { const g: { k: string; f: number; t: number; hi: number; lo: number }[] = []; b.forEach((x, i) => { const k = key(x[0]); const l = g[g.length - 1]; if (l && l.k === k) { l.t = i; l.hi = Math.max(l.hi, x[2]); l.lo = Math.min(l.lo, x[3]) } else g.push({ k, f: i, t: i, hi: x[2], lo: x[3] }) }); return g }

// drop a zone when it mostly overlaps a zone already kept (same side), so no stacked duplicate boxes
function thin<T extends { lo: number; hi: number; dir: 1 | -1 }>(zs: T[], keep: number): T[] {
  const r: T[] = []
  for (const z of zs) {
    if (r.length >= keep) break
    const dup = r.some(k => { if (k.dir !== z.dir) return false; const o = Math.min(k.hi, z.hi) - Math.max(k.lo, z.lo); return o > 0.4 * Math.min(k.hi - k.lo, z.hi - z.lo) })
    if (!dup) r.push(z)
  }
  return r
}

export function compute(b: Bar[], pr: Params): Out {
  const n = b.length
  const out: Out = { n, atr: 0, trend: 0, tags: [], brks: [], zones: [], eqs: [], sweeps: [], idms: [], levels: [], pd: null, trade: null, info: { major: 0, minor: 0, shortened: false } }
  if (n < 12) return out
  const O = b.map(x => x[1]), H = b.map(x => x[2]), L = b.map(x => x[3]), C = b.map(x => x[4]), A = atrOf(b)
  out.atr = A[n - 1]
  // swing lengths: shorten the major length when there are too few bars, hide it when that is not meaningful
  let major = pr.majorLen, shortened = false
  if (n < 2 * major + 10) { major = Math.floor((n - 10) / 2); shortened = true }
  const majorOk = pr.majorOn && major >= 8
  let minor = pr.minorLen; if (n < 2 * minor + 6) minor = Math.max(2, Math.floor((n - 6) / 2))
  out.info = { major: majorOk ? major : 0, minor, shortened: shortened && majorOk }
  const S = structure(b, minor, 'minor'), M = majorOk ? structure(b, major, 'major') : null
  const sets = [...(pr.minorOn ? [S] : []), ...(M ? [M] : [])]
  const lead = M && M.brks.length ? M : S
  out.trend = (M && M.trend !== 0 ? M.trend : S.trend) as 0 | 1 | -1
  // structure labels, last `keep` per level
  for (const st of [S, M]) { if (!st) continue; if (st === S && !pr.minorOn) continue
    out.brks.push(...st.brks.slice(-pr.keep)); out.tags.push(...st.tags.slice(-pr.keep * 2)) }
  // order blocks from every structure break of the enabled levels
  const all = sets.flatMap(s => s.brks)
  type Ob = { k: 'OB' | 'MOB'; dir: 1 | -1; lo: number; hi: number; c: number; b: number; dead: number }
  const obs = new Map<string, Ob>()
  for (const e of all) {
    let j = e.a, k = e.a
    if (e.dir === 1) { j = e.a; for (let x = e.a; x <= e.b; x++) if (L[x] < L[j]) j = x; k = j; for (let x = j; x >= e.a; x--) if (C[x] < O[x]) { k = x; break } }
    else { j = e.a; for (let x = e.a; x <= e.b; x++) if (H[x] > H[j]) j = x; k = j; for (let x = j; x >= e.a; x--) if (C[x] > O[x]) { k = x; break } }
    if (k >= e.b) continue
    const id = k + ':' + e.dir; const prev = obs.get(id)
    if (prev && !(e.k === 'MSS' && prev.k === 'OB')) continue
    const z: Ob = { k: e.k === 'MSS' ? 'MOB' : 'OB', dir: e.dir, lo: L[k], hi: H[k], c: k, b: e.b, dead: -1 }
    for (let x = e.b + 1; x < n; x++) if (e.dir === 1 ? C[x] < z.lo : C[x] > z.hi) { z.dead = x; break }
    obs.set(id, z)
  }
  const ob = [...obs.values()].sort((p, q) => q.b - p.b || p.c - q.c)
  const live = (k: 'OB' | 'MOB') => ob.filter(z => z.k === k && z.dead < 0)
  const keepOb = pr.obOn ? thin(live('OB'), pr.obKeep) : [], keepM = pr.mobOn ? thin(live('MOB').filter(m => !keepOb.some(o => o.c === m.c)), pr.mobKeep) : []
  const far = n - 1 + pr.ahead
  for (const z of [...keepOb, ...keepM]) out.zones.push({ k: z.k, dir: z.dir, lo: z.lo, hi: z.hi, a: z.c, b: far, src: z.b })
  // breaker blocks: an order block that was closed through flips to the other side until closed through again
  if (pr.bbOn) {
    const bb: Zone[] = []
    for (const z of ob) { if (z.dead < 0) continue
      const dir = (z.dir === 1 ? -1 : 1) as 1 | -1; let end = -1
      for (let x = z.dead + 1; x < n; x++) if (dir === -1 ? C[x] > z.hi : C[x] < z.lo) { end = x; break }
      if (end < 0) bb.push({ k: 'BB', dir, lo: z.lo, hi: z.hi, a: z.dead, b: far, src: z.dead }) }
    out.zones.push(...thin(bb.sort((p, q) => q.src - p.src), pr.bbKeep))
  }
  // fair value gaps, shrinking as they fill
  if (pr.fvgOn) {
    const g: Zone[] = []
    for (let i = 2; i < n; i++) {
      const min = pr.fvgMin * A[i]
      if (L[i] > H[i - 2] && L[i] - H[i - 2] >= min) {
        let hi = L[i]; const lo = H[i - 2]; let dead = false
        for (let m = i + 1; m < n; m++) if (L[m] < hi) { hi = L[m]; if (hi <= lo) { dead = true; break } }
        if (!dead) g.push({ k: 'FVG', dir: 1, lo, hi, a: i - 1, b: far, src: i })
      } else if (H[i] < L[i - 2] && L[i - 2] - H[i] >= min) {
        let lo = H[i]; const hi = L[i - 2]; let dead = false
        for (let m = i + 1; m < n; m++) if (H[m] > lo) { lo = H[m]; if (lo >= hi) { dead = true; break } }
        if (!dead) g.push({ k: 'FVG', dir: -1, lo, hi, a: i - 1, b: far, src: i })
      }
    }
    out.zones.push(...thin(g.sort((p, q) => q.src - p.src), pr.fvgKeep))
  }
  // liquidity: equal highs / lows from minor pivots
  const eqAll: Eq[] = []
  const eqScan = (pv: Pv[], hi: boolean) => { pv.forEach((q, qi) => { const tol = pr.eqTol * A[q.i]
    for (let pi = qi - 1; pi >= Math.max(0, qi - 8); pi--) { const p = pv[pi]; if (q.i - p.i < 3) continue
      if (Math.abs(p.p - q.p) > tol) continue
      const mid = hi ? maxR(H, p.i + 1, q.i - 1) : minR(L, p.i + 1, q.i - 1)
      if (hi ? mid > Math.max(p.p, q.p) : mid < Math.min(p.p, q.p)) continue
      eqAll.push({ k: hi ? 'EQH' : 'EQL', a: p.i, b: q.i, p: (p.p + q.p) / 2 }); break } }) }
  eqScan(S.ph, true); eqScan(S.pl, false)
  if (pr.eqOn) out.eqs = eqAll.sort((p, q) => q.b - p.b).slice(0, 6)
  // liquidity sweeps: wick through an old level, close back inside (a close beyond the level is a break, not a sweep)
  if (pr.sweepOn || pr.pdOn) {
    type Lq = { hi: boolean; p: number; a: number; from: number; to: number; name: string }
    const lqs: Lq[] = []
    if (pr.sweepOn) {
      for (const p of S.ph) lqs.push({ hi: true, p: p.p, a: p.i, from: p.i + minor + 1, to: n - 1, name: 'Sweep' })
      for (const p of S.pl) lqs.push({ hi: false, p: p.p, a: p.i, from: p.i + minor + 1, to: n - 1, name: 'Sweep' })
      for (const e of eqAll) lqs.push({ hi: e.k === 'EQH', p: e.p, a: e.a, from: e.b + minor + 1, to: n - 1, name: 'Sweep' })
    }
    if (pr.pdOn) {
      const dg = groupsOf(b, dkey)
      for (let g = 1; g < dg.length; g++) for (let x = dg[g].f; x <= dg[g].t; x++) { if (x < n - 40) continue
        lqs.push({ hi: true, p: dg[g - 1].hi, a: dg[g - 1].f, from: x, to: x, name: 'PDH' }); lqs.push({ hi: false, p: dg[g - 1].lo, a: dg[g - 1].f, from: x, to: x, name: 'PDL' }) }
    }
    const byBar = new Map<string, Sweep>()
    for (const q of lqs) for (let x = q.from; x <= q.to && x < n; x++) {
      if (q.hi ? H[x] > q.p : L[x] < q.p) {
        if (q.hi ? C[x] < q.p : C[x] > q.p) { const key = x + (q.hi ? 'h' : 'l'); const cur = byBar.get(key); if (!cur || (q.hi ? q.p > cur.p : q.p < cur.p)) byBar.set(key, { dir: q.hi ? 1 : -1, i: x, p: q.p, a: q.a, name: q.name }) }
        break }
    }
    const sw = [...byBar.values()].sort((p, q) => q.i - p.i)
    out.sweeps = [...sw.filter(s => s.name === 'Sweep').slice(0, pr.sweepOn ? pr.sweepKeep : 0), ...sw.filter(s => s.name !== 'Sweep').slice(0, 1)].sort((p, q) => q.i - p.i)
  }
  // inducement: first minor pullback after a structure break
  if (pr.idmOn) {
    const src = pr.minorOn || !M ? S : M
    const len = src === S ? minor : major
    for (const e of src.brks.slice(-3)) {
      const pv = e.dir === 1 ? src.pl : src.ph, q = pv.find(x => x.i > e.b - 1 && x.i > e.a)
      if (!q) continue
      let end = n - 1 + 3
      for (let x = q.i + len + 1; x < n; x++) if (e.dir === 1 ? L[x] < q.p : H[x] > q.p) { end = x; break }
      out.idms.push({ dir: e.dir, p: q.p, a: q.i, b: end })
    }
  }
  // premium / discount from the current major swing range (minor range if there is no major)
  const rs = lead
  const lh = rs.ph[rs.ph.length - 1], ll = rs.pl[rs.pl.length - 1]
  if (lh && ll && lh.p > ll.p) out.pd = { hi: lh.p, lo: ll.p, eq: (lh.p + ll.p) / 2, a: Math.min(lh.i, ll.i) }
  // previous day / week / month
  const lv: Level[] = []
  const addL = (key: (t: number) => string, hk: Level['k'], lk: Level['k']) => { const g = groupsOf(b, key); if (g.length < 2) return; const p = g[g.length - 2]; lv.push({ k: hk, p: p.hi }, { k: lk, p: p.lo }) }
  if (pr.lvDay) addL(dkey, 'PDH', 'PDL'); if (pr.lvWeek) addL(wkey, 'PWH', 'PWL'); if (pr.lvMonth) addL(mkey, 'PMH', 'PML')
  out.levels = lv
  // trade model: nearest live order block that agrees with the overall trend, target at the nearest unbroken swing
  if (pr.tradeOn && out.trend !== 0) {
    const px = C[n - 1], d = out.trend, cand = [...live('OB'), ...live('MOB')].filter(z => z.dir === d && (d === 1 ? z.lo < px : z.hi > px))
    cand.sort((p, q) => d === 1 ? q.hi - p.hi : p.lo - q.lo)
    const z = cand[0]
    if (z) {
      const swings = (d === 1 ? [...S.ph, ...(M ? M.ph : [])] : [...S.pl, ...(M ? M.pl : [])]).filter(s => (d === 1 ? s.p > px : s.p < px) && (d === 1 ? maxR(H, s.i + 1, n - 1) <= s.p : minR(L, s.i + 1, n - 1) >= s.p))
      swings.sort((p, q) => d === 1 ? p.p - q.p : q.p - p.p)
      const t = swings[0]
      if (t) {
        const mid = (z.lo + z.hi) / 2, stop = d === 1 ? z.lo - 0.2 * A[n - 1] : z.hi + 0.2 * A[n - 1]
        const risk = Math.abs(mid - stop), rew = Math.abs(t.p - mid)
        if (risk > 0 && rew > 0) out.trade = { dir: d, lo: z.lo, hi: z.hi, stop, target: t.p, rr: Math.round(rew / risk * 10) / 10, a: z.c }
      }
    }
  }
  return out
}
