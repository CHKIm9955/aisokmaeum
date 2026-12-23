"""2단계: GenRank.com 답변을 장소별로 모으고, 위치(위키데이터)와 예보(Open-Meteo)를 붙여
data/places.json 하나로 만든다.

- 위치: Wikidata 검색(한국어) → 좌표(P625). 한 번 찾은 좌표는 data/coords.json 에 캐시.
- 예보: Open-Meteo 일별 예보, 지난 3일 + 앞으로 8일. 키가 필요 없다.
"""
import json
import os
import re
from concurrent.futures import ThreadPoolExecutor
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from model import THEME_BY_CAT, THEMES, collect_places, in_korea, km  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
GR = ROOT / "data" / "genrank"
COORDS = ROOT / "data" / "coords.json"
KST = timezone(timedelta(hours=9))
# Wikimedia 정책: 연락 가능한 주소가 담긴 User-Agent가 없으면 막힐 수 있다
UA = {"User-Agent": "ai-weekend-weather/1.1 (https://github.com/CHKIm9955/aisokmaeum) python-urllib"}
REGION_PREFIX = re.compile(r"^(서울|부산|인천|대구|대전|광주|울산|세종|제주|제주도|강원|강원도|경기|경기도|"
                           r"경주|전주|여수|통영|강릉|속초|안동|목포|순천|남해|거제|포항|춘천|공주|부여|단양|양양|태안|"
                           r"서귀포|충북|충남|전북|전남|경북|경남)\s+")


def name_variants(name):
    """검색어 후보: 원래 이름 → 괄호 뺀 이름 → 띄어쓰기 없앤 이름 → 앞의 지역명 뺀 이름."""
    base = re.sub(r"\s*\(.*?\)", "", name).strip()
    out = [name, base, base.replace(" ", ""), REGION_PREFIX.sub("", base)]
    seen = []
    for v in out:
        if v and v not in seen:
            seen.append(v)
    return seen


def http_json(url, tries=3):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=15) as r:
                return json.load(r)
        except Exception:  # noqa: BLE001 - 외부 서비스 실패는 재시도 후 빈 값
            if i == tries - 1:
                return None
            time.sleep(3 * (i + 1))


def _wikidata_one(name):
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
        found.append({"lat": round(lat, 5), "lng": round(lng, 5), "wikidata": hit["id"],
                      "desc": hit.get("description", ""),
                      "coarse": float(lat).is_integer() and float(lng).is_integer()})
    if not found:
        return {"lat": None, "lng": None}
    # 검색 순서(관련도)를 믿되, 한국 안 항목을 먼저 본다
    first = next((f for f in found if in_korea(f["lat"], f["lng"])), found[0])
    if first.pop("coarse"):
        # 정수 도 단위 좌표면 30km 안에 더 정밀한 같은 곳이 있는지 본다. 없으면 대략 좌표라도 쓴다.
        near = [f for f in found if f is not first and not f["coarse"]
                and km((f["lat"], f["lng"]), (first["lat"], first["lng"])) <= 30]
        if near:
            near[0].pop("coarse")
            return near[0]
        first["desc"] = (first["desc"] + " (대략 좌표)").strip()
    return first


def _openmeteo_geocode(name):
    """Open-Meteo 지명 검색(GeoNames). 한국 결과만 쓴다."""
    q = urllib.parse.urlencode({"name": name, "count": 5, "language": "ko", "format": "json"})
    res = http_json(f"https://geocoding-api.open-meteo.com/v1/search?{q}")
    if res is None:
        return None
    for r in res.get("results") or []:
        if r.get("country_code") == "KR" and in_korea(r["latitude"], r["longitude"]):
            return {"lat": round(r["latitude"], 5), "lng": round(r["longitude"], 5), "wikidata": None,
                    "desc": "Open-Meteo 지명 검색", "source": "geonames"}
    return {"lat": None, "lng": None}


def wikidata_coord(name):
    """이름 후보를 차례로 Wikidata에서 찾고, 한국 좌표가 안 나오면 Open-Meteo 지명 검색으로 한 번 더.
    네트워크 실패만 있었으면 None (캐시하지 않음)."""
    failed, foreign = False, None
    for v in name_variants(name):
        c = _wikidata_one(v)
        if c is None:
            failed = True
            continue
        if c.get("lat") is not None:
            if in_korea(c["lat"], c["lng"]):
                return c
            foreign = foreign or c
    for v in name_variants(name)[1:3] or [name]:
        g = _openmeteo_geocode(v)
        if g and g.get("lat") is not None:
            return g
    if foreign:
        return foreign
    return None if failed else {"lat": None, "lng": None}


