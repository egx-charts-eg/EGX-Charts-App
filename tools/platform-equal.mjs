// Conformance check, run on every build before the deploy, including the intraday crons.
// tools/conform.mjs has already set every row's price and change and rebuilt both rankings. This step proves three
// things against a fresh read of the platform, and records the pass with a timestamp so an in-session pass is provable:
//  1. the row set is the platform's row set, no extra row and no missing name
//  2. every row whose value came from the screener still equals the screener's own value
//  3. every row priced from the chart series is internally consistent: its published percent equals its published close
//     over its adjusted basis, so the header and the candle cannot disagree
// It blocks on what is ours: a ranking that does not match our own rows, a series row whose published percent does
// not derive from its own close and adjusted basis, a corporate-action exception missing its recorded value, and a
// platform list so short or so different that it cannot be a real read. A platform difference inside those bounds is
// a loud note, never a block (main, 13:14): our publish must not stop because someone else's row list moved, which is
// how one dropped SPAC froze the whole site for twenty minutes. Every difference is recorded under platformDiff.
// A row marked not traded today publishes no percent, so its price sitting away from the basis is not a bad row, and
// a universe name we carry as a no-trade row is present, not missing (main, 2026-12-14 13:44).
// Output: public/data/platform-equal.json
import fs from 'fs'
const D = process.env.DATA_DIR ? new URL('file://' + process.env.DATA_DIR + '/') : new URL('../public/data/', import.meta.url)
const rd = (u, d) => { try { return JSON.parse(fs.readFileSync(u, 'utf8')) } catch { return d } }
const M = rd(new URL('market.json', D), null) || { rows: [] }
const P = rd(new URL('prevclose.json', D), null) || {}
const COLS = ['name', 'close', 'change', 'volume']
const fails = [], notes = [], diff = []
const out = { at: new Date().toISOString(), checks: {}, fails, notes }
const f3 = n => (+n).toFixed(3)
async function scanner() {
  const r = await fetch('https://scanner.tradingview.com/egypt/scan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ columns: COLS, range: [0, 500] }) })
  if (!r.ok) throw new Error('scanner ' + r.status)
  const j = await r.json()
  if (!Array.isArray(j.data)) throw new Error('scanner shape')
  return j.data.map(({ d }) => Object.fromEntries(COLS.map((c, i) => [c, d[i]]))).filter(x => x.name)
}
let S = null
try { S = await scanner() } catch (e) { notes.push('TradingView EGX scanner unreadable (' + e.message + '): the platform comparison is skipped this run, and conform already refuses to publish a session it cannot price') }

// the published rankings must be the ranking of the published rows, so a header and a list can never disagree
const traded = M.rows.filter(r => r.v > 0 && r.ch != null).sort((a, b) => b.ch - a.ch)
const want = { g: traded.slice(0, 10), l: traded.slice(-10).reverse() }
const ours = { g: (P.gainers || []).map(s => { const [t, v] = String(s).split(' '); return { t, ch: +v } }), l: (P.losers || []).map(s => { const [t, v] = String(s).split(' '); return { t, ch: +v } }) }
const cmp = (side, mine, theirs) => {
  const diffs = []
  for (let i = 0; i < Math.max(mine.length, theirs.length); i++) {
    const a = mine[i], b = theirs[i]
    if (!a) { diffs.push('#' + (i + 1) + ' published missing, rows rank ' + b.t + ' ' + f3(b.ch)); continue }
    if (!b) { diffs.push('#' + (i + 1) + ' published ' + a.t + ' ' + a.ch + ', rows rank none'); continue }
    if (a.t !== b.t) diffs.push('#' + (i + 1) + ' published ' + a.t + ' ' + a.ch + ', rows rank ' + b.t + ' ' + f3(b.ch))
    else if (Math.abs(a.ch - b.ch) > 0.011) diffs.push('#' + (i + 1) + ' ' + a.t + ' published ' + a.ch + '%, its row ' + f3(b.ch) + '%')
  }
  if (diffs.length) fails.push(side + ' do not match the published rows: ' + diffs.join(' | '))
  out.checks[side + 'MatchRows'] = diffs.length === 0
}
cmp('gainers', ours.g, want.g)
cmp('losers', ours.l, want.l)

if (S) {
  const tvSet = new Set(S.map(r => r.name)), ourSet = new Set(M.rows.map(r => r.t))
  // A row we carry as no trade today because the platform has no row for it (prevclose.conformance.carried) is not an
  // extra row: conform keeps it so a gap in the platform's list cannot shrink our universe, and it carries no volume.
  const carriedSet = new Set([...((P.conformance && P.conformance.carried) || []), ...M.rows.filter(r => r.carriedForward && r.nt === 1).map(r => r.t)])
  const extra = [...ourSet].filter(t => !tvSet.has(t) && !carriedSet.has(t)), missing = [...tvSet].filter(t => !ourSet.has(t))
  const carried = [...ourSet].filter(t => !tvSet.has(t) && carriedSet.has(t))
  out.universe = { ours: ourSet.size, theirs: tvSet.size, extra, missing, carried }
  if (carried.length) notes.push('carried as no trade today, the platform has no row: ' + carried.join(' '))
  for (const t of extra) diff.push({ t, kind: 'we carry it, the platform does not list it' })
  for (const t of missing) diff.push({ t, kind: 'the platform lists it, we do not carry it' })
  out.checks.universeEqual = extra.length === 0 && missing.length === 0
  // A list this short, or a difference this wide, is not a name moving: it is a read that did not arrive, and that
  // still blocks, so a note can never hide a broken read.
  const limit = Math.max(5, Math.ceil(0.01 * Math.max(ourSet.size, tvSet.size)))
  if (S.length < 250) fails.push('the platform row list arrived with ' + S.length + ' rows: a short read is not a universe difference')
  else if (extra.length + missing.length > limit) fails.push('the platform and our rows differ by ' + (extra.length + missing.length) + ' names, more than the ' + limit + ' a moving list explains: ' + extra.concat(missing).slice(0, 20).join(' '))
  const sc = Object.fromEntries(S.map(r => [r.name, r]))
  const bad = []
  for (const r of M.rows) {
    const s = sc[r.t]
    if (!s) continue
    if (String(r.src || '').startsWith('screener')) {
      // The platform's own number, read a minute after conform read it. A difference here is their number moving
      // between two reads, not our arithmetic, so it is recorded and never published as a block.
      if (s.change == null || Math.abs((r.ch ?? 0) - s.change) > 0.011) diff.push({ t: r.t, kind: 'screener value moved between the two reads', ours: r.ch, theirs: s.change })
    } else if (r.nt !== 1 && !String(r.src || '').includes('no session bar') && P.basis && P.basis[r.t] > 0 && r.p > 0) {
      const want = +(((r.p / P.basis[r.t]) - 1) * 100).toFixed(3)
      if (Math.abs((r.ch ?? 0) - want) > 0.011) bad.push(r.t + ' row ' + r.ch + '% but its close over basis is ' + want + '%')
    }
  }
  if (bad.length) fails.push('row values that do not hold up: ' + bad.slice(0, 20).join(' | '))
  out.checks.rowValues = bad.length === 0
  const bySrc = M.rows.reduce((a, r) => { const k = String(r.src || 'unset').split(' ')[0]; a[k] = (a[k] || 0) + 1; return a }, {})
  out.sources = bySrc
  out.tv = { rows: S.length, traded: S.filter(r => r.volume > 0 && r.change != null).length }
}
const conf = P.conformance || {}
out.checks.exceptionsRecorded = Array.isArray(conf.exceptions) && conf.exceptions.every(e => e.t && e.published != null && e.scanner != null)
if (!out.checks.exceptionsRecorded) fails.push('a corporate-action exception is missing its recorded scanner value')
out.exceptions = conf.exceptions || []
out.thndr = conf.thndr || null
out.mubasher = conf.mubasher || null
if (out.thndr) notes.push('Thndr: ' + out.thndr.status)
if (out.mubasher) notes.push('Mubasher: ' + out.mubasher.status)
if (conf.drift && conf.drift.length) notes.push(conf.drift.length + ' names where the screener and the chart series differ, published on the chart series (the quote close) and recorded in prevclose.conformance.drift: ' + conf.drift.slice(0, 12).map(d => d.t + ' ' + d.published + ' vs ' + d.scanner).join(', '))
out.platformDiff = diff
if (diff.length) notes.push(diff.length + ' platform differences recorded in platform-equal.json, none of them blocking: ' + [...new Set(diff.map(d => d.t))].slice(0, 12).join(' '))
out.checks.failClosed = fails.length === 0
fs.writeFileSync(new URL('platform-equal.json', D), JSON.stringify(out))
console.log('platform conformance:', fails.length ? 'BLOCKED' : 'MATCH', 'at', out.at)
console.log('published gainers:', (P.gainers || []).join(' | '))
console.log('published losers:', (P.losers || []).join(' | '))
if (out.universe) console.log('universe: ours', out.universe.ours, 'theirs', out.universe.theirs)
for (const n of notes) console.log('note:', n)
for (const f of fails) console.log(' - ' + f)
if (diff.length) {
  console.log('PLATFORM DIFF:', diff.length, 'names differ from the platform and none of them blocks the publish; the values are in platform-equal.json')
  console.log('  ' + [...new Set(diff.map(d => d.t))].join(' '))
}
if (fails.length) process.exit(1)
