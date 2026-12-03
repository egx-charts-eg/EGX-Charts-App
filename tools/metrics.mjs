// Writes two files the app reads instead of the relay's raw numbers.
// market.json rows get perf {pw,pm,py} (also data/perf.json): week / month / year performance computed from our own daily files (last real close vs the close on or before the same date 7 days, 1 month, 1 year earlier). null when the history is too short.
// data/metrics.json valuation ratios (pe, pb, eps, roe, dy, de) from the relay overview, kept only when they pass sanity checks; absurd values become null. Carries source and asOf.
import fs from 'fs';
const D = new URL('../public/data/', import.meta.url);
const mk = JSON.parse(fs.readFileSync(new URL('market.json', D)));
const dkey = t => new Date(t * 1000 + 2 * 3600e3).toISOString().slice(0, 10);
const shift = (iso, f) => { const d = new Date(iso + 'T00:00:00Z'); f(d); return d.toISOString().slice(0, 10); };
const perf = {}; let n = 0;
for (const r of mk.rows) {
  let b; try { b = JSON.parse(fs.readFileSync(new URL('h/' + r.t + '.json', D))); } catch { continue; }
  let li = -1; for (let i = b.length - 1; i >= 0; i--) if (b[i][5] > 0 && b[i][4] > 0) { li = i; break; } if (li < 0) continue;
  const last = b[li], ld = dkey(last[0]), first = dkey(b[0][0]);
  const at = target => { if (first > target) return null; let c = null; for (let i = li; i >= 0; i--) if (dkey(b[i][0]) <= target) { c = b[i][4]; break; } return c; };
  const pc = base => base > 0 ? +((last[4] / base - 1) * 100).toFixed(2) : null;
  const o = { pw: pc(at(shift(ld, d => d.setUTCDate(d.getUTCDate() - 7)))), pm: pc(at(shift(ld, d => d.setUTCMonth(d.getUTCMonth() - 1)))), py: pc(at(shift(ld, d => d.setUTCFullYear(d.getUTCFullYear() - 1)))), asOf: ld };
  perf[r.t] = o; n++;
}
// chart warnings: a daily file that disagrees with the live price, or has a one-day move no EGX limit allows (unadjusted split, re-listing, bad bar). Never guessed away; flagged for the UI.
for (const r of mk.rows) {
  delete r.chartWarn; delete r.chartWarnDate
  let b; try { b = JSON.parse(fs.readFileSync(new URL('h/' + r.t + '.json', D))); } catch { continue; }
  if (!b.length) continue
  const cl = b[b.length - 1][4]
  if (r.p > 0 && cl > 0 && Math.abs(cl / r.p - 1) > 0.25) { r.chartWarn = 'mismatch'; continue }
  for (let k = b.length - 1; k >= 1; k--) { const q = b[k - 1][4] ? b[k][4] / b[k - 1][4] : 1; if (q > 1.67 || q < 0.6) { r.chartWarn = 'jump'; r.chartWarnDate = dkey(b[k][0]); break } }
  const q = perf[r.t]
  if (q && r.chartWarn === 'jump') { const d = r.chartWarnDate; const ld = dkey(b[b.length - 1][0]); if (d >= shift(ld, x => x.setUTCDate(x.getUTCDate() - 7))) q.pw = null; if (d >= shift(ld, x => x.setUTCMonth(x.getUTCMonth() - 1))) q.pm = null; if (d >= shift(ld, x => x.setUTCFullYear(x.getUTCFullYear() - 1))) q.py = null }
}
for (const r of mk.rows) { const q = perf[r.t]; r.perf = q ? { pw: q.pw, pm: q.pm, py: q.py } : { pw: null, pm: null, py: null }; }
fs.writeFileSync(new URL('market.json', D), JSON.stringify(mk));
fs.writeFileSync(new URL('perf.json', D), JSON.stringify({ source: 'own daily files (TradingView chart feed, split-adjusted)', updated: new Date().toISOString(), perf }));
console.log('perf', n, 'week', Object.values(perf).filter(p => p.pw != null).length, 'month', Object.values(perf).filter(p => p.pm != null).length, 'year', Object.values(perf).filter(p => p.py != null).length);
// ratios
try {
  const rel = JSON.parse(fs.readFileSync(new URL('relay/overview.json', D))); const m = rel.data?.metrics || {};
  const px = Object.fromEntries(mk.rows.map(r => [r.t, r.p]));
  const lim = { pe: [0.5, 200], pb: [0.05, 50], roe: [-100, 150], dy: [0, 40], de: [0, 30] };
  const nulled = { pe: 0, pb: 0, eps: 0, roe: 0, dy: 0, de: 0, inconsistent: 0 }, out = {}; let kept = 0;
  for (const [t, x] of Object.entries(m)) {
    const o = {};
    for (const k of ['pe', 'pb', 'eps', 'roe', 'dy', 'de']) {
      let v = x[k]; if (v == null) { o[k] = null; continue; } v = +v;
      const bad = !Number.isFinite(v) || (k === 'eps' ? Math.abs(v) > 1000 : v < lim[k][0] || v > lim[k][1]);
      if (bad) { nulled[k]++; o[k] = null; } else o[k] = +v.toFixed(2);
    }
    if (o.pe != null && o.eps != null && px[t] > 0) { const imp = px[t] / o.eps; if (o.eps <= 0 || Math.abs(imp / o.pe - 1) > 0.35) { o.pe = null; o.eps = null; nulled.inconsistent++; } }
    if (Object.values(o).some(v => v != null)) { out[t] = o; kept++; }
  }
  fs.writeFileSync(new URL('metrics.json', D), JSON.stringify({ source: 'relay overview (third-party snapshot) after sanity filter', asOf: rel.fetchedAt, metrics: out }));
  console.log('metrics kept', kept, 'of', Object.keys(m).length, 'nulled', JSON.stringify(nulled));
} catch (e) { console.log('metrics skipped', e.message); }
