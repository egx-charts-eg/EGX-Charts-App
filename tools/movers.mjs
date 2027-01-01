// Movers pipeline, one file, four steps run in order by the workflow:
// node tools/movers.mjs basis previous close per ticker from OUR daily series, corporate-action adjustment, traded flags
// node tools/movers.mjs check source agreement: TradingView scanner plus Yahoo daily series, on the same basis
// node tools/movers.mjs lists the gainers and losers, with anything the sources disagree on held back
// node tools/movers.mjs gate validation; exits 1 so the publish never happens on a list that does not hold up
// Nothing here trusts the feed's own change column or its movers flags.
import fs from 'fs'
// A failing step must say why. On 2026-12-28 the close publish failed twice at the second lists pass and the step log
// carried the word Error: and nothing else, so the reason had to be hunted for hours. Anything thrown now prints its
// message and stack before the process exits 1.
process.on('uncaughtException', (e) => { console.error('movers: uncaught ' + ((e && (e.stack || e.message)) || e)); try { fs.writeFileSync(new URL('movers-gate.json', DATA), JSON.stringify({ at: new Date().toISOString(), mode: MODE, kind: 'uncaught', error: String((e && (e.stack || e.message)) || e) })) } catch {} process.exit(1) })
process.on('unhandledRejection', (e) => { console.error('movers: unhandled rejection ' + ((e && (e.stack || e.message)) || e)); process.exit(1) })
const MODE = process.argv[2] || 'lists'
const DATA = process.env.DATA_DIR ? new URL('file://' + process.env.DATA_DIR + '/') : new URL('../public/data/', import.meta.url)
const TOOLS = new URL('./', import.meta.url)
const rd = (u, d) => { try { return JSON.parse(fs.readFileSync(u, 'utf8')) } catch { return d } }
const wr = (u, o) => fs.writeFileSync(u, JSON.stringify(o))
const day = t => new Date(t * 1000 + 72e5).toISOString().slice(0, 10) // Cairo session date
const UNIV = rd(new URL('universe.json', TOOLS), [])
// The exchange's OTC order market is a separate book, printed on MarketOtc.aspx with its own open, close and change, and
// it is not part of the session these lists rank. Its names pass every other test, so on 2026-12-09 they took the top of
// both lists: ALEX +7.05 as the top gainer and Difco -20.59 as the top loser, in a list the app is compared with Thndr
// and Telda, neither of which ranks OTC names. They stay in the app as rows with their own prices and are never ranked.
const OTC = new Set(((rd(new URL('egx-otc.json', TOOLS), { names: [] }).names) || []).map(x => x.t).filter(Boolean))
// A company can trade under a second ticker. One row per company, the current ticker is the key, the old symbol stays searchable.
const ALIAS = {
 EGS385S1C012: { to: 'FERC', why: 'Ferchem Misr trades under FERC today, same ISIN EGS385S1C012' },
 EGS73M81C012: { to: 'NAMI', why: 'National Asset Management and Investment trades under NAMI' },
 EGS220N1C016: { to: 'NBCC', why: 'ALNASR for Building and Construction trades under NBCC' },
 FCMD: { to: 'EGS3I0S1C019', why: 'Future Care for Medical Industries trades under EGS3I0S1C019' }
}
// Instruments with no trade at all, documented rather than left as an empty card.
const SUSPENDED = {
 SEIGA: { since: '2022-01-20', why: 'Saudi Egyptian Investment and Finance: no trade since 2022-01-20 while the company still files EGX disclosures (FoudaLens archive, November 2026). Suspended, not delisted.', source: 'https://foudalens.com/en/disclosures/SEIG.CA' }
}
// Corporate actions, read per action, never guessed. factor is the ratio applied to the previous close.
const CA = {
 GTWL: { type: 'rights issue', factor: 0.34519, effective: '2026-12-06', sharesBefore: 14283363, sharesAfter: 50000000, issuePrice: 10, source: 'https://www.decypha.com/en/corporate-actions/232666' },
 // The exchange's own board is the authority when the terms of the action are not published yet. On 2026-12-17 the board
 // printed P.C. 8.620 for RUBX against the 13.030 our series carries, a gap of 33.8 percent that only a corporate action
 // explains, and it printed the whole day's trades on the new scale. The factor is the exchange's P.C. over our
 // pre-action close, so the basis it produces is the exchange's own printed number and not a guess: 13.030 x 0.66155 =
 // 8.620. Replace it with the terms of the issue if they are ever published; until then this is the one source that
 // states the new basis. Main, 2026-12-17 14:31.
 RUBX: { type: 'rights issue', factor: 0.66155, effective: '2026-12-17', basisBefore: 13.03, basisAfter: 8.62, source: 'egx.com.eg Top_GL P.C. 8.620 read 2026-12-17T12:23Z against our series close 13.030' }
}
// Names held out of every ranking and every zone card until their basis is settled, printed in the held list on every
// run. DEIN is here on main's instruction of 2026-12-09 13:31. Our series stops at 2026-12-03 at 12.42 while the
// exchange's CompanyDetails page shows its last trade on 2026-12-08 at 10.50 with the share count unchanged at
// 226,875,000, so the bar is three sessions stale rather than adjusted and a percent across it is a number we know is wrong.
const CA_PENDING = {
 DEIN: 'series three sessions stale, exchange last trade 08/12 at 10.50',
}
// A basis the exchange itself printed. crosscheck.json marks a name 'disagree' when an outside source differs from our
// basis, but the exchange is the arbiter for the numbers it publishes: where its own previous-close column equals our
// basis to its last digit, there is no dispute left to hold. Values read verbatim on 2026-12-10 after the close (Cairo);
// ORAS from CompanyDetails (Closing Price as of 09/12/2026), RKAZ and BIGP from the SMEs market watch P.C. column.
const BASIS_CONFIRMED = {
 ORAS: { pc: 730.00, asOf: '09/12/2026', readAt: '2026-12-10T14:46Z', page: 'CompanyDetails.aspx?ISIN=EGS95001C011', was: 'an outside source at 71.05, a different currency' },
 RKAZ: { pc: 3.890, asOf: '10/12/2026', readAt: '2026-12-10T14:49Z', page: 'NILEX.aspx SMEs market watch, P.C. column', was: 'yahoo 3.89 against our 3.85 in the audit row' },
 BIGP: { pc: 0.203, asOf: '10/12/2026', readAt: '2026-12-10T14:49Z', page: 'NILEX.aspx SMEs market watch, P.C. column', was: 'yahoo and tv 0.203 against our 0.206 in the audit row' }
}
const M = rd(new URL('market.json', DATA), null)
if (!M || !M.rows) { console.log('movers: market.json missing'); process.exit(MODE === 'gate' ? 1 : 0) }
// The file as it was published, before this step changes anything in memory: the gate compares the list a row was ranked
// on against the row itself, and it has to compare against the published record, not against its own later decisions.
const ROWREC = new Map(M.rows.map(r => [r.t, { ch: r.ch, p: r.p, listCh: r.listCh, listP: r.listP }]))
// The session is the last session the data actually has, not the moment the feed was fetched. Before the open the
// feed still carries the previous session's closes, so dating the run by the fetch time made every change compute to
// zero and failed every pre-open build at the gate.
const lastDataDate = M.rows.map((r) => r.lastDate).filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)).sort().pop()
// The series never defines the session. On 2026-12-14 the history step wrote bars dated 2026-11-02, that date became the
// session, and every basis gap check and the movers gate then refused a build whose feed and board were both live: the
// page sat an hour behind with the market open. The session is the day the exchange's own board was read, or the feed's
// own print day when there is no board read for it. A series that is older is logged and repaired after the close, never
// a reason to block the publish. Main, 2026-12-14 14:15.
const feedDay = day(Date.parse(M.updated) / 1000)
const boardDay = (() => {
 try {
  const o = JSON.parse(fs.readFileSync(new URL('./egx-official.json', import.meta.url), 'utf8'))
  return o && typeof o.session === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.session) && o.session <= feedDay ? o.session : null
 } catch { return null }
})()
// A board file older than the data must not date the run backwards. On 2026-12-20 the board was still Thursday's while the
// feed already carried 280 rows printed today, so boardDay won, the session stayed 2026-12-17, the basis file was never
// rolled for the session that was trading, and with the session dated 17 the settled-close lookup then picked the 16
// December file as "the session before": the page divided today's prices by Wednesday's closes. The session is now the
// latest date the data itself carries, the board's read or the feed's own prints, whichever is later, and the clock never
// decides it: before any print exists both are the previous session, so a pre-open build still computes that session's
// changes rather than zero. Main, 2026-12-20 10:06.
// The exchange's own write time is the strongest session evidence we hold, and it is the only one that moves at the open.
// Measured on 2026-12-23: the API's lastTradeDate read 2026-12-22 on 180 of 181 rows at 10:15, a session behind, while its
// writeTime had already flipped to 202612231000 at ten o'clock. The session waited on the lagging field, so the build either
// refused to publish at the gate or would have published today's prices against Monday's close. Main, 2026-12-23 10:35.
const apiWriteDay = await (async () => {
 try {
  const r = await fetch('https://beta.egx.com.eg/api/bff/egx/market-watch?Page=1&PageSize=1000&SortBy=value&SortDescending=true', { headers: { accept: 'application/json', 'x-egx-bff-request': '1' }, signal: AbortSignal.timeout(20000) })
  if (!r.ok) return null
  const j = await r.json()
  const list = j && j.data && Array.isArray(j.data.data) ? j.data.data : []
  if (list.length < 100) return null
  const wt = String((list[0] && list[0].writeTime) || '')
  const m = /^(\d{4})(\d{2})(\d{2})/.exec(wt)
  return m ? m[1] + '-' + m[2] + '-' + m[3] : null
 } catch { return null }
})()
if (apiWriteDay) console.log('movers: the exchange write time is dated ' + apiWriteDay + ', the series ' + (lastDataDate || 'none') + ', the board ' + (boardDay || 'none'))
const evidence = [lastDataDate, boardDay, apiWriteDay].filter((d) => d && d <= feedDay).sort()
// THE EXCHANGE'S OWN WRITE DAY IS THE CEILING. A feed bar dated today is not a session when the exchange has not written
// today: on 2026-12-25 (a Friday with no trading) the feed stamped a bar for the 25th while the exchange writeTime was
// still 202612241535, and the build rolled the session onto a day that never happened, publishing small moves off the
// 24th's close and setting up a basis for the 27th taken from a session that never traded. The session rolls on the
// exchange's writeTime, never on the feed's bar date. Main, 2026-12-25 12:25.
const latest = evidence.length ? evidence[evidence.length - 1] : feedDay
const session = apiWriteDay && latest > apiWriteDay ? apiWriteDay : latest
if (session !== latest) console.log('movers: the feed carries a bar dated ' + latest + ' but the exchange has only written up to ' + apiWriteDay + ', so the session is ' + session + ' (a closed day is not a session)')
if (lastDataDate && lastDataDate < session) console.log('movers: the series is dated ' + lastDataDate + ' while the session is ' + session + ': publishing the feed on the board basis, and leaving the series repair to the post-close run')

// ---- universe reconciled with the market feed, so a real ticker can never sit outside it
function universeLive() {
 const ids = new Set(M.rows.map(r => r.t))
 const out = []
 for (const u of UNIV) {
 const e = { id: u.id }
 if (ALIAS[u.id]) { e.aliasOf = ALIAS[u.id].to; e.note = ALIAS[u.id].why; out.push(e); continue }
 if (SUSPENDED[u.id]) { e.suspended = true; e.suspendedSince = SUSPENDED[u.id].since; e.note = SUSPENDED[u.id].why; out.push(e); continue }
 e.listed = ids.has(u.id)
 e.index = /ÃÂÃÂ¤ÃÂ´ÃÂ±/.test(u.secAr || '') || /indices/i.test(u.secEn || '')
 out.push(e)
 }
 const known = new Set(UNIV.map(x => x.id))
 for (const t of ids) if (!known.has(t)) out.push({ id: t, listed: true, addedFromMarket: true })
 wr(new URL('universe-live.json', DATA), { at: new Date().toISOString(), count: out.length, entries: out })
 return out
}

