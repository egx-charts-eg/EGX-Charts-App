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
const UNIVERSE = (() => { try { return new Set(JSON.parse(fs.readFileSync(new URL('./universe.json', import.meta.url), 'utf8')).map((u) => u.id)) } catch { return new Set() } })()
// The previous build's rows, read from the committed file so this run's own writes cannot hide them.
const previousRows = () => {
  try { return JSON.parse(execSync('git show HEAD:public/data/market.json', { maxBuffer: 64 * 1024 * 1024, encoding: 'utf8' })).rows || [] } catch { return [] }
}
const carry = (rows) => {
  const have = new Set(rows.map((r) => r && r.t).filter(Boolean))
  const kept = previousRows()
    .filter((r) => r && r.t && UNIVERSE.has(r.t) && !have.has(r.t) && r.p > 0)
    .map((r) => ({ ...r, nt: 1, ch: null, carriedForward: true }))
  if (kept.length) console.log('carried forward ' + kept.length + ' names the feed stopped returning: ' + kept.slice(0, 12).map((r) => r.t).join(' '))
  return [...rows, ...kept]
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
  const rows = carry(j.rows)
  fs.writeFileSync(OUT, JSON.stringify({ updated: j.updated, delayed: src.delayed, sourceMode: src.mode, indices: j.indices, rows }))
  console.log('market.json from Worker:', rows.length, 'rows (feed ' + j.rows.length + '), mv=1:', rows.filter((r) => r.mv === 1).length, 'nt=1:', rows.filter((r) => r.nt === 1).length, 'delayed:', src.delayed, 'mode:', src.mode)
} catch (e) {
  console.log('WARN keeping fetch-market output:', e.message)
  try {
    const cur = JSON.parse(fs.readFileSync(OUT, 'utf8'))
    const rows = carry(cur.rows || [])
    const src = await sourceDelayed()
    fs.writeFileSync(OUT, JSON.stringify({ ...cur, delayed: src.delayed, sourceMode: src.mode, rows }))
    console.log('fallback file carried forward to', rows.length, 'rows, delayed:', src.delayed, 'mode:', src.mode)
  } catch (e2) { console.log('WARN carry forward on the fallback file failed:', e2.message) }
}
