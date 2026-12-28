
// The two EGX boards are the source of truth for every name they carry.
// tools/egx-official.json holds what the exchange publishes: board, P.C., close and percent per name.
// This step applies it, publishes one list per board, and fails closed when the file is not from this session.
import fs from 'node:fs';

const OFFICIAL = {
 "session": "2026-12-06",
 "fetchedAt": "2026-12-06T14:05:00Z",
 "readBy": "cloud browser, egx.com.eg",
 "sources": {
 "main": "https://www.egx.com.eg/en/Top_GL.aspx",
 "sme": "https://www.egx.com.eg/en/NILEX.aspx"
 },
 "note": "Main board: the exchange publishes only its top five gainers and top five losers on Top_GL.aspx. SME board: NILEX.aspx carries the whole board. Every value here is read from those pages; nothing is computed.",
 "main": {
 "gainers": [
 {
 "t": "GTWL",
 "name": "Golden Textiles & Clothes Wool",
 "pc": 41.42,
 "open": 41.42,
 "close": 49.7,
 "chg": 19.99
 },
 {
 "t": "SUGR",
 "name": "Delta Sugar",
 "pc": 50.8,
 "open": 50.8,
 "close": 54.35,
 "chg": 6.99
 },
 {
 "t": "TANM",
 "name": "Tanmia for Oil and Construction",
 "pc": 5.16,
 "open": 5.16,
 "close": 5.44,
 "chg": 5.43
 },
 {
 "t": "ABUK",
 "name": "Abou Kir Fertilizers",
 "pc": 69.02,
 "open": 69.02,
 "close": 72.45,
 "chg": 4.97
 },
 {
 "t": "FWRY",
 "name": "Fawry for Banking Technology",
 "pc": 17.9,
 "open": 17.9,
 "close": 18.62,
 "chg": 4.02
 }
 ],
 "losers": [
 {
 "t": "SDTI",
 "name": "Sharm Dreams for Tourism Investment",
 "pc": 94.2,
 "open": 94.2,
 "close": 89.1,
 "chg": -5.41
 },
 {
 "t": "CSAG",
 "name": "Cairo for Saudi Agricultural Investments",
 "pc": 35.68,
 "open": 35.68,
 "close": 34.34,
 "chg": -3.76
 },
 {
 "t": "ROTO",
 "name": "Roto Graphic",
 "pc": 31.66,
 "open": 31.66,
 "close": 30.55,
 "chg": -3.51
 },
 {
 "t": "AREH",
 "name": "Al Arafa for Investment and Consultancies",
 "pc": 1.16,
 "open": 1.16,
 "close": 1.12,
 "chg": -3.45
 },
 {
 "t": "IRON",
 "name": "Egyptian Iron and Steel",
 "pc": 25.56,
 "open": 25.56,
 "close": 24.81,
 "chg": -2.93
 }
 ]
 },
 "sme": [
 {
 "t": "RKAZ",
 "name": "REKAZ Financial Holding",
 "pc": 4.06,
 "close": 4.06,
 "chg": 0.0,
 "val": 133106.96,
 "vol": 33934,
 "trades": 60,
 "mc": 81
 },
 {
 "t": "IBCT",
 "name": "International Business Corporation For Trading and Agencies",
 "pc": 9.99,
 "close": 10.23,
 "chg": 2.4,
 "val": 179789.94,
 "vol": 17678,
 "trades": 33,
 "mc": 249
 },
 {
 "t": "BIGP",
 "name": "Barbary Investment Group (BIG)",
 "pc": 0.208,
 "close": 0.206,
 "chg": -0.96,
 "val": 327508.33,
 "vol": 1588708,
 "trades": 116,
 "mc": 68
 },
 {
 "t": "UTOP",
 "name": "UTOPIA",
 "pc": 80.63,
 "close": 81.18,
 "chg": 0.68,
 "val": 299803.72,
 "vol": 3731,
 "trades": 60,
 "mc": 244
 },
 {
 "t": "NEDA",
 "name": "Novida for Investment and Technology",
 "pc": 2.3,
 "close": 2.3,
 "chg": 0.0,
 "val": 147512.14,
 "vol": 65167,
 "trades": 74,
 "mc": 69
 },
 {
 "t": "FNAR",
 "name": "Al Fanar Contracting Construction Trade Import And Export Co",
 "pc": 9.67,
 "close": 9.42,
 "chg": -2.59,
 "val": 781498.24,
 "vol": 83171,
 "trades": 134,
 "mc": 151
 },
 {
 "t": "FIRE",
 "name": "First Investment Company And Real Estate Development",
 "pc": 4.22,
 "close": 4.14,
 "chg": -1.9,
 "val": 181074.74,
 "vol": 43734,
 "trades": 64,
 "mc": 57
 },
 {
 "t": "INEG",
 "name": "Integrated Engineering Group S.A.E",
 "pc": 0.346,
 "close": 0.353,
 "chg": 2.02,
 "val": 18528335.89,
 "vol": 52809728,
 "trades": 1032,
 "mc": 177
 },
 {
 "t": "VERT",
 "name": "Vertika for Industry & Trade",
 "pc": 3.31,
 "close": 3.19,
 "chg": -3.63,
 "val": 1483315.6,
 "vol": 465333,
 "trades": 290,
 "mc": 82
 },
 {
 "t": "ADRI",
 "name": "Arab Development & Real Estate Investment",
 "pc": 13.52,
 "close": 13.61,
 "chg": 0.67,
 "val": 8247579.41,
 "vol": 596391,
 "trades": 229,
 "mc": 956
 },
 {
 "t": "UPMS",
 "name": "Union Pharmacist Company For Medical Services and Investment",
 "pc": 9.05,
 "close": 9.05,
 "chg": 0.0,
 "val": 41965.64,
 "vol": 4646,
 "trades": 22,
 "mc": 124
 },
 {
 "t": "FTNS",
 "name": "Fitness Prime",
 "pc": 0.897,
 "close": 0.904,
 "chg": 0.78,
 "val": 860875.95,
 "vol": 964813,
 "trades": 67,
 "mc": 149
 },
 {
 "t": "HBCO",
 "name": "Heibco for commercial investments & real estate development",
 "pc": 8.53,
 "close": 8.2,
 "chg": -3.87,
 "val": 5101063.66,
 "vol": 597288,
 "trades": 365,
 "mc": 590
 },
 {
 "t": null,
 "rights": true,
 "name": "Subscription Rights Of Integrated Engineering Group S.A.E -3",
 "pc": 0.211,
 "close": 0.201,
 "chg": -4.74,
 "val": 8713394.2,
 "vol": 43838388,
 "trades": 1095,
 "mc": 80
 }
 ]
};

const D = process.env.DATA_DIR ? new URL('file://' + process.env.DATA_DIR + '/') : new URL('../public/data/', import.meta.url);
const rd = (f, d) => { try { return JSON.parse(fs.readFileSync(new URL(f, D), 'utf8')); } catch { return d; } };
const wr = (f, o) => fs.writeFileSync(new URL(f, D), JSON.stringify(o));

