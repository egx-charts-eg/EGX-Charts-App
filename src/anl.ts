// Our own computed chart analysis: verdict, levels, zones and trend lines. No model involved.
import { atr, last, read, type Bar } from './ind'
import type { P, SR } from './own'

export type Draw = { zones: { lo: number; hi: number; c: string; t: string }[]; levels: { p: number; c: string; t: string }[]; lines: { a: [number, number]; b: [number, number]; c: string; t: string }[] }
export type An = {
  ok: boolean; sig: string; why: string; reasons: string[]; entry?: [number, number]; stop?: number; t1?: number; t2?: number; rr?: number; days?: number
  trend: string; rsi: number; draw: Draw; asOf?: string; open?: P
}
const VW: Record<string, [string, string]> = { unv: ['بيانات غير مؤكدة، مفيش تحليل', 'Data not verified, no verdict'], liq: ['سيولة ضعيفة، مفيش تحليل', 'Too illiquid for a verdict'], down: ['اتجاه هابط، الأفضل تبعد', 'Downtrend, better to stay out'], brk: ['كسر الدعم الأخير', 'Broke its recent support'], nosup: ['مفيش دعم واضح قريب', 'No clear support nearby'], conf: ['على الدعم لكن لسه مفيش إغلاق أخضر', 'At support, wait for a green close'], rr: ['قريب من الدعم لكن العائد مش كفاية', 'Near support but reward is too small'], pull: ['السعر فوق منطقة الدخول، استنى تراجع', 'Price is above the entry zone, wait for a pullback'], sup: ['السعر عند دعم قوي وبدأ يثبت', 'Price sits on support and is stabilising'] }

export function analyzeStock(bars: Bar[] | null | undefined, row: SR | null, picks: P[], price: number, lang: string): An {
  const ar = lang === 'ar', L = (a: string, e: string) => ar ? a : e
  const draw: Draw = { zones: [], levels: [], lines: [] }
  const rd = bars && bars.length > 60 ? read(bars) : null
  const reasons: string[] = []
  if (bars && bars.length > 60) {
    const n = bars.length, from = Math.max(0, n - 150), A = last(atr(bars)) || 0
    const hs: number[] = [], ls: number[] = []
    for (let i = Math.max(4, from); i < n - 4; i++) {
      const w = bars.slice(i - 4, i + 5)
      if (bars[i][2] === Math.max(...w.map(b => b[2]))) hs.push(i)
      if (bars[i][3] === Math.min(...w.map(b => b[3]))) ls.push(i)
    }
    const T = (i: number) => bars[i][0], tail = bars[n - 1]
    const ext = (i: number, j: number, key: 2 | 3): [number, number] => { const m = (bars[j][key] - bars[i][key]) / (j - i); return [T(n - 1), bars[i][key] + m * (n - 1 - i)] }
    if (hs.length >= 2) { const i = hs[hs.length - 2], j = hs[hs.length - 1]; draw.lines.push({ a: [T(i), bars[i][2]], b: ext(i, j, 2), c: '#dc2626', t: L('مقاومة', 'Resistance') }) }
    if (ls.length >= 2) { const i = ls[ls.length - 2], j = ls[ls.length - 1]; draw.lines.push({ a: [T(i), bars[i][3]], b: ext(i, j, 3), c: '#16a34a', t: L('دعم', 'Support') }) }
    const sl = ls.length ? bars[ls[ls.length - 1]][3] : null
    const above = hs.map(i => bars[i][2]).filter(v => v > tail[4]).sort((a, b) => a - b)
    const rs = above.length ? above[0] : hs.length ? bars[hs[hs.length - 1]][2] : null
    if (sl != null && A) draw.zones.push({ lo: sl - 0.3 * A, hi: sl + 0.3 * A, c: '#16a34a', t: L('منطقة دعم', 'Support zone') })
    if (rs != null && A) draw.zones.push({ lo: rs - 0.3 * A, hi: rs + 0.3 * A, c: '#dc2626', t: L('منطقة مقاومة', 'Resistance zone') })
  }
  const trend = rd?.trend || 'side', rsi = rd?.rsi ?? row?.rsi ?? NaN
  const stale = row ? (Date.now() - Date.parse(row.date)) > 6 * 864e5 : true
  let ok = false, why = row?.why || ''
  if (!row) { reasons.push(L('السهم مش في الفحص اليومي، مفيش تحليل مؤكد.', 'The stock is not in the daily screen, so there is no confirmed analysis.')) }
  else if (stale) reasons.push(L('بيانات الفحص قديمة، مش هنأكد حاجة عليها.', 'The screen data is old, so nothing is confirmed from it.'))
  else {
    const hasLv = row.zlo != null && row.zhi != null && row.stop != null && row.tgt != null
    const inZone = hasLv && price <= (row.zhi as number) * 1.01 && price > (row.stop as number)
    if (row.sig === 'E' && hasLv && inZone) ok = true
    else if (row.sig === 'E' && hasLv) { why = 'pull'; reasons.push(VW.pull[ar ? 0 : 1]) }
    else if (VW[row.why || '']) reasons.push(VW[row.why || ''][ar ? 0 : 1])
    if (!ok && row.sig !== 'E' && row.sig !== 'N' && row.zlo != null && row.zhi != null && row.why !== 'nosup' && row.why !== 'down' && row.why !== 'brk')
      reasons.push(L(`ممكن يبقى مهم لو رجع لمنطقة ${f(row.zlo)} - ${f(row.zhi)} وثبت. ده مش دخول دلوقتي.`, `It may become interesting if it returns to ${f(row.zlo)} - ${f(row.zhi)} and holds. That is not an entry now.`))
  }
  if (rd) {
    if (rd.trend === 'down') reasons.push(L('السعر تحت المتوسطين 20 و50 (اتجاه هابط).', 'Price is below SMA 20 and 50 (downtrend).'))
    if (rd.rsi >= 70) reasons.push(L('RSI فوق 70، السهم متشبع شراء.', 'RSI is above 70, the stock is overbought.'))
    if (rd.vol === 'low') reasons.push(L('حجم التداول أقل من المعتاد.', 'Volume is below normal.'))
  }
  const open = picks.find(p => ['new', 'wait', 'open'].includes(p.st))
  const r: An = { ok, sig: row?.sig || 'N', why, reasons, trend, rsi, draw, asOf: row?.date, open }
  if (ok && row) {
    r.entry = [row.zlo as number, row.zhi as number]; r.stop = row.stop; r.t1 = row.tgt; r.rr = row.rr; r.days = row.days
    if (rd && rd.hi52 > (row.tgt as number) * 1.01) r.t2 = rd.hi52
    draw.zones.push({ lo: r.entry[0], hi: r.entry[1], c: '#16a34a', t: L('منطقة الدخول', 'Entry zone') })
    draw.levels.push({ p: r.stop as number, c: '#dc2626', t: L('وقف', 'Stop') }, { p: r.t1 as number, c: '#2563eb', t: L('هدف 1', 'Target 1') })
    if (r.t2) draw.levels.push({ p: r.t2, c: '#7c3aed', t: L('هدف 2', 'Target 2') })
  }
  return r
}
const f = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: n < 10 ? 3 : 2 })

