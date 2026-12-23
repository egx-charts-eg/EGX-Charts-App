// EGX Market data API (Cloudflare Worker). The provider is ONE setting: env.DATA_PROVIDER = "delayed" | "egxlive".
// The paid key (env.RAPIDAPI_KEY) lives only here as a secret. The browser only ever calls GET /api/market.
// Output schema is identical for every provider, so the frontend never changes.
const UNIVERSE_URL = 'universe.json'; // bundled list of tickers with Arabic names (see tools/universe.json)

const delayed = {
  live: false,
  async quotes() {
    const cols = ['name','description','close','change','volume','Value.Traded','sector','market_cap_basic','high','low','open'];
    const j = await (await fetch('https://scanner.tradingview.com/egypt/scan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ columns: cols, range: [0, 500] }) })).json();
    return j.data.map(({ d }) => ({ t: d[0], p: d[2], ch: d[3], v: d[4], val: d[5], mc: d[7], h: d[8], l: d[9], o: d[10], sec: d[6], en: d[1] }));
  },
};

// RapidAPI "EGX Live": per-symbol endpoints only (GET /api/price/{symbol}); no bulk quote endpoint is documented.
// So we poll a prioritized "hot set" fast and the rest slowly, within the plan quota (see HOT_* settings).
const egxlive = {
  live: true,
  async quotes(env, ctx) {
    const H = { 'X-RapidAPI-Key': env.RAPIDAPI_KEY, 'X-RapidAPI-Host': env.RAPIDAPI_HOST || 'egx-live.p.rapidapi.com' };
    const base = `https://${H['X-RapidAPI-Host']}`;
    const prev = JSON.parse((await env.KV.get('quotes')) || '{}');
    const symbols = JSON.parse(await env.KV.get('symbols') || '[]');            // all tickers
    const hot = JSON.parse(await env.KV.get('hot') || '[]');                    // EGX30 + users' watchlists
    const budget = +env.REQ_PER_RUN || 10;                                      // requests allowed per cron tick (= rate limit x seconds)
    const order = [...new Set([...hot, ...symbols.sort((a, b) => (prev[a]?.ts || 0) - (prev[b]?.ts || 0))])].slice(0, budget);
    await Promise.all(order.map(async s => {
      const r = await fetch(`${base}/api/price/${s}`, { headers: H }); if (!r.ok) return;
      const q = await r.json(); prev[s] = { ...mapQuote(s, q), ts: Date.now() };
    }));
    await env.KV.put('quotes', JSON.stringify(prev));
    return Object.values(prev);
  },
};
// Field names follow the provider's documented "price" response (latest price, open, high, low, previous close, volume, change); confirm against a real response once the key exists.
const mapQuote = (t, q) => ({ t, p: q.price ?? q.last, o: q.open, h: q.high, l: q.low, v: q.volume, ch: q.change_pct ?? (q.prev_close ? (100 * (q.price - q.prev_close)) / q.prev_close : 0) });


// Partner relay (owner OK relayed by our user): ONE server-side fetch of the partner's public /api/market/overview, cached for all users.
// Never exposes keys (none are used). Fails soft: any error, bad row or END_OF_DAY status falls back to the delayed feed.
const RELAY_BASE = 'https://eg-borsa.ai.studio';
const relay = {
  live: true,
  async quotes(env) {
    if (env.RELAY_ENABLED === '0') throw new Error('relay off');
    const r = await fetch(`${env.RELAY_BASE || RELAY_BASE}/api/market/overview`, { headers: { 'user-agent': 'TradinGo-EGX-Charts/1.0 (server cache, 1 fetch/min)', accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error('relay HTTP ' + r.status);
    const j = await r.json(); const asOf = Date.now();
    relay.lastIdx = (j.indices || []).filter(i => i && i.value > 0).map(i => ({ t: i.symbol, name: IDX_NAME[i.symbol] || i.symbol, p: i.value, ch: i.changePercent }));
    const rows = (j.quotes || []).filter(q => q.instrumentType === 'stock' && q.validity === 'VALID' && q.price > 0 && q.previousClose > 0 && Math.abs(q.price / q.previousClose - 1) <= 0.105)
      .map(q => ({ t: q.symbol, p: q.price, ch: q.changePercent, v: q.volume, val: q.turnoverEgp, mc: q.marketCapEgp, h: q.high, l: q.low, o: q.open, en: q.nameEn, ar: q.nameAr, secAr: q.sectorAr, src: 'relay', asOf, status: q.dataStatus }));
    if (rows.length < 100) throw new Error('relay too few rows');
    relay.live = rows.some(r => r.status && r.status !== 'END_OF_DAY');   // closed market = not live, so the UI shows the right label
    return rows;
  },
};
// Indices in the same shape as the static data/market.json ({t, name, p, ch}) so the app never sees a different schema.
const IDX_NAME = { EGX30: 'EGX30', EGX70EWI: 'EGX70 EWI', EGX100EWI: 'EGX100 EWI', SHARIAH: 'EGX33 Shariah', EGX30CAPPED: 'EGX30 Capped', 'EGX35-LV': 'EGX35 LV', TAMAYUZ: 'Tamayuz' };
async function tvIndices() {
  const j = await (await fetch('https://scanner.tradingview.com/egypt/scan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ symbols: { tickers: ['EGX:EGX30', 'EGX:EGX70EWI', 'EGX:EGX100EWI', 'EGX:EGX33'] }, columns: ['name', 'description', 'close', 'change'] }), signal: AbortSignal.timeout(8000) })).json();
  return j.data.map(({ d }) => ({ t: d[0], name: d[1], p: d[2], ch: d[3] }));
}
const PASS = { investors: 'investor-stats', news: 'live-news', setups: 'daily-setups', tomorrow: 'tomorrow-ideas' };
import { refresh } from './combiner.mjs';
import { inSession, levelsFromPicks, picksSession, detect, alertBody, alertSubject } from './alerts.mjs';
import { aiRoute } from './ai.mjs';
const providers = { delayed, egxlive, relay };
// One KV write a minute at most for the market cache, shared by every isolate that serves it.
let lastMarketPut = 0

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const ai = await aiRoute(req, env, url); if (ai) return ai;
    const m = url.pathname.match(/^\/api\/relay\/(investors|news|setups|tomorrow)$/);
    if (m) { // cached passthrough of the partner's read endpoints: one fetch per TTL for all users
      const key = 'relay:' + m[1], hit = await env.KV.get(key), ttl = m[1] === 'news' ? 120 : 300;
      if (hit) { const c = JSON.parse(hit); if (Date.now() - Date.parse(c.fetchedAt) < ttl * 1000) return json(c); }
      try { const r = await fetch(`${env.RELAY_BASE || RELAY_BASE}/api/market/${PASS[m[1]]}`, { headers: { 'user-agent': 'TradinGo-EGX-Charts/1.0' }, signal: AbortSignal.timeout(8000) }); if (!r.ok) throw 0; const b = { fetchedAt: new Date().toISOString(), data: await r.json() }; await env.KV.put(key, JSON.stringify(b)); return json(b); }
      catch { return hit ? json(JSON.parse(hit)) : new Response('unavailable', { status: 502 }); }
    }
    if (url.pathname === '/api/alerts/status') {
      // The last pass, whatever it decided. Read-only and public for the same reason as the outbox: it names counts and a
      // timestamp, nothing that is not already on the site.
      const last = (await env.KV.get('alerts:last')) || 'null'
      return json({ last: JSON.parse(last), at: new Date().toISOString() })
    }
    if (url.pathname === '/api/alerts/pending') {
      // What the fallback relay should carry: events whose single delivery record is not 'email', plus records stuck in
      // 'sending' past a three minute grace, which is the only way a killed worker can hide an undelivered alert.
      const ob = JSON.parse((await env.KV.get('alerts:outbox')) || '[]')
      const nowMs = Date.now()
      const pending = ob.filter((e) => {
        const d = e.delivered || {}
        if (d.state === 'email') return false
        if (d.state === 'sending' && nowMs - Date.parse(d.at || 0) < 180e3) return false
        return true
      })
      return json({ events: pending, at: new Date().toISOString() })
    }
    if (url.pathname === '/api/alerts/outbox') {
      // The sender's read. Read-only and safe to serve: every field in it is already public on the site, the levels are in
      // data/picks.json and the prices are in data/market.json. A token is still honoured when one is configured, so the
      // endpoint can be closed later without a code change, but the default is open because a credential here would buy
      // nothing except a second place for it to leak from. Main, 2026-12-18 11:34.
      if (env.ALERT_READ_TOKEN && req.headers.get('x-alert-token') !== env.ALERT_READ_TOKEN) return new Response('forbidden', { status: 403 })
      const ob = (await env.KV.get('alerts:outbox')) || '[]'
      return json({ events: JSON.parse(ob), at: new Date().toISOString() })
    }
    if (url.pathname !== '/api/market') return new Response('not found', { status: 404 });
    // Overlay held, 2026-12-23. The page puts the feed's price on every row and recomputes the percent in the browser
    // against the basis in prevclose.json, and the pipeline has not rolled that basis: today's price divided by Monday's
    // close put CRST at -6.05 in the losers while the exchange had it up on the day. No build can deploy a fix while the
    // gate holds the publish, so the honest state is the last published close with its own percents rather than today's
    // prices divided by a basis we cannot confirm. Set OVERLAY_OFF to empty rows for the session; revert this commit to
    // bring the live prices back. Main's instruction, 2026-12-23 10:31.
    if (env.OVERLAY_OFF !== '0') return json({ updated: new Date().toISOString(), delayed: true, liveCount: 0, indices: [], rows: [] });
    const cached = await env.KV.get('market'); const ttl = +env.CACHE_SECONDS || 5;
    if (cached) { const c = JSON.parse(cached); if (Date.now() - Date.parse(c.updated) < ttl * 1000) return json(c); }
    if ((env.DATA_PROVIDER || 'delayed') === 'combined') {
      // combined: delayed baseline for all stocks + live quotes for the hot set within each provider's quota (see combiner.mjs)
      const universe = JSON.parse(await env.KV.get('symbols') || '[]'), hot = JSON.parse(await env.KV.get('hot') || '[]');
      const st = JSON.parse(await env.KV.get('combiner') || '{}');
      const r = await refresh({ env, state: st, universe, hot });
      await env.KV.put('combiner', JSON.stringify(r.state));
      let indices = []; try { indices = await tvIndices(); } catch {}
      const body = { updated: new Date().toISOString(), delayed: r.liveCount === 0, liveCount: r.liveCount, indices, rows: Object.entries(r.state.table).map(([t, x]) => ({ t, ...x })) };
      await env.KV.put('market', JSON.stringify(body)); return json(body);
    }
    let p = providers[env.DATA_PROVIDER || 'delayed'], rows;
    try { rows = await p.quotes(env, ctx); } catch { p = delayed; rows = await p.quotes(env, ctx); }   // fallback to the delayed feed
    let indices = p === relay && relay.lastIdx?.length ? relay.lastIdx : [];
    if (!indices.length) { try { indices = await tvIndices(); } catch { indices = []; } }
    const body = { updated: new Date().toISOString(), delayed: !p.live, indices, rows };
    // The KV write is what costs: a write on every request whose cache is older than the TTL spends the day's free
    // allowance on page views. The body is still fresh for every caller; only the stored copy is throttled to one write
    // a minute, which is enough for a cache that exists to survive a cold start. Main raised the KV budget on
    // 2026-12-20 after the account hit half its daily allowance by 13:03.
    // A cold start has no stored copy, so the first request writes one and serves it. A write that fails - the daily
    // allowance reached, KV unhappy - must not turn into an empty response: the body is already built, so it is served and
    // the failure is logged. Main, 2026-12-20 13:05.
    if (Date.now() - lastMarketPut > 60000) { lastMarketPut = Date.now(); try { await env.KV.put('market', JSON.stringify(body)); } catch (e) { console.log('market cache write skipped:', String(e && e.message || e)) } }
    return json(body);
  },
  // The alert cron. Detection only: the crossing is recorded in KV, and the sender reads it from /api/alerts/outbox.
  // Nothing here sends mail, because a Worker cannot. Main, 2026-12-18.
  async scheduled(_e, env, ctx) { ctx.waitUntil(runAlerts(env)) },
};
// The alert pass: level table from the published picks file, prices from the same provider the API serves, the previous
// prices and the quieting table from KV, and a crossing written to an outbox the sender polls. A first read of the session
// stores positions and emits nothing; a crossing already recorded for this session never emits again.
const LEVELS_URL = 'https://egx-charts-eg.github.io/EGX-Charts-App/data/picks.json'
async function runAlerts(env) {
  const now = Date.now(), sess = inSession(new Date(now))
  // Every pass leaves a stamp, inside the window or not, so 'quiet' can be told apart from 'not running'. Main, 2026-12-20.
  const stamp = { at: new Date(now).toISOString(), cairo: sess.hm, session: sess.session, open: sess.open }
  if (!sess.open) { await env.KV.put('alerts:last', JSON.stringify({ ...stamp, skipped: 'outside session' })); return { skipped: 'outside session', cairo: sess.hm } }
  // A FRESHNESS GATE in front of everything else. On 2026-12-20 the alert path fired a crossing on levels from a picks file
  // last written on 16 December, because the pipeline that refreshes it was the same one the movers gate was blocking: a
  // stale pipeline does not only make the page look old, it makes the alerts wrong in a way nobody can see. A level is only
  // actionable if the levels and the basis it is compared against are both today's session, so if either is not, nothing
  // fires and the reason is recorded. Main, 2026-12-20 10:24.
  let levels = null, picksAt = null
  try { const c = JSON.parse((await env.KV.get('alerts:levels')) || 'null'); if (c && now - c.at < 300e3) { levels = c.levels; picksAt = c.picksAt } } catch {}
  if (!levels) {
    const j = await (await fetch(LEVELS_URL, { cf: { cacheTtl: 120 } })).json()
    levels = levelsFromPicks(j)
    picksAt = picksSession(j)
    await env.KV.put('alerts:levels', JSON.stringify({ at: now, levels, picksAt }))
  }
  const basisSession = await (async () => {
    try { const c = JSON.parse((await env.KV.get('alerts:basis')) || 'null'); if (c && now - c.at < 300e3) return c.session } catch {}
    try {
      const j = await (await fetch('https://egx-charts-eg.github.io/EGX-Charts-App/data/prevclose.json', { cf: { cacheTtl: 120 } })).json()
      // The file's own session is the session it PRICES (today); the closes inside come from the session it names in
      // basisFrom. The alert needs the second one: the basis must be the last completed session, which on a Sunday is
      // Thursday. Reading .session here made a correct basis look one session too new. Main, 2026-12-20 10:40.
      const from = (j.basisFrom && (j.basisFrom.settled && j.basisFrom.settled.session || j.basisFrom.session)) || j.session || null
      await env.KV.put('alerts:basis', JSON.stringify({ at: now, session: from }))
      return from
    } catch { return null }
  })()
  // Three separate dates, because they are three different questions. Main corrected this on 2026-12-20: the basis is the
  // previous COMPLETED session's close, so on a Sunday a basis dated Thursday is right and a basis dated today would be
  // wrong. The levels must have been scanned from data that includes that same completed session. The crossing price must
  // be today's print, and detect() already refuses to compare against a previous price from another session.
  const cairoDay = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date(ms))
  const prevSession = (() => {
    for (let i = 1; i <= 5; i++) {
      const ms = now - i * 864e5
      const d = cairoDay(ms)
      const wd = new Date(d + 'T12:00:00Z').getUTCDay()          // 0 Sunday .. 6 Saturday
      if (wd >= 0 && wd <= 4) return d                            // the exchange trades Sunday to Thursday
    }
    return null
  })()
  const stale = []
  if (basisSession !== prevSession) stale.push('basis dated ' + (basisSession || 'unknown') + ' while the last completed session is ' + (prevSession || 'unknown'))
  if (!picksAt || (prevSession && picksAt < prevSession)) stale.push('levels scanned ' + (picksAt || 'unknown') + ', before the last completed session ' + (prevSession || 'unknown'))
  if (stale.length) {
    await env.KV.put('alerts:last', JSON.stringify({ ...stamp, suppressed: stale.join('; '), levels: levels.length, basisSession, picksAt, prevSession }))
    return { session: sess.session, suppressed: stale.join('; ') }
  }
  const p = providers[env.DATA_PROVIDER || 'delayed']
  let rows = []
  try { rows = await p.quotes(env) } catch { try { rows = await providers.delayed.quotes() } catch {} }
  const prices = {}, quoteAt = {}
  for (const r of rows) if (r && r.t && Number(r.p) > 0) { prices[r.t] = Number(r.p); if (r.asOf) quoteAt[r.t] = r.asOf; }
  let st = {}
  try { st = JSON.parse((await env.KV.get('alerts:state')) || '{}') } catch {}
  const same = st.session === sess.session
  const r = detect({ levels, prices, prev: same ? (st.last || {}) : {}, quiet: same ? (st.quiet || {}) : {}, session: sess.session, now })
  const fresh = []
  for (const e of r.events) {
    const key = 'alerts:seen:' + e.key
    if (await env.KV.get(key)) continue
    await env.KV.put(key, '1', { expirationTtl: 172800 })
    fresh.push({ ...e, subject: alertSubject(e), body: alertBody(e, ''), cairo: sess.hm, picksAt })
  }
  // Write the state only when it moved. A quiet pass used to rewrite the whole previous-price table every tick, which is
  // the largest single KV cost in the alert path and buys nothing: an unchanged table is the same table. Main, 2026-12-20.
  const nextState = JSON.stringify({ session: sess.session, last: r.nextPrev, quiet: r.nextQuiet })
  if (nextState !== JSON.stringify({ session: st.session, last: st.last || {}, quiet: st.quiet || {} })) await env.KV.put('alerts:state', nextState)
  // A quiet pass stamps too, otherwise the last visible state is whatever the last event or suppression wrote, and a quiet
  // market is indistinguishable from a cron that stopped: on 2026-12-20 the status sat four minutes stale for exactly this.
  if (!fresh.length || env.ALERT_DRY_RUN === '1') {
    const quiet = { session: sess.session, levels: levels.length, covered: Object.keys(prices).length, events: 0, dry: env.ALERT_DRY_RUN === '1', basisSession, picksAt, prevSession }
    // A quiet pass still stamps, so a stopped cron can be told from a quiet market, but once every five minutes is enough
    // for that and a stamp per tick was a write per tick. Main, 2026-12-20.
    let prevLast = null
    try { prevLast = JSON.parse((await env.KV.get('alerts:last')) || 'null') } catch {}
    const prevAt = prevLast && prevLast.at ? Date.parse(prevLast.at) : 0
    if (!prevAt || now - prevAt > 300000) await env.KV.put('alerts:last', JSON.stringify({ ...stamp, ...quiet }))
    return quiet
  }
  // ONE delivery record per event, not one per route. The record is created with the event and advanced in place:
  // queued -> sending -> email, or back to queued with the error when the send fails. The relay reads the same record
  // through /api/alerts/pending, so the two routes cannot disagree about whether an event has been delivered.
  const at = new Date(now).toISOString()
  // The Arabic name lives in names.json, not in the picks file, so the first alert of the session went out nameless. Read
  // it once an hour and keep it in KV. Main, 2026-12-20 10:24.
  const names = await (async () => {
    try { const c = JSON.parse((await env.KV.get('alerts:names')) || 'null'); if (c && now - c.at < 3600e3) return c.map } catch {}
    try {
      const j = await (await fetch('https://egx-charts-eg.github.io/EGX-Charts-App/data/names.json', { cf: { cacheTtl: 600 } })).json()
      const map = {}
      for (const r of (Array.isArray(j) ? j : [])) if (r && r.t) map[r.t] = r.ar || ''
      if (typeof j === 'object' && !Array.isArray(j)) for (const k of Object.keys(j)) if (j[k] && j[k].ar) map[k] = j[k].ar
      await env.KV.put('alerts:names', JSON.stringify({ at: now, map }))
      return map
    } catch { return {} }
  })()
  const withName = fresh.map((e) => ({
    ...e,
    nameAr: (levels.find((l) => l.t === e.t) || {}).nameAr || names[e.t] || '',
    quoteAt: quoteAt[e.t] || null,   // when the worker fetched the price it compared, so the quote's age is on the record
    detectedAt: at,
    delivered: { state: 'queued', at, attempts: 0 },
  }))
  let ob = []
  try { ob = JSON.parse((await env.KV.get('alerts:outbox')) || '[]') } catch {}
  const next = [...ob, ...withName].slice(-200)
  await env.KV.put('alerts:outbox', JSON.stringify(next))

  // Marked sending BEFORE the send, so a worker killed mid-send leaves a record that says so rather than one that claims
  // nothing happened. A record stuck in sending is treated as still owed by the relay after a three minute grace.
  for (const e of withName) { e.delivered = { state: 'sending', at: new Date().toISOString(), attempts: 1 } }
  await env.KV.put('alerts:outbox', JSON.stringify(next))

  let emailed = 0, failed = 0
  if (env.RESEND_API_KEY) {
    const from = env.ALERT_FROM || 'onboarding@resend.dev'
    const to = env.ALERT_TO || 'g9mqqm@mail.instinct.com'
    for (const e of withName) {
      try {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json' },
          body: JSON.stringify({ from, to: [to], subject: alertSubject(e), text: alertBody(e, e.nameAr) }),
        })
        const body = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error('resend HTTP ' + res.status + ' ' + String(body.message || body.name || '').slice(0, 80))
        e.delivered = { state: 'email', at: new Date().toISOString(), attempts: 1, provider: 'resend', id: String(body.id || '') }
        emailed++
      } catch (err) {
        // Back to queued, with the error kept: the relay will carry it, and the record still says the email did not.
        e.delivered = { state: 'queued', at: new Date().toISOString(), attempts: 1, error: String((err && err.message) || err).slice(0, 120) }
        failed++
      }
    }
  } else {
    for (const e of withName) e.delivered = { state: 'queued', at: new Date().toISOString(), attempts: 0, error: 'no_resend_key' }
  }
  // One write at the end, keyed on the event key, so a concurrent tick that appended its own event does not lose it.
  const byKey = new Map(withName.map((e) => [e.key, e]))
  const all = JSON.parse((await env.KV.get('alerts:outbox')) || '[]')
  await env.KV.put('alerts:outbox', JSON.stringify(all.map((e) => byKey.get(e.key) || e).slice(-200)))
  const result = { session: sess.session, levels: levels.length, covered: Object.keys(prices).length, events: fresh.length, emailed, failed, dry: false }
  await env.KV.put('alerts:last', JSON.stringify({ ...stamp, ...result }))
  return result
}
const json = (o) => new Response(JSON.stringify(o), { headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=3' } });
