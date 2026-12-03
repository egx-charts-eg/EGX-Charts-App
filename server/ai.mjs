// AI endpoints for the Worker: /api/chat (trading assistant) and /api/translate (Arabic -> English for the feeds).
// Zero cost by design. Primary: Cloudflare Workers AI (binding "AI", no key, 10,000 free neurons/day).
// Optional second option when the free neurons run out: GROQ_API_KEY (free tier). If no model answers, the Worker returns a
// rule-based answer built from the same computed numbers, so the user always gets accurate levels.
import { analyse, template } from './analysis.mjs';
const CHAT_MODEL = (env) => env.CHAT_MODEL || '@cf/openai/gpt-oss-120b';
const FAST_MODEL = (env) => env.FAST_MODEL || '@cf/qwen/qwen3-30b-a3b-fp8';
// Data files are generated and hosted by this app's own Pages site (tools/*.mjs in the workflow); SITE_BASE overrides it.
const SITE = (env) => env.SITE_BASE || 'https://egx-charts-eg.github.io/EGX-Charts-App';
const SITE_FALLBACK = 'https://egx-charts-eg.github.io/EGX-Market';
const cors = (env, req) => { const o = req.headers.get('origin') || ''; const ok = !o || o === (env.ALLOWED_ORIGIN || 'https://egx-charts-eg.github.io') || /^http:\/\/localhost(:\d+)?$/.test(o); return { ok, h: { 'access-control-allow-origin': ok ? (o || '*') : 'null', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', vary: 'origin' } }; };
const out = (o, st, h) => new Response(JSON.stringify(o), { status: st, headers: { 'content-type': 'application/json', ...h } });

const SYSTEM = `You are the trading assistant inside the app "TradinGo" for the Egyptian Exchange (EGX).
You receive a DATA block with numbers already computed by the app from live prices and daily bars (price, trend, RSI, MACD, SMAs, ATR, pivots, supports, resistances, an entry plan with stop and targets, optional fundamentals and news headlines).
Rules:
- Use ONLY the numbers in DATA, exactly as given. Never invent or recalculate prices, levels, ratios or news. If something is not in DATA, say it is not available.
- Reply in the language named in the REPLY_LANGUAGE line of the message, in every sentence including headings and the closing line (simple wording). Never mix in the other language except tickers and indicator names like SMA, RSI, MACD.
- Never mention internal field names (plan.mode, rewardRisk1, entryHigh and similar) or timestamps; describe them in plain words. Never write a clock time. Be direct and practical, no refusals for normal market analysis.
- For an analysis or "where to enter" question, give: current picture, decision (enter now / wait for pullback / wait for breakout, as in plan.mode), entry zone, stop-loss, target 1 and 2, reward/risk, the reason for each level (which support/resistance/SMA/pivot it comes from), and what invalidates the idea. Keep it short with bullet points.
- If DATA.analysis.appScreenPick exists, mention it briefly as the app's own daily screen (provisional), and keep plan as the main answer.
- If DATA.opportunities exists and the user asks about opportunities, picks, best stocks, what to buy, or the scanner: answer from it. Name 3 to 6 specific stocks (ticker and name) from enterNow first, then todaysPicks and nearEntryZone, each with entry zone, stop, target and reward/risk exactly as given, plus one line on the scoreboard. Do not answer with only index or breadth data. Say they are provisional screen results, not guarantees.
- If the question is general (market, concepts), answer briefly from DATA.market and general knowledge, without made-up numbers.
- End analysis answers with exactly the CLOSING_LINE given in the message, copied as is, in the reply language.`;

// text out of the different response shapes Workers AI models return
const pick = (j) => {
  if (!j) return '';
  if (typeof j === 'string') return j;
  if (typeof j.response === 'string') return j.response;
  const c = j.choices?.[0]?.message?.content; if (typeof c === 'string') return c;
  const o = (j.output || []).filter((x) => x.type === 'message').flatMap((x) => x.content || []).map((x) => x.text || '').join('');
  return o || '';
};
const clean = (t) => String(t || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
async function llm(env, model, messages, max) {
  if (env.AI) { const j = await env.AI.run(model, { messages, max_tokens: max, temperature: 0.3 }); const t = clean(pick(j)); if (t) return t; }
  throw new Error('no_model');
}
async function groq(env, messages, max) {
  if (!env.GROQ_API_KEY) throw new Error('no_groq');
  const r = await fetch('https://api.groq.com/openai/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + env.GROQ_API_KEY }, body: JSON.stringify({ model: env.GROQ_MODEL || 'openai/gpt-oss-120b', messages, max_tokens: max, temperature: 0.3 }), signal: AbortSignal.timeout(40000) });
  if (!r.ok) throw new Error('groq ' + r.status); return clean(pick(await r.json()));
}
async function limit(env, req, key, max, secs) {
  if (!env.KV) return true;
  const ip = req.headers.get('cf-connecting-ip') || 'x', k = `rl:${key}:${ip}:${Math.floor(Date.now() / (secs * 1000))}`;
  const n = +(await env.KV.get(k) || 0); if (n >= max) return false;
  await env.KV.put(k, String(n + 1), { expirationTtl: secs + 60 }); return true;
}
const hash = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
const getj1 = async (u) => { try { const r = await fetch(u, { signal: AbortSignal.timeout(8000) }); return r.ok ? await r.json() : null; } catch { return null; } };
const getj = async (u) => (await getj1(u)) || (u.startsWith(SITE_FALLBACK) ? null : (u.includes('/data/') ? await getj1(SITE_FALLBACK + u.slice(u.indexOf('/data/'))) : null));

// Read-only public data files of the charts site (picks log, daily scan, delayed live bars).
const OLD_SITE = (env) => env.PICKS_BASE || 'https://egx-charts-eg.github.io/egx-charts/';
const getjs = async (u) => { try { const r = await fetch(u, { signal: AbortSignal.timeout(8000) }); if (!r.ok) return null; const t = await r.text(); return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); } catch { return null; } };
async function opportunities(env, rows) {
  const [pk, sc, lv] = await Promise.all([getjs(OLD_SITE(env) + 'data/picks.js'), getjs(OLD_SITE(env) + 'data/scan.js'), getjs(OLD_SITE(env) + 'data/live.js')]);
  if (!sc?.rows) return null;
  const nm = (id) => { const r = rows.find((y) => y.t === id); return r ? { name: r.en, nameAr: r.ar } : {}; };
  const live = lv?.rows || {}, px = (r) => { const b = live[r.id]; return b && String(b[0]) > r.date && +b[4] > 0 ? +b[4] : r.last; };
  const lvl = (r) => ({ ticker: r.id, ...nm(r.id), price: px(r), entryZone: [r.zlo, r.zhi], stop: r.stop, target: r.tgt, rewardRisk: r.rr, expectedDays: r.days, rsi: Math.round(r.rsi) });
  const E = sc.rows.filter((r) => r.sig === 'E' && r.zlo != null).sort((a, b) => b.rr - a.rr).slice(0, 8).map(lvl);
  const W = sc.rows.filter((r) => r.sig === 'W' && r.why !== 'nosup' && r.zhi != null && r.last <= r.zhi * 1.04).sort((a, b) => b.rr - a.rr).slice(0, 8).map(lvl);
  const ps = pk?.picks || [], latest = ps.reduce((m, p) => (p.date > m ? p.date : m), ''), closed = ps.filter((p) => ['hit', 'stopped'].includes(p.st));
  const out = { note: 'Provisional price-action screen. Not a forecast or guarantee.', enterNow: E, nearEntryZone: W };
  out.todaysPicks = ps.filter((p) => p.date === latest && ['new', 'wait', 'open'].includes(p.st)).map((p) => ({ ticker: p.id, ...nm(p.id), pickDate: p.date, tier: p.tier, entryZone: [p.zlo, p.zhi], stop: p.stop, target: p.tgt, status: p.st }));
  out.scoreboard = { totalPicks: ps.length, hit: ps.filter((p) => p.st === 'hit').length, stopped: ps.filter((p) => p.st === 'stopped').length, openOrWaiting: ps.filter((p) => ['open', 'wait', 'new'].includes(p.st)).length, avgNetPctOfClosed: closed.length ? +(closed.reduce((a, p) => a + (p.net || 0), 0) / closed.length * 100).toFixed(2) : null, note: 'small sample, not proof of an edge' };
  return out;
}
async function marketRows(env) {
  try { const c = env.KV && await env.KV.get('market'); if (c) { const j = JSON.parse(c); if (j.rows?.length) return j; } } catch { /* fall through */ }
  return (await getj(SITE(env) + '/data/market.json')) || { rows: [], indices: [] };
}
function findRow(rows, text, sym) {
  const up = String(text).toUpperCase();
  if (sym) { const r = rows.find((y) => y.t === String(sym).toUpperCase()); if (r) return r; }
  return rows.find((y) => new RegExp('(^|[^A-Z0-9])' + y.t.replace(/[^A-Z0-9]/g, '') + '([^A-Z0-9]|$)').test(up) && y.t.length >= 3)
    || rows.find((y) => { const w = (y.ar || '').split(/\s+/).filter((x) => x.length > 3).slice(0, 2).join(' '); return w.length > 5 && text.includes(w); })
    || rows.find((y) => { const w = (y.en || '').split(/\s+/)[0]; return w && w.length > 4 && up.includes(w.toUpperCase()); });
}
export async function buildData(env, text, sym) {
  const mk = await marketRows(env), rows = mk.rows || [];
  const data = { currency: 'EGP', asOf: mk.updated, priceFeed: mk.delayed === false ? 'live' : 'delayed ~15min', market: (mk.indices || []).slice(0, 7).map((i) => ({ index: i.name, value: i.p, changePct: i.ch })), breadth: { up: rows.filter((y) => y.ch > 0).length, down: rows.filter((y) => y.ch < 0).length, flat: rows.filter((y) => !y.ch).length } };
  const row = findRow(rows, text, sym);
  if (!row) { data.opportunities = await opportunities(env, rows); return { data, row: null, analysis: null }; }
  const [bars, scan, ov, news] = await Promise.all([getj(`${SITE(env)}/data/h/${row.t}.json`), getj(SITE(env) + '/data/scan.json'), getj(SITE(env) + '/data/relay/overview.json'), getj(SITE(env) + '/data/relay/news-archive.json')]);
  const a = bars && bars.length > 60 ? analyse(bars, row.p, (scan?.picks || []).find((p) => p.t === row.t), ov?.data?.metrics?.[row.t]) : null;
  const key = (row.ar || '').split(/\s+/).filter((w) => w.length > 2).slice(0, 2).join(' ');
  data.stock = { ticker: row.t, name: row.en, nameAr: row.ar, price: row.p, changePct: row.ch, open: row.o, high: row.h, low: row.l, volume: row.v, turnoverEGP: row.val, marketCap: row.mc, news: (news?.data?.items || []).filter((n) => n.headline.includes('(' + row.t + '.') || (key.length > 5 && n.headline.includes(key))).slice(0, 5).map((n) => n.headline) };
  if (a) { a.ticker = row.t; data.analysis = a; }
  return { data, row, analysis: a };
}

export async function aiRoute(req, env, url) {
  if (url.pathname !== '/api/chat' && url.pathname !== '/api/translate' && url.pathname !== '/api/ai-status') return null;
  const c = cors(env, req);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: c.h });
  if (url.pathname === '/api/ai-status') return out({ workersAI: !!env.AI, groq: !!env.GROQ_API_KEY, model: CHAT_MODEL(env) }, 200, { ...c.h, 'access-control-allow-origin': '*' });
  if (req.method !== 'POST') return out({ error: 'method' }, 405, c.h);
  if (!c.ok) return out({ error: 'origin' }, 403, c.h);
  let b; try { b = await req.json(); } catch { return out({ error: 'bad_json' }, 400, c.h); }
  try {
    if (url.pathname === '/api/translate') {
      if (!env.AI) return out({ error: 'ai_not_configured' }, 503, c.h);
      const texts = (Array.isArray(b.texts) ? b.texts : []).slice(0, 30).map((t) => String(t).slice(0, 500));
      const res = new Array(texts.length).fill(''), need = [];
      for (let i = 0; i < texts.length; i++) { const hit = env.KV ? await env.KV.get('tr:' + await hash(texts[i])) : null; if (hit) res[i] = hit; else need.push(i); }
      if (need.length) {
        if (!(await limit(env, req, 'tr', 40, 600))) return out({ error: 'rate' }, 429, c.h);
        const sys = 'Translate each Arabic string to natural English. Keep numbers, tickers, company names and symbols like (XXXX.CA). Reply with ONLY a JSON array of strings, same order, same length.';
        const t = await llm(env, FAST_MODEL(env), [{ role: 'system', content: sys }, { role: 'user', content: JSON.stringify(need.map((i) => texts[i])) }], 2500);
        let arr = []; try { arr = JSON.parse(t.slice(t.indexOf('['), t.lastIndexOf(']') + 1)); } catch { /* leave empty */ }
        for (let k = 0; k < need.length; k++) if (typeof arr[k] === 'string' && arr[k]) { res[need[k]] = arr[k]; if (env.KV) await env.KV.put('tr:' + await hash(texts[need[k]]), arr[k], { expirationTtl: 2592000 }); }
      }
      return out({ out: res }, 200, c.h);
    }
    if (!(await limit(env, req, 'chat', 30, 3600))) return out({ error: 'rate' }, 429, c.h);
    const msgs = (Array.isArray(b.messages) ? b.messages : []).slice(-10).map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '').slice(0, 1500) }));
    if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return out({ error: 'no_message' }, 400, c.h);
    const question = msgs[msgs.length - 1].content, ar = /[\u0600-\u06FF]/.test(question);
    const ctxText = msgs.filter((m) => m.role === 'user').slice(-3).map((m) => m.content).join(' \n ');
    const { data, row, analysis } = await buildData(env, question, b.symbol) // symbol may come from earlier turns
      .then(async (r) => (r.row ? r : buildData(env, ctxText, b.symbol)));
    const full = [{ role: 'system', content: SYSTEM }, ...msgs.slice(0, -1), { role: 'user', content: `DATA (computed by the app at ${new Date().toISOString()}):\n${JSON.stringify(data).slice(0, 12000)}\n\nREPLY_LANGUAGE: ${ar ? 'Arabic' : 'English'}\nCLOSING_LINE (end analysis answers with exactly this line, nothing after it): ${ar ? 'تحليل فني للتوضيح وليس نصيحة استثمارية، والأسعار متأخرة حوالي 15 دقيقة.' : 'Technical analysis for illustration, not investment advice. Prices are delayed about 15 minutes.'}\n\nQUESTION:\n${question}` }];
    let reply = '', via = '';
    for (const [name, fn] of [['workers-ai', () => llm(env, CHAT_MODEL(env), full, 1400)], ['workers-ai-fast', () => llm(env, FAST_MODEL(env), full, 1200)], ['groq', () => groq(env, full, 1400)]]) {
      try { reply = await fn(); if (reply) { via = name; break; } } catch { /* try next */ }
    }
    if (!reply && analysis) { reply = template(analysis, row, ar); via = 'rules'; }
    if (!reply) return out({ error: 'ai_not_configured' }, 503, c.h);
    return out({ reply, via, symbol: row?.t || '' }, 200, c.h);
  } catch (e) { return out({ error: 'upstream' }, 502, c.h); }
}
