// Settles the last session's bar to the close the exchange itself printed, for every name the board file carries.
//
// The chart feed is a delayed mirror: on 2026-12-09 it closed INFI at 146.52 while the exchange printed 146.900, and
// eight of nine names disagreed with the exchange the day before. A bar the exchange has already printed a close for is
// not the feed's to move, so this step writes the exchange's close into the session bar and records both numbers.
//
// Rules, as approved by main on 2026-12-09 10:12 and 10:21:
//  1. The most recent session's bar is provisional until the exchange prints a close for it; then its close becomes the
//     exchange's close. The percent is derived downstream from the exchange's P.C., not from here.
//  2. A settled bar cannot be moved by the feed. If a later fetch returns a different close for a settled bar, the
//     settled close stands, the attempt is recorded, and the build prints a note instead of applying it.
//  3. A settled-bar revision is tolerated only below 0.05 percent, the same tolerance the gate uses for P.C. checks.
//  4. Both numbers are kept on every settled bar, with the session and the page the exchange number came from, so the
//     feed's error can be counted per session.
//  5. An adjusted candle is never overwritten with a raw close: the table records the adjustment basis, and a close that
//     does not fall inside the bar's own low and high holds the bar as unresolved instead of rewriting its OHLC.
//
// Nothing here is fatal to a build: a missing board file, a missing history file or an unreadable table is printed and
// skipped, and the step always exits 0.
import fs from 'node:fs'
const D = process.env.DATA_DIR ? new URL('file://' + process.env.DATA_DIR + '/') : new URL('../public/data/', import.meta.url)
const rd = (u, d) => { try { return JSON.parse(fs.readFileSync(u, 'utf8')) } catch { return d } }
const day = t => new Date(t * 1000 + 72e5).toISOString().slice(0, 10)
const TOL = 0.05 // percent

const OFF = rd(new URL('../tools/egx-official.json', import.meta.url), null)
if (!OFF || !OFF.session) { console.log('settle-official: no board file with a session, nothing settled'); process.exit(0) }
const session = OFF.session
const rows = []
for (const part of ['main', 'sme']) {
  const p = OFF[part]
  if (!p) continue
  if (Array.isArray(p)) rows.push(...p)
  else for (const k of ['gainers', 'losers', 'rows']) if (Array.isArray(p[k])) rows.push(...p[k])
}
const TBL_PATH = new URL('settle-official.json', D)
const TBL = rd(TBL_PATH, { at: '', session: '', entries: {} })
TBL.entries = TBL.entries || {}

const settled = [], held = [], attempts = [], missing = []
for (const r of rows) {
  const t = r.t || r.ticker
  const official = typeof r.close === 'number' ? r.close : null
  if (!t || !(official > 0)) continue
  const key = t + '@' + session
  const bars = rd(new URL('h/' + t + '.json', D), null)
  if (!Array.isArray(bars) || !bars.length) { missing.push(t); continue }
  const i = bars.findIndex(b => day(Math.round(b[0])) === session)
  if (i < 0) { missing.push(t); continue }
  const bar = bars[i]
  const ours = +(+bar[4]).toFixed(4)
  const prev = TBL.entries[key]
  // Rule 4: the number the feed printed for this bar is kept as ours even after the bar has been rewritten to the
  // exchange's close, so the feed's error stays countable on every later build.
  const feedOurs = prev && prev.status === 'settled' ? prev.ours : ours
  const rec = {
    symbol: t, session, security: r.name || '', currency: 'EGP', adjustment: 'splits',
    ours: feedOurs, official, source: 'https://www.egx.com.eg/en/' + (OFF.main && (OFF.main.gainers || []).concat(OFF.main.losers || []).some(x => (x.t || x.ticker) === t) ? 'Top_GL.aspx' : 'NILEX.aspx'),
    readAt: OFF.fetchedAt || '',
  }
  // Rule 2 and 3: a settled bar stands. A later feed read that differs is recorded, never applied.
  if (prev && prev.status === 'settled' && Math.abs(prev.official - official) > 0) {
    const pct = Math.abs(prev.official - official) / official * 100
    if (pct >= TOL) { attempts.push(`${t}: settled close ${prev.official} kept against a later exchange print of ${official}`); held.push(rec); continue }
    attempts.push(`${t}: settled close revised by ${pct.toFixed(3)} percent, inside tolerance`)
  }
  // Rule 5: the exchange's close has to live inside the bar it is settling.
  if (official < +bar[3] || official > +bar[2]) {
    TBL.entries[key] = { ...rec, status: 'unresolved', reason: 'official close outside the bar low and high' }
    held.push(TBL.entries[key]); continue
  }
  bars[i] = [bar[0], bar[1], bar[2], bar[3], official, bar[5]]
  try { fs.writeFileSync(new URL('h/' + t + '.json', D), JSON.stringify(bars)) } catch (e) { console.log('settle-official: cannot write', t, e.message); continue }
  TBL.entries[key] = { ...rec, status: 'settled' }
  if (prev && prev.status === 'settled' && ours !== prev.official) attempts.push(`${t}: the feed now prints ${ours} for a bar settled at ${prev.official}`)
  settled.push(`${t} feed ${feedOurs} -> official ${official}`)
}
TBL.at = new Date().toISOString()
TBL.session = session
try { fs.writeFileSync(TBL_PATH, JSON.stringify(TBL)) } catch (e) { console.log('settle-official: cannot write the table', e.message) }
console.log('settle-official: session', session, '| settled', settled.length, settled.join(' | '))
if (held.length) console.log('settle-official: held unresolved', held.length, held.map(h => h.symbol).join(' '))
if (attempts.length) console.log('settle-official: later feed reads recorded', attempts.length, attempts.join(' | '))
if (missing.length) console.log('settle-official: no session bar', missing.length, missing.join(' '))
