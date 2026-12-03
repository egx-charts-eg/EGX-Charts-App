import { useEffect, useState } from 'react'
import { fmt, fmtP, type Row } from './util'
import { loadPickList, picksMeta } from './own'

// Read-only data from the original charts site (public files, no changes made there).
type P = { id: string; date: string; tier: number; zlo: number; zhi: number; stop: number; tgt: number; close: number; st: string; ent?: number; ed?: string; ex?: number; xd?: string; last?: number; ld?: string; net?: number }
type Live = Record<string, (string | number)[]>

const L = {
  ar: { title: 'اختيارات الإغلاق', newBox: 'اختيارات جديدة', none: 'مفيش اختيارات جديدة النهارده. القاعدة ثابتة ومفيش حشو.', log: 'كل الاختيارات (السجل)', score: 'النتيجة الفعلية', closed: 'مقفولة', wins: 'رابحة', avg: 'متوسط الصافي', open: 'مفتوحة', wait: 'منتظرة', stock: 'السهم', type: 'النوع', close: 'الإغلاق', zone: 'منطقة الدخول', stop: 'وقف', tgt: 'هدف', now: 'الحالة الآن', t1: 'نوع 1: الاتجاه متأكد', t2: 'نوع 2: انتظار + إشارة دخول', disc: 'مش نصيحة ولا ضمان. أقل من حوالي 50 اختيار مقفول مش دليل على ميزة. الأسعار متأخرة حوالي 15 دقيقة.', st: { new: 'جديد', wait: 'منتظر الدخول', open: 'مفتوح', hit: 'حقق الهدف', stopped: 'ضرب الوقف', expired: 'انتهى', notrig: 'ما دخلش', void: 'ملغي' }, lv: { stop: 'وصل الوقف', target: 'وصل الهدف', open: 'مفتوح', zone: 'جوه المنطقة', wait: 'خارج المنطقة' }, err: 'تعذر تحميل الاختيارات.', loading: 'جاري التحميل...', pick: 'اختيار', hint: 'اشتري جوه منطقة الدخول أو أقل منها فقط. لو ما دخلش خلال 3 جلسات بيتلغي، وبعد 20 جلسة بيتقفل.' },
  en: { title: 'Closing picks', newBox: 'New picks', none: 'No new picks today. The rule is fixed, no padding.', log: 'All picks (log)', score: 'Actual results', closed: 'Closed', wins: 'Winners', avg: 'Avg net', open: 'Open', wait: 'Waiting', stock: 'Stock', type: 'Type', close: 'Close', zone: 'Entry zone', stop: 'Stop', tgt: 'Target', now: 'Status now', t1: 'Type 1: trend confirmed', t2: 'Type 2: waiting + entry signal', disc: 'Not advice, no guarantee. Fewer than ~50 closed picks proves no edge. Prices delayed ~15 min.', st: { new: 'New', wait: 'Waiting to enter', open: 'Open', hit: 'Hit target', stopped: 'Stopped out', expired: 'Expired', notrig: 'Never entered', void: 'Void' }, lv: { stop: 'At stop', target: 'At target', open: 'Open', zone: 'In zone', wait: 'Outside zone' }, err: 'Could not load picks.', loading: 'Loading...', pick: 'pick', hint: 'Buy inside the entry zone or below it only. Not entered within 3 sessions: cancelled. After 20 sessions: closed.' }
}
// Live status from today's delayed bar [date, open, high, low, last, volume, time]. Stop is checked before target.
function live(p: P, b?: (string | number)[]): string | null {
  if (!b || ['hit', 'stopped', 'expired', 'notrig', 'void'].includes(p.st)) return null
  const done = p.st === 'open' ? (p.ld || p.ed || p.date) : p.date
  if (!(String(b[0]) > done)) return null
  const o = +b[1], h = +b[2], l = +b[3]
  if (p.st === 'open') return o <= p.stop || l <= p.stop ? 'stop' : h >= p.tgt ? 'target' : 'open'
  if (o > p.zhi && l > p.zhi) return 'wait'
  const e = o <= p.zhi ? o : p.zhi
  return e <= p.stop || l <= p.stop ? 'stop' : h >= p.tgt ? 'target' : 'zone'
}
export function PicksLog({ rows, lang, open }: { rows: Row[]; lang: string; open: (r: Row) => void }) {
  const x = L[lang as 'ar' | 'en']
  const [ps, setPs] = useState<P[] | null>(null), [lv, setLv] = useState<Live>({}), [err, setErr] = useState(false)
  useEffect(() => { loadPickList().then(x => setPs(x as unknown as P[])).catch(() => setErr(true)); setLv({}) }, [])
  if (err) return <div className="card">{x.err}</div>
  if (!ps) return <div className="card">{x.loading}</div>
  const latest = ps.reduce((m, p) => p.date > m ? p.date : m, '')
  const fresh = ps.filter(p => p.date === latest)
  const done = ps.filter(p => ['hit', 'stopped', 'expired'].includes(p.st))
  const wins = done.filter(p => (p.net ?? 0) > 0).length
  const avg = done.length ? done.reduce((s, p) => s + (p.net ?? 0), 0) / done.length : 0
  const nOpen = ps.filter(p => p.st === 'open').length, nWait = ps.filter(p => p.st === 'new' || p.st === 'wait').length
  const find = (id: string) => rows.find(r => r.t === id)
  const nameOf = (id: string) => { const r = find(id); return r ? (lang === 'ar' ? r.ar : r.en) : '' }
  const Item = (p: P) => { const r = find(p.id), bar = lv[p.id], s = live(p, bar), pct = p.net != null ? p.net * 100 : null
    return <div className="row" key={p.id + p.date} onClick={() => r && open(r)}>
      <div className="n"><b>{p.id} <span className="pill fl">{p.tier === 1 ? '1' : '2'}</span></b><span>{nameOf(p.id)}</span><small>{x.zone} <bdi dir="ltr">{fmt(p.zlo)} - {fmt(p.zhi)}</bdi> · {x.stop} <bdi dir="ltr">{fmt(p.stop)}</bdi> · {x.tgt} <bdi dir="ltr">{fmt(p.tgt)}</bdi></small></div>
      <div className="p"><b>{r ? fmtP(r.p) : fmtP(p.last ?? p.close)}</b>
        <span className={'pill ' + (s === 'target' || p.st === 'hit' ? 'up' : s === 'stop' || p.st === 'stopped' ? 'dn' : 'fl')}>{s ? x.lv[s as keyof typeof x.lv] : x.st[p.st as keyof typeof x.st] || p.st}</span>
        {pct != null && <small className={pct >= 0 ? 'up' : 'dn'} dir="ltr">{pct >= 0 ? '+' : ''}{fmt(pct)}%</small>}</div></div> }
  const pm = picksMeta()
  return <>
    {pm.stale && <p className="note px">{lang === 'ar' ? 'سجل الاختيارات متوقف' + (pm.last ? ' (آخر اختيار ' + pm.last + ')' : '') + '، مش بيتحدث حاليا.' : 'The picks log is frozen' + (pm.last ? ' (last pick ' + pm.last + ')' : '') + ' and is not being updated.'}</p>}
    <div className="sec"><h2>{x.newBox} · {latest.slice(8, 10)}/{latest.slice(5, 7)} ({fresh.length})</h2></div>
    <div className="card flush">{fresh.length ? fresh.map(Item) : <p className="empty">{x.none}</p>}</div>
    <p className="note px">{x.t1} · {x.t2}. {x.hint}</p>
    <div className="sec"><h2>{x.score}</h2></div>
    <div className="idxg">
      <div className="idxc"><div className="top"><b>{x.closed}</b></div><div className="val">{done.length}</div></div>
      <div className="idxc"><div className="top"><b>{x.wins}</b></div><div className="val">{done.length ? wins + '/' + done.length : '-'}</div></div>
      <div className="idxc"><div className="top"><b>{x.avg}</b></div><div className="val" dir="ltr">{done.length ? (avg * 100 >= 0 ? '+' : '') + fmt(avg * 100) + '%' : '-'}</div></div>
      <div className="idxc"><div className="top"><b>{x.open} / {x.wait}</b></div><div className="val">{nOpen} / {nWait}</div></div></div>
    <p className="note px">{x.disc}</p>
    <div className="sec"><h2>{x.log} ({ps.length})</h2></div>
    <div className="card flush">{[...ps].sort((a, b) => b.date.localeCompare(a.date)).map(Item)}</div>
  </>
}
