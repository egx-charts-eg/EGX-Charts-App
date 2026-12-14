// Every property of the ICT group explains itself, in the app, in the words the chart is read in.
// Four parts per property: what it is, what the drawing on this chart means, how this app computes it from the
// bars it holds, and what would make it invalid. Sources are the published ICT material named in the report
// (theinnercircletraders.com glossary and concept pages, ictkillzone.com core concepts, ictmentorship.com terms).
export type Doc = { ar: [string, string, string, string]; en: [string, string, string, string] }

export const TITLES: Record<string, [string, string]> = {
  SWING: ['قمم وقيعان HH / HL / LH / LL', 'Swings HH / HL / LH / LL'],
  BOS: ['كسر الهيكل BOS', 'Break of structure (BOS)'],
  CHoCH: ['تغير الهيكل CHoCH / MSS', 'Change of character (CHoCH / MSS)'],
  DISP: ['الحركة القوية Displacement', 'Displacement'],
  EQH: ['قمم متساوية EQH', 'Equal highs (EQH)'],
  EQL: ['قيعان متساوية EQL', 'Equal lows (EQL)'],
  PDH: ['أعلى الجلسة السابقة PDH', 'Previous day high (PDH)'],
  PDL: ['أدنى الجلسة السابقة PDL', 'Previous day low (PDL)'],
  PWH: ['أعلى الأسبوع السابق PWH', 'Previous week high (PWH)'],
  PWL: ['أدنى الأسبوع السابق PWL', 'Previous week low (PWL)'],
  SWEEP: ['كنس السيولة Sweep', 'Liquidity sweep'],
  IDM: ['الإغراء Inducement', 'Inducement (IDM)'],
  SOUP: ['Turtle Soup', 'Turtle soup'],
  OB: ['Order Block', 'Order block'],
  BB: ['Breaker Block', 'Breaker block'],
  MB: ['Mitigation Block', 'Mitigation block'],
  FVG: ['فجوة القيمة العادلة FVG', 'Fair value gap (FVG)'],
  CE: ['منتصف الفجوة CE', 'Consequent encroachment (CE)'],
  IFVG: ['الفجوة المعكوسة IFVG', 'Inversion FVG'],
  BPR: ['النطاق المتوازن BPR', 'Balanced price range (BPR)'],
  REJ: ['Rejection Block', 'Rejection block'],
  OTE: ['الدخول الأمثل OTE', 'Optimal trade entry (OTE)'],
  RANGE: ['المدى و Premium / Discount', 'Dealing range, premium and discount'],
  KZ: ['نوافذ الوقت', 'Session windows'],
  PO3: ['Power of 3', 'Power of three (AMD)'],
  JUDAS: ['Judas Swing', 'Judas swing'],
  BIAS: ['الانحياز اليومي', 'Daily bias'],
  SMT: ['تباعد SMT', 'SMT divergence'],
}

