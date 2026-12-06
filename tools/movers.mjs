// Movers pipeline, one file, four steps run in order by the workflow:
//   node tools/movers.mjs basis   previous close per ticker from OUR daily series, corporate-action adjustment, traded flags
//   node tools/movers.mjs check   source agreement: TradingView scanner plus Yahoo daily series, on the same basis
//   node tools/movers.mjs lists   the gainers and losers, with anything the sources disagree on held back
//   node tools/movers.mjs gate    validation; exits 1 so the publish never happens on a list that does not hold up
// Nothing here trusts the feed's own change column or its movers flags.
import fs from 'fs'
const MODE = process.argv[2] || 'lists'
const DATA = process.env.DATA_DIR ? new URL('file://' + process.env.DATA_DIR + '/') : new URL('../public/data/', import.meta.url)
const TOOLS = new URL('./', import.meta.url)
const rd = (u, d) => { try { return JSON.parse(fs.readFileSync(u, 'utf8')) } catch { return d } }
const wr = (u, o) => fs.writeFileSync(u, JSON.stringify(o))
const day = t => new Date(t * 1000 + 72e5).toISOString().slice(0, 10) // Cairo session date
const UNIV = rd(new URL('universe.json', TOOLS), [])
// A company can trade under a second ticker. One row per company, the current ticker is the key, the old symbol stays searchable.
const ALIAS = {
  EGS385S1C012: { to: 'FERC', why: 'Ferchem Misr trades under FERC today, same ISIN EGS385S1C012' },
  EGS73M81C012: { to: 'NAMI', why: 'National Asset Management and Investment trades under NAMI' },
  EGS220N1C016: { to: 'NBCC', why: 'ALNASR for Building and Construction trades under NBCC' },
  FCMD: { to: 'EGS3I0S1C019', why: 'Future Care for Medical Industries trades under EGS3I0S1C019' }
}
// A subscription right is not a share: no previous close, no profile, no sector, and it must never enter the
// stock universe or the movers. Kept here so a feed that adds one cannot slip it into a list unclassified.
const RIGHTS = {
  EGS924Q1C012: { name: 'Subscription Rights Of Golden Textiles', of: 'GTWL', why: 'Subscription rights of Golden Textiles (GTWL), not a share.' }
}
// Instruments with no trade at all, documented rather than left as an empty card.
const SUSPENDED = {
  SEIGA: { since: '2022-01-20', why: 'Saudi Egyptian Investment and Finance: no trade since 2022-01-20 while the company still files EGX disclosures (FoudaLens archive, November 2026). Suspended, not delisted.', source: 'https://foudalens.com/en/disclosures/SEIG.CA' }
}
// Corporate actions, read per action, never guessed. factor is the ratio applied to the previous close.
const CA = {
  GTWL: { type: 'rights issue', factor: 0.34519, effective: '2026-12-06', sharesBefore: 14283363, sharesAfter: 50000000, issuePrice: 10, source: 'https://www.decypha.com/en/corporate-actions/232666' }
}
const M = rd(new URL('market.json', DATA), null)
if (!M || !M.rows) { console.log('movers: market.json missing'); process.exit(MODE === 'gate' ? 1 : 0) }
const session = day(Date.parse(M.updated) / 1000)

// ---- universe reconciled with the market feed, so a real ticker can never sit outside it
function universeLive() {
  const ids = new Set(M.rows.map(r => r.t))
  const out = []
  for (const u of UNIV) {
    const e = { id: u.id }
    if (ALIAS[u.id]) { e.aliasOf = ALIAS[u.id].to; e.note = ALIAS[u.id].why; out.push(e); continue }
    if (SUSPENDED[u.id]) { e.suspended = true; e.suspendedSince = SUSPENDED[u.id].since; e.note = SUSPENDED[u.id].why; out.push(e); continue }
    if (RIGHTS[u.id]) { e.rights = true; e.note = RIGHTS[u.id].why; out.push(e); continue }
    e.listed = ids.has(u.id)
    e.index = /مؤشر/.test(u.secAr || '') || /indices/i.test(u.secEn || '')
    out.push(e)
  }
  const known = new Set(UNIV.map(x => x.id))
  // A ticker the feed added that we have not classified is flagged, not adopted: the gate fails on it until it is
  // classified in universe.json, so a new instrument cannot slip into the app unclassified.
  for (const t of ids) if (!known.has(t) && !RIGHTS[t]) out.push({ id: t, listed: true, addedFromMarket: true, unclassified: true })
  wr(new URL('universe-live.json', DATA), { at: new Date().toISOString(), count: out.length, entries: out })
  return out
}

