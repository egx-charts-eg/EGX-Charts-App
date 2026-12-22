// Daily (about 2 years) and 15-minute bars per stock from TradingView's free public chart feed (15 min delayed, split-adjusted, not dividend-adjusted).
// Daily  -> public/data/h/<ticker>.json  [t,o,h,l,c,v]
// 15m    -> public/data/i/<ticker>.json  [t,o,h,l,c,v] (UTC seconds)
// The last daily bar is today's partial candle, rebuilt from today's 15m bars so the two timeframes end on the same price.
import fs from 'fs';
const root = process.env.OUT_DIR ? new URL('file://' + process.env.OUT_DIR) : new URL('../public/data/', import.meta.url);
const dH = new URL('h/', root), dI = new URL('i/', root); fs.mkdirSync(dH, { recursive: true }); fs.mkdirSync(dI, { recursive: true });
const U = JSON.parse(fs.readFileSync(new URL('./universe.json', import.meta.url)));
let ids = [];
try { ids = JSON.parse(fs.readFileSync(new URL('market.json', root))).rows.map(r => r.t); } catch { }
ids = [...new Set([...ids, ...U.filter(u => u.daily).map(u => u.id)])].filter(t => t && !t.startsWith('EGX'));
if (process.env.LIMIT) ids = ids.slice(0, +process.env.LIMIT);

function hist(sym, tf, cnt) {
  return new Promise(res => {
    const ws = new WebSocket('wss://data.tradingview.com/socket.io/websocket', { headers: { Origin: 'https://www.tradingview.com' } });
    const send = (m, p) => { const s = JSON.stringify({ m, p }); ws.send(`~m~${s.length}~m~${s}`); };
    let bars = [], done = false;
    const fin = r => { if (done) return; done = true; clearTimeout(tm); try { ws.close(); } catch { } res(r); };
    const tm = setTimeout(() => fin(bars.length ? bars : null), 8000);
    ws.onerror = () => fin(null);
    ws.onopen = () => { send('set_auth_token', ['unauthorized_user_token']); send('chart_create_session', ['cs', '']);
      send('resolve_symbol', ['cs', 's1', '=' + JSON.stringify({ symbol: sym, adjustment: 'splits' })]); send('create_series', ['cs', 's', 's', 's1', tf, cnt]); };
    ws.onmessage = e => { const d = String(e.data); if (/^~m~\d+~m~~h~/.test(d)) { ws.send(d); return; }
      for (const x of d.split(/~m~\d+~m~/)) { if (!x.startsWith('{')) continue; let o; try { o = JSON.parse(x); } catch { continue; }
        if (o.m === 'timescale_update') { const s = o.p[1].s?.s; if (s) bars = s.map(b => b.v); }
        if (o.m === 'series_completed') fin(bars); if (o.m === 'symbol_error' || o.m === 'series_error') fin(null); } };
  });
}
const clean = b => b.filter(r => r[4] != null && r[1] != null).map(r => { const o = r[1], c = r[4];
  return [Math.round(r[0]), +o.toFixed(3), +Math.max(r[2], o, c).toFixed(3), +Math.min(r[3], o, c).toFixed(3), +c.toFixed(3), Math.round(r[5] || 0)]; });
