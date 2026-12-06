// One sector per stock, from the profile taxonomy, so the market row, the filter chip, the stock page
// and the English label all say the same thing. The feed's own sector column stays in market.json untouched.
import fs from 'fs'

const DATA = process.env.DATA_DIR ? new URL('file://' + process.env.DATA_DIR + '/') : new URL('../public/data/', import.meta.url)
const rd = (u, d) => { try { return JSON.parse(fs.readFileSync(u, 'utf8')) } catch { return d } }
const M = rd(new URL('market.json', DATA), null)
if (!M || !M.rows) { console.log('sectors: market.json missing'); process.exit(0) }

// The merge map and the sourced fixes live in tools/sector-merge.json so the taxonomy is auditable and reversible.
const MERGE = rd(new URL('./sector-merge.json', import.meta.url), { canonical: {}, fix: {}, held: {} })
const CANON = MERGE.canonical || {}, FIX = MERGE.fix || {}, HELD = MERGE.held || {}
const out = {}, missing = [], fixed = [], merged = {}
for (const r of M.rows) {
  const p = rd(new URL('profile/' + r.t + '.json', DATA), null)
  let ar = p && typeof p.sectorAr === 'string' ? p.sectorAr.trim() : ''
  let en = p && typeof p.sector === 'string' ? p.sector.trim() : ''
  let src = (p && p.source) || '', note = ''
  if (ar === 'السوق المصري') { ar = ''; en = ''; note = 'placeholder dropped, not a sector' }
  if (ar && CANON[ar]) { merged[ar] = (merged[ar] || 0) + 1; ar = CANON[ar]; note = 'merged into the canonical label' }
  if (FIX[r.t]) { const f = FIX[r.t]; ar = f.ar; en = f.en; src = f.src; note = f.note; fixed.push(r.t) }
  if (ar || en) out[r.t] = { ar, en, src, note, asOf: (p && p.asOf) || '' }
  else missing.push(r.t)
}
fs.writeFileSync(new URL('sectors.json', DATA), JSON.stringify({ at: new Date().toISOString(), count: Object.keys(out).length, sectors: out, noSector: missing, merge: { canonical: CANON, held: HELD, applied: merged }, fixed }))

const keys = new Set(Object.values(out).map(x => x.ar).filter(Boolean))
const rowKeys = new Set(M.rows.map(r => r.secAr || '').filter(Boolean))
let mismatch = 0
for (const r of M.rows) { const s = out[r.t]; if (s && s.ar && r.secAr !== s.ar) mismatch++ }
console.log('sectors:', Object.keys(out).length, 'stocks with a profile sector,', keys.size, 'distinct sectors,', rowKeys.size, 'on the market rows,', mismatch, 'rows disagree with the profile')
if (missing.length) console.log('no sector anywhere:', missing.join(' '))
