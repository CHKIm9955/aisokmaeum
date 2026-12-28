"""장소마다 '언제 가면 좋은가'를 지난 10년의 실제 관측으로 계산한다.

자료: NOAA GSOD (전 세계 기상관측소의 일별 관측, 퍼블릭 도메인, 키 없음). 한국 기상청 관측소 값도 여기에 들어 있다.
  python scripts/climate.py   → 2015~2024년 한국 관측소 자료를 받아 scripts/climate.json.gz 를 다시 만든다 (한 번이면 된다)
  파일 안: 관측소마다 이름·좌표·높이와, 하루에 글자 하나씩 3,653일 치 낮 최고기온(tmax)과 날씨 상태(state: 맑음·비나 눈·관측 없음·강풍)
나머지 함수는 build.py 가 쓴다. 외부 호출이 없다.

규칙 (tests/test_climate.py 로 고정)
  좋은 날   비·눈 1mm 미만, 하루 평균 바람 8m/s 미만, 낮 최고기온이 그곳에 맞는 범위 (SPAN)
            기온은 관측소와 장소의 높이 차이만큼 고친다 (100m에 0.65°). 산은 정상이 아니라 산 아래와 정상의 가운데 높이로
  눈꽃 날   지난 사흘 안에 영하권에서 눈이 왔고, 그날은 맑고 낮에도 2° 이하
  확률      그 주말의 앞뒤 일주일, 10년치 날 가운데 '좋은 날'의 비율
  기록표    그 비율을 센 날들을 해마다 한 줄(16일)로: 좋은 날·비나 눈·강풍·추움·더움·기록 없음 (day_codes, window_rows)
"""
from __future__ import annotations

import csv
import gzip
import io
import json
import math
import re
from datetime import date, timedelta
from functools import lru_cache
from pathlib import Path

FILE = Path(__file__).with_name("climate.json.gz")
YEARS = (2015, 2024)
START = date(YEARS[0], 1, 1)
DAYS = (date(YEARS[1], 12, 31) - START).days + 1
DRY, WET, UNKNOWN, WINDY = "0", "1", "2", "3"
LAPSE = 0.0065   # 1m 높아질 때 내려가는 기온
AROUND = 7       # 주말 앞뒤로 며칠까지 보나
SOON = 11        # 첫 화면의 결론 줄: 다음 주말부터 몇 주 안에서 고르나 (석 달이 안 되는 가까운 주말만)

# 낮 최고기온이 이 범위면 그곳에 가기 좋은 날로 본다
SPAN = {"beach": (27, 34), "island": (17, 28), "mountain": (10, 25), "town": (13, 27)}
SPAN_WORD = {"beach": "물놀이하기 좋은 날", "island": "섬 여행하기 좋은 날",
             "mountain": "산행하기 좋은 날", "town": "걷기 좋은 날", "snow": "눈꽃을 볼 수 있는 날"}
BEACH_NAME = re.compile(r"해수욕장|해변|비치|해안")
SNOW_MIN_ELEV = 500


# ------------------------------------------------------------------ 관측소
@lru_cache(maxsize=1)
def stations():
    with gzip.open(FILE, "rt", encoding="utf-8") as f:
        return json.load(f)["stations"]


def _km(a, b, c, d):
    r = math.radians
    h = math.sin(r(c - a) / 2) ** 2 + math.cos(r(a)) * math.cos(r(c)) * math.sin(r(d - b) / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))


def nearest(lat, lng, elev, pool=None):
    """가까운 관측소. 높이가 비슷할수록 유리하게 (높이 차 50m를 1km로 친다)."""
    best = min(pool or stations(), key=lambda s: _km(lat, lng, s["lat"], s["lng"]) + abs(s["elev"] - elev) / 50)
    return best, _km(lat, lng, best["lat"], best["lng"])


def tmax_of(ch):
    """기록 파일의 글자 하나 → 낮 최고기온(°C). 없으면 None."""
    return None if ch == "~" else ord(ch) - 70


# ------------------------------------------------------------------ 장소별 계산
def kind_of(place):
    """기온 범위를 고르는 종류. 실내는 날씨를 타지 않아 계산하지 않는다."""
    t = set(place.get("themes") or [])
    if "indoor" in t:
        return None
    if BEACH_NAME.search(place.get("name", "")) or t == {"beach"}:
        return "beach"
    if t & {"mountain", "park"}:
        return "mountain"
    return "island" if "island" in t else "town"