PHOTOS = ROOT / "data" / "photos.json"


def _plain(html_text):
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", html_text or "")).strip()


NOT_A_VIEW = re.compile(r"(?<![a-z])(map|locator|logo|station)(?![a-z])|지도|위치|로고|[가-힣]역[ _.]", re.I)


def is_view(name):
    """풍경 사진으로 쓸 수 있는 파일인가. Wikidata 대표 사진 자리에 행정구역 지도나 지하철역 승강장이 들어 있는 곳이 있다."""
    name = urllib.parse.unquote(name)
    return bool(re.search(r"\.jpe?g$", name, re.I)) and not NOT_A_VIEW.search(name)


def commons_info(files):
    """Commons 파일 이름들 → {파일 이름: 480px 썸네일·촬영자·라이선스}. 라이선스를 모르는 사진은 뺀다. 실패면 None."""
    q = urllib.parse.urlencode({"action": "query", "prop": "imageinfo", "iiprop": "url|extmetadata",
                                "iiurlwidth": 480, "format": "json",
                                "iiextmetadatafilter": "Artist|LicenseShortName|LicenseUrl",
                                "titles": "|".join("File:" + f for f in files)})
    res = http_json(f"https://commons.wikimedia.org/w/api.php?{q}")
    if res is None:
        return None
    norm = {n["to"]: n["from"] for n in res.get("query", {}).get("normalized", [])}
    out = {}
    for page in res.get("query", {}).get("pages", {}).values():
        info = (page.get("imageinfo") or [None])[0]
        if not info or not info.get("thumburl"):
            continue
        meta = info.get("extmetadata") or {}
        lic = _plain((meta.get("LicenseShortName") or {}).get("value"))
        if not lic:
            continue
        out[norm.get(page["title"], page["title"])[len("File:"):]] = {
            "src": info["thumburl"].split("?")[0], "w": info.get("thumbwidth"), "h": info.get("thumbheight"),
            "page": info.get("descriptionurl"), "license": lic,
            "license_url": (meta.get("LicenseUrl") or {}).get("value"),
            "artist": _plain((meta.get("Artist") or {}).get("value"))[:80] or "작자 미상"}
    return out


def wiki_photos(places, cache):
    """Wikidata에 사진이 없는 곳: 같은 이름의 한국어 위키백과 문서 대표 사진(Commons에 있는 것만).
    동명이지를 막으려고 문서 좌표가 우리 좌표에서 15km 안이거나 Wikidata 항목이 같을 때만 쓴다.
    cache 열쇠는 "ko:" + slug."""
    todo = [p for p in places if "ko:" + p["slug"] not in cache]
    for i in range(0, len(todo), 15):
        chunk = todo[i:i + 15]
        names = {p["slug"]: name_variants(p["name"])[:3] for p in chunk}
        titles = list(dict.fromkeys(v for vs in names.values() for v in vs))
        q = urllib.parse.urlencode({"action": "query", "prop": "pageimages|coordinates|pageprops", "piprop": "name",
                                    "pilicense": "free", "pilimit": 50, "colimit": 50, "ppprop": "wikibase_item",
                                    "redirects": 1, "format": "json", "titles": "|".join(titles)})
        res = http_json(f"https://ko.wikipedia.org/w/api.php?{q}")
        if res is None:
            continue  # 실패: 다음 빌드에서
        res = res.get("query", {})
        moved = {m["from"]: m["to"] for k in ("normalized", "redirects") for m in res.get(k, [])}
        pages = {pg["title"]: pg for pg in res.get("pages", {}).values()}
        files = {}
        for p in chunk:
            for t in names[p["slug"]]:
                pg = pages.get(moved.get(moved.get(t, t), moved.get(t, t)), {})
                f = pg.get("pageimage", "")
                if not is_view(f):
                    continue
                at = (pg.get("coordinates") or [None])[0]
                same = p.get("wikidata") and pg.get("pageprops", {}).get("wikibase_item") == p["wikidata"]
                if same or (at and km((p["lat"], p["lng"]), (at["lat"], at["lon"])) <= 15):
                    files[p["slug"]] = f.replace("_", " ")
                    break
        info = commons_info(dict.fromkeys(files.values())) if files else {}
        if info is None:
            continue
        for p in chunk:
            cache["ko:" + p["slug"]] = info.get(files.get(p["slug"], ""), {})
        time.sleep(0.5)
    return cache