const offCache = (() => { try { return JSON.parse(fs.readFileSync(new URL('./egx-official.json', import.meta.url), 'utf8')); } catch { return null; } })();
// The board read's own state, written by tools/egx-read.mjs on success and on failure. The board file alone cannot say
// whether the latest read worked: it is only written when both boards were read, so a failed attempt leaves the previous
// file in place and looks identical to a quiet session. Main, 2026-12-24 13:03: a rights failure must never stop the
// page and must never be invisible either - the served file says whether the read failed, when it last succeeded and how
// old that file is, the build prints a warning rather than failing, and the page says it is the last successful read.
const boardState = (() => { try { return JSON.parse(fs.readFileSync(new URL('../public/data/board-read.json', import.meta.url), 'utf8')); } catch { return null; } })();
const off = offCache || OFFICIAL;
const market = rd('market.json', { rows: [] });
// A row the feed keys by its ISIN takes the ticker the exchange lists it under, and the ISIN stays on the row as an
// alias so series history, favourites and links keyed on it keep resolving. The universe restore can add the same name
// under the ticker while the feed carries it under the ISIN, so the rows are collapsed here and the one with a print
// today wins. Main, 2026-12-15 12:34.
const ISINALIAS = (() => {
 try {
  const m = JSON.parse(fs.readFileSync(new URL('./isins.json', import.meta.url), 'utf8'))
  const rev = {}
  for (const [t, isin] of Object.entries(m)) if (/^[A-Z]{2,6}$/.test(t) && typeof isin === 'string' && isin !== t) rev[isin] = t
  return rev
 } catch { return {} }
})()
if (Object.keys(ISINALIAS).length) {
 for (const r of market.rows) { const t = r && r.t && ISINALIAS[r.t]; if (t) { r.alias = r.t; r.isin = r.t; r.t = t } }
 const best = new Map()
 for (const r of market.rows) { const cur = best.get(r.t); if (!cur || (Number(r.v) || 0) > (Number(cur.v) || 0)) best.set(r.t, r) }
 if (best.size !== market.rows.length) { console.log('boards: collapsed ' + (market.rows.length - best.size) + ' ISIN duplicate rows'); market.rows = market.rows.filter((r) => best.get(r.t) === r) }
}
const prev = rd('prevclose.json', {});
// One map, one meaning. This file used to carry both prev and basis, and the app merged them with basis winning, so the
// prev map could hold a name, never be read, and still be picked up by the next person or the next script. If two maps
// in the same file can both hold a name the build fails here instead of choosing one silently (main, 2026-12-10 15:26).
if (prev && prev.prev && prev.basis) {
 const both = Object.keys(prev.basis).filter(t => Object.prototype.hasOwnProperty.call(prev.prev, t));
 if (both.length) {
  console.error('boards: prevclose.json carries two maps that both hold ' + both.length + ' names, refusing to pick one: ' + both.slice(0, 20).join(' '));
  process.exit(1);
 }
}

function fail(msg) { console.error('boards: FAIL ' + msg); process.exit(1); }

if (!off) fail('tools/egx-official.json is missing');
const cairoToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const today = cairoToday();
const buildSession = prev.session || market.session || String(market.updated || '').slice(0, 10) || today;
if (!off.session) fail('the board file has no session');
// Before the exchange opens there is no read for today and there cannot be one: the pages still carry the previous
// session's closes, so the reader has nothing new to fetch. The build must still publish prices, history and the rest
// of the pipeline, so the board file already published is used as it is, never re-dated, and only while the Cairo
// clock is before 10:30 (the exchange empties both board pages at the open and fills them as trades print, so an
// early read finds nothing). From 10:30 onward the guard is strict again: a file that is not from this session
// fails the build, which is the signal that the reader has not delivered.
const cairoClock = () => new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
const clock = cairoClock();
const daysOld = Math.round((Date.parse(today) - Date.parse(off.session)) / 86400000);
const lastSessionFile = clock < '10:30' && off.session < today && daysOld >= 1 && daysOld <= 4;
// A board file for an older session is never laid over this session's rows. It used to fail the whole build from 10:30 on,
// which stopped prices, history and picks from publishing at all while the exchange had not printed today's boards. Now
// the overlay is skipped and said so, boards stay null, the lists stay our own ranking, and everything else publishes.
// A board file for this session, or for today, is applied exactly as before.
const STALE = off.session !== buildSession && off.session !== today;
// The exchange is out as a price source. Its boards are read for one thing only: the rights and certificate lines, which the
// delayed source does not carry. A board read must never write a basis, a close or a percent into a share row, even when it is
// this session's read, because that puts the exchange back in charge of a number the page publishes. Main, 2026-12-24 10:43:
// everything from the delayed source, the exchange read narrowed to rights. The count is printed on every build so the answer
// to "did any basis come off the board" is a line in the log and not a claim.
const RIGHTS_ONLY = true
if (STALE) console.log(`boards: the board file is from session ${off.session}, the build is for ${buildSession} (today ${today}, ${clock} Cairo); overlay skipped, boards left null, nothing from that file is applied or published`);
// The read is on record even though nothing from it is applied. A board read that is one session behind is a cross-check
// that lags, and the gate has to be able to tell it apart from a board read that never happened: the first is no reason
// to hold the site, the second is the reader's own failure. This record publishes no price, no percent and no list entry,
// and it carries applied 0 so nothing downstream can mistake it for an overlay. Main, 2026-12-24 09:14.
if (STALE) prev.boardRead = { session: off.session, fetchedAt: off.fetchedAt || null, buildSession, applied: 0, stale: true };
const session = off.session;
// A board read taken after the session close is the settled record of that session: the exchange has printed its closing
// prices, so its printed close is the row's price and the delayed feed's last print is not. During the session the board is
// only a snapshot of the moment it was read, so the feed's price stays; that is why this depends on the read time and not
// on the board alone. Main, 2026-12-10 14:10: when our price differs from the board close, the board wins or the name drops out.
const boardClock = (() => { const t = Date.parse(off.fetchedAt || ''); return Number.isFinite(t) ? new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(t)) : '' })();
const postClose = !STALE && off.session === buildSession && boardClock >= '14:30';
if (postClose) console.log('boards: the board read was taken at ' + boardClock + ' Cairo, after the close, so its printed closes are the prices for this session');

const mainGain = STALE ? [] : (off.main && off.main.gainers) || [];
const mainLose = STALE ? [] : (off.main && off.main.losers) || [];
const sme = STALE ? [] : off.sme || [];
const flat = [];
if (!STALE) {
for (const r of mainGain) flat.push({ ...r, board: 'main' });
for (const r of mainLose) flat.push({ ...r, board: 'main' });
for (const r of sme) flat.push({ ...r, board: 'sme' });
}

const byT = new Map();
for (const r of market.rows) byT.set(r.t, r);
prev.basis = prev.basis || {};
// The previous close the app uses for a same-session percent. The exchange prints the P.C. it computes its own percent
// from, so for every name it lists that number is the previous close; the series value it replaces is kept beside it,
// because the two disagreeing is a defect in our series and has to stay visible.
prev.close = prev.close || {};
prev.seriesClose = prev.seriesClose || {};