def good_days(st, shift, span):
    """날마다 1(좋음)·0(아님)·None(관측 없음)."""
    lo, hi = span
    out = []
    for ch, state in zip(st["tmax"], st["state"]):
        t = tmax_of(ch)
        out.append(None if t is None or state == UNKNOWN else int(state == DRY and lo <= t + shift <= hi))
    return out


def snow_days(st, shift):
    ts = [tmax_of(c) for c in st["tmax"]]
    out = []
    for i, state in enumerate(st["state"]):
        t = ts[i]
        if t is None or state == UNKNOWN:
            out.append(None)
            continue
        fell = any(st["state"][j] == WET and ts[j] is not None and ts[j] + shift <= 1 for j in range(max(0, i - 3), i))
        out.append(int(fell and state == DRY and t + shift <= 2))
    return out


def share(flags, saturday, length=2):
    """그 주말(토·일)과 앞뒤 일주일을 10년치 모아 '좋은 날'의 비율(%)과 (좋은 날 수, 본 날 수).
    length 는 쉬는 날 수: 주말은 2, 사흘 연휴는 3."""
    good = seen = 0
    for y in range(YEARS[0], YEARS[1] + 1):
        k = (same_day(saturday, y) - START).days
        for v in flags[max(0, k - AROUND):min(DAYS, k + length + AROUND)]:
            if v is not None:
                good += v
                seen += 1
    return (round(100 * good / seen) if seen else 0), good, seen


def same_day(day, year):
    """그 해의 같은 날짜. 2월 29일은 28일로."""
    try:
        return day.replace(year=year)
    except ValueError:
        return date(year, 2, 28)


# 하루의 기록을 글자 하나로 (장소 쪽의 '10년 기록표'가 이 글자대로 칸을 칠한다)
GOOD, RAIN, WIND, COLD, HOT, NONE = "g", "r", "w", "c", "h", "n"
SNOWY, PLAIN = "s", "x"   # 눈꽃 기록표: 눈꽃을 볼 수 있는 날 / 아닌 날
CODE_WORD = {GOOD: "좋은 날", RAIN: "비나 눈", WIND: "강풍", COLD: "추움", HOT: "더움", NONE: "기록 없음",
             SNOWY: "눈꽃 날", PLAIN: "눈꽃 없음"}


def day_codes(st, shift, span):
    """날마다 글자 하나: 좋은 날 g · 비나 눈 r · 강풍 w · 그곳 범위보다 추움 c · 더움 h · 관측 없음 n. g 인 날이 good_days() 의 1 과 같다."""
    lo, hi = span
    out = []
    for ch, state in zip(st["tmax"], st["state"]):
        t = tmax_of(ch)
        if t is None or state == UNKNOWN:
            out.append(NONE)
        elif state != DRY:
            out.append(RAIN if state == WET else WIND)
        else:
            out.append(COLD if t + shift < lo else HOT if t + shift > hi else GOOD)
    return "".join(out)


def window_rows(codes, saturday, length=2):
    """그 주말과 앞뒤 일주일을 해마다 한 줄씩: [(연도, 글자 16개)]. share() 가 센 바로 그 날들이고, 자료 밖의 날은 n 으로 채운다."""
    rows = []
    for y in range(YEARS[0], YEARS[1] + 1):
        k = (same_day(saturday, y) - START).days
        rows.append((y, "".join(codes[i] if 0 <= i < DAYS else NONE for i in range(k - AROUND, k + length + AROUND))))
    return rows


def saturdays(this_sat, n=52):
    """다음 주말부터 1년 치 토요일."""
    return [this_sat + timedelta(days=7 * (i + 1)) for i in range(n)]


def snow_said(place):
    """AI가 이 산을 눈꽃 산행지로 말했는가: 눈꽃을 물은 질문의 답에 나왔거나, 답 문장이 이 산을 겨울 산행지로 불렀다
    ("겨울철 눈꽃과 능선 산행: 태백산, 소백산, 오대산"의 오대산. 질문은 "등산하기 가장 좋은 산"이라 질문만 보면 빠진다).
    문장 속 판단은 빨간 펜과 같은 redpen.winter_at: "겨울 눈꽃은 덕유산, 가을 단풍은 내장산"의 내장산은 아니다."""
    if place.get("snow_question"):
        return True
    import redpen
    name = place.get("name") or ""
    for q in place.get("quotes") or []:
        text = q.get("text") or ""
        at = text.find(name) if name else -1
        if at >= 0 and redpen.winter_at(text, at, at + len(name)):
            return True
    return False


