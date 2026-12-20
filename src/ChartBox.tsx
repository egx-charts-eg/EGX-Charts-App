import { createChart, createSeriesMarkers, CandlestickSeries, HistogramSeries, LineSeries, LineStyle, type IChartApi, type ISeriesApi, type SeriesMarker, type UTCTimestamp, type Time } from 'lightweight-charts'
import { useEffect, useMemo, useRef, useState } from 'react'
import { boll, macd, read, rsi, sma, ema, weekly, type Bar } from './ind'
import { fmt } from './util'
import { ZoneBands } from './bands'
import { getMine, setMine, type Draw as AD } from './anl'
import { loadPicks, loadScanRow, type P, type SR } from './own'
import { EXAMPLES, run as runPine } from './pine'
import type React from 'react'
import { CONCEPTS, GROUPS, ICT_DEF, computeIct, readIct, type IctCfg, type Need } from './ict'
import { DOCS, TITLES } from './ictdocs'

type Dr = { k: 'line' | 'h' | 'rect' | 'pen'; c: string; pts: { l: number; p: number }[] }
const COLORS = ['#f59e0b', '#3b82f6', '#16a34a', '#dc2626', '#a855f7']
const TFS = ['15m', '1h', '2h', '3h', '4h', '1D', '1W', '1M', '1Y', 'Max'] as const
const MINS: Record<string, number> = { '15m': 15, '1h': 60, '2h': 120, '3h': 180, '4h': 240 }
function monthly(b: Bar[]): Bar[] { const o: Bar[] = [], k = (t: number) => new Date(t * 1000).toISOString().slice(0, 7); for (const x of b) { const l = o[o.length - 1]; if (l && k(l[0]) === k(x[0])) { l[2] = Math.max(l[2], x[2]); l[3] = Math.min(l[3], x[3]); l[4] = x[4]; l[5] += x[5] } else o.push([x[0], x[1], x[2], x[3], x[4], x[5]]) } return o }
function agg(b: Bar[], m: number): Bar[] { if (m === 15) return b; const o: Bar[] = [], k = (t: number) => Math.floor(t / (m * 60)); for (const x of b) { const l = o[o.length - 1]; if (l && k(l[0]) === k(x[0]) && Math.floor(l[0] / 86400) === Math.floor(x[0] / 86400)) { l[2] = Math.max(l[2], x[2]); l[3] = Math.min(l[3], x[3]); l[4] = x[4]; l[5] += x[5] } else o.push([k(x[0]) * m * 60, x[1], x[2], x[3], x[4], x[5]]) } return o }
type TF = (typeof TFS)[number]
const L = {
  ar: { expand: 'تكبير', shrink: 'تصغير', analyze: 'حلل الشارت', analyzing: 'بحلل...', fail: 'التحليل مش متاح دلوقتي. جرب بعد شوية.', rate: 'وصلت للحد المسموح من التحليلات في الساعة.', noIntra: 'بيانات الدقائق مش متاحة للسهم ده، معروض اليومي.', bars: 'آخر شمعة يومية', tog: { s20: 'متوسط 20', s50: 'متوسط 50', s200: 'متوسط 200', e20: 'أسّي 20', bb: 'بولينجر', vol: 'الحجم', rsi: 'RSI', macd: 'MACD', lv: 'مستويات', fz: 'المنطقة الذهبية' }, draw: 'رسم', line: 'خط', h: 'أفقي', rect: 'مستطيل', pen: 'قلم', undo: 'تراجع', clear: 'مسح الكل', pine: 'Pine Script', own: 'مؤشرات موقعنا', ind: 'مؤشرات', run: 'تشغيل', rm: 'إزالة', ex: 'مثال', saved: 'محفوظ على جهازك', ph: '//@version=5\nindicator("My script", overlay=true)\nplot(ta.sma(close, 20))', pineHint: 'بيشتغل على جهازك بس. المدعوم: indicator وinput وta.* وmath.* وplot وhline وplotshape ومتغيرات ودوال سطر واحد. الكتل (if/for) والاستراتيجيات مش مدعومة.', ownHint: 'من بيانات موقعنا. تحليل حركة سعر مبدئي، مش نصيحة ولا ضمان.', zone: 'منطقة الدخول والوقف والهدف', picks: 'اختيارات الإغلاق', none: 'مفيش بيانات من موقعنا للسهم ده.', sig: { E: 'ادخل', W: 'استنى', A: 'ابعد', N: 'غير متاح' }, entry: 'دخول', stop: 'وقف', tgt: 'هدف', days: 'يوم', signal: 'الإشارة', err: 'خطأ', lineN: 'سطر', rsiHot: 'تشبع شرائي', rsiCold: 'تشبع بيعي', rsiNeu: 'محايد' },
  en: { expand: 'Expand', shrink: 'Shrink', analyze: 'Analyze chart', analyzing: 'Analyzing...', fail: 'Analysis is not available right now. Try again soon.', rate: 'Hourly analysis limit reached.', noIntra: 'Intraday data is not available for this stock, showing daily.', bars: 'Last daily bar', tog: { s20: 'SMA 20', s50: 'SMA 50', s200: 'SMA 200', e20: 'EMA 20', bb: 'Bollinger', vol: 'Volume', rsi: 'RSI', macd: 'MACD', lv: 'Levels', fz: 'Golden zone' }, draw: 'Draw', line: 'Line', h: 'Level', rect: 'Box', pen: 'Pen', undo: 'Undo', clear: 'Clear', pine: 'Pine Script', own: 'Our indicators', ind: 'Indicators', run: 'Run', rm: 'Remove', ex: 'Example', saved: 'Saved on your device', ph: '//@version=5\nindicator("My script", overlay=true)\nplot(ta.sma(close, 20))', pineHint: 'Runs on your device only. Supported: indicator, input, ta.*, math.*, plot, hline, plotshape, variables and one-line functions. Blocks (if/for) and strategies are not supported.', ownHint: 'From our site data. Provisional price-action analysis, not advice or a guarantee.', zone: 'Entry zone, stop and target', picks: 'Closing picks', none: 'No data from our site for this stock.', sig: { E: 'Enter', W: 'Wait', A: 'Avoid', N: 'No verdict' }, entry: 'Entry', stop: 'Stop', tgt: 'Target', days: 'days', signal: 'Signal', err: 'Error', lineN: 'line', rsiHot: 'Overbought', rsiCold: 'Oversold', rsiNeu: 'Neutral' },
}
const f2 = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: n < 10 ? 3 : 2 })
// The swing record the build publishes carries two checks this chart cannot make on its own: a second feed on
// the pivot bars, and our own close against the close the exchange prints. A zone either one puts in doubt is
// named as unconfirmed even when its own margins look comfortable.
type Srv = { closeGap?: number; secondFeed?: { ok?: boolean; agree?: boolean | null } }
let srvP: Promise<Record<string, Srv>> | null = null
function loadSwing(): Promise<Record<string, Srv>> {
  if (!srvP) srvP = fetch(`data/swing.json?${Math.floor(Date.now() / 300000)}`).then(r => r.ok ? r.json() : null).then(j => (j && j.rows) || {}).catch(() => { srvP = null; return {} })
  return srvP
}

