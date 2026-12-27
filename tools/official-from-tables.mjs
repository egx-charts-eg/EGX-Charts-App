// Turns the two exchange tables, as a browser extracts them, into tools/egx-official.json.
// The browser part (opening the two pages and pulling the tables out of the DOM) is done by an agent with a cloud
// browser; this script owns everything after that: parsing, the checks, and the file. Nothing is written unless every
// check passes, so a bad or partial read can never replace a good file.
//
// Usage:
//   node tools/official-from-tables.mjs <main-tables.json> <sme-tables.json> [--write] [--session YYYY-MM-DD]
//
// Each input file is the JSON an extraction snippet returns: an array of tables, each an array of rows, each row an
// array of cell strings. Columns are read from the header text, so the 6-cell main board, the 9-cell SME layout and the
// 8-cell SME layout the exchange served on 7 December all parse; a table in a shape the parser does not know fails loudly.
// A printed name is mapped to a ticker three ways: an alias table for names confirmed by name, a price match against our
// own previous close (the exchange's P.C. for that name, which is deterministic and needs no maintenance), or nothing, in
// which case the row is parked with its numbers and the reason and the read still commits. The board's membership turns
// over during the session, so a read that refuses to write whenever a new name appears would freeze the site's lists.
//
// Without --write it prints what it would write and changes nothing. Exit code 1 means a check failed.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, 'egx-official.json');

// The name the exchange prints against the ticker we publish. Longest match wins, on a normalised name. Every entry here
// is confirmed on the name itself: International Agricultural Products matches names.json exactly and its last close
// 15.83 equals the P.C. 15.830 the exchange prints for it.
const ALIAS = {
 'the united bank': 'UBEE',
 'misr oils & soap': 'MOSC',
 'international agricultural products': 'IFAP',
 'international co for investment': 'ICID',
 'macro group pharmaceutical': 'MCRO',
 'minapharm pharmaceuticals': 'MIPH',
 'creast mark for contracting': 'CRST',
 'arabia investments holding': 'AIH',
 'beltone holding': 'BTFH',
 'rakta paper manufacturing': 'RAKT',
  'rekaz financial holding': 'RKAZ',
  'international business corporation': 'IBCT',
  'barbary investment group': 'BIGP',
  'utopia': 'UTOP',
  'al fanar contracting': 'FNAR',
  'first investment company and real estate': 'FIRE',
  'integrated engineering group': 'INEG',
  'vertika for industry': 'VERT',
  'arab development & real estate': 'ADRI',
  'union pharmacist': 'UPMS',
  'fitness prime': 'FTNS',
  'heibco for commercial': 'HBCO',
  'egyptians real estate fund certificates': 'EGREF',
  // Confirmed on the ISIN in tools/isins.json, not on the name: the exchange prints a different spelling for each.
  'el wadi for international': 'ELWA',      // El Wadi For International and Investement Development = EGS70R91C016
  'egypt for poultry': 'EPCO',              // Egypt for Poultry = EGS02211C018
  'mansourah poultry': 'MPCO',              // Mansourah Poultry = EGS02091C014
  'golden textiles & clothes wool': 'GTWL',
  'delta sugar': 'SUGR',
  'tanmiya for real estate investment': 'TANM',
  'abou kir fertilizers': 'ABUK',
  'fawry for banking technology and electronic payment': 'FWRY',
  'sharm dreams': 'SDTI',
  'canal shipping agencies': 'CSAG',
  'rowad tourism': 'ROTO',
  'egyptian real estate group': 'AREH',
  'egyptian iron & steel': 'IRON',
  'iron and steel for mines and quarries': 'ISMQ',
  'lotus for agricultural investments and development': 'LUTS',
  'asec company for mining': 'ASCM',
  'cairo for investment and real estate developments': 'CIRA',
  'rubex international': 'RUBX',
  'taaleem management services': 'TALM',
  'm b engineering': 'MBEG',
  'international company for fertilizers': 'ICFC',
  'sues canal company for technology settling': 'SCTS',
  'lecico egypt': 'LCSW',
  // Confirmed on the ISIN, not on the name. The exchange's closing-price list prints EGS745W1C011 against Novida for
  // Investment and Technology, and the exchange's own ticker list (tools/isins.json) holds AMPI on that same ISIN, so
  // the two are one instrument. Our feed still calls AMPI Al Moasher Pay for Electronic Payment and Collection, which is
  // why the name never matched. Read 2026-12-10 19:15 Cairo; the same session's board prints 207,768 shares for Novida,
  // which is exactly AMPI's volume on our feed.
  'novida for investment and technology': 'AMPI',
  // Confirmed on the ISIN and on the exchange's own P.C., not on the name alone: the exchange's listed-securities list
  // prints EGS370O1C013 against National Printing, our universe carried that ISIN itself as the ticker, and our feed
  // carries the same company as NAPR (the feed's open 43.01 is the P.C. the board prints for it). Before this entry the
  // board's row resolved to the ISIN, which has no market row, and the boards step failed the whole publish on run 527.
  'national printing': 'NAPR',
  // Confirmed on the ISIN, not on the printed name: the exchange's listed-securities list pairs EGS38391C016 with
  // Cairo Pharmaceuticals, our universe holds CPCI on that same ISIN (EGS38391C016.CA), and its Arabic name
  // القاهرة للادوية is the same company. The board's P.C. 505.84 then becomes CPCI's basis, 1.84 above the 504.00 our
  // series carried, which is the correction main asked for on 2026-12-14.
  'cairo pharmaceuticals': 'CPCI',
  // Confirmed on the ISIN: the exchange's listed-securities list prints EGS385S1C012 against FERCHEM MISR CO. FOR
  // FERTILLIZERS & CHEMICALS, and our universe holds FERC on that same ISIN (EGS385S1C012.CA). The printed name is a
  // different spelling of the company we already carry, so the row belongs to FERC (main, 2026-12-14 12:57).
  'ferchem misr': 'FERC',
};

