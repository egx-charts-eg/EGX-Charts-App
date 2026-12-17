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
type Data = { updated: string; delayed?: boolean; rows: Row[]; indices: Idx[]; boards?: Boards | null; held?: string[]; liveSession?: boolean }

const T: Record<string, Record<string, string>> = {
  ar: { home: 'Ø§ÙØ±Ø¦ÙØ³ÙØ©', market: 'Ø§ÙØ³ÙÙ', opp: 'Ø§ÙÙØ±Øµ', more: 'Ø§ÙÙØ²ÙØ¯', fav: 'Ø§ÙÙÙØ¶ÙØ©', indices: 'Ø§ÙÙØ¤Ø´Ø±Ø§Øª', breadth: 'Ø§ØªØ³Ø§Ø¹ Ø§ÙØ³ÙÙ', up: 'ØµØ§Ø¹Ø¯', flat: 'Ø«Ø§Ø¨Øª', down: 'ÙØ§Ø¨Ø·', turnover: 'ÙÙÙØ© Ø§ÙØªØ¯Ø§ÙÙ', gainers: 'Ø§ÙØ£ÙØ«Ø± Ø§Ø±ØªÙØ§Ø¹Ø§', losers: 'Ø§ÙØ£ÙØ«Ø± Ø§ÙØ®ÙØ§Ø¶Ø§', mainMkt: 'Ø§ÙØ³ÙÙ Ø§ÙØ±Ø¦ÙØ³Ù', smeBoard: 'Ø³ÙÙ Ø§ÙØ´Ø±ÙØ§Øª Ø§ÙØµØºÙØ±Ø© ÙØ§ÙÙØªÙØ³Ø·Ø©', liquid: 'Ø§ÙØ£ÙØ«Ø± Ø³ÙÙÙØ©', az: 'Ø£-Ù', search: 'Ø§Ø¨Ø­Ø« Ø¨Ø§ÙØ§Ø³Ù Ø£Ù Ø§ÙØ±ÙØ²', all: 'Ø§ÙÙÙ', sectors: 'Ø§ÙÙØ·Ø§Ø¹Ø§Øª', price: 'Ø§ÙØ³Ø¹Ø±', vol: 'Ø§ÙØ­Ø¬Ù', value: 'Ø§ÙÙÙÙØ©', mcap: 'Ø§ÙÙÙÙØ© Ø§ÙØ³ÙÙÙØ©', hi: 'Ø£Ø¹ÙÙ', lo: 'Ø£Ø¯ÙÙ', open: 'Ø§ÙØ§ÙØªØªØ§Ø­', theme: 'Ø§ÙÙØ¸ÙØ±', lang: 'Ø§ÙÙØºØ©', auto: 'ØªÙÙØ§Ø¦Ù', dark: 'Ø¯Ø§ÙÙ', light: 'ÙØ§ØªØ­', delayed: 'Ø§ÙØ£Ø³Ø¹Ø§Ø± ÙØªØ£Ø®Ø±Ø© Ø­ÙØ§ÙÙ 15 Ø¯ÙÙÙØ©. ÙÙØ³Øª ÙØµÙØ­Ø© Ø§Ø³ØªØ«ÙØ§Ø±ÙØ©. ØªØ£ÙØ¯ ÙÙ Ø§ÙØ³Ø¹Ø± ÙÙ ØªØ·Ø¨ÙÙ Ø´Ø±ÙØ© Ø§ÙÙØ³Ø§Ø·Ø© ÙØ¨Ù Ø§ÙØªØ¯Ø§ÙÙ.', delayedN: 'Ø§ÙØ£Ø³Ø¹Ø§Ø± ÙØªØ£Ø®Ø±Ø© Ø­ÙØ§ÙÙ {n} Ø¯ÙÙÙØ©. ÙÙØ³Øª ÙØµÙØ­Ø© Ø§Ø³ØªØ«ÙØ§Ø±ÙØ©. ØªØ£ÙØ¯ ÙÙ Ø§ÙØ³Ø¹Ø± ÙÙ ØªØ·Ø¨ÙÙ Ø´Ø±ÙØ© Ø§ÙÙØ³Ø§Ø·Ø© ÙØ¨Ù Ø§ÙØªØ¯Ø§ÙÙ.', staleData: 'Ø§ÙØµÙØ­Ø© ØºÙØ± ÙØ­Ø¯ÙØ«Ø©: Ø§ÙØ¨ÙØ§ÙØ§Øª Ø¹ÙØ±ÙØ§ {n} Ø¯ÙÙÙØ©.', updated: 'Ø¢Ø®Ø± ØªØ­Ø¯ÙØ«', soon: 'ÙØ±ÙØ¨Ø§', nofav: 'ÙØ§ ÙÙØ´ Ø£Ø³ÙÙ ÙÙ Ø§ÙÙÙØ¶ÙØ©. Ø§Ø¶ØºØ· Ø§ÙÙØ¬ÙØ© Ø¬ÙØ¨ Ø£Ù Ø³ÙÙ.', egp: 'Ø¬.Ù', close: 'Ø¥ØºÙØ§Ù', tools: 'Ø§ÙØ£Ø¯ÙØ§Øª', oppSoon: 'Ø³ÙØ§ÙØ± Ø§ÙÙØ±Øµ ÙÙØ¯ Ø§ÙØ¨ÙØ§Ø¡. ÙÙØ¸ÙØ± ÙÙØ§ ÙØ¹ Ø³Ø¹Ø± Ø§ÙØ¯Ø®ÙÙ ÙÙÙÙ Ø§ÙØ®Ø³Ø§Ø±Ø© ÙØ§ÙÙØ¯ÙØ ÙÙØ¹ÙÙÙ Ø¥ÙÙ Ø¥Ø´Ø§Ø±Ø© Ø³Ø¹Ø±ÙØ© ÙØ´ Ø¶ÙØ§Ù.', chart: 'Ø§ÙØ´Ø§Ø±Øª', chartNo: 'ÙÙÙØ´ Ø¨ÙØ§ÙØ§Øª ØªØ§Ø±ÙØ®ÙØ© ÙÙØ°Ø§ Ø§ÙØ³ÙÙ', daily: 'Ø´Ø§Ø±Øª ÙÙÙÙ', lastBar: 'Ø¢Ø®Ø± Ø´ÙØ¹Ø©',  scoreNote: 'ÙÙØªØ± Ø³Ø¹Ø±Ù ÙØ§Ø¦Ù Ø¹ÙÙ ÙÙØ§Ø¹Ø¯ Ø¹ÙÙ Ø§ÙØ´ÙÙØ¹ Ø§ÙÙÙÙÙØ© Ø§ÙÙØ¤ÙØ¯Ø©. Ø§ÙØ¯Ø±Ø¬Ø© ÙÙ 100 ÙØ¬Ø±Ø¯ ØªØ¬ÙÙØ¹ ÙØ´Ø±ÙØ· ÙÙÙØ©Ø ÙØ´ ØªÙÙØ¹ ÙÙØ´ Ø¶ÙØ§Ù. Ø§Ø®ØªØ¨Ø§Ø±Ø§Øª Ø³Ø§Ø¨ÙØ© ÙØ§ Ø£Ø«Ø¨ØªØªØ´ ÙÙØ²Ø© ØªÙØ¨Ø¤ÙØ©.', asOf: 'Ø¨ÙØ§ÙØ§Øª Ø­ØªÙ', entry: 'Ø¯Ø®ÙÙ', stop: 'ÙÙÙ Ø§ÙØ®Ø³Ø§Ø±Ø©', tgt: 'ÙØ¯Ù', risk: 'Ø§ÙÙØ®Ø§Ø·Ø±Ø©', excl: 'ÙØ³ØªØ¨Ø¹Ø¯', exclN: 'Ø£Ø³ÙÙ ÙØ³ØªØ¨Ø¹Ø¯Ø©', trades: 'Ø§ÙØµÙÙØ§Øª Ø§ÙÙÙØªÙØ­Ø©', addTrade: 'Ø¥Ø¶Ø§ÙØ© ØµÙÙØ©', qty: 'Ø§ÙÙÙÙØ©', buy: 'Ø³Ø¹Ø± Ø§ÙØ´Ø±Ø§Ø¡', pl: 'Ø§ÙØ±Ø¨Ø­/Ø§ÙØ®Ø³Ø§Ø±Ø©', del: 'Ø­Ø°Ù', noTrades: 'ÙØ§ ÙÙØ´ ØµÙÙØ§Øª. Ø£Ø¶Ù ØµÙÙØ© ÙÙ ØªÙØ§ØµÙÙ Ø§ÙØ³ÙÙ.', analysis: 'ØªØ­ÙÙÙ ÙÙÙ', aboveSma50: 'ÙÙÙ ÙØªÙØ³Ø· 50', sma50AboveSma200: 'ÙØªÙØ³Ø· 50 ÙÙÙ 200', rsiHealthy: 'RSI ØµØ­Ù', near20dHigh: 'ÙØ±Ø¨ Ø£Ø¹ÙÙ 20 ÙÙÙ', volumeUp: 'Ø­Ø¬Ù Ø£Ø¹ÙÙ ÙÙ Ø§ÙÙØ¹ØªØ§Ø¯', near52wHigh: 'ÙØ±Ø¨ Ø£Ø¹ÙÙ Ø³ÙØ©', illiquid: 'Ø³ÙÙÙØ© Ø¶Ø¹ÙÙØ©', lowScore: 'Ø¯Ø±Ø¬Ø© Ø£ÙÙ ÙÙ 60', wideStop: 'ÙÙÙ Ø§ÙØ®Ø³Ø§Ø±Ø© Ø¨Ø¹ÙØ¯', stale: 'Ø¨ÙØ§ÙØ§Øª ÙØ¯ÙÙØ©', short: 'ØªØ§Ø±ÙØ® ÙØµÙØ±', mismatch: 'Ø³Ø¹Ø± ÙØ§ ÙØ·Ø§Ø¨Ù', noScan: 'Ø§ÙØ³ÙÙ ØºÙØ± ÙØ¯Ø±Ø¬ ÙÙ Ø§ÙÙØ±Øµ Ø§ÙØ­Ø§ÙÙØ©', basis: 'Ø§ÙÙØ³ØªÙÙØ§Øª ÙØ­Ø³ÙØ¨Ø© ÙÙ Ø¥ØºÙØ§Ù', nowP: 'Ø§ÙØ³Ø¹Ø± Ø§ÙØ¢Ù', extended: 'ÙØ±ØªÙØ¹ Ø¨Ø§ÙÙØ¹Ù (Ø¨Ø¹ÙØ¯ Ø¹Ù ÙÙØ·Ø© Ø§ÙØ¯Ø®ÙÙ)', rulesNote: 'ÙØ°Ù Ø§ÙÙØ³ØªÙÙØ§Øª ØªÙØ­Ø³Ø¨ ÙÙ ÙÙÙ ÙÙ Ø¢Ø®Ø± Ø¥ØºÙØ§Ù ÙØ¤ÙØ¯ Ø¨ÙØ§Ø¹Ø¯Ø© Ø¨Ø³ÙØ·Ø© (ATR)Ø ÙÙÙ ÙØ®ØªÙÙØ© Ø¹Ù Ø³Ø¬Ù Ø§ÙØªÙØµÙØ§Øª ÙÙ ÙÙÙØ¹ Ø§ÙØ´Ø§Ø±ØªØ³. ÙØ¯ ÙØ®ØªÙÙ Ø§ÙØ³ÙÙ Ø¨ÙÙ Ø§ÙØ§Ø«ÙÙÙ.', addBtn: 'Ø£Ø¶Ù ØµÙÙØ©' , alerts: 'Ø§ÙØªÙØ¨ÙÙØ§Øª', alertAbove: 'ÙÙØ¨ÙÙÙ ÙÙØ§ Ø§ÙØ³Ø¹Ø± ÙØ¹Ø¯ÙÙ', alertBelow: 'ÙÙØ¨ÙÙÙ ÙÙØ§ Ø§ÙØ³Ø¹Ø± ÙÙØ²Ù Ø¹Ù', addAlert: 'Ø£Ø¶Ù ØªÙØ¨ÙÙ', fired: 'Ø§ØªÙØ¹ÙÙ', noAlerts: 'ÙØ§ ÙÙØ´ ØªÙØ¨ÙÙØ§Øª.', alertNote: 'Ø§ÙØªÙØ¨ÙÙØ§Øª Ø¨ØªØ´ØªØºÙ ÙØ§ÙØªØ·Ø¨ÙÙ ÙÙØªÙØ­. Ø§ÙØ¥Ø´Ø¹Ø§Ø± ÙÙÙ ÙÙÙÙÙ ÙØ­ØªØ§Ø¬ Ø³ÙØ±ÙØ± (ÙØ±Ø­ÙØ© Ø§ÙØ­Ø³Ø§Ø¨Ø§Øª).', zoneBelow: 'Ø§ÙØ³Ø¹Ø± ØªØ­Øª ÙÙØ·ÙØ© Ø§ÙØ¯Ø®ÙÙ', zoneIn: 'Ø§ÙØ³Ø¹Ø± Ø¬ÙÙ ÙÙØ·ÙØ© Ø§ÙØ¯Ø®ÙÙ', zoneAbove: 'Ø§ÙØ³Ø¹Ø± ÙÙÙ ÙÙØ·ÙØ© Ø§ÙØ¯Ø®ÙÙ', livePrice: 'Ø§ÙØ³Ø¹Ø± Ø§ÙØ­Ø§ÙÙ', history: 'Ø³Ø¬Ù Ø§ÙØªØ­ÙÙÙØ§Øª', noHist: 'ÙØ§ ÙÙØ´ ØªØ­ÙÙÙØ§Øª ÙØ³Ù. Ø§ÙØªØ­ Ø£Ù Ø³ÙÙ ÙÙÙØªØ³Ø¬Ù ÙÙØ§.', clearHist: 'ÙØ³Ø­ Ø§ÙØ³Ø¬Ù', ai: 'ØªØ­ÙÙÙ Ø¨Ø§ÙØ°ÙØ§Ø¡ Ø§ÙØ§ØµØ·ÙØ§Ø¹Ù', aiOff: 'ØºÙØ± ÙÙØ¹ÙÙ ÙØ³Ù: ÙØ­ØªØ§Ø¬ ÙÙØªØ§Ø­ Gemini Ø¹ÙÙ Ø§ÙØ³ÙØ±ÙØ±. Ø§ÙØªØ­ÙÙÙ Ø¨Ø§ÙØ°ÙØ§Ø¡ Ø§ÙØ§ØµØ·ÙØ§Ø¹Ù Ø±Ø£Ù Ø¢ÙÙ ÙØ´ ÙØµÙØ­Ø© Ø§Ø³ØªØ«ÙØ§Ø±ÙØ©.', aiBtn: 'Ø­ÙÙÙ Ø§ÙØ³ÙÙ', tabAll: 'Ø§ÙÙÙ', tabIn: 'Ø¬ÙÙ ÙÙØ·ÙØ© Ø§ÙØ¯Ø®ÙÙ', tabWait: 'Ø¨Ø±Ù Ø§ÙÙÙØ·ÙØ© (Ø§ÙØªØ¸Ø§Ø±)', sectorsTab: 'Ø§ÙÙØ·Ø§Ø¹Ø§Øª', investorsTab: 'Ø§ÙÙØ³ØªØ«ÙØ±ÙÙ', newsTab: 'Ø§ÙØ£Ø®Ø¨Ø§Ø±', setupsTab: 'ÙØ±Øµ Ø§ÙÙÙÙ', tmrwTab: 'Ø£ÙÙØ§Ø± Ø§ÙØºØ¯', scanTab: 'Ø§ÙÙÙØªØ± Ø§ÙØ³Ø¹Ø±Ù', indicesTab: 'Ø§ÙÙØ¤Ø´Ø±Ø§Øª', stocksTab: 'Ø§ÙØ£Ø³ÙÙ', avgCh: 'ÙØªÙØ³Ø· Ø§ÙØªØºÙØ±', cnt: 'Ø¹Ø¯Ø¯ Ø§ÙØ£Ø³ÙÙ', topOpp: 'Ø£ÙØ¶Ù Ø§ÙÙØ±Øµ', seeAll: 'Ø¹Ø±Ø¶ Ø§ÙÙÙ',loading: 'Ø¬Ø§Ø±Ù Ø§ÙØªØ­ÙÙÙ...', err: 'ØªØ¹Ø°Ø± ØªØ­ÙÙÙ Ø§ÙØ¨ÙØ§ÙØ§Øª' },
  en: { home: 'Home', market: 'Market', opp: 'Opportunities', more: 'More', fav: 'Favorites', indices: 'Indices', breadth: 'Market breadth', up: 'Up', flat: 'Flat', down: 'Down', turnover: 'Turnover', gainers: 'Top gainers', losers: 'Top losers', mainMkt: 'Main market', smeBoard: 'SME board (Nilex)', liquid: 'Most liquid', az: 'A-Z', search: 'Search name or ticker', all: 'All', sectors: 'Sectors', price: 'Price', vol: 'Volume', value: 'Value', mcap: 'Market cap', hi: 'High', lo: 'Low', open: 'Open', theme: 'Theme', lang: 'Language', auto: 'Auto', dark: 'Dark', light: 'Light', delayed: 'Prices are delayed about 15 minutes. Not investment advice. Check the price on your broker before trading.', delayedN: 'Prices are delayed about {n} minutes. Not investment advice. Check the price on your broker before trading.', staleData: 'This page is not current: the data is {n} minutes old.', updated: 'Updated', soon: 'Soon', nofav: 'No favorites yet. Tap the star next to a stock.', egp: 'EGP', close: 'Close', tools: 'Tools', oppSoon: 'The opportunity scanner is being built. It will show entry, stop and target, labelled as a price signal, not a guarantee.', chart: 'Chart', chartNo: 'No price history for this stock', daily: 'Daily chart', lastBar: 'Last bar',  scoreNote: 'A rule-based price screen on verified daily bars. The score out of 100 only counts technical conditions. It is not a forecast or a guarantee. Past tests found no proven predictive edge.', asOf: 'Data as of', entry: 'Entry', stop: 'Stop', tgt: 'Target', risk: 'Risk', excl: 'Excluded', exclN: 'excluded stocks', trades: 'Open trades', addTrade: 'Add trade', qty: 'Quantity', buy: 'Buy price', pl: 'P/L', del: 'Delete', noTrades: 'No trades yet. Add one from a stock detail.', analysis: 'Technical analysis', aboveSma50: 'Above SMA 50', sma50AboveSma200: 'SMA 50 above 200', rsiHealthy: 'Healthy RSI', near20dHigh: 'Near 20-day high', volumeUp: 'Volume above normal', near52wHigh: 'Near 52-week high', illiquid: 'Low liquidity', lowScore: 'Score below 60', wideStop: 'Stop too wide', stale: 'Stale data', short: 'Short history', mismatch: 'Price mismatch', noScan: 'Not in the current opportunities', basis: 'Levels computed from the close of', nowP: 'Now', extended: 'Already extended (far from an entry)', rulesNote: 'These levels are recalculated daily from the last verified close with a simple ATR rule. They are not the same rule as the picks log on the charts site, so a stock can differ between the two.', addBtn: 'Add trade' , alerts: 'Alerts', alertAbove: 'Alert when price rises above', alertBelow: 'Alert when price falls below', addAlert: 'Add alert', fired: 'Triggered', noAlerts: 'No alerts.', alertNote: 'Alerts work while the app is open. Notifications when closed need the server (accounts phase).', zoneBelow: 'Price is below the entry zone', zoneIn: 'Price is inside the entry zone', zoneAbove: 'Price is above the entry zone', livePrice: 'Current price', history: 'Analysis history', noHist: 'Nothing yet. Open any stock and it is logged here.', clearHist: 'Clear history', ai: 'AI analysis', aiOff: 'Not enabled yet: needs a Gemini key on the server. AI analysis is an automated opinion, not investment advice.', aiBtn: 'Analyze stock', tabAll: 'All', tabIn: 'In entry zone', tabWait: 'Outside zone (wait)', sectorsTab: 'Sectors', investorsTab: 'Investors', newsTab: 'News', setupsTab: 'Today setups', tmrwTab: 'Tomorrow ideas', scanTab: 'Price screen', indicesTab: 'Indices', stocksTab: 'Stocks', avgCh: 'Avg change', cnt: 'Stocks', topOpp: 'Top opportunities', seeAll: 'See all',loading: 'Loading...', err: 'Could not load data' },
}
const ls = <V,>(k: string, d: V): V => { try { return JSON.parse(localStorage.getItem(k) || '') as V } catch { return d } }

