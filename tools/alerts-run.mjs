// Crossing alerts, run by a scheduled workflow (or by hand). Reads the level table the build publishes, takes the latest
// prices, and appends any crossing to a small state file the runner polls.
//
// Why a file and not an email: nothing in the build pipeline can send mail. The email hop lives on the agent side, so this
// script ends at the file and the sender reads it. Main, 2026-12-18 11:07.
//
// What is committed, and what that costs: the state file carries the last price seen per level ticker and the quieting
// table, so the next run can tell a crossing from a position. It is written when an event fires, or at most every
// fifteen minutes as a heartbeat. Between heartbeats the comparison is against a price up to fifteen minutes old, which
// still catches a crossing that holds but can miss a spike that returns inside the window. That is the honest cost of not
// writing a commit every five minutes.
//
// Usage: node tools/alerts-run.mjs [--dry-run] [--force]
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { inSession, levelsFromPicks, detect, alertBody, alertSubject, cairoParts } from '../server/alerts.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const OUT = path.join(HERE, '..', 'public', 'data', 'alerts-state.json')
const B = 'https://egx-charts-eg.github.io/EGX-Charts-App/data/'
const WORKER = 'https://egx-market-api.g9mqqm.workers.dev/api/market'
const HEARTBEAT_MIN = 15
const args = process.argv.slice(2)
const dry = args.includes('--dry-run') || process.env.ALERTS_DRY_RUN === '1'
const force = args.includes('--force')          // for tests outside the session window

const now = Date.now()
const sess = inSession(new Date(now))
if (!sess.open && !force) {
  console.log(JSON.stringify({ ok: true, skipped: 'outside the session window', cairo: sess }))
  process.exit(0)
}

const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')) } catch { return d } }
const get = async (u) => { const r = await fetch(u + (u.includes('?') ? '&' : '?') + 'cb=' + now, { cache: 'no-store' }); if (!r.ok) throw new Error(u + ' HTTP ' + r.status); return r.json() }

let picks, market, source
try { picks = await get(B + 'picks.json') } catch (e) { console.log(JSON.stringify({ ok: false, why: 'picks unreadable: ' + e.message })); process.exit(2) }
// Prices: the live worker first, because it is minutes fresher than the published snapshot; the snapshot is the fallback.
try { market = await get(WORKER); source = 'worker' } catch { market = await get(B + 'market.json'); source = 'snapshot' }

const levels = levelsFromPicks(picks)
const prices = {}
for (const r of market.rows || []) if (r && r.t && Number(r.p) > 0) prices[r.t] = Number(r.p)
const covered = levels.filter((l) => prices[l.t] > 0).length

const state = readJson(OUT, { session: '', last: {}, quiet: {}, events: [], writtenAt: 0 })
if (state.session !== sess.session) { state.session = sess.session; state.last = {}; state.quiet = {} }

const r = detect({ levels, prices, prev: state.last, quiet: state.quiet, session: sess.session, now })
const stamp = cairoParts(new Date(now))
const fresh = r.events.map((e) => ({
  ...e,
  subject: alertSubject(e),
  body: alertBody(e, (picks.picks || []).find((p) => p.id === e.t)?.nameAr || ''),
  cairo: `${stamp.date} ${stamp.hm}`,
  dry: dry,
}))
state.last = r.nextPrev
state.quiet = r.nextQuiet
if (fresh.length) state.events = [...(state.events || []), ...fresh].slice(-200)

const heartbeat = !state.writtenAt || now - state.writtenAt > HEARTBEAT_MIN * 60 * 1000
const write = !dry && (fresh.length > 0 || heartbeat)
if (write) { state.writtenAt = now; fs.writeFileSync(OUT, JSON.stringify(state, null, 1) + '\n') }

console.log(JSON.stringify({
  ok: true, dry, cairo: `${stamp.date} ${stamp.hm}`, session: sess.session, priceSource: source,
  levels: levels.length, covered, uncovered: levels.filter((l) => !(prices[l.t] > 0)).map((l) => l.t),
  events: fresh, wrote: write, heartbeat,
}, null, 1))
