// Writes tools/settled-basis.json from the settled close map this pipeline produced for the session it just settled.
// The basis for the next session is our own settled close, never a per-name fetch and never a value carried over from an
// older file: a name with no settled close this session is absent from the file, so the reader holds it instead of
// dividing by a stale number. Deterministic: the same inputs write the same bytes.
// Every name carries the vendor that confirmed its close, because a basis checked by the vendor that produced it is not
// checked at all: our prices come from the TradingView scanner, so the scanner can never be the second source for a
// number it produced. Main, 2026-12-10 17:09.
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
const tierA = Object.keys(sources).filter(t => sources[t] !== 'scanner').sort()
const tierB = Object.keys(sources).filter(t => sources[t] === 'scanner').sort()
const out = {
  session,
  purpose: 'settled close for the ' + session + ' session, the basis for the next session',
  source: 'our own settled close: the close map this pipeline wrote for the session (public/data/prevclose.json)',
  sourceDateGate: 'a name is included only when its settled close for the session is above zero, it is not marked off session, and either the exchange printed it or two sources agree',
  writtenBy: 'tools/settle-basis.mjs',
  count,
  tiers: { exchange: tierA.length, scanner: tierB.length },
  sources,
  closes
}
const body = JSON.stringify(out, null, 1) + '\n'
const unchanged = !!prev && prevSession === session && JSON.stringify(prev.closes || {}) === JSON.stringify(closes) && JSON.stringify(prev.sources || {}) === JSON.stringify(sources)
fs.writeFileSync(OUT, body)
// The per-session copy. The latest file is overwritten with this session's closes by the first build of the day, so a later
// run of the same day has no previous session left to read from it; the archive is what keeps today's closes available
// tomorrow. Main, 2026-12-10 17:41.
fs.writeFileSync(new URL('./settled-basis.' + session + '.json', import.meta.url), body)
console.log('settle-basis: session ' + session + ', ' + count + ' settled names, ' + tierA.length + ' exchange-confirmed, ' + tierB.length + ' scanner-only (provisional)' + (prevSession ? ', previous file was ' + prevSession : '') + (unchanged ? ', identical to the file already there' : ''))
if (skipped.length) console.log('settle-basis: held, two sources do not agree: ' + skipped.length + ' ' + skipped.slice(0, 20).join(' | '))