def photos(qids, cache):
    """Wikidata 대표 사진(P18) → Wikimedia Commons 480px 썸네일과 촬영자·라이선스.
    cache: {qid: 사진 정보 또는 {}}. 새로 찾은 것만 묻는다. 50개씩 두 번 요청."""
    todo = [q for q in qids if q and q not in cache]
    for i in range(0, len(todo), 50):
        chunk = todo[i:i + 50]
        q = urllib.parse.urlencode({"action": "wbgetentities", "ids": "|".join(chunk), "props": "claims",
                                    "format": "json"})
        ents = (http_json(f"https://www.wikidata.org/w/api.php?{q}") or {}).get("entities")
        if ents is None:
            continue  # 실패: 다음 빌드에서
        files = {}
        for qid in chunk:
            try:
                files[qid] = ents[qid]["claims"]["P18"][0]["mainsnak"]["datavalue"]["value"]
            except (KeyError, IndexError, TypeError):
                cache[qid] = {}
        if not files:
            continue
        info = commons_info(files.values())
        if info is None:
            continue
        for qid, f in files.items():
            cache[qid] = info.get(f, {})
        time.sleep(0.5)
    return cache


def _openmeteo(url):
    """Open-Meteo 요청. 한도(429)면 그 이유를 돌려준다: (응답, 오류 문구)."""
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
            return json.load(r), None
    except urllib.error.HTTPError as e:  # 429 Minutely/Hourly/Daily API request limit exceeded
        try:
            reason = json.loads(e.read().decode("utf-8")).get("reason", "")
        except Exception:  # noqa: BLE001
            reason = ""
        return None, f"HTTP {e.code} {reason}".strip()
    except Exception as e:  # noqa: BLE001
        return None, type(e).__name__


FC_CACHE = ROOT / "data" / "forecasts.json"
FC_MAX_AGE = 3 * 3600  # 같은 날 여러 번 배포해도 3시간 안에 받은 예보는 다시 쓴다 (Open-Meteo 하루 한도 아끼기)
FC_STALE_MAX = 30 * 3600  # 새로 받지 못한 곳은 30시간 안에 받은 지난번 예보로 채운다 (12/23 아침: 466곳 중 250곳이 응답 없이 빠져 첫 화면 예시까지 바뀌었다)
FC_OLDEST = None  # 지난번 예보로 채운 곳이 있을 때, 그 가운데 가장 오래된 예보를 받은 시각: 화면의 '예보 … 기준'에 이 시각을 적는다


def forecasts(points):
    """3시간 안에 받은 예보가 있으면 쓰고, 나머지만 Open-Meteo에 묻는다. 끝내 못 받은 곳은 30시간 안의 지난번 예보로 채운다."""
    now = time.time()
    try:
        cache = json.loads(FC_CACHE.read_text("utf-8")) if FC_CACHE.exists() else {}
    except ValueError:
        cache = {}
    key = lambda p: f"{p[0]:.4f},{p[1]:.4f}"  # noqa: E731
    fresh = {k: v for k, v in cache.items() if now - v.get("t", 0) < FC_MAX_AGE}
    todo = [p for p in points if key(p) not in fresh]
    print(f"예보: {len(points)}곳 중 {len(points) - len(todo)}곳은 3시간 안에 받은 것 사용, {len(todo)}곳 새로 요청", flush=True)
    global FC_OLDEST
    stale = []
    for p, fc in zip(todo, _forecasts(todo)):
        if fc:
            fresh[key(p)] = {"t": now, "fc": fc}
        elif now - (cache.get(key(p)) or {}).get("t", 0) < FC_STALE_MAX:
            fresh[key(p)] = cache[key(p)]  # 받은 시각은 그대로 둔다: 다음 실행에서 다시 묻는다
            stale.append(cache[key(p)]["t"])
    if stale:
        FC_OLDEST = min(stale)
        print(f"::warning title=지난번 예보 사용::{len(stale)}곳은 새로 받지 못해 지난번 예보를 실음 "
              f"(가장 오래된 것 {datetime.fromtimestamp(FC_OLDEST, KST):%m/%d %H:%M} 기준)", flush=True)
    FC_CACHE.parent.mkdir(parents=True, exist_ok=True)
    FC_CACHE.write_text(json.dumps(fresh, ensure_ascii=False), "utf-8")
    return [(fresh.get(key(p)) or {}).get("fc") for p in points]


