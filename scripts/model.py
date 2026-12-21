"""데이터 가공 규칙 (외부 호출 없음, 테스트 대상).

- GenRank.com 질문별 답변을 장소 단위로 모은다.
- 예보(Open-Meteo 일별 값)를 '가기 좋음 / 애매 / 피하세요'로 판정한다.
- 이번 주말 날짜, 거리 계산.
"""
from __future__ import annotations

import math
import re
from datetime import date, timedelta

# 테마: GenRank.com 카테고리 키 ↔ 화면 이름
THEMES = [
    ("mountain", "산", "places-travel-mountains"),
    ("beach", "바다", "places-travel-beaches"),
    ("island", "섬", "places-travel-islands"),
    ("park", "국립공원", "places-travel-parks"),
    ("sight", "명소", "places-travel-attractions"),
    ("heritage", "유산", "places-travel-unesco"),
    ("indoor", "실내", "places-cultural"),
]
THEME_NAME = {t: n for t, n, _ in THEMES}
THEME_BY_CAT = {c: t for t, _, c in THEMES}

# 한국 본토·제주·울릉도를 넉넉히 감싸는 범위. 밖이면 해외 장소로 보고 예보를 붙이지 않는다.
KOREA_BOX = (33.0, 38.7, 124.5, 131.0)

ORIGINS = {
    "서울": (37.5665, 126.9780), "인천": (37.4563, 126.7052), "수원": (37.2636, 127.0286),
    "춘천": (37.8813, 127.7298), "대전": (36.3504, 127.3845), "청주": (36.6424, 127.4890),
    "대구": (35.8714, 128.6014), "광주": (35.1595, 126.8526), "전주": (35.8242, 127.1480),
    "부산": (35.1796, 129.0756), "울산": (35.5384, 129.3114), "강릉": (37.7519, 128.8761),
    "제주": (33.4996, 126.5312),
}


# ------------------------------------------------------------------ 날짜
def weekend(today: date) -> tuple[date, date]:
    """이번 주말(토, 일). 토·일 당일이면 그 주말, 월~금이면 다가오는 주말."""
    wd = today.weekday()  # 월=0 … 일=6
    if wd == 6:
        return today - timedelta(days=1), today
    sat = today + timedelta(days=(5 - wd))
    return sat, sat + timedelta(days=1)


def ko_day(d: date) -> str:
    return f"{d.month}/{d.day}({'월화수목금토일'[d.weekday()]})"


# ------------------------------------------------------------------ 날씨
def wmo_label(code: int | None) -> tuple[str, str]:
    """WMO 날씨 코드 → (아이콘 키, 한국어)."""
    if code is None:
        return "na", "예보 없음"
    if code <= 1:
        return "sun", "맑음"
    if code == 2:
        return "partly", "구름 조금"
    if code == 3:
        return "cloud", "흐림"
    if code in (45, 48):
        return "fog", "안개"
    if 51 <= code <= 57:
        return "rain", "이슬비"
    if 61 <= code <= 67 or 80 <= code <= 82:
        return "rain", "비"
    if 71 <= code <= 77 or code in (85, 86):
        return "snow", "눈"
    if code >= 95:
        return "storm", "뇌우"
    return "cloud", "흐림"


def deg(v) -> int:
    """기온 반올림. 화면 스크립트(app.js t)와 같게 .5는 0에서 먼 쪽으로: -21.5 → -22"""
    return int(abs(v) + 0.5) * (1 if v >= 0 else -1)


