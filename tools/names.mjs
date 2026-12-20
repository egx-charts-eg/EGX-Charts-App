// The name file the app reads for a row's display name.
// It used to be a hand-committed projection of tools/universe.json (9ed79a9, 6 December), so a rename in universe.json
// never reached the page: AMPI was renamed to Novida for Investment and Technology and the site kept printing the old
// name, because nothing ever wrote this file again. It is generated from universe.json on every run now.
// Empty strings stay empty: the app falls back to the feed's name for a row whose universe entry carries no name, so a
// placeholder here would replace a real name with a wrong one.
import fs from 'node:fs'
const TOOLS = new URL('./', import.meta.url)
const OUT = new URL('../public/data/names.json', import.meta.url)
const u = JSON.parse(fs.readFileSync(new URL('universe.json', TOOLS), 'utf8'))
// The listing source writes some sectors two ways, so the same sector reached the page under two names and the filter
// chip split it in two. The merge map in tools/sector-merge.json is the one place that decides the canonical label; it
// is applied here as well as in the profile step, because this file is where a row's sector label comes from.
let CANON = {}
try { CANON = (JSON.parse(fs.readFileSync(new URL('./sector-merge.json', TOOLS), 'utf8')).canonical) || {} } catch { }
const canonSec = (s) => { const v = String(s || '').trim(); if (!v) return ''; if (v === 'السوق المصري') return ''; return CANON[v] || v }
const rows = (Array.isArray(u) ? u : []).map((x) => ({ t: x.id, ar: x.ar || '', en: x.en || '', secAr: canonSec(x.secAr), secEn: x.secEn || '' })).filter((x) => x.t)
fs.writeFileSync(OUT, JSON.stringify(rows))
console.log('names: wrote ' + rows.length + ' names from universe.json')
