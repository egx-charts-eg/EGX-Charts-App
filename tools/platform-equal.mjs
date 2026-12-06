// Conformance check, run on every build before the deploy, including the intraday crons.
// tools/conform.mjs has already copied TradingView's close and change onto our rows and rebuilt both rankings from them.
// This step proves it, against a fresh read of the same platform, and records the pass with a timestamp so an in-session
// pass is provable. It blocks only when the platform cannot be read at all: a difference that survives a re-read is
// reported per ticker and blocks too, because a list we cannot explain is not publishable.
// The only values not taken from the scanner are the recorded corporate-action exceptions in prevclose.conformance
// (TradingView's own adjusted chart value, both numbers recorded there) and Thndr disagreements, where TradingView is
// published and both numbers are recorded. Thndr is a recorded second opinion, not a blocker: its API answers 403 to
// anonymous requests.
// Output: public/data/platform-equal.json
import fs from 'fs'
const D = process.env.DATA_DIR ? new URL('file://' + process.env.DATA_DIR + '/') : new URL('../public/data/', import.meta.url)
const rd = (u, d) => { try { return JSON.parse(fs.readFileSync(u, 'utf8')) } catch { return d } }
const M = rd(new URL('market.json', D), null) || { rows: [] }
const P = rd(new URL('prevclose.json', D), null) || {}
const COLS = ['name', 'close', 'change', 'volume']
const fails = [], notes = []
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
try { S = await scanner() } catch (e) { fails.push('TradingView EGX scanner unreadable (' + e.message + '): nothing is published on a list we cannot check') }
const ours = { gainers: (P.gainers || []).map(s => { const [t, v] = String(s).split(' '); return { t, ch: +v } }), losers: (P.losers || []).map(s => { const [t, v] = String(s).split(' '); return { t, ch: +v } }) }
if (S) {
  const exc = Object.fromEntries(((P.conformance && P.conformance.exceptions) || []).map(e => [e.t, e.published]))
  const build = list => {
    const traded = list.filter(r => r.volume > 0 && r.change != null)
      .map(r => ({ t: r.name, ch: exc[r.name] != null ? exc[r.name] : r.change }))
      .sort((a, b) => b.ch - a.ch)
    return { g: traded.slice(0, 10), l: traded.slice(-10).reverse() }
  }
  let E = build(S)
  const cmp = (side, mine, theirs) => {
    const diffs = []
    for (let i = 0; i < Math.max(mine.length, theirs.length); i++) {
      const a = mine[i], b = theirs[i]
      if (!a) { diffs.push('#' + (i + 1) + ' ours missing, theirs ' + b.t + ' ' + f3(b.ch)); continue }
      if (!b) { diffs.push('#' + (i + 1) + ' ours ' + a.t + ' ' + a.ch + ', theirs missing'); continue }
      if (a.t !== b.t) diffs.push('#' + (i + 1) + ' ours ' + a.t + ' ' + a.ch + ', theirs ' + b.t + ' ' + f3(b.ch))
      else if (Math.abs(a.ch - b.ch) > 0.011) diffs.push('#' + (i + 1) + ' ' + a.t + ' ours ' + a.ch + '%, theirs ' + f3(b.ch) + '%')
    }
    return diffs
  }
  let dg = cmp('gainers', ours.gainers, E.g), dl = cmp('losers', ours.losers, E.l)
  // a value that moved between their read and ours gets one re-read before it is judged; a different ticker or order
  // is a real defect and is not re-read away
  const valueOnly = d => d.length > 0 && d.every(x => /ours .*%, theirs/.test(x) && !/ours missing|theirs missing/.test(x))
  if (valueOnly(dg) || valueOnly(dl)) {
    try { S = await scanner(); E = build(S); notes.push('re-read the platform once because only a value moved between reads') } catch { }
    dg = cmp('gainers', ours.gainers, E.g); dl = cmp('losers', ours.losers, E.l)
  }
  if (dg.length) fails.push('gainers do not conform to TradingView: ' + dg.join(' | '))
  if (dl.length) fails.push('losers do not conform to TradingView: ' + dl.join(' | '))
  out.checks.tvGainers = dg.length === 0
  out.checks.tvLosers = dl.length === 0
  const tvSet = new Set(S.map(r => r.name)), ourSet = new Set(M.rows.map(r => r.t))
  const extra = [...ourSet].filter(t => !tvSet.has(t)), missing = [...tvSet].filter(t => !ourSet.has(t))
  out.universe = { ours: ourSet.size, theirs: tvSet.size, extra, missing }
  if (extra.length) fails.push('rows we carry that TradingView does not list: ' + extra.join(' '))
  if (missing.length) fails.push('TradingView names we do not carry: ' + missing.join(' '))
  out.checks.universeEqual = extra.length === 0 && missing.length === 0
  out.tv = { rows: S.length, traded: S.filter(r => r.volume > 0 && r.change != null).length, gainers: E.g.map(x => x.t + ' ' + f3(x.ch)), losers: E.l.map(x => x.t + ' ' + f3(x.ch)) }
}
out.checks.exceptionsRecorded = Array.isArray((P.conformance || {}).exceptions) && ((P.conformance || {}).exceptions || []).every(e => e.t && e.published != null && e.scanner != null)
if (!out.checks.exceptionsRecorded) fails.push('a corporate-action exception is missing its recorded scanner value')
out.thndr = (P.conformance || {}).thndr || null
if (out.thndr) notes.push('Thndr: ' + out.thndr.status)
out.checks.failClosed = fails.length === 0
fs.writeFileSync(new URL('platform-equal.json', D), JSON.stringify(out))
console.log('platform conformance:', fails.length ? 'BLOCKED' : 'MATCH', 'at', out.at)
if (out.tv) { console.log('TradingView gainers:', out.tv.gainers.join(' | ')); console.log('TradingView losers:', out.tv.losers.join(' | ')) }
if (out.universe) console.log('universe: ours', out.universe.ours, 'theirs', out.universe.theirs)
for (const n of notes) console.log('note:', n)
for (const f of fails) console.log(' - ' + f)
if (fails.length) process.exit(1)