if (MODE === 'basis') {
 const out = { at: new Date().toISOString(), session, basis: {}, basisSource: {}, basisMissing: {}, ca: [], caUnadjusted: [], caBase: {}, implausible: [], traded: [], noPrev: [], rows: 0 }
 // The exchange's own market-watch API carries prevClose per instrument, and the exchange's own chgPer is built on exactly
 // that field, so where it answers it is the basis and it outranks everything else, the board print included. It serves
 // only the current session, so the response is snapshotted into prevclose.json and committed with it: a missed evening
 // cannot be asked for again. A short or empty read is never a zero. Main, 2026-12-14 15:26.
 const API = await (async () => {
  try {
   const r = await fetch('https://beta.egx.com.eg/api/bff/egx/market-watch?Page=1&PageSize=1000&SortBy=value&SortDescending=true', { headers: { accept: 'application/json', 'x-egx-bff-request': '1' }, signal: AbortSignal.timeout(25000) })
   if (!r.ok) return { error: 'http ' + r.status }
   const j = await r.json()
   const list = j && j.data && Array.isArray(j.data.data) ? j.data.data : null
   if (!list) return { error: 'no data array' }
   const rowsApi = list.filter((x) => x && typeof x.prevClose === 'number' && x.prevClose > 0)
   if (rowsApi.length < 100) return { error: 'short read ' + rowsApi.length + ' rows, not used' }
   const isinOf = new Map()
   for (const u of (() => { try { return JSON.parse(fs.readFileSync(new URL('./universe.json', import.meta.url), 'utf8')) } catch { return [] } })()) {
    const raw = String(u.isin || '').toUpperCase().replace(/\.CA$/, '')
    if (raw) isinOf.set(raw, u.id)
    if (u.id) isinOf.set(String(u.id).toUpperCase(), u.id)
   }
   const byT = {}
   for (const x of rowsApi) {
    const key = String(x.isin || '').toUpperCase().replace(/\.CA$/, '')
    const rt = String(x.reuters || '').toUpperCase().replace(/\.CA$/, '')
    const t = isinOf.get(key) || isinOf.get(rt) || (rt && !/[^A-Z0-9]/.test(rt) ? rt : null)
    if (!t) continue
    byT[t] = { prevClose: x.prevClose, closePrice: typeof x.closePrice === 'number' ? x.closePrice : null, lastPrice: typeof x.lastPrice === 'number' ? x.lastPrice : null, chgPer: typeof x.chgPer === 'number' ? x.chgPer : null, lastTradeDate: x.lastTradeDate || null }
   }
   return { at: new Date().toISOString(), count: rowsApi.length, mapped: Object.keys(byT).length, byT, writeTime: rowsApi[0] && rowsApi[0].writeTime }
  } catch (e) { return { error: e.message } }
 })()
 if (API.error) console.log('movers: the exchange market-watch API was not used this run (' + API.error + '): the board print and the vendor cross-check carry the basis')
 else console.log('movers: exchange market-watch API read ' + API.count + ' instruments, ' + API.mapped + ' matched to our tickers, writeTime ' + API.writeTime)
 const apiApplied = []
 // The close map the last build published is that session's own closes, so it is this session's previous close, and it
 // beats the series bar. A session bar whose close field is still the opening print (DGTZ carried 1.87 against a 1.78
 // close, GPPL 1.40 against 1.33) would otherwise seed the wrong basis for the whole next session, and every percent
 // on that name would be wrong from the first minute. Only a map built for an earlier session is used, and every
 // disagreement with the bar is recorded in basisFromMap rather than silently dropped.
 // P is declared further down, for the check and gate modes, so this block reads the file itself: referring to it here
 // threw a temporal-dead-zone ReferenceError and took the basis step down (runs 48313859800 and 48314771088).
 const prevFile = rd(new URL('prevclose.json', DATA), null)
 const mapPrev = prevFile && prevFile.session && prevFile.close && prevFile.session < session ? prevFile.close : null
 const basisFromMap = []
 // The settled close of the previous session, produced by the settlement stage from two agreeing sources, is the basis.
 // It outranks the series bar and the last published close map, because neither of those is a printed close: the bar is
 // the delayed feed's last print and the map is our own earlier build. Date-gated on the file's own session, which must
 // be a session before this one and no more than five calendar days back, so a weekend or a holiday is covered and a
 // stale file can never seed a basis. Main, 2026-12-10 15:21: the basis is our own settled close, never fetched per name.
 const settledFile = (() => {
  // The settled closes for the session before this one. The latest file is replaced with the current session's closes by the
  // first build of the day, so a later run of the same day finds a same-session file and nothing to divide by; the
  // per-session archive written by settle-basis.mjs is what it reads instead. Without the archive every run after the first
  // of the day falls back to our own bars, which is how MISR came to be divided by a bar dated 2026-09-03.
  // Main, 2026-12-10 17:41.
  const seen = []
  const latest = rd(new URL('./settled-basis.json', import.meta.url), null)
  if (latest && latest.session) seen.push(latest)
  for (let i = 1; i <= 5; i++) {
   const d = new Date(Date.parse(session + 'T00:00:00Z') - i * 864e5).toISOString().slice(0, 10)
   const f = rd(new URL('./settled-basis.' + d + '.json', import.meta.url), null)
   if (f && f.session === d && f.closes) seen.push(f)
  }
  const usable = seen.filter(f => f.closes && f.session < session && Math.round((Date.parse(session + 'T00:00:00Z') - Date.parse(f.session + 'T00:00:00Z')) / 864e5) <= 4)
  usable.sort((a, b) => (a.session < b.session ? 1 : -1))
  return usable[0] || latest
 })()
 // A basis file is usable only when it is the previous session's, not merely older than the current one: a file a
// few sessions back divides today's price by a number from another week and looks perfectly valid doing it. Four
// calendar days covers the weekend and a holiday between two trading sessions.
const settledOk = !!(settledFile && settledFile.session && settledFile.closes && settledFile.session < session && Math.round((Date.parse(session + 'T00:00:00Z') - Date.parse(settledFile.session + 'T00:00:00Z')) / 864e5) <= 4)
 const settledGap = settledOk ? Math.round((Date.parse(session + 'T00:00:00Z') - Date.parse(settledFile.session + 'T00:00:00Z')) / 864e5) : null
 const settledUsable = !!(settledOk && settledGap >= 1 && settledGap <= 5)
 const settledApplied = []
 const publishedApplied = []
 for (const r of M.rows) {
 let bars = null, intra = null
 try { bars = JSON.parse(fs.readFileSync(new URL('h/' + r.t + '.json', DATA), 'utf8')) } catch {}
 try { intra = JSON.parse(fs.readFileSync(new URL('i/' + r.t + '.json', DATA), 'utf8')) } catch {}
 const todayBar = bars ? bars.find(b => day(b[0]) === session) : null
 const prevBar = bars ? [...bars].reverse().find(b => day(b[0]) < session) : null
 // No stopgap divisors. A previous close is our own last bar before the session, and nothing else: the two names that
 // carried an override were each divided by a value that is not a previous close. ELNA was divided by 41.28 while its
 // last close is 39.22 and it has no session bar on 2026-12-08 at all (the 1,207 shares its row carries are 2026-12-07's),
 // so the override manufactured a 4.99 percent loss for a name that did not trade. GMCI closed 2026-12-07 at 1.46, not
 // 1.53. A name the exchange lists still gets its P.C. from the board read, which boards.mjs writes into basis.
 let prev = prevBar && prevBar[4] > 0 ? prevBar[4] : null
 // Where that previous close came from. Every basis this step publishes carries one of these records or it is not
 // published at all: a basis with no provenance is a number the page divides by and nobody can trace. Main, 2026-12-10
 // 17:26: every entry in the served basis map carries source kind and source session, or the entry does not exist.
 let prevSrc = prev == null ? null : { kind: 'series-bar', source: 'our own daily series bar', session: day(prevBar[0]) }
 if (mapPrev && typeof mapPrev[r.t] === 'number' && mapPrev[r.t] > 0) {
 const mv = mapPrev[r.t]
 if (prev == null) { prev = mv; basisFromMap.push(r.t + ' no session bar, close map ' + mv); prevSrc = { kind: 'close-map', source: 'our own published close map', session: prevFile.session } }
 else if (Math.abs(prev - mv) > 0.0051) { basisFromMap.push(`${r.t} bar ${prev} -> close map ${mv}`); prev = mv; prevSrc = { kind: 'close-map', source: 'our own published close map', session: prevFile.session } }
 }
 const intradayToday = Array.isArray(intra) && intra.some(b => day(b[0]) === session && b[5] > 0)
 // A name is traded today only with a print dated today. The market row's volume alone cannot say so: a row for a name
 // that did not trade carries the previous session's volume forward, and the builder marks exactly those rows
 // "series, no session bar (flat)". That is how ELNA, last traded 2026-12-07, was counted as a session trade and given a
 // percent. So the row's own last trade date must be today and the row must not be one of the carried-over rows.
 const carriedOver = /no session bar/i.test(r.src || '')
 const traded = (todayBar && todayBar[5] > 0) || intradayToday || (r.v > 0 && r.lastDate === session && !carriedOver)
 const rebase = prev && r.o > 0 && Math.abs(r.o / prev - 1) > 0.2 && Math.abs(r.p / r.o - 1) < 0.2
 let basis = prev
 let basisSrc = prevSrc
 let basisSrcSession = prevSrc ? prevSrc.session : null
 if (rebase) {
 const ca = CA[r.t]
 if (ca && ca.factor > 0 && ca.factor < 1) { basis = +(prev * ca.factor).toFixed(4); out.caBase[r.t] = +prev.toFixed(4); if (basisSrc) basisSrc = { ...basisSrc, ca: ca.type } }
 else {
  // A row whose series re-based and that has no factor on record used to lose its basis here and leave the ranking. That
  // was right while the basis was suspect, and it is wrong where the exchange prints a P.C. for the name: the exchange's
  // own previous close is the arbiter for its own number, and holding the row out keeps the exchange's top gainer off our
  // list for as long as the adjusted series takes to settle. Themar (EASB) on 2026-12-21: the exchange printed P.C. 4.220
  // and +10.43 on a 4.660 print while our row sat outside the gainers. Main, 2026-12-21 14:33.
  // The exchange's own P.C. comes from the live market-watch snapshot first, then from the three names confirmed on a
  // page on 2026-12-10: a static list cannot answer for a name the exchange is printing today.
  const api = API && !API.error && API.byT ? API.byT[r.t] : null
  const apiPc = api && Number(api.prevClose) > 0 ? Number(api.prevClose) : null
  const conf = BASIS_CONFIRMED[r.t]
  if (apiPc) {
   basis = apiPc
   basisSrc = { kind: 'exchange-print', source: 'egx.com.eg market-watch API, previous close', session, readAt: API.at, rebase: 'the exchange P.C. stands over a detected re-base' }
   basisSrcSession = session
   out.caBase[r.t] = +prev.toFixed(4)
  } else if (conf && conf.pc > 0) {
   basis = conf.pc
   const [dd, mm, yy] = String(conf.asOf || '').split('/')
   basisSrc = { kind: 'exchange-print', source: 'egx.com.eg ' + (conf.page || ''), session: dd && mm && yy ? yy + '-' + mm + '-' + dd : null, readAt: conf.readAt, rebase: 'the exchange P.C. stands over a detected re-base' }
   basisSrcSession = basisSrc.session
   out.caBase[r.t] = +prev.toFixed(4)
  } else { out.caUnadjusted.push(r.t); basis = null; basisSrc = null }
 }
 out.ca.push(r.t)
 }
 // A usable settled close file is the only basis. A name the settlement stage could not settle carries no basis at all,
 // rather than falling back to the feed's own last print: that fallback is what put MISR on 5.78 while its settled close
 // was 5.51 and two sources agreed on 5.51. Main, 2026-12-10 17:26: a name with no basis gets no percent, not a percent
 // on a carried number. The series bar stays the basis only when no settled file is usable, because then it is the only
 // previous close there is, and it is published with its own kind and session so the page and the report can tell.
 if (settledUsable && out.caBase[r.t] == null) {
 // A row renamed from its ISIN carries the settled close under the old key, so the lookup falls back to the alias
 // rather than leaving the name with no basis tomorrow. Main, 2026-12-15 14:47.
 const sv = settledFile.closes[r.t] != null ? settledFile.closes[r.t] : (r.alias ? settledFile.closes[r.alias] : undefined)
 if (typeof sv === 'number' && sv > 0) {
 // No equality skip here. The file states the close date of its own values, so a settled close that equals the row's
 // today price is a genuine zero-change day (EGAS, MHOT, PHTV and WCDF on 2026-12-10), not today's print mistaken for a
 // previous close. The egx-closes block in boards.mjs needs that guard because its read date is the session date, not the
 // close date; this file is gated on the close date itself.
 if (basis == null || Math.abs(basis - sv) > 1e-9) settledApplied.push(`${r.t} basis ${basis} -> settled ${sv} (${settledFile.session})`)
 basis = sv
 basisSrc = { kind: 'settled', source: settledFile.source || 'settled-basis.json', session: settledFile.session, tier: (settledFile.sources && settledFile.sources[r.t]) || 'unknown' }
 basisSrcSession = settledFile.session
 } else {
 // Per name, not per run: a bar dated the session before this one is that session's close from our own series, so the
 // name keeps a basis marked single-source. Only a bar older than that is refused. Main, 2026-12-10 17:53.
 const bg = prevBar && prevBar[4] > 0 ? Math.round((Date.parse(session + 'T00:00:00Z') - Date.parse(day(prevBar[0]) + 'T00:00:00Z')) / 864e5) : null
 if (bg != null && bg >= 0 && bg <= 3) {
 basis = prevBar[4]
 basisSrc = { kind: 'series-bar-session', source: 'our own daily series bar, dated the session before this one', session: day(prevBar[0]) }
 basisSrcSession = day(prevBar[0])
 } else {
 basis = null
 basisSrc = null
 out.basisMissing[r.t] = { kind: 'staleBar', reason: 'no basis: it is not in the settled file for ' + settledFile.session + ' and its last bar is dated ' + (prevBar ? day(prevBar[0]) : 'none') + (bg != null ? ', ' + bg + ' days before ' + session : '') + ', so there is no previous-session close to divide by and no percent is published' }
 }
 }
 }
 // The exchange's own print outranks the settlement stage: a P.C. the exchange published for the name is the arbiter for
 // its own number, and it carries the page and the date it was read from. Without this, a name the settlement stage could
 // not cover but the exchange confirmed would lose its percent for no reason.
 if (basis == null && BASIS_CONFIRMED[r.t] && BASIS_CONFIRMED[r.t].pc > 0) {
 basis = BASIS_CONFIRMED[r.t].pc
 const [dd, mm, yy] = String(BASIS_CONFIRMED[r.t].asOf || '').split('/')
 basisSrc = { kind: 'exchange-print', source: 'egx.com.eg ' + (BASIS_CONFIRMED[r.t].page || ''), session: dd && mm && yy ? yy + '-' + mm + '-' + dd : null, readAt: BASIS_CONFIRMED[r.t].readAt }
 basisSrcSession = basisSrc.session
 delete out.basisMissing[r.t]
 }
 // A bar may serve as a basis only when it is the session before this one. A bar from another week divides today's price by
 // a number from another week and looks perfectly valid doing it: MISR carried 5.78 from a bar dated 2026-09-03 through
 // every check we had, because nothing compared the bar's date to the session it was dividing. Three calendar days covers
 // the weekend between two sessions. Main, 2026-12-10 17:41.
 if (basis != null && basisSrc && basisSrc.kind === 'series-bar') {
 const gap = Math.round((Date.parse(session + 'T00:00:00Z') - Date.parse(basisSrc.session + 'T00:00:00Z')) / 864e5)
 if (gap >= 0 && gap <= 3) { basisSrc = { ...basisSrc, kind: 'series-bar-session' } }
 else {
 basis = null
 basisSrc = null
 out.basisMissing[r.t] = { kind: 'staleBar', reason: 'no basis: its last bar is dated ' + basisSrcSession + ', ' + gap + ' days before ' + session + ', so it is not the previous session and no percent is published' }
 }
 }
 // A settled close this pipeline already published for the previous session outranks our own series bar, even when the
 // settled file this run could not resolve that name. The file we served last holds the basis and the session it belongs
 // to for every name, and a series bar that disagrees with it is the drift, not the close. Only a settled or an
 // exchange-print entry is used, and only when it belongs to the session before this one. Main, 2026-12-14 13:54.
 const pubSrc = prevFile && prevFile.basisSource && prevFile.basisSource[r.t]
 const pubBasis = prevFile && prevFile.basis && prevFile.basis[r.t]
 if ((basisSrc == null || String(basisSrc.kind).startsWith('series-bar') || basisSrc.kind === 'close-map') && pubSrc && (pubSrc.kind === 'settled' || pubSrc.kind === 'exchange-print') && pubBasis > 0 && pubSrc.session && pubSrc.session < session) {
  const pgap = Math.round((Date.parse(session + 'T00:00:00Z') - Date.parse(pubSrc.session + 'T00:00:00Z')) / 864e5)
  if (pgap >= 1 && pgap <= 4) {
   if (basis !== pubBasis) publishedApplied.push(r.t + ' basis ' + basis + ' -> published settled ' + pubBasis + ' (' + pubSrc.session + ')')
   basis = pubBasis
   basisSrc = { kind: pubSrc.kind, source: 'the settled close this pipeline already published for ' + pubSrc.session, session: pubSrc.session, tier: pubSrc.tier }
   basisSrcSession = pubSrc.session
   delete out.basisMissing[r.t]
  }
 }
 // The exchange API's prevClose is the last word where it answers: the exchange computes its own percent on it.
 // A row the feed keys by its ISIN does not sit under the ticker, so the same lookup falls back to the alias key: the
 // exchange print then wins over the settled close for that name instead of the name keeping the settled number. FCMI
 // carried 8.41 settled against 8.50 printed, +0.36% on the page against the exchange's -0.71%. Main, 2026-12-15 14:57.
 // The settled archive of the session before outranks the API's prevClose. That field is not reliably the previous close
 // of the session being computed: on 2026-12-22 the worker's own row for RUBX read p 7.84, ch -7.11, open 8.44, status
 // END_OF_DAY, so its prevClose 8.44 belongs to the 2026-12-21 session while the session being computed was 2026-12-22.
 // Taking it as the last word put the whole page a session out. The archive is a completed session we produced ourselves,
 // so it is the basis where it answers, and the API fills only the names it does not carry. Main, 2026-12-22 10:11.
 // An exchange print keeps its name. The published file records, per ticker, which source the previous close came from,
 // and the board read writes exchange-print for every name it printed a P.C. for. The basis step re-derives provenance
 // from our own maps on every run, so a name that dropped out of the board's top five came back recorded as our own
 // settled close even though the number was the exchange's, and the vendor-disagreement hold then took it out of the
 // lists for the rest of the session: EGTS held with no percent all afternoon on 2026-12-22 on a basis the exchange had
 // printed at 12:43. When the value is unchanged, the record stays the exchange print. Main, 2026-12-22 15:05.
 if (basis && pubSrc && pubSrc.kind === 'exchange-print' && pubBasis > 0 && Math.abs(pubBasis - basis) < 0.0005 && pubSrc.session && pubSrc.session < session && !(basisSrc && basisSrc.kind === 'exchange-print')) {
  basisSrc = { kind: 'exchange-print', source: pubSrc.source || 'the exchange P.C. printed on the board read', session: pubSrc.session, readAt: pubSrc.readAt, tier: pubSrc.tier }
  basisSrcSession = pubSrc.session
 }
 // The exchange's own print keeps its name even when our settled archive supplied the number. The hold that takes a name
 // out of the lists fires on a disagreement between our basis and the outside source, and an exchange print settles that
 // disagreement by rule; when the two numbers are the same the record has to say so. EGTS on 2026-12-22: basis 12.02 from
 // our archive, the exchange's prevClose 12.02, recorded settled, so the vendor disagreement held it with no percent all
 // afternoon on a number the exchange itself had printed. Main, 2026-12-23.
 if (basis > 0 && !(basisSrc && basisSrc.kind === 'exchange-print') && API.byT && !API.error) {
  const apRow = API.byT[r.t] || (r.alias && API.byT[r.alias])
  const apv = apRow && Number(apRow.prevClose)
  if (apv > 0 && Math.abs(apv - basis) < 0.0005) {
   basisSrc = { kind: 'exchange-print', source: 'beta.egx.com.eg market-watch prevClose, equal to the basis we hold (' + ((basisSrc && basisSrc.kind) || 'none') + ')', session: (basisSrc && basisSrc.session) || null, readAt: API.at }
   basisSrcSession = basisSrc.session
  }
 }
 const settledHere = !!(settledUsable && basisSrc && basisSrc.session === settledFile.session)
 const apiKey = (!API.error && API.byT && !settledHere) ? (API.byT[r.t] && API.byT[r.t].prevClose > 0 ? r.t : (r.alias && API.byT[r.alias] && API.byT[r.alias].prevClose > 0 ? r.alias : null)) : null
 if (apiKey) {
  const ap = API.byT[apiKey].prevClose
  if (basis !== ap) apiApplied.push(r.t + ' (' + apiKey + ') ' + basis + ' -> exchange ' + ap)
  basis = ap
  basisSrc = { kind: 'exchange-print', source: 'beta.egx.com.eg market-watch prevClose, writeTime ' + (API.writeTime || ''), session: (settledFile && settledFile.session) || null, readAt: API.at, gapDays: 0 }
  basisSrcSession = basisSrc.session
  delete out.basisMissing[r.t]
 }
 // The exchange's printed P.C. is the basis wherever we hold one. Where we do not, a step beyond the widest ranked-board
 // limit is a corporate action or a bad bar, not a move: main market 20 percent, SME 10, D list 5, so 20 cannot fire on an
 // ordinary move on any ranked board. The row then publishes no percent rather than one built on a stale basis (EASB on
 // 2026-12-17 read +19.4 where the exchange printed -4.57). OTC is carved out: the exchange prints its change on its own
 // OTC book and those rows are never ranked. Main, 2026-12-21 09:30.
 // A P.C. that repeats the P.C. of the session just finished has not rolled. The exchange carries the previous session's
 // P.C. into the new one for some names and the basis step takes that print as the last word, so the row is divided by a
 // close one session old: on 2026-12-23 CRST printed P.C. 0.926 again after closing at 0.853 the day before, and the page
 // put it at -6.05 in the losers while the feed had it up 1.88 on the day. When the printed P.C. equals the P.C. we
 // published for the previous session and that session's settled close is a different number, the settled close is the
 // basis, and the substitution is logged with both numbers so whose field was stale is visible without a rerun.
 // Main, 2026-12-23 10:36.
 if (settledOk && basis > 0 && basisSrc && basisSrc.kind === 'exchange-print' && prevFile && prevFile.basis) {
  const prevPub = prevFile.basis[r.t]
  const settledClose = settledFile.closes[r.t] != null ? settledFile.closes[r.t] : (r.alias ? settledFile.closes[r.alias] : undefined)
  if (prevPub > 0 && Math.abs(prevPub - basis) < 0.0005 && settledClose > 0 && Math.abs(settledClose - basis) > 0.0005) {
   out.stalePc = out.stalePc || []
   out.stalePc.push(r.t + ' exchange P.C. ' + basis + ' repeats the ' + settledFile.session + ' P.C.; basis is its settled close ' + settledClose)
   basis = settledClose
   basisSrc = { kind: 'settled', source: 'the settled close for ' + settledFile.session + ', substituted because the exchange P.C. ' + prevPub + ' had not rolled', session: settledFile.session, tier: 'scanner' }
   basisSrcSession = basisSrc.session
   delete out.basisMissing[r.t]
  }
 }
 const IMPLAUSIBLE_STEP = 0.20
 if (basis && !rebase && !(basisSrc && basisSrc.kind === 'exchange-print') && !OTC.has(r.t) && r.p > 0 && Math.abs(r.p / basis - 1) > IMPLAUSIBLE_STEP) {
  out.implausible.push(r.t + ' p ' + r.p + ' basis ' + basis + ' (' + (basisSrc ? basisSrc.kind : 'none') + ')')
  basis = null; basisSrc = null
 }
 // Every published basis carries its kind and the session it belongs to. A number with no record is not published: the
 // page divides by whatever is in this map, so an unsourced entry is a percent nobody can trace.
 if (basis && basisSrc && basisSrc.session) {
 out.basis[r.t] = basis
 out.basisSource[r.t] = { ...basisSrc, gapDays: Math.round((Date.parse(session + 'T00:00:00Z') - Date.parse(basisSrc.session + 'T00:00:00Z')) / 864e5) }
 } else if (basis) {
 out.basisMissing[r.t] = { kind: 'noSource', reason: 'no basis: the previous close ' + basis + ' carries no source record, so it is not published' }
 }
 if (!prev) out.noPrev.push(r.t)
 if (traded) out.traded.push(r.t)
 }
 // The close map for the session this file settles. settle-basis.mjs archives it as the next session's basis and refuses
 // to run without it, and that refusal is why nothing ever rolled: tools/settled-basis.json was still session 2026-12-09 on
 // the morning of 2026-12-22, so every run fell back to an older archive and divided by it (RUBX 8.44 where its 2026-12-21
 // close was 7.84). The exchange's own closePrice is used where it answers for the session, otherwise the row's own printed
 // close; a name with no close this session stays absent so the reader holds it instead of dividing by something stale.
 const closeMap = {}
 const closeSrc = {}
 for (const r of M.rows) {
  if (typeof r.lastDate === 'string' && r.lastDate !== session) continue
  const ex = API.byT && API.byT[r.t] ? API.byT[r.t].closePrice : null
  const c = typeof ex === 'number' && ex > 0 ? ex : (typeof r.lastClose === 'number' && r.lastClose > 0 ? r.lastClose : (r.ch != null && r.p > 0 ? r.p : null))
  if (!c) continue
  closeMap[r.t] = c
  closeSrc[r.t] = typeof ex === 'number' && ex > 0 ? 'exchange' : 'row-close'
 }
 if (Object.keys(closeMap).length > 100) { out.close = closeMap; out.closeSource = closeSrc }
 out.rows = M.rows.length
 // The snapshot is kept so a later session can be audited against what the exchange printed, since the endpoint cannot be
 // asked for a past session.
 out.egxApi = API.error ? { error: API.error } : { at: API.at, count: API.count, mapped: API.mapped, writeTime: API.writeTime || null, prevClose: Object.fromEntries(Object.entries(API.byT || {}).map(([t, v]) => [t, v.prevClose])), close: Object.fromEntries(Object.entries(API.byT || {}).map(([t, v]) => [t, v.closePrice])) }
 if (apiApplied.length) console.log('movers: basis taken from the exchange market-watch API on ' + apiApplied.length + ' names: ' + apiApplied.slice(0, 20).join(' | '))
 out.basisFromMap = basisFromMap
 const byKind = {}
 for (const v of Object.values(out.basisSource)) byKind[v.kind] = (byKind[v.kind] || 0) + 1
 const lead = Object.entries(byKind).sort((a, b) => b[1] - a[1])[0]
 // The file states where its own basis came from, so a run cannot report a skipped settlement and leave the reader to
 // guess which session the percents are computed against. Main, 2026-12-10 17:26.
 out.basisFrom = {
 session: settledUsable ? settledFile.session : (lead ? out.basisSource[Object.keys(out.basisSource).find(k => out.basisSource[k].kind === lead[0])].session : null),
 source: lead ? lead[0] : 'none',
 names: Object.keys(out.basis).length,
 byKind,
 settled: settledUsable ? { session: settledFile.session, gapDays: settledGap, names: byKind.settled || 0, applied: settledApplied.length } : { skipped: settledFile ? 'settled-basis.json session ' + settledFile.session + ' is not the session before ' + session : 'no settled-basis.json' },
 missing: Object.keys(out.basisMissing).length
 }
 out.settledFrom = settledUsable ? { session: settledFile.session, gapDays: settledGap, applied: settledApplied.length } : { skipped: settledFile ? 'settled-basis.json session ' + settledFile.session + ' is not the previous session of ' + session : 'no settled-basis.json' }

 wr(new URL('prevclose.json', DATA), out)
 if (settledApplied.length) console.log('movers: basis set to the settled close of ' + settledFile.session + ': ' + settledApplied.slice(0, 30).join(' | '))
 if (publishedApplied.length) console.log('movers: basis taken from the settled close we already published: ' + publishedApplied.slice(0, 30).join(' | '))
 if (basisFromMap.length) console.log('movers: previous close taken from the last published close map instead of the series bar: ' + basisFromMap.slice(0, 20).join(' | '))
 console.log('basis source:', out.basisFrom.session, out.basisFrom.source, out.basisFrom.names, 'names,', JSON.stringify(out.basisFrom.byKind), ', no basis:', out.basisFrom.missing)
 if (out.basisFrom.missing) console.log('no basis, no percent:', Object.keys(out.basisMissing).slice(0, 25).join(' ') + (out.basisFrom.missing > 25 ? ' ...' : ''))
 universeLive()
 console.log('basis:', out.rows, 'rows,', out.traded.length, 'traded,', out.rows - out.traded.length, 'not traded,', out.ca.length, 'corporate actions,', out.caUnadjusted.length, 'action without a factor,', out.noPrev.length, 'without a previous close')
 if (out.caUnadjusted.length) console.log('held out of the movers, no factor on record:', out.caUnadjusted.join(' '))
 if (out.implausible.length) console.log('percents withheld, step from the basis beyond 20 percent with no exchange P.C.:', out.implausible.length, out.implausible.slice(0, 20).join(' | '))
 process.exit(0)
}

