"""2단계: GenRank.com 답변을 장소별로 모으고, 위치(위키데이터)와 예보(Open-Meteo)를 붙여
data/places.json 하나로 만든다.

- 위치: Wikidata 검색(한국어) → 좌표(P625). 한 번 찾은 좌표는 data/coords.json 에 캐시.
- 예보: Open-Meteo 일별 예보, 지난 3일 + 앞으로 8일. 키가 필요 없다.
"""
import json
import os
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
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=15) as r:
                return json.load(r)
        except Exception:  # noqa: BLE001 - 외부 서비스 실패는 재시도 후 빈 값
            if i == tries - 1:
                return None
            time.sleep(3 * (i + 1))


def wikidata_coord(name):
    """장소 이름 → Wikidata 좌표. 검색 상위 5개 중 한국 안에 있는 첫 항목을 고르고,
    한국 안에 없으면 첫 좌표를 돌려준다(국외 장소 표시용)."""
    q = urllib.parse.urlencode({"action": "wbsearchentities", "search": name, "language": "ko",
                                "uselang": "ko", "limit": 5, "format": "json"})
    found_json = http_json(f"https://www.wikidata.org/w/api.php?{q}")
    if found_json is None:
        return None  # 네트워크 실패: 캐시하지 않고 다음 빌드에서 다시
    hits = found_json.get("search", [])
    if not hits:
        return {"lat": None, "lng": None}
    q2 = urllib.parse.urlencode({"action": "wbgetentities", "ids": "|".join(h["id"] for h in hits),
                                 "props": "claims", "format": "json"})
    ent_json = http_json(f"https://www.wikidata.org/w/api.php?{q2}")
    if ent_json is None:
        return None
    ents = ent_json.get("entities", {})
    found = []
    for hit in hits:
        try:
            v = ents[hit["id"]]["claims"]["P625"][0]["mainsnak"]["datavalue"]["value"]
        except (KeyError, IndexError, TypeError):
            continue
        lat, lng = v["latitude"], v["longitude"]
        # 정밀도가 낮은 좌표(정수 도 단위)는 쓰지 않는다
        if float(lat).is_integer() and float(lng).is_integer():
            continue
        found.append({"lat": round(lat, 5), "lng": round(lng, 5), "wikidata": hit["id"],
                      "desc": hit.get("description", "")})
    if not found:
        return {"lat": None, "lng": None}
    return next((f for f in found if in_korea(f["lat"], f["lng"])), found[0])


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
    # 언급 많은 곳부터 좌표를 찾는다. 한 번에 최대 8분, 남은 곳은 다음 빌드에서 이어 찾는다.
    todo = sorted((p for p in places.values() if p["slug"] not in cache and p["mentions"] > 0),
                  key=lambda p: -p["mentions"])
    print(f"장소 {len(places)}곳 중 좌표를 새로 찾을 곳 {len(todo)}곳", flush=True)
    deadline = time.monotonic() + float(os.environ.get("COORD_BUDGET_SEC", "480"))
    for i, p in enumerate(todo):
        if time.monotonic() > deadline:
            print(f"  시간 예산 소진: {len(todo) - i}곳은 다음 빌드에서", flush=True)
            break
        c = wikidata_coord(p["name"])
        if c is not None:
            cache[p["slug"]] = c
        time.sleep(0.1)
        if i % 50 == 0:
            print(f"  좌표 {i}/{len(todo)}", flush=True)
    for p in places.values():
        c = cache.get(p["slug"], {})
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
