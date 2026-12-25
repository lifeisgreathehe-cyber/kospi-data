(() => {
  /* 차트·표마다 자료 기준일, 점검 시각, 최신 여부를 붙인다. DEP는 calc → 입력, SPEC은 데이터셋별 주기·발표 지연(일). */
  const DEP = {"daily": ["kospi_daily"], "daily_latest": ["daily"], "signals": ["kr_monthly", "kr_gdp_q"], "latest": ["signals"], "leadlag": ["signals"], "lee_check": ["kr_monthly"], "lee_tests": ["kr_monthly"], "lee_latest": ["lee_check"], "strategies": ["kr_monthly"], "strat_summary": ["strategies"], "strat_signals": ["strategies"], "cta_latest": ["cta_ndx"], "cftc_latest": ["cftc_ndx"], "leadlag_best": ["leadlag"], "cpi_rows": ["cpi_monthly"], "cpi_events": ["cpi_rows"], "cpi_base": ["cpi_rows"], "cpi_levels": ["cpi_rows"], "cpi_latest": ["cpi_rows", "cpi_events"], "macro": ["macro_daily"], "macro_meta": ["macro"], "macro_latest": ["macro"], "ism": ["ism_monthly"], "ism_latest": ["ism"], "ism_table": ["ism"], "m40": ["macro40"], "m40_eps": ["m40"], "m40_pivot": ["m40"], "m40_sum": ["m40_pivot", "m40_eps"], "lee_v2": ["lee_check", "m40"], "m40_bt": ["m40", "lee_v2"], "m40_latest": ["m40", "lee_v2", "m40_sig"], "m40_sig": ["m40"], "lee_long": ["m40", "kr_monthly", "kr_inv_hist"], "lee_long_sig": ["lee_long"], "vol_latest": ["vol_daily"], "vol_buckets": ["vol_daily"], "vkospi_cmp": ["vkospi_news", "vol_daily"], "kvix_rules": ["vol_daily"]};
  DEP.live_mkt = ['signals', 'kospi_daily', 'kr_monthly'];
  DEP.kim_daily = ['signals', 'daily'];
  const SPEC = {
    kospi_daily: { f: 'd', lag: 5, cols: [['close', 'KOSPI 일간']] },
    macro_daily: { f: 'd', lag: 5, cols: [['wti', '원자재·환율 일간']] },
    rates_daily: { f: 'd', lag: 5, cols: [['us10y', '美 금리 일간']] },
    vol_daily: { f: 'd', lag: 5, cols: [['vix', 'VIX'], ['kvix', '코리아 VIX']] },
    cta_ndx: { f: 'd', lag: 5, cols: [['close', '나스닥100 일간']] },
    cftc_ndx: { f: 'w', lag: 13, cols: [['lev_net', 'CFTC 주간']] },
    kr_monthly: { f: 'm', lag: 35, cols: [['kospi', '월간 지표']] },
    cpi_monthly: { f: 'm', lag: 45, cols: [['kr_cpi_yoy', '한국 물가'], ['us_cpi_yoy', '미국 물가']] },
    ism_monthly: { f: 'm', lag: 6, cols: [['m_pmi', 'ISM']] },
    macro40: { f: 'm', lag: 20, cols: [['cpi', '美·한국 장기 거시(월간)']] },
    kr_gdp_q: { f: 'q', lag: 65, cols: [['gdp_tn_krw', '분기 GDP']] },
    kr_inv_hist: { f: 'x', cols: [['inv_ratio', '재고율 옛 자료']] },
    kim_views: { f: 'x', cols: [['view', '발언 정리']] },
    vkospi_news: { f: 'x', cols: [['vkospi', '보도 기록']] },
    vol_fit: { f: 'x', key: 'fit_to', cols: [['r2', '모형 추정(학습 끝)']] },
  };
  const raw = (ids, out = new Set()) => { ids.forEach((n) => (DEP[n] ? raw(DEP[n], out) : out.add(n))); return out; };
  const keyOf = (r) => r.date || r.month || r.quarter || '';
  const lastOf = (rows, col, kc) => { let best = ''; rows.forEach((r) => { const v = r[col]; const k = kc ? r[kc] : keyOf(r); if (v !== '' && v != null && k && k > best) best = k; }); return best; };
  const endDate = (k) => { // 그 자료 기간이 끝나는 날
    if (/^\d{4}-\d{2}-\d{2}$/.test(k)) return new Date(k + 'T00:00:00Z');
    if (/^\d{4}-\d{2}$/.test(k)) { const [y, m] = k.split('-').map(Number); return new Date(Date.UTC(y, m, 0)); }
    const q = k.match(/^(\d{4})-Q(\d)$/); if (q) return new Date(Date.UTC(+q[1], +q[2] * 3, 0));
    return null;
  };
  const nextEnd = (k, f) => { const e = endDate(k); if (!e) return null;
    if (f === 'd') return e; if (f === 'w') return new Date(+e + 7 * 864e5);
    if (f === 'm') return new Date(Date.UTC(e.getUTCFullYear(), e.getUTCMonth() + 2, 0));
    if (f === 'q') return new Date(Date.UTC(e.getUTCFullYear(), e.getUTCMonth() + 4, 0)); return null; };
  const today = () => { const n = new Date(Date.now() + 9 * 36e5); return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate())); };
  const fmtK = (k) => k.replace(/-/g, '.');
  const statusMap = () => { const d = dash.data('data_status'); const m = {}; if (d.status === 'ok') d.data.forEach((r) => { m[r.id] = r; }); return m; };
  const info = (id, ST) => {
    const sp = SPEC[id]; const d = dash.data(id); if (!sp || d.status !== 'ok' || !d.data.length) return null;
    const ends = sp.cols.map(([c, lab]) => [lab, lastOf(d.data, c, sp.key)]).filter((x) => x[1]);
    let state = 'fix', due = null;
    if (sp.f !== 'x' && ends.length) {
      const oldest = ends.map((x) => x[1]).sort()[0];
      const ne = nextEnd(oldest, sp.f); due = ne ? new Date(+ne + sp.lag * 864e5) : null;
      state = due && today() > due ? 'late' : 'ok';
    }
    const st = ST[id];
    return { id, ends, state, due, checked: st && st.updated_at ? st.updated_at : null, note: (st && st.note) || '' };
  };
  const ICON = { ok: '✅ 최신', late: '⚠️ 새 자료가 나왔을 시점인데 아직 미반영', fix: '📌 고정 자료(정기 갱신 없음)' };
  const fmtT = (iso) => { const d = new Date(iso); if (isNaN(d)) return iso; const k = new Date(+d + 9 * 36e5); return `${k.getUTCMonth() + 1}.${k.getUTCDate()} ${String(k.getUTCHours()).padStart(2, '0')}:${String(k.getUTCMinutes()).padStart(2, '0')}`; };
  const line = (x) => `${x.ends.map(([l, k]) => `${l} ${fmtK(k)}`).join(', ')}${x.note ? ` (${x.note.split(':')[0]})` : ''} · ${ICON[x.state]}${x.checked ? ` · 점검 ${fmtT(x.checked)}` : ''}`;
  const paint = () => {
    const ST = statusMap();
    document.querySelectorAll('.kd-fresh, .kd-asof-val').forEach((e) => e.remove());
    const groups = new Map();
    document.querySelectorAll('[data-source]').forEach((el) => {
      const box = el.closest('.kd-card') || el.closest('.kd-sec'); if (!box || box.id === 'fresh-all') return;
      const set = groups.get(box) || new Set(); raw(el.dataset.source.split(/\s+/)).forEach((n) => set.add(n)); groups.set(box, set);
    });
    groups.forEach((set, box) => {
      const xs = [...set].map((id) => info(id, ST)).filter(Boolean); if (!xs.length) return;
      const p = document.createElement('p'); p.className = 'kd-fresh';
      p.style.cssText = 'margin:8px 0 0;font-size:var(--cds-font-size-caption,12px);color:var(--color-fg-muted);';
      p.textContent = '🕒 자료 기준: ' + xs.map(line).join(' | ');
      box.append(p);
    });
    // 큰 숫자마다: 그 값의 자료 시점 · 데이터 갱신 시각 · 최신 여부
    document.querySelectorAll('.kd-val, .kd-big').forEach((v) => {
      const src = v.dataset.source ? v : v.querySelector('[data-source]'); if (!src) return;
      const id = src.dataset.source.split(/\s+/)[0]; const d = dash.data(id); if (d.status !== 'ok' || !d.data.length) return;
      let row = null;
      if (src.dataset.where) { const [k, val] = src.dataset.where.split('='); row = d.data.find((r) => String(r[k]) === val); }
      else if (src.dataset.row != null) row = d.data[+src.dataset.row];
      row = row || d.data[d.data.length - 1];
      const fld = v.dataset.asofField || src.dataset.asofField; const date = String((fld && row[fld]) || row.date || row.month || row.quarter || '');
      const ds = v.dataset.asofDs || src.dataset.asofDs || [...raw([id])][0]; const sp = SPEC[ds] || {}; const stt = ST[ds];
      let dateS = date, extra = '';
      const key = v.dataset.asofKey || src.dataset.asofKey; const fill = {}; String((stt && stt.fill) || '').split(';').forEach((p) => { const [k2, v2] = p.split('='); if (k2) fill[k2.trim()] = (v2 || '').trim(); });
      if (key && fill[key]) { if (/^\d{4}-\d{2}/.test(fill[key])) { dateS = fill[key]; extra = ` (${fmtK(date)}칸은 직전 값 반복, 새 발표 대기)`; } else extra = ` (${fill[key]})`; }
      if (!date) return;
      let state = 'fix';
      if (sp.f && sp.f !== 'x') { const ne = nextEnd(dateS, sp.f); const due = ne ? new Date(+ne + sp.lag * 864e5) : null; state = due && today() > due ? 'late' : 'ok'; }
      const cap = document.createElement('div'); cap.className = 'kd-asof kd-asof-val' + (state === 'late' ? ' late' : '');
      cap.textContent = `📅 ${fmtK(dateS)} 자료${extra}${stt && stt.updated_at ? ` · 갱신 ${fmtT(stt.updated_at)}` : ''} · ${state === 'ok' ? '✅ 최신' : state === 'late' ? '⚠️ 새 자료 미반영' : '📌 고정'}`;
      v.after(cap);
    });
    const all = document.getElementById('fresh-all-rows'); if (all) {
      all.replaceChildren();
      Object.keys(SPEC).map((id) => info(id, ST)).filter(Boolean).forEach((x) => {
        const tr = document.createElement('tr');
        [x.ends.map(([l, k]) => `${l} ${fmtK(k)}`).join(', ') + (x.note ? ` (${x.note})` : ''), ICON[x.state], x.checked ? fmtT(x.checked) : '—', ST[x.id] && ST[x.id].next ? ST[x.id].next : '—'].forEach((t) => { const td = document.createElement('td'); td.textContent = t; tr.append(td); });
        all.append(tr);
      });
      const late = Object.keys(SPEC).map((id) => info(id, ST)).filter((x) => x && x.state === 'late').length;
      const sum = document.getElementById('fresh-all-sum'); if (sum) sum.textContent = late ? `${late}개 자료가 미반영 상태입니다.` : '모든 정기 자료가 최신입니다.';
    }
  };
  dash.onData(() => setTimeout(paint, 0));
})();
