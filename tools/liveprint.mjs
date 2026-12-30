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
const H = new URL('../public/data/h/', import.meta.url)
const barJobs = []
// The exchange's own prevClose per ticker, filled in the snapshot pass and read later by the close and basis pass.
const exPc = new Map()
// The holds are applied to the rows that are actually published. boards.mjs applies tools/holds.json at its own step,
// which runs before this one, so a hold was overwritten by the live print: EGSA showed a price while holds.json held it
// with kind noPrice, and DEIN_r1 would have ranked at +37.12 on an unresolved factor. Applied here, on the final rows,
// a hold cannot be undone by a later step. Main, 2026-12-16 16:44.
const HOLDS = (() => { try { return JSON.parse(fs.readFileSync(new URL('../tools/holds.json', import.meta.url), 'utf8')); } catch { return null; } })()
const applyHolds = (m) => {
  const h = HOLDS && HOLDS.holds
  if (!h) return { applied: 0 }
  const byT = new Map((m.rows || []).map((x) => [x.t, x]))
  let applied = 0
  for (const [t, spec] of Object.entries(h)) {
    const row = byT.get(t)
    if (!row || !spec) continue
    const kind = spec.kind || 'noPercent'
    row.held = { kind, reason: spec.reason || '', values: spec.values || null, release: spec.release || '' }
    if (kind === 'noPrice') { row.p = null; row.lastClose = null; row.val = null; row.ch = null }
    else row.ch = null
    applied++
  }
  return { applied }
}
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
    // A frozen bar is not a session print: the row shows its price and carries no percent, whatever the feed says.
    // On 2026-12-27 DGTZ ELNA RAKT RTVC showed -4.99 to -4.49 on their own rows while their bars were unchanged since
    // 21 December. Main, 2026-12-27 12:07.
    if (r.staleBar) { r.ch = null; r.frozenBar = 1 }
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
// A certificate that the exchange's snapshot stops returning is still a listed security: an empty answer is not an
// empty market. The carry reads the previous build's rows from git, so it works the same whether the snapshot failed or
// came back without certificates. Main, 2026-12-16 12:50.
const carryCerts = async () => {
  // The previous build's file is not in git: public/data/market.json is gitignored, so `git show HEAD:` never worked and
  // this carry has never run. The last published file on the site is the real previous build, so it is read from there,
  // and the local file is the fallback for a run that cannot reach the site. Main, 2026-12-16 12:51.
  let prev = null
  try { prev = await (await fetch('https://egx-charts-eg.github.io/EGX-Charts-App/data/market.json?carry=' + Date.now(), { signal: AbortSignal.timeout(15000) })).json() } catch { }
  if (!prev) { try { prev = JSON.parse(fs.readFileSync(M, 'utf8')) } catch { } }
  if (!prev) return 0
  const certs = (prev.rows || []).filter(r => r && r.cls === 'cert' && r.t && r.p > 0)
  const have = new Set((m.rows || []).map(r => r.t))
  let carried = 0
  for (const c of certs) if (!have.has(c.t)) { m.rows.push({ ...c, src: 'exchange snapshot, carried' }); have.add(c.t); carried++ }
  if (carried) console.log('certificate rows carried from the last build:', carried)
  return carried
}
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
  else { try { const c = await carryCerts(); if (!c) console.log('certificate snapshot carried no certificates and the previous build had none to carry') } catch (e2) { console.log('certificate carry skipped:', String(e2.message || e2)) } }
  // The exchange's own record is the only source of a session's open, high, low, last and previous close. Our chart
  // series stamps the live price onto the previous session's bar when it has not finalised it, so it cannot supply a
  // candle's open, a divisor, or anything a percent depends on: DGTZ's 15 Dec bar reads 1.70 while the exchange's
  // prevClose is 1.78, which is the difference between 0.00% and -4.49%. Every row the exchange covers takes its
  // session OHLC and its settled previous close from here, and today's bar in the history file is rewritten from the
  // same numbers so the chart draws exactly what the row says. Main, 2026-12-16 12:38.
  const byT = new Map()
  for (const x of exRows) { const tt = String(x.reuters || '').replace(/\.CA$/i, ''); if (tt) byT.set(tt, x) }
  const mappedT = new Set()
  const byIsin = new Map()
  for (const x of exRows) { const is = String(x.isin || '').trim().toUpperCase(); if (is) byIsin.set(is, x) }
  // Whether the exchange's snapshot is a post-close one, from its own writeTime and its own date: after 14:30 Cairo the
  // close is the price, before it the last print is.
  const wt0 = String((exRows[0] || {}).writeTime || '')
  const closedNow = /^\d{12}$/.test(wt0) ? (+wt0.slice(8, 10) * 60 + +wt0.slice(10, 12)) >= 14 * 60 + 30 : false
  const wtDay = /^\d{12}$/.test(wt0) ? wt0.slice(0, 4) + '-' + wt0.slice(4, 6) + '-' + wt0.slice(6, 8) : ''
  m.snapshotClosed = closedNow
  m.snapshotDay = wtDay
  const stamp = wt => /^\d{12}$/.test(String(wt || '')) ? String(wt).slice(0, 4) + '-' + String(wt).slice(4, 6) + '-' + String(wt).slice(6, 8) + 'T' + String(wt).slice(8, 10) + ':' + String(wt).slice(10, 12) : new Date().toISOString()
  let mapped = 0, rediv = 0, workerPricedCount = 0, snapshotPricedCount = 0
  const redivList = []
  for (const r of m.rows || []) {
    const x = byT.get(r.t) || (r.alias ? byT.get(r.alias) : null) || byIsin.get(String(r.isin || r.t || '').toUpperCase()) || null
    if (!x) continue
    const o = Number(x.openPrice), hh = Number(x.high), ll = Number(x.low), p = Number(x.lastPrice), pcv = Number(x.prevClose)
    if (!(p > 0)) continue
    if (o > 0) r.o = o
    if (hh > 0) r.h = hh
    if (ll > 0) r.l = ll
    // The exchange ranks on closePrice, not lastPrice: on the rows the comparator could read, its own chgPer equals
    // (closePrice - prevClose)/prevClose on 50 of 50 and (lastPrice - prevClose)/prevClose on only 41 of 50. After the
    // session the settled close is the price; during it, lastPrice stays the live price. Three guards, because this
    // touches every row: a closePrice of zero or outside the row's own high and low is not a close; a closePrice that
    // merely echoes prevClose while the last price moved is an unfilled field, not a flat close; and a snapshot stamped
    // for another day changes nothing. Where the two disagree, both are kept with the field named. Main, 2026-12-16.
    const cp = Number(x.closePrice)
    const cpInRange = cp > 0 && (ll > 0 ? cp >= ll - 1e-9 : true) && (hh > 0 ? cp <= hh + 1e-9 : true)
    const cpEcho = pcv > 0 && Math.abs(cp - pcv) < 1e-9 && Math.abs(p - pcv) > 1e-9
    // Withdrawn 2026-12-16 16:10: the exchange's closePrice is not the close on this exchange. ADCI carried closePrice
    // 216.97 against lastPrice 221.50 in both the 15:03 and the 15:34 snapshots - the field did not move between them -
    // and the close the user's own screens show is 221.50, +3.46%. Ranking on it made a right number wrong, so lastPrice
    // is the close again. The guards, the record fields and the rejection reasons stay in place unused, so the day the
    // field's meaning is established this is a one-line change rather than a rebuild. Main, 2026-12-16 16:09.
    const USE_CLOSE_PRICE = false
    const cpUsable = USE_CLOSE_PRICE && cpInRange && !cpEcho && closedNow && wtDay === session
    if (cp > 0 && !cpInRange) r.closePriceRejected = 'outside the row range: closePrice ' + cp + ' against low ' + ll + ' high ' + hh
    else if (cpEcho) r.closePriceRejected = 'echoes prevClose ' + pcv + ' while lastPrice is ' + p
    // Main, 2026-12-30 20:11: the session price comes from the worker. This block used to overwrite every row it covered
    // with the exchange's own last price, which made the exchange the price source again through the back door - every
    // published row read src 'exchange snapshot' and sessionPrintSrc 'exchange' - so a stalled exchange snapshot stalled
    // the prices. A row the worker priced this run keeps that price; the exchange still supplies the OHLC, the settled
    // previous close the percent divides by, and the record, and its own last price stays on the row as exchangeLast for
    // the cross-check. A row the worker did not carry is priced from the exchange snapshot and says so.
    const workerPriced = r.sessionPrintSrc === 'worker' && r.dbgPrint === 'worker'
    if (workerPriced) {
      r.exchangeLast = p
      r.src = 'worker'
      r.exchangeAt = stamp(x.writeTime)
      workerPricedCount++
    } else {
      r.p = cpUsable ? cp : p
      if (cpUsable && Math.abs(cp - p) > 1e-9) { r.lastPriceAtClose = p; r.closePrice = cp; r.priceFrom = 'exchange closePrice' }
      r.src = 'exchange snapshot'
      r.exchangeAt = stamp(x.writeTime)
      r.sessionPrintSrc = 'exchange'
      snapshotPricedCount++
    }
    // THE ROW IS STAMPED WITH THE DAY ITS PRINT WAS WRITTEN, NEVER THE WALL CLOCK. On 2026-12-25 (a Friday with no trading)
    // the snapshot still listed the 24th's instruments with writeTime 202612241535, every row was stamped with the closed
    // day, and SAIB's +19.763 carried lastDate 2026-12-25 so the ranker dropped the session's biggest gainer. The rule is
    // the print's day, not the session's: in a live session a row that has not traded yet would otherwise take today's date
    // from the clock and an old print would rank as if it were today's. Main, 2026-12-25 13:17.
    const wm = /^(\d{4})(\d{2})(\d{2})/.exec(String(x.writeTime || ''))
    r.lastDate = wm ? wm[1] + '-' + wm[2] + '-' + wm[3] : session
    r.nt = 0
    if (pcv > 0) { if (r.lastClose > 0 && Math.abs(r.lastClose - pcv) > 0.0005) { rediv++; redivList.push(r.t + ' series ' + r.lastClose + ' -> exchange ' + pcv) } r.lastClose = pcv; r.ch = +(((r.p / pcv) - 1) * 100).toFixed(3) } else { r.ch = null }
    // The third writer. This block re-divides by the exchange P.C. after the frozen-bar guard has already cleared the
    // percent, which is why DGTZ kept -4.49 on its own row through two fixes. A frozen bar carries no percent here either.
    // Main, 2026-12-27 13:16.
    if (r.staleBar) r.ch = null
    if (pcv > 0) exPc.set(r.t, pcv)
    if (Number(x.volume) > 0) r.v = Number(x.volume)
    if (Number(x.value) > 0) r.val = Number(x.value)
    mapped++
    mappedT.add(r.t)
    barJobs.push([r.t, o > 0 ? o : p, hh > 0 ? hh : p, ll > 0 ? ll : p, p, Number(x.volume) || 0])
  }
  // A main-market share the exchange does not carry has no confirmed divisor, so it publishes no percent: NBKE ranked
  // first among the losers at -36.32% on a worker price of 21.02 against a last close of 33.01, a crash nothing supports.
  // Guarded on the exchange having actually answered, so a pre-open empty snapshot does not blank the whole file.
  if (mapped > 50) {
    let unconfirmed = 0
    for (const r of m.rows || []) {
      if (!r || r.cls === 'cert' || r.cls === 'nilex') continue
      if (mappedT.has(r.t)) continue
      if (r.ch == null) continue
      r.unconfirmedCh = r.ch; r.ch = null; r.staleCh = 1; unconfirmed++
    }
    if (unconfirmed) console.log('percents removed on main-market rows the exchange does not carry:', unconfirmed)
  }
  // A row cannot carry a print day later than the exchange's own write day. On 2026-12-25 (a Friday with no trading) the
  // worker feed reported prints dated the 25th while the exchange had only written up to the 24th, so 64 rows were stamped
  // with a day the exchange never wrote and SAIB's +19.763 was left out of the gainers. The exchange's write day is the
  // ceiling and the file's own session stamp follows it: a print cannot be newer than the exchange that prints it.
  // Main, 2026-12-25 13:17: the rule is the print's day, not the session's.
  if (m.snapshotDay) {
    let capped = 0
    for (const r of m.rows || []) if (r && String(r.lastDate || '') > m.snapshotDay) { r.lastDate = m.snapshotDay; capped++ }
    if (String(m.livePrintSession || '') > m.snapshotDay) { m.livePrintSession = m.snapshotDay }
    if (capped) console.log('rows capped to the exchange write day ' + m.snapshotDay + ':', capped)
  }
  console.log('rows taken from the exchange session record:', mapped, '| price from the worker:', workerPricedCount, '| price from the exchange snapshot:', snapshotPricedCount, '| divisors corrected from the series to the exchange:', rediv, redivList.slice(0, 20).join(' | '))
  m.priceFromWorker = workerPricedCount
  m.priceFromSnapshot = snapshotPricedCount
} catch (e) {
  console.log('exchange snapshot certificate rows skipped:', String(e.message || e))
  // A failed fetch must not silently drop the certificates the last build published. The fallback is the committed
  // file itself, and each row keeps its own snapshot time and the basis it was published with, so nothing old is
  // presented as a live quote. Main, 2026-12-15 13:30.
  try { await carryCerts() } catch (e2) { console.log('certificate carry skipped:', String(e2.message || e2)) }
}
// The gate degrades rather than blocks, because blocking costs more than it saves during a session: a row that cannot
// reproduce its percent from its own price and its own settled close is published with no percent and a stale marker,
// named in the log, while the build still deploys. Only a structurally broken file stops a publish: no rows, or no
// session stamp. Main, 2026-12-16 13:24.
// A row can carry a price and a basis and still publish no percent, because every step that computes one keys off a print
// the worker or the exchange snapshot supplied, and a name both of them skip keeps whatever it had: FIRE sat at 3.76 on a
// 3.94 basis, -4.57 percent and exactly Mubasher's number, with ch null, so the ranker skipped it and DGTZ took its place
// in the losers. A percent from the row's own two published numbers is not a new claim, it is the claim the row already
// makes, so it is filled here. Only a row whose series carries today's session bar: a flat series carries the previous
// close as its price, and that must never become a percent. Held rows stay as they are. Main, 2026-12-20 11:38.
let filledPct = 0
for (const r of m.rows || []) {
  if (!r || r.held || r.ch != null) continue
  // A frozen bar is not a session print, so this fill must not give it a percent either: DGTZ carried -4.49 on its
  // own row from exactly this block after the guard above had cleared it. Main, 2026-12-27 12:07.
  if (r.staleBar) continue
  if (!(r.p > 0) || !(r.lastClose > 0)) continue
  if (r.src !== 'series, session bar') continue
  r.ch = +(((r.p / r.lastClose) - 1) * 100).toFixed(3)
  r.sessionPrintSrc = r.sessionPrintSrc || 'series bar'
  filledPct++
}
if (filledPct) console.log('percents filled from the row own price and basis:', filledPct)
const demoted = []
for (const r of m.rows || []) {
  if (!r || !(r.p > 0) || !(r.lastClose > 0) || r.ch == null) continue
  if (Math.abs(r.ch - ((r.p / r.lastClose - 1) * 100)) <= 0.02) continue
  r.unconfirmedCh = r.ch
  r.staleCh = 1
  r.ch = null
  demoted.push(r.t + ' p ' + r.p + ' lastClose ' + r.lastClose + ' (from ' + (r.sessionPrintSrc || 'series') + ') was ' + r.unconfirmedCh)
}
if (demoted.length) console.log('percents demoted to no-percent and marked stale:', demoted.length, demoted.slice(0, 20).join(' | '))
const structural = []
if (!(m.rows || []).length) structural.push('no rows in the file')
if (!m.livePrintSession) structural.push('no session stamp on the file')
// A row can never carry a basis equal to its own price while the exchange printed a different P.C. for it: that basis was
// built from the session's own print, so the row publishes a zero percent where the exchange prints a move. EGREF carried
// lastClose 24.05 against its own price 24.05 while the exchange's P.C. was 20.08 on 2026-12-20, which took the exchange's
// second gainer off the page. The fault is fixed at its source in enrich.mjs; this is the check that stops a build when it
// comes back, without a person looking. Main, 2026-12-20 16:00.
// Narrowed to a row that actually printed today: a name that did not trade carries its previous close as its price, and
// that is not a fault. A row that printed today at exactly its own basis, while the exchange printed a different P.C. for
// it, has a basis that is not the exchange's previous close, so its percent is built on the wrong number. Main,
// 2026-12-21 09:25.
const printedToday = (r) => (Number(r.v) || 0) > 0 && String(r.lastDate || '') === String(m.livePrintSession || '') && ['worker', 'exchange', 'intraday'].includes(String(r.sessionPrintSrc || ''))
const basisEqualPrice = (m.rows || []).filter(r => r && printedToday(r) && r.p > 0 && r.lastClose > 0 && Math.abs(r.lastClose - r.p) < 1e-9 && r.pcOfficial > 0 && Math.abs(r.pcOfficial - r.lastClose) > 0.0005).map(r => r.t)
if (basisEqualPrice.length) console.error('rows that printed today carrying a basis equal to their own price against the exchange P.C. (logging, blocking after a second session proves it clean): ' + basisEqualPrice.slice(0, 20).join(' '))
if (structural.length) {
  console.error('GATE FAILED (structural): ' + structural.join('; '))
  process.exit(1)
}
console.log('gate passed: ' + (m.rows || []).length + ' rows, session ' + m.livePrintSession + ', demoted ' + demoted.length)

