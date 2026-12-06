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
  if (ar === 'السوق المصري' || en === 'Egyptian Market') { ar = ''; en = ''; note = 'placeholder dropped, not a sector' }
  const wasRaw = p && typeof p.sectorOriginal === 'string' ? p.sectorOriginal : ''
  if (wasRaw) merged[wasRaw] = (merged[wasRaw] || 0) + 1
  if (ar && CANON[ar]) { merged[ar] = (merged[ar] || 0) + 1; ar = CANON[ar]; note = 'merged into the canonical label' }
  else if (wasRaw) note = 'merged into the canonical label when the profile was built'
  if (FIX[r.t]) { const f = FIX[r.t]; ar = f.ar; en = f.en; src = f.src; note = f.note; fixed.push(r.t) }
  if (ar || en) out[r.t] = { ar, en, src, note, asOf: (p && p.asOf) || '' }
  else missing.push(r.t)
}
// The market row is what the filter chip and the row label read. Write the canonical label into it, and clear the
// feed's placeholder, so the row, the chip and the stock page cannot disagree.
let rowFixed = 0
for (const r of M.rows) {
  const s2 = out[r.t]
  const ar = s2 && s2.ar ? s2.ar : null
  const en = s2 && s2.en ? s2.en : null
  if (r.secAr !== ar || (r.sec && r.sec !== en)) rowFixed++
  r.secAr = ar
  r.sec = en
}
fs.writeFileSync(new URL('market.json', DATA), JSON.stringify(M))
console.log('sectors: market rows rewritten with the canonical label:', rowFixed)
fs.writeFileSync(new URL('sectors.json', DATA), JSON.stringify({ at: new Date().toISOString(), count: Object.keys(out).length, sectors: out, noSector: missing, merge: { canonical: CANON, held: HELD, applied: merged, none: MERGE.none || {} }, fixed }))

const keys = new Set(Object.values(out).map(x => x.ar).filter(Boolean))
// The stock page shows the profile sector and the filter chip shows sectors.json. Count the rows where those
// two disagree, which is the number that has to be zero: a page may not contradict its own filter.
let mismatch = 0
for (const r of M.rows) {
  const s = out[r.t]; if (!s || !s.ar) continue
  const p2 = rd(new URL('profile/' + r.t + '.json', DATA), null)
  const par = p2 && typeof p2.sectorAr === 'string' ? p2.sectorAr.trim() : ''
  if (par && par !== s.ar) mismatch++
}
console.log('sectors:', Object.keys(out).length, 'stocks with a sector,', keys.size, 'distinct sectors,', mismatch, 'rows where the stock page and the chip disagree')
if (missing.length) console.log('no sector anywhere:', missing.join(' '))
