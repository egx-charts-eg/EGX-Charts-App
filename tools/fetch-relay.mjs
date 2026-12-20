// Gentle snapshot of a third-party site's public read endpoints. Read-only GETs, no login.
// One request per endpoint per run, 3 s apart, no keys, no auth, no write endpoints. Fail-soft: a failure just leaves that file out.
import fs from 'fs'
const BASE = process.env.RELAY_BASE || 'https://eg-borsa.ai.studio'
const OUT = new URL('../public/data/relay/', import.meta.url)
fs.mkdirSync(OUT, { recursive: true })
const jobs = [['overview', 'overview'], ['investor-stats', 'investors'], ['live-news', 'news'], ['daily-setups', 'setups'], ['tomorrow-ideas', 'tomorrow']]
let ok = 0
for (const [ep, name] of jobs) {
  try {
    const ctl = AbortSignal.timeout(25000)
    const r = await fetch(`${BASE}/api/market/${ep}`, { signal: ctl, headers: { 'user-agent': 'TradinGo-EGX-Charts/1.0 (snapshot, 30min)', accept: 'application/json' } })
    if (!r.ok) throw new Error('HTTP ' + r.status)
    let data = await r.json()
    if (ep === 'overview') { // keep only what the app needs: indices + per-stock fundamentals/perf (prices come from our own feed)
      const m = {}
      for (const q of data.quotes || []) { const x = q.liveMetrics || {}; m[q.symbol] = { pe: x.peRatio, pb: x.pbRatio, eps: x.eps, roe: x.roePercent, dy: x.dividendYieldPercent, de: x.debtToEquity, pw: x.perfWeek, pm: x.perfMonth, py: x.perfYtd } }
      // The partner writes some sectors two ways. This overlay is the last word on a row's sector when names.json has
      // none, so an unmerged label here split the filter chip in two (بنوك beside بنوك وخدمات مالية, and a
      // السوق المصري chip that is a placeholder, not a sector). The merge map decides, here as everywhere else.
      let CANON = {}
      try { CANON = (JSON.parse(fs.readFileSync(new URL('./sector-merge.json', import.meta.url), 'utf8')).canonical) || {} } catch { }
      const canonSec = (v) => { const s0 = String(v || '').trim(); if (!s0) return ''; if (s0 === 'السوق المصري') return ''; return CANON[s0] || s0 }
      const names = {}; for (const q of data.quotes || []) names[q.symbol] = { ar: q.nameAr, en: q.nameEn, secAr: canonSec(q.sectorAr) }
      data = { names, indices: (data.indices || []).map(i => ({ symbol: i.symbol, nameAr: i.nameAr, value: i.value, change: i.change, changePercent: i.changePercent, high: i.high, low: i.low, volume: i.volume, dataTimestamp: i.dataTimestamp, dataStatus: i.dataStatus })), metrics: m }
      // The provider's Tamayuz series died on 30 November: the exchange reworked that index into "Tamayuz All-Share
      // EWI" in December and the provider still serves the old frozen level, a different instrument's number under the
      // same name. While the provider has not updated it today, take the level from a public page that carries the new
      // series, and only when that page's own date is today. If the provider updates it again, its own value wins.
      try {
        const cairo = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
        const t = data.indices.find(i => i.symbol === 'TAMAYUZ')
        if (t && String(t.dataTimestamp || '').slice(0, 10) !== cairo) {
          const page = await (await fetch('https://foudalens.com/en/indices', { signal: AbortSignal.timeout(20000), headers: { 'user-agent': 'TradinGo-EGX-Charts/1.0 (index check)', accept: 'text/html' } })).text()
          // The page markup changed in December 2026: the level now sits in a bdi right after the name in the index strip,
          // with the date once for the whole strip. The old pattern matched nothing, so the stale provider value went
          // through untouched and the card showed 44,762.40 from 30 November. Main, 2026-12-17 10:33.
          const m3 = page.match(/Tamayuz<\/span>\s*<bdi[^>]*>([\d,]+\.\d+)<\/bdi>\s*<bdi[^>]*>\(<!-- -->([+-]?[\d.]+)%/)
          const m2 = m3 ? [m3[0], (page.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/) || [])[1], (page.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/) || [])[2], (page.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/) || [])[3], m3[1], m3[2]] : null
          if (m2) {
            const iso = m2[3] + '-' + m2[1].padStart(2, '0') + '-' + m2[2].padStart(2, '0')
            if (iso === cairo) {
              const value = Number(m2[4].replace(/,/g, '')), changePercent = Number((m2[5] || ''))
              t.value = value
              t.changePercent = changePercent
              t.change = Math.round(value * changePercent / (100 + changePercent) * 100) / 100
              t.dataTimestamp = new Date().toISOString()
              t.dataStatus = 'END_OF_DAY'
            }
          }
        }
      } catch { /* leave the provider's entry alone: a stale series prints no percent */ }
    }
    if (ep === 'live-news') { // keep a rolling archive (14 days, 400 items) by merging with the one already published
      try {
        const prev = await (await fetch(process.env.ARCHIVE_URL || 'https://egx-charts-eg.github.io/EGX-Charts-App/data/relay/news-archive.json', { signal: AbortSignal.timeout(15000) })).json()
        const seen = new Set((data.items || []).map(i => i.id)); const keep = (prev.data?.items || []).filter(i => !seen.has(i.id))
        const cutoff = Date.now() - 14 * 864e5
        const merged = [...(data.items || []), ...keep].filter(i => +new Date(i.publishedAt) > cutoff).sort((a, b) => +new Date(b.publishedAt) - +new Date(a.publishedAt)).slice(0, 400)
        fs.writeFileSync(new URL('news-archive.json', OUT), JSON.stringify({ fetchedAt: new Date().toISOString(), data: { items: merged } }))
      } catch { fs.writeFileSync(new URL('news-archive.json', OUT), JSON.stringify({ fetchedAt: new Date().toISOString(), data: { items: data.items || [] } })) }
    }
    fs.writeFileSync(new URL(name + '.json', OUT), JSON.stringify({ fetchedAt: new Date().toISOString(), data }))
    ok++
  } catch (e) { console.log('relay', ep, 'failed:', e.message) }
  await new Promise(r => setTimeout(r, 3000))
}
console.log('relay ok', ok, 'of', jobs.length)
