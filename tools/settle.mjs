// The last daily bar is written by a 15-minute-delayed chart feed, so right after the close it is still missing the
// closing trades: 163 of 232 traded stocks had a last bar with less volume than the session actually traded, and some
// closes were stale. This step finalises the session bar before anything is priced from it.
// A bar counts as final only when two consecutive reads of the feed agree on its close AND its volume. The first read
// is the bar the history step wrote minutes earlier; the second is a fresh read of the same symbol. Where those two
// disagree, a third read is taken and the last two must agree. Nothing is published on a single read.
// The feed closes concurrent websocket connections: at 8 at a time only 6 of 24 connections established and 263 of 299
// tickers never got a first read on 2026-12-06, so reads run 4 at a time with retries.
// Only tickers that actually traded this session are settled; an untraded row is priced from its last real close,
// which is already a past, final session.
// Output: public/data/settle.json (what settled, what did not, and the two reads behind each close).
import fs from 'fs'
const D = process.env.DATA_DIR ? new URL('file://' + process.env.DATA_DIR + '/') : new URL('../public/data/', import.meta.url)
const day = t => new Date(t * 1000 + 72e5).toISOString().slice(0, 10)
const rd = (u, d) => { try { return JSON.parse(fs.readFileSync(u, 'utf8')) } catch { return d } }
const M = rd(new URL('market.json', D), null)
if (!M || !M.rows) { console.log('settle: market.json missing'); process.exit(0) }
const P = rd(new URL('prevclose.json', D), null)
const feedSession = M.updated ? day(Date.parse(M.updated) / 1000) : ''
const session = feedSession || (P && P.session) || ''
// A session is settled only after the exchange has closed. A build that runs while the session is still trading settles
// a partial bar and writes live prices as the session close, and that becomes tomorrow's basis: on 2026-12-15 a midday
// build settled the running session and every percent on the page divided by its own price. Main, 2026-12-15 12:21.
const cairo = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date()).map(p => [p.type, p.value]))
const cairoToday = cairo.year + '-' + cairo.month + '-' + cairo.day
const cairoHM = cairo.hour + ':' + cairo.minute
if (session === cairoToday && cairoHM < '14:35') {
  console.log('settle: ' + session + ' is still trading at ' + cairoHM + ' Cairo, nothing settled; the post-close run settles it')
  process.exit(0)
}
// A subscription right is not a share and never gets a session bar.
const RIGHTS = new Set(['EGS924Q1C012'])
// Traded today: the worker snapshot reports volume; lastDate is written later by enrich, so it is only used when it
// is already there.
const ids = M.rows.filter(r => r.t && !RIGHTS.has(r.t) && r.v > 0 && (!r.lastDate || r.lastDate === session)).map(r => r.t)
const GAP = Number(process.env.SETTLE_GAP || 45) * 1000, CONC = Number(process.env.SETTLE_CONC || 4)
const sleep = ms => new Promise(z => setTimeout(z, ms))

function hist(sym) {
  return new Promise(res => {
    let ws, done = false, bars = []
    const fin = r => { if (done) return; done = true; clearTimeout(tm); try { ws.close() } catch { } res(r) }
    const tm = setTimeout(() => fin(bars.length ? { ok: true, bars } : { ok: false, err: 'timeout' }), 9000)
    try { ws = new WebSocket('wss://data.tradingview.com/socket.io/websocket', { headers: { Origin: 'https://www.tradingview.com' } }) } catch { return fin({ ok: false, err: 'ctor' }) }
    const send = (m, p) => { const s = JSON.stringify({ m, p }); ws.send(`~m~${s.length}~m~${s}`) }
    ws.onerror = () => fin({ ok: false, err: 'conn' })
    ws.onclose = () => { if (!done) fin(bars.length ? { ok: true, bars } : { ok: false, err: 'conn' }) }
    ws.onopen = () => { send('set_auth_token', ['unauthorized_user_token']); send('chart_create_session', ['cs', ''])
      send('resolve_symbol', ['cs', 's1', '=' + JSON.stringify({ symbol: sym, adjustment: 'splits' })]); send('create_series', ['cs', 's', 's', 's1', '1D', 20]) }
    ws.onmessage = e => { const d = String(e.data); if (/^~m~\d+~m~~h~/.test(d)) { ws.send(d); return }
      for (const x of d.split(/~m~\d+~m~/)) { if (!x.startsWith('{')) continue; let o; try { o = JSON.parse(x) } catch { continue }
        if (o.m === 'timescale_update') { const s = o.p[1].s?.s; if (s) bars = s.map(b => b.v) }
        if (o.m === 'series_completed') fin({ ok: true, bars }); if (o.m === 'symbol_error' || o.m === 'series_error') fin({ ok: false, err: 'symbol' }) } }
  })
}
const barOf = x => x ? { t: Math.round(x[0]), o: +(+x[1]).toFixed(3), h: +(+x[2]).toFixed(3), l: +(+x[3]).toFixed(3), c: +(+x[4]).toFixed(3), v: Math.round(x[5] || 0) } : null
async function readOne(t) {
  let last = ''
  for (let i = 0; i < 3; i++) {
    const r = await hist('EGX:' + t)
    if (r.ok) return { bar: barOf((r.bars || []).find(b => day(Math.round(b[0])) === session)) }
    last = r.err
    if (r.err === 'symbol') return { bar: null, err: 'symbol' }
    await sleep(500 + i * 800)
  }
  return { bar: null, err: last || 'conn' }
}
async function readAll(list) {
  const out = {}, q = [...list]
  await Promise.all(Array.from({ length: Math.max(1, Math.min(CONC, q.length)) }, async () => {
    while (q.length) { const t = q.shift(); out[t] = await readOne(t) }
  }))
  return out
}
const same = (a, b) => !!a && !!b && a.c === b.c && a.v === b.v

