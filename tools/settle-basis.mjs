// Writes tools/settled-basis.json from the settled close map this pipeline produced for the session it just settled.
// The basis for the next session is our own settled close, never a per-name fetch and never a value carried over from an
// older file: a name with no settled close this session is absent from the file, so the reader holds it instead of
// dividing by a stale number. Deterministic: the same inputs write the same bytes.
// Every name carries the vendor that confirmed its close, because a basis checked by the vendor that produced it is not
// checked at all: our prices come from the TradingView scanner, so the scanner can never be the second source for a
// number it produced. Main, 2026-12-10 17:09.
// Retired 2026-12-14: the untracked-board-line tier patch (tools/basis-untracked-tier.patch) is not applied and never will
// be. It existed to give an untracked board line a tier so its close could settle a basis, and the exchange's own
// market-watch closePrice settles those names directly now. A name the API does not carry keeps no basis at all and shows
// a price with no percent, which is the rule anyway. Main, 2026-12-14 16:46.
import fs from 'node:fs'

const DATA = new URL('../public/data/', import.meta.url)
const OUT = new URL('./settled-basis.json', import.meta.url)
const rd = (u, d) => { try { return JSON.parse(fs.readFileSync(u, 'utf8')) } catch { return d } }

const PC = rd(new URL('prevclose.json', DATA), null)
if (!PC || !PC.session || !PC.close || typeof PC.close !== 'object') {
  console.log('settle-basis: no prevclose.json carrying a session and a close map, nothing written')
  process.exit(1)
}
const session = String(PC.session)
// Same rule as the settle step: a session that is still trading is not settled, and a settled file written from live
// prices becomes the next session's basis. Main, 2026-12-15 12:21.
const cairo = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date()).map(p => [p.type, p.value]))
const cairoToday = cairo.year + '-' + cairo.month + '-' + cairo.day
const cairoHM = cairo.hour + ':' + cairo.minute
if (session === cairoToday && cairoHM < '14:35') {
  console.log('settle-basis: ' + session + ' is still trading at ' + cairoHM + ' Cairo, nothing written')
  process.exit(0)
}
const off = new Set(Array.isArray(PC.closeOffSession) ? PC.closeOffSession : [])

// The exchange's own closes for the session, from the board file this pipeline read. An exchange print is the arbiter:
// it confirms a close on its own.
const OFF = rd(new URL('./egx-official.json', import.meta.url), null)
const exClose = new Map()
if (OFF && String(OFF.session) === session) {
  const rows = [...((OFF.main && OFF.main.gainers) || []), ...((OFF.main && OFF.main.losers) || []), ...(Array.isArray(OFF.sme) ? OFF.sme : [])]
  for (const r of rows) if (r && r.t && typeof r.close === 'number') exClose.set(r.t, r.close)
}

// Two independent sources must agree on the basis, or the name is held. crosscheck.json is where that agreement is
// recorded. A row marked disagree or no-second-source is left out of the file rather than carried over from an older
// session.
const X = rd(new URL('crosscheck.json', DATA), null)
const xr = (X && X.rows) || {}
// provisional-scanner is included on purpose: it means the close is in the file and marked scanner, not excluded. A new
// status that dropped names out of the basis would hold the whole market the first time the audit emitted it.
const AGREE = new Set(['two-source', 'single-source', 'provisional-scanner'])

