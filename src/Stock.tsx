
import { useEffect, useMemo, useState } from 'react'
import { read, type Bar } from './ind'
import { NewsList } from './Relay'
import { StatsBox } from './Old'
import { ChartBox } from './ChartBox'
import { Pill, big, fmt, fmtP, nm, type Alert, type Pick, type Profile, type Row, type Trade } from './util'

type NH = { t: string; isin: string; kind: string; ref: number | null; active: boolean }
type M = { pe?: number; pb?: number; eps?: number; roe?: number; dy?: number; de?: number; pw?: number | null; pm?: number | null; py?: number | null; at?: string; src?: string }
const X = {
  ar: { back: 'رجوع', overview: 'نظرة عامة', levels: 'المستويات', fund: 'الأساسي', act: 'تنبيه وصفقة', trend: 'الاتجاه', up: 'صاعد', down: 'هابط', side: 'عرضي', mom: 'الزخم', hot: 'تشبع شرائي', cold: 'تشبع بيعي', pos: 'إيجابي', neg: 'سلبي', neutral: 'محايد', vol: 'إشارة الحجم', high: 'مرتفع', normal: 'عادي', low: 'ضعيف', vs: 'مقارنة بمتوسط 20 يوم', atr: 'التذبذب ATR(14)', macdL: 'مؤشر MACD', hist: 'هيستوجرام', pivots: 'نقاط المحور (من آخر جلسة)', sup: 'دعوم', res: 'مقاومات', r52: 'مدى 52 أسبوع', d: 'يومي', w: 'أسبوعي', ind: 'المؤشرات', levelsBtn: 'مستويات', volume: 'حجم', keyStats: 'بيانات رئيسية', pe: 'مكرر الربحية P/E', pb: 'مكرر القيمة الدفترية P/B', eps: 'ربحية السهم EPS', roe: 'العائد على حقوق الملكية', dy: 'عائد التوزيعات', de: 'الدين/حقوق الملكية', perf: 'الأداء', pw: 'أسبوع', pm: 'شهر', py: 'منذ بداية السنة', asOf: 'بتاريخ', noFund: 'بيانات أساسية غير متاحة لهذا السهم حاليا.', desc: 'قراءة وصفية للمؤشرات، مش توصية ولا توقع.', sig: 'خط الإشارة', line: 'خط MACD', ent: 'منطقة الدخول', tradeLv: 'مستويات الصفقة المقترحة', noPick: 'السهم مش في فلتر الفرص حاليا، فمفيش مستويات صفقة.', delayed: 'متأخر ~15 دقيقة', boardPrice: 'سعر قوائم البورصة', readW: 'قُرئ', feedNote: 'الشارت والشمعة من المصدر المتأخر، والسعر والنسبة وبيانات اليوم فوق من قوائم البورصة نفسها، وكل واحد جنبه وقت قراءته. الاتنين ممكن يختلفوا داخل الجلسة.', bars: 'آخر شمعة يومية', intraday: 'الإطارات اللحظية (1د/5د/1س) بتتفعل مع المصدر اللحظي.', range: 'نطاق اليوم', liq: 'السيولة', nobars: 'مفيش بيانات تاريخية لهذا السهم، بس الأسعار والبيانات الأساسية شغالة.' },
  en: { back: 'Back', overview: 'Overview', levels: 'Levels', fund: 'Fundamentals', act: 'Alert & trade', trend: 'Trend', up: 'Up', down: 'Down', side: 'Sideways', mom: 'Momentum', hot: 'Overbought', cold: 'Oversold', pos: 'Positive', neg: 'Negative', neutral: 'Neutral', vol: 'Volume signal', high: 'High', normal: 'Normal', low: 'Weak', vs: 'vs 20-day average', atr: 'Volatility ATR(14)', macdL: 'MACD', hist: 'Histogram', pivots: 'Pivot points (last session)', sup: 'Supports', res: 'Resistances', r52: '52-week range', d: 'Daily', w: 'Weekly', ind: 'Indicators', levelsBtn: 'Levels', volume: 'Volume', keyStats: 'Key stats', pe: 'P/E', pb: 'P/B', eps: 'EPS', roe: 'Return on equity', dy: 'Dividend yield', de: 'Debt / equity', perf: 'Performance', pw: 'Week', pm: 'Month', py: 'Year to date', asOf: 'As of', noFund: 'No fundamentals available for this stock yet.', desc: 'A plain reading of the indicators. Not a recommendation or forecast.', sig: 'Signal', line: 'MACD line', ent: 'Entry zone', tradeLv: 'Suggested trade levels', noPick: 'This stock is not in the current screen, so there are no trade levels.', delayed: 'Delayed ~15 min', boardPrice: 'Exchange board price', readW: 'read', feedNote: 'The chart and its candle come from the delayed feed. The price, the percent and the day stats above come from the exchange board itself, and each carries the time it was read. Within a session the two can differ.', bars: 'Last daily bar', intraday: 'Intraday timeframes (1m/5m/1h) turn on with the live source.', range: 'Day range', liq: 'Turnover', nobars: 'No price history for this stock; prices and fundamentals still work.' }
}