const key = (s: string) => 'an:' + s
export const getMine = (s: string): Draw | null => { try { return JSON.parse(localStorage.getItem(key(s)) || 'null') } catch { return null } }
export const setMine = (s: string, d: Draw | null) => { if (d) localStorage.setItem(key(s), JSON.stringify(d)); else localStorage.removeItem(key(s)); window.dispatchEvent(new Event('an-change')) }

export function analysisMd(a: An, sym: string, name: string, price: number, news: { headline: string; at: string }[], lang: string): string {
  const ar = lang === 'ar', L = (x: string, e: string) => ar ? x : e, o: string[] = []
  o.push(`**${L('تحليل', 'Analysis')} ${sym} · ${name}**`, `${L('السعر الحالي', 'Current price')}: ${f(price)}`, '')
  if (a.ok && a.entry) {
    o.push(`**${L('الحكم: فرصة مؤكدة', 'Verdict: confirmed setup')}**`, `- ${L('الدخول', 'Entry')}: ${f(a.entry[0])} - ${f(a.entry[1])}`, `- ${L('الوقف', 'Stop')}: ${f(a.stop as number)}`, `- ${L('الهدف 1', 'Target 1')}: ${f(a.t1 as number)}`)
    if (a.t2) o.push(`- ${L('الهدف 2', 'Target 2')}: ${f(a.t2)}`)
    if (a.rr != null) o.push(`- ${L('العائد/المخاطرة', 'Reward/risk')}: ${a.rr}`)
    if (a.days != null) o.push(`- ${L('مدة متوقعة', 'Expected time')}: ~${a.days} ${L('يوم', 'days')}`)
    o.push(L('لو السعر كسر الوقف اطلع.', 'If price breaks the stop, exit.'))
  } else {
    o.push(`**${L('الحكم: مفيش فرصة كويسة دلوقتي', 'Verdict: no good setup now')}**`, L('مفيش دخول مؤكد. الأفضل تستنى بدل ما تدخل من غير أساس. السبب:', 'No confirmed entry. Better to wait than enter without a basis. Why:'))
    a.reasons.forEach(r => o.push('- ' + r))
  }
  o.push('', `**${L('الصورة الفنية', 'Technical picture')}**`, `- ${L('الاتجاه', 'Trend')}: ${a.trend === 'up' ? L('صاعد', 'Up') : a.trend === 'down' ? L('هابط', 'Down') : L('عرضي', 'Sideways')}`)
  if (!isNaN(a.rsi)) o.push(`- RSI: ${a.rsi.toFixed(1)}`)
  o.push('', `**${L('أخبار السهم', 'Stock news')}**`)
  if (news.length) news.forEach(n => o.push(`- ${n.at}: ${n.headline}`)); else o.push(L('مفيش أخبار مرتبطة بالسهم ده في آخر الأخبار.', 'No recent news linked to this stock.'))
  o.push('', L('تحليل مبدئي من أسعار الإغلاق عندنا. مش نصيحة ولا ضمان.', 'Provisional analysis from our closing prices. Not advice or a guarantee.'))
  return o.join('\n')
}
