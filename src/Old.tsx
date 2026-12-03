import { useEffect, useMemo, useState } from 'react'
import { fmt, fmtP, Pill, type Row } from './util'

// Read-only public data of the original charts site (scan, live bars). Nothing is written there.
const OLD = 'https://egx-charts-eg.github.io/egx-charts/'
export type SR = { id: string; last: number; d1: number; m1: number; y1: number; rsi: number; fromHi: number; turn: number | null; s50: number | null; s200: number | null; sig: string; why: string; zlo?: number; zhi?: number; stop?: number; tgt?: number; rr?: number; days?: number; vs?: number; date: string; unv?: number; unc?: number }
const load = async (f: string) => { const s = await (await fetch(OLD + f + '?' + Math.floor(Date.now() / 60000))).text(); return JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1)) }
export function useScan() {
  const [rows, setRows] = useState<SR[] | null>(null), [err, setErr] = useState(false)
  useEffect(() => {
    Promise.all([load('data/scan.js'), load('data/live.js').catch(() => ({ rows: {} }))]).then(([s, l]) => {
      const live: Record<string, (string | number)[]> = l.rows || {}
      setRows((s.rows as SR[]).map(r => { const b = live[r.id]; if (!b || !(String(b[0]) > r.date) || !(r.last > 0) || !(+b[4] > 0)) return r; return { ...r, last: +b[4], d1: +b[4] / r.last - 1, date: String(b[0]) } }))
    }).catch(() => setErr(true))
  }, [])
  return { rows, err }
}
const T = {
  ar: { enter: 'ادخل دلوقتي', near: 'قريب من الدخول', none: 'مفيش فرص واضحة النهاردة.', hint: 'تحليل حركة سعر، مش نصيحة ولا ضمان. الأسهم المؤكدة بياناتها بس.', sym: 'السهم', price: 'السعر', entry: 'دخول', tgt: 'هدف', stop: 'وقف', days: 'أيام', vs: 'مقابل المعتاد', loading: 'جاري التحميل...', err: 'تعذر تحميل البيانات.', f: ['الكل', 'RSI أقل من 30', 'RSI أعلى من 70', 'قرب القمة', 'متوسط 50 فوق 200', 'متوسط 50 تحت 200', 'المفضلة', 'قوي (صاعد وسيولة)'], search: 'ابحث بالرمز أو الاسم', d: 'يومي', m: 'شهر', y: 'سنة', hi: 'من القمة', turn: 'سيولة', count: 'سهم', fav: 'المفضلة', nofav: 'مفيش أسهم في المفضلة. اضغط ☆ جنب أي سهم.', stat: 'إحصائيات', note: 'العوائد وRSI والمتوسطات من آخر إغلاق. مش توصية.', s50: 'متوسط 50', s200: 'متوسط 200', rsi: 'RSI', up: 'صاعد', dn: 'هابط', trend: 'اتجاه المتوسطات' },
  en: { enter: 'Enter now', near: 'Close to entry zone', none: 'No clear opportunities today.', hint: 'Price-action analysis, not advice, not a guarantee. Verified-data stocks only.', sym: 'Stock', price: 'Price', entry: 'Entry', tgt: 'Target', stop: 'Stop', days: 'Days', vs: 'vs usual', loading: 'Loading...', err: 'Could not load data.', f: ['All', 'RSI below 30', 'RSI above 70', 'Near 52w high', '50 above 200 avg', '50 below 200 avg', 'Favorites', 'Strong (uptrend, liquid)'], search: 'Search symbol or name', d: 'Day', m: '1M', y: '1Y', hi: 'From high', turn: 'Turnover', count: 'stocks', fav: 'Favorites', nofav: 'No favorites yet. Tap ☆ next to any stock.', stat: 'Stats', note: 'Returns, RSI and averages are from the last close. Not a recommendation.', s50: 'SMA 50', s200: 'SMA 200', rsi: 'RSI', up: 'Up', dn: 'Down', trend: 'Average trend' }
}
const pc = (v: number | null | undefined) => v == null ? <span className="mut">-</span> : <Pill n={v * 100} />
const nameOf = (rows: Row[], id: string, lang: string) => { const r = rows.find(y => y.t === id); return r ? (lang === 'ar' ? r.ar : r.en) : '' }