// first read: the session bar the history step already wrote for this stock
const first = {}
for (const t of ids) {
  const bars = rd(new URL('h/' + t + '.json', D), null)
  const last = Array.isArray(bars) && bars.length ? bars[bars.length - 1] : null
  first[t] = last && day(last[0]) === session ? barOf(last) : null
}
const second = await readAll(ids)
await sleep(GAP)
const pending = ids.filter(t => !same(first[t], second[t].bar))
const third = pending.length ? await readAll(pending) : {}
const settled = {}, unsettled = [], reason = {}
for (const t of ids) {
  if (same(first[t], second[t].bar)) settled[t] = { bar: second[t].bar, a: first[t], b: second[t].bar, from: 'history step bar, then a fresh read' }
  else if (same(second[t].bar, third[t]?.bar)) settled[t] = { bar: third[t].bar, a: second[t].bar, b: third[t].bar, from: 'two fresh reads 45s apart' }
  else {
    unsettled.push(t)
    reason[t] = !second[t]?.bar ? (second[t]?.err || 'no session bar') : (!third[t]?.bar ? (third[t]?.err || 'no session bar') : 'bar still moving between reads')
  }
}

// Write the final session bar back into the stock's own daily file, so the chart's candle and the published price are
// the same number. Nothing is invented: the bar written is the one the feed returned twice.
let rewritten = 0, unchanged = 0, appended = 0
for (const [t, s] of Object.entries(settled)) {
  const f = new URL('h/' + t + '.json', D)
  const bars = rd(f, null)
  if (!Array.isArray(bars) || !bars.length) { unsettled.push(t); reason[t] = 'no daily file'; delete settled[t]; continue }
  const b = s.bar, last = bars[bars.length - 1]
  if (day(last[0]) === session) {
    if (last[4] !== b.c || last[5] !== b.v || last[1] !== b.o || last[2] !== b.h || last[3] !== b.l) {
      bars[bars.length - 1] = [b.t, b.o, b.h, b.l, b.c, b.v]; rewritten++
    } else unchanged++
  } else if (day(last[0]) < session) { bars.push([b.t, b.o, b.h, b.l, b.c, b.v]); appended++ }
  else { unchanged++ }
  fs.writeFileSync(f, JSON.stringify(bars))
}
const out = {
  at: new Date().toISOString(), session,
  checked: ids.length, settled: Object.keys(settled).length, unsettled: unsettled.length,
  rewritten, unchanged, appended,
  gapSeconds: GAP / 1000, concurrency: CONC,
  unsettledTickers: unsettled,
  unsettledReasons: reason,
  reads: Object.fromEntries(Object.entries(settled).map(([t, s]) => [t, { close: s.bar.c, volume: s.bar.v, first: { close: s.a.c, volume: s.a.v, source: s.from }, second: { close: s.b.c, volume: s.b.v } }]))
}
fs.writeFileSync(new URL('settle.json', D), JSON.stringify(out))
console.log('settle:', out.settled, 'of', out.checked, 'traded session bars confirmed on two identical reads,', rewritten, 'rewritten,', appended, 'appended,', unchanged, 'already final,', unsettled.length, 'unsettled')
if (unsettled.length) console.log('unsettled:', unsettled.map(t => t + '(' + (reason[t] || '') + ')').join(' '))