// A board name we know is a real listed company but whose ticker is not confirmed against the exchange yet. It is
// carried with no ticker and appears in no list, which is honest; it is never attached to the nearest-looking ticker.
// Novida was attached to NEDA once, and NEDA is a different company (Northern Upper Egypt), so a live site showed one
// company's price on another's row. That is the class of error this table must not be able to make again: Novida moved
// to ALIAS only once the exchange's own ISIN printed against its name matched a ticker we hold (AMPI).
// The fund certificate is no longer parked: our universe carries it as EGREF with ISIN EGS694B1C017.CA, the exchange
// prints P.C. 20.080 against it, and our own previous close for EGREF is 20.08, so the name resolves to the ticker on the
// same evidence every other name uses. It stays out of the stock movers because it is a certificate, not a share, which
// the app already enforces; leaving it parked instead meant the board published 24.09 while the exchange settled 24.050,
// and that wrong close was going to be tomorrow's divisor. Main, 2026-12-20 15:28.
const PENDING = {};

// A name mapped on a price match rather than on its own name. One such match is a guess that a single old agreement
// makes plausible, not a fact, so it is re-checked on every read and falls back to parked the moment our own price for
// the ticker stops agreeing with the P.C. the exchange prints against that name. A ticker that stays wrong quietly is
// worse than one that never mapped.
const PRICE_ONLY = {
 'copper for commercial investment': {
  t: 'COPR',
  why: 'mapped on price, not on its name: names.json carries no name for COPR, and COPR was the only row whose last close 0.487 equalled the P.C. the exchange prints against Copper For Commercial Investment & Real Estate Development',
  tolPct: 10,
 },
};

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9& ]+/g, ' ').replace(/\s+/g, ' ').trim();
const tickerFor = (name) => {
  const n = norm(name);
  const hits = Object.entries(ALIAS).filter(([k]) => n.startsWith(k));
  if (hits.length === 0) {
    const pending = Object.keys(PENDING).find((k) => n.startsWith(k));
    if (pending) return { t: null, pending: PENDING[pending] };
    const po = Object.keys(PRICE_ONLY).find((k) => n.startsWith(k));
    if (po) return { t: PRICE_ONLY[po].t, priceOnly: PRICE_ONLY[po] };
    return { t: null };
  }
  if (hits.length > 1) return { t: null, ambiguous: hits.map(([k, v]) => `${k}->${v}`).join(', ') };
  return { t: hits[0][1] };
};
const num = (s) => {
  const t = String(s || '').replace(/,/g, '').replace(/%/g, '').trim();
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null;
};
// Our own last close for a ticker, from the published series the site already carries. Used only to re-check a mapping
// that rests on a price match.
const DATA = process.env.EGX_DATA || path.join(HERE, '..', 'public', 'data');
const ourClose = (t) => {
  try {
    const bars = JSON.parse(fs.readFileSync(path.join(DATA, 'h', `${t}.json`), 'utf8'));
    const bar = Array.isArray(bars) ? bars[bars.length - 1] : null;
    if (!Array.isArray(bar) || !bar.length) return null;
    const v = Number(bar.length >= 6 ? bar[4] : bar[bar.length - 1]);
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch { return null; }
};
// Our previous close for every ticker, indexed by value to three decimals. The exchange prints a P.C. per row, and that
// P.C. is our own previous close for the right ticker, so a printed P.C. that matches exactly one ticker identifies that
// ticker without a name and without maintenance. It is how COPR was resolved by hand this morning.
let _pcByVal = null;
const pcByVal = () => {
  if (_pcByVal !== null) return _pcByVal;
  try {
    const pc = JSON.parse(fs.readFileSync(path.join(DATA, 'prevclose.json'), 'utf8'));
    // prev holds the raw previous close and basis the adjusted one; either can be the number the exchange prints as P.C.
    // The close block is not a previous close at all, it is the price the app is showing, so matching a printed P.C.
    // against it resolved the wrong ticker or none. prev is the map to use, and basis only stands in for a name that
    // has no prev, so a corporate-action name is indexed once, by the number the exchange would print for it.
    const prevMap = pc && pc.prev, basisMap = pc && pc.basis;
    if ((!prevMap || typeof prevMap !== 'object') && (!basisMap || typeof basisMap !== 'object')) { _pcByVal = false; return false; }
    const m = new Map();
    const put = (src, onlyMissing) => {
      for (const [t, v] of Object.entries(src || {})) {
        if (onlyMissing && Object.prototype.hasOwnProperty.call(prevMap || {}, t)) continue;
        const n = Number(v);
        if (!Number.isFinite(n) || n <= 0) continue;
        const k = n.toFixed(3);
        if (!m.has(k)) m.set(k, []);
        if (!m.get(k).includes(t)) m.get(k).push(t);
      }
    };
    put(prevMap, false);
    put(basisMap, true);
    // When the file names a session that has already ended, its close block holds that session's own closes, which is
    // exactly the P.C. the exchange prints for the next session. Then, and only then, it is a valid source: once the file
    // is rebuilt for today, close holds today's prices and matching a printed P.C. against it would resolve the wrong
    // ticker. IEEC (Industrial & Engineering Projects, the exchange's top gainer at +8.14 on 16 Dec) was parked for want
    // of this: prev is empty, basis carried its adjusted 0.641, and its 0.651 P.C. lives only in close. Main, 2026-12-16 10:29.
    const settledDay = pc && pc.session ? String(pc.session) : '';
    const todayCairo = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    if (settledDay && settledDay < todayCairo) put(pc.close, true);
    _pcByVal = m;
    return m;
  } catch { _pcByVal = false; return false; }
};
let _nameOf = null;
const nameOf = (t) => {
  if (_nameOf === null) {
    try {
      const a = JSON.parse(fs.readFileSync(path.join(DATA, 'names.json'), 'utf8'));
      _nameOf = new Map((Array.isArray(a) ? a : []).map((x) => [x.t, norm(x.en || x.ar || '')]));
    } catch { _nameOf = new Map(); }
  }
  return _nameOf.get(t) || '';
};
// A P.C. match is a number agreeing with a number, and two companies can close at the same price. On 7 December the
// printed P.C. of Creast Mark (1.02) was also the previous close of CERA, a ceramics company with nothing else in
// common, so a bare value match would have put CERA's row under Creast Mark's name. The match is only used when the two
// names also share a word of four letters or more, which keeps a real name variant mapping and refuses a coincidence.
const words = (n) => new Set(norm(n).split(' ').filter((w) => w.length >= 4));
const flat = (n) => norm(n).replace(/ /g, '');
// Spacing is not part of a company name: the exchange prints Glaxo Smith Kline for the company we hold as
// GlaxoSmithKline S.A.E. So a shared word still counts, and so does one unspaced name being a prefix of the other,
// which is how a name we hold with a suffix reads against the shorter form the exchange prints (main, 13:53). The
// prefix test needs six characters on both sides so a short form cannot match by accident.
const sharesWord = (a, b) => {
  const w = words(b);
  if ([...words(a)].some((x) => w.has(x))) return true;
  const fa = flat(a), fb = flat(b);
  return fa.length >= 6 && fb.length >= 6 && (fa.startsWith(fb) || fb.startsWith(fa));
};
const claimed = new Set();
// An exact printed-name match beats a price match (main, 13:53): when the exchange prints exactly the name we hold for
// a ticker, there is nothing left to infer, so an ambiguous P.C. must not outrank it. Two tickers sharing a name are
// refused rather than guessed.
const mapByExactName = (pcName) => {
  const n = norm(pcName);
  if (!n) return null;
  nameOf('');
  const hits = [];
  for (const [t, v] of _nameOf || []) if (v === n && !claimed.has(t)) hits.push(t);
  return hits.length === 1 ? hits[0] : null;
};
const mapByPc = (pc, pcName) => {
  const m = pcByVal();
  if (!m) return { reason: 'no previous-close map was available to match its P.C. against' };
  if (!(pc > 0)) return { reason: 'it printed no P.C. to match' };
  const k = pc.toFixed(3);
  const hits = m.get(k) || [];
  if (!hits.length) return { reason: `its P.C. ${k} matches no ticker in our previous-close map` };
  const free = hits.filter((t) => !claimed.has(t));
  if (!hits.length || !free.length) return { reason: `its P.C. ${k} matches ${hits.join(', ')}, already printed under another name in this read` };
  if (free.length > 1) return { reason: `its P.C. ${k} matches ${free.join(', ')}, more than one ticker, so it is not mapped` };
  const t = free[0];
  if (!sharesWord(pcName, nameOf(t))) return { reason: `its P.C. ${k} matches ${t}, but the printed name shares no word with our name for ${t} (${nameOf(t) || 'no name on file'}), so the match could be a coincidence of two prices` };
  return { t, evidence: `printed P.C. ${k} equals our previous close for ${t}, it is the only ticker that does, and the printed name shares a word with our name for it` };
};
const cairoToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
// The exchange fills both boards as names trade, so a read taken during the session is short by design. The close read
// is not short: it has to carry the whole board. 14:45 Cairo is the read the close is taken from.
const cairoMinutes = () => { const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()); const [h, m] = p.split(':').map(Number); return h * 60 + m; };
const CLOSE_READ = 14 * 60 + 45;

