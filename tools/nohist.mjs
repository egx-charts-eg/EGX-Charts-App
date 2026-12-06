// Instruments that exist in market.json but have no price history anywhere (no daily file, no 15m file) and no trades.
// Registry: tools/nohistory.json (ticker, ISIN, kind), confirmed against the TradingView scanner (volume 0, no bars on any timeframe) and Yahoo (404 or a flat placeholder series).
// Output: public/data/nohist.json. A registered ticker is "active" only while it truly has no bars and no volume; the moment it gets bars or trades it drops out and the audit says so.
import fs from 'fs';
const D = new URL('../public/data/', import.meta.url);
const reg = JSON.parse(fs.readFileSync(new URL('./nohistory.json', import.meta.url)));
const mk = JSON.parse(fs.readFileSync(new URL('market.json', D)));
const info = Object.fromEntries(mk.rows.map(r => [r.t, r]));
const has = p => { try { const b = JSON.parse(fs.readFileSync(new URL(p, D))); return Array.isArray(b) && b.length > 0 } catch { return false } };
// What independent sources said about each registered instrument, so the empty state carries evidence and not only our own registry.
const EXT = (() => { try { return JSON.parse(fs.readFileSync(new URL('./nohist-external.json', import.meta.url))) } catch { return {} } })();
const items = [];
for (const g of reg) {
  const r = info[g.t]; if (!r) continue;
  const hasBars = has('h/' + g.t + '.json') || has('i/' + g.t + '.json');
  const trading = (r.v || 0) > 0 && r.nt !== 1;
  items.push({ t: g.t, isin: g.isin, kind: g.kind, ref: r.p > 0 ? r.p : null, hasBars, trading, active: !hasBars && !trading, ext: EXT[g.t] || null });
}
fs.writeFileSync(new URL('nohist.json', D), JSON.stringify({ asOf: new Date().toISOString(), items }));
console.log('nohist registered', items.length, 'active', items.filter(x => x.active).length, 'stale', items.filter(x => !x.active).map(x => x.t).join(' '));
