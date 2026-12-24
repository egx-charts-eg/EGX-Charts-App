// Reads the exchange's two boards in a real browser and writes tools/egx-official.json.
// Playwright renders the pages exactly as a visitor's browser does; the tables only exist after the page's own
// JavaScript has run, which is why a plain HTTP fetch returns the challenge shell and no rows.
// The file is written only when both boards were read. A failed read leaves the previous file untouched.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, 'egx-official.json');
// The read's own state, published next to the data so a green build cannot hide a failed read. The board file is only
// written when both boards were read, so on its own it cannot say whether the latest attempt worked: on 2026-12-24 two
// builds ran, both reported step 18 green and then step 19 "Board read failed", and the served board file sat unchanged
// for seventy-four minutes with nothing on the page saying so. Main, 2026-12-24 13:03: a rights failure must never stop
// the page, and must never be invisible either.
const STATE = path.join(HERE, '..', 'public', 'data', 'board-read.json');
const writeState = (o) => { try { fs.mkdirSync(path.dirname(STATE), { recursive: true }); fs.writeFileSync(STATE, JSON.stringify(o, null, 2)) } catch (e) { console.log('reader: state file not written: ' + String(e.message || e).slice(0, 120)) } };
const standing = () => { try { const d = JSON.parse(fs.readFileSync(OUT, 'utf8')); return { fetchedAt: d.fetchedAt || null, session: d.session || null } } catch { return { fetchedAt: null, session: null } } };
const ageMin = (t) => { const ms = Date.parse(String(t || '')); return Number.isFinite(ms) ? Math.round((Date.now() - ms) / 60000) : null };
const attemptedAt = new Date().toISOString();
const PAGES = [
  { board: 'main', url: 'https://www.egx.com.eg/en/Top_GL.aspx' },
  { board: 'sme', url: 'https://www.egx.com.eg/en/NILEX.aspx' },
];

// The session a board belongs to is the date the page prints, not the date on our clock. A read at 09:58 that lands on
// yesterday's page is a read of yesterday, and stamping it today() made the gate compare a percent against the wrong
// session's previous close. When the page prints no date the session is marked as assumed so the gate can refuse the
// comparison instead of guessing.
let pagePrinted = '';
const parsePrinted = (txt) => {
  // The exchange prints day first, so a two-part date is read as dd/mm/yyyy. An ISO date is taken as it stands.
  const iso = /(?:Last Update|Last Updated|Session|Trading Date|As of|Date)[^0-9]{0,30}(\d{4})-(\d{2})-(\d{2})/i.exec(txt || '');
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const m = /(?:Last Update|Last Updated|Session|Trading Date|As of|Date)[^0-9]{0,30}(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/i.exec(txt || '');
  if (!m) return '';
  let d = Number(m[1]), mo = Number(m[2]), y = Number(m[3]);
  if (y < 100) y += 2000;
  if (mo > 12 && d <= 12) { const t = d; d = mo; mo = t }
  if (!(y >= 2000 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) return '';
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};

// Names the exchange prints against the tickers we publish. Matching is on a normalised name, longest key first.
const ALIAS = {
  'rekaz financial holding': 'RKAZ',
  'international business corporation': 'IBCT',
  'barbary investment group': 'BIGP',
  'utopia': 'UTOP',
  'novida for investment': 'NEDA',
  'al fanar contracting': 'FNAR',
  'first investment company and real estate': 'FIRE',
  'integrated engineering group': 'INEG',
  'vertika for industry': 'VERT',
  'arab development & real estate': 'ADRI',
  'union pharmacist': 'UPMS',
  'fitness prime': 'FTNS',
  'heibco for commercial': 'HBCO',
  'golden textiles': 'GTWL',
  'delta sugar': 'SUGR',
  'tanmia for oil': 'TANM',
  'abou kir fertilizers': 'ABUK',
  'fawry for banking': 'FWRY',
  'sharm dreams': 'SDTI',
  'cairo for saudi agricultural': 'CSAG',
  'roto graphic': 'ROTO',
  'al arafa for investment': 'AREH',
  'egyptian iron and steel': 'IRON',
};
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9& ]+/g, ' ').replace(/\s+/g, ' ').trim();
const tickerFor = (name) => {
  const n = norm(name);
  let best = null, bestLen = 0;
  for (const [k, v] of Object.entries(ALIAS)) if (n.startsWith(k) && k.length > bestLen) { best = v; bestLen = k.length; }
  return best;
};
const num = (s) => {
  const t = String(s || '').replace(/,/g, '').replace(/%/g, '').trim();
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  return Number(t);
};