// A corporate action rebases the price. The chart, the candle percent and every indicator have to run on
// the adjusted series, otherwise a stock that split reads as a downtrend, oversold, with a huge daily loss.
const adjBars = (b: Bar[] | null, ca: { factor?: number; effective?: string } | null): Bar[] | null => {
  if (!Array.isArray(b) || !ca || !(Number(ca.factor) > 0) || !ca.effective) return b
  const eff = Date.parse(ca.effective + 'T00:00:00+02:00') / 1000
  if (!isFinite(eff)) return b
  const f = Number(ca.factor)
  return b.map(x => x[0] < eff ? [x[0], x[1] * f, x[2] * f, x[3] * f, x[4] * f, x[5]] : x)
}

const CAT: Record<string, string> = { 'rights issue': 'اكتتاب حقوق أولوية', split: 'تجزئة أسهم', 'stock split': 'تجزئة أسهم', bonus: 'أسهم مجانية', 'bonus issue': 'أسهم مجانية', consolidation: 'تجميع أسهم', 'reverse split': 'تجميع أسهم' }

export function Detail({ updated, r, t, lang, close, addTrade, addAlert, fav, toggleFav, askAi }: { updated?: string; askAi: (s: string, auto?: boolean) => void; r: Row; t: Record<string, string>; lang: string; close: () => void; addTrade: (x: Trade) => void; addAlert: (a: Alert) => void; fav: boolean; toggleFav: () => void }) {
  const x = X[lang as 'ar' | 'en']; const [tab, setTab] = useState('overview')
  const [bars, setBars] = useState<Bar[] | null | undefined>(undefined)
  const [ca, setCa] = useState<{ factor?: number; effective?: string; type?: string; source?: string } | null>(null)
  const [prof, setProf] = useState<Profile | null>(null)
  const [pk, setPk] = useState<Pick | null>(null); const [met, setMet] = useState<M | null>(null)
  const [nh, setNh] = useState<NH | null | undefined>(undefined)
  const [boardAt, setBoardAt] = useState<string | null>(null)
  const [barsAt, setBarsAt] = useState<string | null>(null)
  const [hv, setHv] = useState<{ p: number; ch: number } | null>(null)
  useEffect(() => { setHv(null) }, [r.t])
  const [ap, setAp] = useState(''); const [qty, setQty] = useState(''); const [bp, setBp] = useState('')
  useEffect(() => { document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = '' } }, [])
  useEffect(() => {
    setNh(undefined); fetch('data/nohist.json').then(q => q.ok ? q.json() : null).then(j => setNh((j?.items as NH[] | undefined)?.find(i => i.t === r.t) || null)).catch(() => setNh(null))
    setBars(undefined); setCa(null); setPk(null); setMet(null); setProf(r.profile || null); setBarsAt(null)
    if (!r.profile) fetch(`data/profile/${r.t}.json`).then(q => q.ok ? q.json() : null).then(j => j && typeof j === 'object' && setProf((j.profile || j) as Profile)).catch(() => {})
    Promise.all([fetch(`data/h/${r.t}.json`).then(q => q.ok ? q.json() : null), fetch('data/prevclose.json').then(q => q.ok ? q.json() : null)]).then(([b, pc]) => { const m = pc && pc.caMeta ? pc.caMeta[r.t] : null; setCa(m || null); setBars(adjBars(b, m)); setBoardAt(r.boardAt || null); setBarsAt(new Date().toISOString()) }).catch(() => setBars(null))
    fetch('data/scan.json').then(q => q.json()).then(s => setPk((s.picks as Pick[]).find(p => p.t === r.t) || null)).catch(() => {})
    fetch('data/metrics.json').then(q => q.ok ? q.json() : null).then(o => o?.metrics ? { m: o.metrics[r.t] || null, src: o.source as string | undefined, at: o.asOf as string | undefined } : null).catch(() => null).then(own => { if (own) { setMet(own.m ? { ...own.m, src: own.src, at: own.at } : null); return }
      fetch('data/relay/overview.json').then(q => q.ok ? q.json() : null).then(o => setMet(o?.data?.metrics?.[r.t] || null)).catch(() => {}) })
  }, [r.t])
  const bad = r.chartWarn === 'mismatch'
  const rd = useMemo(() => !bad && bars && bars.length > 60 ? read(bars) : null, [bars, bad])
  const emptyBars = bars !== undefined && (!bars || !bars.length)
  if ((r as unknown as { susp?: number }).susp === 1) return <div className="page"><div className="topbar">
    <button className="ib" onClick={close} aria-label="back">{lang === 'ar' ? '→' : '←'}</button>
    <div className="tt"><b>{r.t}</b><small>{nm(r, lang)}</small></div>
    <button className={'ib' + (fav ? ' on' : '')} onClick={toggleFav} aria-label="favorite">{fav ? '★' : '☆'}</button></div>
    <div className="pad stk"><div className="card">
      <h2>{lang === 'ar' ? 'السهم موقوف عن التداول' : 'Suspended from trading'}</h2>
      <p className="note" style={{ marginTop: 0 }}>{lang === 'ar' ? 'مفيش تداول مسجل على السهم ده، والحالة متسجلة من سجل البورصة مش من تقديرنا.' : 'There is no recorded trading on this stock. The state comes from the exchange record, not from our own reading.'}</p>
      <div className="lbl"><span className="mut">{lang === 'ar' ? 'الاسم' : 'Name'}</span><b>{nm(r, lang)}</b></div>
      <div className="lbl"><span className="mut">{lang === 'ar' ? 'الرمز' : 'Symbol'}</span><b dir="ltr">{r.t}</b></div>
      <div className="lbl"><span className="mut">{lang === 'ar' ? 'المصدر' : 'Source'}</span><b style={{ textAlign: 'start' }}>{(r as unknown as { note?: string }).note || ''}</b></div>
    </div></div></div>
  if (nh?.active || (emptyBars && nh === null)) return <NoHist r={r} nh={nh || null} lang={lang} t={t} close={close} fav={fav} toggleFav={toggleFav} />
  const tabs: [string, string][] = [['overview', x.overview], ['levels', x.levels], ['fund', x.fund], ['stats', lang === 'ar' ? 'إحصائيات' : 'Stats'], ['act', x.act]]
  return <div className="page"><div className="topbar">
    <button className="ib" onClick={close} aria-label={x.back}>{lang === 'ar' ? '→' : '←'}</button>
    <div className="tt"><b>{r.t}</b><small>{nm(r, lang)}</small></div>
    <button className={'ib' + (fav ? ' on' : '')} onClick={toggleFav} aria-label="favorite">{fav ? '★' : '☆'}</button></div>
    <div className="pad stk">
      <div className="hero"><div className="bigp" dir="ltr">{fmtP(hv ? hv.p : r.p)}<small> {(() => { const c = (r as unknown as { cur?: string; curAr?: string }); const lab = c.cur ? (lang === 'ar' ? (c.curAr || c.cur) : c.cur) : ''; return lab ? ' ' + lab : '' })()}</small></div>{r.nt !== 1 && <Pill n={hv ? hv.ch : r.ch} />}{r.nt === 1 && <span className="badge">{lang === 'ar' ? 'لم يتداول اليوم' : 'No trades today'}</span>}
        {r.board && <span className="badge">{r.board === 'sme' ? (lang === 'ar' ? 'سوق الشركات الصغيرة والمتوسطة' : 'SME board') : (lang === 'ar' ? 'السوق الرئيسي' : 'Main market')}</span>}{r.official ? <span className="badge">{x.boardPrice}{boardAt && isFinite(Date.parse(boardAt)) ? ' · ' + x.readW + ' ' + new Date(boardAt).toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit' }) : ''}</span> : (() => {
          // The stamp beside the price is the price's own time, not the build's. The badge used to print the build stamp
          // under a delayed-feed label, so a page whose price was current at 12:19 carried a stamp of 11:44 and read as
          // stale. A live print says live and shows its own minute; only a row with no print of its own falls back to the
          // build time, and then the label says so. Main, 2026-12-20 12:22.
          const at = Number((r as unknown as { asOf?: number }).asOf) || 0
          const atDay = at ? new Date(at).toISOString().slice(0, 10) : ''
          const today = new Date().toISOString().slice(0, 10)
          if (r.src === 'live' || (at && atDay === today && Number(r.p) > 0)) return <span className="badge">{'● ' + (lang === 'ar' ? 'حي' : 'LIVE')} · {new Date(at || Date.now()).toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit' })}</span>
          return <span className="badge">{x.delayed}{updated ? ' · ' + (lang === 'ar' ? 'ملف ' : 'file ') + new Date(updated).toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : ''}</span>
        })()}</div>
      {r.nt === 1 && (() => { const lb = bars && bars.length ? bars[bars.length - 1] : null, lc = r.lastClose ?? lb?.[4], ntd = (r as unknown as { noTradeDate?: number }).noTradeDate, ld = ntd ? '' : (r.lastDate ?? (lb ? new Date(lb[0] * 1000).toISOString().slice(0, 10) : ''))
        return <div className="card"><p className="note" style={{ margin: 0 }}><b>{lang === 'ar' ? 'لم يتداول اليوم' : 'No trades today'}</b>{lc != null && !isNaN(lc) && <> · {lang === 'ar' ? 'آخر إغلاق' : 'Last close'} <b dir="ltr">{fmtP(lc)}</b></>}{ld && <> · {lang === 'ar' ? 'آخر تداول' : 'Last trade'} <span dir="ltr">{ld}</span></>}{ntd && <> · {lang === 'ar' ? 'لا يوجد تداول في السجل المتاح' : 'no trade in the available history'}</>}</p></div> })()}
      <div className="skgrid"><div className="skm">{bad ? <div className="card"><p className="note" style={{ margin: 0 }}>{lang === 'ar' ? 'بيانات الشارت لهذا السهم قيد المراجعة' : 'Price history for this stock is being verified'}</p></div>
        : <><ChartBox nt={r.nt === 1} bars={bars} t={t} sym={r.t} lang={lang} price={r.p} chgLast={r.nt === 1 ? null : r.ch} live={r.nt === 1 ? null : { p: r.p, h: r.h, l: r.l, v: r.v, o: r.o, day: r.lastDate }} onAnalyze={() => askAi(r.t, true)} onHover={setHv} />
          {barsAt && bars && bars.length > 0 && <p className="note">{lang === 'ar' ? 'الشمعة: سلسلة متأخرة' : 'Candle: delayed series'} · {lang === 'ar' ? 'قُرئ ' : 'read '}<span dir="ltr">{new Date(barsAt).toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit' })}</span></p>}
          {ca && <p className="note">{lang === 'ar' ? 'التاريخ معدّل على إجراء مؤسسي: ' : 'History is adjusted for a corporate action: '}{CAT[String(ca.type || '')] || ca.type || (lang === 'ar' ? 'إجراء مؤسسي' : 'corporate action')}{ca.effective ? (lang === 'ar' ? ' بتاريخ ' : ' effective ') : ''}<span dir="ltr">{ca.effective || ''}</span>{ca.factor ? (lang === 'ar' ? ' بمعامل ' : ', factor ') : ''}<span dir="ltr">{ca.factor || ''}</span>{lang === 'ar' ? '. الشارت والمؤشرات كلها محسوبة على السلسلة المعدّلة.' : '. The chart and every indicator run on the adjusted series.'}</p>}{r.official && <p className="note">{x.feedNote}{r.lastClose != null && r.lastClose > 0 ? <> · {lang === 'ar' ? 'آخر تداول على المصدر المتأخر' : 'Feed last trade'} <b dir="ltr">{fmtP(r.lastClose)}</b>{updated ? ' (' + new Date(updated).toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit' }) + ')' : ''}</> : null}{boardAt && isFinite(Date.parse(boardAt)) ? <> · {x.boardPrice} <b dir="ltr">{fmtP(Number((r as any).boardClose ?? r.p))}</b>{typeof (r as any).boardChg === 'number' ? <> ({(r as any).boardChg > 0 ? '+' : ''}{(r as any).boardChg}%)</> : null} {x.readW} {new Date(boardAt).toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit' })}</> : null}</p>}{r.chartWarn === 'jump' && !ca && <p className="note">{lang === 'ar' ? 'السعر بيتغير حوالين ' : 'The price steps around '}<span dir="ltr">{r.chartWarnDate || ''}</span>{lang === 'ar' ? ' ومفيش إجراء مؤسسي مسجل عندنا على السهم ده، فالسلسلة معروضة زي ما هي من غير تعديل.' : ' and no corporate action is on record for this stock, so the series is shown unadjusted.'}</p>}</>}</div><div className="sks">
      <div className="strip"><div><small>{t.hi}</small><b className="up" dir="ltr">{r.nt === 1 ? "—" : fmtP(r.h)}</b></div><div><small>{t.lo}</small><b className="dn" dir="ltr">{r.nt === 1 ? "—" : fmtP(r.l)}</b></div><div><small>{t.open}</small><b dir="ltr">{r.nt === 1 ? "—" : fmtP(r.o)}</b></div><div><small>{x.liq}</small><b dir="ltr">{big(r.val)}</b></div><div><small>{t.vol}</small><b dir="ltr">{big(r.v)}</b></div></div>
      <ProfileCard p={prof} lang={lang} />
      <NewsList lang={lang} limit={8} match={{ t: r.t, ar: r.ar || '' }} title={lang === 'ar' ? 'أخبار السهم' : 'Stock news'} />
      <div className="seg">{tabs.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
      {tab === 'overview' && (bad ? null : rd ? <Indicators rd={rd} x={x} lang={lang} jump={r.chartWarn === 'jump' && !ca} /> : <p className="note">{bars === undefined ? t.loading : (r.t === 'RMTV' ? (lang === 'ar' ? 'إدراج جديد، لا يوجد تاريخ بعد' : 'New listing, no history yet') : x.nobars)}</p>)}
      {tab === 'levels' && <Levels rd={rd} pk={pk} r={r} x={x} t={t} />}
      {tab === 'stats' && <StatsBox id={r.t} lang={lang} />}
      {tab === 'fund' && <Fund r={r} met={met} rd={rd} x={x} t={t} />}
      {tab === 'act' && <>
        <div className="card"><h2>{t.alerts}</h2><div className="frm"><input type="number" inputMode="decimal" placeholder={t.price} value={ap} onChange={e => setAp(e.target.value)} />
          <button className="btn up" onClick={() => +ap > 0 && (addAlert({ t: r.t, dir: 'above', px: +ap }), setAp(''))}>▲ {t.alertAbove}</button><button className="btn dn" onClick={() => +ap > 0 && (addAlert({ t: r.t, dir: 'below', px: +ap }), setAp(''))}>▼ {t.alertBelow}</button></div><p className="note">{t.alertNote}</p></div>
        <div className="card"><h2>{t.addTrade}</h2><div className="frm"><input type="number" inputMode="decimal" placeholder={t.qty} value={qty} onChange={e => setQty(e.target.value)} /><input type="number" inputMode="decimal" placeholder={t.buy} value={bp} onChange={e => setBp(e.target.value)} /><button className="btn pri" onClick={() => +qty > 0 && +bp > 0 && addTrade({ t: r.t, qty: +qty, buy: +bp, at: Date.now() })}>{t.addBtn}</button></div></div>
        <div className="card"><h2>{t.ai}</h2><button className="btn pri" onClick={() => askAi(r.t)}>{t.aiBtn}</button><p className="note">{lang === 'ar' ? 'بيفتح المساعد على السهم ده.' : 'Opens the assistant on this stock.'}</p></div></>}
      <p className="note">{t.scoreNote}</p>
    </div></div></div></div>
}

