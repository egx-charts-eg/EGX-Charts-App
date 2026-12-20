import { useEffect, useState } from 'react'
import { Tx } from './tr'

type Snap<T> = { fetchedAt: string; data: T }
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type A = any
// vendor/partner names never reach the screen (house rule: no source branding for data vendors); links keep their targets
const clean = (x: string) => x.replace(/\s*\(\s*(?:MistNews|EGX Live)[^)]*\)/g, '').replace(/\s*\(\s*عبر[^)]*\)/g, '').replace(/(?:MistNews|EGX Live|eg-borsa)/gi, '').replace(/[ ]{2,}/g, ' ')
// news headlines often end with " - <publisher>"; the neutral source link replaces it
const cut = (x: string) => (x || '').replace(/\s+[-–—]\s+[^-–—]{2,40}$/, '')
// Arabic company names from the snapshot, used when a feed gives an English name in Arabic mode
let _nm: Record<string, { ar?: string }> = {}
export const arName = (sym: string, given: string, lang: string) => lang === 'ar' && !/[\u0600-\u06FF]/.test(given || '') && _nm[sym]?.ar ? _nm[sym].ar! : given
export function useRelay(name: string) {
  const [s, setS] = useState<Snap<A> | null>(null); const [err, setErr] = useState(false)
  useEffect(() => { const q = Math.floor(Date.now() / 600000), pull = (u: string) => fetch(`${u}?${q}`).then(r => { if (!r.ok) throw 0; return r.text() }).then(x => { const j = JSON.parse(clean(x)); if (!j || typeof j !== 'object' || !j.data) throw 0; return x }); pull(`data/${name}.json`).catch(() => pull(`data/relay/${name}.json`)).then(x => { const j = JSON.parse(clean(x)); if (name === 'overview' && j.data?.names) _nm = j.data.names; setS(j) }).catch(() => setErr(true)) }, [name])
  return { s, err }
}
export function useHas(name: string) {
  const [ok, setOk] = useState<boolean | null>(null)
  useEffect(() => { const t = (u: string) => fetch(u).then(r => r.ok ? r.json() : null).then(j => !!j?.data); t(`data/${name}.json`).then(a => a || t(`data/relay/${name}.json`)).then(setOk).catch(() => setOk(false)) }, [name])
  return ok
}
const L = {
  ar: { none: 'البيانات دي مش متاحة دلوقتي. هتظهر في التحديث الجاي.', snap: 'لقطة محدّثة', src: 'المصدر', official: 'رسمي', buy: 'شراء', sell: 'بيع', net: 'الصافي', total: 'إجمالي التداول', trades: 'عدد الصفقات', vol: 'حجم التداول', cos: 'شركات متداولة', up: 'صاعد', dn: 'هابط', fl: 'ثابت', cats: 'فئات المستثمرين', ent: 'أفراد ومؤسسات', nat: 'الجنسيات', share: 'حصة', audit: 'فحص الجودة', score: 'درجة الجودة', news: 'أخبار البورصة', open: 'فتح الخبر', buyNow: 'فرص شراء اليوم', exit: 'إشارات خروج', rej: 'مستبعد من الفحص', entry: 'دخول', stop: 'وقف', t1: 'هدف 1', t2: 'هدف 2', rr: 'عائد/مخاطرة', rr1: 'عائد/مخاطرة للهدف 1', rr2: 'عائد/مخاطرة للهدف 2', plan: 'خطة الخروج', thesis: 'سبب الفرصة', checks: 'الفحوصات', regime: 'حالة السوق', maxRisk: 'أقصى مخاطرة موصى بها', top: 'أفكار جلسة الغد', watch: 'قائمة المراقبة', radar: 'رادار الأخبار', pos: 'أخبار إيجابية', neg: 'أخبار سلبية', mood: 'مزاج السوق', lead: 'قطاعات قائدة', lag: 'قطاعات متأخرة', scen: 'سيناريو الغد', disc: 'تحليل آلي بقواعد وليس نصيحة استثمارية ولا ضمان. الأهداف سيناريوهات سعرية.', tag: 'مصدر هذه الصفحة: لقطة من مصدر شريك، مش بث لحظي.' },
  en: { none: 'This data is not available right now. It will appear on the next refresh.', snap: 'Snapshot updated', src: 'Source', official: 'Official', buy: 'Buy', sell: 'Sell', net: 'Net', total: 'Turnover', trades: 'Trades', vol: 'Volume', cos: 'Traded companies', up: 'Up', dn: 'Down', fl: 'Flat', cats: 'Investor categories', ent: 'Individuals vs institutions', nat: 'Nationalities', share: 'Share', audit: 'Quality checks', score: 'Quality score', news: 'Market news', open: 'Open article', buyNow: 'Buy setups today', exit: 'Exit signals', rej: 'Rejected by the screen', entry: 'Entry', stop: 'Stop', t1: 'Target 1', t2: 'Target 2', rr: 'Reward/risk', rr1: 'Reward/risk to target 1', rr2: 'Reward/risk to target 2', plan: 'Exit plan', thesis: 'Why', checks: 'Checks', regime: 'Market regime', maxRisk: 'Max suggested risk', top: 'Ideas for next session', watch: 'Watchlist', radar: 'News radar', pos: 'Positive news', neg: 'Negative news', mood: 'Market mood', lead: 'Leading sectors', lag: 'Lagging sectors', scen: 'Tomorrow scenario', disc: 'Rule-based automated analysis. Not investment advice, no guarantee. Targets are price scenarios.', tag: 'This page is a snapshot from a partner source, not a live stream.' }
}
const f2 = (n: number | null | undefined) => n == null ? '-' : n.toLocaleString('en-US', { maximumFractionDigits: 2 })
const big = (n: number) => Math.abs(n) >= 1e9 ? (n / 1e9).toFixed(2) + 'B' : Math.abs(n) >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : f2(n)
const when = (iso: string, lang: string) => new Date(iso).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { timeZone: 'Africa/Cairo' })
function Wrap({ name, lang, children }: { name: string; lang: string; children: (d: A, fetchedAt: string) => React.ReactNode }) {
  useRelay('overview'); const { s, err } = useRelay(name); const l = L[lang as 'ar' | 'en']
  if (err) return <div className="card"><p className="mut">{l.none}</p></div>
  if (!s) return <div className="card">...</div>
  return <>{children(s.data, s.fetchedAt)}<p className="note">{l.tag} {l.snap}: {when(s.fetchedAt, lang)}. {l.disc}</p></>
}
const sgn = (n: number) => <b className={n >= 0 ? 'up' : 'dn'} dir="ltr">{n >= 0 ? '+' : ''}{big(n)}</b>