def _forecasts(points):
    """points: [(lat,lng)] → 같은 순서의 일별 예보 목록. 50곳씩 한 번에 묻는다.
    한 묶음이 실패하면 1분 쉬고(분당 한도) 두 번까지 다시 묻는다. 끝내 실패한 묶음은 Actions 경고로 남긴다."""
    out, failed = [], []
    for i in range(0, len(points), 50):
        chunk = points[i:i + 50]
        q = urllib.parse.urlencode({
            "latitude": ",".join(str(p[0]) for p in chunk),
            "longitude": ",".join(str(p[1]) for p in chunk),
            "daily": "weather_code,precipitation_probability_max,temperature_2m_max,"
                     "temperature_2m_min,wind_speed_10m_max,snowfall_sum",
            "timezone": "Asia/Seoul", "past_days": 3, "forecast_days": 8})
        res, err = None, None
        for attempt in range(3):
            res, err = _openmeteo(f"https://api.open-meteo.com/v1/forecast?{q}")
            if res is not None:
                break
            time.sleep(65 if "429" in (err or "") else 5)
        if res is None:
            failed.append(err)
            out += [None] * len(chunk)
            continue
        out += res if isinstance(res, list) else [res]
        time.sleep(2)
    if failed:
        print(f"::warning title=예보 일부 실패::{len(points)}곳 중 {len(failed) * 50}곳 안팎 예보를 받지 못함 ({failed[0]})", flush=True)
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
    prev = ROOT / "data" / "prev_places.json"
    if not (GR / "results.json").exists() and prev.exists():
        return main_from_previous(json.loads(prev.read_text("utf-8")))
    load = lambda n: json.loads((GR / n).read_text("utf-8"))  # noqa: E731
    questions, results, runs = load("questions.json"), load("results.json"), load("runs.json")
    models = load("models.json")
    rankings = load("rankings.json")
    theme_of_q = {q["slug"]: t for t, qs in questions.items() for q in qs}
    model_names = {(m.get("id") or m.get("model_id")): m.get("name") for m in models.get("models", [])
                   if (m.get("id") or m.get("model_id")) and m.get("name")}
    places = collect_places(results, theme_of_q, model_names or None)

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
    deadline = time.monotonic() + float(os.environ.get("COORD_BUDGET_SEC", "900"))
    with ThreadPoolExecutor(max_workers=3) as pool:
        for i in range(0, len(todo), 40):
            if time.monotonic() > deadline:
                print(f"  시간 예산 소진: {len(todo) - i}곳은 다음 빌드에서", flush=True)
                break
            chunk = todo[i:i + 40]
            for p, c in zip(chunk, pool.map(lambda x: wikidata_coord(x["name"]), chunk)):
                if c is not None:
                    cache[p["slug"]] = c
            print(f"  좌표 {min(i + 40, len(todo))}/{len(todo)}", flush=True)
    done = [r for r in runs.get("runs", []) if r.get("status") == "completed"]
    meta = {"week": max((r["week_start"] for r in done), default=None),
            "models": [m.get("name") for m in models.get("models", [])],
            "themes": [{"key": t, "name": n, "category": c,
                        "questions": [{"slug": q["slug"], "text": q.get("text", "")}
                                      for q in questions.get(t, [])]} for t, n, c in THEMES],
            "category_of": {t: c for c, t in THEME_BY_CAT.items()}}
    finish(places, cache, meta)


def main_from_previous(prev):
    """GenRank 응답이 없을 때: 지난 배포의 장소 목록(AI 추천 부분)은 그대로 두고 좌표·예보·사진만 새로 붙인다."""
    print("GenRank 원자료가 없어 지난 배포의 장소 목록으로 만듭니다.", flush=True)
    places = {}
    for p in prev["places"]:
        for k in ("days", "photo"):
            p.pop(k, None)
        places[p["slug"]] = p
    cache = json.loads(COORDS.read_text("utf-8")) if COORDS.exists() else {}
    for p in places.values():  # 캐시에 없으면 지난 배포의 좌표를 쓴다
        if p["slug"] not in cache and p.get("lat") is not None:
            cache[p["slug"]] = {"lat": p["lat"], "lng": p["lng"], "wikidata": p.get("wikidata")}
    meta = {k: v for k, v in prev["meta"].items() if k != "built_at"}
    finish(places, cache, meta)