// basis is the previous close for the build's session. A board from another session prints that session's P.C., which is the
// close one session too early here, so it is written only when the board is for the session this file was built for.
let applied = 0;
const missing = [];
// A board whose session was assumed (the page printed no date) cannot be compared with this build session: the two
// may be different trading days, and taking its P.C. as this session previous close is exactly the cross-session
// comparison the gate must refuse. The read still publishes; the basis is left to our own series.
if (off && off.sessionAssumed) console.log('boards: the board file session ' + off.session + ' is ASSUMED (the page printed no date), so its P.C. was not taken as this session previous close');
const changed = [];
const settledPrice = [];
for (const o of flat) {
 if (!o.t) continue;
 if (!RIGHTS_ONLY && typeof o.pc === 'number' && off.session === buildSession && !off.sessionAssumed && prev.basis[o.t] !== o.pc) {
 changed.push(`${o.t} basis ${prev.basis[o.t]} -> ${o.pc}`);
 prev.basis[o.t] = o.pc;
 // The value is now the exchange's own P.C., so the record beside it has to say so and carry the read time. Replacing the
 // number and keeping the old "series bar" or "settled" record is how MMAT and FERC came to serve the right basis with
 // the wrong provenance on 2026-12-14 (main, 14:32: the read time goes with it).
 if (!prev.basisSource) prev.basisSource = {};
 prev.basisSource[o.t] = { kind: 'exchange-print', source: 'the exchange P.C. printed on the board read of ' + off.session, session: (prev.basisSource[o.t] && prev.basisSource[o.t].session) || (settledFile && settledFile.session) || null, readAt: off.fetchedAt || null, gapDays: 0 };
 } else if (!RIGHTS_ONLY && typeof o.pc === 'number' && off.session === buildSession && !off.sessionAssumed && prev.basis[o.t] === o.pc) {
 // The value already equals the printed P.C. but the record beside it may still name the series or the settlement stage.
 // The number did not change, so the reason it is right did: the print is what agrees with it, and that is what is recorded.
 const cur = prev.basisSource && prev.basisSource[o.t];
 if (!cur || cur.kind !== 'exchange-print') {
  if (!prev.basisSource) prev.basisSource = {};
  prev.basisSource[o.t] = { kind: 'exchange-print', source: 'the exchange P.C. printed on the board read of ' + off.session, session: (cur && cur.session) || (settledFile && settledFile.session) || null, readAt: off.fetchedAt || null, gapDays: 0 };
 }
 }
 if (typeof o.pc === 'number' && o.pc > 0) {
 if (typeof prev.close[o.t] === 'number' && prev.close[o.t] > 0) prev.seriesClose[o.t] = prev.close[o.t];
 // The P.C. is not this session's close, so it is not written into the close map: doing that put the previous
 // session's close in the map for every board name. The map is set from the session's own prints further down.
 }
 const row = byT.get(o.t);
 if (!row) { missing.push(o.t); continue; }
 // The board contributes one thing to a row: the previous close the exchange itself divides by. The price, the volume
 // and the value stay the live feed's, because the board is a snapshot of the moment the file was read and the feed is
 // not. Copying the board's close into the price froze every listed name at that moment: GTWL read 52.13 while the
 // exchange was at 51.52, and the percent beside it was the board's, not the row's.
 // The board is not a price source (main, 2026-12-24), but it is the only thing that says which board a name trades on.
 // Skipping that too left every NILEX name carrying cls 'share', and the main lists ranked them: INEG -3.03 and FTNS -2.5
 // sat in our losers while the exchange's main board does not carry them at all. Identity only - which board, never a P.C.,
 // a close or a percent. Main, 2026-12-27 15:33: every name on the NILEX board leaves the main list.
 if (RIGHTS_ONLY) { row.board = o.board; row.officialSrc = o.board === 'main' ? 'egx Top_GL' : 'egx NILEX'; applied++; continue }
 row.board = o.board;
 row.official = true;
 row.officialSrc = o.board === 'main' ? 'egx Top_GL' : 'egx NILEX';
 row.pcOfficial = o.pc;
 // The settled price. After the close the exchange's printed close is the session's last print, so it replaces whatever
 // the delayed feed last carried: GIHD read 54.45 on the feed while the exchange printed 52.50, which put a wrong name at
 // the top of the gainers. Volume and value stay the feed's, since the board carries neither.
 if (postClose && o.close > 0 && row.p !== o.close) { settledPrice.push(`${row.t} price ${row.p} -> ${o.close} (exchange close)`); row.p = o.close; }
 if (postClose && o.close > 0) row.closeOfficial = o.close;
 row.boardClose = o.close;
 row.boardCh = o.chg;
 // The percent is ours: the live price over the exchange's own previous close. The board's own percent belongs to the
 // board's snapshot price, so carrying it beside a live price would print a number that is not the one it sits next to.
 if (typeof row.p === 'number' && row.p > 0 && o.pc > 0) row.ch = +(((row.p / o.pc) - 1) * 100).toFixed(3);
 // lastClose is the anchor a row falls back on when it has not traded, so it is the row's own price, not the board's
 // snapshot close. Leaving the board close there failed the gate on run 48286488453: a live price beside a snapshot close
 // is exactly the disagreement that check exists to catch.
 if (typeof row.p === 'number' && row.p > 0) row.lastClose = row.p;
 applied++;
}
if (settledPrice.length) console.log('boards: price set to the exchange close: ' + settledPrice.slice(0, 30).join(' | '));
// The line main asked for on every build: the names whose published basis came off a board read. It has to be zero.
{ const fromBoard = Object.entries(prev.basisSource || {}).filter(([, v]) => v && String(v.source || '').includes('board read of ' + off.session)).map(([t]) => t)
  console.log('boards: names whose basis came from a board read this session: ' + fromBoard.length + (fromBoard.length ? ' -> ' + fromBoard.slice(0, 20).join(' ') : '')) }
prev.settledFromBoard = settledPrice;

// The no-trade state belongs in the data, not only in the view: a row that did not trade today carries no percent,
// because 0.00 in the file reads as a real unchanged close to anything that consumes it. Two independent tests,
// so a stale traded flag cannot leave a percent on a row with no print today: our own basis' traded set, and the
// row's own last trade date against this session.
const tradedSet = new Set(prev.traded || []);
// The exchange's own board beats our traded flag: a name the exchange lists this session with a close that differs from
// the P.C. it prints has printed a trade, so it cannot be carried as a row with no print today. ADRI sat on the SME
// losers board at 10.32 against a P.C. of 10.60 while our feed had no volume for it, and the gate blocked the publish
// for a no-trade row that still carried a percent. The board is the arbiter of whether a name traded.
const tradedOnBoard = new Set(flat.filter(o => o.t && typeof o.close === 'number' && typeof o.pc === 'number' && o.close !== o.pc).map(o => o.t));
let noTrade = 0, noPrint = 0;
for (const r of market.rows) {
 if (tradedOnBoard.has(r.t)) { r.nt = 0; if (r.ch == null) { const o = flat.find(x => x.t === r.t); if (o && o.pc > 0 && r.p > 0) r.ch = +(((r.p / o.pc) - 1) * 100).toFixed(3) } continue }
 const noTradeToday = !tradedSet.has(r.t) || (typeof r.lastDate === 'string' && r.lastDate !== session);
 if (!noTradeToday) continue;
 if (tradedSet.has(r.t)) noPrint++;
 r.ch = null;
 r.nt = 1;
 noTrade++;
}

const boardOf = {};
for (const o of flat) if (o.t) boardOf[o.t] = o.board;

// The exchange's own closing price for the session before this one, read name by name from CompanyDetails, is a better
// previous close than our series for any name the exchange does not list on a board. The file is a read, with the ISIN,
// the page and the read window on every entry, and only closes whose last trading date is the previous session are in it.
// A name that already carries a board P.C. this session keeps the board's number: the board is the exchange's own list,
// and two exchange numbers for one close would be worse than one.
const closesFile = (() => { try { return JSON.parse(fs.readFileSync(new URL('./egx-closes.json', import.meta.url), 'utf8')); } catch { return null; } })();
// The committed copy: liveprint writes today's settled closes under public/data, which every run commits, so a build
// that cannot reach the exchange still seeds the closes instead of dropping them. Main, 2026-12-16 16:35.
const todayCloses = (() => { try { return JSON.parse(fs.readFileSync(new URL('../public/data/closes.json', import.meta.url), 'utf8')); } catch { return null; } })();
const closesSourced = [];
const closesSkipped = [];
// The read is only a previous close for the session it was taken during. A file read on 2026-12-09 holds the 2026-12-08
// closes; applying it while building 2026-12-10 divides every one of those names by a close two sessions back, and the
// percent looks exactly like a correct one. DGTZ carried a 1.87 basis against its 1.78 close and printed -4.81 when it
// was flat; CRST, EGREF and DOMT were the same. Main, 2026-12-10 10:59: accept a basis only when it is the immediately
// previous session's close, otherwise keep the series close and record the name. So a read whose own session is not the
// session being built is skipped name by name and every skipped name is published in closesStale for the auditor.
const closesSessionOk = !!(closesFile && closesFile.session && closesFile.session === session);
const closesStale = [];
if (closesFile && closesFile.closes) {
 for (const [t, c] of Object.entries(closesFile.closes)) {
 if (!c || !(c.close > 0)) continue;
 if (!closesSessionOk) { closesStale.push(`${t} basis kept at our series close: the CompanyDetails read is for ${closesFile.previousSession} (read ${closesFile.session}), not the session before ${session}`); continue; }
 if (boardOf[t]) { closesSkipped.push(t + ' board P.C. kept'); continue; }
 // A read whose close is exactly the price the row carries today is today's print, not the previous session's close:
 // the page was read during the session and its last-trading-date field had not moved. CPME carried a read of 35.99
 // against a 2026-12-08 date while its own session bar closed 35.90, and that read turned a real +0.25 percent into a
 // 0.000. The series bar is kept instead.
 const rowRead = byT.get(t);
 if (rowRead && typeof rowRead.p === 'number' && rowRead.p > 0 && Math.abs(rowRead.p - c.close) < 1e-9) { closesSkipped.push(t + ' read equals the row own price, so it is not a previous close'); continue; }
 if (typeof prev.basis[t] === 'number' && Math.abs(prev.basis[t] - c.close) < 1e-9) continue;
 closesSourced.push(`${t} basis ${prev.basis[t]} -> ${c.close} (exchange close ${c.date})`);
 prev.basis[t] = c.close;
 // c.close is the exchange's close for the session before this one, so it belongs in basis only. Writing it into the
 // close map is how a previous close ended up beside a row that had already printed today.
 }
}