def site_of(place):
    """장소의 관측소와 기온 보정: (분야, 관측소, 거리 km, 높이, 정상 높이의 기온 차이, 좋은 날 판정에 쓰는 보정). 계산할 수 없으면 None."""
    kind = kind_of(place)
    if not kind or place.get("lat") is None:
        return None
    elev = place.get("elev")
    st, dist = nearest(place["lat"], place["lng"], elev if elev is not None else 0)
    top = -(elev - st["elev"]) * LAPSE if elev is not None else 0  # 장소(산이면 정상) 높이의 기온 차이
    shift = top / 2 if kind == "mountain" and top < 0 else top
    return kind, st, dist, elev, top, shift


def weekend(place, saturday):
    """장소 하나의 아무 주말(그 주말과 앞뒤 일주일)의 10년: 좋은 날 비율과 기록표. outlook() 과 같은 관측소, 같은 보정이라
    제철 주말을 넣으면 outlook() 의 grid 와 같다. AI가 말한 철 안의 가장 좋은 주말을 기록표와 소리로 보일 때 쓴다. 계산할 수 없으면 None."""
    site = site_of(place)
    if not site:
        return None
    kind, st, _, _, _, shift = site
    pct, good, seen = share(good_days(st, shift, SPAN[kind]), saturday)
    return {"kind": kind, "day": saturday.isoformat(), "pct": pct, "good": good, "seen": seen,
            "grid": window_rows(day_codes(st, shift, SPAN[kind]), saturday)}


def ahead(place, first_sat, n=11, snow=False):
    """첫 화면의 '내가 가려는 주말'이 고를 수 있는 주말들: first_sat 부터 n 주의 [(그 토요일, 기록표)].
    weekend()·outlook() 과 같은 관측소, 같은 보정, 같은 판정이다. snow=True 면 눈꽃 볼 날의 기록표(s, x). 계산할 수 없으면 []."""
    site = site_of(place)
    if not site:
        return []
    kind, st, _, _, top, shift = site
    codes = ("".join(NONE if v is None else SNOWY if v else PLAIN for v in snow_days(st, top)) if snow
             else day_codes(st, shift, SPAN[kind]))
    return [(s, window_rows(codes, s)) for s in (first_sat + timedelta(days=7 * i) for i in range(n))]


def hits(rows, snow=False):
    """그 주말 이틀을 해마다 보아 (만난 해의 글자열 "0101…", 기록이 있는 해 수). 눈꽃은 이틀 중 하루라도 눈꽃 볼 날이면,
    좋은 날은 이틀이 모두 좋은 날이면 만난 해다. 이틀 가운데 기록이 없는 날이 있는 해는 세지 않는다(글자 "-")."""
    out = []
    for _, r in rows:
        two = r[AROUND:AROUND + 2]
        out.append("-" if NONE in two else "1" if ((SNOWY in two) if snow else two == GOOD * 2) else "0")
    return "".join(out), sum(1 for c in out if c != "-")


def outlook(place, this_sat, runs=()):
    """장소 하나의 1년: 주말마다 좋은 날 비율, 가장 좋은 주말, 이번 주말의 비율, 그 둘의 10년 기록표. 계산할 수 없으면 None.
    runs 는 연휴 [(첫날, 날 수)]: 연휴마다의 비율을 "runs" 에 같은 순서로 넣는다."""
    site = site_of(place)
    if not site:
        return None
    kind, st, dist, elev, top, shift = site
    sats = saturdays(this_sat)

    def series(flags, kd, codes):
        rows = [share(flags, s) for s in sats]
        best = max(range(len(rows)), key=lambda i: rows[i][0])
        now = share(flags, this_sat)
        soon = max(range(min(SOON, len(rows))), key=lambda i: rows[i][0])   # 다음 주말부터 SOON 주 안에서 가장 잦은 주말: 첫 화면의 결론 줄이 쓴다
        return {"kind": kd, "soon": {"day": sats[soon].isoformat(), "pct": rows[soon][0], "good": rows[soon][1], "seen": rows[soon][2],
                                     "grid": window_rows(codes, sats[soon])}, "pct": [r[0] for r in rows], "best": best, "day": sats[best].isoformat(),
                "good": rows[best][1], "seen": rows[best][2], "now": now[0], "now_good": now[1], "now_seen": now[2],
                "prev": share(flags, this_sat - timedelta(days=7))[0],   # 지난 주말: 지난 판과 견줄 때 쓴다
                "grid": window_rows(codes, sats[best]), "grid_now": window_rows(codes, this_sat),
                "runs": [share(flags, d, n)[0] for d, n in runs]}

    out = {**series(good_days(st, shift, SPAN[kind]), kind, day_codes(st, shift, SPAN[kind])), "station": st["name"], "km": round(dist),
           "st_elev": round(st["elev"]), "elev": None if elev is None else round(elev)}
    if kind == "mountain" and snow_said(place) and (elev or 0) >= SNOW_MIN_ELEV:
        snow = snow_days(st, top)
        s = series(snow, "snow", "".join(NONE if v is None else SNOWY if v else PLAIN for v in snow))
        if s["pct"][s["best"]] >= 10:
            out["snow"] = s
    return out


