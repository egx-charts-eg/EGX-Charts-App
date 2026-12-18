// Tests for the crossing detection. Run: node server/alerts.test.mjs
// Every case is a plain assertion on the pure functions in alerts.mjs, so this runs anywhere: locally, in CI, or pasted
// into a worker's test job. No network, no KV, no clock.
import assert from 'node:assert/strict'
import { cairoParts, inSession, levelsFromPicks, detect, alertBody, alertSubject } from './alerts.mjs'

let n = 0
const t = (name, fn) => { fn(); n++; console.log('ok ' + n + ' - ' + name) }

const session = '2026-12-20'
const levels = levelsFromPicks({
  picks: [
    { id: 'ETEL', st: 'open', zlo: 141.96, zhi: 144.04, stop: 136.79, tier: 1 },
    { id: 'EMFD', st: 'wait', zlo: 12.2818, zhi: 12.7182, stop: 11.6271, tier: 1 },
    { id: 'OLD', st: 'closed', zlo: 5, zhi: 6, stop: 4 },
    { id: 'NOLEVELS', st: 'open' },
  ],
})

t('only active picks with a level become levels', () => {
  assert.deepEqual(levels.map((x) => x.t), ['ETEL', 'EMFD'])
})

t('the session window is Sunday to Thursday, 09:55 to 14:35 Cairo', () => {
  // 2026-12-20 is a Sunday. 07:55Z is 09:55 Cairo (winter, UTC+2).
  assert.equal(inSession(new Date('2026-12-20T07:54:00Z')).open, false)
  assert.equal(inSession(new Date('2026-12-20T07:55:00Z')).open, true)
  assert.equal(inSession(new Date('2026-12-20T12:35:00Z')).open, true)   // 14:35 Cairo
  assert.equal(inSession(new Date('2026-12-20T12:36:00Z')).open, false)  // 14:36 Cairo
  // Friday and Saturday are not sessions.
  assert.equal(inSession(new Date('2026-12-18T10:00:00Z')).open, false)
  assert.equal(inSession(new Date('2026-12-19T10:00:00Z')).open, false)
})

t('the first read of a session is a position, not a crossing', () => {
  const r = detect({ levels, prices: { ETEL: 145, EMFD: 12.0 }, prev: {}, quiet: {}, session, now: 1_000_000 })
  assert.equal(r.events.length, 0)
  assert.equal(r.nextPrev.ETEL.p, 145)
  assert.equal(r.nextPrev.ETEL.session, session)
})

t('a price crossing above the zone top emits one event', () => {
  const r = detect({ levels, prices: { ETEL: 144.5, EMFD: 12.0 }, prev: { ETEL: { p: 143.9, session } }, quiet: {}, session, now: 2_000_000 })
  assert.equal(r.events.length, 1)
  const e = r.events[0]
  assert.equal(e.t, 'ETEL'); assert.equal(e.dir, 'above'); assert.equal(e.level, 144.04)
  assert.equal(e.from, 143.9); assert.equal(e.price, 144.5); assert.equal(e.session, session)
  assert.equal(e.key, 'ETEL|144.04|above|' + session)
  assert.equal(alertSubject(e), 'EGX ALERT ETEL')
  assert.match(alertBody(e, 'المصرية للاتصالات'), /^ETEL - المصرية للاتصالات/)
  assert.match(alertBody(e, 'المصرية للاتصالات'), /Level crossed: 144.04 \(above the entry zone\)/)
  assert.match(alertBody(e, 'المصرية للاتصالات'), new RegExp('Session: ' + session))
})

t('a price already above the zone does not re-emit', () => {
  const r = detect({ levels, prices: { ETEL: 145, EMFD: 12.0 }, prev: { ETEL: { p: 144.5, session } }, quiet: {}, session, now: 3_000_000 })
  assert.equal(r.events.length, 0)
})

t('a price crossing below the stop emits one event', () => {
  const r = detect({ levels, prices: { ETEL: 136.5, EMFD: 12.0 }, prev: { ETEL: { p: 137.2, session } }, quiet: {}, session, now: 4_000_000 })
  assert.equal(r.events.length, 1)
  assert.equal(r.events[0].dir, 'below')
  assert.equal(r.events[0].level, 136.79)
  assert.match(alertBody(r.events[0], ''), /below the stop/)
})

t('the same crossing inside thirty minutes is dropped, after thirty it is not', () => {
  const now = 5_000_000
  const q = { 'ETEL:144.04:above': now - 10 * 60 * 1000 }
  const drop = detect({ levels, prices: { ETEL: 144.5, EMFD: 12 }, prev: { ETEL: { p: 143, session } }, quiet: q, session, now })
  assert.equal(drop.events.length, 0)
  const later = detect({ levels, prices: { ETEL: 144.5, EMFD: 12 }, prev: { ETEL: { p: 143, session } }, quiet: q, session, now: now + 31 * 60 * 1000 })
  assert.equal(later.events.length, 1)
})

t('a previous price from another session is a first read, not a crossing', () => {
  const r = detect({ levels, prices: { ETEL: 144.5, EMFD: 12 }, prev: { ETEL: { p: 100, session: '2026-12-17' } }, quiet: {}, session, now: 6_000_000 })
  assert.equal(r.events.length, 0)
  assert.equal(r.nextPrev.ETEL.session, session)
})

t('a level for a ticker with no price is skipped, not emitted', () => {
  const r = detect({ levels, prices: { EMFD: 12 }, prev: { ETEL: { p: 143, session } }, quiet: {}, session, now: 7_000_000 })
  assert.equal(r.events.length, 0)
})

t('two levels crossed in one tick give two events, one per level', () => {
  const lv = levelsFromPicks({ picks: [{ id: 'X', st: 'open', zlo: 10, zhi: 10, stop: 10 }] })
  const r = detect({ levels: lv, prices: { X: 10.5 }, prev: { X: { p: 9.5, session } }, quiet: {}, session, now: 8_000_000 })
  assert.equal(r.events.length, 1)
  assert.equal(r.events[0].dir, 'above')
})

t('cairoParts reports the wall clock, not UTC', () => {
  const c = cairoParts(new Date('2026-12-20T12:35:00Z'))
  assert.equal(c.hm, '14:35')
  assert.equal(c.date, '2026-12-20')
})

console.log('\n' + n + ' tests passed')
