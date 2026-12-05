// 공포지수 섹션: VIX·S&P 500, 코리아 VIX(KVIX)·KOSPI
dash.calc('vol_latest', {
  title: '공포지수 최신 상태',
  description: 'VIX와 KVIX의 마지막 값, 전일 대비 변화, 각 시계열 전체에서의 위치(하위 %), 지수의 1년(252거래일) 고점 대비 낙폭, 2010년 이후 일간 로그 변화의 상관계수입니다.',
  inputs: ['vol_daily'],
  fn: (vol_daily) => {
    const pick = (vk, ik) => vol_daily.filter((r) => r[vk] !== '' && r[vk] != null && r[ik] !== '' && r[ik] != null).map((r) => ({ date: r.date, v: +r[vk], i: +r[ik] }));
    const side = (R) => {
      const n = R.length, r = R[n - 1];
      const pct = (100 * R.filter((x) => x.v < r.v).length) / n;
      const hi = d3.max(R.slice(-252), (x) => x.i);
      const S = R.filter((x) => x.date >= '2010-01-01');
      const dv = [], di = [];
      for (let k = 1; k < S.length; k++) { dv.push(Math.log(S[k].v / S[k - 1].v)); di.push(Math.log(S[k].i / S[k - 1].i)); }
      const mv = d3.mean(dv), mi = d3.mean(di);
      const corr = d3.sum(dv.map((x, k) => (x - mv) * (di[k] - mi))) / Math.sqrt(d3.sum(dv, (x) => (x - mv) ** 2) * d3.sum(di, (x) => (x - mi) ** 2));
      return { date: r.date, v: r.v, chg: r.v - R[n - 2].v, pct, i: r.i, dd: (r.i / hi - 1) * 100, corr };
    };
    const u = side(pick('vix', 'spx')), k = side(pick('kvix', 'kospi'));
    const fd = (d) => d.slice(0, 4) + '.' + d.slice(5, 7) + '.' + d.slice(8);
    const lab = (v, lo, hi) => (v >= hi ? ['공포', 1] : v < lo ? ['평온', -1] : ['경계', 0]);
    const [vl, vs] = lab(u.v, 20, 30), [kl, ks] = lab(k.v, 20, 40);
    return [{ vix_date: fd(u.date), vix: u.v, vix_chg: u.chg, vix_pct: u.pct, spx: u.i, spx_dd: u.dd, corr_us: u.corr, vix_label: vl, vix_sig: vs,
      kvix_date: fd(k.date), kvix: k.v, kvix_chg: k.chg, kvix_pct: k.pct, kospi: k.i, kospi_dd: k.dd, corr_kr: k.corr, kvix_label: kl, kvix_sig: ks }];
  }
});

dash.calc('vol_buckets', {
  title: '공포지수 구간별 이후 3개월 수익률',
  description: '각 거래일의 VIX(1990~)·KVIX(1997~) 구간별로, 그날부터 63거래일 뒤 S&P 500·KOSPI 수익률의 중앙값·평균과 상승 비율입니다.',
  inputs: ['vol_daily'],
  fn: (vol_daily) => {
    const out = [];
    const run = (mkt, vk, ik, cuts) => {
      const R = vol_daily.filter((r) => r[vk] !== '' && r[vk] != null && r[ik] !== '' && r[ik] != null).map((r) => ({ v: +r[vk], i: +r[ik] }));
      cuts.forEach(([lo, hi, name], j) => {
        const f = [];
        R.forEach((r, k) => { if (k + 63 < R.length && r.v >= lo && r.v < hi) f.push((R[k + 63].i / r.i - 1) * 100); });
        out.push({ id: mkt + j, market: mkt, bucket: name, n: f.length, med: d3.median(f), mean: d3.mean(f), win: f.length ? (100 * f.filter((x) => x > 0).length) / f.length : null });
      });
    };
    run('미국 VIX', 'vix', 'spx', [[0, 15, '15 미만'], [15, 20, '15~20'], [20, 30, '20~30'], [30, 40, '30~40'], [40, 1e9, '40 이상']]);
    run('한국 KVIX', 'kvix', 'kospi', [[0, 20, '20 미만'], [20, 30, '20~30'], [30, 40, '30~40'], [40, 60, '40~60'], [60, 1e9, '60 이상']]);
    return out;
  }
});

