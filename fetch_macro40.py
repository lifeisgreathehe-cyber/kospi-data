"""Long-history (1960~) monthly macro series for the Lee Eun-taek signal corner.

Writes data/macro40/macro40.csv (one row per month) and data/macro40/sources.json
(which source each column came from on this run).

Columns
  spx, ixic, kospi          month-end close (Yahoo ^GSPC, ^IXIC, ^KS11; KOSPI before
                            1997 is the OECD Korea share-price index rescaled to KOSPI)
  cpi, core, sticky_core,   US CPI YoY %, core CPI YoY %, Atlanta Fed sticky core CPI
  sticky, flex, sticky_xs   YoY %, sticky CPI, flexible CPI, sticky CPI less shelter
  ff, us1y, us2y, us10y     effective fed funds, Treasury constant-maturity yields (%)
  rec                       NBER recession flag (1/0)
  cli_us, cli_kr, cli_oecd  OECD composite leading indicator (amplitude adjusted, 100 = trend)
  kr_cpi                    Korea CPI YoY %
  kr_xp, kr_xp_dram         Korea export price index, USD basis (2020=100): all items, DRAM
  kr_xp_yoy, kr_dram_yoy    their YoY %

Sources are tried in order; a source that fails is logged and the next is used.
FRED is slow from GitHub runners, so it gets long timeouts and retries.
"""
import csv, io, json, os, re, sys, time, urllib.parse, urllib.request
from datetime import date

import pandas as pd

OUT = "data/macro40"
START = "1955-01-01"
UA = {"User-Agent": "Mozilla/5.0 (macro40 fetcher)"}
LOG = {}


def get(url, timeout=60, tries=3):
    err = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers=UA)
            return urllib.request.urlopen(req, timeout=timeout).read().decode("utf-8", "replace")
        except Exception as e:  # noqa
            err = e
            time.sleep(3 * (i + 1))
    raise RuntimeError(f"{url[:90]}: {err}")


def monthly(s):
    s = s.dropna()
    s.index = pd.to_datetime(s.index).to_period("M").to_timestamp()
    return s.groupby(level=0).last()


