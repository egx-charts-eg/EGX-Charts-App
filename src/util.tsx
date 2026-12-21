export type Profile = { description?: string; listing?: string; shares?: number | string; address?: string; source?: string; asOf?: string; sector?: string; sectorAr?: string; isin?: string }
export type Row = { t: string; en: string; ar: string; sec: string; secAr: string; p: number; ch: number; v: number; val: number; mc: number; h: number; l: number; o: number; src?: string; age?: number; mv?: number; ca?: number; nt?: number; hp?: number; noData?: boolean; lastClose?: number; lastDate?: string; profile?: Profile; chartWarn?: string; chartWarnDate?: string; perf?: { pw?: number | null; pm?: number | null; py?: number | null }; board?: string | null; official?: boolean; officialSrc?: string; asOf?: number; boardAt?: string; pcOfficial?: number; closeOfficial?: number; feedP?: number; untracked?: boolean; cls?: string; nd?: number; snapV?: number; ocSrc?: string | null }
export type Pick = { t: string; score: number; tags: string[]; last: number; date: number; entryLo: number; entryHi: number; stop: number; t1: number; t2: number; riskPct: number; rsi: number; s50: number; s200: number }
export type Trade = { t: string; qty: number; buy: number; at: number }
export type Alert = { t: string; dir: 'above' | 'below'; px: number; fired?: number }
// Stock search key: lowercase, Arabic orthography unified (hamza forms, alef maqsura, teh marbuta, diacritics, tatweel), punctuation dropped.
// Typing a name by its Arabic spelling, its English name or its code must all find the same stock, however the letters are written.
export const nk = (s: string) => (s || '').toLowerCase()
  .replace(/[\u064B-\u0652\u0670\u0640\u200B-\u200F\uFEFF]/g, '')
  .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627').replace(/\u0649/g, '\u064A').replace(/\u0629/g, '\u0647')
  .replace(/\u0624/g, '\u0648').replace(/\u0626/g, '\u064A')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
export const smatch = (hay: string, q: string) => { const k = nk(q); if (!k) return true; const h = nk(hay); return k.split(' ').every(w => h.includes(w)) }
export const fmt = (n: number, d = 2) => n?.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d })
export const fmtP = (n: number) => n > 0 && n < 1 ? fmt(n, 3) : fmt(n)
export const big = (n: number) => n >= 1e9 ? fmt(n / 1e9) + 'B' : n >= 1e6 ? fmt(n / 1e6) + 'M' : n >= 1e3 ? fmt(n / 1e3, 1) + 'K' : fmt(n, 0)
export const nm = (r: Row, lang: string) => lang === 'ar' ? r.ar : r.en
// A percent is only shown when it means something. A stock that did not trade today, or whose previous close is not
// resolved, shows a dash rather than 0.00%, which would read as a real unchanged close.
export const Pill = ({ n }: { n: number | null | undefined }) => n == null
  ? <span className="pill fl" dir="ltr">—</span>
  : <span className={'pill ' + (n > 0 ? 'up' : n < 0 ? 'dn' : 'fl')} dir="ltr">{n > 0 ? '+' : ''}{fmt(n)}%</span>
