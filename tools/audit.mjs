// Daily self-check: every stock in market.json must have price, a daily file and a 15m file; also checks movers freshness.
// Fail-soft: always exits 0, writes public/data/audit.json, prints the problem list. LIVE=1 reads the published site instead of local files.
import fs from 'fs'
const LIVE = process.env.LIVE === '1'
const BASE = 'https://egx-charts-eg.github.io/EGX-Charts-App/data/'
const LOCAL = new URL('../public/data/', import.meta.url)
const rd = async p => { try { if (LIVE) { const r = await fetch(BASE + p); return r.ok ? await r.json() : null } return JSON.parse(fs.readFileSync(new URL(p, LOCAL))) } catch { return null } }
const M = await rd('market.json')
const out = { at: new Date().toISOString(), market: null, noDaily: [], noIntraday: [], shortDaily: [], noPrice: [], movers: {}, problems: [] }
if (!M || !M.rows) { out.problems.push('market.json missing'); } else {
  const ageMin = (Date.now() - Date.parse(M.updated)) / 6e4
  out.market = { rows: M.rows.length, updated: M.updated, ageMin: Math.round(ageMin), hasFlags: M.rows.some(r => r.mv === 1) }
  if (!out.market.hasFlags) out.problems.push('market.json has no mv flags (movers would be empty)')
  const day = M.rows.map(r => r.t)
  const res = await Promise.all(M.rows.map(async r => {
    const [h, i] = await Promise.all([rd('h/' + r.t + '.json'), rd('i/' + r.t + '.json')])
    return { r, h, i }
  }))
  for (const { r, h, i } of res) {
    if (!(r.p > 0)) out.noPrice.push(r.t)
    if (!h || !h.length) out.noDaily.push(r.t); else if (h.length < 20) out.shortDaily.push(r.t + ':' + h.length)
    if (!i || !i.length) out.noIntraday.push(r.t)
  }
  // Daily file vs live price: a file from the wrong series, a stale file or a spliced history must never reach a chart unnoticed.
  out.dailyCheck = { priceMismatch: [], scaleJump: [] }
  for (const { r, h } of res) {
    if (!h || !h.length) continue
    const cl = h[h.length - 1][4]
    if (r.p > 0 && cl > 0 && Math.abs(cl / r.p - 1) > 0.25) out.dailyCheck.priceMismatch.push({ t: r.t, price: r.p, lastBar: cl, traded: r.nt !== 1 && r.v > 0 })
    for (let k = 1; k < h.length; k++) { const q = h[k][4] / h[k - 1][4]; if (q > 3 || q < 1 / 3) { out.dailyCheck.scaleJump.push(r.t + ' ' + new Date(h[k][0] * 1000).toISOString().slice(0, 10)); break } }
  }
  const e = M.rows.filter(r => r.mv === 1).sort((a, b) => b.ch - a.ch)
  const top = [...e.slice(0, 8), ...e.slice(-8)]
  const sessDay = new Date(Date.parse(M.updated) + 72e5).toISOString().slice(0, 10)
  const dayOf = t => new Date(t * 1000 + 72e5).toISOString().slice(0, 10)
  out.movers = { eligible: e.length, gainers: e.slice(0, 8).map(r => r.t + ' ' + r.ch), losers: e.slice(-8).reverse().map(r => r.t + ' ' + r.ch), notTradedToday: M.rows.filter(r => r.nt === 1).length, crossCheck: [] }
  out.hard = []; out.review = []
  for (const x of out.dailyCheck.priceMismatch) (x.traded ? out.hard : out.review).push(x.t + ': daily last bar ' + x.lastBar + ' vs price ' + x.price + ' (over 25% apart)')
  if (out.dailyCheck.scaleJump.length) out.review.push('daily history jumps over 3x in a day (spliced or reset series): ' + out.dailyCheck.scaleJump.join(', '))
  const byT = Object.fromEntries(res.map(x => [x.r.t, x]))
  for (const r of top) {
    const x = byT[r.t]; const i = x.i || [], h = x.h || []
    const todayBars = i.filter(b => dayOf(b[0]) === sessDay)
    const prevBar = [...h].reverse().find(b => dayOf(b[0]) < sessDay)
    if (!todayBars.length) { out.review.push(r.t + ': mover but no 15m bar today (15m file may lag up to 30 min)'); continue }
    if (!prevBar) { out.review.push(r.t + ': no previous daily close to cross-check'); continue }
    const last = todayBars[todayBars.length - 1][4]
    const ch2 = (last / prevBar[4] - 1) * 100
    const diff = Math.abs(ch2 - r.ch)
    out.movers.crossCheck.push({ t: r.t, worker: r.ch, fromBars: +ch2.toFixed(2), last, prev: prevBar[4] })
    const priceOk = Math.abs(last - r.p) <= 0.002 * r.p + 0.001
    if (!priceOk) (r.val >= 1e7 ? out.hard : out.review).push(r.t + ': Worker price ' + r.p + ' vs last 15m trade ' + last)
    else if (diff > 0.3 && r.val >= 1e7) out.hard.push(r.t + ': Worker ' + r.ch + '% vs 15m/daily recompute ' + ch2.toFixed(2) + '% (last ' + last + ', prev ' + prevBar[4] + ')')
  }
  // sanity flags
  const sanity = []
  for (const r of M.rows) {
    if (r.nt !== 1 && r.v === 0) out.zeroVol = (out.zeroVol || 0) + 1
    if (false) out.review.push(r.t + ': zero volume but marked traded')
    // A row that did not trade carries no percent at all: boards.mjs writes ch: null for it, because 0.00 in the file
    // reads as a real unchanged close. This check used to test ch !== 0, so every one of those null rows counted as a
    // wrong number and the self-check went red on correct data (52 rows on 2026-12-07). It now flags a not-traded row
    // that still carries any number, which is the state the data must never be in.
    if (r.nt === 1 && typeof r.ch === 'number') sanity.push(r.t + ': not traded but carries a percent (' + r.ch + ')')
    if (Math.abs(r.ch) > 21 && r.ca !== 1) sanity.push(r.t + ': outlier ' + r.ch + '% without ca flag')
    if (r.h && r.l && (r.p > r.h * 1.0001 || r.p < r.l * 0.9999)) sanity.push(r.t + ': price outside high/low')
  }
  if (sanity.length) out.hard.push(...sanity.slice(0, 20))
  const ntShare = out.movers.notTradedToday / M.rows.length
  const sessionOpen = (() => { const d = new Date(Date.now() + 72e5); const wd = d.getUTCDay(); const m = d.getUTCHours() * 60 + d.getUTCMinutes(); return wd !== 5 && wd !== 6 && m >= 10 * 60 + 30 && m <= 14 * 60 + 30 })()
  if (sessionOpen && ntShare > 0.6) out.hard.push('over 60% of stocks marked not traded during session: feed stale?')
  if (sessionOpen && ageMin > 20) out.hard.push('market.json older than 20 min during session: ' + Math.round(ageMin) + ' min')
  if (out.market && !out.market.hasFlags) out.hard.push('market.json has no mv flags')
  if (e.length < 100) out.hard.push('only ' + e.length + ' stocks eligible for movers')
  // Independent public cross-checks (free, openly reachable, fail-soft)
  out.external = { yahooEGX30: null }
  try {
    const y = await (await fetch('https://query1.finance.yahoo.com/v8/finance/chart/%5ECASE30?range=1d&interval=5m', { headers: { 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(15000) })).json()
    const m = y.chart.result[0].meta
    const ours = (M.indices || []).find(i => /^EGX ?30$/i.test(i.name))
    if (ours && m.regularMarketPrice) {
      const d = Math.abs(ours.p / m.regularMarketPrice - 1) * 100
      out.external.yahooEGX30 = { yahoo: m.regularMarketPrice, ours: ours.p, diffPct: +d.toFixed(3), yahooTime: new Date(m.regularMarketTime * 1000).toISOString() }
      if (d > 0.1) out.review.push('EGX30: Worker ' + ours.p + ' vs Yahoo ' + m.regularMarketPrice + ' (' + d.toFixed(2) + '%)')
    }
  } catch (e) { out.external.yahooEGX30 = { error: String(e.message || e).slice(0, 60) } }
  const NH = await rd('nohist.json')
  const reg = (NH && NH.items) || []
  const expected = new Set(reg.filter(x => x.active).map(x => x.t))
  const bothAll = out.noDaily.filter(t => out.noIntraday.includes(t))
  out.noChartExpected = bothAll.filter(t => expected.has(t))
  out.noChartAtAll = bothAll.filter(t => !expected.has(t))
  out.noHistory = { registered: reg.length, expected: out.noChartExpected.length, list: reg.map(x => x.t + ':' + x.kind + (x.active ? '' : ':NOW_HAS_DATA')) }
  if (out.noChartExpected.length) out.review.push(out.noChartExpected.length + ' confirmed no-history instruments (expected, no bars and no trades anywhere; kept out of picks, setups and screeners): ' + out.noChartExpected.join(' '))
  for (const x of reg.filter(x => !x.active)) out.review.push(x.t + ': registered as no-history but now ' + (x.hasBars ? 'has bars' : 'trades') + ', remove it from tools/nohistory.json')
  if (out.noChartAtAll.length) out.review.push(out.noChartAtAll.length + ' stocks without any chart and not in the no-history registry: ' + out.noChartAtAll.join(' '))
  const noDailyU = out.noDaily.filter(t => !expected.has(t))
  if (out.noPrice.length) out.problems.push('no price: ' + out.noPrice.join(','))
  if (out.noChartAtAll.length > 15) out.problems.push('many stocks without any chart: ' + out.noChartAtAll.length)
  if (noDailyU.length > 40) out.problems.push('daily history missing for ' + noDailyU.length)
}
out.level = out.problems.length || (out.hard || []).length ? 'fail' : (out.review || []).length ? 'review' : 'ok'
if (!LIVE) fs.writeFileSync(new URL('audit.json', LOCAL), JSON.stringify(out))
console.log('LEVEL', out.level, 'HARD:', JSON.stringify(out.hard || []), 'REVIEW:', JSON.stringify(out.review || []))
console.log('EXTERNAL', JSON.stringify(out.external))
console.log(JSON.stringify({ problems: out.problems, market: out.market, noDaily: out.noDaily.length, noIntraday: out.noIntraday.length, noChartAtAll: (out.noChartAtAll || []).length, shortDaily: out.shortDaily.length }))
console.log('NO DAILY:', out.noDaily.join(' '))
console.log('NO 15M:', out.noIntraday.join(' '))
console.log('SHORT (<20 bars):', out.shortDaily.join(' '))
console.log('NO CHART AT ALL (unexpected):', (out.noChartAtAll || []).join(' '))
console.log('NO HISTORY (expected):', (out.noChartExpected || []).join(' '))

if (out.level === 'fail') process.exitCode = 1