def apply_fixes(places, cache, fixes):
    """scripts/coords_fix.json: 틀린 좌표 고치기, 영어로 온 이름 바꾸기, 예보를 붙일 수 없는 이름 빼기."""
    renames, excluded = fixes.get("_이름", {}), fixes.get("_제외", {})
    for p in places.values():
        name = p.setdefault("name_src", p["name"])  # GenRank.com 이 준 이름 (고침 목록은 이 이름으로 찾는다)
        p.pop("coord_fix", None)
        p.pop("excluded", None)
        if name in fixes and not name.startswith("_"):
            lat, lng, why, *other = fixes[name]
            c = {**cache.get(p["slug"], {}), "lat": lat, "lng": lng, "desc": why}
            if other:  # Wikidata 항목이 동명의 다른 곳: 그 항목의 사진과 링크도 쓰지 않는다
                c["wikidata"] = None
            cache[p["slug"]] = c
            p["coord_fix"] = why
        p["name"] = renames.get(name, name)
        c = cache.get(p["slug"], {})
        p["lat"], p["lng"] = c.get("lat"), c.get("lng")
        p["wikidata"] = c.get("wikidata")
        p["korea"] = bool(p["lat"] is not None and in_korea(p["lat"], p["lng"]))
        if name in excluded:
            p["korea"], p["excluded"] = False, excluded[name]


def finish(places, cache, meta):
    fixes = json.loads((ROOT / "scripts" / "coords_fix.json").read_text("utf-8"))
    apply_fixes(places, cache, fixes)
    COORDS.parent.mkdir(parents=True, exist_ok=True)
    COORDS.write_text(json.dumps(cache, ensure_ascii=False, indent=0), "utf-8")

    targets = [p for p in places.values() if p["korea"]]
    pcache = json.loads(PHOTOS.read_text("utf-8")) if PHOTOS.exists() else {}
    photos([p.get("wikidata") for p in targets], pcache)
    for p in targets:
        ph = pcache.get(p.get("wikidata") or "")
        if ph and is_view(ph["src"]):
            p["photo"] = ph
    # 목록에 실릴 만한 곳(AI 2곳 이상 추천)인데 사진이 없으면 위키백과 대표 사진까지 찾아본다
    wrong = fixes.get("_사진제외", {})
    bare = [p for p in targets if not p.get("photo") and p["ai_count"] >= 2 and p["name"] not in wrong]
    wiki_photos(bare, pcache)
    for p in bare:
        ph = pcache.get("ko:" + p["slug"])
        if ph:
            p["photo"] = ph
            print(f"  위키백과 사진: {p['name']} ← {ph['page']}", flush=True)
    PHOTOS.write_text(json.dumps(pcache, ensure_ascii=False), "utf-8")
    print(f"사진 {sum(1 for p in targets if p.get('photo'))}곳", flush=True)
    fcs = forecasts([(p["lat"], p["lng"]) for p in targets])
    for p, fc in zip(targets, fcs):
        p["days"] = to_days(fc)
        if fc and fc.get("elevation") is not None:
            p["elev"] = fc["elevation"]  # 예보 지점의 높이(m): 관측소와의 높이 차이로 10년 기록의 기온을 고친다

    meta = {"built_at": datetime.now(KST).isoformat(timespec="minutes"), **{k: v for k, v in meta.items() if k != "fc_at"}}
    if FC_OLDEST:  # 지난번 예보로 채운 곳이 있으면 화면의 '예보 기준'은 그 예보를 받은 시각
        meta["fc_at"] = datetime.fromtimestamp(FC_OLDEST, KST).isoformat(timespec="minutes")
    # 최근 4주 동안 한 번도 추천되지 않은 곳(답 본문의 곁가지 언급)은 뺀다
    out = {"meta": meta, "places": sorted((p for p in places.values() if p["ai_count"] > 0),
                                          key=lambda p: -p["mentions"])}
    (ROOT / "data" / "places.json").write_text(json.dumps(out, ensure_ascii=False), "utf-8")
    print(f"장소 {len(places)}곳, 국내 좌표 {len(targets)}곳, 예보 {sum(1 for p in targets if p.get('days'))}곳")


if __name__ == "__main__":
    main()