// The board tables do not keep one shape. NILEX served nine-cell rows at 10:52 and eight-cell rows at 11:40 (COMPANY
// NAME, P.C., CLOSE, %CHG, VALUE, VOLUME, TRADES, MARKET CAP), so a parser keyed on the cell count read a full board as
// empty. The columns are read from the header text; the counts below are only the fallback for a dump that arrives
// without a header. A table whose rows are neither shape is named in the problems, never dropped silently.
const COLWANT = {
  pc: ['p c', 'previous close', 'pc'],
  close: ['close', 'last', 'price'],
  chg: ['chg', 'change'],
  val: ['value'],
  vol: ['volume'],
  trades: ['trades'],
  mc: ['market cap', 'mcap'],
};
const headerMap = (row) => {
  const cells = row.map((c) => norm(c));
  const at = (w) => cells.findIndex((c) => c && w.some((x) => c === x || c.startsWith(x)));
  const m = { pc: at(COLWANT.pc), close: at(COLWANT.close), chg: at(COLWANT.chg), val: at(COLWANT.val), vol: at(COLWANT.vol), trades: at(COLWANT.trades), mc: at(COLWANT.mc) };
  return m.pc >= 0 && m.close >= 0 && m.chg >= 0 ? m : null;
};
const isHeader = (row) => Array.isArray(row) && row.some((c) => /company\s*name|^\s*name\s*$/i.test(String(c)));
const FALLBACK = {
  6: { pc: 2, close: 4, chg: 5, val: -1, vol: -1, trades: -1, mc: -1 },
  8: { pc: 1, close: 2, chg: 3, val: 4, vol: 5, trades: 6, mc: 7 },
  9: { pc: 2, close: 3, chg: 4, val: 5, vol: 6, trades: 7, mc: 8 },
};
const oddShapes = [];
function rowsOf(tables) {
  const out = [];
  for (const table of tables) {
    let map = null, width = 0;
    for (const r of table) {
      if (!Array.isArray(r) || !r.length) continue;
      if (isHeader(r)) { const m = headerMap(r); if (m) { map = m; width = r.length; } continue; }
      const cols = map && r.length === width ? map : FALLBACK[r.length];
      if (!cols) { const w = r.length; if (w > 2 && !oddShapes.includes(w)) oddShapes.push(w); continue; }
      const pick = (i) => (i >= 0 && i < r.length ? num(r[i]) : null);
      const name = r[0];
      const pc = pick(cols.pc), close = pick(cols.close), chg = pick(cols.chg), val = pick(cols.val), vol = pick(cols.vol), trades = pick(cols.trades), mc = pick(cols.mc);
      if (pc === null || close === null || chg === null) continue;
      if (!name || norm(name) === 'company name') continue;
      const rights = /rights|subscription/i.test(name);
      const tk = rights ? { t: null } : tickerFor(name);
      // An unmapped name is parked, never a failed read: the board's membership turns over during the session, and a
      // read that refuses to write because a new name appeared would freeze the lists for the rest of the day.
      if (!rights && !tk.t && !tk.ambiguous) {
        const byName = mapByExactName(name);
        if (byName) { tk.t = byName; tk.mappedByName = 'the exchange prints exactly the name we hold for this ticker, so an ambiguous previous-close match does not outrank it'; }
        else {
          const byPc = mapByPc(pc, name);
          if (byPc.t) { tk.t = byPc.t; tk.mappedByPc = byPc.evidence; }
          else if (!tk.pending) tk.pending = `no ticker: ${byPc.reason}`;
        }
      }
      if (tk.t) claimed.add(tk.t);
      const rec = { name, pc, close, chg };
      if (val !== null) rec.val = val;
      if (vol !== null) rec.vol = vol;
      if (trades !== null) rec.trades = trades;
      if (mc !== null) rec.mc = mc;
      if (rights) rec.rights = true;
      if (tk.priceOnly) {
        const mine = ourClose(tk.priceOnly.t);
        if (mine && pc > 0) {
          const gap = Math.abs(mine - pc) / pc * 100;
          rec.priceCheck = { ticker: tk.priceOnly.t, ourClose: mine, printedPc: pc, gapPct: +gap.toFixed(2), tolPct: tk.priceOnly.tolPct };
          if (gap > tk.priceOnly.tolPct) {
            tk.t = null;
            rec.pending = `${tk.priceOnly.why}; this read prints P.C. ${pc} against our own last close ${mine} for ${tk.priceOnly.t}, ${gap.toFixed(2)}% apart against a ${tk.priceOnly.tolPct}% tolerance, so the price match no longer holds and it carries no ticker until it is settled`;
          }
        } else {
          rec.priceCheck = { ticker: tk.priceOnly.t, ourClose: null, printedPc: pc, note: 'our own price for the ticker was not available, so the price match could not be re-checked' };
        }
      }
      if (tk.mappedByPc) rec.mappedByPc = tk.mappedByPc;
      if (tk.mappedByName) rec.mappedByName = tk.mappedByName;
      if (tk.pending) rec.pending = tk.pending;
      if (tk.ambiguous) rec.ambiguous = tk.ambiguous;
      rec._t = tk.t;
      out.push(rec);
    }
  }
  const seen = new Set(), uniq = [];
  for (const r of out) {
    const k = `${r.name}|${r.pc}|${r.close}|${r.chg}`;
    if (seen.has(k)) continue;
    seen.add(k); uniq.push(r);
  }
  return uniq;
}