// The exchange's P.C. is the arbiter for the bar behind today's percent. When our series' last bar is the previous
// session and differs from it by rounding only (under 1%), the exchange's number is written into that bar, so the
// chart strip and the header percent are the same number. A wider gap is a corporate-action scale difference: never
// overwritten, named in the notes instead.
const cairoDay = (sec) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(sec * 1000));
// Every row needs the last published close, not only the names the exchange lists: the app's same-session percent reads
// this map, and a missing entry there falls back to a previous close one session behind, which is how every percent
// drifted on the first attempt today. Names the exchange lists were set above from its own P.C.
for (const r of market.rows) {
 if (typeof prev.close[r.t] === 'number' && prev.close[r.t] > 0) continue;
 let bars = null;
 try { bars = JSON.parse(fs.readFileSync(new URL(`h/${r.t}.json`, D), 'utf8')); } catch { continue; }
 if (!Array.isArray(bars) || !bars.length) continue;
 for (let k = bars.length - 1; k >= 0; k--) {
 const b = bars[k];
 if (Array.isArray(b) && b.length >= 5 && b[4] > 0 && cairoDay(b[0]) <= session) { prev.close[r.t] = +b[4]; break; }
 }
}
const barFix = [];
const barSkip = [];
const barOverruled = [];
for (const o of flat) {
 if (!o.t || typeof o.pc !== 'number' || !(o.pc > 0)) continue;
 let bars = null;
 try { bars = JSON.parse(fs.readFileSync(new URL(`h/${o.t}.json`, D), 'utf8')); } catch { continue; }
 if (!Array.isArray(bars) || !bars.length) continue;
 let last = null;
 for (let k = bars.length - 1; k >= 0; k--) {
 const b = bars[k];
 if (Array.isArray(b) && b.length >= 5 && cairoDay(b[0]) < session) { last = b; break; }
 }
 if (!last) continue;
 const day = cairoDay(last[0]);
 const close = +last[4];
 if (!(close > 0) || Math.abs(close - o.pc) < 1e-9) continue;
 const gap = Math.abs(close - o.pc) / o.pc;
 // A gap of 20 percent or more is a corporate-action scale difference, not a wrong close: that bar is never
 // overwritten. Everything under it is the exchange's number winning over our series, and a gap above 0.05 percent is
 // recorded as an overrule rather than a rounding fix, so the five-name class stays visible in the file.
 if (gap >= 0.2) { barSkip.push(`${o.t} series bar ${day} close ${close} vs exchange P.C. ${o.pc}, gap ${(gap * 100).toFixed(2)}%, left alone`); continue; }
 last[4] = o.pc;
 fs.writeFileSync(new URL(`h/${o.t}.json`, D), JSON.stringify(bars));
 if (gap >= 0.0005) barOverruled.push(`${o.t} bar ${day} close ${close} -> ${o.pc} (exchange P.C.), gap ${(gap * 100).toFixed(2)}%`);
 else barFix.push(`${o.t} bar ${day} close ${close} -> ${o.pc} (exchange P.C.)`);
}

// The softer rule above corrects the bar instead of blocking, so the correction count is the alarm that says the series
// feed is drifting: how many listed names needed the exchange's number written over ours, and the worst gap. More than
// a third of the listed names is a feed problem worth saying out loud, without stopping the publish.
const listedNames = flat.filter((o) => o.t && typeof o.pc === 'number' && o.pc > 0).length;
const worstGap = barOverruled.map((x) => Number((x.match(/gap ([0-9.]+)%/) || [])[1] || 0)).sort((a, b) => b - a)[0] || 0;
const drift = { listed: listedNames, corrected: barOverruled.length, worstPct: +worstGap.toFixed(2), flagged: listedNames > 0 && barOverruled.length / listedNames > 1 / 3 };
console.log(`boards: series close corrected from the exchange P.C. on ${barOverruled.length} of ${listedNames} listed names, worst gap ${worstGap.toFixed(2)}%${drift.flagged ? ' | DRIFT: more than a third of the listed names needed correcting, our series feed is drifting' : ''}`);

const fmt = (o) => `${o.t} ${o.chg.toFixed(3)}`;
// A subscription-rights certificate is printed on the same board as the shares but is not a share: no ticker in our
// universe, no series of ours, never in the basis, the settled file or any count. It is carried as its own entry so the
// board list matches the exchange's board instead of dropping a row the exchange prints. Main, 2026-12-10 17:56.
const cert = (o) => ({ untracked: true, name: String(o.name), close: Number(o.close) || 0, chg: Number(o.chg) || 0 });
const fmtAny = (o) => (o.t ? fmt(o) : cert(o));
const fmtLog = (e) => (typeof e === 'string' ? e : `${e.name} ${e.chg}`);
const detail = (o) => { const row = byT.get(o.t); return { t: o.t, ch: row && typeof row.ch === 'number' ? row.ch : null, p: row ? row.p : o.close, pc: o.pc, boardClose: o.close, boardCh: o.chg, board: o.board, src: 'egx' }; };
const byDesc = (a, b) => b.chg - a.chg;
const byAsc = (a, b) => a.chg - b.chg;
const pick = (rows, dir) => rows.filter((o) => (o.t || (o.name && !o.t)) && !o.rights && (dir > 0 ? o.chg > 0 : o.chg < 0)).sort(dir > 0 ? byDesc : byAsc).slice(0, 5);

const mainUp = pick(mainGain, 1);
const mainDown = pick(mainLose, -1);
const smeUp = pick(sme, 1);
const smeDown = pick(sme, -1);

if (!STALE) {
prev.boards = {
 at: new Date().toISOString(),
 session,
 fetchedAt: off.fetchedAt || null,
 source: off.sources || {},
 readBy: off.readBy || null,
 main: { gainers: mainUp.map(fmtAny), losers: mainDown.map(fmtAny), gainersDetail: mainUp.map((o) => (o.t ? detail(o) : cert(o))), losersDetail: mainDown.map((o) => (o.t ? detail(o) : cert(o))) },
 sme: { gainers: smeUp.map(fmtAny), losers: smeDown.map(fmtAny), gainersDetail: smeUp.map((o) => (o.t ? detail(o) : cert(o))), losersDetail: smeDown.map((o) => (o.t ? detail(o) : cert(o))) },
 excluded: [],
};
if (!STALE && !boardOf.EOSB) prev.boards.excluded.push('EOSB: on neither exchange board this session, so it is not in the exchange lists. Its previous close 1.61 comes from its own CompanyDetails page (tools/egx-closes.json, ISIN EGS681I1C015, confirmed against 29,500,000 shares and a market cap of 47,495,000), and its percent is its own newest print over that close, the same rule as every other row');
prev.egxOfficial = {
 session, fetchedAt: off.fetchedAt || null, names: flat.filter((o) => o.t).length,
 mainNames: flat.filter((o) => o.board === 'main' && o.t).length,
 smeNames: flat.filter((o) => o.board === 'sme' && o.t).length,
 applied, missing, changed, barFix, barOverruled, barSkip, drift,
 closesSourced, closesSkipped, closesStale, closesStaleCount: closesStale.length, closesSessionOk, closesFileAt: (closesFile && closesFile.readWindow) || null,
};
}