const TODAY = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' })
const hasAr = (lang: string) => lang === 'ar'
const srt = (a: A[]) => a.slice().sort((x: A, y: A) => +new Date(y.publishedAt) - +new Date(x.publishedAt))
async function loadItems(): Promise<A[]> {
  const get = (n: string) => fetch(`data/relay/${n}.json?${Math.floor(Date.now() / 300000)}`).then(r => { if (!r.ok) throw 0; return r.text() }).then(x => JSON.parse(clean(x)))
  try { const r = await fetch(`data/news.json?${Math.floor(Date.now() / 300000)}`); if (r.ok) { const j = JSON.parse(clean(await r.text())); const it = j.items || j.data?.items; if (Array.isArray(it) && it.length) return srt(it) } } catch { /* fall back */ }
  try { const j = await get('news-archive').catch(() => get('news')); return srt(j.data?.items || j.items || []) } catch { return [] }
}
const byStock = (all: A[], t: string, ar: string) => {
  const tk = (n: A) => Array.isArray(n.stocks) && n.stocks.some((x: string) => x.split('.')[0].toUpperCase() === t.toUpperCase())
  const direct = all.filter(tk), key = (ar || '').replace(/[()]/g, '').split(/\s+/).filter(w => w.length > 2).slice(0, 2).join(' ')
  const rest = all.filter(n => !tk(n) && (n.headline.includes('(' + t + '.') || n.headline.includes(t + '.CA') || (key.length > 5 && n.headline.includes(key))))
  return [...direct, ...rest].sort((x, y) => +new Date(y.publishedAt) - +new Date(x.publishedAt))
}
export function useNews() {
  const [items, setItems] = useState<A[] | null>(null)
  useEffect(() => { loadItems().then(setItems) }, [])
  return items
}
export function NewsList({ lang, limit, more, match, title }: { lang: string; limit?: number; more?: () => void; match?: { t: string; ar: string }; title?: string }) {
  const all = useNews(); const l = L[lang as 'ar' | 'en']; const [open, setOpen] = useState<A | null>(null)
  if (!all) return null
  let items = all
  if (match) items = byStock(all, match.t, match.ar)
  const days: Record<string, A[]> = {}; items.slice(0, limit || 400).forEach((n: A) => { (days[TODAY(n.publishedAt)] ||= []).push(n) })
  const today = TODAY(new Date().toISOString())
  const lab = (d: string) => d === today ? (hasAr(lang) ? 'اليوم' : 'Today') : new Date(d + 'T12:00:00').toLocaleDateString(hasAr(lang) ? 'ar-EG' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
  return <div className="card flush"><h2 className="ph">{title || l.news}</h2>
    {!items.length && <p className="empty">{match ? (hasAr(lang) ? 'مفيش إفصاحات رسمية في آخر 30 يوم.' : 'No official disclosures in the last 30 days.') : (hasAr(lang) ? 'مفيش أخبار دلوقتي.' : 'No news right now.')}</p>}
    {Object.entries(days).map(([d, xs]) => <div key={d}><p className="daylab">{lab(d)}</p>{xs.map((n: A) => <a key={n.id} href={n.url} onClick={e => { e.preventDefault(); setOpen(n) }} className="row"><div className="n"><b style={{ whiteSpace: 'normal' }}><Tx lang={lang} text={cut(n.headline)} /></b><small>{n.isOfficial ? l.official + ' · ' : ''}{new Date(n.publishedAt).toLocaleTimeString(hasAr(lang) ? 'ar-EG' : 'en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit' })} · {l.src}</small></div></a>)}</div>)}
    {more && <button className="menu" onClick={more}><span>{hasAr(lang) ? 'كل الأخبار' : 'All news'}</span></button>}
    {open && <NewsReader n={open} lang={lang} close={() => setOpen(null)} />}</div>
}