export function Opps({ rows, lang, open }: { rows: Row[]; lang: string; open: (r: Row) => void }) {
  const x = T[lang as 'ar' | 'en'], { rows: R, err } = useScan()
  if (err) return <div className="card">{x.err}</div>
  if (!R) return <div className="card">{x.loading}</div>
  const E = R.filter(r => r.sig === 'E').sort((a, b) => (b.rr || 0) - (a.rr || 0))
  const W = R.filter(r => r.sig === 'W' && r.why !== 'nosup' && r.zhi != null && r.last <= r.zhi * 1.04).sort((a, b) => (b.rr || 0) - (a.rr || 0)).slice(0, 15)
  const by = (id: string) => rows.find(y => y.t === id)
  const list = (xs: SR[], title: string, good: boolean) => xs.length ? <><div className="sec"><h2>{title} ({xs.length})</h2></div><div className="card flush">{xs.map(r => <div className="row" key={r.id} onClick={() => by(r.id) && open(by(r.id)!)}>
    <div className="n"><b>{r.id}</b><span>{nameOf(rows, r.id, lang)}</span><small>{x.entry} <bdi dir="ltr">{fmt(r.zlo ?? 0)} - {fmt(r.zhi ?? 0)}</bdi> · {x.stop} <bdi dir="ltr">{fmt(r.stop ?? 0)}</bdi> · {x.tgt} <bdi dir="ltr">{fmt(r.tgt ?? 0)}</bdi></small></div>
    <div className="p"><b>{fmt(r.last)}</b><span className={'pill ' + (good ? 'up' : 'fl')}>{r.rr ? 'R/R ' + r.rr : ''}</span><small className="mut">~{r.days} {x.days}</small></div></div>)}</div></> : null
  return <><p className="note px">{x.hint}</p>{list(E, x.enter, true)}{list(W, x.near, false)}{!E.length && !W.length && <p className="empty">{x.none}</p>}</>
}