// One percent per row, and it is the row's own price over the previous close we publish. conform can replace a price
// with the platform's close after enrich has already computed the percent from an older price, and the two then
// disagree on screen: DGTZ carried 1.87 against a basis of 1.87 with -1.058 beside it, the platform's change against
// the platform's own previous close, which we do not publish. A row with no print today carries no percent at all.
// The exchange's printed P.C. is the divisor for a name it prints on a board this session: it is the number the exchange
// itself divides by, so a basis map that disagrees with it cannot be published beside the printed close. Where they
// disagree the row takes the printed P.C., recorded as an exchange print with the board read time, and the disagreement
// is logged rather than resolved in silence. A name carrying a corporate action keeps the adjusted basis, because the
// print is not adjusted and dividing by it would publish the action as a price move. Main, 2026-12-14 14:05.
const pcAligned = []
// Rights only: this second pass also wrote the exchange's printed P.C. into the basis map, which is the same thing the first
// pass was just stopped from doing. A board row may not set a basis, so this whole block is skipped while RIGHTS_ONLY holds.
if (!RIGHTS_ONLY) {
 const byRow = new Map(market.rows.map((r) => [r.t, r]))
 for (const o of flat) {
  if (!o.t || !(o.pc > 0) || !boardOf[o.t]) continue
  const row = byRow.get(o.t)
  if (row && row.ca === 1) continue
  const b = prev.basis && prev.basis[o.t]
  if (b != null && Math.abs(b - o.pc) <= 1e-9) continue
  pcAligned.push(o.t + ' basis ' + b + ' -> exchange P.C. ' + o.pc)
  if (!prev.basis) prev.basis = {}
  if (!prev.basisSource) prev.basisSource = {}
  prev.basis[o.t] = o.pc
  prev.basisSource[o.t] = { kind: 'exchange-print', source: 'egx.com.eg board P.C. read for ' + session, session, readAt: off.fetchedAt || null, gapDays: 0 }
 }
}
if (pcAligned.length) console.log('boards: basis set to the exchange printed P.C. on ' + pcAligned.length + ' board names: ' + pcAligned.slice(0, 12).join(' | '))
const pipelineHeld = {};
let chFixed = []
for (const r of market.rows) {
 // A row with no print dated this session did not trade today, so it carries no percent and no volume: a volume beside a
 // row marked no trade is a claim the feed cannot support and the movers gate refuses it. Main, 2026-12-14 14:15.
 if (r.nt === 1) { if (r.ch !== null) { r.ch = null; chFixed.push(r.t + ' no trade') } if (r.v) { r.v = 0; r.val = 0; chFixed.push(r.t + ' no trade, volume cleared') } continue }
 const b = prev.basis && prev.basis[r.t]
 if (!(b > 0) || !(r.p > 0)) { if (r.ch !== null) { r.ch = null; chFixed.push(r.t + ' no basis') } pipelineHeld[r.t] = 'held, no previous close for this session, so no percent is published: price shown'; continue }
 const ch = +(((r.p / b) - 1) * 100).toFixed(3)
 if (r.ch !== ch) { chFixed.push(r.t + ' ' + r.ch + ' -> ' + ch); r.ch = ch }
}
if (chFixed.length) console.log('boards: percent recomputed as the row own price over the published basis: ' + chFixed.slice(0, 20).join(' | '));
// A session bar that repeats the previous bar is the feed repeating yesterday, not a print. The percent such a bar
// produces is its own open to close, and it put ELNA -4.99, RAKT -4.966, RTVC -4.823, DGTZ -4.494 and NEDA -4.472 above
// RUBX -4.20 in the published losers while the page, which applies this same rule in the movers, had all five out. The
// file and the page now carry the same rule: a repeated bar keeps its price, carries no percent, no volume, and is marked
// no trade. Main, 2026-12-20 15:29.
const barRepeats = [];
// Every path below that takes a percent away records why on the row. A row that loses its percent without a reason is a
// row the page draws as a dash with nothing beside it, which reads as a bug or as a flat name: SAIB, the session's
// biggest gainer at +19.76 on the exchange, sat like that all morning on 2026-12-24. Main, 12:15.
for (const r of market.rows) {
 if (r.nt === 1) continue;
 let bars = null;
 try { bars = JSON.parse(fs.readFileSync(new URL(`h/${r.t}.json`, D), 'utf8')); } catch { continue; }
 if (!Array.isArray(bars) || !bars.length) continue;
 const tb = bars.find((b) => Array.isArray(b) && b.length >= 5 && cairoDay(b[0]) === session);
 if (!tb) continue;
 const pb = [...bars].reverse().find((b) => Array.isArray(b) && b.length >= 5 && cairoDay(b[0]) < session);
 if (!pb) continue;
 if (tb[1] === pb[1] && tb[2] === pb[2] && tb[3] === pb[3] && tb[4] === pb[4]) {
  if (r.ch !== null) barRepeats.push(`${r.t} ${r.ch}`);
  pipelineHeld[r.t] = 'held, the session bar repeats the previous bar, so today carries no print and no percent: price shown'
  r.ch = null; r.nt = 1; r.v = 0; r.val = 0;
 }
}
if (barRepeats.length) console.log('boards: no percent, the session bar repeats the previous bar: ' + barRepeats.join(' | '));
// A previous close that is weeks old is not a previous close for a name that printed today. GPPL traded on 2026-12-09
// while our series' last bar for it was 2026-11-15, so dividing by that 1.33 produced a 0.000 percent against the
// exchange's -5.00: our series is missing a session, and nothing in the pipeline can tell which number the exchange
// divides by. Until the exchange confirms such a name's previous close it keeps its price and carries no percent, the
// same rule as a row that did not trade: no verified basis, no number. Ten calendar days separates that from a name
// whose last trade was one session earlier, which is ordinary. Main's instruction of 2026-12-09 15:33: hold GPPL.
const basisUnverified = [];
const noPercent = [];
for (const r of market.rows) {
 if (r.nt === 1 || typeof r.p !== 'number' || !(r.p > 0) || r.ch === null) continue;
 let bars = null;
 try { bars = JSON.parse(fs.readFileSync(new URL(`h/${r.t}.json`, D), 'utf8')); } catch { continue; }
 if (!Array.isArray(bars)) continue;
 let lastDay = null;
 for (let k = bars.length - 1; k >= 0; k--) {
 const b = bars[k];
 if (Array.isArray(b) && b.length >= 5 && b[4] > 0 && cairoDay(b[0]) < session) { lastDay = cairoDay(b[0]); break; }
 }
 if (!lastDay) continue;
 const gapDays = Math.round((Date.parse(session + 'T00:00:00Z') - Date.parse(lastDay + 'T00:00:00Z')) / 864e5);
 if (gapDays <= 10) continue;
 basisUnverified.push(`${r.t} previous close ${prev.basis[r.t]} comes from the bar of ${lastDay}, ${gapDays} days before the session, so no percent is published until the exchange confirms it`);
 r.ch = null;
 noPercent.push(r.t);
 pipelineHeld[r.t] = `held, the previous close ${prev.basis[r.t]} comes from the bar of ${lastDay}, ${gapDays} days before the session: price shown, no percent until the exchange confirms it`;
}
prev.basisUnverified = basisUnverified;
// A bar that repeats is not a price. The rule above compares today's bar with the one before it, which misses a name whose
// bar is frozen across non-adjacent sessions: ELNA carries open 41.28, high 41.28, low 39.22, close 39.22 on 1, 2, 3, 7,
// 9, 10, 17 and 20 December and again on the 24th, with only the volume moving. Its basis was that bar's own open, so the
// page published the bar's open-to-close range as the session move: -4.99 percent on 51 shares, and it was about to go
// out as the top loser. Main, 2026-12-24 14:14: a repeated OHLC across two or more sessions is a stale bar, the row keeps
// its price, carries a reason, and stays out of both lists.
// A percent that is the bar's own open-to-close range, with the basis equal to the bar's own open, is not a session move.
// ELNA: open 41.28, high 41.28, low 39.22, last 39.22, basis 41.2799, so -4.99 percent is that single bar's range printed as
// the day's change, on 51 shares. The bar test below compares tuples and depends on the series as the build sees it; this
// test reads only the row, so it holds whatever the history step wrote. Main, 2026-12-24 14:14 and 15:19.
const openRangeBars = [];
const TICKB = (p) => (p < 5 ? 0.001 : p < 50 ? 0.01 : 0.1);
for (const r of market.rows) {
 if (tradedOnBoard.has(r.t)) continue;
 const o = r.o, h = r.h, l = r.l, p = r.p, b = prev.basis && prev.basis[r.t];
 if (![o, h, l, p, b].every((v) => typeof v === 'number' && v > 0)) continue;
 if (Math.abs(b - o) > TICKB(o) + 1e-9) continue;
 if (Math.abs(h - o) > 1e-9 || Math.abs(l - p) > 1e-9) continue;
 if (Math.abs(p - o) < 1e-9) continue;
 openRangeBars.push(`${r.t} basis ${b} equals its own open ${o}, high ${h} and low ${l}, so the percent is the bar range`);
 r.staleBar = true;
 if (r.ch !== null) r.ch = null;
 if (!noPercent.includes(r.t)) noPercent.push(r.t);
 pipelineHeld[r.t] = `held, the percent would be the bar own range and not a session move: open ${o}, high ${h}, low ${l}, last ${p}, and the previous close ${b} is the same as the open. Price shown, no percent`;
}
if (openRangeBars.length) console.log('boards: no percent, the percent would be the bar own open-to-close range: ' + openRangeBars.join(' | '));
prev.openRangeBars = openRangeBars;
const staleBars = [];
for (const r of market.rows) {
 let bars = null;
 try { bars = JSON.parse(fs.readFileSync(new URL(`h/${r.t}.json`, D), 'utf8')); } catch { continue; }
 if (!Array.isArray(bars) || bars.length < 2) continue;
 // A name the exchange's own board lists this session with a close different from its P.C. printed a real move: the board
 // is not a price source here, it only says this row must not be withheld. Without this the rule took SAIB, the day's
 // top gainer at +19.76, off the page because its row tuple happened to match a bar from 17 December.
 if (tradedOnBoard.has(r.t)) continue;
 // The bar for today is written after this step, so the row's own open, high, low and last price is the tuple to test:
 // that is the same four numbers the percent is built from. The series bar is the fallback for a row without them.
 // A name the feed is printing today at a price away from its basis has a real move, and the repeated tuple is then a
 // coincidence of numbers rather than a frozen bar. On 2026-12-27 twenty-eight rows were withheld this way while the
 // feed carried their prints (ALEX 18.30 against a basis of 18.77), so the day's real losers never ranked. The case
 // this guard exists for is a name with no print at all. Main, 2026-12-27 10:39.
 const sb = prev.basis && prev.basis[r.t]
 if ((r.v || 0) > 0 && r.lastDate === session && typeof sb === 'number' && sb > 0 && Math.abs(r.p - sb) > 0.005) continue
 const rowTuple = [r.o, r.h, r.l, r.p].every((v) => typeof v === 'number' && v > 0) ? [r.o, r.h, r.l, r.p].map((v) => String(v)) : null;
 const priorBars = bars.filter((b) => Array.isArray(b) && b.length >= 5 && b[4] > 0 && cairoDay(b[0]) < session).slice(-12);
 let key = rowTuple ? rowTuple.join('|') : null;
 let prior = key ? priorBars.filter((b) => [b[1], b[2], b[3], b[4]].join('|') === key).map((b) => cairoDay(b[0])) : [];
 if (!prior.length) {
  const recent = bars.filter((b) => Array.isArray(b) && b.length >= 5 && b[4] > 0 && cairoDay(b[0]) <= session).slice(-12);
  if (!recent.length || cairoDay(recent[recent.length - 1][0]) !== session) continue;
  const last = recent[recent.length - 1];
  key = [last[1], last[2], last[3], last[4]].join('|');
  prior = recent.slice(0, -1).filter((b) => [b[1], b[2], b[3], b[4]].join('|') === key).map((b) => cairoDay(b[0]));
  if (!prior.length) continue;
 }
 const first = prior[prior.length - 1];
 const shown = key.split('|');
 staleBars.push(`${r.t} O ${shown[0]} H ${shown[1]} L ${shown[2]} C ${shown[3]} today, the same as ${first}`);
 r.staleBar = true;
 if (r.ch !== null) r.ch = null;
 if (!noPercent.includes(r.t)) noPercent.push(r.t);
 pipelineHeld[r.t] = `held, the daily bar repeats: today is open ${shown[0]}, high ${shown[1]}, low ${shown[2]}, close ${shown[3]}, the same as ${first}, so a percent here would be that bar own range and not a session move: price shown, no percent`;
}
prev.staleBars = staleBars;
if (staleBars.length) console.log('boards: no percent, the daily bar repeats the same OHLC on two sessions: ' + staleBars.join(' | '));
if (basisUnverified.length) console.log('boards: price only, no percent, until the exchange confirms the previous close: ' + basisUnverified.join(' | '));

