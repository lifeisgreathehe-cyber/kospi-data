# kospi-data
코스피·코스닥 일간 시세를 GitHub Actions로 매일 자동 수집합니다 (평일 16:40 KST, 다음날 07:30 KST 백업).
- `data/kospi_daily.csv`: date, Open, High, Low, Close, Volume
- `data/kosdaq_daily.csv`
수동 실행: Actions 탭 → fetch-kospi → Run workflow.

## 원자재·환율 (`fetch_macro.py`)
같은 워크플로가 `data/macro_daily.csv`도 갱신합니다 (2005년~, 일간 종가).
- 원자재: wti, brent (USD/배럴), natgas (USD/MMBtu), gold, silver (USD/온스), copper (USD/파운드), aluminum (USD/톤)
- 환율: usdkrw, eurkrw, cnykrw, jpykrw100 (원/100엔), usdjpy
- 출처: Yahoo Finance 근월물 선물·환율 종가. FRED 일간 계열은 닿을 때만 빈 날을 채움(GitHub 러너에선 자주 시간 초과). 원화 교차환율은 USD/KRW와 EUR/USD·USD/CNY·USD/JPY로 계산.
- 알루미늄은 COMEX 선물이 거의 거래되지 않던 2020년 이전을 IMF 월평균(DBnomics)으로 채움. 하루만 튀었다 돌아오는 잘못된 시세는 걸러 냄.

## 나스닥100 CTA 포지셔닝 추정 (fetch-cta-ndx, 평일 07:30 KST)
골드만 'CTA Positioning in NDX Index'는 비공개라 공개 데이터로 만든 대체 지표입니다.
- `data/ndx_daily.csv`: ^NDX 종가
- `data/cta_ndx.csv`: 추세추종 모델(1·3·6개월 추세 신호, 변동성 목표 15%). `est_bn`은 골드만 차트 눈금(10억 달러)으로 환산한 추정치, `flip_*`은 각 신호가 바뀌는 NDX 가격
- `data/cftc_ndx.csv`: CFTC TFF 나스닥100(통합) 레버리지펀드·자산운용사 순포지션(주간)
## ISM PMI (제조업·서비스, 구성항목 포함)
- `data/pmi/ism_monthly.csv`: month, m_* (제조업 PMI·신규주문·생산·고용·공급자배송·재고·고객재고·가격·수주잔고·신규수출주문·수입), s_* (서비스 PMI·사업활동·신규주문·고용·공급자배송·재고·가격·수주잔고·신규수출주문·수입·재고체감). 2005년~.
- `data/pmi/reports.jsonl`: ISM 월간 보고서 'AT A GLANCE' 표를 읽은 기록(웹 아카이브의 ism.ws·instituteforsupplymanagement.org·ismworld.org, PR Newswire). 값은 발표 당시 기준(이후 계절조정 개정 미반영).
- GitHub Actions `fetch-pmi`가 매월 1~9일 하루 두 번 PR Newswire의 ISM 보도자료(대체: ismworld.org)를 읽어 새 달을 더합니다.

## 연준(FOMC·연설) 원문
`fetch-fed` 워크플로가 매일 04:15·07:15 KST에 federalreserve.gov에서 FOMC 성명서와 연준 이사 연설 원문을 받아 `data/fed/`에 저장합니다.
- `data/fed/statements/YYYYMMDD.txt`, `index.json`
- `data/fed/speeches/*.txt`, `index.json` (최근 60일)

## 이은택 외통수 경보용 장기 거시 지표 (`fetch_macro40.py`, fetch-macro40 매일 06:10 KST)
`data/macro40/macro40.csv` 월별 1960년~. `data/macro40/sources.json`에 이번 실행에서 각 열을 어디서 받았는지 기록합니다.
- 美: cpi·core(전년비), sticky_core·sticky·flex·sticky_xs(애틀랜타 연은, 전년비), ff, us1y, us2y, us10y, rec(NBER) — FRED
- 경기선행: cli_us, cli_kr, cli_oecd(G20) — OECD SDMX(진폭조정, 100 = 추세)
- 주가: spx(^GSPC, 1927~), ixic(^IXIC, 1971~), kospi(^KS11 + data/kospi_daily.csv, 1996년 이전은 OECD 한국 주가지수를 KOSPI 수준으로 환산) — 월말
- 한국: kr_cpi(ECOS 901Y009), kr_xp(수출물가 총지수 달러기준, 402Y014 *AA/D), kr_xp_it(컴퓨터·전자·광학기기 309AA), kr_xp_dram(DRAM, 402Y016 30911201AA) 및 각 전년비
- ECOS는 저장소 비밀값 `ECOS_KEY`가 있으면 그것을, 없으면 공개 sample 키(호출당 10행)로 최근 15개월만 다시 받습니다.

## 공개 사본 (로그인 없이 보는 주소)

- `site/`: 정적 셸(`index.html`)과 `runtime.js`(claude.ai Dashboard의 `dash.calc/draw/data/onData`를 흉내 냄).
- `data/dash/`: claude.ai 대시보드의 페이지(`index.html`, `lee40.js`)와 데이터셋 CSV 스냅샷, `manifest.json`. 매일 아침 Claude 정기 작업이 `site/sync_snapshot.py`로 갱신해 `claude/project-thread-gpqffv` 브랜치에 올린다.
- `.github/workflows/pages.yml`: 두 브랜치 중 최신 스냅샷으로 GitHub Pages에 배포(푸시 시, 매일 10:50 KST, 수동).
- 주소: https://lifeisgreathehe-cyber.github.io/kospi-data/ (저장소 Settings → Pages → Source를 "GitHub Actions"로 한 번 설정해야 열림).