async function yahoo(id) {
  // No request may outlive eight seconds: without a signal a stalled connection parks one of the four workers and the
  // step then runs until the job timeout instead of finishing. A timeout lands in the same catch as any other failure,
  // so the retry pass picks the name up. Two runs hung in this step on 2026-12-22 and blocked every publish behind them.
  try { const j = await (await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${id}.CA?range=2y&interval=1d`, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(8000) })).json();
    const x = j.chart.result[0], q = x.indicators.quote[0], out = [];
    x.timestamp.forEach((t, i) => { if (q.close[i] == null || !(q.volume[i] > 0)) return; out.push([t, q.open[i] ?? q.close[i], q.high[i], q.low[i], q.close[i], q.volume[i]]); });
    return out; } catch { return null; }
}
const stats = { d: 0, i: 0, yahoo: 0, noD: [], noI: [] };
let k = 0;
await Promise.all(Array.from({ length: Number(process.env.CONC || 4) }, async () => { while (k < ids.length) { const id = ids[k++];
  let d = await hist('EGX:' + id, '1D', 600); if (!d || !d.length) { d = await hist('EGX:' + id, '1D', 600); }
  if (!d || !d.length) { d = await yahoo(id); if (d && d.length) stats.yahoo++; }
  let i = await hist('EGX:' + id, '15', 1200);
  // The daily and 15-minute series are separate feed sessions, so their snapshots can be minutes apart and the daily
  // bar's close was ending on an older print than the last 15-minute bar (FIRE closed 4.18 on the daily while its last
  // 15-minute bars printed 4.10, NCCW 5.69 against 5.66). Today's daily bar is rebuilt from today's 15-minute bars, the
  // same feed and the later snapshot, so the chart's last daily candle and its last intraday candle end on one price.
  if (d && d.length && i && i.length) {
    const day = (s) => new Date(s * 1000).toISOString().slice(0, 10);
    const lastDay = day(d[d.length - 1][0]);
    const today = i.filter(b => day(b[0]) === lastDay);
    if (today.length) {
      const o = today[0][1], c = today[today.length - 1][4];
      const hi = Math.max(...today.map(b => b[2])), lo = Math.min(...today.map(b => b[3]));
      const v = Math.max(d[d.length - 1][5] || 0, today.reduce((a, b) => a + (b[5] || 0), 0));
      d[d.length - 1] = [d[d.length - 1][0], o, hi, lo, c, v];
      stats.reconciled = (stats.reconciled || 0) + 1;
    }
  }
  if (d && d.length) { fs.writeFileSync(new URL(id + '.json', dH), JSON.stringify(clean(d))); stats.d++; } else stats.noD.push(id);
  if (i && i.length) { fs.writeFileSync(new URL(id + '.json', dI), JSON.stringify(clean(i))); stats.i++; } else stats.noI.push(id);
} }));
// A name that fails twice inside the concurrent pass is usually a dropped websocket, not a symbol the feed does not
// serve: on 2026-12-20 seventeen names the exchange lists had no series file, the gate refused the publish all morning,
// and every one of the seven I retried by hand came back with both a daily and a 15-minute series. The retry runs alone,
// after the pool has finished, so it is not competing for the same feed session. Main, 2026-12-20 12:50.
for (const id of [...stats.noD]) {
  let d = null
  for (let a = 0; a < 3 && (!d || !d.length); a++) { if (a) await new Promise((r) => setTimeout(r, 1500)); d = await hist('EGX:' + id, '1D', 600) }
  if (d && d.length) { fs.writeFileSync(new URL(id + '.json', dH), JSON.stringify(clean(d))); stats.d++; stats.noD = stats.noD.filter((x) => x !== id); stats.retried = (stats.retried || 0) + 1 }
}
for (const id of [...stats.noI]) {
  let i = null
  for (let a = 0; a < 3 && (!i || !i.length); a++) { if (a) await new Promise((r) => setTimeout(r, 1500)); i = await hist('EGX:' + id, '15', 1200) }
  if (i && i.length) { fs.writeFileSync(new URL(id + '.json', dI), JSON.stringify(clean(i))); stats.i++; stats.noI = stats.noI.filter((x) => x !== id) }
}
if (stats.retried) console.log('history retry recovered', stats.retried, 'names the concurrent pass dropped')
console.log('daily ok', stats.d, '(rebuilt from 15m', (stats.reconciled || 0) + ')', '(yahoo fallback', stats.yahoo + ')', 'no daily', stats.noD.length, stats.noD.join(), '| 15m ok', stats.i, 'no 15m', stats.noI.length, stats.noI.join());
if (stats.d < ids.length * 0.5) { console.error('too many history failures, keeping last good deploy'); process.exit(1); }