export const DOCS: Record<string, Doc> = {
  SWING: {
    ar: [
      'قمة أو قاع محلي: شمعة أعلى من كل اللي حواليها (أو أقل). السلسلة بتاعتهم هي اللي بتوصف الترند.',
      'الليبل جنب القمة أو القاع: HH قمة أعلى، HL قاع أعلى، LH قمة أقل، LL قاع أقل.',
      'بنقارن كل شمعة بعدد شموع قبلها وبعدها (الطول من الإعدادات، افتراضي 5)، والسوينج بيتأكد بعد ما تعدي الشموع اللي بعده.',
      'التأكيد بييجي متأخر بطبيعته، ولو السعر عمل قمة أعلى قبل ما يتأكد، السوينج بيتحرك مكانه.',
    ],
    en: [
      'A local high or low: a bar above every bar around it (or below). The sequence of them is what describes the trend.',
      'The label beside the swing: HH higher high, HL higher low, LH lower high, LL lower low.',
      'Each bar is compared with N bars either side (N is the swing length, 5 by default); a swing is confirmed once the bars after it close.',
      'Confirmation always lags, and a newer extreme before confirmation moves the swing to that bar.',
    ],
  },
  BOS: {
    ar: [
      'كسر هيكل: إغلاق فوق آخر قمة (أو تحت آخر قاع) في نفس اتجاه الترند، يعني الترند مكمل.',
      'خط عند المستوى المكسور من القمة أو القاع لحد شمعة الكسر، ومعه ليبل BOS.',
      'بنقارن إغلاق كل شمعة بآخر قمة أو قاع مؤكد، والكسر بالإغلاق مش بالذيل. لو الشمعة جسمها أكبر من مضاعف ATR بيتعلّم كحركة قوية.',
      'كسر بالذيل ورجوع جوّه المستوى مش BOS، والكسر اللي من غير حركة قوية أضعف بكتير.',
    ],
    en: [
      'A break of structure: a close above the last swing high (or below the last swing low) in the direction of the trend. The trend continues.',
      'A line at the broken level from the swing to the breaking bar, labelled BOS.',
      'Every close is compared with the last confirmed swing. The break is by close, not by wick, and a bar whose body beats the ATR multiple is marked as displacement.',
      'A wick through the level that closes back inside is not a BOS, and a break without displacement carries far less weight.',
    ],
  },
  CHoCH: {
    ar: [
      'تغير طابع السوق: أول كسر عكس الترند السابق، أول إشارة على احتمال انعكاس.',
      'خط عند المستوى اللي اتكسر عكس الاتجاه، ومعه ليبل CHoCH.',
      'بنعلّمه لما الكسر يكون عكس اتجاه الترند الحالي، وبعده بنقلب حالة الاتجاه في الحساب.',
      'لو السعر رجع جوّه المستوى بسرعة أو الكسر كان من غير حركة قوية، الانعكاس يبقى غير مؤكد.',
    ],
    en: [
      'A change of character: the first break against the previous trend, the first sign of a possible reversal.',
      'A line at the level broken against the trend, labelled CHoCH.',
      'It is marked when the break runs against the current trend, and the trend state flips with it.',
      'A quick move back inside the level, or a break with no displacement, leaves the reversal unconfirmed.',
    ],
  },
  DISP: {
    ar: [
      'حركة قوية في اتجاه واحد بجسم شمعة كبير مقارنة بالتذبذب المعتاد.',
      'ليبل DISP على الشمعة القوية.',
      'جسم الشمعة لازم يعدي مضاعف ATR للشمعة نفسها (1.2 افتراضي، من الإعدادات).',
      'شمعة كبيرة بسبب خبر أو افتتاح مش دايماً displacement حقيقي؛ الحجم لوحده مش دليل.',
    ],
    en: [
      'A fast, one-directional move made of a bar with a body far larger than usual volatility.',
      'A DISP label on that bar.',
      'The bar body has to beat the ATR multiple (1.2 by default, from the settings).',
      'A big bar on news or at the open is not always real displacement; size alone proves nothing.',
    ],
  },
  EQH: {
    ar: [
      'قمم متساوية: وقفات المتداولين متكدسة فوقها، فالسعر بيتجه ليها عشان ياخدها.',
      'خط عند المستوى المتساوي ومعه ليبل EQH.',
      'قمتين الفرق بينهم أقل من تسامح×ATR، ومفيش قمة أعلى منهم بينهم.',
      'لو السعر عدّى المستوى وقفل فوقه، البركة اتكنست ومبقاش فيه سيولة معلقة فوقه.',
    ],
    en: [
      'Equal highs: resting stops cluster above them, so price is drawn there to take them.',
      'A line at the equal level, labelled EQH.',
      'Two highs within a tolerance of ATR, with no higher high between them.',
      'Once price closes above the level the pool is spent; no liquidity is left above it.',
    ],
  },
  EQL: {
    ar: [
      'قيعان متساوية: وقفات متكدسة تحتهم، والسعر بيميل ينزل ياخدها.',
      'خط عند المستوى المتساوي ومعه ليبل EQL.',
      'قاعين الفرق بينهم أقل من تسامح×ATR، ومفيش قاع أقل منهم بينهم.',
      'لو السعر قفل تحت المستوى، البركة اتكنست.',
    ],
    en: [
      'Equal lows: stops cluster below them and price tends to go and take them.',
      'A line at the equal level, labelled EQL.',
      'Two lows within a tolerance of ATR, with no lower low between them.',
      'A close below the level spends the pool.',
    ],
  },
  PDH: {
    ar: [
      'أعلى سعر في الجلسة السابقة: أهم مستوى سيولة في اليوم عند كتير من المتداولين.',
      'خط أفقي متقطع عند المستوى، ممتد لليمين.',
      'من أعلى شمعة في آخر جلسة تداول كاملة في السلسلة اللي على الشارت.',
      'لو الجلسة نفسها لسه شغالة، المستوى بيتحسب من الجلسة اللي قبلها، مش من الجارية.',
    ],
    en: [
      'The previous session high: the most watched liquidity level of the day for many traders.',
      'A dashed horizontal line at the level, extended right.',
      'From the highest bar of the last complete session in the series on screen.',
      'While the current session is running the level comes from the session before it, never from the live one.',
    ],
  },
  PDL: {
    ar: [
      'أدنى سعر في الجلسة السابقة: البركة اللي تحت السعر.',
      'خط أفقي متقطع عند المستوى.',
      'من أدنى شمعة في آخر جلسة تداول كاملة.',
      'في الإطار اللحظي بيتحسب من آخر جلسة مكتملة، مش من الجلسة الجارية.',
    ],
    en: [
      'The previous session low: the pool sitting under price.',
      'A dashed horizontal line at the level.',
      'From the lowest bar of the last complete session.',
      'On an intraday timeframe it is taken from the last completed session, not the live one.',
    ],
  },
  PWH: {
    ar: [
      'أعلى سعر في الأسبوع السابق: مستوى سيولة أوسع من اليومي.',
      'خط أفقي متقطع عند المستوى.',
      'من أعلى شمعة في آخر أسبوع تداول كامل (الأسبوع عندنا من السبت للخميس).',
      'لو الأسبوع لسه مكملش، المستوى بيبقى من الأسبوع اللي قبله.',
    ],
    en: [
      'The previous week high: a wider liquidity level than the daily one.',
      'A dashed horizontal line at the level.',
      'From the highest bar of the last complete trading week (Saturday to Thursday here).',
      'While the week is still running the level is the week before it.',
    ],
  },
  PWL: {
    ar: [
      'أدنى سعر في الأسبوع السابق.',
      'خط أفقي متقطع عند المستوى.',
      'من أدنى شمعة في آخر أسبوع تداول كامل.',
      'نفس قاعدة الأسبوع: مش بنستخدم أسبوع لسه مكملش.',
    ],
    en: [
      'The previous week low.',
      'A dashed horizontal line at the level.',
      'From the lowest bar of the last complete trading week.',
      'Same rule as the high: a week still running is never used.',
    ],
  },
  SWEEP: {
    ar: [
      'كنس السيولة: ذيل الشمعة عدّى قمة أو قاع قديم، وبعدين السعر قفل راجع جوّه المستوى.',
      'خط عند المستوى اللي اتكنس، ومعه ليبل SWEEP عند شمعة الكنس.',
      'أول شمعة ذيلها يعدّي المستوى وإغلاقها يرجع جوّه، ونحتفظ بآخر عدد من الكنسات من الإعدادات.',
      'لو الإغلاق كان برّه المستوى، ده كسر حقيقي مش كنس.',
    ],
    en: [
      'A liquidity sweep: a wick takes out an old high or low and price closes back inside the level.',
      'A line at the swept level and a SWEEP label on the bar that swept it.',
      'The first bar whose wick passes the level and whose close returns inside; the last N sweeps are kept, N from the settings.',
      'A close beyond the level is a real break, not a sweep.',
    ],
  },
  IDM: {
    ar: [
      'الإغراء: أول تراجع صغير بعد كسر الهيكل، بيسحب متداولين بدريين ووقفاتهم تبقى سيولة للحركة الحقيقية.',
      'خط عند قاع أو قمة التراجع الصغير.',
      'أول قاع (في الكسر الصاعد) أو أول قمة (في الهابط) بيتكوّن بين الكسر والحركة اللي بعده.',
      'لو السعر كسر مستوى الإغراء من غير ما يبني عليه حركة، القراءة بتضعف.',
    ],
    en: [
      'Inducement: the first small pullback after a structure break that lures early traders, whose stops become fuel.',
      'A line at the small pullback low or high.',
      'The first low (after a bullish break) or high (after a bearish one) formed between the break and the move that follows.',
      'If price runs the inducement level and builds nothing from it, the read weakens.',
    ],
  },
  SOUP: {
    ar: [
      'Turtle Soup: كسر كاذب لقمة أو قاع قديم والسعر يرجع، فكل اللي دخل الاختراق بيتعلق.',
      'ليبل SOUP عند شمعة الكسر الكاذب.',
      'نفس شروط الكنس: ذيل برّه المستوى وإغلاق راجع جوّه.',
      'لو الحركة كمّلت بعد الكسر، مش كسر كاذب.',
    ],
    en: [
      'Turtle soup: a failed breakout past an old high or low that reverses, trapping everyone who chased it.',
      'A SOUP label on the bar of the failed break.',
      'The same test as a sweep: a wick beyond the level and a close back inside.',
      'If the move carried on past the level it was not a failed break.',
    ],
  },
  OB: {
    ar: [
      'Order Block: آخر شمعة عكس الحركة قبل حركة قوية كسرت الهيكل. المكان اللي المؤسسات حمّلت منه.',
      'مستطيل من قاع الشمعة لهايها، ممتد لليمين، ومعه ليبل OB.',
      'بناخد آخر شمعة معاكسة قبل الكسر، والمنطقة = قاعها وهايها؛ بتفضل حيّة لحد ما السعر يقفل خارجها.',
      'قفلة تحت المنطقة (في البوليش) تلغيها، وبعدها بتتحول لـ Breaker.',
    ],
    en: [
      'An order block: the last opposite candle before a strong move that broke structure, where institutions loaded.',
      'A rectangle from that candle low to its high, extended right, labelled OB.',
      'The last opposite close before the break is taken, and the zone is its low to its high; it stays live until price closes outside it.',
      'A close through the zone (below it for a bullish block) cancels it and turns it into a breaker.',
    ],
  },
  BB: {
    ar: [
      'Breaker Block: Order Block اتكسر بقفلة عكسه، فبقى منطقة في الاتجاه المعاكس.',
      'مستطيل بنفس حدود الـ OB بلون الاتجاه الجديد، ومعه ليبل BB.',
      'بنقلب الـ OB المتكسر لـ BB من شمعة الكسر وبنمده لليمين.',
      'لو السعر قفل تاني عكس الاتجاه الجديد، المنطقة بتفقد معناها.',
    ],
    en: [
      'A breaker block: an order block that was closed through, so it flips to the other side.',
      'A rectangle on the same bounds as the block, in the new direction, labelled BB.',
      'A violated order block becomes a breaker from the violating bar and is extended right.',
      'A close back through it in the new direction takes the meaning away.',
    ],
  },
  MB: {
    ar: [
      'Mitigation Block: قمة أو قاع فشل يعدّي اللي قبله، وبعدها الهيكل اتكسر في الاتجاه التاني من غير كنس سيولة.',
      'مستطيل عند شمعة القمة أو القاع الفاشلة، ومعه ليبل MB.',
      'قمة أقل من اللي قبلها وبعدها إغلاق فوق القمة القديمة (والعكس للهابط).',
      'لو كان فيه كنس سيولة قبل الكسر يبقى Breaker مش Mitigation، والـ Mitigation أضعف.',
    ],
    en: [
      'A mitigation block: a swing that failed to pass the one before it, then structure broke the other way without a liquidity run.',
      'A rectangle on the failed swing bar, labelled MB.',
      'A high lower than the one before it, then a close above the old high (mirrored for bearish).',
      'With a liquidity run before the break it is a breaker, not a mitigation block, and mitigation is the weaker of the two.',
    ],
  },
  FVG: {
    ar: [
      'فجوة القيمة العادلة: فجوة بين الشمعة الأولى والتالتة حوالين شمعة قوية، السعر عدّاها بسرعة فمش متوازنة.',
      'مستطيل برتقالي بين حدود الفجوة، بيقصر مع كل شمعة بتدخل فيها.',
      'لما قاع الشمعة التالتة يبقى أعلى من هاي الأولى (بوليش) والفجوة أكبر من حد ATR من الإعدادات.',
      'لما السعر يملا الفجوة كلها بتتقفل وتخرج من الرسم.',
    ],
    en: [
      'A fair value gap: a three-candle imbalance where the middle bar moved so fast that candles one and three never overlapped.',
      'An orange rectangle on the gap, shrinking as price trades into it.',
      'When the third bar low sits above the first bar high (bullish) and the gap beats the ATR size limit from the settings.',
      'When price fills the gap completely it is removed from the drawing.',
    ],
  },
  CE: {
    ar: [
      'منتصف الفجوة: المستوى اللي السعر بيرد منه كتير جوه الفجوة.',
      'خط عند نص الفجوة.',
      'متوسط أعلى وأدنى الفجوة.',
      'لو الفجوة اتملت، المنصف مبقاش له معنى.',
    ],
    en: [
      'Consequent encroachment: the midpoint of a gap, a level price often reacts from inside it.',
      'A line at the middle of the gap.',
      'The average of the gap high and low.',
      'Once the gap is filled the midpoint means nothing.',
    ],
  },
  IFVG: {
    ar: [
      'فجوة معكوسة: فجوة اتكسرت بدل ما تحترم، فبتُشاهد من الاتجاه التاني.',
      'مستطيل بلون معاكس على نفس حدود الفجوة من شمعة الكسر.',
      'فجوة اتقفلت بالكامل في الاتجاه العكسي.',
      'لو السعر رجع وقفل جوه حدود الفجوة الأصلية تاني، الإشارة بتضعف.',
    ],
    en: [
      'An inversion gap: a gap that was traded through instead of respected, watched from the other side.',
      'A rectangle in the opposite colour on the same bounds, starting at the violating bar.',
      'A gap that was closed fully in the opposite direction.',
      'If price closes back inside the original gap bounds the signal weakens.',
    ],
  },
  BPR: {
    ar: [
      'النطاق المتوازن: تداخل فجوة بوليش وفجوة بيريش في نفس السعر، يعني اهتمام مؤسسي في الاتجاهين.',
      'مستطيل عند منطقة التداخل.',
      'تقاطع فجوتين لسه مفتوحتين في اتجاهين مختلفين.',
      'لو واحدة من الفجوتين اتملت، التداخل بيسقط.',
    ],
    en: [
      'A balanced price range: the overlap of a bullish and a bearish gap at the same price, two-way institutional interest.',
      'A rectangle on the overlap.',
      'The intersection of two gaps still open in opposite directions.',
      'If either gap fills, the overlap goes away.',
    ],
  },
  REJ: {
    ar: [
      'Rejection Block: منطقة الذيل اللي كنس مستوى ورجع، بتشتغل كمنطقة عرض أو طلب.',
      'مستطيل من جسم الشمعة لآخر الذيل.',
      'من شموع الكنس: الجزء اللي برّه الجسم (فوقه في كنس القمة، تحته في كنس القاع).',
      'ذيل طويل في شمعة عادية مش عند مستوى مش rejection block.',
    ],
    en: [
      'A rejection block: the wick that swept a level and came back, used as a supply or demand zone.',
      'A rectangle from the bar body to the end of the wick.',
      'From the sweeping bars: the part of the range beyond the body.',
      'A long wick on an ordinary bar away from a level is not a rejection block.',
    ],
  },
  OTE: {
    ar: [
      'الدخول الأمثل: منطقة 62%–79% ارتكاس للموجة القوية، أحسن مكان للدخول مع الاتجاه.',
      'مستطيل بين نسبة 62 ونسبة 79 من المدى.',
      'من آخر موجة بين قمة وقاع مؤكدين، بنحسب 0.62 و0.79 من طولها.',
      'لو الموجة نفسها مش نظيفة، أو السعر كسر بدايتها، المستويات مش موثوقة.',
    ],
    en: [
      'Optimal trade entry: the 62% to 79% retracement of an impulse, the best risk location with the move.',
      'A rectangle between the 62% and 79% levels of the range.',
      'Measured on the last leg between a confirmed high and low, at 0.62 and 0.79 of its length.',
      'If the leg is not clean, or price breaks its origin, the levels cannot be trusted.',
    ],
  },
  RANGE: {
    ar: [
      'المدى اللي بنشتغل جواه من آخر قمة مؤكدة لآخر قاع مؤكد، ومنتصفه التوازن: فوقه premium وتحته discount.',
      'ثلاثة خطوط: PREMIUM عند القمة، EQUILIBRIUM 0.5 في النص، DISCOUNT عند القاع.',
      'آخر قمة وآخر قاع مؤكدين على نفس إطار الشارت المعروض.',
      'مع أي قمة أو قاع جديد المدى بيتحرك، ومستوياته بتتغير معاه.',
    ],
    en: [
      'The dealing range between the last confirmed high and low; its midpoint is equilibrium, above it premium and below it discount.',
      'Three lines: PREMIUM at the high, EQUILIBRIUM 0.5 in the middle, DISCOUNT at the low.',
      'The last confirmed swing high and swing low on the timeframe on screen.',
      'A new swing moves the range, and every level with it.',
    ],
  },
  KZ: {
    ar: [
      'نوافذ الوقت اللي المؤسسات بتشتغل فيها. نوافذ ICT الأصلية (آسيا ولندن ونيويورك) كلها بره ساعات البورصة المصرية.',
      'ثلاثة أشرطة رأسية على جلسة اليوم: الافتتاح، المنتصف، الإغلاق.',
      'بنقسم آخر جلسة في شموع 15 دقيقة لثلاث نوافذ متساوية.',
      'دي نوافذ جلسة البورصة المصرية مش killzones ICT الأصلية، فاستخدمها كتوقيت مش كإشارة.',
    ],
    en: [
      'The windows where institutional volume concentrates. ICT’s own killzones (Asia, London, New York) all fall outside EGX hours.',
      'Three vertical bands over the session: open, middle, close.',
      'The last session of 15-minute bars is split into three equal windows.',
      'These are EGX session windows, not ICT killzones, so read them as timing, never as a signal.',
    ],
  },
  PO3: {
    ar: [
      'Power of 3: الجلسة بتتكوّن من تجميع، بعدين تلاعب ضد الاتجاه الحقيقي، بعدين توزيع.',
      'ثلاثة ليبلات على الجلسة: ACC عند الافتتاح، MANIP عند الطرف المعاكس، DIST عند الإغلاق.',
      'من شموع 15 دقيقة لآخر جلسة: اتجاه الإغلاق، وأقصى طرف عكسه السعر في الجلسة.',
      'لو الجلسة عديمة الاتجاه (الإغلاق قريب من الافتتاح)، التقسيم بيفقد معناه.',
    ],
    en: [
      'Power of three: a session forms by accumulating, manipulating against the real direction, then distributing.',
      'Three labels on the session: ACC at the open, MANIP at the opposite extreme, DIST at the close.',
      'From the last session of 15-minute bars: the close direction, and the extreme price ran against it.',
      'A directionless session, closing near its open, makes the split meaningless.',
    ],
  },
  JUDAS: {
    ar: [
      'Judas Swing: الحركة الكاذبة في أول الجلسة ضد اتجاه اليوم الحقيقي، بتفخ اللي بيدخل بدري.',
      'ليبل JUDAS عند الطرف الكاذب.',
      'أول ربع الجلسة: لو السعر عمل طرف ضد اتجاه إغلاق الجلسة وعدّى سعر الافتتاح.',
      'لو الحركة الأولى كانت في اتجاه اليوم، مفيش Judas.',
    ],
    en: [
      'A Judas swing: the false move early in the session against the day’s real direction, trapping early entries.',
      'A JUDAS label at the false extreme.',
      'The first quarter of the session: an extreme against the close direction, past the session open.',
      'If the first move went with the day, there is no Judas swing.',
    ],
  },
  BIAS: {
    ar: [
      'الانحياز اليومي وهدف السيولة: اتجاه اليوم والمستوى اللي السعر بيتجه له.',
      'سطر مكتوب تحت الشارت، مفيش رسم على الشارت نفسه.',
      'من اتجاه الهيكل، وموقع السعر من منتصف المدى، وأقرب قمة أو قاع لسه ما اتكسرتش.',
      'دي قراءة تعليمية مش توقع، وبتتغير مع أي كسر جديد.',
    ],
    en: [
      'Daily bias and the draw on liquidity: the day’s direction and the level price is reaching for.',
      'A written line under the chart; nothing is drawn on the chart itself.',
      'From the structure trend, where price sits in the range, and the nearest unbroken swing.',
      'It is an educational read, not a forecast, and any new break changes it.',
    ],
  },
  SMT: {
    ar: [
      'تباعد SMT: سهمين مترابطين، واحد بيعمل قمة أعلى والتاني بيفشل، فالمستوى اترفض.',
      'ليبل SMT عند القمة أو القاع اللي فيه التباعد.',
      'بنقارن آخر 60 شمعة للسهم بسهم المقارنة اللي تكتبه، ومكان آخر قمة أو قاع في كل واحد.',
      'لو السهمين مش مترابطين فعلاً (نفس القطاع أو المؤشر)، التباعد مش ذو معنى.',
    ],
    en: [
      'SMT divergence: two correlated stocks where one makes a higher high and the other fails, so the level was rejected.',
      'An SMT label at the high or low carrying the divergence.',
      'The last 60 bars of the stock and of the comparison ticker you type are compared on the position of their latest high or low.',
      'If the two are not really correlated (same sector or index), the divergence means nothing.',
    ],
  },
}

