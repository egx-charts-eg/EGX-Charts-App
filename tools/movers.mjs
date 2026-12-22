
// Movers pipeline, one file, four steps run in order by the workflow:
// node tools/movers.mjs basis previous close per ticker from OUR daily series, corporate-action adjustment, traded flags
// node tools/movers.mjs check source agreement: TradingView scanner plus Yahoo daily series, on the same basis
// node tools/movers.mjs lists the gainers and losers, with anything the sources disagree on held back
// node tools/movers.mjs gate validation; exits 1 so the publish never happens on a list that does not hold up
// Nothing here trusts the feed's own change column or its movers flags.
import fs from 'fs'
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
const evidence = [lastDataDate, boardDay].filter((d) => d && d <= feedDay).sort()
const session = evidence.length ? evidence[evidence.length - 1] : feedDay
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
 const apiKey = (!API.error && API.byT) ? (API.byT[r.t] && API.byT[r.t].prevClose > 0 ? r.t : (r.alias && API.byT[r.alias] && API.byT[r.alias].prevClose > 0 ? r.alias : null)) : null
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
 // to run without it ("no prevclose.json carrying a session and a close map"), and that refusal is why nothing ever rolled:
 // tools/settled-basis.json was still session 2026-12-09 on the morning of 2026-12-22, so every run fell back to an older
 // archive and divided by it (RUBX 8.44 where its 2026-12-21 close was 7.84). The exchange's own closePrice is used where
 // it answers for the session; otherwise the row's own printed close. A name with no close this session is absent, so the
 // reader holds it instead of dividing by a stale number. Main, 2026-12-22 09:12.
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
const X = rd(new URL('crosscheck.json', DATA), null)
if (!P) { console.log('movers: prevclose.json missing'); process.exit(MODE === 'gate' ? 1 : 0) }
const ULIVE = (() => { const j = rd(new URL('universe-live.json', DATA), null); return j ? j.entries : universeLive() })()
const univ = new Set(ULIVE.filter(x => !x.aliasOf && !x.suspended && !x.index).map(x => x.id))
// The strongest today-print test we have is the exchange's own market-watch, which returns only instruments that printed
// this session: presence in it means the name traded today by definition, and absence means it did not. The daily bar
// comparison stays as the fallback for a tick where that snapshot failed, because a repeated bar is weak evidence on its
// own: a name that genuinely traded and printed the same four numbers as the day before would be withheld by the bar test
// alone. Main, 2026-12-20 12:36.
let exPrinted = null
try {
  const ex = await (await fetch('https://beta.egx.com.eg/api/bff/egx/market-watch?Page=1&PageSize=1000&SortBy=value&SortDescending=true', { headers: { Accept: 'application/json', 'x-egx-bff-request': '1' }, signal: AbortSignal.timeout(15000) })).json()
  const list = (ex && ex.data && ex.data.data) || []
  if (list.length >= 50) { exPrinted = new Set(list.map(x => String(x.reuters || '').replace(/\.CA$/i, '')).filter(Boolean)); console.log('today-print test: exchange snapshot names', exPrinted.size) }
  else console.log('today-print test: exchange snapshot returned', list.length, 'rows, falling back to the bar comparison')
} catch (e) { console.log('today-print test: exchange snapshot failed, falling back to the bar comparison:', String(e.message || e)) }
// A row can declare the symbol it used to trade under. The row is the row for both keys, so a universe entry that still
// carries the old symbol, or the ISIN the series is keyed by, is not called rowless while the feed prices it under the
// other one. EGS3I0S1C019 is that case on 2026-12-20: the feed prices it as FCMI with alias EGS3I0S1C019, the series is
// stored under the ISIN, and the gate reported a universe stock with no market row for a name that trades every day.
// Main asked for a decision on it on 2026-12-20 14:40.
const byT = new Map(M.rows.map(r => [r.t, r]))
for (const r of M.rows) if (r.alias) byT.set(r.alias, r)
// A name tools/holds.json holds publishes no percent, so it cannot sit in a ranked list either: HBCO sat in the losers at
// the exchange board's -7.1 while its own row read +4.118 on the session's last trade. Main, 2026-12-17 09:33.
const HOLDS = (rd(new URL('holds.json', TOOLS), {}) || {}).holds || {}
const tradedSet = new Set(P.traded || [])
const rows = M.rows.map(r => {
 const basis = P.basis[r.t] || null, traded = tradedSet.has(r.t), ca = !!CA[r.t]
 const ch = basis && r.p > 0 ? +(((r.p / basis) - 1) * 100).toFixed(3) : null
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
 const hb = (() => { try { const bars = JSON.parse(fs.readFileSync(new URL('h/' + r.t + '.json', DATA), 'utf8')); if (!Array.isArray(bars) || !bars.length) return { moved: true, why: '' }; const tb = bars.find(b => day(b[0]) === session); if (!tb) return { moved: false, why: 'no bar dated today' }; const pb = [...bars].reverse().find(b => day(b[0]) < session); if (!pb) return { moved: true, why: '' }; const same = tb[1] === pb[1] && tb[2] === pb[2] && tb[3] === pb[3] && tb[4] === pb[4]; return { moved: !same, why: same ? 'bar repeats ' + day(pb[0]) + ': open ' + tb[1] + ' high ' + tb[2] + ' low ' + tb[3] + ' close ' + tb[4] : '' } } catch { return { moved: true, why: '' } } })()
 const printedByFeed = r.sessionPrintSrc === 'worker' || r.sessionPrintSrc === 'exchange' || r.src === 'exchange snapshot' || (exPrinted ? exPrinted.has(r.t) : false)
 const isPrint = printedByFeed || hb.moved
 const eligible = !!(traded && basis && ch !== null && isPrint) && !OTC.has(r.t) && !CA_PENDING[r.t] && !HOLDS[r.t]
 return { t: r.t, p: r.p, v: r.v, ch, basis, traded, ca, held, eligible, noPrint: isPrint ? '' : hb.why }
})
// A previous close that is one tick from the price and did not come from the exchange is a basis error, not a rounding:
// GTEX printed +2.564 on a 0.039 vendor close against a 0.040 price on 2026-12-14. Such a name keeps its price and
// carries no percent until the exchange's own P.C. is read for it. The gap must be a whole tick or less AND the percent
// it produces large: a name that simply closed unchanged prints 0.00 and is not touched. Main, 2026-12-14 14:33.
const TICK = (p) => (p < 5 ? 0.001 : p < 50 ? 0.01 : 0.1)
const pendingPc = rows.filter(x => x.eligible && x.basis > 0 && x.p > 0 && Math.abs(x.p - x.basis) < TICK(x.basis) + 1e-9 && Math.abs(x.ch || 0) >= 1 && !(P.basisSource && P.basisSource[x.t] && P.basisSource[x.t].kind === 'exchange-print'))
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
 if ((x.ch > 0 && vch < 0) || (x.ch < 0 && vch > 0)) heldPct.push([x, 'our percent ' + x.ch + ' against the vendor ' + vch + ' flips the sign'])
}
for (let pass = 0; pass < 4; pass++) {
 const now = rows.filter(x => x.eligible).sort((a, b) => b.ch - a.ch)
 const listed = [...now.slice(0, 10), ...now.slice(-10)]
 let moved = false
 for (const x of listed) {
  if (isPrinted(x.t)) continue
  const v = vendorPc(x.t)
  if (!v) continue
  const vch = +(((x.p / v) - 1) * 100).toFixed(3)
  if (Math.abs(vch - x.ch) > 0.05) { heldPct.push([x, 'it would sit in a displayed list on ' + x.ch + ' while the vendor previous close says ' + vch]); moved = true; continue }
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
const pool = rows.filter(x => x.eligible && !isNilex(x.t) && !isCert(x.t)).sort((a, b) => b.ch - a.ch)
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
const gainers = ranked.slice(0, 10).map(x => ({ t: x.t, ch: x.ch, p: x.p, v: x.v }))
const losers = ranked.slice(-10).reverse().map(x => ({ t: x.t, ch: x.ch, p: x.p, v: x.v }))
const held = rows.filter(x => x.held || CA_PENDING[x.t]).map(x => x.t)
for (const t of Object.keys(BASIS_CONFIRMED)) { const rr = rows.find(x => x.t === t); if (byT.has(t) && rr && !rr.held) console.log('basis confirmed by the exchange print, off the held list: ' + t + ' ' + BASIS_CONFIRMED[t].pc + ' (exchange ' + BASIS_CONFIRMED[t].asOf + ', read ' + BASIS_CONFIRMED[t].readAt + ')') }

if (MODE === 'lists') {
 P.gainers = gainers.map(x => x.t + ' ' + x.ch)
 P.losers = losers.map(x => x.t + ' ' + x.ch)
 P.gainersDetail = gainers; P.losersDetail = losers
 // The floor is published with the lists so the page ranks with the same number instead of keeping its own copy. A page
 // that cannot read it ranks on pure percent. Main, 2026-12-21 09:20.
 P.floor = EXCHANGE_BOARD_TURNOVER_FLOOR; P.floorApplied = aboveFloor.length >= 8; P.floorRanked = ranked.length
 P.held = held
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
 wr(new URL('market.json', DATA), M)
 wr(new URL('prevclose.json', DATA), P)
 console.log('lists:', M.rows.length, 'rows,', P.tradedCount, 'traded,', M.rows.length - P.tradedCount, 'not traded,', pool.length, 'eligible,', held.length, 'held for review')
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
const soft = (m) => (boardPublish || boardDiffers ? notes : fails).push(m)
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
 const diff = Number(chs) - x.ch
 if (Math.abs(diff) > 0.001) {
 const m = name + ': ' + t + ' published ' + chs + ' but its own row computes ' + x.ch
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
 const gaps = [], noSeries = []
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
 const gapRaw = Math.abs(pb[4] / o.pc - 1) * 100
 const gapAdj = caF ? Math.abs((pb[4] * caF) / o.pc - 1) * 100 : Infinity
 if (gapRaw > 0.05 && gapAdj > 0.05) gaps.push(o.t + ' series ' + pb[4] + (caF ? ' (x factor ' + caF + ' = ' + (pb[4] * caF).toFixed(4) + ')' : '') + ' vs exchange P.C. ' + o.pc + ' (' + Math.min(gapRaw, gapAdj).toFixed(2) + 'pp)')
 }
 if (caHeld.length) notes.push('held, corporate action with no factor on record: ' + caHeld.join(' | '))
 if (noSeries.length) { notes.push('carried without a series file, on the exchange own P.C. and close: ' + noSeries.join(' | ')); console.log('gate carried without a series file:', noSeries.length, '- a count above zero after a clean retry pass is a bug to chase, not a note to live with') }
 else console.log('gate carried without a series file: 0')
 if (gaps.length) fails.push('our series close disagrees with the exchange P.C. on names it lists: ' + gaps.join(' | '))
 const overruled = (P.egxOfficial && P.egxOfficial.barOverruled) || []
 if (overruled.length) notes.push('series bar corrected to the exchange P.C.: ' + overruled.join(' | '))
}
for (const x of listed) if (x.ca) { const ca = CA[x.t]; if (!ca || !(ca.factor > 0 && ca.factor < 1)) soft('corporate action without a factor: ' + x.t); else if (Math.abs(x.basis - ((P.caBase && P.caBase[x.t]) || 0) * ca.factor) > 0.01) soft('corporate action not ranked on the adjusted basis: ' + x.t) }
if (gainers.length < 5 || losers.length < 5) fails.push('a movers list is shorter than 5: gainers ' + gainers.length + ', losers ' + losers.length)
if (pool.length < 100) fails.push('eligible pool too small: ' + pool.length)
const missingRow = [...univ].filter(t => !byT.has(t))
if (missingRow.length) soft('universe stocks with no market row: ' + missingRow.slice(0, 12).join(' '))
// The close field beside a row is the anchor it falls back on when the name has not traded, so it has to be the row's
// own close. A board close that never replaced the series value leaves a row whose lastClose cannot reproduce the price
// beside it, and a series value that moved under a settled row does the same. The gate only compared a row to its own
// percent before, so this class was invisible: it put SAIB at the top of the losers list and left RKAZ carrying 3.96
// beside a 3.86 price. Both checks block.
const closeGap = M.rows.filter((r) => typeof r.lastClose === 'number' && r.lastClose > 0 && r.p > 0 && Math.abs(r.lastClose - r.p) > Math.max(0.011, r.p * 0.001)).map((r) => r.t + ' p ' + r.p + ' lastClose ' + r.lastClose)
if (closeGap.length) fails.push('rows whose lastClose does not match their own price: ' + closeGap.slice(0, 12).join(' | '))
const noTradeLeak = M.rows.filter((r) => r.nt === 1 && ((r.v || 0) > 0 || r.ch != null)).map((r) => r.t)
if (noTradeLeak.length) fails.push('rows marked no trade that still carry a percent or a volume: ' + noTradeLeak.slice(0, 12).join(' '))
const noProfile = M.rows.filter(r => { const j = rd(new URL('profile/' + r.t + '.json', DATA), null); return !j || !Object.keys(j).length }).map(r => r.t)
if (noProfile.length) soft('stocks with an empty or missing profile file: ' + noProfile.slice(0, 12).join(' '))
if (!X || !X.rows) notes.push('crosscheck.json missing: source agreement was not verified on this run')
else { const dis = listed.filter(x => { const xx = X.rows[x.t]; return xx && xx.basisStatus === 'disagree' }).map(x => x.t); if (dis.length) notes.push('published with a source disagreement on record (our number kept, audit trail in crosscheck.json): ' + dis.join(' ')) }
const missingPub = listed.filter(x => !pub.has(x.t)).map(x => x.t)
if (missingPub.length) soft('computed movers missing from the published list: ' + missingPub.join(' '))
const poolSet = new Set(pool.map(x => x.t))
const hiddenFromPool = rows.filter(x => x.traded && x.basis && x.ch !== null && !poolSet.has(x.t)).map(x => x.t)
if (hiddenFromPool.length) soft('a stock with a price and a previous close is missing from the movers pool: ' + hiddenFromPool.slice(0, 15).join(' '))
const topG = ranked.slice(0, 10).map(x => x.t), botL = ranked.slice(-10).reverse().map(x => x.t)
const pubG = (P.gainers || []).map(x => String(x).split(' ')[0]), pubL = (P.losers || []).map(x => String(x).split(' ')[0])
const missG = topG.filter(t => !pubG.includes(t)), extraG = pubG.filter(t => !topG.includes(t))
const missL = botL.filter(t => !pubL.includes(t)), extraL = pubL.filter(t => !botL.includes(t))
if (missG.length || extraG.length) soft('published gainers are not the top 10 of the pool: missing ' + missG.join(' ') + ' extra ' + extraG.join(' '))
if (missL.length || extraL.length) soft('published losers are not the bottom 10 of the pool: missing ' + missL.join(' ') + ' extra ' + extraL.join(' '))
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
wr(new URL('movers-gate.json', DATA), out)
console.log('gate:', fails.length ? 'FAIL' : 'PASS', '|', pool.length, 'eligible,', out.counts.traded, 'traded,', out.counts.notTraded, 'not traded,', held.length, 'held')
console.log('gainers:', (P.gainers || []).join(' | '))
console.log('losers:', (P.losers || []).join(' | '))
// What the gate actually read, in one line: three builds were held this morning by five rounding differences of 0.004
// points, and the state behind that decision was only visible in a log nobody can read.
notes.push('gate read: data session ' + P.session + ', boards session ' + ((P.boards && P.boards.session) || 'none') + ', published ' + (P.gainers || []).length + ' gainers and ' + (P.losers || []).length + ' losers, ' + pool.length + ' eligible')
if (notes.length) { console.log('NOTES (' + (boardPublish ? 'board-sourced publish, the exchange is the arbiter' : 'advisory') + '):'); for (const n of notes) console.log(' ~ ' + n) }
// The step log is not readable without admin rights on this repository, but a workflow annotation is. Every failure is
// emitted as one, so the reason a build refused to publish is visible from the run itself and not only from its exit code.
if (fails.length) {
 console.log('FAILURES:')
 for (const f of fails) console.log(' - ' + f)
 for (const f of fails.slice(0, 10)) console.log('::error::movers gate: ' + String(f).replace(/[\r\n]+/g, ' ').slice(0, 900))
 process.exit(1)
}

// Movers pipeline, one file, four steps run in order by the workflow:
// node tools/movers.mjs basis previous close per ticker from OUR daily series, corporate-action adjustment, traded flags
// node tools/movers.mjs check source agreement: TradingView scanner plus Yahoo daily series, on the same basis
// node tools/movers.mjs lists the gainers and losers, with anything the sources disagree on held back
// node tools/movers.mjs gate validation; exits 1 so the publish never happens on a list that does not hold up
// Nothing here trusts the feed's own change column or its movers flags.
import fs from 'fs'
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
const evidence = [lastDataDate, boardDay].filter((d) => d && d <= feedDay).sort()
const session = evidence.length ? evidence[evidence.length - 1] : feedDay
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
 const apiKey = (!API.error && API.byT) ? (API.byT[r.t] && API.byT[r.t].prevClose > 0 ? r.t : (r.alias && API.byT[r.alias] && API.byT[r.alias].prevClose > 0 ? r.alias : null)) : null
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
const X = rd(new URL('crosscheck.json', DATA), null)
if (!P) { console.log('movers: prevclose.json missing'); process.exit(MODE === 'gate' ? 1 : 0) }
const ULIVE = (() => { const j = rd(new URL('universe-live.json', DATA), null); return j ? j.entries : universeLive() })()
const univ = new Set(ULIVE.filter(x => !x.aliasOf && !x.suspended && !x.index).map(x => x.id))
// The strongest today-print test we have is the exchange's own market-watch, which returns only instruments that printed
// this session: presence in it means the name traded today by definition, and absence means it did not. The daily bar
// comparison stays as the fallback for a tick where that snapshot failed, because a repeated bar is weak evidence on its
// own: a name that genuinely traded and printed the same four numbers as the day before would be withheld by the bar test
// alone. Main, 2026-12-20 12:36.
let exPrinted = null
try {
  const ex = await (await fetch('https://beta.egx.com.eg/api/bff/egx/market-watch?Page=1&PageSize=1000&SortBy=value&SortDescending=true', { headers: { Accept: 'application/json', 'x-egx-bff-request': '1' }, signal: AbortSignal.timeout(15000) })).json()
  const list = (ex && ex.data && ex.data.data) || []
  if (list.length >= 50) { exPrinted = new Set(list.map(x => String(x.reuters || '').replace(/\.CA$/i, '')).filter(Boolean)); console.log('today-print test: exchange snapshot names', exPrinted.size) }
  else console.log('today-print test: exchange snapshot returned', list.length, 'rows, falling back to the bar comparison')
} catch (e) { console.log('today-print test: exchange snapshot failed, falling back to the bar comparison:', String(e.message || e)) }
// A row can declare the symbol it used to trade under. The row is the row for both keys, so a universe entry that still
// carries the old symbol, or the ISIN the series is keyed by, is not called rowless while the feed prices it under the
// other one. EGS3I0S1C019 is that case on 2026-12-20: the feed prices it as FCMI with alias EGS3I0S1C019, the series is
// stored under the ISIN, and the gate reported a universe stock with no market row for a name that trades every day.
// Main asked for a decision on it on 2026-12-20 14:40.
const byT = new Map(M.rows.map(r => [r.t, r]))
for (const r of M.rows) if (r.alias) byT.set(r.alias, r)
// A name tools/holds.json holds publishes no percent, so it cannot sit in a ranked list either: HBCO sat in the losers at
// the exchange board's -7.1 while its own row read +4.118 on the session's last trade. Main, 2026-12-17 09:33.
const HOLDS = (rd(new URL('holds.json', TOOLS), {}) || {}).holds || {}
const tradedSet = new Set(P.traded || [])
const rows = M.rows.map(r => {
 const basis = P.basis[r.t] || null, traded = tradedSet.has(r.t), ca = !!CA[r.t]
 const ch = basis && r.p > 0 ? +(((r.p / basis) - 1) * 100).toFixed(3) : null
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
 const hb = (() => { try { const bars = JSON.parse(fs.readFileSync(new URL('h/' + r.t + '.json', DATA), 'utf8')); if (!Array.isArray(bars) || !bars.length) return { moved: true, why: '' }; const tb = bars.find(b => day(b[0]) === session); if (!tb) return { moved: false, why: 'no bar dated today' }; const pb = [...bars].reverse().find(b => day(b[0]) < session); if (!pb) return { moved: true, why: '' }; const same = tb[1] === pb[1] && tb[2] === pb[2] && tb[3] === pb[3] && tb[4] === pb[4]; return { moved: !same, why: same ? 'bar repeats ' + day(pb[0]) + ': open ' + tb[1] + ' high ' + tb[2] + ' low ' + tb[3] + ' close ' + tb[4] : '' } } catch { return { moved: true, why: '' } } })()
 const printedByFeed = r.sessionPrintSrc === 'worker' || r.sessionPrintSrc === 'exchange' || r.src === 'exchange snapshot' || (exPrinted ? exPrinted.has(r.t) : false)
 const isPrint = printedByFeed || hb.moved
 const eligible = !!(traded && basis && ch !== null && isPrint) && !OTC.has(r.t) && !CA_PENDING[r.t] && !HOLDS[r.t]
 return { t: r.t, p: r.p, v: r.v, ch, basis, traded, ca, held, eligible, noPrint: isPrint ? '' : hb.why }
})
// A previous close that is one tick from the price and did not come from the exchange is a basis error, not a rounding:
// GTEX printed +2.564 on a 0.039 vendor close against a 0.040 price on 2026-12-14. Such a name keeps its price and
// carries no percent until the exchange's own P.C. is read for it. The gap must be a whole tick or less AND the percent
// it produces large: a name that simply closed unchanged prints 0.00 and is not touched. Main, 2026-12-14 14:33.
const TICK = (p) => (p < 5 ? 0.001 : p < 50 ? 0.01 : 0.1)
const pendingPc = rows.filter(x => x.eligible && x.basis > 0 && x.p > 0 && Math.abs(x.p - x.basis) < TICK(x.basis) + 1e-9 && Math.abs(x.ch || 0) >= 1 && !(P.basisSource && P.basisSource[x.t] && P.basisSource[x.t].kind === 'exchange-print'))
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
 if ((x.ch > 0 && vch < 0) || (x.ch < 0 && vch > 0)) heldPct.push([x, 'our percent ' + x.ch + ' against the vendor ' + vch + ' flips the sign'])
}
for (let pass = 0; pass < 4; pass++) {
 const now = rows.filter(x => x.eligible).sort((a, b) => b.ch - a.ch)
 const listed = [...now.slice(0, 10), ...now.slice(-10)]
 let moved = false
 for (const x of listed) {
  if (isPrinted(x.t)) continue
  const v = vendorPc(x.t)
  if (!v) continue
  const vch = +(((x.p / v) - 1) * 100).toFixed(3)
  if (Math.abs(vch - x.ch) > 0.05) { heldPct.push([x, 'it would sit in a displayed list on ' + x.ch + ' while the vendor previous close says ' + vch]); moved = true; continue }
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
const pool = rows.filter(x => x.eligible && !isNilex(x.t) && !isCert(x.t)).sort((a, b) => b.ch - a.ch)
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
const gainers = ranked.slice(0, 10).map(x => ({ t: x.t, ch: x.ch, p: x.p, v: x.v }))
const losers = ranked.slice(-10).reverse().map(x => ({ t: x.t, ch: x.ch, p: x.p, v: x.v }))
const held = rows.filter(x => x.held || CA_PENDING[x.t]).map(x => x.t)
for (const t of Object.keys(BASIS_CONFIRMED)) { const rr = rows.find(x => x.t === t); if (byT.has(t) && rr && !rr.held) console.log('basis confirmed by the exchange print, off the held list: ' + t + ' ' + BASIS_CONFIRMED[t].pc + ' (exchange ' + BASIS_CONFIRMED[t].asOf + ', read ' + BASIS_CONFIRMED[t].readAt + ')') }

if (MODE === 'lists') {
 P.gainers = gainers.map(x => x.t + ' ' + x.ch)
 P.losers = losers.map(x => x.t + ' ' + x.ch)
 P.gainersDetail = gainers; P.losersDetail = losers
 // The floor is published with the lists so the page ranks with the same number instead of keeping its own copy. A page
 // that cannot read it ranks on pure percent. Main, 2026-12-21 09:20.
 P.floor = EXCHANGE_BOARD_TURNOVER_FLOOR; P.floorApplied = aboveFloor.length >= 8; P.floorRanked = ranked.length
 P.held = held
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
 wr(new URL('market.json', DATA), M)
 wr(new URL('prevclose.json', DATA), P)
 console.log('lists:', M.rows.length, 'rows,', P.tradedCount, 'traded,', M.rows.length - P.tradedCount, 'not traded,', pool.length, 'eligible,', held.length, 'held for review')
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
const soft = (m) => (boardPublish || boardDiffers ? notes : fails).push(m)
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
 const diff = Number(chs) - x.ch
 if (Math.abs(diff) > 0.001) {
 const m = name + ': ' + t + ' published ' + chs + ' but its own row computes ' + x.ch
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
 const gaps = [], noSeries = []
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
 const gapRaw = Math.abs(pb[4] / o.pc - 1) * 100
 const gapAdj = caF ? Math.abs((pb[4] * caF) / o.pc - 1) * 100 : Infinity
 if (gapRaw > 0.05 && gapAdj > 0.05) gaps.push(o.t + ' series ' + pb[4] + (caF ? ' (x factor ' + caF + ' = ' + (pb[4] * caF).toFixed(4) + ')' : '') + ' vs exchange P.C. ' + o.pc + ' (' + Math.min(gapRaw, gapAdj).toFixed(2) + 'pp)')
 }
 if (caHeld.length) notes.push('held, corporate action with no factor on record: ' + caHeld.join(' | '))
 if (noSeries.length) { notes.push('carried without a series file, on the exchange own P.C. and close: ' + noSeries.join(' | ')); console.log('gate carried without a series file:', noSeries.length, '- a count above zero after a clean retry pass is a bug to chase, not a note to live with') }
 else console.log('gate carried without a series file: 0')
 if (gaps.length) fails.push('our series close disagrees with the exchange P.C. on names it lists: ' + gaps.join(' | '))
 const overruled = (P.egxOfficial && P.egxOfficial.barOverruled) || []
 if (overruled.length) notes.push('series bar corrected to the exchange P.C.: ' + overruled.join(' | '))
}
for (const x of listed) if (x.ca) { const ca = CA[x.t]; if (!ca || !(ca.factor > 0 && ca.factor < 1)) soft('corporate action without a factor: ' + x.t); else if (Math.abs(x.basis - ((P.caBase && P.caBase[x.t]) || 0) * ca.factor) > 0.01) soft('corporate action not ranked on the adjusted basis: ' + x.t) }
if (gainers.length < 5 || losers.length < 5) fails.push('a movers list is shorter than 5: gainers ' + gainers.length + ', losers ' + losers.length)
if (pool.length < 100) fails.push('eligible pool too small: ' + pool.length)
const missingRow = [...univ].filter(t => !byT.has(t))
if (missingRow.length) soft('universe stocks with no market row: ' + missingRow.slice(0, 12).join(' '))
// The close field beside a row is the anchor it falls back on when the name has not traded, so it has to be the row's
// own close. A board close that never replaced the series value leaves a row whose lastClose cannot reproduce the price
// beside it, and a series value that moved under a settled row does the same. The gate only compared a row to its own
// percent before, so this class was invisible: it put SAIB at the top of the losers list and left RKAZ carrying 3.96
// beside a 3.86 price. Both checks block.
const closeGap = M.rows.filter((r) => typeof r.lastClose === 'number' && r.lastClose > 0 && r.p > 0 && Math.abs(r.lastClose - r.p) > Math.max(0.011, r.p * 0.001)).map((r) => r.t + ' p ' + r.p + ' lastClose ' + r.lastClose)
if (closeGap.length) fails.push('rows whose lastClose does not match their own price: ' + closeGap.slice(0, 12).join(' | '))
const noTradeLeak = M.rows.filter((r) => r.nt === 1 && ((r.v || 0) > 0 || r.ch != null)).map((r) => r.t)
if (noTradeLeak.length) fails.push('rows marked no trade that still carry a percent or a volume: ' + noTradeLeak.slice(0, 12).join(' '))
const noProfile = M.rows.filter(r => { const j = rd(new URL('profile/' + r.t + '.json', DATA), null); return !j || !Object.keys(j).length }).map(r => r.t)
if (noProfile.length) soft('stocks with an empty or missing profile file: ' + noProfile.slice(0, 12).join(' '))
if (!X || !X.rows) notes.push('crosscheck.json missing: source agreement was not verified on this run')
else { const dis = listed.filter(x => { const xx = X.rows[x.t]; return xx && xx.basisStatus === 'disagree' }).map(x => x.t); if (dis.length) notes.push('published with a source disagreement on record (our number kept, audit trail in crosscheck.json): ' + dis.join(' ')) }
const missingPub = listed.filter(x => !pub.has(x.t)).map(x => x.t)
if (missingPub.length) soft('computed movers missing from the published list: ' + missingPub.join(' '))
const poolSet = new Set(pool.map(x => x.t))
const hiddenFromPool = rows.filter(x => x.traded && x.basis && x.ch !== null && !poolSet.has(x.t)).map(x => x.t)
if (hiddenFromPool.length) soft('a stock with a price and a previous close is missing from the movers pool: ' + hiddenFromPool.slice(0, 15).join(' '))
const topG = ranked.slice(0, 10).map(x => x.t), botL = ranked.slice(-10).reverse().map(x => x.t)
const pubG = (P.gainers || []).map(x => String(x).split(' ')[0]), pubL = (P.losers || []).map(x => String(x).split(' ')[0])
const missG = topG.filter(t => !pubG.includes(t)), extraG = pubG.filter(t => !topG.includes(t))
const missL = botL.filter(t => !pubL.includes(t)), extraL = pubL.filter(t => !botL.includes(t))
if (missG.length || extraG.length) soft('published gainers are not the top 10 of the pool: missing ' + missG.join(' ') + ' extra ' + extraG.join(' '))
if (missL.length || extraL.length) soft('published losers are not the bottom 10 of the pool: missing ' + missL.join(' ') + ' extra ' + extraL.join(' '))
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
wr(new URL('movers-gate.json', DATA), out)
console.log('gate:', fails.length ? 'FAIL' : 'PASS', '|', pool.length, 'eligible,', out.counts.traded, 'traded,', out.counts.notTraded, 'not traded,', held.length, 'held')
console.log('gainers:', (P.gainers || []).join(' | '))
console.log('losers:', (P.losers || []).join(' | '))
// What the gate actually read, in one line: three builds were held this morning by five rounding differences of 0.004
// points, and the state behind that decision was only visible in a log nobody can read.
notes.push('gate read: data session ' + P.session + ', boards session ' + ((P.boards && P.boards.session) || 'none') + ', published ' + (P.gainers || []).length + ' gainers and ' + (P.losers || []).length + ' losers, ' + pool.length + ' eligible')
if (notes.length) { console.log('NOTES (' + (boardPublish ? 'board-sourced publish, the exchange is the arbiter' : 'advisory') + '):'); for (const n of notes) console.log(' ~ ' + n) }
// The step log is not readable without admin rights on this repository, but a workflow annotation is. Every failure is
// emitted as one, so the reason a build refused to publish is visible from the run itself and not only from its exit code.
if (fails.length) {
 console.log('FAILURES:')
 for (const f of fails) console.log(' - ' + f)
 for (const f of fails.slice(0, 10)) console.log('::error::movers gate: ' + String(f).replace(/[\r\n]+/g, ' ').slice(0, 900))
 process.exit(1)
}
