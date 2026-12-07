// Turns the two exchange tables, as a browser extracts them, into tools/egx-official.json.
// The browser part (opening the two pages and pulling the tables out of the DOM) is done by an agent with a cloud
// browser; this script owns everything after that: parsing, the checks, and the file. Nothing is written unless every
// check passes, so a bad or partial read can never replace a good file.
//
// Usage:
//   node tools/official-from-tables.mjs <main-tables.json> <sme-tables.json> [--write] [--session YYYY-MM-DD]
//
// Each input file is the JSON an extraction snippet returns: an array of tables, each an array of rows, each row an
// array of cell strings. The main board is read from the 6-cell rows (name, currency, P.C., open, close, %CHG) and the
// SME board from the 9-cell rows (name, name, P.C., close, %CHG, value, volume, trades, market cap). A column the
// exchange adds later does not shift these numbers: a row whose shape is unknown is ignored, and the check on the row
// count fails loudly rather than publishing a short board.
//
// Without --write it prints what it would write and changes nothing. Exit code 1 means a check failed.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, 'egx-official.json');

// The name the exchange prints against the ticker we publish. Longest match wins, on a normalised name.
const ALIAS = {
 // Confirmed against names.json and against the exchange's own P.C. for that name: IFAP's name matches exactly and its
 // last close 15.83 equals the P.C. 15.830; COPR is the only row whose last close is 0.487, the P.C. the exchange prints
 // for Copper, and names.json carries no name for COPR, so the ticker agrees with the printed name and the price.
 'international agricultural products': 'IFAP',
 'copper for commercial investment': 'COPR',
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
};