def judge(day: dict, *, wants_snow: bool = False, indoor: bool = False) -> dict:
    """하루 예보를 판정한다.

    day: {"code", "pop"(강수확률 %), "tmax", "tmin", "wind"(km/h), "snow"(cm)}
    반환: {"score" 0~1, "verdict": good|meh|bad, "reason": 사람이 읽는 이유}
    """
    icon, label = wmo_label(day.get("code"))
    if icon == "na":
        return {"score": 0.5, "verdict": "meh", "reason": "예보 없음", "icon": icon, "label": label}
    pop = day.get("pop") or 0
    wind = day.get("wind") or 0
    tmin = day.get("tmin")
    base = {"sun": 1.0, "partly": 0.95, "cloud": 0.8, "fog": 0.55, "rain": 0.15,
            "snow": 0.45, "storm": 0.0}[icon]
    if wants_snow and icon == "snow":
        base = 0.9  # 눈꽃을 보러 가는 사람에게 눈은 좋은 소식
    elif icon in ("rain", "snow") and pop < 60:
        # 일별 날씨 코드는 그날 가장 궂은 시간 기준이라, 강수확률이 낮으면 '잠깐 흩날림'에 가깝다
        w = min(max((pop - 30) / 30, 0), 1)
        base = 0.75 * (1 - w) + base * w
    if icon in ("rain", "snow") and pop < 30:
        # 강수확률 30% 아래의 비·눈 코드는 화면에서 '비'라고 부르지 않는다 (가기 좋음 옆에 '비'가 붙어 헷갈림)
        label = "흐림, " + label + " 조금"
        icon = "cloud"
    score = base * (1 - min(pop, 100) / 160)
    reasons = []
    if pop >= 60:
        reasons.append(f"강수확률 {pop}%")
    if wind >= 45:
        score *= 0.6
        reasons.append(f"바람 {round(wind)}km/h")
    if tmin is not None and tmin <= -15:  # 산 정상 체감은 더 낮다: 일반 나들이엔 무리
        score *= 0.6
        reasons.append(f"최저 {deg(tmin)}°")
    elif tmin is not None and tmin <= -12:
        score *= 0.8
        reasons.append(f"최저 {deg(tmin)}°")
    tmax = day.get("tmax")
    if tmax is not None and tmax <= -10:  # 한낮에도 영하 10도 아래: 산 정상 좌표에서 흔하다
        score *= 0.6
        reasons.append(f"한낮에도 {deg(tmax)}°")
    if indoor:  # 실내 명소는 날씨 영향이 적다
        score = 0.75 + 0.25 * score
    verdict = "good" if score >= 0.7 else ("meh" if score >= 0.4 else "bad")
    # 문제가 있으면 문제부터 말한다. 없으면 날씨 이름만.
    reason = " · ".join(reasons) if reasons else label
    if reasons and icon in ("rain", "snow", "storm", "fog"):
        reason = label + " · " + reason
    return {"score": round(score, 3), "verdict": verdict, "reason": reason,
            "icon": icon, "label": label}


def snow_view(recent_snow_cm: float, weekend_tmax: float | None) -> bool:
    """최근 사흘 눈이 1cm 이상 왔고 주말 낮 기온이 영하 근처라 눈이 남아 있을 만한가."""
    return recent_snow_cm >= 1.0 and weekend_tmax is not None and weekend_tmax <= 2


# ------------------------------------------------------------------ 거리
def km(a: tuple[float, float], b: tuple[float, float]) -> float:
    lat1, lon1, lat2, lon2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = (math.sin((lat2 - lat1) / 2) ** 2
         + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2)
    return 6371 * 2 * math.asin(math.sqrt(h))


def in_korea(lat: float, lng: float) -> bool:
    a, b, c, d = KOREA_BOX
    return a <= lat <= b and c <= lng <= d


# ------------------------------------------------------------------ GenRank 답변 모으기
SNOW_WORDS = re.compile(r"눈꽃|설경|겨울|눈 ?구경|상고대")


def quote_for(text: str, name: str, limit: int = 110) -> str | None:
    """AI 답 원문에서 장소 이름이 나온 문장 하나를 짧게 뽑는다."""
    if not text or not name:
        return None
    clean = re.sub(r"\[\d+(?:,\s*\d+)*\]", "", text)  # 각주 번호 [1], [2, 3]
    clean = re.sub(r"\[강조 표시 (?:시작|끝)\]\s*", "", clean)  # 구글 AI 개요 답의 강조 표시 흔적
    clean = re.sub(r"[*#`>_]|\[(.*?)\]\(.*?\)", r"\1", clean)
    for sent in re.split(r"(?<=[.!?。])\s+|\n+", clean):
        if sent.count("|") >= 2:  # 표의 한 줄은 문장이 아니다: 장소 이름이 든 칸만
            sent = next((c for c in sent.split("|") if name in c), "")
        if name in sent:
            s = sent.strip(" -•·\t")
            return s if len(s) <= limit else s[: limit - 1].rstrip() + "…"
    return None


INDOOR_WORDS = re.compile(r"박물관|미술관|도서관|아쿠아리움|수족관|갤러리|전시관|기념관|과학관|역사관|문학관"
                          r"|문화회관|아트센터|스타필드|코엑스|롯데월드(?!타워)|잡월드|영화의전당|(?<!용암)동굴|만장굴|Museum|Library")