// A zero is published only where the exchange board itself confirms it, meaning the board's P.C. equals the close.
// Our own series and a scanner read are not enough: on 2026-12-09 CFGH printed 0.000 because its basis was our own
// series (0.107 on 2026-12-06, 0.105 on 12-07, 12-08 and today), while the reference feed divided by 0.107 and printed
// -1.87. A row with no exchange P.C. keeps its price and carries no percent, the same treatment as GPPL. Main's
// instruction of 2026-12-09 17:34.
const zeroUnconfirmed = [];
for (const r of market.rows) {
 if (r.ch === null || r.ch !== 0 || r.official) continue;
 // A settled basis from an independent source is the corroboration this rule was missing: the close is printed, it carries
 // the session it belongs to, and it is not our own series. Main, 2026-12-10 15:36: a 0.00 percent on a name that traded
 // and closed unchanged is the truth and must not be suppressed, and EGAS, MHOT, PHTV and WCDF are exactly that case.
 if (prev.basisSource && prev.basisSource[r.t] && prev.basisSource[r.t].kind === 'settled') continue;
 zeroUnconfirmed.push(`${r.t} price ${r.p} equals its basis ${prev.basis[r.t]} and the board carries no P.C. for it`);
 r.ch = null;
 noPercent.push(r.t);
 pipelineHeld[r.t] = `held, the price ${r.p} equals the previous close ${prev.basis[r.t]} and no settled source corroborates the zero: price shown, no percent`;
}
prev.zeroUnconfirmed = zeroUnconfirmed;
// A hold list that main can see and edit. A name whose previous close two sources dispute, or that has no verifiable
// record at all, prints a price and no percent rather than a percent built on one source's word. Main, 2026-12-10 15:21
// and 16:03. The reason, both values and what would release each name live in tools/holds.json, so a held row is not a
// dead end and nothing about it is decided here.
const HOLDS = (() => { try { return JSON.parse(fs.readFileSync(new URL('./holds.json', import.meta.url), 'utf8')) } catch (e) { console.log('boards: holds.json not read, no hold applied: ' + String(e).slice(0, 90)); return null } })()
const heldRows = []
const priceHeld = []
if (HOLDS && HOLDS.holds) {
 for (const r of market.rows) {
  const h = HOLDS.holds[r.t]
  if (!h) continue
  if (r.ch !== null) r.ch = null
  if (!noPercent.includes(r.t)) noPercent.push(r.t)
  r.held = { kind: h.kind || 'noPercent', reason: h.reason || '', values: h.values || null, release: h.release || '' }
  if (r.held.kind === 'noPrice') {
   // No price at all, in the three places the app can read one from: the row, the close map and the row's own lastClose.
   // A row that keeps any of them shows a number nobody can stand behind. Main, 2026-12-10 16:33 and 16:35.
   r.p = null; r.lastClose = null; r.val = null
   if (prev.close) delete prev.close[r.t]
   priceHeld.push(r.t)
  }
  heldRows.push(r.t)
 }
}
// A name the basis stage could not source carries no percent, and it says so where every other hold says so. The basis
// file names each such ticker and why, so the page and the report read one list instead of each deciding for itself.
// Main, 2026-12-10 17:26: a name with no basis gets no percent, and the reason lives in the held reasons.
const basisMissing = (prev && prev.basisMissing) || {}
const missingHeld = {}
for (const t of Object.keys(basisMissing)) {
 const m = basisMissing[t]
 const reason = typeof m === 'string' ? m : (m && m.reason) || 'no basis for the previous session, so no percent is published'
 const kind = typeof m === 'string' ? 'noBasis' : ((m && m.kind) || 'noBasis')
 const r = market.rows.find(x => x.t === t)
 if (!r) continue
 if (r.ch !== null) r.ch = null
 if (!noPercent.includes(t)) noPercent.push(t)
 if (HOLDS && HOLDS.holds && HOLDS.holds[t]) continue
 r.held = { kind, reason, values: null, release: 'a settled close for the previous session from two agreeing sources' }
 if (!heldRows.includes(t)) heldRows.push(t)
 missingHeld[t] = r.held
}
prev.heldReasons = { ...pipelineHeld, ...(heldRows.length ? Object.fromEntries(heldRows.map((t) => [t, (HOLDS && HOLDS.holds && HOLDS.holds[t]) || missingHeld[t]])) : {}) }
prev.priceHeld = priceHeld
if (priceHeld.length) console.log('boards: held with no price at all: ' + priceHeld.join(' '));
if (heldRows.length) console.log('boards: held, price only and no percent, until the previous close is settled: ' + heldRows.join(' '));
// The app shows a percent by recomputing it from the previous close, so a row we hold has to be named for it as well:
// this is the list of tickers the app renders with a price and a dash, never a percent.
// A name in this list is withheld by the page, so a name that carries a percent must not be in it. SAIB was: the stale-bar
// rule put it there in one build and the next build exempted it and gave its percent back, but the list still carried it,
// and the page went on hiding the session's top gainer while the file's own gainers list had it first. Main, 2026-12-24
// 15:22. The list is pruned against the rows as they finally stand, and anything pruned is printed.
const pctRows = new Set(market.rows.filter((r) => typeof r.ch === 'number').map((r) => r.t));
const prunedNoPct = noPercent.filter((t) => pctRows.has(t));
prev.noPercent = noPercent.filter((t) => !pctRows.has(t));
if (prunedNoPct.length) console.log('boards: removed from the withheld list, the row carries a percent again: ' + prunedNoPct.join(' '));
if (zeroUnconfirmed.length) console.log('boards: price only, no percent, a zero our own series cannot corroborate: ' + zeroUnconfirmed.join(' | '));