export function Screener({ rows, lang, open, favs, toggle }: { rows: Row[]; lang: string; open: (r: Row) => void; favs: string[]; toggle: (id: string) => void }) {
  const x = T[lang as 'ar' | 'en'], { rows: R, err } = useScan()
  const [f, setF] = useState(0), [q, setQ] = useState(''), [k, setK] = useState<keyof SR>('turn'), [lim, setLim] = useState(60)
  const strong = (r: SR) => !!(r.turn != null && r.turn >= 1e6 && r.s200 != null && r.s50 != null && r.s50 > r.s200 && r.last > r.s200 && !r.unv && !r.unc && r.rsi >= 40 && r.rsi <= 70)
  const F = [() => true, (r: SR) => r.rsi < 30, (r: SR) => r.rsi > 70, (r: SR) => r.fromHi > -0.05, (r: SR) => r.s200 != null && r.s50 != null && r.s50 > r.s200, (r: SR) => r.s200 != null && r.s50 != null && r.s50 < r.s200, (r: SR) => favs.includes(r.id), strong][f]
  const data = useMemo(() => (R || []).filter(r => rows.some(y => y.t === r.id)).filter(F).filter(r => !q || (r.id + ' ' + nameOf(rows, r.id, 'ar') + ' ' + nameOf(rows, r.id, 'en')).toLowerCase().includes(q.toLowerCase())).sort((a, b) => ((b[k] as number) ?? -Infinity) - ((a[k] as number) ?? -Infinity)), [R, f, q, k, favs, rows])
  if (err) return <div className="card">{x.err}</div>
  if (!R) return <div className="card">{x.loading}</div>
  const sorts: [keyof SR, string][] = [['turn', x.turn], ['d1', x.d], ['m1', x.m], ['y1', x.y], ['rsi', 'RSI'], ['fromHi', x.hi]]
  return <>
    <div className="chips">{x.f.map((l, i) => <button key={l} className={f === i ? 'on' : ''} onClick={() => { setF(i); setLim(60) }}>{l}</button>)}</div>
    <div className="searchrow"><label className="sbox"><input placeholder={x.search} value={q} onChange={e => setQ(e.target.value)} /></label></div>
    <div className="chips">{sorts.map(([kk, l]) => <button key={kk} className={k === kk ? 'on' : ''} onClick={() => setK(kk)}>{l}</button>)}<span className="sp" /><span className="count">{data.length} {x.count}</span></div>
    <div className="card flush">{data.slice(0, lim).map(r => { const row = rows.find(y => y.t === r.id)!; return <div className="row" key={r.id} onClick={() => open(row)}>
      <button className={'star' + (favs.includes(r.id) ? ' on' : '')} onClick={e => { e.stopPropagation(); toggle(r.id) }}>{favs.includes(r.id) ? '★' : '☆'}</button>
      <div className="n"><b>{r.id}</b><span>{nameOf(rows, r.id, lang)}</span><small>RSI <bdi dir="ltr">{fmt(r.rsi, 0)}</bdi> · {x.m} <bdi dir="ltr">{fmt(r.m1 * 100, 1)}%</bdi> · {x.y} <bdi dir="ltr">{fmt(r.y1 * 100, 0)}%</bdi></small></div>
      <div className="p"><b>{fmt(r.last)}</b>{pc(r.d1)}</div></div> })}
      {data.length > lim && <button className="menu" onClick={() => setLim(lim + 60)}><span>{lang === 'ar' ? 'عرض المزيد' : 'Show more'}</span></button>}</div></>
}

export function Favs({ rows, lang, open, favs, toggle }: { rows: Row[]; lang: string; open: (r: Row) => void; favs: string[]; toggle: (id: string) => void }) {
  const x = T[lang as 'ar' | 'en']
  const list = favs.map(id => rows.find(r => r.t === id)).filter((r): r is Row => !!r)
  return <div className="card flush"><h2 className="ph">{x.fav}</h2>{!list.length && <p className="empty">{x.nofav}</p>}{list.map(r => <div className="row" key={r.t} onClick={() => open(r)}>
    <button className="star on" onClick={e => { e.stopPropagation(); toggle(r.t) }}>★</button><div className="n"><b>{r.t}</b><span>{lang === 'ar' ? r.ar : r.en}</span></div><div className="p"><b>{fmtP(r.p)}</b><Pill n={r.ch} /></div></div>)}</div>
}

// Stats tab content for the stock page (from the original site's scan data)
export function StatsBox({ id, lang }: { id: string; lang: string }) {
  const x = T[lang as 'ar' | 'en'], { rows: R } = useScan(); const [, n] = useState(0); useEffect(() => { n(1) }, [])
  const r = R?.find(y => y.id === id)
  if (!R) return <p className="note">{x.loading}</p>
  if (!r) return <p className="note">-</p>
  const kv = (a: string, b: React.ReactNode) => <div className="lbl" key={a}><span className="mut">{a}</span><b dir="ltr">{b}</b></div>
  return <div className="card"><h2>{x.stat}</h2>{kv(x.d, pc(r.d1))}{kv(x.m, pc(r.m1))}{kv(x.y, pc(r.y1))}{kv(x.rsi, fmt(r.rsi, 1))}{kv(x.hi, pc(r.fromHi))}{kv(x.s50, r.s50 != null ? fmt(r.s50) : '-')}{kv(x.s200, r.s200 != null ? fmt(r.s200) : '-')}{r.s50 != null && r.s200 != null && kv(x.trend, r.s50 > r.s200 ? x.up : x.dn)}{kv(x.turn, r.turn != null ? fmt(r.turn / 1e6, 1) + 'M' : '-')}<p className="note">{x.note}</p></div>
}
