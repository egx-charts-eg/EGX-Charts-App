import { createChart, CandlestickSeries, LineSeries, LineStyle, type IChartApi, type ISeriesApi, type UTCTimestamp } from 'lightweight-charts'
import { useEffect, useMemo, useRef, useState } from 'react'
import { analyzeStock, getMine, setMine } from './anl'
import { NewsList } from './Relay'
import { loadPicks, loadScanRow, type P, type SR } from './own'
import type { Bar } from './ind'
import { fmt } from './util'
import { TgChart } from './TgChart'

const X = {
  ar: { title: 'تحليل الشارت', back: 'رجوع', ok: 'فرصة مؤكدة', no: 'مفيش فرصة كويسة دلوقتي', loading: 'بحلل...', entry: 'الدخول', stop: 'الوقف', t1: 'الهدف 1', t2: 'الهدف 2', rr: 'العائد/المخاطرة', days: 'مدة متوقعة', day: 'يوم', why: 'ليه', tech: 'الصورة الفنية', trend: 'الاتجاه', up: 'صاعد', down: 'هابط', side: 'عرضي', news: 'أخبار السهم', chart: 'التحليل على الشارت', add: 'اضافة لشارتي', rem: 'إزالة من شارتي', added: 'اتضاف على شارتك. افتح شارت السهم وهتلاقيه.', explain: 'اشرحلي بالمساعد', okTxt: (e: string, s: string, t: string) => `السهم عند منطقة دخول مؤكدة: ادخل في ${e}، الوقف ${s}، الهدف الأول ${t}. لو السعر كسر الوقف اطلع.`, noTxt: 'مفيش دخول مؤكد دلوقتي. الأفضل تستنى بدل ما تدخل من غير أساس.', note: 'تحليل مبدئي محسوب من أسعار الإغلاق عندنا. مش نصيحة ولا ضمان.', asOf: 'آخر فحص', noData: 'مفيش بيانات سعر كفاية للسهم ده.' },
  en: { title: 'Chart analysis', back: 'Back', ok: 'Confirmed setup', no: 'No good setup now', loading: 'Analyzing...', entry: 'Entry', stop: 'Stop', t1: 'Target 1', t2: 'Target 2', rr: 'Reward/risk', days: 'Expected time', day: 'days', why: 'Why', tech: 'Technical picture', trend: 'Trend', up: 'Up', down: 'Down', side: 'Sideways', news: 'Stock news', chart: 'Analysis on the chart', add: 'Add to my chart', rem: 'Remove from my chart', added: 'Added to your chart. Open the stock chart to see it.', explain: 'Explain with the assistant', okTxt: (e: string, s: string, t: string) => `The stock is in a confirmed entry zone: enter around ${e}, stop ${s}, first target ${t}. If price breaks the stop, exit.`, noTxt: 'There is no confirmed entry now. It is better to wait than to enter without a basis.', note: 'Provisional analysis computed from our closing prices. Not advice or a guarantee.', asOf: 'Last screen', noData: 'Not enough price data for this stock.' },
}

