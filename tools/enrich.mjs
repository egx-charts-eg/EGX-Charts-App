// Runs after fetch-history. (1) market.json rows get lastClose / lastDate from the stock's own daily file, so a stock that did not trade today still shows its last real close and date.
// (2) public/data/profile/<ID>.json from Wikidata (rows tied to the Egyptian Exchange by the exchange-ticker qualifier) plus the Wikipedia summary. Only verified fields, each file carries source and asOf.
import fs from 'fs';
const D = new URL('../public/data/', import.meta.url);
const mk = JSON.parse(fs.readFileSync(new URL('market.json', D)));
const day = t => new Date(t * 1000 + 2 * 3600e3).toISOString().slice(0, 10);
let withLast = 0, fromRow = 0;
for (const r of mk.rows) {
  let bars = null; try { bars = JSON.parse(fs.readFileSync(new URL('h/' + r.t + '.json', D))); } catch { }
  let b = null;
  if (bars?.length) { for (let i = bars.length - 1; i >= 0; i--) if (bars[i][5] > 0 && bars[i][4] > 0) { b = bars[i]; break; } if (!b) b = bars[bars.length - 1]; }
  if (b) { r.lastClose = +b[4]; r.lastDate = day(b[0]); withLast++; }
  else if (r.p > 0) { r.lastClose = r.p; r.lastDate = r.asOf && r.nt !== 1 ? new Date(r.asOf + 2 * 3600e3).toISOString().slice(0, 10) : null; fromRow++; }
}
fs.writeFileSync(new URL('market.json', D), JSON.stringify(mk));
console.log('lastClose from daily file', withLast, 'from row price', fromRow, 'of', mk.rows.length);
// profiles
const UA = 'TradinGoEGXCharts/1.0 (EGX charts app)';
try {
  const q = `SELECT ?item ?itemLabel ?tick ?hqLabel ?art WHERE { ?item p:P414 ?st . ?st ps:P414 wd:Q2509254 . OPTIONAL{?st pq:P249 ?tick} OPTIONAL{?item wdt:P159 ?hq} OPTIONAL{?art schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>} SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }`;
  const j = await (await fetch('https://query.wikidata.org/sparql?query=' + encodeURIComponent(q), { headers: { accept: 'application/sparql-results+json', 'user-agent': UA }, signal: AbortSignal.timeout(40000) })).json();
  fs.mkdirSync(new URL('profile/', D), { recursive: true });
  const ids = new Set(mk.rows.map(r => r.t)); const seen = {}; let n = 0;
  for (const b of j.results.bindings) {
    const t = (b.tick?.value || '').replace(/\.CA$/, ''); if (!ids.has(t) || seen[t]) continue; seen[t] = 1;
    const o = { description: null, listing: null, shares: null, address: b.hqLabel?.value || null, source: 'Wikidata + Wikipedia', asOf: new Date().toISOString().slice(0, 10) };
    if (b.art?.value) { try { const s = await (await fetch('https://en.wikipedia.org/api/rest_v1/page/summary/' + b.art.value.split('/wiki/')[1], { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(20000) })).json(); if (s.extract) o.description = s.extract; } catch { } }
    if (!o.description && !o.address) continue;
    fs.writeFileSync(new URL('profile/' + t + '.json', D), JSON.stringify(o)); n++;
  }
  console.log('profiles', n);
} catch (e) { console.log('profile step failed', e.message); }