// Combined entries used by the settings panel, where one switch covers both sides of the same idea.
TITLES.EQ = ['قمم وقيعان متساوية (برك سيولة)', 'Equal highs and lows (liquidity pools)']
DOCS.EQ = {
  ar: [
    'قمم متساوية أو قيعان متساوية: وقفات المتداولين متكدسة فوقهم أو تحتهم، والسعر بيتجه ليهم عشان ياخدهم.',
    'خط عند المستوى المتساوي ومعه ليبل EQH للقمم أو EQL للقيعان.',
    'قمتين أو قاعين الفرق بينهم أقل من تسامح×ATR (من الإعدادات) ومفيش قمة أعلى أو قاع أقل بينهم.',
    'لو السعر عدّى المستوى وقفل برّه، البركة اتكنست ومبقاش فيه سيولة معلقة عنده.',
  ],
  en: [
    'Equal highs or equal lows: resting stops cluster above or below them and price is drawn there to take them.',
    'A line at the equal level labelled EQH for highs or EQL for lows.',
    'Two highs or lows within a tolerance of ATR (from the settings) with no higher high or lower low between them.',
    'Once price closes beyond the level the pool is spent and no liquidity rests there any more.',
  ],
}
TITLES.PD = ['أعلى وأدنى الجلسة السابقة PDH / PDL', 'Previous session high and low (PDH / PDL)']
DOCS.PD = {
  ar: [
    'أعلى وأدنى سعر في الجلسة السابقة: أهم مستويين سيولة في اليوم.',
    'خطين أفقيين متقطعين عند المستويين، ممتدين لليمين.',
    'من أعلى وأدنى شمعة في آخر جلسة تداول كاملة في السلسلة المعروضة.',
    'الجلسة الجارية نفسها مش بتستخدم في الحساب، حتى لو السعر عدّى مستواها.',
  ],
  en: [
    'The previous session high and low: the two most watched liquidity levels of the day.',
    'Two dashed horizontal lines at those levels, extended right.',
    'From the highest and lowest bar of the last complete session in the series on screen.',
    'The running session is never used in the calculation, even when price trades past its own extremes.',
  ],
}
TITLES.PW = ['أعلى وأدنى الأسبوع السابق PWH / PWL', 'Previous week high and low (PWH / PWL)']
DOCS.PW = {
  ar: [
    'أعلى وأدنى سعر في الأسبوع السابق: مستويين سيولة أوسع من اليومي.',
    'خطين أفقيين متقطعين عند المستويين.',
    'من أعلى وأدنى شمعة في آخر أسبوع تداول كامل (الأسبوع عندنا من السبت للخميس).',
    'الأسبوع اللي لسه مكملش مش بيتحسب؛ بنستخدم اللي قبله.',
  ],
  en: [
    'The previous week high and low: wider liquidity levels than the daily ones.',
    'Two dashed horizontal lines at those levels.',
    'From the highest and lowest bar of the last complete trading week (Saturday to Thursday here).',
    'A week still running is never used; the one before it is.',
  ],
}
