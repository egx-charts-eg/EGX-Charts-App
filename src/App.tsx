import { useEffect, useMemo, useState } from 'react'
import { Investors, NewsList, Setups, Tomorrow, useHas } from './Relay'
import { Detail } from './Stock'
import { Chat } from './Chat'
import { PicksLog } from './Picks'
import { Screener } from './Old'
import { Fair } from './Fair'
import { Pill, big, fmt, fmtP, nm, smatch, type Alert, type Pick, type Row, type Trade } from './util'


type Idx = { t: string; name: string; p: number; ch: number }
type Scan = { asOf: number; picks: Pick[]; excluded: { t: string; why: string[] }[] }
// A board entry is either "TICKER percent" for a name we track, or an object for a row whose ticker we do not carry:
// it is shown with the exchange's printed name, its price and its percent, and it links nowhere.
type BoardEntry = string | { t?: string; name?: string; close?: number; chg?: number; untracked?: boolean; vol?: number }
type BoardList = { gainers: BoardEntry[]; losers: BoardEntry[] }
type Boards = { session?: string; fetchedAt?: string; main?: BoardList; sme?: BoardList; readAt?: string; partial?: boolean; rowCount?: { main?: number; sme?: number; gainers?: number; losers?: number }; fromOfficial?: boolean }
type ListRow = { t: string; ch: number | null; p?: number; v?: number }
type Breadth = { total?: number; up?: number; flat?: number; down?: number; tradedNoPercent?: number }
type Data = { updated: string; delayed?: boolean; rows: Row[]; indices: Idx[]; gainersDetail?: ListRow[]; losersDetail?: ListRow[]; listsSession?: string; breadth?: Breadth | null; breadthSession?: string; boards?: Boards | null; boardRead?: { ok?: boolean; stale?: boolean; attemptedAt?: string; lastSuccessAt?: string; lastSuccessSession?: string; ageMinutes?: number } | null; held?: string[]; liveSession?: boolean; floor?: number; session?: string; nextSession?: string }

const T: Record<string, Record<string, string>> = {
  ar: { home: 'الرئيسية', market: 'السوق', opp: 'الفرص', more: 'المزيد', fav: 'المفضلة', indices: 'المؤشرات', breadth: 'اتساع السوق', up: 'صاعد', flat: 'ثابت', down: 'هابط', turnover: 'قيمة التداول', gainers: 'الأكثر ارتفاعا', losers: 'الأكثر انخفاضا', mainMkt: 'السوق الرئيسي', smeBoard: 'سوق الشركات الصغيرة والمتوسطة', liquid: 'الأكثر سيولة', az: 'أ-ي', search: 'ابحث بالاسم أو الرمز', all: 'الكل', sectors: 'القطاعات', price: 'السعر', vol: 'الحجم', value: 'القيمة', mcap: 'القيمة السوقية', hi: 'أعلى', lo: 'أدنى', open: 'الافتتاح', theme: 'المظهر', lang: 'اللغة', auto: 'تلقائي', dark: 'داكن', light: 'فاتح', delayed: 'الأسعار متأخرة حوالي 15 دقيقة. ليست نصيحة استثمارية. تأكد من السعر في تطبيق شركة الوساطة قبل التداول.', delayedN: 'الأسعار متأخرة حوالي {n} دقيقة. ليست نصيحة استثمارية. تأكد من السعر في تطبيق شركة الوساطة قبل التداول.', staleData: 'الصفحة غير محدّثة: البيانات عمرها {n} دقيقة.', disc: 'ليست نصيحة استثمارية. تأكد من السعر في تطبيق شركة الوساطة قبل التداول.', updated: 'آخر تحديث', soon: 'قريبا', nofav: 'ما فيش أسهم في المفضلة. اضغط النجمة جنب أي سهم.', egp: 'ج.م', close: 'إغلاق', tools: 'الأدوات', oppSoon: 'سكانر الفرص قيد البناء. هيظهر هنا مع سعر الدخول ووقف الخسارة والهدف، ومعلّم إنه إشارة سعرية مش ضمان.', chart: 'الشارت', chartNo: 'مفيش بيانات تاريخية لهذا السهم', daily: 'شارت يومي', lastBar: 'آخر شمعة',  scoreNote: 'فلتر سعري قائم على قواعد على الشموع اليومية المؤكدة. الدرجة من 100 مجرد تجميع لشروط فنية، مش توقع ومش ضمان. اختبارات سابقة ما أثبتتش ميزة تنبؤية.', asOf: 'بيانات حتى', entry: 'دخول', stop: 'وقف الخسارة', tgt: 'هدف', risk: 'المخاطرة', excl: 'مستبعد', exclN: 'أسهم مستبعدة', trades: 'الصفقات المفتوحة', addTrade: 'إضافة صفقة', qty: 'الكمية', buy: 'سعر الشراء', pl: 'الربح/الخسارة', del: 'حذف', noTrades: 'ما فيش صفقات. أضف صفقة من تفاصيل السهم.', analysis: 'تحليل فني', aboveSma50: 'فوق متوسط 50', sma50AboveSma200: 'متوسط 50 فوق 200', rsiHealthy: 'RSI صحي', near20dHigh: 'قرب أعلى 20 يوم', volumeUp: 'حجم أعلى من المعتاد', near52wHigh: 'قرب أعلى سنة', illiquid: 'سيولة ضعيفة', lowScore: 'درجة أقل من 60', wideStop: 'وقف الخسارة بعيد', stale: 'بيانات قديمة', short: 'تاريخ قصير', mismatch: 'سعر لا يطابق', noScan: 'السهم غير مدرج في الفرص الحالية', basis: 'المستويات محسوبة من إغلاق', nowP: 'السعر الآن', extended: 'مرتفع بالفعل (بعيد عن نقطة الدخول)', rulesNote: 'هذه المستويات تُحسب كل يوم من آخر إغلاق مؤكد بقاعدة بسيطة (ATR)، وهي مختلفة عن سجل التوصيات في موقع الشارتس. قد يختلف السهم بين الاثنين.', addBtn: 'أضف صفقة' , alerts: 'التنبيهات', alertAbove: 'ينبهني لما السعر يعدّي', alertBelow: 'ينبهني لما السعر ينزل عن', addAlert: 'أضف تنبيه', fired: 'اتفعّل', noAlerts: 'ما فيش تنبيهات.', alertNote: 'التنبيهات بتشتغل والتطبيق مفتوح. الإشعار وهو مقفول محتاج سيرفر (مرحلة الحسابات).', zoneBelow: 'السعر تحت منطقة الدخول', zoneIn: 'السعر جوه منطقة الدخول', zoneAbove: 'السعر فوق منطقة الدخول', livePrice: 'السعر الحالي', history: 'سجل التحليلات', noHist: 'ما فيش تحليلات لسه. افتح أي سهم وهيتسجل هنا.', clearHist: 'مسح السجل', ai: 'تحليل بالذكاء الاصطناعي', aiOff: 'غير مفعّل لسه: محتاج مفتاح Gemini على السيرفر. التحليل بالذكاء الاصطناعي رأي آلي مش نصيحة استثمارية.', aiBtn: 'حلّل السهم', tabAll: 'الكل', tabIn: 'جوه منطقة الدخول', tabWait: 'بره المنطقة (انتظار)', sectorsTab: 'القطاعات', investorsTab: 'المستثمرين', newsTab: 'الأخبار', setupsTab: 'فرص اليوم', tmrwTab: 'أفكار الغد', scanTab: 'الفلتر السعري', indicesTab: 'المؤشرات', stocksTab: 'الأسهم', avgCh: 'متوسط التغير', cnt: 'عدد الأسهم', topOpp: 'أفضل الفرص', seeAll: 'عرض الكل',loading: 'جاري التحميل...', err: 'تعذر تحميل البيانات' },
  en: { home: 'Home', market: 'Market', opp: 'Opportunities', more: 'More', fav: 'Favorites', indices: 'Indices', breadth: 'Market breadth', up: 'Up', flat: 'Flat', down: 'Down', turnover: 'Turnover', gainers: 'Top gainers', losers: 'Top losers', mainMkt: 'Main market', smeBoard: 'SME board (Nilex)', liquid: 'Most liquid', az: 'A-Z', search: 'Search name or ticker', all: 'All', sectors: 'Sectors', price: 'Price', vol: 'Volume', value: 'Value', mcap: 'Market cap', hi: 'High', lo: 'Low', open: 'Open', theme: 'Theme', lang: 'Language', auto: 'Auto', dark: 'Dark', light: 'Light', delayed: 'Prices are delayed about 15 minutes. Not investment advice. Check the price on your broker before trading.', delayedN: 'Prices are delayed about {n} minutes. Not investment advice. Check the price on your broker before trading.', staleData: 'This page is not current: the data is {n} minutes old.', disc: 'Not investment advice. Check the price on your broker before trading.', updated: 'Updated', soon: 'Soon', nofav: 'No favorites yet. Tap the star next to a stock.', egp: 'EGP', close: 'Close', tools: 'Tools', oppSoon: 'The opportunity scanner is being built. It will show entry, stop and target, labelled as a price signal, not a guarantee.', chart: 'Chart', chartNo: 'No price history for this stock', daily: 'Daily chart', lastBar: 'Last bar',  scoreNote: 'A rule-based price screen on verified daily bars. The score out of 100 only counts technical conditions. It is not a forecast or a guarantee. Past tests found no proven predictive edge.', asOf: 'Data as of', entry: 'Entry', stop: 'Stop', tgt: 'Target', risk: 'Risk', excl: 'Excluded', exclN: 'excluded stocks', trades: 'Open trades', addTrade: 'Add trade', qty: 'Quantity', buy: 'Buy price', pl: 'P/L', del: 'Delete', noTrades: 'No trades yet. Add one from a stock detail.', analysis: 'Technical analysis', aboveSma50: 'Above SMA 50', sma50AboveSma200: 'SMA 50 above 200', rsiHealthy: 'Healthy RSI', near20dHigh: 'Near 20-day high', volumeUp: 'Volume above normal', near52wHigh: 'Near 52-week high', illiquid: 'Low liquidity', lowScore: 'Score below 60', wideStop: 'Stop too wide', stale: 'Stale data', short: 'Short history', mismatch: 'Price mismatch', noScan: 'Not in the current opportunities', basis: 'Levels computed from the close of', nowP: 'Now', extended: 'Already extended (far from an entry)', rulesNote: 'These levels are recalculated daily from the last verified close with a simple ATR rule. They are not the same rule as the picks log on the charts site, so a stock can differ between the two.', addBtn: 'Add trade' , alerts: 'Alerts', alertAbove: 'Alert when price rises above', alertBelow: 'Alert when price falls below', addAlert: 'Add alert', fired: 'Triggered', noAlerts: 'No alerts.', alertNote: 'Alerts work while the app is open. Notifications when closed need the server (accounts phase).', zoneBelow: 'Price is below the entry zone', zoneIn: 'Price is inside the entry zone', zoneAbove: 'Price is above the entry zone', livePrice: 'Current price', history: 'Analysis history', noHist: 'Nothing yet. Open any stock and it is logged here.', clearHist: 'Clear history', ai: 'AI analysis', aiOff: 'Not enabled yet: needs a Gemini key on the server. AI analysis is an automated opinion, not investment advice.', aiBtn: 'Analyze stock', tabAll: 'All', tabIn: 'In entry zone', tabWait: 'Outside zone (wait)', sectorsTab: 'Sectors', investorsTab: 'Investors', newsTab: 'News', setupsTab: 'Today setups', tmrwTab: 'Tomorrow ideas', scanTab: 'Price screen', indicesTab: 'Indices', stocksTab: 'Stocks', avgCh: 'Avg change', cnt: 'Stocks', topOpp: 'Top opportunities', seeAll: 'See all',loading: 'Loading...', err: 'Could not load data' },
}
const ls = <V,>(k: string, d: V): V => { try { return JSON.parse(localStorage.getItem(k) || '') as V } catch { return d } }

