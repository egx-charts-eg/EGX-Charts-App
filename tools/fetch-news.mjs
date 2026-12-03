// Builds public/data/news.json: EGX disclosures with their full public text, plus market news from publisher RSS feeds (RSS summary + link + attribution, no scraping of article bodies).
// Fail-soft: any source that fails is skipped and its items from the previous file are kept. Free, no keys.
import fs from 'fs';
const OUT = new URL('../public/data/news.json', import.meta.url);
const PREV_URL = process.env.NEWS_PREV_URL || 'https://egx-charts-eg.github.io/EGX-Charts-App/data/news.json';
const UA = 'Mozilla/5.0 (compatible; TradinGoEGXCharts/1.0; news snapshot)';
const T0 = Date.now(), BUDGET = 150000; // whole job stays under 2.5 min; anything left is picked up next run
const sleep = ms => new Promise(r => setTimeout(r, ms));
const get = async (u, ms = 20000) => { const r = await fetch(u, { headers: { 'user-agent': UA, accept: '*/*' }, signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error(u + ' HTTP ' + r.status); return r.text(); };
const ent = s => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'");
const plain = s => ent(s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<(br|\/p|\/div|\/li)[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ')).replace(/[ \t\r\f]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{2,}/g, '\n').trim();
const cut = (s, n) => s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, '') + '…';
const iso = d => { const t = Date.parse(d); return Number.isFinite(t) ? new Date(t).toISOString() : null; };
const arDate = s => { // "الخميس، 03 ديسمبر 2026 02:22 م" (Youm7), Cairo time
  const m = /(\d{1,2})\s+(\S+)\s+(\d{4})\s+(\d{1,2}):(\d{2})\s*([صم])/.exec(s || ''); if (!m) return null;
  const mo = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'].indexOf(m[2]); if (mo < 0) return null;
  let h = +m[4] % 12 + (m[6] === 'م' ? 12 : 0); const off = new Date(Date.UTC(+m[3], mo, +m[1], 12)).toLocaleString('en-US', { timeZone: 'Africa/Cairo', timeZoneName: 'short' }).includes('GMT+3') ? 3 : 2;
  return new Date(Date.UTC(+m[3], mo, +m[1], h - off, +m[5])).toISOString(); };

let prev = []; try { prev = JSON.parse(await get(PREV_URL)).items || []; } catch { }
const prevById = Object.fromEntries(prev.map(i => [i.id, i]));
let market = []; try { market = JSON.parse(fs.readFileSync(new URL('../public/data/market.json', import.meta.url))).rows || []; } catch { }
const norm = s => (s || '').toLowerCase().replace(/[\u064b-\u065f\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ');
const names = market.flatMap(r => [[r.t, norm(r.ar)], [r.t, norm(r.en)]]).filter(([, n]) => n && n.length >= 7 && !/^(egypt|misr|مصر)\b ?\w{0,4}$/.test(n));
const tickers = new Set(market.map(r => r.t));
const tagStocks = text => { const out = new Set(); for (const m of text.matchAll(/\b([A-Z0-9]{3,5})\.CA\b/g)) if (tickers.has(m[1])) out.add(m[1]);
  const n = norm(text); for (const [t, nm] of names) if (n.includes(nm)) out.add(t); return [...out].slice(0, 8); };
const KEY = /البورصة|بورصة|EGX|Egyptian Exchange|مؤشر|الاسهم|الأسهم|اسهم|stock market|equities|shares/i;
const status = {}; const items = [];

// 1) EGX disclosures: headline from the relay snapshot, full text from the public EGX news page of the same code.
try {
  const arch = JSON.parse(fs.readFileSync(new URL('../public/data/relay/news-archive.json', import.meta.url))).data.items.filter(i => /^egx_\d+$/.test(i.id));
  let fetched = 0, failed = 0;
  for (const it of arch) {
    const old = prevById[it.id]; const code = it.id.slice(4);
    const base = { id: it.id, headline: it.headline, sourceId: 'egx', sourceName: 'البورصة المصرية', publishedAt: it.publishedAt, url: `https://beta.egx.com.eg/ar/news/${code}`, isOfficial: true, lang: 'ar' };
    if (old && old.body) { items.push({ ...base, body: old.body, stocks: old.stocks || [] }); continue; }
    if (fetched >= 45 || failed >= 6 || Date.now() - T0 > BUDGET) { items.push({ ...base, stocks: tagStocks(it.headline) }); continue; }
    try {
      const html = await get(base.url); fetched++;
      const a = html.indexOf('<h3'); const seg = html.slice(a).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<svg[\s\S]*?<\/svg>/g, '');
      const lines = ent(seg.replace(/<[^>]+>/g, '\n')).split('\n').map(x => x.trim()).filter(Boolean);
      const di = lines.findIndex(l => /\d{4}\s*[•·]/.test(l)); const end = lines.findIndex((l, i) => i > di && l === 'البورصة المصرية');
      const body = lines.slice(di + 1, end > 0 ? end : di + 25).filter((l, i) => l !== 'الكود' && !(i === 0 && /^[A-Z0-9]{3,5}\.CA$/.test(l))).join('\n');
      items.push({ ...base, body: cut(body, 3000), stocks: tagStocks(it.headline + ' ' + body) });
      await sleep(1200);
    } catch (e) { failed++; items.push({ ...base, stocks: tagStocks(it.headline) }); }
  }
  status.egx = `items ${arch.length}, text fetched ${fetched}, failed ${failed}`;
} catch (e) { status.egx = 'failed ' + e.message; for (const i of prev.filter(i => i.sourceId === 'egx')) items.push(i); }

// 2) Publisher RSS feeds (RSS title, summary, link and attribution only).
const feeds = [
  { id: 'albawsa', name: 'جريدة البورصة', url: 'https://alborsaanews.com/feed', lang: 'ar' },
  { id: 'youm7', name: 'اليوم السابع', url: 'https://www.youm7.com/rss/SectionRss?SectionID=297', lang: 'ar' },
  { id: 'dne', name: 'Daily News Egypt', url: 'https://www.dailynewsegypt.com/feed/', lang: 'en' },
  { id: 'ei', name: 'Egypt Independent', url: 'https://www.egyptindependent.com/category/business/feed/', lang: 'en' },
];
for (const f of feeds) {
  if (Date.now() - T0 > BUDGET + 40000) { status[f.id] = 'skipped (time budget)'; for (const i of prev.filter(i => i.sourceId === f.id)) items.push(i); continue; }
  try {
    const xml = await get(f.url); const raw = [...xml.matchAll(/<item[\s>]([\s\S]*?)<\/item>/g)].map(m => m[1]); let n = 0;
    for (const x of raw) {
      const tag = t => { const m = new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`).exec(x); return m ? m[1] : ''; };
      const title = plain(tag('title')); const url = plain(tag('link')) || plain(tag('guid')); if (!title || !/^https?:/.test(url)) continue;
      let sum = plain(tag('description')).replace(/المصدر:.*$/s, '').replace(/(The post|المقال)\s.*$/s, '').replace(/\s*\[…\]|\s*…$/, '').trim();
      const pub = iso(tag('pubDate')) || arDate(tag('pubDate')); if (!pub) continue;
      const text = title + ' ' + sum; const stocks = tagStocks(text);
      if (!f.all && !stocks.length && !KEY.test(text)) continue;
      items.push({ id: f.id + '_' + Buffer.from(url).toString('base64url').slice(-14), headline: title, sourceId: f.id, sourceName: f.name, publishedAt: pub, url, isOfficial: false, lang: f.lang, summary: cut(sum, 420), stocks }); n++;
    }
    status[f.id] = `${raw.length} in feed, ${n} kept`;
  } catch (e) { status[f.id] = 'failed ' + e.message.slice(0, 60); for (const i of prev.filter(i => i.sourceId === f.id)) items.push(i); }
}

// 3) Merge with the previous file (14 days, 500 items), newest first.
const seen = new Set(); const cutoff = Date.now() - 14 * 864e5;
const all = [...items, ...prev].filter(i => { if (seen.has(i.id)) return false; seen.add(i.id); return Date.parse(i.publishedAt) > cutoff; })
  .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)).slice(0, 500);
fs.writeFileSync(OUT, JSON.stringify({ updated: new Date().toISOString(), items: all }));
console.log('news', all.length, 'with text', all.filter(i => i.body).length, 'with summary', all.filter(i => i.summary).length, 'tagged', all.filter(i => i.stocks?.length).length, JSON.stringify(status));
