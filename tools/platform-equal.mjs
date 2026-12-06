// Publishing condition, not a repair: the site publishes only when our rankings and our universe equal the trusted
// platforms' own. The comparison side is fetched from TradingView's EGX scanner at publish time, so nothing in our own
// pipeline can write it. A check that compares our number to another number we produced is worthless.
// What it does, every build, before the deploy:
//  1. fetch TradingView's EGX rows and rank the traded ones by the change percent TradingView itself publishes
//  2. compare our published gainers and losers with theirs, ticker for ticker, order for order, value for value
//  3. compare our market row set with theirs, counting any extra row we carry and any name we are missing as failures
//  4. cross-check the top ten each way against Thndr and record any name where the two platforms disagree, both numbers
//  5. record every name where TradingView's scanner change disagrees with its own adjusted chart series, with both numbers
// Any failure blocks the deploy and prints our value against theirs per ticker. A stale but correct site beats a fresh
// wrong one.
// Output: public/data/platform-equal.json
import fs from 'fs'
const D = process.env.DATA_DIR ? new URL('file://' + process.env.DATA_DIR + '/') : new URL('../public/data/', import.meta.url)
const rd = (u, d) => { try { return JSON.parse(fs.readFileSync(u, 'utf8')) } catch { return d } }
const M = rd(new URL('market.json', D), null) || { rows: [] }
const P = rd(new URL('prevclose.json', D), null) || {}
const COLS = ['name', 'description', 'close', 'change', 'volume']
const fails = [], notes = [], out = { at: new Date().toISOString(), checks: {}, fails, notes }
const fmt = x => x.name + ' ' + x.change.toFixed(3)

async function tvRows() {
  const r = await fetch('https://scanner.tradingview.com/egypt/scan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ columns: COLS, range: [0, 500] }) })
  if (!r.ok) throw new Error('scanner ' + r.status)
  const j = await r.json()
  if (!Array.isArray(j.data)) throw new Error('scanner shape')
  return j.data.map(({ d }) => Object.fromEntries(COLS.map((c, i) => [c, d[i]]))).filter(x => x.name)
}
// Thndr: their public market list. Returns null when it cannot be read, which blocks the publish rather than being skipped.
async function thndrRows() {
  const urls = ['https://www.thndr.app/api/market/stocks', 'https://api.thndr.app/v1/market/stocks', 'https://www.thndr.app/en/markets']
  for (const u of urls) {
    try {
      const r = await fetch(u, { headers: { 'accept': 'application/json', 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(15000) })
      if (!r.ok) continue
      const j = await r.json().catch(() => null)
      if (j && Array.isArray(j.data)) return { source: u, rows: j.data }
    } catch { }
  }
  return null
}

const ours = {
  gainers: (P.gainers || []).map(s => { const [t, v] = String(s).split(' '); return { t, ch: +v } }),
  losers: (P.losers || []).map(s => { const [t, v] = String(s).split(' '); return { t, ch: +v } })
}

let T = null
try { T = await tvRows() } catch (e) { fails.push('TradingView EGX scanner did not answer (' + e.message + '), so the equality check could not run') }
if (T) {
  const traded = T.filter(r => r.volume > 0 && r.change != null)
  const sorted = [...traded].sort((a, b) => b.change - a.change)
  const tg = sorted.slice(0, 10), tl = sorted.slice(-10).reverse()
  out.tv = { rows: T.length, traded: traded.length, gainers: tg.map(fmt), losers: tl.map(fmt), noChange: T.filter(r => r.change == null).map(r => r.name) }

  // universe
  const tvSet = new Set(T.map(r => r.name))
  const ourSet = new Set(M.rows.map(r => r.t))
  const extra = [...ourSet].filter(t => !tvSet.has(t))
  const missing = [...tvSet].filter(t => !ourSet.has(t))
  out.universe = { ours: ourSet.size, theirs: tvSet.size, extra, missing }
  if (extra.length) fails.push('rows we carry that TradingView does not list: ' + extra.join(' '))
  if (missing.length) fails.push('TradingView names we do not carry: ' + missing.join(' '))

  // rankings, ticker for ticker, order for order, value for value
  const cmp = (side, mine, theirs) => {
    const diffs = []
    for (let i = 0; i < Math.max(mine.length, theirs.length); i++) {
      const a = mine[i], b = theirs[i]
      if (!a) { diffs.push('#' + (i + 1) + ' ours missing, theirs ' + fmt(b)); continue }
      if (!b) { diffs.push('#' + (i + 1) + ' ours ' + a.t + ' ' + a.ch + ', theirs missing'); continue }
      if (a.t !== b.name) diffs.push('#' + (i + 1) + ' ours ' + a.t + ' ' + a.ch + ', theirs ' + fmt(b))
      else if (Math.abs(a.ch - b.change) > 0.011) diffs.push('#' + (i + 1) + ' ' + a.t + ' ours ' + a.ch + '%, theirs ' + b.change.toFixed(3) + '%')
    }
    if (diffs.length) fails.push(side + ' differ from TradingView: ' + diffs.join(' | '))
    out.checks['tv' + side] = diffs.length === 0
  }
  cmp('gainers', ours.gainers, tg)
  cmp('losers', ours.losers, tl)

  // where TradingView's scanner disagrees with its own adjusted chart series, with both numbers
  const chartCh = Object.fromEntries(M.rows.map(r => [r.t, r.ch]))
  const conflicts = [...tg, ...tl].filter(x => chartCh[x.name] != null && Math.abs(chartCh[x.name] - x.change) > 0.05)
    .map(x => ({ t: x.name, scanner: +x.change.toFixed(3), chart: chartCh[x.name] }))
  out.platformConflicts = conflicts
  if (conflicts.length) notes.push('TradingView\'s scanner and its own adjusted chart disagree on ' + conflicts.length + ' of these names: ' + conflicts.map(c => c.t + ' scanner ' + c.scanner + '% chart ' + c.chart + '%').join(' | '))
}

// Thndr cross-check, top ten each way
const TH = await thndrRows()
if (!TH) fails.push('Thndr could not be read, so the top-ten cross-check could not run: publishing stays blocked until both platforms are sourced')
else {
  out.thndr = { source: TH.source, rows: TH.rows.length }
  notes.push('Thndr rows read from ' + TH.source + ', ' + TH.rows.length + ' rows: mapping to EGX symbols is not wired yet, so no name comparison was made')
  fails.push('Thndr rows were fetched but not yet mapped to our symbols, so the cross-check is incomplete')
}

out.checks.failClosed = fails.length === 0
fs.writeFileSync(new URL('platform-equal.json', D), JSON.stringify(out))
console.log('platform equality:', fails.length ? 'BLOCKED' : 'MATCH')
if (out.tv) { console.log('TradingView gainers:', out.tv.gainers.join(' | ')); console.log('TradingView losers:', out.tv.losers.join(' | ')) }
if (out.universe) console.log('universe: ours', out.universe.ours, 'theirs', out.universe.theirs, '| extra', out.universe.extra.join(' ') || 'none', '| missing', out.universe.missing.join(' ') || 'none')
for (const n of notes) console.log('note:', n)
for (const f of fails) console.log(' - ' + f)
if (fails.length) process.exit(1)
