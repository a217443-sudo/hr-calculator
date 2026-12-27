(function () {
  'use strict';
  const C = Calc, { LAW, CATS, LEAVES } = Leaves, $ = (s, r) => (r || document).querySelector(s);
  const now = new Date(), TODAY = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const KEY = 'hr-calc-v1';
  /* 輸入只留在這次開啟期間，關閉即清除（薪資屬個資） */
  let S = {}; try { S = JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch (e) { }
  const DEF = { rule: TODAY >= C.NEW_RULE ? 'n' : 'o', cat: 'all', q: '', kind: 'birth', left: '0', asOf: TODAY, system: 'anniv', day: 'weekday', otH: { weekday: 2, rest: 8, holiday: 8, regular: 8 }, payType: 'month', ot: [], exit: 'severance', self: '0', rate: '3', last: TODAY, sick: '0' };
  const g = k => S[k] !== undefined ? S[k] : DEF[k] !== undefined ? DEF[k] : '';
  const set = (k, v) => { S[k] = v; try { sessionStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } };
  const num = k => { const v = parseFloat(String(g(k)).replace(/,/g, '')); return isFinite(v) && v >= 0 ? v : 0; };
  const has = k => String(g(k)).trim() !== '';
  const date = k => C.valid(g(k)) ? g(k) : null;
  const n0 = v => Math.round(v).toLocaleString('en-US');
  const n2 = v => (Math.round(v * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
  const fd = iso => { const [y, m, d] = iso.split('-').map(Number); return `${y}/${m}/${d}（${'日一二三四五六'[new Date(C.toT(iso)).getUTCDay()]}）`; };
  const fs = iso => iso.split('-').map(Number).join('/');
  const ymd = s => [s.y && s.y + ' 年', s.m && s.m + ' 個月', s.d && s.d + ' 天'].filter(Boolean).join(' ') || '0 天';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---------- 元件 ---------- */
  const F = {
    date: (k, label, hint) => `<div class="f" data-f="${k}"><label for="${k}">${label}</label><div class="in"><input type="date" id="${k}" data-k="${k}" min="1930-01-01" max="2120-12-31" value="${g(k)}"></div>${hint ? `<p class="hint">${hint}</p>` : ''}<p class="warn" data-w="${k}" hidden></p></div>`,
    money: (k, label, hint, unit) => `<div class="f" data-f="${k}"><label for="${k}">${label}</label><div class="in"><input type="text" inputmode="numeric" autocomplete="off" id="${k}" data-k="${k}" data-money value="${esc(g(k))}" placeholder="0"><span>${unit || '元'}</span></div>${hint ? `<p class="hint">${hint}</p>` : ''}<p class="warn" data-w="${k}" hidden></p></div>`,
    num: (k, label, unit, hint) => `<div class="f" data-f="${k}"><label for="${k}">${label}</label><div class="in"><input type="text" inputmode="decimal" autocomplete="off" id="${k}" data-k="${k}" data-num value="${esc(g(k))}" placeholder="0"><span>${unit}</span></div>${hint ? `<p class="hint">${hint}</p>` : ''}<p class="warn" data-w="${k}" hidden></p></div>`,
    seg: (k, label, opts) => `<div class="f" data-f="${k}">${label ? `<div class="lab" id="l-${k}">${label}</div>` : ''}<div class="seg" role="group" ${label ? `aria-labelledby="l-${k}"` : ''}>${opts.map(([v, t]) => `<button type="button" data-seg="${k}" data-v="${v}" aria-pressed="${g(k) === v}">${t}</button>`).join('')}</div></div>`,
    check: (k, label) => `<label class="chk" data-f="${k}"><input type="checkbox" id="${k}" data-k="${k}" ${g(k) ? 'checked' : ''}><span>${label}</span></label>`
  };
  const card = ({ t, v, u, s, rows, acts }) => `<section class="card" aria-live="polite"><div class="t">${t}</div><div class="v">${v}${u ? `<small>${u}</small>` : ''}</div>${s ? `<div class="s">${s}</div>` : ''}${rows && rows.length ? `<dl>${rows.map(([a, b, c]) => `<div><dt>${a}</dt><dd>${b}${c ? `<small>${c}</small>` : ''}</dd></div>`).join('')}</dl>` : ''}<div class="acts">${acts || ''}<button type="button" data-act="copy">複製結果</button></div></section>`;
  const wait = t => `<div class="wait">${t}</div>`;
  const note = (t, alert) => `<p class="note${alert ? ' alert' : ''}">${t}</p>`;
  const warn = (k, t) => { const e = $(`[data-w="${k}"]`); if (e) { e.hidden = !t; e.textContent = t || ''; } };
  const show = (k, on) => { const e = $(`[data-f="${k}"]`); if (e) e.hidden = !on; };
  const src = arr => `<div class="src">${arr.map(([k, a]) => `<a href="${LAW[k][1]}" target="_blank" rel="noopener">${LAW[k][0]}${a ? ' ' + a : ''}</a>`).join('')}</div>`;
  const wageHint = '填約定月薪，含全勤、職務、伙食等每月固定給付，不含加班費。';
  const avgHint = '離職前 6 個月工資總額 ÷ 6，含加班費與獎金等工資項目。';

  /* ---------- 假別 ---------- */
  const PAY = { full: '全薪', half: '半薪', none: '無薪', mix: '依情形' };
  const cur = (l, r) => (r === 'n' && l.n) || l.o;
  const payTag = l => `<span class="pay ${l.pay}"><i></i>${l.payText || PAY[l.pay]}</span>`;
  function leaveList() {
    const r = g('rule'), q = g('q').trim(), cat = g('cat');
    const hit = LEAVES.filter(l => q ? (l.name + l.kw).includes(q) : cat === 'all' || cat === 'new' && l.n || l.cat === cat);
    if (!hit.length) return `<div class="empty">找不到「${esc(q)}」。<br>試試「病假」「產假」「留停」。</div>`;
    return CATS.map(([c, t]) => {
      const ls = hit.filter(l => l.cat === c); if (!ls.length) return '';
      return `<h3 class="grp">${t}</h3><ul class="list">${ls.map(l => { const d = cur(l, r); return `<li><button class="row" type="button" data-leave="${l.id}"><span><b>${l.id === 'parental' && r === 'o' ? '育嬰留職停薪' : l.id === 'childcare' && r === 'o' ? '單日育嬰留停' : l.name}${r === 'n' && l.n ? '<em class="new" style="font-style:normal">新制</em>' : ''}</b>${payTag(l)}</span><span class="big">${d.big || d.days}${d.sub ? `<small>${d.sub === '單日育嬰留停' ? '子女滿 3 歲前' : d.sub}</small>` : ''}</span><svg viewBox="0 0 16 16"><path d="m6 3 5 5-5 5"/></svg></button></li>`; }).join('')}</ul>`;
    }).join('');
  }
  function leaveSheet(id) {
    const l = LEAVES.find(x => x.id === id), r = g('rule'), d = cur(l, r), rows = [...(l.rows || []), ...((r === 'n' ? l.nrows : l.orows) || [])];
    const table = l.table;
    const tool = { baby: ['baby', '用日期試算'], annual: ['annual', '試算特休天數'] }[l.tool];
    sheet(l.id === 'parental' && r === 'o' ? '育嬰留職停薪' : l.id === 'childcare' && r === 'o' ? '單日育嬰留停' : l.name, `
      <div class="hero"><strong>${d.days}</strong><span>${d.sub && d.sub !== '單日育嬰留停' ? d.sub : ''}</span><span style="flex-basis:100%">${payTag(l)}</span></div>
      ${l.n ? `<p class="was">${r === 'n' ? `2026 年底前是 ${l.o.days}${l.o.sub && !/日$|單日/.test(l.o.sub) ? '（' + l.o.sub + '）' : ''}，2027/1/1 起改為 ${l.n.days}${l.n.sub && !/日$/.test(l.n.sub) ? '（' + l.n.sub + '）' : ''}。` : `2027/1/1 起改為 ${l.n.days}${l.n.sub && !/日$/.test(l.n.sub) ? '（' + l.n.sub + '）' : ''}。`}</p>` : ''}
      ${table ? `<table class="txt" style="margin-top:12px"><thead><tr>${table.head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${table.body.map(b => `<tr>${b.map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table>` : ''}
      <dl class="facts">${rows.concat(l.hr ? [['雇主注意', l.hr]] : []).map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>
      ${tool ? `<button class="go" type="button" data-goto="${tool[0]}">${tool[1]}</button>` : ''}
      ${l.calc ? `<div class="box" data-deduct="${l.calc}"><h3>扣薪試算</h3><div class="form" style="padding:0;border:0">${F.money('dWage', '月薪')}<div class="two">${F.num('dDays', '請假', g('dUnit') === 'h' ? '小時' : '天')}${F.seg('dUnit', '', [['d', '天'], ['h', '小時']])}</div>${l.calc === 'half' ? F.num('dUsed', '今年已請的半薪病假', '天', '選填。半薪上限一年 30 日。') : ''}</div><div id="dOut"></div></div>` : ''}
      <h3 class="grp">法規依據</h3>${src(l.law)}`);
    if (l.calc) { if (!S.dUnit) set('dUnit', 'd'); deduct(); }
  }
  function deduct() {
    const box = $('[data-deduct]'); if (!box) return;
    const days = g('dUnit') === 'h' ? num('dDays') / 8 : num('dDays'), w = num('dWage');
    box.querySelectorAll('[data-seg=dUnit]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === (g('dUnit') || 'd')));
    const u = $('[data-f=dDays] .in span'); if (u) u.textContent = g('dUnit') === 'h' ? '小時' : '天';
    const out = $('#dOut');
    if (!w || !days) { out.innerHTML = wait('輸入月薪與請假長度'); return; }
    const r = C.leaveDeduct({ monthly: w, days, pay: box.dataset.deduct, usedHalf: num('dUsed') });
    out.innerHTML = card({ t: '最多可扣', v: n0(Math.floor(r.deduct + 1e-6)), u: '元', rows: [['1 日工資', n2(w / 30) + ' 元', '月薪 ÷ 30'], ...(r.half ? [['扣半薪', n2(r.half) + ' 天']] : []), ...(r.none ? [['扣全薪', n2(r.none) + ' 天']] : [])] });
  }

  /* ---------- 畫面 ---------- */
  const V = {
    leave: {
      html: () => `<h2>假別查詢</h2><p class="lead">天數、給薪、證明與法條，點開看細節。</p>
        ${F.seg('rule', '', [['o', '2026 年底前'], ['n', '2027/1/1 起']])}
        <input class="search" type="search" id="q" data-k="q" aria-label="搜尋假別" placeholder="搜尋，例如：懷孕、留停、開刀" value="${esc(g('q'))}">
        <div class="chips">${[['all', '全部'], ['new', '2027 有變'], ...CATS].map(([v, t]) => `<button type="button" data-seg="cat" data-v="${v}" aria-pressed="${g('cat') === v}">${t}</button>`).join('')}</div><div id="out"></div>`,
      run: () => { $('.chips').hidden = !!g('q').trim(); $('#out').innerHTML = leaveList(); }
    },
    baby: {
      html: () => `<h2>懷孕到育兒時程</h2><p class="lead">填一個日期，排出產假、陪產與育兒的起訖日。</p><div class="form">
        <div class="f"><label for="kind">情形</label><div class="in"><select id="kind" data-k="kind" style="flex:1;border:0;background:var(--field);height:48px;padding:0 12px;font-size:18px;outline:none;width:100%">${[['birth', '分娩'], ['m3', '流產，懷孕 3 個月以上'], ['m2', '流產，2 個月以上未滿 3 個月'], ['m1', '流產，未滿 2 個月']].map(([v, t]) => `<option value="${v}" ${g('kind') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div></div>
        ${F.date('born', '產假起始日', '通常是分娩日，還沒生可填預產期。')}${F.date('hireB', '到職日', '選填，用來判斷全薪或半薪。')}${F.num('left', '還沒請的產檢假', '日')}</div><div id="out"></div>
        <h2>育兒留停與育兒假</h2><p class="lead">看還能請到哪一天、剩多少額度。</p><div class="form">${F.date('child', '子女出生日')}${F.date('hireC', '到職日', '選填，任職滿 6 個月才能申請。')}<div class="two">${F.num('usedM', '已請留停', '個月')}${F.num('usedD', '已請育兒假', '日')}</div><p class="hint" style="margin:-8px 0 0;font-size:14px;color:var(--mute)">2026 年以前的單日育嬰留停，請折算成月填在「已請留停」。</p></div><div id="out2"></div>`,
      run: () => {
        const kind = g('kind'), birth = kind === 'birth', b = date('born'), h = date('hireB');
        show('left', birth); warn('hireB', b && h && h > b ? '到職日晚於產假起始日。' : '');
        $('[data-f=born] label').textContent = birth ? '產假起始日' : '流產日';
        $('[data-f=born] .hint').hidden = !birth;
        const out = $('#out');
        if (!b) out.innerHTML = wait(birth ? '填入分娩日或預產期' : '填入流產日');
        else {
          const m = C.maternity({ kind, start: b, hire: h && h <= b ? h : null, checkupLeft: Math.floor(num('left')) }), p = C.paternity(b);
          const pay = !h || h > b ? '工資照給；到職未滿 6 個月減半' : m.full ? '工資照給' : '減半發給';
          const low = !m.isNew && (kind === 'm1' || kind === 'm2');
          const li = [[fd(b), birth ? '產假開始，依日曆連續計算' : '流產假開始，依日曆連續計算', 1]];
          if (m.forcedEnd) li.push([fd(m.earlyApply), '想在第 9 週第一天就回來上班，最晚這天提出'], [fd(m.forcedEnd), '前 8 週的最後一天，到這天為止都必須休假'], [fd(m.earlyBack), '最早可以提前銷假、回來上班的日期']);
          li.push([fd(m.end), `${birth ? '產假' : '流產假'}最後一天，共 ${m.days} 日`, 1]);
          if (m.extra.length) li.push([m.extra.length > 1 ? `${fs(m.extra[0])} 到 ${fs(m.extra[m.extra.length - 1])}` : fd(m.extra[0]), `接著給未請完的產檢假 ${m.extra.length} 日（以週一到週五計，遇國定假日順延）`]);
          li.push([fd(m.backWork), '回來上班（以週一到週五計）', 1]);
          out.innerHTML = card({ t: `${birth ? '產假' : '流產假'}${m.isNew ? '，2027 新制' : '，2026 規定'}`, v: m.days, u: '日', s: `${fs(b)} 到 ${fs(m.end)}`, rows: [['薪資', low ? '法律未規定給薪' : pay, low ? '可改請普通傷病假，半薪' : m.full === false ? `${fs(m.sixMonths)} 滿 6 個月，之後的給薪請向勞工局確認` : '']] })
            + (m.crossed ? note('2027/1/1 當天假期還在進行，適用新制，天數從原起始日算起。', 1) : '')
            + `<div class="box"><h3>時程</h3><ol class="line">${li.map(([a, t, hot]) => `<li class="${hot ? 'hot' : ''}"><b>${a}</b><span>${t}</span></li>`).join('')}</ol></div>`
            + (birth || p.isNew ? `<div class="box"><h3>配偶的陪產檢及陪產假 ${p.days} 日</h3><p>陪產要在含${birth ? '分娩' : '流產'}當日、合計 ${p.window} 日的期間內請。</p><table><tr><td>從當日起算，可請到</td><td>${fs(p.last)}</td></tr><tr><td>若要提前請，最早</td><td>${fs(p.first)}</td></tr></table>${note(`兩端不能同時用滿，前後加起來是 ${p.window} 日。陪產檢則在懷孕期間請，與陪產共用 ${p.days} 日。${p.isNew && b < C.NEW_RULE ? '2027 年前已請完 7 日的，不再增加。' : ''}`)}</div>` : '')
            + src([['xp', '§15'], ['qa1', ''], ['qa2', '']]);
        }
        const c = date('child'), hc = date('hireC'), o2 = $('#out2');
        warn('usedM', num('usedM') > 24 ? '法定額度最多 24 個月。' : ''); warn('usedD', num('usedD') > 60 ? '育兒假最多 60 日。' : '');
        if (!c) { o2.innerHTML = wait('填入子女出生日'); return; }
        const as = TODAY >= C.NEW_RULE ? TODAY : C.NEW_RULE, r = C.parental({ child: c, hire: hc, usedMonths: num('usedM'), usedCareDays: num('usedD'), asOf: c > as ? c : as });
        const total = r.leftMonths * 365 / 12 - num('usedD'), lm = Math.max(0, Math.floor(total / (365 / 12) + 1e-9)), ld = Math.max(0, Math.round(total - lm * 365 / 12));
        o2.innerHTML = !r.open ? card({ t: '依 2027 新制', v: '不能再請', s: as > r.lastDay ? `子女在 ${fs(C.addDays(r.lastDay, 1))} 滿 9 歲，已超過期限。` : '2 年額度已用完，可再與雇主協商優於法令的留停。' })
          : card({ t: '最晚可請到', v: fs(r.lastDay), s: '子女滿 9 歲的前一天', rows: [['留停剩餘額度', `約 ${lm} 個月${ld ? ` ${ld} 天` : ''}`, '育兒假也從這裡扣'], ['育兒假剩餘', `${r.care} 日`, r.under3 ? `滿 3 歲前（${fs(r.turn3)} 前）最多再用 ${r.careNow} 日` : ''], ['可開始申請', hc ? fs(r.start < C.NEW_RULE ? C.NEW_RULE : r.start) : '任職滿 6 個月後']] });
        o2.innerHTML += note('依 2027/1/1 起的規定計算。同時撫育兩個以上子女，留停期間要合併計算。') + src([['xp', '§16、§16-1'], ['qa2', '']]);
      }
    },
    annual: {
      html: () => `<h2>特休天數</h2><p class="lead">算目前幾天、哪天會增加，沒休完折多少錢。</p><div class="form">${F.date('hireA', '到職日')}${F.date('asOf', '計算基準日')}${F.seg('system', '公司給假方式', [['anniv', '週年制'], ['cal', '曆年制']])}</div><div id="out"></div>
        <h2>未休折現</h2><p class="lead">年度終結或離職時，沒休完的特休要發工資。</p><div class="form">${F.money('wageA', '最近一個月薪資', '正常工作時間的工資，不含加班費。')}${F.num('unused', '未休天數', '天')}</div><div id="out2"></div>`,
      run: () => {
        const h = date('hireA'), a = date('asOf') || TODAY, out = $('#out'); warn('hireA', h && h > a ? '到職日晚於基準日。' : '');
        if (!h || h > a) out.innerHTML = wait('填入到職日');
        else {
          const r = C.annualLeave(h, a), c = r.current, y0 = c ? c.k : 0;
          const rows = []; for (let k = Math.max(0, y0 - 1); k < y0 + 5; k++) rows.push(C.cycle(h, k));
          const tbl = `<div class="box"><h3>每年天數</h3><table><thead><tr><th>期間</th><th>年資</th><th>天數</th></tr></thead><tbody>${rows.map(x => `<tr class="${c && x.k === c.k ? 'cur' : ''}"><td>${fs(x.from)} 起</td><td>滿 ${x.k ? x.k + ' 年' : '6 個月'}</td><td>${x.days} 天</td></tr>`).join('')}</tbody></table></div>`;
          if (g('system') === 'cal') {
            const y = +a.slice(0, 4), q = C.calendarLeave(h, y);
            out.innerHTML = card({ t: `${y} 年曆年制比例`, v: n2(q.total), u: '天', s: `年資 ${ymd(r.service)}`, rows: q.parts.map(p => [`${fs(p.from).slice(5)} 到 ${fs(p.to).slice(5)}`, n2(p.days) + ' 天', `${p.full} 天 × ${p.used}/${p.len}`]) })
              + note('依日數比例換算。小數如何進位依公司規定，但離職或結算時，不得少於週年制應有的天數。') + tbl;
          } else out.innerHTML = (c ? card({ t: '目前這一期', v: c.days, u: '天', s: `${fs(c.from)} 到 ${fs(c.to)} 之間休完`, rows: [['年資', ymd(r.service)], ['下次給假', fs(r.next.from), `${r.next.days} 天`]] })
            : card({ t: '目前這一期', v: 0, u: '天', s: '年資還沒滿 6 個月', rows: [['年資', ymd(r.service)], ['下次給假', fs(r.next.from), '3 天']] })) + tbl;
          out.innerHTML += src([['lj', '§38']]);
        }
        const w = num('wageA'), d = num('unused'), o2 = $('#out2'); warn('unused', d > 60 ? '天數偏多，請確認。' : '');
        o2.innerHTML = !w || !d ? wait('填入薪資與未休天數') : card({ t: '應發未休工資', v: n0(C.unusedPay(w, d)), u: '元', rows: [['1 日工資', n2(w / 30) + ' 元', `${n0(w)} ÷ 30`], ['計算', `${n2(w / 30)} × ${n2(d)} 天`]] }) + note('遞延過的特休，要用原本年度終結時的工資計算。不足 1 元進位。');
      }
    },
    ot: {
      html: () => `<h2>加班費</h2><p class="lead">選日別、點工時格，算出每一段的倍率。</p><div class="form">
        ${F.seg('day', '哪一天出勤', [['weekday', '平日'], ['rest', '休息日'], ['holiday', '國定假日<br>特休日'], ['regular', '例假']])}
        <div class="f"><div class="lab" id="hl"></div><div class="step"><button type="button" data-h="-0.5" aria-label="減少半小時">−</button><output id="hv"></output><button type="button" data-h="0.5" aria-label="增加半小時">+</button></div></div>
        <div class="f"><div class="hours" id="strip"></div><div class="key" id="key"></div></div>
        ${F.seg('payType', '計薪方式', [['month', '月薪'], ['hour', '時薪']])}${F.money('wageO', '月薪', wageHint)}</div><div id="out"></div><div id="out2"></div>`,
      run: () => {
        const type = g('day'), pt = g('payType'), wd = type === 'weekday', max = wd ? 4 : 12, h = Math.min(max, g('otH')[type]), w = num('wageO');
        const MULT = { 3: '加發 1 日工資', 4: '1⅓', 5: '1⅔', 6: '2', 8: '2⅔' }, COL = type === 'holiday' ? { 3: 1, 6: 1, 4: 2, 5: 3 } : { 3: 1, 4: 1, 5: 2, 6: type === 'regular' && pt === 'month' ? 2 : 1, 8: 3 };
        const r = C.overtime(type, h, pt, w), full = C.overtime(type, max, pt, w);
        $('#hl').textContent = wd ? '加班幾小時（8 小時以外）' : '當天總共工作幾小時'; $('#hv').innerHTML = `${h}<small>小時</small>`;
        $('[data-h="-0.5"]').disabled = h <= 0.5; $('[data-h="0.5"]').disabled = h >= max;
        const off = wd ? 8 : 0;
        $('#strip').innerHTML = Array.from({ length: 12 }, (_, i) => {
          const k = i - off, s = full.segs.find(x => k >= x.from && k < x.to), fill = Math.max(0, Math.min(1, h - k));
          if (k < 0) return `<button type="button" disabled aria-label="第 ${i + 1} 小時，正常工時"><span>${i + 1}</span></button>`;
          const c = COL[s.thirds]; return `<button type="button" data-set="${k + 1}" class="${fill >= .5 ? 'on' : ''}" style="--c:var(--m${c});--t:${c === 1 ? 'var(--m1i)' : 'var(--card)'}" aria-label="設為 ${k + 1} 小時"><i style="width:${fill * 100}%"></i><span>${i + 1}</span></button>`;
        }).join('');
        const lab = s => s.flat ? MULT[3] : `× ${MULT[s.thirds]}`;
        $('#key').innerHTML = full.segs.map(s => `<span style="--c:var(--m${COL[s.thirds]})"><i></i>第 ${s.from + off + 1}–${s.to + off} 小時 ${lab(s)}</span>`).join('');
        $('[data-f=wageO] label').textContent = pt === 'month' ? '月薪' : '時薪'; $('[data-f=wageO] .hint').textContent = pt === 'month' ? wageHint : '填約定時薪。';
        const mw = C.minWage(TODAY), next = C.minWage(C.NEW_RULE), low = pt === 'month' ? [mw.month, next.month] : [mw.hour, next.hour];
        warn('wageO', w && w < low[0] ? `低於最低工資 ${n0(low[0])} 元（全時）。` : w && w < low[1] ? `2027/1/1 起最低工資調為 ${n0(low[1])} 元。` : '');
        const name = { weekday: '平日加班', rest: '休息日出勤', holiday: '國定假日出勤', regular: '例假出勤' }[type];
        $('#out').innerHTML = (!w ? wait(`填入${pt === 'month' ? '月薪' : '時薪'}，算出金額`) : card({
          t: pt === 'month' ? (wd ? '應發加班費' : '月薪之外，應再加給') : wd ? '加班時段應發工資' : '當天應發工資', v: n0(r.amount), u: '元', s: `${name} ${h} 小時`,
          rows: [['平日每小時工資', n2(r.base) + ' 元', pt === 'month' ? `${n0(w)} ÷ 240` : ''], ...r.segs.map(s => [s.flat ? '前 8 小時' : `第 ${s.from + off + 1} 小時起`, n2(s.amount) + ' 元', s.flat ? `${n2(r.base)} × 8，不滿 8 小時也發足 1 日` : `${n2(r.base)} × ${MULT[s.thirds]} × ${n2(s.hours)} 小時`])],
          acts: '<button type="button" class="pri" data-act="add">加入清單</button>'
        })) + (type === 'regular' ? note('例假只有天災、事變或突發事件才能要求出勤，事後還要補假，並在 24 小時內報主管機關核備。', 1) : type === 'holiday' ? note('須先徵得員工同意。也適用特別休假日出勤。', 0) : type === 'rest' ? note('休息日的工時全部計入每月加班上限。', 0) : '')
          + note('不足 1 元進位。員工選擇補休並經公司同意時，依工作時數 1 比 1 換補休。') + src([['lj', '§24、§32、§39、§40']]);
        otList();
      }
    },
    exit: {
      html: () => `<h2>離職與退休</h2><p class="lead">資遣費、舊制與新制退休金、勞保老年給付。</p>${F.seg('exit', '', [['severance', '資遣費'], ['oldp', '舊制<br>退休金'], ['newp', '新制<br>勞退'], ['ins', '勞保<br>老年']])}<div style="height:14px"></div><div id="sub"></div>`,
      run: () => { const k = g('exit'); if ($('#sub').dataset.k !== k) { $('#sub').dataset.k = k; $('#sub').innerHTML = X[k].html(); } X[k].run(); }
    }
  };
  const LPA = '2005-07-01';
  const swField = k => `<div class="f" data-f="sw-${k}"><div class="lab">2005/7/1 勞退新制上路後</div><div class="seg">${[['old', '一直是舊制'], ['new', '改選新制']].map(([v, t]) => `<button type="button" data-seg="swType" data-v="${v}" aria-pressed="${(g('swType') || 'old') === v}">${t}</button>`).join('')}</div></div>${F.date('swDate', '改選新制的日期', '空白以 2005/7/1 計算。')}`;
  const FOREIGN = '移工等不適用勞退新制的外籍員工';
  const swRun = h => { if (g('foreign')) { document.querySelectorAll('[data-f^="sw-"]').forEach(e => e.hidden = true); show('swDate', false); return 'old'; } const old = h && h < LPA; document.querySelectorAll('[data-f^="sw-"]').forEach(e => e.hidden = !old); show('swDate', old && g('swType') === 'new'); return old ? (g('swType') === 'new' ? date('swDate') || LPA : 'old') : 'new'; };
  const X = {
    severance: {
      html: () => `<div class="form">${F.date('hireS', '到職日')}${F.date('last', '離職日', '最後在職的那一天。')}${F.check('foreign', FOREIGN)}${swField('s')}${F.money('avg', '平均工資（月）', avgHint)}</div><div id="out"></div>`,
      run: () => {
        const h = date('hireS'), l = date('last'), w = num('avg'), sw = swRun(h), out = $('#out'); warn('last', h && l && l < h ? '離職日早於到職日。' : '');
        if (!h || !l || l < h) { out.innerHTML = wait('填入到職日與離職日'); return; }
        const r = C.severance({ hire: h, last: l, avg: w, switchDate: sw === 'old' ? '2119-12-31' : sw === 'new' ? h : sw });
        const rows = [['年資', ymd(r.total)], ['預告期間', r.notice ? `${r.notice} 日` : '未滿 3 個月，免預告', r.notice ? `最晚 ${fs(r.noticeBy)} 通知；沒預告要給付這段期間的工資` : '']];
        if (r.oldMonths) rows.push(['舊制年資', `${n2(r.oldBase)} 個月`, `${ymd(r.oldS)}，每年 1 個月，未滿 1 月以 1 月計${w ? `；${n0(r.oldPay)} 元` : ''}`]);
        if (r.newBase) rows.push(['新制年資', `${n2(r.newBase)} 個月`, `${ymd(r.newS)}，每年 0.5 個月${r.capped ? '，已達 6 個月上限' : ''}${w ? `；${n0(r.newPay)} 元` : ''}`]);
        out.innerHTML = card(w ? { t: '資遣費', v: n0(r.pay), u: '元', rows } : { t: '資遣費基數', v: n2(r.oldBase + r.newBase), u: '個月平均工資', rows })
          + note('適用於雇主依法資遣，或員工依勞基法第 14 條終止契約。自願離職、開除或定期契約期滿不適用。應在終止契約後 30 日內發給。') + note('育兒留停等留職停薪期間不計入年資，請先扣除，例如把到職日往後推。') + src([['lj', '§16、§17']]) + `<div class="src" style="margin-top:0"><a href="https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=N0030020" target="_blank" rel="noopener">勞工退休金條例 §7、§11、§12</a><a href="https://calc.mol.gov.tw/serverancepay/" target="_blank" rel="noopener">勞動部資遣費試算（核對用）</a></div>`;
      }
    },
    oldp: {
      html: () => `<div class="form">${F.date('hireP', '到職日', '適用 2005/6/30 以前到職、有舊制年資的員工，以及移工。')}${F.check('foreign', FOREIGN)}${F.date('birth', '出生日期')}${F.date('retire', '預計退休日', '填最後在職的那一天。舊制多 1 天就可能多算半年。')}${swField('p')}${F.money('avgP', '退休時平均工資（月）', '退休前 6 個月工資總額 ÷ 6，含加班費等工資項目。')}${F.check('injury', '因執行職務致身心障礙而強制退休（加給 20%）')}</div><div id="out"></div>`,
      run: () => {
        const h = date('hireP'), b = date('birth'), t = date('retire'), w = num('avgP'), sw = swRun(h), out = $('#out');
        const late = h && h >= LPA && !g('foreign');
        warn('hireP', late ? '2005/7/1 以後到職適用新制，請改用「新制勞退」。' : ''); warn('retire', h && t && t < h ? '退休日早於到職日。' : ''); warn('birth', h && b && b >= h ? '出生日期晚於到職日。' : '');
        if (!h || late || !b || b >= h || !t || t < h) { out.innerHTML = wait('填入到職日、出生日期與預計退休日'); return; }
        const r = C.oldPension({ hire: h, retire: t, birth: b, avg: w, switchDate: sw === 'old' ? null : sw, injury: g('injury') });
        out.innerHTML = card(Object.assign(w ? { t: '舊制退休金', v: n0(r.pay), u: '元' } : { t: '退休金基數', v: r.base, u: '個基數' }, { s: r.eligible ? '符合自請退休條件' : r.forced ? '已滿 65 歲，雇主得強制退休' : `還不符合自請退休，最早 ${fs(r.earliest)}`, rows: [['退休時年齡', r.age + ' 歲'], ['總年資', ymd(r.total)], ['舊制年資', `以 ${r.years} 年計`, `${ymd(r.old)}；未滿半年算半年，滿半年算 1 年`], ['基數', `${r.base} 個`, `前 15 年每年 2 個，之後每年 1 個${r.capped ? '，已達 45 個上限' : ''}`]] }))
          + `<div class="box"><h3>自請退休條件（符合一項即可）</h3><ul class="conds">${r.rules.map(x => `<li class="${x.ok ? 'ok' : 'no'}">${x.t}</li>`).join('')}</ul></div>`
          + (h < '1984-08-01' ? note('1984 年勞基法施行前的年資，要依當時法令或公司規定另外計算，這裡一律以勞基法標準估算。', 1) : '')
          + note(sw !== 'old' ? '改選新制後，保留的舊制年資在符合退休條件時，以退休當時的平均工資計算。新制部分請到「新制勞退」試算。' : '雇主應在退休日起 30 日內給付。') + src([['lj', '§53、§54、§55']]);
      }
    },
    newp: {
      html: () => `<div class="form">${F.money('bal', '專戶目前累積金額', '勞保局 e 化服務系統可查，沒有就填 0。')}${F.money('wageN', '每月工資')}${F.seg('self', '自願提繳', [['0', '不提'], ['3', '3%'], ['6', '6%']])}<div class="two">${F.num('ageN', '現在年齡', '歲')}${F.num('claimN', '請領年齡', '歲')}</div><div class="two">${F.num('paidY', '已提繳年資', '年')}${F.num('rate', '假設年報酬率', '%')}</div><p class="hint" style="margin:-8px 0 0;font-size:14px;color:var(--mute)">報酬率是假設值，過去績效不代表未來。官方有兩年定存利率的最低保證。</p></div><div id="out"></div>`,
      run: () => {
        if (!has('claimN')) { set('claimN', '60'); $('#claimN').value = '60'; }
        const a = num('ageN'), c = num('claimN'), w = num('wageN'), b = num('bal'), rt = num('rate'), out = $('#out');
        warn('claimN', c && c < 60 ? '一般要滿 60 歲才能請領。' : c && a && c < a ? '請領年齡小於現在年齡。' : ''); warn('rate', rt > 10 ? '報酬率偏高，請確認。' : ''); warn('ageN', a && (a < 15 || a > 100) ? '請確認年齡。' : '');
        if (!a || a < 15 || a > 100 || c < 60 || c < a || c > 100 || rt > 20 || (!w && !b)) { out.innerHTML = wait('填入工資、現在年齡與請領年齡'); return; }
        const r = C.newPension({ balance: b, wage: w || 0, selfRate: +g('self'), months: w ? Math.round((c - a) * 12) : 0, rate: rt, paidMonths: Math.round(num('paidY') * 12), claimAge: c });
        const f = w ? r : Object.assign(r, { er: 0, self: 0, gain: 0 });
        let tot = f.total, mon = f.monthly;
        if (!w) { tot = Math.round(b * Math.pow(1 + rt / 100, c - a)); mon = C.newPension({ balance: tot, wage: 0, selfRate: 0, months: 0, rate: 0, paidMonths: 180, claimAge: c }).monthly; f.gain = tot - b; }
        out.innerHTML = card({
          t: f.canMonthly ? '每月約可領' : `${c} 歲一次可領`, v: n0(f.canMonthly ? mon : tot), u: '元', s: f.canMonthly ? `領 ${f.T} 年，或一次領 ${n0(tot)} 元` : '提繳年資未滿 15 年，只能一次領',
          rows: [...(w ? [['雇主每月提繳', n0(f.er) + ' 元', `月提繳工資 ${n0(f.grade)} × 6%`]] : []), ...(f.self ? [['自提', n0(f.self) + ' 元／月', '不計入當年度薪資所得課稅']] : []), ['專戶累積', n0(tot) + ' 元', `其中預估收益 ${n0(f.gain)} 元`], ['請領時提繳年資', n2(f.service / 12) + ' 年']]
        }) + note(`以薪資不變估算。月領依勞保局現行基礎：${c} 歲平均餘命 ${f.T} 年、利率 1.1473%。勞保局至少每 3 年檢討一次。`)
          + `<div class="src"><a href="https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=N0030020" target="_blank" rel="noopener">勞工退休金條例 §14、§23、§24</a><a href="https://www.bli.gov.tw/0018437.html" target="_blank" rel="noopener">勞保局：月退休金計算基礎</a></div>`;
      }
    },
    ins: {
      html: () => `<div class="form">${F.date('birthI', '出生日期')}${F.date('claimI', '預計請領日', '請領前要先離職退保。')}<div class="two">${F.num('insY', '勞保年資', '年')}${F.num('insM', '又', '個月')}</div>${F.money('avg60', '最高 60 個月平均投保薪資', '投保薪資上限 45,800 元，不是實際月薪。')}${F.check('pre', '2009/1/1 以前有勞保年資（可選一次領）')}${F.money('avg36', '退保前 3 年平均投保薪資', '選填，空白就用上面的金額。')}${F.check('female', '女性')}${F.check('same', '在同一投保單位滿 25 年')}</div><div id="out"></div>`,
      run: () => {
        const b = date('birthI'), c = date('claimI'), m = Math.round(num('insY') * 12 + num('insM')), w = Math.min(C.INS_MAX, num('avg60')), pre = !!g('pre'), out = $('#out');
        ['avg36', 'female', 'same'].forEach(k => show(k, pre));
        warn('avg60', num('avg60') > C.INS_MAX ? '超過投保薪資上限，以 45,800 元計算。' : ''); warn('avg36', num('avg36') > C.INS_MAX ? '超過投保薪資上限，以 45,800 元計算。' : ''); warn('claimI', b && c && c <= b ? '請領日早於出生日期。' : '');
        warn('insY', b && c && c > b && m > C.span(b, c).months - 180 ? '年資超過 15 歲起算的可能長度，請確認。' : '');
        if (!b) { out.innerHTML = wait('填入出生日期，先看法定請領年齡'); return; }
        const la = C.legalAge(+b.slice(0, 4)), ld = C.addMonths(b, la * 12);
        const ages = [['法定請領年齡', `${la} 歲`, fs(ld)], ['最早可減額請領', `${la - 5} 歲`, fs(C.addMonths(b, (la - 5) * 12)) + '，年資須滿 15 年']];
        const links = `<div class="src"><a href="https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=N0050001" target="_blank" rel="noopener">勞工保險條例 §19、§58 到 §59</a><a href="https://www.bli.gov.tw/0004857.html" target="_blank" rel="noopener">勞保局：老年給付標準</a></div>`;
        if (!c || c <= b || !m || !w) { out.innerHTML = card({ t: '法定請領年齡', v: la, u: '歲', s: `${fs(ld)} 起可領全額`, rows: [ages[1]] }) + wait('再填請領日、年資與投保薪資，算出金額') + links; return; }
        const r = C.laborInsurance({ birth: b, claim: c, avg60: w, avg36: num('avg36') ? Math.min(C.INS_MAX, num('avg36')) : w, insMonths: m, pre2009: pre, sameUnit25: g('same'), female: g('female') }), A = r.annuity;
        const pct = Math.round(Math.abs(A.adj) * 1000) / 10, dy = Math.abs(A.diff);
        let h = '';
        if (A.ok) h += card({ t: '老年年金，每月', v: n0(A.monthly), u: '元', s: A.diff === 0 ? '法定年齡請領，全額' : A.diff > 0 ? `延後 ${ymd({ y: Math.floor(dy / 12), m: dy % 12 })}，增給 ${pct}%` : `提前 ${ymd({ y: Math.floor(dy / 12), m: dy % 12 })}，減給 ${pct}%`, rows: [['算式 A', n0(A.A) + ' 元', `${n0(w)} × ${n2(m / 12)} 年 × 0.775% + 3,000`], ['算式 B', n0(A.B) + ' 元', `${n0(w)} × ${n2(m / 12)} 年 × 1.55%`], ['擇優', `算式 ${A.use}`], ...ages] });
        else if (r.single.ok) h += card({ t: '老年一次金', v: n0(r.single.pay), u: '元', s: '年資未滿 15 年，只能一次領', rows: [['算式', `${n0(w)} × ${n2(r.single.units)} 個月`], ages[0]] });
        else h += card({ t: '年金', v: '還不能領', s: m < 180 ? `年資未滿 15 年，要到 ${fs(ld)} 才能領老年一次金` : `最早 ${fs(A.earliest)} 可以減額請領`, rows: ages });
        if (pre) h += r.lump.ok ? card({ t: '一次請領老年給付', v: n0(r.lump.pay), u: '元', rows: [['給付月數', `${n2(r.lump.units)} 個月`, '前 15 年每年 1 個月，之後每年 2 個月，上限 45；含 60 歲後年資上限 50'], ...(r.breakeven ? [['和年金比', `約 ${ymd({ y: Math.floor(r.breakeven / 12), m: r.breakeven % 12 })}追平`, '年金領超過這段時間，總額就比一次領多']] : [])] })
          : `<div class="box"><h3>一次請領條件（符合一項即可）</h3><ul class="conds">${r.lump.conds.map(x => `<li class="${x.ok ? 'ok' : 'no'}">${x.t}</li>`).join('')}</ul></div>`;
        out.innerHTML = h + note(`核付後不能更改請領方式。${r.post ? `已將 60 歲後的 ${r.post} 個月視為持續加保。` : ''}實際金額以勞保局核定為準。`) + links;
      }
    }
  };

  /* ---------- 加班清單 ---------- */
  const DN = { weekday: '平日', rest: '休息日', holiday: '國定假日', regular: '例假' };
  function otList() {
    const L = g('ot'), box = $('#out2'); if (!L.length) { box.innerHTML = ''; return; }
    const sum = L.reduce((a, x) => a + x.amount, 0), hrs = L.reduce((a, x) => a + x.counted, 0);
    box.innerHTML = `<div class="box"><h3>加班清單</h3><table><thead><tr><th>日別</th><th>金額</th><th><span style="position:absolute;clip-path:inset(50%)">刪除</span></th></tr></thead><tbody>${L.map((x, i) => `<tr><td>${DN[x.type]} ${x.h} 小時</td><td>${n0(x.amount)} 元</td><td><button type="button" class="del" data-del="${i}" aria-label="刪除 ${DN[x.type]} ${x.h} 小時">×</button></td></tr>`).join('')}<tr><td><b>合計</b></td><td><b>${n0(sum)} 元</b></td><td></td></tr></tbody></table>
      <div class="meter ${hrs > 46 ? 'over' : ''}"><i style="width:${Math.min(100, hrs / 46 * 100)}%"></i></div><p>計入上限 ${n2(hrs)} 小時，每月上限 46 小時</p>${hrs > 54 ? note('超過 54 小時，已違反每月加班上限。', 1) : hrs > 46 ? note('超過 46 小時。須經工會或勞資會議同意，才能放寬到每月 54 小時、每 3 個月 138 小時。', 1) : ''}<button type="button" class="link" data-act="clear">清空清單</button></div>`;
  }

  /* ---------- 導覽與事件 ---------- */
  const TABS = [['leave', '假別', '<path d="M5 5h14v15H5zM5 10h14M9 3v4M15 3v4M9 15l2 2 4-4"/>'], ['baby', '產育', '<path d="M4 13h16a8 8 0 0 1-16 0zM12 13V5a8 8 0 0 1 8 8M8 21h.01M16 21h.01"/>'], ['annual', '特休', '<path d="M12 4v17M12 4C7 4 3.500 7 3 12c2-1.500 4-1.500 6 0 1-1.200 2-1.700 3-1.700s2 .500 3 1.700c2-1.500 4-1.500 6 0-.5-5-4-8-9-8z"/>'], ['ot', '加班', '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3.500 2"/>'], ['exit', '離退', '<path d="M14 4H5v16h9M10 12h10M16.500 8.500 20 12l-3.500 3.500"/>']];
  let view = '';
  function route() {
    const [v] = location.hash.replace('#', '').split('/'); const nv = V[v] ? v : 'leave';
    if ($('#sheet').open) $('#sheet').close();
    if (nv === view) return; view = nv;
    $('#tabs').innerHTML = TABS.map(([k, t, p]) => `<a href="#${k}" ${k === view ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>${t}</a>`).join('');
    $('#view').innerHTML = V[view].html(); V[view].run(); window.scrollTo(0, 0);
  }
  const rerun = () => { V[view].run(); if ($('#sheet').open) deduct(); };
  let opener = null;
  function sheet(title, body) {
    opener = document.activeElement; $('#sheetBody').innerHTML = `<div class="sheet-h"><h2 id="sheetTitle">${title}</h2><button class="x" type="button" data-act="close" aria-label="關閉">×</button></div>${body}`;
    $('#sheet').showModal(); $('#sheetBody').scrollTop = 0; document.body.style.overflow = 'hidden'; history.pushState({ sheet: 1 }, '');
  }
  $('#sheet').addEventListener('close', () => { document.body.style.overflow = ''; if (history.state && history.state.sheet) history.back(); if (opener && opener.isConnected) opener.focus({ preventScroll: true }); });
  window.addEventListener('popstate', () => { if ($('#sheet').open && !(history.state && history.state.sheet)) $('#sheet').close(); });
  window.addEventListener('hashchange', route);
  let tt; const toast = t => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 1800); };
  function copy(btn) {
    const c = btn.closest('.card'), L = [`${$('.t', c).textContent}：${$('.v', c).innerText.replace(/\s+/g, ' ').trim()}`];
    if ($('.s', c)) L.push($('.s', c).textContent);
    c.querySelectorAll('dl div').forEach(d => { const s = $('small', d), dd = $('dd', d).firstChild.textContent; L.push(`・${$('dt', d).textContent}：${dd}${s ? `（${s.textContent}）` : ''}`); });
    L.push('試算結果僅供參考，以主管機關核定為準。');
    const text = L.join('\n'), done = () => toast('已複製，可以貼到訊息');
    const old = () => { const a = document.createElement('textarea'); a.value = text; a.style.cssText = 'position:fixed;opacity:0'; (btn.closest('dialog') || document.body).append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); ok ? done() : toast('無法複製，請長按選取'); };
    navigator.clipboard && window.isSecureContext ? navigator.clipboard.writeText(text).then(done, old) : old();
  }
  document.addEventListener('input', e => {
    const el = e.target, k = el.dataset.k; if (!k) return;
    if (el.hasAttribute('data-money')) { const tail = el.value.length - el.selectionStart, d = el.value.replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 65248)).replace(/\D/g, '').slice(0, 10); el.value = d ? Number(d).toLocaleString('en-US') : ''; const p = Math.max(0, el.value.length - tail); el.setSelectionRange(p, p); }
    if (el.hasAttribute('data-num')) { const v = el.value.replace(/[０-９．]/g, c => String.fromCharCode(c.charCodeAt(0) - 65248)).replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1').slice(0, 6); if (v !== el.value) el.value = v; }
    set(k, el.type === 'checkbox' ? el.checked : el.value); rerun();
  });
  document.addEventListener('click', e => {
    const t = e.target.closest('button,a'); if (e.target === $('#sheet')) { $('#sheet').close(); return; } if (!t) return; const d = t.dataset;
    if (d.seg) { set(d.seg, d.v); document.querySelectorAll(`[data-seg="${d.seg}"]`).forEach(b => b.setAttribute('aria-pressed', b.dataset.v === d.v)); if (d.seg === 'cat') t.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); rerun(); }
    else if (d.leave) leaveSheet(d.leave);
    else if (d.goto) { $('#sheet').close(); setTimeout(() => { location.hash = d.goto; }, 60); }
    else if (d.h || d.set) { const o = Object.assign({}, g('otH')), ty = g('day'), mx = ty === 'weekday' ? 4 : 12; o[ty] = d.set ? +d.set : Math.max(.5, Math.min(mx, o[ty] + +d.h)); set('otH', o); rerun(); }
    else if (d.del) { set('ot', g('ot').filter((_, i) => i !== +d.del)); otList(); }
    else if (d.act === 'copy') copy(t);
    else if (d.act === 'close') $('#sheet').close();
    else if (d.act === 'clear') { set('ot', []); otList(); }
    else if (d.act === 'add') { const ty = g('day'), h = g('otH')[ty], r = C.overtime(ty, h, g('payType'), num('wageO')); set('ot', g('ot').concat({ type: ty, h, amount: r.amount, counted: r.counted })); otList(); toast('已加入清單'); }
    else if (t.id === 'about') sheet('法規版本', `<p>法規查證日期：2026/12/27。畫面同時收錄 2026 年底前與 2027/1/1 起的規定。</p><table class="txt"><thead><tr><th>項目</th><th>2026</th><th>2027 起</th></tr></thead><tbody><tr><td>月薪最低工資</td><td>29,500</td><td>30,900</td></tr><tr><td>時薪最低工資</td><td>196</td><td>205</td></tr><tr><td>勞保投保薪資上限</td><td>45,800</td><td>45,800</td></tr><tr><td>勞退提繳工資上限</td><td>150,000</td><td>150,000</td></tr></tbody></table><h3 class="grp">你的資料</h3><p>輸入的薪資和日期只留在這支手機，不會上傳，關閉 App 後清除。</p><h3 class="grp">使用限制</h3><p>結果是法定最低標準的試算。公司規定較好時從其規定，個案爭議請洽當地勞工局或勞動部 1955 專線。變形工時、部分工時的特休比例不在試算範圍內。</p><h3 class="grp">法規原文</h3>${src(Object.keys(LAW).map(k => [k, '']))}`);
  });
  route();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => { });
})();
