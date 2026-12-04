"""One-off probe: does a public, no-login source serve VKOSPI daily closes? Writes data/vol/probe.txt."""
import os, urllib.request
os.makedirs("data/vol", exist_ok=True)
out = []
def log(*a):
    s = " ".join(str(x) for x in a); print(s); out.append(s)
def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "kospi-data-bot"})
    return urllib.request.urlopen(req, timeout=30).read().decode("utf-8", "replace")
def tryit(name, fn):
    try:
        r = fn(); log("OK", name, repr(r)[:500])
    except Exception as e:
        log("FAIL", name, repr(e)[:200])
# FinanceDataReader's public index cache (same files fdr.DataReader('KS200') reads)
for s in ("ks200", "vkospi"):
    u = f"https://raw.githubusercontent.com/FinanceData/fdr_krx_data_cache/refs/heads/master/data/index/year_{s}/2026.csv"
    tryit("fdrcache " + s, lambda u=u: get(u)[:200])
# Naver chart feed (FinanceDataReader's Naver source)
for sym in ("KPI200", "VKOSPI"):
    tryit("naver " + sym, lambda s=sym: get(f"https://fchart.stock.naver.com/sise.nhn?symbol={s}&timeframe=day&count=3&requestType=0")[:400])
open("data/vol/probe.txt", "w").write("\n".join(out))