# ------------------------------------------------------------------ 자료 만들기 (한 번)
BUCKET = "https://noaa-gsod-pds.s3.amazonaws.com"
KO = {"47090": "속초", "47095": "철원", "47097": "이천", "47098": "동두천", "47099": "파주", "47100": "대관령",
      "47101": "춘천", "47102": "백령도", "47105": "강릉", "47106": "동해", "47108": "서울", "47112": "인천",
      "47114": "원주", "47115": "울릉도", "47119": "수원", "47121": "영월", "47129": "서산", "47130": "울진",
      "47131": "청주", "47133": "대전", "47135": "추풍령", "47136": "안동", "47137": "상주", "47138": "포항",
      "47140": "군산", "47143": "대구", "47145": "천안", "47146": "전주", "47150": "보령", "47152": "울산",
      "47154": "구미", "47155": "창원", "47156": "광주", "47157": "거창", "47159": "부산", "47162": "통영",
      "47165": "목포", "47168": "여수", "47169": "흑산도", "47170": "완도", "47171": "정읍", "47172": "고창",
      "47173": "남원", "47174": "순천", "47184": "제주", "47188": "성산", "47189": "서귀포",
      "47192": "진주"}


def _parse(text, tmax, state):
    """GSOD CSV 한 해 → tmax, state 배열의 그날 자리. 단위: 화씨, 인치, 노트."""
    ll = None
    for r in csv.DictReader(io.StringIO(text)):
        k = (date.fromisoformat(r["DATE"]) - START).days
        ll = (float(r["LATITUDE"]), float(r["LONGITUDE"]), float(r["ELEVATION"]))
        f, rain, wind = float(r["MAX"]), float(r["PRCP"]), float(r["WDSP"])
        if f < 900:
            tmax[k] = chr(max(33, min(125, round((f - 32) / 1.8) + 70)))
        # 강수량이 비어 있는 날(99.99)은 '모름'으로 두고 셈에서 뺀다
        state[k] = UNKNOWN if rain > 90 else WET if rain >= 0.04 else WINDY if 15.5 <= wind < 900 else DRY
    return ll


def fetch():
    import urllib.request
    from concurrent.futures import ThreadPoolExecutor

    def one(sid):
        tmax, state, ll = ["~"] * DAYS, [UNKNOWN] * DAYS, None
        for y in range(YEARS[0], YEARS[1] + 1):
            with urllib.request.urlopen(f"{BUCKET}/{y}/{sid}099999.csv", timeout=60) as r:
                ll = _parse(r.read().decode("utf-8"), tmax, state) or ll
        return {"id": sid, "name": KO[sid], "lat": round(ll[0], 3), "lng": round(ll[1], 3), "elev": ll[2],
                "tmax": "".join(tmax), "state": "".join(state)}

    with ThreadPoolExecutor(8) as pool:
        sts = list(pool.map(one, sorted(KO)))
    body = json.dumps({"source": "NOAA Global Surface Summary of the Day (public domain)", "years": YEARS,
                       "start": START.isoformat(), "stations": sts}, ensure_ascii=False, indent=0)
    with open(FILE, "wb") as raw, gzip.GzipFile(filename="", mode="wb", fileobj=raw, mtime=0) as f:  # mtime=0: 같은 자료면 같은 파일
        f.write(body.encode("utf-8"))
    print(f"관측소 {len(sts)}곳, {DAYS}일, {FILE.stat().st_size // 1024}KB")


if __name__ == "__main__":
    fetch()
