// The last daily bar is written by a 15-minute-delayed chart feed, so right after the close it is still missing the
// closing trades: 163 of 232 traded stocks had a last bar with less volume than the session actually traded, and some
// closes were stale. This step finalises the session bar before anything is priced from it.
// A bar is treated as final only when two consecutive reads of the feed agree on its close AND its volume. Nothing is
// published on a single read.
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
const traded = new Set(P && P.session === session ? (P.traded || []) : [])
const ids = M.rows.map(r => r.t).filter(t => traded.size ? traded.has(t) : true)
const GAP = Number(process.env.SETTLE_GAP || 45) * 1000, CONC = Number(process.env.SETTLE_CONC || 8)

function hist(sym) {
  return new Promise(res => {
    const ws = new WebSocket('wss://data.tradingview.com/socket.io/websocket', { headers: { Origin: 'https://www.tradingview.com' } })
    const send = (m, p) => { const s = JSON.stringify({ m, p }); ws.send(`~m~${s.length}~m~${s}`) }
    let bars = [], done = false
    const fin = r => { if (done) return; done = true; clearTimeout(tm); try { ws.close() } catch { } res(r) }
    const tm = setTimeout(() => fin(bars.length ? bars : null), 9000)
    ws.onerror = () => fin(null)
    ws.onopen = () => { send('set_auth_token', ['unauthorized_user_token']); send('chart_create_session', ['cs', ''])
      send('resolve_symbol', ['cs', 's1', '=' + JSON.stringify({ symbol: sym, adjustment: 'splits' })]); send('create_series', ['cs', 's', 's', 's1', '1D', 20]) }
    ws.onmessage = e => { const d = String(e.data); if (/^~m~\d+~m~~h~/.test(d)) { ws.send(d); return }
      for (const x of d.split(/~m~\d+~m~/)) { if (!x.startsWith('{')) continue; let o; try { o = JSON.parse(x) } catch { continue }
        if (o.m === 'timescale_update') { const s = o.p[1].s?.s; if (s) bars = s.map(b => b.v) }
        if (o.m === 'series_completed') fin(bars); if (o.m === 'symbol_error' || o.m === 'series_error') fin(null) } }
  })
}
// one read per ticker: the session bar as the feed sees it right now
async function readAll(list) {
  const out = {}, q = [...list]
  await Promise.all(Array.from({ length: CONC }, async () => {
    while (q.length) {
      const t = q.shift()
      try {
        const b = await hist('EGX:' + t)
        if (!b || !b.length) { out[t] = null; continue }
        const x = b.find(r => day(Math.round(r[0])) === session)
        out[t] = x ? { t: Math.round(x[0]), o: +(+x[1]).toFixed(3), h: +(+x[2]).toFixed(3), l: +(+x[3]).toFixed(3), c: +(+x[4]).toFixed(3), v: Math.round(x[5] || 0) } : null
      } catch { out[t] = null }
    }
  }))
  return out
}
const same = (a, b) => !!a && !!b && a.c === b.c && a.v === b.v

const A = await readAll(ids)
await new Promise(z => setTimeout(z, GAP))
const B = await readAll(ids)
const settled = {}, pending = []
for (const t of ids) { if (same(A[t], B[t]) && B[t]) { settled[t] = { bar: B[t], reads: [A[t], B[t]] } } else { pending.push(t) } }
let C = {}
if (pending.length) { await new Promise(z => setTimeout(z, GAP)); C = await readAll(pending) }
const unsettled = []
for (const t of pending) { if (same(B[t], C[t]) && C[t]) { settled[t] = { bar: C[t], reads: [B[t], C[t]] } } else { unsettled.push(t) } }

// Write the final session bar back into the stock's own daily file, so the chart's candle and the published price are
// the same number. Nothing is invented: the bar written is the one the feed returned twice.
let rewritten = 0, unchanged = 0, appended = 0
for (const [t, s] of Object.entries(settled)) {
  const f = new URL('h/' + t + '.json', D)
  const bars = rd(f, null)
  if (!Array.isArray(bars) || !bars.length) { unsettled.push(t); delete settled[t]; continue }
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
  gapSeconds: GAP / 1000,
  unsettledTickers: unsettled,
  reads: Object.fromEntries(Object.entries(settled).map(([t, s]) => [t, { close: s.bar.c, volume: s.bar.v, first: { close: s.reads[0].c, volume: s.reads[0].v }, second: { close: s.reads[1].c, volume: s.reads[1].v } }]))
}
fs.writeFileSync(new URL('settle.json', D), JSON.stringify(out))
console.log('settle:', out.settled, 'of', out.checked, 'session bars confirmed on two identical reads,', rewritten, 'rewritten,', appended, 'appended,', unchanged, 'already final,', unsettled.length, 'unsettled')
if (unsettled.length) console.log('unsettled:', unsettled.join(' '))