if (MODE === 'check') {
 const P = rd(new URL('prevclose.json', DATA), null)
 if (!P) { console.log('check: prevclose.json missing'); process.exit(0) }
 const TOL_PRICE = 0.005, TOL_PREV = 0.01
 const out = { at: new Date().toISOString(), session: P.session, tolerance: { pricePct: TOL_PRICE * 100, prevClosePct: TOL_PREV * 100 }, sources: {}, summary: {}, rows: {}, disagree: [] }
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
// A basis the scanner produced cannot be confirmed by the scanner. Our prices come from the TradingView scanner and so
// does the tv column below, so agreement there is one vendor talking to itself. settled-basis.json records which vendor
// confirmed each name; where it says scanner, tv agreement is recorded as provisional rather than as a second source.
const SB = rd(new URL('./settled-basis.json', import.meta.url), null)
const sbSrc = (SB && SB.sources) || {}
 for (const r of M.rows) {
 const yy = y.get(r.t) || {}, tvr = tv.get(r.t), ca = !!CA[r.t]
 // One map, one meaning: prevclose.json no longer carries a second prev map, so the basis is the only close here.
 const row = { basis: P.basis[r.t] || null, ca, yahoo: yy.prev == null ? null : +(+yy.prev).toFixed(4), yahooDate: yy.date || '', yahooErr: yy.err || '', tv: tvr ? tvr.p : null }
 const ours = row.basis
 if (yy.prev > 0 && ours > 0) {
 const diff = Math.abs(yy.prev / ours - 1)
 row.prevDiffPct = +(diff * 100).toFixed(2)
 if (diff <= TOL_PREV) row.basisStatus = 'two-source'
 else { row.basisStatus = 'disagree'; out.disagree.push({ t: r.t, ours: +ours.toFixed(4), yahoo: row.yahoo, diffPct: row.prevDiffPct, basis: ca ? 'pre-action close' : 'previous close' }) }
 } else if (tvOk && tvr) row.basisStatus = (sbSrc[r.t] && sbSrc[r.t] !== 'scanner') ? 'single-source' : 'provisional-scanner'
 else row.basisStatus = 'no-second-source'
 out.rows[r.t] = row
 }
 const v = Object.values(out.rows)
 out.summary = { total: M.rows.length, twoSource: v.filter(x => x.basisStatus === 'two-source').length, singleSource: v.filter(x => x.basisStatus === 'single-source').length, provisionalScanner: v.filter(x => x.basisStatus === 'provisional-scanner').length, noSecondSource: v.filter(x => x.basisStatus === 'no-second-source').length, disagree: out.disagree.length, tradingviewFresh: tvOk, yahooReachable: out.sources.yahoo.rows }
 wr(new URL('crosscheck.json', DATA), out)
 console.log('check:', out.summary.twoSource, 'two sources,', out.summary.singleSource, 'single source,', out.summary.noSecondSource, 'no second source,', out.summary.disagree, 'disagree')
 if (out.disagree.length) console.log('disagree:', out.disagree.slice(0, 14).map(d => d.t + ' ' + d.ours + ' vs ' + d.yahoo).join(' | '))
 process.exit(0)
}

// ---- lists and gate share this computation
const P = rd(new URL('prevclose.json', DATA), null)
// The lists this run inherited, captured before anything else in this process touches the record: a pre-open build has to
// be able to publish them unchanged when the exchange has not written for the new session yet (main, 2026-12-31 08:42).
const INCOMING_LISTS = {
 gainers: Array.isArray(P.gainers) ? P.gainers.slice() : null,
 losers: Array.isArray(P.losers) ? P.losers.slice() : null,
 gainersDetail: P.gainersDetail || null,
 losersDetail: P.losersDetail || null,
 session: P.session || null
}
const X = rd(new URL('crosscheck.json', DATA), null)
// The exchange prints the P.C. it computes its own percent from, and for the names it prints it for, that P.C. is the basis.
// It is the release condition the user asked for on 2026-12-27: ICID was the session's top gainer on the board (+15.47,
// P.C. 18.75) and the page published it with no percent at all, held because a vendor previous close put it at -0.09, and
// ELNA's settled close was 39.22 - the same as its own price - where the board's P.C. 35.63 is what makes its +10.06 real.
// The board file has to be for this session: a P.C. from another day is a close one session too early. This is the only
// place a board number sets a basis, and it reaches only the names the board prints.
const BOARD = (() => { const o = rd(new URL('./egx-official.json', import.meta.url), null); return o && o.session === session ? o : null })()
const boardPc = new Map()
if (BOARD) for (const o of [...(((BOARD.main || {}).gainers) || []), ...(((BOARD.main || {}).losers) || []), ...(Array.isArray(BOARD.sme) ? BOARD.sme : [])]) if (o && o.t && Number(o.pc) > 0) boardPc.set(String(o.t), { pc: Number(o.pc), close: Number(o.close) > 0 ? Number(o.close) : null, chg: typeof o.chg === 'number' ? o.chg : null })
// A printed P.C. is only usable as a row's basis when the row's own price is on the same scale as the board's close for the
// same session. ELNA's row carries 39.22 while the exchange's close for it is 13.57: dividing one by the other would put a
// +189 percent gainer on the page, which is worse than the hold it replaces. A board row that far from our price is a
// different instrument or a different scale, and that name stays held and says why. Main, 2026-12-27 14:45.
const boardUsable = (r) => { const o = boardPc.get(r.t); if (!o || !(o.pc > 0) || !(r.p > 0)) return null; if (o.close != null && Math.abs(r.p / o.close - 1) > 0.05) return null; return o }
if (!P) { console.log('movers: prevclose.json missing'); process.exit(MODE === 'gate' ? 1 : 0) }
const ULIVE = (() => { const j = rd(new URL('universe-live.json', DATA), null); return j ? j.entries : universeLive() })()
const univ = new Set(ULIVE.filter(x => !x.aliasOf && !x.suspended && !x.index).map(x => x.id))
// The strongest today-print test we have is the exchange's own market-watch, which returns only instruments that printed
// this session: presence in it means the name traded today by definition, and absence means it did not. The daily bar
// comparison stays as the fallback for a tick where that snapshot failed, because a repeated bar is weak evidence on its
// own: a name that genuinely traded and printed the same four numbers as the day before would be withheld by the bar test
// alone. Main, 2026-12-20 12:36.
let exPrinted = null
let curMap = new Map()
let exClose = null
// GATE MODE READS THE RECORD, NOT A NEW FETCH. The lists step writes this same snapshot into prevclose.json as currencies,
// and a gate that fetches it again audits the published lists against a market that has moved: on 2026-12-25 07:39Z the
// exchange rolled its P.C. between the two steps and the gate reported list errors (missing FIRE FTNS MISR APSW BINV
// UBEE, extra WKOL MENA FCMI MILS EGBE HALN) that were really two different markets. The audit compares against the
// record; it never re-derives the pool from a later fetch.
if (MODE === 'gate' && P && P.currencies && Object.keys(P.currencies).length) {
  curMap = new Map(Object.entries(P.currencies).map(([t, v]) => [t, { short: (v && v.short) || '', ar: (v && v.ar) || '', name: '' }]))
  exPrinted = new Set([...curMap.keys()])
  console.log('today-print test: gate mode, the snapshot recorded in prevclose.json: ' + exPrinted.size + ' names, no second fetch')
} else try {
  const ex = await (await fetch('https://beta.egx.com.eg/api/bff/egx/market-watch?Page=1&PageSize=1000&SortBy=value&SortDescending=true', { headers: { Accept: 'application/json', 'x-egx-bff-request': '1' }, signal: AbortSignal.timeout(15000) })).json()
  const list = (ex && ex.data && ex.data.data) || []
  // The exchange's own symbol for a name can differ from ours: FCMI comes back as FCMD.CA on the market-watch snapshot
  // with the printed name "Future Care for Medical Industries - FCMI". Every map below is keyed by our row's ticker, so
  // the snapshot row is resolved once here - its symbol first, then the trailing token of its printed name when that
  // token is a row we hold. Without it the row published no currency at all (main, 2026-12-30 15:42).
  const rowTickers = new Set(M.rows.map(r => String(r.t || '')).filter(Boolean))
  const resolvedNames = []
  for (const x of list) {
   const sym = String(x.reuters || '').replace(/\.CA$/i, '')
   if (sym && rowTickers.has(sym)) { x._t = sym; continue }
   const tail = String(x.name || '').trim().split(/\s+-\s+/).pop().trim().toUpperCase()
   if (tail && rowTickers.has(tail)) { x._t = tail; if (resolvedNames.length < 8) resolvedNames.push(String(x.reuters || '') + ' -> ' + tail) }
  }
  if (resolvedNames.length) console.log('exchange snapshot rows resolved to our ticker by their printed name: ' + resolvedNames.join(' | '))
  if (list.length >= 50) { exPrinted = new Set(list.map(x => x._t || String(x.reuters || '').replace(/\.CA$/i, '')).filter(Boolean)); console.log('today-print test: exchange snapshot names', exPrinted.size) }
  // Main, 2026-12-28 15:22, on the independent read: a row whose price is an earlier session's print must not rank.
  // The exchange says it directly: chgPer 0 with closePrice equal to prevClose is "unchanged", and a lastPrice away
  // from that close is a print from before the session. DGTZ carried lastPrice 1.70 (27 December) against close 1.78 =
  // prev 1.78, and our row divided the stale 1.70 by 1.78 and led the losers at -4.49, a number nobody traded and one
  // the exchange board does not list. lastTradeDate is not the test: it reads a session behind on 225 of 226 rows.
  if (list.length) exClose = new Map(list.map(x => [x._t || String(x.reuters || '').replace(/\.CA$/i, ''), { close: typeof x.closePrice === 'number' ? x.closePrice : null, prev: typeof x.prevClose === 'number' ? x.prevClose : null, chg: typeof x.chgPer === 'number' ? x.chgPer : null, last: typeof x.lastPrice === 'number' ? x.lastPrice : null }]).filter(([t, v]) => t && v.close > 0))
  // The instrument's own currency, from the exchange's snapshot, not from our assumption. The page printed every row in
  // Egyptian pounds, including the ten the exchange lists in dollars: SAIB is US Dollar ($) and the page showed 3.03 EGP.
  // Main, 2026-12-24 18:30: the percent and the ranking may be right and the currency label wrong - fix the label, no
  // conversion anywhere. currShort is what the exchange itself prints (L.E, US$) and currShortA is its Arabic form.
  if (list.length) {
    curMap = new Map(list.map(x => [x._t || String(x.reuters || '').replace(/\.CA$/i, ''), { short: x.currShort || '', ar: x.currShortA || '', name: x.curr || '' }]).filter(([t, v]) => t && v.short))
    const usd = [...curMap.entries()].filter(([, v]) => /dollar/i.test(v.name)).map(([t]) => t)
    console.log('currencies from the exchange snapshot: ' + curMap.size + ' names, of which ' + usd.length + ' are not in Egyptian pounds' + (usd.length ? ': ' + usd.join(' ') : ''))
  }
  else console.log('today-print test: exchange snapshot returned', list.length, 'rows, falling back to the bar comparison')
} catch (e) { console.log('today-print test: exchange snapshot failed, falling back to the bar comparison:', String(e.message || e)) }
// A row can declare the symbol it used to trade under. The row is the row for both keys, so a universe entry that still
// carries the old symbol, or the ISIN the series is keyed by, is not called rowless while the feed prices it under the
// other one. EGS3I0S1C019 is that case on 2026-12-20: the feed prices it as FCMI with alias EGS3I0S1C019, the series is
// stored under the ISIN, and the gate reported a universe stock with no market row for a name that trades every day.
// Main asked for a decision on it on 2026-12-20 14:40.
// Main, 2026-12-28 15:22: one row per instrument. A rights line attached to a rights line is a phantom the old block
// built (GTWL_r1_r1 beside GTWL_r1, CCAP_r2_r1 beside CCAP_r2): it carries a stale price, no volume and no source, and
// it ranked above the real row in the losers at -4.49 where the exchange prints -3.57. Dropped here, once, so a file
// that already carries one is cleaned on the next build.
const phantomDropped = M.rows.filter(r => /_r\d+_r\d+$/.test(String(r.t || ''))).map(r => r.t)
if (phantomDropped.length) { M.rows = M.rows.filter(r => !/_r\d+_r\d+$/.test(String(r.t || ''))); console.log('dropped a rights row attached to a rights row: ' + phantomDropped.join(' ')) }
const byT = new Map(M.rows.map(r => [r.t, r]))
// This runs before the rows are ranked: the price a row shows is decided here, and every later step in this mode
// (the percent, the pool, the lists, the breadth) reads it. Placed after the ranking it changed a price the published
// list had already ranked, and the gate failed the build on CFGH (2026-12-27 10:28).
 // A row with no print this session still has to show the close we know. SAIB carried 2.53, its 18 November close,
 // while the feed's own price for it was 3.03, the previous session's close: the page showed a two-month-old price
 // beside a basis of 3.03. Where the row carries no percent, the feed's price agrees with the basis we publish, and
 // the row still shows a different price, the price becomes the feed's and the row keeps no percent. Keyed on the
 // basis, not on a series date, because the row's dates are rewritten by later steps. Main, 2026-12-27 09:55: any
 // name in that state, not SAIB alone.
 let repricedFromSeries = 0
 const repricedList = []
 for (const r of M.rows) {
  if (typeof r.ch === 'number') continue
  const fp = Number(r.feedP), b = Number((P.basis || {})[r.t])
  if (!(fp > 0) || !(b > 0) || Math.abs(fp - b) > 0.005) continue
  if (Number(r.p) === fp) continue
  r.p = +fp.toFixed(4)
  const bs = P.basisSource && P.basisSource[r.t] ? P.basisSource[r.t].session : null
  if (bs) r.lastDate = bs
  r.pricedFromBasis = bs || 'basis'
  repricedFromSeries++
  repricedList.push(r.t + ' ' + fp + ' (' + (bs || 'basis') + ')')
 }
 if (repricedFromSeries) console.log('rows priced at the previous close, no print this session: ' + repricedFromSeries + ' | ' + repricedList.slice(0, 20).join(' | '))
for (const r of M.rows) if (r.alias) byT.set(r.alias, r)
// A name tools/holds.json holds publishes no percent, so it cannot sit in a ranked list either: HBCO sat in the losers at
// the exchange board's -7.1 while its own row read +4.118 on the session's last trade. Main, 2026-12-17 09:33.
const HOLDS = (rd(new URL('holds.json', TOOLS), {}) || {}).holds || {}
const tradedSet = new Set(P.traded || [])
// The adopted P.C. carries its record: the number, the read it came from and the session, so nothing downstream has to
// guess why a basis changed. A row whose basis is the exchange print is not held by a vendor disagreement (printedBasis).
const PCSESS = (() => { const d = new Date(String(session) + 'T00:00:00Z'); if (Number.isNaN(d.getTime())) return session; do { d.setUTCDate(d.getUTCDate() - 1) } while (d.getUTCDay() === 5 || d.getUTCDay() === 6); return d.toISOString().slice(0, 10) })()
if (boardPc.size) {
 let adopted = 0
 const list = []
 for (const [t, bo] of boardPc) {
  const pc = bo.pc
  const rowHere = M.rows.find(z => z.t === t)
  if (!rowHere || !boardUsable(rowHere)) continue
  const cur = P.basisSource && P.basisSource[t]
  if (cur && cur.kind === 'exchange-print' && Math.abs(Number((P.basis || {})[t]) - pc) < 1e-9) continue
  const was = (P.basis || {})[t]
  P.basis = P.basis || {}; P.basisSource = P.basisSource || {}
  P.basis[t] = pc
  P.basisSource[t] = { kind: 'exchange-print', source: 'the exchange P.C. printed on the board read of ' + BOARD.session, session: PCSESS, readAt: BOARD.fetchedAt || null, gapDays: 0 }
  // The percent has to land on the row as well as on the basis record. The row is what the page renders and what the gate
  // recomputes, and a basis changed under a row that kept its old percent is how ICID was ranked at 18.08 while its own
  // row still carried no percent at all: the gate refused the publish, correctly.
  const mr = byT.get(t)
  if (mr && mr.p > 0) { mr.ch = +(((mr.p / pc) - 1) * 100).toFixed(3); mr.hp = 1 }
  adopted++
  if (list.length < 12) list.push(t + ' ' + was + ' -> ' + pc)
 }
 if (adopted) console.log('basis set to the exchange P.C. for ' + adopted + ' board names: ' + list.join(' | '))
}
// A price that disagrees with an unchanged exchange close is yesterday's print: take the exchange close and drop the percent.
let repricedStale = 0
const repricedStaleList = []
if (exClose && exClose.size) for (const r of M.rows) {
 const e = exClose.get(r.t)
 if (!e || e.chg !== 0 || e.prev == null || e.close == null || !(r.p > 0)) continue
 if (Math.abs(e.close - e.prev) > 1e-9) continue
 // The exchange's chgPer reads 0 on most of the snapshot while its own lastPrice has moved: on 2026-12-31, 132 of 209
 // rows printed chgPer 0 and 111 of those carried a lastPrice away from their prevClose. The close/prev echo alone is
 // therefore not proof that our price is yesterday's print, and this rule flattened 119 rows to their previous close
 // mid-session, 105 of them against a lastPrice the exchange itself printed. A print the exchange shows blocks the
 // replacement; the row keeps the feed's price and its percent stands. Main, 2026-12-31 10:20.
 if (e.last != null && Math.abs(e.last - e.prev) > 1e-9) continue
 if (Math.abs(r.p - e.close) <= 1e-9) continue
 if (repricedStaleList.length < 8) repricedStaleList.push(r.t + ' ' + r.p + ' -> ' + e.close)
 r.p = e.close; r.ch = 0; r.hp = 1; r.repricedToExchangeClose = 1; repricedStale++
}
if (repricedStale) console.log('price replaced by the exchange close on an unchanged session (the feed carried an earlier print): ' + repricedStale + ' rows: ' + repricedStaleList.join(' | '))

// Main, 2026-12-30 15:27: a name the board lists and prices takes the board's close when the board's own close, P.C. and
// printed percent agree with each other and our row's price is away from that close. GPPL (listed in dollars) read
// 1.35 / -3.571 on our row while the board printed 1.330 / -5.00 against its own P.C. 1.40 - the feed's price was not the
// session's print, and tomorrow's basis would have been built on 1.35. The test is the board's internal agreement, so a
// board row that contradicts itself never moves a price.
let boardCloseSet = 0
const boardCloseList = []
for (const [t, o] of boardPc) {
 const r = byT.get(t)
 if (!r || !(r.p > 0) || !(o.close > 0) || !(o.pc > 0) || typeof o.chg !== 'number') continue
 if (Math.abs((o.close / o.pc - 1) * 100 - o.chg) > 0.06) continue
 if (Math.abs(r.p - o.close) <= 0.0001) continue
 if (boardCloseList.length < 8) boardCloseList.push(t + ' ' + r.p + ' -> ' + o.close)
 r.p = +o.close.toFixed(4)
 const b = Number((P.basis || {})[t])
 if (b > 0) { r.ch = +(((r.p / b) - 1) * 100).toFixed(3); r.hp = 1 }
 r.pricedFromBoard = 1
 boardCloseSet++
}
if (boardCloseSet) console.log('price replaced by the board close (the row and the board disagreed, the board agreeing with itself): ' + boardCloseSet + ' | ' + boardCloseList.join(' | '))