const clean = (r) => { const o = { ...r }; o.t = o._t; delete o._t; return o; };

const args = process.argv.slice(2);
const write = args.includes('--write');
const sessionArg = args.includes('--session') ? args[args.indexOf('--session') + 1] : null;
const files = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--session');
if (files.length !== 2) {
  console.error('usage: node tools/official-from-tables.mjs <main-tables.json> <sme-tables.json> [--write] [--session YYYY-MM-DD]');
  process.exit(2);
}

const readTables = (f) => {
  let j;
  try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { console.error(`cannot read ${f}: ${String(e.message || e)}`); process.exit(1); }
  if (!Array.isArray(j)) { console.error(`${f} is not an array of tables`); process.exit(1); }
  return j;
};

const mainAll = rowsOf(readTables(files[0]));
const smeAll = rowsOf(readTables(files[1]));
// The board list has to be complete: five and five on the main board, every row the exchange prints on the SME board.
// A row whose ticker we do not carry is published with the exchange's printed name, its price and its percent, flagged
// untracked, and it is not linked to a stock page. It is never dropped, and no placeholder word stands in for a name.
// The reason it carries no ticker is kept in the pending list for our own records.
const parkedReason = (r) => r.pending || r.ambiguous || (r.rights ? 'a rights or subscription line, not the share itself' : null);
// The P.C. the row was ranked from travels with the row: the gate re-derives every printed percent from its own P.C.
// and close, so a row without one cannot be checked and blocks the publish.
// The printed P.C. travels with an untracked line too. Without it a rights row cannot be ranked at all: movers builds the row
// from this entry, and 3.50 alone is a price with no divisor. Main, 2026-12-27 15:35: the exchange is the allowed source for
// rights only.
const entry = (r) => (r._t ? { t: r._t, name: r.name, pc: r.pc, close: r.close, chg: r.chg } : { untracked: true, name: r.name, pc: Number(r.pc) > 0 ? Number(r.pc) : null, close: r.close, chg: r.chg });
const gain = mainAll.filter((r) => r.chg > 0).sort((a, b) => b.chg - a.chg).slice(0, 5).map(entry);
const lose = mainAll.filter((r) => r.chg < 0).sort((a, b) => a.chg - b.chg).slice(0, 5).map(entry);
const sme = smeAll.map(entry);
const all = [...mainAll, ...smeAll];
const parked = [
  ...mainAll.filter((r) => !r._t).map((r) => ({ r, board: 'main' })),
  ...smeAll.filter((r) => !r._t).map((r) => ({ r, board: 'sme' })),
].map(({ r, board }) => ({ name: r.name, board, pc: r.pc, close: r.close, chg: r.chg, reason: parkedReason(r) || 'no ticker and no recorded reason' }));

