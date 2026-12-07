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
type BoardEntry = string | { t?: string; name?: string; close?: number; chg?: number; untracked?: boolean }
type BoardList = { gainers: BoardEntry[]; losers: BoardEntry[] }
type Boards = { session?: string; fetchedAt?: string; main?: BoardList; sme?: BoardList; readAt?: string; partial?: boolean; rowCount?: { main?: number; sme?: number; gainers?: number; losers?: number }; fromOfficial?: boolean }
type Data = { updated: string; delayed?: boolean; rows: Row[]; indices: Idx[]; boards?: Boards | null }

const T: Record<string, Record<string, string>> = {
  ar: { home: 'الرئيسية', market: 'السوق', opp: 'الفرص', more: 'المزيد', fav: 'المفضلة', indices: 'المؤشرات', breadth: 'اتساع السوق', up: 'صاعد', flat: 'ثابت', down: 'هابط', turnover: 'قيمة التداول', gainers: 'الأكثر ارتفاعا', losers: 'الأكثر انخفاضا', mainMkt: 'السوق الرئيسي', smeBoard: 'سوق الشركات الصغيرة والمتوسطة', liquid: 'الأكثر سيولة', az: 'أ-ي', search: 'ابحث بالاسم أو الرمز', all: 'الكل', sectors: 'القطاعات', price: 'السعر', vol: 'الحجم', value: 'القيمة', mcap: 'القيمة السوقية', hi: 'أعلى', lo: 'أدنى', open: 'الافتتاح', theme: 'المظهر', lang: 'اللغة', auto: 'تلقائي', dark: 'داكن', light: 'فاتح', delayed: 'الأسعار متأخرة حوالي 15 دقيقة. ليست نصيحة استثمارية. تأكد من السعر في تطبيق شركة الوساطة قبل التداول.', updated: 'آخر تحديث', soon: 'قريبا', nofav: 'ما فيش أسهم في المفضلة. اضغط النجمة جنب أي سهم.', egp: 'ج.م', close: 'إغلاق', tools: 'الأدوات', oppSoon: 'سكانر الفرص قيد البناء. هيظهر هنا مع سعر الدخول ووقف الخسارة والهدف، ومعلّم إنه إشارة سعرية مش ضمان.', chart: 'الشارت', chartNo: 'مفيش بيانات تاريخية لهذا السهم', daily: 'شارت يومي', lastBar: 'آخر شمعة',  scoreNote: 'فلتر سعري قائم على قواعد على الشموع اليومية المؤكدة. الدرجة من 100 مجرد تجميع لشروط فنية، مش توقع ومش ضمان. اختبارات سابقة ما أثبتتش ميزة تنبؤية.', asOf: 'بيانات حتى', entry: 'دخول', stop: 'وقف الخسارة', tgt: 'هدف', risk: 'المخاطرة', excl: 'مستبعد', exclN: 'أسهم مستبعدة', trades: 'الصفقات المفتوحة', addTrade: 'إضافة صفقة', qty: 'الكمية', buy: 'سعر الشراء', pl: 'الربح/الخسارة', del: 'حذف', noTrades: 'ما فيش صفقات. أضف صفقة من تفاصيل السهم.', analysis: 'تحليل فني', aboveSma50: 'فوق متوسط 50', sma50AboveSma200: 'متوسط 50 فوق 200', rsiHealthy: 'RSI صحي', near20dHigh: 'قرب أعلى 20 يوم', volumeUp: 'حجم أعلى من المعتاد', near52wHigh: 'قرب أعلى سنة', illiquid: 'سيولة ضعيفة', lowScore: 'درجة أقل من 60', wideStop: 'وقف الخسارة بعيد', stale: 'بيانات قديمة', short: 'تاريخ قصير', mismatch: 'سعر لا يطابق', noScan: 'السهم غير مدرج في الفرص الحالية', basis: 'المستويات محسوبة من إغلاق', nowP: 'السعر الآن', extended: 'مرتفع بالفعل (بعيد عن نقطة الدخول)', rulesNote: 'هذه المستويات تُحسب كل يوم من آخر إغلاق مؤكد بقاعدة بسيطة (ATR)، وهي مختلفة عن سجل التوصيات في موقع الشارتس. قد يختلف السهم بين الاثنين.', addBtn: 'أضف صفقة' , alerts: 'التنبيهات', alertAbove: 'ينبهني لما السعر يعدّي', alertBelow: 'ينبهني لما السعر ينزل عن', addAlert: 'أضف تنبيه', fired: 'اتفعّل', noAlerts: 'ما فيش تنبيهات.', alertNote: 'التنبيهات بتشتغل والتطبيق مفتوح. الإشعار وهو مقفول محتاج سيرفر (مرحلة الحسابات).', zoneBelow: 'السعر تحت منطقة الدخول', zoneIn: 'السعر جوه منطقة الدخول', zoneAbove: 'السعر فوق منطقة الدخول', livePrice: 'السعر الحالي', history: 'سجل التحليلات', noHist: 'ما فيش تحليلات لسه. افتح أي سهم وهيتسجل هنا.', clearHist: 'مسح السجل', ai: 'تحليل بالذكاء الاصطناعي', aiOff: 'غير مفعّل لسه: محتاج مفتاح Gemini على السيرفر. التحليل بالذكاء الاصطناعي رأي آلي مش نصيحة استثمارية.', aiBtn: 'حلّل السهم', tabAll: 'الكل', tabIn: 'جوه منطقة الدخول', tabWait: 'بره المنطقة (انتظار)', sectorsTab: 'القطاعات', investorsTab: 'المستثمرين', newsTab: 'الأخبار', setupsTab: 'فرص اليوم', tmrwTab: 'أفكار الغد', scanTab: 'الفلتر السعري', indicesTab: 'المؤشرات', stocksTab: 'الأسهم', avgCh: 'متوسط التغير', cnt: 'عدد الأسهم', topOpp: 'أفضل الفرص', seeAll: 'عرض الكل',loading: 'جاري التحميل...', err: 'تعذر تحميل البيانات' },
  en: { home: 'Home', market: 'Market', opp: 'Opportunities', more: 'More', fav: 'Favorites', indices: 'Indices', breadth: 'Market breadth', up: 'Up', flat: 'Flat', down: 'Down', turnover: 'Turnover', gainers: 'Top gainers', losers: 'Top losers', mainMkt: 'Main market', smeBoard: 'SME board (Nilex)', liquid: 'Most liquid', az: 'A-Z', search: 'Search name or ticker', all: 'All', sectors: 'Sectors', price: 'Price', vol: 'Volume', value: 'Value', mcap: 'Market cap', hi: 'High', lo: 'Low', open: 'Open', theme: 'Theme', lang: 'Language', auto: 'Auto', dark: 'Dark', light: 'Light', delayed: 'Prices are delayed about 15 minutes. Not investment advice. Check the price on your broker before trading.', updated: 'Updated', soon: 'Soon', nofav: 'No favorites yet. Tap the star next to a stock.', egp: 'EGP', close: 'Close', tools: 'Tools', oppSoon: 'The opportunity scanner is being built. It will show entry, stop and target, labelled as a price signal, not a guarantee.', chart: 'Chart', chartNo: 'No price history for this stock', daily: 'Daily chart', lastBar: 'Last bar',  scoreNote: 'A rule-based price screen on verified daily bars. The score out of 100 only counts technical conditions. It is not a forecast or a guarantee. Past tests found no proven predictive edge.', asOf: 'Data as of', entry: 'Entry', stop: 'Stop', tgt: 'Target', risk: 'Risk', excl: 'Excluded', exclN: 'excluded stocks', trades: 'Open trades', addTrade: 'Add trade', qty: 'Quantity', buy: 'Buy price', pl: 'P/L', del: 'Delete', noTrades: 'No trades yet. Add one from a stock detail.', analysis: 'Technical analysis', aboveSma50: 'Above SMA 50', sma50AboveSma200: 'SMA 50 above 200', rsiHealthy: 'Healthy RSI', near20dHigh: 'Near 20-day high', volumeUp: 'Volume above normal', near52wHigh: 'Near 52-week high', illiquid: 'Low liquidity', lowScore: 'Score below 60', wideStop: 'Stop too wide', stale: 'Stale data', short: 'Short history', mismatch: 'Price mismatch', noScan: 'Not in the current opportunities', basis: 'Levels computed from the close of', nowP: 'Now', extended: 'Already extended (far from an entry)', rulesNote: 'These levels are recalculated daily from the last verified close with a simple ATR rule. They are not the same rule as the picks log on the charts site, so a stock can differ between the two.', addBtn: 'Add trade' , alerts: 'Alerts', alertAbove: 'Alert when price rises above', alertBelow: 'Alert when price falls below', addAlert: 'Add alert', fired: 'Triggered', noAlerts: 'No alerts.', alertNote: 'Alerts work while the app is open. Notifications when closed need the server (accounts phase).', zoneBelow: 'Price is below the entry zone', zoneIn: 'Price is inside the entry zone', zoneAbove: 'Price is above the entry zone', livePrice: 'Current price', history: 'Analysis history', noHist: 'Nothing yet. Open any stock and it is logged here.', clearHist: 'Clear history', ai: 'AI analysis', aiOff: 'Not enabled yet: needs a Gemini key on the server. AI analysis is an automated opinion, not investment advice.', aiBtn: 'Analyze stock', tabAll: 'All', tabIn: 'In entry zone', tabWait: 'Outside zone (wait)', sectorsTab: 'Sectors', investorsTab: 'Investors', newsTab: 'News', setupsTab: 'Today setups', tmrwTab: 'Tomorrow ideas', scanTab: 'Price screen', indicesTab: 'Indices', stocksTab: 'Stocks', avgCh: 'Avg change', cnt: 'Stocks', topOpp: 'Top opportunities', seeAll: 'See all',loading: 'Loading...', err: 'Could not load data' },
}
const ls = <V,>(k: string, d: V): V => { try { return JSON.parse(localStorage.getItem(k) || '') as V } catch { return d } }