// The Fibonacci golden zone of the last completed swing on the bars in view. Everything comes from the bars we
// already hold: both pivots are real bars and every level is a retracement of the distance between them. When no
// swing has completed on the screen we return null rather than guess one.
type Piv = { i: number; t: number; p: number }
// A swing whose own leg holds a higher high or a lower low than the pivot is reading a bad print or a bar
// that swallowed the real extreme, so its zone is not drawn at all. A swing can also change bars on a small
// revision of the feed, and that is worth saying only when the swing is genuinely on the edge: its pivot sits
// within 0.3% of the next extreme in its leg, or its closing retracement sits within 3% of its threshold, or
// the published swing record has a second feed disagreeing on a pivot, or our close differs from the close
// the exchange prints by more than 0.5%. Then the zone is drawn and named as unconfirmed.
type Gz = { dir: 'up' | 'down'; a: Piv; b: Piv; hi: number; lo: number; r382: number; r500: number; r618: number; r786: number; thr: number; tie: number | null; tieHi: number | null; tieLo: number | null; slack: number | null; unc: boolean; bad: 'hi' | 'lo' | null; why?: 'feed' | 'gap' | null }
function pivots(b: Bar[], pct: number, trig?: number[]): Piv[] {
  if (!Array.isArray(b) || b.length < 2 || !(pct > 0)) return []
  const out: Piv[] = []
  let dir: 1 | -1 | 0 = 0
  let hi: Piv = { i: 0, t: b[0][0], p: b[0][2] }, lo: Piv = { i: 0, t: b[0][0], p: b[0][3] }
  for (let i = 1; i < b.length; i++) {
    const H = b[i][2], Lo = b[i][3]
    if (dir >= 0 && H >= hi.p) hi = { i, t: b[i][0], p: H }
    if (dir <= 0 && Lo <= lo.p) lo = { i, t: b[i][0], p: Lo }
    if (dir >= 0 && hi.p > 0 && Lo <= hi.p * (1 - pct)) { out.push(hi); if (trig) trig.push((hi.p - Lo) / hi.p); dir = -1; lo = { i, t: b[i][0], p: Lo } }
    else if (dir <= 0 && lo.p > 0 && H >= lo.p * (1 + pct)) { out.push(lo); if (trig) trig.push((H - lo.p) / lo.p); dir = 1; hi = { i, t: b[i][0], p: H } }
  }
  if (dir === 1) { out.push(hi); if (trig) trig.push(NaN) }
  else if (dir === -1) { out.push(lo); if (trig) trig.push(NaN) }
  return out
}
function goldenZone(b: Bar[] | null, thresholds: number[]): Gz | null {
  if (!Array.isArray(b) || b.length < 5) return null
  for (const pct of thresholds) {
    const trig: number[] = []
    const p = pivots(b, pct, trig)
    if (p.length < 2) continue
    const a = p[p.length - 2], c = p[p.length - 1]
    if (!(a.p > 0) || !(c.p > 0) || a.p === c.p || a.i === c.i) continue
    const hi = Math.max(a.p, c.p), lo = Math.min(a.p, c.p), d = hi - lo
    if (!(d > 0)) continue
    const up = c.p > a.p, at = (r: number) => up ? hi - d * r : lo + d * r
    const i0 = Math.min(a.i, c.i), i1 = Math.max(a.i, c.i)
    const hiIdx = a.p >= c.p ? a.i : c.i, loIdx = a.p >= c.p ? c.i : a.i
    let otherHi = -Infinity, otherLo = Infinity
    for (let k = i0; k <= i1; k++) {
      if (k !== hiIdx && b[k][2] > otherHi) otherHi = b[k][2]
      if (k !== loIdx && b[k][3] < otherLo) otherLo = b[k][3]
    }
    const tieHi = isFinite(otherHi) ? (hi - otherHi) / hi * 100 : null
    const tieLo = isFinite(otherLo) ? (otherLo - lo) / lo * 100 : null
    const bad = otherHi > hi * 1.0025 ? 'hi' as const : otherLo < lo * 0.9975 ? 'lo' as const : null
    const tie = tieHi == null && tieLo == null ? null : Math.max(0, Math.min(tieHi ?? 99, tieLo ?? 99))
    const t0 = trig.length >= 3 && isFinite(trig[trig.length - 3]) ? trig[trig.length - 3] : null
    const slack = t0 == null ? null : Math.abs(t0 - pct) / pct * 100
    const unc = !!bad || (tie != null && tie < 0.3) || (slack != null && slack < 3)
    return { dir: up ? 'up' : 'down', a, b: c, hi, lo, r382: at(0.382), r500: at(0.5), r618: at(0.618), r786: at(0.786), thr: Math.round(pct * 100), tie, tieHi, tieLo, slack, unc, bad }
  }
  return null
}