# ---------------------------------------------------------------- sources
def fred(sid, start=None):
    txt = get(f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={sid}&cosd={start or START}", timeout=90)
    df = pd.read_csv(io.StringIO(txt))
    df.columns = ["date", "v"]
    df["v"] = pd.to_numeric(df["v"], errors="coerce")
    return monthly(df.set_index("date")["v"])


def dbnomics(series_code):
    txt = get(f"https://api.db.nomics.world/v22/series/{series_code}?observations=1&format=json")
    d = json.loads(txt)["series"]["docs"][0]
    s = pd.Series(d["value"], index=d["period_start_day"], dtype="float64")
    return monthly(s)


def yahoo(sym):
    """Daily history resampled to month-end (Yahoo's monthly bars start only in 1985)."""
    import yfinance as yf
    df = yf.download(sym, start="1927-01-01", interval="1d", progress=False, auto_adjust=False, threads=False)
    if df is None or df.empty:
        raise RuntimeError("empty")
    if isinstance(df.columns, pd.MultiIndex):
        df.columns = df.columns.get_level_values(0)
    s = df["Close"].astype(float)
    s.index = pd.to_datetime(s.index).tz_localize(None)
    return monthly(s[s > 0])


def oecd_cli(area):
    # OECD SDMX: composite leading indicator, amplitude adjusted (long-term average = 100)
    keys = [f"{area}.M.LI...AA...H", f"{area}.M.LI.IX._Z.AA.IX._Z.H"]
    last = None
    for k in keys:
        url = ("https://sdmx.oecd.org/public/rest/data/OECD.SDD.STES,DSD_STES@DF_CLI,/"
               f"{k}?startPeriod=1955-01&dimensionAtObservation=AllDimensions&format=csvfile")
        try:
            df = pd.read_csv(io.StringIO(get(url, timeout=90)))
            df = df[df["TIME_PERIOD"].astype(str).str.len() == 7]
            s = pd.Series(pd.to_numeric(df["OBS_VALUE"], errors="coerce").values,
                          index=pd.to_datetime(df["TIME_PERIOD"] + "-01"))
            if len(s) > 100:
                return monthly(s.sort_index())
        except Exception as e:  # noqa
            last = e
    raise RuntimeError(f"OECD CLI {area}: {last}")


def oecd_shareprice_kor():
    url = ("https://sdmx.oecd.org/public/rest/data/OECD.SDD.STES,DSD_STES@DF_FINMARK,/"
           "KOR.M.SHARE......?startPeriod=1970-01&dimensionAtObservation=AllDimensions&format=csvfile")
    df = pd.read_csv(io.StringIO(get(url, timeout=90)))
    df = df[df["TIME_PERIOD"].astype(str).str.len() == 7]
    s = pd.Series(pd.to_numeric(df["OBS_VALUE"], errors="coerce").values,
                  index=pd.to_datetime(df["TIME_PERIOD"] + "-01"))
    return monthly(s.sort_index())


ECOS_KEY = os.environ.get("ECOS_KEY") or "sample"


def ecos(stat, item1, item2="", start="197101", cache=None):
    """BOK ECOS StatisticSearch. With the public 'sample' key only 10 rows per call are
    allowed, so we page in 10-month windows and only fetch months not already cached."""
    have = cache.dropna() if cache is not None else pd.Series(dtype="float64")
    s0 = pd.Period(start, "M")
    if len(have):
        s0 = max(s0, pd.Period(have.index.max(), "M") - 14)  # re-read last ~year for revisions
    end = pd.Period(date.today(), "M")
    step = 1000 if ECOS_KEY != "sample" else 10
    out = {}
    p = s0
    while p <= end:
        q = min(p + (step - 1), end)
        url = (f"https://ecos.bok.or.kr/api/StatisticSearch/{ECOS_KEY}/json/kr/1/{step}/"
               f"{stat}/M/{p.strftime('%Y%m')}/{q.strftime('%Y%m')}/{item1}" + (f"/{item2}" if item2 else ""))
        d = json.loads(get(url, timeout=30))
        rows = d.get("StatisticSearch", {}).get("row", [])
        if not rows and "RESULT" in d and d["RESULT"].get("CODE") not in ("INFO-200",):
            raise RuntimeError(f"ECOS {stat}/{item1}: {d['RESULT']}")
        for r in rows:
            out[pd.Timestamp(r["TIME"][:4] + "-" + r["TIME"][4:6] + "-01")] = float(r["DATA_VALUE"])
        p = q + 1
        time.sleep(0.2)
    new = pd.Series(out, dtype="float64")
    print(f"    ECOS {stat}/{item1}/{item2}: {len(new)} rows", flush=True)
    if len(have):
        new = pd.concat([have[~have.index.isin(new.index)], new]).sort_index()
    return new


def pick(s, fallback):
    return s if s is not None else fallback


def first_ok(name, tries, fb=None):
    for label, fn in tries:
        try:
            s = fn()
            if s is not None and len(s.dropna()) > 12:
                LOG[name] = f"{label} ({s.dropna().index.min():%Y-%m}~{s.dropna().index.max():%Y-%m}, {len(s.dropna())})"
                print(f"  {name:12s} <- {LOG[name]}", flush=True)
                return s
            print(f"  {name:12s} x {label}: too short", flush=True)
        except Exception as e:  # noqa
            print(f"  {name:12s} x {label}: {str(e)[:160]}", flush=True)
    LOG[name] = "FAILED" if fb is None else "FAILED (kept previous)"
    return fb


def yoy(s):
    return (s / s.shift(12) - 1) * 100


def discover_fred(query):
    """List FRED ids for a search (used to find Atlanta Fed 'less shelter' ids)."""
    try:
        html = get("https://fred.stlouisfed.org/searchresults/?st=" + urllib.parse.quote(query), timeout=60, tries=1)
        return sorted(set(re.findall(r'/series/([A-Z0-9]{6,40})"', html)))
    except Exception as e:  # noqa
        print("  discover failed:", e)
        return []


SHILLER = "https://raw.githubusercontent.com/datasets/s-and-p-500/main/data/data.csv"


def write_us_long():
    """Pre-1960 history for the long charts (data/macro40/us_long.csv, 1854~1959).

    spx  S&P composite, monthly average of daily closes (Shiller; Cowles before 1926)
    cpi  US CPI YoY % (Shiller's CPI: BLS CPI-U from 1913, Warren-Pearson before)
    lr   long-term US government bond yield (Shiller's GS10 proxy)
    cp   New York commercial paper rate (NBER macrohistory via FRED, 1857~1971)
    rec  NBER recession flag (FRED USREC, 1854~)
    """
    path = f"{OUT}/us_long.csv"
    prev = pd.read_csv(path, index_col=0, parse_dates=True) if os.path.exists(path) else pd.DataFrame()
    keep = lambda c: prev[c].dropna() if c in prev else None  # noqa: E731
    cols = {}
    try:
        sh = pd.read_csv(io.StringIO(get(SHILLER, timeout=60)), parse_dates=["Date"]).set_index("Date")
        cols["spx"] = monthly(sh["SP500"])
        cols["cpi"] = yoy(monthly(sh["Consumer Price Index"]))
        cols["lr"] = monthly(sh["Long Interest Rate"])
        LOG["us_long_shiller"] = f"Shiller via datasets/s-and-p-500 ({sh.index.min():%Y-%m}~)"
    except Exception as e:  # noqa
        print("  shiller x", str(e)[:160], flush=True)
        LOG["us_long_shiller"] = "FAILED (kept previous)"
        for c in ("spx", "cpi", "lr"):
            cols[c] = keep(c)
    cp_ids = ["M13002US35620M156NNBR", "M13002USM156NNBR", "M13001US35620M156NNBR", "M13001USM156NNBR"]
    cols["cp"] = pick(first_ok("us_long_cp", [(f"FRED {i}", lambda i=i: fred(i, "1854-01-01")) for i in cp_ids]), keep("cp"))
    cols["rec"] = pick(first_ok("us_long_rec", [("FRED USREC", lambda: fred("USREC", "1854-01-01"))]), keep("rec"))
    df = pd.DataFrame({k: v for k, v in cols.items() if v is not None})
    if df.empty:
        return
    df = df[df.index < "1960-01-01"].sort_index().dropna(how="all").round(4)
    df.index.name = "month"
    df.index = df.index.strftime("%Y-%m")
    df.to_csv(path)
    print(f"  us_long: {len(df)} rows {df.index.min()}~{df.index.max()}", flush=True)


def write_rates_daily():
    """Daily US rates (data/macro40/rates_daily.csv, 1962~): 10y, 2y, 1y Treasury (FRED DGS*),
    effective fed funds (DFF). The monthly table uses monthly averages; this file is for showing
    today's level and daily-based changes on the dashboard."""
    path = f"{OUT}/rates_daily.csv"
    prev = pd.read_csv(path, index_col=0, parse_dates=True) if os.path.exists(path) else pd.DataFrame()
    cols = {}
    for col, sid in [("us10y", "DGS10"), ("us2y", "DGS2"), ("us1y", "DGS1"), ("ff", "DFF")]:
        def _f(sid=sid):
            txt = get(f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={sid}&cosd=1962-01-01", timeout=120)
            df = pd.read_csv(io.StringIO(txt))
            df.columns = ["date", "v"]
            s = pd.to_numeric(df["v"], errors="coerce")
            s.index = pd.to_datetime(df["date"])
            return s.dropna()
        tries = [(f"FRED {sid}", _f)]
        if col == "us10y":
            def _tnx():
                import yfinance as yf
                d = yf.download("^TNX", start="1962-01-01", interval="1d", progress=False, auto_adjust=False, threads=False)
                if isinstance(d.columns, pd.MultiIndex):
                    d.columns = d.columns.get_level_values(0)
                s = d["Close"].astype(float)
                s.index = pd.to_datetime(s.index).tz_localize(None)
                return s.dropna()
            tries.append(("Yahoo ^TNX", _tnx))
        s = first_ok(f"daily_{col}", tries)
        if s is None and col in prev:
            s = prev[col].dropna()
            LOG[f"daily_{col}"] = "FAILED (kept previous)"
        if s is not None:
            cols[col] = s
    if "us10y" not in cols:
        return
    df = pd.DataFrame(cols)
    df = df[df["us10y"].notna()].sort_index().round(3)
    df.index.name = "date"
    df.index = df.index.strftime("%Y-%m-%d")
    df.to_csv(path)
    print(f"  rates_daily: {len(df)} rows {df.index.min()}~{df.index.max()}", flush=True)


def main():
    os.makedirs(OUT, exist_ok=True)
    try:
        write_rates_daily()
    except Exception as e:  # noqa
        print("  rates_daily failed:", str(e)[:200], flush=True)
    try:
        write_us_long()
    except Exception as e:  # noqa
        print("  us_long failed:", str(e)[:200], flush=True)
    path = f"{OUT}/macro40.csv"
    prev = pd.read_csv(path, index_col=0, parse_dates=True) if os.path.exists(path) else pd.DataFrame()

    def keep(col):
        """Previous run's column (used when every live source failed)."""
        return prev[col].dropna() if col in prev else None

    cols = {}
    # ---- US prices / rates (FRED first, DBnomics or Yahoo as fallback)
    cpi = first_ok("cpi_idx", [("FRED CPIAUCSL", lambda: fred("CPIAUCSL")),
                               ("DBnomics BLS CUSR0000SA0", lambda: dbnomics("BLS/cu/CUSR0000SA0"))])
    cols["cpi"] = yoy(cpi) if cpi is not None else keep("cpi")
    core = first_ok("core_idx", [("FRED CPILFESL", lambda: fred("CPILFESL")),
                                 ("DBnomics BLS CUSR0000SA0L1E", lambda: dbnomics("BLS/cu/CUSR0000SA0L1E"))])
    cols["core"] = yoy(core) if core is not None else keep("core")
    for col, sid in [("sticky_core", "CORESTICKM159SFRBATL"), ("sticky", "STICKCPIM159SFRBATL"),
                     ("flex", "FLEXCPIM159SFRBATL")]:
        cols[col] = pick(first_ok(col, [(f"FRED {sid}", lambda sid=sid: fred(sid))]), keep(col))
    xs_ids = ["CRESTKCPIXSLTRM159SFRBATL", "STKCPIXSHLTRM159SFRBATL", "CORESTICKXSHLTRM159SFRBATL"]
    found = [i for i in discover_fred("sticky price consumer price index less shelter") if "SFRBATL" in i]
    print("  discovered:", found)
    xs_ids = [i for i in found if "159" in i] + xs_ids
    cols["sticky_xs"] = pick(first_ok("sticky_xs", [(f"FRED {i}", lambda i=i: fred(i)) for i in xs_ids]), keep("sticky_xs"))

    cols["ff"] = pick(first_ok("ff", [("FRED FEDFUNDS", lambda: fred("FEDFUNDS"))]), keep("ff"))
    cols["us1y"] = pick(first_ok("us1y", [("FRED GS1", lambda: fred("GS1"))]), keep("us1y"))
    cols["us2y"] = pick(first_ok("us2y", [("FRED GS2", lambda: fred("GS2"))]), keep("us2y"))
    cols["us10y"] = first_ok("us10y", [("FRED GS10", lambda: fred("GS10")),
                                       ("Yahoo ^TNX", lambda: yahoo("^TNX"))], keep("us10y"))
    cols["rec"] = pick(first_ok("rec", [("FRED USREC", lambda: fred("USREC"))]), keep("rec"))
    # 美 제조·유통 재고/매출 비율(실질, 1967~): 이은택 재고 사이클 판단의 미국판
    def _isr():
        inv, sal = fred("INVCMRMTSPL"), fred("CMRMTSPL")
        r = (inv / sal).dropna()
        if len(r) < 100:
            raise ValueError("short")
        return r
    cols["us_isr"] = pick(first_ok("us_isr", [("FRED INVCMRMTSPL/CMRMTSPL", _isr), ("FRED ISRATIO", lambda: fred("ISRATIO"))]), keep("us_isr"))

    # ---- leading indicators
    cols["cli_us"] = first_ok("cli_us", [("OECD SDMX USA", lambda: oecd_cli("USA")),
                                         ("FRED USALOLITOAASTSAM", lambda: fred("USALOLITOAASTSAM"))], keep("cli_us"))
    cols["cli_kr"] = first_ok("cli_kr", [("OECD SDMX KOR", lambda: oecd_cli("KOR")),
                                         ("FRED KORLOLITOAASTSAM", lambda: fred("KORLOLITOAASTSAM"))], keep("cli_kr"))
    cols["cli_oecd"] = first_ok("cli_oecd", [("OECD SDMX G20", lambda: oecd_cli("G20")),
                                             ("OECD SDMX OECD", lambda: oecd_cli("OECD"))], keep("cli_oecd"))

    # ---- stock indices
    cols["spx"] = first_ok("spx", [("Yahoo ^GSPC", lambda: yahoo("^GSPC")),
                                   ("FRED SP500", lambda: fred("SP500"))], keep("spx"))
    cols["ixic"] = first_ok("ixic", [("Yahoo ^IXIC", lambda: yahoo("^IXIC")),
                                     ("FRED NASDAQCOM", lambda: fred("NASDAQCOM"))], keep("ixic"))
    ks = first_ok("kospi_y", [("Yahoo ^KS11", lambda: yahoo("^KS11"))])
    if os.path.exists("data/kospi_daily.csv"):  # our own daily file is the freshest source
        d = pd.read_csv("data/kospi_daily.csv", parse_dates=["date"]).set_index("date")["Close"]
        d = monthly(d)
        ks = d if ks is None else pd.concat([ks[~ks.index.isin(d.index)], d]).sort_index()
    sp_kr = first_ok("kr_share_idx", [("OECD SDMX KOR SHARE", oecd_shareprice_kor),
                                      ("FRED SPASTT01KRM661N", lambda: fred("SPASTT01KRM661N"))])
    if ks is not None and sp_kr is not None:
        ov = ks.index.intersection(sp_kr.index)
        ov = ov[(ov >= "1997-01-01") & (ov <= "1999-12-01")]
        if len(ov) >= 12:
            ratio = (ks[ov] / sp_kr[ov]).median()
            early = sp_kr[sp_kr.index < ks.index.min()] * ratio
            ks = pd.concat([early, ks]).sort_index()
            LOG["kospi_splice"] = f"OECD share index x {ratio:.3f} before {ks.index.min():%Y-%m}"
    cols["kospi"] = ks if ks is not None else keep("kospi")
    # 삼성전자 월말 주가(수정주가, 2018 액면분할 반영): 반도체 수출가격 차트에 겹쳐 그림
    cols["sec"] = first_ok("sec", [("Yahoo 005930.KS", lambda: yahoo("005930.KS"))], keep("sec"))

    # ---- Korea prices
    kcpi = first_ok("kr_cpi_idx", [("ECOS 901Y009 0", lambda: ecos("901Y009", "0", start="196501",
                                                                    cache=keep("kr_cpi_idx"))),
                                   ("FRED KORCPIALLMINMEI", lambda: fred("KORCPIALLMINMEI"))])
    cols["kr_cpi_idx"] = kcpi if kcpi is not None else keep("kr_cpi_idx")
    cols["kr_xp"] = first_ok("kr_xp", [("ECOS 402Y014 *AA/D", lambda: ecos("402Y014", "*AA", "D",
                                                                            cache=keep("kr_xp")))], keep("kr_xp"))
    dram_tries = [(f"ECOS {st} 30911201AA/D", lambda st=st: ecos(st, "30911201AA", "D", start="199001",
                                                               cache=keep("kr_xp_dram")))
                  for st in ("402Y016", "402Y014")]
    cols["kr_xp_dram"] = first_ok("kr_xp_dram", dram_tries, keep("kr_xp_dram"))
    cols["kr_xp_it"] = first_ok("kr_xp_it", [(f"ECOS {st} 309AA/D", lambda st=st: ecos(st, "309AA", "D", start="197101",
                                                                                     cache=keep("kr_xp_it")))
                                            for st in ("402Y014", "402Y016")], keep("kr_xp_it"))

    df = pd.DataFrame({k: v for k, v in cols.items() if v is not None})
    df = df[df.index >= "1960-01-01"].sort_index()
    if "kr_cpi_idx" in df:
        df["kr_cpi"] = yoy(df["kr_cpi_idx"])
    if "kr_xp" in df:
        df["kr_xp_yoy"] = yoy(df["kr_xp"])
    if "kr_xp_dram" in df:
        df["kr_dram_yoy"] = yoy(df["kr_xp_dram"])
    if "kr_xp_it" in df:
        df["kr_it_yoy"] = yoy(df["kr_xp_it"])
    df = df.dropna(how="all").round(4)
    df.index.name = "month"
    df.index = df.index.strftime("%Y-%m")
    df.to_csv(path)
    LOG["_updated"] = pd.Timestamp.utcnow().strftime("%Y-%m-%dT%H:%MZ")
    json.dump(LOG, open(f"{OUT}/sources.json", "w"), ensure_ascii=False, indent=1)
    print(df.tail(3).T.to_string())
    failed = [k for k, v in LOG.items() if v == "FAILED"]
    print("FAILED:", failed)


if __name__ == "__main__":
    main()
