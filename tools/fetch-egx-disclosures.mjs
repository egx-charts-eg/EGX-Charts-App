// Official EGX disclosures built by our own job from the public EGX news pages (https://beta.egx.com.eg/ar/news/<id>).
// Pages are numbered; titles carry the stock code as "(CODE.CA)". Forward scan picks up new ones, backward scan fills history.
// Output: public/data/egx-disclosures.json { updated, lo, hi, items:[{id,t,headline,publishedAt,url,body,isOfficial}] } (stock disclosures only, 60 days).
import fs from 'fs';
const OUT = new URL('../public/data/egx-disclosures.json', import.meta.url);
const PREV_URL = process.env.DISC_PREV_URL || 'https://egx-charts-eg.github.io/EGX-Charts-App/data/';
const UA = 'Mozilla/5.0 (compatible; TradinGoEGXCharts/1.0; news snapshot)';
const T0 = Date.now(), BUDGET = +(process.env.DISC_BUDGET || 100000), DAYS = 60, BACK = +(process.env.DISC_BACK || 400), CONC = 3;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ent = s => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'");
const cut = (s, n) => s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, '') + '…';
const MO = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const parseDate = s => { const m = /(\d{1,2})\s+(\S+)\s+(\d{4})\s*[•·]\s*(\d{1,2}):(\d{2})\s*([صم])/.exec(s || ''); if (!m) return null;
  const mo = MO.indexOf(m[2]); if (mo < 0) return null; const h = +m[4] % 12 + (m[6] === 'م' ? 12 : 0);
  const off = new Date(Date.UTC(+m[3], mo, +m[1], 12)).toLocaleString('en-US', { timeZone: 'Africa/Cairo', timeZoneName: 'short' }).includes('GMT+3') ? 3 : 2;
  return new Date(Date.UTC(+m[3], mo, +m[1], h - off, +m[5])).toISOString(); };
let tickers = new Set(); try { tickers = new Set(JSON.parse(fs.readFileSync(new URL('../public/data/market.json', import.meta.url))).rows.map(r => r.t)); } catch { }
async function page(id) {
  const r = await fetch('https://beta.egx.com.eg/ar/news/' + id, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(20000) });
  if (r.status === 404) return { id, gone: true }; if (!r.ok) throw new Error('HTTP ' + r.status);
  const h = await r.text(); const a = h.indexOf('<h3'); if (a < 0) return { id, gone: true };
  const seg = h.slice(a).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<svg[\s\S]*?<\/svg>/g, '');
  const L = ent(seg.replace(/<[^>]+>/g, '\n')).split('\n').map(x => x.trim()).filter(Boolean);
  const di = L.findIndex(l => /\d{4}\s*[•·]/.test(l)); if (di < 0) return { id, gone: true };
  const end = L.findIndex((l, i) => i > di && l === 'البورصة المصرية');
  const rest = L.slice(di + 1, end > 0 ? end : di + 25); const code = rest.find(l => /^[A-Z0-9]{3,6}\.CA$/.test(l));
  const tm = /\(([A-Z0-9]{3,6})\.CA\)/.exec(L[0]); const t = tm ? tm[1] : code ? code.replace('.CA', '') : null;
  const body = rest.filter(l => l !== 'الكود' && l !== 'المرفقات' && l !== code).join('\n');
  return { id, headline: L[0], publishedAt: parseDate(L[di]), t, body: cut(body, 3000) };
}
let prev = null; try { prev = await (await fetch(PREV_URL + 'egx-disclosures.json', { signal: AbortSignal.timeout(20000) })).json(); } catch { }
let items = prev?.items || [], lo = prev?.lo, hi = prev?.hi;
if (!hi) { // seed from the id of the newest disclosure already in news.json
  try { const n = await (await fetch(PREV_URL + 'news.json', { signal: AbortSignal.timeout(20000) })).json();
    const ids = n.items.filter(i => /^egx_\d+$/.test(i.id)).map(i => +i.id.slice(4)); hi = Math.max(...ids); lo = hi; } catch { }
}
if (!hi) { console.log('disclosures: no seed id, skipping'); process.exit(0); }
const st = { fwd: 0, back: 0, kept: 0, err: 0 };
const keep = p => { if (p.gone || !p.t || !tickers.has(p.t) || !p.publishedAt) return; items.push({ id: p.id, t: p.t, headline: p.headline, publishedAt: p.publishedAt, url: 'https://beta.egx.com.eg/ar/news/' + p.id, body: p.body, isOfficial: true }); st.kept++; };
// forward: new ids until 8 in a row do not exist yet
let miss = 0, id = hi;
while (miss < 8 && Date.now() - T0 < BUDGET) { id++; try { const p = await page(id); if (p.gone) miss++; else { miss = 0; hi = id; st.fwd++; keep(p); } } catch { st.err++; if (st.err > 6) break; } await sleep(150); }
// backward: fill history, stop at the retention cutoff
const cutoff = Date.now() - DAYS * 864e5; let cur = lo, tooOld = false;
const todo = []; for (let i = 1; i <= BACK; i++) todo.push(cur - i);
let k = 0, minSeen = lo;
await Promise.all(Array.from({ length: CONC }, async () => { while (k < todo.length && !tooOld && Date.now() - T0 < BUDGET) { const i = todo[k++]; try { const p = await page(i); st.back++; if (p.publishedAt && Date.parse(p.publishedAt) < cutoff) tooOld = true; keep(p); minSeen = Math.min(minSeen, i); } catch { st.err++; } await sleep(120); } }));
// lo only moves down over a contiguous scanned block
const doneIds = todo.slice(0, k); if (doneIds.length && st.err === 0) lo = Math.min(lo, ...doneIds); else if (doneIds.length) lo = Math.min(lo, Math.min(...doneIds) + st.err * 0);
const seen = new Set(); items = items.filter(i => { if (seen.has(i.id)) return false; seen.add(i.id); return Date.parse(i.publishedAt) > cutoff; }).sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
fs.writeFileSync(OUT, JSON.stringify({ updated: new Date().toISOString(), lo, hi, items }));
console.log('disclosures', items.length, 'stocks', new Set(items.map(i => i.t)).size, 'range', lo, hi, JSON.stringify(st), tooOld ? '(reached retention cutoff)' : '');