export function ChartBox({ bars, t, sym, lang, price, onAnalyze, chgLast, live, onHover }: { live?: { p: number; h: number; l: number; v: number; o?: number; day?: string } | null; nt?: boolean; onAnalyze: () => void; bars: Bar[] | null | undefined; t: Record<string, string>; sym: string; lang: string; price: number; chgLast?: number | null; onHover?: (v: { p: number; ch: number } | null) => void }) {
  const ar = lang === 'ar', x = L[ar ? 'ar' : 'en']
  const [full, setFull] = useState(false), [sheet, setSheet] = useState(false)
  const chR = useRef<IChartApi | null>(null), srR = useRef<ISeriesApi<'Candlestick'> | null>(null)
  const xlR = useRef<ReturnType<ISeriesApi<'Candlestick'>['createPriceLine']> | null>(null)
  const onHoverRef = useRef<((v: { p: number; ch: number } | null) => void) | null>(null)
  useEffect(() => { onHoverRef.current = onHover || null }, [onHover])
  const [, bump] = useState(0)
  const [sel, setSel] = useState<number | null>(null)
  const [tool, setTool] = useState<'' | Dr['k']>(''); const [col, setCol] = useState(COLORS[0]); const [cur, setCur] = useState<Dr | null>(null)
  const [drs, setDrs] = useState<Dr[]>([])
  const [tf, setTf] = useState<TF>('1D')
  const [intra, setIntra] = useState<Bar[] | null | undefined>(undefined)
  const [on, setOn] = useState<Record<string, boolean>>(() => { try { return JSON.parse(localStorage.getItem('ind2') || '') } catch { return { s20: true, s50: true, vol: true } } })
  const [ownOn, setOwnOn] = useState<Record<string, boolean>>(() => { try { return JSON.parse(localStorage.getItem('own2') || '') } catch { return { zone: true, picks: true } } })
  const [panel, setPanel] = useState<'draw' | 'pine' | 'own' | 'ind'>('ind')
  // The ICT group: one entry, every property of the school behind it, each with its own switch and parameters.
  // Off by default, and nothing is drawn while it is off, so the chart is exactly as it was.
  const [ict, setIctS] = useState<IctCfg>(() => { try { return { ...ICT_DEF, ...JSON.parse(localStorage.getItem('ict1') || '{}') } } catch { return { ...ICT_DEF } } })
  const [ictOpen, setIctOpen] = useState(false)
  const [ictSel, setIctSel] = useState<string | null>(null)
  const [ictDoc, setIctDoc] = useState<string | null>(null)
  const [peer, setPeer] = useState<Bar[] | null>(null)
  const setIct = (v: IctCfg) => setIctS(v)
  const setIctK = (k: keyof IctCfg, v: boolean | number | string) => setIctS(s => ({ ...s, [k]: v }) as IctCfg)
  useEffect(() => { try { localStorage.setItem('ict1', JSON.stringify(ict)) } catch { /* private mode */ } }, [ict])
  useEffect(() => {
    const t = (ict.smtSym || '').trim().toUpperCase()
    if (!ict.master || !ict.smt || !/^[A-Z]{3,6}$/.test(t)) { setPeer(null); return }
    let alive = true
    fetch(`data/h/${t}.json`).then(r => r.ok ? r.json() : null).then(j => { if (alive) setPeer(Array.isArray(j) ? (j as Bar[]) : null) }).catch(() => { if (alive) setPeer(null) })
    return () => { alive = false }
  }, [ict.master, ict.smt, ict.smtSym])
  const [ref, setRef] = useState<HTMLDivElement | null>(null)
  const [mine, setMineS] = useState<AD | null>(() => getMine(sym))
  useEffect(() => { const f = () => setMineS(getMine(sym)); f(); window.addEventListener('an-change', f); return () => window.removeEventListener('an-change', f) }, [sym])
  const [row, setRow] = useState<SR | null>(null), [pks, setPks] = useState<P[]>([])
  const [srv, setSrv] = useState<Srv | null>(null)
  useEffect(() => { let alive = true; setSrv(null); loadSwing().then(m => { if (alive) setSrv(m[sym] || null) }); return () => { alive = false } }, [sym])
  const [code, setCode] = useState(() => localStorage.getItem('pine2') || ''), [applied, setApplied] = useState('')
  const setI = (k: string) => setOn(o => { const n = { ...o, [k]: !o[k] }; localStorage.setItem('ind2', JSON.stringify(n)); return n })
  const setO = (k: string) => setOwnOn(o => { const n = { ...o, [k]: !o[k] }; localStorage.setItem('own2', JSON.stringify(n)); return n })
  const noDaily = bars !== undefined && (!bars || bars.length === 0)
  const wantI = tf in MINS || noDaily, intraday = wantI && !!intra && intra.length > 0
  useEffect(() => { if (noDaily && tf === '1D') setTf('15m') }, [noDaily])
  useEffect(() => { setRow(null); setPks([]); setIntra(undefined); loadScanRow(sym).then(setRow); loadPicks(sym).then(setPks) }, [sym])
  useEffect(() => { if ((wantI || noDaily) && intra === undefined) import('./own').then(m => m.loadIntra(sym)).then(setIntra) }, [tf, sym, intra, noDaily])
  // The history file is rebuilt by the build; the row is live. Left alone, the last candle and the header beside it are two
  // reads of different age (a low that rises, a volume that shrinks, a percent that disagrees with the candle's close).
  // So when the last bar is the row's own session, that bar takes the row's close and widens with the row's high, low and
  // volume. Day high only rises, day low only falls and volume only grows, so the fresher read wins each field whichever
  // side it came from. The open comes from the row too: the row's open is the same read as the open printed in the stats
  // beside the chart, and the history file's open can be a piaster off it. Every earlier bar stays as the history file has it. When the row stops being live
  // (after the close) it holds the session's final numbers, so the overlay is the settled bar until the next build puts
  // the same numbers in the file. No row with trades, no overlay.
  const bars2 = useMemo(() => {
    if (!bars || !bars.length || !live || !(live.p > 0) || !(live.v > 0)) return bars
    const lb = bars[bars.length - 1], day = new Date(lb[0] * 1000).toISOString().slice(0, 10)
    const sess = live.day || new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' })
    if (day !== sess) {
      // The history file stops at the last session the build settled; the session in progress is the row's own print.
      // Returning the file unchanged left the newest candle on yesterday's close while the header showed today's price,
      // which is the "today's candle is missing" complaint. Append the live session as its own bar. Main, 2026-12-16 10:34.
      if (!(day < sess)) return bars
      const tn = Math.floor(Date.parse(sess + 'T00:00:00Z') / 1000)
      const o = live.o && live.o > 0 ? live.o : live.p
      const hi = Math.max(o, live.p, live.h > 0 ? live.h : 0)
      const lo = Math.min(o, live.p, live.l > 0 ? live.l : live.p)
      return [...bars, [tn, o, hi, lo, live.p, live.v]]
    }
    // The session in progress comes from the row the list and the header read, every field of it: the history file's own
    // today bar carries the delayed feed's open and low, which disagreed with the row (IEEC 0.67 against 0.651 at 10:41)
    // and made the candle contradict the header beside it. Main, 2026-12-16 10:45.
    const o = live.o && live.o > 0 ? live.o : lb[1]
    const hi = Math.max(live.h > 0 ? live.h : 0, live.p, o)
    const lo = Math.min(live.l > 0 ? live.l : Infinity, live.p, o)
    return [...bars.slice(0, -1), [lb[0], o, hi, lo, live.p, Math.max(lb[5] || 0, live.v), ...lb.slice(6)]]
  }, [bars, live?.p, live?.h, live?.l, live?.v, live?.o, live?.day])
  const data = useMemo(() => {
    if (noDaily) return intra && intra.length ? agg(intra, MINS[tf] || 15) : null
    if (!bars2) return null
    if (wantI) return intra ? agg(intra, MINS[tf]) : bars2
    return tf === '1W' ? weekly(bars2) : tf === '1M' ? monthly(bars2) : bars2
  }, [bars2, tf, intra, noDaily])
  const vis = intraday ? (tf === '15m' ? 70 : tf === '1h' ? 60 : 50) : tf === '1Y' ? 252 : tf === '1D' ? 120 : 9999
  // The golden zone is measured on the bars in view, not on the whole file, so the levels belong to the swing the
  // user can actually see. Off unless switched on, like the other indicators, and nothing is drawn without a
  // completed swing on screen.
  const shown = useMemo(() => data ? data.slice(Math.max(0, data.length - Math.min(vis, data.length))) : null, [data, vis])
  const gz = useMemo(() => {
    if (!on.fz || !shown) return null
    const g = goldenZone(shown, intraday ? [0.015, 0.008, 0.004] : [0.03, 0.02, 0.01])
    if (!g) return null
    const why = srv && srv.closeGap != null ? 'gap' as const : srv && srv.secondFeed && srv.secondFeed.agree === false ? 'feed' as const : null
    return why ? { ...g, unc: true, why } : g
  }, [on.fz, shown, intraday, srv])
  const ictOut = useMemo(() => computeIct(data || [], ict, intraday, peer), [data, ict, intraday, peer])
  const ictRead = useMemo(() => readIct(data || [], ict, ictOut, intraday), [data, ict, ictOut, intraday])
  const dkey = `dr:${sym}:${tf === '1W' ? 'w' : tf === '1M' ? 'm' : intraday ? 'i' + tf : 'd'}`
  useEffect(() => { try { setDrs(JSON.parse(localStorage.getItem(dkey) || '[]')) } catch { setDrs([]) } }, [dkey])
  const saveD = (d: Dr[]) => { setDrs(d); try { localStorage.setItem(dkey, JSON.stringify(d)) } catch { /* full */ } }
  useEffect(() => { if (!full) return; document.body.classList.add('fs'); return () => document.body.classList.remove('fs') }, [full])
  const pineRes = useMemo(() => {
    if (!applied || !data) return null
    try { return { out: runPine(applied, data, sym, lang) } } catch (e) { const er = e as { message: string; line?: number }; return { err: (er.line ? `${x.lineN} ${er.line}: ` : '') + er.message } }
  }, [applied, data, sym, lang])
  const runCode = () => { localStorage.setItem('pine2', code); setApplied(code) }

  useEffect(() => {
    if (!ref || !data || data.length < 1) return
    const dark = document.documentElement.dataset.theme === 'dark'
    const c0 = dark ? { tx: '#94a3b8', gr: '#1e293b' } : { tx: '#64748b', gr: '#eef2f7' }
    const pOut = pineRes && 'out' in pineRes && pineRes.out ? pineRes.out : null
    const base = 1 + (on.rsi ? 1 : 0) + (on.macd ? 1 : 0), panes = base + (pOut && !pOut.overlay && pOut.plots.length ? 1 : 0)
    const h = full ? Math.max(240, Math.round(window.innerHeight - 215)) : (window.innerWidth >= 1024 ? Math.min(760, Math.max(440, Math.round(window.innerHeight * 0.62))) : window.innerWidth >= 600 ? 380 : 300) + (panes - 1) * 110
    const ch = createChart(ref, { height: h, layout: { background: { color: 'transparent' }, textColor: c0.tx, panes: { separatorColor: c0.gr }, attributionLogo: false }, grid: { vertLines: { color: c0.gr }, horzLines: { color: c0.gr } }, rightPriceScale: { borderVisible: false }, timeScale: { borderVisible: false, timeVisible: intraday, secondsVisible: false }, crosshair: { mode: 0, vertLine: { color: c0.tx, width: 1, style: LineStyle.Dashed, labelVisible: true, labelBackgroundColor: '#0f172a' }, horzLine: { visible: false, labelVisible: false } } })
    const c = ch.addSeries(CandlestickSeries, { upColor: '#16a34a', downColor: '#dc2626', borderVisible: false, wickUpColor: '#16a34a', wickDownColor: '#dc2626' })
    const T = (b: Bar) => b[0] as UTCTimestamp
    const few = data.length < 20 || (wantI && intra === null)
    if (few) { c.applyOptions({ upColor: 'transparent', downColor: 'transparent', wickUpColor: 'transparent', wickDownColor: 'transparent' }); const fl = ch.addSeries(LineSeries, { color: '#2563eb', lineWidth: 2, pointMarkersVisible: data.length < 20, priceLineVisible: false, lastValueVisible: false }); fl.setData(data.map(b => ({ time: T(b), value: b[4] }))); if (price) c.createPriceLine({ price, color: '#2563eb', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: '' }) }
    chR.current = ch; srR.current = c
    const idxOf = new Map<number, number>(data.map((b, i) => [b[0], i]))
    const xl = c.createPriceLine({ price: 0, color: '#0f172a', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: '' })
    xlR.current = xl
    ch.subscribeCrosshairMove(p => {
      // The pointer leaving the chart must clear the bar header as well as the headline. It cleared only the headline, so
      // the strip kept the last hovered bar and its date while the price above it went back to live: the page read as a
      // chart stuck on an October session. Main, 2026-12-20 12:22.
      if (p.time == null) { xl.applyOptions({ price: 0, axisLabelVisible: false }); setSel(null); onHoverRef.current?.(null); return }
      const i = idxOf.get(p.time as number); if (i != null) setSel(i)
      const d = p.seriesData.get(c) as { close?: number } | undefined
      if (d && d.close != null) xl.applyOptions({ price: d.close, axisLabelVisible: true })
      else xl.applyOptions({ axisLabelVisible: false })
      if (i != null) { const b = data[i], pv = i > 0 ? data[i - 1][4] : b[1]; onHoverRef.current?.({ p: b[4], ch: pv > 0 ? +(((b[4] / pv) - 1) * 100).toFixed(3) : 0 }) }
    })
    ch.timeScale().subscribeVisibleLogicalRangeChange(() => bump(n => n + 1))
    c.setData(data.map(b => ({ time: T(b), open: b[1], high: b[2], low: b[3], close: b[4] })))
    const closes = data.map(b => b[4])
    const line = (vals: (number | null)[], color: string, pane = 0, w: 1 | 2 | 3 | 4 = 1, dash = false) => { const l = ch.addSeries(LineSeries, { color, lineWidth: w, priceLineVisible: false, lastValueVisible: false, lineStyle: dash ? LineStyle.Dashed : LineStyle.Solid }, pane); l.setData(data.map((b, i) => ({ time: T(b), value: vals[i] as number })).filter(p => p.value != null && !isNaN(p.value))); return l }
    if (on.s20) line(sma(closes, 20), '#f59e0b'); if (on.s50) line(sma(closes, 50), '#3b82f6'); if (on.s200) line(sma(closes, 200), '#a855f7'); if (on.e20) line(ema(closes, 20), '#14b8a6')
    if (on.bb) { const b = boll(closes); line(b.up, '#94a3b8', 0, 1, true); line(b.lo, '#94a3b8', 0, 1, true) }
    if (on.vol) { const v = ch.addSeries(HistogramSeries, { priceFormat: { type: 'volume' }, priceScaleId: 'v', lastValueVisible: false, priceLineVisible: false }); ch.priceScale('v').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } }); v.setData(data.map(b => ({ time: T(b), value: b[5], color: b[4] >= b[1] ? '#16a34a44' : '#dc262644' }))) }
    let pane = 1
    if (on.rsi) { const rs = rsi(closes); const l = line(rs, '#0ea5e9', pane, 2); l.applyOptions({ autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: 100 } }) }); l.priceScale().applyOptions({ scaleMargins: { top: 0, bottom: 0 } }); l.attachPrimitive(new ZoneBands([{ from: 70, to: 100, color: 'rgba(220,38,38,0.12)' }, { from: 0, to: 30, color: 'rgba(22,163,74,0.12)' }], [{ value: 70, color: '#dc2626', label: '70' }, { value: 50, color: '#94a3b8', label: '50' }, { value: 30, color: '#16a34a', label: '30' }])); pane++ }
    if (on.macd) { const m = macd(closes); const hs = ch.addSeries(HistogramSeries, { priceLineVisible: false, lastValueVisible: true }, pane); hs.setData(data.map((b, i) => ({ time: T(b), value: m.hist[i], color: m.hist[i] >= 0 ? '#16a34a88' : '#dc262688' })).filter(p => !isNaN(p.value))); hs.createPriceLine({ price: 0, color: c0.tx, lineWidth: 1, lineStyle: LineStyle.Solid, axisLabelVisible: false, title: '' }); line(m.line, '#0ea5e9', pane); line(m.sig, '#f59e0b', pane); pane++ }
    const pl = (price: number, color: string, title: string, dash = true) => c.createPriceLine({ price, color, lineWidth: 1, lineStyle: dash ? LineStyle.Dashed : LineStyle.Solid, axisLabelVisible: true, title })
    if (on.lv && !intraday && bars && bars.length > 60) { const rr = read(bars as Bar[]); pl(rr.piv.r1, '#dc2626', '', true); pl(rr.piv.s1, '#16a34a', '', true); pl(rr.hi52, '#dc262666', ar ? 'أعلى سعر في السنة' : 'Yearly high', true); pl(rr.lo52, '#16a34a66', ar ? 'أدنى سعر في السنة' : 'Yearly low', true) }
    if (gz && !gz.bad) { pl(gz.r382, '#f59e0b88', '0.382'); pl(gz.r500, '#f59e0b', '0.5'); pl(gz.r618, '#f59e0b', '0.618'); pl(gz.r786, '#f59e0b88', '0.786') }
    const marks: SeriesMarker<Time>[] = []
    if (mine) {
      for (const v of mine.levels) pl(v.p, v.c, v.t)
      if (!intraday) for (const l of mine.lines) { const s = ch.addSeries(LineSeries, { color: l.c, lineWidth: 2, lineStyle: LineStyle.Dashed, priceLineVisible: false, lastValueVisible: false }); s.setData([{ time: l.a[0] as UTCTimestamp, value: l.a[1] }, { time: l.b[0] as UTCTimestamp, value: l.b[1] }]) }
    }
    // our site's own indicators
    if (ownOn.zone && !mine && row && row.zlo != null && row.zhi != null && row.sig !== 'N') { pl(row.zlo, '#16a34a', ar ? 'دخول' : 'Entry'); pl(row.zhi, '#16a34a', ar ? 'دخول' : 'Entry'); if (row.stop) pl(row.stop, '#dc2626', ar ? 'وقف' : 'Stop'); if (row.tgt) pl(row.tgt, '#2563eb', ar ? 'هدف' : 'Target') }
    if (ownOn.picks && !intraday) pks.forEach(p => {
      const ts = Date.parse(p.date) / 1000, bi = data.find(b => b[0] >= ts)
      if (bi) marks.push({ time: bi[0] as UTCTimestamp, position: 'belowBar', shape: 'arrowUp', color: '#a855f7', text: ar ? 'اختيار' : 'Pick' })
      if (['new', 'wait', 'open'].includes(p.st)) { pl(p.stop, '#dc262699', ar ? 'وقف الاختيار' : 'Pick stop'); pl(p.tgt, '#2563eb99', ar ? 'هدف الاختيار' : 'Pick target') }
    })
    // Pine output
    if (pOut) {
      const pp = pOut.overlay ? 0 : pane
      let first: ISeriesApi<'Line'> | ISeriesApi<'Histogram'> | null = null
      for (const p of pOut.plots) {
        const pts = data.map((b, i) => ({ time: T(b), value: p.values[i] as number })).filter(q => q.value != null && !isNaN(q.value))
        if (p.hist) { const s = ch.addSeries(HistogramSeries, { color: p.color, priceLineVisible: false, lastValueVisible: false }, pp); s.setData(pts); first ||= s }
        else { const s = ch.addSeries(LineSeries, { color: p.color, lineWidth: Math.min(4, Math.max(1, Math.round(p.width))) as 1 | 2 | 3 | 4, priceLineVisible: false, lastValueVisible: false, title: p.title }, pp); s.setData(pts); first ||= s }
      }
      if (first) for (const hl of pOut.hlines) first.createPriceLine({ price: hl.price, color: hl.color, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: '' })
      for (const s of pOut.shapes) if (data[s.i]) marks.push({ time: data[s.i][0] as UTCTimestamp, position: s.up ? 'belowBar' : 'aboveBar', shape: s.up ? 'arrowUp' : 'arrowDown', color: s.color, text: s.text })
    }
    if (marks.length) { marks.sort((a, b) => (a.time as number) - (b.time as number)); createSeriesMarkers(c, marks) }
    const n = Math.min(vis, data.length)
    ch.timeScale().setVisibleLogicalRange({ from: Math.max(0, data.length - n), to: data.length + 2 })
    const ro = new ResizeObserver(() => ch.applyOptions({ width: ref.clientWidth })); ro.observe(ref)
    return () => { ro.disconnect(); ch.remove() }
  }, [ref, data, on, ownOn, vis, full, pineRes, row, pks, intraday, mine, gz])
  useEffect(() => { setSel(null); onHoverRef.current?.(null) }, [data])
  if (bars === undefined) return <div className="card"><p className="note">{t.loading}</p></div>
  if (noDaily && intra === undefined) return <div className="card"><p className="note">{t.loading}</p></div>
  if (!data) return <div className="card"><p className="note">{sym === 'RMTV' ? (ar ? 'إدراج جديد، لا يوجد تاريخ بعد' : 'New listing, no history yet') : ar ? 'مفيش تاريخ أسعار للسهم ده لسه' : 'No chart history for this stock yet'}</p></div>

  const si = data ? Math.min(sel ?? data.length - 1, data.length - 1) : 0, cb = data ? data[si] : null, pc = data && si > 0 ? data[si - 1][4] : cb ? cb[1] : 0
  const step = (d: number) => { if (!data) return; const i = Math.max(0, Math.min(data.length - 1, si + d)); setSel(i); try { chR.current?.setCrosshairPosition(data[i][4], data[i][0] as UTCTimestamp, srR.current as ISeriesApi<'Candlestick'>); const ts = chR.current?.timeScale(), r = ts?.getVisibleLogicalRange(); if (ts && r && (i < r.from + 1 || i > r.to - 1)) ts.scrollToPosition(i - data.length + 1 + (r.to - r.from) / 2, false) } catch { /* ignore */ } }
  const pick = (e: React.PointerEvent) => { if (tool || !data || e.pointerType !== 'touch') return; const r = (e.currentTarget as HTMLElement).getBoundingClientRect(), l = chR.current?.timeScale().coordinateToLogical(e.clientX - r.left); if (l == null) return; const i = Math.max(0, Math.min(data.length - 1, Math.round(l as number))); setSel(i); { const pv = i > 0 ? data[i - 1][4] : data[i][1]; onHoverRef.current?.({ p: data[i][4], ch: pv > 0 ? +(((data[i][4] / pv) - 1) * 100).toFixed(3) : 0 }) } try { chR.current?.setCrosshairPosition(data[i][4], data[i][0] as UTCTimestamp, srR.current as ISeriesApi<'Candlestick'>); xlR.current?.applyOptions({ price: data[i][4], axisLabelVisible: true }) } catch { /* ignore */ } }
  const unpick = (e: React.PointerEvent) => { if (e.pointerType !== 'touch') return; try { chR.current?.clearCrosshairPosition(); xlR.current?.applyOptions({ price: 0, axisLabelVisible: false }) } catch { /* ignore */ } onHoverRef.current?.(null) }
  const dt = cb ? new Date(cb[0] * 1000).toISOString() : '', chgBar = cb && pc ? (cb[4] / pc - 1) * 100 : 0
  // The last bar's percent must agree with the header, which is priced against the session's previous close. A bar
  // series can carry a different basis across a corporate action, and two percentages on one screen is a contradiction.
  const onLast = !!data && si === data.length - 1
  const chg: number | null = onLast ? (chgLast === undefined ? chgBar : chgLast) : chgBar
  const infoBar = cb && <div className="cinfo" dir="ltr"><button onClick={() => step(-1)} aria-label="prev">‹</button>
    <div className="ci"><b>{dt.slice(0, 10)}{intraday ? ' ' + dt.slice(11, 16) : ''}</b>
      <span>{ar ? 'فتح' : 'O'} {f2(cb[1])}</span><span>{ar ? 'أعلى' : 'H'} {f2(cb[2])}</span><span>{ar ? 'أدنى' : 'L'} {f2(cb[3])}</span><span>{ar ? 'إغلاق' : 'C'} {f2(cb[4])}</span><span>{ar ? 'حجم' : 'Vol'} {cb[5] >= 1e6 ? (cb[5] / 1e6).toFixed(2) + 'M' : cb[5] >= 1e3 ? (cb[5] / 1e3).toFixed(1) + 'K' : cb[5]}</span>
      <span className={chg == null ? 'mut' : chg >= 0 ? 'up' : 'dn'}>{chg == null ? '—' : (chg > 0 ? '+' : '') + fmt(chg) + '%'}</span></div><button onClick={() => step(1)} aria-label="next">›</button></div>
  const ev = (e: React.PointerEvent) => { const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); const px = e.clientX - r.left, py = e.clientY - r.top; const l = chR.current?.timeScale().coordinateToLogical(px), p = srR.current?.coordinateToPrice(py); return l == null || p == null ? null : { l: l as number, p: p as number } }
  const xy = (q: { l: number; p: number }) => ({ x: chR.current?.timeScale().logicalToCoordinate(q.l as never) ?? -99, y: srR.current?.priceToCoordinate(q.p) ?? -99 })
  const down = (e: React.PointerEvent) => { if (!tool) return; const q = ev(e); if (!q) return; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); setCur({ k: tool, c: col, pts: tool === 'pen' ? [q] : [q, q] }) }
  const move = (e: React.PointerEvent) => { if (!cur) return; const q = ev(e); if (!q) return; setCur(cur.k === 'pen' ? { ...cur, pts: [...cur.pts, q] } : { ...cur, pts: [cur.pts[0], q] }) }
  const up = () => { if (cur) { saveD([...drs, cur]); setCur(null) } }
  const shape = (d: Dr, i: number) => { const P = d.pts.map(xy), a0 = P[0], b0 = P[P.length - 1]; const w = ref?.clientWidth || 0
    if (d.k === 'h') return <line key={i} x1={0} x2={w} y1={a0.y} y2={a0.y} stroke={d.c} strokeWidth={1.6} strokeDasharray="6 4" />
    if (d.k === 'line') return <line key={i} x1={a0.x} y1={a0.y} x2={b0.x} y2={b0.y} stroke={d.c} strokeWidth={2} strokeLinecap="round" />
    if (d.k === 'rect') return <rect key={i} x={Math.min(a0.x, b0.x)} y={Math.min(a0.y, b0.y)} width={Math.abs(a0.x - b0.x)} height={Math.abs(a0.y - b0.y)} fill={d.c + '22'} stroke={d.c} strokeWidth={1.6} />
    return <polyline key={i} points={P.map(q => q.x + ',' + q.y).join(' ')} fill="none" stroke={d.c} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" /> }
  const tools: [Dr['k'], string][] = [['line', x.line], ['h', x.h], ['rect', x.rect], ['pen', x.pen]]
  const togKeys = ['s20', 's50', 's200', 'e20', 'bb', 'vol', 'rsi', 'macd', 'lv', 'fz'] as const
  const rsiNow = data && data.length ? (() => { const rr = rsi(data.map(b => b[4])); return rr[rr.length - 1] })() : NaN
  const rzone = rsiNow >= 70 ? 'hot' : rsiNow <= 30 ? 'cold' : 'neu'
  const tfRow = <div className="chips tfrow" dir="ltr">{TFS.map(k => <button key={k} className={tf === k ? 'on' : ''} onClick={() => setTf(k)}>{k}</button>)}</div>
  const pErr = pineRes && 'err' in pineRes ? pineRes.err : ''
  const needLabel = (nd: Need, a2: boolean) => nd === 'intra' ? (a2 ? 'يحتاج شموع 15 دقيقة' : 'needs 15-minute bars') : nd === 'peer' ? (a2 ? 'يحتاج سهم مقارنة' : 'needs a comparison ticker') : nd === 'text' ? (a2 ? 'قراءة مكتوبة، بدون رسم' : 'written read, nothing drawn') : (a2 ? 'محسوب من الشموع اليومية' : 'computed from the daily bars')
  // Why a zone is named unconfirmed, in one short line: the pivot is a hair from the next extreme in its own
  // leg, or the retracement that closed the swing is a hair from its threshold, so a small revision of the
  // feed's bars can pick a different pair.
  const gzWhy = gz && gz.unc && !gz.bad
    ? (gz.why === 'gap'
      ? (ar ? 'إغلاق السلسلة عندنا مختلف عن إغلاق البورصة بأكتر من 0.5%' : 'our close differs from the exchange close by more than 0.5%')
      : gz.why === 'feed'
        ? (ar ? 'مصدر تاني مش متفق على طرف الموجة' : 'a second feed disagrees on a pivot bar')
        : gz.tie != null && gz.tie < 0.3
          ? (ar ? 'أقرب ' + (gz.tieHi != null && (gz.tieLo == null || gz.tieHi <= gz.tieLo) ? 'قمة' : 'قاع') + ' على بعد ' + gz.tie.toFixed(2) + '% من الطرف'
            : 'the next extreme is ' + gz.tie.toFixed(2) + '% away')
          : (ar ? 'الارتكاس على بعد ' + (gz.slack ?? 0).toFixed(0) + '% من حد ' + gz.thr + '%'
            : 'the closing retracement is ' + (gz.slack ?? 0).toFixed(0) + '% of its ' + gz.thr + '% threshold'))
    : ''

  return <div className={'card chartbox' + (full ? ' full' : '')}>
    <div className="chead"><button className="btn sm" onClick={() => { setFull(f => !f); setSheet(false) }}>{full ? x.shrink : x.expand}</button>{full && <b className="fsym">{sym}</b>}<span className="sp" />{full && <button className="btn sm" onClick={() => setSheet(o => !o)} aria-expanded={sheet}>{ar ? 'أدوات' : 'Tools'}</button>}
      <button className="btn sm pri" onClick={onAnalyze}>{x.analyze}</button></div>
    {mine && <div className="anban"><span>{ar ? 'التحليل مرسوم على الشارت' : 'Analysis is drawn on the chart'}</span><button className="btn sm" onClick={() => setMine(sym, null)}>{ar ? 'إزالة الرسم' : 'Remove drawing'}</button></div>}
    {data && data.length < 20 && !(wantI && intra === null) && <p className="note">{ar ? 'تاريخ قصير' : 'Short history'}</p>}
    {infoBar}
    <div className="cwrap" onPointerDown={pick} onPointerMove={e => { bump(n => n + 1); if (e.pointerType === 'touch') pick(e) }} onPointerUp={unpick} onPointerCancel={unpick} onPointerLeave={unpick} onWheel={() => bump(n => n + 1)}><div ref={setRef} dir="ltr" />
      <svg className={'ov' + (tool ? ' act' : '')} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>{(() => { if (!on.fz || !gz || gz.bad) return null; const y1 = srR.current?.priceToCoordinate(gz.r500), y2 = srR.current?.priceToCoordinate(gz.r618); if (y1 == null || y2 == null) return null; const top = Math.min(y1, y2), hgt = Math.max(2, Math.abs(y2 - y1)); return <g><rect x={0} y={top} width={ref?.clientWidth || 0} height={hgt} fill="#f59e0b22" stroke="#f59e0b66" /><text x={8} y={top + hgt / 2 + 3} fontSize="10" fill="#d97706" textAnchor="start" style={{ direction: 'ltr' }}>{ar ? (gz.unc ? 'المنطقة الذهبية · سوينج غير مؤكد' : 'المنطقة الذهبية') : (gz.unc ? 'Golden zone · swing unconfirmed' : 'Golden zone')}</text></g> })()}      {ict.master && (() => { const tsx = chR.current?.timeScale(), srx = srR.current, w = ref?.clientWidth || 0
        if (!tsx || !srx || !w) return null
        const XX = (i: number) => { const v = tsx.logicalToCoordinate(i as never); return v == null ? null : v as number }
        const YY = (p: number) => { const v = srx.priceToCoordinate(p); return v == null ? null : v as number }
        const colOf = (k: string, dir: number) => k === 'FVG' ? '#f59e0b' : k === 'BB' ? '#7c3aed' : k === 'IFVG' ? '#0ea5e9' : k === 'BPR' ? '#14b8a6' : k === 'OTE' ? '#eab308' : k === 'REJ' ? '#f472b6' : k === 'MB' ? '#a855f7' : dir === 1 ? '#16a34a' : '#dc2626'
        const tap = { pointerEvents: 'auto' as const, cursor: 'pointer' }
        const g: React.JSX.Element[] = []
        // labels are claimed first come, first served: a second label that would sit on top of one already
        // placed (dense 15-minute charts, many zones) is dropped instead of overprinting it
        const placed: { x: number; y: number; w: number }[] = []
        const free = (x: number, y: number, wid: number) => { for (const p of placed) if (Math.abs(p.y - y) < 11 && x < p.x + p.w + 4 && x + wid > p.x - 4) return false; placed.push({ x, y, w: wid }); return true }
        ictOut.bands.forEach((bd, i) => { const x1 = XX(bd.a), x2 = XX(bd.b); if (x1 == null || x2 == null) return
          g.push(<rect key={'ib' + i} x={Math.min(x1, x2)} y={0} width={Math.max(2, Math.abs(x2 - x1))} height={ref?.clientHeight || 0} fill="#2563eb10" stroke="#2563eb30" onClick={() => setIctSel(bd.d)} style={tap} />)
          g.push(<text key={'ibt' + i} x={Math.min(x1, x2) + 2} y={10} fill="#2563eb" fontSize={8} onClick={() => setIctSel(bd.d)} style={tap}>{bd.label}</text>) })
        ictOut.zones.forEach((z, i) => { const x1 = XX(z.a), x2 = XX(Math.min(z.b, data.length - 1 + 6)), y1 = YY(z.hi), y2 = YY(z.lo)
          if (x1 == null || x2 == null || y1 == null || y2 == null) return
          const l = Math.max(0, Math.min(x1, x2)), r = Math.min(w, Math.max(x1, x2)); if (r - l < 1) return
          const c = colOf(z.k, z.dir)
          g.push(<rect key={'iz' + i} x={l} y={Math.min(y1, y2)} width={r - l} height={Math.max(2, Math.abs(y2 - y1))} fill={c + '26'} stroke={c + '99'} strokeWidth={0.9} onClick={() => setIctSel(z.d)} style={tap} />)
          if (free(l + 2, Math.min(y1, y2) + 9, z.label.length * 5 + 4)) g.push(<text key={'izt' + i} x={l + 2} y={Math.min(y1, y2) + 9} fill={c} fontSize={8} fontWeight={700} onClick={() => setIctSel(z.d)} style={tap}>{z.label}</text>) })
        ictOut.lines.forEach((ln2, i) => { const y = YY(ln2.p), x1 = XX(ln2.a), x2 = XX(Math.min(ln2.b, data.length - 1 + 6))
          if (y == null) return
          const c = ln2.k === 'range' ? (ln2.label === 'EQUILIBRIUM 0.5' ? '#64748b' : ln2.label === 'PREMIUM' ? '#dc2626' : '#16a34a') : ln2.k === 'sweep' ? '#7c3aed' : ln2.k === 'pool' ? '#f59e0b' : ln2.k === 'idm' ? '#94a3b8' : ln2.k === 'ce' ? '#f59e0b' : ln2.k === 'brk' ? (ln2.strong ? '#0ea5e9' : '#64748b') : '#64748b'
          const a0 = x1 ?? 0, a1 = x2 ?? w
          g.push(<line key={'il' + i} x1={Math.max(0, a0)} y1={y} x2={Math.min(w, a1)} y2={y} stroke={c} strokeWidth={ln2.strong ? 1.4 : 1} strokeDasharray={ln2.k === 'range' ? '6 4' : '3 3'} onClick={() => setIctSel(ln2.d)} style={tap} />)
          if (free(Math.min(w - 46, Math.max(2, a1) + 2), y - 2, ln2.label.length * 5 + 4)) g.push(<text key={'ilt' + i} x={Math.min(w - 46, Math.max(2, a1) + 2)} y={y - 2} fill={c} fontSize={8} onClick={() => setIctSel(ln2.d)} style={tap}>{ln2.label}</text>) })
        ictOut.marks.forEach((m, i) => { const x = XX(m.i), b2 = data[m.i]; if (x == null || !b2) return
          const y = YY(m.up ? b2[3] : b2[2]); if (y == null) return
          if (free(x - m.label.length * 2.5, y + (m.up ? 8 : -4), m.label.length * 5 + 4)) g.push(<text key={'im' + i} x={x} y={y + (m.up ? 8 : -4)} fill={m.k === 'sweep' ? '#7c3aed' : m.k === 'disp' ? '#0ea5e9' : m.k === 'smt' ? '#f97316' : m.up ? '#16a34a' : '#dc2626'} fontSize={8} fontWeight={700} textAnchor="middle" onClick={() => setIctSel(m.d)} style={tap}>{m.label}</text>) })
        return <g key="ict">{g}</g> })()}{mine?.zones.map((z, i) => { const y1 = srR.current?.priceToCoordinate(z.hi), y2 = srR.current?.priceToCoordinate(z.lo); return y1 == null || y2 == null ? null : <g key={'z' + i}><rect x={0} y={y1} width={ref?.clientWidth || 0} height={Math.max(2, y2 - y1)} fill={z.c + '26'} stroke={z.c + '77'} /><text x={6} y={y1 - 3} fontSize="10" fill={z.c}>{z.t}</text></g> })}{[...drs, ...(cur ? [cur] : [])].map(shape)}</svg></div>
    {tfRow}
    {wantI && !noDaily && intra === null && <p className="note">{ar ? 'لا توجد بيانات 15 دقيقة لهذا السهم، يعرض اليومي' : 'No 15-minute data for this stock, showing daily'}</p>}
    <div className="chips tog"><button className={ict.master ? 'on' : ''} onClick={() => { setIctOpen(true); setIctSel(null) }} aria-expanded={ictOpen}>{ar ? 'مدرسة ICT' : 'ICT school'} <span aria-hidden>▾</span></button>{togKeys.map(k => <button key={k} className={on[k] ? 'on' : ''} onClick={() => setI(k)}>{x.tog[k]}</button>)}</div>
    {ict.master && <div className="ictread">
      <div className="ictrh"><b>{ar ? 'تحليل المدرسة للسهم ده' : 'The school read on this stock'}</b><span>{ar ? 'اضغط على أي سطر يشرح الخاصية اللي جاي منه' : 'tap any line for the property it comes from'}</span></div>
      {ictRead.map((l, i) => <button key={i} type="button" className={'ictrl ' + l.tone} onClick={() => setIctSel(l.k)}><i>{l.k}</i>{ar ? l.ar : l.en}</button>)}
    </div>}
    {ictSel && DOCS[ictSel] && <div className="tgex" role="dialog" style={{ position: 'fixed', left: 8, right: 8, bottom: 'calc(8px + env(safe-area-inset-bottom))', margin: 0, zIndex: 95, maxHeight: '46vh', overflow: 'auto', boxShadow: '0 8px 28px rgba(0,0,0,.28)' }}>
      <div><b>{ar ? TITLES[ictSel][0] : TITLES[ictSel][1]}</b><button className="ib" aria-label={ar ? 'إغلاق' : 'Close'} onClick={() => setIctSel(null)}>×</button></div>
      {[0, 1, 2, 3].map(i => <p key={i}><b>{ar ? ['إيه هو: ' , 'الرسمة معناها إيه: ', 'بنحسبها إزاي من بياناتك: ', 'إمتى تبقى غلط: '][i] : ['What it is: ', 'What the drawing means: ', 'How this app computes it: ', 'What invalidates it: '][i]}</b>{ar ? DOCS[ictSel].ar[i] : DOCS[ictSel].en[i]}</p>)}
    </div>}
    {ict.master && <p className="note"><b>{ar ? 'مدرسة ICT' : 'ICT school'}</b> · {ar ? ictOut.biasAr : ictOut.biasEn}{(ictOut.zones.length || ictOut.lines.length) ? <> · <span dir="ltr">{ictOut.zones.length} {ar ? 'منطقة' : 'zones'} · {ictOut.lines.length} {ar ? 'خط' : 'lines'}</span></> : null} · <button className="btn sm" onClick={() => setIctOpen(true)}>{ar ? 'الخصائص' : 'Properties'}</button></p>}
    {on.fz && (gz
      ? gz.bad
        ? <p className="note"><b>{ar ? 'مفيش منطقة ذهبية' : 'No golden zone'}</b> · {ar ? 'في سعر شاذ جوه الموجة، فالطرف اللي المفروض نقيس منه مش آخر قمة أو قاع فيها.' : 'the swing carries an anomalous print, so its pivot is not the extreme of its own leg.'}</p>
        : <p className="note">{ar ? 'المنطقة الذهبية' : 'Golden zone'} · {ar ? 'الموجة' : 'Swing'} <span dir="ltr">{new Date(gz.a.t * 1000).toISOString().slice(0, 10)} {f2(gz.a.p)} → {new Date(gz.b.t * 1000).toISOString().slice(0, 10)} {f2(gz.b.p)}</span> · {gz.dir === 'up' ? (ar ? 'صاعد' : 'up') : (ar ? 'هابط' : 'down')} · <span dir="ltr">0.382 {f2(gz.r382)} · 0.5 {f2(gz.r500)} · 0.618 {f2(gz.r618)} · 0.786 {f2(gz.r786)}</span> · {ar ? 'محسوبة من الشموع المعروضة' : 'from the bars shown'}{gz.unc && <> · <b>{ar ? 'سوينج غير مؤكد' : 'swing unconfirmed'}</b>: {gzWhy}</>}</p>
      : <p className="note">{ar ? 'مفيش موجة مكتملة على الشاشة دي، فمفيش مستويات ذهبية.' : 'No completed swing on this screen, so no golden levels.'}</p>)}
    {on.rsi && isFinite(rsiNow) && <div className={'rstate ' + rzone}><b dir="ltr">RSI {rsiNow.toFixed(1)}</b><span>{rzone === 'hot' ? x.rsiHot : rzone === 'cold' ? x.rsiCold : x.rsiNeu}</span></div>}
    {full && sheet && <><div className="tgback" onClick={() => setSheet(false)} /><div className="tgset" dir={ar ? 'rtl' : 'ltr'}><div className="tgsh"><b>{ar ? 'أدوات' : 'Tools'}</b><button type="button" className="ib" aria-label="close" onClick={() => setSheet(false)}>×</button></div>
      <div className="seg">{([['draw', x.draw], ['pine', x.pine], ['own', x.own]] as const).map(([k, l]) => <button key={k} className={panel === k ? 'on' : ''} onClick={() => setPanel(k)}>{l}</button>)}</div>
      {panel === 'draw' && <div className="chips tog">{tools.map(([k, l]) => <button key={k} className={tool === k ? 'on' : ''} onClick={() => setTool(tool === k ? '' : k)}>{l}</button>)}
        {COLORS.map(c => <button key={c} aria-label={c} className={'dot' + (col === c ? ' sel' : '')} style={{ background: c }} onClick={() => setCol(c)} />)}
        <button onClick={() => saveD(drs.slice(0, -1))}>{x.undo}</button><button onClick={() => saveD([])}>{x.clear}</button></div>}
      {panel === 'pine' && <div className="pine">
        <textarea dir="ltr" spellCheck={false} value={code} placeholder={x.ph} onChange={e => setCode(e.target.value)} rows={9} />
        <div className="chips"><button className="btn sm pri" onClick={runCode} disabled={!code.trim()}>{x.run}</button>
          <button className="btn sm" onClick={() => { setApplied(''); }} disabled={!applied}>{x.rm}</button>
          <select value="" onChange={e => { const ex = EXAMPLES[+e.target.value]; if (ex) { setCode(ex.code); setApplied('') } }}><option value="">{x.ex}...</option>{EXAMPLES.map((e, i) => <option key={e.name} value={i}>{e.name}</option>)}</select></div>
        {pErr && <p className="perr">{x.err}: {pErr}</p>}
        {pineRes && 'out' in pineRes && pineRes.out && <p className="note">{pineRes.out.title || 'Script'}: {pineRes.out.plots.length} plot{pineRes.out.shapes.length ? `, ${pineRes.out.shapes.length} signals` : ''}</p>}
        <p className="note">{x.pineHint}</p></div>}
      {panel === 'own' && <div className="ownp">
        <div className="chips tog"><button className={ownOn.zone ? 'on' : ''} onClick={() => setO('zone')}>{x.zone}</button><button className={ownOn.picks ? 'on' : ''} onClick={() => setO('picks')}>{x.picks}</button></div>
        {row && row.sig ? <div className="kv2">
          <div className="lbl"><span className="mut">{x.signal}</span><b className={row.sig === 'E' ? 'up' : row.sig === 'A' ? 'dn' : ''}>{x.sig[row.sig as 'E']}</b></div>
          {row.zlo != null && row.sig !== 'N' && <><div className="lbl"><span className="mut">{x.entry}</span><b dir="ltr">{f2(row.zlo)} - {f2(row.zhi || 0)}</b></div>
            <div className="lbl"><span className="mut">{x.stop}</span><b dir="ltr" className="dn">{row.stop ? f2(row.stop) : '-'}</b></div>
            <div className="lbl"><span className="mut">{x.tgt}</span><b dir="ltr" className="up">{row.tgt ? f2(row.tgt) : '-'}</b></div>
            <div className="lbl"><span className="mut">R/R</span><b dir="ltr">{row.rr ?? '-'} · ~{row.days ?? '-'} {x.days}</b></div></>}
          <div className="lbl"><span className="mut">RSI</span><b dir="ltr">{Math.round(row.rsi)}</b></div>
          {row.s50 != null && row.s200 != null && <div className="lbl"><span className="mut">SMA 50 / 200</span><b dir="ltr">{f2(row.s50)} / {f2(row.s200)}</b></div>}
        </div> : <p className="note">{x.none}</p>}
        {pks.length > 0 && <p className="note">{x.picks}: {pks.map(p => p.date.slice(5) + ' (' + p.st + ')').join(' · ')}</p>}
        <p className="note">{x.ownHint}</p></div>}
    </div></>}
    {ictOpen && <><div className="tgback" onClick={() => setIctOpen(false)} /><div className="tgset" dir={ar ? 'rtl' : 'ltr'}><div className="tgsh"><b>{ar ? 'مدرسة ICT · كل الخصائص' : 'ICT school · all properties'}</b><button type="button" className="ib" aria-label="close" onClick={() => setIctOpen(false)}>×</button></div>
      <label className="tgf"><span><b>{ar ? 'المجموعة كلها' : 'The whole group'}</b><em className="mut" style={{ display: 'block', fontSize: '.72rem', fontStyle: 'normal' }}>{ar ? 'مقفولة افتراضياً: مفيش أي حاجة على الشارت لحد ما تفتحها' : 'Off by default: nothing is drawn until you turn it on'}</em></span><input type="checkbox" checked={ict.master} onChange={e => setIctK('master', e.target.checked)} /></label>
      {GROUPS.map((g, gi) => <details className="tgg" key={gi} open={gi === 0}><summary>{ar ? g.ar : g.en}</summary>
        {CONCEPTS.filter(c => c.g === gi).map(cp => { const isOn = !!ict[cp.k]; const kk = String(cp.k); const dk = cp.doc; return <div key={kk}>
          <div className="ictrow">
            <label className="tgf"><span>{ar ? cp.ar : cp.en}<em className="mut" style={{ display: 'block', fontSize: '.72rem', fontStyle: 'normal' }}>{needLabel(cp.need, ar)}{cp.whyAr && isOn ? ' · ' + (ar ? cp.whyAr : cp.whyEn || '') : ''}</em></span><input type="checkbox" disabled={!ict.master} checked={isOn} onChange={e => setIctK(cp.k, e.target.checked)} /></label>
            <button type="button" className="ib ictq" aria-label={ar ? 'شرح الخاصية' : 'explain this property'} aria-expanded={ictDoc === kk} onClick={() => setIctDoc(ictDoc === kk ? null : kk)}>؟</button>
          </div>
          {ictDoc === kk && DOCS[dk] && <div className="ictdoc">
            {[0, 1, 2, 3].map(i => <p key={i}><b>{ar ? ['إيه هو: ', 'الرسمة معناها إيه: ', 'بنحسبها إزاي من بياناتك: ', 'إمتى تبقى غلط: '][i] : ['What it is: ', 'What the drawing means: ', 'How this app computes it: ', 'What invalidates it: '][i]}</b>{ar ? DOCS[dk].ar[i] : DOCS[dk].en[i]}</p>)}
          </div>}
          {cp.p && isOn && (cp.p.text
            ? <label className="tgf"><span>{ar ? cp.p.ar : cp.p.en}</span><input dir="ltr" value={String(ict[cp.p.k] || '')} placeholder="COMI" onChange={e => setIctK(cp.p!.k, e.target.value.toUpperCase())} /></label>
            : <label className="tgf"><span>{ar ? cp.p.ar : cp.p.en}</span><input type="number" dir="ltr" min={cp.p.min} max={cp.p.max} step={cp.p.step} value={Number(ict[cp.p.k])} onChange={e => { const v = parseFloat(e.target.value); if (isFinite(v)) setIctK(cp.p!.k, Math.min(cp.p!.max, Math.max(cp.p!.min, v))) }} /></label>)}
        </div> })}
      </details>)}
      {ict.master && <p className="note"><b>{ar ? 'القراءة' : 'Read'}</b> · {ar ? ictOut.biasAr : ictOut.biasEn}{ictOut.notes.some(nn => nn.state === 'intra') ? ' · ' + (ar ? 'في خصائص مختارة محتاجة شموع 15 دقيقة' : 'some enabled properties need 15-minute bars') : ''}</p>}
      <p className="note">{ar ? 'كل حاجة هنا محسوبة من الشموع اللي التطبيق عنده، ومفيش حاجة مرسومة غير اللي شغّلتها. الرسم تعليمي مش توصية.' : 'Everything here is computed from the bars the app holds, and nothing is drawn except what you switched on. Educational drawing, not advice.'}</p>
      <div className="chips"><button className="btn" onClick={() => setIct({ ...ICT_DEF, master: true })}>{ar ? 'الافتراضي' : 'Defaults'}</button><button className="btn" onClick={() => setIct({ ...ICT_DEF })}>{ar ? 'قفل الكل' : 'Turn all off'}</button><button className="btn pri" onClick={() => setIctOpen(false)}>{ar ? 'تم' : 'Done'}</button></div>
    </div></>}
    {!noDaily && <p className="note">{x.bars}: {new Date(data[data.length - 1][0] * 1000).toISOString().slice(0, 10)}</p>}</div>
}