const H = {
  ar: { status: ['السوق مفتوح', 'السوق مغلق', 'بيانات آخر جلسة'], qa: ['تحليل سهم', 'الفرص', 'أفكار الغد', 'صفقاتي'], pulse: 'نبض السوق', topOpp: 'أبرز الفرص اليوم', all: 'الكل', movers: 'حركة الأسهم', gain: 'الأعلى ارتفاعا', lose: 'الأكثر تراجعا', liq: 'الأعلى سيولة', prices: 'الأسعار', indices: 'المؤشرات', sectors: 'القطاعات', investors: 'المستثمرون', stocks: 'سهم', trades: 'الصفقات المفتوحة', alerts: 'التنبيهات', hist: 'سجل التحليلات', settings: 'الإعدادات', fontSize: 'حجم الخط', notif: 'إشعارات المتصفح', notifOn: 'مفعّلة', notifOff: 'تفعيل', notifNo: 'غير مدعومة في المتصفح ده', stale: 'الأسعار ممكن تكون قديمة: آخر تحديث من', news: 'أخبار السوق', favOnly: 'المفضلة', sortAll: 'الكل', moreMenu: 'المزيد', back: 'رجوع', open: 'فتح', mkt: 'السوق المصري' },
  en: { status: ['Market open', 'Market closed', 'Last session data'], qa: ['Analyze stock', 'Opportunities', 'Tomorrow ideas', 'My trades'], pulse: 'Market pulse', topOpp: "Today's top opportunities", all: 'All', movers: 'Movers', gain: 'Top gainers', lose: 'Top losers', liq: 'Most liquid', prices: 'Prices', indices: 'Indices', sectors: 'Sectors', investors: 'Investors', stocks: 'stocks', trades: 'Open trades', alerts: 'Alerts', hist: 'Analysis history', settings: 'Settings', fontSize: 'Font size', notif: 'Browser notifications', notifOn: 'On', notifOff: 'Enable', notifNo: 'Not supported in this browser', stale: 'Prices may be old: last update', news: 'Market news', favOnly: 'Favorites', sortAll: 'All', moreMenu: 'More', back: 'Back', open: 'Open', mkt: 'Egyptian market' }
}
const cairoNow = () => { const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date()); const g = (k: string) => p.find(x => x.type === k)!.value; return { d: g('weekday'), m: +g('hour') * 60 + +g('minute') } }
const marketOpen = () => { const n = cairoNow(); return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu'].includes(n.d) && n.m >= 600 && n.m < 870 }
// The exchange keeps printing for a minute or more past the 14:30 close, and the page dropped the live overlay at the
// stroke of the clock: at 14:32 on 2026-12-20 it showed prices stamped 14:10 while the exchange was still printing at
// 14:31:40, and RUBX sat outside the losers on that old price while the exchange had it as the first loser at -4.20.
// The overlay now runs from the open until 17:00, so the closing screen and the evening carry the session's last prints
// instead of reverting to a build from the middle of the session. It still stops before the open, where the worker's
// today stamp on yesterday's prices is what emptied the gainers card. Main, 2026-12-20 14:32 and 14:50.
const overlayOn = () => { const n = cairoNow(); return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu'].includes(n.d) && n.m >= 600 && n.m < 1020 }
const lastPx = new Map<string, number>()
const printAt = new Map<string, number>()
const Ico = (_: { k: string }) => null // no decorative icons by design
const NAV: Record<string, React.ReactNode> = {
  home: <path d="M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6" />,
  market: <path d="M5 20V10M12 20V4M19 20v-7M3 20h18" />,
  opp: <><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="4" /><circle cx="12" cy="12" r=".6" /></>,
  chat: <path d="M4 5h16v11H9l-5 4V5z" />,
  more: <><circle cx="5" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="19" cy="12" r="1.2" /></>,
}
const NavIco = ({ k }: { k: string }) => <svg className="nic" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{NAV[k]}</svg>

export default function App() {
  const [lang, setLang] = useState<string>(ls('lang', 'ar'))
  const [theme, setTheme] = useState<string>(ls('theme', 'auto'))
  const [fs, setFs] = useState<number>(ls('fs', 100))
  const [fallback, setFallback] = useState(false); const [tab, setTab] = useState('home'); const [csym, setCsym] = useState(''); const [auto, setAuto] = useState<{ s: string; n: number } | null>(null)
  const [sub, setSub] = useState('')
  const [data, setData] = useState<Data | null>(null)
  const [err, setErr] = useState(false)
  const [favs, setFavs] = useState<string[]>(ls('favs', []))
  const [sel, setSel] = useState<Row | null>(null)
  const [susp, setSusp] = useState<Record<string, string>>({})
  const [hist, setHist] = useState<{ t: string; p: number; score?: number; at: number }[]>(ls('hist', []))
  useEffect(() => { localStorage.setItem('hist', JSON.stringify(hist)) }, [hist])
  const [trades, setTrades] = useState<Trade[]>(ls('trades', []))
  useEffect(() => { localStorage.setItem('trades', JSON.stringify(trades)) }, [trades])
  const [alerts, setAlerts] = useState<Alert[]>(ls('alerts', []))
  useEffect(() => { localStorage.setItem('alerts', JSON.stringify(alerts)) }, [alerts])
  useEffect(() => { document.documentElement.style.fontSize = fs + '%'; localStorage.setItem('fs', JSON.stringify(fs)) }, [fs])
  useEffect(() => {
    if (!data) return
    let hit = false
    const next = alerts.map(a => { const r = data.rows.find(x => x.t === a.t); if (a.fired || !r) return a
      if (a.dir === 'above' ? r.p >= a.px : r.p <= a.px) { hit = true; const msg = `${a.t}: ${fmtP(r.p)} (${a.dir === 'above' ? '≥' : '≤'} ${fmt(a.px)})`; try { if ('Notification' in window && Notification.permission === 'granted') new Notification('EGX Market', { body: msg }) } catch {} ; return { ...a, fired: Date.now() } } return a })
    if (hit) setAlerts(next)
  }, [data])
  const t = T[lang], h = H[lang as 'ar' | 'en']
  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'; localStorage.setItem('lang', JSON.stringify(lang)) }, [lang])
  useEffect(() => {
    const apply = () => { const dark = theme === 'dark' || (theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches); document.documentElement.dataset.theme = dark ? 'dark' : 'light' }
    apply(); localStorage.setItem('theme', JSON.stringify(theme)); const m = matchMedia('(prefers-color-scheme: dark)'); m.addEventListener('change', apply); return () => m.removeEventListener('change', apply)
  }, [theme])
  useEffect(() => { localStorage.setItem('favs', JSON.stringify(favs)) }, [favs])
  useEffect(() => {
    const norm = (d: Data, nm0: Record<string, Partial<Row>>): Data => ({ ...d, indices: Array.isArray(d.indices) ? d.indices : [], rows: d.rows.map(r => ({ ...r, ...(nm0[r.t] || {}), p: r.p ?? 0, ch: (r.ch ?? null) as unknown as number, v: r.v ?? 0, val: r.val ?? 0, mc: r.mc ?? 0, h: r.h ?? r.p, l: r.l ?? r.p, o: r.o ?? r.p, en: nm0[r.t]?.en || r.en || r.t, ar: /[\u0600-\u06FF]/.test(r.ar || '') ? r.ar : nm0[r.t]?.ar || r.ar || r.t, sec: r.sec || nm0[r.t]?.sec || '', secAr: nm0[r.t]?.secAr || r.secAr || '', cls: r.cls || CLS.get(r.t) || '' })) })
    // One load cycle asks for every file at once and each step below reads its own answer from here, so the cycle costs
    // the slowest single request instead of the sum of them. The same file asked for twice in a cycle is one request.
    let cyc = new Map<string, Promise<any>>()
    // A cross-origin request is bounded. On 2026-12-27 at the close the page sat on its loading screen showing nothing but
    // «جارٍ تحميل بيانات السوق» while every served file answered 200, because the boot awaited a request to a host outside
    // this origin and a stalled request is not a rejection: the try/catch around it never fired and the page never rendered.
    // Seven seconds is enough for the worker (it answered in 1.7 seconds cold, 0.09 warm), and past that the page publishes
    // what it has. Main, 2026-12-27 14:40.
    const bounded = (u: string): { signal?: AbortSignal } => { if (!/^https?:/i.test(u)) return {}; const c = new AbortController(); setTimeout(() => c.abort(), 7000); return { signal: c.signal } }
    const J = (u: string, bust = '?'): Promise<any> => { let p = cyc.get(u); if (!p) { p = fetch(u + bust + Date.now(), { cache: 'no-store', ...bounded(u) }).then(r => { if (!r.ok) throw 0; return r.json() }); cyc.set(u, p); p.catch(() => {}) } return p }
    const get = (u: string) => J(u).then((d: Data) => { if (!d || !Array.isArray(d.rows) || d.rows.length < 50) throw 0; return d })
    // The worker is the live overlay: it is only worth a call when there is something live to show. While the session is
    // closed the page keeps its published snapshot and calls the worker at most once every five minutes, which still picks
    // up a new build without a reload. Before this, every out-of-hours poll wrote the worker's market cache for nothing -
    // the free KV tier allows 1,000 writes a day and tonight's 500 came from that - while in session nothing changes.
    // Main, 2026-12-16 23:22.
    let lastWorker = 0
    const load = async () => { cyc = new Map(); const wantWorker = overlayOn() || Date.now() - lastWorker > 3e5; if (wantWorker) lastWorker = Date.now(); void names(); const base = import.meta.env.VITE_API_BASE; if (base && wantWorker) J(base + '/api/market'); J('data/market.json'); J('data/prevclose.json'); J('data/relay/overview.json'); J('data/sectors.json'); J('data/universe-live.json'); if (Date.now() - lastOfficial > officialMs) J(OFFICIAL, '?v=' + Date.now()); let fb = false; let freshSess = false; try { const nm0 = { ...(await names()) }; try { const ov = await J('data/relay/overview.json'); for (const [k, v] of Object.entries(ov.data.names || {}) as [string, { ar?: string; en?: string; secAr?: string }][]) { const o = nm0[k] || {}; nm0[k] = { ...o, ar: /[\u0600-\u06FF]/.test(o.ar || '') ? o.ar : (/[\u0600-\u06FF]/.test(v.ar || '') ? v.ar : o.ar || v.ar), en: o.en && !/[\u0600-\u06FF]/.test(o.en) ? o.en : v.en || o.en, secAr: o.secAr || v.secAr } } } catch { /* optional */ } let d: Data = await get('data/market.json') // the rows and every classification on the page come from the published snapshot
      if (!d.indices?.length) { try { const s = await get('data/market.json'); d = { ...d, indices: s.indices } } catch { /* keep empty */ } }
            // The live worker prices the published rows: its price, volume and print time go on the row on every render, and
      // everything else stays exactly as the snapshot published it, so the classes, both certificates and the FCMI label
      // survive. Until 2026-12-15 the app did the opposite and kept the static price whenever the worker was ahead, which
      // is why BIOC read 322 at 14:20 while the exchange had 328. Main, 2026-12-15 14:49.
      try {
        const wj: { rows?: Row[] } = wantWorker ? await J('https://egx-market-api.g9mqqm.workers.dev/api/market') : { rows: [] }
        const wr: Row[] = Array.isArray(wj?.rows) ? wj.rows : []
        const w = new Map(wr.filter(r => r && r.t && Number(r.p) > 0).map(r => [r.t, r]))
        // The worker's asOf is not taken while the session is closed: before the open it stamps today on every row, and a
        // row carrying today's stamp makes the app read the feed as a session ahead of the snapshot, which turns every
        // percent into a flat 0.00 and empties the gainers card. The price and volume still fill an unpriced row; only the
        // stamp is left alone. Main, 2026-12-16 09:25.
        const openNow = marketOpen()
        const ovOn = overlayOn()
        let live = 0
        // While the session is open the worker's print is the live price and it wins on every row. Once the session is
        // closed the settled close in the snapshot is the authority and it stays, and the worker only fills a row the
        // snapshot cannot price at all. The row's asOf is a build stamp shared by all rows, not a print time, so it
        // cannot decide this. Main, 2026-12-15 15:17.
        // A row the feed does not carry keeps the published file's price, and the page said nothing about it: on 2026-12-20
        // twelve of the 300 rows were in that state (four OTC lines, two rights certificates, EGREF, and the shares SAIB, ICLE,
        // FCMI, NBKE, TYCN), so a price on screen could be a build old with no mark. The row now says so. Main, 2026-12-20 12:31.
        d = { ...d, rows: d.rows.map(r => { const x = w.get(r.t) || ((r as any).alias ? w.get((r as any).alias) : undefined); if (!x || !(Number(x.p) > 0)) return openNow && Number(r.p) > 0 ? { ...r, fileP: 1 } : r; if (!ovOn && Number(r.p) > 0) return r; const px = Number(x.p); if (lastPx.get(r.t) !== px) { lastPx.set(r.t, px); printAt.set(r.t, Date.now()) } live++; return { ...r, p: px, v: Number(x.v ?? r.v), val: Number(x.val) > 0 ? Number(x.val) : r.val, snapV: r.v, ...(ovOn ? { asOf: printAt.get(r.t) || Date.now() } : {}) } }) }
        // The index cards read the snapshot's own index array, which only changes when the pipeline publishes, so between
        // builds the main index sat at whatever the last build wrote while the market moved: EGX30 showed 50,030.00 and
        // 0.00 percent from a build nine minutes old while the exchange had it at 50,019 and falling. The worker carries
        // every index live during the session, so its value replaces the snapshot's on the same poll as the prices.
        // Main, 2026-12-20 11:38.
        const wi = (wj as unknown as { indices?: { t?: string; p?: number; ch?: number }[] })?.indices
        if (wantWorker && Array.isArray(wi) && wi.length && Array.isArray(d.indices)) {
          const m2 = new Map(wi.filter(i => i && i.t && typeof i.p === 'number' && i.p > 0).map(i => [String(i.t), i]))
          let idxLive = 0
          d = { ...d, indices: d.indices.map(x => { const y = m2.get(String(x.t || (x as unknown as { symbol?: string }).symbol)); if (!y) return x; idxLive++; return { ...x, p: Number(y.p), ch: typeof y.ch === 'number' ? y.ch : x.ch } }) }
          if (idxLive) (d as unknown as { indicesLive?: number }).indicesLive = idxLive
        }
        freshSess = live > 0
        workerFails = 0
      } catch {
        // A single failed poll is not a server outage, and out of hours the worker adds nothing the published snapshot
        // does not already carry: the page said "السيرفر مش متاح" over a settled page while the worker was answering 200
        // from outside. The banner needs two consecutive failed polls and an open market. It is counted, not retried here: an awaited retry against an unreachable host held the whole page on its loading state for eighteen seconds. Main, 2026-12-21 16:10 and 16:23.
        workerFails += 1
        fb = marketOpen() && workerFails >= 2
      }
      // Own previous close per ticker: every percent change is today's price against that close, so the
      // gainers and losers always agree with the percent shown on each row. Falls back to the feed flags if missing.
      try {
        const pc = await J('data/prevclose.json')
        const P = Object.assign({}, pc.prev || {}, pc.basis || {}) as Record<string, number>, CA = new Set<string>(pc.ca || []), TR = new Set<string>(pc.traded || []), sess = pc.session
        // While the feed is on a session the snapshot has not published yet, the previous close is the last published
        // close, which is the P.C. the exchange prints for today. Applying the published session's own P.C. here would
        // show the change of a session that already ended, which is how every percent drifted one session behind.
        // The feed's own updated string is not the test: it can lag the prices it carries, and when it did, every
        // percent was computed against the snapshot's own P.C., which belongs to a session that has already ended, so
        // the movers card flipped signs against a live market. The newest price stamp among the live rows says which
        // session the prices belong to; when that is later than the published snapshot's, the reference close is the
        // last published close, which is the P.C. the exchange prints for today.
        const CL = (pc.close || {}) as Record<string, number>
        const mxAsOf = d.rows.reduce((a: number, r: Row) => Math.max(a, Number(r.asOf) || 0), 0)
        // The day the prices belong to is the session their own rows are dated, never the stamp of the build that wrote
        // the file. A build runs every morning before the open and stamps today on every row, so the stamp made the app
        // read the feed as a session ahead of the snapshot every morning, divide every row by its own settled close, print
        // 0.00 on everything that closed flat and empty the gainers card. That is the morning failure, and it is the same
        // fault as BIOC reading 322: a comparison against the wrong clock. Main, 2026-12-16 09:40.
        const lastDateMax = d.rows.reduce((a: string, r: Row) => (typeof r.lastDate === 'string' && r.lastDate > a ? r.lastDate : a), '')
        const feedDay = lastDateMax || (mxAsOf ? cairoDay(new Date(mxAsOf).toISOString()) : cairoDay(d.updated))
        const newerFeed = !!sess && feedDay > sess
        // The reference close while the feed is on a later session than the snapshot: the row's own settled close is the
        // number the row already prints as its close and the number its chart draws, so it is preferred over the
        // snapshot's close map, which for a name on the exchange's board carries that board's P.C. and not its close.
        // NCCW is the case: the board's P.C. is 5.30, its close is 5.61, and against 5.30 a live 5.67 printed +6.98
        // percent instead of +1.07.
        // A row can carry its own hold mark, which the pipeline writes on a name whose percent it cannot defend: a
        // rights line with an unsettled corporate-action factor, for instance. The list in this file is not enough on its
        // own, because it names the share and not the certificate: on 2026-12-17 it carried DEIN while the ranked row was
        // DEIN_r1, so the page recomputed +37.12 percent from the price and the previous close and put that certificate at
        // the top of the gainers. Both marks are read here, before any percent is computed, and a tick marked either way
        // keeps its price, shows no percent and is out of every ranked list. Main, 2026-12-17 14:31. This was lost once
        // when a later edit was built on a stale local copy; it is restored here and checked in the served bundle.
        HELD = new Set([...(Array.isArray(pc.held) ? pc.held : []), ...d.rows.filter(r => !!(r as any).held).map(r => r.t)])
        // Rows the pipeline holds with a price and no percent (no verified previous close, or a zero our own series
        // cannot corroborate). The app recomputes every percent from the previous close, so it has to be told.
        NO_PCT = new Set(Array.isArray(pc.noPercent) ? pc.noPercent : [])
        HELD_WHY = (pc.heldReasons && typeof pc.heldReasons === 'object') ? pc.heldReasons as Record<string, string> : {}
        CUR_KNOWN = !!(pc.currencies && typeof pc.currencies === 'object' && Object.keys(pc.currencies).length > 0)
        // The basis stage publishes a basis only together with the kind of source and the session it came from, and this
        // map is that record. One definition of a usable basis, held in the file: the page accepts a divisor only when the
        // record is there, so a number with no source cannot produce a percent. Main, 2026-12-10 17:26.
        const BS = (pc.basisSource || {}) as Record<string, { kind?: string; source?: string; session?: string; tier?: string }>
        // A percent is shown only when the divisor is the file's own session close, or the exchange's printed P.C.
        // for a name on one of its boards. A close the file marks as coming from another session, or a name with no
        // close in the map at all, keeps its price and shows no percent: a percent a day out looks exactly like a
        // correct one, which is the worst of the three outcomes. Main, 2026-12-10 10:44.
        // The exchange P.C. for a board name arrives through the basis map once this file is rebuilt for the session;
        // using the basis of an older file would divide by the previous session's P.C., a day out, so it is not
        // special cased here. A close the file marks off session, and a name with no close in the map, publish no percent.
        const OFF = new Set<string>(Array.isArray(pc.closeOffSession) ? pc.closeOffSession : [])
        const prevOf = (r: Row): { v: number; ok: boolean } => {
          if (!newerFeed) { const bs = BS[r.t]; return { v: P[r.t], ok: P[r.t] > 0 && !OFF.has(r.t) && !!bs && !!bs.session } }
          // The row's own close counts only when it belongs to the published session. A name that did not trade in that
          // session carries an older close (SAIB carries 2026-11-18), and using it against a live price would invent a
          // 19.76 percent move on a stock that has not traded, so that case falls back to the close map.
          // When the feed is a session ahead, the divisor is that session's own close, not the basis of the session the
          // file carries. On 2026-12-23 the file was still 22 December and the live feed carried today's prices: dividing
          // today's price by the 21st's close put CRST at -6.05 in the losers while it was up 1.99 on the day, and COSG at
          // +15.56 while it was up 0.65. The row's own published price is the 22nd's close, so that is the divisor until a
          // build publishes the rolled session. Main, 2026-12-23 10:30.
          const lc = Number(r.lastClose)
          const own = Number(r.p)
          if (own > 0 && (!sess || !r.lastDate || r.lastDate === sess)) return { v: own, ok: true }
          if (lc > 0 && (!sess || !r.lastDate || r.lastDate === sess)) return { v: lc, ok: true }
          const c = CL[r.t]
          if (c > 0 && !OFF.has(r.t)) return { v: c, ok: true }
          return { v: 0, ok: false }
        }
        // Whether the list is this session's is a fact about the rows, not about the calendar: a row with a print today
        // is a row whose feed price moved off the published close or whose volume differs from the published session.
        // The header badge and the note both read this flag so they can never contradict the numbers on screen.
        // Main, 2026-12-14 10:32.
        let printedN = 0, pricedN = 0;
        // The exchange's printed close is the price on screen after the close, not the feed's last print: on 2026-12-20 the
        // page named the closes while EGREF showed 24.09 against the exchange's printed 24.05. A row takes the exchange's
        // close when we hold one for this session, its own board print or the market-watch snapshot's close for the name,
        // and the snapshot counts only when it was written after the close. A row without one keeps the feed price and is
        // counted, so the note can say how much of the set is settled instead of claiming all of it. The live session is
        // untouched: nothing is taken while the exchange is still printing. Main, 2026-12-21 09:20.
        const afterClose = cairoNow().m >= 870
        const apiWrite = String((pc.egxApi && pc.egxApi.writeTime) || '')
        const apiMins = /^\d{12}$/.test(apiWrite) ? +apiWrite.slice(8, 10) * 60 + +apiWrite.slice(10, 12) : null
        const apiCloses: Record<string, number> = afterClose && apiMins != null && apiMins >= 870 ? ((pc.egxApi && pc.egxApi.close) || {}) : {}
        // A board read taken before the close carries mid-session prints, not closes, so its closeOfficial is not a close
        // either: the read has to be stamped after 14:30 for a board row's printed close to count. Main, 2026-12-21 09:22.
        const boardsWt = String((pc.boards && (pc.boards.readAt || pc.boards.fetchedAt)) || '')
        const boardsMins = boardsWt && isFinite(Date.parse(boardsWt)) ? (() => { const q = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(boardsWt)); const g = (k: string) => +q.find(x => x.type === k)!.value; return g('hour') * 60 + g('minute') })() : null
        const boardsSettled = afterClose && boardsMins != null && boardsMins >= 870
        const settledSources = afterClose && (boardsSettled || Object.keys(apiCloses).length > 0)
        // The lists on screen carry one read stamp, and it never goes backwards. The snapshot's own board copy is written by the
// pipeline from whatever the board file said when that run started, so a build can hand the page an older read than the
// official file it already holds: the delay line read 11:55 and then 11:18 five minutes later on 2026-12-20. The newer
// read wins, whichever file it came from. Main, 2026-12-20 12:22.
        // The lists are the pipeline's, printed here and not recomputed: one ranking in one place. A row's percent and price
        // come from the same final row the pipeline ranked, so the card, the stock page and the gate cannot disagree.
        // Main, 2026-12-30 10:37 and 12:20.
        d = { ...d, breadth: ((pc as any).breadth && typeof (pc as any).breadth.total === 'number') ? (pc as any).breadth : null, breadthSession: String((pc as any).session || ''), gainersDetail: Array.isArray((pc as any).gainersDetail) ? (pc as any).gainersDetail : undefined, losersDetail: Array.isArray((pc as any).losersDetail) ? (pc as any).losersDetail : undefined, listsSession: String((pc as any).session || ''), floor: Number((pc && pc.floor) || 0), boardRead: (pc && (pc as any).boardRead) || (d as any).boardRead || null, session: sess, boards: (() => { const nb = (pc.boards && pc.boards.session === sess) ? pc.boards : null; const cur = d.boards; if (!nb) return cur || null; const tn = Date.parse(String(nb.readAt || nb.fetchedAt || '')) || 0; const tc = cur ? (Date.parse(String(cur.readAt || cur.fetchedAt || '')) || 0) : 0; if (cur && String(cur.session || '') === String(nb.session || '') && tc > tn) return cur; return nb })(), rows: d.rows.map(r => { const ocB = boardsSettled && r.official && Number(r.closeOfficial) > 0 ? Number(r.closeOfficial) : null; const ocA = Number(apiCloses[r.t]) > 0 ? Number(apiCloses[r.t]) : null; const oc = ocB != null ? ocB : ocA; const ocSrc = ocB != null ? 'board' : (ocA != null ? 'api' : null); const p = oc != null && oc > 0 ? oc : r.p; const pf = prevOf(r); const prev = pf.v; const traded = freshSess ? (r.v > 0 && r.nt !== 1 && (!r.lastDate || r.lastDate === sess || r.lastDate === cairoDay(new Date().toISOString()))) : (TR.has(r.t) || (r.v > 0 && r.lastDate === sess)); const ca = CA.has(r.t) ? 1 : (r.ca || 0); const ch = ((r.ch === null || r.ch === undefined) ? null : (pf.ok && prev > 0 && p > 0 ? +(((p / prev) - 1) * 100).toFixed(3) : 0)) as unknown as number; const mv = traded && pf.ok && prev > 0 ? 1 : 0; // A price that equals the row's own settled close while the feed is on a later session is not a print from that
          // session: the feed is still carrying the previous session's closes. Marking the row keeps the page from printing
          // 0.00 percent as if the name had traded today. Main, 2026-12-14 10:06.
          // An equal price alone cannot decide this: a name can trade today at exactly its settled close, and that is an
          // unchanged print, not a missing one. The feed carries the session's own volume, so a positive volume that
          // differs from the published session's volume is evidence of a print today, and the row stays a normal row.
          const printedToday = (Number(r.v) || 0) > 0 && Number(r.v) !== Number(r.snapV);
          const nd = newerFeed && Number(r.lastClose) > 0 && Math.abs(Number(p) - Number(r.lastClose)) < 0.0005 && !printedToday ? 1 : 0;
          const hp = !NO_PCT.has(r.t) && !HELD.has(r.t) && pf.ok && prev > 0 ? 1 : 0;
          if (hp === 1) { pricedN++; if (nd === 0 && printedToday) printedN++; }
          return { ...r, p, ch, nt: traded && !(settledSources && oc == null) ? 0 : 1, ca, mv, nd, hp, ocSrc } }) }
        d = { ...d, liveSession: pricedN > 0 && printedN * 2 > pricedN }
        PCT_READY = true
      } catch { /* keep the feed flags */ }
      // The reader commits the exchange's boards to the repo, so the app reads that file itself on a 25 minute cadence
      // and re-ranks in the browser: a same-session read shows up without a new bundle. A file whose session is older
      // than the lists already on screen never replaces them.
      try {
        if (Date.now() - lastOfficial > officialMs) {
          lastOfficial = Date.now()
          // The board file is the one thing this page fetches from outside its own origin, and when that fetch missed the
          // certificate block went with it: on 2026-12-22 the exchange's ranked rights line vanished from the gainers for one
          // reader while another saw it, with nothing said either way. The last good copy is kept and used when the fetch
          // fails, and the board's own read time is already on screen, so an old read reads as old instead of the block
          // going missing. Main, 2026-12-23.
          let o: { session?: string; readAt?: string; fetchedAt?: string; main?: unknown; sme?: unknown } | null = null
          try { o = await J(OFFICIAL, '?v=' + Date.now()) } catch { o = null }
          if (o) { try { localStorage.setItem(OFFICIAL_CACHE, JSON.stringify(o)) } catch { /* storage unavailable */ } }
          else { try { o = JSON.parse(localStorage.getItem(OFFICIAL_CACHE) || 'null') } catch { o = null } }
          officialMs = o && String(o.session || '') === cairoDay(new Date().toISOString()) ? OFFICIAL_MS_LIVE : OFFICIAL_MS
          const ob = boardsFromOfficial(o)
          if (ob) {
            // The fresher read wins, whichever side it came from. A file that is older than the lists the bundle
            // already carries must never replace them, and the note says which side the lists on screen came from.
            const mine = d.boards
            const tFile = Date.parse(String(ob.readAt || ob.fetchedAt || '')) || 0
            const tMine = mine ? (Date.parse(String(mine.readAt || mine.fetchedAt || '')) || 0) : 0
            const newerSession = !mine || String(ob.session || '') > String(mine.session || '')
            const sameSessionNewerRead = !!mine && String(ob.session || '') === String(mine.session || '') && tFile > tMine
            if (newerSession || sameSessionNewerRead) d = { ...d, boards: { ...ob, fromOfficial: true } }
          }
        }
      } catch { /* keep the last published lists */ }
      // Which session the page is serving, before that session's first build has run. settled-basis.json carries the closes
      // of the last completed session, so when its session is behind today the page is serving the session after it: on the
      // morning of 24 December the page must read session 24 with the 23rd's closes, not read the 23rd until a build lands
      // at ten past. The label only; the basis arithmetic and the lists are untouched. Main, 2026-12-23 16:04.
      try {
        if (Date.now() - lastSettled > SETTLED_MS) {
          lastSettled = Date.now()
          const st = await J(SETTLED, '?v=' + Date.now()) as { session?: string } | null
          const ss = st && String(st.session || '')
          const today = cairoDay(new Date().toISOString())
          if (ss && ss < today) {
            const nx = new Date(Date.parse(ss + 'T12:00:00Z'))
            do { nx.setUTCDate(nx.getUTCDate() + 1) } while ([5, 6].includes(nx.getUTCDay()))
            d = { ...d, nextSession: new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC' }).format(nx) }
          }
        }
      } catch { /* no label rather than a wrong one */ }
      // One sector per stock, from the profile taxonomy, so the market row, the filter chip, the stock page
      // and the English label all say the same thing. The feed's own sector column is only a fallback.
      try {
        const sj: { sectors?: Record<string, { ar?: string; en?: string }> } = await J('data/sectors.json')
        const SM = (sj && sj.sectors) || {}
        for (const v of Object.values(SM)) if (v && v.ar && v.en) { SECNAME[v.ar] = v.en; SECAR[v.en] = v.ar }
        d = { ...d, rows: d.rows.map(r => { const s2 = SM[r.t]; return s2 && s2.ar ? { ...r, secAr: s2.ar } : r }) }
      } catch { /* keep the feed sectors */ }
      // Suspended instruments live in the universe registry, not in the market rows, so keep them reachable.
      try {
        const ul: { entries?: { id: string; suspended?: boolean; note?: string }[] } = await J('data/universe-live.json')
        const sp: Record<string, string> = {}
        for (const e of (ul.entries || [])) if (e && e.suspended) sp[e.id] = e.note || ''
        setSusp(sp)
      } catch { /* no suspended registry */ }
      try {
        const mj: { rows?: { t?: string; cls?: string }[] } = await J('data/market.json')
        const cm = new Map<string, string>()
        for (const r of (mj && mj.rows) || []) if (r && r.t && r.cls) cm.set(r.t, r.cls)
        if (cm.size) CLS = cm
      } catch { /* keep the last class map */ }
      setFallback(fb); setData(norm(d, nm0)) } catch { setErr(true) } }
    let last = 0; const run = () => { if (overlayOn() || Date.now() - last > 55000) { last = Date.now(); load() } }
    run(); const i = setInterval(run, 30000); return () => clearInterval(i)
  }, [])
  const openStock = (r: Row) => { setSel(r); setHist(x => [{ t: r.t, p: r.p, at: Date.now() }, ...x.filter(y => !(y.t === r.t && Date.now() - y.at < 3600e3))].slice(0, 100)) }
  // A suspended stock has no market row, so the route has to fall back to the universe registry or the link lands on Home.
  useEffect(() => { if (!data) return; const f = () => { const m = /^#\/?stock\/([A-Za-z0-9.\-]+)/.exec(location.hash); if (!m) return; const t0 = m[1].toUpperCase(); const r = data.rows.find(y => y.t === t0) || (susp[t0] !== undefined ? ({ t: t0, p: 0, ch: 0, nt: 1, susp: 1, note: susp[t0] } as unknown as Row) : null); if (r) { setSel(r); history.replaceState(null, "", location.pathname + location.search) } }; f(); window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f) }, [data, susp])
  const toggle = (id: string) => setFavs(f => f.includes(id) ? f.filter(x => x !== id) : [...f, id])
  const go = (k: string, s = '') => { setTab(k); setSub(s); window.scrollTo(0, 0) }
  const tabs: [string, string, string][] = [['home', 'home', t.home], ['market', 'market', t.market], ['opp', 'opp', t.opp], ['chat', 'chat', lang === 'ar' ? 'المساعد' : 'Assistant'], ['more', 'more', t.more]]
  const isOpen = marketOpen()
  // The badge must not claim a live session while every price on the page is still the previous session's close. The
  // newest trade date in the list is the evidence: while the market runs and no row carries today, the header says so.
  const todayD = cairoDay(new Date().toISOString())
  const newestD = (data?.rows || []).reduce((a, r) => (typeof r.lastDate === 'string' && r.lastDate > a ? r.lastDate : a), '')
  // A page that knows which session it is serving is not stale in the banner sense: the note already says the closes are the
  // previous session's, and a banner saying it is showing yesterday while the label says session 24 is the page arguing with
  // itself. The banner is for a page that cannot tell what session it is on. Main, 2026-12-23 16:04.
  const listStale = isOpen && !data?.liveSession && !!newestD && newestD !== todayD && !data?.nextSession
  // The age of the data is the age of its newest price, not of the file that carried it: the feed's own updated stamp
  // moves on every fetch while the prices underneath can be older, and the footer printed "1 minute" beside eight
  // minute old prices on 2026-12-14 (main, 15:15). Falls back to the file's updated time when no row carries a stamp.
  const priceMs = data ? (data.rows || []).reduce((m, r) => Math.max(m, Number(r.asOf) || 0), 0) : 0
  const ageMin = data ? (Date.now() - (priceMs || Date.parse(data.updated))) / 60000 : 0
  return <>
    <header><div className="logo"><img src="logo-72.webp" srcSet="logo-72.webp 1x, logo-108.webp 2x, logo-144.webp 3x" width="36" height="36" alt="" /></div>
      <h1>TradinGo EGX Charts</h1>
      <span className={'status ' + (isOpen && !listStale ? 'open' : '')}><i />{listStale ? h.status[2] : h.status[isOpen ? 0 : 1]}</span>
      <button className="btn sm" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{lang === 'ar' ? 'EN' : 'عربي'}</button></header>
    <div className="main">
      {!data ? <div className="card">{err ? t.err : t.loading}</div> : <>
        {fallback ? <div className="warn">{lang === 'ar' ? `السيرفر مش متاح دلوقتي. البيانات من ${Math.round(ageMin)} دقيقة فاتت.` : `Server unavailable. Showing data from ${Math.round(ageMin)} min ago.`}</div> : (listStale || (isOpen && ageMin > 15)) && <div className="warn">{listStale ? (lang === 'ar' ? `الصفحة بتعرض بيانات جلسة ${newestD}، مش جلسة النهاردة. البناء ما اشتغلش من ساعتها، والأسعار دي مش أسعار السوق الحالي.` : `This page is showing the ${newestD} session, not today. The build has not run since, so these are not the current market prices.`) : (lang === 'ar' ? `${h.stale} البيانات عمرها ${Math.round(ageMin)} دقيقة والسوق مفتوح.` : `${h.stale} The data is ${Math.round(ageMin)} minutes old with the market open.`)}</div>}
        {tab === 'home' && <Home d={data} t={t} h={h} lang={lang} open={openStock} go={go} />}
        {tab === 'market' && <Market sub={sub} d={data} t={t} h={h} lang={lang} favs={favs} toggle={toggle} open={openStock} />}
        {tab === 'chat' && <Chat d={data} lang={lang} sym={csym} setSym={setCsym} auto={auto} onOpen={(s) => { const r = data.rows.find(y => y.t === s); if (r) openStock(r) }} />}
        {tab === 'opp' && <Opps sub={sub} d={data} t={t} lang={lang} open={openStock} favs={favs} toggle={toggle} />}
        {tab === 'more' && <More d={data} t={t} h={h} lang={lang} sub={sub} setSub={setSub} theme={theme} setTheme={setTheme} setLang={setLang} fs={fs} setFs={setFs} trades={trades} setTrades={setTrades} alerts={alerts} setAlerts={setAlerts} hist={hist} open={openStock} />}
        {/* The delay label is never conditional: the source is delayed and the page says so, whatever flag the feed sends (main, 2026-12-14 12:46). */}
        {/* One stamp for the page, and it is never a number of minutes the page cannot stand behind. While the market is open the
            delay sentence is the source's own; once it is closed the footer stops claiming minutes, because a closed session has
            no delay to report and the sentence read "delayed about 1 minute" over a file that was 22 minutes old (main, 2026-12-27
            15:18). The session and the file's own update time are checkable; the delay claim was not. */}
        {/* Main, 2026-12-30 11:52: the footer states the file's real age, never a fixed 15. Under 15 minutes the delay sentence
            carries the measured age; over 15 it is the stale-data sentence plus the disclaimer. */}
        <p className="foot">{isOpen ? (ageMin > 15 ? (t.staleData || '').replace('{n}', String(Math.round(ageMin))) + ' ' + (t.disc || '') : (t.delayedN || t.delayed).replace('{n}', String(Math.max(1, Math.round(ageMin))))) + ' · ' : (lang === 'ar' ? `الجلسة مقفولة · البيانات حتى جلسة ${newestD}. ليست نصيحة استثمارية. تأكد من السعر في تطبيق شركة الوساطة قبل التداول. · ` : `Session closed: data as of the ${newestD} session. Not investment advice. Check the price on your broker before trading. · `)} {(lang === 'ar' ? 'تحديث ملف البيانات' : 'Data file updated')}: {new Date(data.updated).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { timeZone: 'Africa/Cairo' })}</p>
      </>}
    </div>
    <nav className="tabs">{tabs.map(([k, i, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => go(k)}><NavIco k={i} /><span>{l}</span></button>)}</nav>
    {sel && <Detail updated={data?.updated} askAi={(s, auto) => { setCsym(s); setSel(null); setTab('chat'); if (auto) setAuto({ s, n: Date.now() }) }} r={(() => { // The card ranks the live row, so the detail must open that same row: on 2026-12-20 the card showed TYCN 12.08
// at +10.12 percent at 12:16:46 while the page it opened showed 12.00 at +9.39 percent three seconds later, because the
// detail re-resolved the ticker from the published snapshot. Whichever copy carries the newer print wins, so one ticker
// has one price on every screen. Main, 2026-12-20 12:18.
const pick = (() => { const f = data?.rows.find(y => y.t === sel.t); if (!f) return sel; const fs = Number((f as unknown as { asOf?: number }).asOf) || 0; const ss = Number((sel as unknown as { asOf?: number }).asOf) || 0; if (ss > fs && Number(sel.p) > 0) return sel; if (Number(f.p) > 0) return f; return sel })(); const base = pick; const b = boardFor(data?.boards, base.t); if (!b || !(b.close > 0)) return base; // One ticker, one number, on every screen. The lists rank and print the row's own percent, so the detail page prints the
        // same one. The exchange board stays the authority at the price it printed: when our close equals the board close the
        // percent is the exchange's own, and when our price has moved off it the percent is recomputed from the same previous
        // close the exchange used, its printed P.C., which is the number the exchange would print for this price. The board's
        // own close and read time are carried beside it and shown in the note, so the exchange figure is never lost. Before
        // this the page replaced the row with the board numbers and six of twenty names read one percent in the list and
        // another on their own page. Main, 2026-12-17 14:58.
        const same = Math.abs(Number(base.p) - b.close) < 0.0005; return { ...base, p: same ? b.close : base.p, ch: same ? b.chg : base.ch, boardAt: b.at, official: true, boardClose: b.close, boardChg: b.chg } })()} t={t} lang={lang} fav={favs.includes(sel.t)} toggleFav={() => toggle(sel.t)} addAlert={(a) => { setAlerts(x => [...x, a]); try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission() } catch {} }} close={() => setSel(null)} addTrade={(tr) => { setTrades(x => [...x, tr]); setSel(null); go('more', 'trades') }} />}
  </>
}

const SEC_EN: Record<string, string> = { 'بنوك': 'Banks', 'خدمات مالية غير مصرفية': 'Non-bank financial services', 'عقارات': 'Real estate', 'أغذية و مشروبات و تبغ': 'Food, beverages & tobacco', 'مقاولات و إنشاءات هندسية': 'Contracting & engineering', 'موارد أساسية': 'Basic resources', 'مواد البناء': 'Building materials', 'رعاية صحية و ادوية': 'Healthcare & pharma', 'اتصالات و اعلام و تكنولوجيا المعلومات': 'Telecom, media & IT', 'سياحة وترفيه': 'Tourism & leisure', 'خدمات و منتجات صناعية وسيارات': 'Industrial goods, services & autos', 'منسوجات و سلع معمرة': 'Textiles & durables', 'تجارة و موزعون': 'Trade & distributors', 'تجارة وتوزيع': 'Trade & distributors', 'بنوك وخدمات مالية': 'Banks', 'اتصالات وإعلام': 'Telecom, media & IT', 'أغذية ومشروبات وسلع استهلاكية': 'Food, beverages & tobacco', 'السوق المصري': 'Other', 'طاقة وخدمات مساندة': 'Energy & support services', 'ورق ومواد تعبئة و تغليف': 'Paper & packaging', 'خدمات تعليمية': 'Education services', 'خدمات النقل والشحن': 'Transport & shipping', 'مرافق': 'Utilities', '': 'Other' }
const SECNAME: Record<string, string> = {}
const SECAR: Record<string, string> = {}
const avgOk = (r: Row) => r.p > 0
const secKey = (r: Row) => /[\u0600-\u06FF]/.test(r.secAr || '') ? r.secAr : ''
const secName = (k: string, lang: string) => lang === 'ar' ? (k || 'أخرى') : (SECNAME[k] || SEC_EN[k] || 'Other')
// One sector, one chip: the feed prints two Arabic labels for the same sector, so the chip is keyed on the canonical
// English name and labelled in the current language.
const secKeyEn = (r: Row) => secKey(r)
// The chip is keyed on the canonical Arabic label the data carries, because sectors.mjs has already merged the spellings
// there: keying on an English name made a second set of chips for every row whose spelling was not in the map, so بنوك and
// Banks appeared side by side. English is a label, not a key. Main, 2026-12-20 11:07.
const secLabel = (k: string, lang: string) => lang === 'ar' ? (k || 'أخرى') : (SEC_EN[k] || k || 'Other')
let _names: Promise<Record<string, Partial<Row>>> | null = null
const names = (): Promise<Record<string, Partial<Row>>> => _names ||= fetch('data/names.json').then(r => r.json()).then((a: Partial<Row>[]) => Object.fromEntries(a.map(x => [x.t!, x])) as Record<string, Partial<Row>>).catch(() => ({} as Record<string, Partial<Row>>))
// Some names carry no exchange ticker in our data and the ticker field holds their ISIN. An ISIN printed beside real
// tickers reads as a broken row, so a row whose ticker is an ISIN is labelled with the company name and the code stays
// out of sight. We never invent a ticker: where we hold none, the name is the honest label.
const isinLike = (t?: string) => /^[A-Z]{2}[A-Z0-9]{9}[0-9](-[A-Z]{3})?$/.test(t || '')
// The exchange's OTC order market is its own book and is never ranked, in the app exactly as in the pipeline: the lists
// on this screen are compared with Thndr and Telda, and neither ranks OTC names. The rows stay in the market list with
// their own prices and an OTC tag. The class is the pipeline's own field: tools/boards.mjs writes cls on every row of
// data/market.json (share, otc, nilex, cert, other), so the app carries no list of tickers of its own. The rows on
// screen can come from the worker, which carries no class, so the class map is read from the published market file
// and joined by ticker. Main, 2026-12-10.
let CLS: Map<string, string> = new Map()
// Consecutive failed worker polls. One is a blip; two while the market is open is worth telling him.
let workerFails = 0
const isOtc = (t: string) => CLS.get(t) === 'otc'
const isNilex = (t: string) => CLS.get(t) === 'nilex'
// A rights or certificate line ranks only through the board, at the exchange's printed percent, never through our own
// computed ranking. Main, 2026-12-21 15:38.
const isCert = (t: string) => CLS.get(t) === 'cert'
// Names held for a source disagreement on their previous close (prevclose.json carries the list): shown in the market
// list with a tag, never ranked, because a percent we cannot stand behind must not decide the top or bottom of a list.
let HELD: Set<string> = new Set()
let NO_PCT: Set<string> = new Set()
// Why a row carries no percent, in the pipeline's own words (prevclose.json heldReasons). A row with a price and a dash
// and no reason reads as a bug or as a flat name: SAIB was the session's biggest gainer at +19.76 on the exchange and the
// page showed it as unchanged. Main, 2026-12-24 12:15: a reason nobody sees is the same as no reason.
let HELD_WHY: Record<string, string> = {}
// The currency the exchange prints for each instrument (prevclose.currencies). The page used to write EGP on every row,
// and the exchange lists ten of them in dollars: SAIB is US Dollar ($) and the page showed 3.03 EGP. Main, 2026-12-24
// 18:30: fix the label, no conversion, and where the currency is not known show nothing rather than assume pounds.
let CUR_KNOWN = false
// No percent is drawn until the previous-close file has been read. The bundle ships a baseline market.json, so the first
// paint carries the feed's own change column and a held row would flash a percent and then lose it, which is the failure
// class this page exists to avoid. Main, 2026-12-10 17:43.
let PCT_READY = false
function RowItem({ r, lang, open, fav, toggle, vol }: { r: Row; lang: string; open: (r: Row) => void; fav?: boolean; toggle?: () => void; vol?: boolean }) {
  // A board row whose ticker we do not carry: the exchange's printed name, its price and its percent, no link, no badge.
  if (r.untracked) return <div className="row"><div className="n"><b>{r.en || r.ar}</b>{(r as any).cert && <em className="catag">{(r as any).lab === 'rights' ? (lang === 'ar' ? 'حق اكتتاب' : 'Rights') : (r as any).lab === 'cert' ? (lang === 'ar' ? 'شهادة' : 'Certificate') : (lang === 'ar' ? 'غير مصنّف' : 'Unclassified')}</em>}</div><div className="p"><b>{fmtP(r.p)}<small> {lang === 'ar' ? 'ج.م' : 'EGP'}</small></b><Pill n={PCT_READY ? r.ch : null} /></div></div>
  const isin = isinLike(r.t)
  return <div className="row" role="button" tabIndex={0} onClick={() => open(r)} onKeyDown={e => e.key === 'Enter' && open(r)}>
    {toggle && <button className={'star' + (fav ? ' on' : '')} aria-label="favorite" onClick={e => { e.stopPropagation(); toggle() }}>{fav ? '★' : '☆'}</button>}
    <div className="n"><b>{isin ? nm(r, lang) : r.t}{r.nt === 1 && <em className="catag">{lang === 'ar' ? 'لم يتداول اليوم' : 'No trades today'}</em>}{isOtc(r.t) && <em className="catag">OTC</em>}{(HELD.has(r.t) || NO_PCT.has(r.t)) && <em className="catag">{lang === 'ar' ? 'قيد المراجعة' : 'Under review'}</em>}{(() => { const c = (r as unknown as { cur?: string }).cur; return c && c !== 'L.E' ? <>{' '}<em className="catag" style={{ marginInlineStart: 10, marginInlineEnd: 6 }}>{c}</em></> : null })()}</b>{!isin && <span>{nm(r, lang)}</span>}{toggle && secKey(r) && <small>{secName(secKey(r), lang)}</small>}{vol && (r.v || 0) > 0 && <small className="mut" dir="ltr">{lang === 'ar' ? 'الحجم ' : 'Vol '}{r.v.toLocaleString('en-US')}</small>}</div>
    <div className="p">{r.noData ? <b>—<small> {lang === 'ar' ? 'لا بيانات' : 'no data'}</small></b> : <b>{fmtP(r.p)}<small> {(() => { const c = (r as unknown as { cur?: string; curAr?: string }); const lab = c.cur ? (lang === 'ar' ? (c.curAr || c.cur) : c.cur) : (CUR_KNOWN ? '' : (lang === 'ar' ? 'ج.م' : 'EGP')); return lab ? ' ' + lab : '' })()}</small></b>}{PCT_READY && r.nt !== 1 && !r.noData && r.hp !== 0 && r.nd !== 1 && <Pill n={r.ch} />}{PCT_READY && r.ch == null && r.nt !== 1 && !r.noData && <em className="catag" title={HELD_WHY[r.t] || (lang === 'ar' ? 'بدون نسبة: الإغلاق السابق غير مؤكد' : 'no percent: previous close unconfirmed')}>{lang === 'ar' ? 'بدون نسبة' : 'no %'}</em>}{(r as any).cls === 'cert' && !r.noData && <em className="catag">{lang === 'ar' ? 'حق اكتتاب' : 'Rights'}</em>}{r.nd === 1 && !r.noData && <em className="catag">{lang === 'ar' ? 'آخر جلسة' : 'Last session'}</em>}{r.nt === 1 && !r.noData && r.lastDate && <small className="mut">{lang === 'ar' ? 'آخر تداول ' : 'last traded '}{new Date(r.lastDate + 'T00:00:00Z').toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' })}</small>}{r.src === 'live' && <small className="up">● LIVE</small>}</div></div>
}
type RIdx = { symbol: string; nameAr: string; value: number; change: number; changePercent: number; dataStatus?: string; dataTimestamp?: string }
// The relay overview carries each index's own provider status and timestamp. An index the provider stopped updating keeps
// its last value for ever with that value's change beside it: Tamayuz read 44,762.40 +0.51% while the provider's own stamp
// for it was 30 Nov, so the page showed a five-week-old level as today's move. The status travels onto the card, which
// prints a change only when the index actually printed today. Main, 2026-12-16 11:30.
const useIdx = (d: Data): RIdx[] => { const [x, setX] = useState<RIdx[] | null>(null); useEffect(() => { fetch('data/relay/overview.json').then(r => r.ok ? r.json() : null).then(o => setX(o?.data?.indices || null)).catch(() => {}) }, []); const st = new Map((x || []).map(i => [i.symbol, i])); const base = d.indices && d.indices.length ? d.indices.map(i => ({ symbol: i.t, nameAr: i.name, value: i.p, change: 0, changePercent: i.ch })) : (x || []); return base.map(i => { const m = st.get(i.symbol); if (!m) return i; // The relay's entry may belong to an older session: on 2026-12-20 it still carried 17 December for EGX30 and EGX70 while our own feed had today's print, and taking it overwrote a good number with a stale one and put a «بدون تحديث» label on the card. He asked for the correct number, never a label, so a relay entry from an older day does not replace a value we already have. Main, 2026-12-20 10:36.
  // Our own feed is the number: the relay carries four indices stamped today that still hold Thursday's close (EGX100 21,518.40 against our 21,832.90), so taking its value at all put a session-old number on a card with no marker, which is worse than the marker. market.json is the source whenever it has the index; the relay only fills a symbol it does not carry. Main, 2026-12-20 10:42.
  if (typeof i.value === 'number' && i.value > 0) return i; return { ...i, value: m.value, changePercent: m.changePercent, dataStatus: m.dataStatus, dataTimestamp: m.dataTimestamp } }) }
const IDX_EN: Record<string, string> = { EGX30: 'EGX30', EGX70EWI: 'EGX70 EWI', EGX100EWI: 'EGX100 EWI', SHARIAH: 'EGX33 Shariah', EGX30CAPPED: 'EGX30 Capped', 'EGX35-LV': 'EGX35 Low Vol', TAMAYUZ: 'Tamayuz' }
const IDX_AR: Record<string, string> = { EGX30: 'EGX30', EGX70EWI: 'EGX70 EWI', EGX100EWI: 'EGX100 EWI', SHARIAH: 'مؤشر الشريعة EGX33', EGX30CAPPED: 'EGX30 المحدد الأوزان', 'EGX35-LV': 'EGX35 منخفض التقلب', TAMAYUZ: 'تميز' }
// The index name is Latin on every card, in both languages: he asked for the main indices in English, and an index
// is quoted by its code, not by a translation of it. The Arabic name stays underneath as a subtitle so nothing is lost.
// Main, 2026-12-16 10:40.
const idxName = (i: RIdx) => IDX_EN[i.symbol] || i.symbol
const idxSub = (i: RIdx, lang: string) => (lang === 'ar' ? IDX_AR[i.symbol] || '' : '')
const IdxCard = ({ i, lang }: { i: RIdx; lang: string }) => {
  const day = i.dataTimestamp ? cairoDay(i.dataTimestamp) : ''
  const today = cairoDay(new Date().toISOString())
  // A percent is worth printing when the snapshot belongs to today: a live print, or the close the exchange settles
  // after the session, which is what the relay now delivers. An older stamp means the series stopped, so the card
  // carries its date and no number. Hiding a good close is the same class of error as showing a bad number.
  const fresh = i.dataStatus ? ((i.dataStatus === 'LIVE' || i.dataStatus === 'END_OF_DAY') && day === today) : true
  const dateTxt = day ? new Date(day + 'T12:00:00Z').toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' }) : ''
  return <div className="idxc"><div className="top"><b dir="ltr">{idxName(i)}</b>{fresh ? <Pill n={i.changePercent} /> : <span className="mut" style={{ fontSize: 11 }}>{lang === 'ar' ? 'بدون تحديث' : 'not updated'}{dateTxt ? ' · ' + dateTxt : ''}</span>}</div><div className="val" dir="ltr">{fmt(i.value)}</div>{idxSub(i, lang) ? <div className="mut" style={{ fontSize: 11, marginTop: 2 }}>{idxSub(i, lang)}</div> : null}</div>
}
// The exchange's boards are committed to the repo by the reader, so the app can read that file itself and show a
// same-session read without waiting for a new bundle. The page keeps the read time and the session on screen, and when
// the file is missing or older than the session it already has, it keeps the last published lists with their own label.
// The board file and the settled basis are copied into the artifact by the build, so they come from this page's own
// origin. They used to be fetched from raw.githubusercontent.com, which made a third-party host part of the boot: on
// 2026-12-27 the page never left its loading screen while every served file was fine. Same origin now, and the fetch is
// bounded anyway. Main, 2026-12-27 14:40.
const OFFICIAL = 'data/official.json'
// The basis the next session will divide by, written by tools/settle-basis.mjs. It is the only place that says which
// session the page is serving before the first build of that session has run, so the label is read from it and nothing
// else is: not the basis arithmetic, not which rows are in which list. Main, 2026-12-23 16:04.
const SETTLED = 'data/settled-basis.json'
// The last board read this browser saw, kept so a missed fetch cannot empty the certificate block.
const OFFICIAL_CACHE = 'egx.official.lastGood'
const OFFICIAL_MS = 25 * 60 * 1000
const OFFICIAL_MS_LIVE = 60 * 1000
let lastOfficial = 0
// How often to re-read the board file: every minute while the file is on today's session, so an open tab follows the
// exchange within a minute of a publish, and every 25 minutes otherwise, when there is nothing new to pick up.
let lastSettled = 0
const SETTLED_MS = 30 * 60 * 1000
let officialMs = OFFICIAL_MS
const boardsFromOfficial = (o: any): Boards | null => {
  if (!o || !o.session) return null
  // A tracked row carries the exchange's close as well as its percent: the row shows both of the exchange's numbers or
  // neither, because a percent from one source beside a price from another cannot be checked against either.
  const row = (r: any): BoardEntry | null => (r && r.t ? r.t + ' ' + (Number(r.chg) || 0).toFixed(3) + ' ' + (Number(r.close) || 0) : (r && r.name ? { untracked: true, name: String(r.name), close: Number(r.close) || 0, chg: Number(r.chg) || 0, vol: Number(r.vol) || 0 } : null))
  const main = o.main || {}, smeRows = (Array.isArray(o.sme) ? o.sme : []).filter((r: any) => r && r.t)
  const gain = smeRows.filter((r: any) => Number(r.chg) > 0).sort((a: any, b: any) => Number(b.chg) - Number(a.chg))
  const lose = smeRows.filter((r: any) => Number(r.chg) < 0).sort((a: any, b: any) => Number(a.chg) - Number(b.chg))
  const b: Boards = { session: String(o.session), fetchedAt: o.fetchedAt, readAt: o.fetchedAt, partial: !!o.partial, rowCount: o.rowCount || {}, fromOfficial: true,
    main: { gainers: (main.gainers || []).map(row).filter((x: BoardEntry | null): x is BoardEntry => !!x), losers: (main.losers || []).map(row).filter((x: BoardEntry | null): x is BoardEntry => !!x) },
    sme: { gainers: gain.map(row).filter((x: BoardEntry | null): x is BoardEntry => !!x), losers: lose.map(row).filter((x: BoardEntry | null): x is BoardEntry => !!x) } }
  return b.main!.gainers.length || b.main!.losers.length || b.sme!.gainers.length || b.sme!.losers.length ? b : null
}
// The movers come from the exchange's boards, which are a session of their own. When that session is not today's, the
// page says so in plain words, because a list from Sunday's close shown next to a live market reads as if it were live.
// A session is a Cairo trading day. The live feed and the published snapshot can be on different ones, and a page
// that mixes them shows yesterday's close and percent beside today's high and volume.
const cairoDay = (s?: string) => { const t = Date.parse(s || ''); return isFinite(t) ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date(t)) : '' }
// A feed row carries the delayed feed's price, and the only honest time to print beside it is the feed's own. A chip
// counting minutes since the snapshot labelled fifteen-minute-old prices as a minute old, so the row carries no
// relative age at all: the section prints the feed's own price time, and it is the same time for every row in the list.
const FeedNote = ({ lang, rows, at, delayed, boardAt, boardOk = true, boardFailed = false, live, closed, nextSession, dataAt, barsStarted }: { lang: string; rows: Row[]; at?: string; delayed: string; boardAt?: string; boardOk?: boolean; boardFailed?: boolean; live?: boolean; closed?: boolean; nextSession?: string; dataAt?: string; barsStarted?: number }) => {
  // The stamp describes the data, not the read. livePrintAt is when we read the feed, and a page that prints it claims to
  // be fresher than the file it is showing: on 2026-12-24 the note said 10:11 while the file was built at 09:56. The order is
  // the rows' own price time, then the file's updated time, and the read time only when neither exists. Main, 2026-12-24 10:12.
  // The stamp is the file's own assembly time. Not livePrintAt, which is when we read the feed, and not the rows' asOf,
  // which for an overlay-priced row is the moment our client saw the price change: both are receive clocks, and a receive
  // clock on the page claims the prices are fresher than they are. Main, 2026-12-24 10:12 and 10:43.
  const d0 = (dataAt && isFinite(Date.parse(dataAt)) ? new Date(dataAt) : (at && isFinite(Date.parse(at)) ? new Date(at) : null))
  // The list has to say which day its prices belong to, not only what time they were read. A read from an earlier
  // session printed as "prices as of 20:51" reads as today, and while a session is running the delay sentence then
  // claims a fifteen-minute lag on prices that are days old. Main, 2026-12-13 00:54: the date goes beside the time
  // whenever the read is not today's, and a read from an earlier session during market hours says so in place of the
  // delay wording instead of borrowing it.
  const readDay = d0 ? cairoDay(d0.toISOString()) : ''
  const todayDay = cairoDay(new Date().toISOString())
  const offDay = !!readDay && readDay !== todayDay
  const openNow = marketOpen()
  // The newest trade date in the list is the only evidence of which session the prices belong to. The relay feed stamps
  // its own rows with the current time even while it is still carrying the previous session's closes, so a timestamp is
  // not proof of a session: while the market is open and no name in the list has traded today, the list is not this
  // session's. Main, 2026-12-13 00:54.
  const snapLast = rows.reduce((a, r) => (typeof r.lastDate === 'string' && r.lastDate > a ? r.lastDate : a), '')
  const notCurrent = openNow && !!snapLast && snapLast !== todayDay
  // The session is judged by the rows, not by the snapshot date: when the list holds prints from today the note says so,
  // even though the published file it was seeded from is a session old. Main, 2026-12-14 10:32.
  const staleNow = openNow && !live && (offDay || notCurrent)
  // Whether or not the session is running, an older session's prices are named by their session date rather than by the
  // clock: the clock time on screen is the feed's own stamp, and it reads as today even when the closes are days old.
  // When the rows carry today's prints the prices are today's, whatever date the published file has, so the note names
  // the feed time and not the file date. Main, 2026-12-14 10:32.
  const showSession = !live && !!snapLast && (snapLast !== todayDay || offDay)
  const dayLabel = snapLast ? new Date(snapLast + 'T00:00:00Z').toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' }) : ''
  // A list can hold two sessions at once: names that traded today beside names still on an earlier close. One fresh
  // trade is not proof the list is current, so while the session runs the note counts the names that are not on
  // today's close and says so, instead of letting the newest trade date speak for the whole list. Main, 2026-12-13 01:04.
  const olderN = rows.filter(r => typeof r.lastDate === 'string' && r.lastDate < todayDay).length
  const when = (d: Date, withDate: boolean) => d.toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { timeZone: 'Africa/Cairo', ...(withDate ? { day: 'numeric', month: 'short' } : {}), hour: '2-digit', minute: '2-digit' })
  const tm = d0 ? when(d0, offDay) : ''
  // A list can hold two reads at once: the delayed feed for most names, the exchange board for the names on it. One time
  // cannot describe both, so when the list holds a board name the note names the board read and its own time as well.
  // The board read carries a time with no date, and a time alone reads as today even when the read is yesterday's.
  const bt = boardAt && isFinite(Date.parse(boardAt)) ? new Date(boardAt).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { timeZone: 'Africa/Cairo', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''
  // After the close the delay sentence is false: the numbers on screen are the session's own closes, so the note says
  // that instead of claiming a fifteen-minute delay. Before the open the same sentence holds, since the file then holds
  // the previous session's closes. Main, 2026-12-10 15:03.
  // After the close the note must not call an old read the closing price: at 14:30:43 the app said "the session is closed,
  // these are the last session closes" over rows from a 14:03 snapshot, and CPCI had moved from 469.00 to 494.42 in between.
  // A closing price that is not the close is the worst number the page can print, so the sentence changes with the data's age:
  // within twenty minutes of the read it names the close, beyond that it names the time and says the close is not published.
  // Main, 2026-12-16 14:35.
  // The twenty-minute sentence exists for the gap between the close and the exchange's printed closes, and for nothing
  // else. Once the board read is in hand the closes are known, so an evening rebuild must not tell the reader the close
  // has not been published while the rows carry it: on 2026-12-20 the 19:29 build made the page say the close was not
  // published although the exchange printed it at 15:32. Main, 2026-12-20 20:05.
  // The note describes the set, not the file's age: when every row on screen carries the exchange's printed close it says
  // the closes; when only some do it says how many, and names the feed's last print for the rest; when none do it falls back
  // to the age rule. On 2026-12-20 the page said "the closes" while EGREF showed the feed's 24.09 against the exchange's
  // 24.05, which is the sentence this replaces. Main, 2026-12-21 09:20.
  const settledN = rows.filter(r => r.ocSrc).length
  const allSettled = rows.length > 0 && settledN === rows.length
  const partSettled = settledN > 0 && !allSettled
  // A board read taken before the close is not evidence the closes are in, so it cannot carry the sentence on its own.
  const btMins = boardAt && isFinite(Date.parse(boardAt)) ? (() => { const q = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(boardAt)); const g = (k: string) => +q.find(x => x.type === k)!.value; return g('hour') * 60 + g('minute') })() : null
  const boardSettled = btMins != null && btMins >= 870
  // The file says whether the session it carries is closed, and that flag outranks every inference made here: after the
  // close on 2026-12-22 the page told him the session close had not been published yet while the file it was reading said
  // snapshotClosed and the prices beside it were the exchange's own. A sentence that denies a close we hold is worse than
  // no sentence at all. Main, 2026-12-22 15:05.
  const closeFresh = !!closed || allSettled || (!partSettled && (boardSettled || (!!d0 && (Date.now() - d0.getTime()) < 20 * 60 * 1000)))
  // Main, 2026-12-21 15:20: a sentence counting how much of the set is settled reads to him as the app admitting it is
  // broken, the same class as the file-price tag he stripped this afternoon. The read time stays; the count goes. A row
  // with no exchange close after the close does not rank, rather than ranking on a feed print with a warning above it.
  const closedNote = closeFresh
    ? (lang === 'ar' ? 'الجلسة مقفولة · الأسعار هي إغلاق آخر جلسة. ليست نصيحة استثمارية. تأكد من السعر في تطبيق شركة الوساطة قبل التداول.' : 'Session closed: these are the last session closes. Not investment advice. Check the price on your broker before trading.')
    : (lang === 'ar' ? `الجلسة مقفولة · الأسعار من آخر قراءة قبل الإغلاق (${tm})، وإغلاق الجلسة لم يُنشر بعد. ليست نصيحة استثمارية.` : `Session closed: these are the last prices read before the close (${tm}); the session close has not been published yet. Not investment advice.`)
  // A session running on a file that still holds the previous session is the one case the delay sentence must never
  // describe, so it is replaced rather than amended: the note names the old read and says the current session is not
  // verified. Outside market hours the closed sentence already tells the truth about older closes.
  const staleNote = lang === 'ar' ? 'بيانات آخر جلسة متداولة، والجلسة الحالية لم تتأكد بعد. مش أسعار لحظية.' : 'Last session data: the current session is not verified yet. These are not live prices.'
  // One number for the age of the prices, computed from the same read the line names. The fixed fifteen-minute sentence
  // beside a stamp of 10:48 was two answers to one question, and the search view's footer already computed the real age.
  // Main, 2026-12-16 10:50.
  // The delay we print is the source's declared one, never a number computed from our own receive time. TradingView declares
  // 900 seconds; that is declared, not measured, and the page says so rather than dressing an arrival clock as a lag. When
  // the transport changes this constant changes with it. Main, 2026-12-24 10:43: if we cannot measure it, we do not claim it.
  const DECLARED_DELAY_MIN = 15
  const delayText = delayed.replace(/\d+/, String(DECLARED_DELAY_MIN))
  // A missing floor is a different list, not a quieter one: say so rather than let a percent-only ranking look like the
  // one he sees every other day. Main, 2026-12-21 09:20.
  // Main, 2026-12-21 16:05: a sentence about the file carrying no turnover floor is the same class as the file-price
  // tag: it tells him the number he is about to read is second class. The floor is gone, so the sentence goes with it.
  const floorNote = ''
  // No session bar has started, so every percent on the page is the gap between the price and the previous close, not a move.
  // Saying "delayed about 1 minute" beside a ranking of that gap is the page claiming a session it does not have. Main,
  // 2026-12-24 10:12: say plainly that the session has not started.
  // The notice may not hide a list that carries real percentages: if any row already shows a move, the session has
  // started whatever the count says. Main, 2026-12-29 12:34.
  const notStarted = openNow && barsStarted === 0 && !(rows || []).some(r => typeof r.ch === 'number' && Math.abs(r.ch) > 0)
  const notStartedNote = lang === 'ar'
    ? 'الجلسة لم تبدأ بعد: النسب المعروضة هي فرق السعر عن إغلاق الجلسة السابقة، مش حركة. ليست نصيحة استثمارية.'
    : 'The session has not started: the percentages are the gap to the previous close, not a move. Not investment advice.'
  // Before the open on a trading day the page is neither closed nor late: the file holds the previous session's
  // closes and the percentages are the gap to the close before them. On 2026-12-27 at 09:40 the note read "the session
  // is closed, these are the last prices read before the close and the close has not been published yet", twenty
  // minutes before the market opened, which describes a close nobody missed. Main, 2026-12-27 09:46.
  const preOpenNow = (() => { const n = cairoNow(); return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu'].includes(n.d) && n.m < 600 })()
  const preOpenNote = lang === 'ar'
    ? 'السوق لم يفتح بعد · الأسعار المعروضة هي إغلاق الجلسة السابقة. ليست نصيحة استثمارية.'
    : 'The market has not opened yet: these are the previous session closes. Not investment advice.'
  // A live session is never described as closed or as the previous session closes, whatever the clock or the file
  // says: on 2026-12-27 at 10:56 the note read as a previous-session sentence while the prices on screen were live.
  // Main, 2026-12-27 10:57.
  const tail = (notStarted ? notStartedNote : (live ? delayText : (preOpenNow ? preOpenNote : (staleNow ? staleNote : (openNow ? delayText : closedNote))))) + floorNote
  // The session the page is serving, named before that session has produced a single print. On the morning of a session the
  // file still holds the previous close, so the note says which session this is and whose closes are on screen; without it
  // the page reads as the previous session until the first build of the day lands. Main, 2026-12-23 16:04.
  const nsDay = nextSession ? new Date(nextSession + 'T00:00:00Z').toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' }) : ''
  // Never while the prices on screen are live. This label says the figures are the previous session's closes, and it was
  // rendered whenever nextSession was set: on 2026-12-28 at 10:28 the page carried live prices under it. Main, 2026-12-28
  // 15:46: it shows only before the session, when the statement is true.
  const nsLabel = nsDay && !live && !openNow ? (lang === 'ar' ? `جلسة ${nsDay} · الأسعار هي إغلاق الجلسة السابقة` : `Session ${nsDay} · prices are the previous session closes`) + ' · ' : ''
  // Main, 2026-12-28 16:23: after the close the line says one thing. The feed tag, the board-read caveat ("the latest read
  // has not run yet"), the count of names on an earlier session and the "delayed about N minutes" sentence all describe a
  // live session, and beside a close that is already published they read as reservations about a number that is final.
  // The user asked on 2026-12-16 for the number, not for reservations: closed means the session is closed and these are
  // its closes.
  const closedOnly = !openNow && !preOpenNow && !notStarted
  if (closedOnly) return <p className="note px">{closedNote}</p>
  return <p className="note px">{nsLabel}{staleNow ? (lang === 'ar' ? 'من آخر قراءة مؤكدة' : 'From the last verified read') : (lang === 'ar' ? 'من المصدر المتأخر' : 'From the delayed feed')}{showSession ? (dayLabel ? (lang === 'ar' ? ` · بيانات حتى ${dayLabel}` : ` · data as of ${dayLabel}`) : '') : (tm ? (lang === 'ar' ? ` · الأسعار حتى ${tm}` : ` · prices as of ${tm}`) : '')}{!staleNow && openNow && !live && olderN > 0 ? (lang === 'ar' ? ` · ${olderN} سهم على جلسة أقدم` : ` · ${olderN} names on an earlier session`) : ''}{bt ? (boardOk ? (lang === 'ar' ? ` · وقوائم البورصة حتى ${bt}` : ` · exchange board read at ${bt}`) : (lang === 'ar' ? ` · وقوائم البورصة من آخر قراءة ناجحة ${bt}${boardFailed ? '، وآخر محاولة فشلت' : '، والقراءة الأخيرة لم تحدث بعد'}` : ` · exchange board from the last successful read ${bt}${boardFailed ? '; the latest attempt failed' : '; the latest read has not run yet'}`)) : ''} · {tail}</p>
}
// One session, one board price. The stock page used to take its price from the published market snapshot and its read
// time from the board block inside prevclose.json, while the lists on Home took both from the board file the app fetches
// itself. Those are two different reads of the exchange, minutes apart, so the same stock could show two closes and two
// read times on one screen. The detail page now takes its board numbers and their read time from the same read the lists
// use, and falls back to the row only when the stock is not on a board at all.
// The delay line states the age of the prices on screen, not the age of the file they were published in. The build is a
// thirty-minute archive; the prints are a minute old, and it was the file's stamp that made a current page read as stale.
// The newest print among the rows is the number the line reports, with the file stamp only as a fallback.
// Main, 2026-12-20 12:30.
const liveAtOf = (d: Data): string => { const mx = d.rows.reduce((a: number, r: Row) => Math.max(a, Number((r as unknown as { asOf?: number }).asOf) || 0), 0); return mx ? new Date(mx).toISOString() : d.updated }

const boardFor = (b: Boards | null | undefined, t: string): { close: number; chg: number; at?: string } | null => {
  if (!b) return null
  const at = b.readAt || b.fetchedAt
  for (const side of [b.main, b.sme]) for (const list of [side?.gainers, side?.losers]) for (const e of list || []) {
    if (typeof e !== 'string') continue
    const [s, chs, cls] = e.split(' ')
    if (s !== t) continue
    const close = Number(cls), chg = Number(chs)
    return { close: isFinite(close) ? close : 0, chg: isFinite(chg) ? chg : 0, at }
  }
  return null
}
const Sec = ({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) => <div className="sec"><h2>{title}</h2>{action && <button onClick={onAction}>{action} ‹</button>}</div>

function Home({ d, t, h, lang, open, go }: { d: Data; t: Record<string, string>; h: (typeof H)['ar']; lang: string; open: (r: Row) => void; go: (k: string, s?: string) => void }) {
  const [scan, setScan] = useState<Scan | null>(null); const [su, setSu] = useState<{ symbol: string; grade?: string; entryLow?: number; entryHigh?: number }[] | null | undefined>(undefined)
  useEffect(() => { fetch('data/setups.json?' + Math.floor(Date.now() / 300000)).then(x => x.ok ? x.json() : null).then(j => setSu(Array.isArray(j?.data?.buySetups) ? j.data.buySetups : null)).catch(() => setSu(null)); fetch('data/scan.json').then(x => x.json()).then(setScan).catch(() => {}) }, [])
  const [mv, setMv] = useState('gain'); const idx = useIdx(d)
  const by0 = Object.fromEntries(d.rows.map(r => [r.t, r]))
  // Breadth counts the names that actually traded in the session. A stock that last traded on 2 December is not a flat
  // stock today, and a name with no bar at all is not a stock with a price: both stay out of up, down and flat.
  // Breadth is over the names that have a previous close, the same universe every percent change on screen is measured
  // against. A name with no previous close has no change to count, up, down or flat, so it is not in the total. Up and down
  // are the names that traded today and moved; grey is every other name in the universe, traded unchanged or not traded.
  // The three always add up to the total.
  // ONE UNIVERSE: every name we carry that traded this session. The three counts and the total come from this one set, so
  // they add up by construction, and a traded row with no percent is counted beside the card rather than inside the total.
  // The card read 123 + 26 + 57 = 206 against a total of 276 because the three were counted over the traded rows that had
  // a percent while the total counted every row with a basis. Main, 2026-12-25 09:00: pick one universe, say which it is.
  const uni = d.rows
  const tr = uni.filter(r => r.nt !== 1 && !r.noData && r.nd !== 1 && (r.v || 0) > 0)
  const ndN = uni.filter(r => r.nd === 1).length
  // When almost every name in the list is still on the previous session's close, there is no split to show: three
  // numbers computed from a handful of rows would read as the session's breadth. The card says there are no prints yet
  // instead. Main, 2026-12-14 10:06.
  const noPrints = ndN > 0 && ndN * 2 > uni.length
  // ثابت counts a print, not a gap. A flat name is one that traded and closed exactly where it opened the session against
  // its basis; a row with no percent did not print a change and a row that did not trade has nothing to count, so neither is
  // flat and the three no longer add to the universe. On 2026-12-22 the old rule read 92 unchanged against 16 names that
  // actually closed flat, and it counted EGTS as unchanged with two and a half million shares traded and no percent at all.
  // Main, 2026-12-23.
  // A name that printed exactly its previous close did trade, and the row carries no percent for it because the pipeline
  // publishes a percent only when there is a move. Counting only the rows with a number read 27 unchanged on 2026-12-29
  // while the exchange's board had 41 names sitting on the previous close (ALEX, APPC, DCRC, EITP, GTHE, IRAX, LKGP,
  // NBKE, NCGC, RAKT, SUCE, TORA, UPMS, WATP carried a price equal to their basis and a dash). A flat row is one whose
  // price is its basis, whether or not a zero was published. Main, 2026-12-29 12:34: the count must match the exchange.
  const atBasis = (r: Row) => typeof (r as any).pcOfficial === 'number' && (r as any).pcOfficial > 0 && typeof r.p === 'number' && Math.abs(r.p - (r as any).pcOfficial) < 1e-9
  const chOf = (r: Row) => (typeof r.ch === 'number' && isFinite(r.ch) ? r.ch : 0)
  const bc = tr.filter(r => (typeof r.ch === 'number' && isFinite(r.ch)) || atBasis(r))
  // The counts are the published ones. The page used to count them itself, and a page that counts its own universe reads
  // differently from the file every time a row is held or a percent is withheld: two numbers for one market. The file
  // states the universe it counted, so the card prints the file. Main, 2026-12-30 10:37 and 12:20.
  const fb = d.breadth
  const fbOk = !!(fb && typeof fb.total === 'number' && typeof fb.up === 'number' && typeof fb.flat === 'number' && typeof fb.down === 'number' && (!d.session || !d.breadthSession || d.breadthSession === d.session))
  const up = fbOk ? (fb!.up as number) : bc.filter(r => chOf(r) > 0.0001).length
  const dn = fbOk ? (fb!.down as number) : bc.filter(r => chOf(r) < -0.0001).length
  const fl = fbOk ? (fb!.flat as number) : bc.filter(r => Math.abs(chOf(r)) <= 0.0001).length
  const bTotal = fbOk ? (fb!.total as number) : bc.length
  const bNoPct = fbOk ? (typeof fb!.tradedNoPercent === 'number' ? (fb!.tradedNoPercent as number) : 0) : tr.length - bc.length
  // Turnover is the sum of the rows on screen, and the rows carry the feed's own traded value while the session is open:
  // on 2026-12-20 the page read 1.55B against the exchange's 1,867,817,918 because the overlay took the feed's price and
  // volume but kept the file's value, so the total was a thirty-minute-old sum. The feed's value is now taken with its
  // price, and the total moves with them. Main, 2026-12-20 12:29.
  const turn = d.rows.reduce((s, r) => s + (r.val || 0), 0)
  // The movers are our own ranking over every row that traded, not the exchange's five-name board lists. A row is
  // ranked when it traded in the session: volume above zero and a real percent. A zero-volume row has no move to rank,
  // and a name whose last trade was days ago is not a mover today. Equal percents are ordered by turnover, so a tie goes
  // to the bigger name. The same rule serves both directions.
  // A fund or a fund certificate ranks exactly where the exchange ranks it. The exchange's own board puts a fund
  // certificate in the same ranked list as the shares, and on 2026-12-20 it printed EGREF, the Egyptians Real Estate Fund
  // certificates, as its second gainer at +19.77. The app walks like the exchange and the other platforms with no
  // difference of ours, so a row the exchange printed on that board ranks here too. A fund we know only from the delayed
  // feed, with no exchange board print, still does not head a list the reader takes as stocks: EGREF was our number one
  // gainer at +9.96 on that basis at 11:37 today, and an ETF would do the same. An ETF is never on that board, so it never
  // ranks. Main's decision, 2026-12-20 16:00, replacing the 11:37 rule.
  const FUNDNAME = /fund|certificate|صندوق|صناديق|وثائق|شهادات/i
  const onExchangeBoard = (r: Row) => r.official === true && !!r.board
  const isFundRow = (r: Row) => !onExchangeBoard(r) && (r.cls === 'etf' || FUNDNAME.test(String(r.en || '')) || FUNDNAME.test(String(r.ar || '')))
  // EXCHANGE_BOARD_TURNOVER_FLOOR is an empirical setting, not a published rule. The exchange does not state how it picks
  // the five gainers and five losers on its board, and no EGX document we could find gives a turnover threshold (the EGX30
  // methodology covers index membership only). This number is what reproduces its board on the sessions we could check:
  //   2026-12-16 gainers match 5 of 5 in order with the floor and not without it (CPCI ARAB OCPH INFI RUBX);
  //   2026-12-20 losers match its five exactly with the floor (RUBX FERC MIPH ACGC TWSA), and carry FTNS and RKAZ without it;
  //   2026-12-15 the floor changes nothing at all, and our list differs from the board for other reasons (SIPC extra in the
  //     gainers, CPME where the board has CFGH);
  //   2026-12-17 the floor changes little; EASB leads ours with no board row and ADIB is missing from ours.
  // At 400,000 on 20 December RKAZ (435,000 EGP) displaces ACGC; at 600,000 MIPH (524,000) drops out. It never made any of
  // the four sessions worse. If a session comes out wrong, this one number changes and we are back to pure percent. The
  // floor applies only when at least eight names clear it, so a quiet session still fills the list rather than emptying it.
  // Main's decision, 2026-12-20 15:33: ship it as a reversible setting with this record, not as a fact about the exchange.
  // The number itself is published by the pipeline in prevclose.json, so the page and the served list rank with one value
  // from one place: a copy here would drift from the file the moment either changed. A file that carries no floor ranks on
  // pure percent, which is the honest default for a setting we cannot read. Main, 2026-12-21 09:20.
  const EXCHANGE_BOARD_TURNOVER_FLOOR = Number(d.floor) || 0
  const movers = (dir: 1 | -1) => {
    // The exchange's gainers and losers are the main board. A NILEX (SME) name sits on its own board and never on those
    // lists, yet RKAZ +9.40 and FNAR +8.71 held our second and third places on 2026-12-21 while the exchange's five held
    // neither. Dropping the SME class from this ranking puts the four it does rank where it ranks them. Main, 2026-12-21 15:20.
    const base = [...d.rows].filter(r => !isOtc(r.t) && !isNilex(r.t) && !isCert(r.t) && !HELD.has(r.t) && r.hp !== 0 && r.nt !== 1 && !r.noData && !isFundRow(r) && (r.v || 0) > 0 && typeof r.ch === 'number' && isFinite(r.ch))
    const above = EXCHANGE_BOARD_TURNOVER_FLOOR > 0 ? base.filter(r => (r.val || 0) >= EXCHANGE_BOARD_TURNOVER_FLOOR) : base
    return (above.length >= 8 ? above : base).sort((a, b) => (dir > 0 ? b.ch - a.ch : a.ch - b.ch) || (b.val || 0) - (a.val || 0)).slice(0, 8)
  }
  // A subscription-rights certificate is its own instrument, not a share. The exchange prints it on the same board as the
  // shares, and it has no ticker in our universe and no series of ours, so its row carries the exchange's own printed
  // name and its own printed price and percent, tagged as a rights certificate, and it is placed where the exchange puts
  // it. It is not in the universe, the breadth counts, the turnover total, the basis or the settled file, and it leaves
  // the list when the exchange stops printing it. Main, 2026-12-10 17:56.
  // A rights line can be on the board and in our own universe at the same time (we carry two Golden Textiles rights
  // already), so a certificate row is skipped when the company under it is already one of our rows: the row we carry is
  // the better one, it has a chart and a series. Main, 2026-12-10 18:00.
  const flat = (s: string) => s.toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]+/g, '')
  const ourNames = [...new Set(d.rows.flatMap(r => [r.en, r.ar].filter(Boolean).map(x => flat(String(x)))))].filter(x => x.length >= 12)
  const certs = (b?: Boards | null) => {
    const out: any[] = []
    for (const side of [b?.main, b?.sme]) for (const bl of [side?.gainers, side?.losers]) for (const e of bl || []) {
      if (typeof e === 'string' || !e || !e.untracked || !e.name) continue
      const printed = String(e.name)
      if (out.some(x => x.printed === printed)) continue
      const under = flat(printed.replace(/^Subscription Rights (Of|of)\s+/i, ''))
      // When the exchange ranks a line that is the same instrument as a rights row we carry, the row we carry goes in its
      // place: it has the chart, the series and our own live print, and one instrument must not show two sets of numbers.
      // QALA's rights line is the case on 2026-12-22: the exchange printed it first in its gainers and it rendered nowhere,
      // because our row for it exists (a certificate, so out of the share ranking) and the board line had no ticker to
      // attach to, so the guard below dropped it as a duplicate of a row we already had. Main, 2026-12-22 13:52.
      const mineCert = d.rows.find(r => /_r\d*$/i.test(String(r.t)) && (flat(String(r.en || '')).startsWith(under.slice(0, 18)) || under.startsWith(flat(String(r.en || '')).slice(0, 18))))
      if (mineCert) { out.push({ ...(mineCert as any), untracked: true, printed } as any); continue }
      if (ourNames.some(n => under.includes(n))) continue
      // The tag follows the printed name, never an assumption: a row the board reader could not tie to a ticker is not
      // necessarily a certificate. Novida for Investment and Technology is a share on the NILEX board whose name our map
      // does not match, and it must not be labeled a rights certificate. Main, 2026-12-10 18:12.
      const lab = /^Subscription Rights/i.test(printed) || /Rights (Of|Issue Of|of|issue of)/i.test(printed) ? 'rights' : /Certificate/i.test(printed) ? 'cert' : 'unlisted'
      out.push({ t: 'CERT ' + printed, untracked: true, cert: true, lab, printed, en: printed.replace(/^Subscription Rights (Of|of)\s+/i, ''), ar: printed.replace(/^Subscription Rights (Of|of)\s+/i, ''), p: e.close, ch: e.chg, v: Number(e.vol) || 0, val: 0 })
    }
    return out
  }
  // The certificate takes the place the exchange gives it and no share loses one: the share ranking is computed exactly
  // as before, eight rows, and the certificate is inserted between them. A share never moves because a certificate exists,
  // which is the one thing this change must not do. Main, 2026-12-10 18:00.
  // The ranked block is the eight verified rows and nothing else. An exchange board line we could not tie to a ticker
  // used to be spliced into these eight by its printed percent, so a row with no verified instrument of ours sat between
  // ranked shares and read as a rank. It now renders in its own labeled block below, unranked, with the board read time
  // it came from. A share never moves because of it, and no instrument identity is merged. Main, 2026-12-13 11:09.
  const ranked = (dir: 1 | -1) => movers(dir)
  // A board-derived row ranks only when the read it comes from belongs to the session on screen. When it does not, the row
  // is another session's printed beside today's prices: on 2026-12-22 the Rubex rights line sat at 4.81 with -20.76
  // percent, which is what the board printed the day before, and the read behind it was yesterday's. A row like that is
  // left out of every ranked list rather than annotated, and it ranks again the moment a read for this session exists.
  // What this does not fix is a fresh read's own snapshot: the row keeps the price the read printed until the board is
  // read again, which is the next thing to change. Main, 2026-12-22 11:45.
  const boardSess = String(d.boards?.session || '')
  const dispSess = d.liveSession ? cairoDay(new Date().toISOString()) : String(d.session || '')
  const boardInSession = !!boardSess && boardSess === dispSess
  const unclassified = (dir: 1 | -1) => (boardInSession ? certs(d.boards) : [])
    .filter((x: any) => typeof x.ch === 'number' && (dir > 0 ? x.ch > 0 : x.ch < 0))
    .sort((a: any, b: any) => (dir > 0 ? b.ch - a.ch : a.ch - b.ch))
  // The exchange ranks a line on its own board that we carry no ticker for, and a reader comparing this list with Mubasher
  // or Thndr sees the difference first: on 2026-12-21 the Rubex rights printed -25.21 on the exchange and sat nowhere in
  // our losers. A row the exchange ranks gets a ranked row here, carrying the exchange's printed name, price and percent,
  // marked as an instrument we do not track and linking nowhere. It takes its place by the exchange's percent; the share
  // ranking itself is untouched, and a share moves only because a line the exchange ranks above it exists. Main, 2026-12-21 13:30.
  const withBoard = (dir: 1 | -1) => {
    const shares = ranked(dir) as any[]
    const certRows = unclassified(dir) as any[]
    if (!certRows.length) return shares
    return [...shares, ...certRows].sort((a, b) => (dir > 0 ? (Number(b.ch) - Number(a.ch)) : (Number(a.ch) - Number(b.ch)))).slice(0, 8)
  }
  // The card prints the published lists in their published order. Nothing is ranked here: the pipeline ranked these
  // rows, stamped each one's percent on the row it ranked, and this reads them back. A name whose row we carry keeps
  // its name, currency and link; the percent and price are the listed ones. Main, 2026-12-30 12:20.
  const fileList = (dir: 1 | -1): Row[] => {
    const src = (dir > 0 ? d.gainersDetail : d.losersDetail) || []
    const sameSession = !d.listsSession || !d.session || d.listsSession === d.session
    if (!src.length || !sameSession) return []
    return src.map((e) => {
      const own = by0[e.t]
      const p = typeof e.p === 'number' && e.p > 0 ? e.p : (own ? own.p : 0)
      // The file listed this row, so the row traded and has the percent the file ranked it on. The client's own traded
      // test disagrees on board-only names (FCMI carried a percent in the file and read as no-trades on the page), and a
      // listed row that prints no percent is a second answer to a question the file already answered.
      return own ? ({ ...own, p, ch: e.ch, v: typeof e.v === 'number' ? e.v : own.v, nt: 0, nd: 0 } as Row) : ({ t: e.t, en: e.t, ar: e.t, p, ch: e.ch, v: e.v || 0, nt: 0, nd: 0 } as unknown as Row)
    })
  }
  const fromFile = mv === 'gain' ? fileList(1) : mv === 'lose' ? fileList(-1) : []
  const list = fromFile.length ? fromFile : mv === 'gain' ? withBoard(1) : mv === 'lose' ? withBoard(-1) : [...d.rows].filter(r => avgOk(r) && !isOtc(r.t) && !HELD.has(r.t)).sort((a, b) => b.val - a.val).slice(0, 8)
  // The exchange's board snapshot is kept for comparison and for the stock page; it is not what the card shows. The card
  // prints our published list, ten rows, last price. Main, 2026-12-30 12:20.
  const extra = fromFile.length ? [] : mv === 'liq' ? [] : (unclassified(mv === 'gain' ? 1 : -1) as any[]).filter((x: any) => !(list as any[]).some((r: any) => r && r.t === x.t))
  const boardStampRaw = d.boards ? (d.boards.readAt || d.boards.fetchedAt) : undefined
  const boardStamp = boardStampRaw && isFinite(Date.parse(boardStampRaw)) ? new Date(boardStampRaw).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { timeZone: 'Africa/Cairo', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''
  const qa: [string, string, () => void][] = [['search', h.qa[0], () => go('market')], ['target', h.qa[1], () => go('opp')], ['spark', h.qa[2], () => go('opp', 'tmrw')], ['list', h.qa[3], () => go('more', 'trades')]]
  return <>
    <Sec title={t.indices} action={h.all} onAction={() => go('market', 'indices')} />
    <div className="idxg">{idx.slice(0, 8).map(i => <IdxCard key={i.symbol} i={i} lang={lang} />)}</div>
    {/* The indices are the first block: he asked for indices first and then the lists, and he is the one looking at
        it. This reverses the 10:34 order that put the movers first. Main, 2026-12-16 14:59. */}
    <Sec title={h.movers} action={h.all} onAction={() => go('market', mv === 'gain' ? 'gainers' : mv === 'lose' ? 'losers' : 'liquid')} />
    <div className="seg">{([['gain', h.gain], ['lose', h.lose], ['liq', h.liq]] as const).map(([k, l]) => <button key={k} className={mv === k ? 'on' : ''} onClick={() => setMv(k)}>{l}</button>)}</div>
    <FeedNote lang={lang} rows={list} nextSession={d.nextSession} dataAt={d.updated} barsStarted={(d as unknown as { barsStarted?: number }).barsStarted} at={liveAtOf(d)} delayed={(t.delayedN || t.delayed).replace('{n}', String(Math.max(1, Math.round((Date.now() - (Date.parse(liveAtOf(d)) || Date.parse(String(d.updated)))) / 60000))))} live={d.liveSession} closed={!!(d as unknown as { snapshotClosed?: boolean }).snapshotClosed} boardAt={d.boards && (extra.length > 0 || list.some(r => boardFor(d.boards, r.t))) ? (d.boards.readAt || d.boards.fetchedAt) : undefined} boardOk={!((d as unknown as { boardRead?: { ok?: boolean; stale?: boolean } }).boardRead && ((d as unknown as { boardRead?: { ok?: boolean; stale?: boolean } }).boardRead!.ok === false || (d as unknown as { boardRead?: { ok?: boolean; stale?: boolean } }).boardRead!.stale === true))} boardFailed={(d as unknown as { boardRead?: { ok?: boolean } }).boardRead?.ok === false}  />{/* A ranking of the gap to yesterday's close is not a session's movers. While no bar has started, the block says so
      instead of ranking: same rule as the held rows, show what is true rather than the nearest number. Main, 2026-12-24 10:12. */}
    {marketOpen() && (d as unknown as { barsStarted?: number }).barsStarted === 0 && mv !== 'liq' && !list.some(r => typeof r.ch === 'number' && Math.abs(r.ch) > 0)
      ? <p className="note px">{lang === 'ar'
          ? 'الجلسة لم تبدأ بعد، فمفيش ترتيب لسه: النسب اللي كانت هتظهر هي فرق السعر عن إغلاق الجلسة السابقة، مش حركة. أول ترتيب حقيقي يظهر بعد ما أول صفقة تتطبع ويخلص البناء اللي بعدها.'
          : 'The session has not started, so there is no ranking yet: the percentages would be the gap to the previous close, not a move. The first real ranking appears after the first trade prints and the next build finishes.'}</p>
      : <div className="card flush">{list.map(r => <RowItem key={r.t} r={r} lang={lang} open={open} vol />)}</div>}
    <NewsList lang={lang} limit={6} more={() => go('opp', 'news')} />
    <div className="qa">{qa.map(([, l, f]) => <button key={l} onClick={f}><span>{l}</span></button>)}</div>
    <Sec title={h.pulse} action={t.sectors} onAction={() => go('market', 'sectors')} />
    <div className="card"><div className="lbl nb"><span className="mut">{t.breadth}</span><b dir="ltr">{big(turn)} {t.egp}</b></div>
      <div className="bar"><i style={{ flex: noPrints ? 0 : up, background: 'var(--up)' }} /><i style={{ flex: noPrints ? 1 : fl, background: '#94a3b8' }} /><i style={{ flex: noPrints ? 0 : dn, background: 'var(--dn)' }} /></div>
      <div className="trio"><span className="up">{t.up} {PCT_READY && !noPrints ? up : '—'}</span><span className="mut">{t.flat} {PCT_READY && !noPrints ? fl : '—'}</span><span className="dn">{t.down} {PCT_READY && !noPrints ? dn : '—'}</span></div>
      {/* The breadth card counts the session's names and nothing else. A line under it reporting how many rows were still on the last session read as a count of the page's own shortfall beside the market's numbers, so it is gone; so is the line that said there were no prints yet, which marked the three counts above as second class. The read time above the card stays, because it is a fact about the prices. Main, 2026-12-22 10:36. */}
      <p className="note" style={{ margin: '6px 0 0' }}>{lang === 'ar' ? `من إجمالي ${bTotal} سهم تم تداوله اليوم` + (bNoPct > 0 ? ` (و${bNoPct} من غير نسبة)` : '') : `of ${bTotal} stocks that traded today` + (bNoPct > 0 ? ` (and ${bNoPct} with no percent)` : '')}</p></div>
    {su && su.length > 0 && <><Sec title={h.topOpp} action={h.all} onAction={() => go('opp')} /><div className="card flush">{su.filter(b => by0[b.symbol]).slice(0, 5).map(b => { const r = by0[b.symbol]; return <div className="row" key={b.symbol} onClick={() => open(r)}><div className="n"><b>{b.symbol}</b><span>{nm(r, lang)}</span></div><div className="p"><b className="sc">{b.grade || ''}</b>{b.entryLow != null && <small className="mut" dir="ltr">{fmt(b.entryLow)} - {fmt(b.entryHigh || 0)}</small>}</div></div> })}</div></>}
    {su === null && scan && <><Sec title={h.topOpp} action={h.all} onAction={() => go('opp')} /><div className="card flush">{scan.picks.filter(p => by0[p.t]).slice(0, 5).map(p => { const r = by0[p.t]; return <div className="row" key={p.t} onClick={() => open(r)}><div className="n"><b>{p.t}</b><span>{nm(r, lang)}</span></div><div className="p"><b className="sc">{p.score}<small>/100</small></b><small className="mut" dir="ltr">{fmt(p.entryLo)} - {fmt(p.entryHi)}</small></div></div> })}</div><p className="note px">{t.scoreNote}</p></>}
    {extra.length > 0 && <>
      <div className="sec"><h2>{lang === 'ar' ? 'قوائم البورصة غير المصنّفة' : 'Unclassified exchange board rows'}</h2></div>
      <p className="note px">{lang === 'ar'
        ? `السطور دي مطبوعة على قوائم البورصة، وآخر قراءة مسجلة للقوائم عندنا${boardStamp ? ` ${boardStamp}` : ''}. مش مربوطة برمز مؤكد عندنا، فمش متصنّفة ومش داخلة الترتيب ولا اتساع السوق ولا قيمة التداول. الاسم زي ما البورصة طبعته، والهوية غير مؤكدة، ووقت الطبع عند البورصة نفسه مش منشور.`
        : `These lines are printed on the exchange board. Our recorded read of the board is ${boardStamp || 'not recorded'}. They are not tied to a verified ticker here, so they are not ranked and are not counted in breadth or turnover. The name is the exchange's own print, the identity is unverified, and the exchange does not publish its own print time.`}</p>
      <div className="card flush">{extra.map((r: any) => <RowItem key={r.t} r={r} lang={lang} open={open} vol />)}</div>
    </>}
  </>
}

function Market({ sub, d, t, h, lang, favs, toggle, open }: { d: Data; t: Record<string, string>; h: (typeof H)['ar']; lang: string; favs: string[]; toggle: (id: string) => void; open: (r: Row) => void; sub?: string }) {
  const [q, setQ] = useState(''); const [sort, setSort] = useState('liquid'); const [sec, setSec] = useState(''); const [view, setView] = useState('prices'); const [onlyFav, setOnlyFav] = useState(false)
  const [lim, setLim] = useState(60); const idx = useIdx(d)
  useEffect(() => { if (sub === 'gainers' || sub === 'losers' || sub === 'liquid') { setSort(sub); setView('prices'); setSec(''); setQ('') } else if (sub === 'indices' || sub === 'sectors') setView(sub) }, [sub])
  const secs = useMemo(() => [...new Set(d.rows.map(secKeyEn).filter(Boolean))].sort((a, b) => secLabel(a, lang).localeCompare(secLabel(b, lang))), [d, lang])
  // A held or OTC row is never ranked: the rankings below carry neither, and the default list lists them after the
  // ranked rows with their own tag. A search is a lookup and reaches every row from every sort.
  const unranked = (x: Row) => isOtc(x.t) || HELD.has(x.t) || NO_PCT.has(x.t)
  const hit = (x: Row) => (!onlyFav || favs.includes(x.t)) && (!sec || secKeyEn(x) === sec) && smatch(x.t + ' ' + (x.en || '') + ' ' + (x.ar || ''), q)
  const rows = useMemo(() => {
    // The same rule as the home card: every row that traded is ranked, zero volume out, ties by turnover. The list is
    // ours, so it is never the exchange's five-name board list.
    const tradedRow = (x: Row) => x.nt !== 1 && !x.noData && (x.v || 0) > 0 && typeof x.ch === 'number' && isFinite(x.ch)
    const s: Record<string, (a: Row, b: Row) => number> = { liquid: (a, b) => b.val - a.val, gainers: (a, b) => (b.ch - a.ch) || (b.val - a.val), losers: (a, b) => (a.ch - b.ch) || (b.val - a.val), az: (a, b) => a.t.localeCompare(b.t) }
    // A search is a lookup, not a ranking, so it is not narrowed to the rows a ranking would carry: a name with no
    // previous close of ours, a held name and an OTC name are all findable from every sort.
    if (q) return d.rows.filter(hit).sort((a, b) => (sort === 'gainers' || sort === 'losers') && (!isFinite(Number(a.ch)) || !isFinite(Number(b.ch))) ? b.val - a.val : s[sort](a, b))
    return d.rows.filter(x => (sort === 'az' || !unranked(x)) && (sort !== 'gainers' && sort !== 'losers' || tradedRow(x)) && hit(x)).sort(s[sort])
  }, [d, q, sort, sec, favs, onlyFav, lang])
  const tail = useMemo(() => (sort === 'liquid' || sort === 'gainers' || sort === 'losers') && !q ? d.rows.filter(x => unranked(x) && hit(x)).sort((a, b) => b.val - a.val) : [], [d, q, sort, sec, favs, onlyFav, lang])
  const bySec = useMemo(() => { const m = new Map<string, Row[]>(); for (const r of d.rows) { const k = secKeyEn(r); m.set(k, [...(m.get(k) || []), r]) } return [...m.entries()].map(([k, a]) => { const g = a.filter(avgOk); const w = g.reduce((x, y) => x + y.val, 0); return { k, n: a.length, avg: w > 0 ? g.reduce((x, y) => x + y.ch * y.val, 0) / w : 0, val: w } }).sort((a, b) => b.val - a.val) }, [d])
  useEffect(() => { const s = sessionStorage.getItem('mv'); if (s) { setView(s); sessionStorage.removeItem('mv') } }, [])
  const hasInv = useHas('investors')
  const views: [string, string][] = ([['prices', h.prices], ['indices', h.indices], ['sectors', h.sectors], ['investors', h.investors]] as [string, string][]).filter(([k]) => k !== 'investors' || hasInv !== false)
  return <>
    <div className="pagehead"><h2>{h.mkt}</h2><span className="count">{d.rows.length} {h.stocks}</span></div>
    <div className="seg">{views.map(([k, l]) => <button key={k} className={view === k ? 'on' : ''} onClick={() => setView(k)}>{l}</button>)}</div>
    {view === 'investors' && <Investors lang={lang} />}
    {view === 'indices' && <div className="idxg">{idx.map(i => <IdxCard key={i.symbol} i={i} lang={lang} />)}</div>}
    {view === 'sectors' && <div className="card flush">{bySec.map(x => <div className="row" key={x.k} onClick={() => { setSec(x.k); setView('prices') }}><div className="n"><b>{secLabel(x.k, lang)}</b><span>{x.n} {h.stocks} · {t.value} {big(x.val)}</span></div><div className="p"><Pill n={x.avg} /><small className="mut">{t.avgCh}</small></div></div>)}</div>}
    {view === 'prices' && <>
      <div className="searchrow"><label className="sbox"><Ico k="search" /><input placeholder={t.search} value={q} onChange={e => { setQ(e.target.value); setLim(60) }} /></label>
        <button className={'ib sq' + (onlyFav ? ' on' : '')} onClick={() => setOnlyFav(!onlyFav)} aria-label={h.favOnly}>{onlyFav ? '★' : '☆'}</button></div>
      <div className="chips">{(['liquid', 'gainers', 'losers', 'az'] as const).map(k => <button key={k} className={sort === k ? 'on' : ''} onClick={() => setSort(k)}>{t[k]}</button>)}</div>
      <div className="chips"><button className={!sec ? 'on' : ''} onClick={() => setSec('')}>{t.all}</button>{secs.map(s => <button key={s} className={sec === s ? 'on' : ''} onClick={() => setSec(s)}>{secLabel(s, lang)}</button>)}</div>
      <FeedNote lang={lang} rows={rows} nextSession={d.nextSession} dataAt={d.updated} barsStarted={(d as unknown as { barsStarted?: number }).barsStarted} at={liveAtOf(d)} delayed={(t.delayedN || t.delayed).replace('{n}', String(Math.max(1, Math.round((Date.now() - (Date.parse(liveAtOf(d)) || Date.parse(String(d.updated)))) / 60000))))} live={d.liveSession} closed={!!(d as unknown as { snapshotClosed?: boolean }).snapshotClosed} boardAt={d.boards && rows.some(r => boardFor(d.boards, r.t)) ? (d.boards.readAt || d.boards.fetchedAt) : undefined} boardOk={!((d as unknown as { boardRead?: { ok?: boolean; stale?: boolean } }).boardRead && ((d as unknown as { boardRead?: { ok?: boolean; stale?: boolean } }).boardRead!.ok === false || (d as unknown as { boardRead?: { ok?: boolean; stale?: boolean } }).boardRead!.stale === true))} boardFailed={(d as unknown as { boardRead?: { ok?: boolean } }).boardRead?.ok === false}  />
      <div className="card flush">{onlyFav && !rows.length && !tail.length ? <p className="empty">{t.nofav}</p> : <>{rows.slice(0, lim).map(r => <RowItem key={r.t} r={r} lang={lang} open={open} fav={favs.includes(r.t)} toggle={() => toggle(r.t)} />)}{!!tail.length && <div className="row"><div className="n"><small className="mut">{lang === 'ar' ? 'قيد المراجعة وغير مصنّفة' : 'Held, not ranked'}</small></div></div>}{tail.map(r => <RowItem key={r.t} r={r} lang={lang} open={open} fav={favs.includes(r.t)} toggle={() => toggle(r.t)} />)}</>}</div>
      {rows.length > lim && <button className="btn wide" onClick={() => setLim(lim + 60)}>{lang === 'ar' ? 'عرض المزيد' : 'Show more'} ({rows.length - lim})</button>}</>}</>
}

function More({ d, t, h, lang, sub, setSub, theme, setTheme, setLang, fs, setFs, trades, setTrades, alerts, setAlerts, hist, open }: { d: Data; t: Record<string, string>; h: (typeof H)['ar']; lang: string; sub: string; setSub: (s: string) => void; theme: string; setTheme: (s: string) => void; setLang: (s: string) => void; fs: number; setFs: (n: number) => void; trades: Trade[]; setTrades: (f: (x: Trade[]) => Trade[]) => void; alerts: Alert[]; setAlerts: (f: (x: Alert[]) => Alert[]) => void; hist: { t: string; p: number; at: number }[]; open: (r: Row) => void }) {
  const [perm, setPerm] = useState<string>('Notification' in window ? Notification.permission : 'unsupported')
  const back = <button className="backb" onClick={() => setSub('')}><Ico k="chev" />{h.back}</button>
  if (sub === 'trades') return <>{back}<Trades d={d} t={t} lang={lang} trades={trades} setTrades={setTrades} open={open} /></>
  if (sub === 'alerts') return <>{back}<div className="card"><h2>{t.alerts}</h2>{!alerts.length && <p className="mut">{t.noAlerts}</p>}{alerts.map((a, i) => <div className="lbl" key={i}><span><b>{a.t}</b> {a.dir === 'above' ? '≥' : '≤'} <span dir="ltr">{fmt(a.px)}</span> {a.fired && <span className="up">· {t.fired}</span>}</span><button className="btn sm" onClick={() => setAlerts(x => x.filter((_, j) => j !== i))}>✕</button></div>)}<p className="note">{t.alertNote}</p></div></>
  if (sub === 'hist') return <>{back}<div className="card flush"><h2 className="ph">{t.history}</h2>{!hist.length && <p className="empty">{t.noHist}</p>}{hist.slice(0, 30).map((x, i) => { const r = d.rows.find(y => y.t === x.t); return <div className="row" key={i} onClick={() => r && open(r)}><div className="n"><b>{x.t}</b><span>{new Date(x.at).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { timeZone: 'Africa/Cairo' })}</span></div><div className="p"><b>{fmt(x.p)}</b>{r && <Pill n={r.ch} />}</div></div> })}</div></>
  if (sub === 'settings') return <>{back}<div className="card"><h2>{h.settings}</h2>
    <div className="lbl"><span>{t.theme}</span><div className="seg inline">{['auto', 'light', 'dark'].map(x => <button key={x} className={theme === x ? 'on' : ''} onClick={() => setTheme(x)}>{t[x]}</button>)}</div></div>
    <div className="lbl"><span>{t.lang}</span><div className="seg inline">{[['ar', 'العربية'], ['en', 'English']].map(([k, l]) => <button key={k} className={lang === k ? 'on' : ''} onClick={() => setLang(k)}>{l}</button>)}</div></div>
    <div className="lbl"><span>{h.fontSize}</span><div className="seg inline">{[[90, 'A-'], [100, 'A'], [115, 'A+']].map(([n, l]) => <button key={n} className={fs === n ? 'on' : ''} onClick={() => setFs(n as number)}>{l}</button>)}</div></div>
    <div className="lbl"><span>{h.notif}</span>{perm === 'unsupported' ? <span className="mut">{h.notifNo}</span> : perm === 'granted' ? <span className="up">{h.notifOn}</span> : <button className="btn sm pri" onClick={() => Notification.requestPermission().then(setPerm)}>{h.notifOff}</button>}</div>
    <p className="note">{t.alertNote}</p></div></>
  const items: [string, string, string, string][] = [['trades', 'list', h.trades, String(trades.length)], ['alerts', 'bell', h.alerts, String(alerts.length)], ['hist', 'clock', h.hist, String(hist.length)], ['settings', 'gear', h.settings, '']]
  return <><div className="pagehead"><h2>{h.moreMenu}</h2></div><div className="card flush">{items.map(([k, i, l, n]) => <button className="menu" key={k} onClick={() => setSub(k)}><Ico k={i} /><span>{l}</span>{n && n !== '0' && <em>{n}</em>}<Ico k="chev" /></button>)}</div>
    </>
}

function Opps({ sub: want, d, t, lang, open, favs, toggle }: { sub?: string; d: Data; t: Record<string, string>; lang: string; open: (r: Row) => void; favs: string[]; toggle: (id: string) => void }) {
  const [sub, setSub] = useState('setups')
  useEffect(() => { if (want && ['setups', 'tmrw', 'picks', 'screen', 'fair', 'news'].includes(want)) setSub(want) }, [want])
  const lab: Record<string, [string, string]> = { setups: ['فرص النهاردة', 'Today'], picks: ['الاختيارات', 'Picks'], screen: ['الماسح', 'Scanner'], fair: ['السعر العادل', 'Fair value'] }
  const bar = <div className="chips">{['setups', 'tmrw', 'picks', 'screen', 'fair', 'news'].map(k => <button key={k} className={sub === k ? 'on' : ''} onClick={() => setSub(k)}>{lab[k] ? lab[k][lang === 'ar' ? 0 : 1] : t[k + 'Tab']}</button>)}</div>
  if (sub === 'picks') return <>{bar}<PicksLog rows={d.rows} lang={lang} open={open} /></>
  if (sub === 'screen') return <>{bar}<Screener rows={d.rows} lang={lang} open={open} favs={favs} toggle={toggle} /></>
  if (sub === 'fair') return <>{bar}<Fair rows={d.rows} lang={lang} open={open} /></>
  if (sub === 'setups') return <>{bar}<Setups lang={lang} /></>
  if (sub === 'tmrw') return <>{bar}<Tomorrow lang={lang} /></>
  if (sub === 'news') return <>{bar}<NewsList lang={lang} /></>
  return <>{bar}<Setups lang={lang} /></>
}

function Trades({ d, t, lang, trades, setTrades, open }: { d: Data; t: Record<string, string>; lang: string; trades: Trade[]; setTrades: (f: (x: Trade[]) => Trade[]) => void; open: (r: Row) => void }) {
  const by = Object.fromEntries(d.rows.map(r => [r.t, r]))
  const tot = trades.reduce((s, x) => s + (by[x.t] ? (by[x.t].p - x.buy) * x.qty : 0), 0)
  return <div className="card"><h2>{t.trades}</h2>{!trades.length && <p className="mut">{t.noTrades}</p>}
    {trades.map((x, i) => { const r = by[x.t]; const pl = r ? (r.p - x.buy) * x.qty : 0; return <div className="row" key={i} onClick={() => r && open(r)}>
      <div className="n"><b>{x.t}</b><small>{x.qty} × {fmt(x.buy)}</small></div>
      <div className="p"><b>{r ? fmtP(r.p) : '-'}</b><span className={pl >= 0 ? 'up' : 'dn'}>{fmt(pl)} ({fmt(r ? (r.p / x.buy - 1) * 100 : 0)}%)</span></div>
      <button className="btn" onClick={e => { e.stopPropagation(); setTrades(a => a.filter((_, j) => j !== i)) }}>✕</button></div> })}
    {!!trades.length && <div className="lbl"><b>{t.pl}</b><b className={tot >= 0 ? 'up' : 'dn'} dir="ltr">{fmt(tot)} {t.egp}</b></div>}
    <p className="note">{lang === 'ar' ? 'محفوظ على جهازك فقط.' : 'Saved on this device only.'}</p></div>
    }
