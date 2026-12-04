"""One-off probe: which free sources serve VKOSPI from GitHub Actions. Writes data/vol/probe.txt."""
import io, json, traceback, urllib.request, urllib.parse
out = []
def log(*a):
    s = " ".join(str(x) for x in a); print(s); out.append(s)
def get(url, data=None, headers=None):
    h = {"User-Agent": "Mozilla/5.0", "Referer": "https://data.krx.co.kr/"}; h.update(headers or {})
    req = urllib.request.Request(url, data=data, headers=h)
    return urllib.request.urlopen(req, timeout=30).read().decode("utf-8", "replace")
def tryit(name, fn):
    try:
        r = fn(); log("OK", name, str(r)[:600])
    except Exception as e:
        log("FAIL", name, repr(e)[:300])
import yfinance as yf
for t in ["^VKOSPI", "VKOSPI.KS", "^KS200", "^VIX", "^GSPC"]:
    tryit("yf " + t, lambda t=t: (lambda d: (len(d), d.tail(2).to_string()))(yf.download(t, start="2024-01-01", progress=False, threads=False)))
import FinanceDataReader as fdr
for t in ["VKOSPI", "KRX:VKOSPI", "KS200", "KRX-INDEX:1300"]:
    tryit("fdr " + t, lambda t=t: (lambda d: (len(d), d.tail(2).to_string()))(fdr.DataReader(t, "2024-01-01")))
try:
    from pykrx import stock
    for m in ["KOSPI", "KRX", "테마"]:
        tryit("pykrx list " + m, lambda m=m: [(t, stock.get_index_ticker_name(t)) for t in stock.get_index_ticker_list(market=m)][:80])
except Exception as e:
    log("pykrx import fail", e)
KRX = "https://data.krx.co.kr/comm/bldAttendant/getJsonData.cmd"
def krx(params):
    return get(KRX, urllib.parse.urlencode(params).encode(), {"Content-Type": "application/x-www-form-urlencoded"})
tryit("krx finder idx", lambda: krx({"bld": "dbms/comm/finder/finder_equidx", "mktsel": "1", "searchText": "변동성"}))
tryit("krx finder drv idx", lambda: krx({"bld": "dbms/comm/finder/finder_drvprodidx", "searchText": "변동성"}))
tryit("krx 00301 grp4", lambda: krx({"bld": "dbms/MDC/STAT/standard/MDCSTAT00101", "idxIndMidclssCd": "04", "trdDd": "20261203"}))
tryit("krx 01201 vk", lambda: krx({"bld": "dbms/MDC/STAT/standard/MDCSTAT00301", "indIdx": "1", "indIdx2": "300", "strtDd": "20261101", "endDd": "20261203"}))
for u in ["https://m.stock.naver.com/api/index/VKOSPI/price?pageSize=5&page=1",
          "https://fchart.stock.naver.com/sise.nhn?symbol=VKOSPI&timeframe=day&count=5&requestType=0",
          "https://api.stock.naver.com/index/VKOSPI/basic",
          "https://www.marketwatch.com/investing/index/vkospi/downloaddatapartial?startdate=11/01/2026&enddate=12/03/2026&daterange=d30&frequency=p1d&csvdownload=true&downloadpartial=false&newdates=false&countrycode=kr",
          "https://api.investing.com/api/search/v2/search?q=VKOSPI",
          "https://query1.finance.yahoo.com/v1/finance/search?q=VKOSPI",
          "https://www.cboe.com/us/indices/dashboard/VIX/",
          "https://cdn.cboe.com/api/global/us_indices/daily_prices/VIX_History.csv"]:
    tryit(u[:70], lambda u=u: get(u, headers={"Referer": ""})[:500])
open("data/vol/probe.txt", "w").write("\n".join(out))