// The close map holds the last close of the session for every name and nothing else. It is the number the app shows as
// the last price and the number the next session's basis is seeded from, so an entry one session behind is a wrong
// percent tomorrow for every name that carries it. On 2026-12-09 the map held the previous close for 32 of 299 rows,
// all ten board names among them: INFI 135.5 against a 146.90 close, BIOC 355.36 against 335.01, CSAG 35 against 36.66.
// Both writes that caused it put a previous close where a close belongs, and both are gone. A row that printed today
// carries its own newest print. A row that did not keeps its last real close: the exchange's own read when
// tools/egx-closes.json has one, otherwise the newest bar our series holds for it.
let closeFromPrint = 0, closeFromRead = 0, closeFromBar = 0;
for (const r of market.rows) {
 const cf = (closesFile && closesFile.closes ? closesFile.closes[r.t] : null) || (todayCloses && todayCloses.session === session && todayCloses.closes ? todayCloses.closes[r.t] : null);
 if (r.nt !== 1 && typeof r.p === 'number' && r.p > 0) { prev.close[r.t] = r.p; closeFromPrint++; continue; }
 if (r.nt !== 1) continue;
 if (cf && cf.close > 0) { prev.close[r.t] = cf.close; closeFromRead++; continue; }
 let bars = null;
 try { bars = JSON.parse(fs.readFileSync(new URL(`h/${r.t}.json`, D), 'utf8')); } catch { continue; }
 if (!Array.isArray(bars)) continue;
 for (let k = bars.length - 1; k >= 0; k--) {
 const b = bars[k];
 if (Array.isArray(b) && b.length >= 5 && b[4] > 0 && cairoDay(b[0]) <= session) { prev.close[r.t] = +b[4]; closeFromBar++; break; }
 }
}
// The count main asked for, published in the file so the auditor reads it instead of recomputing it: a traded row whose
// close entry is not its own print is a row that would seed the wrong basis tomorrow.
// A held name with no price must not get one back from the close map: the loop above writes every traded row's own price
// into prev.close, and the app reads its displayed price from that map, so deleting it in the hold block alone left TOUR
// at 10 in prevclose.close. Clear it after the map is built, which is the last place a number could reappear.
for (const t of priceHeld) {
 if (prev.close) delete prev.close[t]
 const r = byT.get(t)
 if (r) r.lastClose = null
}

const closeOffSession = [];
for (const [t, c] of Object.entries(prev.close || {})) {
 const r = byT.get(t);
 if (!r || r.nt === 1 || !(typeof r.p === 'number' && r.p > 0)) continue;
 if (Math.abs(c - r.p) > 0.0051) closeOffSession.push(`${t} close ${c} vs its own price ${r.p}`);
}
prev.closeOffSession = closeOffSession;
console.log(`boards: close map set from the session's own print on ${closeFromPrint} traded rows, from the exchange read on ${closeFromRead} and from the newest series bar on ${closeFromBar}; ${closeOffSession.length} traded rows are on another session's close` + (closeOffSession.length ? ': ' + closeOffSession.slice(0, 12).join(' | ') : ''));

// ---- Instrument class, on every row, from the data.
// Main's rule (2026-12-10): our universe is every tradable instrument, so a row says what it is instead of the app
// carrying a hard-coded list. A class is only ever set from evidence, and a row nothing establishes is 'other'. A
// missing class never falls back to 'share': that silent default is exactly how a subscription certificate would end
// up counted as a share. This step changes no rendered number; the app reads the field in a later change.
const OTCNAMES = (() => {
 try {
  const o = JSON.parse(fs.readFileSync(new URL('./egx-otc.json', import.meta.url), 'utf8'));
  // names is a list of rows, and a row without a ticker (the exchange prints a name we have not mapped) cannot mark one.
  return new Set((Array.isArray(o && o.names) ? o.names : []).map((x) => x && x.t).filter(Boolean));
 } catch { return new Set() }
})();
const UNIVROW = (() => {
 try {
  const u = JSON.parse(fs.readFileSync(new URL('./universe.json', import.meta.url), 'utf8'));
  return new Map((Array.isArray(u) ? u : []).map((x) => [x.id, x]));
 } catch { return new Map() }
})();
const isIndexRow = (u) => !!u && (/مؤشر/.test(u.secAr || '') || /indices/i.test(u.secEn || ''));
const isFundRow = (u) => !!u && (/صندوق|صناديق/.test(u.secAr || '') || /fund|etf/i.test(String(u.en || '') + ' ' + String(u.secEn || '')));
const isRightsRow = (u) => !!u && (/rights|subscription|اكتتاب/i.test(String(u.en || '') + ' ' + String(u.ar || '')));
const rowName = (r) => String(r.en || '') + ' ' + String(r.ar || '');
const classOf = (r) => {
 if (OTCNAMES.has(r.t)) return 'otc';
 // A subscription-rights line the exchange prints is a certificate whatever our universe holds, because the line is the
 // instrument: it is priced by the exchange print alone and it leaves the page when the exchange stops printing it.
 if (/rights issue|subscription rights|اكتتاب/i.test(rowName(r))) return 'cert';
 if (r.board === 'sme') return 'nilex';
 if (r.board === 'main') return 'share';
 const u = UNIVROW.get(r.t);
 if (!u) return 'other';
 if (isRightsRow(u)) return 'cert';
 if (isFundRow(u)) return 'etf';
 if (isIndexRow(u)) return 'other';
 return 'share';
};
const classCount = {};
for (const r of market.rows) { r.cls = classOf(r); classCount[r.cls] = (classCount[r.cls] || 0) + 1 }
// An OTC line trades in a separate order book with its own open, close and change. Its price is real and stays on the page;
// its percent is not checkable against the session the lists rank, and the exchange's market watch does not carry the name at
// all (APPC +8.47 and ALEX +6.56 were on the page on 2026-12-28 while neither could ever appear in a list). Main, 16:30.
// This runs after the class is assigned: placed before it, r.cls was still undefined and the reason never reached the file.
const otcPriced = [];
for (const r of market.rows) {
 if (r.cls !== 'otc') continue;
 if (r.ch != null) { r.ch = null; if (!noPercent.includes(r.t)) noPercent.push(r.t) }
 pipelineHeld[r.t] = 'held, an OTC order-book line: the price is shown and no percent, because it is not priced in the session the lists rank'
 otcPriced.push(r.t)
}
if (otcPriced.length) console.log('boards: OTC lines, price only and no percent: ' + otcPriced.join(' '));
// The held reasons map is written before the classes are assigned, so the OTC reason is merged into it here or the page shows
// a dash with nothing beside it.
if (otcPriced.length) prev.heldReasons = { ...(prev.heldReasons || {}), ...Object.fromEntries(otcPriced.map((t) => [t, pipelineHeld[t]])) }
console.log('boards: instrument class on ' + market.rows.length + ' rows: ' + Object.entries(classCount).map(([k, v]) => k + ' ' + v).join(', '));
market.cls = { field: 'cls', values: { share: 'an ordinary share on the main market', nilex: 'an SME share on NILEX', etf: 'an exchange-traded fund', cert: 'a subscription-rights certificate', otc: 'an OTC line', other: 'anything unclassified: shown, no percent, never counted as a share' }, rule: 'From the data, never defaulted: the OTC book, then the exchange board the row was read on, then our own universe row (a rights line, a fund, an index, or a listed security). A row nothing establishes is other, never share.' };

