import type React from 'react'
import { createChart, CandlestickSeries, type IChartApi, type ISeriesApi, type UTCTimestamp } from 'lightweight-charts'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Bar } from './ind'
import { compute, DEF, type Params } from './smc'

const T = {
  ar: {
    expand: 'تكبير', shrink: 'تصغير', set: 'الإعدادات', close: 'إغلاق', reset: 'الافتراضي', sig: 'توقيع TradinGo Chart', few: 'عدد الشموع قليل، اتقصّر الهيكل الرئيسي', noData: 'مفيش شموع كفاية للرسم.',
    g: { str: 'هيكل السوق', liq: 'السيولة', zon: 'المناطق', pd: 'Premium / Discount', lv: 'المستويات', tr: 'نموذج الصفقة', st: 'المظهر' },
    majorOn: 'هيكل رئيسي', majorLen: 'طول السوينج الرئيسي', minorOn: 'هيكل فرعي', minorLen: 'طول السوينج الفرعي', keep: 'عدد الهياكل', trendLine: 'خط الاتجاه', tags: 'HH / HL / LH / LL',
    eqOn: 'EQH / EQL', eqTol: 'تسامح × ATR', sweepOn: 'كسر السيولة (Sweep)', sweepKeep: 'عدد الـ Sweep', idmOn: 'Inducement (IDM)',
    obOn: 'Order Blocks', obKeep: 'عدد الـ OB', ahead: 'شموع للامام', mobOn: 'MSS Order Blocks', mobKeep: 'عدد الـ M OB', bbOn: 'Breaker Blocks', bbKeep: 'عدد الـ BB',
    fvgOn: 'FVG', fvgMin: 'اقل حجم × ATR', fvgKeep: 'عدد الـ FVG', pdOn: 'اظهار المناطق', lvDay: 'اليوم السابق PDH/PDL', lvWeek: 'الاسبوع السابق PWH/PWL', lvMonth: 'الشهر السابق PMH/PML', tradeOn: 'منطقة الدخول والهدف',
    theme: 'الثيم', auto: 'تلقائي', light: 'فاتح', dark: 'غامق', tint: 'مناطق ملونة', ink: 'شموع بالحبر', size: 'حجم الخط', sigOn: 'اظهار التوقيع',
    tapHint: 'اضغط على اي علامة على الشارت لشرحها.', note: 'رسم تعليمي محسوب من اسعار الاغلاق. مش نصيحة ولا ضمان.',
    trend: { 1: 'الاتجاه العام: صاعد', '-1': 'الاتجاه العام: هابط', 0: 'الاتجاه العام: غير واضح' },
    ex: {
      BOS: ['BOS - كسر هيكل', 'السعر قفل فوق آخر قمة (او تحت آخر قاع) في نفس اتجاه الترند. معناه ان الترند مكمل.'],
      MSS: ['MSS - تغير هيكل السوق', 'اول كسر عكس الترند السابق: قفل فوق قمة في ترند هابط او تحت قاع في ترند صاعد. اشارة اولى على احتمال انعكاس.'],
      OB: ['OB - Order Block', 'آخر شمعة عكس الحركة قبل الكسر. السعر ممكن يرجع لها يختبرها قبل ما يكمل. تتلغي لو السعر قفل خارجها.'],
      MOB: ['M OB - MSS Order Block', 'الـ Order Block اللي طلع منه كسر تغير الهيكل MSS. غالبا اقوى من OB عادي.'],
      BB: ['BB - Breaker Block', 'Order Block اتكسر بقفلة عكسه، فبقى بيشتغل كمنطقة في الاتجاه المعاكس عند الرجوع ليه.'],
      FVG: ['FVG - فجوة القيمة العادلة', 'فجوة بين شمعتين حوالين شمعة قوية (الشمعة الاولى والثالثة ما اتلمسوش). السعر كتير بيرجع يملاها. بتصغر وتختفي لما السعر يملاها.'],
      SWEEP: ['Sweep - كنس السيولة', 'ذيل الشمعة عدّى مستوى قمة او قاع قديم وبعدين السعر قفل راجع جواه. معناه ان الوقفات اتاخدت والسعر ممكن يعكس.'],
      EQH: ['EQH - قمم متساوية', 'قمتين متقاربتين جدا. وقفات كتير فوقهم، فالسعر بيميل يروح يلمسهم.'],
      EQL: ['EQL - قيعان متساوية', 'قاعين متقاربين جدا. وقفات كتير تحتهم، فالسعر بيميل يروح يلمسهم.'],
      PREMIUM: ['PREMIUM - غالي', 'النص الاعلى من المدى الحالي. الشراء هنا اغلى، والبيع افضل.'],
      DISCOUNT: ['DISCOUNT - رخيص', 'النص الاسفل من المدى الحالي. الشراء هنا ارخص، والبيع اضعف.'],
      EQUILIBRIUM: ['EQUILIBRIUM - التوازن', 'منتصف المدى بين آخر قمة وآخر قاع رئيسيين.'],
      IDM: ['IDM - Inducement', 'اول تراجع صغير بعد الكسر. بيفخ المتداولين المبكرين، وكنسه بيأكد ان الحركة الحقيقية ممكن تبدأ.'],
      LEVEL: ['مستوى سيولة رئيسي', 'اعلى او اقل سعر في اليوم او الاسبوع او الشهر السابق (PDH/PDL وPWH/PWL وPMH/PML). السعر بيتجه ليها كهدف.'],
      TARGET: ['الهدف والدخول', 'منطقة الدخول هي الـ Order Block في اتجاه الترند العام، والهدف اقرب قمة (او قاع) لسه ما اتكسرت. الوقف تحت (او فوق) المنطقة. تعليمي فقط.'],
      TAG: ['HH / HL / LH / LL', 'HH قمة اعلى، HL قاع اعلى (ترند صاعد). LH قمة اقل، LL قاع اقل (ترند هابط).'],
    } as Record<string, string[]>,
  },
  en: {
    expand: 'Expand', shrink: 'Shrink', set: 'Settings', close: 'Close', reset: 'Defaults', sig: 'TradinGo Chart signature', few: 'Few bars: the major structure was shortened', noData: 'Not enough bars to draw.',
    g: { str: 'Market structure', liq: 'Liquidity', zon: 'Zones', pd: 'Premium / Discount', lv: 'Key levels', tr: 'Trade model', st: 'Style' },
    majorOn: 'Major structure', majorLen: 'Major swing length', minorOn: 'Minor structure', minorLen: 'Minor swing length', keep: 'Structures kept', trendLine: 'Trend line', tags: 'HH / HL / LH / LL',
    eqOn: 'EQH / EQL', eqTol: 'Tolerance x ATR', sweepOn: 'Liquidity sweeps', sweepKeep: 'Sweeps kept', idmOn: 'Inducement (IDM)',
    obOn: 'Order blocks', obKeep: 'OBs kept', ahead: 'Zones ahead (bars)', mobOn: 'MSS order blocks', mobKeep: 'M OBs kept', bbOn: 'Breaker blocks', bbKeep: 'BBs kept',
    fvgOn: 'FVG', fvgMin: 'Min size x ATR', fvgKeep: 'FVGs kept', pdOn: 'Show zones', lvDay: 'Previous day PDH/PDL', lvWeek: 'Previous week PWH/PWL', lvMonth: 'Previous month PMH/PML', tradeOn: 'Entry zone and target',
    theme: 'Theme', auto: 'Auto', light: 'Light', dark: 'Dark', tint: 'Tinted zones', ink: 'Ink candles', size: 'Text size', sigOn: 'Show signature',
    tapHint: 'Tap any marker on the chart to see what it means.', note: 'Educational drawing computed from closing prices. Not advice or a guarantee.',
    trend: { 1: 'Overall trend: up', '-1': 'Overall trend: down', 0: 'Overall trend: unclear' },
    ex: {
      BOS: ['BOS - Break of Structure', 'Price closed above the last swing high (or below the last swing low) in the direction of the trend. The trend continues.'],
      MSS: ['MSS - Market Structure Shift', 'The first break against the previous trend: a close above a high in a downtrend, or below a low in an uptrend. An early sign of a possible reversal.'],
      OB: ['OB - Order Block', 'The last opposite candle before the break. Price often returns to test it before continuing. It is cancelled when price closes through it.'],
      MOB: ['M OB - MSS Order Block', 'The order block that launched a market structure shift. Usually stronger than a regular OB.'],
      BB: ['BB - Breaker Block', 'An order block that was closed through. It now acts as a zone on the opposite side when price comes back to it.'],
      FVG: ['FVG - Fair Value Gap', 'A gap between candles one and three around a strong middle candle, never touched. Price often returns to fill it. It shrinks and disappears as price fills it.'],
      SWEEP: ['Sweep - Liquidity sweep', 'A wick went past an old high or low and price closed back inside. Stops were taken, and price may reverse.'],
      EQH: ['EQH - Equal highs', 'Two highs at almost the same price. Many stops sit above them, so price tends to go and take them.'],
      EQL: ['EQL - Equal lows', 'Two lows at almost the same price. Many stops sit below them, so price tends to go and take them.'],
      PREMIUM: ['PREMIUM', 'The upper half of the current range. Buying here is expensive, selling is better.'],
      DISCOUNT: ['DISCOUNT', 'The lower half of the current range. Buying here is cheaper, selling is weaker.'],
      EQUILIBRIUM: ['EQUILIBRIUM', 'The midpoint between the latest major swing high and low.'],
      IDM: ['IDM - Inducement', 'The first small pullback after a break. It lures early traders. A sweep of it can confirm the real move may start.'],
      LEVEL: ['Key liquidity level', 'The high or low of the previous day, week or month (PDH/PDL, PWH/PWL, PMH/PML). Price is drawn to these as targets.'],
      TARGET: ['Entry and target', 'The entry zone is the order block that agrees with the overall trend. The target is the nearest swing high (or low) not yet broken. The stop is beyond the zone. Educational only.'],
      TAG: ['HH / HL / LH / LL', 'HH higher high, HL higher low (uptrend). LH lower high, LL lower low (downtrend).'],
    } as Record<string, string[]>,
  },
}

