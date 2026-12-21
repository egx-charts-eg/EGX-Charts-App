// Runs after fetch-history. (1) market.json rows get lastClose / lastDate from the stock's own daily file, so a stock that did not trade today still shows its last real close and date.
// (2) public/data/profile/<ID>.json from Wikidata (rows tied to the Egyptian Exchange by the exchange-ticker qualifier) plus the Wikipedia summary. Only verified fields, each file carries source and asOf.
import fs from 'fs';
const D = new URL('../public/data/', import.meta.url);
const mk = JSON.parse(fs.readFileSync(new URL('market.json', D)));
const day = t => new Date(t * 1000 + 2 * 3600e3).toISOString().slice(0, 10);
// A subscription right is not a share: it has no previous close, no profile and no sector, so it must not appear as a
// stock row at all. Dropping it here keeps it out of the row count, the movers, the sector list and the app header.
const RIGHTS = new Set(['EGS924Q1C012']);
const droppedRights = mk.rows.filter(r => RIGHTS.has(r.t)).map(r => r.t);
// A row whose last real trade is older than the session, settled against the exchange's own record and not against our
// series, which can carry a re-stamped bar that no longer repeats anything. The row keeps the exchange's price and last
// trading date and carries no percent and no volume. If the exchange ever prints a reconciled row for that date, the
// record replaces this pin; the pin is not defended.
const SETTLED = {
  SAIB: { lastClose: 2.53, lastDate: '2026-11-18', source: 'EGX CompanyDetails, ISIN EGS60142C014, read 2026-12-08 16:28 Cairo: "Additional Information as of Last Trading Date (18/11/2026)", Closing Price 2.53, Traded Volume 57, Traded Value 9,281. No volume is shown on purpose: 9,281 / 2.53 = 3,668 shares, so 57 is a trade count and not a share count, and 57 x 2.53 = 144.21 does not equal the printed traded value, so the two cannot both be right beside a 2.53 price.' }
};
if (droppedRights.length) { mk.rows = mk.rows.filter(r => !RIGHTS.has(r.t)); console.log('dropped rights instruments from the market rows:', droppedRights.join(' '), '| rows now', mk.rows.length) }
let pc = null; try { pc = JSON.parse(fs.readFileSync(new URL('prevclose.json', D))) } catch { }
const session = (pc && pc.session) || null;
const sameBar = (a, b) => !!a && !!b && a[1] === b[1] && a[2] === b[2] && a[3] === b[3] && a[4] === b[4] && a[5] === b[5];
const prevVolumeBar = (bars, i) => { for (let j = i - 1; j >= 0; j--) if (bars[j][5] > 0 && bars[j][4] > 0) return bars[j]; return null };
const repeatBar = (bars, i) => {
  const b = bars[i]
  if (!(b[5] > 0)) return null
  for (let j = i - 1; j >= 0; j--) {
    const x = bars[j]
    if (x[5] !== b[5]) continue
    if (x[4] === b[4] || (x[1] === b[1] && x[2] === b[2] && x[3] === b[3])) return x
  }
  return null
};
// A print dated the session, unless it repeats an older print. That repeat is the provider re-stamping an older trade
// as today's, which is worse than a stale close: it looks like a trade and silently moves the name into the traded
// pool. The repeat is tested against the whole series, not just the bar before it, because the provider rewrites the
// re-stamped bar itself from one refresh to the next: SAIB on 2026-12-08 carried 2.53/3.03/2.53/2.53 v 57 at 15:19
// Cairo and 3.03/3.03/3.03/3.03 v 57 at 15:34, both the 2026-11-18 trade (2.53/3.03/2.53/3.03 v 57). So a bar repeats
// when it carries the same volume with the same close, or the same volume with the same open, high and low. Both
// series are checked and every hit is printed with the date the print really belongs to.
const sessionPrint = (bars) => {
  if (!Array.isArray(bars) || !session) return { bar: null, restampOf: null };
  let i = -1;
  for (let k = bars.length - 1; k >= 0; k--) if (bars[k][5] > 0 && bars[k][4] > 0 && day(bars[k][0]) === session) { i = k; break }
  if (i < 0) return { bar: null, restampOf: null };
  const rep = repeatBar(bars, i);
  return rep ? { bar: null, restampOf: rep } : { bar: bars[i], restampOf: null };
};
const restamped = [];
const liveFromWorker = [];
const settled = [];
let withLast = 0, fromRow = 0;
for (const r of mk.rows) {
  let bars = null; try { bars = JSON.parse(fs.readFileSync(new URL('h/' + r.t + '.json', D))); } catch { }
  let intra = null; try { intra = JSON.parse(fs.readFileSync(new URL('i/' + r.t + '.json', D))); } catch { }
  const dp = sessionPrint(bars), ip = sessionPrint(intra);
  if (dp.restampOf) restamped.push(r.t + ' ' + session + ' repeats ' + day(dp.restampOf[0]));
  if (ip.restampOf) restamped.push(r.t + ' ' + session + ' intraday repeats ' + day(ip.restampOf[0]));
  const hasSeries = Array.isArray(bars) && bars.length > 0;
  let b = null, tb = null;
  if (hasSeries) {
    for (let i = bars.length - 1; i >= 0; i--) if (bars[i][4] > 0) { b = bars[i]; break }
    if (dp.bar) tb = dp.bar;
    else for (let i = bars.length - 1; i >= 0; i--) if (bars[i][5] > 0 && bars[i][4] > 0 && (!session || day(bars[i][0]) !== session)) { tb = bars[i]; break }
    if (!tb) for (let i = bars.length - 1; i >= 0; i--) if (bars[i][5] > 0 && bars[i][4] > 0) { tb = bars[i]; break }
  }
  if (b) {
    r.lastClose = +b[4]; r.seriesDate = day(b[0]);
    // lastDate is the last print we actually saw: a bar that carried volume. A series that never carried volume holds
    // no trade, only the provider's price restated as a bar, so it gets no date rather than the bar's own date. That
    // restated date is what put a last-traded date on names we have never seen trade.
    r.lastDate = tb ? day(tb[0]) : null;
    if (!tb) r.noTradeDate = 1;
    withLast++;
    // The price is the newest print of the session, whichever series carries it. The delayed feed leaves the daily bar of
    // a name it has not finalised sitting at its opening print: DGTZ daily 1.87 with a 1.78 low while the intraday series
    // already carried 1.78, EOSB daily 1.61 while intraday carried 1.68, GPPL daily 1.40 while intraday carried 1.33. Using
    // the daily close there published our previous close as the price and a 0.000 percent beside it.
    // The intraday bar's close is that print, so on a session bar it is the row's price and never its basis. Writing it
    // into lastClose made the basis equal the row's own price, the percent compute to zero and liveprint demote the row to
    // no-percent with a stale marker: EGREF, ELSH, TYCN, GRCA and KWIN on 2026-12-20. The basis stays the previous
    // session's close, which is the b[4] above. Main, 2026-12-20 16:00.
    if (ip.bar && (!dp.bar || ip.bar[0] > dp.bar[0])) {
      r.lastDate = session; r.sessionPrintSrc = 'intraday'
      if (!session || day(ip.bar[0]) !== session) r.lastClose = +ip.bar[4]
    }
    // Both series can still sit on yesterday's close while the live feed already carries a print from this session: the
    // daily bar has not been finalised and the intraday bar restates the previous close. When no bar of this session
    // carried volume and the worker's print is stamped today, that print is the session's price; the percent still
    // divides by the previous session's settled close, never by the unfinalised bar.
    if (session && r.p > 0 && r.asOf && (!tb || day(tb[0]) !== session)) {
      const asOfDay = new Date(r.asOf + 2 * 3600e3).toISOString().slice(0, 10);
      if (asOfDay === session) { r.lastClose = r.p; r.lastDate = session; r.nt = 0; r.sessionPrintSrc = 'worker'; liveFromWorker.push(r.t) }
    }
  }
  else if (r.p > 0) { r.lastClose = r.p; r.lastDate = r.asOf && r.nt !== 1 ? new Date(r.asOf + 2 * 3600e3).toISOString().slice(0, 10) : null; fromRow++; }
  // A row with a series but no print dated the session did not trade, whatever the feed's volume column says: it
  // keeps its last close and date, and carries no percent and no volume, because a carried-forward volume reads as a
  // session's trading just as a 0.00 percent reads as an unchanged close.
  if (hasSeries && session) {
    const tradedToday = !!(dp.bar || ip.bar);
    if (tradedToday && r.lastDate !== session) r.lastDate = session;
    if (!tradedToday) { r.nt = 1; r.mv = 0; r.ch = null; r.v = 0 }
  }
  const st = SETTLED[r.t]
  if (st) { r.lastClose = st.lastClose; r.lastDate = st.lastDate; r.nt = 1; r.mv = 0; r.ch = null; r.v = 0; r.settledSrc = st.source; settled.push(r.t + ' ' + st.lastClose + ' on ' + st.lastDate) }
}
console.log('re-stamped bars (today repeats the previous bar, not a trade):', restamped.length, restamped.join(' | '));
console.log('rows settled against the exchange record (last trade older than the session):', settled.length, settled.join(' | '));
console.log('rows priced from a live print of this session while the series bar was unfinalised:', liveFromWorker.length, liveFromWorker.join(' | '));
// The displayed price and the percent are the app's own daily bar close and the adjusted basis, never the feed's
// price field: that field is the last trade of the session, not the official closing price, and ranking on it put
// stocks in the wrong movers list. Anything the app renders now equals what its chart draws.
if (pc && pc.basis) {
  const TR = new Set(pc.traded || [])
  let fixed = 0
  const noBasis = []
  for (const r of mk.rows) {
    if (!(r.lastClose > 0)) continue
    if (Math.abs((r.p || 0) - r.lastClose) > Math.max(0.01, r.lastClose * 0.001)) { r.feedP = r.p; fixed++ }
    r.p = r.lastClose
    if (r.nt === 1) { r.ch = null; continue }
    const basis = pc.basis[r.t]
    if (TR.has(r.t) && basis > 0) r.ch = +(((r.p / basis) - 1) * 100).toFixed(3)
    else if (!TR.has(r.t)) r.ch = 0
    // Traded today with no basis of our own: the row carries no percent at all. The feed's change is the platform's own
    // reference, not the exchange's previous close, and letting it through printed UBEE at -5.68% and DGTZ at -5.82%
    // while the exchange put them near -5.32% and -4.81%. A number nobody can trace is worse than a blank one.
    else { r.feedCh = r.ch; r.ch = null; noBasis.push(r.t) }
  }
  console.log('market rows priced from the daily series:', mk.rows.length, '| feed price replaced on', fixed)
  if (noBasis.length) console.log('traded with no basis of ours, percent left blank and the feed change recorded in feedCh:', noBasis.length, noBasis.join(' '))
}
// The exchange's own session print wins where our daily bar has stopped following a name. Main, 2026-12-21 11:32:
// FERC showed 57.10 from our series bar while the exchange carried 61.50 at the same minute, its top gainer at
// +10.54 against our +1.80. Rule: the exchange's lastPrice replaces the row price when the two disagree by more
// than two percent, the exchange agrees with its own percent, and its writeTime is later than this build's fetch.
// Every row it changes is logged with both numbers and every row it declines is logged with the reason, so a
// fallback that quietly declines can never hide a stale price. Main, 2026-12-21 11:19.
const exfb = await (async () => {
  try {
    const r = await fetch('https://beta.egx.com.eg/api/bff/egx/market-watch?Page=1&PageSize=1000&SortBy=value&SortDescending=true', { headers: { accept: 'application/json', 'x-egx-bff-request': '1' }, signal: AbortSignal.timeout(20000) })
    if (!r.ok) return { error: 'http ' + r.status }
    const j = await r.json()
    const list = j && j.data && Array.isArray(j.data.data) ? j.data.data : null
    if (!list || list.length < 100) return { error: 'short read ' + (list ? list.length : 0) }
    const by = new Map()
    for (const x of list) { const t = String(x.reuters || '').toUpperCase().replace(/\.CA$/, ''); if (t) by.set(t, x) }
    return { at: new Date().toISOString(), writeTime: list[0] && list[0].writeTime, by }
  } catch (e) { return { error: String(e.message || e) } }
})()
if (exfb.error) console.log('exchange print fallback not used this run (' + exfb.error + '): the series bar prices every row')
else if (pc) {
  const wt = String(exfb.writeTime || '')
  const wtIso = wt.length === 12 ? new Date(wt.slice(0, 4) + '-' + wt.slice(4, 6) + '-' + wt.slice(6, 8) + 'T' + wt.slice(8, 10) + ':' + wt.slice(10, 12) + ':00+02:00').toISOString() : null
  const fileAt = mk.updated ? new Date(mk.updated).toISOString() : null
  const changed = [], declined = []
  for (const r of mk.rows) {
    const x = exfb.by.get(r.t)
    if (!x) continue
    const theirs = typeof x.lastPrice === 'number' && x.lastPrice > 0 ? x.lastPrice : null
    if (!theirs || !(r.p > 0)) continue
    const gap = (r.p / theirs - 1) * 100
    if (Math.abs(gap) <= 2) continue
    if (!wtIso || !fileAt || wtIso < fileAt) { declined.push(r.t + ' ' + r.p + ' vs ' + theirs + ' (' + gap.toFixed(2) + '%), the exchange snapshot is not newer than this build'); continue }
    const self = typeof x.chgPer === 'number' && x.prevClose > 0 ? Math.abs((theirs / x.prevClose - 1) * 100 - x.chgPer) : 0
    if (self > 0.5) { declined.push(r.t + ' ' + r.p + ' vs ' + theirs + ' (' + gap.toFixed(2) + '%), the exchange disagrees with itself by ' + self.toFixed(2) + ' points'); continue }
    const before = r.p
    r.p = theirs
    r.src = 'exchange print, our series bar disagreed by ' + gap.toFixed(2) + '%'
    if (r.nt !== 1) { const b = pc.basis ? pc.basis[r.t] : null; r.ch = b > 0 ? +(((r.p / b) - 1) * 100).toFixed(3) : null }
    changed.push(r.t + ' ' + before + ' -> ' + theirs + ' (' + gap.toFixed(2) + '%)')
  }
  console.log('exchange print replaced the series bar on', changed.length, changed.join(' | ') || '(none)')
  console.log('exchange print declined on', declined.length, declined.join(' | ') || '(none)')
}
fs.writeFileSync(new URL('market.json', D), JSON.stringify(mk));
console.log('lastClose from daily file', withLast, 'from row price', fromRow, 'of', mk.rows.length);
// profiles
// Every stock gets a profile card. Sector comes from our own listing data (universe.json) and the market feed, the ISIN from
// universe.json or our snapshot of exchange identifiers (tools/isins.json). Wikidata + Wikipedia add a written description and
// headquarters where an entry exists; that lookup is retried and honours Retry-After, and its failure no longer means zero profiles.
const UA = 'TradinGoEGXCharts/1.0 (EGX charts app)';
try {
  const uni = JSON.parse(fs.readFileSync(new URL('./universe.json', import.meta.url)));
  const uByT = Object.fromEntries(uni.map(u => [u.id, u]));
  let isinSnap = {}; try { isinSnap = JSON.parse(fs.readFileSync(new URL('./isins.json', import.meta.url))); } catch { }
  const clean = v => typeof v === 'string' ? v.replace(/\.CA$/i, '').trim() : '';
  const SEC_EN = { 'بنوك وخدمات مالية': 'Banks & Financial Services', 'مستشفيات ورعاية صحية': 'Hospitals & Healthcare', 'موارد أساسية ومواد بناء': 'Basic Resources & Building Materials', 'كيماويات وصناعات تحويلية': 'Chemicals & Process Industries', 'أغذية ومشروبات وسلع استهلاكية': 'Food, Beverages & Consumer Goods', 'سياحة وخدمات استهلاكية': 'Tourism & Consumer Services', 'اتصالات وإعلام': 'Telecom & Media', 'السوق المصري': 'Egyptian Market' };
  for (const u of uni) if (u.secAr && u.secEn && !SEC_EN[u.secAr]) SEC_EN[u.secAr] = u.secEn;
  const sparql = `SELECT ?item ?itemLabel ?tick ?hqLabel ?art WHERE { ?item p:P414 ?st . ?st ps:P414 wd:Q2509254 . OPTIONAL{?st pq:P249 ?tick} OPTIONAL{?item wdt:P159 ?hq} OPTIONAL{?art schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>} SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }`;
  let wj = null;
  for (let a = 0; a < 3 && !wj; a++) {
    try {
      const r = await fetch('https://query.wikidata.org/sparql?query=' + encodeURIComponent(sparql), { headers: { accept: 'application/sparql-results+json', 'user-agent': UA }, signal: AbortSignal.timeout(30000) });
      if (r.status === 429 || r.status >= 500) { const w = +(r.headers.get('retry-after') || 20); await new Promise(z => setTimeout(z, Math.min(w, 60) * 1000)); continue }
      if (r.ok) wj = await r.json();
    } catch { await new Promise(z => setTimeout(z, 8000)); }
  }
  const extra = {}, seen = {};
  for (const b of (wj?.results?.bindings || [])) {
    const t = clean(b.tick?.value); if (!t || seen[t]) continue; seen[t] = 1;
    const o = { description: null, address: b.hqLabel?.value || null };
    if (b.art?.value) { try { const s2 = await (await fetch('https://en.wikipedia.org/api/rest_v1/page/summary/' + b.art.value.split('/wiki/')[1], { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(20000) })).json(); if (s2.extract) o.description = s2.extract; } catch { } }
    if (o.description || o.address) extra[t] = o;
  }
  fs.mkdirSync(new URL('profile/', D), { recursive: true });
  let n = 0, dsc = 0, sec = 0, isn = 0;
  // The merge map folds a sector the listing source writes two ways into one canonical label, so the stock
  // page, the market row and the filter chip cannot disagree. The map lives in tools/sector-merge.json.
  let CANON = {}, FIX = {}
  try { const sm = JSON.parse(fs.readFileSync(new URL('./sector-merge.json', import.meta.url), 'utf8')); CANON = sm.canonical || {}; FIX = sm.fix || {} } catch { }
  for (const r of mk.rows) {
    const u = uByT[r.t] || {}, x = extra[r.t] || {};
    const sectorRaw = clean(u.secAr) || clean(r.secAr) || null;
    // "Egyptian Market" is the feed's placeholder, not a sector. Drop it so the card shows no sector rather than a wrong one.
    const sectorClean = sectorRaw === 'السوق المصري' ? null : sectorRaw
    const sectorAr = sectorClean && CANON[sectorClean] ? CANON[sectorClean] : sectorClean;
    const sector = (sectorAr ? (SEC_EN[sectorAr] || null) : null) || (sectorRaw === 'السوق المصري' ? null : clean(u.secEn)) || null;
    const isin = clean(u.isin) || clean(isinSnap[r.t]) || null;
    const fx = FIX[r.t]
    const fxSrc = FIX[r.t] && FIX[r.t].src ? FIX[r.t].src : null
    const o = { description: x.description || null, listing: null, shares: null, address: x.address || null, sector: fx ? fx.en : sector, sectorAr: fx ? fx.ar : sectorAr, sectorOriginal: sectorClean && sectorClean !== sectorAr ? sectorClean : undefined, isin, source: fxSrc || ((x.description || x.address) ? 'TradinGo EGX listing data + Wikidata + Wikipedia' : 'TradinGo EGX listing data'), sectorNote: FIX[r.t] ? FIX[r.t].note : undefined, asOf: new Date().toISOString().slice(0, 10) };
    fs.writeFileSync(new URL('profile/' + r.t + '.json', D), JSON.stringify(o)); n++;
    if (o.description) dsc++; if (sectorAr) sec++; if (isin) isn++;
  }
  console.log('profiles', n, 'of', mk.rows.length, '| with description', dsc, '| with sector', sec, '| with isin', isn, '| wikidata rows', Object.keys(extra).length);
} catch (e) { console.log('profile step failed', e.message); }
