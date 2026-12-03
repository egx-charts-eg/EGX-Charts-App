// Our own chart data (read-only public files of the original charts site): 15-minute bars, picks log, daily scan row.
import type { Bar } from './ind'
const OLD = 'https://egx-charts-eg.github.io/egx-charts/'
export const API = import.meta.env.VITE_API_BASE as string | undefined
const txt = async (f: string) => { const r = await fetch(OLD + f + '?' + Math.floor(Date.now() / 60000)); if (!r.ok) throw 0; return r.text() }
const js = async (f: string) => { const s = await txt(f); return JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1)) }
const cache: Record<string, Promise<unknown>> = {}
const memo = <T,>(k: string, f: () => Promise<T>): Promise<T> => (cache[k] ||= f().catch(e => { delete cache[k]; throw e })) as Promise<T>

// 15-minute bars [ts, o, h, l, c, v], timestamps shifted to Cairo clock for display.
export function loadIntra(id: string): Promise<Bar[] | null> {
  return memo('i:' + id, async () => {
    try {
      const off = (() => { try { const p = new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Cairo', timeZoneName: 'longOffset' }).formatToParts(new Date()).find(x => x.type === 'timeZoneName')?.value || 'GMT+02:00'; const m = /([+-])(\d\d):(\d\d)/.exec(p); return m ? (m[1] === '-' ? -1 : 1) * (+m[2] * 3600 + +m[3] * 60) : 7200 } catch { return 7200 } })()
      const own = await fetch(`data/i/${id}.json`).then(r => r.ok ? r.json() : null).catch(() => null) as number[][] | null
      if (own && own.length > 20) return own.map(r => [r[0] + off, r[1], r[2], r[3], r[4], r[5]])
      const s = await txt(`data/i/${id}.js`); const a = s.indexOf('{"m"'); if (a < 0) return null
      const j = JSON.parse(s.slice(a, s.lastIndexOf('}') + 1)) as { m: number[][] }
      return j.m.length ? j.m.map(r => [r[0] + off, r[1], r[2], r[3], r[4], r[5]]) : null
    } catch { return null }
  })
}
export type SR = { id: string; last: number; sig: string; why?: string; zlo?: number; zhi?: number; stop?: number; tgt?: number; rr?: number; days?: number; rsi: number; s50: number | null; s200: number | null; tr?: number; vs?: number; date: string }
export type P = { id: string; date: string; tier: number; zlo: number; zhi: number; stop: number; tgt: number; st: string; ent?: number; ed?: string }
// Own file first (served from this site), original site's public file only when ours is missing or too small.
const ownJson = async (f: string) => { const r = await fetch(`data/${f}?${Math.floor(Date.now() / 300000)}`); if (!r.ok) throw 0; return r.json() }
let scanAt = 0, scanP: Promise<unknown[]> | null = null
export function loadScan(): Promise<unknown[]> {
  if (scanP && Date.now() - scanAt < 300000) return scanP
  scanAt = Date.now()
  scanP = ownJson('screen.json').then(j => { if (!j || !Array.isArray(j.rows) || j.rows.length < 100) throw 0; return j.rows as unknown[] }).catch(() => js('data/scan.js').then(j => (j.rows || []) as unknown[])).catch(e => { scanP = null; throw e })
  return scanP
}
let _stale = false, _last = ''
export const picksMeta = () => ({ stale: _stale, last: _last })
export const loadPickList = (): Promise<P[]> => memo('picks', () => ownJson('picks.json').then(j => { if (!j || !Array.isArray(j.picks) || !j.picks.length) throw 0; _stale = j.stale === true; _last = String(j.lastPickDate || ''); return j.picks as P[] }).catch(() => js('data/picks.js').then(j => (j.picks || []) as P[])))
export const loadScanRow = (id: string) => loadScan().then(rs => ((rs as SR[]).find(r => r.id === id) || null)).catch(() => null)
export const loadPicks = (id: string) => loadPickList().then(ps => ps.filter(p => p.id === id)).catch(() => [] as P[])

export async function analyze(sym: string, lang: string): Promise<{ ok: boolean; text: string; status?: number }> {
  if (!API) return { ok: false, text: '' }
  try {
    const q = lang === 'ar' ? `حلل شارت سهم ${sym} وانسب دخول ووقف وهدف` : `Analyze the ${sym} chart: best entry, stop and targets`
    const r = await fetch(API + '/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: [{ role: 'user', content: q }], symbol: sym }) })
    const j = await r.json().catch(() => ({}))
    return r.ok && j.reply ? { ok: true, text: j.reply } : { ok: false, text: '', status: r.status }
  } catch { return { ok: false, text: '' } }
}
