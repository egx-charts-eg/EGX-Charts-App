// Own screener table. Output: public/data/screen.json {fetchedAt, adj, rows[]} with the same columns the Scanner and Stats tabs read.
// Source: our own daily files (data/h) and market.json. last/d1 come from the latest finished daily bar; m1/y1 are the calendar month/year changes from perf; rsi is Wilder 14.
import fs from 'fs';
const D = new URL('../public/data/', import.meta.url);
const rd = p => { try { return JSON.parse(fs.readFileSync(new URL(p, D))) } catch { return null } };
const M = rd('market.json'); if (!M) { console.log('screen: no market.json'); process.exit(0) }
const sma = (c, n) => c.length < n ? null : c.slice(-n).reduce((a, b) => a + b, 0) / n;
const wrsi = c => { if (c.length < 30) return null; let ag = 0, al = 0; for (let i = 1; i <= 14; i++) { const d = c[i] - c[i - 1]; ag += Math.max(d, 0) / 14; al += Math.max(-d, 0) / 14 } for (let i = 15; i < c.length; i++) { const d = c[i] - c[i - 1]; ag = (ag * 13 + Math.max(d, 0)) / 14; al = (al * 13 + Math.max(-d, 0)) / 14 } return al === 0 ? 100 : 100 - 100 / (1 + ag / al) };
const NHR = new Set((() => { try { return JSON.parse(fs.readFileSync(new URL('./nohistory.json', import.meta.url))).map(x => x.t) } catch { return [] } })());
const rows = [];
for (const r of M.rows) {
  if (NHR.has(r.t)) continue;
  const b = rd('h/' + r.t + '.json'); if (!b || b.length < 30 || r.chartWarn === 'mismatch') continue;
  let li = b.length - 1; while (li > 0 && !(b[li][5] > 0)) li--;
  const bb = b.slice(0, li + 1), c = bb.map(x => x[4]), n = c.length, last = c[n - 1];
  if (!(last > 0) || n < 2) continue;
  const hi = Math.max(...bb.slice(-252).map(x => x[2]));
  const pf = r.perf || {};
  rows.push({ id: r.t, last, d1: last / c[n - 2] - 1, m1: pf.pm != null ? pf.pm / 100 : null, y1: pf.py != null ? pf.py / 100 : null, rsi: wrsi(c), fromHi: last / hi - 1, turn: bb.slice(-30).reduce((s, x) => s + x[5] * x[4], 0) / Math.min(30, n), s50: sma(c, 50), s200: sma(c, 200), sig: 'N', why: 'own', unc: 0, unv: r.chartWarn ? 1 : 0, date: new Date(b[li][0] * 1000 + 2 * 3600e3).toISOString().slice(0, 10) });
}
fs.writeFileSync(new URL('screen.json', D), JSON.stringify({ fetchedAt: new Date().toISOString(), adj: true, source: 'own daily files', rows }));
console.log('screen rows', rows.length, 'unv', rows.filter(r => r.unv).length);