const H = {
  ar: { status: ['Ø§ÙØ³ÙÙ ÙÙØªÙØ­', 'Ø§ÙØ³ÙÙ ÙØºÙÙ', 'Ø¨ÙØ§ÙØ§Øª Ø¢Ø®Ø± Ø¬ÙØ³Ø©'], qa: ['ØªØ­ÙÙÙ Ø³ÙÙ', 'Ø§ÙÙØ±Øµ', 'Ø£ÙÙØ§Ø± Ø§ÙØºØ¯', 'ØµÙÙØ§ØªÙ'], pulse: 'ÙØ¨Ø¶ Ø§ÙØ³ÙÙ', topOpp: 'Ø£Ø¨Ø±Ø² Ø§ÙÙØ±Øµ Ø§ÙÙÙÙ', all: 'Ø§ÙÙÙ', movers: 'Ø­Ø±ÙØ© Ø§ÙØ£Ø³ÙÙ', gain: 'Ø§ÙØ£Ø¹ÙÙ Ø§Ø±ØªÙØ§Ø¹Ø§', lose: 'Ø§ÙØ£ÙØ«Ø± ØªØ±Ø§Ø¬Ø¹Ø§', liq: 'Ø§ÙØ£Ø¹ÙÙ Ø³ÙÙÙØ©', prices: 'Ø§ÙØ£Ø³Ø¹Ø§Ø±', indices: 'Ø§ÙÙØ¤Ø´Ø±Ø§Øª', sectors: 'Ø§ÙÙØ·Ø§Ø¹Ø§Øª', investors: 'Ø§ÙÙØ³ØªØ«ÙØ±ÙÙ', stocks: 'Ø³ÙÙ', trades: 'Ø§ÙØµÙÙØ§Øª Ø§ÙÙÙØªÙØ­Ø©', alerts: 'Ø§ÙØªÙØ¨ÙÙØ§Øª', hist: 'Ø³Ø¬Ù Ø§ÙØªØ­ÙÙÙØ§Øª', settings: 'Ø§ÙØ¥Ø¹Ø¯Ø§Ø¯Ø§Øª', fontSize: 'Ø­Ø¬Ù Ø§ÙØ®Ø·', notif: 'Ø¥Ø´Ø¹Ø§Ø±Ø§Øª Ø§ÙÙØªØµÙØ­', notifOn: 'ÙÙØ¹ÙÙØ©', notifOff: 'ØªÙØ¹ÙÙ', notifNo: 'ØºÙØ± ÙØ¯Ø¹ÙÙØ© ÙÙ Ø§ÙÙØªØµÙØ­ Ø¯Ù', stale: 'Ø§ÙØ£Ø³Ø¹Ø§Ø± ÙÙÙÙ ØªÙÙÙ ÙØ¯ÙÙØ©: Ø¢Ø®Ø± ØªØ­Ø¯ÙØ« ÙÙ', news: 'Ø£Ø®Ø¨Ø§Ø± Ø§ÙØ³ÙÙ', favOnly: 'Ø§ÙÙÙØ¶ÙØ©', sortAll: 'Ø§ÙÙÙ', moreMenu: 'Ø§ÙÙØ²ÙØ¯', back: 'Ø±Ø¬ÙØ¹', open: 'ÙØªØ­', mkt: 'Ø§ÙØ³ÙÙ Ø§ÙÙØµØ±Ù' },
  en: { status: ['Market open', 'Market closed', 'Last session data'], qa: ['Analyze stock', 'Opportunities', 'Tomorrow ideas', 'My trades'], pulse: 'Market pulse', topOpp: "Today's top opportunities", all: 'All', movers: 'Movers', gain: 'Top gainers', lose: 'Top losers', liq: 'Most liquid', prices: 'Prices', indices: 'Indices', sectors: 'Sectors', investors: 'Investors', stocks: 'stocks', trades: 'Open trades', alerts: 'Alerts', hist: 'Analysis history', settings: 'Settings', fontSize: 'Font size', notif: 'Browser notifications', notifOn: 'On', notifOff: 'Enable', notifNo: 'Not supported in this browser', stale: 'Prices may be old: last update', news: 'Market news', favOnly: 'Favorites', sortAll: 'All', moreMenu: 'More', back: 'Back', open: 'Open', mkt: 'Egyptian market' }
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
      if (a.dir === 'above' ? r.p >= a.px : r.p <= a.px) { hit = true; const msg = `${a.t}: ${fmtP(r.p)} (${a.dir === 'above' ? 'â¥' : 'â¤'} ${fmt(a.px)})`; try { if ('Notification' in window && Notification.permission === 'granted') new Notification('EGX Market', { body: msg }) } catch {} ; return { ...a, fired: Date.now() } } return a })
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
    const J = (u: string, bust = '?'): Promise<any> => { let p = cyc.get(u); if (!p) { p = fetch(u + bust + Date.now(), { cache: 'no-store' }).then(r => { if (!r.ok) throw 0; return r.json() }); cyc.set(u, p); p.catch(() => {}) } return p }
    const get = (u: string) => J(u).then((d: Data) => { if (!d || !Array.isArray(d.rows) || d.rows.length < 50) throw 0; return d })
    // The worker is the live overlay: it is only worth a call when there is something live to show. While the session is
    // closed the page keeps its published snapshot and calls the worker at most once every five minutes, which still picks
    // up a new build without a reload. Before this, every out-of-hours poll wrote the worker's market cache for nothing -
    // the free KV tier allows 1,000 writes a day and tonight's 500 came from that - while in session nothing changes.
    // Main, 2026-12-16 23:22.
    let lastWorker = 0
    const load = async () => { cyc = new Map(); const wantWorker = marketOpen() || Date.now() - lastWorker > 3e5; if (wantWorker) lastWorker = Date.now(); void names(); const base = import.meta.env.VITE_API_BASE; if (base && wantWorker) J(base + '/api/market'); J('data/market.json'); J('data/prevclose.json'); J('data/relay/overview.json'); J('data/sectors.json'); J('data/universe-live.json'); if (Date.now() - lastOfficial > officialMs) J(OFFICIAL, '?v=' + Date.now()); let fb = false; let freshSess = false; try { const nm0 = { ...(await names()) }; try { const ov = await J('data/relay/overview.json'); for (const [k, v] of Object.entries(ov.data.names || {}) as [string, { ar?: string; en?: string; secAr?: string }][]) { const o = nm0[k] || {}; nm0[k] = { ...o, ar: /[\u0600-\u06FF]/.test(o.ar || '') ? o.ar : (/[\u0600-\u06FF]/.test(v.ar || '') ? v.ar : o.ar || v.ar), en: o.en && !/[\u0600-\u06FF]/.test(o.en) ? o.en : v.en || o.en, secAr: o.secAr || v.secAr } } } catch { /* optional */ } let d: Data = await get('data/market.json') // the rows and every classification on the page come from the published snapshot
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
        let live = 0
        // While the session is open the worker's print is the live price and it wins on every row. Once the session is
        // closed the settled close in the snapshot is the authority and it stays, and the worker only fills a row the
        // snapshot cannot price at all. The row's asOf is a build stamp shared by all rows, not a print time, so it
        // cannot decide this. Main, 2026-12-15 15:17.
        d = { ...d, rows: d.rows.map(r => { const x = w.get(r.t) || ((r as any).alias ? w.get((r as any).alias) : undefined); if (!x || !(Number(x.p) > 0)) return r; if (!marketOpen() && Number(r.p) > 0) return r; live++; return { ...r, p: Number(x.p), v: Number(x.v ?? r.v), snapV: r.v, ...(openNow && x.asOf ? { asOf: x.asOf } : {}) } }) }
        freshSess = live > 0
      } catch { fb = true }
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
        HELD = new Set(Array.isArray(pc.held) ? pc.held : [])
        // Rows the pipeline holds with a price and no percent (no verified previous close, or a zero our own series
        // cannot corroborate). The app recomputes every percent from the previous close, so it has to be told.
        NO_PCT = new Set(Array.isArray(pc.noPercent) ? pc.noPercent : [])
        NULL_PCT = new Set(d.rows.filter(r => (r as any).hp === 0 || r.ch == null).map(r => r.t))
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
          const lc = Number(r.lastClose)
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
        d = { ...d, boards: (pc.boards && pc.boards.session === sess) ? pc.boards : null, rows: d.rows.map(r => { const pf = prevOf(r); const prev = pf.v; const traded = freshSess ? (r.v > 0 && r.nt !== 1 && (!r.lastDate || r.lastDate === sess || r.lastDate === cairoDay(new Date().toISOString()))) : (TR.has(r.t) || (r.v > 0 && r.lastDate === sess)); const ca = CA.has(r.t) ? 1 : (r.ca || 0); const ch = pf.ok && prev > 0 && r.p > 0 ? +(((r.p / prev) - 1) * 100).toFixed(3) : 0; const mv = traded && pf.ok && prev > 0 ? 1 : 0; // A price that equals the row's own settled close while the feed is on a later session is not a print from that
          // session: the feed is still carrying the previous session's closes. Marking the row keeps the page from printing
          // 0.00 percent as if the name had traded today. Main, 2026-12-14 10:06.
          // An equal price alone cannot decide this: a name can trade today at exactly its settled close, and that is an
          // unchanged print, not a missing one. The feed carries the session's own volume, so a positive volume that
          // differs from the published session's volume is evidence of a print today, and the row stays a normal row.
          const printedToday = (Number(r.v) || 0) > 0 && Number(r.v) !== Number(r.snapV);
          const nd = newerFeed && Number(r.lastClose) > 0 && Math.abs(Number(r.p) - Number(r.lastClose)) < 0.0005 && !printedToday ? 1 : 0;
          const hp = !NO_PCT.has(r.t) && !HELD.has(r.t) && pf.ok && prev > 0 ? 1 : 0;
          if (hp === 1) { pricedN++; if (nd === 0 && printedToday) printedN++; }
          return { ...r, ch, nt: traded ? 0 : 1, ca, mv, nd, hp } }) }
        d = { ...d, liveSession: pricedN > 0 && printedN * 2 > pricedN }
        PCT_READY = true
      } catch { /* keep the feed flags */ }
      // The reader commits the exchange's boards to the repo, so the app reads that file itself on a 25 minute cadence
      // and re-ranks in the browser: a same-session read shows up without a new bundle. A file whose session is older
      // than the lists already on screen never replaces them.
      try {
        if (Date.now() - lastOfficial > officialMs) {
          lastOfficial = Date.now()
          const o = await J(OFFICIAL, '?v=' + Date.now())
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
    let last = 0; const run = () => { if (marketOpen() || Date.now() - last > 55000) { last = Date.now(); load() } }
    run(); const i = setInterval(run, 30000); return () => clearInterval(i)
  }, [])
  const openStock = (r: Row) => { setSel(r); setHist(x => [{ t: r.t, p: r.p, at: Date.now() }, ...x.filter(y => !(y.t === r.t && Date.now() - y.at < 3600e3))].slice(0, 100)) }
  // A suspended stock has no market row, so the route has to fall back to the universe registry or the link lands on Home.
  useEffect(() => { if (!data) return; const f = () => { const m = /^#\/?stock\/([A-Za-z0-9.\-]+)/.exec(location.hash); if (!m) return; const t0 = m[1].toUpperCase(); const r = data.rows.find(y => y.t === t0) || (susp[t0] !== undefined ? ({ t: t0, p: 0, ch: 0, nt: 1, susp: 1, note: susp[t0] } as unknown as Row) : null); if (r) { setSel(r); history.replaceState(null, "", location.pathname + location.search) } }; f(); window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f) }, [data, susp])
  const toggle = (id: string) => setFavs(f => f.includes(id) ? f.filter(x => x !== id) : [...f, id])
  const go = (k: string, s = '') => { setTab(k); setSub(s); window.scrollTo(0, 0) }
  const tabs: [string, string, string][] = [['home', 'home', t.home], ['market', 'market', t.market], ['opp', 'opp', t.opp], ['chat', 'chat', lang === 'ar' ? 'Ø§ÙÙØ³Ø§Ø¹Ø¯' : 'Assistant'], ['more', 'more', t.more]]
  const isOpen = marketOpen()
  // The badge must not claim a live session while every price on the page is still the previous session's close. The
  // newest trade date in the list is the evidence: while the market runs and no row carries today, the header says so.
  const todayD = cairoDay(new Date().toISOString())
  const newestD = (data?.rows || []).reduce((a, r) => (typeof r.lastDate === 'string' && r.lastDate > a ? r.lastDate : a), '')
  const listStale = isOpen && !data?.liveSession && !!newestD && newestD !== todayD
  // The age of the data is the age of its newest price, not of the file that carried it: the feed's own updated stamp
  // moves on every fetch while the prices underneath can be older, and the footer printed "1 minute" beside eight
  // minute old prices on 2026-12-14 (main, 15:15). Falls back to the file's updated time when no row carries a stamp.
  const priceMs = data ? (data.rows || []).reduce((m, r) => Math.max(m, Number(r.asOf) || 0), 0) : 0
  const ageMin = data ? (Date.now() - (priceMs || Date.parse(data.updated))) / 60000 : 0
  return <>
    <header><div className="logo"><img src="logo-72.webp" srcSet="logo-72.webp 1x, logo-108.webp 2x, logo-144.webp 3x" width="36" height="36" alt="" /></div>
      <h1>TradinGo EGX Charts</h1>
      <span className={'status ' + (isOpen && !listStale ? 'open' : '')}><i />{listStale ? h.status[2] : h.status[isOpen ? 0 : 1]}</span>
      <button className="btn sm" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{lang === 'ar' ? 'EN' : 'Ø¹Ø±Ø¨Ù'}</button></header>
    <div className="main">
      {!data ? <div className="card">{err ? t.err : t.loading}</div> : <>
        {fallback ? <div className="warn">{lang === 'ar' ? `Ø§ÙØ³ÙØ±ÙØ± ÙØ´ ÙØªØ§Ø­ Ø¯ÙÙÙØªÙ. Ø§ÙØ¨ÙØ§ÙØ§Øª ÙÙ ${Math.round(ageMin)} Ø¯ÙÙÙØ© ÙØ§ØªØª.` : `Server unavailable. Showing data from ${Math.round(ageMin)} min ago.`}</div> : (listStale || (isOpen && ageMin > 15)) && <div className="warn">{listStale ? (lang === 'ar' ? `Ø§ÙØµÙØ­Ø© Ø¨ØªØ¹Ø±Ø¶ Ø¨ÙØ§ÙØ§Øª Ø¬ÙØ³Ø© ${newestD}Ø ÙØ´ Ø¬ÙØ³Ø© Ø§ÙÙÙØ§Ø±Ø¯Ø©. Ø§ÙØ¨ÙØ§Ø¡ ÙØ§ Ø§Ø´ØªØºÙØ´ ÙÙ Ø³Ø§Ø¹ØªÙØ§Ø ÙØ§ÙØ£Ø³Ø¹Ø§Ø± Ø¯Ù ÙØ´ Ø£Ø³Ø¹Ø§Ø± Ø§ÙØ³ÙÙ Ø§ÙØ­Ø§ÙÙ.` : `This page is showing the ${newestD} session, not today. The build has not run since, so these are not the current market prices.`) : (lang === 'ar' ? `${h.stale} Ø§ÙØ¨ÙØ§ÙØ§Øª Ø¹ÙØ±ÙØ§ ${Math.round(ageMin)} Ø¯ÙÙÙØ© ÙØ§ÙØ³ÙÙ ÙÙØªÙØ­.` : `${h.stale} The data is ${Math.round(ageMin)} minutes old with the market open.`)}</div>}
        {tab === 'home' && <Home d={data} t={t} h={h} lang={lang} open={openStock} go={go} />}
        {tab === 'market' && <Market sub={sub} d={data} t={t} h={h} lang={lang} favs={favs} toggle={toggle} open={openStock} />}
        {tab === 'chat' && <Chat d={data} lang={lang} sym={csym} setSym={setCsym} auto={auto} onOpen={(s) => { const r = data.rows.find(y => y.t === s); if (r) openStock(r) }} />}
        {tab === 'opp' && <Opps sub={sub} d={data} t={t} lang={lang} open={openStock} favs={favs} toggle={toggle} />}
        {tab === 'more' && <More d={data} t={t} h={h} lang={lang} sub={sub} setSub={setSub} theme={theme} setTheme={setTheme} setLang={setLang} fs={fs} setFs={setFs} trades={trades} setTrades={setTrades} alerts={alerts} setAlerts={setAlerts} hist={hist} open={openStock} />}
        {/* The delay label is never conditional: the source is delayed and the page says so, whatever flag the feed sends (main, 2026-12-14 12:46). */}
        <p className="foot">{(t.delayedN || t.delayed).replace('{n}', String(Math.max(1, Math.round(ageMin)))) + (isOpen && ageMin > 15 ? ' ' + (t.staleData || '').replace('{n}', String(Math.round(ageMin))) : '') + ' Â· '} {t.updated}: {new Date(data.updated).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { timeZone: 'Africa/Cairo' })}</p>
      </>}
    </div>
    <nav className="tabs">{tabs.map(([k, i, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => go(k)}><NavIco k={i} /><span>{l}</span></button>)}</nav>
    {sel && <Detail updated={data?.updated} askAi={(s, auto) => { setCsym(s); setSel(null); setTab('chat'); if (auto) setAuto({ s, n: Date.now() }) }} r={(() => { const base = data?.rows.find(y => y.t === sel.t) || sel; const b = boardFor(data?.boards, base.t); return b && b.close > 0 ? { ...base, p: b.close, ch: b.chg, boardAt: b.at, official: true } : base })()} t={t} lang={lang} fav={favs.includes(sel.t)} toggleFav={() => toggle(sel.t)} addAlert={(a) => { setAlerts(x => [...x, a]); try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission() } catch {} }} close={() => setSel(null)} addTrade={(tr) => { setTrades(x => [...x, tr]); setSel(null); go('more', 'trades') }} />}
  </>
}

const SEC_EN: Record<string, string> = { 'Ø¨ÙÙÙ': 'Banks', 'Ø®Ø¯ÙØ§Øª ÙØ§ÙÙØ© ØºÙØ± ÙØµØ±ÙÙØ©': 'Non-bank financial services', 'Ø¹ÙØ§Ø±Ø§Øª': 'Real estate', 'Ø£ØºØ°ÙØ© Ù ÙØ´Ø±ÙØ¨Ø§Øª Ù ØªØ¨Øº': 'Food, beverages & tobacco', 'ÙÙØ§ÙÙØ§Øª Ù Ø¥ÙØ´Ø§Ø¡Ø§Øª ÙÙØ¯Ø³ÙØ©': 'Contracting & engineering', 'ÙÙØ§Ø±Ø¯ Ø£Ø³Ø§Ø³ÙØ©': 'Basic resources', 'ÙÙØ§Ø¯ Ø§ÙØ¨ÙØ§Ø¡': 'Building materials', 'Ø±Ø¹Ø§ÙØ© ØµØ­ÙØ© Ù Ø§Ø¯ÙÙØ©': 'Healthcare & pharma', 'Ø§ØªØµØ§ÙØ§Øª Ù Ø§Ø¹ÙØ§Ù Ù ØªÙÙÙÙÙØ¬ÙØ§ Ø§ÙÙØ¹ÙÙÙØ§Øª': 'Telecom, media & IT', 'Ø³ÙØ§Ø­Ø© ÙØªØ±ÙÙÙ': 'Tourism & leisure', 'Ø®Ø¯ÙØ§Øª Ù ÙÙØªØ¬Ø§Øª ØµÙØ§Ø¹ÙØ© ÙØ³ÙØ§Ø±Ø§Øª': 'Industrial goods, services & autos', 'ÙÙØ³ÙØ¬Ø§Øª Ù Ø³ÙØ¹ ÙØ¹ÙØ±Ø©': 'Textiles & durables', 'ØªØ¬Ø§Ø±Ø© Ù ÙÙØ²Ø¹ÙÙ': 'Trade & distributors', 'ØªØ¬Ø§Ø±Ø© ÙØªÙØ²ÙØ¹': 'Trade & distribution', 'Ø·Ø§ÙØ© ÙØ®Ø¯ÙØ§Øª ÙØ³Ø§ÙØ¯Ø©': 'Energy & support services', 'ÙØ±Ù ÙÙÙØ§Ø¯ ØªØ¹Ø¨Ø¦Ø© Ù ØªØºÙÙÙ': 'Paper & packaging', 'Ø®Ø¯ÙØ§Øª ØªØ¹ÙÙÙÙØ©': 'Education services', 'Ø®Ø¯ÙØ§Øª Ø§ÙÙÙÙ ÙØ§ÙØ´Ø­Ù': 'Transport & shipping', 'ÙØ±Ø§ÙÙ': 'Utilities', '': 'Other' }
const SECNAME: Record<string, string> = {}
const SECAR: Record<string, string> = {}
const avgOk = (r: Row) => r.p > 0
const secKey = (r: Row) => /[\u0600-\u06FF]/.test(r.secAr || '') ? r.secAr : ''
const secName = (k: string, lang: string) => lang === 'ar' ? (k || 'Ø£Ø®Ø±Ù') : (SECNAME[k] || SEC_EN[k] || 'Other')
// One sector, one chip: the feed prints two Arabic labels for the same sector, so the chip is keyed on the canonical
// English name and labelled in the current language.
const secKeyEn = (r: Row) => { const a = secKey(r); return SECNAME[a] || SEC_EN[a] || a }
const secLabel = (k: string, lang: string) => lang === 'ar' ? (SECAR[k] || k || 'Ø£Ø®Ø±Ù') : (k || 'Other')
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
const isOtc = (t: string) => CLS.get(t) === 'otc'
// Names held for a source disagreement on their previous close (prevclose.json carries the list): shown in the market
// list with a tag, never ranked, because a percent we cannot stand behind must not decide the top or bottom of a list.
let HELD: Set<string> = new Set()
let NO_PCT: Set<string> = new Set()
// The ticks whose own row in the published file carries no percent: the pipeline holds them (no verified previous close,
// or an unresolved corporate-action factor) and marks the row with hp 0 or a null percent. The file's mark is read before
// the app recomputes anything, because the recomputation would give the row a percent the pipeline deliberately withheld.
// Main, 2026-12-17 09:45.
let NULL_PCT: Set<string> = new Set()
// No percent is drawn until the previous-close file has been read. The bundle ships a baseline market.json, so the first
// paint carries the feed's own change column and a held row would flash a percent and then lose it, which is the failure
// class this page exists to avoid. Main, 2026-12-10 17:43.
let PCT_READY = false
function RowItem({ r, lang, open, fav, toggle, vol }: { r: Row; lang: string; open: (r: Row) => void; fav?: boolean; toggle?: () => void; vol?: boolean }) {
  // A board row whose ticker we do not carry: the exchange's printed name, its price and its percent, no link, no badge.
  if (r.untracked) return <div className="row"><div className="n"><b>{r.en || r.ar}</b>{(r as any).cert && <em className="catag">{(r as any).lab === 'rights' ? (lang === 'ar' ? 'Ø­Ù Ø§ÙØªØªØ§Ø¨' : 'Rights') : (r as any).lab === 'cert' ? (lang === 'ar' ? 'Ø´ÙØ§Ø¯Ø©' : 'Certificate') : (lang === 'ar' ? 'ØºÙØ± ÙØµÙÙÙ' : 'Unclassified')}</em>}</div><div className="p"><b>{fmtP(r.p)}<small> {lang === 'ar' ? 'Ø¬.Ù' : 'EGP'}</small></b><Pill n={PCT_READY ? r.ch : null} /></div></div>
  const isin = isinLike(r.t)
  return <div className="row" role="button" tabIndex={0} onClick={() => open(r)} onKeyDown={e => e.key === 'Enter' && open(r)}>
    {toggle && <button className={'star' + (fav ? ' on' : '')} aria-label="favorite" onClick={e => { e.stopPropagation(); toggle() }}>{fav ? 'â' : 'â'}</button>}
    <div className="n"><b>{isin ? nm(r, lang) : r.t}{r.nt === 1 && <em className="catag">{lang === 'ar' ? 'ÙÙ ÙØªØ¯Ø§ÙÙ Ø§ÙÙÙÙ' : 'No trades today'}</em>}{r.ca === 1 && <em className="catag">{lang === 'ar' ? 'Ø¥Ø¬Ø±Ø§Ø¡ ÙØ¤Ø³Ø³Ù' : 'Corporate action'}</em>}{isOtc(r.t) && <em className="catag">OTC</em>}{(HELD.has(r.t) || NO_PCT.has(r.t)) && <em className="catag">{lang === 'ar' ? 'ÙÙØ¯ Ø§ÙÙØ±Ø§Ø¬Ø¹Ø©' : 'Under review'}</em>}</b>{!isin && <span>{nm(r, lang)}</span>}{toggle && secKey(r) && <small>{secName(secKey(r), lang)}</small>}{vol && (r.v || 0) > 0 && <small className="mut" dir="ltr">{lang === 'ar' ? 'Ø§ÙØ­Ø¬Ù ' : 'Vol '}{r.v.toLocaleString('en-US')}</small>}</div>
    <div className="p">{r.noData ? <b>â<small> {lang === 'ar' ? 'ÙØ§ Ø¨ÙØ§ÙØ§Øª' : 'no data'}</small></b> : <b>{fmtP(r.p)}<small> {lang === 'ar' ? 'Ø¬.Ù' : 'EGP'}</small></b>}{PCT_READY && r.nt !== 1 && !r.noData && r.hp !== 0 && r.nd !== 1 && <Pill n={r.ch} />}{(r as any).cls === 'cert' && !r.noData && <em className="catag">{lang === 'ar' ? 'Ø­Ù Ø§ÙØªØªØ§Ø¨' : 'Rights'}</em>}{r.nd === 1 && !r.noData && <em className="catag">{lang === 'ar' ? 'Ø¢Ø®Ø± Ø¬ÙØ³Ø©' : 'Last session'}</em>}{r.nt === 1 && !r.noData && r.lastDate && <small className="mut">{lang === 'ar' ? 'Ø¢Ø®Ø± ØªØ¯Ø§ÙÙ ' : 'last traded '}{new Date(r.lastDate + 'T00:00:00Z').toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' })}</small>}{r.src === 'live' && <small className="up">â LIVE</small>}</div></div>
}
type RIdx = { symbol: string; nameAr: string; value: number; change: number; changePercent: number; dataStatus?: string; dataTimestamp?: string }
// The relay overview carries each index's own provider status and timestamp. An index the provider stopped updating keeps
// its last value for ever with that value's change beside it: Tamayuz read 44,762.40 +0.51% while the provider's own stamp
// for it was 30 Nov, so the page showed a five-week-old level as today's move. The status travels onto the card, which
// prints a change only when the index actually printed today. Main, 2026-12-16 11:30.
const useIdx = (d: Data): RIdx[] => { const [x, setX] = useState<RIdx[] | null>(null); useEffect(() => { fetch('data/relay/overview.json').then(r => r.ok ? r.json() : null).then(o => setX(o?.data?.indices || null)).catch(() => {}) }, []); const st = new Map((x || []).map(i => [i.symbol, i])); const base = d.indices && d.indices.length ? d.indices.map(i => ({ symbol: i.t, nameAr: i.name, value: i.p, change: 0, changePercent: i.ch })) : (x || []); return base.map(i => { const m = st.get(i.symbol); return m ? { ...i, value: m.value, changePercent: m.changePercent, dataStatus: m.dataStatus, dataTimestamp: m.dataTimestamp } : i }) }
const IDX_EN: Record<string, string> = { EGX30: 'EGX30', EGX70EWI: 'EGX70 EWI', EGX100EWI: 'EGX100 EWI', SHARIAH: 'EGX33 Shariah', EGX30CAPPED: 'EGX30 Capped', 'EGX35-LV': 'EGX35 Low Vol', TAMAYUZ: 'Tamayuz' }
const IDX_AR: Record<string, string> = { EGX30: 'EGX30', EGX70EWI: 'EGX70 EWI', EGX100EWI: 'EGX100 EWI', SHARIAH: 'ÙØ¤Ø´Ø± Ø§ÙØ´Ø±ÙØ¹Ø© EGX33', EGX30CAPPED: 'EGX30 Ø§ÙÙØ­Ø¯Ø¯ Ø§ÙØ£ÙØ²Ø§Ù', 'EGX35-LV': 'EGX35 ÙÙØ®ÙØ¶ Ø§ÙØªÙÙØ¨', TAMAYUZ: 'ØªÙÙØ²' }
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
  return <div className="idxc"><div className="top"><b dir="ltr">{idxName(i)}</b>{fresh ? <Pill n={i.changePercent} /> : <span className="mut" style={{ fontSize: 11 }}>{lang === 'ar' ? 'Ø¨Ø¯ÙÙ ØªØ­Ø¯ÙØ«' : 'not updated'}{dateTxt ? ' Â· ' + dateTxt : ''}</span>}</div><div className="val" dir="ltr">{fmt(i.value)}</div>{idxSub(i, lang) ? <div className="mut" style={{ fontSize: 11, marginTop: 2 }}>{idxSub(i, lang)}</div> : null}</div>
}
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
// A feed row carries the delayed feed's price, and the only honest time to print beside it is the feed's own. A chip
// counting minutes since the snapshot labelled fifteen-minute-old prices as a minute old, so the row carries no
// relative age at all: the section prints the feed's own price time, and it is the same time for every row in the list.
const FeedNote = ({ lang, rows, at, delayed, boardAt, live }: { lang: string; rows: Row[]; at?: string; delayed: string; boardAt?: string; live?: boolean }) => {
  const ms = rows.reduce((m, r) => Math.max(m, Number(r.asOf) || 0), 0)
  const d0 = ms ? new Date(ms) : (at && isFinite(Date.parse(at)) ? new Date(at) : null)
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
  const closeFresh = !!d0 && (Date.now() - d0.getTime()) < 20 * 60 * 1000
  const closedNote = closeFresh
    ? (lang === 'ar' ? 'Ø§ÙØ¬ÙØ³Ø© ÙÙÙÙÙØ© Â· Ø§ÙØ£Ø³Ø¹Ø§Ø± ÙÙ Ø¥ØºÙØ§Ù Ø¢Ø®Ø± Ø¬ÙØ³Ø©. ÙÙØ³Øª ÙØµÙØ­Ø© Ø§Ø³ØªØ«ÙØ§Ø±ÙØ©. ØªØ£ÙØ¯ ÙÙ Ø§ÙØ³Ø¹Ø± ÙÙ ØªØ·Ø¨ÙÙ Ø´Ø±ÙØ© Ø§ÙÙØ³Ø§Ø·Ø© ÙØ¨Ù Ø§ÙØªØ¯Ø§ÙÙ.' : 'Session closed: these are the last session closes. Not investment advice. Check the price on your broker before trading.')
    : (lang === 'ar' ? `Ø§ÙØ¬ÙØ³Ø© ÙÙÙÙÙØ© Â· Ø§ÙØ£Ø³Ø¹Ø§Ø± ÙÙ Ø¢Ø®Ø± ÙØ±Ø§Ø¡Ø© ÙØ¨Ù Ø§ÙØ¥ØºÙØ§Ù (${tm})Ø ÙØ¥ØºÙØ§Ù Ø§ÙØ¬ÙØ³Ø© ÙÙ ÙÙÙØ´Ø± Ø¨Ø¹Ø¯. ÙÙØ³Øª ÙØµÙØ­Ø© Ø§Ø³ØªØ«ÙØ§Ø±ÙØ©.` : `Session closed: these are the last prices read before the close (${tm}); the session close has not been published yet. Not investment advice.`)
  // A session running on a file that still holds the previous session is the one case the delay sentence must never
  // describe, so it is replaced rather than amended: the note names the old read and says the current session is not
  // verified. Outside market hours the closed sentence already tells the truth about older closes.
  const staleNote = lang === 'ar' ? 'Ø¨ÙØ§ÙØ§Øª Ø¢Ø®Ø± Ø¬ÙØ³Ø© ÙØªØ¯Ø§ÙÙØ©Ø ÙØ§ÙØ¬ÙØ³Ø© Ø§ÙØ­Ø§ÙÙØ© ÙÙ ØªØªØ£ÙØ¯ Ø¨Ø¹Ø¯. ÙØ´ Ø£Ø³Ø¹Ø§Ø± ÙØ­Ø¸ÙØ©.' : 'Last session data: the current session is not verified yet. These are not live prices.'
  // One number for the age of the prices, computed from the same read the line names. The fixed fifteen-minute sentence
  // beside a stamp of 10:48 was two answers to one question, and the search view's footer already computed the real age.
  // Main, 2026-12-16 10:50.
  const ageMin = d0 ? Math.max(0, Math.round((Date.now() - d0.getTime()) / 60000)) : null
  const delayText = ageMin == null ? delayed : delayed.replace(/\d+/, String(Math.max(1, ageMin)))
  const tail = staleNow ? staleNote : (openNow ? delayText : closedNote)
  return <p className="note px">{staleNow ? (lang === 'ar' ? 'ÙÙ Ø¢Ø®Ø± ÙØ±Ø§Ø¡Ø© ÙØ¤ÙØ¯Ø©' : 'From the last verified read') : (lang === 'ar' ? 'ÙÙ Ø§ÙÙØµØ¯Ø± Ø§ÙÙØªØ£Ø®Ø±' : 'From the delayed feed')}{showSession ? (dayLabel ? (lang === 'ar' ? ` Â· Ø¨ÙØ§ÙØ§Øª Ø­ØªÙ ${dayLabel}` : ` Â· data as of ${dayLabel}`) : '') : (tm ? (lang === 'ar' ? ` Â· Ø§ÙØ£Ø³Ø¹Ø§Ø± Ø­ØªÙ ${tm}` : ` Â· prices as of ${tm}`) : '')}{!staleNow && openNow && !live && olderN > 0 ? (lang === 'ar' ? ` Â· ${olderN} Ø³ÙÙ Ø¹ÙÙ Ø¬ÙØ³Ø© Ø£ÙØ¯Ù` : ` Â· ${olderN} names on an earlier session`) : ''}{bt ? (lang === 'ar' ? ` Â· ÙÙÙØ§Ø¦Ù Ø§ÙØ¨ÙØ±ØµØ© Ø­ØªÙ ${bt}` : ` Â· exchange board read at ${bt}`) : ''} Â· {tail}</p>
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
const Sec = ({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) => <div className="sec"><h2>{title}</h2>{action && <button onClick={onAction}>{action} â¹</button>}</div>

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
  const known = d.rows.some(r => r.hp !== undefined)
  const uni = known ? d.rows.filter(r => r.hp === 1) : d.rows
  const tr = uni.filter(r => r.nt !== 1 && !r.noData && r.nd !== 1 && (r.v || 0) > 0)
  const ndN = uni.filter(r => r.nd === 1).length
  // When almost every name in the list is still on the previous session's close, there is no split to show: three
  // numbers computed from a handful of rows would read as the session's breadth. The card says there are no prints yet
  // instead. Main, 2026-12-14 10:06.
  const noPrints = ndN > 0 && ndN * 2 > uni.length
  const up = tr.filter(r => r.ch > 0.0001).length, dn = tr.filter(r => r.ch < -0.0001).length, fl = uni.length - up - dn
  const turn = d.rows.reduce((s, r) => s + (r.val || 0), 0)
  // The movers are our own ranking over every row that traded, not the exchange's five-name board lists. A row is
  // ranked when it traded in the session: volume above zero and a real percent. A zero-volume row has no move to rank,
  // and a name whose last trade was days ago is not a mover today. Equal percents are ordered by turnover, so a tie goes
  // to the bigger name. The same rule serves both directions.
  const movers = (dir: 1 | -1) => [...d.rows]
    // A row the pipeline holds prints a price and no percent, so it has no move to rank: hp 0 is the hold mark the build
    // writes on the row. Main, 2026-12-17 09:40.
    .filter(r => !isOtc(r.t) && !HELD.has(r.t) && !NULL_PCT.has(r.t) && r.hp !== 0 && r.nt !== 1 && !r.noData && (r.v || 0) > 0 && typeof r.ch === 'number' && isFinite(r.ch))
    .sort((a, b) => (dir > 0 ? b.ch - a.ch : a.ch - b.ch) || (b.val || 0) - (a.val || 0))
    .slice(0, 8)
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
      if (ourNames.some(n => under.includes(n))) continue
      // The tag follows the printed name, never an assumption: a row the board reader could not tie to a ticker is not
      // necessarily a certificate. Novida for Investment and Technology is a share on the NILEX board whose name our map
      // does not match, and it must not be labeled a rights certificate. Main, 2026-12-10 18:12.
      const lab = /^Subscription Rights/i.test(printed) ? 'rights' : /Certificate/i.test(printed) ? 'cert' : 'unlisted'
      out.push({ t: 'CERT ' + printed, untracked: true, cert: true, lab, printed, en: printed.replace(/^Subscription Rights (Of|of)\s+/i, ''), ar: printed.replace(/^Subscription Rights (Of|of)\s+/i, ''), p: e.close, ch: e.chg, v: 1, val: 0 })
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
  // A board line whose price is a row we hold with no percent cannot print a percent of its own: on 2026-12-17 the
  // exchange board carried the Delta Insurance rights certificate at +37.12 while our own row for it was held for an
  // unresolved factor, showed 6.39 and no percent, and the board line sat at the top of the gainers card. Main, 2026-12-17
  // 09:40.
  const heldPrices = new Set(d.rows.filter(r => (r.hp === 0 || r.ch == null || NULL_PCT.has(r.t)) && Number(r.p) > 0).map(r => Number(r.p).toFixed(3)))
  const unclassified = (dir: 1 | -1) => certs(d.boards)
    .filter((x: any) => !heldPrices.has(Number(x.p).toFixed(3)))
    .filter((x: any) => typeof x.ch === 'number' && (dir > 0 ? x.ch > 0 : x.ch < 0))
    .sort((a: any, b: any) => (dir > 0 ? b.ch - a.ch : a.ch - b.ch))
  const list = mv === 'gain' ? ranked(1) : mv === 'lose' ? ranked(-1) : [...d.rows].filter(r => avgOk(r) && !isOtc(r.t) && !HELD.has(r.t)).sort((a, b) => b.val - a.val).slice(0, 8)
  const extra = mv === 'liq' ? [] : unclassified(mv === 'gain' ? 1 : -1)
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
    <FeedNote lang={lang} rows={list} at={d.updated} delayed={t.delayed} live={d.liveSession} boardAt={d.boards && (extra.length > 0 || list.some(r => boardFor(d.boards, r.t))) ? (d.boards.readAt || d.boards.fetchedAt) : undefined} /><div className="card flush">{list.map(r => <RowItem key={r.t} r={r} lang={lang} open={open} vol />)}</div>
    <NewsList lang={lang} limit={6} more={() => go('opp', 'news')} />
    <div className="qa">{qa.map(([, l, f]) => <button key={l} onClick={f}><span>{l}</span></button>)}</div>
    <Sec title={h.pulse} action={t.sectors} onAction={() => go('market', 'sectors')} />
    <div className="card"><div className="lbl nb"><span className="mut">{t.breadth}</span><b dir="ltr">{big(turn)} {t.egp}</b></div>
      <div className="bar"><i style={{ flex: noPrints ? 0 : up, background: 'var(--up)' }} /><i style={{ flex: noPrints ? 1 : fl, background: '#94a3b8' }} /><i style={{ flex: noPrints ? 0 : dn, background: 'var(--dn)' }} /></div>
      <div className="trio"><span className="up">{t.up} {PCT_READY && !noPrints ? up : 'â'}</span><span className="mut">{t.flat} {PCT_READY && !noPrints ? fl : 'â'}</span><span className="dn">{t.down} {PCT_READY && !noPrints ? dn : 'â'}</span></div>
      <p className="note" style={{ margin: '6px 0 0' }}>{lang === 'ar' ? `ÙÙ Ø¥Ø¬ÙØ§ÙÙ ${uni.length} Ø³ÙÙ` : `of ${uni.length} stocks`}{ndN > 0 ? (lang === 'ar' ? ` Â· ${ndN} Ø³ÙÙ Ø¹ÙÙ Ø¢Ø®Ø± Ø¬ÙØ³Ø©` : ` Â· ${ndN} names still on the last session`) : ''}{noPrints ? (lang === 'ar' ? ' Â· ÙÙÙØ´ ØªØ¯Ø§ÙÙ ÙØ³Ø¬Ù Ø§ÙÙÙØ§Ø±Ø¯Ù ÙØ³Ù' : ' Â· no prints for today yet') : ''}</p></div>
    {su && su.length > 0 && <><Sec title={h.topOpp} action={h.all} onAction={() => go('opp')} /><div className="card flush">{su.filter(b => by0[b.symbol]).slice(0, 5).map(b => { const r = by0[b.symbol]; return <div className="row" key={b.symbol} onClick={() => open(r)}><div className="n"><b>{b.symbol}</b><span>{nm(r, lang)}</span></div><div className="p"><b className="sc">{b.grade || ''}</b>{b.entryLow != null && <small className="mut" dir="ltr">{fmt(b.entryLow)} - {fmt(b.entryHigh || 0)}</small>}</div></div> })}</div></>}
    {su === null && scan && <><Sec title={h.topOpp} action={h.all} onAction={() => go('opp')} /><div className="card flush">{scan.picks.filter(p => by0[p.t]).slice(0, 5).map(p => { const r = by0[p.t]; return <div className="row" key={p.t} onClick={() => open(r)}><div className="n"><b>{p.t}</b><span>{nm(r, lang)}</span></div><div className="p"><b className="sc">{p.score}<small>/100</small></b><small className="mut" dir="ltr">{fmt(p.entryLo)} - {fmt(p.entryHi)}</small></div></div> })}</div><p className="note px">{t.scoreNote}</p></>}
    {extra.length > 0 && <>
      <div className="sec"><h2>{lang === 'ar' ? 'ÙÙØ§Ø¦Ù Ø§ÙØ¨ÙØ±ØµØ© ØºÙØ± Ø§ÙÙØµÙÙÙØ©' : 'Unclassified exchange board rows'}</h2></div>
      <p className="note px">{lang === 'ar'
        ? `Ø§ÙØ³Ø·ÙØ± Ø¯Ù ÙØ·Ø¨ÙØ¹Ø© Ø¹ÙÙ ÙÙØ§Ø¦Ù Ø§ÙØ¨ÙØ±ØµØ©Ø ÙØ¢Ø®Ø± ÙØ±Ø§Ø¡Ø© ÙØ³Ø¬ÙØ© ÙÙÙÙØ§Ø¦Ù Ø¹ÙØ¯ÙØ§${boardStamp ? ` ${boardStamp}` : ''}. ÙØ´ ÙØ±Ø¨ÙØ·Ø© Ø¨Ø±ÙØ² ÙØ¤ÙØ¯ Ø¹ÙØ¯ÙØ§Ø ÙÙØ´ ÙØªØµÙÙÙØ© ÙÙØ´ Ø¯Ø§Ø®ÙØ© Ø§ÙØªØ±ØªÙØ¨ ÙÙØ§ Ø§ØªØ³Ø§Ø¹ Ø§ÙØ³ÙÙ ÙÙØ§ ÙÙÙØ© Ø§ÙØªØ¯Ø§ÙÙ. Ø§ÙØ§Ø³Ù Ø²Ù ÙØ§ Ø§ÙØ¨ÙØ±ØµØ© Ø·Ø¨Ø¹ØªÙØ ÙØ§ÙÙÙÙØ© ØºÙØ± ÙØ¤ÙØ¯Ø©Ø ÙÙÙØª Ø§ÙØ·Ø¨Ø¹ Ø¹ÙØ¯ Ø§ÙØ¨ÙØ±ØµØ© ÙÙØ³Ù ÙØ´ ÙÙØ´ÙØ±.`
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
    {view === 'sectors' && <div className="card flush">{bySec.map(x => <div className="row" key={x.k} onClick={() => { setSec(x.k); setView('prices') }}><div className="n"><b>{secLabel(x.k, lang)}</b><span>{x.n} {h.stocks} Â· {t.value} {big(x.val)}</span></div><div className="p"><Pill n={x.avg} /><small className="mut">{t.avgCh}</small></div></div>)}</div>}
    {view === 'prices' && <>
      <div className="searchrow"><label className="sbox"><Ico k="search" /><input placeholder={t.search} value={q} onChange={e => { setQ(e.target.value); setLim(60) }} /></label>
        <button className={'ib sq' + (onlyFav ? ' on' : '')} onClick={() => setOnlyFav(!onlyFav)} aria-label={h.favOnly}>{onlyFav ? 'â' : 'â'}</button></div>
      <div className="chips">{(['liquid', 'gainers', 'losers', 'az'] as const).map(k => <button key={k} className={sort === k ? 'on' : ''} onClick={() => setSort(k)}>{t[k]}</button>)}</div>
      <div className="chips"><button className={!sec ? 'on' : ''} onClick={() => setSec('')}>{t.all}</button>{secs.map(s => <button key={s} className={sec === s ? 'on' : ''} onClick={() => setSec(s)}>{secLabel(s, lang)}</button>)}</div>
      <FeedNote lang={lang} rows={rows} at={d.updated} delayed={t.delayed} live={d.liveSession} boardAt={d.boards && rows.some(r => boardFor(d.boards, r.t)) ? (d.boards.readAt || d.boards.fetchedAt) : undefined} />
      <div className="card flush">{onlyFav && !rows.length && !tail.length ? <p className="empty">{t.nofav}</p> : <>{rows.slice(0, lim).map(r => <RowItem key={r.t} r={r} lang={lang} open={open} fav={favs.includes(r.t)} toggle={() => toggle(r.t)} />)}{!!tail.length && <div className="row"><div className="n"><small className="mut">{lang === 'ar' ? 'ÙÙØ¯ Ø§ÙÙØ±Ø§Ø¬Ø¹Ø© ÙØºÙØ± ÙØµÙÙÙØ©' : 'Held, not ranked'}</small></div></div>}{tail.map(r => <RowItem key={r.t} r={r} lang={lang} open={open} fav={favs.includes(r.t)} toggle={() => toggle(r.t)} />)}</>}</div>
      {rows.length > lim && <button className="btn wide" onClick={() => setLim(lim + 60)}>{lang === 'ar' ? 'Ø¹Ø±Ø¶ Ø§ÙÙØ²ÙØ¯' : 'Show more'} ({rows.length - lim})</button>}</>}</>
}

function More({ d, t, h, lang, sub, setSub, theme, setTheme, setLang, fs, setFs, trades, setTrades, alerts, setAlerts, hist, open }: { d: Data; t: Record<string, string>; h: (typeof H)['ar']; lang: string; sub: string; setSub: (s: string) => void; theme: string; setTheme: (s: string) => void; setLang: (s: string) => void; fs: number; setFs: (n: number) => void; trades: Trade[]; setTrades: (f: (x: Trade[]) => Trade[]) => void; alerts: Alert[]; setAlerts: (f: (x: Alert[]) => Alert[]) => void; hist: { t: string; p: number; at: number }[]; open: (r: Row) => void }) {
  const [perm, setPerm] = useState<string>('Notification' in window ? Notification.permission : 'unsupported')
  const back = <button className="backb" onClick={() => setSub('')}><Ico k="chev" />{h.back}</button>
  if (sub === 'trades') return <>{back}<Trades d={d} t={t} lang={lang} trades={trades} setTrades={setTrades} open={open} /></>
  if (sub === 'alerts') return <>{back}<div className="card"><h2>{t.alerts}</h2>{!alerts.length && <p className="mut">{t.noAlerts}</p>}{alerts.map((a, i) => <div className="lbl" key={i}><span><b>{a.t}</b> {a.dir === 'above' ? 'â¥' : 'â¤'} <span dir="ltr">{fmt(a.px)}</span> {a.fired && <span className="up">Â· {t.fired}</span>}</span><button className="btn sm" onClick={() => setAlerts(x => x.filter((_, j) => j !== i))}>â</button></div>)}<p className="note">{t.alertNote}</p></div></>
  if (sub === 'hist') return <>{back}<div className="card flush"><h2 className="ph">{t.history}</h2>{!hist.length && <p className="empty">{t.noHist}</p>}{hist.slice(0, 30).map((x, i) => { const r = d.rows.find(y => y.t === x.t); return <div className="row" key={i} onClick={() => r && open(r)}><div className="n"><b>{x.t}</b><span>{new Date(x.at).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { timeZone: 'Africa/Cairo' })}</span></div><div className="p"><b>{fmt(x.p)}</b>{r && <Pill n={r.ch} />}</div></div> })}</div></>
  if (sub === 'settings') return <>{back}<div className="card"><h2>{h.settings}</h2>
    <div className="lbl"><span>{t.theme}</span><div className="seg inline">{['auto', 'light', 'dark'].map(x => <button key={x} className={theme === x ? 'on' : ''} onClick={() => setTheme(x)}>{t[x]}</button>)}</div></div>
    <div className="lbl"><span>{t.lang}</span><div className="seg inline">{[['ar', 'Ø§ÙØ¹Ø±Ø¨ÙØ©'], ['en', 'English']].map(([k, l]) => <button key={k} className={lang === k ? 'on' : ''} onClick={() => setLang(k)}>{l}</button>)}</div></div>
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
  const lab: Record<string, [string, string]> = { setups: ['ÙØ±Øµ Ø§ÙÙÙØ§Ø±Ø¯Ø©', 'Today'], picks: ['Ø§ÙØ§Ø®ØªÙØ§Ø±Ø§Øª', 'Picks'], screen: ['Ø§ÙÙØ§Ø³Ø­', 'Scanner'], fair: ['Ø§ÙØ³Ø¹Ø± Ø§ÙØ¹Ø§Ø¯Ù', 'Fair value'] }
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
      <div className="n"><b>{x.t}</b><small>{x.qty} Ã {fmt(x.buy)}</small></div>
      <div className="p"><b>{r ? fmtP(r.p) : '-'}</b><span className={pl >= 0 ? 'up' : 'dn'}>{fmt(pl)} ({fmt(r ? (r.p / x.buy - 1) * 100 : 0)}%)</span></div>
      <button className="btn" onClick={e => { e.stopPropagation(); setTrades(a => a.filter((_, j) => j !== i)) }}>â</button></div> })}
    {!!trades.length && <div className="lbl"><b>{t.pl}</b><b className={tot >= 0 ? 'up' : 'dn'} dir="ltr">{fmt(tot)} {t.egp}</b></div>}
    <p className="note">{lang === 'ar' ? 'ÙØ­ÙÙØ¸ Ø¹ÙÙ Ø¬ÙØ§Ø²Ù ÙÙØ·.' : 'Saved on this device only.'}</p></div>
  }
