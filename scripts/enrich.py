"""2단계: GenRank.com 답변을 장소별로 모으고, 위치(위키데이터)와 예보(Open-Meteo)를 붙여
data/places.json 하나로 만든다.

- 위치: Wikidata 검색(한국어) → 좌표(P625). 한 번 찾은 좌표는 data/coords.json 에 캐시.
- 예보: Open-Meteo 일별 예보, 지난 3일 + 앞으로 8일. 키가 필요 없다.
"""
import json
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from model import THEME_BY_CAT, THEMES, collect_places, in_korea  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
GR = ROOT / "data" / "genrank"
COORDS = ROOT / "data" / "coords.json"
KST = timezone(timedelta(hours=9))
UA = {"User-Agent": "ai-weekend-weather/1.0 (GenRank.com contest project)"}


def http_json(url, tries=3):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
                return json.load(r)
        except Exception:  # noqa: BLE001 - 외부 서비스 실패는 재시도 후 빈 값
            if i == tries - 1:
                return None
            time.sleep(3 * (i + 1))


def wikidata_coord(name):
    q = urllib.parse.urlencode({"action": "wbsearchentities", "search": name, "language": "ko",
                                "uselang": "ko", "limit": 3, "format": "json"})
    found = http_json(f"https://www.wikidata.org/w/api.php?{q}") or {}
    for hit in found.get("search", []):
        q2 = urllib.parse.urlencode({"action": "wbgetclaims", "entity": hit["id"],
                                     "property": "P625", "format": "json"})
        c = http_json(f"https://www.wikidata.org/w/api.php?{q2}") or {}
        try:
            v = c["claims"]["P625"][0]["mainsnak"]["datavalue"]["value"]
        except (KeyError, IndexError):
            continue
        lat, lng = v["latitude"], v["longitude"]
        # 정밀도가 낮은 좌표(정수 도 단위)는 쓰지 않는다
        if float(lat).is_integer() and float(lng).is_integer():
            continue
        return {"lat": round(lat, 5), "lng": round(lng, 5), "wikidata": hit["id"],
                "desc": hit.get("description", "")}
    return {"lat": None, "lng": None}


def forecasts(points):
    """points: [(lat,lng)] → 같은 순서의 일별 예보 목록. 50곳씩 한 번에 묻는다."""
    out = []
    for i in range(0, len(points), 50):
        chunk = points[i:i + 50]
        q = urllib.parse.urlencode({
            "latitude": ",".join(str(p[0]) for p in chunk),
            "longitude": ",".join(str(p[1]) for p in chunk),
            "daily": "weather_code,precipitation_probability_max,temperature_2m_max,"
                     "temperature_2m_min,wind_speed_10m_max,snowfall_sum",
            "timezone": "Asia/Seoul", "past_days": 3, "forecast_days": 8})
        res = http_json(f"https://api.open-meteo.com/v1/forecast?{q}")
        if res is None:
            out += [None] * len(chunk)
            continue
        out += res if isinstance(res, list) else [res]
        time.sleep(1)
    return out


def to_days(fc):
    if not fc or "daily" not in fc:
        return []
    d = fc["daily"]
    keys = [("code", "weather_code"), ("pop", "precipitation_probability_max"),
            ("tmax", "temperature_2m_max"), ("tmin", "temperature_2m_min"),
            ("wind", "wind_speed_10m_max"), ("snow", "snowfall_sum")]
    return [{"date": t, **{k: (d.get(src) or [None] * len(d["time"]))[i] for k, src in keys}}
            for i, t in enumerate(d["time"])]


def main():
    load = lambda n: json.loads((GR / n).read_text("utf-8"))  # noqa: E731
    questions, results, runs = load("questions.json"), load("results.json"), load("runs.json")
    models = load("models.json")
    rankings = load("rankings.json")
    theme_of_q = {q["slug"]: t for t, qs in questions.items() for q in qs}
    places = collect_places(results, theme_of_q)

    # 순위 정보(분야별 주간 순위)
    for theme, rk in rankings.items():
        for r in rk.get("rankings", []):
            p = places.get(r.get("slug"))
            if p:
                p.setdefault("rank", {})[theme] = {"rank": r.get("rank"), "prev": r.get("previous_rank")}

    cache = json.loads(COORDS.read_text("utf-8")) if COORDS.exists() else {}
    for p in places.values():
        if p["slug"] not in cache:
            cache[p["slug"]] = wikidata_coord(p["name"])
            time.sleep(0.2)
        c = cache[p["slug"]]
        p["lat"], p["lng"] = c.get("lat"), c.get("lng")
        p["wikidata"] = c.get("wikidata")
        p["korea"] = bool(p["lat"] is not None and in_korea(p["lat"], p["lng"]))
    COORDS.parent.mkdir(parents=True, exist_ok=True)
    COORDS.write_text(json.dumps(cache, ensure_ascii=False, indent=0), "utf-8")

    targets = [p for p in places.values() if p["korea"]]
    fcs = forecasts([(p["lat"], p["lng"]) for p in targets])
    for p, fc in zip(targets, fcs):
        p["days"] = to_days(fc)

    done = [r for r in runs.get("runs", []) if r.get("status") == "completed"]
    week = max((r["week_start"] for r in done), default=None)
    meta = {"built_at": datetime.now(KST).isoformat(timespec="minutes"), "week": week,
            "models": [m.get("name") for m in models.get("models", [])],
            "themes": [{"key": t, "name": n, "category": c,
                        "questions": [{"slug": q["slug"], "text": q.get("text", "")}
                                      for q in questions.get(t, [])]} for t, n, c in THEMES],
            "category_of": {t: c for c, t in THEME_BY_CAT.items()}}
    out = {"meta": meta, "places": sorted(places.values(), key=lambda p: -p["mentions"])}
    (ROOT / "data" / "places.json").write_text(json.dumps(out, ensure_ascii=False), "utf-8")
    print(f"장소 {len(places)}곳, 국내 좌표 {len(targets)}곳, 예보 {sum(1 for p in targets if p.get('days'))}곳")


if __name__ == "__main__":
    main()
