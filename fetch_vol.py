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


# ---------------------------------------------------------------- model
# KVIX ("Korea VIX"). The real VIX is the market's 30-day expected volatility, read from S&P 500
# option prices. Free daily KOSPI200 option prices (and the official VKOSPI) are not available
# without a KRX login, so KVIX learns how the VIX reacts to what the S&P 500 itself does and
# applies that same reaction to KOSPI:
#  1. Daily variance from OHLC: overnight gap^2 + Garman-Klass intraday range (r^2 if OHLC is bad).
#  2. Features (all in logs): today's variance, 5-, 22-, 63-day averages, plus a 5-day shock
#     z = 5-day return / (63-day vol * sqrt 5): falls raise fear (VIX's "leverage effect").
#  3. Fit log(VIX) on the S&P 500 features (1990-), ordinary least squares.
#  4. KVIX = exp(same coefficients x KOSPI's own features). Korean adaptation: KOSPI's own
#     volatility history feeds the formula, and a sharp *rise* also counts as a shock at half
#     weight (LAM), because VKOSPI climbed during the 2026 rally while the VIX usually falls in rallies.
LAM = 0.5


def dvar(df):
    c = df.close; pc = c.shift(1); r = np.log(c / pc)
    o, h, l = df.open, df.high, df.low
    ok = (h > l) & (o > 0) & (h >= np.maximum(o, c)) & (l <= np.minimum(o, c))
    gk = 0.5 * np.log(h / l) ** 2 - (2 * np.log(2) - 1) * np.log(c / o) ** 2
    v = (np.log(o / pc) ** 2 + gk).where(ok, r ** 2)
    return r, v.clip(lower=1e-8)


def feats(df, lam):
    r, v = dvar(df)
    z = r.rolling(5).sum() / np.sqrt(5 * v.rolling(63).mean())
    F = pd.DataFrame({"d": np.log(v), "w": np.log(v.rolling(5).mean()), "m": np.log(v.rolling(22).mean()),
                      "q": np.log(v.rolling(63).mean()), "shock": np.minimum(z, 0) - lam * np.maximum(z, 0)})
    return F.dropna()


def ols(F, y):
    X = np.column_stack([np.ones(len(F)), F.values])
    return np.linalg.lstsq(X, y, rcond=None)[0]


def pred(F, b):
    return pd.Series(np.exp(np.column_stack([np.ones(len(F)), F.values]) @ b), F.index)


Fu = feats(spx.loc["1988":], 0.0)
j = pd.concat([np.log(v.vix).rename("y"), Fu], axis=1, sort=True).dropna()
b = ols(j[Fu.columns], j.y.values)
vix_model = pred(Fu, b)
tr, te = j.loc[:"2009"], j.loc["2010":]
b_tr = ols(tr[Fu.columns], tr.y.values)
p_te = pred(te[Fu.columns], b_tr)
fit = {"r2": 1 - np.var(j.y - np.log(vix_model.reindex(j.index))) / np.var(j.y),
       "oos_corr": np.corrcoef(p_te, np.exp(te.y))[0, 1], "oos_mae": np.mean(np.abs(p_te - np.exp(te.y))),
       "fit_from": j.index[0].strftime("%Y-%m-%d"), "fit_to": j.index[-1].strftime("%Y-%m-%d"), "lam": LAM}
fit.update({f"b_{k}": x for k, x in zip(["const"] + list(Fu.columns), b)})
kvix = pred(feats(ks, LAM), b)
print("fit", {k: round(x, 4) if isinstance(x, float) else x for k, x in fit.items()})
print("KVIX last", kvix.tail(3).round(2).to_dict())

out = pd.concat([v.vix.rename("vix"), vix_model.rename("vix_model"), spx.close.rename("spx"),
                 kvix.rename("kvix"), ks.close.rename("kospi")], axis=1, sort=True).loc["1990":]
out = out.dropna(how="all", subset=["vix", "kvix"]).round(2)
out.rename_axis("date").to_csv("data/vol/vol_daily.csv", date_format="%Y-%m-%d")
pd.DataFrame([fit]).round(4).to_csv("data/vol/vol_fit.csv", index=False)
print("rows", len(out), "last", out.tail(3).to_string())
