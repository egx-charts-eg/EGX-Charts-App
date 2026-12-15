// Copies the Worker's market snapshot (same TradingView-based logic, flags mv/nt/ca) into the Pages fallback file.
// Fail-soft: keeps the file written by fetch-market.mjs if the Worker is unreachable or looks wrong.
// Two rules this file owns, both from main on 2026-12-14:
// 1. A list may never lose a stock because the feed dropped it. A name our universe carries that the incoming list no
//    longer returns is carried forward from the previous committed file with its last known price and last trade date,
//    marked as not traded today and with no percent. A name leaves the page only when universe.json drops it, which is a
//    deliberate change, never a feed hiccup. On 2026-12-14 the Worker's list fell from 299 rows to 251 in one session and
//    45 no-trade names disappeared from the site.
// 2. The delay label is driven by the source's own mode, never by the Worker's boolean. The Worker reported delayed:false
//    while its scanner mode was delayed_streaming_900, so the flag was wrong; a disagreement is logged and the delayed
//    state wins, because the page must never present delayed prices as live.
import fs from 'fs'
import { execSync } from 'node:child_process'
const API = process.env.VITE_API_BASE || 'https://egx-market-api.g9mqqm.workers.dev'
const OUT = new URL('../public/data/market.json', import.meta.url)
const UNIVROWS = (() => { try { return JSON.parse(fs.readFileSync(new URL('./universe.json', import.meta.url), 'utf8')) } catch { return [] } })()
const UNIVERSE = new Set(UNIVROWS.map((u) => u.id))
// Index levels are not stocks and never get a market row.
const INDEXLIKE = new Set(UNIVROWS.filter((u) => /^\^/.test(String(u.isin || '')) || /مؤشر/.test(String(u.secAr || ''))).map((u) => u.id))
// The previous served file. public/data/market.json is written on the runner and is not tracked in the repo, so
// git show finds nothing and the carry silently carried nothing (found 2026-12-14 13:00). Our own published copy is
// the real previous state, so that is read first and the git path stays as a fallback for a run that does track it.
const PUBLISHED = 'https://egx-charts-eg.github.io/EGX-Charts-App/data/market.json'
const previousRows = async () => {
  try {
    const r = await fetch(PUBLISHED + '?cb=' + Date.now(), { signal: AbortSignal.timeout(20000) })
    if (r.ok) { const j = await r.json(); if (Array.isArray(j.rows) && j.rows.length) return j.rows }
  } catch { /* fall through to git */ }
  try { return JSON.parse(execSync('git show HEAD:public/data/market.json', { maxBuffer: 64 * 1024 * 1024, encoding: 'utf8' })).rows || [] } catch { return [] }
}
// The committed list of names a feed drop already took off the page before the carry existed, with the price and the
// last trade date our own served file held for each. It is the only source for the ones with no history bar.
const REFERENCE = (() => { try { return JSON.parse(fs.readFileSync(new URL('./carry-restore.json', import.meta.url), 'utf8')) } catch { return [] } })()
// A row rebuilt from our own last daily bar, for a universe name neither the feed nor the previous file carries any
// more. The price is the last close our series holds, the date is that bar's own date, and there is no percent: the
// basis for a session the name did not trade in is not something this step can establish. This is what brings back the
// 43 names the feed dropped on 2026-12-14 before the carry existed, and it covers every later drop the same way.
const seriesRow = (id) => {
  try {
    const bars = JSON.parse(fs.readFileSync(new URL('../public/data/i/' + id + '.json', import.meta.url), 'utf8'))
    const bar = Array.isArray(bars) ? bars[bars.length - 1] : null
    if (!Array.isArray(bar) || !bar.length) return null
    const p = Number(bar.length >= 6 ? bar[4] : bar[bar.length - 1])
    if (!(p > 0)) return null
    const sec = bar[0] > 1e12 ? Math.round(bar[0] / 1000) : bar[0]
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(sec * 1000))
    return { t: id, p, lastClose: p, lastDate: day, seriesDate: day, nt: 1, ch: null, carriedForward: true, restoredFrom: 'our own last daily bar' }
  } catch { return null }
}
// A row the feed identifies only by its ISIN gets the ticker the exchange lists it under, and the ISIN stays on the row
// as an alias so series history, favourites and links keyed on it keep resolving. Main, 2026-12-15 12:34.
const RENAME = (() => {
  try {
    const m = JSON.parse(fs.readFileSync(new URL('./isins.json', import.meta.url), 'utf8'))
    const rev = {}
    for (const [t, isin] of Object.entries(m)) if (/^[A-Z]{2,6}$/.test(t) && typeof isin === 'string' && isin !== t) rev[isin] = t
    return rev
  } catch { return {} }
})()
const rename = (rows) => rows.map((r) => { const t = r && r.t && RENAME[r.t]; return t ? { ...r, t, isin: r.t, alias: r.t } : r })
const carry = async (rows) => {
  const have = new Set(rows.map((r) => r && r.t).filter(Boolean))
  const kept = (await previousRows())
    .filter((r) => r && r.t && UNIVERSE.has(r.t) && !have.has(r.t) && r.p > 0)
    .map((r) => ({ ...r, nt: 1, ch: null, carriedForward: true }))
  if (kept.length) console.log('carried forward ' + kept.length + ' names the feed stopped returning: ' + kept.slice(0, 12).map((r) => r.t).join(' '))
  const taken = new Set([...have, ...kept.map((r) => r.t)])
  const fromRef = REFERENCE
    .filter((r) => r && r.t && UNIVERSE.has(r.t) && !taken.has(r.t) && r.p > 0)
    .map((r) => ({ ...r, nt: 1, ch: null, carriedForward: true, restoredFrom: 'the committed reference list' }))
  if (fromRef.length) console.log('restored from the reference list ' + fromRef.length + ' names: ' + fromRef.slice(0, 12).map((r) => r.t).join(' '))
  const taken2 = new Set([...taken, ...fromRef.map((r) => r.t)])
  const restored = [...UNIVERSE]
    .filter((id) => !/^EGX/i.test(id) && !taken2.has(id) && !INDEXLIKE.has(id))
    .map(seriesRow)
    .filter(Boolean)
  if (restored.length) console.log('restored from our own series ' + restored.length + ' universe names the feed and the previous file both dropped: ' + restored.slice(0, 12).map((r) => r.t).join(' '))
  return [...rows, ...kept, ...fromRef, ...restored]
}
// The scanner's own mode, read from the same public endpoint our prices come from. An unknown mode counts as delayed.
const sourceDelayed = async () => {
  try {
    const r = await fetch('https://scanner.tradingview.com/egypt/scan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ columns: ['name', 'update_mode'], range: [0, 1] }), signal: AbortSignal.timeout(15000) })
    const j = await r.json()
    const mode = j && j.data && j.data[0] && j.data[0].d && j.data[0].d[1]
    if (!mode) return { delayed: true, mode: null }
    return { delayed: !/^streaming$/i.test(String(mode)), mode: String(mode) }
  } catch { return { delayed: true, mode: null } }
}
try {
  const j = await (await fetch(API + '/api/market', { signal: AbortSignal.timeout(20000) })).json()
  const ok = Array.isArray(j.rows) && j.rows.length >= 250 && j.rows.every((r) => r.t && r.p > 0) && j.rows.some((r) => r.mv === 1) && Array.isArray(j.indices) && j.indices.length
  if (!ok) throw new Error('unexpected shape: rows=' + (j.rows || []).length)
  const src = await sourceDelayed()
  if (j.delayed === false && src.delayed) console.log('delayed flag disagreement: the Worker said delayed:false, the scanner mode is ' + (src.mode || 'unknown') + '; publishing delayed:true so the label stays')
  const rows = await carry(rename(j.rows))
  fs.writeFileSync(OUT, JSON.stringify({ updated: j.updated, delayed: src.delayed, sourceMode: src.mode, indices: j.indices, rows }))
  console.log('market.json from Worker:', rows.length, 'rows (feed ' + j.rows.length + '), mv=1:', rows.filter((r) => r.mv === 1).length, 'nt=1:', rows.filter((r) => r.nt === 1).length, 'delayed:', src.delayed, 'mode:', src.mode)
} catch (e) {
  console.log('WARN keeping fetch-market output:', e.message)
  try {
    const cur = JSON.parse(fs.readFileSync(OUT, 'utf8'))
    const rows = await carry(rename(cur.rows || []))
    const src = await sourceDelayed()
    fs.writeFileSync(OUT, JSON.stringify({ ...cur, delayed: src.delayed, sourceMode: src.mode, rows }))
    console.log('fallback file carried forward to', rows.length, 'rows, delayed:', src.delayed, 'mode:', src.mode)
  } catch (e2) { console.log('WARN carry forward on the fallback file failed:', e2.message) }
}
