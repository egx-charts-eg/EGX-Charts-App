// Copies the Worker's market snapshot (same TradingView-based logic, flags mv/nt/ca) into the Pages fallback file.
// Fail-soft: keeps the file written by fetch-market.mjs if the Worker is unreachable or looks wrong.
import fs from 'fs'
const API = process.env.VITE_API_BASE || 'https://egx-market-api.g9mqqm.workers.dev'
const OUT = new URL('../public/data/market.json', import.meta.url)
try {
  const j = await (await fetch(API + '/api/market', { signal: AbortSignal.timeout(20000) })).json()
  const ok = Array.isArray(j.rows) && j.rows.length >= 250 && j.rows.every(r => r.t && r.p > 0) && j.rows.some(r => r.mv === 1) && Array.isArray(j.indices) && j.indices.length
  if (!ok) throw new Error('unexpected shape: rows=' + (j.rows || []).length)
  fs.writeFileSync(OUT, JSON.stringify({ updated: j.updated, delayed: j.delayed !== false, indices: j.indices, rows: j.rows }))
  console.log('market.json from Worker:', j.rows.length, 'rows, mv=1:', j.rows.filter(r => r.mv === 1).length, 'nt=1:', j.rows.filter(r => r.nt === 1).length)
} catch (e) { console.log('WARN keeping fetch-market output:', e.message) }