const closes = {}
const sources = {}
const skipped = []
for (const t of Object.keys(PC.close).sort()) {
  const v = PC.close[t]
  if (typeof v !== 'number' || !(v > 0)) continue
  if (off.has(t)) continue
  const row = xr[t] || {}
  const st = row.basisStatus
  const ex = exClose.get(t)
  const exchangePrinted = typeof ex === 'number' && Math.abs(ex - v) < 0.0005
  if (st && !AGREE.has(st) && !exchangePrinted) { skipped.push(t + ' ' + st); continue }
  closes[t] = v
  sources[t] = exchangePrinted ? 'exchange' : 'scanner'
}
// The exchange's own close for the session, from its market-watch API snapshot in prevclose.json. Where it answers it is
// the settled close: the exchange printed it, and its own chgPer is built on the prevClose beside it. Our own number is
// kept beside it, so the feed's error can be counted per session instead of being overwritten and forgotten. Main,
// 2026-12-09 10:12 and 2026-12-14 15:26.
// THE SETTLED CLOSE IS THE SESSION'S OWN BAR CLOSE, NOT THE ROW PRICE AT THE MOMENT THE BUILD RAN. Our daily bar for the
// session is the last print of that session and it is ours, from the series the app charts; the row price is whatever the
// feed carried when the step happened to run, and a row that did not print is not a close at all. On 2026-12-24 AREH
// settled at 1.13 while our own bar for the 23rd closed 1.14, and AREH was absent from this file; the piastre came from
// the exchange market-watch close, which is out as a price source. Main, 2026-12-24 15:25 and 2026-12-25 09:00: settle
// from the session bar, keep the exchange number beside ours as a cross-check, and never let it become the basis.
const HB = new URL('h/', DATA)
const barClose = new Map()
const tradedBar = new Set()
const frozenBar = new Set()
const dayOf = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms))
const barNames = new Set(Object.keys(PC.close))
const MM = rd(new URL('market.json', DATA), null)
try { if (MM && Array.isArray(MM.rows)) for (const r0 of MM.rows) if (r0 && r0.t) barNames.add(r0.t) } catch {}
for (const t of [...barNames].sort()) {
  let bars = null
  try { bars = JSON.parse(fs.readFileSync(new URL(t + '.json', HB), 'utf8')) } catch { continue }
  if (!Array.isArray(bars) || !bars.length) continue
  for (let k = bars.length - 1; k >= 0; k--) {
    const b = bars[k]
    if (!Array.isArray(b) || b.length < 6) continue
    // The finalised bar of a session is stamped at Cairo midnight of the next day (22:00Z), so a Cairo-day test alone
    // skips it and settles from the raw bar underneath it. A bar counts for the session when either its Cairo day or its
    // UTC day is the session.
    const day = dayOf(b[0] * 1000)
    const utcDay = new Date(b[0] * 1000).toISOString().slice(0, 10)
    if (day > session && utcDay > session) continue
    if ((day === session || utcDay === session) && b[4] > 0) {
      // A bar that repeats the previous session's open, high, low and close is not a session's print, it is a frozen
      // series. ELNA's last four bars are all 41.28 / 41.28 / 39.22 / 39.22, so its "close" is a level the stock has not
      // printed, and settling a basis from it would open the next session with a five percent move that never happened.
      // Compare with the previous bar on a DIFFERENT day: a session can carry two bars (the raw one and the finalised one),
      // and the finalised bar beside the raw one is not a frozen series.
      let pv = null
      for (let j = k - 1; j >= 0; j--) { const q = bars[j]; if (!Array.isArray(q) || q.length < 6) continue; if (new Date(q[0] * 1000).toISOString().slice(0, 10) === utcDay) continue; pv = q; break }
      if (Array.isArray(pv) && pv.length >= 5 && b[1] === pv[1] && b[2] === pv[2] && b[3] === pv[3] && b[4] === pv[4]) frozenBar.add(t)
      barClose.set(t, +b[4]); if ((b[5] || 0) > 0) tradedBar.add(t)
    }
    break
  }
}
const closeMapPrior = new Map(Object.entries(closes))
const barGap = []
let barFixed = 0
for (const [t, v] of barClose) {
  if (off.has(t)) continue
  const ours = closeMapPrior.has(t) ? closeMapPrior.get(t) : null
  if (ours != null && Math.abs(ours - v) > 0.0005) barGap.push(t + ' close-map ' + ours + ' bar ' + v)
  if (ours !== v) barFixed++
  closes[t] = v
  sources[t] = 'session-bar'
}
if (barClose.size) console.log('settle-basis: ' + barClose.size + ' closes taken from the session bar, ' + barFixed + ' of them replaced the close map, ' + barGap.length + ' of those disagreed with it' + (barGap.length ? ': ' + barGap.slice(0, 15).join(' | ') : ''))
// A frozen bar settles a name only when the exchange's own print confirms that number. The exchange decides nothing here
// except whether to hold: it never supplies the basis. When it disagrees there is no number we can confirm, so the name is
// held with the reason rather than given a basis we cannot stand behind. Main, 2026-12-24 15:25.
const exApiClose = (PC.egxApi && PC.egxApi.close) ? PC.egxApi.close : {}
const frozenHeld = []
for (const t of frozenBar) {
  const ex = exApiClose[t]
  const bc = barClose.get(t)
  const confirmed = typeof ex === 'number' && ex > 0 && Math.abs(ex - bc) <= 0.0005
  if (!confirmed) { delete closes[t]; delete sources[t]; frozenHeld.push(t + ' bar ' + bc + ' exchange ' + (typeof ex === 'number' ? ex : 'none')) }
}
if (frozenHeld.length) console.log('settle-basis: held, the session bar is frozen and the exchange does not confirm it: ' + frozenHeld.length + ' ' + frozenHeld.slice(0, 15).join(' | '))
// Every name that traded this session has to be in the file with a source. A name with a session bar and no settled close
// is the hole this count exists to show: it is printed on every build and recorded in the file, so a dropped name is a
// number on the record instead of a name nobody notices missing. Main, 2026-12-25 09:00.
const unsettled = [...tradedBar].filter((t) => !Object.prototype.hasOwnProperty.call(closes, t)).sort()
console.log('settle-basis: breadth of the settle: ' + tradedBar.size + ' names traded on ' + session + ', ' + (tradedBar.size - unsettled.length) + ' settled, ' + unsettled.length + ' with no settled basis' + (unsettled.length ? ': ' + unsettled.slice(0, 25).join(' ') : ''))
const apiClose = (PC.egxApi && PC.egxApi.close) ? PC.egxApi.close : {}
const apiAt = (PC.egxApi && PC.egxApi.at) || null
const bothNumbers = {}
let fromApi = 0
let apiGap = []
for (const t of Object.keys(apiClose).sort()) {
 const v = apiClose[t]
 if (typeof v !== 'number' || !(v > 0)) continue
 if (off.has(t)) continue
 const ours = Object.prototype.hasOwnProperty.call(closes, t) ? closes[t] : null
 if (ours != null && Math.abs(ours - v) > 0.0005) apiGap.push(t + ' ours ' + ours + ' exchange ' + v + ' (' + (((v - ours) / ours) * 100).toFixed(3) + '%)')
 bothNumbers[t] = { ours, exchange: v, session, readAt: apiAt }
 fromApi++
}
if (fromApi) console.log('settle-basis: ' + fromApi + ' closes taken from the exchange market-watch snapshot, ' + apiGap.length + ' of them differ from our own close' + (apiGap.length ? ': ' + apiGap.slice(0, 15).join(' | ') : ''))
// A rights line the board printed and priced has no session bar and no exchange API close, so the basis file the next
// session reads was missing it: CCAP_r2 closed 0.554 on 2026-12-31, the board put it first among the losers, and this step
// ran before the board pricing reached the close map, so the pre-open run would have had no basis for it. The row's price
// IS the board's close on such a line (pricedFromBoardClose), so it settles from that, and only for a row the board
// printed this session. Main, 2026-12-31 15:57.
let boardPricedRights = 0
if (MM && Array.isArray(MM.rows)) for (const r of MM.rows) {
  if (!r || !r.t || r.boardOnly !== 1 || r.pricedFromBoardClose !== 1) continue
  if (Object.prototype.hasOwnProperty.call(closes, r.t) || off.has(r.t)) continue
  if (!(Number(r.p) > 0)) continue
  closes[r.t] = Number(r.p)
  sources[r.t] = 'exchange'
  boardPricedRights++
}
if (boardPricedRights) console.log('settle-basis: ' + boardPricedRights + ' board-priced rights lines settled from the board close')
const count = Object.keys(closes).length
if (!count) {
  console.log('settle-basis: the session ' + session + ' close map is empty, nothing written')
  process.exit(1)
}
const prev = rd(OUT, null)
const prevSession = prev && prev.session ? String(prev.session) : ''
// A newer file is never overwritten: that would replace a settled session with an older one, which is the wrong session
// date this step exists to refuse. The same session is rewritten, because the step runs in every build of the day and the
// last build of the session is the one whose closes the next session divides by. Refusing the equal case took the whole
// publish down on the second run of the session (run 48580354094 at 15:26Z, step 20), which is the opposite of the
// idempotent step main asked for on 2026-12-10 17:03.
if (prevSession && prevSession > session) {
  console.log('settle-basis: refusing to write session ' + session + ' over session ' + prevSession + ', which is newer')
  process.exit(1)
}
// A rewrite of the same session that moves many closes by more than one percent is not a correction, it is a different
// set of numbers: that is what a running session looks like when it overwrites a settled one. Refuse it and say so, but
// only while the session could still be running. The clock gate above already refuses before 14:35; past 14:45 the
// exchange is closed, and its own SME board does still move its closes by more than one percent between snapshots (six
// NILEX names did between the 14:41 and 15:00 reads on 2026-12-15: BIGP FIRE FNAR FTNS RKAZ UTOP), which took the whole
// publish down after the close for numbers the exchange itself rewrote. Past 14:45 the moves are recorded in the file
// instead of refused. Main, 2026-12-15 15:08: say if you want the abort kept at every hour with the SME names excluded.
let rewriteMoves = []
if (prevSession && prevSession === session && prev && prev.closes) {
  const moved = Object.keys(closes).filter(t => { const a = Number(prev.closes[t]), b = Number(closes[t]); return a > 0 && b > 0 && Math.abs(b / a - 1) > 0.01 })
  // The clock alone is not the test: a rewrite of a session that has already ended is not a running session, whatever
  // the hour. Before the open the pipeline re-settles yesterday's closes, and the clock-only guard refused 21 of them at
  // 09:35 on 2026-12-16 and took the whole build down. A running session means today's session before 14:45. Main, 2026-12-16 09:35.
  if (moved.length > 5 && session === cairoToday && cairoHM < '14:45') {
    console.log('settle-basis: refusing to rewrite session ' + session + ': ' + moved.length + ' closes would move by more than one percent while the session can still be running: ' + moved.slice(0, 15).join(' '))
    process.exit(1)
  }
  if (moved.length) { rewriteMoves = moved.slice(0, 40); console.log('settle-basis: recording ' + moved.length + ' closes that moved by more than one percent on the rewrite after the close: ' + moved.slice(0, 15).join(' ')) }
}
const tierA = Object.keys(sources).filter(t => sources[t] !== 'scanner').sort()
const tierB = Object.keys(sources).filter(t => sources[t] === 'scanner').sort()
const out = {
  session,
  purpose: 'settled close for the ' + session + ' session, the basis for the next session',
  source: 'our own settled close: the close map this pipeline wrote for the session (public/data/prevclose.json)',
  sourceDateGate: 'a name is included only when its settled close for the session is above zero, it is not marked off session, and either the exchange printed it or two sources agree',
  writtenBy: 'tools/settle-basis.mjs',
  count,
  rewriteMoves,
  tiers: { exchange: tierA.length, scanner: tierB.length },
  unsettled,
  unsettledReasons: frozenHeld,
  sources,
  closes,
  // Both numbers on every settled name where the exchange answered: ours from the close map, the exchange's from its own
  // snapshot, with the session and the read time. Nothing is replaced silently.
  bothNumbers
}
const body = JSON.stringify(out, null, 1) + '\n'
const unchanged = !!prev && prevSession === session && JSON.stringify(prev.closes || {}) === JSON.stringify(closes) && JSON.stringify(prev.sources || {}) === JSON.stringify(sources)
fs.writeFileSync(OUT, body)
// The per-session copy. The latest file is overwritten with this session's closes by the first build of the day, so a later
// run of the same day has no previous session left to read from it; the archive is what keeps today's closes available
// tomorrow. Main, 2026-12-10 17:41.
fs.writeFileSync(new URL('./settled-basis.' + session + '.json', import.meta.url), body)
// A trimmed row-level snapshot of the session, kept so a row-level check can be proved against real past sessions instead of
// a promise: market.json is not committed, so until now there was nothing to test the basis checks against. One file per
// session, only the fields those checks read. Main, 2026-12-21 09:20.
try {
 const M = rd(new URL('market.json', DATA), null)
 if (M && Array.isArray(M.rows) && M.rows.length) {
  const keep = ['t', 'p', 'lastClose', 'pcOfficial', 'closeOfficial', 'sessionPrintSrc', 'lastDate', 'v', 'official', 'board', 'cls', 'src']
  const rows = M.rows.map((r) => { const o = {}; for (const k of keep) if (r[k] !== undefined) o[k] = r[k]; return o })
  const dir = new URL('sessions/', DATA)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(new URL(session + '.rows.json', dir), JSON.stringify({ session, at: new Date().toISOString(), count: rows.length, rows }) + '\n')
  console.log('settle-basis: row snapshot for ' + session + ' written, ' + rows.length + ' rows')
 }
} catch (e) { console.log('settle-basis: row snapshot skipped: ' + String(e.message || e)) }
console.log('settle-basis: session ' + session + ', ' + count + ' settled names, ' + tierA.length + ' exchange-confirmed, ' + tierB.length + ' scanner-only (provisional)' + (prevSession ? ', previous file was ' + prevSession : '') + (unchanged ? ', identical to the file already there' : ''))
if (skipped.length) console.log('settle-basis: held, two sources do not agree: ' + skipped.length + ' ' + skipped.slice(0, 20).join(' | '))
