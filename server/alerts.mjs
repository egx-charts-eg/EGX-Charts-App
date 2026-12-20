// Crossing-time alert detection for the EGX app, run by the worker's cron.
//
// The rule this file implements (main, 2026-12-18 11:06): an alert leaves at the moment a price crosses a level, not on
// the next published snapshot. A level is either the top of a pick's entry zone ("above a zone") or its stop ("below a
// stop"). Everything here is pure so it can be tested without Cloudflare: the worker passes in the levels, the prices,
// the previous prices and the quieting table, and gets back the events to emit plus the state to store.
//
// Two rules keep it from being noise:
//  - a crossing needs a previous price from the same session. A name already above its zone on the first read of the day
//    is a position, not a crossing, and it never emits. That is the 2026-12-08 failure in reverse: that day ten events
//    went out off a pre-open build because a first read was treated as a crossing.
//  - the same ticker, level and direction cannot emit twice in one session (the dedupe key carries the session date),
//    and a re-cross inside thirty minutes is dropped as well (the quieting table), so a name oscillating around a level
//    cannot send five messages.

export const SESSION_TZ = 'Africa/Cairo'

// Cairo wall clock. Winter is UTC+2 and summer UTC+3, so the offset comes from Intl rather than a constant.
export function cairoParts(d = new Date()) {
  const p = new Intl.DateTimeFormat('en-GB', {
    timeZone: SESSION_TZ, weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(d)
  const g = (k) => p.find((x) => x.type === k).value
  const hour = g('hour') === '24' ? '00' : g('hour')
  return { wd: g('weekday'), date: `${g('year')}-${g('month')}-${g('day')}`, hm: `${hour}:${g('minute')}`, min: +hour * 60 + +g('minute') }
}

// The session window the cron may act in: Sunday to Thursday, 09:55 to 14:35 Cairo. The five minutes either side of the
// exchange's own 10:00 to 14:30 cover a late opening print and the closing one without ever acting on a pre-open build.
export function inSession(d = new Date()) {
  const c = cairoParts(d)
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu'].includes(c.wd)
  return { open: day && c.min >= 9 * 60 + 55 && c.min <= 14 * 60 + 35, session: c.date, hm: c.hm, wd: c.wd }
}

// The level table is the picks file the build already publishes: one entry per active pick with its zone top and its
// stop. A pick without both numbers is skipped rather than guessed at.
// The date the level table itself was written, which is the date the picks were scanned. A table older than the session it
// is used in is not a table: it is a guess wearing today's timestamp.
export function picksSession(picksJson) {
  const picks = (picksJson && (picksJson.picks || picksJson.rows)) || []
  const dates = picks.map((p) => String((p && (p.date || p.added || '')) || '').slice(0, 10)).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
  if (!dates.length) return (picksJson && picksJson.session) || null
  return dates.sort().pop()
}

export function levelsFromPicks(picksJson) {
  const picks = Array.isArray(picksJson?.picks) ? picksJson.picks : []
  const out = []
  for (const p of picks) {
    if (!p || !p.id) continue
    if (!['new', 'wait', 'open'].includes(String(p.st))) continue
    const zhi = Number(p.zhi), zlo = Number(p.zlo), stop = Number(p.stop)
    const row = { t: String(p.id), zhi: zhi > 0 ? zhi : 0, zlo: zlo > 0 ? zlo : 0, stop: stop > 0 ? stop : 0, tier: p.tier ?? null, st: String(p.st), nameAr: String(p.nameAr || '') }
    if (!row.zhi && !row.stop) continue
    out.push(row)
  }
  return out
}

// One event per level crossed, and nothing for a name whose previous price is missing or from another session.
// prices: { TICKER: price }. prev: { TICKER: { p, session } }. quiet: { 'T:level:dir': ms }. now: ms.
export function detect({ levels, prices, prev, quiet, session, now }) {
  const events = []
  const nextPrev = { ...prev }
  const nextQuiet = { ...quiet }
  for (const lv of levels) {
    const p = Number(prices?.[lv.t])
    if (!(p > 0)) continue
    const before = prev?.[lv.t]
    const usable = before && Number(before.p) > 0 && String(before.session) === String(session)
    if (!usable) continue                       // first read of the session: a position, not a crossing
    const from = Number(before.p)
    const checks = []
    if (lv.zhi > 0) checks.push({ level: lv.zhi, dir: 'above', crossed: from < lv.zhi && p >= lv.zhi, label: 'above the entry zone' })
    if (lv.stop > 0) checks.push({ level: lv.stop, dir: 'below', crossed: from > lv.stop && p <= lv.stop, label: 'below the stop' })
    for (const c of checks) {
      if (!c.crossed) continue
      const qk = `${lv.t}:${c.level}:${c.dir}`
      const qAt = Number(quiet?.[qk] || 0)
      if (qAt && now - qAt < 30 * 60 * 1000) continue      // quieting: same crossing inside thirty minutes
      events.push({
        t: lv.t, price: p, from, level: c.level, dir: c.dir, label: c.label,
        tier: lv.tier, zone: lv.zlo > 0 ? `${lv.zlo}-${lv.zhi}` : '', session, at: new Date(now).toISOString(),
        key: `${lv.t}|${c.level}|${c.dir}|${session}`,
      })
      nextQuiet[qk] = now
    }
  }
  for (const lv of levels) { const p = Number(prices?.[lv.t]); if (p > 0) nextPrev[lv.t] = { p, session } }
  return { events, nextPrev, nextQuiet }
}

// The plain-text body of one alert. Ticker, Arabic name, price, the level crossed, the direction, the Cairo time and the
// session date, which is what main asked for, and nothing else: no advice, no target, no volume.
export function alertBody(ev, nameAr) {
  const c = cairoParts(new Date(ev.at))
  return [
    `${ev.t}${nameAr ? ' - ' + nameAr : ''}`,
    `Price: ${ev.price}`,
    `Level crossed: ${ev.level} (${ev.label})`,
    `From: ${ev.from}`,
    `Cairo time: ${c.hm}`,
    `Session: ${ev.session}`,
  ].join('\n')
}

export function alertSubject(ev) {
  return `EGX ALERT ${ev.t}`
}