// A board name we know is a real listed company but whose ticker is not confirmed against the exchange yet. It is
// carried with no ticker and appears in no list, which is honest; it is never attached to the nearest-looking ticker.
// Novida was attached to NEDA once, and NEDA is a different company (Northern Upper Egypt), so a live site showed one
// company's price on another's row. That is the class of error this table must not be able to make again.
const PENDING = {
 // International Co For Investment & Development is printed by the exchange but our nearest name, ICID (International
 // Company for Investment & Development), carries a last close of 17.60 against the exchange's P.C. of 17.870. Name and
 // price do not agree, so it stays without a ticker rather than being attached to the nearest-looking one.
 'international co for investment': 'Printed by the exchange with P.C. 17.870, but our closest ticker ICID last closed at 17.60, so the name and the price do not agree; carries no ticker until that is settled',
  'novida for investment and technology': 'Novida is on the SME board; its ticker is being confirmed against the exchange, so it carries no ticker and appears in no list',
  'egyptians real estate fund certificates': 'This is a fund certificate the exchange prints on the main board. It has no row in our universe, so it carries no ticker and appears in no list until the instrument itself is confirmed',
};

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9& ]+/g, ' ').replace(/\s+/g, ' ').trim();
const tickerFor = (name) => {
  const n = norm(name);
  const hits = Object.entries(ALIAS).filter(([k]) => n.startsWith(k));
  if (hits.length === 0) {
    const pending = Object.keys(PENDING).find((k) => n.startsWith(k));
    return pending ? { t: null, pending: PENDING[pending] } : { t: null };
  }
  if (hits.length > 1) return { t: null, ambiguous: hits.map(([k, v]) => `${k}->${v}`).join(', ') };
  return { t: hits[0][1] };
};
const num = (s) => {
  const t = String(s || '').replace(/,/g, '').replace(/%/g, '').trim();
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null;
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
      const rec = { name, pc, close, chg };
      if (val !== null) rec.val = val;
      if (vol !== null) rec.vol = vol;
      if (trades !== null) rec.trades = trades;
      if (mc !== null) rec.mc = mc;
      if (rights) rec.rights = true;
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

const main = rowsOf(readTables(files[0]));
const sme = rowsOf(readTables(files[1]));
const gain = main.filter((r) => r.chg > 0).sort((a, b) => b.chg - a.chg).slice(0, 5);
const lose = main.filter((r) => r.chg < 0).sort((a, b) => a.chg - b.chg).slice(0, 5);

const problems = [];
const session = sessionArg || cairoToday();
if (!/^\d{4}-\d{2}-\d{2}$/.test(session)) problems.push(`session ${session} is not a date`);
if (!sessionArg && session !== cairoToday()) problems.push(`session ${session} is not today in Cairo`);
const closed = cairoMinutes() >= CLOSE_READ;
if (main.length < 2) problems.push(`main board has ${main.length} rows, expected the exchange's ten (five up, five down)`);
if (gain.length < 1 || lose.length < 1) problems.push(`main board split ${gain.length} up and ${lose.length} down, expected at least one each`);
if (closed) {
  if (main.length < 10) problems.push(`close read: main board has ${main.length} rows, expected the exchange's ten`);
  if (gain.length !== 5) problems.push(`close read: main gainers ${gain.length}, expected 5`);
  if (lose.length !== 5) problems.push(`close read: main losers ${lose.length}, expected 5`);
  if (oddShapes.length) problems.push(`a board table arrived in a shape this parser does not know: ${oddShapes.join(', ')} cells per row, so those rows were not read`);
if (sme.length < 10) problems.push(`close read: sme board has ${sme.length} rows, expected the whole board`);
} else if (sme.length < 1) problems.push('sme board is empty');
// A read taken before the close may be short; it says so, carries its own row count, and can never replace a longer
// read of the same session. It also never counts as evidence that a name is absent from a board.
const partial = !closed && (main.length < 10 || gain.length !== 5 || lose.length !== 5 || sme.length < 10);
const all = [...gain, ...lose, ...sme];
const unmapped = all.filter((r) => !r._t && !r.rights && !r.pending).map((r) => r.name);
if (unmapped.length) problems.push(`names with no ticker: ${unmapped.join(' | ')}`);
const ambiguous = all.filter((r) => r.ambiguous).map((r) => `${r.name} (${r.ambiguous})`);
if (ambiguous.length) problems.push(`names that match more than one ticker, refusing to guess: ${ambiguous.join(' | ')}`);
const dupTicker = {};
for (const r of all) if (r._t) dupTicker[r._t] = (dupTicker[r._t] || 0) + 1;
const doubled = Object.entries(dupTicker).filter(([, c]) => c > 1).map(([t]) => t);
if (doubled.length) problems.push(`one ticker claimed by more than one board name: ${doubled.join(', ')}`);
for (const r of [...gain, ...lose, ...sme]) {
  if (!(r.pc > 0) || !(r.close > 0)) problems.push(`${r.name}: previous close ${r.pc}, close ${r.close}`);
  // The row has to agree with itself: the exchange prints the percent, and it has to be the close against its own P.C.
  const want = +(((r.close / r.pc) - 1) * 100).toFixed(2);
  if (Math.abs(want - r.chg) > 0.05) problems.push(`${r.name}: percent ${r.chg} against ${r.pc} to ${r.close} reads ${want}, the row does not agree with itself`);
}
const names = new Set([...gain, ...lose, ...sme].map((r) => norm(r.name)));
if (names.size !== gain.length + lose.length + sme.length) problems.push('a name appears twice across the two boards');

const out = {
  session,
  fetchedAt: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
  readBy: 'cloud browser, egx.com.eg',
  sources: { main: 'https://www.egx.com.eg/en/Top_GL.aspx', sme: 'https://www.egx.com.eg/en/NILEX.aspx' },
  note: 'Main board: the exchange publishes its top five gainers and top five losers on Top_GL.aspx. SME board: NILEX.aspx carries the whole board. Every value is read from those pages; nothing is computed.' + (partial ? ' This read was taken during the session, so it carries only the names that have traded so far; the row count and the read time are in this file and the site labels the lists as partial.' : ''),
  partial,
  rowCount: { main: main.length, gainers: gain.length, losers: lose.length, sme: sme.length },
  main: { gainers: gain.map(clean), losers: lose.map(clean) },
  sme: sme.map(clean),
};

console.log(`official: session ${session}, main ${main.length} rows (${gain.length} up, ${lose.length} down), sme ${sme.length} rows`);
console.log(`official: main gainers ${gain.map((r) => `${r._t} ${r.close} ${r.chg}`).join(' | ')}`);
console.log(`official: main losers  ${lose.map((r) => `${r._t} ${r.close} ${r.chg}`).join(' | ')}`);
console.log(`official: sme names    ${sme.map((r) => r._t || (r.rights ? 'RIGHTS' : 'NO-TICKER')).join(' ')}`);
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
    const before = prev.rowCount ? (prev.rowCount.gainers || 0) + (prev.rowCount.losers || 0) + (prev.rowCount.sme || 0) : ((prev.main && prev.main.gainers) || []).length + ((prev.main && prev.main.losers) || []).length + (prev.sme || []).length;
    const now = gain.length + lose.length + sme.length;
    if (now < before) { console.error(`official: FAIL this read carries ${now} rows and the file already holds ${before} for ${session}; a shorter read never replaces a longer one`); process.exit(1); }
  }
} catch { /* no file yet, nothing to compare */ }
const tmp = OUT + '.tmp';
fs.writeFileSync(tmp, JSON.stringify(out, null, 1));
fs.renameSync(tmp, OUT);
console.log(`official: wrote tools/egx-official.json for session ${session}`);
