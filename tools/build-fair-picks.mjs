// Server-side snapshots so the browser does not call third parties directly.
// data/fair-inputs.json: the same free scanner response the Fair value tab used to request itself (EPS, book value, shares, net income, sector).
// data/picks.json: read-only copy of the frozen picks log (public file of the original site; nothing is written there).
import fs from 'fs';
const D = new URL('../public/data/', import.meta.url);
const COLS = ['name', 'earnings_per_share_basic_ttm', 'earnings_per_share_basic_fy', 'book_value_per_share_fq', 'book_value_per_share_fy', 'fiscal_period_end_fq', 'fiscal_period_end_fy', 'net_income_ttm', 'net_income_fy', 'total_shares_outstanding_fundamental', 'fundamental_currency_code', 'sector'];
try {
  const r = await fetch('https://scanner.tradingview.com/egypt/scan', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ columns: COLS, range: [0, 1000] }) });
  const j = await r.json();
  if (!j || !Array.isArray(j.data) || j.data.length < 100) throw new Error('fair inputs too small')
  fs.writeFileSync(new URL('fair-inputs.json', D), JSON.stringify({ asOf: new Date().toISOString(), columns: COLS, data: j.data }));
  console.log('fair-inputs', j.data.length);
} catch (e) { console.log('fair-inputs failed', e.message) }
try {
  const s = await (await fetch('https://egx-charts-eg.github.io/egx-charts/data/picks.js')).text();
  const j = JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1));
  if (!Array.isArray(j.picks) || !j.picks.length) throw new Error('no picks')
  const last = j.picks.reduce((m, p) => p.date > m ? p.date : m, '');
  fs.writeFileSync(new URL('picks.json', D), JSON.stringify({ fetchedAt: new Date().toISOString(), logCreated: j.created, lastPickDate: last, stale: false, source: 'copy of the frozen picks log (read-only)', picks: j.picks }));
  console.log('picks', j.picks.length, 'last', last);
} catch (e) { console.log('picks failed', e.message) }