export function Investors({ lang }: { lang: string }) {
  const l = L[lang as 'ar' | 'en']
  return <Wrap name="investors" lang={lang}>{(d) => { const r = d.investorReport, ls = d.liveSummary, au = d.audit
    // One story, never two. On 2026-12-20 the investor bulletin failed to load: the report carried a failure headline and
    // an empty category list while the session summary underneath carried real buy and sell totals, so the page showed an
    // error above a block of zeros right next to live numbers. When the breakdown is missing the page shows the session
    // numbers it does have and says once that the breakdown is unavailable, and it shows no zeros at all.
    // Main, 2026-12-20 10:55.
    const hasBreakdown = Array.isArray(r.categories) && r.categories.length > 0
    return <>
      {hasBreakdown ? <>
        <div className="card"><h2><Tx lang={lang} text={r.verdict?.headlineAr} /></h2><p className="note" style={{ marginTop: 0 }}><Tx lang={lang} text={r.verdict?.summaryAr} /></p><p className="note">{r.sessionDateLabel} · <a href={r.sourceUrl} target="_blank" rel="noopener noreferrer">{l.src} ↗</a></p></div>
        <div className="card"><h2>{l.cats}</h2>{r.categories.map((c: A) => <div className="lbl" key={c.id}><span><Tx lang={lang} text={c.labelAr} /></span><span><span className={c.direction === 'BUY' ? 'up' : 'dn'}>{c.direction === 'BUY' ? l.buy : l.sell}</span> {sgn(c.netEgp)}</span></div>)}</div>
        <div className="card"><h2>{l.ent}</h2>{r.entityTypes.map((c: A) => <div className="lbl" key={c.id}><span><Tx lang={lang} text={c.labelAr} /> <small className="mut">{l.share} {c.sharePercent}%</small></span>{sgn(c.netEgp)}</div>)}<h2 style={{ marginTop: 14 }}>{l.nat}</h2>{r.nationalities.map((c: A) => <div className="lbl" key={c.id}><span><Tx lang={lang} text={c.labelAr} /> <small className="mut">{l.share} {c.sharePercent}%</small></span>{sgn(c.netEgp)}</div>)}</div>
      </> : <div className="card"><h2>{l.total}</h2><p className="note" style={{ marginTop: 0 }}>{lang === 'ar' ? 'النشرة التفصيلية للمستثمرين مش متاحة النهارده، والأرقام اللي تحت من ملخص الجلسة نفسه.' : 'The detailed investor bulletin is not available today. The numbers below come from the session summary itself.'}</p><p className="note">{r.sessionDateLabel} · <a href={r.sourceUrl} target="_blank" rel="noopener noreferrer">{l.src} ↗</a></p></div>}
      <div className="card"><h2>{l.total}</h2><div className="grid">
        <div className="idx"><small>{l.total}</small><b dir="ltr">{big(ls.turnoverEgp)}</b></div><div className="idx"><small>{l.vol}</small><b dir="ltr">{big(ls.volumeShares)}</b></div><div className="idx"><small>{l.trades}</small><b dir="ltr">{f2(ls.tradesCount)}</b></div><div className="idx"><small>{l.cos}</small><b dir="ltr">{ls.tradedCompanies}</b></div></div>
        <div className="bar"><i style={{ flex: ls.advancers, background: 'var(--up)' }} /><i style={{ flex: ls.unchanged, background: '#94a3b8' }} /><i style={{ flex: ls.decliners, background: 'var(--dn)' }} /></div>
        <div className="grid"><span className="up">{l.up}: {ls.advancers}</span><span className="mut">{l.fl}: {ls.unchanged}</span><span className="dn">{l.dn}: {ls.decliners}</span></div>
        <div className="lbl"><span>{l.buy}</span><b dir="ltr">{big(ls.buyTurnoverEgp)}</b></div><div className="lbl"><span>{l.sell}</span><b dir="ltr">{big(ls.sellTurnoverEgp)}</b></div></div>
      <div className="card"><h2>{l.audit} · {l.score} {au.auditScore}/100</h2><p className="note" style={{ marginTop: 0 }}><Tx lang={lang} text={au.verificationLabelAr} /></p>{au.checks.filter((c: A) => c.status !== 'INFO').map((c: A) => <div className="lbl" key={c.id}><span style={{ flex: 1 }}><Tx lang={lang} text={c.labelAr} /></span><b className={c.status === 'PASS' ? 'up' : 'dn'}>{c.status}</b></div>)}</div></>
  }}</Wrap>
}

