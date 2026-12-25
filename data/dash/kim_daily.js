/* 신호의 역사 차트를 일간 KOSPI 종가로 다시 그린다. 월간 원자료(수출·선행·PBR의 BPS·시총·GDP)는 그 달 값을 쓰고,
   점수 국면 음영은 그날 이미 알 수 있던 직전 월말 판단을 쓴다. 점수·전략 신호 계산은 월말 기준 그대로다. */
(() => {
  const { CONST, st, line, fail } = window.KD;
  const fmt0 = d3.format(',.0f'), fmt1 = d3.format(',.1f'), fmt2 = d3.format(',.2f'), fmt1s = d3.format('+,.1f');
  const dFmt = d3.utcFormat('%Y.%m.%d');
  dash.calc('kim_daily', {
    title: '김영익 지표의 일간 환산',
    description: 'KOSPI 일간 종가에 그 달 월말 기준 BPS·시총·적정 KOSPI를 맞춰 PBR·시총/GDP·괴리를 일간으로 환산하고, 50·200일선과 직전 월말 판단(점수 국면)을 붙입니다. 당월 월말 값이 아직 없으면 직전 월말 값을 씁니다.',
    inputs: ['signals', 'daily'],
    fn: (signals, daily) => {
      const by = {}, prev = {}; signals.forEach((r, i) => { by[r.month] = r; if (i) prev[r.month] = signals[i - 1]; });
      const first = signals[0].month; const out = []; let last = null, lastMonth = null;
      daily.forEach((x) => {
        const m = x.date.slice(0, 7); if (m < first) return;
        const S = by[m] || last; if (!S) return;
        if (by[m]) { last = by[m]; }
        const P = by[m] ? prev[m] : last; // 그날 알 수 있던 직전 월말 판단
        const k = S.kospi ? x.close / S.kospi : null;
        out.push({ month: x.date, kospi: x.close, m50: x.m50, m200: x.m200,
          bps: S.bps, pbr: S.bps ? x.close / S.bps : null,
          buffett: S.buffett != null && k ? S.buffett * k : null, fair: S.fair, gap: S.fair ? (x.close / S.fair - 1) * 100 : null,
          stance_code: P ? P.stance_code : null, score: P ? P.score : null, sig_month: P ? P.month : null });
      });
      return out;
    },
  });
  const rowsOr = (el, id) => { const d = dash.data(id); if (d.status !== 'ok') { fail(el, d.status); return null; } return d.data; };
  const cut = (R) => { if (!st.range || !R.length) return R; const e = new Date(R[R.length - 1].month + 'T00:00:00Z'); e.setUTCMonth(e.getUTCMonth() - st.range); const c = e.toISOString().slice(0, 10); return R.filter((r) => r.month >= c); };
  const one = (id) => { const d = dash.data(id); return d.status === 'ok' && d.data.length ? d.data[0] : null; };
  dash.draw('chScore', (el) => {
    const R = rowsOr(el, 'kim_daily'); if (!R) return;
    line(el, cut(R.filter((r) => r.stance_code != null)), { height: 300, log: true, dFmt, series: [{ key: 'kospi', name: 'KOSPI', c: 0 }], yFmt: fmt0, tipFmt: fmt0, shade: (p) => p.stance_code, tipExtra: (p) => `${p.sig_month} 판단 점수 ${d3.format('+.1~f')(p.score)}` });
  });
  dash.draw('chMa', (el) => {
    const R = rowsOr(el, 'kim_daily'); if (!R) return;
    line(el, cut(R.filter((r) => r.m200 != null)), { height: 320, log: true, dFmt, series: [{ key: 'm200', name: '200일선', c: 6 }, { key: 'm50', name: '50일선', c: 1 }, { key: 'kospi', name: 'KOSPI', c: 0 }], yFmt: fmt0, tipFmt: fmt0 });
  });
  dash.draw('chGap', (el) => {
    const R = rowsOr(el, 'kim_daily'); if (!R) return;
    line(el, cut(R.filter((r) => r.fair != null)), { log: true, dFmt, series: [{ key: 'kospi', name: 'KOSPI', c: 0 }, { key: 'fair', name: '적정', c: 1 }], yFmt: fmt0, tipFmt: fmt0, tipExtra: (p) => `괴리 ${fmt1s(p.gap)}%` });
  });
  dash.draw('chBuf', (el) => {
    const R = rowsOr(el, 'kim_daily'), L = one('latest'); if (!R) return;
    line(el, cut(R.filter((r) => r.buffett != null)), { dFmt, series: [{ key: 'buffett', name: '시총/GDP', c: 4 }], refs: L && L.buf_mean ? [{ y: L.buf_mean }] : [], band: () => (L && L.buf_mean ? [L.buf_mean - L.buf_sd, L.buf_mean + L.buf_sd] : null), yFmt: (v) => fmt0(v) + '%', tipFmt: (v) => fmt0(v) + '%' });
  });
  dash.draw('chPbrBand', (el) => {
    const R0 = rowsOr(el, 'kim_daily'); if (!R0) return;
    const R = cut(R0.filter((r) => r.bps != null)).map((r) => { const o = { ...r }; CONST.pbrBands.forEach((b, i) => { o['band' + i] = r.bps * b; }); return o; });
    const series = CONST.pbrBands.map((b, i) => ({ key: 'band' + i, name: b.toFixed(1) + '배', muted: true, endLabel: b.toFixed(1) + 'x' })).reverse();
    series.push({ key: 'kospi', name: 'KOSPI', c: 0 });
    line(el, R, { height: 320, log: true, dFmt, series, yFmt: fmt0, tipFmt: fmt0, tipExtra: (p) => `PBR ${fmt2(p.pbr)}배` });
  });
  dash.draw('chPbr', (el) => {
    const R = rowsOr(el, 'kim_daily'), L = one('latest'); if (!R) return;
    line(el, cut(R.filter((r) => r.pbr != null)), { height: 320, dFmt, series: [{ key: 'pbr', name: 'PBR', c: 5 }], refs: L ? [{ y: L.pbr_mean }] : [], band: () => (L ? [L.pbr_mean - L.pbr_sd, L.pbr_mean + L.pbr_sd] : null), yFmt: (v) => fmt1(v) + '배', tipFmt: (v) => fmt2(v) + '배' });
  });
})();