function ProfileCard({ p, lang }: { p: Profile | null; lang: string }) {
  if (!p) return null
  const ar = lang === 'ar', rows: [string, string][] = []
  if (p.sectorAr || p.sector) rows.push([ar ? 'القطاع' : 'Sector', (ar ? (p.sectorAr || p.sector) : (p.sector || p.sectorAr)) as string])
  if (p.isin) rows.push(['ISIN', String(p.isin)])
  if (p.listing) rows.push([ar ? 'تاريخ القيد' : 'Listing', String(p.listing)])
  if (p.shares != null && p.shares !== '') rows.push([ar ? 'عدد الأسهم' : 'Shares', typeof p.shares === 'number' ? big(p.shares) : String(p.shares)])
  if (p.address) rows.push([ar ? 'العنوان' : 'Address', p.address])
  if (!p.description && !rows.length) return null
  return <div className="card"><h2>{ar ? 'نبذة عن الشركة' : 'Company profile'}</h2>
    {p.description && <p className="note" style={{ marginTop: 0 }}>{p.description}</p>}
    {rows.map(([a, b]) => <div className="lbl" key={a}><span className="mut">{a}</span><b>{b}</b></div>)}
    {(p.source || p.asOf) && <p className="note">{p.source ? (ar ? 'المصدر: ' : 'Source: ') + p.source : ''}{p.source && p.asOf ? ' · ' : ''}{p.asOf ? (ar ? 'بتاريخ ' : 'As of ') + p.asOf : ''}</p>}</div>
}