function Levels({ a, l }: { a: A; l: typeof L.ar }) {
  return <div className="grid" style={{ marginTop: 8, gridTemplateColumns: 'repeat(auto-fit,minmax(110px,1fr))' }} dir="ltr">
    <div><small className="mut">{l.entry}</small><br /><b>{f2(a.entryLow)}-{f2(a.entryHigh)}</b></div><div><small className="mut">{l.stop}</small><br /><b className="dn">{f2(a.stopLoss)} ({a.stopLossPercent}%)</b></div>
    <div><small className="mut">{l.t1}</small><br /><b className="up">{f2(a.target1)} (+{a.target1Percent}%)</b></div><div><small className="mut">{l.t2}</small><br /><b className="up">{f2(a.target2)} (+{a.target2Percent}%)</b></div>{a.riskRewardT1 != null && <div><small className="mut">{l.rr1}</small><br /><b>{a.riskRewardT1}:1</b></div>}{a.riskRewardT2 != null && <div><small className="mut">{l.rr2}</small><br /><b>{a.riskRewardT2}:1</b></div>}</div>
}

export function Setups({ lang }: { lang: string }) {
  const l = L[lang as 'ar' | 'en']; const [open, setOpen] = useState<string>('')
  return <Wrap name="setups" lang={lang}>{(d) => { const buy: A[] = d.buySetups || [], ex: A[] = d.exitSignals || [], rj: A[] = d.rejectedCandidates || [], rg = d.marketRegime
    return <>
    {rg && <div className="card"><h2>{l.regime}: <Tx lang={lang} text={rg.status} /></h2>{rg.guidanceAr && <p className="note" style={{ marginTop: 0 }}><Tx lang={lang} text={rg.guidanceAr} /></p>}<p className="note">{rg.maxRecommendedRiskPct != null ? l.maxRisk + ': ' + rg.maxRecommendedRiskPct + '% · ' : ''}{d.sessionDateCairo || ''}</p></div>}
    <h2 style={{ fontSize: 15 }}>{l.buyNow} ({buy.length})</h2>
    {!buy.length && <div className="card"><p className="note" style={{ margin: 0 }}>{hasAr(lang) ? 'مفيش فرص شراء النهاردة حسب القواعد.' : 'No buy setups today under the rules.'}</p></div>}
    {buy.map((b: A) => <div className="card" key={b.symbol} onClick={() => setOpen(open === b.symbol ? '' : b.symbol)} style={{ cursor: 'pointer' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}><div><b>{b.symbol}</b> <span className="mut"><Tx lang={lang} text={arName(b.symbol, b.nameAr, lang)} /></span></div><b style={{ color: 'var(--ac)' }}>{b.grade}{b.passedChecks != null ? ' · ' + b.passedChecks + '/' + b.totalChecks : ''}</b></div>
      <div className="note" dir="ltr">{f2(b.referencePrice)} ({b.changePercent}%){b.setupPatternAr ? ' · ' : ''}{b.setupPatternAr && <Tx lang={lang} text={b.setupPatternAr} />}</div><Levels a={b} l={l} />
      {open === b.symbol && <>{b.thesisAr && <p className="note"><b>{l.thesis}:</b> <Tx lang={lang} text={b.thesisAr} /></p>}{b.exitPlanAr && <p className="note"><b>{l.plan}:</b> <Tx lang={lang} text={b.exitPlanAr} /></p>}{b.invalidationAr && <p className="note"><Tx lang={lang} text={b.invalidationAr} /></p>}
        {Array.isArray(b.checks) && b.checks.length > 0 && <div style={{ marginTop: 6 }}><b style={{ fontSize: 13 }}>{l.checks}</b>{b.checks.map((c: A) => <div className="lbl" key={c.id}><span style={{ flex: 1 }}><Tx lang={lang} text={c.labelAr} /></span><span className={c.passed ? 'up' : 'dn'} dir="ltr">{c.valueText}</span></div>)}</div>}</>}</div>)}
    {ex.length > 0 && <><h2 style={{ fontSize: 15 }}>{l.exit} ({ex.length})</h2>
    {ex.map((e: A) => <div className="card" key={e.symbol}><div style={{ display: 'flex', justifyContent: 'space-between' }}><div><b>{e.symbol}</b> <span className="mut"><Tx lang={lang} text={arName(e.symbol, e.nameAr, lang)} /></span></div><b className="dn"><Tx lang={lang} text={e.action} /></b></div>{e.reasonAr && <p className="note"><Tx lang={lang} text={e.reasonAr} /></p>}{e.actionPlanAr && <p className="note"><Tx lang={lang} text={e.actionPlanAr} /></p>}</div>)}</>}
    {rj.length > 0 && <><h2 style={{ fontSize: 15 }}>{l.rej}</h2><div className="card">{rj.map((r: A) => <div className="lbl" key={r.symbol}><span><b>{r.symbol}</b> <small className="mut"><Tx lang={lang} text={r.primaryReasonAr} /></small></span></div>)}</div></>}
    {d.methodologyNoteAr && <p className="note"><Tx lang={lang} text={d.methodologyNoteAr} /></p>}</> }}</Wrap>
}

const num = (v: A): number | undefined => typeof v === 'number' ? v : typeof v?.price === 'number' ? v.price : undefined
export function Tomorrow({ lang }: { lang: string }) {
  const l = L[lang as 'ar' | 'en']; const [open, setOpen] = useState('')
  return <Wrap name="tomorrow" lang={lang}>{(d) => { const m = d.marketSummary || {}, rg = m.marketRegime, ideas: A[] = d.topIdeas || [], wl: A[] = d.watchlistCandidates || [], rd: A[] = d.newsImpactRadar || [], pn: A[] = d.positiveNewsStocks || [], nn: A[] = d.negativeNewsStocks || []
    return <>
    {(m.marketMoodAr || rg) && <div className="card"><h2>{m.marketMoodAr ? <>{l.mood}: <Tx lang={lang} text={m.marketMoodAr} /></> : <>{l.regime}: <Tx lang={lang} text={rg?.status} /></>}</h2>
      {(m.overallGuidanceAr || rg?.guidanceAr) && <p className="note" style={{ marginTop: 0 }}><Tx lang={lang} text={m.overallGuidanceAr || rg?.guidanceAr} /></p>}
      {m.smartMoneySummaryAr && <p className="note"><Tx lang={lang} text={m.smartMoneySummaryAr} /></p>}
      {(m.leadingSectorsAr?.length > 0 || m.laggingSectorsAr?.length > 0) && <p className="note">{m.leadingSectorsAr?.length > 0 && <><b>{l.lead}:</b> <Tx lang={lang} text={m.leadingSectorsAr.join('، ')} /><br /></>}{m.laggingSectorsAr?.length > 0 && <><b>{l.lag}:</b> <Tx lang={lang} text={m.laggingSectorsAr.join('، ')} /></>}</p>}</div>}
    <h2 style={{ fontSize: 15 }}>{l.top} ({ideas.length})</h2>
    {!ideas.length && <div className="card"><p className="note" style={{ margin: 0 }}>{d.emptyIdeasMessageAr ? <Tx lang={lang} text={d.emptyIdeasMessageAr} /> : hasAr(lang) ? 'مفيش أفكار للجلسة الجاية حسب القواعد.' : 'No ideas for the next session under the rules.'}</p></div>}
    {ideas.map((i: A) => { const sl = num(i.stopLoss), t1 = Array.isArray(i.targets) ? i.targets[0] : i.targets?.target1, t2 = Array.isArray(i.targets) ? i.targets[1] : i.targets?.target2, news: A[] = Array.isArray(i.linkedNews) ? i.linkedNews : []
      return <div className="card" key={i.id || i.symbol} onClick={() => setOpen(open === (i.id || i.symbol) ? '' : (i.id || i.symbol))} style={{ cursor: 'pointer' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}><div><b>{i.symbol}</b> <span className="mut"><Tx lang={lang} text={arName(i.symbol, i.companyNameAr, lang)} /></span></div><b className={i.changePercent >= 0 ? 'up' : 'dn'} dir="ltr">{f2(i.currentPrice)} ({i.changePercent}%)</b></div>
      <p className="note">{i.opportunityType ? <Tx lang={lang} text={i.opportunityType} /> : null}{i.expectedDirection ? <> · <Tx lang={lang} text={i.expectedDirection} /></> : null}{i.primaryReasonAr ? <> — <Tx lang={lang} text={i.primaryReasonAr} /></> : null}</p>
      {i.entryZone && i.levelsSufficient !== false && <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(110px,1fr))' }} dir="ltr"><div><small className="mut">{l.entry}</small><br /><b>{f2(i.entryZone.low)}-{f2(i.entryZone.high)}</b></div>{sl != null && <div><small className="mut">{l.stop}</small><br /><b className="dn">{f2(sl)}</b></div>}{t1 != null && <div><small className="mut">{l.t1}</small><br /><b className="up">{f2(t1)}</b></div>}{t2 != null && <div><small className="mut">{l.t2}</small><br /><b className="up">{f2(t2)}</b></div>}</div>}
      {news.length > 0 && <div style={{ marginTop: 6 }}>{news.slice(0, 3).map((n: A, k: number) => <p className="note" key={k} style={{ margin: '2px 0' }}>{n.isOfficial ? l.official + ' · ' : ''}<a href={n.sourceUrl} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}><Tx lang={lang} text={cut(n.title)} /></a></p>)}</div>}
      {open === (i.id || i.symbol) && <>{i.tomorrowScenarioAr && <p className="note"><b>{l.scen}:</b> <Tx lang={lang} text={i.tomorrowScenarioAr} /></p>}{i.technicalSummaryAr && <p className="note"><Tx lang={lang} text={i.technicalSummaryAr} /></p>}{i.smartMoneyFlowNoteAr && <p className="note"><Tx lang={lang} text={i.smartMoneyFlowNoteAr} /></p>}{i.newsVsTechnicalVerdictAr && <p className="note"><Tx lang={lang} text={i.newsVsTechnicalVerdictAr} /></p>}
        {i.confidenceLevel && <p className="note">{hasAr(lang) ? 'الثقة' : 'Confidence'}: <Tx lang={lang} text={i.confidenceLevel} />{Array.isArray(i.confidenceReasonsAr) && i.confidenceReasonsAr.length > 0 && <> · <Tx lang={lang} text={i.confidenceReasonsAr.join('، ')} /></>}</p>}</>}</div> })}
    {wl.length > 0 && <><h2 style={{ fontSize: 15 }}>{l.watch}</h2><div className="card">{wl.map((w: A, k: number) => <div className="lbl" key={w.symbol + k} style={{ display: 'block' }}><span><b>{w.symbol}</b> {w.score != null && <small className="mut" dir="ltr">{w.score}</small>} <small className="mut"><Tx lang={lang} text={w.watchReasonAr || w.noteAr || w.primaryReasonAr || w.reasonAr || ''} /></small></span>
      {w.triggerConditionAr && <p className="note" style={{ margin: '2px 0 6px' }}><Tx lang={lang} text={w.triggerConditionAr} /></p>}{w.linkedNewsTitle && <p className="note" style={{ margin: '0 0 6px' }}><Tx lang={lang} text={cut(w.linkedNewsTitle)} /></p>}</div>)}</div></>}
    {rd.length > 0 && <><h2 style={{ fontSize: 15 }}>{l.radar}</h2><div className="card">{rd.slice(0, 10).map((n: A) => <a key={n.newsId} href={n.sourceUrl} target="_blank" rel="noopener noreferrer" className="row" style={{ textDecoration: 'none', color: 'inherit' }}><div className="n"><b style={{ whiteSpace: 'normal' }}><Tx lang={lang} text={cut(n.title)} /></b><small>{n.impactClassification} · <Tx lang={lang} text={n.materialityLabelAr} /> · {l.src} ↗</small></div></a>)}</div></>}
    {(pn.length > 0 || nn.length > 0) && <div className="card">{pn.length > 0 && <><h2>{l.pos}</h2>{pn.map((n: A, k: number) => <div className="lbl" key={k}><span style={{ flex: 1 }}><b>{n.symbol}</b> <small className="mut"><Tx lang={lang} text={cut(n.headline)} /></small></span></div>)}</>}{nn.length > 0 && <><h2 style={{ marginTop: 12 }}>{l.neg}</h2>{nn.map((n: A, k: number) => <div className="lbl" key={k}><span style={{ flex: 1 }}><b>{n.symbol}</b> <small className="mut"><Tx lang={lang} text={cut(n.headline)} /></small></span></div>)}</>}</div>}
    {d.methodologyDisclaimerAr && <p className="note"><Tx lang={lang} text={d.methodologyDisclaimerAr} /></p>}</> }}</Wrap>
}

export async function stockNews(t: string, ar: string, limit = 5): Promise<{ headline: string; at: string }[]> {
  try {
    const all = await loadItems()
    return byStock(all, t, ar).slice(0, limit).map((n: A) => ({ headline: cut(n.headline), at: TODAY(n.publishedAt) }))
  } catch { return [] }
}

function NewsReader({ n, lang, close }: { n: A; lang: string; close: () => void }) {
  const egx = /(^|\.)egx\.com\.eg/.test(new URL(n.url || '', 'https://x.invalid').hostname), body = ((n.body as string) || '').trim(), sum = ((n.summary as string) || '').trim(), text = body || sum, ar = hasAr(lang), tk0 = Array.isArray(n.stocks) ? (n.stocks as string[]).map(x => x.split('.')[0]) : [], tk = [...new Set([...tk0, ...((n.headline as string).match(/\(([A-Z0-9]{2,6})\.(?:CA|CC)/g) || []).map(x => x.slice(1).split('.')[0])])]
  const at = new Date(n.publishedAt).toLocaleString(ar ? 'ar-EG' : 'en-GB', { timeZone: 'Africa/Cairo', dateStyle: 'full', timeStyle: 'short' })
  useEffect(() => { document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = '' } }, [])
  return <div className="page" style={{ zIndex: 70 }}><div className="topbar"><button className="ib" onClick={close} aria-label="back">{ar ? '→' : '←'}</button><div className="tt"><b>{ar ? 'الخبر' : 'News'}</b><small>{n.isOfficial ? (ar ? 'إفصاح رسمي' : 'Official disclosure') : (ar ? 'خبر' : 'News')}</small></div></div>
    <div className="pad"><div className="card"><h2 style={{ fontSize: '1.15rem', lineHeight: 1.6 }}><Tx lang={lang} text={cut(n.headline)} /></h2>
      <p className="note">{at}</p>
      {tk.length > 0 && <p className="note">{ar ? 'الأسهم المذكورة' : 'Stocks mentioned'}: <b dir="ltr">{tk.join(' · ')}</b></p>}
      {n.sourceName && <p className="note">{ar ? 'المصدر' : 'Source'}: {n.sourceName}</p>}
      {text ? <div className="nbody">{text}</div> : <p className="note">{ar ? 'الخبر ده عنوان إفصاح أو خبر من المصدر. النص الكامل متاح في مركز أخبار البورصة.' : 'This is the headline of the disclosure or news item. The full text is available at the news center.'}</p>}
      {!body && egx && <a className="btn pri" href="https://beta.egx.com.eg/ar/media-center?tab=disclosure" target="_blank" rel="noopener noreferrer" style={{ display: 'inline-block' }}>{ar ? 'فتح مركز أخبار البورصة' : 'Open the EGX news center'}</a>}
      {!egx && n.url && <p className="note"><a href={n.url} target="_blank" rel="noopener noreferrer">{ar ? 'الأصل' : 'Original'}</a></p>}</div></div></div>
}