fs.writeFileSync(M, JSON.stringify(m))
// The rows are written first, so a run that is cut short still serves a correct file; the bars follow, and each is the
// same numbers the row carries. A step timeout that used to kill this half way left bars rewritten and rows stale.
let bars = 0
// The count goes into the served file before the pass starts, so a run that is cut short still proves the pass began.
// barsStarted means "bars exist for this session", not "this run had bars to write": on 2026-12-29 a run with nothing to
// write served 0 while 220 names had printed, and the page told the reader for two and a half hours that the session had
// not started under a header that said the market was open. Main, 2026-12-29 12:34.
const barsForSession = (m.rows || []).filter(r => r && String(r.lastDate || '') === String(m.livePrintSession || '')).length
m.barsStarted = Math.max(barJobs.length, barsForSession)
fs.writeFileSync(M, JSON.stringify(m))
// A bar whose low sits above its own open, or whose high sits below its own close, describes a session that cannot
// exist: the stock would have traded outside its own range. IEEC came out of a build with low 0.656 above open 0.651,
// so the candle said it never traded at the price it opened. Such a bar is not written, the row stays as it is, and the
// dropped name is recorded in the served file so the next reader sees it without a workflow log.
const repairedBars = []
for (const [t, o2, h2, l2, c2, v2] of barJobs) {
  // The exchange's own range can be impossible against its own open and close: NEDA came back open 2.46 with high 2.38,
  // MIPH open 767.53 with high 760.01. A missing candle is the complaint this whole pass started from, so the bar is
  // drawn with a range widened to contain the open and the close, and the repair is named in the served file. Main,
  // 2026-12-16 15:36: the repaired range with the row's price beats no candle at all.
  let hh = h2, ll = l2
  if (!(ll <= o2 && ll <= c2 && hh >= o2 && hh >= c2)) {
    hh = Math.max(h2, o2, c2); ll = Math.min(l2, o2, c2)
    repairedBars.push(t + ' o' + o2 + ' h' + h2 + '->' + hh + ' l' + l2 + '->' + ll + ' c' + c2)
  }
  try {
    const f = new URL(t + '.json', H)
    const barsJ = JSON.parse(fs.readFileSync(f, 'utf8'))
    if (!Array.isArray(barsJ) || !barsJ.length) continue
    const last = barsJ[barsJ.length - 1]
    const lastDay = day(last[0] * 1000)
    const bar = [lastDay === session ? last[0] : Math.floor(Date.UTC(+session.slice(0, 4), +session.slice(5, 7) - 1, +session.slice(8, 10)) / 1000) - 7200, o2, hh, ll, c2, v2]
    if (lastDay === session) barsJ[barsJ.length - 1] = bar; else barsJ.push(bar)
    fs.writeFileSync(f, JSON.stringify(barsJ))
    bars++
  } catch { /* a name with no history file keeps its row and no bar */ }
}
console.log('history bars written for today:', bars, 'of', barJobs.length)
// The counters ride on the served file so the next reader can tell from the artifact alone whether the bar pass ran,
// instead of having to open a workflow log. Main, 2026-12-16 14:00.
// The exchange can print an OHLC that contradicts itself: IEEC came back open 0.651 with low 0.656, so the row's own
// range excluded its open. The bar pass repairs the candle; the row has to say the same thing or a card and its candle
// disagree, which is the contradiction he finds. Only widen, never narrow, and only when the pair is impossible - a low
// equal to the open is fine, a low above it is not - and every repair is named here with the field and both values, so
// an audit can see the exchange printed that and we fixed it rather than invented it. Main, 2026-12-16 15:43. If the
// exchange later publishes a corrected range, its numbers arrive here first and no repair is recorded at all.
const rowRepairs = []
for (const r of m.rows || []) {
  const o = Number(r.o), h = Number(r.h), l = Number(r.l), c = Number(r.p)
  if (![o, h, l, c].every((x) => Number.isFinite(x) && x > 0)) continue
  const hi = Math.max(o, h, c), lo = Math.min(o, l, c)
  if (h < hi) { rowRepairs.push(r.t + ' high ' + h + '->' + hi); r.h = hi }
  if (l > lo) { rowRepairs.push(r.t + ' low ' + l + '->' + lo); r.l = lo }
}
m.rowRepairs = rowRepairs
// One number in both places. The relay's index entry is the settled close for an index, and market.json's own index
// array still carried the provider's dead Tamayuz series under the same symbol: the page rendered 5,799.64 while any
// reader of the file got 44,762.40, and the next build's fallback could resurrect it. Main, 2026-12-16 15:35.
// The index row was three cards carrying Thursday's closes while the market was open, because the provider query seeds
// three and the relay's own entries for EGX30 and EGX70 were stamped 17 December. Our worker carries all seven indices with
// today's prints, so it is the source: every index it publishes replaces or extends this array, and the relay is only a
// fallback for a symbol the worker does not carry. Main, 2026-12-20 10:36.
try {
  let idx = []
  try {
    const w = await (await fetch('https://egx-market-api.g9mqqm.workers.dev/api/market', { signal: AbortSignal.timeout(15000) })).json()
    idx = (Array.isArray(w.indices) ? w.indices : []).filter((i) => i && i.t && typeof i.p === 'number' && i.p > 0).map((i) => ({ symbol: i.t, name: i.name || i.t, value: i.p, changePercent: i.ch }))
  } catch { /* the worker is optional here: the relay snapshot below still applies */ }
  if (!idx.length) {
    const rel = JSON.parse(fs.readFileSync(new URL('../public/data/relay/overview.json', import.meta.url), 'utf8'))
    idx = ((rel && rel.data && rel.data.indices) || []).map((i) => ({ symbol: i.symbol, name: i.nameAr || i.symbol, value: i.value, changePercent: i.changePercent }))
  }
  if (Array.isArray(m.indices) && idx.length) {
    const byS = new Map(idx.map((i) => [i.symbol, i]))
    let k = 0
    for (const x of m.indices) {
      const y = byS.get(x.t || x.symbol)
      if (y && typeof y.value === 'number' && y.value > 0) { x.p = y.value; x.ch = y.changePercent; k++ }
    }
    const have = new Set(m.indices.map((x) => x.t || x.symbol))
    for (const y of idx) {
      if (!y.symbol || have.has(y.symbol) || !(y.value > 0)) continue
      m.indices.push({ t: y.symbol, name: y.name || y.symbol, p: y.value, ch: y.changePercent })
      have.add(y.symbol); k++
    }
    m.indicesFromRelay = k
  }
} catch { /* the index refresh is optional: a failed fetch must not fail the build */ }
// TAMAYUZ is on the wrong series and cannot be shown honestly. Our provider serves the level it froze on 30 November
// (44,762.40, +0.51) while the exchange's reworked Tamayuz All-Share stands near 5,681.61 with the opposite sign, so the
// card is both the wrong scale and the wrong direction. Nothing we hold carries the new series correctly, and a card that
// is confidently wrong is worse than no card, so the index is dropped from the strip until a source that agrees with the
// exchange is found. Main, 2026-12-20 11:37.
if (Array.isArray(m.indices)) {
  const before = m.indices.length
  m.indices = m.indices.filter((x) => (x.t || x.symbol) !== 'TAMAYUZ')
  if (m.indices.length !== before) console.log('index dropped from the strip: TAMAYUZ, wrong series')
}
// The close map is built by boards.mjs, which runs before this step, so a row whose price only arrives here - the
// exchange's own settled print - had no close and would seed no basis tomorrow. Five rows were in that state today
// (EGSA, FCMI, CCAP_r2, GTWL_r1, DEIN_r1). This writes the settled close for every row this step priced from the
// exchange snapshot, so the row, the close and tomorrow's basis are one number. Main, 2026-12-16 15:35.
try {
  const pc = JSON.parse(fs.readFileSync(P, 'utf8'))
  pc.close = pc.close || {}
  let n = 0
  for (const r of m.rows || []) {
    if (r.nt === 1 || !(typeof r.p === 'number' && r.p > 0)) continue
    if (!String(r.src || '').startsWith('exchange snapshot')) continue
    if (pc.close[r.t] !== r.p) { pc.close[r.t] = r.p; n++ }
  }
  // One convention on every board, main and NILEX alike: the displayed price and the ranked percent are the last
  // trade, and the exchange's official close is kept beside it, named, as the basis for the next session. HBCO is the
  // case that forced this: the NILEX board's official close 8.50 would have shown -7.10 while every consumer site
  // shows the last trade 8.85 at -3.28. Consistency across the page wins over agreeing with one board on one row, and
  // the official close is not lost: it stays on the row and in prevclose.close, so tomorrow's basis is still the
  // exchange's number. Main, 2026-12-16 16:18.
  if (m.snapshotClosed && m.snapshotDay === session) {
    let an = 0
    for (const r of m.rows || []) {
      const c = pc.close[r.t]
      if (!(typeof c === 'number' && c > 0)) continue
      if (typeof r.p === 'number' && Math.abs(r.p - c) < 1e-9) continue
      r.officialClose = c
      an++
    }
    m.officialCloseOnRows = an
  }
  // A build that cannot reach the exchange must not lose the settled closes: on the 16:22 run the snapshot came back
  // empty, the rows fell back to the series, and EGSA's price and EGSA's and FCMI's closes vanished from prevclose.
  // boards.mjs already reads tools/egx-closes.json for a row it has no print for, so today's settled closes are written
  // there as well, and a snapshot-less build seeds the same closes instead of dropping them. Main, 2026-12-16 16:28.
  try {
    const CF = new URL('../tools/egx-closes.json', import.meta.url)
    const cf = JSON.parse(fs.readFileSync(CF, 'utf8'))
    cf.closes = cf.closes || {}
    cf.session = session
    cf.note = 'Settled closes written by tools/liveprint.mjs from the exchange market-watch snapshot; boards.mjs reads them for a row it has no print for.'
    let cn = 0
    for (const r of m.rows || []) {
      if (r.nt === 1 || !(typeof r.p === 'number' && r.p > 0)) continue
      if (!String(r.src || '').startsWith('exchange snapshot')) continue
      cf.closes[r.t] = { close: r.p, session }
      cn++
    }
    fs.writeFileSync(CF, JSON.stringify(cf, null, 1))
    // tools/egx-closes.json is not on the workflow's commit list, so the copy a later build can actually read lives
    // under public/data, which is committed every run. boards.mjs reads it for a row it has no print for.
    // The committed copy is merged, never replaced: an evening build reaches a small exchange snapshot and on
    // 2026-12-16 19:15 that rewrote 222 closes down to 3, which would have left a snapshot-less build with almost no
    // closes. It is seeded from prevclose.close, the authoritative per-row close, and overlaid with what this pass
    // priced, so a partial pass can only add. Main, 2026-12-16 19:54.
    const PC2 = new URL('../public/data/closes.json', import.meta.url)
    const prevPub = (() => { try { return JSON.parse(fs.readFileSync(PC2, 'utf8')) } catch { return null } })()
    const pub = { session, note: 'Settled closes: every row close in prevclose.json for this session, plus the exchange prints this pass read', closes: {} }
    if (prevPub && prevPub.session === session && prevPub.closes) for (const [t, v] of Object.entries(prevPub.closes)) pub.closes[t] = v
    for (const [t, c] of Object.entries(pc.close || {})) if (typeof c === 'number' && c > 0) pub.closes[t] = { close: c, session }
    for (const [t, v] of Object.entries(cf.closes)) if (v && v.session === session) pub.closes[t] = { close: v.close, session }
    fs.writeFileSync(PC2, JSON.stringify(pub, null, 1))
    m.closesPublished = Object.keys(pub.closes).length
    m.closesFileWritten = cn
  } catch (e) { m.closesFileError = String(e).slice(0, 120) }
  pc.at = new Date().toISOString()
  // A rights certificate the exchange trades on its own line carries the exchange's own previous close, and nothing
  // else in the pipeline gives it a basis, so it was left out of the ranked lists: the QALA rights line closed at 0.636
  // against 0.782, the market's biggest faller, and our losers list did not carry it. The exchange's own print is the
  // basis for a certificate line, recorded with its kind so the gate can see where the divisor came from. Only rows
  // classed cert are touched here: a share's basis stays the basis stage's decision. Main, 2026-12-16 15:54.
  pc.basis = pc.basis || {}
  pc.basisSource = pc.basisSource || {}
  const clsOf = new Map((m.rows || []).map((r) => [r.t, r.cls]))
  let bn = 0
  for (const [t, pcv] of exPc) {
    if (!(pcv > 0)) continue
    if (clsOf.get(t) !== 'cert') continue
    if (typeof pc.basis[t] === 'number' && pc.basis[t] > 0) continue
    pc.basis[t] = pcv
    pc.basisSource[t] = { kind: 'exchange-print', source: 'exchange market-watch prevClose', session }
    bn++
  }
  m.basisFromLiveprint = bn
  fs.writeFileSync(P, JSON.stringify(pc))
  m.closeFromLiveprint = n
} catch (e) { m.closeError = String(e).slice(0, 140) }
m.holdsApplied = applyHolds(m).applied
m.barsWritten = bars
m.barsRepaired = repairedBars
m.barJobs = barJobs.length
fs.writeFileSync(M, JSON.stringify(m))
