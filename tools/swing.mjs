// Swing record behind every golden zone the chart draws: the two bars the zone is measured from, how
// close each pivot sits to the next extreme in its own leg, how much slack the 3% retracement had, and
// whether a second feed agrees on those two bars. The chart computes the same zigzag on the client; this
// file is the audit trail, so a revision of the feed's bars shows up as a change here instead of silently
// moving the band. It never blocks the build: every failure is caught and written into the file.
import fs from 'fs'

const root = process.env.OUT_DIR ? new URL('file://' + process.env.OUT_DIR) : new URL('../public/data/', import.meta.url)
const dH = new URL('h/', root)
const out = new URL('swing.json', root)
const THS = [0.03, 0.02, 0.01]
const TIE = 0.5      // percent: a pivot this close to the next extreme can change bar on a small revision
const SLACK = 10     // percent: a retracement this close to its threshold can pick a different swing
const day = (s) => new Date(s * 1000).toISOString().slice(0, 10)
const r2 = (n) => Math.round(n * 100) / 100
const r3 = (n) => Math.round(n * 1000) / 1000

function pivots(b, pct) {
  const out = [], trig = []
  let dir = 0
  let hi = { i: 0, t: b[0][0], p: b[0][2] }, lo = { i: 0, t: b[0][0], p: b[0][3] }
  for (let i = 1; i < b.length; i++) {
    const H = b[i][2], Lo = b[i][3]
    if (dir >= 0 && H >= hi.p) hi = { i, t: b[i][0], p: H }
    if (dir <= 0 && Lo <= lo.p) lo = { i, t: b[i][0], p: Lo }
    if (dir >= 0 && hi.p > 0 && Lo <= hi.p * (1 - pct)) { out.push(hi); trig.push((hi.p - Lo) / hi.p); dir = -1; lo = { i, t: b[i][0], p: Lo } }
    else if (dir <= 0 && lo.p > 0 && H >= lo.p * (1 + pct)) { out.push(lo); trig.push((H - lo.p) / lo.p); dir = 1; hi = { i, t: b[i][0], p: H } }
  }
  if (dir === 1) { out.push(hi); trig.push(null) } else if (dir === -1) { out.push(lo); trig.push(null) }
  return { p: out, trig }
}

function zone(b) {
  for (const pct of THS) {
    const { p, trig } = pivots(b, pct)
    if (p.length < 2) continue
    const a = p[p.length - 2], c = p[p.length - 1]
    if (!(a.p > 0) || !(c.p > 0) || a.p === c.p || a.i === c.i) continue
    const hi = Math.max(a.p, c.p), lo = Math.min(a.p, c.p)
    if (!(hi - lo > 0)) continue
    return { pct, a, c, hi, lo, trig }
  }
  return null
}

function measure(b, z) {
  const i0 = Math.min(z.a.i, z.c.i), i1 = Math.max(z.a.i, z.c.i)
  const hiIdx = z.a.p >= z.c.p ? z.a.i : z.c.i
  const loIdx = z.a.p >= z.c.p ? z.c.i : z.a.i
  let otherHi = -Infinity, otherLo = Infinity
  for (let i = i0; i <= i1; i++) {
    if (i !== hiIdx && b[i][2] > otherHi) otherHi = b[i][2]
    if (i !== loIdx && b[i][3] < otherLo) otherLo = b[i][3]
  }
  const tieHigh = isFinite(otherHi) ? (z.hi - otherHi) / z.hi * 100 : null
  const tieLow = isFinite(otherLo) ? (otherLo - z.lo) / z.lo * 100 : null
  // A swing whose own leg holds a higher high or a lower low than the pivot is reading a bad print, not
  // a swing: WATP carries a 71.02 high inside a leg that ends on a 51.00 pivot.
  let legBad = null
  if (isFinite(otherHi) && otherHi > z.hi * 1.0025) legBad = 'a higher high inside the leg (' + otherHi + ' against the ' + z.hi + ' pivot)'
  else if (isFinite(otherLo) && otherLo < z.lo * 0.9975) legBad = 'a lower low inside the leg (' + otherLo + ' against the ' + z.lo + ' pivot)'
  const t = z.trig[z.trig.length - 3]
  const slack = t == null ? null : Math.abs(t - z.pct) / z.pct * 100
  return { tieHigh: tieHigh == null ? null : r2(tieHigh), tieLow: tieLow == null ? null : r2(tieLow), slack: slack == null ? null : r1(slack), legBad }
}
const r1 = (n) => Math.round(n * 10) / 10

function uncertain(m) {
  if (m.legBad) return true
  if (m.tieHigh != null && m.tieHigh < TIE) return true
  if (m.tieLow != null && m.tieLow < TIE) return true
  if (m.slack != null && m.slack < SLACK) return true
  return false
}

const started = Date.now()
const res = { at: new Date().toISOString(), rule: 'zigzag on daily highs and lows at 3%, then 2%, then 1%, last completed swing; the same rule the chart draws', source: 'bars from the free chart feed (tools/fetch-history.mjs)', thresholds: { tie: TIE, slack: SLACK }, count: 0, uncertain: 0, badLeg: 0, rows: {}, notes: [] }
try {
  const files = fs.readdirSync(dH).filter((f) => f.endsWith('.json'))
  for (const f of files) {
    const t = f.slice(0, -5)
    let b
    try { b = JSON.parse(fs.readFileSync(new URL(f, dH))) } catch { continue }
    if (!Array.isArray(b) || b.length < 60) continue
    const z = zone(b)
    if (!z) continue
    const m = measure(b, z)
    const row = {
      a: { d: day(z.a.t), p: z.a.p }, b: { d: day(z.c.t), p: z.c.p },
      dir: z.c.p > z.a.p ? 'up' : 'down', thr: Math.round(z.pct * 100),
      hi: z.hi, lo: z.lo, tieHigh: m.tieHigh, tieLow: m.tieLow, slack: m.slack,
      legBad: m.legBad, uncertain: uncertain(m),
    }
    res.rows[t] = row
    res.count++
    if (row.uncertain) res.uncertain++
    if (m.legBad) res.badLeg++
  }
} catch (e) {
  res.error = String(e && e.message ? e.message : e)
}
try { fs.writeFileSync(out, JSON.stringify(res)) } catch (e) { console.error('swing.json not written:', e.message) }
console.log('swing rows', res.count, 'uncertain', res.uncertain, 'bad leg', res.badLeg, res.error ? 'error ' + res.error : '')
process.exit(0)
