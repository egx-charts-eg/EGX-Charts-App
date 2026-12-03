import { useEffect, useState } from 'react'
import { fmt, type Row } from './util'

// Experimental fair-value estimate (own code). Inputs: published EPS and book value in EGP, sector peers' median P/E, Graham number.
type F = { id: string; px: number; why?: string; tier?: string; lo?: number; hi?: number; mid?: number; gap?: number; v: string; sec?: string }
const FURL = 'https://scanner.tradingview.com/egypt/scan'
const COLS = ['name', 'earnings_per_share_basic_ttm', 'earnings_per_share_basic_fy', 'book_value_per_share_fq', 'book_value_per_share_fy', 'fiscal_period_end_fq', 'fiscal_period_end_fy', 'net_income_ttm', 'net_income_fy', 'total_shares_outstanding_fundamental', 'fundamental_currency_code', 'sector']
const med = (a: number[]) => { a = a.slice().sort((p, q) => p - q); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2 }
// Own file first. Adapt `fromOwn` if the published shape differs: it must return { data: [{ d: [...COLS values] }] }.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const fromOwn = (j: any): { data: { d: unknown[] }[] } | null => j && Array.isArray(j.data) ? j : null
async function rawInputs() {
  try { const r = await fetch(`data/fair-inputs.json?${Math.floor(Date.now() / 300000)}`); if (r.ok) { const o = fromOwn(await r.json()); if (o && o.data.length >= 100) return o } } catch { /* fall back to the browser call */ }
  const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 15000)
  try { const r = await fetch(FURL, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ columns: COLS, range: [0, 1000] }), signal: ctl.signal }); return await r.json() } finally { clearTimeout(to) }
}
async function calc(rows: Row[]): Promise<F[]> {
  const j = await rawInputs(); if (!j || !Array.isArray(j.data) || j.data.length < 100) throw new Error('fv')
  const px: Record<string, number> = Object.fromEntries(rows.map(x => [x.t, x.p])), now = Date.now() / 1000, age = (t: number) => (now - t) / 86400
  type X = { id: string; eps?: number; bv?: number; ni?: number; sh?: number; cur?: string; sec?: string; px: number; epsT?: string; why?: string; G?: number; E?: number; pe?: number; np?: number; tier?: string }
  const xs: X[] = []
  for (const d of j.data as { d: (string | number | null)[] }[]) {
    const [id, et, ef, bq, bf, fq, fy, nit, nif, sh, cur, sec] = d.d as any[]
    if (px[id] == null) continue
    const x: X = { id, px: px[id], cur, sec, sh }
    if (et != null && fq && age(fq) <= 200) { x.eps = et; x.epsT = 'TTM'; x.ni = nit } else if (ef != null && fy && age(fy) <= 365) { x.eps = ef; x.epsT = 'FY'; x.ni = nif }
    if (bq != null && fq && age(fq) <= 200) x.bv = bq; else if (bf != null && fy && age(fy) <= 365) x.bv = bf
    x.why = (et == null && ef == null) || (bq == null && bf == null) ? 'noeps' : cur !== 'EGP' ? 'cur' : x.eps == null || x.bv == null ? 'stale' : !(x.eps > 0) ? 'loss' : !(x.bv > 0) ? 'bv' : !(x.px > 0) ? 'nopx' : !sec ? 'sec' : (x.px / x.eps < 1.5 || x.px / x.eps > 80 || x.px / x.bv < 0.1 || x.px / x.bv > 15) ? 'unit' : (x.ni && x.sh && (x.ni / x.sh / x.eps < 0.75 || x.ni / x.sh / x.eps > 1.33)) ? 'incons' : undefined
    xs.push(x)
  }
  const ok = xs.filter(x => !x.why)
  ok.forEach(x => {
    const peers = ok.filter(y => y.sec === x.sec && y.id !== x.id).map(y => y.px / y.eps!); x.np = peers.length
    x.G = Math.sqrt(22.5 * x.eps! * x.bv!)
    if (peers.length >= 3) { x.pe = med(peers); x.E = x.eps! * x.pe; if (Math.max(x.G, x.E) / Math.min(x.G, x.E) > 2) { x.why = 'dis'; return } }
    x.tier = x.pe == null ? 'C' : x.epsT === 'TTM' && x.np >= 5 ? 'A' : 'B'
  })
  return xs.map(x => {
    const o: F = { id: x.id, px: x.px, v: 'none', sec: x.sec }
    if (x.why) { o.why = x.why; return o }
    o.tier = x.tier; const lo = x.E == null ? x.G! : Math.min(x.G!, x.E), hi = x.E == null ? x.G! : Math.max(x.G!, x.E)
    o.lo = lo; o.hi = hi; o.mid = (lo + hi) / 2; o.gap = x.px / o.mid - 1
    if (o.gap > 2 || o.gap < -0.7) { o.why = 'extreme'; o.tier = undefined; o.lo = o.hi = o.mid = o.gap = undefined; return o }
    o.v = x.px < lo ? 'cheap' : x.px > hi ? 'exp' : 'fair'; return o
  })
}
const L = {
  ar: { note: 'تجريبي. ده تقدير بنموذج حسابي، مش سعر اتأكد من السوق، ومش إشارة ومش نصيحة. بيتحسب بس من أرقام حقيقية منشورة بالجنيه (ربحية السهم والقيمة الدفترية). النطاق بين رقم جراهام ومتوسط مضاعف ربحية القطاع.', load: 'بحمّل بيانات الأرباح...', err: 'تعذر تحميل بيانات الأرباح الآن.', cheap: 'السعر أقل من النطاق', fair: 'داخل النطاق', exp: 'السعر أعلى من النطاق', none: 'لا يوجد تقدير', A: 'ثقة عالية', B: 'ثقة متوسطة', C: 'ثقة منخفضة', all: 'الكل', q: 'بحث', fair2: 'السعر العادل (نطاق)', gap: 'الفرق', cov: 'عندها تقدير' },
  en: { note: 'Experimental. A model estimate, not a market-confirmed price, not a signal and not advice. Computed only from published EGP figures (EPS and book value). The range runs between the Graham number and the sector median P/E value.', load: 'Loading fundamentals...', err: 'Could not load fundamentals right now.', cheap: 'Price below range', fair: 'In range', exp: 'Price above range', none: 'No estimate', A: 'High confidence', B: 'Medium confidence', C: 'Low confidence', all: 'All', q: 'Search', fair2: 'Fair price (range)', gap: 'Gap', cov: 'With estimate' }
}
let cache: F[] | null = null
export function Fair({ rows, lang, open }: { rows: Row[]; lang: string; open: (r: Row) => void }) {
  const x = L[lang as 'ar' | 'en'], [d, setD] = useState<F[] | null>(cache), [err, setErr] = useState(false), [f, setF] = useState('all'), [q, setQ] = useState(''), [lim, setLim] = useState(60)
  useEffect(() => { if (!cache) calc(rows).then(r => { cache = r; setD(r) }).catch(() => setErr(true)) }, [])
  if (err) return <div className="card">{x.err}</div>
  if (!d) return <div className="card">{x.load}</div>
  const list = d.filter(o => (f === 'all' || (f === 'none' ? o.v === 'none' : o.tier === f)) && (!q || o.id.includes(q.toUpperCase()))).sort((a, b) => (a.gap ?? 9) - (b.gap ?? 9))
  const st = (v: string) => (x as any)[v]
  return <><div className="card"><p className="note">{x.note}</p><p className="note">{x.cov}: {d.filter(o => o.v !== 'none').length} / {d.length}</p></div>
    <div className="chips">{['all', 'A', 'B', 'C', 'none'].map(k => <button key={k} className={f === k ? 'on' : ''} onClick={() => { setF(k); setLim(60) }}>{k === 'all' ? x.all : st(k)}</button>)}</div>
    <div className="searchrow"><label className="sbox"><input placeholder={x.q} value={q} onChange={e => setQ(e.target.value)} /></label></div>
    <div className="card flush">{list.slice(0, lim).map(o => { const r = rows.find(y => y.t === o.id)!; return <div className="row" key={o.id} onClick={() => open(r)}>
      <div className="n"><b>{o.id}</b><span>{lang === 'ar' ? r.ar : r.en}</span><small>{o.tier ? st(o.tier) : ''}</small></div>
      <div className="p"><b dir="ltr">{o.v !== 'none' && o.mid != null ? fmt(o.lo!) + ' - ' + fmt(o.hi!) : '-'}</b><small className={o.v === 'cheap' ? 'up' : o.v === 'exp' ? 'dn' : 'mut'}>{st(o.v)}{o.v !== 'none' && o.gap != null ? ' ' + fmt(o.gap * 100, 0) + '%' : ''}</small></div></div> })}
      {list.length > lim && <button className="menu" onClick={() => setLim(lim + 60)}><span>{lang === 'ar' ? 'عرض المزيد' : 'Show more'}</span></button>}</div></>
}
