"""KOSPI daily closes from 1980 (the index started 1980-01-04 at 100).

data/kospi_daily.csv (fetch.py) starts in 2000. This script adds the
1980-1999 history from whichever source has it and writes
data/kospi_long.csv (date,close): pre-2000 rows from the long source,
2000 onward copied from data/kospi_daily.csv so the two never disagree.
"""
import pandas as pd

START = "1980-01-01"
CUT = "2000-01-01"

def norm(s):
    s = s.dropna()
    s.index = pd.to_datetime(s.index).tz_localize(None).normalize()
    return s[~s.index.duplicated()].sort_index()

def fdr_close(sym):
    import FinanceDataReader as fdr
    return norm(fdr.DataReader(sym, START)["Close"])

def yf_close(sym):
    import yfinance as yf
    df = yf.download(sym, start=START, progress=False, auto_adjust=False, threads=False)
    if isinstance(df.columns, pd.MultiIndex):
        df.columns = df.columns.get_level_values(0)
    return norm(df["Close"])

def krx_close():
    from pykrx import stock
    parts = []
    for a, b in [("19800101", "19891231"), ("19900101", "19991231")]:
        df = stock.get_index_ohlcv(a, b, "1001")
        parts.append(df["종가"])
    return norm(pd.concat(parts))

def stooq_close():
    df = pd.read_csv("https://stooq.com/q/d/l/?s=%5Ekospi&i=d", parse_dates=["Date"]).set_index("Date")
    return norm(df["Close"])

def gh_csv_close(url):
    # Third-party CSV: only used if it matches our other sources where they overlap (checked below).
    df = pd.read_csv(url)
    print("  columns", list(df.columns)[:8], "rows", len(df))
    print(df.head(2).to_string())
    dcol = next(c for c in df.columns if str(c).strip().lower() in ("date", "일자", "날짜"))
    ccol = next(c for c in df.columns if str(c).strip().lower() in ("close", "종가", "kospi", "adj close"))
    v = pd.to_numeric(df[ccol].astype(str).str.replace(",", ""), errors="coerce")
    v.index = pd.to_datetime(df[dcol].astype(str), errors="coerce")
    return norm(v[v.index.notna()])

cands = [("github freejyb/KDT", lambda: gh_csv_close("https://raw.githubusercontent.com/freejyb/KDT/main/AI%20Precampus/kospi%20index.csv")),
         ("fdr KRX-INDEX:1001", lambda: fdr_close("KRX-INDEX:1001")),
         ("fdr KS11", lambda: fdr_close("KS11")),
         ("yfinance ^KS11", lambda: yf_close("^KS11"))]
got = []
for name, f in cands:
    try:
        s = f()
        pre = s[s.index < CUT]
        print(f"{name}: {len(s)} rows {s.index[0].date()}..{s.index[-1].date()}, pre-2000 {len(pre)}")
        if len(pre):
            got.append((name, pre))
    except Exception as e:
        print(f"{name}: failed {type(e).__name__}: {e}")

if not got:
    raise SystemExit("no source had pre-2000 KOSPI")
# Trusted sources (fdr/yfinance) first; any other source may only add dates before them
# and only if it agrees with them on the overlap (max 1% gap).
trusted = [t for t in got if t[0].startswith(("fdr", "yfinance"))]
other = [t for t in got if t not in trusted]
pre = None
for _, s in trusted:
    pre = s if pre is None else pre.combine_first(s)
for name, s in other:
    if pre is None:
        print(name, "skipped: nothing trusted to check it against"); continue
    both = pd.concat([s, pre], axis=1, join="inner").dropna()
    err = float((both.iloc[:, 0] / both.iloc[:, 1] - 1).abs().quantile(0.99)) if len(both) else 9
    print(name, "overlap", len(both), "p99 rel diff", round(err, 4))
    if len(both) >= 250 and err < 0.01:
        pre = pd.concat([s[s.index < pre.index[0]], pre])
    else:
        print(name, "rejected")
print("using", [n for n, _ in got], "pre-2000 from", pre.index[0].date())

cur = pd.read_csv("data/kospi_daily.csv", parse_dates=["date"]).set_index("date")["Close"].dropna()
# Sanity: the long source must agree with the current file where they overlap.
both = pd.concat([pre, cur], axis=1, join="inner").dropna()
if len(both):
    err = (both.iloc[:, 0] / both.iloc[:, 1] - 1).abs().max()
    print("overlap rows", len(both), "max rel diff", round(float(err), 4))
out = pd.concat([pre[pre.index < cur.index[0]], cur]).round(2)
out.index = out.index.strftime("%Y-%m-%d")
out.index.name = "date"
out.rename("close").to_csv("data/kospi_long.csv")
print("wrote data/kospi_long.csv", len(out), out.index[0], out.index[-1])
