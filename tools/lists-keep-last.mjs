// THE GATE REPORTS, IT DOES NOT STOP THE PAGE. The board site has been unreachable since the 2026-12-29 open, so the gate
// refused every build and the served file sat at 07:56 all session: the user reads a page frozen on a stale price, which is
// worse than any list being wrong. From here a refused gate keeps the last lists that passed, records the refusal, and lets
// the build publish the prices and the data it did compute. Main, 2026-12-29 10:16.
//
// What it keeps: the two lists and the records that describe them. What it keeps from this build: every price, every
// percent, the basis, the held reasons and the breadth, because those are the numbers that move during a session.
import fs from 'fs'
const DATA = new URL('../public/data/', import.meta.url)
const PUBLISHED = 'https://egx-charts-eg.github.io/EGX-Charts-App/data/prevclose.json'
const KEEP = ['gainers', 'losers', 'gainersDetail', 'losersDetail', 'held', 'notRanked', 'floor', 'floorApplied', 'floorRanked', 'eligible']
const cur = JSON.parse(fs.readFileSync(new URL('prevclose.json', DATA), 'utf8'))
let prev = null
try {
  prev = await (await fetch(PUBLISHED + '?cb=' + Date.now(), { signal: AbortSignal.timeout(15000) })).json()
} catch (e) { console.log('lists-keep-last: the published file could not be read (' + String(e.message || e) + ')') }
if (!prev || !Array.isArray(prev.gainers) || !prev.gainers.length || !Array.isArray(prev.losers) || !prev.losers.length) {
  console.log('lists-keep-last: no published lists to keep, the build keeps its own')
  process.exit(0)
}
const at = prev.listsAt || prev.at || prev.generatedAt || null
for (const k of KEEP) if (prev[k] !== undefined) cur[k] = prev[k]
cur.listsAt = at
cur.listsFrom = 'the last published lists that passed the gate'
cur.gateRefused = { at: new Date().toISOString(), reason: 'the gate refused this build; the detail is in data/movers-gate.json' }
fs.writeFileSync(new URL('prevclose.json', DATA), JSON.stringify(cur))
console.log('lists-keep-last: the lists kept from the last published build of ' + at + ' | ' + cur.gainers.slice(0, 3).join(' | '))
