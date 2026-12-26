// Own setups and tomorrow ideas. Output: public/data/setups.json and public/data/tomorrow.json ({fetchedAt, data}, same shape as the relay files).
// Price-action rules on finished daily bars only (scan.mjs picks). No edge is claimed; grades describe how many rules pass, not a forecast.
import fs from 'fs';
const D = new URL('../public/data/', import.meta.url);
const rd = p => { try { return JSON.parse(fs.readFileSync(new URL(p, D))) } catch { return null } };
const M = rd('market.json'), S = rd('scan.json'), DI = rd('egx-disclosures.json');
if (!M || !S) { console.log('missing market/scan, skip'); process.exit(0) }
const info = Object.fromEntries(M.rows.map(r => [r.t, r]));
const r2 = x => Math.round(x * 100) / 100;
const sma = (a, n) => a.length < n ? null : a.slice(-n).reduce((x, y) => x + y, 0) / n;
const rsi = (c, n = 14) => { if (c.length <= n) return null; let g = 0, l = 0; for (let i = c.length - n; i < c.length; i++) { const d = c[i] - c[i - 1]; d > 0 ? g += d : l -= d } return l === 0 ? 100 : 100 - 100 / (1 + g / l) };
const asOfRaw = new Date(S.asOf * 1000 + 2 * 3600e3).toISOString().slice(0, 10);
// THE EXCHANGE'S WRITE DAY IS THE CEILING HERE TOO. asOfDate came from the scan's own timestamp, so on a closed day the
// setups were dated with the clock: on 2026-12-25 setups.json carried sessionDateCairo 2026-12-25 and every id read
// tmrw-<symbol>-2026-12-25, a session that never traded, and the alerts built from it inherited the phantom date.
// market.json and prevclose.json got this rule on 2026-12-25; this step was missed. Main, 2026-12-26 17:47.
const PCW = rd('prevclose.json');
const wtDay = (() => { const w = String((PCW && PCW.egxApi && PCW.egxApi.writeTime) || ''); return /^\d{12}$/.test(w) ? w.slice(0, 4) + '-' + w.slice(4, 6) + '-' + w.slice(6, 8) : '' })();
const asOfDate = wtDay && asOfRaw > wtDay ? wtDay : asOfRaw;
if (asOfDate !== asOfRaw) console.log('setups: the scan is stamped ' + asOfRaw + ' but the exchange has only written up to ' + wtDay + ', so the session date is ' + asOfDate);
const cairoNow = new Date(Date.now() + 2 * 3600e3);
const verified = asOfDate !== cairoNow.toISOString().slice(0, 10) || cairoNow.getUTCHours() * 60 + cairoNow.getUTCMinutes() >= 14 * 60 + 45;
const bars = t => { const b = rd('h/' + t + '.json'); if (!b || b.length < 30) return null; return b.filter(x => new Date(x[0] * 1000 + 2 * 3600e3).toISOString().slice(0, 10) <= asOfDate) };
// The date of the last daily bar behind a name, kept beside the session date so a reader can see the two separately: a
// setup dated for the next session whose bars stop three sessions earlier is a different thing from one whose bars are
// current, and the two numbers must not be collapsed into one. Main, 2026-12-26 17:47.
const barDateOf = t => { const b = bars(t); return b && b.length ? new Date(b[b.length - 1][0] * 1000 + 2 * 3600e3).toISOString().slice(0, 10) : null };
const NHR = new Set((() => { try { return JSON.parse(fs.readFileSync(new URL('./nohistory.json', import.meta.url))).map(x => x.t) } catch { return [] } })());
let above = 0, tot = 0, ab20 = 0;
const feats = [];
for (const r of M.rows) {
  if (NHR.has(r.t)) continue;
  if (r.chartWarn || r.nt === 1 || !(r.val >= 1e6)) continue;
  const b = bars(r.t); if (!b || b.length < 60) continue;
  const c = b.map(x => x[4]), last = c[c.length - 1], s20 = sma(c, 20), s50 = sma(c, 50);
  tot++; if (last > s50) above++; if (last > s20) ab20++;
  feats.push({ t: r.t, b, c, last, s20, s50, rsi: rsi(c) });
}
const breadth = tot ? Math.round(above / tot * 100) : 0, breadth20 = tot ? Math.round(ab20 / tot * 100) : 0;
const eg = (M.indices || []).find(i => i.t === 'EGX30') || {};
const status = breadth >= 60 ? 'صاعد' : breadth >= 40 ? 'محايد' : 'هابط حذر';
const maxRisk = breadth >= 60 ? 1.5 : breadth >= 40 ? 1 : 0.75;
const regime = { indexSymbol: 'EGX30', indexValue: eg.p ?? null, indexChangePercent: eg.ch ?? null, status, maxRecommendedRiskPct: maxRisk, breadthAboveSma50Pct: breadth, breadthAboveSma20Pct: breadth20, guidanceAr: 'اتساع السوق: ' + breadth + '% من الأسهم النشطة أعلى متوسط 50 يوم و' + breadth20 + '% أعلى متوسط 20 يوم. ' + (status === 'هابط حذر' ? 'يُنصح بتقليل حجم المخاطرة إلى ' + maxRisk + '% لكل صفقة.' : status === 'محايد' ? 'السوق متردد، التزم بحجم مخاطرة لا يتجاوز ' + maxRisk + '%.' : 'السوق داعم، بحد مخاطرة ' + maxRisk + '% لكل صفقة.') };
const tagAr = { aboveSma50: 'السعر أعلى متوسط 50 يوم', sma50AboveSma200: 'متوسط 50 أعلى متوسط 200', rsiHealthy: 'RSI في نطاق صحي', near20dHigh: 'قرب أعلى 20 يوم', volumeUp: 'حجم تداول أعلى من المعتاد', near52wHigh: 'قرب أعلى 52 أسبوع' };
const grade = s => s >= 85 ? 'A' : s >= 75 ? 'B+' : s >= 65 ? 'B' : 'C';
const buySetups = S.picks.filter(p => info[p.t] && !info[p.t].chartWarn && p.last >= 1).map(p => {
  const m = info[p.t], pct = x => r2((x / p.last - 1) * 100);
  const rr1 = r2((p.t1 - p.last) / (p.last - p.stop)), rr2 = r2((p.t2 - p.last) / (p.last - p.stop));
  const ch = p.tags.length;
  return {
    symbol: p.t, nameAr: m.ar, sectorAr: m.secAr, instrumentType: 'stock', action: 'شراء عند نطاق الدخول', grade: grade(p.score), auditScore: p.score, passedChecks: ch, totalChecks: 6,
    referencePrice: p.last, changePercent: m.ch, turnoverEgp: Math.round(m.val || 0), entryLow: p.entryLo, entryHigh: p.entryHi, stopLoss: p.stop, stopLossPercent: pct(p.stop), target1: p.t1, target1Percent: pct(p.t1), target2: p.t2, target2Percent: pct(p.t2), riskRewardT1: rr1, riskRewardT2: rr2,
    holdingHorizonAr: '1 – 10 جلسات', setupPatternAr: 'استمرار اتجاه على الإغلاقات اليومية',
    thesisAr: 'شروط متحققة (' + ch + ' من 6): ' + p.tags.map(t => tagAr[t]).join('، ') + '. RSI ' + p.rsi + '. فحص سعري فقط على إغلاقات يومية مؤكدة، دون ضمان نتيجة.',
    exitPlanAr: 'جني نصف الكمية عند ' + p.t1 + ' ج.م (' + pct(p.t1) + '%) ثم الباقي عند ' + p.t2 + ' ج.م (' + pct(p.t2) + '%)، مع رفع الوقف لنقطة الدخول بعد الهدف الأول.',
    invalidationAr: 'تُلغى الفكرة عند الإغلاق دون ' + p.stop + ' ج.م (' + pct(p.stop) + '%).',
    indicators: { rsi14Daily: p.rsi, sma50: p.s50, sma200: p.s200, atr14: p.atr }, barDate: barDateOf(p.t), dailyTimeframeVerified: true, hourlyTimeframeVerified: false, source: 'own'
  };
});
const exitSignals = feats.filter(f => f.last < f.s20 && f.last < f.s50 && f.rsi != null && f.rsi < 35 && (info[f.t].val || 0) >= 3e7).sort((a, b) => info[b.t].val - info[a.t].val).slice(0, 10).map(f => {
  const m = info[f.t], lo20 = Math.min(...f.b.slice(-20).map(x => x[3]));
  return { symbol: f.t, nameAr: m.ar, sectorAr: m.secAr, action: 'تجنب الشراء وراجع المركز', severity: f.rsi < 28 ? 'عاجل' : 'تنبيه', isUserHolding: false, referencePrice: f.last, changePercent: m.ch, turnoverEgp: Math.round(m.val), triggerLevel: r2(f.s20), supportWatch: r2(lo20), rsi14Daily: r2(f.rsi), reasonAr: 'الإغلاق ' + f.last + ' دون متوسط 20 يوم (' + r2(f.s20) + ') ومتوسط 50 يوم (' + r2(f.s50) + ') وRSI ' + r2(f.rsi) + '.', actionPlanAr: 'لا شراء قبل استعادة ' + r2(f.s20) + ' ج.م على إغلاق يومي. قريب دعم ' + r2(lo20) + ' ج.م.', source: 'own' };
});
const whyAr = { lowScore: 'عدد الشروط المتحققة أقل من الحد الأدنى (60 نقطة)', wideStop: 'وقف الخسارة المحسوب أوسع من 8% من السعر' };
const lowPx = S.picks.filter(p => info[p.t] && p.last < 1).map(p => ({ symbol: p.t, nameAr: info[p.t].ar, price: info[p.t].p, score: p.score, passedChecks: p.tags.length, totalChecks: 6, primaryReasonAr: 'سعر السهم أقل من 1.00 ج.م، فتصبح الخطوة السعرية ووقف الخسارة غير دقيقين' }));
const rejectedCandidates = lowPx.concat(S.excluded.filter(x => (x.score || 0) >= 50 && info[x.t]).sort((a, b) => b.score - a.score).slice(0, 10).map(x => ({ symbol: x.t, nameAr: info[x.t].ar, price: info[x.t].p, score: x.score, passedChecks: null, totalChecks: 6, primaryReasonAr: whyAr[x.why[0]] || x.why[0] }))).slice(0, 12);
const sessionDateCairo = asOfDate;
const generatedAt = new Date().toISOString();
const note = 'فحص آلي لإغلاقات الأسهم اليومية (سعر وحجم فقط) بقواعد ثابتة: اتجاه فوق المتوسطات، RSI، قرب القمم، وحجم التداول. لا يوجد دليل على أن هذه القواعد تتفوق على السوق، والقائمة قد تكون فارغة في أيام كثيرة وهذا مقصود. ليست توصية استثمارية.';
const lastBarDate = buySetups.map(s => s.barDate).filter(Boolean).sort().pop() || null
const setups = { generatedAt, sessionDateCairo, lastBarDate, dataStatus: verified ? 'END_OF_DAY' : 'INTRADAY_PREVIOUS_CLOSE', marketRegime: regime, scannedStocksCount: S.picks.length + S.excluded.length, deepAuditedCount: S.picks.length + S.excluded.filter(x => x.score != null).length, exitSignals, rejectedCandidates, buySetups, methodologyNoteAr: note, source: 'own price-action scan on daily bars' };
const since = Date.now() - 3 * 864e5;
const news = t => ((DI && DI.items) || []).filter(n => n.t === t && Date.parse(n.publishedAt) >= since).slice(0, 3).map(n => ({ title: n.headline, sourceName: 'البورصة المصرية', sourceUrl: n.url, publishedAt: n.publishedAt, isOfficial: true }));
const topIdeas = buySetups.slice(0, 8).map(s => ({
  id: 'tmrw-' + s.symbol + '-' + sessionDateCairo, symbol: s.symbol, companyNameAr: s.nameAr, sectorAr: s.sectorAr, currentPrice: s.referencePrice, changePercent: s.changePercent, turnoverEgp: s.turnoverEgp, priceTimestamp: M.updated, dataStatus: setups.dataStatus,
  expectedDirection: 'إيجابي مشروط', opportunityType: s.passedChecks >= 5 ? 'استمرار اتجاه' : 'ترقب اختراق', primaryReasonAr: s.thesisAr, linkedNews: news(s.symbol),
  newsVsTechnicalVerdictAr: news(s.symbol).length ? 'توجد إفصاحات رسمية حديثة، راجعها قبل القرار.' : 'لا توجد إفصاحات رسمية حديثة على هذا السهم، والفكرة قائمة على السعر فقط.',
  technicalSummaryAr: 'RSI ' + s.indicators.rsi14Daily + '، متوسط 50 يوم ' + s.indicators.sma50 + '، متوسط 200 يوم ' + s.indicators.sma200 + '، ATR ' + s.indicators.atr14 + ' ج.م.',
  tomorrowScenarioAr: 'دخول متدرج بين ' + s.entryLow + ' و' + s.entryHigh + ' ج.م، الهدف الأول ' + s.target1 + ' والثاني ' + s.target2 + '، ووقف الخسارة تحت ' + s.stopLoss + ' ج.م.',
  levelsSufficient: true, entryZone: { low: s.entryLow, high: s.entryHigh }, stopLoss: s.stopLoss, targets: [s.target1, s.target2], riskRewardRatio: s.riskRewardT1, confidenceLevel: 'غير مقاس', confidenceReasonsAr: ['قواعد سعرية فقط، لا توجد نسبة نجاح مثبتة'], source: 'own'
}));
const watch = feats.filter(f => (info[f.t].val || 0) >= 1e7 && !buySetups.find(s => s.symbol === f.t) && f.last > f.s50 && f.rsi != null && f.rsi > 40 && f.rsi < 70).map(f => ({ f, hi20: Math.max(...f.b.slice(-21).map(x => x[2])) })).filter(x => x.f.last >= x.hi20 * 0.95 && x.f.last < x.hi20).sort((a, b) => info[b.f.t].val - info[a.f.t].val).slice(0, 8);
const watchlistCandidates = watch.map(({ f, hi20 }) => { const m = info[f.t]; return { symbol: f.t, companyNameAr: m.ar, sectorAr: m.secAr, currentPrice: m.p, changePercent: m.ch, turnoverEgp: Math.round(m.val), score: null, expectedDirection: 'محايد', watchReasonAr: 'سهم سائل أعلى متوسط 50 يوم ويقترب من أعلى 20 يوم (' + r2(hi20) + ').', whyNotImmediateEntryAr: 'لم يخترق أعلى 20 يوم بعد، ولا تتوفر شروط كافية للدخول.', triggerConditionAr: 'يتحول إلى فكرة دخول عند إغلاق يومي أعلى ' + r2(hi20) + ' ج.م بحجم تداول مرتفع.', linkedNewsTitle: null, source: 'own' } });
const tomorrow = { generatedAt, lastPriceUpdateAt: M.updated, sessionDateCairo, lastBarDate, dataStatus: setups.dataStatus, scannedStocksCount: setups.scannedStocksCount, marketSummary: { sessionDateCairo, marketRegime: regime }, topIdeas, watchlistCandidates, newsImpactRadar: [], methodologyDisclaimerAr: note, emptyIdeasMessageAr: topIdeas.length ? null : 'لا توجد أسهم تحقق شروط الفحص السعري في هذه الجلسة، ولن نضيف أفكارًا لملء القائمة.', source: 'own' };
fs.writeFileSync(new URL('setups.json', D), JSON.stringify({ fetchedAt: generatedAt, data: setups }));
fs.writeFileSync(new URL('tomorrow.json', D), JSON.stringify({ fetchedAt: generatedAt, data: tomorrow }));
console.log('setups', buySetups.length, 'exit', exitSignals.length, 'rejected', rejectedCandidates.length, 'ideas', topIdeas.length, 'watch', watchlistCandidates.length, 'regime', status, breadth + '%', 'asOf', asOfDate, verified ? 'verified' : 'unverified')

try { await import("./build-screen.mjs") } catch (e) { console.log("screen failed", e.message) }
try { await import("./build-fair-picks.mjs") } catch (e) { console.log("fair/picks failed", e.message) }