dash.calc('vkospi_cmp', {
  title: 'KVIX와 보도된 VKOSPI',
  description: '언론 보도로 확인한 VKOSPI 값과 같은 날 KVIX, KVIX가 VKOSPI보다 높거나 낮은 정도(%)입니다.',
  inputs: ['vkospi_news', 'vol_daily'],
  fn: (vkospi_news, vol_daily) => {
    const m = new Map(vol_daily.filter((r) => r.kvix !== '' && r.kvix != null).map((r) => [r.date, +r.kvix]));
    return vkospi_news.map((n) => { const k = m.get(n.date); return { date: n.date, vkospi: +n.vkospi, kind: n.kind, kvix: k ?? null, gap: k == null ? null : (k / +n.vkospi - 1) * 100, note: n.note, source: n.source, url: n.url }; });
  }
});

(() => {
  const f0 = d3.format(',.0f'), f1 = d3.format(',.1f'), f2 = d3.format(',.2f'), f1s = d3.format('+,.1f'), f2s = d3.format('+,.2f');
  const one = (id) => { const d = dash.data(id); return d.status === 'ok' && d.data.length ? d.data[0] : null; };
  const num = (fmt) => (el) => { const r = one(el.dataset.source); const v = r && r[el.dataset.field]; el.textContent = v == null || v === '' || !isFinite(+v) ? '—' : fmt(+v); };
  dash.draw('vnum0', num(f0)); dash.draw('vnum1', num(f1)); dash.draw('vnum2', num(f2)); dash.draw('vnum1s', num(f1s)); dash.draw('vnum2s', num(f2s));
  dash.draw('vtext', (el) => { const r = one(el.dataset.source); el.textContent = r && r[el.dataset.field] != null ? r[el.dataset.field] : '—'; });
  dash.draw('vpill', (el) => {
    const r = one('vol_latest'); const s = r && r[el.dataset.sig];
    el.textContent = r ? r[el.dataset.field] : '—';
    el.classList.toggle('neg', s === 1); el.classList.toggle('neu', s === 0); el.classList.toggle('pos', s === -1);
  });

  const rng = { us: 0, kr: 0 };
  const parse = d3.utcParse('%Y-%m-%d');
  const fD = d3.utcFormat('%Y.%m.%d');
  const failEl = (el, s) => { el.replaceChildren(); if (s === 'error' || s === 'connect' || s === 'declined') { const d = document.createElement('div'); d.className = 'kd-fail'; d.textContent = 'Failed to load'; el.append(d); } };

  // 위·아래 두 칸이 시간축을 공유하는 차트
  function pair(el, rows, o) {
    el.replaceChildren();
    const W = Math.max(300, el.clientWidth || 640), H1 = 210, H2 = 220, gap = 26, mt = 10, mb = 26, mr = 14;
    const H = mt + H1 + gap + H2 + mb;
    let pts = rows.map((r) => ({ ...r, _d: parse(r.date) }));
    if (o.years) { const cut = d3.utcYear.offset(pts[pts.length - 1]._d, -o.years); pts = pts.filter((p) => p._d >= cut); }
    if (pts.length < 2) return;
    const topVals = []; o.top.forEach((s) => pts.forEach((p) => { if (p[s.key] != null) topVals.push(p[s.key]); }));
    const yT = d3.scaleLinear().domain([0, d3.max([...topVals, ...(o.refs || [])]) * 1.06]).nice().range([mt + H1, mt]);
    const bv = pts.map((p) => p[o.bottom.key]).filter((v) => v != null);
    const yB = d3.scaleLog().domain([d3.min(bv) * 0.95, d3.max(bv) * 1.05]).range([mt + H1 + gap + H2, mt + H1 + gap]);
    const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', o.label);
    const meas = svg.append('g').attr('font-size', 'var(--cds-font-size-caption)');
    let ml = 0; [...yT.ticks(5), ...yB.ticks(4)].forEach((t) => { ml = Math.max(ml, meas.append('text').text(f0(t)).node().getComputedTextLength()); }); meas.remove();
    ml = Math.ceil(ml) + 10;
    const x = d3.scaleUtc().domain(d3.extent(pts, (p) => p._d)).range([ml, W - mr]);
    const g = svg.append('g');
    const axisY = (y, ticks, x0) => ticks.forEach((t) => {
      g.append('line').attr('x1', ml).attr('x2', W - mr).attr('y1', y(t)).attr('y2', y(t)).style('stroke', 'var(--cds-chart-grid)');
      g.append('text').attr('x', ml - 6).attr('y', y(t)).attr('dy', '0.32em').attr('text-anchor', 'end').style('fill', 'var(--color-fg-muted)').attr('font-size', 'var(--cds-font-size-caption)').text(f0(t));
    });
    axisY(yT, yT.ticks(5));
    const lt = yB.ticks(6); axisY(yB, lt.length > 6 ? lt.filter((t) => [1, 2, 5].includes(+String(t)[0])) : lt);
    (o.refs || []).forEach((v) => g.append('line').attr('x1', ml).attr('x2', W - mr).attr('y1', yT(v)).attr('y2', yT(v)).style('stroke', 'var(--cds-chart-reference)').attr('stroke-dasharray', '4 3'));
    const span = (pts[pts.length - 1]._d - pts[0]._d) / 31536e6;
    x.ticks(Math.max(2, Math.min(8, Math.floor((W - ml) / 80)))).forEach((t) => g.append('text').attr('x', x(t)).attr('y', H - 6).attr('text-anchor', 'middle').style('fill', 'var(--color-fg-muted)').attr('font-size', 'var(--cds-font-size-caption)').text(span > 3 ? d3.utcFormat('%Y')(t) : d3.utcFormat('%y.%m')(t)));
    [mt + H1, mt + H1 + gap + H2].forEach((yy) => g.append('line').attr('x1', ml).attr('x2', W - mr).attr('y1', yy).attr('y2', yy).style('stroke', 'var(--cds-chart-axis)'));
    const lab = (txt, yy) => g.append('text').attr('x', ml + 4).attr('y', yy + 12).style('fill', 'var(--color-fg-muted)').attr('font-size', 'var(--cds-font-size-caption)').text(txt);
    lab(o.topLabel, mt); lab(o.bottom.name + ' (로그 눈금)', mt + H1 + gap);
    const draw = (s, y) => {
      const col = s.muted ? 'var(--cds-chart-muted)' : dash.colors[s.c];
      g.append('path').datum(pts).attr('d', d3.line().defined((p) => p[s.key] != null).x((p) => x(p._d)).y((p) => y(p[s.key]))).attr('fill', 'none').style('stroke', col).attr('stroke-width', s.muted ? 1 : 1.5).attr('opacity', s.muted ? 0.9 : 1).attr('stroke-linejoin', 'round');
      const last = [...pts].reverse().find((p) => p[s.key] != null);
      if (last && !s.muted) g.append('circle').attr('cx', x(last._d)).attr('cy', y(last[s.key])).attr('r', 3.5).style('fill', col);
    };
    o.top.forEach((s) => draw(s, yT)); draw(o.bottom, yB);
    const mk = (o.marks || []).filter((m) => { const d = parse(m.date); return d >= pts[0]._d && d <= pts[pts.length - 1]._d; });
    mk.forEach((m) => g.append('circle').attr('cx', x(parse(m.date))).attr('cy', yT(m.v)).attr('r', 4.5).style('fill', 'none').style('stroke', 'var(--color-fg)').attr('stroke-width', 1.5));
    // 공통 십자선과 툴팁
    const hl = g.append('line').attr('y1', mt).attr('y2', mt + H1 + gap + H2).style('stroke', 'var(--cds-chart-axis)').attr('opacity', 0);
    const tip = document.createElement('div'); tip.className = 'kd-tip'; tip.hidden = true; el.append(tip);
    const bis = d3.bisector((p) => p._d).center;
    const row = (name, col, val) => { const r = document.createElement('div'); r.className = 'r'; const i = document.createElement('i'); i.style.background = col; r.append(i, document.createTextNode(`${name} ${val}`)); return r; };
    svg.on('pointermove', (ev) => {
      const [mx] = d3.pointer(ev, svg.node()); const sx = mx * (W / svg.node().getBoundingClientRect().width);
      const p = pts[bis(pts, x.invert(sx))]; if (!p) return;
      hl.attr('x1', x(p._d)).attr('x2', x(p._d)).attr('opacity', 1);
      tip.replaceChildren(); const d = document.createElement('div'); d.className = 'd'; d.textContent = fD(p._d); tip.append(d);
      o.top.forEach((s) => { if (p[s.key] != null) tip.append(row(s.name, s.muted ? 'var(--cds-chart-muted)' : dash.colors[s.c], f2(p[s.key]))); });
      const m = (o.marks || []).find((q) => q.date === p.date); if (m) tip.append(row('VKOSPI 보도치', 'var(--color-fg)', f2(m.v)));
      if (p[o.bottom.key] != null) tip.append(row(o.bottom.name, dash.colors[o.bottom.c], f0(p[o.bottom.key])));
      tip.hidden = false;
      const px = (x(p._d) / W) * el.clientWidth; const tw = tip.offsetWidth;
      tip.style.left = Math.max(0, Math.min(el.clientWidth - tw, px + 12 + tw > el.clientWidth ? px - tw - 12 : px + 12)) + 'px'; tip.style.top = '8px';
    });
    svg.on('pointerleave', () => { tip.hidden = true; hl.attr('opacity', 0); });
  }

  dash.draw('chVixUS', (el) => {
    const d = dash.data('vol_daily'); if (d.status !== 'ok') { failEl(el, d.status); return; }
    const R = d.data.filter((r) => r.vix !== '' && r.vix != null && r.spx !== '' && r.spx != null).map((r) => ({ date: r.date, vix: +r.vix, vix_model: r.vix_model === '' ? null : +r.vix_model, spx: +r.spx }));
    pair(el, R, { years: rng.us, label: 'VIX와 S&P 500', topLabel: 'VIX', refs: [20, 30], top: [{ key: 'vix_model', name: '같은 공식 추정', muted: true }, { key: 'vix', name: 'VIX', c: 1 }], bottom: { key: 'spx', name: 'S&P 500', c: 0 } });
  });
  dash.draw('chVixKR', (el) => {
    const d = dash.data('vol_daily'); if (d.status !== 'ok') { failEl(el, d.status); return; }
    const n = dash.data('vkospi_news');
    const R = d.data.filter((r) => r.kvix !== '' && r.kvix != null && r.kospi !== '' && r.kospi != null).map((r) => ({ date: r.date, kvix: +r.kvix, kospi: +r.kospi }));
    const marks = n.status === 'ok' ? n.data.map((r) => ({ date: r.date, v: +r.vkospi })) : [];
    pair(el, R, { years: rng.kr, label: '코리아 VIX와 KOSPI', topLabel: '코리아 VIX (KVIX)', refs: [20, 40], top: [{ key: 'kvix', name: 'KVIX', c: 1 }], bottom: { key: 'kospi', name: 'KOSPI', c: 0 }, marks });
  });
  const cell = (tr, t, c) => { const td = document.createElement('td'); if (c) td.className = c; td.textContent = t; tr.append(td); };
  dash.draw('volBucketRows', (el) => {
    const d = dash.data('vol_buckets'); el.replaceChildren(); if (d.status !== 'ok') return;
    d.data.forEach((r) => {
      const tr = document.createElement('tr'); tr.dataset.key = r.id;
      cell(tr, r.market); cell(tr, r.bucket); cell(tr, f0(r.n), 'n');
      cell(tr, r.med == null ? '—' : f1s(r.med), 'n ' + (r.med > 0 ? 'kv-up' : r.med < 0 ? 'kv-dn' : ''));
      cell(tr, r.mean == null ? '—' : f1s(r.mean), 'n'); cell(tr, r.win == null ? '—' : f0(r.win), 'n');
      el.append(tr);
    });
  });
  dash.draw('vkCmpRows', (el) => {
    const d = dash.data('vkospi_cmp'); el.replaceChildren(); if (d.status !== 'ok') return;
    d.data.forEach((r) => {
      const tr = document.createElement('tr'); tr.dataset.key = r.date;
      cell(tr, r.date.replaceAll('-', '.'), 'n'); cell(tr, f2(r.vkospi) + (r.kind === '종가' ? '' : ` (${r.kind})`), 'n'); cell(tr, r.kvix == null ? '—' : f2(r.kvix), 'n'); cell(tr, r.gap == null ? '—' : f1s(r.gap), 'n');
      const td = document.createElement('td'); td.append(document.createTextNode(r.note + ' · '));
      if (/^https:\/\//.test(r.url || '')) { const a = document.createElement('a'); a.href = r.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = r.source; td.append(a); } else td.append(document.createTextNode(r.source));
      tr.append(td); el.append(tr);
    });
  });
  document.querySelectorAll('.kv-range').forEach((grp) => grp.querySelectorAll('button').forEach((btn) => btn.addEventListener('click', () => {
    rng[grp.dataset.kv] = +btn.dataset.y;
    grp.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    dash.draw(grp.dataset.kv === 'us' ? 'chVixUS' : 'chVixKR');
  })));
})();

dash.calc('kvix_rules', {
  title: 'KVIX 국면별 이후 KOSPI 수익률',
  description: 'KVIX 조건이 처음 성립한 날(앞선 신호 뒤 63거래일 안의 반복 신호는 뺌)부터 63·126거래일 뒤 KOSPI 수익률의 중앙값과 상승 비율, 1997~2011년과 2012년 이후로 나눈 63거래일 중앙값입니다. 기준 행은 모든 거래일입니다.',
  inputs: ['vol_daily'],
  fn: (vol_daily) => {
    const R = vol_daily.filter((r) => r.kvix !== '' && r.kvix != null && r.kospi !== '' && r.kospi != null).map((r) => ({ date: r.date, k: +r.kvix, p: +r.kospi }));
    const n = R.length;
    R.forEach((r, i) => {
      const w = R.slice(Math.max(0, i - 251), i + 1); r.dd = i >= 59 ? r.p / d3.max(w, (x) => x.p) - 1 : null;
      r.k5 = i >= 5 ? R[i - 5].k : null; r.pk60 = d3.max(R.slice(Math.max(0, i - 59), i + 1), (x) => x.k); r.kp = i ? R[i - 1].k : null;
    });
    const rules = [
      ['A', '공포 첫 진입', 'KVIX가 30을 넘어선 날', (r) => r.kp != null && r.k >= 30 && r.kp < 30],
      ['B', '공포 구간', 'KVIX 30~40', (r) => r.k >= 30 && r.k < 40],
      ['C', '공포 + 큰 조정', 'KVIX 30 이상, KOSPI 1년 고점 대비 −15% 이하', (r) => r.k >= 30 && r.dd != null && r.dd <= -0.15],
      ['D', '극단 공포 확대', 'KVIX 40 이상이고 5거래일 전보다 높음', (r) => r.k >= 40 && r.k5 != null && r.k > r.k5],
      ['E', '공포 진정', '60거래일 안에 40을 넘었던 KVIX가 30 아래로', (r) => r.kp != null && r.k < 30 && r.kp >= 30 && r.pk60 >= 40],
      ['F', '안도', 'KVIX 20 미만', (r) => r.k < 20],
    ];
    const fwd = (i, h) => (i + h < n ? (R[i + h].p / R[i].p - 1) * 100 : null);
    const summ = (idx) => {
      const f63 = idx.map((i) => fwd(i, 63)).filter((x) => x != null), f126 = idx.map((i) => fwd(i, 126)).filter((x) => x != null);
      const half = (a, b) => d3.median(idx.filter((i) => R[i].date >= a && R[i].date < b).map((i) => fwd(i, 63)).filter((x) => x != null));
      return { n: idx.length, med63: d3.median(f63), win63: f63.length ? (100 * f63.filter((x) => x > 0).length) / f63.length : null, med126: d3.median(f126), h1: half('1997', '2012'), h2: half('2012', '2100') };
    };
    const out = rules.map(([id, name, cond, f]) => {
      const idx = []; let last = -1e9;
      R.forEach((r, i) => { if (f(r) && i - last > 63) { idx.push(i); last = i; } });
      const now = f(R[n - 1]);
      return { id, name, cond, now: now ? '지금 해당' : '', ...summ(idx) };
    });
    out.push({ id: 'base', name: '기준', cond: '모든 거래일', now: '', ...summ(R.map((r, i) => i)) });
    return out;
  }
});

(() => {
  const f1s = d3.format('+,.1f'), f0 = d3.format(',.0f');
  const cell = (tr, t, c) => { const td = document.createElement('td'); if (c) td.className = c; td.textContent = t; tr.append(td); };
  const sg = (v) => (v == null ? '—' : f1s(v));
  dash.draw('kvRuleRows', (el) => {
    const d = dash.data('kvix_rules'); el.replaceChildren(); if (d.status !== 'ok') return;
    d.data.forEach((r) => {
      const tr = document.createElement('tr'); tr.dataset.key = r.id; if (r.now) tr.style.fontWeight = '600';
      cell(tr, r.id === 'base' ? r.name : `${r.id}. ${r.name}`); cell(tr, r.cond); cell(tr, r.now || '');
      cell(tr, f0(r.n), 'n'); cell(tr, sg(r.med63), 'n ' + (r.med63 > 0 ? 'kv-up' : r.med63 < 0 ? 'kv-dn' : '')); cell(tr, r.win63 == null ? '—' : f0(r.win63), 'n');
      cell(tr, sg(r.med126), 'n'); cell(tr, `${sg(r.h1)} / ${sg(r.h2)}`, 'n');
      el.append(tr);
    });
  });
})();
dash.draw('kvNow', (el) => {
  const d = dash.data('kvix_rules'); if (d.status !== 'ok') { el.textContent = '—'; return; }
  const on = d.data.filter((r) => r.now).map((r) => `${r.id}. ${r.name}`);
  el.textContent = on.length ? on.join(', ') : '해당 없음(KVIX 20~30, 평소 수준)';
});
