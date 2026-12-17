// What the site publishes is our own adjusted chart series, which is the same series TradingView draws and which agrees
// with the exchange's own Top Gainers & Losers page on every name it publishes. This step:
//  1. takes the universe from the platform's row list, so a row they do not carry leaves and a name they carry and we
//     lack is created from their row
//  2. keeps each row's price and percent from our adjusted series (enrich already set them) and records the platform's
//     own screener value beside it for the audit
//  3. rebuilds both rankings from the published rows, so a header and a list can never disagree
// The screener's change is NOT published: for 34 names on 2026-12-06 it is the last trade rather than the close (RKAZ
// 3.92 against an official 4.06), and for names our series has no session bar for it is computed against a stale
// previous close (DCRC +19.54, which the exchange does not list). Those numbers are recorded per ticker, never published.
// Corporate actions: a name whose series is adjusted today publishes the adjusted value and records the screener value,
// which is unadjusted (GTWL -58.58 against +19.99 official).
// Output: market.json, prevclose.json with conformance (timestamp, per-name source comparison, exceptions).
import fs from 'fs'
const D = process.env.DATA_DIR ? new URL('file://' + process.env.DATA_DIR + '/') : new URL('../public/data/', import.meta.url)
const rd = (u, d) => { try { return JSON.parse(fs.readFileSync(u, 'utf8')) } catch { return d } }
const wr = (u, o) => fs.writeFileSync(u, JSON.stringify(o))
const M = rd(new URL('market.json', D), null)
const P = rd(new URL('prevclose.json', D), null)
if (!M || !M.rows) { console.log('conform: market.json missing'); process.exit(0) }
const COLS = ['name', 'description', 'close', 'change', 'volume', 'sector', 'market_cap_basic', 'high', 'low', 'open']
async function scanner() {
  const r = await fetch('https://scanner.tradingview.com/egypt/scan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ columns: COLS, range: [0, 500] }) })
  if (!r.ok) throw new Error('scanner ' + r.status)
  const j = await r.json()
  if (!Array.isArray(j.data)) throw new Error('scanner shape')
  return j.data.map(({ d }) => Object.fromEntries(COLS.map((c, i) => [c, d[i]]))).filter(x => x.name)
}
const S = await scanner().catch(e => { console.error('conform: the platform row list is unreadable (' + e.message + '), leaving the published files untouched'); process.exit(1) })
const session = P.session || ''
const byT = Object.fromEntries(M.rows.map(r => [r.t, r]))
const ca = new Set(P.ca || [])
// The corporate-action names, whether the factor is on record yet or not: either way the screener's own change is measured
// on the old scale and must not be published beside a percent computed on the new one.
const caNoScan = new Set([...(P.ca || []), ...(P.caUnadjusted || [])])
const drift = [], exceptions = [], added = []
const rows = []
for (const s of S) {
  let r = byT[s.name]
  if (!r) { r = { t: s.name, en: s.description, ar: s.description, sec: s.sector, secAr: s.sector, nt: 0, p: s.close, ch: 0 }; added.push(s.name) }
  // A name whose series is still on the pre-action scale has no scanner change worth publishing: the platform screener is
  // unadjusted, so for RUBX it printed -33.5 percent against a basis the exchange had already rebased to 8.620. The
  // scanner numbers are withheld on a corporate-action name rather than published on a scale that no longer exists, so no
  // fallback can put that number on the page. Main, 2026-12-17 14:31.
  if (caNoScan.has(s.name)) { r.scanP = null; r.scanCh = null } else { r.scanP = s.close; r.scanCh = s.change }
  // A row with no print dated this session carries no volume: the screener's volume for it is the previous session's
  // carried forward, and writing it back here would undo the no-trade state enrich just set.
  const hasBar = r.lastDate === session
  if (hasBar) r.v = s.volume
  if (s.high != null) r.h = s.high
  if (s.low != null) r.l = s.low
  if (s.open != null) r.o = s.open
  if (s.market_cap_basic != null) r.mc = s.market_cap_basic
  r.src = ca.has(s.name) ? 'series, corporate action adjusted' : hasBar ? 'series, session bar' : 'series, no session bar (flat)'
  // An exception explains a published percent that differs from the screener. A row with no print today carries no
  // percent to explain, so it records nothing here and the exception list stays complete for every entry it holds.
  if (ca.has(s.name) && r.ch != null) exceptions.push({ t: s.name, published: r.ch, scanner: s.change, reason: 'corporate action this session: the platform screener is unadjusted' })
  if (s.change != null && r.ch != null && Math.abs(r.ch - s.change) > 0.05) drift.push({ t: s.name, published: r.ch, scanner: +(+s.change).toFixed(3), source: r.src })
  rows.push(r)
}
// A name the platform leaves out of its row list today has not left the market: our own feed still prices it. Keep the
// row with its last close and mark it no trade today, so a gap in the platform's list cannot silently shrink the
// published universe. It carries no volume, so it stays out of every ranking and no list is padded with it.
const carried = []
const dropped = []
for (const r of M.rows) {
  if (S.some(s => s.name === r.t)) continue
  const last = r.lastClose != null && r.lastClose > 0 ? r.lastClose : r.p
  if (!(last > 0)) { dropped.push(r.t); continue }
  rows.push({ ...r, p: last, ch: 0, v: 0, nt: 1, mv: 0, src: 'carried: the platform has no row today, no trade today' })
  carried.push(r.t)
}
M.rows = rows
const traded = rows.filter(r => r.v > 0 && r.ch != null).sort((a, b) => b.ch - a.ch)
const f = x => x.t + ' ' + x.ch
P.gainers = traded.slice(0, 10).map(f)
P.losers = traded.slice(-10).reverse().map(f)
P.gainersDetail = traded.slice(0, 10).map(x => ({ t: x.t, ch: x.ch, p: x.p }))
P.losersDetail = traded.slice(-10).reverse().map(x => ({ t: x.t, ch: x.ch, p: x.p }))
P.traded = traded.map(x => x.t)
P.tradedCount = traded.length
P.conformance = {
  at: new Date().toISOString(),
  source: 'prices and percents: our adjusted series, which agrees with egx.com.eg/en/Top_GL.aspx on every name it publishes; universe: scanner.tradingview.com/egypt/scan',
  rows: rows.length, traded: traded.length, dropped, carried, added,
  exceptions, drift,
  thndr: { status: 'not readable: prod.thndr.app answers 403 RBAC access denied to anonymous requests, and web.thndr.app requires a sign-in' },
  mubasher: { status: 'readable in the browser; its EGX board is publishing a price date of 2026-12-03 and its per-stock page shows the last trade, so it is evidence, not authority' }
}
wr(new URL('market.json', D), M)
wr(new URL('prevclose.json', D), P)
console.log('conform:', rows.length, 'rows, universe from the platform,', dropped.length, 'dropped,', carried.length, 'carried as no trade today,', added.length, 'added,', traded.length, 'traded')
if (carried.length) console.log('carried:', carried.join(' '))
console.log('gainers:', P.gainers.join(' | '))
console.log('losers:', P.losers.join(' | '))
if (exceptions.length) console.log('corporate-action exceptions:', exceptions.map(e => e.t + ' published ' + e.published + '%, screener ' + (+e.scanner).toFixed(3) + '%').join(' | '))
console.log('screener values recorded but not published for', drift.length, 'names where they differ by more than 0.05pp')