function Gauge({ v, lo, hi, mark }: { v: number; lo: number; hi: number; mark?: number[] }) {
  const pct = (n: number) => Math.max(0, Math.min(100, (n - lo) / (hi - lo) * 100))
  const at = (f: number) => lo + f * (hi - lo)
  const markColor = (m: number) => m >= at(0.7) ? 'var(--dn)' : m <= at(0.3) ? 'var(--up)' : '#94a3b8'
  return <div className="gauge"><i style={{ insetInlineStart: pct(v) + '%' }} />{mark?.map(m => <u key={m} style={{ insetInlineStart: pct(m) + '%', background: markColor(m), top: -2, height: 12, width: 2 }} />)}</div>
}

// Where the price sits inside its own 52-week range, as a named state. The band is a fixed 3% of the
// extreme price, so "near the yearly high" means within 3% of that high, not a share of the range: on a
// wide range a share of the range would call a name near the middle "near the high". A series carrying an
// unadjusted price step gets no state, because the range it would be measured against is the thing in doubt.
const BAND = 0.03
function extreme(px: number, lo: number, hi: number, jump: boolean) {
  if (jump) return { ar: 'المدى السنوي غير معدّل', en: 'Yearly range unadjusted', cls: 'fl', noteAr: 'قفزة سعرية بدون إجراء مؤسسي', noteEn: 'Price step with no corporate action' }
  if (!(hi > lo) || !(px > 0)) return null
  const p = (v: number) => (v > 0 && v < 0.1 ? '<0.1' : v.toFixed(1)) + '%'
  const up = (hi - px) / hi, dn = (px - lo) / lo
  if (up <= 0) return { ar: 'عند أعلى سعر في السنة', en: 'At the yearly high', cls: 'dn', noteAr: '', noteEn: '' }
  if (dn <= 0) return { ar: 'عند أدنى سعر في السنة', en: 'At the yearly low', cls: 'up', noteAr: '', noteEn: '' }
  if (up <= BAND) return { ar: 'قريب من أعلى سعر في السنة', en: 'Near the yearly high', cls: 'dn', noteAr: 'باقي ' + p(up * 100) + ' للقمة', noteEn: p(up * 100) + ' below the high' }
  if (dn <= BAND) return { ar: 'قريب من أدنى سعر في السنة', en: 'Near the yearly low', cls: 'up', noteAr: 'باقي ' + p(dn * 100) + ' للقاع', noteEn: p(dn * 100) + ' above the low' }
  return { ar: 'جوه المدى السنوي', en: 'Inside the yearly range', cls: 'fl', noteAr: '', noteEn: '' }
}