const problems = [];
const session = sessionArg || cairoToday();
if (!/^\d{4}-\d{2}-\d{2}$/.test(session)) problems.push(`session ${session} is not a date`);
if (!sessionArg && session !== cairoToday()) problems.push(`session ${session} is not today in Cairo`);
const closed = cairoMinutes() >= CLOSE_READ;
if (mainAll.length < 2) problems.push(`main board has ${mainAll.length} rows, expected the exchange's ten (five up, five down)`);
if (gain.length < 1 || lose.length < 1) problems.push(`main board split ${gain.length} up and ${lose.length} down, expected at least one each`);
// A board that is not five and five never replaces the previous one, whatever the time of day: a list missing its
// second name reads as a market with four movers. The read reports the short board and writes nothing.
if (gain.length !== 5 || lose.length !== 5) problems.push(`main board is ${gain.length} up and ${lose.length} down, and a board that is not five and five does not replace the previous one`);
if (closed) {
  if (mainAll.length < 10) problems.push(`close read: main board has ${mainAll.length} rows, expected the exchange's ten`);
  if (gain.length !== 5) problems.push(`close read: main gainers ${gain.length}, expected 5`);
  if (lose.length !== 5) problems.push(`close read: main losers ${lose.length}, expected 5`);
  if (oddShapes.length) problems.push(`a board table arrived in a shape this parser does not know: ${oddShapes.join(', ')} cells per row, so those rows were not read`);
  if (smeAll.length < 10) problems.push(`close read: sme board has ${smeAll.length} rows, expected the whole board`);
} else if (smeAll.length < 1) problems.push('sme board is empty');
// A read taken before the close may be short; it says so, carries its own row count, and can never replace a longer
// read of the same session. It also never counts as evidence that a name is absent from a board.
const partial = !closed && (mainAll.length < 10 || gain.length < 5 || lose.length < 5 || smeAll.length < 10);
// Every row the exchange printed is published, so nothing can go missing silently. An untracked row still has to be a
// real row: a name, a positive price and the reason it has no ticker, recorded for our own records.
for (const e of [...gain, ...lose, ...sme]) {
  if (e.untracked && !(e.name && e.close > 0)) problems.push(`an untracked board row arrived without a name or a price: ${JSON.stringify(e)}`);
}
const noReason = parked.filter((p) => !p.reason || p.reason === 'no ticker and no recorded reason');
if (noReason.length) problems.push(`untracked rows with no recorded reason: ${noReason.map((p) => p.name).join(' | ')}`);
const ambiguous = all.filter((r) => r.ambiguous).map((r) => `${r.name} (${r.ambiguous})`);
if (ambiguous.length) problems.push(`names that match more than one ticker, refusing to guess: ${ambiguous.join(' | ')}`);
const dupTicker = {};
for (const r of all) if (r._t) dupTicker[r._t] = (dupTicker[r._t] || 0) + 1;
const doubled = Object.entries(dupTicker).filter(([, c]) => c > 1).map(([t]) => t);
if (doubled.length) problems.push(`one ticker claimed by more than one board name: ${doubled.join(', ')}`);
for (const r of all) {
  if (!(r.pc > 0) || !(r.close > 0)) problems.push(`${r.name}: previous close ${r.pc}, close ${r.close}`);
  // The row has to agree with itself: the exchange prints the percent, and it has to be the close against its own P.C.
  const want = +(((r.close / r.pc) - 1) * 100).toFixed(2);
  if (Math.abs(want - r.chg) > 0.05) problems.push(`${r.name}: percent ${r.chg} against ${r.pc} to ${r.close} reads ${want}, the row does not agree with itself`);
}
const names = new Set(all.map((r) => norm(r.name)));
if (names.size !== all.length) problems.push('a name appears twice across the two boards');

