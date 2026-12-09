// Swing record behind every golden zone the chart draws: the two bars the zone is measured from, how
// close each pivot sits to the next extreme in its own leg, how much slack the 3% retracement had, whether
// a second feed agrees on those two bars, and whether our close matches the one the exchange prints. The chart computes the same zigzag on the client; this
// file is the audit trail, so a revision of the feed's bars shows up as a change here instead of silently
// moving the band. It never blocks the build: every failure is caught and written into the file.
import fs from 'fs'

const root = process.env.OUT_DIR ? new URL('file://' + process.env.OUT_DIR) : new URL('../public/data/', import.meta.url)
const dH = new URL('h/', root)
const out = new URL('swing.json', root)
const THS = [0.03, 0.02, 0.01]
const TIE = 0.3      // percent: a pivot this close to the next extreme can change bar on a small revision
const SLACK = 3      // percent: a retracement this close to its threshold can pick a different swing
const GAP = 0.5      // percent: our close against the exchange printed previous close, and against the second feed
const FEED_CAP = 40  // names checked against the second feed per build
const FEED_BUDGET = 90000
const day = (s) => new Date(s * 1000).toISOString().slice(0, 10)
const r2 = (n) => Math.round(n * 100) / 100
const r3 = (n) => Math.round(n * 1000) / 1000
const r1 = (n) => Math.round(n * 10) / 10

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

function uncertain(m) {
  if (m.legBad) return true
  if (m.tieHigh != null && m.tieHigh < TIE) return true
  if (m.tieLow != null && m.tieLow < TIE) return true
  if (m.slack != null && m.slack < SLACK) return true
  return false
}

// One bar from the second feed, by date. Never throws: a name it cannot read says so instead of passing.
async function secondFeed(t, row) {
  const url = 'https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(t + '.CA') + '?range=2y&interval=1d'
  let j
  try {
    const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; swing-check)' }, signal: AbortSignal.timeout(5000) })
    if (!r.ok) return { ok: false, why: 'http ' + r.status }
    j = await r.json()
  } catch (e) {
    return { ok: false, why: String(e && e.message ? e.message : e).slice(0, 60) }
  }
  const res0 = j && j.chart && j.chart.result && j.chart.result[0]
  if (!res0 || !res0.timestamp || !res0.indicators || !res0.indicators.quote || !res0.indicators.quote[0]) return { ok: false, why: 'no series' }
  const q = res0.indicators.quote[0]
  const byDate = {}
  res0.timestamp.forEach((s, i) => { byDate[day(s)] = { h: q.high[i], l: q.low[i], c: q.close[i] } })
  const out = { ok: true, gapA: null, gapB: null, why: null }
  for (const k of ['a', 'b']) {
    const p = row[k]
    const bar = byDate[p.d]
    if (!bar || bar.h == null || bar.l == null) { out.why = 'the second feed has no bar for ' + p.d; continue }
    // the pivot is the swing's high or its low, so compare like with like
    const v = Math.abs(p.p - row.hi) < Math.abs(p.p - row.lo) ? bar.h : bar.l
    if (!(v > 0)) { out.why = 'a zero bar on ' + p.d; continue }
    out['gap' + k.toUpperCase()] = r2(Math.abs(v - p.p) / p.p * 100)
  }
  // A bar the second feed has not published yet is unknown, not a disagreement; only a real gap counts.
  if ((out.gapA != null && out.gapA > GAP) || (out.gapB != null && out.gapB > GAP)) out.agree = false
  else if (out.gapA != null || out.gapB != null) out.agree = true
  else out.agree = null
  return out
}

// Our own close for the session before the one in prevclose.json, against the close the exchange prints
// as P.C. A gap here is the same disagreement the app already reports for the last bar.
let prevMap = {}, session = null
try {
  const prev = JSON.parse(fs.readFileSync(new URL('prevclose.json', root)))
  prevMap = (prev && prev.prev) || {}
  session = prev && prev.session ? prev.session : null
} catch { }

function closeGap(t, b) {
  const p = prevMap[t]
  if (!(p > 0) || !session) return null
  for (let i = b.length - 1; i >= 0; i--) {
    if (day(b[i][0]) < session) {
      const c = b[i][4]
      if (!(c > 0)) return null
      const g = (c - p) / p * 100
      return Math.abs(g) > GAP ? r2(g) : null
    }
  }
  return null
}

const started = Date.now()
const res = {
  at: new Date().toISOString(),
  rule: 'zigzag on daily highs and lows at 3%, then 2%, then 1%, last completed swing; the same rule the chart draws',
  source: 'bars from the free chart feed (tools/fetch-history.mjs); the second feed is Yahoo .CA; the close gap is our series against the exchange printed P.C.',
  thresholds: { tie: TIE, slack: SLACK, gap: GAP },
  count: 0, uncertain: 0, badLeg: 0, closeGap: 0, checked: 0, disagreed: 0, unchecked: 0, rows: {}, notes: [],
}
const pending = []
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
    const gap = closeGap(t, b)
    const row = {
      a: { d: day(z.a.t), p: z.a.p }, b: { d: day(z.c.t), p: z.c.p },
      dir: z.c.p > z.a.p ? 'up' : 'down', thr: Math.round(z.pct * 100),
      hi: z.hi, lo: z.lo, tieHigh: m.tieHigh, tieLow: m.tieLow, slack: m.slack,
      legBad: m.legBad, uncertain: uncertain(m) || gap != null,
    }
    if (gap != null) { row.closeGap = gap; res.closeGap++ }
    res.rows[t] = row
    res.count++
    if (row.uncertain) res.uncertain++
    if (m.legBad) res.badLeg++
    if (row.uncertain && !m.legBad) pending.push([t, row])
  }
  // Second feed: the names already flagged first, because a label has to show the reason it was given, then a
  // rotating slice of every swing so a pivot the second feed disagrees with is caught even when that swing's own
  // margins look comfortable. Capped and time-boxed so the build never waits on it.
  const names = Object.keys(res.rows)
  const off = names.length ? Math.floor(Date.parse(res.at) / 86400000) % names.length : 0
  const rot = names.slice(off).concat(names.slice(0, off))
  const queue = pending.slice()
  for (const t of rot) if (!queue.some(([x]) => x === t)) queue.push([t, res.rows[t]])
  let tried = 0
  for (const [t, row] of queue) {
    if (tried >= FEED_CAP || Date.now() - started > FEED_BUDGET) break
    if (row.legBad) continue
    row.secondFeed = await secondFeed(t, row)
    tried++
    res.checked++
    if (row.secondFeed.agree === false) { res.disagreed++; row.uncertain = true }
    else if (row.secondFeed.agree == null) res.unchecked++
  }
  res.uncertain = Object.values(res.rows).filter((r) => r.uncertain).length
  res.notes.push('second feed checked ' + tried + ' of ' + names.length + ' swings, rotating from ' + (names[off] || '-'))
} catch (e) {
  res.error = String(e && e.message ? e.message : e)
}
try { fs.writeFileSync(out, JSON.stringify(res)) } catch (e) { console.error('swing.json not written:', e.message) }
console.log('swing rows', res.count, 'uncertain', res.uncertain, 'bad leg', res.badLeg, 'close gap', res.closeGap, 'second feed', res.checked, 'disagreed', res.disagreed, 'unchecked', res.unchecked, res.error ? 'error ' + res.error : '')
process.exit(0)