function Indicators({ rd, x, lang, jump }: { rd: ReturnType<typeof read>; x: typeof X.ar; lang: string; jump?: boolean }) {
  const ar = lang === 'ar'
  const st = extreme(rd.px, rd.lo52, rd.hi52, !!jump)
  const trendCls = rd.trend === 'up' ? 'up' : rd.trend === 'down' ? 'dn' : 'fl'
  return <><div className="cards2">
    <div className="mini"><small>{x.trend}</small><span className={'pill ' + trendCls}>{x[rd.trend as 'up']}</span><div className="kv" dir="ltr"><span>SMA20 {fmt(rd.s20)}</span><span>SMA50 {fmt(rd.s50)}</span>{!isNaN(rd.s200) && <span>SMA200 {fmt(rd.s200)}</span>}</div></div>
    <div className="mini"><small>RSI(14)</small><b dir="ltr">{fmt(rd.rsi, 1)}</b><Gauge v={rd.rsi} lo={0} hi={100} mark={[30, 70]} /><span className="sm" style={{ color: rd.mom === 'hot' ? 'var(--dn)' : rd.mom === 'cold' ? 'var(--up)' : 'var(--tx)' }}>{x[rd.mom as 'hot']}</span></div>
    <div className="mini"><small>{x.macdL}</small><span className={'pill ' + (rd.hist >= 0 ? 'up' : 'dn')} dir="ltr">{rd.hist >= 0 ? '+' : ''}{fmt(rd.hist)}</span><div className="kv" dir="ltr"><span>{x.line} {fmt(rd.macd)}</span><span>{x.sig} {fmt(rd.sig)}</span></div></div>
    <div className="mini"><small>{x.vol}</small><b>{x[rd.vol as 'high']}</b><div className="kv" dir="ltr"><span>{fmt(rd.rvol)}× {x.vs}</span></div></div>
    <div className="mini"><small>{x.atr}</small><b dir="ltr">{fmt(rd.atr)}</b><div className="kv" dir="ltr"><span>{fmt(rd.atrPct)}%</span></div></div>
    <div className="mini"><small>{x.r52}</small><b dir="ltr">{fmt(rd.lo52)} - {fmt(rd.hi52)}</b><Gauge v={rd.px} lo={rd.lo52} hi={rd.hi52} />{st && <span className={'pill ' + st.cls}>{ar ? st.ar : st.en}</span>}{st && (ar ? st.noteAr : st.noteEn) && <div className="kv"><span>{ar ? st.noteAr : st.noteEn}</span></div>}</div></div><p className="note">{x.desc}</p></>
}