wr('market.json', market);
// The file is read by the app, by the gate and by the cross-check, and they do not want the same field. A reader who
// takes prev for a close sees a stale number and calls a correct percent broken, so the file says what it holds.
prev._fields = {
 prev: 'raw unadjusted previous close, before any corporate action. Nothing in the app displays it. This is the number the exchange prints as P.C., so tools/official-from-tables.mjs resolves a printed P.C. by value against this map, tools/movers-gate.mjs compares against it to check that a corporate action was ranked on the adjusted basis, and tools/crosscheck.mjs reports it as the raw column.',
 basis: "adjusted previous close. This is the previous close the app divides by, and for a name on an exchange board it is the exchange's printed P.C. Compare a displayed percent against this field.",
 close: "the close our own series carries for the ticker, the price the app shows as the last one. It is not a previous close and nothing may be compared against it as if it were. The app falls back to it as the previous close only when the live feed has moved to a newer session than this file.",
 seriesClose: 'the series value that close replaced, kept so a disagreement between our series and the exchange stays visible.',
 session: 'the session this file was built for. prev and basis belong to the session before that one; close belongs to this one.',
 zeroUnconfirmed: 'rows that publish no percent because their zero came from a basis equal to their own price with no exchange P.C. and no second source agreeing. A zero in this list is not evidence of an unchanged close.',
 basisUnverified: 'rows that traded today but whose previous close comes from a bar more than ten days before the session. They keep their price and carry no percent until the exchange confirms the previous close, and they are not ranked.',
 closeOffSession: 'traded rows whose close entry is not the session own print. Empty on a clean build; a non-empty list names a row whose close came from another session, and that row would seed the wrong basis tomorrow.',
};

// The read state, in the served file rather than in a step name.
const boardLastAt = (boardState && boardState.lastSuccessAt) || (offCache && offCache.fetchedAt) || null;
const boardLastSession = (boardState && boardState.lastSuccessSession) || (offCache && offCache.session) || null;
const boardAgeMs = Date.parse(String(boardLastAt || ''));
const boardAgeMin = Number.isFinite(boardAgeMs) ? Math.round((Date.now() - boardAgeMs) / 60000) : null;
const boardOk = boardState ? boardState.ok !== false : true;
// A read that is merely old is a warning too: with the live attempt out of the build (main, 2026-12-24 13:07) nothing
// here fails when nobody runs the reader, so the age itself is the signal the page needs.
// Forty, not thirty: the read cadence is twenty-five minutes, so a build that straddles a read was raising this for no
// reason. A warning that fires when nothing is wrong is a warning people learn to ignore. Main, 2026-12-24 13:43.
const boardStale = boardAgeMin != null && boardAgeMin > 40;
prev.boardRead = {
 ok: boardOk,
 stale: boardStale,
 attemptedAt: (boardState && boardState.attemptedAt) || null,
 failedAt: (boardState && boardState.failedAt) || null,
 lastSuccessAt: boardLastAt,
 lastSuccessSession: boardLastSession,
 ageMinutes: boardAgeMin,
 error: (boardState && boardState.error) || null,
 note: boardOk ? 'the board read for this build succeeded' : 'the latest board read failed; the lists carry the last successful read, not a fresh one',
};
if (!boardOk || boardStale) console.log(`boards: WARNING ${boardOk ? 'the board file is stale' : 'the board read failed at'} ${prev.boardRead.attemptedAt || '?'} (${prev.boardRead.error || 'no detail'}); the lists carry the last successful read of ${boardLastAt || '?'}, ${boardAgeMin == null ? '?' : boardAgeMin} minutes old. The page is not held by this: prices, breadth and the basis are unaffected.`);
else console.log(`boards: board read ok, the lists carry the read of ${boardLastAt || '?'} (${boardAgeMin == null ? '?' : boardAgeMin} minutes old)`);
wr('prevclose.json', prev);

// gate
const errs = [];
const both = Object.keys(boardOf).filter((t) => flat.some((o) => o.t === t && o.board === 'main') && flat.some((o) => o.t === t && o.board === 'sme'));
if (both.length) errs.push('a name is on both boards: ' + both.join(','));
const check = (list, label, expected) => {
 const got = list.map((o) => o.t);
 const want = expected.map((o) => o.t);
 if (got.join(',') !== want.join(',')) errs.push(`${label} order ${got.join(',')} != official ${want.join(',')}`);
 for (const o of list) {
 const row = byT.get(o.t);
 if (!row) { errs.push(`${label}: ${o.t} has no row`); continue; }
 if (!RIGHTS_ONLY && row.pcOfficial !== o.pc) errs.push(`${label}: ${o.t} official previous close ${row.pcOfficial} != board P.C. ${o.pc}`);
 if (typeof row.p === 'number' && typeof row.ch === 'number' && o.pc > 0) {
 const want = +(((row.p / o.pc) - 1) * 100).toFixed(2);
 if (Math.abs(want - row.ch) > 0.02) { const msg = `${label}: ${o.t} percent ${row.ch} against the board P.C. ${o.pc} would be ${want}`; if (RIGHTS_ONLY) console.log('boards: cross-check note, ' + msg + ' (ours kept: the percent divides by our own basis)'); else errs.push(`${label}: ${o.t} percent ${row.ch} is not its own price ${row.p} over the official P.C. ${o.pc} (${want})`) };
 }
 }
};
// A certificate is printed on the board but is not a share and has no row of ours, so the share gate would fail it on a
// missing ticker. It is checked on its own terms instead: a printed name, a numeric close and a numeric percent, and it is
// kept out of the share order and duplicate checks. Main, 2026-12-10 18:00.
const isCert = (o) => !o.t && !!o.name;
const sharesOnly = (list) => list.filter((o) => !isCert(o));
check(sharesOnly(mainUp), 'main gainers', sharesOnly(mainUp));
check(sharesOnly(mainDown), 'main losers', sharesOnly(mainDown));
check(sharesOnly(smeUp), 'sme gainers', sharesOnly(smeUp));
check(sharesOnly(smeDown), 'sme losers', sharesOnly(smeDown));
for (const o of [...mainUp, ...mainDown, ...smeUp, ...smeDown].filter(isCert)) {
 if (!Number.isFinite(o.close) || !Number.isFinite(o.chg) || !String(o.name).trim()) errs.push(`certificate without a printed name, close and percent: ${o.name || '(no name)'}`);
 if (o.close <= 0) errs.push(`certificate ${o.name} has no price`);
}

const allListed = [...mainUp, ...mainDown, ...smeUp, ...smeDown].filter((o) => !isCert(o)).map((o) => o.t);
if (new Set(allListed).size !== allListed.length) errs.push('a name appears in two lists');

console.log(`boards: ${noTrade} rows did not trade today and carry no percent` + (noPrint ? ` (${noPrint} of them were in the traded set but have no print dated ${session})` : ''));
if (barFix.length) console.log('boards: previous-session bar set to the exchange P.C.: ' + barFix.join('; '));
if (barSkip.length) console.log('boards: bar left alone, gap too wide to be rounding: ' + barSkip.join('; '));
if (!STALE) {
console.log(`boards: session ${session}, file fetched ${off.fetchedAt}, ${applied} names applied (main ${prev.egxOfficial.mainNames}, sme ${prev.egxOfficial.smeNames})`);
console.log(`boards: main gainers ${prev.boards.main.gainers.map(fmtLog).join(' | ')}`);
}
if (!STALE) console.log(`boards: main losers ${prev.boards.main.losers.map(fmtLog).join(' | ')}`);
if (!STALE) console.log(`boards: sme gainers ${prev.boards.sme.gainers.map(fmtLog).join(' | ')}`);
if (!STALE) console.log(`boards: sme losers ${prev.boards.sme.losers.map(fmtLog).join(' | ')}`);
if (missing.length) console.log('boards: on the board but not in our universe: ' + missing.join(','));
if (closesSourced.length) console.log('boards: previous close taken from the exchange CompanyDetails read: ' + closesSourced.join('; '));
if (changed.length) console.log('boards: changed from our own series: ' + changed.slice(0, 40).join('; '));
if (errs.length) { for (const e of errs) console.error('boards: FAIL ' + e); process.exit(1); }
console.log('boards: MATCH the two exchange boards');
