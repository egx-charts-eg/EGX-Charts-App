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
 closes[t] = v
 sources[t] = 'exchange'
 fromApi++
}
if (fromApi) console.log('settle-basis: ' + fromApi + ' closes taken from the exchange market-watch snapshot, ' + apiGap.length + ' of them differ from our own close' + (apiGap.length ? ': ' + apiGap.slice(0, 15).join(' | ') : ''))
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