const H = {
  ar: { status: ['السوق مفتوح', 'السوق مغلق'], qa: ['تحليل سهم', 'الفرص', 'أفكار الغد', 'صفقاتي'], pulse: 'نبض السوق', topOpp: 'أبرز الفرص اليوم', all: 'الكل', movers: 'حركة الأسهم', gain: 'الأعلى ارتفاعا', lose: 'الأكثر تراجعا', liq: 'الأعلى سيولة', prices: 'الأسعار', indices: 'المؤشرات', sectors: 'القطاعات', investors: 'المستثمرون', stocks: 'سهم', trades: 'الصفقات المفتوحة', alerts: 'التنبيهات', hist: 'سجل التحليلات', settings: 'الإعدادات', fontSize: 'حجم الخط', notif: 'إشعارات المتصفح', notifOn: 'مفعّلة', notifOff: 'تفعيل', notifNo: 'غير مدعومة في المتصفح ده', stale: 'الأسعار ممكن تكون قديمة: آخر تحديث من', news: 'أخبار السوق', favOnly: 'المفضلة', sortAll: 'الكل', moreMenu: 'المزيد', back: 'رجوع', open: 'فتح', mkt: 'السوق المصري' },
  en: { status: ['Market open', 'Market closed'], qa: ['Analyze stock', 'Opportunities', 'Tomorrow ideas', 'My trades'], pulse: 'Market pulse', topOpp: "Today's top opportunities", all: 'All', movers: 'Movers', gain: 'Top gainers', lose: 'Top losers', liq: 'Most liquid', prices: 'Prices', indices: 'Indices', sectors: 'Sectors', investors: 'Investors', stocks: 'stocks', trades: 'Open trades', alerts: 'Alerts', hist: 'Analysis history', settings: 'Settings', fontSize: 'Font size', notif: 'Browser notifications', notifOn: 'On', notifOff: 'Enable', notifNo: 'Not supported in this browser', stale: 'Prices may be old: last update', news: 'Market news', favOnly: 'Favorites', sortAll: 'All', moreMenu: 'More', back: 'Back', open: 'Open', mkt: 'Egyptian market' }
}
const cairoNow = () => { const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date()); const g = (k: string) => p.find(x => x.type === k)!.value; return { d: g('weekday'), m: +g('hour') * 60 + +g('minute') } }
const marketOpen = () => { const n = cairoNow(); return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu'].includes(n.d) && n.m >= 600 && n.m < 870 }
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
    const norm = (d: Data, nm0: Record<string, Partial<Row>>): Data => ({ ...d, indices: Array.isArray(d.indices) ? d.indices : [], rows: d.rows.map(r => ({ ...r, ...(nm0[r.t] || {}), p: r.p ?? 0, ch: r.ch ?? 0, v: r.v ?? 0, val: r.val ?? 0, mc: r.mc ?? 0, h: r.h ?? r.p, l: r.l ?? r.p, o: r.o ?? r.p, en: nm0[r.t]?.en || r.en || r.t, ar: /[\u0600-\u06FF]/.test(r.ar || '') ? r.ar : nm0[r.t]?.ar || r.ar || r.t, sec: r.sec || nm0[r.t]?.sec || '', secAr: nm0[r.t]?.secAr || r.secAr || '' })) })
    const get = (u: string) => fetch(u + '?' + Date.now(), { cache: 'no-store' }).then(r => { if (!r.ok) throw 0; return r.json() }).then((d: Data) => { if (!d || !Array.isArray(d.rows) || d.rows.length < 50) throw 0; return d })
    const load = async () => { let fb = false; let freshSess = false; try { const nm0 = { ...(await names()) }; try { const ov = await (await fetch('data/relay/overview.json')).json(); for (const [k, v] of Object.entries(ov.data.names || {}) as [string, { ar?: string; en?: string; secAr?: string }][]) { const o = nm0[k] || {}; nm0[k] = { ...o, ar: /[\u0600-\u06FF]/.test(o.ar || '') ? o.ar : v.ar || o.ar, en: o.en && !/[\u0600-\u06FF]/.test(o.en) ? o.en : v.en || o.en, secAr: o.secAr || v.secAr } } } catch { /* optional */ } let d: Data; try { d = import.meta.env.VITE_API_BASE ? await get(import.meta.env.VITE_API_BASE + '/api/market') : await get('data/market.json') } catch (e) { if (!import.meta.env.VITE_API_BASE) throw e; d = await get('data/market.json'); fb = true } // server down or wrong shape: fall back to the static snapshot
      if (!d.indices?.length) { try { const s = await get('data/market.json'); d = { ...d, indices: s.indices } } catch { /* keep empty */ } }
      if (!fb) { try { const st = await get('data/market.json'), m = new Map(st.rows.map(r => [r.t, r])); freshSess = cairoDay(d.updated) > cairoDay(st.updated) && d.rows.some(r => { const x = m.get(r.t); return !!x && (r.v !== x.v || r.h !== x.h || r.o !== x.o) }); // The published snapshot is the classified list and the priced list. A row the worker returns that we have not
// classified is dropped rather than shown unclassified, and the price the app displays is the close of the
// stock's own daily bar, which is what its chart draws and what the reference platforms quote.
        d = { ...d, rows: d.rows.filter(r => m.has(r.t)).map(r => { const x = m.get(r.t); return x ? { ...r, ...(!freshSess && x.p > 0 ? { p: x.p } : {}), ...(x.lastClose != null ? { lastClose: x.lastClose } : {}), ...(x.lastDate ? { lastDate: x.lastDate } : {}), ...(x.perf !== undefined ? { perf: x.perf } : {}), ...(x.chartWarn ? { chartWarn: x.chartWarn } : {}), ...(x.chartWarnDate ? { chartWarnDate: x.chartWarnDate } : {}), ...(x.profile ? { profile: x.profile } : {}), ...(x.board ? { board: x.board } : {}), ...(x.official ? { official: true, officialSrc: x.officialSrc, pcOfficial: x.pcOfficial } : {}) } : r }) } } catch { /* static optional */ } }
      // Own previous close per ticker: every percent change is today's price against that close, so the
      // gainers and losers always agree with the percent shown on each row. Falls back to the feed flags if missing.
      try {
        const pc = await (await fetch('data/prevclose.json?' + Date.now(), { cache: 'no-store' })).json()
        const P = Object.assign({}, pc.prev || {}, pc.basis || {}) as Record<string, number>, CA = new Set<string>(pc.ca || []), TR = new Set<string>(pc.traded || []), sess = pc.session
        // While the feed is on a session the snapshot has not published yet, the previous close is the last published
        // close, which is the P.C. the exchange prints for today. Applying the published session's own P.C. here would
        // show the change of a session that already ended, which is how every percent drifted one session behind.
        const CL = (pc.close || {}) as Record<string, number>, prevOf = (t: string) => freshSess && CL[t] > 0 ? CL[t] : P[t]
        d = { ...d, boards: (pc.boards && pc.boards.session === sess) ? pc.boards : null, rows: d.rows.map(r => { const prev = prevOf(r.t); const traded = freshSess ? (r.v > 0 && r.nt !== 1) : (TR.has(r.t) || (r.v > 0 && r.lastDate === sess)); const ca = CA.has(r.t) ? 1 : (r.ca || 0); const ch = prev > 0 && r.p > 0 ? +(((r.p / prev) - 1) * 100).toFixed(3) : r.ch; const mv = traded && prev > 0 ? 1 : 0; return { ...r, ch, nt: traded ? 0 : 1, ca, mv } }) }
      } catch { /* keep the feed flags */ }
      // The reader commits the exchange's boards to the repo, so the app reads that file itself on a 25 minute cadence
      // and re-ranks in the browser: a same-session read shows up without a new bundle. A file whose session is older
      // than the lists already on screen never replaces them.
      try {
        if (Date.now() - lastOfficial > officialMs) {
          lastOfficial = Date.now()
          const o = await (await fetch(OFFICIAL + '?v=' + Date.now(), { cache: 'no-store' })).json()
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
      // One sector per stock, from the profile taxonomy, so the market row, the filter chip, the stock page
      // and the English label all say the same thing. The feed's own sector column is only a fallback.
      try {
        const sj: { sectors?: Record<string, { ar?: string; en?: string }> } = await (await fetch('data/sectors.json?' + Date.now(), { cache: 'no-store' })).json()
        const SM = (sj && sj.sectors) || {}
        for (const v of Object.values(SM)) if (v && v.ar && v.en) { SECNAME[v.ar] = v.en; SECAR[v.en] = v.ar }
        d = { ...d, rows: d.rows.map(r => { const s2 = SM[r.t]; return s2 && s2.ar ? { ...r, secAr: s2.ar } : r }) }
      } catch { /* keep the feed sectors */ }
      // Suspended instruments live in the universe registry, not in the market rows, so keep them reachable.
      try {
        const ul: { entries?: { id: string; suspended?: boolean; note?: string }[] } = await (await fetch('data/universe-live.json?' + Date.now(), { cache: 'no-store' })).json()
        const sp: Record<string, string> = {}
        for (const e of (ul.entries || [])) if (e && e.suspended) sp[e.id] = e.note || ''
        setSusp(sp)
      } catch { /* no suspended registry */ }
      setFallback(fb); setData(norm(d, nm0)) } catch { setErr(true) } }
    let last = 0; const run = () => { if (marketOpen() || Date.now() - last > 55000) { last = Date.now(); load() } }
    run(); const i = setInterval(run, 30000); return () => clearInterval(i)
  }, [])
  const openStock = (r: Row) => { setSel(r); setHist(x => [{ t: r.t, p: r.p, at: Date.now() }, ...x.filter(y => !(y.t === r.t && Date.now() - y.at < 3600e3))].slice(0, 100)) }
  // A suspended stock has no market row, so the route has to fall back to the universe registry or the link lands on Home.
  useEffect(() => { if (!data) return; const f = () => { const m = /^#\/?stock\/([A-Za-z0-9.\-]+)/.exec(location.hash); if (!m) return; const t0 = m[1].toUpperCase(); const r = data.rows.find(y => y.t === t0) || (susp[t0] !== undefined ? ({ t: t0, p: 0, ch: 0, nt: 1, susp: 1, note: susp[t0] } as unknown as Row) : null); if (r) { setSel(r); history.replaceState(null, "", location.pathname + location.search) } }; f(); window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f) }, [data, susp])
  const toggle = (id: string) => setFavs(f => f.includes(id) ? f.filter(x => x !== id) : [...f, id])
  const go = (k: string, s = '') => { setTab(k); setSub(s); window.scrollTo(0, 0) }
  const tabs: [string, string, string][] = [['home', 'home', t.home], ['market', 'market', t.market], ['opp', 'opp', t.opp], ['chat', 'chat', lang === 'ar' ? 'المساعد' : 'Assistant'], ['more', 'more', t.more]]
  const isOpen = marketOpen()
  const ageMin = data ? (Date.now() - Date.parse(data.updated)) / 60000 : 0
  return <>
    <header><div className="logo"><img src="logo-72.webp" srcSet="logo-72.webp 1x, logo-108.webp 2x, logo-144.webp 3x" width="36" height="36" alt="" /></div>
      <h1>TradinGo EGX Charts</h1>
      <span className={'status ' + (isOpen ? 'open' : '')}><i />{h.status[isOpen ? 0 : 1]}</span>
      <button className="btn sm" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{lang === 'ar' ? 'EN' : 'عربي'}</button></header>
    <div className="main">
      {!data ? <div className="card">{err ? t.err : t.loading}</div> : <>
        {fallback ? <div className="warn">{lang === 'ar' ? `السيرفر مش متاح دلوقتي. البيانات من ${Math.round(ageMin)} دقيقة فاتت.` : `Server unavailable. Showing data from ${Math.round(ageMin)} min ago.`}</div> : ageMin > 90 && isOpen && <div className="warn">{h.stale} {Math.round(ageMin)} {lang === 'ar' ? 'دقيقة' : 'min'}</div>}
        {tab === 'home' && <Home d={data} t={t} h={h} lang={lang} open={openStock} go={go} />}
        {tab === 'market' && <Market sub={sub} d={data} t={t} h={h} lang={lang} favs={favs} toggle={toggle} open={openStock} />}
        {tab === 'chat' && <Chat d={data} lang={lang} sym={csym} setSym={setCsym} auto={auto} onOpen={(s) => { const r = data.rows.find(y => y.t === s); if (r) openStock(r) }} />}
        {tab === 'opp' && <Opps sub={sub} d={data} t={t} lang={lang} open={openStock} favs={favs} toggle={toggle} />}
        {tab === 'more' && <More d={data} t={t} h={h} lang={lang} sub={sub} setSub={setSub} theme={theme} setTheme={setTheme} setLang={setLang} fs={fs} setFs={setFs} trades={trades} setTrades={setTrades} alerts={alerts} setAlerts={setAlerts} hist={hist} open={openStock} />}
        <p className="foot">{data.delayed === false ? '' : t.delayed + ' · '} {t.updated}: {new Date(data.updated).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { timeZone: 'Africa/Cairo' })}</p>
      </>}
    </div>
    <nav className="tabs">{tabs.map(([k, i, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => go(k)}><NavIco k={i} /><span>{l}</span></button>)}</nav>
    {sel && <Detail updated={data?.updated} askAi={(s, auto) => { setCsym(s); setSel(null); setTab('chat'); if (auto) setAuto({ s, n: Date.now() }) }} r={(() => { const base = data?.rows.find(y => y.t === sel.t) || sel; const b = boardFor(data?.boards, base.t); return b && b.close > 0 ? { ...base, p: b.close, ch: b.chg, boardAt: b.at, official: true } : base })()} t={t} lang={lang} fav={favs.includes(sel.t)} toggleFav={() => toggle(sel.t)} addAlert={(a) => { setAlerts(x => [...x, a]); try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission() } catch {} }} close={() => setSel(null)} addTrade={(tr) => { setTrades(x => [...x, tr]); setSel(null); go('more', 'trades') }} />}
  </>
}

const SEC_EN: Record<string, string> = { 'بنوك': 'Banks', 'خدمات مالية غير مصرفية': 'Non-bank financial services', 'عقارات': 'Real estate', 'أغذية و مشروبات و تبغ': 'Food, beverages & tobacco', 'مقاولات و إنشاءات هندسية': 'Contracting & engineering', 'موارد أساسية': 'Basic resources', 'مواد البناء': 'Building materials', 'رعاية صحية و ادوية': 'Healthcare & pharma', 'اتصالات و اعلام و تكنولوجيا المعلومات': 'Telecom, media & IT', 'سياحة وترفيه': 'Tourism & leisure', 'خدمات و منتجات صناعية وسيارات': 'Industrial goods, services & autos', 'منسوجات و سلع معمرة': 'Textiles & durables', 'تجارة و موزعون': 'Trade & distributors', 'تجارة وتوزيع': 'Trade & distribution', 'طاقة وخدمات مساندة': 'Energy & support services', 'ورق ومواد تعبئة و تغليف': 'Paper & packaging', 'خدمات تعليمية': 'Education services', 'خدمات النقل والشحن': 'Transport & shipping', 'مرافق': 'Utilities', '': 'Other' }
const SECNAME: Record<string, string> = {}
const SECAR: Record<string, string> = {}
const avgOk = (r: Row) => r.p > 0
const secKey = (r: Row) => /[\u0600-\u06FF]/.test(r.secAr || '') ? r.secAr : ''
const secName = (k: string, lang: string) => lang === 'ar' ? (k || 'أخرى') : (SECNAME[k] || SEC_EN[k] || 'Other')
// One sector, one chip: the feed prints two Arabic labels for the same sector, so the chip is keyed on the canonical
// English name and labelled in the current language.
const secKeyEn = (r: Row) => { const a = secKey(r); return SECNAME[a] || SEC_EN[a] || a }
const secLabel = (k: string, lang: string) => lang === 'ar' ? (SECAR[k] || k || 'أخرى') : (k || 'Other')
let _names: Promise<Record<string, Partial<Row>>> | null = null
const names = (): Promise<Record<string, Partial<Row>>> => _names ||= fetch('data/names.json').then(r => r.json()).then((a: Partial<Row>[]) => Object.fromEntries(a.map(x => [x.t!, x])) as Record<string, Partial<Row>>).catch(() => ({} as Record<string, Partial<Row>>))
function RowItem({ r, lang, open, fav, toggle }: { r: Row; lang: string; open: (r: Row) => void; fav?: boolean; toggle?: () => void }) {
  // A board row whose ticker we do not carry: the exchange's printed name, its price and its percent, no link, no badge.
  if (r.untracked) return <div className="row"><div className="n"><b>{r.en || r.ar}</b></div><div className="p"><b>{fmtP(r.p)}<small> {lang === 'ar' ? 'ج.م' : 'EGP'}</small></b><Pill n={r.ch} /></div></div>
  return <div className="row" role="button" tabIndex={0} onClick={() => open(r)} onKeyDown={e => e.key === 'Enter' && open(r)}>
    {toggle && <button className={'star' + (fav ? ' on' : '')} aria-label="favorite" onClick={e => { e.stopPropagation(); toggle() }}>{fav ? '★' : '☆'}</button>}
    <div className="n"><b>{r.t}{r.nt === 1 && <em className="catag">{lang === 'ar' ? 'لم يتداول اليوم' : 'No trades today'}</em>}{r.ca === 1 && <em className="catag">{lang === 'ar' ? 'إجراء مؤسسي' : 'Corporate action'}</em>}</b><span>{nm(r, lang)}</span>{toggle && secKey(r) && <small>{secName(secKey(r), lang)}</small>}</div>
    <div className="p">{r.noData ? <b>—<small> {lang === 'ar' ? 'لا بيانات' : 'no data'}</small></b> : <b>{fmtP(r.p)}<small> {lang === 'ar' ? 'ج.م' : 'EGP'}</small></b>}{r.nt !== 1 && !r.noData && <Pill n={r.ch} />}{r.nt === 1 && !r.noData && r.lastDate && <small className="mut">{lang === 'ar' ? 'آخر تداول ' : 'last traded '}{new Date(r.lastDate + 'T00:00:00Z').toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' })}</small>}{r.src === 'live' && <small className="up">● LIVE</small>}</div></div>
}
type RIdx = { symbol: string; nameAr: string; value: number; change: number; changePercent: number }
const useIdx = (d: Data): RIdx[] => { const [x, setX] = useState<RIdx[] | null>(null); useEffect(() => { if (d.indices && d.indices.length) return; fetch('data/relay/overview.json').then(r => r.ok ? r.json() : null).then(o => setX(o?.data?.indices || null)).catch(() => {}) }, []); return d.indices && d.indices.length ? d.indices.map(i => ({ symbol: i.t, nameAr: i.name, value: i.p, change: 0, changePercent: i.ch })) : x && x.length ? x : d.indices.map(i => ({ symbol: i.t, nameAr: i.name, value: i.p, change: 0, changePercent: i.ch })) }
const IDX_EN: Record<string, string> = { EGX30: 'EGX30', EGX70EWI: 'EGX70 EWI', EGX100EWI: 'EGX100 EWI', SHARIAH: 'EGX33 Shariah', EGX30CAPPED: 'EGX30 Capped', 'EGX35-LV': 'EGX35 Low Vol', TAMAYUZ: 'Tamayuz' }
const IDX_AR: Record<string, string> = { EGX30: 'EGX30', EGX70EWI: 'EGX70 EWI', EGX100EWI: 'EGX100 EWI', SHARIAH: 'مؤشر الشريعة EGX33', EGX30CAPPED: 'EGX30 المحدد الأوزان', 'EGX35-LV': 'EGX35 منخفض التقلب', TAMAYUZ: 'تميز' }
const idxName = (i: RIdx, lang: string) => (lang === 'ar' ? IDX_AR : IDX_EN)[i.symbol] || i.symbol
const IdxCard = ({ i, lang }: { i: RIdx; lang: string }) => <div className="idxc"><div className="top"><b dir="ltr">{idxName(i, lang)}</b><Pill n={i.changePercent} /></div><div className="val" dir="ltr">{fmt(i.value)}</div></div>
// The exchange's boards are committed to the repo by the reader, so the app can read that file itself and show a
// same-session read without waiting for a new bundle. The page keeps the read time and the session on screen, and when
// the file is missing or older than the session it already has, it keeps the last published lists with their own label.
const OFFICIAL = 'https://raw.githubusercontent.com/egx-charts-eg/EGX-Charts-App/main/tools/egx-official.json'
const OFFICIAL_MS = 25 * 60 * 1000
const OFFICIAL_MS_LIVE = 60 * 1000
let lastOfficial = 0
// How often to re-read the board file: every minute while the file is on today's session, so an open tab follows the
// exchange within a minute of a publish, and every 25 minutes otherwise, when there is nothing new to pick up.
let officialMs = OFFICIAL_MS
const boardsFromOfficial = (o: any): Boards | null => {
  if (!o || !o.session) return null
  // A tracked row carries the exchange's close as well as its percent: the row shows both of the exchange's numbers or
  // neither, because a percent from one source beside a price from another cannot be checked against either.
  const row = (r: any): BoardEntry | null => (r && r.t ? r.t + ' ' + (Number(r.chg) || 0).toFixed(3) + ' ' + (Number(r.close) || 0) : (r && r.name ? { untracked: true, name: String(r.name), close: Number(r.close) || 0, chg: Number(r.chg) || 0 } : null))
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
const BoardNote = ({ s, lang, readAt, partial, pricesAt, fromFile }: { s?: string; lang: string; readAt?: string; partial?: boolean; pricesAt?: string; fromFile?: boolean }) => {
  if (!s) return null
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date())
  const when = new Date(s + 'T00:00:00Z').toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long' })
  const prev = s !== today
  const rt = readAt && isFinite(Date.parse(readAt)) ? new Date(readAt).toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit' }) : ''
  const readLbl = rt ? (lang === 'ar' ? ` · قُرئت ${rt}` : ` · read at ${rt}`) : ''
  // The lists and the prices beside them come from two different reads. When their times differ, both are shown: a
  // single time on a page that mixes them claims a freshness neither read has.
  const pt = pricesAt && isFinite(Date.parse(pricesAt)) ? new Date(pricesAt).toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit' }) : ''
  const diff = rt && pt && rt !== pt
  const priceLbl = diff ? (lang === 'ar' ? ` · الأسعار ${pt}` : ` · prices ${pt}`) : ''
  // Which copy of the lists is on screen, with its own read time: the board file the reader commits, or the published
  // data the bundle carries. The fresher of the two is the one shown.
  const srcLbl = lang === 'ar' ? (fromFile ? ' · من ملف القوائم' : ' · من البيانات المنشورة') : (fromFile ? ' · from the board file' : ' · from the published data')
  const partLbl = partial ? (lang === 'ar' ? ' · قراءة جزئية' : ' · partial read') : ''
  return <p className="note px">{prev ? (lang === 'ar' ? `قوائم جلسة سابقة، إغلاق ${when}` : `Previous session, close of ${when}`) : (lang === 'ar' ? `قوائم جلسة ${when}` : `Lists for the ${when} session`)}{readLbl}{srcLbl}{priceLbl}{partLbl}</p>
}
// A feed row carries the delayed feed's price, and the only honest time to print beside it is the feed's own. A chip
// counting minutes since the snapshot labelled fifteen-minute-old prices as a minute old, so the row carries no
// relative age at all: the section prints the feed's own price time, and it is the same time for every row in the list.
const FeedNote = ({ lang, rows, at, delayed, boardAt }: { lang: string; rows: Row[]; at?: string; delayed: string; boardAt?: string }) => {
  const ms = rows.reduce((m, r) => Math.max(m, Number(r.asOf) || 0), 0)
  const d0 = ms ? new Date(ms) : (at && isFinite(Date.parse(at)) ? new Date(at) : null)
  const tm = d0 ? d0.toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit' }) : ''
  // A list can hold two reads at once: the delayed feed for most names, the exchange board for the names on it. One time
  // cannot describe both, so when the list holds a board name the note names the board read and its own time as well.
  const bt = boardAt && isFinite(Date.parse(boardAt)) ? new Date(boardAt).toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit' }) : ''
  return <p className="note px">{lang === 'ar' ? 'من المصدر المتأخر' : 'From the delayed feed'}{tm ? (lang === 'ar' ? ` · الأسعار حتى ${tm}` : ` · prices as of ${tm}`) : ''}{bt ? (lang === 'ar' ? ` · وقوائم البورصة حتى ${bt}` : ` · exchange board read at ${bt}`) : ''} · {delayed}</p>
}
// One session, one board price. The stock page used to take its price from the published market snapshot and its read
// time from the board block inside prevclose.json, while the lists on Home took both from the board file the app fetches
// itself. Those are two different reads of the exchange, minutes apart, so the same stock could show two closes and two
// read times on one screen. The detail page now takes its board numbers and their read time from the same read the lists
// use, and falls back to the row only when the stock is not on a board at all.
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
const boardRows = (d: Data, list?: BoardEntry[]): Row[] => {
  if (!list || !list.length) return []
  const by = new Map(d.rows.map(r => [r.t, r]))
  const out: Row[] = []
  for (const s of list) {
    // A row whose ticker we do not carry has no market row to merge with: it is drawn from the exchange's own numbers.
    if (typeof s !== 'string') {
      if (!s || !s.name) continue
      const t0 = s.t ? by.get(s.t) : undefined
      if (t0) { out.push({ ...t0, ch: Number(s.chg) || 0 }); continue }
      out.push({ t: '', en: s.name, ar: s.name, sec: '', secAr: '', p: Number(s.close) || 0, ch: Number(s.chg) || 0, v: 0, val: 0, mc: 0, h: 0, l: 0, o: 0, untracked: true })
      continue
    }
    const [t, chs, cls] = s.split(' ')
    const r = by.get(t)
    if (!r) continue
    const ch = Number(chs)
    const cl = Number(cls)
    // A board row's list membership and its percent come from the exchange's read, not from the price snapshot, so the
    // row carries no freshness badge of its own: a relative age computed from the snapshot would label an hour-old list
    // as a minute old. The section prints the board's own read time instead.
    const { src: _s, age: _a, ...rest } = r
    // The price beside a board percent is the exchange's close for that row, never the live price: the list is the
    // exchange's list, so both numbers are the exchange's numbers and the section prints the board's read time.
    const p = Number.isFinite(cl) && cl > 0 ? cl : rest.p
    out.push(Number.isFinite(ch) ? { ...rest, p, ch } : { ...rest, p })
  }
  return out
}
const Sec = ({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) => <div className="sec"><h2>{title}</h2>{action && <button onClick={onAction}>{action} ‹</button>}</div>

function Home({ d, t, h, lang, open, go }: { d: Data; t: Record<string, string>; h: (typeof H)['ar']; lang: string; open: (r: Row) => void; go: (k: string, s?: string) => void }) {
  const [scan, setScan] = useState<Scan | null>(null); const [su, setSu] = useState<{ symbol: string; grade?: string; entryLow?: number; entryHigh?: number }[] | null | undefined>(undefined)
  useEffect(() => { fetch('data/setups.json?' + Math.floor(Date.now() / 300000)).then(x => x.ok ? x.json() : null).then(j => setSu(Array.isArray(j?.data?.buySetups) ? j.data.buySetups : null)).catch(() => setSu(null)); fetch('data/scan.json').then(x => x.json()).then(setScan).catch(() => {}) }, [])
  const [mv, setMv] = useState('gain'); const idx = useIdx(d)
  const by0 = Object.fromEntries(d.rows.map(r => [r.t, r]))
  // Breadth counts the names that actually traded in the session. A stock that last traded on 2 December is not a flat
  // stock today, and a name with no bar at all is not a stock with a price: both stay out of up, down and flat.
  const tr = d.rows.filter(r => r.nt !== 1 && !r.noData)
  const up = tr.filter(r => r.ch > 0.0001).length, dn = tr.filter(r => r.ch < -0.0001).length, fl = tr.length - up - dn
  const turn = d.rows.reduce((s, r) => s + (r.val || 0), 0)
  const sorted = (f: (a: Row, b: Row) => number, moved = false) => [...d.rows].filter(r => moved ? r.mv === 1 : avgOk(r)).sort(f).slice(0, 8)
  const list = mv === 'gain' ? sorted((a, b) => b.ch - a.ch, true) : mv === 'lose' ? sorted((a, b) => a.ch - b.ch, true) : sorted((a, b) => b.val - a.val)
  const qa: [string, string, () => void][] = [['search', h.qa[0], () => go('market')], ['target', h.qa[1], () => go('opp')], ['spark', h.qa[2], () => go('opp', 'tmrw')], ['list', h.qa[3], () => go('more', 'trades')]]
  return <>
    <Sec title={t.indices} action={h.all} onAction={() => go('market', 'indices')} />
    <div className="idxg">{idx.slice(0, 8).map(i => <IdxCard key={i.symbol} i={i} lang={lang} />)}</div>
    <NewsList lang={lang} limit={6} more={() => go('opp', 'news')} />
    <div className="qa">{qa.map(([, l, f]) => <button key={l} onClick={f}><span>{l}</span></button>)}</div>
    <Sec title={h.pulse} action={t.sectors} onAction={() => go('market', 'sectors')} />
    <div className="card"><div className="lbl nb"><span className="mut">{t.breadth}</span><b dir="ltr">{big(turn)} {t.egp}</b></div>
      <div className="bar"><i style={{ flex: up, background: 'var(--up)' }} /><i style={{ flex: fl, background: '#94a3b8' }} /><i style={{ flex: dn, background: 'var(--dn)' }} /></div>
      <div className="trio"><span className="up">{t.up} {up}</span><span className="mut">{t.flat} {fl}</span><span className="dn">{t.down} {dn}</span></div></div>
    {su && su.length > 0 && <><Sec title={h.topOpp} action={h.all} onAction={() => go('opp')} /><div className="card flush">{su.filter(b => by0[b.symbol]).slice(0, 5).map(b => { const r = by0[b.symbol]; return <div className="row" key={b.symbol} onClick={() => open(r)}><div className="n"><b>{b.symbol}</b><span>{nm(r, lang)}</span></div><div className="p"><b className="sc">{b.grade || ''}</b>{b.entryLow != null && <small className="mut" dir="ltr">{fmt(b.entryLow)} - {fmt(b.entryHigh || 0)}</small>}</div></div> })}</div></>}
    {su === null && scan && <><Sec title={h.topOpp} action={h.all} onAction={() => go('opp')} /><div className="card flush">{scan.picks.filter(p => by0[p.t]).slice(0, 5).map(p => { const r = by0[p.t]; return <div className="row" key={p.t} onClick={() => open(r)}><div className="n"><b>{p.t}</b><span>{nm(r, lang)}</span></div><div className="p"><b className="sc">{p.score}<small>/100</small></b><small className="mut" dir="ltr">{fmt(p.entryLo)} - {fmt(p.entryHi)}</small></div></div> })}</div><p className="note px">{t.scoreNote}</p></>}
    <Sec title={h.movers} action={h.all} onAction={() => go('market', mv === 'gain' ? 'gainers' : mv === 'lose' ? 'losers' : 'liquid')} />
    <div className="seg">{([['gain', h.gain], ['lose', h.lose], ['liq', h.liq]] as const).map(([k, l]) => <button key={k} className={mv === k ? 'on' : ''} onClick={() => setMv(k)}>{l}</button>)}</div>
    {mv !== 'liq' && d.boards ? <>
      <BoardNote s={d.boards.session} readAt={d.boards.readAt || d.boards.fetchedAt} partial={d.boards.partial} fromFile={d.boards.fromOfficial} lang={lang} />
      <Sec title={t.mainMkt} />
      <div className="card flush">{boardRows(d, mv === 'gain' ? d.boards.main?.gainers : d.boards.main?.losers).map(r => <RowItem key={r.t} r={r} lang={lang} open={open} />)}</div>
      <Sec title={t.smeBoard} />
      <div className="card flush">{boardRows(d, mv === 'gain' ? d.boards.sme?.gainers : d.boards.sme?.losers).map(r => <RowItem key={r.t} r={r} lang={lang} open={open} />)}</div>
    </> : <><FeedNote lang={lang} rows={list} at={d.updated} delayed={t.delayed} boardAt={d.boards && list.some(r => boardFor(d.boards, r.t)) ? (d.boards.readAt || d.boards.fetchedAt) : undefined} /><div className="card flush">{list.map(r => <RowItem key={r.t} r={r} lang={lang} open={open} />)}</div></>}</>
}

function Market({ sub, d, t, h, lang, favs, toggle, open }: { d: Data; t: Record<string, string>; h: (typeof H)['ar']; lang: string; favs: string[]; toggle: (id: string) => void; open: (r: Row) => void; sub?: string }) {
  const [q, setQ] = useState(''); const [sort, setSort] = useState('liquid'); const [sec, setSec] = useState(''); const [view, setView] = useState('prices'); const [onlyFav, setOnlyFav] = useState(false)
  const [lim, setLim] = useState(60); const idx = useIdx(d)
  useEffect(() => { if (sub === 'gainers' || sub === 'losers' || sub === 'liquid') { setSort(sub); setView('prices'); setSec(''); setQ('') } else if (sub === 'indices' || sub === 'sectors') setView(sub) }, [sub])
  const secs = useMemo(() => [...new Set(d.rows.map(secKeyEn).filter(Boolean))].sort((a, b) => secLabel(a, lang).localeCompare(secLabel(b, lang))), [d, lang])
  const rows = useMemo(() => {
    const r = d.rows.filter(x => (sort !== 'gainers' && sort !== 'losers' || x.mv === 1) && (!onlyFav || favs.includes(x.t)) && (!sec || secKeyEn(x) === sec) && smatch(x.t + ' ' + (x.en || '') + ' ' + (x.ar || ''), q))
    const s: Record<string, (a: Row, b: Row) => number> = { liquid: (a, b) => b.val - a.val, gainers: (a, b) => b.ch - a.ch, losers: (a, b) => a.ch - b.ch, az: (a, b) => a.t.localeCompare(b.t) }
    return r.sort(s[sort])
  }, [d, q, sort, sec, favs, onlyFav, lang])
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
      {(sort === 'gainers' || sort === 'losers') && d.boards && !sec && !onlyFav ? <>
        <BoardNote s={d.boards.session} readAt={d.boards.readAt || d.boards.fetchedAt} partial={d.boards.partial} fromFile={d.boards.fromOfficial} lang={lang} />
        <Sec title={t.mainMkt} />
        <div className="card flush">{boardRows(d, sort === 'gainers' ? d.boards.main?.gainers : d.boards.main?.losers).map(r => <RowItem key={r.t} r={r} lang={lang} open={open} fav={favs.includes(r.t)} toggle={() => toggle(r.t)} />)}</div>
        <Sec title={t.smeBoard} />
        <div className="card flush">{boardRows(d, sort === 'gainers' ? d.boards.sme?.gainers : d.boards.sme?.losers).map(r => <RowItem key={r.t} r={r} lang={lang} open={open} fav={favs.includes(r.t)} toggle={() => toggle(r.t)} />)}</div>
      </> : <><FeedNote lang={lang} rows={rows} at={d.updated} delayed={t.delayed} boardAt={d.boards && rows.some(r => boardFor(d.boards, r.t)) ? (d.boards.readAt || d.boards.fetchedAt) : undefined} /><div className="card flush">{onlyFav && !rows.length ? <p className="empty">{t.nofav}</p> : rows.slice(0, lim).map(r => <RowItem key={r.t} r={r} lang={lang} open={open} fav={favs.includes(r.t)} toggle={() => toggle(r.t)} />)}</div></>}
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
