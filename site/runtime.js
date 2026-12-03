/* 공개 사본용 대시보드 런타임: claude.ai Dashboard의 dash.calc/draw/data/onData를 정적 페이지에서 흉내 낸다.
   data/dash/manifest.json의 CSV를 읽고, dash/index.html 조각과 그 안 스크립트를 그대로 실행한다. */
(() => {
  const C = {}, D = {}, CB = [], RAW = {}, OUT = {}, ERR = {};
  let ready = false;
  // GitHub Pages에선 dash/, 저장소 그대로 서빙(raw.githack 등)할 땐 ../data/dash/
  const BASE = /\/site\/(index\.html)?$/.test(location.pathname) ? '../data/dash/' : 'dash/';
  const data = (id) => {
    if (id in RAW) return { status: 'ok', data: RAW[id] };
    if (id in ERR) return { status: 'error', data: [], error: ERR[id] };
    if (!C[id]) return { status: ready ? 'error' : 'loading', data: [] };
    if (!(id in OUT)) {
      const ins = C[id].inputs.map(data);
      const bad = ins.find((x) => x.status !== 'ok');
      if (bad) return { status: bad.status, data: [] };
      try { OUT[id] = C[id].fn(...ins.map((x) => x.data)); } catch (e) { console.error('calc', id, e); ERR[id] = e.message; return { status: 'error', data: [], error: e.message }; }
    }
    return { status: 'ok', data: OUT[id] };
  };
  const render = (n) => document.querySelectorAll(`[data-draw="${n}"]`).forEach((el) => { try { if (D[n]) D[n](el); } catch (e) { console.error('draw', n, e); } });
  window.dash = {
    colors: ['#2f6fdf', '#e8710a', '#12a37e', '#e3a008', '#e0529c', '#7e57c2', '#8d6e63', '#6b7280'],
    calc: (n, o) => { C[n] = o; },
    draw: (n, f) => { if (f) { D[n] = f; if (ready) render(n); } else if (ready) render(n); },
    onData: (f) => { CB.push(f); if (ready) f(); },
    data,
  };
  const runScripts = async (list) => {
    for (const s of list) {
      const n = document.createElement('script');
      if (s.src) { n.src = BASE + s.getAttribute('src'); await new Promise((ok) => { n.onload = ok; n.onerror = ok; document.body.append(n); }); }
      else { n.textContent = s.textContent; document.body.append(n); }
    }
  };
  const fmtKST = (iso) => { if (!iso) return '—'; const d = new Date(iso); return d.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }); };
  (async () => {
    const app = document.getElementById('app'), stamp = document.getElementById('stamp');
    try {
      const man = await (await fetch(BASE + 'manifest.json', { cache: 'no-cache' })).json();
      stamp.textContent = `데이터 반영: ${fmtKST(man.built)} (한국 시간)`;
      const html = await (await fetch(BASE + 'index.html', { cache: 'no-cache' })).text();
      const tpl = document.createElement('template'); tpl.innerHTML = html;
      const scripts = [...tpl.content.querySelectorAll('script')]; scripts.forEach((s) => s.remove());
      app.replaceChildren(tpl.content);
      const loads = Object.entries(man.datasets).map(async ([id, m]) => { const t = await (await fetch(BASE + m.file, { cache: 'no-cache' })).text(); RAW[id] = d3.csvParse(t); });
      await runScripts(scripts);
      await Promise.all(loads);
      ready = true;
      [...new Set([...document.querySelectorAll('[data-draw]')].map((e) => e.dataset.draw))].forEach(render);
      CB.forEach((f) => { try { f(); } catch (e) { console.error(e); } });
      let t; window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => { [...new Set([...document.querySelectorAll('.kd-chart[data-draw]')].map((e) => e.dataset.draw))].forEach(render); }, 200); });
    } catch (e) { app.textContent = '대시보드를 불러오지 못했습니다: ' + e.message; }
  })();
})();
