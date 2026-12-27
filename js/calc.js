/* HR 試算本 — 計算核心（不碰畫面，可單獨測試）
 * 規則依據與查證日期見 README.md。金額一律依「不得低於法定標準」採不足 1 元進位，另有註明者除外。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Calc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DAY = 86400000;
  const NEW_RULE = '2027-01-01';

  /* ---------- 日期 ---------- */
  const toT = iso => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const toISO = t => new Date(t).toISOString().slice(0, 10);
  const addDays = (iso, n) => toISO(toT(iso) + n * DAY);
  const daysBetween = (a, b) => Math.round((toT(b) - toT(a)) / DAY);
  // 滿 n 個月的「次一起算日」。無相當日者以月末日為期間末日（民法 §121），故次日為下月 1 日。
  function addMonths(iso, n) {
    const [y, m, d] = iso.split('-').map(Number);
    const t = Date.UTC(y, m - 1 + n, d);
    const want = ((m - 1 + n) % 12 + 12) % 12;
    const r = new Date(t);
    return r.getUTCMonth() === want ? toISO(t) : toISO(Date.UTC(y, m + n, 1));
  }
  // [start, endExclusive) 的年、月、日
  function span(start, endEx) {
    let k = Math.max(0, Math.floor(daysBetween(start, endEx) / 31) - 1);
    while (addMonths(start, k + 1) <= endEx) k++;
    if (endEx <= start) return { y: 0, m: 0, d: 0, months: 0 };
    return { y: Math.floor(k / 12), m: k % 12, d: daysBetween(addMonths(start, k), endEx), months: k };
  }
  const valid = iso => /^\d{4}-\d{2}-\d{2}$/.test(iso || '') && !isNaN(toT(iso)) && toISO(toT(iso)) === iso && iso >= '1930-01-01' && iso <= '2120-12-31';
  const ceil = x => Math.max(0, Math.ceil(x - 1e-6));

  /* ---------- 最低工資 ---------- */
  const minWage = iso => iso >= NEW_RULE ? { month: 30900, hour: 205 } : { month: 29500, hour: 196 };

  /* ---------- 特別休假（勞基法 §38） ---------- */
  function annualDays(months) {
    if (months < 6) return 0;
    if (months < 12) return 3;
    if (months < 24) return 7;
    if (months < 36) return 10;
    if (months < 60) return 14;
    if (months < 120) return 15;
    return Math.min(30, 15 + Math.floor(months / 12) - 9);
  }
  // 第 0 期為滿 6 個月到滿 1 年；第 k 期為滿 k 年到滿 k+1 年
  function cycle(hire, k) {
    const from = addMonths(hire, k === 0 ? 6 : k * 12), next = addMonths(hire, (k + 1) * 12);
    return { k, from, to: addDays(next, -1), next, days: annualDays(k === 0 ? 6 : k * 12) };
  }
  function annualLeave(hire, asOf) {
    const s = span(hire, asOf);
    const cur = s.months < 6 ? null : cycle(hire, s.y);
    const nxt = cur ? cycle(hire, s.y + 1) : cycle(hire, 0);
    return { service: s, current: cur, next: nxt };
  }
  // 曆年制比例：各期天數按落在該年度的日數比例換算
  function calendarLeave(hire, year) {
    const a = `${year}-01-01`, b = `${year + 1}-01-01`, parts = [];
    for (let k = Math.max(0, year - +hire.slice(0, 4) - 2); k < 90; k++) {
      const c = cycle(hire, k);
      if (c.from >= b) break;
      const from = c.from > a ? c.from : a, to = c.next < b ? c.next : b;
      if (to <= from) continue;
      parts.push({ from, to: addDays(to, -1), full: c.days, len: daysBetween(c.from, c.next), used: daysBetween(from, to), days: c.days * daysBetween(from, to) / daysBetween(c.from, c.next) });
    }
    return { year, parts, total: parts.reduce((x, p) => x + p.days, 0) };
  }
  const unusedPay = (monthly, days) => ceil(monthly / 30 * days);

  /* ---------- 加班費（勞基法 §24、§39、§40） ---------- */
  // thirds：倍數以「三分之幾」表示，避免 1/3 的小數誤差
  function overtime(type, hours, payType, wage) {
    const segs = [], push = (from, to, thirds, flat) => { if (to > from) segs.push({ from, to, hours: to - from, thirds, flat: !!flat }); };
    const cut = (a, b, th) => push(a, Math.min(b, hours), th);
    if (type === 'weekday') { cut(0, 2, 4); cut(2, 4, 5); }
    else if (type === 'rest') { cut(0, 2, 4); cut(2, 8, 5); cut(8, 12, 8); }
    else {
      const first = Math.min(8, hours);
      // 月薪制：不滿 8 小時也加發一日工資；時薪制：依出勤時數加倍
      if (hours > 0) push(0, first, payType === 'month' ? 3 : 6, payType === 'month');
      if (type === 'holiday') { cut(8, 10, 4); cut(10, 12, 5); } else cut(8, 12, 6);
    }
    const units = segs.reduce((x, s) => x + (s.flat ? 24 : s.hours * s.thirds), 0);
    const base = payType === 'month' ? wage / 240 : wage;
    segs.forEach(s => { s.amount = base * (s.flat ? 24 : s.hours * s.thirds) / 3; });
    const exact = payType === 'month' ? wage * units / 720 : wage * units / 3;
    const counted = type === 'weekday' || type === 'rest' ? hours : type === 'holiday' ? Math.max(0, hours - 8) : 0;
    return { segs, base, exact, amount: ceil(exact), counted };
  }

  /* ---------- 預告與資遣（勞基法 §16、§17；勞退條例 §11、§12） ---------- */
  const noticeDays = months => months < 3 ? 0 : months < 12 ? 10 : months < 36 ? 20 : 30;
  function severance({ hire, last, avg, switchDate }) {
    const endEx = addDays(last, 1), total = span(hire, endEx);
    const sw = !switchDate || switchDate < hire ? hire : switchDate > endEx ? endEx : switchDate;
    const oldS = span(hire, sw), newS = span(sw, endEx);
    const oldMonths = oldS.months + (oldS.d > 0 ? 1 : 0);
    const oldBase = oldMonths / 12;
    const newRaw = (newS.y + (newS.m + newS.d / 30) / 12) / 2, newBase = Math.min(6, newRaw);
    const n = noticeDays(total.months);
    return { total, oldS, newS, oldMonths, oldBase, newBase, capped: newRaw > 6, oldPay: ceil(avg * oldBase), newPay: ceil(avg * newBase), pay: ceil(avg * oldBase) + ceil(avg * newBase), notice: n, noticeBy: n ? addDays(last, -n) : null };
  }

  /* ---------- 舊制退休金（勞基法 §53–§55） ---------- */
  function oldPension({ hire, retire, birth, avg, switchDate, injury }) {
    const endEx = addDays(retire, 1), total = span(hire, endEx);
    const sw = !switchDate || switchDate > endEx ? endEx : switchDate < hire ? hire : switchDate;
    const s = span(hire, sw);
    const rest = s.m * 31 + s.d;
    const years = s.y + (rest === 0 ? 0 : s.m >= 6 ? 1 : 0.5);
    const raw = years <= 15 ? years * 2 : 30 + (years - 15), base = Math.min(45, raw);
    const age = span(birth, endEx).y;
    const rules = [
      { t: '工作 15 年以上且年滿 55 歲', ok: total.y >= 15 && age >= 55 },
      { t: '工作 25 年以上', ok: total.y >= 25 },
      { t: '工作 10 年以上且年滿 60 歲', ok: total.y >= 10 && age >= 60 }
    ];
    const cand = [
      [addMonths(hire, 180), addMonths(birth, 660)], [addMonths(hire, 300)], [addMonths(hire, 120), addMonths(birth, 720)]
    ].map(a => a.sort().pop()).sort();
    return { total, old: s, years, raw, base, capped: raw > 45, age, rules, eligible: rules.some(r => r.ok), forced: age >= 65, earliest: cand[0], pay: ceil(avg * base * (injury ? 1.2 : 1)) };
  }

  /* ---------- 新制勞退（勞退條例 §14、§23、§24） ---------- */
  // 116/1/1 生效月提繳分級表，62 級
  const PENSION_GRADES = [1500, 3000, 4500, 6000, 7500, 8700, 9900, 11100, 12540, 13500, 15840, 16500, 17280, 17880, 19047, 20008, 21009, 22000, 23100, 24000, 25250, 26400, 27600, 28590, 29500, 30900, 31800, 33300, 34800, 36300, 38200, 40100, 42000, 43900, 45800, 48200, 50600, 53000, 55400, 57800, 60800, 63800, 66800, 69800, 72800, 76500, 80200, 83900, 87600, 92100, 96600, 101100, 105600, 110100, 115500, 120900, 126300, 131700, 137100, 142500, 147900, 150000];
  const pensionGrade = w => PENSION_GRADES.find(g => w <= g) || 150000;
  // 111 年全國簡易生命表平均餘命（60–85 歲），計至整數四捨五入；113/4/1 起適用
  const LIFE = [23.47, 22.65, 21.83, 21.02, 20.21, 19.41, 18.62, 17.84, 17.06, 16.30, 15.55, 14.82, 14.10, 13.39, 12.70, 12.02, 11.35, 10.70, 10.06, 9.44, 8.82, 8.21, 7.62, 7.03, 6.44, 5.85];
  const PENSION_RATE = 0.011473;
  const lifeYears = age => Math.round(LIFE[Math.min(25, Math.max(0, Math.floor(age) - 60))]);
  function annuityFactor(T, i = PENSION_RATE) {
    const m = Math.pow(1 + i, 1 / 12);
    return (1 - Math.pow(1 + i, -T)) / (12 * (m - 1)) * m;
  }
  function newPension({ balance, wage, selfRate, months, rate, paidMonths, claimAge }) {
    const grade = pensionGrade(wage), er = Math.round(grade * 0.06), self = Math.round(grade * selfRate / 100);
    const g = Math.pow(1 + rate / 100, 1 / 12);
    let acc = balance;
    for (let k = 0; k < months; k++) acc = acc * g + er + self;
    const T = lifeYears(claimAge), f = annuityFactor(T), service = paidMonths + months;
    const principal = balance + (er + self) * months;
    return { grade, er, self, total: Math.round(acc), principal, gain: Math.round(acc - principal), T, factor: f, monthly: ceil(acc / f / 12), service, canMonthly: service >= 180 };
  }

  /* ---------- 勞保老年給付（勞保條例 §19、§58–§59） ---------- */
  const INS_MAX = 45800;
  const legalAge = birthYear => Math.min(65, Math.max(60, birthYear - 1957 + 60));
  const lumpUnits = y => y <= 15 ? y : 15 + (y - 15) * 2;
  function laborInsurance({ birth, claim, avg60, avg36, insMonths, pre2009, sameUnit25, female }) {
    const by = +birth.slice(0, 4), la = legalAge(by), legalDate = addMonths(birth, la * 12);
    const a = span(birth, claim), years = insMonths / 12;
    const diff = claim >= legalDate ? span(legalDate, claim).months : -(() => { const s = span(claim, legalDate); return s.months + (s.d > 0 ? 1 : 0); })();
    const adj = Math.max(-0.2, Math.min(0.2, diff / 12 * 0.04));
    const A = avg60 * years * 0.00775 + 3000, B = avg60 * years * 0.0155;
    const annuity = { ok: insMonths >= 180 && diff >= -60, A, B, use: A >= B ? 'A' : 'B', adj, diff, monthly: Math.round(Math.max(A, B) * (1 + adj)), earliest: addMonths(birth, (la - 5) * 12) };
    // 60 歲後年資（假設持續加保到請領），最多採計 5 年
    const post = Math.min(insMonths, claim > addMonths(birth, 720) ? span(addMonths(birth, 720), claim).months : 0);
    const pre = insMonths - post, postC = Math.min(60, post);
    const single = { ok: insMonths < 180 && insMonths > 0 && claim >= legalDate, units: (pre + postC) / 12, pay: Math.round(avg60 * (pre + postC) / 12) };
    const uPre = Math.min(45, lumpUnits(pre / 12));
    const units = Math.min(50, uPre + lumpUnits((pre + postC) / 12) - lumpUnits(pre / 12));
    const conds = [
      { t: '年資滿 1 年，年滿 60 歲（女性 55 歲）', ok: insMonths >= 12 && a.y >= (female ? 55 : 60) },
      { t: '年資滿 15 年，年滿 55 歲', ok: insMonths >= 180 && a.y >= 55 },
      { t: '同一投保單位年資滿 25 年', ok: !!sameUnit25 && insMonths >= 300 },
      { t: '年資滿 25 年，年滿 50 歲', ok: insMonths >= 300 && a.y >= 50 }
    ];
    const lump = { ok: !!pre2009 && conds.some(c => c.ok), conds, units, pay: Math.round(avg36 * units) };
    const breakeven = annuity.ok && lump.ok && annuity.monthly > 0 ? Math.ceil(lump.pay / annuity.monthly) : null;
    return { legalAge: la, legalDate, age: a, annuity, single, lump, breakeven, post, postC };
  }

  /* ---------- 產假與陪產（性平法 §15、施行細則 §6–§7、勞動部問答） ---------- */
  const MAT = { birth: [56, 98], m3: [28, 28], m2: [7, 14], m1: [5, 10] };
  function maternity({ kind, start, hire, checkupLeft }) {
    const [o, n] = MAT[kind], oldEnd = addDays(start, o - 1);
    // 新制上路當天假期仍在進行（含最後一天）即適用新制
    const isNew = oldEnd >= NEW_RULE, days = isNew ? n : o, end = addDays(start, days - 1);
    const r = { isNew, crossed: isNew && start < NEW_RULE, days, end, back: addDays(end, 1), oldEnd, extra: [] };
    if (kind === 'birth' && isNew) { r.forcedEnd = addDays(start, 55); r.earlyBack = addDays(start, 56); r.earlyApply = addDays(r.earlyBack, -10); }
    if (kind === 'birth' && isNew && checkupLeft > 0) {
      let d = r.back;
      while (r.extra.length < Math.min(7, checkupLeft)) { const w = new Date(toT(d)).getUTCDay(); if (w && w < 6) r.extra.push(d); d = addDays(d, 1); }
      r.back = d;
    }
    { let d = r.back; while ([0, 6].includes(new Date(toT(d)).getUTCDay())) d = addDays(d, 1); r.backWork = d; }
    if (hire) { r.sixMonths = addMonths(hire, 6); r.full = start >= r.sixMonths; }
    return r;
  }
  function paternity(birthDate) {
    // 舊制 15 日期間於新制上路日仍未屆滿者，適用新制 14 日與 60 日期間
    const isNew = addDays(birthDate, 14) >= NEW_RULE, w = isNew ? 60 : 15;
    return { isNew, days: isNew ? 14 : 7, window: w, first: addDays(birthDate, -(w - 1)), last: addDays(birthDate, w - 1) };
  }
  function parental({ child, hire, usedMonths, usedCareDays, asOf }) {
    const isNew = asOf >= NEW_RULE, limitAge = isNew ? 9 : 3;
    const start = hire && addMonths(hire, 6) > child ? addMonths(hire, 6) : child;
    const lastDay = addDays(addMonths(child, limitAge * 12), -1);
    const leftDays = Math.max(0, 730 - Math.round(usedMonths * 365 / 12) - (usedCareDays || 0));
    const under3 = asOf < addMonths(child, 36), cap = isNew ? 60 : 30;
    const care = Math.max(0, Math.min(cap - (usedCareDays || 0), leftDays));
    return { isNew, start, lastDay, open: asOf <= lastDay && leftDays > 0, leftMonths: Math.max(0, 24 - usedMonths), care: asOf <= lastDay ? care : 0, careNow: asOf > lastDay ? 0 : isNew && under3 ? Math.max(0, Math.min(care, 30 - (usedCareDays || 0))) : care, under3, turn3: addMonths(child, 36), eligible: asOf >= start };
  }

  /* ---------- 請假扣薪 ---------- */
  function leaveDeduct({ monthly, days, pay, usedHalf }) {
    const d = monthly / 30;
    if (pay === 'none') return { deduct: d * days, half: 0, none: days };
    const half = Math.max(0, Math.min(days, 30 - (usedHalf || 0)));
    return { deduct: d * half / 2 + d * (days - half), half, none: days - half };
  }

  return { NEW_RULE, toISO, toT, addDays, addMonths, daysBetween, span, valid, minWage, annualDays, cycle, annualLeave, calendarLeave, unusedPay, overtime, noticeDays, severance, oldPension, pensionGrade, PENSION_GRADES, PENSION_RATE, lifeYears, annuityFactor, newPension, INS_MAX, legalAge, laborInsurance, maternity, paternity, parental, leaveDeduct };
});