type St = Params & { theme: 'auto' | 'light' | 'dark'; tint: boolean; ink: boolean; size: number; sigOn: boolean }
const KEY = 'tgc2'
const DEFS: St = { ...DEF, theme: 'dark', tint: true, ink: false, size: 10, sigOn: true }
const LIM: Record<string, [number, number, number]> = { majorLen: [8, 100, 1], minorLen: [2, 20, 1], keep: [1, 30, 1], eqTol: [0.02, 1, 0.01], sweepKeep: [0, 15, 1], obKeep: [0, 10, 1], ahead: [0, 60, 1], mobKeep: [0, 10, 1], bbKeep: [0, 10, 1], fvgMin: [0, 2, 0.05], fvgKeep: [0, 15, 1], size: [8, 14, 1] }
function load(): St { try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); const r: St = { ...DEFS }; for (const k of Object.keys(DEFS) as (keyof St)[]) { const v = o[k]; if (v !== undefined && typeof v === typeof DEFS[k]) (r as Record<string, unknown>)[k] = v }; for (const k of Object.keys(LIM)) { const [a, b] = LIM[k]; const v = (r as unknown as Record<string, number>)[k]; if (!isFinite(v) || v < a || v > b) (r as unknown as Record<string, number>)[k] = (DEFS as unknown as Record<string, number>)[k] }; return r } catch { return { ...DEFS } } }