function Levels({ rd, pk, r, x, t }: { rd: ReturnType<typeof read> | null; pk: Pick | null; r: Row; x: typeof X.ar; t: Record<string, string> }) {
  return <>
    {pk ? <div className="card"><h2>{x.tradeLv} · {pk.score}/100</h2>
      <div className="rrbar"><i className="sl" /><i className="en" /><i className="tg" /></div>
      <div className="lv" dir="ltr"><div className="b sl"><small>{t.stop}</small><b>{fmt(pk.stop)}</b><span>-{pk.riskPct}%</span></div><div className="b en"><small>{x.ent}</small><b>{fmt(pk.entryLo)} - {fmt(pk.entryHi)}</b><span>{r.p < pk.entryLo ? t.zoneBelow : r.p > pk.entryHi ? t.zoneAbove : t.zoneIn}</span></div><div className="b tg"><small>{t.tgt} 1</small><b>{fmt(pk.t1)}</b><span>+{fmt((pk.t1 / ((pk.entryLo + pk.entryHi) / 2) - 1) * 100, 1)}%</span></div><div className="b tg"><small>{t.tgt} 2</small><b>{fmt(pk.t2)}</b><span>+{fmt((pk.t2 / ((pk.entryLo + pk.entryHi) / 2) - 1) * 100, 1)}%</span></div></div>
      <p className="note">{pk.tags.map(g => t[g]).join(' · ')}</p></div> : <div className="card"><p className="note">{x.noPick}</p></div>}
    {rd && <div className="card"><h2>{x.pivots}</h2>
      {[['R3', rd.piv.r3, 'up'], ['R2', rd.piv.r2, 'up'], ['R1', rd.piv.r1, 'up'], ['P', rd.piv.p, ''], ['S1', rd.piv.s1, 'dn'], ['S2', rd.piv.s2, 'dn'], ['S3', rd.piv.s3, 'dn']].map(([k, v, c]) => <div className="lbl" key={k as string}><span className="mut">{k}</span><b className={c as string} dir="ltr">{fmt(v as number)}</b></div>)}</div>}</>
}

