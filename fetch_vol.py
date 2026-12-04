"""VIX vs S&P 500, and a 'Korea VIX' (KVIX) built for KOSPI.

Raw data (all free, no login):
  VIX       : CBOE daily history CSV (official close, 1990-)
  S&P 500   : Yahoo Finance ^GSPC daily OHLC
  KOSPI     : Naver chart feed (daily OHLC), Yahoo ^KS11 fills gaps
Model: see kvix_model() below. Output data/vol/vol_daily.csv (+ raw_*.csv for audit).
"""
import os, io, re, urllib.request
import numpy as np, pandas as pd

os.makedirs("data/vol", exist_ok=True)
UA = {"User-Agent": "kospi-data-bot"}


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read()


def vix():
    df = pd.read_csv(io.BytesIO(get("https://cdn.cboe.com/api/global/us_indices/daily_prices/VIX_History.csv")))
    df["date"] = pd.to_datetime(df["DATE"], format="%m/%d/%Y")
    s = df.set_index("date")["CLOSE"].astype(float)
    print("VIX", len(s), s.index[-1].date(), s.iloc[-1])
    return s


def yahoo_ohlc(sym, start="1985-01-01"):
    import yfinance as yf
    df = yf.download(sym, start=start, progress=False, auto_adjust=False, threads=False)
    if isinstance(df.columns, pd.MultiIndex):
        df.columns = df.columns.get_level_values(0)
    df = df[["Open", "High", "Low", "Close"]].dropna(subset=["Close"])
    df.columns = ["open", "high", "low", "close"]
    df.index = pd.to_datetime(df.index).tz_localize(None).normalize()
    print(sym, len(df), df.index[-1].date())
    return df


def naver_ohlc(sym, count=12000):
    txt = get(f"https://fchart.stock.naver.com/sise.nhn?symbol={sym}&timeframe=day&count={count}&requestType=0").decode("euc-kr", "replace")
    rows = [r.split("|") for r in re.findall(r'data="([^"]+)"', txt)]
    df = pd.DataFrame(rows, columns=["date", "open", "high", "low", "close", "vol"])
    df["date"] = pd.to_datetime(df["date"], format="%Y%m%d")
    df = df.set_index("date")[["open", "high", "low", "close"]].astype(float)
    print("naver", sym, len(df), df.index[0].date(), df.index[-1].date())
    return df


def drop_intraday(df, tz, hh, mm):
    now = pd.Timestamp.now(tz=tz)
    if len(df) and df.index[-1].date() == now.date() and (now.hour, now.minute) < (hh, mm):
        print("dropping intraday row", df.index[-1].date())
        df = df.iloc[:-1]
    return df


v = drop_intraday(vix().to_frame("vix"), "America/New_York", 16, 30)
spx = drop_intraday(yahoo_ohlc("^GSPC"), "America/New_York", 16, 15)
try:
    ks = naver_ohlc("KOSPI")
except Exception as e:
    print("naver failed:", e); ks = pd.DataFrame()
try:
    ky = yahoo_ohlc("^KS11", "1997-01-01")
    ks = ks.combine_first(ky) if len(ks) else ky
except Exception as e:
    print("yahoo ^KS11 failed:", e)
ks = drop_intraday(ks.sort_index(), "Asia/Seoul", 15, 45)

v.round(2).rename_axis("date").to_csv("data/vol/raw_vix.csv", date_format="%Y-%m-%d")
spx.round(2).rename_axis("date").to_csv("data/vol/raw_spx.csv", date_format="%Y-%m-%d")
ks.round(2).rename_axis("date").to_csv("data/vol/raw_kospi.csv", date_format="%Y-%m-%d")