def fix_indoor(place: dict) -> dict:
    """'실내' 테마는 GenRank 문화 분야(places-cultural)에서 오지만 궁·한옥마을 같은 야외도 섞여 있다.
    이름으로 실내 시설(쇼핑몰, 관람 동굴 포함)만 실내로 두고, 나머지는 명소로 옮긴다."""
    themes = [t for t in place["themes"] if t != "indoor"]
    if INDOOR_WORDS.search(place.get("name", "")):
        themes.append("indoor")
    elif "indoor" in place["themes"] and "sight" not in themes:
        themes.append("sight")
    place["themes"] = themes
    return place


def collect_places(results: list[dict], theme_of_question: dict[str, str],
                   model_names: dict[str, str] | None = None) -> dict[str, dict]:
    """질문별 결과(/questions/results)를 장소별로 모은다.

    반환: slug → {name, slug, id, themes, models: {모델이름: {"mentions","trials"}},
                  questions: [{slug,text,models}], quotes: [{model,text,question}]}
    """
    places: dict[str, dict] = {}
    for res in results:
        q = res.get("question") or {}
        qslug, qtext = q.get("slug"), q.get("text", "")
        theme = theme_of_question.get(qslug)
        if not qslug or not theme:
            continue
        # 모델 이름은 /models 목록을 우선한다 (질문마다 models 배열이 비거나 달라도 같은 AI로 센다)
        # 목록을 받으면 그 AI만 센다 (지난 측정에만 있던 AI는 빼서 "AI N곳 중" 분모와 맞춘다)
        names = {}
        for m in res.get("models", []):
            mid = m.get("model_id") or m.get("id")
            if mid:
                names[mid] = m.get("name") or mid
        names.update(model_names or {})
        if model_names:  # 목록의 id나 이름과 맞는 것만
            allowed = set(model_names.values())
            names = {k: v for k, v in names.items() if v in allowed}
        ents = {e["id"]: e for e in res.get("entities", []) if e.get("id")}
        # 최근 4주 모델별 언급
        for cell in (res.get("cells_4w") or {}).get("cells", []):
            e = ents.get(cell.get("entity_id"))
            if not e:
                continue
            m = names.get(cell.get("model_id"))
            if not m:
                continue
            p = _place(places, e, theme)
            agg = p["models"].setdefault(m, {"mentions": 0, "trials": 0})
            agg["mentions"] += cell.get("mentions") or 0
            agg["trials"] += cell.get("trials") or 0
        # 이번 주 답 원문
        for r in res.get("responses", []):
            if r.get("status", "ok") != "ok":
                continue
            m = names.get(r.get("model_id"))
            if not m:
                continue
            for e in r.get("entities", []):
                if e.get("role", "answer") != "answer" or not e.get("slug"):
                    continue
                p = _place(places, e, theme)
                qrec = next((x for x in p["questions"] if x["slug"] == qslug), None)
                if not qrec:
                    qrec = {"slug": qslug, "text": qtext, "models": [], "snow": bool(SNOW_WORDS.search(qtext))}
                    p["questions"].append(qrec)
                if m not in qrec["models"]:
                    qrec["models"].append(m)
                if len(p["quotes"]) < 3 and not any(x["model"] == m for x in p["quotes"]):
                    qt = quote_for(r.get("response_text", ""), e.get("name", ""))
                    if qt:
                        p["quotes"].append({"model": m, "text": qt, "question": qtext,
                                            "question_slug": qslug,
                                            "week": r.get("week_start") or res.get("week_start")})
    for p in places.values():
        fix_indoor(p)
        p["ai_count"] = sum(1 for v in p["models"].values() if v["mentions"] > 0)
        p["mentions"] = sum(v["mentions"] for v in p["models"].values())
        p["snow_question"] = any(q["snow"] for q in p["questions"])
    return places


def _place(places, e, theme):
    key = e.get("slug") or e["id"]
    p = places.get(key)
    if not p:
        p = places[key] = {"slug": key, "id": e.get("id"), "name": e.get("name", key),
                           "themes": [], "models": {}, "questions": [], "quotes": []}
    if theme not in p["themes"]:
        p["themes"].append(theme)
    return p