export function Analysis({ sym, name, bars, price, lang, close, askAi, onAdded }: { onAdded?: (s: string) => void; sym: string; name: string; bars: Bar[] | null | undefined; price: number; lang: string; close: () => void; askAi: (s: string) => void }) {
  const x = X[lang === 'ar' ? 'ar' : 'en'], ar = lang === 'ar'
  const [row, setRow] = useState<SR | null | undefined>(undefined), [pk, setPk] = useState<P[]>([])
  const [view, setView] = useState<'a' | 'tg'>('a'); const [mine, setM] = useState(() => !!getMine(sym)); const [ref, setRef] = useState<HTMLDivElement | null>(null)
  const chR = useRef<IChartApi | null>(null), srR = useRef<ISeriesApi<'Candlestick'> | null>(null), [, bump] = useState(0)
  useEffect(() => { loadScanRow(sym).then(setRow); loadPicks(sym).then(setPk) }, [sym])
  useEffect(() => { document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = '' } }, [])
  const a = useMemo(() => row === undefined ? null : analyzeStock(bars, row, pk, price, lang), [bars, row, pk, price, lang])
  useEffect(() => {
    if (view !== 'a' || !ref || !a || !bars || bars.length < 20) return
    const dark = document.documentElement.dataset.theme === 'dark', gr = dark ? '#1e293b' : '#eef2f7'
    const ch = createChart(ref, { height: 320, layout: { background: { color: 'transparent' }, textColor: dark ? '#94a3b8' : '#64748b', attributionLogo: false }, grid: { vertLines: { color: gr }, horzLines: { color: gr } }, rightPriceScale: { borderVisible: false }, timeScale: { borderVisible: false } })
    const c = ch.addSeries(CandlestickSeries, { upColor: '#16a34a', downColor: '#dc2626', borderVisible: false, wickUpColor: '#16a34a', wickDownColor: '#dc2626' })
    const d = bars.slice(-130); c.setData(d.map(b => ({ time: b[0] as UTCTimestamp, open: b[1], high: b[2], low: b[3], close: b[4] })))
    for (const l of a.draw.lines) { const s = ch.addSeries(LineSeries, { color: l.c, lineWidth: 2, lineStyle: LineStyle.Dashed, priceLineVisible: false, lastValueVisible: false }); s.setData([{ time: l.a[0] as UTCTimestamp, value: l.a[1] }, { time: l.b[0] as UTCTimestamp, value: l.b[1] }]) }
    for (const v of a.draw.levels) c.createPriceLine({ price: v.p, color: v.c, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: v.t })
    chR.current = ch; srR.current = c; ch.timeScale().subscribeVisibleLogicalRangeChange(() => bump(n => n + 1))
    ch.timeScale().fitContent(); setTimeout(() => bump(n => n + 1), 50)
    const ro = new ResizeObserver(() => ch.applyOptions({ width: ref.clientWidth })); ro.observe(ref)
    return () => { ro.disconnect(); ch.remove(); chR.current = null }
  }, [ref, a, bars, view])
  const w = ref?.clientWidth || 0
  const zoneRects = a?.draw.zones.map((z, i) => { const y1 = srR.current?.priceToCoordinate(z.hi), y2 = srR.current?.priceToCoordinate(z.lo); if (y1 == null || y2 == null) return null; return <g key={i}><rect x={0} y={y1} width={w} height={Math.max(2, y2 - y1)} fill={z.c + '26'} stroke={z.c + '77'} /><text x={6} y={y1 - 3} fontSize="10" fill={z.c}>{z.t}</text></g> })
  const add = () => { if (a) { setMine(sym, a.draw); setM(true); onAdded?.(sym) } }
  const rem = () => { setMine(sym, null); setM(false) }
  const e = a?.entry ? `${fmt(a.entry[0])} - ${fmt(a.entry[1])}` : ''
  const seg = <div className="seg tgseg"><button className={view === 'a' ? 'on' : ''} onClick={() => setView('a')}>{x.chart}</button><button className={view === 'tg' ? 'on' : ''} onClick={() => setView('tg')}>TradinGo Chart</button></div>
  if (view === 'tg') return <div className="page" style={{ zIndex: 40 }}><div className="topbar"><button className="ib" onClick={close} aria-label={x.back}>{ar ? '→' : '←'}</button><div className="tt"><b>TradinGo Chart</b><small>{sym} · {name}</small></div></div><div className="pad wide"><div className="card">{seg}{bars && bars.length >= 12 ? <TgChart bars={bars} lang={lang} sym={sym} /> : <p className="note">{x.noData}</p>}</div></div></div>
  return <div className="page" style={{ zIndex: 40 }}><div className="topbar"><button className="ib" onClick={close} aria-label={x.back}>{ar ? '→' : '←'}</button><div className="tt"><b>{x.title}</b><small>{sym} · {name}</small></div></div>
    <div className="pad mid">
      {!a ? <div className="card"><p className="note">{x.loading}</p></div> : <>
        <div className={'card verdict ' + (a.ok ? 'vok' : 'vno')}><h2>{a.ok ? x.ok : x.no}</h2>
          <p>{a.ok ? x.okTxt(e, fmt(a.stop as number), fmt(a.t1 as number)) : x.noTxt}</p>
          {a.asOf && <p className="note">{x.asOf}: {a.asOf}</p>}</div>
        {a.ok && <div className="card"><div className="lbl"><span className="mut">{x.entry}</span><b dir="ltr">{e}</b></div>
          <div className="lbl"><span className="mut">{x.stop}</span><b dir="ltr" className="dn">{fmt(a.stop as number)}</b></div>
          <div className="lbl"><span className="mut">{x.t1}</span><b dir="ltr" className="up">{fmt(a.t1 as number)}</b></div>
          {a.t2 && <div className="lbl"><span className="mut">{x.t2}</span><b dir="ltr" className="up">{fmt(a.t2)}</b></div>}
          {a.rr != null && <div className="lbl"><span className="mut">{x.rr}</span><b dir="ltr">{a.rr}</b></div>}
          {a.days != null && <div className="lbl"><span className="mut">{x.days}</span><b dir="ltr">~{a.days} {x.day}</b></div>}</div>}
        {a.reasons.length > 0 && <div className="card"><h2>{x.why}</h2>{a.reasons.map((r, i) => <p key={i} className="rs">{r}</p>)}</div>}
        <div className="card"><h2>{x.tech}</h2><div className="lbl"><span className="mut">{x.trend}</span><b>{x[a.trend as 'up']}</b></div>{!isNaN(a.rsi) && <div className="lbl"><span className="mut">RSI</span><b dir="ltr">{fmt(a.rsi, 1)}</b></div>}</div>
        <NewsList lang={lang} limit={10} match={{ t: sym, ar: name }} title={x.news} />
        <div className="card">{seg}
          {<>
          {bars && bars.length >= 20 ? <div className="cwrap"><div ref={setRef} dir="ltr" /><svg className="ov">{zoneRects}</svg></div> : <p className="note">{x.noData}</p>}
          <div className="chips" style={{ marginTop: 10 }}>{mine ? <button className="btn" onClick={rem}>{x.rem}</button> : <button className="btn pri" onClick={add} disabled={!a.draw.lines.length && !a.draw.zones.length && !a.draw.levels.length}>{x.add}</button>}
            <button className="btn" onClick={() => askAi(sym)}>{x.explain}</button></div>
          {mine && <p className="note">{x.added}</p>}</>}</div>
        <p className="note">{x.note}</p></>}
    </div></div>
}