const out = {
  session,
  fetchedAt: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
  readBy: 'cloud browser, egx.com.eg',
  sources: { main: 'https://www.egx.com.eg/en/Top_GL.aspx', sme: 'https://www.egx.com.eg/en/NILEX.aspx' },
  note: 'Main board: the exchange publishes its top five gainers and top five losers on Top_GL.aspx. SME board: NILEX.aspx carries the whole board. Every value is read from those pages; nothing is computed. A board row whose ticker we do not carry is published with the printed name from the exchange and is not linked to a stock page; the reason it has no ticker is recorded under pending.' + (partial ? ' This read was taken during the session, so it carries only the names that have traded so far; the row count and the read time are in this file and the site labels the lists as partial.' : ''),
  partial,
  // Every row the read parsed is published; the untracked ones are counted and carry their reason here, so a reader can
  // check that nothing went missing between the exchange's table and the site.
  rowCount: { main: mainAll.length, gainers: gain.length, losers: lose.length, sme: sme.length, untracked: parked.length },
  main: { gainers: gain, losers: lose },
  sme,
  pending: parked,
};

// Every data row the exchange printed has to arrive on the site. The counts below are the arrays themselves, and the
// second check is the one that catches a loss: a row that the parser could not read is a row that silently leaves the
// board, so the raw data rows of each input table are counted here and must equal the rows the parser produced. The
// browser extraction already drops rows shorter than six cells, so a read that still carries a fragment row is a read
// that will now fail instead of publishing a shorter board. Main, 2026-12-21 13:40.
{
  const rawDataRows = (tables) => {
    let n = 0;
    for (const table of tables) for (const r of table) {
      if (!Array.isArray(r) || r.length < 3) continue;
      if (isHeader(r)) continue;
      const first = String(r[0] || '').trim();
      if (!first || /^company name$/i.test(first)) continue;
      n++;
    }
    return n;
  };
  const rawMain = rawDataRows(readTables(files[0]));
  const rawSme = rawDataRows(readTables(files[1]));
  if (rawMain !== mainAll.length) problems.push(`main table carries ${rawMain} data rows and ${mainAll.length} were parsed; a row that is read but not parsed must not be dropped silently`);
  if (rawSme !== smeAll.length) problems.push(`sme table carries ${rawSme} data rows and ${smeAll.length} were parsed; a row that is read but not parsed must not be dropped silently`);
  const counted = {
    main: out.main.gainers.length + out.main.losers.length,
    gainers: out.main.gainers.length,
    losers: out.main.losers.length,
    sme: out.sme.length,
    untracked: [...out.main.gainers, ...out.main.losers, ...out.sme].filter((e) => e && e.untracked).length,
  };
  for (const k of Object.keys(counted)) {
    if (out.rowCount[k] !== counted[k]) problems.push(`rowCount.${k} says ${out.rowCount[k]} and the published array holds ${counted[k]}`);
  }
}

