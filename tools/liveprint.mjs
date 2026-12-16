// A last word on the price. Early in a session the live feed can be ahead of both of our series bars, and every step
// before this one prices a row from the series, so the page serves yesterday's close under a fresh timestamp. This runs
// after all of them, so nothing can overwrite it. A row with a print stamped today from the worker takes that price and
// today's session date, and its percent divides by the previous session's settled close, never by the unfinalised bar.
// A row with no print today, or one held with no price, is left exactly as it was.
import fs from 'node:fs'
import { execSync } from 'node:child_process'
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
  // A row keyed by its exchange ticker while the feed still calls it by its ISIN is the same instrument: look it up by
  // the alias the rename left on the row, or the row keeps the series price and is stamped as untraded. Main, 2026-12-15 13:03.
  // The feed can mark an ISIN-keyed row as not a live mover (mv 0) and the map above drops it, so the alias lookup reads
  // an unfiltered map: the print is real even when the feed does not count the row as a mover. Main, 2026-12-15 13:10.
  const wAll = new Map((j.rows || [])
    .filter(r => r && r.t && r.p > 0 && r.asOf && day(r.asOf) === session)
    .map(r => [r.t, r]))
  for (const r of m.rows || []) if (r && r.alias && !w.has(r.t) && wAll.has(r.alias)) w.set(r.t, wAll.get(r.alias))
  let priced = 0, pct = 0, kept = 0
  const done = []
  for (const r of m.rows || []) {
    const x = w.get(r.t) || (r.alias ? w.get(r.alias) : undefined)
    // A row renamed from its ISIN carries its basis under the old key, so the hold it earned under that key is not a
    // verdict on the name: take the basis across and let the print be priced. Main, 2026-12-15 13:21.
    if (r.alias && !(prevClose[r.t] > 0) && prevClose[r.alias] > 0) {
      prevClose[r.t] = prevClose[r.alias]
      if (r.held && r.held.kind === 'staleBar') delete r.held
    }
    if (!x || r.held) { kept++; continue }
    r.feedP = r.p
    r.p = +x.p
    // The worker's volume and value are the exchange's traded figures for the name. A row the feed keys by its ISIN gets
    // no volume from the series bar, which is how FCMI showed 0 against the exchange's 20.2M: same alias lookup, same
    // fault class as a wrong percent. Main, 2026-12-15 15:08.
    if (Number(x.v) > Number(r.v)) r.v = Number(x.v)
    if (Number(x.val) > Number(r.val)) r.val = Number(x.val)
    r.lastDate = session
    r.nt = 0
    r.sessionPrintSrc = 'worker'
    r.dbgPrint = 'worker'
    const b = prevClose[r.t]
    // The divisor the percent actually used is published on the row. Without this the row kept the series bar's close,
    // which during a session is a live print, so the row showed one price and carried another as its last close: SWDY
    // published 113 against lastClose 115.01 while its percent was already computed from the settled 107.30. Main,
    // 2026-12-16 10:52: one price per name per build.
    if (b > 0) { r.ch = +(((r.p / b) - 1) * 100).toFixed(3); r.lastClose = b; pct++ } else { r.ch = null; r.feedCh = x.ch }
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
// The exchange prints subscription-rights certificates the chart feed does not carry, so they never reach this file. A
// certificate is a real instrument with a real print, so it is added from the exchange's own snapshot, marked cert, with
// the snapshot time on the row and its percent from the exchange's own prevClose. Main, 2026-12-15 12:34.
try {
  const ex = await (await fetch('https://beta.egx.com.eg/api/bff/egx/market-watch?Page=1&PageSize=1000&SortBy=value&SortDescending=true', { headers: { Accept: 'application/json', 'x-egx-bff-request': '1' }, signal: AbortSignal.timeout(15000) })).json()
  const exRows = (ex.data && ex.data.data) || []
  const have = new Set((m.rows || []).map(r => r.t))
  const haveIsin = new Set((m.rows || []).map(r => r.isin).filter(Boolean))
  let added = 0
  for (const x of exRows) {
    const nm = String(x.name || '')
    if (!/rights issue|subscription rights/i.test(nm)) continue
    if (!x.isin || haveIsin.has(x.isin)) continue
    const tick = String(x.reuters || '').replace(/\.CA$/i, '')
    if (!tick || have.has(tick)) continue
    const p = Number(x.lastPrice), prev = Number(x.prevClose)
    if (!(p > 0)) continue
    const wt = String(x.writeTime || '')
    const snap = /^\d{12}$/.test(wt) ? wt.slice(0, 4) + '-' + wt.slice(4, 6) + '-' + wt.slice(6, 8) + 'T' + wt.slice(8, 10) + ':' + wt.slice(10, 12) : new Date().toISOString()
    m.rows.push({ t: tick, en: nm, ar: nm, p, v: Number(x.volume) || 0, ch: prev > 0 ? +(((p / prev) - 1) * 100).toFixed(3) : null, lastClose: prev > 0 ? prev : undefined, nt: 0, mv: 0, cls: 'cert', isin: x.isin, src: 'exchange snapshot', snapshotAt: snap })
    if (prev > 0) { pc.basis = pc.basis || {}; pc.basisSource = pc.basisSource || {}; pc.basis[tick] = prev; pc.basisSource[tick] = { kind: 'exchange-print', source: 'beta.egx.com.eg market-watch prevClose, snapshot ' + snap, session: pc.session || session, readAt: new Date().toISOString() } }
    have.add(tick); haveIsin.add(x.isin); added++
  }
  if (added) { console.log('exchange snapshot certificate rows added:', added); fs.writeFileSync(P, JSON.stringify(pc)) }
} catch (e) {
  console.log('exchange snapshot certificate rows skipped:', String(e.message || e))
  // A failed fetch must not silently drop the certificates the last build published. The fallback is the committed
  // file itself, and each row keeps its own snapshot time and the basis it was published with, so nothing old is
  // presented as a live quote. Main, 2026-12-15 13:30.
  try {
    const prev = JSON.parse(execSync('git show HEAD:public/data/market.json', { maxBuffer: 64 * 1024 * 1024, encoding: 'utf8' }))
    const certs = (prev.rows || []).filter(r => r && r.cls === 'cert' && r.t && r.p > 0)
    const have = new Set((m.rows || []).map(r => r.t))
    let carried = 0
    for (const c of certs) if (!have.has(c.t)) { m.rows.push({ ...c, src: 'exchange snapshot, carried' }); have.add(c.t); carried++ }
    if (carried) console.log('certificate rows carried from the last build:', carried)
  } catch (e2) { console.log('certificate carry skipped:', String(e2.message || e2)) }
}
// One price per name per build, enforced before this file can be published. Every row that carries a percent must
// reproduce it from its own price and its own last close; a row that cannot is a row whose price and whose divisor came
// from different sessions, which is how a name ranked on one number while the page displayed another. A failure exits
// non-zero so the workflow stops before publishing and the previous file keeps serving. Main, 2026-12-16 10:52.
const bad = (m.rows || []).filter(r => r && r.p > 0 && r.lastClose > 0 && r.ch != null && Math.abs(r.ch - ((r.p / r.lastClose - 1) * 100)) > 0.02)
if (bad.length) {
  console.error('GATE FAILED: ' + bad.length + ' rows whose percent is not their own price over their own last close: ' + bad.slice(0, 5).map(r => r.t + ' p ' + r.p + ' lastClose ' + r.lastClose + ' ch ' + r.ch).join(' | '))
  process.exit(1)
}
console.log('gate passed: every row that carries a percent reproduces it from its own price and last close,', (m.rows || []).length, 'rows')
fs.writeFileSync(M, JSON.stringify(m))