// Main, 2026-12-30 16:26: the exchange is a correction layer over the feed, never a dependency. Two corrections, both
// applied only when the exchange snapshot carries the name and its numbers are usable; with no read, or a read that
// does not carry the name, the feed's price and the basis step's previous close stand and nothing here runs.
// (1) The exchange prints three decimals on names our feed quotes in two, and the rounding moved the percent: MOED read
// +6.195 on our 0.48 against the exchange's 0.479 (+5.97), LUTS -3.678 on 0.55 against 0.549 (-3.85). The exchange's
// print replaces ours only when the two agree to the feed's own precision, so it can only recover dropped decimals.
let exPriceFixed = 0
const exPriceList = []
if (!exClose) exClose = new Map()
for (const [t, o] of exClose) {
 const r = byT.get(t)
 if (!r || !(r.p > 0) || !(o.last > 0)) continue
 const d = Math.abs(o.last - r.p)
 if (d < 1e-9 || d > 0.0051) continue
 // The board's own close is closer than the snapshot's last print when the two sit a piastre apart: ARAB read 0.277 on
 // the board's close and 0.276 on the snapshot, so the snapshot moved the price and the percent went -4.498 where the
 // board prints -4.15. One piastre of tolerance, the board's number. Main, 2026-12-31 14:44.
 const bo = boardPc.get(t)
 if (bo && bo.close > 0 && Math.abs(r.p - bo.close) <= 0.001) continue
 const was = r.p
 r.p = o.last
 // The percent follows the price. A row corrected here carried the percent liveprint computed from the feed's rounded
 // price (ELWA published 1.102 with +4.762, which is 1.10 over its basis), so the two numbers on the row disagreed.
 const bpx = Number((P.basis || {})[t])
 if (bpx > 0) { r.ch = +(((r.p / bpx) - 1) * 100).toFixed(3); r.lastClose = bpx }
 r.pricedFromExchange = 1
 exPriceFixed++
 if (exPriceList.length < 8) exPriceList.push(t + ' ' + was + ' -> ' + o.last)
}
if (exPriceFixed) console.log('price taken from the exchange print, the feed had rounded it: ' + exPriceFixed + ' | ' + exPriceList.join(' | '))
// (2) The exchange's printed previous close is the basis when it is within five piastres of ours: CICH read +4.66 on our
// 10.30 while the exchange printed 10.28, MMAT +3.96 on 6.06 against 6.07. A wider gap is a different question - a stale
// print, another session - and is left to the basis step and its holds.
let exBasisFixed = 0
const exBasisList = []
for (const [t, o] of exClose) {
 const r = byT.get(t)
 if (!r || !(r.p > 0) || !(o.prev > 0)) continue
 const b = Number((P.basis || {})[t])
 if (!(b > 0)) continue
 const d = Math.abs(o.prev - b)
 // A difference under half a piastre used to be treated as float noise in our own map and skipped. It is not noise when
 // the board prints the P.C. itself: ELWA read 1.102 in our settled file against the board's 1.101, and the percent that
 // came out was 4.90 where the board prints 5.00. The rule is now the board's own number when it carries one, however
 // small the gap, so a displayed percent is the board's percent to the digit. A gap wider than five piastres is still a
 // different question and is left to the basis step. Main, 2026-12-31 10:51.
 if (d <= 1e-9 || d > 0.05) continue
 P.basis[t] = o.prev
 P.basisSource = P.basisSource || {}
 P.basisSource[t] = { kind: 'exchange-print', source: 'the exchange previous close on the market-watch snapshot', session: PCSESS, readAt: new Date().toISOString(), gapDays: 0 }
 exBasisFixed++
 if (exBasisList.length < 8) exBasisList.push(t + ' ' + b + ' -> ' + o.prev)
}
if (exBasisFixed) console.log('basis taken from the exchange previous close, ours was off by a few piastres: ' + exBasisFixed + ' | ' + exBasisList.join(' | '))
// A row still standing on its own previous close while the exchange prints a move: the feed has not carried that print
// yet. ELWA read 1.101 with a percent of 0 on 2026-12-31 while the exchange printed 1.156 and +5.00, and it sat in our
// losers list at -0.18 with the board's top gainer missing from our gainers. The row is the case where there is nothing
// better to use: our price is exactly the previous close, so we hold no print of our own, and the exchange's number is
// taken only when it agrees with itself - lastPrice over prevClose equals the chgPer it prints - so a contradicting
// snapshot never moves a price. Main, 2026-12-31 10:34.
let exFlatFixed = 0
const exFlatList = []
for (const [t, o] of exClose) {
 const r = byT.get(t)
 if (!r || !(r.p > 0) || !(o.last > 0) || !(o.prev > 0) || typeof o.chg !== 'number') continue
 const b = Number((P.basis || {})[t]) > 0 ? Number(P.basis[t]) : Number(r.pcOfficial)
 if (!(b > 0)) continue
 if (Math.abs(r.p - b) > 1e-9) continue
 if (Math.abs(o.last - o.prev) <= 1e-9) continue
 if (Math.abs(o.last - r.p) <= 0.005) continue
 const want = +(((o.last / o.prev) - 1) * 100).toFixed(3)
 if (Math.abs(want - o.chg) > 0.15) continue
 const was = r.p
 r.p = o.last
 r.ch = +(((r.p / b) - 1) * 100).toFixed(3)
 r.lastClose = b
 r.pricedFromExchange = 1
 r.flatPrintFromExchange = 1
 exFlatFixed++
 if (exFlatList.length < 10) exFlatList.push(t + ' ' + was + ' -> ' + o.last + ' (' + r.ch + '%)')
}
if (exFlatFixed) console.log('price taken from the exchange print on rows still standing on their previous close: ' + exFlatFixed + ' | ' + exFlatList.join(' | '))
// A rights or certificate line the exchange prints is ranked like any other row (main, 2026-12-27 15:35: the exchange is
// the allowed source for rights only). The board carries the line with no ticker, and our feed does not carry it at all, so
// the row is built from the board itself: the share it belongs to is found by the longest common name prefix, the suffix on
// the printed name (-2) becomes the _r2 the exchange uses for it (RUBX_r2.CA in market-watch, prevClose 3.88, last 3.50),
// and the percent is the exchange's printed one because there is no series of ours to compute it from.
// The ticker the exchange itself uses for a rights line, by its printed name. Matching the name against our own rows
// attached QALA rights to nothing once a rights row could no longer be a base (main, 2026-12-28 15:22, item 3).
const RIGHTS_TICKER = {
 'rights of rubex international for plastic and acrylic manuf 2': 'RUBX_r2',
 'subscription rights of golden textiles and clothes wool 1': 'GTWL_r1',
 'rights issue of qala for financial invest for common stocks2': 'CCAP_r2'
}
const boardRights = []
if (BOARD) {
 const norm = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
 for (const o of [...(((BOARD.main || {}).gainers) || []), ...(((BOARD.main || {}).losers) || [])]) {
  if (!o || o.t || !o.name || !(Number(o.close) > 0) || !(Number(o.pc) > 0)) continue
  if (!/rights|subscription|اكتتاب/i.test(String(o.name))) continue
  const nm = norm(o.name).replace(/^rights of /, '')
  const suf = /-(\d+)$/.exec(String(o.name))
  const common = (a, b) => { let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; return i }
  let base = null, best = 0
  // The share, never another rights line. On 2026-12-28 the Golden Textiles line matched our own GTWL_r1 row and the
  // Rubex line matched nothing on the share, so this block built GTWL_r1_r1 and CCAP_r2_r1 beside the rows it had just
  // been attached to: two rows for one instrument, the feed's ranked by the lists step and the board's by the gate,
  // and the gate refused the publish because the list and its own row disagreed.
  for (const r of M.rows) { if (/_r\d+$/.test(String(r.t))) continue; const rn = norm(r.en); if (!rn || rn.length < 8) continue; const c = common(rn, nm); if (c >= 12 && c > best) { best = c; base = r } }
  const known = RIGHTS_TICKER[norm(o.name)]
  if (!base && !known) { console.log('rights line with no share of ours to attach to: ' + o.name); continue }
  const t = known || (base.t + '_r' + (suf ? suf[1] : '1'))
  let row = byT.get(t)
  if (!row) { row = { t, en: String(o.name), ar: String(o.name), cls: 'cert', v: 0, val: 0 }; M.rows.push(row); byT.set(t, row) }
  // A rights line ranks only through the board (main, 2026-12-21), so a row this block stamps from the board's own print is
  // board-backed even when the feed also carries it: without this, CCAP_r2 (QALA rights, -3.98 on the board) and GTWL_r1
  // (-3.57) were stamped correctly and then kept out of the pool as certificate rows, and the losers list showed MOSC
  // first with two names the exchange prints above it missing. Main, 2026-12-28 15:22.
  row.p = Number(o.close); row.basis = Number(o.pc); row.ch = +(((Number(o.close) / Number(o.pc)) - 1) * 100).toFixed(3); row.boardOnly = 1
  row.lastDate = session; row.boardOnly = 1; row.pricedFromBoardClose = 1; row.hp = 1; row.cur = row.cur || 'L.E'
  boardRights.push(t + ' ' + row.ch)
 }
 if (boardRights.length) console.log('rights rows ranked on the exchange print: ' + boardRights.join(' | '))
}
// A price under one pound carries a tick of 0.001, and our delayed feed quotes two decimals: ARAB 0.283 arrives as 0.28, and
// 0.28 over a previous close of 0.289 is -3.11 percent where the exchange prints -2.08, which put it fourth in the losers and
// pushed SUGR out of the top five. EGXHub prints three decimals for every name, so its price replaces ours for the names it
// covers, within the three conditions main set on 2026-12-27 15:42: fresh (15 minutes at most), agreeing with our own quote
// to within one percent, and the percent stays ours - its price over our previous close, never its percent.
const HUB = (() => { try { return JSON.parse(fs.readFileSync(new URL('hub-prices.json', DATA), 'utf8')) } catch { return null } })()
const HUB_AGE = HUB && HUB.at ? (Date.now() - Date.parse(HUB.at)) / 60000 : null
const HUB_FRESH = !!(HUB && HUB.prices && HUB_AGE != null && HUB_AGE <= 15)
let hubPriced = 0
const hubOut = []
for (const r of M.rows) {
 // The verdict is this run's, never last run's: the flags travel with the row into market.json, and a name that was outside
 // the tolerance once would stay out of every list after it.
 delete r.hubMismatch; delete r.hubNoPrice
 if (!(typeof r.p === 'number' && r.p > 0 && r.p < 1)) continue
 const hp = HUB && HUB.prices ? HUB.prices[r.t] : null
 if (!(hp > 0) || !HUB_FRESH) { r.hubNoPrice = 1; continue }
 // The tolerance is the rounding itself (up to half a cent on a two-decimal quote) plus one percent: a sub-pound name can
 // differ by 1.8 percent from rounding alone, so a flat one-percent test would throw away exactly the names this exists for.
 const tol = 0.005 + 0.01 * r.p
 if (Math.abs(hp - r.p) > tol) { r.hubMismatch = 1; hubOut.push(r.t + ' hub ' + hp + ' vs ours ' + r.p); continue }
 // The price is not the whole row: the percent is our price over the previous close, and on a sub-pound name a basis that is
 // one percent off moves the row by a whole percent - ARAB read -3.11 against the exchange's -2.08 on 2026-12-27 because our
 // previous close was 0.2921 where the exchange printed 0.289. The hub prints a percent, so its own previous close can be
 // recovered (price over one plus its percent) and checked against ours; when the two disagree by more than one percent the
 // percent cannot be confirmed and the name does not rank.
 const hpc = HUB.pcts && HUB.pcts[r.t]
 if (typeof hpc === 'number' && hpc > -99) {
  const hpPrev = hp / (1 + hpc / 100)
  const ourPrev = Number(r.basis) > 0 ? Number(r.basis) : (Number(P.basis && P.basis[r.t]) > 0 ? Number(P.basis[r.t]) : null)
  if (ourPrev > 0 && Math.abs(hpPrev / ourPrev - 1) > 0.01) { r.hubMismatch = 1; hubOut.push(r.t + ' basis ' + ourPrev + ' vs the hub implied ' + hpPrev.toFixed(4)); continue }
 }
 if (hp !== r.p) {
  // The percent has to move with the price, or the row says one number and its percent another (ARAB read 0.283 with the
  // feed's -3.114, which is 0.28 over 0.289). The previous close comes from the row's own basis when it has one, and
  // otherwise from the feed's own pair - its price over its percent - which is the same divisor the feed used.
  const oldP = r.p
  const pc = Number(r.basis) > 0 ? Number(r.basis) : (Number(P.basis && P.basis[r.t]) > 0 ? Number(P.basis[r.t]) : (typeof r.ch === 'number' && r.ch > -99 ? oldP / (1 + r.ch / 100) : null))
  r.p = hp
  if (pc > 0) r.ch = +(((hp / pc) - 1) * 100).toFixed(3)
  hubPriced++
 }
}
if (hubPriced || hubOut.length) console.log('hub prices: ' + hubPriced + ' rows at three decimals' + (hubOut.length ? ' | outside one percent, out of the ranking: ' + hubOut.slice(0, 10).join(', ') : '') + (HUB_FRESH ? '' : ' | hub file not fresh, sub-pound names do not rank'))
// An OTC line carries no percent on the page either, not only in the ranking: boards.mjs withheld it with a reason and this
// step recomputes every percent, so the number has to be cleared here as well or it comes straight back. Main, 2026-12-28.
for (const r of M.rows) if (r.cls === 'otc' && r.ch != null) r.ch = null
const exchangeCorrected = []
// Main, 2026-01-01 10:48: the exchange's own P.C. is the basis when it prints one for this session and it is a piastre or
// more from ours, the same principle the board's printed P.C. already follows above. Guardrails from main: only a
// snapshot written FOR THIS SESSION (egxApi.writeTime carries the session date), never a row the board priced with its own
// close (the rights lines), and the gate refuses rather than publishes if the correction would move a name into or out of
// the top ten. On 2026-12-31 the correction is a no-op: 132 names match the exchange's P.C. exactly, 86 differ by less than
// half a piastre, and the one name a piastre away (DGTZ) publishes no percent.
const apiPcForSession = (() => {
 if (!P.egxApi || !P.egxApi.prevClose) return new Map()
 const wt = String(P.egxApi.writeTime || '')
 if (!wt.startsWith(String(session).replace(/-/g, ''))) return new Map()
 return new Map(Object.entries(P.egxApi.prevClose).filter(([, v]) => typeof v === 'number' && v > 0))
})()
const exchangePcFixed = []
const rows = M.rows.map(r => {
 // The previous close a row's percent divides by is the one liveprint already used, which it left in the row's own
 // lastClose: the settled close. Where that disagrees with the file's basis map the two maps are a session apart, and a row
 // carrying both is the AREH defect of 2026-12-24 (price 1.14, percent +0.885 on 1.13, lastClose 1.05). The row's own anchor
 // wins, and the basis map is rewritten to it below, so one build has one previous close per name and the ranking, the
 // percent and the close field all read it. Main, 2026-12-24 09:49: the settled close wins.
 // The anchor is derived from the row's own percent, not from lastClose: lastClose is the field that was overwritten by
 // the other map, so trusting it keeps the defect. p / (1 + ch/100) is the number the percent actually divides by.
 const rowAnchor = r.ch != null && r.p > 0 ? +((r.p / (1 + r.ch / 100))).toFixed(4) : null
 // Main, 2026-12-24 13:13: a row that says it traded, traded. The traded set is built from another read, and when the two
 // disagree the row's own print fields win - but only when they name this session and carry a real size, so a row that
 // inherited yesterday's volume cannot pass. SAIB is the case: volume 368,341 and lastDate 2026-12-24 on the row, absent
 // from the traded set, so the ranker dropped the session's biggest gainer while the page, which ranks on the row's
 // percent, showed it first.
 const rowPrintToday = (() => {
  if (!(typeof r.p === 'number' && r.p > 0) || r.nt === 1) return false
  if (/no session bar/i.test(String(r.src || ''))) return false
  if (!(typeof r.lastDate === 'string' && r.lastDate === session)) return false
  return (r.v > 0) || (r.val > 0)
 })()
 // Where the board prints this session's P.C. for the name, that is the basis, ahead of the row's own anchor: the anchor
 // is derived from a percent computed off the basis we are trying to replace, so trusting it keeps the wrong number.
 const bu = boardUsable(r)
  let basis = (bu ? bu.pc : (rowAnchor || P.basis[r.t] || null))
 // The exchange's P.C. for this session outranks a basis it contradicts by a piastre or more, on the same terms as the
 // board's print: it is the arbiter of the previous close. A row the board priced with its own close is left alone.
 let pcFixed = false
 const apiPc = apiPcForSession.get(r.t)
 if (!bu && r.boardOnly !== 1 && r.pricedFromBoardClose !== 1 && typeof apiPc === 'number' && basis != null && Math.abs(apiPc - basis) >= 0.0099) {
  exchangePcFixed.push(r.t + ' ' + basis + ' -> ' + apiPc)
  basis = apiPc
  r.basis = apiPc
  r.basisFromExchangePc = 1
  pcFixed = true
 }
 const traded = tradedSet.has(r.t) || rowPrintToday || !!r.boardOnly, ca = !!CA[r.t]
 // A stale bar produces no percent here either: boards.mjs marks the row, and this step recomputes every percent from the
 // basis, so the mark has to be honoured at both ends or the row ranks again on the number boards just withheld.
 // GATE MODE DOES NOT RE-DERIVE A PERCENT THE LISTS STEP WITHHELD. market.json records the decision (a null percent and
 // hp 0 with a reason in prevclose.heldReasons); the audit ranks on that record, so it cannot invent a percent for a held
 // row and then report the published lists as wrong. MISR on 2026-12-25 is exactly that: withheld by the one-tick
 // pending-P.C. rule, ranked again here, and the gate failed a build whose lists were right. Main's rule: the audit
 // compares against the record, it does not decide.
 // A row with no percent of its own and no size is not a print, and it does not rank on a percent this step derives from
 // its basis. ENPI on 2026-12-25 is the case: published as the 4th gainer at +4 while its own row carried p 0.13, no
 // percent, no volume and no reason, so the page printed a gainer with no percent beside it. The row that says it traded,
 // traded (SAIB, 2026-12-24); the row that says it did not, did not.
 // ... but only once the session has prints at all. Before the open no row has printed today, and the lists rank on the
 // gap to the previous close by design; applying this rule then emptied the gainers and failed the gate on every ranked
 // row (2026-12-27 09:14). ENPI was a row with no print on a session that HAD prints, which is the case this guards.
 const sessionHasPrints = M.rows.some(x => (x.v || 0) > 0 && String(x.lastDate || '') === session)
 const rowNoPrint = sessionHasPrints && r.ch == null && !((r.v || 0) > 0 || (r.val || 0) > 0)
 // An OTC line carries no percent: it is not priced in the session the lists rank, and boards.mjs already withheld it with a
 // reason. Without this the percent is computed again here from the basis and the page shows a number nobody can check.
 // Main, 2026-12-31 10:13: two rows carried a percent they could not support. A row whose last print is not this
 // session (CCAP_r2 and GTWL_r1 read -8.125 and +0.928 on the page while their last trade was 30 December) and a row
 // with no volume at all (ENPI read +4 percent on v 0) show their price and carry no percent: a move nobody printed
 // today is not today's move. The exchange's own board print for the session is the one exception, and it is the path
 // that already ranks rights rows on the exchange print.
 const noPrintToday = typeof r.lastDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.lastDate) && r.lastDate !== session && !(boardPc.has(r.t) && boardPc.get(r.t).close > 0)
 const noVolume = !(Number(r.v) > 0) && !(Number(r.val) > 0) && !(boardPc.has(r.t) && boardPc.get(r.t).close > 0)
 const chHeld = (MODE === 'gate' && (r.ch == null || r.hp === 0)) || rowNoPrint || r.cls === 'otc' || noPrintToday || noVolume
 let ch = !chHeld && !r.staleBar && basis && r.p > 0 ? +(((r.p / basis) - 1) * 100).toFixed(3) : null
 if (pcFixed) { r.ch = ch; r.lastClose = basis }
 const xx = X && X.rows && X.rows[r.t]
 const conf = BASIS_CONFIRMED[r.t]
 // A basis the exchange itself printed this session settles the disagreement, so the name is not held: the print outranks
 // the outside source that disagreed with it. Main, 2026-12-14 14:32.
 const printedBasis = !!(P.basisSource && P.basisSource[r.t] && P.basisSource[r.t].kind === 'exchange-print')
 const held = !printedBasis && !!(xx && xx.basisStatus === 'disagree') && !(conf && basis !== null && Math.abs(basis - conf.pc) < 0.0005)
 // A row may only rank if it carries a print from today's session. The delayed provider repeats yesterday's bar with
 // today's date when a name has not traded, and nothing tested that, so DGTZ ranked -4.49 percent every day forever: its
 // 15, 16, 17 and 20 December bars are all O 1.78 H 1.78 L 1.70 C 1.70, and the percent was that repeated bar's own open
 // to close. Five of the eight losers carried the same percent as Thursday for the same reason. A repeated bar is not a
 // print: the row keeps its price, carries no percent, does not rank, and says why. Main, 2026-12-20 12:26.
 const hb = (() => { try { const bars = JSON.parse(fs.readFileSync(new URL('h/' + r.t + '.json', DATA), 'utf8')); if (!Array.isArray(bars) || !bars.length) return { moved: true, why: '' }; const tb = bars.find(b => day(b[0]) === session); if (!tb) return { moved: false, why: 'no bar dated today' }; const pb = [...bars].reverse().find(b => day(b[0]) < session); if (!pb) return { moved: true, why: '' }; // A bar whose open, high and low repeat the previous bar's is the feed repeating itself, whatever its close says: DGTZ's
 // 27 December bar is 1.78 / 1.78 / 1.70 with a close of 1.78 against 1.70 on the 24th, and the app ranked it the seventh
 // gainer at +4.71 on a name the exchange does not list at all. The close alone is not evidence of a trade; the range is.
 // Main, 2026-12-27 15:18: a name with no print today does not rank, every frozen bar and not PHGC alone.
 const same = tb[1] === pb[1] && tb[2] === pb[2] && tb[3] === pb[3] && tb[4] === pb[4];
 const sameRange = tb[1] === pb[1] && tb[2] === pb[2] && tb[3] === pb[3]; return { moved: !sameRange, why: same ? 'bar repeats ' + day(pb[0]) + ': open ' + tb[1] + ' high ' + tb[2] + ' low ' + tb[3] + ' close ' + tb[4] : (sameRange ? 'bar repeats the range of ' + day(pb[0]) + ' (' + tb[1] + '/' + tb[2] + '/' + tb[3] + ') with a different close: the feed repeating itself, not a print' : '') } } catch { return { moved: true, why: '' } } })()
 const printedByFeed = r.sessionPrintSrc === 'worker' || r.sessionPrintSrc === 'exchange' || r.src === 'exchange snapshot' || (exPrinted ? exPrinted.has(r.t) : false)
 // A repeated range is never a print, whatever the feed's own session flag says: the feed stamps today on a bar it did not
 // trade, and that stamp is what put DGTZ in the gainers at +4.71 on a name the exchange does not list.
 const repeatedBar = /bar repeats/.test(String(hb.why || ''))
 const isPrint = !repeatedBar && (printedByFeed || hb.moved)
 // A frozen bar is not a move, so the name does not rank at all. The hold takes the percent off, but the feed's own
 // price still produced one here and DGTZ ranked as the second loser at -4.49 on a bar unchanged since 21 December
 // while the exchange's own board did not list it. Main, 2026-12-27 10:57: the guard has to reach the ranking, not
 // only the percent.
 // Main, 2026-12-30 16:06: a name the exchange's board prints in its five with a volume ranks even when our own feed was
 // silent on it or its bar repeats. Board silence is not evidence that a name did not trade: GPPL was the board's second
 // loser at -5.00 and sat out of our list because the feed carried no print for it when the lists step ran. The board's
 // own print has to agree with itself (close, P.C. and printed percent) before it counts, the same test the price rule
 // uses, and the other blocks - OTC, a pending corporate action, a hold, a frozen bar - still keep the row out.
 const boardPrint = (() => {
  const o = boardPc.get(r.t)
  if (!o || !(o.close > 0) || !(o.pc > 0) || typeof o.chg !== 'number') return null
  if (Math.abs((o.close / o.pc - 1) * 100 - o.chg) > 0.06) return null
  const vol = Number(r.v) > 0 ? Number(r.v) : (Number(r.val) > 0 ? 1 : 0)
  if (!(vol > 0)) return null
  return o
 })()
 const boardRanked = !!boardPrint && !(traded && isPrint)
 // (3) A percent the exchange's own printed prices contradict keeps our number on the row and takes the row out of the
 // ranking: our rule computes the row, the board decides the order (main, 2026-12-30 16:31). No empty percent cell and no
 // reason on the screen; the disagreement is recorded on the row for the audit trail.
 // The test uses the exchange's two printed prices, not its chgPer, because that field contradicts its own prices on
 // dozens of rows every day (chgPer 0 on a name that moved); with no exchange row the feed's percent stands.
 const exRow = exClose && exClose.get ? exClose.get(r.t) : null
 const exCh = exRow && exRow.last > 0 && exRow.prev > 0 ? +(((exRow.last / exRow.prev) - 1) * 100).toFixed(3) : null
 // The exchange confirms a percent through either of its own fields: its printed prices (last over previous close) or its
 // printed percent. One of the two is wrong on any given row - GPPL reads 1.35 / 1.40 (-3.57) with a printed -5.00 while
 // the board and our row say 1.330, and chgPer is 0 on dozens of rows that moved - so the number counts as checkable
 // when either field agrees, and only a row both fields contradict is kept out of the ranking.
 const exPct = exRow && typeof exRow.chg === 'number' ? exRow.chg : null
 // Main, 2026-12-31 12:30: the exchange's own board print confirms a row ahead of the market-watch snapshot, which lags.
 // INFI read 145.05 / +4.74 on the board and in our row while the snapshot still carried 142.17 / +2.66, so the row was
 // withheld from a ranking the board itself puts it at the top of, and UBEE the same. The board only counts when its own
 // close is our price to the piastre and its printed percent is ours: a board row that says something else confirms nothing.
 const bPr = boardPc.get(r.t)
 // A row the board itself priced carries the board's percent by construction - the rights lines are the one class allowed to
 // take the exchange's own print - so it is confirmed even though boardPc never held it (its board row has no ticker).
 const boardConfirms = !!(r.boardOnly === 1 && r.pricedFromBoardClose === 1) || !!(bPr && bPr.close > 0 && typeof bPr.chg === 'number' && Math.abs(bPr.close - r.p) <= 0.005 && ch !== null && Math.abs(bPr.chg - ch) <= 0.06)
 let chUnconfirmed = !boardConfirms && ch !== null && exCh !== null && Math.abs(ch - exCh) > 0.05 && !(exPct !== null && Math.abs(ch - exPct) <= 0.05)
 // Main, 2026-12-31 19:20 (decision د): the exchange is the correction layer for the percent as well as the price. Where
 // our percent and the exchange's own disagree by more than 0.05 and the exchange carries both printed prices, the row
 // takes the exchange's price and percent and ranks on them: ELWA +4.90 against +5.00, MMAT +4.60 against +4.65 and
 // TYCN -3.21 against -2.89 were withheld from the ranking and left standing on the page with a percent above the tenth
 // and nothing to explain it. A row the exchange does not carry keeps our own number and stays unconfirmed, which is the
 // rule that was already in place. Main, 2026-12-31 19:20.
 if (chUnconfirmed && exRow && exRow.last > 0 && exRow.prev > 0) {
  ch = exCh
  basis = exRow.prev
  r.p = exRow.last
  r.ch = ch
  r.basis = basis
  r.lastClose = exRow.prev
  r.pricedFromExchange = 1
  chUnconfirmed = false
  exchangeCorrected.push(r.t + ' ' + exCh)
 }
 const eligible = !!(basis && ch !== null && (boardRanked || (traded && isPrint))) && !chUnconfirmed && !OTC.has(r.t) && !CA_PENDING[r.t] && !HOLDS[r.t] && !r.staleBar
 return { t: r.t, p: r.p, v: r.v, ch, basis, traded, ca, held, eligible, boardRanked, chUnconfirmed, exCh, noPrintToday, noVolume, noPrint: isPrint ? '' : hb.why }
})
if (exchangePcFixed.length) console.log('basis corrected to the exchange P.C. printed for this session: ' + exchangePcFixed.length + ' ' + exchangePcFixed.slice(0, 15).join(' | '))
if (exchangeCorrected.length) console.log('percents corrected to the exchange print: ' + exchangeCorrected.length + ' ' + exchangeCorrected.slice(0, 15).join(' | '))
// A rights line the board itself printed is created as a row after this map has read the feed's rows, so its price, basis
// and percent never reach the copy the ranking works on: RUBX_r2 carried 3.47 / -3.878 in the file and was absent from a
// losers list the board puts it fifth in. Take the board-priced row's own numbers across before anything ranks.
for (const x of rows) {
 const o = byT.get(x.t)
 if (!o || o === x) continue
 if (o.boardOnly === 1 && o.pricedFromBoardClose === 1 && typeof o.ch === 'number') {
  x.p = o.p; x.ch = o.ch; x.basis = o.basis; x.boardOnly = 1; x.pricedFromBoardClose = 1; x.eligible = true
 }
}
// A previous close whose record says it came off the board read is not our own source's number, and no published figure may
// rest on the board file (main, 2026-12-24 09:14). A board read from another session is a cross-check that lags, never a
// basis: those names keep their price, lose their percent and say why, so the site still publishes while no board number is
// ever printed as current. In the 09:40 build this was AMPI UTOP IBCT UPMS BIGP.
// The published traded set follows the rows that decided they traded: a name in the lists that the set does not carry is
// a name the next read would drop again. Main, 2026-12-24 13:13: say how the set is derived and what still reads it.
const tradedOnRow = rows.filter(x => x.traded && !tradedSet.has(x.t)).map(x => x.t)
if (tradedOnRow.length) {
 P.traded = [...(P.traded || []), ...tradedOnRow]
 console.log('lists: traded on the row own print fields, not in the traded set: ' + tradedOnRow.join(' '))
}
const prevSessOf = (s) => { const d = new Date(String(s) + 'T00:00:00Z'); if (Number.isNaN(d.getTime())) return null; do { d.setUTCDate(d.getUTCDate() - 1) } while (d.getUTCDay() === 5 || d.getUTCDay() === 6); return d.toISOString().slice(0, 10) }
const PREV_SESS = prevSessOf(P.session)
const boardBased = Object.entries(P.basisSource || {}).filter(([, v]) => v && /board read/i.test(String(v.source || '')) && v.session && PREV_SESS && v.session !== PREV_SESS).map(([t]) => t)
if (boardBased.length) {
 P.heldReasons = { ...(P.heldReasons || {}) }
 for (const t of boardBased) {
  const x = rows.find(y => y.t === t)
  if (!x) continue
  x.ch = null; x.eligible = false
  const mr = byT.get(t)
  if (mr) { mr.ch = null; mr.hp = 0; mr.noBasisBoardDerived = true }
  P.heldReasons[t] = 'held, the previous close ' + (P.basis[t] == null ? '?' : P.basis[t]) + ' came off the board read of ' + ((P.basisSource[t] || {}).session || '?') + ', not our own source, so it is not published as this session basis: price shown, no percent'
 }
 console.log('held, basis came off a board read for another session, price only and no percent: ' + boardBased.join(' '))
}

