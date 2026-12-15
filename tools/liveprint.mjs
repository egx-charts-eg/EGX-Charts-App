// A last word on the price. Early in a session the live feed can be ahead of both of our series bars, and every step
// before this one prices a row from the series, so the page serves yesterday's close under a fresh timestamp. This runs
// after all of them, so nothing can overwrite it. A row with a print stamped today from the worker takes that price and
// today's session date, and its percent divides by the previous session's settled close, never by the unfinalised bar.
// A row with no print today, or one held with no price, is left exactly as it was.
import fs from 'node:fs'
const API = process.env.VITE_API_BASE || 'https://egx-market-api.g9mqqm.workers.dev'
const M = new URL('../public/data/market.json', import.meta.url)
const P = new URL('../public/data/prevclose.json', import.meta.url)
const day = ms => new Date(ms + 2 * 3600e3).toISOString().slice(0, 10)
const session = day(Date.now())
const m = JSON.parse(fs.readFileSync(M, 'utf8'))
let pc = {}
try { pc = JSON.parse(fs.readFileSync(P, 'utf8')) } catch { /* no basis file yet */ }
// The percent divides by the previous session's settled close, which prevclose.json carries in close, not in basis:
// basis still holds the session before that (TWSA 6.00 on Sunday against 6.19 on Monday), so dividing by it overstates
// every move. Main, 2026-12-15 11:19.
// prevclose.session names the session its close map belongs to. While that is today, the close map holds the running
// session's own prices, so dividing by it turns every percent into zero. The previous settled close is in basis.
// Main, 2026-12-15 12:12.
const prevClose = (pc.session && pc.session !== session) ? (pc.close || {}) : (pc.basis || pc.close || {})
try {
  const j = await (await fetch(API + '/api/market', { signal: AbortSignal.timeout(20000) })).json()
  const w = new Map((j.rows || [])
    .filter(r => r && r.t && r.p > 0 && r.asOf && r.mv !== 0 && day(r.asOf) === session)
    .map(r => [r.t, r]))
  let priced = 0, pct = 0, kept = 0
  const done = []
  for (const r of m.rows || []) {
    const x = w.get(r.t)
    if (!x || r.held) { kept++; continue }
    r.feedP = r.p
    r.p = +x.p
    r.lastDate = session
    r.nt = 0
    r.sessionPrintSrc = 'worker'
    r.dbgPrint = 'worker'
    const b = prevClose[r.t]
    if (b > 0) { r.ch = +(((r.p / b) - 1) * 100).toFixed(3); pct++ } else { r.ch = null; r.feedCh = x.ch }
    priced++
    done.push(r.t)
  }
  // The held and no-percent lists are built by the basis step, before this one runs, so a name that now carries a live
  // print and a percent is still listed there and the app badges it under review with no trade today. Drop the names
  // this step priced; a name it left alone stays on both lists.
  const pricedSet = new Set(done)
  let cleared = 0
  // The app decides "traded today" from prevclose.traded, which the basis step also built before this one ran, so a
  // name priced here is still treated as untraded and the row prints no percent. Add the names this step priced.
  if (Array.isArray(pc.traded)) { const had = new Set(pc.traded); for (const t of done) if (!had.has(t)) pc.traded.push(t) }
  for (const k of ['held', 'noPercent']) {
    if (Array.isArray(pc[k])) { const before = pc[k].length; pc[k] = pc[k].filter(t => !pricedSet.has(t)); cleared += before - pc[k].length }
  }
  fs.writeFileSync(P, JSON.stringify(pc))
  console.log('names dropped from the held and no-percent lists:', cleared)
  m.livePrintAt = new Date().toISOString()
  m.livePrintSession = session
  console.log('live prints applied:', priced, '| percents recomputed:', pct, '| rows left alone:', kept)
  console.log('priced from a live print:', done.slice(0, 40).join(' '))
} catch (e) {
  console.log('live print step skipped:', String(e.message || e))
}
fs.writeFileSync(M, JSON.stringify(m))