function Fund({ r, met, rd, x, t }: { r: Row; met: M | null; rd: ReturnType<typeof read> | null; x: typeof X.ar; t: Record<string, string> }) {
  const f = (v: number | null | undefined, d = 2, s = '') => v == null || isNaN(v as number) ? '-' : fmt(v, d) + s
  const perf = (v: number | null | undefined) => v == null ? <span className="mut">-</span> : <Pill n={v} />
  const ok = (v: number | null | undefined, max: number, neg = false) => v == null || isNaN(v) || v > max || (!neg && v < -max) ? null : v
  const ownP = r.perf != null
  const pe = ok(met?.pe, 1000, true), dy = ok(met?.dy, 50), pw = ok(ownP ? r.perf?.pw : met?.pw, 500), pm = ok(ownP ? r.perf?.pm : met?.pm, 500), py = ok(ownP ? r.perf?.py : met?.py, 500)
  const ks = ([[t.mcap, r.mc ? big(r.mc) : '-'], [x.pe, f(pe)], [x.pb, f(met?.pb)], [x.eps, f(met?.eps)], [x.roe, f(met?.roe, 1, '%')], [x.dy, f(dy, 2, '%')], [x.de, f(met?.de)], [x.r52, rd ? `${fmt(rd.lo52)} - ${fmt(rd.hi52)}` : '-']] as [string, string][]).filter(([, b]) => b !== '-')
  const pf = ([[x.pw, pw], [x.pm, pm], [x.py, py]] as [string, number | null | undefined][]).filter(([, v]) => ownP || v != null)
  return <>
    {ks.length > 0 && <div className="card"><h2>{x.keyStats}</h2>{ks.map(([a, b]) => <div className="lbl" key={a}><span className="mut">{a}</span><b dir="ltr">{b}</b></div>)}{met?.at && <p className="note">{x.asOf} {String(met.at).slice(0, 10)}</p>}</div>}
    {pf.length > 0 && <div className="card"><h2>{x.perf}</h2>{pf.map(([a, v]) => <div className="lbl" key={a}><span className="mut">{a}</span>{perf(v)}</div>)}</div>}
    {((!met && !r.perf) || (!ks.length && !pf.length)) && <p className="note">{x.noFund}</p>}</>
}


