/* 이은택 2027 전략(Gravity's Rabbit Hole)·11/27 방송 반영: 인플레이션 외통수 경보와 40년 검증 */
(() => {
  const P = { RED: 3.5, AMBER: 3, SIR1Y: 0.15, SIR10Y: 0.15, HIKE: 0.2, HIWIN: 60, CASH: 0.025, COST: 0.001 };
  const f0 = d3.format(',.0f'), f1 = d3.format(',.1f'), f2 = d3.format('.2f'), f1s = d3.format('+,.1f'), f2s = d3.format('+.2f');
  const num = (v) => (v === '' || v == null ? null : +v);
  const fm = (m) => (m ? m.slice(0, 4) + '.' + m.slice(5, 7) : '—');
  const fmK = (m) => (m ? m.slice(0, 4) + '년 ' + (+m.slice(5, 7)) + '월' : '—');
  const addM = (m, k) => { const y = +m.slice(0, 4), mo = +m.slice(5, 7) - 1 + k; return `${y + Math.floor(mo / 12)}-${String(((mo % 12) + 12) % 12 + 1).padStart(2, '0')}`; };

  // ---------- core monthly table
  dash.calc('m40', {
    title: '이은택 인플레이션 외통수 경보 (월별, 1960~)',
    description: '美 소비자물가(가장 최근 발표치), 연준 기준금리 6개월 변화, 美 10년물·2년물이 직전 5년 최고치를 넘었는지, "사이렌"(물가 3% 이상인데 1년물은 3개월 새 0.15%p 이상 오르고 10년물은 6개월 고점보다 0.15%p 이상 내림)으로 단계를 매깁니다. 물가 3.5% 이상에서 긴축·금리 돌파·사이렌 중 하나라도 있으면 주식 0%, 물가 3% 이상이거나 사이렌이면 50%, 그 밖엔 100%입니다.',
    inputs: ['macro40'],
    fn: (macro40) => {
      const K = ['cpi', 'core', 'sticky_core', 'sticky', 'flex', 'sticky_xs', 'ff', 'us1y', 'us2y', 'us10y', 'rec', 'cli_us', 'cli_kr', 'cli_oecd', 'spx', 'ixic', 'kospi', 'kr_cpi', 'kr_xp_yoy', 'kr_it_yoy', 'kr_dram_yoy', 'us_isr', 'sec'];
      const R = macro40.filter((r) => r.month >= '1955-01').map((r) => { const o = { month: r.month }; K.forEach((k) => { o[k] = num(r[k]); }); return o; });
      let lastCpi = null, lastCpiM = null;
      R.forEach((r, i) => {
        if (r.cpi != null) { lastCpi = r.cpi; lastCpiM = r.month; }
        r.cpiL = lastCpi; r.cpiM = lastCpiM;
        const b = (k, n) => (i >= n && R[i - n][k] != null && r[k] != null ? r[k] - R[i - n][k] : null);
        r.ff6 = b('ff', 6); r.y1_3 = b('us1y', 3); r.cpi12 = b('cpi', 12);
        const win = (k, n) => R.slice(Math.max(0, i - n), i).map((q) => q[k]).filter((v) => v != null);
        const w10 = win('us10y', P.HIWIN), w2 = win('us2y', P.HIWIN);
        r.hi10 = r.us10y != null && w10.length >= P.HIWIN - 2 && r.us10y > Math.max(...w10) ? 1 : 0;
        r.hi2 = r.us2y != null && w2.length >= P.HIWIN - 2 && r.us2y > Math.max(...w2) ? 1 : 0;
        r.hi = r.hi10 || r.hi2 ? 1 : 0;
        const m6 = R.slice(Math.max(0, i - 5), i + 1).map((q) => q.us10y).filter((v) => v != null);
        r.y10off = r.us10y != null ? r.us10y - Math.max(...m6) : null;
        r.hike = r.ff6 != null && r.ff6 > P.HIKE ? 1 : 0;
        r.cut = r.ff6 != null && r.ff6 <= -0.25 ? 1 : 0;
        r.sir = r.cpiL != null && r.cpiL >= P.AMBER && r.y1_3 != null && r.y1_3 >= P.SIR1Y && r.y10off != null && r.y10off <= -P.SIR10Y ? 1 : 0;
        const ok = r.cpiL != null && r.ff != null;
        r.v2 = !ok ? null : r.cpiL >= P.RED && (r.hike || r.hi || r.sir) ? 0 : r.cpiL >= P.AMBER || r.sir ? 0.5 : 1;
        r.room = r.cpiL == null ? null : r.cpiL < 2.5 ? '피벗 여유' : r.cpiL < P.RED ? '피벗 제한' : '피벗 불가';
      });
      R.forEach((r, i) => { r.cli9 = i >= 9 && R[i - 9].cli_us != null ? R[i - 9].cli_us - 100 : null; });
      return R.filter((r) => r.month >= '1960-01');
    },
  });

  // ---------- turning points
  const episodes = (R, key, th, start) => {
    const s = R.filter((r) => r.month >= start && r[key] != null);
    const out = []; if (!s.length) return out;
    let pk = s[0], tr = null, bear = false;
    s.forEach((r) => {
      if (!bear) { if (r[key] > pk[key]) pk = r; else if (r[key] <= pk[key] * (1 - th)) { bear = true; tr = r; } }
      else if (r[key] < tr[key]) tr = r;
      else if (r[key] >= tr[key] * (1 + th)) { out.push({ pk, tr, open: false }); bear = false; pk = r; }
    });
    if (bear) out.push({ pk, tr, open: true });
    return out;
  };
  const IDX = [{ key: 'spx', name: 'S&P 500', th: 0.15, start: '1960-01' }, { key: 'kospi', name: 'KOSPI', th: 0.2, start: '1981-01' }];
  window.L40EP = episodes;
  dash.calc('m40_eps', {
    title: 'S&P 500·KOSPI 변곡점과 신호 점검',
    description: '월말 지수가 고점에서 S&P 500은 15%, KOSPI는 20% 이상 빠졌다가 저점에서 같은 폭만큼 오르면 한 번의 하락기로 봅니다. 고점 전 12개월(발표 시차 1개월 반영)에 경보 단계가 어디까지 올라갔는지, 고점 전후 6개월 안에 사이렌이 울렸는지, 저점 전후 연준이 금리를 내렸는지와 그때 물가를 적습니다.',
    inputs: ['m40'],
    fn: (m40) => {
      const at = {}; m40.forEach((r, i) => { at[r.month] = i; });
      const rows = [];
      IDX.forEach((ix) => episodes(m40, ix.key, ix.th, ix.start).forEach((e) => {
        const ip = at[e.pk.month], it = at[e.tr.month];
        const pre = m40.slice(Math.max(0, ip - 13), ip); // data available up to the month before the peak
        const minV = Math.min(...pre.map((q) => (q.v2 == null ? 1 : q.v2)));
        const first = pre.find((q) => q.v2 != null && q.v2 < 1);
        const after = m40.slice(ip, Math.min(m40.length, ip + 7)).find((q) => q.v2 != null && q.v2 < 1);
        const sirNear = m40.slice(Math.max(0, ip - 6), Math.min(m40.length, ip + 7)).filter((q) => q.sir).map((q) => q.month);
        const hiPre = pre.some((q) => q.hi);
        const dd = (e.tr[ix.key] / e.pk[ix.key] - 1) * 100;
        const q = m40[ip - 1] || e.pk;
        const cutM = m40.slice(Math.max(0, ip - 3), it + 1).find((x) => x.cut);
        const cpiT = (m40[it - 1] || e.tr).cpiL;
        const ih = m40.slice(ip, it + 1).findIndex((x) => x[ix.key] <= e.pk[ix.key] * 0.9);
        const hitR = m40[ip + Math.max(0, ih)], cpiH = (m40[ip + Math.max(0, ih) - 1] || hitR).cpiL;
        let verdict, vs;
        if (minV === 0) { verdict = `외통수 경보(0%) ${first ? (ip - at[first.month]) + '개월 전부터' : ''}`; vs = 1; }
        else if (minV === 0.5) { verdict = `주의(50%) ${first ? (ip - at[first.month]) + '개월 전부터' : ''}`; vs = 1; }
        else if (after) { verdict = at[after.month] === ip ? '고점 달에 경보' : `고점 ${at[after.month] - ip}개월 뒤 경보`; vs = 0; }
        else { verdict = '경보 없음'; vs = -1; }
        const crash = dd <= -30;
        const fit = (cpiH >= P.AMBER) === crash ? '부합' : '불일치';
        rows.push({
          id: `${ix.key}-${e.pk.month}`, idx: ix.name, key: ix.key, peak: e.pk.month, trough: e.tr.month + (e.open ? ' (진행)' : ''), trough_m: e.tr.month,
          dd, months: it - ip, cpi_pk: q.cpiL, cpi_hit: cpiH, hit: hitR.month, core_pk: q.core, ff6_pk: q.ff6, hi_pre: hiPre ? '돌파' : '—', sir_near: sirNear.length ? fm(sirNear[0]) : '—',
          verdict, vs, crash: crash ? '붕괴(−30% 이상)' : '조정', fit, cut: cutM ? fm(cutM.month) : '없음', cpi_tr: cpiT,
          note: `${ix.name} ${fm(e.pk.month)} 고점 → ${fm(e.tr.month)} 저점 ${f1(dd)}%. 고점 직전 美 물가 ${q.cpiL == null ? '—' : f1(q.cpiL)}%, 기준금리 6개월 ${q.ff6 == null ? '—' : f2s(q.ff6)}%p.`,
        });
      }));
      return rows.sort((a, b) => (a.idx === b.idx ? (a.peak < b.peak ? -1 : 1) : a.idx < b.idx ? 1 : -1));
    },
  });

  // corrections: CPI when the first 10%(S&P) / 15%(Nasdaq, KOSPI) fall is reached vs final depth (방송 3~6쪽 재현)
  dash.calc('m40_pivot', {
    title: '조정이 시작될 때 물가와 최종 낙폭',
    description: '1985년 이후 S&P 500은 10%, 나스닥·KOSPI는 15% 이상 떨어진 첫 달의 美 소비자물가(전달 발표치)와, 그 하락이 결국 어디까지 갔는지를 짝지었습니다. 같은 폭 반등하면 하락기가 끝난 것으로 봅니다.',
    inputs: ['m40'],
    fn: (m40) => {
      const out = [];
      [['spx', 'S&P 500', 0.1], ['ixic', '나스닥', 0.15], ['kospi', 'KOSPI', 0.15]].forEach(([k, name, th]) => episodes(m40, k, th, '1985-01').forEach((e) => {
        const i0 = m40.findIndex((r) => r.month === e.pk.month), i1 = m40.findIndex((r) => r.month === e.tr.month);
        const hit = m40.slice(i0, i1 + 1).find((r) => r[k] <= e.pk[k] * (1 - th)) || e.tr;
        const ih = m40.findIndex((r) => r.month === hit.month);
        const cpi = (m40[ih - 1] || hit).cpiL;
        const cut = m40.slice(ih, ih + 7).some((r) => r.cut);
        out.push({ id: `${k}-${e.pk.month}`, idx: name, key: k, peak: e.pk.month, hit: hit.month, trough: e.tr.month, cpi, dd: (e.tr[k] / e.pk[k] - 1) * 100, cut: cut ? 1 : 0, open: e.open ? 1 : 0 });
      }));
      return out;
    },
  });

  dash.calc('m40_sum', {
    title: '물가와 조정 깊이 요약',
    description: '조정이 시작될 때 美 물가가 3% 이상이었는지로 1985년 이후 조정을 나누고, 그중 −30% 이상 붕괴로 커진 비율을 셉니다. 미국(S&P 500·나스닥)과 KOSPI를 따로 셉니다. 진행 중인 하락은 뺍니다.',
    inputs: ['m40_pivot', 'm40_eps'],
    fn: (m40_pivot, m40_eps) => {
      const done = m40_pivot.filter((r) => !r.open);
      const g = (f) => { const a = done.filter(f); const c = a.filter((r) => r.dd <= -30).length; return [a.length, c, a.length ? (c / a.length) * 100 : null]; };
      const [us_hi_n, us_hi_c, us_hi_p] = g((r) => r.key !== 'kospi' && r.cpi >= P.AMBER);
      const [us_lo_n, us_lo_c, us_lo_p] = g((r) => r.key !== 'kospi' && r.cpi < P.AMBER);
      const [kr_hi_n, kr_hi_c, kr_hi_p] = g((r) => r.key === 'kospi' && r.cpi >= P.AMBER);
      const [kr_lo_n, kr_lo_c, kr_lo_p] = g((r) => r.key === 'kospi' && r.cpi < P.AMBER);
      const sc = m40_eps.filter((e) => e.key === 'spx' && e.dd <= -30);
      return [{ us_hi_n, us_hi_c, us_hi_p, us_lo_n, us_lo_c, us_lo_p, kr_hi_n, kr_hi_c, kr_hi_p, kr_lo_n, kr_lo_c, kr_lo_p, spx_crash_n: sc.length, spx_crash_warned: sc.filter((e) => e.vs > 0).length }];
    },
  });

  // ---------- backtests
  const runBT = (px, pos, a, b) => {
    let eq = 1, pk = 1, mdd = 0, prev = null, tr = 0, cash = 0;
    for (let i = a; i < b; i++) {
      const p = pos[i]; if (prev != null && p !== prev) { tr++; eq *= 1 - P.COST * Math.abs(p - prev); }
      prev = p; cash += 1 - p; eq *= p * (px[i + 1] / px[i]) + (1 - p) * (1 + P.CASH / 12); pk = Math.max(pk, eq); mdd = Math.min(mdd, eq / pk - 1);
    }
    return { cagr: (eq ** (12 / (b - a)) - 1) * 100, mdd: mdd * 100, tr, cash: (cash / (b - a)) * 100 };
  };
  dash.calc('lee_v2', {
    title: '이은택 기준 정교화(T4): 기존 판정 + 외통수 경보',
    description: '기존 채택 규칙(T2: 재고 사이클·물가·금리 단계 + 10% 조정 재진입)에 두 가지를 더합니다. ① 외통수 경보가 0%면 재고 사이클과 상관없이 0%. ② 10% 조정 재진입은 경보가 100%일 때(물가 3% 미만, 사이렌 없음 = 연준이 피벗할 수 있을 때)만 합니다. 거시 지표는 기존과 같이 한 달 늦춘 값입니다.',
    inputs: ['lee_check', 'm40'],
    fn: (lee_check, m40) => {
      const by = {}; m40.forEach((r) => { by[r.month] = r; });
      let prev = null;
      return lee_check.map((r) => {
        const q = by[r.data_month] || {}; const v2 = q.v2 == null ? 1 : q.v2;
        let base = r.base; if (v2 === 0) base = 0;
        const re = base < 1 && r.dd <= -10 && v2 === 1;
        const pos = re ? 1 : base;
        const sig = prev != null && pos !== prev ? (pos > prev ? 1 : -1) : 0;
        const why = sig ? `주식 ${prev * 100}% → ${pos * 100}%. ` + (re ? '10% 조정 + 피벗 여력(물가 3% 미만) → 매수' : v2 === 0 && r.base > 0 ? `외통수 경보: 美 물가 ${f1(q.cpiL)}%에 ${[q.hike && '연준 인상', q.hi && '금리 5년 고점 돌파', q.sir && '사이렌'].filter(Boolean).join('·')}` : r.reason) : null;
        prev = pos;
        return { month: r.month, data_month: r.data_month, kospi: r.kospi, t2: r.pos, v2, pos, pos_pct: pos * 100, sig, why, reason: r.reason, dd: r.dd, cpi: q.cpiL, sir: q.sir || 0, hi: q.hi || 0, hike: q.hike || 0 };
      });
    },
  });
  dash.calc('m40_bt', {
    title: '외통수 경보 규칙의 과거 성과',
    description: '경보 단계대로 주식 비중을 0·50·100%로 바꿨을 때(현금 연 2.5%, 거래비용 0.1%, 지표는 두 달 늦춰 반영)와 계속 보유했을 때의 연평균 수익률과 최대낙폭입니다. 배당은 빠진 가격지수 기준입니다. KOSPI 2006년 이후는 기존 이은택 기준(T2)과 정교화 규칙(T4)도 함께 비교합니다.',
    inputs: ['m40', 'lee_v2'],
    fn: (m40, lee_v2) => {
      const out = [];
      [['spx', 'S&P 500', '1985-01'], ['spx', 'S&P 500', '2000-01'], ['kospi', 'KOSPI', '1990-01']].forEach(([k, name, st]) => {
        const R = m40.filter((r) => r.month >= addM(st, -2) && r[k] != null);
        const a = R.findIndex((r) => r.month === st), b = R.length - 1;
        if (a < 2) return;
        const px = R.map((r) => r[k]);
        const pos = R.map((r, i) => (i >= 2 && R[i - 2].v2 != null ? R[i - 2].v2 : 1));
        const S = runBT(px, pos, a, b), H = runBT(px, R.map(() => 1), a, b);
        out.push({ id: `${k}-${st}-v2`, idx: name, period: `${fm(st)}~`, rule: '외통수 경보(0·50·100%)', cagr: S.cagr, mdd: S.mdd, trades: S.tr, cash: S.cash, hold_cagr: H.cagr, hold_mdd: H.mdd });
      });
      const L = lee_v2, a = L.findIndex((r) => r.month === '2006-01'), b = L.length - 1;
      if (a >= 0) {
        const px = L.map((r) => r.kospi), H = runBT(px, L.map(() => 1), a, b);
        [['t2', '기존 이은택 기준(T2)'], ['pos', '정교화(T4) = T2 + 외통수 경보']].forEach(([f, nm]) => {
          const S = runBT(px, L.map((r) => r[f]), a, b);
          out.push({ id: `kospi-2006-${f}`, idx: 'KOSPI', period: '2006.01~', rule: nm, cagr: S.cagr, mdd: S.mdd, trades: S.tr, cash: S.cash, hold_cagr: H.cagr, hold_mdd: H.mdd });
        });
        const m = L.findIndex((r) => r.month === '2016-01');
        [['2006.01~2015.12', a, m], ['2016.01~', m, b]].forEach(([per, x, y]) => {
          const h = runBT(px, L.map(() => 1), x, y);
          [['t2', '기존 이은택 기준(T2)'], ['pos', '정교화(T4)']].forEach(([f, nm]) => { const S = runBT(px, L.map((r) => r[f]), x, y); out.push({ id: `kospi-${per}-${f}`, idx: 'KOSPI', period: per, rule: nm, cagr: S.cagr, mdd: S.mdd, trades: S.tr, cash: S.cash, hold_cagr: h.cagr, hold_mdd: h.mdd }); });
        });
      }
      return out;
    },
  });

  // ---------- latest
  dash.calc('m40_latest', {
    title: '외통수 경보 현재 판정',
    description: '가장 최근 달의 물가·금리·경기선행·수출가격 값과 경보 단계, 정교화 규칙(T4)의 KOSPI 비중입니다.',
    inputs: ['m40', 'lee_v2', 'm40_sig'],
    fn: (m40, lee_v2, m40_sig) => {
      const last = [...m40].reverse().find((r) => r.ff != null && r.us10y != null);
      const sg = m40_sig[0];
      const sigTxt = sg ? `마지막 시그널 <b>${sg.side_label}</b>: ${fmK(sg.month)} 판정 → ${fm(sg.exec)}말 실행, S&P 500 <b>${sg.spx == null ? '—' : f0(sg.spx)}</b>${sg.spx_live ? '(현재)' : ''} · KOSPI <b>${sg.kospi == null ? '—' : f0(sg.kospi)}</b>${sg.kospi_live ? '(현재)' : ''}` : '시그널 없음';
      const lastOf = (k) => [...m40].reverse().find((r) => r[k] != null) || {};
      const run = (f) => { let k = m40.indexOf(last); const v = f(last); while (k > 0 && f(m40[k - 1]) === v) k--; return { m: m40[k].month, n: m40.indexOf(last) - k + 1 }; };
      const prevOn = (f) => { const r = [...m40.slice(0, m40.indexOf(last) + 1)].reverse().find(f); return r ? fmK(r.month) : '없음'; };
      const cli = lastOf('cli_us'), ic = m40.indexOf(cli), cli6 = ic >= 6 ? cli.cli_us - m40[ic - 6].cli_us : null;
      const x = lastOf('kr_xp_yoy'), dr = lastOf('kr_dram_yoy'), sx = lastOf('sticky_xs'), co = lastOf('core');
      const t4 = lee_v2[lee_v2.length - 1];
      const lastSig = [...lee_v2].reverse().find((r) => r.sig);
      const st = last.v2 === 0 ? '외통수 경보: 주식 0%' : last.v2 === 0.5 ? '주의: 주식 50%' : '정상: 주식 100%';
      const rv = run((r) => r.v2);
      return [{
        month: last.month, cpi_m: last.cpiM, cpi: last.cpiL, core: co.core, core_m: co.month, sx: sx.sticky_xs, ff: last.ff, ff6: last.ff6, y10: last.us10y, y2: last.us2y, y1_3: last.y1_3, y10off: last.y10off,
        room: last.room, room_sig: last.room === '피벗 여유' ? 1 : last.room === '피벗 불가' ? -1 : 0,
        rate_label: last.hike ? '연준 인상 중' : last.hi ? '금리 5년 고점 돌파' : '추세적 긴축 아님', rate_sig: last.hike || last.hi ? -1 : 1,
        rate_since: last.hi ? `5년 고점 돌파: <b>${fmK(run((r) => r.hi).m)}</b>부터` : `마지막 5년 고점 돌파: <b>${prevOn((r) => r.hi)}</b>`,
        sir_label: last.sir ? '사이렌 켜짐' : '사이렌 꺼짐', sir_sig: last.sir ? -1 : 1,
        sir_since: last.sir ? `<b>${fmK(run((r) => r.sir).m)}</b>부터 · 1년물 3개월 ${f2s(last.y1_3)}%p, 10년물 6개월 고점 대비 ${f2s(last.y10off)}%p` : `마지막 사이렌: <b>${prevOn((r) => r.sir)}</b>`,
        cli: cli.cli_us, cli_m: cli.month, cli6, cli_label: cli.cli_us >= 100 && cli6 > 0 ? '호황 → 물가 상승 압력' : cli.cli_us >= 100 ? '추세 위, 둔화' : '추세 아래', cli_sig: cli.cli_us >= 100 && cli6 > 0 ? -1 : 0,
        xp: x.kr_xp_yoy, xp_m: x.month, dram: dr.kr_dram_yoy, dram_m: dr.month,
        v2: last.v2, state: st, state_sig: last.v2 === 1 ? 1 : last.v2 === 0 ? -1 : 0, v2_since: `<b>${fmK(rv.m)}</b>부터 · <b>${rv.n}개월째</b>`,
        t4: t4 ? `주식 ${t4.pos_pct}%` : '—', t4_sig: t4 ? (t4.pos === 1 ? 1 : t4.pos === 0 ? -1 : 0) : 0, t4_month: t4 ? t4.month : null, sig_last: sigTxt, t4_last: lastSig ? `마지막 변경 <b>${fmK(lastSig.month)}</b>: ${lastSig.why}` : '변경 없음',
      }];
    },
  });


  // ---------- 매도·매수 시그널 (히스테리시스: 0%로 떨어지면 매도, 100%로 돌아오면 매수)
  dash.calc('m40_sig', {
    title: '외통수 경보 매도·매수 시그널 일지',
    description: '경보가 처음 0%로 떨어진 달을 매도, 그 뒤 처음 100%(정상)로 돌아온 달을 매수 시그널로 봅니다. 50% 단계를 오가는 것은 차트 음영으로만 보여 줍니다. 판정 달의 물가는 다음 달 중순에 발표되므로 실행은 판정 다음 달 말 종가로 잡고, 그 종가의 S&P 500·KOSPI 값을 적습니다(그 달이 진행 중이면 최신 값). "다음 신호까지"는 실행 종가에서 다음 반대 신호의 실행 종가(마지막 신호는 최신 값)까지의 지수 변화이며, 매도 뒤 하락·매수 뒤 상승이면 적중입니다.',
    inputs: ['m40'],
    fn: (m40) => {
      const by = {}; m40.forEach((r) => { by[r.month] = r; });
      const lastRow = m40[m40.length - 1];
      const latest = (k) => [...m40].reverse().find((r) => r[k] != null);
      let out = null; const S = [];
      m40.forEach((r) => {
        if (r.v2 == null) return;
        if (out === null) { out = r.v2 === 0; return; }
        let side = null;
        if (!out && r.v2 === 0) { side = 'sell'; out = true; } else if (out && r.v2 === 1) { side = 'buy'; out = false; }
        if (!side) return;
        const em = addM(r.month, 1);
        const o = { id: r.month, side, side_label: side === 'sell' ? '매도' : '매수', month: r.month, exec: em, cpi: r.cpiL,
          why: side === 'sell' ? `美 물가 ${f1(r.cpiL)}% + ${[r.hike && '연준 인상', r.hi && '금리 5년 고점 돌파', r.sir && '사이렌'].filter(Boolean).join('·')}` : `美 물가 ${f2(r.cpiL)}%(3% 미만), 사이렌 없음 → 피벗 여력 회복` };
        ['spx', 'kospi'].forEach((k) => {
          const e = by[em]; let v = e && e[k] != null ? e[k] : null, m = em;
          if (v == null) { const L = latest(k); if (L && L.month >= r.month && !by[em]) { v = L[k]; m = L.month; } }
          o[k] = v; o[k + '_m'] = v == null ? null : m; o[k + '_live'] = v != null && m === lastRow.month;
        });
        S.push(o);
      });
      S.forEach((o, i) => {
        const nx = S[i + 1]; o.open = !nx;
        ['spx', 'kospi'].forEach((k) => {
          const end = nx ? nx[k] : (latest(k) || {})[k];
          o[k + '_chg'] = o[k] != null && end != null ? (end / o[k] - 1) * 100 : null;
          const win = m40.filter((q) => q.month >= o[k + '_m'] && (!nx || q.month <= nx[k + '_m']) && q[k] != null).map((q) => q[k]);
          o[k + '_low'] = o[k] != null && win.length ? (Math.min(...win) / o[k] - 1) * 100 : null;
          o[k + '_hit'] = o[k + '_chg'] == null || (o.open && Math.abs(o[k + '_chg']) < 1e-9) ? null : (o.side === 'sell' ? o[k + '_chg'] < 0 : o[k + '_chg'] > 0) ? 1 : 0;
        });
      });
      return S.reverse();
    },
  });


  // ---------- 이은택 관점(그가 반복해서 쓰는 판단 기준)을 40년 자료로 재현
  // 기존 lee_check(T2)와 같은 규칙: 재고 3개월 평균 전년비>0 → 50%, 그 상태에서 美 물가>3% → 0%,
  // 금리 6개월 +0.25%p 이상 & 물가>3% → 0%, 12개월 고점 −10% 이하이고 (물가>3% & 10년물 6개월 상승)이 아니면 100%.
  // 거시 지표는 한 달 늦춰 씀. 재고: KOSPI = 한국 제조업 재고율(통계청, 1985~), S&P = 美 제조·유통 재고/매출(실질, 1967~).
  // 금리: 두 지수 모두 美 10년물(기존 판정의 대출금리 대신; 대시보드 검증에서 결과가 비슷했음).
  const LL = { INV: 0, RATE: 0.25, CPI: 3, DD: -0.10 };
  dash.calc('lee_long', {
    title: '이은택 관점 기준의 40년 재현 (S&P 500 1960~, KOSPI 1981~)',
    description: '기존 "이은택 관점" 판정(재고 사이클 + 美 물가 3% + 금리 상승 + 10% 조정 재진입)을 긴 자료로 다시 계산합니다. 재고는 KOSPI에 한국 제조업 재고율(통계청 광업제조업동향조사, 1985~), S&P 500에 美 실질 제조·유통 재고/매출 비율(FRED, 1967~)을 쓰고, 금리는 두 지수 모두 美 10년물 6개월 변화로 대신합니다. 재고 자료가 없는 초기(KOSPI 1981~86, S&P 1960~68)는 재고 경고 없이 물가·금리만으로 판정합니다. 지표는 한 달 늦춰 반영합니다.',
    inputs: ['m40', 'kr_monthly', 'kr_inv_hist'],
    fn: (m40, kr_monthly, kr_inv_hist) => {
      const krInv = {}; kr_inv_hist.forEach((r) => { krInv[r.month] = num(r.inv_ratio); }); kr_monthly.forEach((r) => { const v = num(r.inv_ratio); if (v != null) krInv[r.month] = v; });
      const out = [];
      [['spx', 'S&P 500', '1960-01'], ['kospi', 'KOSPI', '1981-01']].forEach(([key, name, start]) => {
        const R = m40.map((r) => ({ month: r.month, px: r[key], cpi: r.cpiL, y: r.us10y, inv: key === 'kospi' ? (krInv[r.month] ?? null) : r.us_isr ?? null }));
        R.forEach((r, i) => { r.inv3 = i >= 2 && [0, 1, 2].every((k) => R[i - k].inv != null) ? (R[i].inv + R[i - 1].inv + R[i - 2].inv) / 3 : null; });
        R.forEach((r, i) => {
          r.inv3y = i >= 12 && r.inv3 != null && R[i - 12].inv3 != null ? (key === 'kospi' ? r.inv3 - R[i - 12].inv3 : (r.inv3 / R[i - 12].inv3 - 1) * 100) : null;
          r.y6 = i >= 6 && r.y != null && R[i - 6].y != null ? r.y - R[i - 6].y : null;
          const w = R.slice(Math.max(0, i - 11), i + 1).map((q) => q.px).filter((v) => v != null);
          r.dd = r.px != null && w.length ? r.px / Math.max(...w) - 1 : null;
        });
        let prev = null;
        for (let i = 1; i < R.length; i++) {
          const r = R[i], q = R[i - 1];
          if (r.month < start || r.px == null || q.cpi == null) continue;
          const inv_na = q.inv3y == null;
          const inv_f = !inv_na && q.inv3y > LL.INV;
          const inf_f = q.cpi > LL.CPI;
          const ri_f = q.y6 != null && q.y6 >= LL.RATE && inf_f;
          const base = (inv_f && inf_f) || ri_f ? 0 : inv_f ? 0.5 : 1;
          const nw_f = inf_f && q.y6 != null && q.y6 > 0;
          const re_f = base < 1 && r.dd != null && r.dd <= LL.DD && !nw_f;
          const pos = re_f ? 1 : base;
          const sig = prev != null && pos !== prev ? (pos > prev ? 1 : -1) : 0;
          const reason = re_f ? '12개월 고점 대비 10% 이상 조정, 물가·10년물 동반 상승 아님 → 매수 기회' : pos === 0 ? (ri_f && !(inv_f && inf_f) ? '금리 상승과 물가 3% 초과가 겹침' : '재고가 쌓이는데 물가도 3%를 넘음') : pos === 0.5 ? '재고가 쌓이기 시작했지만 물가는 3% 이하' : inv_na ? '재고 자료 전 · 물가·금리 경고 없음' : '재고가 줄어드는 회복 국면';
          out.push({ id: key + '-' + r.month, key, idx: name, month: r.month, data_month: q.month, px: r.px, pos, pos_pct: pos * 100, prev_pct: prev == null ? null : prev * 100, sig, reason, inv3y: q.inv3y, inv_na: inv_na ? 1 : 0, cpi: q.cpi, y6: q.y6, dd: r.dd == null ? null : r.dd * 100, inv_f: inv_f ? 1 : 0, inf_f: inf_f ? 1 : 0, ri_f: ri_f ? 1 : 0, nw_f: nw_f ? 1 : 0, re_f: re_f ? 1 : 0 });
          prev = pos;
        }
      });
      return out;
    },
  });

  dash.calc('lee_long_sig', {
    title: '이은택 관점 기준 매도·매수 시그널 일지 (40년)',
    description: '이은택 관점 판정이 주식 0%로 떨어진 달을 매도, 그 뒤 처음 100%로 돌아온 달을 매수로 봅니다(50% 단계는 차트 음영). 날짜는 판정이 반영된 달(지표 발표 한 달 뒤)이고 지수는 그 달 말 값입니다. "다음 신호까지"는 다음 반대 신호(마지막은 최신 값)까지의 지수 변화, "그 사이 최대 하락"은 그 사이 가장 낮은 월말 값까지의 하락입니다.',
    inputs: ['lee_long'],
    fn: (lee_long) => {
      const out = [];
      ['spx', 'kospi'].forEach((key) => {
        const R = lee_long.filter((r) => r.key === key); if (!R.length) return;
        let st = R[0].pos === 0 ? 0 : 1; const S = [];
        R.forEach((r, i) => {
          if (!i) return;
          if (st === 1 && r.pos === 0) { st = 0; S.push({ r, side: 'sell' }); } else if (st === 0 && r.pos === 1) { st = 1; S.push({ r, side: 'buy' }); }
        });
        const last = R[R.length - 1];
        S.forEach((e, i) => {
          const nx = S[i + 1], end = nx ? nx.r : last;
          const win = R.filter((q) => q.month >= e.r.month && q.month <= end.month).map((q) => q.px);
          const chg = (end.px / e.r.px - 1) * 100;
          out.push({ id: `${key}-${e.r.month}`, key, idx: e.r.idx, side: e.side, side_label: e.side === 'sell' ? '매도' : '매수', month: e.r.month, data_month: e.r.data_month, px: e.r.px, why: e.r.reason, cpi: e.r.cpi, inv3y: e.r.inv3y, inv_na: e.r.inv_na, y6: e.r.y6, dd: e.r.dd,
            chg, low: (Math.min(...win) / e.r.px - 1) * 100, open: !nx, live: e.r.month === last.month, hit: !nx && e.r.month === last.month ? null : (e.side === 'sell' ? chg < 0 : chg > 0) ? 1 : 0 });
        });
      });
      return out.sort((a, b) => (a.month < b.month ? 1 : a.month > b.month ? -1 : a.key < b.key ? -1 : 1));
    },
  });

  // ---------- drawings
  const fail = (el, s) => window.KD.fail(el, s);
  const one = (id) => { const d = dash.data(id); return d.status === 'ok' && d.data.length ? d.data[0] : null; };
  const st = { from: '1800-01', view: '1800-01' };
  dash.draw('m40Pill', (el) => {
    const r = one('m40_latest'); const s = r && r[el.dataset.sig];
    el.textContent = r && r[el.dataset.field] != null ? r[el.dataset.field] : '—';
    el.classList.toggle('pos', s > 0); el.classList.toggle('neg', s < 0); el.classList.toggle('neu', s === 0);
  });

  function chart(el, rows, o) {
    el.replaceChildren();
    const W = Math.max(280, el.clientWidth || 600); let H = o.height || 260;
    let pts = rows.map((r) => ({ ...r, _d: new Date(r.month + '-01T00:00:00Z') }));
    if (!pts.length) return;
    el._all = [pts[0].month, pts[pts.length - 1].month];
    { const zf = el.dataset.zf || st.view, zt = el.dataset.zt || '9999-99'; const sub = pts.filter((p) => p.month >= zf && p.month <= zt); if (sub.length >= 3) pts = sub; }
    el._shown = [pts[0].month, pts[pts.length - 1].month];
    if (el._zoomSync) el._zoomSync();
    const hid = new Set((el.dataset.hide || '').split(',').filter((v) => v !== '').map(Number));
    if (hid.size && o.series.some((q) => !hid.has(q.c))) o = { ...o, series: o.series.filter((q) => !hid.has(q.c)) };
    const vals = []; o.series.filter((s) => !s.y2).forEach((s) => pts.forEach((p) => { const v = p[s.key]; if (v != null && isFinite(v) && (!o.log || v > 0)) vals.push(v); }));
    (o.refs || []).forEach((r) => vals.push(r.y));
    let lo = d3.min(vals), hi = d3.max(vals);
    if (o.clip) { lo = Math.max(lo, o.clip[0]); hi = Math.min(hi, o.clip[1]); }
    if (o.log) { lo *= 0.9; hi *= 1.1; } else { const pad = (hi - lo) * 0.06 || 1; lo -= pad; hi += pad; }
    const y = (o.log ? d3.scaleLog() : d3.scaleLinear()).domain([lo, hi]).clamp(!!o.clip);
    let yt = o.log ? y.ticks(6).filter((t) => [1, 2, 5].includes(+String(t)[0])) : y.ticks(5); if (o.log && yt.length < 3) yt = y.ticks(4);
    const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', o.aria || '');
    const meas = svg.append('g').attr('font-size', 'var(--cds-font-size-caption)'); let ml = 0;
    yt.forEach((t) => { ml = Math.max(ml, meas.append('text').text(o.yFmt(t)).node().getComputedTextLength()); }); meas.remove();
    // 오른쪽 축(로그) 시리즈: series에 y2: true
    const S2 = o.series.filter((s) => s.y2); let y2 = null, yt2 = [], f2x = null;
    if (S2.length) {
      const v2 = []; S2.forEach((s) => pts.forEach((p) => { const v = p[s.key]; if (v != null && v > 0) v2.push(v); }));
      if (v2.length) { y2 = d3.scaleLog().domain([d3.min(v2) * 0.9, d3.max(v2) * 1.1]); yt2 = y2.ticks(6).filter((t) => [1, 2, 5].includes(+String(t)[0])); if (yt2.length < 3) yt2 = y2.ticks(4); f2x = S2[0].yFmt || f0; }
    }
    let mr2 = 0; if (y2) { const mm = svg.append('g').attr('font-size', 'var(--cds-font-size-caption)'); yt2.forEach((t) => { mr2 = Math.max(mr2, mm.append('text').text(f2x(t)).node().getComputedTextLength()); }); mm.remove(); }
    const m = { t: 18, r: y2 ? Math.ceil(mr2) + 12 : 14, b: 24, l: Math.ceil(ml) + 10 };
    const x = d3.scaleUtc().domain(d3.extent(pts, (p) => p._d)).range([m.l, W - m.r]);
    // signal flags: labels stacked in bands above (sell) and below (buy) the plot
    const FL = [], BAND = 28, GAP = o.flagGap || 78, HALF = o.flagHalf || 38, LVMAX = o.flagLevels || 4, lv = { sell: 0, buy: 0 };
    ['sell', 'buy'].forEach((side) => {
      const ends = [];
      (o.flags || []).filter((f) => f.side === side).map((f) => ({ ...f, p: pts.find((q) => q.month === f.month) })).filter((f) => f.p && f.p[f.key] != null)
        .sort((a, b) => a.p._d - b.p._d).forEach((f) => {
          const fx = Math.min(Math.max(x(f.p._d), m.l + HALF), W - m.r - HALF); f.lx = fx; let k = ends.findIndex((e) => fx - e > GAP); if (k < 0) { k = ends.length < LVMAX ? ends.length : ends.indexOf(Math.min(...ends)); }
          ends[k] = fx; f.lv = k; FL.push(f); lv[side] = Math.max(lv[side], k + 1);
        });
    });
    const xt = lv.sell * BAND, xb = lv.buy * BAND;
    H += xt + xb; m.t += xt; m.b += xb;
    y.range([H - m.b, m.t]); if (y2) y2.range([H - m.b, m.t]);
    svg.attr('viewBox', `0 0 ${W} ${H}`);
    const g = svg.append('g');
    if (o.shade) {
      const tone = { 0: 'var(--color-bad)', 0.5: 'var(--cds-chart-muted)', bear: 'var(--cds-chart-muted)' }; let i = 0;
      while (i < pts.length) { const s = o.shade(pts[i]); let j = i; while (j + 1 < pts.length && o.shade(pts[j + 1]) === s) j++;
        if (s != null && tone[s]) { const x0 = x(pts[i]._d), x1 = j + 1 < pts.length ? x(pts[j + 1]._d) : W - m.r; g.append('rect').attr('x', x0).attr('y', m.t).attr('width', Math.max(1, x1 - x0)).attr('height', H - m.b - m.t).style('fill', tone[s]).attr('opacity', s === 0 ? 0.14 : 0.22); }
        i = j + 1; }
    }
    yt.forEach((t) => { g.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(t)).attr('y2', y(t)).style('stroke', 'var(--cds-chart-grid)');
      g.append('text').attr('x', m.l - 6).attr('y', y(t)).attr('dy', '0.32em').attr('text-anchor', 'end').style('fill', 'var(--cds-text-secondary)').attr('font-size', 'var(--cds-font-size-caption)').text(o.yFmt(t)); });
    x.ticks(Math.max(2, Math.min(10, Math.floor((W - m.l) / 70)))).forEach((t) => g.append('text').attr('x', x(t)).attr('y', H - m.b + 18).attr('text-anchor', 'middle').style('fill', 'var(--cds-text-secondary)').attr('font-size', 'var(--cds-font-size-caption)').text(d3.utcFormat(pts[pts.length - 1]._d - pts[0]._d < 4.5 * 365.25 * 864e5 ? '%y.%m' : '%Y')(t)));
    g.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', H - m.b).attr('y2', H - m.b).style('stroke', 'var(--cds-chart-axis)');
    (o.refs || []).forEach((r) => { g.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(r.y)).attr('y2', y(r.y)).style('stroke', 'var(--cds-chart-reference)').attr('stroke-dasharray', '4 3');
      if (r.label) g.append('text').attr('x', W - m.r).attr('y', y(r.y) - 4).attr('text-anchor', 'end').style('fill', 'var(--cds-text-secondary)').attr('font-size', 'var(--cds-font-size-caption)').text(r.label); });
    (o.vlines || []).forEach((v) => { const p = pts.find((q) => q.month === v.month); if (!p) return; g.append('line').attr('x1', x(p._d)).attr('x2', x(p._d)).attr('y1', m.t).attr('y2', H - m.b).style('stroke', v.color || 'var(--color-bad)').attr('stroke-dasharray', '2 3').attr('opacity', 0.5); });
    if (y2) yt2.forEach((t) => g.append('text').attr('x', W - m.r + 6).attr('y', y2(t)).attr('dy', '0.32em').attr('text-anchor', 'start').style('fill', dash.colors[S2[0].c]).attr('font-size', 'var(--cds-font-size-caption)').text(f2x(t)));
    o.series.forEach((s) => {
      if (s.y2 && !y2) return;
      const yy = s.y2 ? y2 : y, lg = s.y2 || o.log;
      const ln = d3.line().defined((p) => p[s.key] != null && isFinite(p[s.key]) && (!lg || p[s.key] > 0)).x((p) => x(p._d)).y((p) => yy(p[s.key]));
      g.append('path').datum(pts).attr('d', ln).attr('fill', 'none').style('stroke', s.muted ? 'var(--cds-chart-muted)' : dash.colors[s.c]).attr('stroke-width', s.w || 1.6).attr('stroke-linejoin', 'round');
    });
    (o.marks || []).forEach((mk) => {
      const p = pts.find((q) => q.month === mk.month); if (!p || p[mk.key] == null) return;
      const cx = x(p._d), cy = y(p[mk.key]);
      if (mk.type === 'dot') { g.append('circle').attr('cx', cx).attr('cy', cy).attr('r', mk.r || 3.5).style('fill', mk.color).style('stroke', 'var(--color-panel)').attr('stroke-width', 1); return; }
      const up = mk.type === 'trough';
      g.append('path').attr('d', up ? `M${cx},${cy + 4} l-5,9 l10,0 z` : `M${cx},${cy - 4} l-5,-9 l10,0 z`).style('fill', 'none').style('stroke', 'var(--cds-text-secondary)').attr('stroke-width', 1.2);
      if (mk.label) g.append('text').attr('x', cx).attr('y', up ? cy + 24 : cy - 16).attr('text-anchor', 'middle').attr('font-size', 10).style('fill', 'var(--cds-text-secondary)').text(mk.label);
    });
    FL.forEach((f) => {
      const cx = x(f.p._d), cy = y(f.p[f.key]), sell = f.side === 'sell', col = sell ? 'var(--color-bad)' : 'var(--color-ok)';
      const ly = sell ? 18 + f.lv * BAND : H - m.b + 30 + f.lv * BAND;
      g.append('line').attr('x1', cx).attr('x2', cx).attr('y1', sell ? ly + 18 : cy).attr('y2', sell ? cy : ly - 10).style('stroke', col).attr('stroke-width', 1).attr('opacity', 0.55);
      g.append('circle').attr('cx', cx).attr('cy', cy).attr('r', 4.5).style('fill', col).style('stroke', 'var(--color-panel)').attr('stroke-width', 1.5);
      const t = g.append('text').attr('x', f.lx).attr('y', ly).attr('text-anchor', 'middle').attr('font-size', o.flagFont || 11);
      t.append('tspan').attr('x', f.lx).style('fill', col).attr('font-weight', 600).text(f.l1);
      t.append('tspan').attr('x', f.lx).attr('dy', '1.15em').style('fill', 'var(--color-fg)').text(f.l2);
    });
    const hl = g.append('line').attr('y1', m.t).attr('y2', H - m.b).style('stroke', 'var(--cds-chart-axis)').attr('opacity', 0);
    const tip = document.createElement('div'); tip.className = 'kd-tip'; tip.hidden = true; el.append(tip);
    const bis = d3.bisector((p) => p._d).center;
    const selR = g.append('rect').attr('y', m.t).attr('height', H - m.t - m.b).style('fill', 'var(--cds-chart-muted)').attr('opacity', 0).attr('pointer-events', 'none');
    let dragX = null;
    const toM = (d) => d.toISOString().slice(0, 7);
    svg.append('rect').attr('x', m.l).attr('y', m.t).attr('width', W - m.l - m.r).attr('height', H - m.t - m.b).attr('fill', 'transparent').style('cursor', 'crosshair')
      .on('pointerdown', (ev) => { if (ev.pointerType === 'touch') return; dragX = d3.pointer(ev)[0]; selR.attr('x', dragX).attr('width', 0).attr('opacity', 0.35); })
      .on('pointerup', (ev) => {
        if (dragX == null) return; const x1 = d3.pointer(ev)[0], a = Math.min(dragX, x1), b = Math.max(dragX, x1); dragX = null; selR.attr('opacity', 0);
        if (b - a < 12) return; const zf = toM(x.invert(a)), zt = toM(x.invert(b)); if (zf === zt) return;
        el.dataset.zf = zf; el.dataset.zt = zt; dash.draw(el.dataset.draw);
      })
      .on('dblclick', () => { delete el.dataset.zf; delete el.dataset.zt; el.dataset.zf = '1800-01'; dash.draw(el.dataset.draw); })
      .on('pointermove', (ev) => {
        const [mx] = d3.pointer(ev);
        if (dragX != null) { selR.attr('x', Math.min(dragX, mx)).attr('width', Math.abs(mx - dragX)); }
        const p = pts[bis(pts, x.invert(mx))]; if (!p) return;
        hl.attr('x1', x(p._d)).attr('x2', x(p._d)).attr('opacity', 1); tip.replaceChildren();
        const d = document.createElement('div'); d.className = 'd'; d.textContent = fm(p.month) + (o.tipExtra ? ' · ' + o.tipExtra(p) : ''); tip.append(d);
        FL.filter((f) => f.month === p.month && f.tip).forEach((f) => { const q = document.createElement('div'); q.className = 'r'; q.textContent = f.tip; tip.append(q); });
        o.series.forEach((s) => { const v = p[s.key]; const r = document.createElement('div'); r.className = 'r'; const sw = document.createElement('i'); sw.style.background = s.muted ? 'var(--cds-chart-muted)' : dash.colors[s.c]; const t = document.createElement('span'); t.textContent = `${s.name} ${v == null ? '—' : (s.tipFmt || o.tipFmt)(v)}`; r.append(sw, t); tip.append(r); });
        tip.hidden = false; const sc = el.clientWidth / W, px = x(p._d) * sc, tw = tip.offsetWidth;
        tip.style.left = Math.min(Math.max(0, px + 12 + tw > el.clientWidth ? px - tw - 12 : px + 12), Math.max(0, el.clientWidth - tw)) + 'px'; tip.style.top = '4px';
      })
      .on('pointerleave', () => { tip.hidden = true; hl.attr('opacity', 0); if (dragX != null) { dragX = null; selR.attr('opacity', 0); } });
  }
  window.L40 = { chart, st };

  // 1960년 이전 자료(us_long: Shiller S&P·CPI·장기금리, 뉴욕 상업어음 금리, NBER 경기침체)
  const longRows = (map) => { const d = dash.data('us_long'); if (d.status !== 'ok') return [];
    return d.data.filter((r) => r.month < '1960-01').map((r) => { const o = { month: r.month, pre: 1 }; Object.entries(map).forEach(([k, src]) => { const v = num(r[src]); o[k] = v; }); return o; }).filter((o) => Object.keys(map).some((k) => k !== 'rec' && o[k] != null)); };
  const need = (el, ...ids) => { for (const id of ids) { const d = dash.data(id); if (d.status !== 'ok') { fail(el, d.status); return null; } } return ids.map((id) => dash.data(id).data); };
  const from = (R, k) => R.filter((r) => r.month >= st.from && (k == null || r[k] != null));
  const stName = (v) => (v === 0 ? '주식 0%' : v === 0.5 ? '주식 50%' : v === 1 ? '주식 100%' : '—');
  const epMarks = (eps, key) => eps.filter((e) => e.key === key).flatMap((e) => [
    { month: e.peak, key, type: 'peak', label: fm(e.peak).slice(0, 4) },
    { month: e.trough_m, key, type: 'trough', label: f0(e.dd) + '%' },
  ]);
  ['spx', 'kospi'].forEach((key) => dash.draw(key === 'spx' ? 'c40Spx' : 'c40Kospi', (el) => {
    const d = need(el, 'm40', 'm40_eps', 'm40_sig'); if (!d) return; const [R, E, SG] = d;
    const rows = (key === 'spx' ? longRows({ spx: 'spx', rec: 'rec' }) : []).concat(from(R, key));
    const flags = SG.filter((g) => g[key] != null && g[key + '_m'] >= st.from).map((g) => ({ month: g[key + '_m'], key, side: g.side,
      l1: `${g.side_label} ${fm(g.exec)}`, l2: f0(g[key]) + (g[key + '_live'] ? ' (현재)' : ''),
      tip: `${g.side_label} 시그널: ${fm(g.month)} 판정 → ${fm(g.exec)}말 ${f0(g[key])} · ${g.why}` + (g[key + '_chg'] != null ? ` · ${g.open ? '지금까지' : '다음 신호까지'} ${f1s(g[key + '_chg'])}%` : '') }));
    const sirs = rows.filter((r) => r.sir).map((r) => ({ month: r.month, key, type: 'dot', color: 'var(--color-warn)', r: 3 }));
    chart(el, rows, { height: 420, log: true, flags, aria: `${key === 'spx' ? 'S&P 500' : 'KOSPI'} 월말 지수(로그)와 외통수 경보 구간, 고점·저점 표시`, series: [{ key, name: key === 'spx' ? 'S&P 500' : 'KOSPI', c: 0 }], yFmt: f0, tipFmt: f0,
      shade: (p) => (p.v2 == null ? null : p.v2), marks: [...epMarks(E, key), ...sirs], tipExtra: (p) => p.pre ? '1960년 이전: Shiller 월평균 지수 · 경보 판정 없음' : `경보 ${stName(p.v2)} · 美 물가 ${p.cpiL == null ? '—' : f1(p.cpiL)}%${p.sir ? ' · 사이렌' : ''}${p.hi ? ' · 금리 5년 고점' : ''}` });
  }));

  ['spx', 'kospi'].forEach((key) => dash.draw(key === 'spx' ? 'c40LeeSpx' : 'c40LeeKospi', (el) => {
    const d = need(el, 'lee_long', 'lee_long_sig', 'm40_eps'); if (!d) return; const [L, SG, E] = d;
    const rows = (key === 'spx' ? longRows({ spx: 'spx' }) : []).concat(L.filter((r) => r.key === key && r.month >= st.from).map((r) => ({ ...r, [key]: r.px })));
    if (!rows.length) { el.replaceChildren(); return; }
    const yr = (m) => m.slice(2, 4) + '.' + m.slice(5, 7);
    const r0 = rows.find((r) => !r.pre) || rows[0]; const span = (+rows[rows.length - 1].month.slice(0, 4)) - (+r0.month.slice(0, 4));
    const compact = span > 30;
    const flags = SG.filter((g) => g.key === key && g.month >= st.from && (key !== 'spx' || g.side === 'sell')).map((g) => ({ month: g.month, key, side: g.side,
      l1: compact ? (g.side === 'sell' ? '▼' : '▲') + yr(g.month) : `${g.side_label} ${fm(g.month)}`, l2: f0(g.px),
      tip: `${g.side_label} 시그널 ${fm(g.month)} · ${f0(g.px)} · ${g.why}` + ` · ${g.open ? '지금까지' : '다음 신호까지'} ${f1s(g.chg)}%` }));
    const marks = epMarks(E, key).filter((mk) => mk.month >= st.from);
    chart(el, rows, { height: 420, log: true, flags, flagGap: compact ? 40 : 70, flagHalf: compact ? 18 : 34, flagLevels: compact ? 8 : 5, flagFont: compact ? 10 : 11,
      aria: `${key === 'spx' ? 'S&P 500' : 'KOSPI'} 월말 지수(로그)와 이은택 관점 판정의 매도·매수 시그널`, series: [{ key, name: key === 'spx' ? 'S&P 500' : 'KOSPI', c: 0 }], yFmt: f0, tipFmt: f0,
      shade: (p) => (p.pos === 0 ? 0 : p.pos === 0.5 ? 0.5 : null), marks,
      tipExtra: (p) => p.pre ? '1960년 이전: Shiller 월평균 지수 · 판정 없음' : `주식 ${p.pos_pct}% · ${p.reason} · 美 물가 ${f1(p.cpi)}%` + (p.inv_na ? ' · 재고 자료 전' : ` · 재고 ${f1s(p.inv3y)}${key === 'kospi' ? 'p' : '%'}`) + (p.y6 == null ? '' : ` · 10년물 6개월 ${f2s(p.y6)}%p`) });
  }));
  dash.draw('t40LeeSig', (el) => {
    const d = dash.data('lee_long_sig'); el.replaceChildren(); if (d.status !== 'ok') return;
    const want = el.dataset.key;
    d.data.filter((r) => !want || r.key === want).forEach((r) => {
      const tr = document.createElement('tr'); tr.dataset.key = r.id;
      cell(tr, r.idx); cell(tr, r.side_label, r.side); cell(tr, fm(r.month), 'n'); cell(tr, f0(r.px) + (r.live ? ' (현재)' : ''), 'n'); cell(tr, r.why);
      cell(tr, f1s(r.chg), 'n' + (r.hit === 1 ? ' buy' : r.hit === 0 ? ' sell' : '')); cell(tr, f1s(r.low), 'n'); cell(tr, r.open ? '진행 중' : r.hit ? '적중' : '빗나감');
      el.append(tr);
    });
  });
  const peakLines = (E) => E.filter((e) => e.key === 'spx' && e.dd <= -20).map((e) => ({ month: e.peak }));
  dash.draw('c40Cpi', (el) => {
    const d = need(el, 'm40', 'm40_eps'); if (!d) return; const [R, E] = d;
    chart(el, longRows({ cpi: 'cpi', rec: 'rec' }).concat(from(R, 'cpi')), { height: 380, aria: '美 소비자물가, 근원물가, 주거비 제외 끈적한 물가의 전년비', series: [{ key: 'cpi', name: '소비자물가', c: 0 }, { key: 'core', name: '근원물가', c: 1 }, { key: 'sticky_xs', name: '주거비 제외 끈적한 물가', c: 3 }],
      refs: [{ y: 2 }, { y: P.AMBER }, { y: P.RED }], vlines: peakLines(E), yFmt: (v) => f0(v) + '%', tipFmt: (v) => f1(v) + '%', shade: (p) => (p.rec ? 'bear' : null) });
  });
  dash.draw('c40Rate', (el) => {
    const d = need(el, 'm40', 'm40_eps'); if (!d) return; const [R, E] = d;
    const rows = longRows({ us10y: 'lr', cp: 'cp' }).concat(from(R, 'ff'));
    const marks = rows.filter((r) => r.hi10).map((r) => ({ month: r.month, key: 'us10y', type: 'dot', color: 'var(--color-bad)', r: 2.5 }))
      .concat(rows.filter((r) => r.sir).map((r) => ({ month: r.month, key: 'us1y', type: 'dot', color: 'var(--color-warn)', r: 3.5 })));
    chart(el, rows, { height: 400, aria: '연준 기준금리와 美 1년·2년·10년물 금리', series: [{ key: 'ff', name: '기준금리', c: 4 }, { key: 'cp', name: '단기금리(뉴욕 상업어음, 1960년 전)', c: 3 }, { key: 'us1y', name: '1년물', c: 2 }, { key: 'us2y', name: '2년물', c: 1 }, { key: 'us10y', name: '10년물', c: 0 }], refs: [{ y: 5, label: '5%' }],
      vlines: peakLines(E), marks, yFmt: (v) => f0(v) + '%', tipFmt: (v) => f2(v) + '%', tipExtra: (p) => [p.hi10 && '10년물 5년 고점 돌파', p.hi2 && '2년물 5년 고점 돌파', p.sir && '사이렌'].filter(Boolean).join(' · ') || '' });
  });
  dash.draw('c40Cli', (el) => {
    const d = need(el, 'm40'); if (!d) return; const [R] = d;
    chart(el, from(R, 'cpi12'), { height: 340, clip: [-6, 6], aria: '9개월 앞당긴 美 경기선행지수와 물가 1년 변화', series: [{ key: 'cli9', name: '美 경기선행지수 − 100 (9개월 전)', c: 2, w: 2 }, { key: 'cpi12', name: '물가 상승률 1년 변화(%p)', c: 0 }], refs: [{ y: 0 }],
      yFmt: (v) => f0(v), tipFmt: (v) => f1s(v) });
  });
  dash.draw('c40Kr', (el) => {
    const d = need(el, 'm40'); if (!d) return; const [R] = d;
    chart(el, from(R, 'kr_xp_yoy').filter((r) => r.month >= '1972-01'), { height: 340, clip: [-30, 60], aria: '한국 수출물가 전년비와 소비자물가', series: [{ key: 'kr_xp_yoy', name: '수출물가(달러 기준) 전년비', c: 0 }, { key: 'kr_cpi', name: '한국 소비자물가', c: 1 }, { key: 'cpi', name: '美 소비자물가', c: 4, w: 1.2 }], refs: [{ y: 0 }],
      yFmt: (v) => f0(v) + '%', tipFmt: (v) => f1(v) + '%' });
  });
  dash.draw('c40Dram', (el) => {
    const d = need(el, 'm40'); if (!d) return; const [R] = d;
    chart(el, from(R).filter((r) => r.kr_dram_yoy != null || (r.sec != null && r.month >= '1990-01')), { height: 320, clip: [-80, 200], aria: 'DRAM과 전자기기 수출물가 전년비', series: [{ key: 'kr_dram_yoy', name: 'DRAM 수출물가 전년비', c: 3 }, { key: 'kr_it_yoy', name: '컴퓨터·전자·광학기기 수출물가 전년비', c: 0 }, { key: 'sec', name: '삼성전자 월말 주가(오른쪽, 원)', c: 5, y2: true, w: 1.8, yFmt: (v) => d3.format(',')(v), tipFmt: (v) => d3.format(',')(Math.round(v)) + '원' }], refs: [{ y: 0 }],
      yFmt: (v) => f0(v) + '%', tipFmt: (v) => f1(v) + '%' });
  });
  dash.draw('c40Pivot', (el) => {
    const d = dash.data('m40_pivot'); if (d.status !== 'ok') { fail(el, d.status); return; }
    el.replaceChildren();
    const D = d.data, W = Math.max(280, el.clientWidth || 600), H = 340, m = { t: 14, r: 16, b: 38, l: 44 };
    const x = d3.scaleLinear().domain([0, Math.max(9, d3.max(D, (r) => r.cpi) + 0.5)]).range([m.l, W - m.r]);
    const y = d3.scaleLinear().domain([Math.min(-70, d3.min(D, (r) => r.dd) - 3), -5]).range([H - m.b, m.t]);
    const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', '조정 시작 때 美 물가와 최종 낙폭의 산점도');
    const g = svg.append('g');
    g.append('rect').attr('x', x(P.AMBER)).attr('y', m.t).attr('width', x.range()[1] - x(P.AMBER)).attr('height', H - m.b - m.t).style('fill', 'var(--color-bad)').attr('opacity', 0.06);
    y.ticks(6).forEach((t) => { g.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(t)).attr('y2', y(t)).style('stroke', 'var(--cds-chart-grid)'); g.append('text').attr('x', m.l - 6).attr('y', y(t)).attr('dy', '.32em').attr('text-anchor', 'end').attr('font-size', 'var(--cds-font-size-caption)').style('fill', 'var(--cds-text-secondary)').text(f0(t) + '%'); });
    x.ticks(8).forEach((t) => g.append('text').attr('x', x(t)).attr('y', H - m.b + 16).attr('text-anchor', 'middle').attr('font-size', 'var(--cds-font-size-caption)').style('fill', 'var(--cds-text-secondary)').text(f0(t) + '%'));
    g.append('text').attr('x', (m.l + W - m.r) / 2).attr('y', H - 4).attr('text-anchor', 'middle').attr('font-size', 'var(--cds-font-size-caption)').style('fill', 'var(--cds-text-secondary)').text('조정이 시작된 달의 美 소비자물가(전년비)');
    [[-30, '−30%: 붕괴'], [-20, '']].forEach(([v, l]) => { g.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(v)).attr('y2', y(v)).style('stroke', 'var(--cds-chart-reference)').attr('stroke-dasharray', '4 3'); if (l) g.append('text').attr('x', W - m.r).attr('y', y(v) - 4).attr('text-anchor', 'end').attr('font-size', 'var(--cds-font-size-caption)').style('fill', 'var(--cds-text-secondary)').text(l); });
    g.append('line').attr('x1', x(P.AMBER)).attr('x2', x(P.AMBER)).attr('y1', m.t).attr('y2', H - m.b).style('stroke', 'var(--cds-chart-reference)').attr('stroke-dasharray', '4 3');
    const col = { spx: 0, ixic: 2, kospi: 1 };
    const tip = document.createElement('div'); tip.className = 'kd-tip'; tip.hidden = true; el.append(tip);
    D.forEach((r) => {
      const c = g.append('circle').attr('cx', x(r.cpi)).attr('cy', y(r.dd)).attr('r', 6).style('fill', dash.colors[col[r.key]]).attr('opacity', r.open ? 0.5 : 0.9).style('stroke', r.cut ? 'var(--color-fg)' : 'var(--color-panel)').attr('stroke-width', r.cut ? 1.5 : 1);
      g.append('text').attr('x', x(r.cpi) + 8).attr('y', y(r.dd)).attr('dy', '.32em').attr('font-size', 10).style('fill', 'var(--cds-text-secondary)').text(r.peak.slice(2, 4));
      c.on('pointerenter', () => { tip.replaceChildren(); const a = document.createElement('div'); a.className = 'd'; a.textContent = `${r.idx} ${fm(r.peak)} 고점 → ${fm(r.trough)} 저점${r.open ? ' (진행 중)' : ''}`; const b = document.createElement('div'); b.textContent = `조정 시작 ${fm(r.hit)} · 美 물가 ${f1(r.cpi)}% · 최종 ${f1(r.dd)}%${r.cut ? ' · 6개월 안에 금리 인하' : ''}`; tip.append(a, b); tip.hidden = false; const sc = el.clientWidth / W; tip.style.left = Math.min(x(r.cpi) * sc + 10, el.clientWidth - tip.offsetWidth) + 'px'; tip.style.top = Math.max(0, y(r.dd) * sc - 40) + 'px'; })
        .on('pointerleave', () => { tip.hidden = true; });
    });
  });
  dash.draw('c40T4', (el) => {
    const d = need(el, 'lee_v2'); if (!d) return; const [R] = d;
    const flags = R.slice(1).filter((r) => r.sig).map((r) => ({ month: r.month, key: 'kospi', side: r.sig > 0 ? 'buy' : 'sell', l1: `${r.sig > 0 ? '확대' : '축소'} ${fm(r.month)}`, l2: `${f0(r.kospi)} → ${r.pos_pct}%`, tip: r.why }));
    const marks = [];
    chart(el, R, { height: 380, log: true, flags, aria: 'KOSPI와 정교화 규칙(T4) 비중', series: [{ key: 'kospi', name: 'KOSPI', c: 0 }], shade: (p) => (p.pos === 0 ? 0 : p.pos === 0.5 ? 0.5 : null), marks, yFmt: f0, tipFmt: f0,
      tipExtra: (p) => `T4 주식 ${p.pos_pct}% (기존 T2 ${p.t2 * 100}%)` + (p.why ? ' · ' + p.why : '') });
  });

  const cell = (tr, t, c) => { const td = document.createElement('td'); if (c) td.className = c; td.textContent = t; tr.append(td); };
  dash.draw('t40Eps', (el) => {
    const d = dash.data('m40_eps'); el.replaceChildren(); if (d.status !== 'ok') return;
    d.data.forEach((r) => {
      const tr = document.createElement('tr'); tr.dataset.key = r.id;
      cell(tr, r.idx); cell(tr, fm(r.peak), 'n'); cell(tr, r.trough.replace(/^(\d{4})-(\d{2})/, '$1.$2'), 'n'); cell(tr, f1(r.dd), 'n'); cell(tr, r.cpi_pk == null ? '—' : f1(r.cpi_pk), 'n'); cell(tr, r.cpi_hit == null ? '—' : f1(r.cpi_hit), 'n'); cell(tr, r.ff6_pk == null ? '—' : f2s(r.ff6_pk), 'n'); cell(tr, r.hi_pre); cell(tr, r.sir_near, 'n');
      cell(tr, r.verdict, r.vs > 0 ? 'sell' : r.vs < 0 ? '' : ''); cell(tr, r.crash); cell(tr, r.fit, r.fit === '부합' ? 'buy' : 'sell'); cell(tr, r.cut, 'n'); cell(tr, r.cpi_tr == null ? '—' : f1(r.cpi_tr), 'n');
      el.append(tr);
    });
  });
  dash.draw('t40Sig', (el) => {
    const d = dash.data('m40_sig'); el.replaceChildren(); if (d.status !== 'ok') return;
    const pc = (v) => (v == null ? '—' : f1s(v));
    d.data.forEach((r) => {
      const tr = document.createElement('tr'); tr.dataset.key = r.id;
      cell(tr, r.side_label, r.side); cell(tr, fm(r.month), 'n'); cell(tr, fm(r.exec) + '말', 'n');
      cell(tr, r.spx == null ? '—' : f0(r.spx) + (r.spx_live ? ' (현재)' : ''), 'n'); cell(tr, r.kospi == null ? '—' : f0(r.kospi) + (r.kospi_live ? ' (현재)' : ''), 'n');
      cell(tr, r.why);
      cell(tr, pc(r.spx_chg), 'n' + (r.spx_hit === 1 ? ' buy' : r.spx_hit === 0 ? ' sell' : '')); cell(tr, pc(r.spx_low), 'n'); cell(tr, pc(r.kospi_chg), 'n' + (r.kospi_hit === 1 ? ' buy' : r.kospi_hit === 0 ? ' sell' : '')); cell(tr, pc(r.kospi_low), 'n');
      cell(tr, r.open ? '진행 중' : r.spx_hit === 1 && r.kospi_hit !== 0 ? '적중' : r.spx_hit === 0 && r.kospi_hit !== 1 ? '빗나감' : '엇갈림');
      el.append(tr);
    });
  });
  dash.draw('t40Bt', (el) => {
    const d = dash.data('m40_bt'); el.replaceChildren(); if (d.status !== 'ok') return;
    d.data.forEach((r) => {
      const tr = document.createElement('tr'); tr.dataset.key = r.id;
      cell(tr, r.idx); cell(tr, r.period, 'n'); cell(tr, r.rule); cell(tr, f1(r.cagr), 'n'); cell(tr, f0(r.mdd), 'n'); cell(tr, f1(r.hold_cagr), 'n'); cell(tr, f0(r.hold_mdd), 'n'); cell(tr, f0(r.cash), 'n'); cell(tr, f0(r.trades), 'n');
      if (/T4/.test(r.rule)) tr.style.fontWeight = '600';
      el.append(tr);
    });
  });

  // ---------- 기간: 섹션 공통 버튼(전체 1871~ 추가) + 차트마다 기간 버튼·끌어서 확대 (2026-12-25 사용자 요청)
  const C40 = ['c40LeeSpx', 'c40LeeKospi', 'c40Spx', 'c40Kospi', 'c40Cpi', 'c40Rate', 'c40Cli', 'c40Kr', 'c40Dram', 'c40T4'];
  const LONG = ['c40LeeSpx', 'c40Spx', 'c40Cpi', 'c40Rate'];
  LONG.forEach((n) => { const el = document.querySelector(`.kd-chart[data-draw="${n}"]`); if (el && !/us_long/.test(el.dataset.source || '')) el.dataset.source = ((el.dataset.source || '') + ' us_long').trim(); });
  { const el = document.querySelector('.kd-chart[data-draw="c40Rate"]'); const lg = el && el.previousElementSibling;
    if (lg && lg.matches('.kd-legend') && !lg.querySelector('i.kd-sw[data-c="3"]')) { const sp = document.createElement('span'); const i = document.createElement('i'); i.className = 'kd-sw'; i.dataset.c = '3'; sp.append(i, '단기금리(뉴욕 상업어음, 1960년 전)'); lg.children[0].after(sp); } }
  { const el = document.querySelector('.kd-chart[data-draw="c40Dram"]'); const lg = el && el.previousElementSibling;
    if (lg && lg.matches('.kd-legend') && !lg.querySelector('i.kd-sw[data-c="5"]')) { const sp = document.createElement('span'); const i = document.createElement('i'); i.className = 'kd-sw'; i.dataset.c = '5'; sp.append(i, '삼성전자 주가(오른쪽 로그 눈금)'); lg.append(sp); } }
  document.querySelectorAll('.kd-range[data-l40]').forEach((grp) => {
    if (grp.querySelector('[data-from="1800-01"]')) return;
    const b = document.createElement('button'); b.type = 'button'; b.dataset.from = '1800-01'; b.textContent = '전체(1871년~)'; grp.prepend(b);
    grp.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.from === st.view)));
  });
  document.querySelectorAll('.kd-range[data-l40] button').forEach((btn) => btn.addEventListener('click', () => {
    st.view = btn.dataset.from;
    document.querySelectorAll('.kd-range[data-l40] button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.from === st.view)));
    C40.forEach((n) => { const el = document.querySelector(`.kd-chart[data-draw="${n}"]`); if (el) { delete el.dataset.zf; delete el.dataset.zt; } dash.draw(n); });
  }));
  const ZB = [['전체', null], ['50년', 50], ['30년', 30], ['10년', 10], ['5년', 5], ['3년', 3], ['1년', 1]];
  // S&P 500 이은택 관점 차트는 매도 시그널만 (2026-12-25 사용자 요청)
  { const ch = document.querySelector('.kd-chart[data-draw="c40LeeSpx"]'); const card = ch && ch.closest('.kd-card');
    if (card) { card.querySelectorAll('.kd-legend > span').forEach((sp) => { if (/매수 시그널/.test(sp.textContent)) sp.remove(); });
      card.querySelectorAll('p').forEach((p) => { if (p.innerHTML.includes('아래쪽 초록 ▲는')) p.innerHTML = p.innerHTML.replace(/, 아래쪽 초록 ▲는 <b>매수<\/b>\(그 뒤 처음 100%로 돌아온 달\)이고/, '이고') + ' 이 차트는 매도 시그널만 표시합니다(매수 시점은 아래 일지 표에 있습니다).'; }); } }
  C40.forEach((n) => {
    const el = document.querySelector(`.kd-chart[data-draw="${n}"]`); if (!el || el.nextElementSibling?.matches('.kd-zoom')) return;
    const bar = document.createElement('div'); bar.className = 'kd-range kd-zoom'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', '이 차트의 기간');
    const lab = document.createElement('span'); lab.className = 'kd-zoom-lab'; bar.append(lab);
    const btns = ZB.map(([t, yrs]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.dataset.yrs = yrs == null ? '' : yrs;
      b.addEventListener('click', () => { const last = (el._all || [])[1]; if (!last) return; delete el.dataset.zt;
        el.dataset.zf = yrs == null ? '1800-01' : `${+last.slice(0, 4) - yrs}${last.slice(4)}`; dash.draw(n); }); bar.append(b); return b; });
    const hint = document.createElement('span'); hint.className = 'kd-zoom-hint'; hint.textContent = '그래프 위를 마우스로 끌면 그 구간만 확대되고, 두 번 누르면 전체로 돌아갑니다.'; bar.append(hint);
    el._zoomSync = () => { const [a, z] = el._shown || [], [A, Z] = el._all || []; if (!a) return;
      lab.textContent = `${a.slice(0, 4)}.${a.slice(5, 7)} ~ ${z.slice(0, 4)}.${z.slice(5, 7)}`;
      const yrs = el.dataset.zt ? null : (+z.slice(0, 4)) - (+a.slice(0, 4));
      btns.forEach((b) => b.setAttribute('aria-pressed', String(!el.dataset.zt && (b.dataset.yrs === '' ? a === A && z === Z : +b.dataset.yrs === yrs && a !== A)))); };
    el.after(bar);
    if (LONG.includes(n)) { const p = document.createElement('p'); p.className = 'kd-note kd-long-note'; p.textContent = n === 'c40Rate'
      ? '1960년 이전: 10년물 자리는 Shiller의 장기 국채금리, 단기금리는 뉴욕 상업어음 금리(NBER, FRED)입니다. 기준금리·1·2년물과 5년 고점·사이렌 표시는 1960년부터입니다.'
      : n === 'c40Cpi' ? '1960년 이전 소비자물가는 Shiller 자료(1913년부터 美 노동통계국 CPI, 그 전은 Warren-Pearson 도매물가 기반)의 전년비이며 근원·끈적한 물가는 없습니다. 음영은 NBER 경기침체입니다.'
      : '1960년 이전 S&P 500은 Shiller의 월평균 지수(1926년 전은 Cowles 지수)입니다. 경보·매매 신호와 음영은 1960년부터 계산합니다.'; bar.after(p); }
  });
  { const css = document.createElement('style'); css.textContent = '.kd-zoom{margin:.25rem 0 .5rem;flex-wrap:wrap;align-items:center;gap:.35rem}.kd-zoom-lab{font-variant-numeric:tabular-nums;color:var(--cds-text-secondary);font-size:var(--cds-font-size-caption);margin-right:.25rem}.kd-zoom-hint{color:var(--cds-text-secondary);font-size:var(--cds-font-size-caption);margin-left:.25rem}'; document.head.append(css); }
  // ---------- 물가 경고 칸 아래: 물가가 레벨 위에 있던 과거 구간 (2026-12-25 사용자 요청)
  dash.calc('cpi_ep', {
    title: '물가가 레벨 위에 있던 과거 구간과 주가',
    description: '한국 물가 3% 이상, 미국 물가 4% 이상이 3개월 넘게 이어진 구간(진행 중 포함). 구간 중 = 넘기 직전 달 말부터 레벨 위 마지막 달 말까지, 이후 12개월 = 그 마지막 달 말부터 1년. 물가는 한국은행·FRED 장기 표(macro40), 주가는 월말 KOSPI(1981~)·S&P 500.',
    inputs: ['m40'],
    fn: (m40) => {
      const R = m40, idx = {}; R.forEach((r, i) => { idx[r.month] = i; });
      const ret = (a, b, k) => (a != null && b != null && R[a] && R[b] && R[a][k] && R[b][k] ? (R[b][k] / R[a][k] - 1) * 100 : null);
      const lastPx = (() => { for (let i = R.length - 1; i >= 0; i--) if (R[i].kospi) return i; return R.length - 1; })();
      const out = [];
      [['kr', 'kr_cpi', 3, '한국 물가 3% 이상'], ['us', 'cpi', 4, '미국 물가 4% 이상']].forEach(([c, k, th, nm]) => {
        let s = null, prev = null;
        const push = (si, ei) => {
          const open = ei == null, e = open ? lastPx : ei, n = (open ? R.length - 1 : ei) - si + 1;
          if (!open && n < 3 && R[si].month < addM(R[R.length - 1].month, -24)) return;
          const a12 = open ? null : (e + 12 < R.length ? e + 12 : null);
          out.push({ id: `${c}-${R[si].month}`, ctry: c, name: nm, th, start: R[si].month, end: open ? null : R[ei].month, n, open,
            k_in: ret(si - 1, e, 'kospi'), s_in: ret(si - 1, e, 'spx'), k_af: ret(e, a12, 'kospi'), s_af: ret(e, a12, 'spx'),
            peak: Math.max(...R.slice(si, (open ? R.length - 1 : ei) + 1).map((r) => r[k]).filter((v) => v != null)) });
        };
        R.forEach((r, i) => {
          const v = r[k]; if (v == null) return;
          if (v >= th && s == null) s = i;
          if (v < th && s != null) { push(s, prev); s = null; }
          prev = i;
        });
        if (s != null) push(s, null);
      });
      return out;
    },
  });
  (() => {
    const box = document.getElementById('cpi-alert'); if (!box || document.getElementById('cpi-ep')) return;
    const card = document.createElement('div'); card.className = 'kd-card'; card.id = 'cpi-ep';
    const tbl = (c, cap) => `<div class="kd-label" style="margin-top:var(--cds-gap-sm)">${cap}</div><div class="kd-tablewrap"><table data-source="cpi_ep m40" data-row-key="id"><thead><tr><th>구간</th><th>개월</th><th>최고 물가(%)</th><th>KOSPI 구간 중(%)</th><th>KOSPI 이후 12개월(%)</th><th>S&amp;P 500 구간 중(%)</th><th>S&amp;P 500 이후 12개월(%)</th></tr></thead><tbody data-draw="t40CpiEp" data-key="${c}" data-source="cpi_ep"></tbody></table></div>`;
    card.innerHTML = '<div class="kd-label">과거 구간: 물가가 레벨 위에 있던 기간과 주가</div>'
      + '<p class="kd-rule"><b>구간 중</b>은 물가가 레벨을 넘기 직전 달 말부터 레벨 위에 있던 마지막 달 말까지의 주가 변화, <b>이후 12개월</b>은 물가가 레벨 아래로 내려온 뒤 1년 동안의 변화입니다. 최근 2년은 짧은 구간도, 그 이전은 3개월 이상 이어진 구간만 넣었고 KOSPI는 1981년부터 있습니다. 위 경고 칸의 "다음 12개월 평균"은 레벨 위에 있던 모든 달의 평균이라, 이미 크게 빠진 지금 상황을 따로 반영하지 않습니다.</p>'
      + tbl('kr', '한국 소비자물가 3% 이상') + tbl('us', '미국 소비자물가 4% 이상')
      + '<p class="kd-note" data-draw="t40CpiEpNote" data-source="cpi_ep m40"></p>';
    box.after(card);
  })();
  const pc = (v) => (v == null ? '—' : f1s(v));
  dash.draw('t40CpiEp', (el) => {
    const d = dash.data('cpi_ep'); el.replaceChildren(); if (d.status !== 'ok') return;
    d.data.filter((r) => r.ctry === el.dataset.key).slice().reverse().forEach((r) => {
      const tr = document.createElement('tr'); tr.dataset.key = r.id;
      cell(tr, `${fm(r.start)}~${r.open ? ' (진행 중)' : fm(r.end)}`, 'n'); cell(tr, f0(r.n), 'n'); cell(tr, f1(r.peak), 'n');
      [r.k_in, r.k_af, r.s_in, r.s_af].forEach((v) => cell(tr, pc(v), 'n' + (v == null ? '' : v >= 0 ? ' buy' : ' sell')));
      el.append(tr);
    });
  });
  dash.draw('t40CpiEpNote', (el) => {
    const m = dash.data('m40'); if (m.status !== 'ok') return;
    const R = m.data, lk = [...R].reverse().find((r) => r.kr_cpi != null), lu = [...R].reverse().find((r) => r.cpi != null), lp = [...R].reverse().find((r) => r.kospi);
    el.textContent = `자료 기준: 한국 물가 ${fm(lk && lk.month)} · 미국 물가 ${fm(lu && lu.month)} · 주가 ${fm(lp && lp.month)} 월말(진행 중 구간은 이 달까지). 물가는 장기 표라 위 경고 칸(KOSIS·OECD) 값과 0.1%p쯤 다를 수 있습니다. 새 물가·주가가 들어오면 자동으로 다시 계산합니다.`;
  });

  // ---------- 일간 지표: KOSPI 고점 대비, 美 금리 (2026-12-25 사용자 요청 "하락률·10년물은 일간으로")
  const isoBack = (iso, mo) => { const d = new Date(iso + 'T00:00:00Z'); const day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - mo); const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); d.setUTCDate(Math.min(day, last)); return d.toISOString().slice(0, 10); };
  dash.calc('day_k', {
    title: 'KOSPI 일간 12개월 고점 대비 (최근 6년)',
    description: '일간 종가와 직전 250거래일(약 12개월) 일간 최고 종가를 비교한 하락률입니다. 이은택 관점 판정(③ 10% 조정 재진입)은 검증한 대로 월말 값을 쓰고, 이 값은 오늘 위치를 보여 주는 용도입니다.',
    inputs: ['kospi_daily'],
    fn: (kd) => {
      const R = kd.map((r) => ({ date: r.date, k: num(r.close) })).filter((r) => r.k != null);
      const out = []; const W = 250; const dq = [];
      R.forEach((r, i) => {
        while (dq.length && dq[0] <= i - W) dq.shift();
        while (dq.length && R[dq[dq.length - 1]].k <= r.k) dq.pop();
        dq.push(i);
        if (r.date < '2020-01-01') return;
        const h = R[dq[0]];
        out.push({ date: r.date, month: r.date, k: r.k, k_hi: h.k, k_hi_date: h.date, dd: (r.k / h.k - 1) * 100 });
      });
      return out;
    },
  });
  dash.calc('day_r', {
    title: '美 금리 일간 (최근 6년)',
    description: 'FRED 일간 금리(10년물 DGS10, 1년물 DGS1, 실효 기준금리 DFF)로 계산한 10년물 6개월 변화(6개월 전 같은 날 대비), 1년물 3개월 변화, 10년물의 직전 6개월 일간 고점 대비입니다. 판정은 검증한 대로 월평균 값을 쓰고, 이 값은 오늘 위치를 보여 주는 용도입니다.',
    inputs: ['rates_daily'],
    fn: (rd) => {
      const R = rd.map((r) => ({ date: r.date, y10: num(r.us10y), y1: num(r.us1y), ff: num(r.ff) })).filter((r) => r.y10 != null);
      const at = (iso, k) => { let lo = 0, hi = R.length - 1, a = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (R[m].date <= iso) { a = m; lo = m + 1; } else hi = m - 1; } for (let j = a; j >= 0 && j > a - 10; j--) if (R[j][k] != null) return R[j][k]; return null; };
      const out = []; let j0 = 0;
      R.forEach((r, i) => {
        if (r.date < '2020-01-01') return;
        const b6 = isoBack(r.date, 6), b3 = isoBack(r.date, 3);
        while (R[j0].date <= b6) j0++;
        let mx = -Infinity; for (let j = j0; j <= i; j++) if (R[j].y10 > mx) mx = R[j].y10;
        const y6a = at(b6, 'y10'), y1a = at(b3, 'y1');
        out.push({ date: r.date, month: r.date, y10: r.y10, y1: r.y1, ff: r.ff, y10_6: y6a == null ? null : r.y10 - y6a, y1_3: y1a == null || r.y1 == null ? null : r.y1 - y1a, y10off: r.y10 - mx });
      });
      return out;
    },
  });
  function dayMini(el, k) {
    const KD = window.KD; const id = k === 'dd' ? 'day_k' : 'day_r'; const d = dash.data(id); if (!KD || d.status !== 'ok') { if (KD) KD.fail(el, d.status); return; }
    const last = d.data[d.data.length - 1]; if (!last) return; const from = isoBack(last.date, 60);
    const R = d.data.filter((r) => r.date >= from);
    const o = {
      dd: { series: [{ key: 'dd', name: '12개월 고점 대비', c: 0 }], refs: [{ y: -10 }], y: (v) => f0(v) + '%', t: (v) => f1s(v) + '%' },
      nw: { series: [{ key: 'y10', name: '美 10년물', c: 0 }, { key: 'y10_6', name: '6개월 변화', c: 1 }], refs: [{ y: 5 }, { y: 0 }], y: (v) => f1(v), t: (v) => f2(v) },
      rate: { series: [{ key: 'ff', name: '기준금리', c: 0 }, { key: 'y10', name: '美 10년물', c: 1 }], refs: [], y: (v) => f1(v), t: (v) => f2(v) + '%' },
      sir: { series: [{ key: 'y1_3', name: '1년물 3개월', c: 0 }, { key: 'y10off', name: '10년물 6개월 고점 대비', c: 1 }], refs: [{ y: 0.15 }, { y: -0.15 }], y: (v) => f1(v), t: (v) => f2s(v) + '%p' },
    }[k];
    KD.line(el, R, { height: 150, series: o.series, refs: o.refs, yFmt: o.y, tipFmt: o.t });
  }
  const dK = (s) => `${s.slice(0, 4)}.${s.slice(5, 7)}.${s.slice(8, 10)}`;
  dash.draw('dayVal', (el) => {
    const d = dash.data(el.dataset.source); if (d.status !== 'ok' || !d.data.length) return;
    const L = d.data[d.data.length - 1], f = el.dataset.f, v = L[f];
    const fmt = { s1: f1s, s2: f2s, n2: f2, c2: d3.format(',.2f'), n0: f0, d: dK }[el.dataset.fmt] || f2;
    el.textContent = v == null ? '—' : fmt(v);
  });
  dash.draw('l40MonTxt', (el) => { const d = dash.data(el.dataset.source); if (d.status !== 'ok' || !d.data.length) return; const v = d.data[0][el.dataset.field]; el.textContent = v ? String(v).slice(0, 4) + '.' + String(v).slice(5, 7) : '—'; });
  // 카드의 큰 숫자를 일간 값으로 바꾸고, 판정에 쓰는 월간 값은 아래 줄로 옮긴다
  (() => {
    const mk = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
    const val = (src, f, fmt, asofField) => { const e = mk('span'); e.dataset.draw = 'dayVal'; e.dataset.source = src; e.dataset.f = f; e.dataset.fmt = fmt; e.dataset.asofField = asofField || 'date'; e.dataset.asofDs = src === 'day_k' ? 'kospi_daily' : 'rates_daily'; e.textContent = '—'; return e; };
    const unit = (u) => mk('span', 'kd-unit', u);
    const spec = {
      't-lee-re': { label: '③ 10% 조정 재진입: KOSPI 12개월 고점 대비 (일간)', parts: [val('day_k', 'dd', 's1'), unit('%')],
        extra: (p) => { p.append('일간 고점 ', val('day_k', 'k_hi', 'n0'), ' (', val('day_k', 'k_hi_date', 'd'), ') 대비 종가 ', val('day_k', 'k', 'c2'), '. '); }, mon: '판정에 쓰는 월말 기준(12개월 월말 고점 대비): ' },
      't-lee-nw': { label: '④ 외통수 방향: 美 10년물과 6개월 변화 (일간)', parts: [val('day_r', 'y10', 'n2'), unit('%'), ' · ', val('day_r', 'y10_6', 's2'), unit('%p')], mon: '판정에 쓰는 월평균 기준: ' },
      't-l40-rate': { label: '② 추세적 긴축: 기준금리 · 美 10년물 (일간)', parts: [val('day_r', 'ff', 'n2'), unit('%'), ' · ', val('day_r', 'y10', 'n2'), unit('%')], mon: '판정에 쓰는 월평균 기준: ' },
      't-l40-sir': { label: '③ 사이렌: 1년물 3개월 변화 · 10년물 6개월 고점 대비 (일간)', parts: [val('day_r', 'y1_3', 's2'), unit('%p'), ' · ', val('day_r', 'y10off', 's2'), unit('%p')], mon: '판정에 쓰는 월평균 기준: ' },
    };
    Object.entries(spec).forEach(([id, s]) => {
      const card = document.getElementById(id); if (!card || card.querySelector('[data-draw="dayVal"]')) return;
      const lab = card.querySelector('.kd-label'), old = card.querySelector('.kd-val'); if (!lab || !old) return;
      lab.textContent = s.label;
      const nv = mk('div', 'kd-val'); nv.append(...s.parts); old.before(nv);
      const p = mk('p', 'kd-monthly');
      if (s.extra) s.extra(p);
      p.append(s.mon); old.className = 'kd-monthly-val'; p.append(old);
      const lee = id.startsWith('t-lee'), re = id === 't-lee-re';
      p.append(' (', (() => { const e = mk('span'); e.dataset.draw = 'l40MonTxt'; e.dataset.source = lee ? 'lee_latest' : 'm40_latest'; e.dataset.field = lee && !re ? 'data_month' : 'month'; e.textContent = '—'; return e; })(), re ? ' 말)' : lee ? ' 지표)' : ' 월평균)');
      nv.after(p);
    });
    const css = mk('style'); css.textContent = '.kd-monthly{font-size:var(--cds-font-size-caption);color:var(--cds-text-secondary);margin:.2rem 0 .35rem}.kd-monthly-val{display:inline;font-weight:600;color:var(--color-fg)}.kd-monthly-val .kd-unit{font-size:inherit}'; document.head.append(css);
  })();

  // 수치별 자료 날짜(files/fresh.js가 붙임): 값마다 어느 달 자료인지 지정
  (() => {
    const M = { lee_latest: { inv3y: 'data_month', rate6: 'data_month', cpi: 'data_month', y: 'data_month', y6: 'data_month', dd: 'month' },
      m40_latest: { cpi: 'cpi_m', core: 'core_m', cli: 'cli_m', cli6: 'cli_m', xp: 'xp_m', dram: 'dram_m' } };
    Object.entries(M).forEach(([src, m]) => Object.entries(m).forEach(([f, af]) => document.querySelectorAll(`[data-source="${src}"][data-field="${f}"]`).forEach((e) => { if (!e.dataset.asofField) e.dataset.asofField = af; })));
  })();

  // ---------- 이은택 관점 카드마다 최근 5년 미니 차트 (2026-12-25 사용자 요청)
  (() => {
    const spec = {
      't-lee': { k: 'pos_pct', cap: '주식 비중(%) 최근 5년, 판정 반영 달 기준' },
      't-lee-inv': { k: 'inv3y', cap: '재고율 3개월 평균의 전년 대비(p) 최근 5년, 0 위면 재고 쌓임' },
      't-lee-ri': { k: 'ri', cap: '美 물가(%)와 대출금리 6개월 변화(%p) 최근 5년, 점선 3%·+0.25%p' },
      't-lee-re': { k: 'dd', cap: 'KOSPI 12개월(250거래일) 일간 고점 대비(%) 최근 5년 일간, 점선 −10%' },
      't-lee-nw': { k: 'nw', cap: '美 10년물(%)과 6개월 전 같은 날 대비 변화(%p) 최근 5년 일간, 점선 5%·0' },
    };
    Object.entries(spec).forEach(([id, s]) => {
      const card = document.getElementById(id); if (!card || card.querySelector('[data-draw="leeMini"]')) return;
      const ch = document.createElement('div'); ch.className = 'kd-chart mini'; ch.dataset.draw = 'leeMini'; ch.dataset.source = s.k === 'dd' ? 'day_k' : s.k === 'nw' ? 'day_r' : 'lee_check'; ch.dataset.k = s.k;
      ch.setAttribute('aria-label', s.cap);
      const cap = document.createElement('div'); cap.className = 'kd-mini-cap'; cap.textContent = s.cap;
      const after = card.querySelector('.kd-since') || card.querySelector('.kd-pill') || card.querySelector('.kd-val');
      after.after(ch, cap);
    });
  })();
  dash.draw('leeMini', (el) => {
    if (el.dataset.k === 'dd' || el.dataset.k === 'nw') { dayMini(el, el.dataset.k); return; }
    const KD = window.KD; const d = dash.data('lee_check'); if (!KD || d.status !== 'ok') { if (KD) KD.fail(el, d.status); return; }
    const k = el.dataset.k, R = d.data.slice(-60);
    const o = {
      pos_pct: { series: [{ key: 'pos_pct', name: '주식 비중', c: 0 }], refs: [{ y: 50 }], y: (v) => f0(v) + '%', t: (v) => f0(v) + '%' },
      inv3y: { series: [{ key: 'inv3y', name: '재고율 전년비', c: 0 }], refs: [{ y: 0 }], y: (v) => f1(v), t: (v) => f1s(v) + 'p' },
      ri: { series: [{ key: 'cpi', name: '美 물가', c: 0 }, { key: 'rate6', name: '대출금리 6개월', c: 1 }], refs: [{ y: 3 }, { y: 0.25 }], y: (v) => f1(v), t: (v) => f2(v) },
      dd: { series: [{ key: 'dd', name: '12개월 고점 대비', c: 0 }], refs: [{ y: -10 }], y: (v) => f0(v) + '%', t: (v) => f1s(v) + '%' },
      nw: { series: [{ key: 'y', name: '美 10년물', c: 0 }, { key: 'y6', name: '6개월 변화', c: 1 }], refs: [{ y: 5 }, { y: 0 }], y: (v) => f1(v), t: (v) => f2(v) },
    }[k];
    if (!o) return;
    KD.line(el, R, { height: 150, series: o.series, refs: o.refs, yFmt: o.y, tipFmt: o.t });
  });

  // ---------- 외통수 경보 카드마다 최근 5년 미니 차트 (2026-12-25 사용자 요청)
  (() => {
    const spec = {
      't-l40-state': { k: 'v2', cap: '외통수 경보 주식 비중(%) 최근 5년' },
      't-l40-room': { k: 'cpiL', cap: '美 소비자물가(%) 최근 5년, 점선 2.5%·3.5%' },
      't-l40-rate': { k: 'rate', cap: '기준금리·美 10년물(%) 최근 5년 일간' },
      't-l40-sir': { k: 'sir', cap: '1년물 3개월 변화·10년물 6개월 고점 대비(%p) 최근 5년 일간, 점선 +0.15·−0.15' },
      't-l40-cli': { k: 'cli_us', cap: '美 경기선행지수 최근 5년, 점선 100' },
      't-l40-xp': { k: 'xp', cap: '한국 수출물가·DRAM 수출물가 전년비(%) 최근 5년' },
    };
    Object.entries(spec).forEach(([id, s]) => {
      const card = document.getElementById(id); if (!card || card.querySelector('[data-draw="l40Mini"]')) return;
      const ch = document.createElement('div'); ch.className = 'kd-chart mini'; ch.dataset.draw = 'l40Mini'; ch.dataset.source = s.k === 'rate' || s.k === 'sir' ? 'day_r' : 'm40'; ch.dataset.k = s.k;
      ch.setAttribute('aria-label', s.cap);
      const cap = document.createElement('div'); cap.className = 'kd-mini-cap'; cap.textContent = s.cap;
      const pills = card.querySelectorAll('.kd-pill'), since = card.querySelector('.kd-since');
      const after = since || (pills.length ? pills[pills.length - 1].closest('.kd-val') || pills[pills.length - 1] : null) || card.querySelector('.kd-val') || card.querySelector('.kd-label');
      after.after(ch, cap);
    });
  })();
  dash.draw('l40Mini', (el) => {
    if (el.dataset.k === 'rate' || el.dataset.k === 'sir') { dayMini(el, el.dataset.k); return; }
    const KD = window.KD; const d = dash.data('m40'); if (!KD || d.status !== 'ok') { if (KD) KD.fail(el, d.status); return; }
    const k = el.dataset.k;
    const R = d.data.filter((r) => r.month <= (d.data.filter((q) => q.ff != null).slice(-1)[0] || {}).month).slice(-60).map((r) => ({ ...r, v2p: r.v2 == null ? null : r.v2 * 100 }));
    const o = {
      v2: { series: [{ key: 'v2p', name: '주식 비중', c: 0 }], refs: [{ y: 50 }], y: (v) => f0(v) + '%', t: (v) => f0(v) + '%' },
      cpiL: { series: [{ key: 'cpiL', name: '美 물가', c: 0 }], refs: [{ y: 2.5 }, { y: 3.5 }], y: (v) => f1(v) + '%', t: (v) => f1(v) + '%' },
      rate: { series: [{ key: 'ff', name: '기준금리', c: 0 }, { key: 'us10y', name: '美 10년물', c: 1 }], refs: [], y: (v) => f1(v), t: (v) => f2(v) + '%' },
      sir: { series: [{ key: 'y1_3', name: '1년물 3개월', c: 0 }, { key: 'y10off', name: '10년물 6개월 고점 대비', c: 1 }], refs: [{ y: 0.15 }, { y: -0.15 }], y: (v) => f1(v), t: (v) => f2s(v) + '%p' },
      cli_us: { series: [{ key: 'cli_us', name: '美 경기선행지수', c: 0 }], refs: [{ y: 100 }], y: (v) => f1(v), t: (v) => f2(v) },
      xp: { series: [{ key: 'kr_xp_yoy', name: '수출물가', c: 0 }, { key: 'kr_dram_yoy', name: 'DRAM', c: 1 }], refs: [{ y: 0 }], y: (v) => f0(v) + '%', t: (v) => f1s(v) + '%' },
    }[k];
    if (!o) return;
    KD.line(el, R, { height: 150, series: o.series, refs: o.refs, yFmt: o.y, tipFmt: o.t });
  });

  // ---------- 범례 항목을 눌러 선을 하나씩 껐다 켜기 (2026-12-25 사용자 요청)
  (() => {
    const css = document.createElement('style');
    css.textContent = '.kd-legend [data-tog]{cursor:pointer;user-select:none;border-radius:4px;padding:1px 4px;margin:-1px -4px}.kd-legend [data-tog]:hover{background:var(--cds-chart-grid)}.kd-legend [data-tog]:focus-visible{outline:2px solid var(--color-accent,currentColor)}.kd-legend [data-tog][aria-pressed="false"]{opacity:.4;text-decoration:line-through}.kd-legend-hint{font-size:var(--cds-font-size-caption);color:var(--color-fg-muted)}';
    document.head.append(css);
    document.querySelectorAll('.kd-legend').forEach((lg) => {
      const ch = lg.nextElementSibling; if (!ch || !ch.matches('.kd-chart[data-draw^="c40"]')) return;
      const items = [...lg.querySelectorAll('span')].filter((sp) => sp.querySelector('i.kd-sw[data-c]') && !sp.querySelector('.box,.dashed'));
      if (items.length < 2) return;
      items.forEach((sp) => {
        const c = sp.querySelector('i.kd-sw').dataset.c;
        sp.dataset.tog = c; sp.setAttribute('role', 'button'); sp.tabIndex = 0; sp.setAttribute('aria-pressed', 'true'); sp.title = '눌러서 이 선을 끄거나 켜기';
        const flip = () => {
          const hid = new Set((ch.dataset.hide || '').split(',').filter((v) => v !== ''));
          if (hid.has(c)) hid.delete(c); else { if (hid.size >= items.length - 1) return; hid.add(c); }
          ch.dataset.hide = [...hid].join(',');
          items.forEach((q) => q.setAttribute('aria-pressed', String(!hid.has(q.dataset.tog))));
          dash.draw(ch.dataset.draw);
        };
        sp.addEventListener('click', flip);
        sp.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } });
      });
      const hint = document.createElement('span'); hint.className = 'kd-legend-hint'; hint.textContent = '(이름을 누르면 선을 끄고 켭니다)'; lg.append(hint);
    });
  })();

  // ---------- 일간 KOSPI·50일·200일선 범례 옆에 최신 수치 (2026-12-25 사용자 요청)
  (() => {
    const ch = document.querySelector('[data-draw="chDaily"]'); if (!ch) return;
    const card = ch.closest('.kd-card'); const lg = card && [...card.querySelectorAll('.kd-legend')].find((l) => /50일선/.test(l.textContent) && !/근사/.test(l.textContent));
    if (!lg || lg.querySelector('[data-draw="dlyLegVal"]')) return;
    const keys = ['close', 'm50', 'm200'];
    [...lg.querySelectorAll(':scope > span')].slice(0, 3).forEach((sp, i) => {
      const b = document.createElement('b'); b.dataset.draw = 'dlyLegVal'; b.dataset.source = 'daily'; b.dataset.k = keys[i]; b.style.marginLeft = '.3em'; b.style.color = 'var(--color-fg)'; b.textContent = '—'; sp.append(b);
    });
    const d = document.createElement('span'); d.dataset.draw = 'dlyLegVal'; d.dataset.source = 'daily'; d.dataset.k = 'date'; d.textContent = ''; lg.append(d);
  })();
  dash.draw('dlyLegVal', (el) => {
    const d = dash.data('daily'); if (d.status !== 'ok' || !d.data.length) return;
    const L = d.data[d.data.length - 1], k = el.dataset.k;
    if (k === 'date') { el.textContent = `(${L.date.slice(0, 4)}.${L.date.slice(5, 7)}.${L.date.slice(8, 10)} 종가 기준)`; return; }
    const v = L[k]; el.textContent = v == null ? '—' : d3.format(',.2f')(v);
  });

  // ---------- 그 밖의 모든 차트: 범례 항목을 눌러 해당 색의 선을 숨기기/보이기 (2026-12-25 사용자 요청)
  (() => {
    const norm = (() => { const t = document.createElement('i'); t.style.display = 'none'; document.body.append(t); return (c) => { t.style.color = ''; t.style.color = c; return getComputedStyle(t).color; }; })();
    const apply = (ch) => {
      const hid = (ch.dataset.hidec || '').split(',').filter((v) => v !== '');
      const cols = new Set(hid.map((c) => norm(dash.colors[+c])));
      ch.querySelectorAll('svg path, svg circle, svg line, svg rect, svg polyline').forEach((n) => {
        const cs = getComputedStyle(n), hit = (cs.stroke !== 'none' && cols.has(cs.stroke)) || (n.tagName !== 'rect' && cs.fill !== 'none' && cols.has(cs.fill));
        if (hit) n.style.visibility = 'hidden'; else if (n.style.visibility === 'hidden') n.style.visibility = '';
      });
    };
    document.querySelectorAll('.kd-legend').forEach((lg) => {
      if (lg.querySelector('[data-tog]')) return;
      let ch = lg.nextElementSibling; while (ch && !ch.matches('.kd-chart') && !ch.matches('.kd-legend') && !ch.matches('h3,h2')) ch = ch.nextElementSibling;
      if (!ch || !ch.matches('.kd-chart') || /^c40/.test(ch.dataset.draw || '')) return;
      const items = [...lg.querySelectorAll(':scope > span')].filter((sp) => sp.querySelector('i.kd-sw[data-c]') && !sp.querySelector('.box,.dashed'));
      if (items.length < 2) return;
      let busy = false;
      new MutationObserver(() => { if (busy || !ch.dataset.hidec) return; busy = true; requestAnimationFrame(() => { apply(ch); busy = false; }); }).observe(ch, { childList: true, subtree: true });
      items.forEach((sp) => {
        const c = sp.querySelector('i.kd-sw').dataset.c;
        sp.dataset.tog = c; sp.setAttribute('role', 'button'); sp.tabIndex = 0; sp.setAttribute('aria-pressed', 'true'); sp.title = '눌러서 이 선을 끄거나 켜기';
        const flip = () => {
          const hid = new Set((ch.dataset.hidec || '').split(',').filter((v) => v !== ''));
          if (hid.has(c)) hid.delete(c); else { if (hid.size >= items.length - 1) return; hid.add(c); }
          ch.dataset.hidec = [...hid].join(',');
          items.forEach((q) => q.setAttribute('aria-pressed', String(!hid.has(q.dataset.tog))));
          apply(ch);
        };
        sp.addEventListener('click', flip);
        sp.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } });
      });
      const hint = document.createElement('span'); hint.className = 'kd-legend-hint'; hint.textContent = '(이름을 누르면 선을 끄고 켭니다)'; lg.append(hint);
    });
  })();

})();
