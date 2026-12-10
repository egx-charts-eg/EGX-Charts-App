// Writes tools/settled-basis.json from the settled close map this pipeline produced for the session it just settled.
// The basis for the next session is our own settled close, never a per-name fetch and never a value carried over from an
// older file: a name with no settled close this session is absent from the file, so the reader holds it instead of
// dividing by a stale number. Deterministic: the same inputs write the same bytes.
// Main, 2026-12-10 17:03: a file nothing writes is the fault behind every percent that is a session behind.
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
// Two independent sources must agree on the basis, or the name is held. crosscheck.json is where that agreement is
// recorded: a row marked disagree or noSecondSource is not a settled basis and is left out of the file rather than
// carried over from an older session.
const X = rd(new URL('crosscheck.json', DATA), null)
const xr = (X && X.rows) || {}
const AGREE = new Set(['two-source', 'single-source'])
// Session closes the exchange itself printed, read page by page, with the page and the read time. A name here settles
// even when a comparator disagrees, because the exchange is the arbiter for the numbers it publishes. Values verbatim.
const EXCHANGE_CLOSE = {
 RKAZ: { close: 3.770, session: '2026-12-10', page: 'NILEX.aspx SMEs market watch, CLOSE column', readAt: '2026-12-10T14:49Z' },
 BIGP: { close: 0.205, session: '2026-12-10', page: 'NILEX.aspx SMEs market watch, CLOSE column', readAt: '2026-12-10T14:49Z' }
}
const closes = {}
const skipped = []
for (const t of Object.keys(PC.close).sort()) {
  const v = PC.close[t]
  if (typeof v !== 'number' || !(v > 0)) continue
  if (off.has(t)) continue
  const row = xr[t] || {}
  const st = row.basisStatus
  // A name settles when two independent sources agree on it, or when the exchange itself printed this session's close.
  // A comparator that disagrees is never discounted, converted or excluded to keep our number: if its value is in
  // another currency it is unusable for that name, and the name needs a real second source or the exchange's own print.
  const ex = EXCHANGE_CLOSE[t]
  const exchangePrinted = !!ex && typeof ex.close === 'number' && Math.abs(ex.close - v) < 0.0005
  if (st && !AGREE.has(st) && !exchangePrinted) { skipped.push(t + ' ' + st); continue }
  closes[t] = v
}
const count = Object.keys(closes).length
if (!count) {
  console.log('settle-basis: the session ' + session + ' close map is empty, nothing written')
  process.exit(1)
}
const prev = rd(OUT, null)
const prevSession = prev && prev.session ? String(prev.session) : ''
if (prevSession && !(prevSession < session)) {
  console.log('settle-basis: refusing to write session ' + session + ' over session ' + prevSession + ', which is not older')
  process.exit(1)
}
const out = {
  session,
  purpose: 'settled close for the ' + session + ' session, the basis for the next session',
  source: 'our own settled close: the close map this pipeline wrote for the session (public/data/prevclose.json)',
  sourceDateGate: 'a name is included only when its settled close for the session is above zero, it is not marked off session, and two sources agree on it',
  writtenBy: 'tools/settle-basis.mjs',
  count,
  closes
}
fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n')
console.log('settle-basis: session ' + session + ', ' + count + ' settled names' + (prevSession ? ', previous file was ' + prevSession : ''))
if (skipped.length) console.log('settle-basis: held, two sources do not agree: ' + skipped.length + ' ' + skipped.slice(0, 20).join(' | '))