// One page: open it, then poll the DOM until rows that look like board rows exist. Every poll prints what the page
// actually is (title, table/row/cell counts, first characters of the text), so a failure names the page state instead
// of only saying a wait timed out. Polling avoids Playwright's default 30s wait, which a challenge page can outlast.
async function readBoard(browser, page) {
  const tab = await browser.newPage({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36', locale: 'en-US' });
  let diag = null;
  try {
    let status = 0;
    try {
      const resp = await tab.goto(page.url, { waitUntil: 'load', timeout: 60000 });
      status = resp ? resp.status() : 0;
    } catch (e) {
      console.log(`reader: ${page.board} goto failed: ${String(e.message || e).slice(0, 160)}`);
    }
    const started = Date.now();
    let cand = 0;
    for (let i = 0; i < 45; i++) {
      diag = await tab.evaluate(() => {
        const trs = [...document.querySelectorAll('table tr')];
        // Both boards put the numbers at a different offset: Top_GL is name, currency, P.C., open, close, %CHG and
        // NILEX is name, name, P.C., close, %CHG, value, volume, trades, market cap. Count any row that carries two
        // numbers in the first five cells instead of pinning columns 1 and 2, which NILEX never fills.
        const isNum = (s) => /^-?\d+(\.\d+)?$/.test(String(s || '').replace(/,/g, '').trim());
        const good = trs.filter((tr) => {
          const c = [...tr.querySelectorAll('td')].map((x) => x.textContent.trim());
          return c.length >= 4 && !!c[0] && !isNum(c[0]) && c.slice(1, 5).filter(isNum).length >= 2;
        }).length;
        return {
          url: location.href,
          title: document.title,
          tables: document.querySelectorAll('table').length,
          trs: trs.length,
          tds: document.querySelectorAll('td').length,
          good,
          text: (document.body ? document.body.innerText : '').slice(0, 200).replace(/\s+/g, ' '),
        };
      }).catch((e) => ({ err: String(e.message || e).slice(0, 120) }));
      cand = diag && diag.good ? diag.good : 0;
      if (i === 0 || cand > 0 || i % 10 === 0) {
        const t = Math.round((Date.now() - started) / 1000);
        console.log(`reader: ${page.board} t+${t}s http ${status} url ${diag && diag.url || page.url} title "${diag && diag.title || ''}" tables ${diag && diag.tables} tr ${diag && diag.trs} td ${diag && diag.tds} boardrows ${cand} text "${diag && diag.text || diag && diag.err || ''}"`);
      }
      if (cand > 0) break;
      await new Promise((r) => setTimeout(r, 2000));
    }
    if (!cand) throw new Error(`${page.board}: no board rows after 90s (tables ${diag && diag.tables}, tr ${diag && diag.trs}, td ${diag && diag.tds}, title "${diag && diag.title}")`);
    const rows = await tab.evaluate(() => [...document.querySelectorAll('table tr')].map((tr) => [...tr.querySelectorAll('td')].map((x) => x.textContent.replace(/\s+/g, ' ').trim())));
    // One row shape per board, chosen by which mapping makes the row's own numbers agree: the percent must be the
    // close against the P.C. If neither mapping agrees the row is not a board row and is left out.
    const parseRow = (c) => {
      if (!c || c.length < 4) return null;
      const name = c[0];
      if (!name || num(name) !== null) return null;
      const shapes = [];
      if (c.length >= 6 && num(c[1]) === null) shapes.push({ pc: num(c[2]), close: num(c[4]), chg: num(c[5]), rest: 6 }); // Top_GL
      if (c.length >= 5 && norm(c[1]) === norm(c[0])) shapes.push({ pc: num(c[2]), close: num(c[3]), chg: num(c[4]), rest: 5 }); // NILEX
      shapes.push({ pc: num(c[1]), close: num(c[2]), chg: num(c[3]), rest: 4 }); // plain name, P.C., close, %CHG
      for (const s of shapes) {
        if (s.pc === null || s.close === null || s.chg === null || !(s.pc > 0)) continue;
        const want = +(((s.close / s.pc) - 1) * 100).toFixed(2);
        if (Math.abs(want - s.chg) > 0.02) continue;
        return { name, pc: s.pc, close: s.close, chg: s.chg, val: num(c[s.rest]), vol: num(c[s.rest + 1]), trades: num(c[s.rest + 2]), mc: num(c[s.rest + 3]) };
      }
      return null;
    };
    const out = [];
    for (const c of rows) {
      const r = parseRow(c);
      if (!r) continue;
      const rights = /rights|subscription/i.test(r.name);
      out.push({ t: rights ? null : tickerFor(r.name), rights: rights || undefined, name: r.name, pc: r.pc, close: r.close, chg: r.chg, val: r.val, vol: r.vol, trades: r.trades, mc: r.mc });
    }
    // The date the page itself prints for this board, if it prints one. That is the only trustworthy session stamp.
    try {
      const txt = await tab.evaluate(() => (document.body && document.body.innerText) || '');
      const got = parsePrinted(txt);
      if (got && !pagePrinted) pagePrinted = got;
    } catch { }
    return out;
  } catch (e) {
    console.log(`reader: ${page.board} failed with page state: title "${diag && diag.title || ''}" tables ${diag && diag.tables} tr ${diag && diag.trs} td ${diag && diag.tds} text "${diag && diag.text || ''}"`);
    throw e;
  } finally { await tab.close().catch(() => {}); }
}

async function launch() {
  const { chromium } = await import('playwright');
  for (const opts of [{ channel: 'chrome', args: ['--no-sandbox'] }, { args: ['--no-sandbox'] }]) {
    try { return await chromium.launch(opts); } catch (e) { console.log('reader: launch attempt failed:', String(e.message || e).slice(0, 120)); }
  }
  throw new Error('no browser could be launched');
}

async function readBoth() {
  pagePrinted = '';
  const browser = await launch();
  try {
    const main = await readBoard(browser, PAGES[0]);
    const sme = await readBoard(browser, PAGES[1]);
    if (!main.length || !sme.length) throw new Error(`empty board: main ${main.length} rows, sme ${sme.length} rows`);
    const gain = main.filter((r) => r.chg > 0).sort((a, b) => b.chg - a.chg);
    const lose = main.filter((r) => r.chg < 0).sort((a, b) => a.chg - b.chg);
    if (gain.length < 3 || lose.length < 3) throw new Error(`main board thin: ${gain.length} gainers, ${lose.length} losers`);
    return { main: { gainers: gain, losers: lose }, sme };
  } finally { await browser.close().catch(() => {}); }
}

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
let lastErr = null;
for (let attempt = 1; attempt <= 3; attempt++) {
  try {
    const boards = await readBoth();
    const out = {
      session: pagePrinted || today(),
      sessionAssumed: !pagePrinted,
      sessionSource: pagePrinted ? 'the date both boards print: ' + pagePrinted : 'assumed: neither board printed a date, so this is our clock and the gate must not compare a previous close against it',
      fetchedAt: new Date().toISOString(),
      readBy: 'playwright, egx.com.eg',
      sources: { main: PAGES[0].url, sme: PAGES[1].url },
      note: 'Main board: the exchange publishes its top five gainers and top five losers on Top_GL.aspx. SME board: NILEX.aspx carries the whole board. Every value is read from those pages; nothing is computed.',
      ...boards,
    };
    const tmp = OUT + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(out, null, 2));
    fs.renameSync(tmp, OUT);
    const unmapped = [...boards.main.gainers, ...boards.main.losers, ...boards.sme].filter((r) => !r.t && !r.rights).map((r) => r.name);
    writeState({ ok: true, attemptedAt, finishedAt: out.fetchedAt, session: out.session, sessionAssumed: out.sessionAssumed, fetchedAt: out.fetchedAt, ageMinutes: 0, error: null });
    console.log(`reader: session ${out.session}${out.sessionAssumed ? ' (ASSUMED, the page printed no date)' : ' (printed on the page)'}, read at ${out.fetchedAt}, main ${boards.main.gainers.length} gainers + ${boards.main.losers.length} losers, sme ${boards.sme.length} rows`);
    if (unmapped.length) console.log('reader: rows with no ticker mapped (left out of the lists, named here): ' + unmapped.join(' | '));
    process.exit(0);
  } catch (e) {
    lastErr = e;
    console.log(`reader: attempt ${attempt} failed: ${String(e.message || e).slice(0, 300)}`);
    if (attempt < 3) await new Promise((r) => setTimeout(r, 20000 * attempt));
  }
}
const st = standing();
writeState({ ok: false, attemptedAt, failedAt: new Date().toISOString(), session: st.session, fetchedAt: st.fetchedAt, lastSuccessAt: st.fetchedAt, lastSuccessSession: st.session, ageMinutes: ageMin(st.fetchedAt), error: String(lastErr && lastErr.message || lastErr).slice(0, 300) });
console.error('reader: FAIL both boards could not be read after three attempts, tools/egx-official.json left untouched: ' + String(lastErr && lastErr.message || lastErr).slice(0, 300));
process.exit(1);