type Lb = { id: string; x: number; y: number; t: string; c: string; ex: string; pr: number; anchor?: 'start' | 'end' | 'middle' }

const safe = (side: 'top' | 'bottom') => { const d = document.createElement('div'); d.style.cssText = `position:fixed;visibility:hidden;padding-${side}:env(safe-area-inset-${side})`; document.body.appendChild(d); const v = parseFloat(getComputedStyle(d)[side === 'top' ? 'paddingTop' : 'paddingBottom']) || 0; d.remove(); return v }
export function TgChart({ bars, lang, sym }: { bars: Bar[]; lang: string; sym?: string }) {
  const x = T[lang === 'ar' ? 'ar' : 'en'], ar = lang === 'ar'
  const [st, setSt] = useState<St>(load), [open, setOpen] = useState(false), [full, setFull] = useState(false), [vh, setVh] = useState(() => window.innerHeight), [vw, setVw] = useState(() => window.innerWidth), [sel, setSel] = useState<string | null>(null)
  const [el, setEl] = useState<HTMLDivElement | null>(null), [, bump] = useState(0)
  const chR = useRef<IChartApi | null>(null), srR = useRef<ISeriesApi<'Candlestick'> | null>(null), raf = useRef(0)
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(st)) } catch { /* private mode */ } }, [st])
  useEffect(() => { const f = () => { setVh(window.innerHeight); setVw(window.innerWidth) }; window.addEventListener('resize', f); return () => window.removeEventListener('resize', f) }, [])
  useEffect(() => { if (!full) return; document.body.classList.add('fs'); return () => document.body.classList.remove('fs') }, [full])
  const H = full ? Math.max(240, Math.round(vh - 52 - safe('top') - safe('bottom'))) : (vw >= 1024 ? Math.min(760, Math.max(480, Math.round(vh * 0.68))) : vw >= 600 ? Math.min(640, Math.max(420, Math.round(vh * 0.55))) : Math.min(620, Math.max(340, Math.round(vh * 0.62))))
  const dark = st.theme === 'auto' ? document.documentElement.dataset.theme === 'dark' : st.theme === 'dark'
  const out = useMemo(() => compute(bars, st), [bars, st])
  const n = bars.length
  useEffect(() => {
    if (!el || n < 12) return
    const gr = dark ? '#141a25' : '#eef2f7'
    const ch = createChart(el, { height: H, layout: { background: { color: dark ? '#0b0f17' : '#ffffff' }, textColor: dark ? '#94a3b8' : '#64748b', attributionLogo: false }, grid: { vertLines: { color: gr }, horzLines: { color: gr } }, rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.08, bottom: 0.1 } }, timeScale: { borderVisible: false, rightOffset: 28, barSpacing: 6, minBarSpacing: 2 } })
    const up = st.ink ? (dark ? '#e2e8f0' : '#0f172a') : '#16a34a', dn = st.ink ? (dark ? '#e2e8f0' : '#0f172a') : '#dc2626'
    const c = ch.addSeries(CandlestickSeries, { upColor: st.ink ? (dark ? '#0f172a' : '#ffffff') : up, downColor: dn, borderVisible: st.ink, borderUpColor: up, borderDownColor: dn, wickUpColor: up, wickDownColor: dn })
    c.setData(bars.map(b => ({ time: b[0] as UTCTimestamp, open: b[1], high: b[2], low: b[3], close: b[4] })))
    chR.current = ch; srR.current = c
    const tick = () => { cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(() => bump(v => v + 1)) }
    ch.timeScale().subscribeVisibleLogicalRangeChange(tick)
    ch.timeScale().setVisibleLogicalRange({ from: Math.max(-2, n - 120), to: n + 26 })
    const ro = new ResizeObserver(() => { ch.applyOptions({ width: el.clientWidth }); tick() }); ro.observe(el)
    setTimeout(tick, 30)
    return () => { cancelAnimationFrame(raf.current); ro.disconnect(); ch.remove(); chR.current = null; srR.current = null }
  }, [el, bars, n, dark, st.ink, H])
  const set = <K extends keyof St>(k: K, v: St[K]) => setSt(s => ({ ...s, [k]: v }))
  const ts = chR.current?.timeScale(), sr = srR.current
  const FW = el?.clientWidth || 0
  const psw = chR.current ? chR.current.priceScale('right').width() : 0, tsh = ts ? ts.height() : 0
  const W = Math.max(0, FW - psw), Hh = Math.max(0, H - tsh), fs = st.size + (vw >= 1024 ? 2 : vw >= 600 ? 1 : 0)
  const X = (i: number) => { const v = ts?.logicalToCoordinate(i as never); return v == null ? null : (v as number) }
  const Y = (p: number) => { const v = sr?.priceToCoordinate(p); return v == null ? null : (v as number) }
  const G = '#16a34a', R = '#dc2626', B = '#2563eb', O = '#f59e0b', P = '#7c3aed'
  const mut = dark ? '#94a3b8' : '#475569', bg = dark ? '#0b0f17' : '#ffffff'
  const under: React.JSX.Element[] = [], els: React.JSX.Element[] = [], lbs: Lb[] = []
  const alpha = st.tint ? '24' : '0f'
  if (ts && sr && W > 0 && psw > 0) {
    const ln = (key: string, x1: number | null, y1: number | null, x2: number | null, y2: number | null, c: string, dash?: string, w = 1, to = els) => { if (x1 == null || x2 == null || y1 == null || y2 == null) return; if (Math.max(x1, x2) < 0 || Math.min(x1, x2) > W) return; to.push(<line key={key} x1={x1} y1={y1} x2={x2} y2={y2} stroke={c} strokeWidth={w} strokeDasharray={dash} />) }
    const bx = (key: string, x1: number | null, x2: number | null, hi: number, lo: number, c: string, a = alpha, dash?: string) => { const y1 = Y(hi), y2 = Y(lo); if (x1 == null || x2 == null || y1 == null || y2 == null) return null; const l = Math.max(0, Math.min(x1, x2)), r = Math.min(W, Math.max(x1, x2)); if (r <= l) return null; els.push(<rect key={key} x={l} y={Math.min(y1, y2)} width={r - l} height={Math.max(1.5, Math.abs(y2 - y1))} fill={c + a} stroke={c + '88'} strokeWidth={0.8} strokeDasharray={dash} />); return { l, y: Math.min(y1, y2), h: Math.abs(y2 - y1) } }
    const far = X(n - 1 + 22) ?? W
    const brs = (['major', 'minor'] as const).flatMap(l => out.brks.filter(e => e.lvl === l).slice(-2))
    const lastBy = (ks: string[], k: number) => new Set(out.zones.filter(z => ks.includes(z.k)).sort((p, q) => q.src - p.src).slice(0, k))
    const lbZ = new Set([...lastBy(['OB', 'MOB'], 2), ...lastBy(['FVG'], 3), ...lastBy(['BB'], 1)])
    const tr0 = out.trade
    // trend lines first, so they sit under every zone
    brs.forEach((e, i) => { if (!st.trendLine) return
      const c = e.dir === 1 ? G : R; ln('tl' + i, X(e.ox), Y(e.op), X(e.b), Y(e.p), c, undefined, e.lvl === 'major' ? 1.4 : 1, under) })
    if (out.pd) {
      const a = X(out.pd.a), e = out.pd.eq
      bx('pdp', a, far, out.pd.hi, e, R, '0d'); bx('pdd', a, far, e, out.pd.lo, G, '0d')
      ln('pde', a, Y(e), far, Y(e), mut, '2 3')
      const ye = Y(e), yh = Y(out.pd.hi), yl = Y(out.pd.lo), rx = Math.max(60, far - 4)
      if (ye != null) lbs.push({ id: 'eqm', x: rx, y: ye - 3, t: 'EQUILIBRIUM', c: mut, ex: 'EQUILIBRIUM', pr: 5, anchor: 'end' })
      if (yh != null) lbs.push({ id: 'prm', x: rx, y: yh + fs + 2, t: 'PREMIUM', c: R, ex: 'PREMIUM', pr: 5, anchor: 'end' })
      if (yl != null) lbs.push({ id: 'dsc', x: rx, y: yl - 3, t: 'DISCOUNT', c: G, ex: 'DISCOUNT', pr: 5, anchor: 'end' })
    }
    out.zones.forEach((z, i) => {
      const c = z.k === 'FVG' ? O : z.k === 'BB' ? P : z.dir === 1 ? G : R
      if (tr0 && (z.k === 'OB' || z.k === 'MOB') && z.dir === tr0.dir && z.lo === tr0.lo && z.hi === tr0.hi) { const r = bx('en', X(z.a), X(z.b), z.hi, z.lo, c, '10'); if (r) lbs.push({ id: 'en', x: r.l + 3, y: r.y + fs + 2, t: 'ENTRY', c, ex: 'TARGET', pr: 2 }); return }
      const r = bx('z' + i, X(z.a), X(z.b), z.hi, z.lo, c)
      const t = z.k === 'MOB' ? 'M OB' : z.k
      if (r && lbZ.has(z)) lbs.push({ id: 'z' + i, x: r.l + 3, y: r.y + fs + 2, t, c, ex: z.k, pr: z.k === 'FVG' ? 3 : 2 })
    })
    if (out.trade) {
      const t = out.trade, edge = t.dir === 1 ? t.hi : t.lo, xa = X(n - 1), xb = X(n - 1 + 22)
      const r = bx('tgt', xa, xb, Math.max(edge, t.target), Math.min(edge, t.target), t.dir === 1 ? G : R, '08', '4 3')
      if (r) lbs.push({ id: 'tgt', x: r.l + 3, y: r.y + (t.dir === 1 ? fs + 2 : r.h - 3), t: 'TARGET ' + t.rr + 'R', c: t.dir === 1 ? G : R, ex: 'TARGET', pr: 2 })
    }
    const px = bars[n - 1][4], upL = out.levels.filter(l => l.p >= px).sort((a, b) => a.p - b.p)[0], dnL = out.levels.filter(l => l.p < px).sort((a, b) => b.p - a.p)[0]
    for (const l of [upL, dnL]) { if (!l) continue; const y = Y(l.p); if (y == null) continue; ln('l' + l.k, 0, y, W, y, B, '5 4'); lbs.push({ id: 'l' + l.k, x: W - 4, y: y - 3, t: l.k, c: B, ex: 'LEVEL', pr: 4, anchor: 'end' }) }
    out.eqs.forEach((q, i) => { const y = Y(q.p); const a = X(q.a), b = X(q.b); ln('q' + i, a, y, b, y, O, '2 3', 1.2); if (y != null && b != null) lbs.push({ id: 'q' + i, x: (a ?? b) + 2, y: q.k === 'EQH' ? y - 3 : y + fs + 1, t: q.k, c: O, ex: q.k, pr: 3 }) })
    out.sweeps.slice(0, 2).forEach((s, i) => { const y = Y(s.p), a = X(s.a), b = X(s.i); ln('s' + i, a, y, b, y, P, '4 3', 1.2); if (y != null && b != null) lbs.push({ id: 's' + i, x: b, y: s.dir === 1 ? y - 3 : y + fs + 1, t: s.name === 'Sweep' ? 'SWEEP' : s.name + ' SWEEP', c: P, ex: 'SWEEP', pr: 3, anchor: 'middle' }) })
    out.idms.forEach((d, i) => { const y = Y(d.p), a = X(d.a), b = X(Math.min(d.b, n - 1)); ln('i' + i, a, y, b, y, mut, '1 3', 1.2); if (y != null && a != null) lbs.push({ id: 'i' + i, x: a, y: d.dir === 1 ? y + fs + 1 : y - 3, t: 'IDM', c: mut, ex: 'IDM', pr: 3 }) })
    brs.forEach((e, i) => {
      const c = e.dir === 1 ? G : R, y = Y(e.p), a = X(e.a), b = X(e.b), major = e.lvl === 'major'
      ln('b' + i, a, y, b, y, c, major ? undefined : '4 3', major ? 1.6 : 1)
      if (y != null && a != null && b != null) lbs.push({ id: 'b' + i, x: (a + b) / 2, y: e.dir === 1 ? y - 3 : y + fs + 1, t: e.k, c, ex: e.k, pr: 1, anchor: 'middle' })
    })
    if (st.tags) for (const g of (['major', 'minor'] as const).flatMap(l => out.tags.filter(t => t.lvl === l).slice(-4))) { const y = Y(g.p), xx = X(g.i); if (y == null || xx == null) continue; const hi = g.k === 'HH' || g.k === 'LH'; lbs.push({ id: 'g' + g.i + g.lvl, x: xx, y: hi ? y - 4 : y + fs + 3, t: g.k, c: g.lvl === 'major' ? (g.k === 'HH' || g.k === 'HL' ? G : R) : mut, ex: 'TAG', pr: g.lvl === 'major' ? 1 : 1.5, anchor: 'middle' }) }
  }
  // label placement: every label gets a chip, stays fully inside the plot, keeps a gap from the others, and is hidden when there is no room
  const GAP = 3, sigW = 'TradinGo Chart'.length * fs * 0.55 + 8
  const placed: { l: number; r: number; t: number; b: number }[] = st.sigOn ? [{ l: 0, r: sigW + 6, t: Hh - fs - 8, b: Hh }] : []
  const shown: { q: Lb; l: number; y: number; w: number }[] = []
  for (const q of [...lbs].sort((p, r) => p.pr - r.pr)) {
    const w = q.t.length * fs * 0.62 + 6
    let l = q.anchor === 'end' ? q.x - w : q.anchor === 'middle' ? q.x - w / 2 : q.x
    if (l + w < 0 || l > W) continue
    l = Math.min(Math.max(2, l), W - w - 2)
    let ok = false, yy = q.y
    for (const dy of [0]) {
      const y = q.y + dy, b2 = { l: l - GAP, r: l + w + GAP, t: y - fs - 1 - GAP, b: y + 2 + GAP }
      if (y - fs - 1 < 2 || y + 2 > Hh - 2) continue
      if (placed.some(p => b2.l < p.r && b2.r > p.l && b2.t < p.b && b2.b > p.t)) continue
      placed.push(b2); ok = true; yy = y; break
    }
    if (ok) shown.push({ q, l, y: yy, w })
  }
  const fld = (k: keyof St, num?: boolean) => { const v = st[k]; return num ? <label key={k} className="tgf"><span>{(x as never as Record<string, string>)[k]}</span><input type="number" inputMode="decimal" dir="ltr" value={v as number} min={LIM[k][0]} max={LIM[k][1]} step={LIM[k][2]} onChange={e => { const t = parseFloat(e.target.value); if (isFinite(t)) set(k, Math.min(LIM[k][1], Math.max(LIM[k][0], t)) as never) }} /></label> : <label key={k} className="tgf"><span>{(x as never as Record<string, string>)[k]}</span><input type="checkbox" checked={!!v} onChange={e => set(k, e.target.checked as never)} /></label> }
  const ex = sel ? x.ex[sel] : null
  if (n < 12) return <p className="note">{x.noData}</p>
  const grp = (t: string, ch: React.JSX.Element[], o?: boolean) => <details className="tgg" open={o}><summary>{t}</summary>{ch}</details>
  return <div className={'tgc' + (full ? ' tgfs' : '')}>
    <div className="tgbar">{full ? <><b className="tgsym">{sym || ''}</b><span className="tgtf">D</span><span className="tgtr">{out.trend === 1 ? '▲' : out.trend === -1 ? '▼' : '–'}</span></> : <b>{x.trend[String(out.trend) as '1']}</b>}<span className="sp" /><button type="button" className="btn sm" onClick={() => setOpen(o => !o)} aria-expanded={open}>{x.set}</button><button type="button" className="btn sm" onClick={() => { setFull(f => !f); setOpen(false); setSel(null) }}>{full ? x.shrink : x.expand}</button></div>
    {out.info.shortened && <p className="note">{x.few} ({out.info.major})</p>}
    <div className="cwrap" dir="ltr" style={{ borderRadius: 10, overflow: "hidden" }}><div ref={setEl} dir="ltr" />
      <svg className="ov" width={W} height={Hh} style={{ fontSize: fs, direction: 'ltr', left: 0, right: 'auto', top: 0, bottom: 'auto', width: W, height: Hh, overflow: 'hidden' }}>
        {under}{els}
        {shown.map(({ q, l, y }) => <text key={q.id} x={l + 3} y={y} fill={q.c} fontWeight={600} fontSize={fs} stroke={bg} strokeWidth={2.5} strokeLinejoin="round" paintOrder="stroke" style={{ pointerEvents: 'auto', cursor: 'pointer' }} onClick={() => setSel(q.ex)}>{q.t}</text>)}
        {st.sigOn && <text x={6} y={Hh - 6} fill={mut} fontSize={fs} opacity={0.8}>TradinGo Chart</text>}
      </svg></div>
    {!full && <p className="note">{x.tapHint}</p>}
    {ex && <div className="tgex" role="dialog"><div><b>{ex[0]}</b><button className="ib" aria-label={x.close} onClick={() => setSel(null)}>×</button></div><p>{ex[1]}</p></div>}
    {open && <><div className="tgback" onClick={() => setOpen(false)} /><div className="tgset" dir={ar ? 'rtl' : 'ltr'}><div className="tgsh"><b>{x.set}</b><button type="button" className="ib" aria-label={x.close} onClick={() => setOpen(false)}>×</button></div>
      {grp(x.g.str, [fld('majorOn'), fld('majorLen', true), fld('minorOn'), fld('minorLen', true), fld('keep', true), fld('trendLine'), fld('tags')], true)}
      {grp(x.g.liq, [fld('eqOn'), fld('eqTol', true), fld('sweepOn'), fld('sweepKeep', true), fld('idmOn')])}
      {grp(x.g.zon, [fld('obOn'), fld('obKeep', true), fld('ahead', true), fld('mobOn'), fld('mobKeep', true), fld('bbOn'), fld('bbKeep', true), fld('fvgOn'), fld('fvgMin', true), fld('fvgKeep', true)])}
      {grp(x.g.pd, [fld('pdOn')])}
      {grp(x.g.lv, [fld('lvDay'), fld('lvWeek'), fld('lvMonth')])}
      {grp(x.g.tr, [fld('tradeOn')])}
      {grp(x.g.st, [<label key="th" className="tgf"><span>{x.theme}</span><select value={st.theme} onChange={e => set('theme', e.target.value as St['theme'])}><option value="auto">{x.auto}</option><option value="light">{x.light}</option><option value="dark">{x.dark}</option></select></label>, fld('tint'), fld('ink'), fld('size', true), fld('sigOn')])}
      <div className="chips"><button className="btn" onClick={() => setSt({ ...DEFS })}>{x.reset}</button><button className="btn pri" onClick={() => setOpen(false)}>{x.close}</button></div>
    </div></>}
    {!full && <p className="note">{x.note}</p>}
  </div>
}
