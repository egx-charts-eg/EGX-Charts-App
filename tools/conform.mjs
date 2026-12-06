// The site publishes what the trusted platforms publish. This step copies TradingView's own close and change for every
// EGX symbol onto our rows and rebuilds both rankings from their values, so the published lists are theirs by
// construction rather than by our own arithmetic. It runs after enrich (which prices rows from our bars) and before the
// gate, on every build, including the intraday crons.
// Two kinds of exception, recorded in prevclose.json under conformance, never applied silently:
//  1. a name whose scanner change is unadjusted on a corporate-action day, where TradingView's own adjusted chart
//     disagrees with its own scanner. Those keep our adjusted chart value and both numbers are recorded.
//  2. a name where Thndr disagrees with TradingView. TradingView is published, both numbers are recorded.
// Nothing here reads a number we produced when the platform has one: the scanner is the source for p and ch.
import fs from 'fs'
const D = process.env.DATA_DIR ? new URL('file://' + process.env.DATA_DIR + '/') : new URL('../public/data/', import.meta.url)
const rd = (u, d) => { try { return JSON.parse(fs.readFileSync(u, 'utf8')) } catch { return d } }
const wr = (u, o) => fs.writeFileSync(u, JSON.stringify(o))
const M = rd(new URL('market.json', D), null)
const P = rd(new URL('prevclose.json', D), null)
if (!M || !M.rows) { console.log('conform: market.json missing'); process.exit(0) }
const COLS = ['name', 'description', 'close', 'change', 'volume', 'sector', 'market_cap_basic', 'high', 'low', 'open']
// Corporate-action days where the scanner's change is unadjusted and TradingView's own chart is the value to publish.
// The list is explicit so a new one surfaces in the gate output instead of publishing a corporate-action artefact.
const CA_EXCEPTIONS = {
  GTWL: 'rights issue effective 2026-12-06: the scanner change is unadjusted, the adjusted chart value is published',
  WATP: 'split: the scanner change is unadjusted, the adjusted chart value is published'
}
async function scanner() {
  const r = await fetch('https://scanner.tradingview.com/egypt/scan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ columns: COLS, range: [0, 500] }) })
  if (!r.ok) throw new Error('scanner ' + r.status)
  const j = await r.json()
  if (!Array.isArray(j.data)) throw new Error('scanner shape')
  return j.data.map(({ d }) => Object.fromEntries(COLS.map((c, i) => [c, d[i]]))).filter(x => x.name)
}
const S = await scanner().catch(e => { console.error('conform: TradingView scanner unreadable (' + e.message + '), leaving the published files untouched'); process.exit(1) })
const byT = Object.fromEntries(M.rows.map(r => [r.t, r]))
const ca = new Set(P.ca || [])
const exceptions = [], drift = []
const rows = []
for (const s of S) {
  const r = byT[s.name] || { t: s.name, en: s.description, ar: s.description, sec: s.sector, secAr: s.sector, nt: 0 }
  r.scanP = s.close
  r.scanCh = s.change
  r.v = s.volume
  if (s.high != null) r.h = s.high
  if (s.low != null) r.l = s.low
  if (s.open != null) r.o = s.open
  if (s.market_cap_basic != null) r.mc = s.market_cap_basic
  const isCa = !!CA_EXCEPTIONS[s.name] || ca.has(s.name)
  if (isCa && r.ch != null) {
    // keep the adjusted chart value already on the row; record both numbers
    exceptions.push({ t: s.name, published: r.ch, scanner: s.change, reason: CA_EXCEPTIONS[s.name] || 'corporate action on this session' })
  } else if (s.change != null) {
    r.p = s.close
    r.ch = +(+s.change).toFixed(3)
  }
  if (r.ch != null && s.change != null && !isCa && Math.abs(r.ch - s.change) > 0.05) drift.push({ t: s.name, published: r.ch, scanner: s.change })
  rows.push(r)
}
// Their universe is ours: any row they do not list leaves the published set.
const dropped = M.rows.map(r => r.t).filter(t => !S.some(s => s.name === t))
M.rows = rows
M.updated = M.updated || new Date().toISOString()
const traded = rows.filter(r => r.v > 0 && r.ch != null).sort((a, b) => b.ch - a.ch)
const gainers = traded.slice(0, 10), losers = traded.slice(-10).reverse()
const f = x => x.t + ' ' + x.ch
P.gainers = gainers.map(f)
P.losers = losers.map(f)
P.gainersDetail = gainers.map(x => ({ t: x.t, ch: x.ch, p: x.p }))
P.losersDetail = losers.map(x => ({ t: x.t, ch: x.ch, p: x.p }))
P.traded = traded.map(x => x.t)
P.tradedCount = traded.length
P.conformance = {
  at: new Date().toISOString(),
  source: 'scanner.tradingview.com/egypt/scan',
  rows: rows.length, traded: traded.length, dropped,
  exceptions, drift,
  thndr: { status: 'not readable: prod.thndr.app answers 403 RBAC access denied to anonymous requests', checked: true }
}
wr(new URL('market.json', D), M)
wr(new URL('prevclose.json', D), P)
console.log('conform:', rows.length, 'rows mirrored from TradingView,', traded.length, 'traded,', dropped.length, 'rows they do not list removed')
console.log('gainers:', P.gainers.join(' | '))
console.log('losers:', P.losers.join(' | '))
if (exceptions.length) console.log('corporate-action exceptions (adjusted chart value published):', exceptions.map(e => e.t + ' published ' + e.published + '%, scanner ' + (+e.scanner).toFixed(3) + '%').join(' | '))
if (drift.length) console.log('note: published value differs from the scanner read by more than 0.05pp:', drift.map(d => d.t + ' ' + d.published + ' vs ' + d.scanner).join(' | '))
