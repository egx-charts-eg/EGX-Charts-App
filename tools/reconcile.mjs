// Daily reconciliation of the two ranked lists against the exchange's own board and two independent public sources.
// The exchange decides. The others are second opinions that catch us when the exchange's own fields contradict each
// other - which is exactly what happened on 2026-12-16, when UNIT's closePrice echoed its prevClose to the tick on a day
// the stock traded to its high. A name the exchange's board contradicts is held out of the list with both values and the
// source recorded, in the same place every other hold lives. A source that only prints five names can add a note but can
// never hold a name the exchange's own snapshot supports. One line per list goes into the served file, so a session in
// which everything matched is visible as a match rather than as an absence of complaints. Main, 2026-12-16 15:57.
import fs from 'node:fs'
const D = new URL('../public/data/', import.meta.url)
const rd = (n, d) => { try { return JSON.parse(fs.readFileSync(new URL(n, D), 'utf8')) } catch { return d } }
const P = rd('prevclose.json', null)
const M = rd('market.json', { rows: [] })
if (!P || !Array.isArray(M.rows) || !M.rows.length) { console.log('reconcile: no data to reconcile'); process.exit(0) }
const TOL = 0.06 // percentage points; below this two sources agree
const parseList = (a) => (Array.isArray(a) ? a : []).map((s) => { const p = String(s).split(' '); return { t: p[0], ch: Number(p[1]) } }).filter((x) => x.t && Number.isFinite(x.ch))
const ours = { gainers: parseList(P.gainers), losers: parseList(P.losers) }
const rowOf = new Map(M.rows.map((r) => [r.t, r]))
const boardOf = (side) => {
  const out = new Map()
  const b = (P.boards && P.boards.main && P.boards.main[side]) || []
  for (const e of b) {
    if (typeof e === 'string') { const p = e.split(' '); if (p[0] && Number.isFinite(Number(p[1]))) out.set(p[0], { chg: Number(p[1]), close: null, name: null }); continue }
    if (e && e.t && Number.isFinite(Number(e.chg))) out.set(e.t, { chg: Number(e.chg), close: Number(e.close), name: e.name })
  }
  return out
}
const board = { gainers: boardOf('gainers'), losers: boardOf('losers') }
const get = async (url, ms) => {
  const ctl = AbortSignal.timeout(ms)
  const r = await fetch(url, { signal: ctl, headers: { 'user-agent': 'TradinGo-EGX-Charts/1.0 (daily reconciliation)', accept: 'text/html' } })
  if (!r.ok) throw new Error('HTTP ' + r.status)
  return r.text()
}
// FoudaLens prints a full per-name gainers and losers list for the session, dated in the page.
const fouda = async () => {
  const h = await get('https://foudalens.com/en/market-today', 20000)
  const day = (h.match(/dateModified":"(\d{4}-\d{2}-\d{2})/) || [])[1] || null
  const grab = (label) => {
    const i = h.indexOf(label)
    if (i < 0) return new Map()
    const seg = h.slice(i, i + 6000)
    const out = new Map()
    const re = /href="\/en\/stock\/([A-Z0-9_.\-]+)"[^>]*>[^<]*<\/a>[\s\S]{0,500}?<bdi[^>]*>([+-]?[\d.]+)%/g
    let m
    while ((m = re.exec(seg)) !== null) { const t = m[1].replace(/\.CA$/i, ''); if (!out.has(t)) out.set(t, Number(m[2])) }
    return out
  }
  return { day, gainers: grab('Top Gainers'), losers: grab('Top Losers') }
}
// Mubasher's closing article prints the indices, the turnover, the breadth and the names it chooses; its per-stock pages
// are client-rendered and were stale on 2026-12-16, so only the article is read and never a per-stock page.
const mub = async () => {
  const idx = await get('https://www.mubasher.info/markets/EGX', 20000)
  const a = idx.match(/news\/(\d{6,})\//g) || []
  if (!a.length) return { article: null, names: new Map(), breadth: null }
  const id = a[0].match(/\d+/)[0]
  const h = await get('https://www.mubasher.info/news/' + id + '/', 20000)
  const txt = h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  const breadth = (txt.match(/(\d+)\s*سهماً[^.]{0,40}?(\d+)\s*سهماً/) || null)
  const names = new Map()
  const re = /([A-Z]{3,5})\s*(?:بنسبة|بـ)?\s*([+-]?[\d.]+)\s*%/g
  let m
  while ((m = re.exec(txt)) !== null) if (!names.has(m[1])) names.set(m[1], Number(m[2]))
  return { article: id, names, breadth: breadth ? { up: Number(breadth[1]), down: Number(breadth[2]) } : null }
}
const held = []
const notes = []
const check = (side) => {
  const rows = ours[side]
  const kept = []
  let matched = 0
  for (const x of rows) {
    const row = rowOf.get(x.t)
    const b = board[side].get(x.t)
    if (b && Math.abs(b.chg - x.ch) > TOL) {
      held.push({ t: x.t, side, ours: x.ch, source: 'exchange board', theirs: b.chg, close: b.close })
      continue
    }
    if (b) matched++
    else notes.push(side + ': ' + x.t + ' is not on the exchange board this session, published on the row alone (' + x.ch + ')')
    kept.push(x)
  }
  return kept
}
const run = async () => {
  const kept = { gainers: check('gainers'), losers: check('losers') }
  let f = { day: null, gainers: new Map(), losers: new Map() }
  let mu = { article: null, names: new Map(), breadth: null }
  try { f = await fouda() } catch (e) { notes.push('foudalens unreadable: ' + String(e.message || e).slice(0, 80)) }
  try { mu = await mub() } catch (e) { notes.push('mubasher unreadable: ' + String(e.message || e).slice(0, 80)) }
  const day = (P.session || '').slice(0, 10)
  if (f.day && day && f.day !== day) notes.push('foudalens is dated ' + f.day + ', not this session ' + day + ', so its per-name numbers were not used')
  const useF = !!(f.day && day && f.day === day)
  let fDisagree = 0
  if (useF) for (const side of ['gainers', 'losers']) for (const x of kept[side]) {
    const v = f[side].get(x.t)
    if (Number.isFinite(v) && Math.abs(v - x.ch) > TOL) { fDisagree++; notes.push('foudalens disagrees on ' + x.t + ' (' + side + '): ours ' + x.ch + ', theirs ' + v + ' - recorded, not held, because the exchange supports ours') }
  }
  if (mu.breadth) notes.push('mubasher breadth ' + mu.breadth.up + ' up / ' + mu.breadth.down + ' down, its own universe')
  const line = (side) => side + ': ' + kept[side].length + ' published, ' + held.filter((h) => h.side === side).length + ' held for disagreement, ' + (useF ? 'checked against foudalens for this session' : 'no independent per-name source for this session') + (mu.article ? ', mubasher article ' + mu.article : ', no mubasher article')
  const rec = { at: new Date().toISOString(), session: P.session || null, tolerance: TOL, held, lines: { gainers: line('gainers'), losers: line('losers') }, notes: notes.slice(0, 40), sources: { exchangeBoard: true, foudalens: useF ? f.day : null, mubasher: mu.article, foudalensDisagreements: fDisagree } }
  console.log('reconcile: ' + rec.lines.gainers)
  console.log('reconcile: ' + rec.lines.losers)
  for (const h of held) console.log('reconcile: held ' + h.t + ' (' + h.side + '): ours ' + h.ours + ' against ' + h.source + ' ' + h.theirs)
  for (const n of rec.notes) console.log('reconcile: note ' + n)
  // It writes its own file by default and touches nothing that publishes. The step that can hold a row out of a list
  // goes into the pipeline only after this output has matched the real lists on a whole session, which is main's rule of
  // 2026-12-16 17:14 after a reorder put a demoted name at the top of the losers. --publish is the explicit opt-in.
  const publish = process.argv.includes('--publish')
  fs.writeFileSync(new URL('reconciliation.json', D), JSON.stringify(rec, null, 1))
  console.log('reconcile: wrote data/reconciliation.json')
  if (!publish) return
  P.reconciliation = rec
  if (held.length) {
    P.heldReasons = P.heldReasons || {}
    P.noPercent = Array.isArray(P.noPercent) ? P.noPercent : []
    for (const h of held) {
      P.heldReasons[h.t] = { kind: 'disagree', reason: 'the exchange board printed ' + h.theirs + '% against our ' + h.ours + '%', values: { ours: h.ours, theirs: h.theirs, close: h.close }, release: 'the exchange board and its snapshot agreeing with our percent' }
      if (!P.noPercent.includes(h.t)) P.noPercent.push(h.t)
    }
    for (const side of ['gainers', 'losers']) P[side] = kept[side].map((x) => x.t + ' ' + x.ch)
  }
  fs.writeFileSync(new URL('prevclose.json', D), JSON.stringify(P))
  console.log('reconcile: written')
}
run().catch((e) => { console.log('reconcile: failed ' + String(e.message || e).slice(0, 120)); process.exit(0) })