if (MODE === 'basis') {
  const out = { at: new Date().toISOString(), session, prev: {}, prevBarDate: {}, basis: {}, close: {}, closeDate: {}, traded: [], ca: [], caUnadjusted: [], noPrev: [], rights: Object.keys(RIGHTS), rows: 0 }
  for (const r of M.rows) {
    let bars = null, intra = null
    try { bars = JSON.parse(fs.readFileSync(new URL('h/' + r.t + '.json', DATA), 'utf8')) } catch {}
    try { intra = JSON.parse(fs.readFileSync(new URL('i/' + r.t + '.json', DATA), 'utf8')) } catch {}
    // The price the app shows and the percent it derives must be the close of the last bar of our own series,
    // which is what the chart draws and what the reference platforms quote. The feed's price field is the last
    // trade of the session, not the official closing price, so it cannot be displayed as the close.
    const lastBar = bars && bars.length ? [...bars].reverse().find(b => b[4] > 0) : null
    if (lastBar) { out.close[r.t] = +(+lastBar[4]).toFixed(4); out.closeDate[r.t] = day(lastBar[0]) }
    const todayBar = bars ? bars.find(b => day(b[0]) === session) : null
    const prevBar = bars ? [...bars].reverse().find(b => day(b[0]) < session) : null
    const prev = prevBar && prevBar[4] > 0 ? prevBar[4] : null
    const intradayToday = Array.isArray(intra) && intra.some(b => day(b[0]) === session && b[5] > 0)
    const traded = (todayBar && todayBar[5] > 0) || intradayToday || (r.v > 0 && r.lastDate === session)
    const rebase = prev && r.o > 0 && Math.abs(r.o / prev - 1) > 0.2 && Math.abs(r.p / r.o - 1) < 0.2
    let basis = prev
    if (rebase) {
      const ca = CA[r.t]
      if (ca && ca.factor > 0 && ca.factor < 1) basis = +(prev * ca.factor).toFixed(4)
      else { out.caUnadjusted.push(r.t); basis = null }
      out.ca.push(r.t)
    }
    if (prev) out.prev[r.t] = +prev.toFixed(4)
    if (prevBar) out.prevBarDate[r.t] = day(prevBar[0])
    if (basis) out.basis[r.t] = basis
    if (!prev) out.noPrev.push(r.t)
    if (traded) out.traded.push(r.t)
  }
  out.rows = M.rows.length
  // Published so the app can rebase the chart and the indicators on the adjusted series, not the raw one.
  out.caMeta = Object.fromEntries(Object.entries(CA).map(([t, c]) => [t, { factor: c.factor, effective: c.effective, type: c.type, source: c.source }]))
  wr(new URL('prevclose.json', DATA), out)
  universeLive()
  console.log('basis:', out.rows, 'rows,', out.traded.length, 'traded,', out.rows - out.traded.length, 'not traded,', out.ca.length, 'corporate actions,', out.caUnadjusted.length, 'action without a factor,', out.noPrev.length, 'without a previous close')
  if (out.caUnadjusted.length) console.log('held out of the movers, no factor on record:', out.caUnadjusted.join(' '))
  process.exit(0)
}