const show = (e) => `${e.t || `[untracked] ${e.name}`} ${e.close} ${e.chg}`;
console.log(`official: session ${session}, main ${mainAll.length} rows read (${gain.length} up, ${lose.length} down published), sme ${smeAll.length} rows read, ${sme.length} published, ${parked.length} untracked`);
console.log(`official: main gainers ${gain.map(show).join(' | ')}`);
console.log(`official: main losers  ${lose.map(show).join(' | ')}`);
console.log(`official: sme names    ${sme.map((e) => e.t || `[untracked] ${e.name}`).join(' ')}`);
for (const p of parked) console.log(`official: untracked ${p.board} ${p.name} (P.C. ${p.pc}, close ${p.close}): ${p.reason}`);
if (problems.length) {
  for (const p of problems) console.error('official: FAIL ' + p);
  console.error('official: nothing written, tools/egx-official.json left as it was');
  process.exit(1);
}
if (!write) { console.log('official: checks passed, dry run only (add --write to replace tools/egx-official.json)'); process.exit(0); }
// A read taken later in the same session must not be shorter than one already on file: a blocked or half-rendered page
// can only add names, never remove them.
try {
  const prev = JSON.parse(fs.readFileSync(OUT, 'utf8'));
  if (prev && prev.session === session) {
    const rowsIn = (f) => (f.rowCount ? (f.rowCount.main || 0) + (f.rowCount.sme || 0) : (((f.main && f.main.gainers) || []).length + ((f.main && f.main.losers) || []).length + (f.sme || []).length));
    const before = rowsIn(prev);
    const now = mainAll.length + smeAll.length;
    if (now < before) { console.error(`official: FAIL this read carries ${now} rows and the file already holds ${before} for ${session}; a shorter read never replaces a longer one`); process.exit(1); }
  }
} catch { /* no file yet, nothing to compare */ }
const tmp = OUT + '.tmp';
fs.writeFileSync(tmp, JSON.stringify(out, null, 1));
fs.renameSync(tmp, OUT);
console.log(`official: wrote tools/egx-official.json for session ${session}`);