const KIND = {
  ar: { spac: 'شركة استحواذ لغرض خاص (SPAC)، لا يوجد تداول', delisted: 'تم إلغاء القيد، لا يوجد تداول', new: 'إدراج جديد، لم يبدأ التداول بعد', notrade: 'لا يوجد تداول على هذا الرمز', unk: 'لا يوجد تاريخ أسعار' },
  en: { spac: 'Special purpose acquisition company (SPAC), not trading', delisted: 'Listing cancelled, not trading', new: 'New listing, trading has not started', notrade: 'No trading on this symbol', unk: 'No price history' }
}
function NoHist({ r, nh, lang, t, close, fav, toggleFav }: { r: Row; nh: NH | null; lang: string; t: Record<string, string>; close: () => void; fav: boolean; toggleFav: () => void }) {
  const ar = lang === 'ar', k = (KIND[ar ? 'ar' : 'en'] as Record<string, string>)[nh?.kind || 'unk']
  return <div className="page"><div className="topbar">
    <button className="ib" onClick={close} aria-label="back">{ar ? '→' : '←'}</button>
    <div className="tt"><b>{r.t}</b><small>{nm(r, lang)}</small></div>
    <button className={'ib' + (fav ? ' on' : '')} onClick={toggleFav} aria-label="favorite">{fav ? '★' : '☆'}</button></div>
    <div className="pad stk">
      <div className="card"><h2>{ar ? 'لا يوجد تاريخ أسعار' : 'No price history'}</h2>
        <p className="note" style={{ marginTop: 0 }}><b>{k}</b></p>
        <div className="lbl"><span className="mut">{ar ? 'الاسم' : 'Name'}</span><b>{nm(r, lang)}</b></div>
        <div className="lbl"><span className="mut">{ar ? 'الرمز' : 'Symbol'}</span><b dir="ltr">{r.t}</b></div>
        {nh?.isin && <div className="lbl"><span className="mut">ISIN</span><b dir="ltr">{nh.isin}</b></div>}
        {(nh?.ref ?? (r.p > 0 ? r.p : null)) != null && <div className="lbl"><span className="mut">{ar ? 'آخر سعر مسجل' : 'Last recorded price'}</span><b dir="ltr">{fmtP((nh?.ref ?? r.p) as number)} {t.egp}</b></div>}
        <p className="note">{ar ? 'السعر المسجل مرجعي وليس ناتجًا عن عملية تداول. لا توجد أسعار تاريخية لهذا الرمز عند أي مصدر مجاني، لذلك لا يوجد شارت ولا مؤشرات ولا إشارات له.' : 'The recorded price is a reference value, not the result of a trade. No free source has historical prices for this symbol, so it has no chart, indicators or signals.'}</p></div>
      <NewsList lang={lang} limit={8} match={{ t: r.t, ar: r.ar || '' }} title={ar ? 'أخبار السهم' : 'Stock news'} />
    </div></div>
    }