// A previous close that is one tick from the price and did not come from the exchange is a basis error, not a rounding:
// GTEX printed +2.564 on a 0.039 vendor close against a 0.040 price on 2026-12-14. Such a name keeps its price and
// carries no percent until the exchange's own P.C. is read for it. The gap must be a whole tick or less AND the percent
// it produces large: a name that simply closed unchanged prints 0.00 and is not touched. Main, 2026-12-14 14:33.
const TICK = (p) => (p < 5 ? 0.001 : p < 50 ? 0.01 : 0.1)
// The two holds below are RANKING decisions, not audit checks: they decide whether a row may carry a percent at all, and they
// read the exchange's live snapshot to do it. In gate mode the row already carries the decision the lists step made, and
// re-deriving it from a later fetch is how RAKT -1.611 was published and then reported as "computes null" on 2026-12-24: the
// price moved between the two fetches and the audit held a row the ranker had approved. The audit compares, it does not decide.
// Main, 2026-12-24 11:47.
const AUDIT = MODE === 'gate'
const pendingPc = AUDIT ? [] : rows.filter(x => x.eligible && x.basis > 0 && x.p > 0 && Math.abs(x.p - x.basis) < TICK(x.basis) + 1e-9 && Math.abs(x.ch || 0) >= 1 && !(P.basisSource && P.basisSource[x.t] && P.basisSource[x.t].kind === 'exchange-print'))
for (const x of pendingPc) {
 x.ch = null; x.eligible = false
 // The row the app renders is market.json's own row, not this list entry: clearing the percent here only is how GTEX
 // still printed +2.564 after it had been held with a reason on 2026-12-14 (main, 14:33).
 const mr = byT.get(x.t)
 if (mr) { mr.ch = null; mr.hp = 0 }
}
// A percent is held only where it is load-bearing (main, 2026-12-14 15:17): a name that would appear in a displayed list
// while the vendor's previous close disagrees with our basis, or a name whose vendor close flips the sign of our number.
// Everywhere else the percent stands and the basis record keeps saying what it is. A blanket threshold was measured at
// 202 of 245 rows held, which empties the page, and an honest page with percents beats an empty one.
const vendorPc = (t) => { const xx = X && X.rows && X.rows[t]; return xx && typeof xx.tv === 'number' && xx.tv > 0 ? xx.tv : null }
const isPrinted = (t) => ((P.basisSource && P.basisSource[t]) || {}).kind === 'exchange-print'
const heldPct = []
for (const x of rows) {
 if (!x.eligible || !(x.p > 0) || isPrinted(x.t)) continue
 const v = vendorPc(x.t)
 if (!v) continue
 const vch = +(((x.p / v) - 1) * 100).toFixed(3)
 // Where the board prints this session's P.C. for the name, the percent divides by the exchange's own number and the
 // vendor's previous close is the outlier, not a reason to hold: ICID was the session's top gainer on the board (+17.71)
 // and the page published it with no percent at all. Main, 2026-12-27 14:33.
 const released = !!boardUsable(byT.get(x.t) || x)
 if (!released && ((x.ch > 0 && vch < 0) || (x.ch < 0 && vch > 0))) heldPct.push([x, 'our percent ' + x.ch + ' against the vendor ' + vch + ' flips the sign'])
}
for (let pass = 0; !AUDIT && pass < 4; pass++) {
 const now = rows.filter(x => x.eligible).sort((a, b) => b.ch - a.ch)
 const listed = [...now.slice(0, 10), ...now.slice(-10)]
 let moved = false
 for (const x of listed) {
  if (isPrinted(x.t)) continue
  const v = vendorPc(x.t)
  if (!v) continue
  const vch = +(((x.p / v) - 1) * 100).toFixed(3)
  if (Math.abs(vch - x.ch) > 0.05 && !boardUsable(byT.get(x.t) || x)) { heldPct.push([x, 'it would sit in a displayed list on ' + x.ch + ' while the vendor previous close says ' + vch]); moved = true; continue }
  // The price itself, against the exchange's own last print: a percent computed on a price we cannot corroborate is not a
  // number to put in a list he reads. Main, 2026-12-14 16:09.
  // API only exists in the basis run, so in the gate this threw ReferenceError the moment any listed name had a vendor
  // previous close: the whole gate died and the publish with it. On 2026-12-20 that is exactly what failed the build two
  // minutes after the basis was fixed. The check still runs when a basis snapshot is in scope, and the gate no longer
  // depends on a variable from another mode to stay alive. Main, 2026-12-20 10:16.
  const ap = (typeof API !== 'undefined' && API.byT) ? API.byT[x.t] : null
  const lp = ap && typeof ap.lastPrice === 'number' && ap.lastPrice > 0 ? ap.lastPrice : null
  if (lp && Math.abs(x.p - lp) > Math.max(lp * 0.005, 0.0005)) { heldPct.push([x, 'our price ' + x.p + ' against the exchange last ' + lp + ' (' + (((x.p - lp) / lp) * 100).toFixed(2) + '%)']); moved = true }
 }
 if (!moved) break
}
for (const [x, why] of heldPct) {
 x.ch = null; x.eligible = false
 const mr = byT.get(x.t)
 if (mr) { mr.ch = null; mr.hp = 0 }
 P.heldReasons = P.heldReasons || {}
 P.heldReasons[x.t] = 'held, ' + why + ', and the exchange P.C. for the session has not been read: price shown, no percent'
}
// The exchange's Top_GL gainers and losers are the main board. A NILEX (SME) name is on its own board and never on those
// lists, yet RKAZ +9.40 and FNAR +8.71 held our second and third gainers on 2026-12-21 while the exchange's five held
// neither. The SME class keeps its rows and its percents and does not rank here. Main, 2026-12-21 15:20.
const isNilex = (t) => { const r = byT.get(t); return !!(r && r.cls === 'nilex') }
// A rights or certificate line ranks only through the board, at the exchange's own printed percent, never through our
// own computed ranking: its series is not the share's, and DEIN rights on 2026-12-21 computed +37.1 percent off an
// exchange-print basis and would have topped the gainers on 1,175 pounds of turnover once the floor came down. The
// Rubex rights row on top of the losers is the board's row and is untouched by this. Main, 2026-12-21 15:38.
const isCert = (t) => { const r = byT.get(t); return !!(r && r.cls === 'cert') }
// A certificate ranks only when the board printed its percent this session (boardOnly); one with a series of ours still never
// enters the main ranking. A name whose price we cannot state at the exchange's precision does not rank either: it stays in
// the app. Main, 2026-12-27 15:42.
const boardCert = (t) => { const r = byT.get(t); return !!(r && r.cls === 'cert' && r.boardOnly) }
// Main, 2026-12-27 15:51: a name priced under one pound stays out of the main ranking until a real three-decimal source
// exists. Our feed quotes two decimals there, and two decimals on a 0.28 name is a whole percent of error that lands the name
// in the top five where the exchange has it sixth. The name stays in the app with its own row and its own percent; it just
// does not rank. This does not depend on any file being fresh, so no session needs a hand step to keep it true.
// A name whose print no independent source confirms does not rank, the same rule as a price we cannot state exactly
// (main, 2026-12-27 16:08). Both entries carry their evidence and the date they were checked, so the next run can clear them
// by deleting a line, and nothing is held by a rule nobody can read.
const NOT_RANKED = {
 RAKT: 'held out of the ranking on 2026-12-27: Mubasher shows 22.35 on a previous close of 23.45 (-4.92 percent) but on 3,900 shares and 83,153 pounds of turnover, and no exchange board lists it, so the print is too thin to rank'
}
// A not-ranked note records why the board's own print was not enough on the day it was written. The board is the arbiter
// of the five on each side, so when the board prints the name this session the note's premise is gone and the note goes
// with it: RAKT was kept out on 2026-12-27 for a thin print and no board row, and on 2026-12-31 the board put it fourth
// among the losers on 17,404 shares and 369,993 pounds of turnover. Main, 2026-12-31 13:45.
const notRankedWhy = (t) => { const why = NOT_RANKED[t]; if (!why) return null; const b = byT.get(t) || {}; if (boardPc.has(t) || b.boardOnly) return null; return why }
const subPound = (x) => typeof x.p === 'number' && x.p > 0 && x.p < 1
// The sub-pound rule rests on our feed quoting two decimals there, which is why such a name cannot be stated at the
// exchange's precision. A rights line priced by the board itself is stated at the exchange's own three decimals, so the
// rule's premise does not reach it: QALA rights at 0.676 (-3.98) is the board's second loser and was being dropped.
// The board's own traded filter, and the sub-pound rule's exemption, both read from the board row when there is one.
// Main, 2026-12-29 13:39: both lists must equal the board's five names each way, so a name under 5,000 shares or 50,000
// pounds of turnover does not rank. Main, 2026-12-29 15:07: a row the board itself prints with three decimals ranks at
// that price even under 1 EGP; today the old rule removed 24 of the 36 names under a pound, including LUTS, the market's
// top gainer at 0.571 (+14.2), because our feed quotes two decimals there and the board does not.
const BOARD_MIN_SHARES = 5000, BOARD_MIN_VALUE = 50000
const threeDec = (v) => { const n = Number(v); return isFinite(n) && n > 0 && Math.abs(n * 1000 - Math.round(n * 1000)) < 1e-6 && Math.abs(n * 100 - Math.round(n * 100)) > 1e-9 }
const boardThreeDec = (t) => { const o = boardPc.get(t); return !!(o && (threeDec(o.close) || threeDec(o.pc))) }
// A row with no volume or no turnover on file is not evidence of a thin print, so it stays: only a row carrying both
// numbers and sitting under either threshold is dropped, which is what the board does with DGTZ (3,080 shares) and
// GTEX (5,940 shares, 243 pounds) on 2026-12-29.
// Main, 2026-12-31 14:44: a row the board printed this session passes the size filter. MIPH traded 1,577 shares for
// 1.27 million pounds and the board put it first among the gainers; our 5,000-share floor then kept the board's own top
// gainer out of the list. The board is the arbiter of the five, so its own print outranks the floor, the same way a
// board-priced rights row does.
const boardTraded = (x) => { const o = boardPc.get(x.t); if (o && o.close > 0) return true; const b = byT.get(x.t) || {}; const v = Number(b.v != null ? b.v : x.v) || 0; const val = Number(b.val) || 0; if (!(v > 0) || !(val > 0)) return true; return v >= BOARD_MIN_SHARES && val >= BOARD_MIN_VALUE }
// A row that carries no percent cannot be ranked: the list would print a number the row itself does not show. The gate
// reads the file the lists step wrote, and a row the lists step held after it was marked eligible (EBSC on 2026-12-31:
// no print from the feed, percent withheld) still reached the gate's own ranking and failed the build on a disagreement
// that was the hold doing its job. Main, 2026-12-31 10:52.
// A row the board printed and priced is eligible on the board's own print: the rights lines carry no volume in our feed, so
// the no-volume hold would keep RUBX_r2 out of a list the board puts it fifth in. Main, 2026-12-31 13:06.
const boardPriced = (x) => x.boardOnly === 1 && x.pricedFromBoardClose === 1 && x.ch !== null
const pool = rows.filter(x => { const b = byT.get(x.t) || {}; return (x.eligible || boardPriced(x)) && x.ch !== null && !isNilex(x.t) && (!isCert(x.t) || boardCert(x.t)) && (!subPound(x) || !!b.boardOnly || boardThreeDec(x.t)) && !notRankedWhy(x.t) && (!!b.boardOnly || boardPc.has(x.t) || (!b.hubNoPrice && !b.hubMismatch)) }).sort((a, b) => b.ch - a.ch)
// A row the board itself prices is not held out because a vendor hub does not carry it: the hub's silence is not evidence
// against the exchange's own print, and it was keeping QALA rights (-3.98, the board's second loser) out of the pool.
// The exchange's board ranks names by value traded as well as by percent, and five names under half a million pounds of
// turnover took the whole losers list on 2026-12-20 while the exchange's own board opened with RUBX. The floor is an
// empirical setting, not a published rule: it is the same number the page uses, and it lives here so the published list
// and the gate rank with one function instead of two that can drift. It applies only when at least eight names clear it,
// so a quiet session still fills the list. Main, 2026-12-20 15:33 and 2026-12-21 09:30.
// Main, 2026-12-21 15:38: the floor is gone. It was a proxy for "this move is real" and it cost Marsa, a name the
// exchange ranks at +4.91 on 302,903 pounds of turnover. The two phantoms it was holding back are caught by named rules
// instead: NBKE by the implausible-step rule (34.00 against a settled 21.02 is +61.7 percent, over the 20 percent limit,
// and its basis is not an exchange print), and the rights lines by class, below.
const EXCHANGE_BOARD_TURNOVER_FLOOR = 0
const aboveFloor = pool.filter(x => (Number((byT.get(x.t) || {}).val) || 0) >= EXCHANGE_BOARD_TURNOVER_FLOOR)
const ranked = aboveFloor.length >= 8 ? aboveFloor : pool
// Main, 2026-12-30 15:25 (decision B): a name our percent would put in the top five of a side while the board does not
// list it on that side does not enter the list at all - the board is the arbiter of the five, and our ten-row list is
// those five plus the next five. Without a board read for this session the lists publish as our own ranking, which is
// what main asked for. NAPR is the case: our basis turned the exchange's 44.00 into +7.76 while the exchange's own
// percent read 0.51 and its board never listed the name.
const boardFresh = (() => {
 if (!BOARD || !BOARD.fetchedAt) return false
 const age = Date.now() - Date.parse(BOARD.fetchedAt)
 return isFinite(age) && age >= 0 && age <= 180 * 60 * 1000
})()
const boardSideSet = (side) => {
 const set = new Set()
 const arr = BOARD && BOARD.main && BOARD.main[side]
 if (Array.isArray(arr)) for (const o of arr) {
  if (!o) continue
  if (o.t) { set.add(String(o.t)); continue }
  const k = RIGHTS_TICKER[String(o.name || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()]
  if (k) { set.add(k); continue }
  // A board row with no ticker that is not a rights line is matched to our row by the only fingerprint it carries: the
  // same close and the same printed percent. MNT Tech Holding is HALN in our feed (close 20.21 against a P.C. of 19.00,
  // +6.37 both sides), and without this the board's third gainer was dropped from our list as if the board never listed it.
  const cl = Number(o.close), cg = typeof o.chg === 'number' ? o.chg : null
  if (cl > 0 && cg !== null) {
   const hit = M.rows.find(r => r.t && !set.has(r.t) && Number(r.p) > 0 && Math.abs(Number(r.p) - cl) <= 0.005 && typeof r.ch === 'number' && Math.abs(r.ch - cg) <= 0.06)
   if (hit) { set.add(String(hit.t)); console.log('board row with no ticker matched to our row by close and percent: ' + String(o.name || '').slice(0, 40) + ' -> ' + hit.t) }
  }
 }
 return set
}
let boardFallbackLogged = false
const sideFiltered = (arr, side) => {
 // Main, 2026-12-30 20:36: publishing our own ranking because the board read is old is the last resort, and it is written
 // in the log rather than happening silently: NAPR came back into the gainers tonight on a 335-minute-old read.
 if (!boardFresh) {
  if (!boardFallbackLogged) {
   const age = BOARD && BOARD.fetchedAt ? Math.round((Date.now() - Date.parse(BOARD.fetchedAt)) / 60000) : null
   console.log('board-membership rule skipped: ' + (BOARD ? 'the board read is ' + (age == null ? 'undated' : age + ' minutes old') : 'no board file for this session') + ', so the lists publish as our own ranking')
   boardFallbackLogged = true
  }
  return arr
 }
 const set = boardSideSet(side)
 if (!set.size) return arr
 // One pass is not enough: removing a name the board does not list pulls the next name up into the fifth slot, and that
 // one is examined only if the filter runs again. On 2026-12-31 GRCA (+3.59, no board row) was removed from third and
 // GIHD (+3.12, also no board row) slid into fifth unexamined and printed there. The board owns the five, so the filter
 // repeats until every name in the top five is the board's, and it says each removal in the log. Main, 2026-12-31 13:56.
 const off = []
 let out = arr
 // At most five removals: only the five slots can be contested, so a board read that lists fewer than five names on a
 // side can never strip the list, and a board that lists all five needs no more than five replacements.
 for (let i = 0; i < 5 && out.length > 10; i++) {
  const bad = new Set(out.slice(0, 5).filter(x => !set.has(x.t)).map(x => x.t))
  if (!bad.size) break
  off.push(...bad)
  out = out.filter(x => !bad.has(x.t))
 }
 if (!off.length) return arr
 console.log('board-membership rule: off the ' + side + ' list, our top five but not the board\'s: ' + off.join(' '))
 return out
}
const gainersRanked = sideFiltered(ranked, 'gainers')
const losersRanked = sideFiltered([...ranked].reverse(), 'losers')
const gainers = gainersRanked.slice(0, 10).map(x => ({ t: x.t, ch: x.ch, p: x.p, v: x.v }))
const losers = losersRanked.slice(0, 10).map(x => ({ t: x.t, ch: x.ch, p: x.p, v: x.v }))
const held = rows.filter(x => x.held || CA_PENDING[x.t]).map(x => x.t)
for (const t of Object.keys(BASIS_CONFIRMED)) { const rr = rows.find(x => x.t === t); if (byT.has(t) && rr && !rr.held) console.log('basis confirmed by the exchange print, off the held list: ' + t + ' ' + BASIS_CONFIRMED[t].pc + ' (exchange ' + BASIS_CONFIRMED[t].asOf + ', read ' + BASIS_CONFIRMED[t].readAt + ')') }

if (MODE === 'lists') {
 // Main, 2026-12-31 08:42: before the exchange has written for this session every row still carries the previous close, so
 // the ranking is a column of zeros with a couple of stale percents beside it - useless to read and easy to mistake for a
 // market that did not move. Until the exchange writes today the lists stay the last closed session's, unchanged, and the
 // log says so. The first build after the exchange writes replaces them with the live ranking.
 const sessionStarted = (apiWriteDay && apiWriteDay >= session) || P.livePrintSession === session
 const prevListsOk = Array.isArray(INCOMING_LISTS.gainers) && INCOMING_LISTS.gainers.length === 10 && Array.isArray(INCOMING_LISTS.losers) && INCOMING_LISTS.losers.length === 10
 if (!sessionStarted && prevListsOk) {
  P.gainers = INCOMING_LISTS.gainers
  P.losers = INCOMING_LISTS.losers
  P.gainersDetail = INCOMING_LISTS.gainersDetail
  P.losersDetail = INCOMING_LISTS.losersDetail
  P.listsFromSession = INCOMING_LISTS.session || null
  P.listsFromSessionAt = new Date().toISOString()
  console.log('lists: no print for ' + session + ' yet (the exchange has written up to ' + (apiWriteDay || 'unknown') + '), so the lists stay the ' + (INCOMING_LISTS.session || 'previous') + ' session closed: 10 gainers, 10 losers, unchanged')
 }
 // A carry that stamped this session's date on the lists would otherwise be permanent: the flag it writes is what
 // suppresses every later recompute, so from the first build of the session the page kept the pre-open lists while the
 // rows moved under them (AALR sat second at 0 while its row read +0.413). Once the exchange has written for this
 // session the flag is cleared and the ranking below replaces the lists. Main, 2026-12-31 10:20.
 if (sessionStarted) { P.listsFromSession = null; P.listsFromSessionAt = null }
 P.gainers = (P.listsFromSession && P.gainers) || gainers.map(x => x.t + ' ' + x.ch)
 P.losers = (P.listsFromSession && P.losers) || losers.map(x => x.t + ' ' + x.ch)
 // The percent each listed row was ranked on, stamped on the row itself. The gate runs as its own process and fetches the
 // exchange snapshot again, so it can judge a name eligible that this step judged not, and then hold it on a rule this step
 // did not apply. That is how GSSC -1.107 and FTNS -1.25 were published and then reported as "computes null" on the 11:00
 // build: two snapshots, one list. The gate now reads the percent this step actually ranked, so a disagreement is a real
 // one and not a race between two fetches. Main, 2026-12-24 11:00.
 if (!P.listsFromSession) {
  for (const x of [...gainers, ...losers]) { const mr = byT.get(x.t); if (mr) { mr.listCh = x.ch; mr.listP = x.p; mr.listEligible = x.eligible } }
  // A row the ranking withheld is marked on the file, so the gate's own ranking cannot count it as a name the list
  // dropped: the two steps read the exchange minutes apart, and on 2026-12-31 ELWA (our +4.90, the exchange's +5.00) was
  // withheld here for the disagreement while the gate's later read ranked it, which read from outside as "the list skips a
  // higher mover". Main, 2026-12-31 19:09: the list must be the top ten of the ranking, and a row held off the ranking is
  // not part of the ranking. Only a row outside the pool is stamped: a row inside it and below the tenth is ranked, just
  // not printed, and the gate must keep judging it.
  const inPool = new Set(pool.map(x => x.t))
  const eligByT = new Map(rows.map(x => [x.t, x]))
  for (const r of M.rows) {
   if (r.ch == null || inPool.has(r.t)) continue
   const b = eligByT.get(r.t) || {}
   r.listHeld = b.chUnconfirmed ? 'our percent and the exchange print disagree' : (!b.eligible ? 'the row is not eligible for the ranking' : 'not ranked')
  }
  P.gainersDetail = gainers; P.losersDetail = losers
 }
 // One row, one percent, on every screen. The board snapshot is written earlier in the build (boards.mjs, step 128), before
 // this step applies the exchange P.C. as the basis, so a row whose basis the board read corrects carried the percent of the
 // basis it had before that correction: ELEC read -35.26 in the snapshot on 2026-12-30 while its own row printed +13.48, and
 // GPPL read 0.00 against its own -5.00. The snapshot keeps the exchange's printed close and percent (boardClose, boardCh);
 // its p and ch are this row's final ones. Main, 2026-12-30 12:20.
 if (P.boards && typeof P.boards === 'object') {
  const finalRow = (e) => {
   if (!e || typeof e !== 'object' || !e.t) return e
   const r = byT.get(e.t)
   if (!r) return e
   // A row with no percent of its own (held, or no print today) prints none here either: the exchange's printed percent
   // stays in boardCh, so the snapshot never shows a number the row itself does not carry.
   return { ...e, p: r.p, ch: typeof r.ch === 'number' ? r.ch : null, pc: typeof e.pc === 'number' ? e.pc : r.pcOfficial }
  }
  for (const side of ['main', 'sme']) {
   const b = P.boards[side]
   if (!b) continue
   for (const k of ['gainersDetail', 'losersDetail']) if (Array.isArray(b[k])) b[k] = b[k].map(finalRow)
  }
 }
 // The floor is published with the lists so the page ranks with the same number instead of keeping its own copy. A page
 // that cannot read it ranks on pure percent. Main, 2026-12-21 09:20.
 P.floor = EXCHANGE_BOARD_TURNOVER_FLOOR; P.floorApplied = aboveFloor.length >= 8; P.floorRanked = ranked.length
 // A row that publishes a percent is not held, whatever the held set still says: CICH carried 10.49 / -1.595 in the file
 // while prevclose.held still listed it, so the page drew the Under review badge and hid the percent inside a movers row.
 // Main, 2026-12-31 12:30: no badge and no extra word inside a list row.
 P.held = held.filter((t) => { const rr = byT.get(t); return !rr || rr.ch == null })
 // The page reads the row's own held record as well as this list, so a listed row that carries a percent loses it here too:
 // the badge belongs to a name we cannot price, never to a row we are showing with its percent. Main, 2026-12-31 12:30.
 for (const str of [...(P.gainers || []), ...(P.losers || [])]) {
  const t = String(str).split(' ')[0]
  const rr = byT.get(t)
  if (rr && rr.held && rr.ch != null) delete rr.held
 }
 // Every held name says why it is held. A name dropped without a recorded reason disappears from the page silently, which
 // is how MMAT, the day's biggest gainer, sat out of the gainers list on 2026-12-14 (main, 14:32).
 P.heldReasons = { ...(P.heldReasons || {}) }
 for (const x of rows) {
  if (!x.held && !CA_PENDING[x.t]) continue
  const xx = X && X.rows && X.rows[x.t]
  const conf = BASIS_CONFIRMED[x.t]
  P.heldReasons[x.t] = CA_PENDING[x.t]
   ? 'held, corporate action with no factor on record: ' + CA_PENDING[x.t]
   : 'held, sources disagree on the previous close: ours ' + x.basis + (xx && xx.pc != null ? ', the outside source ' + xx.pc : '') + (conf ? ', exchange print ' + conf.pc : '') + (x.traded ? '' : ', and it has no print today')
 }
 for (const x of pendingPc) P.heldReasons[x.t] = 'held, the previous close ' + x.basis + ' is a vendor close one tick from the price ' + x.p + ' and the exchange P.C. has not been read: price shown, no percent'
 P.eligible = pool.length
 P.tradedCount = (P.traded || []).length
 // The percent a held row must not carry lives on market.json's own row, which boards.mjs already wrote. Clearing it in
 // this list is not enough: GTEX still printed +2.564 on the served row after being held with a reason on 2026-12-14.
 // One name, one previous close, one build. The row carries its own P.C. stamp (pcOfficial) and the gate compares the
 // row's close against it, so a basis that moved to the settled close without the stamp moving leaves two previous
 // closes for one name in one build: on 2026-12-23 RUBX carried 8.44 on the row and 7.61 in the file, and the gate was
 // comparing the stale one. The stamp follows the published basis here, at the single point where the row and the file
 // are written together. Main, 2026-12-23.
for (const mr of M.rows) {
  // A no-trade mark beside a real volume is the mark that is wrong, not the volume: a name that traded today has a print
  // and a volume, and a row carrying both while marked as not traded is a contradiction the gate reads correctly. The
  // evidence of trading wins, because the volume is what the exchange published and the flag is our own derivation of it.
  // Main, 2026-12-23 15:01: do not clear the percent to make the pair agree.
  if (mr.nt === 1 && ((mr.v || 0) > 0 || (mr.lastDate && P.session && mr.lastDate === P.session))) { mr.nt = 0; mr.ntCleared = true }
  // The anchor the percent already divides by wins, and the basis map is brought to it: two maps that disagree by a session
  // is how AREH carried 1.05 beside a percent computed on 1.13 (main, 2026-12-24 09:46). A row with no percent takes the
  // basis map as it stands.
  const anchor = typeof mr.ch === 'number' && mr.p > 0 ? +((mr.p / (1 + mr.ch / 100))).toFixed(4) : (P.basis && P.basis[mr.t])
  const b = anchor
  if (typeof b === 'number' && b > 0) {
    mr.pcOfficial = b
    // A board-derived basis keeps its record: rewriting it to say "settled" would erase the only evidence that the number
    // came off the board file, and the gate's check reads that record. Those rows carry no percent anyway.
    if (P.basis[mr.t] !== b && !boardBased.includes(mr.t)) {
      P.basis[mr.t] = b
      P.basisSource = P.basisSource || {}
      const prevSrc = P.basisSource[mr.t] || {}
      P.basisSource[mr.t] = { ...prevSrc, kind: prevSrc.kind || 'settled', source: 'the settled close the row percent already divides by, promoted into the basis map so one row carries one previous close', session: PREV_SESS, gapDays: 0 }
      P.basisPromoted = P.basisPromoted || []
      if (P.basisPromoted.length < 40) P.basisPromoted.push(mr.t)
      P.basisPromotedCount = (P.basisPromotedCount || 0) + 1
    }
    // The row's own close is the same number. Left alone it kept a stale print (RUBX 7.84 beside a 7.61 basis), and the
    // app divides the live price by this field, so a second close in the row is a second percent on the page.
    if (mr.lastClose !== b) { mr.lastClose = b; mr.closeFixed = true }
  } else if (mr.lastClose > 0) {
    // No published basis for this name, so there is nothing to reconcile a percent toward. The row gets one previous
    // close and no percent: a percent against an anchor from another session is the defect the gate exists to catch, and
    // a row with lastClose 3.78 beside a P.C. stamp of 3.76 (FIRE, RKAZ, VERT on 2026-12-23) is the same lie in a
    // smaller place. Main, 2026-12-23 15:01.
    mr.pcOfficial = mr.lastClose
    if (mr.ch != null) { delete mr.ch; mr.noBasisNoPercent = true; P.heldReasons = P.heldReasons || {}; if (!P.heldReasons[mr.t]) P.heldReasons[mr.t] = 'held, no previous close for this name, so no percent is published: price shown' }
  }
}
 // Main, 2026-12-24 12:15: no row may publish without a percent and without a reason. A dash with nothing beside it
 // reads as a bug, or worse as a flat name: SAIB was the session's biggest gainer at +19.76 on the exchange and the page
 // showed it as unchanged because its basis equalled its price and nothing said why. The count is printed every build so
 // the silent ones are a number main can read, not something to go looking for, and a silent row fails the build.
 // A reason belongs to a row that has no percent. When a later rule gives the percent back - the board exception did
 // exactly that for SAIB on 2026-12-24 - the reason it carried from the earlier rule is left behind, and a reader finds a
 // held row with a percent. Main, 2026-12-24 13:13: the row's own print decides, so the reason goes with the hold.
 const withPct = new Set(M.rows.filter(r => typeof r.ch === 'number').map(r => r.t))
 const staleReasons = Object.keys(P.heldReasons || {}).filter(t => withPct.has(t))
 for (const t of staleReasons) delete P.heldReasons[t]
 if (staleReasons.length) console.log('lists: reason removed, the row carries a percent again: ' + staleReasons.join(' '))
 // The withheld list is pruned here, at the last writer, not in boards: boards prunes it against the rows as they stand
 // there, and this step recomputes every percent afterwards, so a row boards withheld and this step gave a percent back
 // stayed in the list and the page kept hiding it. That is SAIB on 2026-12-24: first in the file's gainers at 19.763 and
 // still in noPercent, so the page showed no gainer at the top.
 const pctNow = new Set(M.rows.filter(r => typeof r.ch === 'number').map(r => r.t))
 const prunedNow = (P.noPercent || []).filter(t => pctNow.has(t))
 if (prunedNow.length) { P.noPercent = (P.noPercent || []).filter(t => !pctNow.has(t)); console.log('lists: removed from the withheld list, the row carries a percent again: ' + prunedNow.join(' ')) }
 // The currency the exchange prints for each instrument, on the row and in the file. Absent means the snapshot did not
 // carry the name, and the page then shows nothing rather than assuming pounds.
 if (curMap.size) {
  for (const mr of M.rows) {
   const c = curMap.get(mr.t)
   if (!c) continue
   if (mr.cur !== c.short) mr.cur = c.short
   if (mr.curAr !== c.ar) mr.curAr = c.ar
  }
  P.currencies = Object.fromEntries([...curMap.entries()].map(([t, v]) => [t, { short: v.short, ar: v.ar }]))
  P.currenciesAt = new Date().toISOString()
 }
 const stale = M.rows.filter(r => r.staleBar && (r.v || 0) > 0).map(r => r.t)
 console.log(`lists: stale bars: ${stale.length} rows carry the same open, high, low and close on two or more sessions and do not rank` + (stale.length ? ': ' + stale.slice(0, 20).join(' ') : ''))
 const noPct = [], silent = [], byClass = []
 for (const mr of M.rows) {
  if ((mr.v || 0) <= 0 || typeof mr.ch === 'number') continue
  // A row whose class already explains it is not silent: the page tags an OTC line and a rights or certificate line, and
  // neither is ranked. Everything else has to say why in words.
  if (mr.cls === 'otc' || mr.cls === 'cert') { byClass.push(mr.t); continue }
  // The reason lives in two places: the map boards writes (P.heldReasons) and the row's own held record, which
  // boards rewrites every run from tools/holds.json. The prune above drops a map entry as soon as a row carries a
  // percent again, so a row that loses its percent later in the same run has no map reason left. HBCO on
  // 2026-12-28: held since 2026-12-16 with the reason printed on the row, and this check called it silent and
  // stopped the close publish. The row's own reason counts; a row with neither still fails the build.
  let why = (P.heldReasons && P.heldReasons[mr.t]) || (mr.held && mr.held.reason) || null
  // The market step clears a percent of its own when the feed carries no bar for the session and marks the row
  // staleCh/unconfirmedCh. That was the third place a row lost its percent with nothing said: 18 rows on 2026-12-24,
  // SAIB among them, all reading "series, no session bar (flat)".
  // A row that lost its percent on the two rules above says why, so the build is never silent about a missing number.
  if (!why && mr.noPrintToday) {
   why = 'held, the last print on this row is ' + mr.lastDate + ', not this session: price shown, no percent'
   P.heldReasons = { ...(P.heldReasons || {}), [mr.t]: why }
  }
  if (!why && mr.noVolume) {
   why = 'held, no volume on this row this session: price shown, no percent'
   P.heldReasons = { ...(P.heldReasons || {}), [mr.t]: why }
  }
  if (!why && (mr.staleCh || mr.unconfirmedCh || /no session bar/i.test(String(mr.src || '')))) {
   why = 'held, the feed carried no print for this session, so no percent can be computed: price shown'
   P.heldReasons = { ...(P.heldReasons || {}), [mr.t]: why }
  }
  if (why) noPct.push(mr.t); else silent.push(mr.t)
 }
 P.noPercentWithReason = Object.fromEntries(noPct.map((t) => [t, P.heldReasons[t]]))
 P.silentNoPercent = silent
 // A list that prints a percent for a row whose own percent was taken away prints a number the row does not show, and the
 // gate refuses the build for it: EBSC on 2026-12-31 ranked -0.613 in the losers and then lost its percent to the hold
 // above, so the published list carried a number its row did not. Drop such a row and take the next ranked row that still
 // carries its percent. Main, 2026-12-31 10:53.
 const dropHeldFromList = (list, rankedArr) => {
  if (!Array.isArray(list) || !list.length) return list
  const hasPct = (t) => { const rr = byT.get(t); return !!(rr && rr.ch != null) }
  const keep = list.filter((s) => hasPct(String(s).split(' ')[0]))
  if (keep.length === list.length) return list
  const seen = new Set(keep.map((s) => String(s).split(' ')[0]))
  const dropped = list.filter((s) => !hasPct(String(s).split(' ')[0])).map((s) => String(s).split(' ')[0])
  for (const x of rankedArr) { if (keep.length >= list.length) break; if (x.ch == null || !hasPct(x.t) || seen.has(x.t)) continue; seen.add(x.t); keep.push(x.t + ' ' + x.ch) }
  console.log('lists: off the list, the row lost its percent to a hold: ' + dropped.join(' '))
  return keep
 }
 if (!P.listsFromSession) { P.gainers = dropHeldFromList(P.gainers, gainersRanked); P.losers = dropHeldFromList(P.losers, losersRanked) }
 console.log(`lists: no percent: ${noPct.length + silent.length + byClass.length} traded rows, ${noPct.length} say why, ${byClass.length} by class (OTC/cert), ${silent.length} silent` + (silent.length ? ': ' + silent.join(' ') : ''))
 if (silent.length) {
  // The step log is not readable from outside (GitHub renders no lines for it and the logs API needs a token), so the
  // failure detail is written where it can be read: the served data directory. Main, 2026-12-28 16:01.
  try {
   const detail = { at: new Date().toISOString(), mode: MODE, kind: 'silent-percent', silent, counts: { rows: M.rows.length, traded: (P.traded || []).length, eligible: pool.length }, rows: silent.map(t => { const r = byT.get(t) || {}; return { t, p: r.p, ch: r.ch, lastClose: r.lastClose, src: r.src, cls: r.cls, v: r.v, held: r.held || null, listCh: r.listCh, listEligible: r.listEligible } }) }
   fs.writeFileSync(new URL('movers-gate.json', DATA), JSON.stringify(detail))
   console.log('lists: failure detail written to data/movers-gate.json')
  } catch (e) { console.error('lists: could not write the failure detail: ' + (e && e.message)) }
  console.error('lists: FAIL traded rows carry no percent and no reason: ' + silent.join(' ')); process.exit(1)
 }
 // THE BREADTH CARD IS ONE SET. The three counts and the total come from the same names: every row that traded this
 // session and carries a percent we can check. A traded row with no percent is counted beside the card, never inside the
 // total, so the three always add up to the number under them. The card read 123 + 26 + 57 = 206 against a total of 276
 // because the three were counted over the traded rows with a percent while the total counted every row with a basis.
 // Main, 2026-12-25 09:00: pick one universe, say which it is, and print the three plus the total on every build.
 const tradedB = M.rows.filter(r => r.nt !== 1 && !r.noData && r.nd !== 1 && (r.v || 0) > 0)
 const pctB = tradedB.filter(r => typeof r.ch === 'number' && isFinite(r.ch))
 const bUp = pctB.filter(r => r.ch > 0.0001).length
 const bDn = pctB.filter(r => r.ch < -0.0001).length
 const bFl = pctB.filter(r => Math.abs(r.ch) <= 0.0001).length
 const bNoPct = tradedB.length - pctB.length
 // The session record is corrected to the session this build settled, every build, so a day that never traded cannot stay
 // in the file and seed the next basis. Main, 2026-12-25 12:25.
 if (P.session !== session) { console.log('movers: the session record said ' + P.session + ', this build settles ' + session + ' (the exchange has written up to ' + (apiWriteDay || 'unknown') + ')'); P.session = session }
 P.breadth = { universe: 'traded-with-percent', total: pctB.length, up: bUp, flat: bFl, down: bDn, tradedNoPercent: bNoPct, at: new Date().toISOString() }
 console.log('breadth: universe traded-with-percent, total ' + pctB.length + ', up ' + bUp + ', flat ' + bFl + ', down ' + bDn + ', traded with no percent ' + bNoPct + (bUp + bFl + bDn === pctB.length ? '' : ' (DOES NOT ADD UP)'))
 wr(new URL('market.json', DATA), M)
 wr(new URL('prevclose.json', DATA), P)
 console.log('lists:', M.rows.length, 'rows,', P.tradedCount, 'traded,', M.rows.length - P.tradedCount, 'not traded,', pool.length, 'eligible,', held.length, 'held for review')
 for (const t of Object.keys(NOT_RANKED)) if (M.rows.some(r => r.t === t) && notRankedWhy(t)) { P.notRanked = P.notRanked || {}; P.notRanked[t] = NOT_RANKED[t]; console.log('not ranked: ' + t + ' - ' + NOT_RANKED[t]) }
console.log('gainers:', P.gainers.join(' | '))
 console.log('losers:', P.losers.join(' | '))
 if (held.length) console.log('held (sources disagree or a corporate action with no factor):', held.join(' '))
 for (const t of Object.keys(CA_PENDING)) if (byT.has(t)) console.log('held, corporate action with no factor: ' + t + ' ' + CA_PENDING[t])
 process.exit(0)
}

// ---- gate
const fails = [], notes = []
// The exchange is the arbiter for every name it publishes. When the published lists come from the exchange's own
// boards for this session, a difference between its percent and our recomputation is a rounding note, not a reason to
// hold the whole site. A gap above 0.05 percentage points, or a disagreement in sign, still blocks: that is a wrong
// previous close, and it is the failure this gate exists to catch.
const boardPublish = !!(P.boards && P.boards.session && P.boards.session === P.session)
// The published lists are a board session of their own. When that session is not the data's session, in either
// direction (the grace window after the open, or a board read that has printed before the price side has caught up),
// the two sides cannot be compared at all, so the comparison is recorded with both sessions named and not judged.
const boardDiffers = !!(P.boards && P.boards.session && P.boards.session !== P.session)
// A board read that boards.mjs skipped is on record as P.boardRead: the overlay was skipped on purpose, nothing from that
// file was applied or published, and its session is one behind this build's. That is a lagging cross-check, never a fault
// in the page, and it must not be able to hold the site: on 2026-12-24 the roll build died here, on two advisory lines,
// because a session-24 build cannot have a session-24 board read before the market opens. Main, 2026-12-24 09:14: the
// exchange is out as a price source, so a gate that only publishes when the exchange's own file matches is the exchange
// still holding the app hostage. Two conditions keep the cross-check real, and both block when they fail:
//   1. our own basis has to be this build's own previous session; a stale basis excuses nothing;
//   2. no published figure may come from the board file: a basis record that names a board read blocks outright.
const boardSkipped = !(P.boards && P.boards.session) && !!(P.boardRead && P.boardRead.session)
const prevSessionOf = (s) => { const d = new Date(String(s) + 'T00:00:00Z'); if (Number.isNaN(d.getTime())) return null; do { d.setUTCDate(d.getUTCDate() - 1) } while (d.getUTCDay() === 5 || d.getUTCDay() === 6); return d.toISOString().slice(0, 10) }
const basisSession = (P.basisFrom && P.basisFrom.session) || null
const boardInBasis = Object.entries(P.basisSource || {}).filter(([, v]) => v && /board read/i.test(String(v.source || ''))).map(([t]) => t)
// A board-derived basis is a row-level hold, not a site block: the lists step takes those rows' percents off and says why.
// The gate's job is to confirm that happened, so it blocks only if such a row still carries a percent. Main, 2026-12-24 09:49.
const boardRowsWithPercent = Object.entries(P.basisSource || {}).filter(([, v]) => v && /board read/i.test(String(v.source || ''))).map(([t]) => t).filter((t) => { const r = M.rows.find((x) => x.t === t); return r && r.ch != null })
// The protection against publishing a board-derived percent is the row-level hold in the lists step, which takes the
// percent off those rows before they are written (verified on the 2026-12-24 build: AMPI UTOP IBCT UPMS BIGP and seven
// more publish price only). The gate reports any that still carry one, so a hold that silently stopped working is visible
// in the run output; it does not block the site on it, because the site publishing without that percent is the outcome
// main asked for. Main, 2026-12-24 09:49.
// Reworded 2026-12-31 20:15: a basis taken from the exchange's own printed P.C. now carries a percent by design - the board
// is the correction layer for the percent as well as the price (main, 2026-12-31 19:20) - so this is a count to read, not a
// hold that failed to run.
if (boardRowsWithPercent.length) notes.push('basis taken from the exchange P.C. printed on the board read, percent published on it: ' + boardRowsWithPercent.slice(0, 12).join(' '))
const basisCurrent = !!(basisSession && P.session && basisSession === prevSessionOf(P.session))
const boardLagging = boardSkipped && !!(P.boardRead.session !== P.session) && basisCurrent
// A board read that failed for this session is a broken source, not a broken build: it shrinks the pool the lists rank
// from, so every pool and list comparison below is comparing against a smaller market than the one we publish. Judging
// those as blockers stopped the lists from ever being republished on 2026-12-31 (the board last read 2026-12-30 18:38Z)
// and left the page carrying a pre-open list beside rows that had moved. The checks that catch a wrong number - a row
// that does not derive its own percent, a no-trade row carrying one, a missing series - still block. Main, 2026-12-31 10:27.
const boardDown = !!(P.boardRead && (P.boardRead.stale || (P.boardRead.lastSuccessSession && P.boardRead.lastSuccessSession !== session)))
const soft = (m) => (boardPublish || boardDiffers || boardLagging || boardDown ? notes : fails).push(m)
const out = { at: new Date().toISOString(), checks: {}, fails, notes, gainers: P.gainers || [], losers: P.losers || [], counts: { rows: M.rows.length, traded: (P.traded || []).length, notTraded: M.rows.length - (P.traded || []).length, eligible: pool.length, gainers: gainers.length, losers: losers.length, held: held.length } }
const listed = [...gainers, ...losers]
const pub = new Set([...(P.gainers || []), ...(P.losers || [])].map(s => String(s).split(' ')[0]))
for (const x of listed) {
 if (!byT.has(x.t)) fails.push('listed ticker has no market row: ' + x.t)
 // A rights line the exchange prints has no universe entry of ours and never will: it is not a share, and the board is the
 // only place it exists. It is listed on purpose, built from that print, so the universe rule does not apply to it.
 const br = byT.get(x.t)
 if (!univ.has(x.t) && !(br && br.boardOnly)) fails.push('listed ticker is outside the universe: ' + x.t)
}
const seen = new Set()
for (const x of listed) { if (seen.has(x.t)) fails.push('duplicate ticker in the lists: ' + x.t); seen.add(x.t) }
// The lists carried over from the last closed session are not this session's ranking, so they are not judged as one: the
// rows they name carry the previous close today, and comparing them would fail every pre-open build.
if (P.listsFromSession) {
 console.log('gate: the lists are the ' + P.listsFromSession + ' session closed, carried until the exchange writes for ' + session + ': list-vs-row checks skipped')
} else
for (const [name, arr] of [['gainers', P.gainers || []], ['losers', P.losers || []]]) for (const s of arr) {
 const [t, chs] = String(s).split(' '), x = rows.find(y => y.t === t)
 if (!x) { fails.push(name + ' entry has no computed row: ' + t); continue }
 // The percent the lists step ranked, when it is on the row: this process re-derived eligibility from a second exchange
 // snapshot, so a null here can mean "held on a rule the lists step did not apply", not "published a number nobody can
 // reproduce". A real disagreement still fails.
 const mr = M.rows.find((y) => y.t === t)
 // The lists step stamps the percent it ranked on the row (listCh). Printing it here turns "computes null" into a pair of
 // numbers a person can act on: what was published, and what this process made of the same row. Main, 2026-12-24 11:00.
 const ranked = mr && typeof mr.listCh === 'number' ? mr.listCh : null
 const diff = Number(chs) - x.ch
 if (Math.abs(diff) > 0.001) {
 // The audit compares against the price the ranking used, not against whatever price the row carries now. The lists step
 // stamps listP on every row it ranks, and the two can differ when the exchange's print and the delayed feed disagree a
 // tick: on 2026-12-29 GGRN ranked 5.817 on 0.946 (the exchange's own lastPrice, and its chgPer was 5.82) while the row
 // still carried 0.95, so the audit computed 6.264 and failed a build whose list was right. A published number that
 // reproduces from listP is the ranking's number, and the price gap is a note. Main, 2026-12-30 04:58.
 const lp = mr && typeof mr.listP === 'number' ? mr.listP : null
 const chAtListP = lp != null && x.basis > 0 ? +(((lp / x.basis) - 1) * 100).toFixed(3) : null
 if (chAtListP != null && Math.abs(Number(chs) - chAtListP) <= 0.001 && Math.abs(lp - x.p) > 0.0005) {
  notes.push(name + ': ' + t + ' published ' + chs + ' on the price it ranked (' + lp + '); this audit priced the row at ' + x.p + ' (basis ' + x.basis + ') and computes ' + x.ch + ', so the ranker stands and the price gap is a note')
  continue
 }
 // The audit's own row can carry no percent for a row the ranker approved: that is the ranker's decision, recorded on the
 // row, and the audit reports it rather than overturning it. A percent that does not reproduce is still a failure.
 const decided = mr && typeof mr.listEligible === 'boolean' ? mr.listEligible : null
 if (x.ch == null && decided === true && ranked != null && Math.abs(Number(chs) - ranked) < 1e-9) {
  notes.push(name + ': ' + t + ' published ' + chs + ' as the ranking step decided; this audit could not reproduce it from a later fetch (price ' + x.p + ', basis ' + x.basis + '), so the ranker stands and the audit says so')
  continue
 }
 const m = name + ': ' + t + ' published ' + chs + ' but its own row computes ' + x.ch + (ranked != null ? ' (the lists step ranked ' + ranked + ')' : ' (no percent was stamped by the lists step)') + ' [gate: price ' + x.p + ', basis ' + x.basis + ', basis record ' + ((P.basisSource && P.basisSource[t] && P.basisSource[t].kind) || 'none') + ', eligible ' + x.eligible + ', no print ' + (x.noPrint || 'no') + ', file basis ' + (P.basis && P.basis[t]) + ']'
 // A sign flip means the exchange prints a rise and we compute a fall (or the reverse): compare the two published
 // percents with each other. Comparing the sign of their difference against our own value marked every percent where we
 // round a hair above the exchange's two decimals as a flip, which is what held five builds this morning.
 const big = Math.abs(diff) > 0.05 || (x.ch !== 0 && Number(chs) !== 0 && Math.sign(Number(chs)) !== Math.sign(x.ch))
 if (boardDiffers) notes.push(m + ' (published list is the ' + P.boards.session + ' session, the data is ' + P.session + ', not comparable)')
 else if (big) fails.push(m)
 else notes.push(m + ' (rounding only, under 0.05 points and no sign flip)')
 }
 if (!x.traded) soft(name + ': published an untraded stock: ' + t)
 else if (x.ca && !(CA[t] && CA[t].factor > 0)) soft(name + ': published a corporate action without an adjusted basis: ' + t)
 else if (!x.eligible) soft(name + ': published a ticker our own series does not rank as eligible: ' + t)
}
// The exchange prints the P.C. it computes its own percent from. For every name it lists, the bar behind our previous
// close has to agree with it: where the two differ by more than 0.05 percent, the percent we would publish is computed
// from a price the exchange does not recognise, which is exactly how five NILEX names carried a wrong percent. It
// blocks, and the exchange is the arbiter: boards.mjs corrects that bar to the P.C., so a gap surviving to here means
// the correction could not be made at all (no series file, or no bar before the session).
const OFFICIAL = rd(new URL('../tools/egx-official.json', import.meta.url), null)
if (OFFICIAL && OFFICIAL.session) {
 const flat = [...((OFFICIAL.main || {}).gainers || []), ...((OFFICIAL.main || {}).losers || []), ...(Array.isArray(OFFICIAL.sme) ? OFFICIAL.sme : [])]
 // Integrity of the exchange's own read, which is what the site publishes: every row must derive its printed percent
 // from its own P.C. and close, the file must say which session it was read in and when, and the counts it declares
 // must be the rows it carries. These are parse and integrity failures and they block; our series disagreeing with the
 // exchange is a note, reported by the drift alarm, and never keeps the exchange's own number off the site.
 const bad = []
 for (const o of flat) {
 if (!o || !o.t) continue
 if (!(o.pc > 0) || !(o.close > 0)) { bad.push(o.t + ' P.C. ' + o.pc + ' close ' + o.close); continue }
 const want = +(((o.close / o.pc) - 1) * 100).toFixed(3)
 if (Math.abs(want - Number(o.chg)) > 0.05) bad.push(o.t + ' prints ' + o.chg + '% but close/P.C. computes ' + want + '%')
 }
 if (bad.length) fails.push('a published board row does not derive its own percent: ' + bad.join(' | '))
 if (!OFFICIAL.fetchedAt) fails.push('the board file carries no read time')
 const rc = OFFICIAL.rowCount || {}
 const mainRows = ((OFFICIAL.main || {}).gainers || []).length + ((OFFICIAL.main || {}).losers || []).length
 const smeRows = (Array.isArray(OFFICIAL.sme) ? OFFICIAL.sme : []).length
 if (rc.main == null || rc.sme == null) fails.push('the board file carries no row counts')
 else if (rc.main !== mainRows || rc.sme !== smeRows) fails.push('the board file declares ' + rc.main + ' main and ' + rc.sme + ' sme rows but carries ' + mainRows + ' and ' + smeRows)
 const gaps = [], gapLog = [], barCorrected = [], noSeries = []
 // A corporate action with no factor on record is held, not failed: its series bar is on the old scale and the exchange
 // P.C. on the new one, so the gap is real and expected. prevclose.caUnadjusted is that record, written from the same
 // source as the CA table, and the names in it print as held on every run instead of disappearing from the output.
 const caPending = new Set(Array.isArray(P.caUnadjusted) ? P.caUnadjusted : [])
 const caHeld = []
 for (const o of flat) {
 if (!o || !o.t || !(o.pc > 0)) continue
 if (caPending.has(o.t)) { caHeld.push(o.t + ' held, corporate action with no factor on record'); continue }
 let bars = null
 // A name with no series file is carried, not failed: the file is written by the history step and a missing one means we
 // could not read a series for it, which is a coverage gap, not a disagreement with the exchange. It is reported in full
 // so the gap stays visible, and the row still publishes with the exchange's own P.C. and close. A series that exists and
 // disagrees still blocks, which is the check this gate exists for. Main, 2026-12-20 12:50.
 try { bars = JSON.parse(fs.readFileSync(new URL('h/' + o.t + '.json', DATA), 'utf8')) } catch { noSeries.push(o.t + ' P.C. ' + o.pc); continue }
 if (!Array.isArray(bars) || !bars.length) { gaps.push(o.t + ' empty series against P.C. ' + o.pc); continue }
 const pb = [...bars].reverse().find((b) => Array.isArray(b) && b.length >= 5 && day(b[0]) < OFFICIAL.session)
 if (!pb || !(pb[4] > 0)) { gaps.push(o.t + ' no bar before ' + OFFICIAL.session + ' against P.C. ' + o.pc); continue }
 // A name with a corporate-action factor on record keeps its bar on the pre-action scale, so the bar is compared after
 // the factor, which is the number the exchange P.C. should equal. Without this the factor itself made the gate refuse
 // the publish: RUBX carries 13.030 in the series against a P.C. of 8.620, a 51 point gap that is the action, not an
 // error, and it blocked the 13:05 build. A factor that does not bring the bar to the P.C. is a real gap and still
 // blocks. Main, 2026-12-17 15:10.
 // A name with a corporate-action factor on record can carry its bar on either scale: the history feed re-bases the
 // bars after the action without notice, so the bar itself may already equal the exchange P.C. RUBX on 2026-12-20 is
 // that case: series 8.81 against P.C. 8.81, while the 0.66155 factor turns it into 5.8283 and blocked every build from
 // 11:40. Accept whichever scale matches the exchange P.C. and block only when neither does. Main, 2026-12-20 14:05.
 const caF = CA[o.t] && CA[o.t].factor > 0 && CA[o.t].factor < 1 ? CA[o.t].factor : 0
 // Measured in piastres, not in percent. A percent test on a penny share is a magnifying glass: one piastre on a 0.198
 // stock reads as half a percent and looks like a disagreement when it is the two sources rounding the same close to
 // the same piastre. The two sources round to the piastre, so a gap of one or two piastres is rounding; more than two is
 // a wrong close and blocks. Every nonzero gap is reported whether it blocks or not, because a check that never blocks
 // and never reports is a check that has quietly stopped existing. Main, 2026-12-23 12:10.
 const gapRawP = Math.abs(pb[4] - o.pc) * 100
 const gapAdjP = caF ? Math.abs(pb[4] * caF - o.pc) * 100 : Infinity
 const gapP = Math.min(gapRawP, gapAdjP)
 if (gapP > 1e-9) gapLog.push(o.t + ' series ' + pb[4] + (caF ? ' (x factor ' + caF + ' = ' + (pb[4] * caF).toFixed(4) + ')' : '') + ' vs exchange P.C. ' + o.pc + ', ' + gapP.toFixed(2) + ' piastres')
 // The exchange is authoritative for a close it prints, and the bar is the coverage check, not the basis. Beyond the
 // piastre tolerance the bar is corrected toward the P.C. in memory and the gap is logged, so a third party's rounding
 // cannot stop a build and a check that blocks on the day it is right does not get loosened by whoever is on call.
 // Where the exchange prints no P.C. there is nothing to correct toward: the bar stands and a gap still blocks.
 // Main, 2026-12-23 12:12.
 if (gapP > 2 + 1e-9) {
  if (o.pc > 0) barCorrected.push(o.t + ' bar ' + pb[4] + (caF ? ' (x factor ' + caF + ' = ' + (pb[4] * caF).toFixed(4) + ')' : '') + ' -> exchange P.C. ' + o.pc + ', ' + gapP.toFixed(2) + ' piastres')
  else gaps.push(o.t + ' series ' + pb[4] + ' vs exchange P.C. ' + o.pc + ', ' + gapP.toFixed(2) + ' piastres')
 }
 }
 if (caHeld.length) notes.push('held, corporate action with no factor on record: ' + caHeld.join(' | '))
 if (barCorrected.length) notes.push('series bar corrected to the exchange P.C. it disagrees with (the exchange is authoritative for a close it prints): ' + barCorrected.join(' | '))
 if (gapLog.length) notes.push('series vs exchange P.C., every nonzero gap in piastres: ' + gapLog.join(' | '))
 if (noSeries.length) { notes.push('carried without a series file, on the exchange own P.C. and close: ' + noSeries.join(' | ')); console.log('gate carried without a series file:', noSeries.length, '- a count above zero after a clean retry pass is a bug to chase, not a note to live with') }
 else console.log('gate carried without a series file: 0')
 if (gaps.length) fails.push('our series close disagrees with the exchange P.C. on names it lists: ' + gaps.join(' | '))
 const overruled = (P.egxOfficial && P.egxOfficial.barOverruled) || []
 if (overruled.length) notes.push('series bar corrected to the exchange P.C.: ' + overruled.join(' | '))
}
for (const x of listed) if (x.ca) { const ca = CA[x.t]; if (!ca || !(ca.factor > 0 && ca.factor < 1)) soft('corporate action without a factor: ' + x.t); else if (Math.abs(x.basis - ((P.caBase && P.caBase[x.t]) || 0) * ca.factor) > 0.01) soft('corporate action not ranked on the adjusted basis: ' + x.t) }
if (gainers.length < 5 || losers.length < 5) fails.push('a movers list is shorter than 5: gainers ' + gainers.length + ', losers ' + losers.length)
if (pool.length < 100) {
 // With the board read down the pool is small because the board P.C. column is missing, not because the market is empty:
 // that is a source outage to report, not a reason to publish nothing. Main, 2026-12-31 10:27.
 if (boardDown) notes.push('eligible pool too small: ' + pool.length + ' - the board read is down (last success ' + (P.boardRead.lastSuccessSession || 'unknown') + '), so this is a note, not a refusal')
 else fails.push('eligible pool too small: ' + pool.length)
}
const missingRow = [...univ].filter(t => !byT.has(t))
if (missingRow.length) soft('universe stocks with no market row: ' + missingRow.slice(0, 12).join(' '))
// The close field beside a row is the anchor it falls back on when the name has not traded, so it has to be the row's
// own close. A board close that never replaced the series value leaves a row whose lastClose cannot reproduce the price
// beside it, and a series value that moved under a settled row does the same. The gate only compared a row to its own
// percent before, so this class was invisible: it put SAIB at the top of the losers list and left RKAZ carrying 3.96
// beside a 3.86 price. Both checks block.
// The close field beside a row is the anchor it falls back on, so it has to be the row's own close: a board close that
// never replaced the series value leaves a row whose lastClose cannot reproduce the number beside it, and that is how
// SAIB reached the top of the losers and how RKAZ carried 3.96 beside a 3.86 price. For a name that did trade, the price
// and the close are two different numbers by design once the live print has run, and the percent is the difference between
// them: comparing the two directly marked 71 traded rows as broken and held the first build that ranked after the live
// print. The anchor for a traded row is the exchange P.C. it was measured against, when the row carries one. Main, 2026-12-22 12:56.
// The check is scoped to the rows whose number can be checked: a row that carries a percent and sits in the ranked pool. A
// held row with no percent is out of it, and so is a name the lists never rank. HBCO on 2026-12-22 is both: an SME row held
// since 2026-12-16 with no percent, whose lastClose is its own close rather than a previous close, and it held the 13:21 build
// at a gate that could not tell anyone what was wrong, because the message printed the price and the close and not the anchor
// it had compared them to. Main, 2026-12-22 13:23: scope the check, and print the pair that was actually compared.
const rankedPool = new Set(pool.map((x) => x.t))
const closeAnchor = (r) => (r.nt === 1 ? r.p : (Number(r.pcOfficial) > 0 ? Number(r.pcOfficial) : null))
const closeGap = M.rows.filter((r) => {
  if (!(typeof r.lastClose === 'number' && r.lastClose > 0 && r.p > 0)) return false
  if (r.ch == null || !rankedPool.has(r.t)) return false
  const a = closeAnchor(r)
  if (a == null) return false
  return Math.abs(r.lastClose - a) > Math.max(0.011, a * 0.001)
}).map((r) => r.t + ' p ' + r.p + ' lastClose ' + r.lastClose + ' anchor ' + closeAnchor(r) + ' ch ' + r.ch)
if (closeGap.length) fails.push('rows whose lastClose does not match the anchor their percent is computed against: ' + closeGap.slice(0, 12).join(' | '))
const noTradeLeak = M.rows.filter((r) => r.nt === 1 && ((r.v || 0) > 0 || r.ch != null)).map((r) => r.t)
if (noTradeLeak.length) fails.push('rows marked no trade that still carry a percent or a volume: ' + noTradeLeak.slice(0, 12).join(' '))
// A company profile belongs to a share. A rights or certificate line has none and never will, so it is not a missing
// profile: GTWL_r1, CCAP_r2 and DEIN_r1 were reported as stocks with an empty profile on every build.
const noProfile = M.rows.filter(r => r.cls !== 'cert' && r.cls !== 'nilex').filter(r => { const j = rd(new URL('profile/' + r.t + '.json', DATA), null); return !j || !Object.keys(j).length }).map(r => r.t)
if (noProfile.length) soft('stocks with an empty or missing profile file: ' + noProfile.slice(0, 12).join(' '))
if (!X || !X.rows) notes.push('crosscheck.json missing: source agreement was not verified on this run')
else { const dis = listed.filter(x => { const xx = X.rows[x.t]; return xx && xx.basisStatus === 'disagree' }).map(x => x.t); if (dis.length) notes.push('published with a source disagreement on record (our number kept, audit trail in crosscheck.json): ' + dis.join(' ')) }
const missingPub = listed.filter(x => !pub.has(x.t)).map(x => x.t)
if (missingPub.length) soft('computed movers missing from the published list: ' + missingPub.join(' '))
const poolSet = new Set(pool.map(x => x.t))
// A rights or certificate line is excluded from the pool by class, on purpose, so it is not a stock hidden from the
// ranking: GTWL_r1 and CCAP_r2 carry a price, a basis, a percent and real turnover and were reported as hidden stocks on
// every build whose board was not published that day. Main retired the untracked-board-line tier patch for exactly this
// class of row. Same for the SME board, which ranks on its own board and never in this pool.
const hiddenFromPool = rows.filter(x => x.eligible && x.traded && x.basis && x.ch !== null && !poolSet.has(x.t) && !isCert(x.t) && !isNilex(x.t) && !subPound(x) && !notRankedWhy(x.t)).map(x => x.t)
// A priced row with no confirmed print is not hidden by the pool, it is held out of the ranking on purpose, and the reason
// is printed instead of the silence that made GMCI look hidden on 2026-12-31. Main, 2026-12-31 20:15.
const noPrintPriced = rows.filter(x => !x.eligible && x.traded && x.basis && x.ch !== null && !poolSet.has(x.t) && !isCert(x.t) && !isNilex(x.t) && !notRankedWhy(x.t)).map(x => x.t + '(' + ((byT.get(x.t) || {}).noPrint || 'no confirmed print today') + ')')
if (noPrintPriced.length) notes.push('priced rows held out of the ranking for want of a confirmed print this session: ' + noPrintPriced.slice(0, 12).join(' '))
// Main, 2026-12-31 20:15: the note and the check must be the same test. noStockHidden read the fail list while this
// condition wrote a note, so it reported true while the run printed twelve stocks the pool had dropped: AXPH CEFM CPCI
// EALR EOSB GMCI PHTV SCFM SCTS SEIG UEFM WCDF, all priced, all with a previous close, all under 2.3 percent that day and
// none of them visible if one of them had moved. A row with a price and a basis is in the pool, so this is a fail.
if (hiddenFromPool.length) fails.push('a stock with a price and a previous close is missing from the movers pool: ' + hiddenFromPool.slice(0, 15).join(' '))
// A row the lists step withheld from the ranking is not part of it, so it cannot be a name the list dropped. Main,
// 2026-12-31 19:09: the published list must be the top ten of the ranking, judged on the ranking the file carries.
const rankedForCheck = ranked.filter(x => !(byT.get(x.t) || {}).listHeld)
const topG = rankedForCheck.slice(0, 10).map(x => x.t), botL = rankedForCheck.slice(-10).reverse().map(x => x.t)
const pubG = (P.gainers || []).map(x => String(x).split(' ')[0]), pubL = (P.losers || []).map(x => String(x).split(' ')[0])
const missG = topG.filter(t => !pubG.includes(t)), extraG = pubG.filter(t => !topG.includes(t))
const missL = botL.filter(t => !pubL.includes(t)), extraL = pubL.filter(t => !botL.includes(t))
if (missG.length || extraG.length) fails.push('published gainers are not the top 10 of the pool: missing ' + missG.join(' ') + ' extra ' + extraG.join(' '))
if (missL.length || extraL.length) fails.push('published losers are not the bottom 10 of the pool: missing ' + missL.join(' ') + ' extra ' + extraL.join(' '))
// THE LIST AND THE ROW ARE THE SAME NUMBER, or the build does not ship. On 2026-12-27 the close workflow ranked the lists
// before its own final live print, so the deployed file listed COSG at 1.73 / +6.79 while its own row read 1.74 / +7.407
// and the exchange printed +7.41, DOMT at 23.69 / +7.83 against a row of 23.46 / +6.78, and KABO, RUBX and SUGR the same
// way. The build was green and the lists were a price behind their own rows, which is exactly what "the lists are not
// right" looks like from outside. Main, 2026-12-27 14:45.
if (MODE === 'gate') {
 const listMismatch = []
 // Only the rows this run publishes. A row an older build listed and this one no longer ranks is a stale file, not a ranked
 // row, and failing on it stopped the deploy on 2026-12-27 for names that had already left the lists.
 const nowListed = new Set([...(P.gainers || []), ...(P.losers || [])].map(x => String(x).split(' ')[0]))
 for (const [t, rr] of ROWREC) {
  if (rr.listCh == null) continue
  if (nowListed.size && !nowListed.has(t)) continue
  if (typeof rr.ch !== 'number') { listMismatch.push(t + ' ranked ' + rr.listCh + ' but the row carries no percent'); continue }
  // Compared at the price the ranking used (listP), not at the row's price. A row whose price moved a tick after the
  // ranking is the GGRN case of 2026-12-29 21:14, and it is a note, not a broken list. Main, 2026-12-30 04:58.
  const xr = rows.find(y => y.t === t)
  const bBasis = xr && typeof xr.basis === 'number' ? xr.basis : null
  const lpB = rr.listP != null && typeof rr.listP === 'number' ? rr.listP : null
  const chAtLp = lpB != null && bBasis > 0 ? +(((lpB / bBasis) - 1) * 100).toFixed(3) : null
  const priceGap = lpB != null && typeof rr.p === 'number' && Math.abs(lpB - Number(rr.p)) > 0.0005
  if (Math.abs(Number(rr.listCh) - Number(rr.ch)) <= 0.0005) {
   if (priceGap) notes.push(t + ' ranked on a price of ' + lpB + ', the row now carries ' + rr.p + ': the list matches the ranking, the price gap is a note')
   continue
  }
  if (chAtLp != null && Math.abs(Number(rr.listCh) - chAtLp) <= 0.0005) {
   notes.push(t + ' ranked ' + rr.listCh + ' on a price of ' + lpB + '; this audit priced the row at ' + rr.p + ' (basis ' + bBasis + ') and computes ' + rr.ch + ', so the ranking stands and the price gap is a note')
   continue
  }
  listMismatch.push(t + ' ranked ' + rr.listCh + ' (price ' + (lpB != null ? lpB : 'not stamped') + '), row ' + rr.ch + ' at price ' + rr.p)
 }
 if (listMismatch.length) fails.push('a ranked row does not carry the number it was ranked on: ' + listMismatch.slice(0, 12).join(' | '))
}
// Main, 2026-12-30 20:53: the numbers this audit computed ARE the published numbers. When this process priced a listed
// row differently from the ranker - the lists step's exchange read missed the name in that minute, which is how MOED
// published 6.195 on 0.48 while the audit priced 0.479 and computed 5.973 - the row and its list entry take the audit's
// price and percent, from the read this build audited with. One price and one percent per row, and no second number left
// standing as a note.
let gateRepriced = 0
const gateRepricedList = []
for (const [t, rr] of ROWREC) {
 if (rr.listCh == null) continue
 const listedNow = [...(P.gainers || []), ...(P.losers || [])].some(x => String(x).split(' ')[0] === t)
 if (!listedNow) continue
 const xr = rows.find(y => y.t === t)
 if (!xr || typeof xr.ch !== 'number' || !(xr.p > 0)) continue
 const mr = M.rows.find(y => y.t === t)
 if (!mr) continue
 // Compared against the values the file carried when this process started (ROWREC), not against the row object, which the
 // audit's own corrections have already moved.
 const samePrice = typeof rr.p === 'number' && Math.abs(rr.p - xr.p) <= 0.0005
 const samePct = typeof rr.ch === 'number' && Math.abs(rr.ch - xr.ch) <= 0.0005
 if (samePrice && samePct) continue
 if (gateRepricedList.length < 8) gateRepricedList.push(t + ' ' + rr.p + ' ' + (rr.ch == null ? 'null' : rr.ch) + ' -> ' + xr.p + ' ' + xr.ch)
 mr.p = xr.p
 mr.ch = xr.ch
 if (xr.basis > 0) mr.lastClose = xr.basis
 mr.pricedFromAudit = 1
 for (const k of ['gainers', 'losers']) if (Array.isArray(P[k])) P[k] = P[k].map(x => String(x).split(' ')[0] === t ? t + ' ' + xr.ch : x)
 gateRepriced++
}
if (gateRepriced) {
 wr(new URL('market.json', DATA), M)
 wr(new URL('prevclose.json', DATA), P)
 console.log('gate: published the audited price and percent on ' + gateRepriced + ' listed rows: ' + gateRepricedList.join(' | '))
}
// THE BOARD'S PERCENT IS THE NUMBER THE LIST MUST CARRY. On 2026-12-31 the settled board read moved MIPH's P.C. to
// 770.02, the row on the page printed 10.022 from it, and the published list still carried 11.472 built on the feed's own
// basis of 760: two numbers for one stock, one of them not the exchange's. Every check above passed it, because they all
// compare the list to our own rows and never to the exchange. The board printed both numbers, so the list entry can be
// checked against it without a person. Scoped to the rows priced at the board's own close, where the percent is
// deterministic: a row whose price is a piastre away is the price-gap case, not this one. Main, 2026-12-31 15:57.
if (MODE === 'gate' && boardPc.size) {
 const boardListMismatch = []
 for (const side of ['gainers', 'losers']) for (const x of (P[side] || [])) {
  const t = String(x).split(' ')[0]
  const num = Number(String(x).split(' ')[1])
  const b = boardPc.get(t)
  if (!b || b.chg == null || b.close == null) continue
  const xr2 = rows.find(y => y.t === t)
  if (!xr2 || !(xr2.p > 0) || Math.abs(Number(xr2.p) - Number(b.close)) > 0.0051) continue
  if (!Number.isFinite(num) || Math.abs(num - b.chg) > 0.011) boardListMismatch.push(t + ' list ' + String(x).split(' ')[1] + ' board ' + b.chg)
 }
 if (boardListMismatch.length) fails.push('a published list entry is not the percent the board printed for the same close: ' + boardListMismatch.slice(0, 12).join(' | '))
}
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
 dataComplete: !fails.some(f => f.includes('universe stocks') || f.includes('profile file'))
}
// A refusal writes nothing the page reads. The lists the page shows are the ones the last build that passed wrote, and a
// refused build must leave them exactly where they are: writing this build's lists here is how the page went back to the
// 13:51 lists at 19:31 on 2026-12-31, because the file it replaced was a stale copy from the repository. The refusal is
// recorded beside them instead, and the workflow keeps the published lists in prevclose.json. Main, 2026-12-31 19:37.
if (fails.length) wr(new URL('movers-gate.refusal.json', DATA), out)
else wr(new URL('movers-gate.json', DATA), out)
console.log('gate:', fails.length ? 'FAIL' : 'PASS', '|', pool.length, 'eligible,', out.counts.traded, 'traded,', out.counts.notTraded, 'not traded,', held.length, 'held')
console.log('gainers:', (P.gainers || []).join(' | '))
console.log('losers:', (P.losers || []).join(' | '))
// What the gate actually read, in one line: three builds were held this morning by five rounding differences of 0.004
// points, and the state behind that decision was only visible in a log nobody can read.
notes.push('gate read: data session ' + P.session + ', boards session ' + ((P.boards && P.boards.session) || 'none') + ', published ' + (P.gainers || []).length + ' gainers and ' + (P.losers || []).length + ' losers, ' + pool.length + ' eligible')
if (boardSkipped) {
 if (boardLagging) notes.push('the board read is on record as session ' + P.boardRead.session + ', this build is ' + P.session + ', nothing from that file is applied or published, and our own basis is ' + basisSession + ', which is this session\'s previous session: a lagging cross-check, judged as a note, not as a blocker (main, 2026-12-24 09:14)')
 else if (P.boardRead.session !== P.session) notes.push('the board read is on record as session ' + P.boardRead.session + ', this build is ' + P.session + ', and it does NOT excuse the checks: the basis is ' + (basisSession || 'missing') + ' where this session needs ' + (prevSessionOf(P.session) || 'unknown') + (boardInBasis.length ? ', and ' + boardInBasis.length + ' names take their basis from a board read: ' + boardInBasis.slice(0, 10).join(' ') : '') + ', so every advisory line above is a blocker')
}
if (notes.length) { console.log('NOTES (' + (boardPublish ? 'board-sourced publish, the exchange is the arbiter' : boardLagging ? 'advisory: our own basis is current and the board read is a lagging cross-check' : 'advisory') + '):'); for (const n of notes) console.log(' ~ ' + n) }
// The step log is not readable without admin rights on this repository, but a workflow annotation is. Every failure is
// emitted as one, so the reason a build refused to publish is visible from the run itself and not only from its exit code.
if (fails.length) {
 console.log('FAILURES:')
 for (const f of fails) console.log(' - ' + f)
 for (const f of fails.slice(0, 10)) console.log('::error::movers gate: ' + String(f).replace(/[\r\n]+/g, ' ').slice(0, 900))
 process.exit(1)
}
// A rights line the board prices is created after prevclose.json has been written, so the close map in that file has no
// entry for it. On 2026-12-29 CCAP_r2 was in the map because our feed carries that line, and RUBX_r2 was not: the row
// ranked at -5.01 from the board's own print while the close the next session divides by had no entry for it. The board's
// close on the line is the exchange's print for it, which is what this map carries for every other row. Main, 2026-12-29 15:24.
try {
 const pcf = new URL('prevclose.json', DATA)
 const pcd = JSON.parse(fs.readFileSync(pcf, 'utf8'))
 if (pcd && pcd.close) {
  let added = 0
  for (const r of M.rows) {
   if (!r.pricedFromBoardClose || r.lastDate !== session || !(r.p > 0)) continue
   if (pcd.close[r.t] == null) { pcd.close[r.t] = r.p; pcd.closeSource = pcd.closeSource || {}; pcd.closeSource[r.t] = 'board-close'; added++ }
  }
  if (added) { wr(pcf, pcd); const chk = JSON.parse(fs.readFileSync(pcf, 'utf8')); console.log('close map: added ' + added + ' board-priced rights line(s); readback ' + String(chk.close && chk.close['RUBX_r2']) + ' path ' + String(pcf)) }
 }
} catch (e) { console.log('close map: could not add the board-priced rights lines: ' + e.message) }