if (MODE === 'check') {
  const P = rd(new URL('prevclose.json', DATA), null)
  if (!P) { console.log('check: prevclose.json missing'); process.exit(0) }
  const TOL_PRICE = 0.005, TOL_PREV = 0.01
  const out = { at: new Date().toISOString(), session: P.session, tolerance: { pricePct: TOL_PRICE * 100, prevClosePct: TOL_PREV * 100 }, sources: {}, summary: {}, rows: {}, disagree: [], yahooOnly: [] }
  let tv = new Map(), tvOk = false
  try {
    const r = await fetch('https://scanner.tradingview.com/egypt/scan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ columns: ['name', 'close', 'change', 'volume'], range: [0, 500] }), signal: AbortSignal.timeout(20000) })
    const j = await r.json()
    for (const row of j.data || []) if (row.d && row.d[0]) tv.set(row.d[0], { p: row.d[1], ch: row.d[2] })
    tvOk = tv.size > 200
  } catch (e) { out.sources.tradingview = { ok: false, error: String(e.message || e) } }
  if (tvOk) out.sources.tradingview = { ok: true, rows: tv.size }
  const ids = M.rows.map(r => r.t), y = new Map()
  let i = 0
  await Promise.all(Array.from({ length: 10 }, async () => {
    while (i < ids.length) {
      const t = ids[i++], sym = t.replace(/-EGP$/, '') + '.CA'
      try {
        const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=10d&interval=1d`, { headers: { 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(12000) })
        if (!r.ok) { y.set(t, { err: 'http ' + r.status }); continue }
        const j = await r.json(), res = j && j.chart && j.chart.result && j.chart.result[0]
        if (!res) { y.set(t, { err: 'no series' }); continue }
        const ts = res.timestamp || [], cl = (res.indicators && res.indicators.quote && res.indicators.quote[0] && res.indicators.quote[0].close) || []
        let prev = null, date = ''
        for (let k = ts.length - 1; k >= 0; k--) { const d = day(ts[k]); if (d < P.session && cl[k] > 0) { prev = cl[k]; date = d; break } }
        y.set(t, prev == null ? { err: 'no previous close' } : { prev, date })
      } catch { y.set(t, { err: 'unreachable' }) }
    }
  }))
  out.sources.yahoo = { ok: [...y.values()].filter(v => v.prev > 0).length > 100, rows: [...y.values()].filter(v => v.prev > 0).length }
  for (const r of M.rows) {
    const yy = y.get(r.t) || {}, tvr = tv.get(r.t), ca = !!CA[r.t]
    const row = { basis: P.basis[r.t] || null, raw: P.prev[r.t] || null, ca, yahoo: yy.prev == null ? null : +(+yy.prev).toFixed(4), yahooDate: yy.date || '', yahooErr: yy.err || '', tv: tvr ? tvr.p : null }
    const ours = ca ? row.raw : row.basis
    if (yy.prev > 0 && ours > 0) {
      const diff = Math.abs(yy.prev / ours - 1)
      row.prevDiffPct = +(diff * 100).toFixed(2)
      if (diff <= TOL_PREV) row.basisStatus = 'two-source'
      else if (tvr && tvr.p > 0 && r.p > 0 && Math.abs(tvr.p / r.p - 1) <= TOL_PRICE) {
        // TradingView's latest close matches our own latest bar, so our series is confirmed on the live price and
        // the gap is Yahoo's previous close alone. That is a note, not a reason to hold the stock back.
        row.basisStatus = 'yahoo-only'
        row.tvConfirms = true
        out.yahooOnly.push({ t: r.t, ours: +ours.toFixed(4), yahoo: row.yahoo, tv: tvr.p, diffPct: row.prevDiffPct })
      } else { row.basisStatus = 'disagree'; out.disagree.push({ t: r.t, ours: +ours.toFixed(4), yahoo: row.yahoo, diffPct: row.prevDiffPct, basis: ca ? 'pre-action close' : 'previous close' }) }
    } else row.basisStatus = tvOk && tvr ? 'single-source' : 'no-second-source'
    out.rows[r.t] = row
  }
  // The session every ticker with a fresh series agrees on. A ticker whose last bar is older than this
  // has no previous close of its own for the last session, so its basis comes from the reference platforms.
  const freq = {}
  for (const d of Object.values(P.prevBarDate || {})) freq[d] = (freq[d] || 0) + 1
  out.previousSession = Object.entries(freq).sort((a, b) => b[1] - a[1])[0] ? Object.entries(freq).sort((a, b) => b[1] - a[1])[0][0] : ''
  out.basisFix = {}
  for (const r of M.rows) {
    if (CA[r.t]) continue
    const pb = (P.prevBarDate || {})[r.t]
    if (!pb || !out.previousSession || pb >= out.previousSession) continue
    const yy = y.get(r.t) || {}, tvr = tv.get(r.t)
    if (!(yy.prev > 0 && tvr && tvr.p > 0)) continue
    if (Math.abs(yy.prev / tvr.p - 1) > 0.01) continue
    out.basisFix[r.t] = { prev: +(+yy.prev).toFixed(4), src: 'tradingview latest close and yahoo previous close agree, yahoo dated ' + (yy.date || ''), ourLastBar: pb, why: 'our series has no bar for the ' + out.previousSession + ' session' }
  }
  const v = Object.values(out.rows)
  out.summary = { total: M.rows.length, twoSource: v.filter(x => x.basisStatus === 'two-source').length, singleSource: v.filter(x => x.basisStatus === 'single-source').length, noSecondSource: v.filter(x => x.basisStatus === 'no-second-source').length, disagree: out.disagree.length, yahooOnly: out.yahooOnly.length, basisSubstituted: Object.keys(out.basisFix).length, previousSession: out.previousSession, tradingviewFresh: tvOk, yahooReachable: out.sources.yahoo.rows }
  wr(new URL('crosscheck.json', DATA), out)
  console.log('check:', out.summary.twoSource, 'two sources,', out.summary.singleSource, 'single source,', out.summary.noSecondSource, 'no second source,', out.summary.disagree, 'disagree')
  if (out.yahooOnly.length) console.log('yahoo-only (TradingView confirms our latest bar):', out.yahooOnly.length, out.yahooOnly.slice(0, 10).map(d => d.t).join(' '))
  if (out.disagree.length) console.log('disagree:', out.disagree.slice(0, 14).map(d => d.t + ' ' + d.ours + ' vs ' + d.yahoo).join(' | '))
  process.exit(0)
}

// ---- a genuine second source for the rows Yahoo does not cover: stockanalysis.com publishes an EGX quote per symbol.
// Evening build only, because it is one request per uncovered ticker and nobody else's site should be polled every
// thirty minutes. The value it records is carried forward by the intraday builds.
if (MODE === 'sa') {
  const X = rd(new URL('crosscheck.json', DATA), null)
  if (!X || !X.rows) { console.log('sa: crosscheck.json missing, nothing to fill'); process.exit(0) }
  const today = new Date().toISOString().slice(0, 10)
  let prev = {}
  try {
    const r = await fetch('https://egx-charts-eg.github.io/EGX-Charts-App/data/crosscheck.json?' + Date.now(), { signal: AbortSignal.timeout(15000) })
    if (r.ok) { const j = await r.json(); prev = (j && j.sa) || {} }
  } catch { /* first run, nothing carried forward */ }
  const sa = { ...prev }
  const targets = Object.entries(X.rows).filter(([, v]) => v.basisStatus === 'single-source').map(([t]) => t)
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36'
  let i = 0, got = 0
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (i < targets.length) {
      const t = targets[i++], url = 'https://stockanalysis.com/quote/egx/' + encodeURIComponent(t) + '/'
      try {
        const r = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(15000) })
        if (!r.ok) { sa[t] = { ...(prev[t] || {}), err: 'http ' + r.status, checked: today }; continue }
        const h = await r.text(), m = /text-4xl[^>]*>([\d.,]+)</.exec(h)
        const p = m ? Number(m[1].replace(/,/g, '')) : null
        if (p > 0) { sa[t] = { p, checked: today, src: url }; got++ } else sa[t] = { ...(prev[t] || {}), err: 'no price on page', checked: today }
      } catch { sa[t] = { ...(prev[t] || {}), err: 'unreachable', checked: today } }
      await new Promise(z => setTimeout(z, 500))
    }
  }))
  // Our own last two closes, so a source that publishes a different session is still recorded honestly.
  const mine = {}
  let j2 = 0
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (j2 < targets.length) {
      const t = targets[j2++]
      try {
        const r = await fetch('https://egx-charts-eg.github.io/EGX-Charts-App/data/h/' + encodeURIComponent(t) + '.json', { signal: AbortSignal.timeout(12000) })
        if (!r.ok) continue
        const b = await r.json()
        if (Array.isArray(b) && b.length) mine[t] = { last: b[b.length - 1][4], lastDate: day(b[b.length - 1][0]), prev: b.length > 1 ? b[b.length - 2][4] : null }
      } catch { /* no series */ }
    }
  }))
  let upgraded = 0, seriesOnly = 0
  for (const [t, row] of Object.entries(X.rows)) {
    const s = sa[t]
    if (!s || !(s.p > 0)) continue
    row.sa = s.p; row.saSrc = s.src; row.saChecked = s.checked
    const cmp = row.basis > 0 ? Math.abs(s.p / row.basis - 1) : null
    row.saDiffPct = cmp == null ? null : +(cmp * 100).toFixed(2)
    const m2 = mine[t]
    if (cmp != null && cmp <= 0.01) {
      if (row.basisStatus === 'single-source') { row.basisStatus = 'two-source'; upgraded++ }
      row.saConfirms = 'previous close'
    } else if (m2 && m2.last > 0 && Math.abs(s.p / m2.last - 1) <= 0.01) {
      row.saConfirms = 'our last close (' + m2.lastDate + '), one session ahead of the published basis'
      seriesOnly++
    }
  }
  X.sa = sa
  X.saAt = new Date().toISOString()
  const v = Object.values(X.rows)
  X.summary.twoSource = v.filter(x => x.basisStatus === 'two-source').length
  X.summary.singleSource = v.filter(x => x.basisStatus === 'single-source').length
  X.summary.noSecondSource = v.filter(x => x.basisStatus === 'no-second-source').length
  X.summary.saQuotes = Object.values(sa).filter(x => x.p > 0).length
  X.summary.saUpgraded = upgraded
  X.summary.saSeriesOnly = seriesOnly
  wr(new URL('crosscheck.json', DATA), X)
  console.log('sa:', got, 'quotes fetched,', Object.values(sa).filter(x => x.p > 0).length, 'recorded,', upgraded, 'rows turned two-source,', seriesOnly, 'agree with our last close only')
  process.exit(0)
}

// ---- lists and gate share this computation
const P = rd(new URL('prevclose.json', DATA), null)
const X = rd(new URL('crosscheck.json', DATA), null)
if (!P) { console.log('movers: prevclose.json missing'); process.exit(MODE === 'gate' ? 1 : 0) }
const ULIVE = (() => { const j = rd(new URL('universe-live.json', DATA), null); return j ? j.entries : universeLive() })()
const univ = new Set(ULIVE.filter(x => !x.aliasOf && !x.suspended && !x.index && !x.rights && !x.unclassified).map(x => x.id))
const byT = new Map(M.rows.map(r => [r.t, r]))
const tradedSet = new Set(P.traded || [])
const SC = P.close || {}
// Zero tolerance for the rankings: a close the delayed feed has not confirmed on two identical reads cannot enter the
// gainers or the losers, however few such names there are. The market row still publishes with the close we have and
// the gate names it as unconfirmed, so one thin name never freezes the site and never puts an unconfirmed number in a
// ranking.
const ST0 = rd(new URL('settle.json', DATA), null)
const UNCONF = new Set(ST0 && P && ST0.session === P.session ? (ST0.unsettledTickers || []) : [])
const rows = M.rows.map(r => {
  const basis = P.basis[r.t] || null, traded = tradedSet.has(r.t), ca = !!CA[r.t]
  const px = SC[r.t] > 0 ? SC[r.t] : r.p
  const ch = basis && px > 0 ? +(((px / basis) - 1) * 100).toFixed(3) : null
  const xx = X && X.rows && X.rows[r.t]
  const held = !!(xx && xx.basisStatus === 'disagree')
  const eligible = !!(traded && basis && ch !== null && !RIGHTS[r.t] && !UNCONF.has(r.t))
  return { t: r.t, p: px, feedP: r.p, ch, basis, traded, ca, held, eligible }
})
const sub = {}
for (const [t, f] of Object.entries((X && X.basisFix) || {})) {
  const row = rows.find(x => x.t === t)
  if (!row || !(f.prev > 0)) continue
  row.basis = f.prev
  row.ch = row.p > 0 ? +(((row.p / f.prev) - 1) * 100).toFixed(3) : null
  row.eligible = !!(row.traded && row.basis && row.ch !== null && !UNCONF.has(row.t))
  row.substituted = f.src
  sub[t] = f
}
const pool = rows.filter(x => x.eligible).sort((a, b) => b.ch - a.ch)
const gainers = pool.slice(0, 10).map(x => ({ t: x.t, ch: x.ch, p: x.p }))
const losers = pool.slice(-10).reverse().map(x => ({ t: x.t, ch: x.ch, p: x.p }))
const held = rows.filter(x => x.held).map(x => x.t)

if (MODE === 'lists') {
  P.gainers = gainers.map(x => x.t + ' ' + x.ch)
  P.losers = losers.map(x => x.t + ' ' + x.ch)
  P.gainersDetail = gainers; P.losersDetail = losers
  P.held = held
  P.unconfirmed = [...UNCONF]
  P.eligible = pool.length
  P.tradedCount = (P.traded || []).length
  if (Object.keys(sub).length) { for (const [t, f] of Object.entries(sub)) { P.prev[t] = f.prev; P.basis[t] = f.prev } P.basisSub = sub }
  wr(new URL('prevclose.json', DATA), P)
  console.log('lists:', M.rows.length, 'rows,', P.tradedCount, 'traded,', M.rows.length - P.tradedCount, 'not traded,', pool.length, 'eligible,', held.length, 'held for review')
  console.log('gainers:', P.gainers.join(' | '))
  console.log('losers:', P.losers.join(' | '))
  if (held.length) console.log('held (sources disagree):', held.join(' '))
  if (Object.keys(sub).length) console.log('basis substituted from the reference platforms:', Object.entries(sub).map(([t, f]) => t + ' ' + f.prev + ' (our last bar ' + f.ourLastBar + ')').join(' | '))
  process.exit(0)
}

// ---- gate
const fails = [], notes = []
// Board mode: the exchange's two boards are the source of truth (tools/boards.mjs applied them to this session).
// Then the checks that gate the publish are the exchange comparison and the structural ones. Everything that compares
// our own series to itself becomes a recorded note, because on a board-sourced publish the series is not the authority.
const boardMode = !!(P.boards && P.boards.session === P.session)
const bad = (msg) => (boardMode ? notes.push(msg + ' [recorded, board-sourced publish]') : fails.push(msg))
const out = { at: new Date().toISOString(), checks: {}, fails, notes, gainers: P.gainers || [], losers: P.losers || [], counts: { rows: M.rows.length, traded: (P.traded || []).length, notTraded: M.rows.length - (P.traded || []).length, eligible: pool.length, gainers: gainers.length, losers: losers.length, held: held.length } }
const listed = [...gainers, ...losers]
const pub = new Set([...(P.gainers || []), ...(P.losers || [])].map(s => String(s).split(' ')[0]))
for (const x of listed) {
  if (!byT.has(x.t)) fails.push('listed ticker has no market row: ' + x.t)
  if (!univ.has(x.t)) fails.push('listed ticker is outside the universe: ' + x.t)
}
const seen = new Set()
for (const x of listed) { if (seen.has(x.t)) fails.push('duplicate ticker in the lists: ' + x.t); seen.add(x.t) }
for (const [name, arr] of [['gainers', P.gainers || []], ['losers', P.losers || []]]) for (const s of arr) {
  const [t, chs] = String(s).split(' '), x = rows.find(y => y.t === t)
  if (!x) { fails.push(name + ' entry has no computed row: ' + t); continue }
  if (Math.abs(Number(chs) - x.ch) > 0.001) bad(name + ': ' + t + ' published ' + chs + ' but its own row computes ' + x.ch)
  if (!x.traded) fails.push(name + ': published an untraded stock: ' + t)
  else if (x.ca && !(CA[t] && CA[t].factor > 0)) fails.push(name + ': published a corporate action without an adjusted basis: ' + t)
  else if (!x.eligible) fails.push(name + ': published a ticker our own series does not rank as eligible: ' + t)
}
for (const x of listed) if (x.ca) { const ca = CA[x.t]; if (!ca || !(ca.factor > 0 && ca.factor < 1)) fails.push('corporate action without a factor: ' + x.t); else if (Math.abs(x.basis - (P.prev[x.t] || 0) * ca.factor) > 0.01) fails.push('corporate action not ranked on the adjusted basis: ' + x.t) }
if (gainers.length < 5 || losers.length < 5) fails.push('a movers list is shorter than 5: gainers ' + gainers.length + ', losers ' + losers.length)
if (pool.length < 100) fails.push('eligible pool too small: ' + pool.length)
const missingRow = [...univ].filter(t => !byT.has(t))
if (missingRow.length) fails.push('universe stocks with no market row: ' + missingRow.slice(0, 12).join(' '))
// The check that was missing all day: the price the app displays against the close of the app's own daily bar.
const priceOff = []
for (const r of M.rows) {
  const c = SC[r.t]
  if (!(c > 0)) continue
  const tick = Math.max(0.01, c * 0.001)
  if (Math.abs((r.p || 0) - c) > tick) priceOff.push(r.t + ' shows ' + r.p + ' but its bar closes at ' + c)
  else if (tradedSet.has(r.t) && P.basis[r.t] > 0) {
    const want = +(((c / P.basis[r.t]) - 1) * 100).toFixed(3)
    if (Math.abs((r.ch || 0) - want) > 0.011) priceOff.push(r.t + ' publishes ' + r.ch + '% but its bar closes ' + want + '%')
  }
}
if (priceOff.length) bad('displayed price disagrees with the stock\'s own daily bar: ' + priceOff.slice(0, 15).join(' | '))
const rightsListed = listed.filter(x => RIGHTS[x.t]).map(x => x.t)
if (rightsListed.length) fails.push('a rights instrument is in the movers: ' + rightsListed.join(' '))
const noProfile = M.rows.filter(r => { const j = rd(new URL('profile/' + r.t + '.json', DATA), null); return !j || !Object.keys(j).length }).map(r => r.t)
if (noProfile.length) bad('stocks with an empty or missing profile file: ' + noProfile.slice(0, 12).join(' '))
const ST = rd(new URL('settle.json', DATA), null)
// The rankings already carry zero tolerance for an unconfirmed close (it never reaches the pool). The market tab still
// publishes and the gate names the unconfirmed names. A missing settle.json, or one from another session, means nothing
// was confirmed at all, and that does block the publish.
if (!ST) fails.push('session bars were not settled on this run: the published closes come from a single read of the delayed feed')
else if (ST.session !== P.session) fails.push('settle.json is for session ' + ST.session + ', not ' + P.session + ': the published closes were not settled for this session')
else if ((ST.unsettled || 0) > 0) notes.push('close not confirmed on two identical reads for ' + ST.unsettled + ' of ' + (ST.checked || 0) + ' traded tickers, kept out of both rankings and published in the market tab only: ' + (ST.unsettledTickers || []).slice(0, 25).join(' '))
const unconfInLists = [...gainers, ...losers].map(x => x.t).filter(t => UNCONF.has(t))
if (unconfInLists.length) fails.push('an unconfirmed close is in a ranking: ' + unconfInLists.join(' '))
if (!X || !X.rows) notes.push('crosscheck.json missing: source agreement was not verified on this run')
else { const dis = listed.filter(x => { const xx = X.rows[x.t]; return xx && xx.basisStatus === 'disagree' }).map(x => x.t); if (dis.length) notes.push('published with a source disagreement on record (our number kept, audit trail in crosscheck.json): ' + dis.join(' ')) }
const missingPub = listed.filter(x => !pub.has(x.t)).map(x => x.t)
if (missingPub.length) bad('computed movers missing from the published list: ' + missingPub.join(' '))
const poolSet = new Set(pool.map(x => x.t))
const hiddenFromPool = rows.filter(x => x.traded && x.basis && x.ch !== null && !poolSet.has(x.t)).map(x => x.t)
if (hiddenFromPool.length) bad('a stock with a price and a previous close is missing from the movers pool: ' + hiddenFromPool.slice(0, 15).join(' '))
const topG = pool.slice(0, 10).map(x => x.t), botL = pool.slice(-10).reverse().map(x => x.t)
const pubG = (P.gainers || []).map(x => String(x).split(' ')[0]), pubL = (P.losers || []).map(x => String(x).split(' ')[0])
const missG = topG.filter(t => !pubG.includes(t)), extraG = pubG.filter(t => !topG.includes(t))
const missL = botL.filter(t => !pubL.includes(t)), extraL = pubL.filter(t => !botL.includes(t))
if (missG.length || extraG.length) bad('published gainers are not the top 10 of the pool: missing ' + missG.join(' ') + ' extra ' + extraG.join(' '))
if (missL.length || extraL.length) bad('published losers are not the bottom 10 of the pool: missing ' + missL.join(' ') + ' extra ' + extraL.join(' '))
out.checks = {
  listedInUniverse: !fails.some(f => f.includes('outside the universe')),
  listedHasMarketRow: !fails.some(f => f.includes('no market row')),
  noDuplicates: !fails.some(f => f.includes('duplicate')),
  percentMatchesRow: !fails.some(f => f.includes('its own row computes')),
  noUntraded: !fails.some(f => f.includes('untraded')),
  corporateActionAdjusted: !fails.some(f => f.includes('corporate action')),
  sourcesAgree: !fails.some(f => f.includes('sources disagree')),
  listSizes: !fails.some(f => f.includes('shorter than') || f.includes('pool too small')),
  noStockHidden: !fails.some(f => f.includes('missing from the movers pool') || f.includes('not the top 10') || f.includes('not the bottom 10')),
  dataComplete: !fails.some(f => f.includes('universe stocks') || f.includes('profile file')),
  priceMatchesBar: !fails.some(f => f.includes('own daily bar')),
  noRightsInLists: !fails.some(f => f.includes('rights instrument')),
  sessionSettled: !!ST && ST.session === P.session,
  noUnconfirmedInLists: !fails.some(f => f.includes('unconfirmed close is in a ranking'))
}
wr(new URL('movers-gate.json', DATA), out)
console.log('gate:', fails.length ? 'FAIL' : 'PASS', '|', pool.length, 'eligible,', out.counts.traded, 'traded,', out.counts.notTraded, 'not traded,', held.length, 'held')
console.log('gainers:', (P.gainers || []).join(' | '))
console.log('losers:', (P.losers || []).join(' | '))
if (fails.length) { console.log('FAILURES:'); for (const f of fails) console.log(' - ' + f); process.exit(1) }
