"""3단계: data/places.json → 정적 사이트 site/ (쪽마다 다른 주소·제목·설명·공유 그림은 바로 아래 PAGES 와 page())

첫 화면(index_page)의 첫 HTML 에 하는 일 한 줄과 붙여 넣기 칸, 근거, 서울 출발 열두 달 여행 달력, 이번 주 제철 소식이 들어 있어 스크립트 없이도 읽히고,
검색엔진이 그대로 색인한다. 이번 주말 예보로 다시 보는 판은 weekend.html (weekend_page) 로 따로 낸다.
"""
from __future__ import annotations

import functools
import html
import json
import os
import re
import shutil
import sys
import urllib.parse
import zlib
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import blind  # noqa: E402
import climate  # noqa: E402
import feed  # noqa: E402
import og  # noqa: E402
import redpen  # noqa: E402
from notices import NOTICES  # noqa: E402
import yearplan  # noqa: E402
from model import ORIGINS, THEME_NAME, deg, fix_indoor, judge, km, ko_day, snow_view, weekend  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site"
# 근거 쪽에 적는 핵심 흐름 단계 수: 검사 스크립트에서 세어 숫자가 어긋나지 않게 한다
FLOW_STEPS = (ROOT / "demo" / "flow_check.js").read_text(encoding="utf-8").count("await step(")
SITE_URL = os.environ.get("SITE_URL", "https://chkim9955.github.io/aisokmaeum").rstrip("/")
REPO = "https://github.com/" + os.environ.get("GITHUB_REPOSITORY", "CHKIm9955/aisokmaeum")
GR = "https://www.genrank.com/ko-kr"
GR_TRAVEL = GR + "/c/places-travel-attractions"   # 여러 분야를 함께 센 수의 출처: 첫 쪽이 아니라 여행지 분야의 순위 쪽으로
NAME = "AI 추천 여행지, 그 주말의 10년을 소리로 듣습니다"
e = html.escape
RANGES = {"near": ("가까운 곳 60km", 60), "day": ("당일치기 150km", 150), "any": ("거리 상관없이", 99999)}

# 쪽 종류마다 다른 주소 · 제목(<title>, og:title) · 공유 그림(og:image, 그 쪽 내용으로 그린 1200×630 PNG).
# page_of() 가 이 표로 주소·제목·그림을 정해 page() 에 넘기고, 설명(meta description)은 쪽을 만드는 함수가 그 쪽 내용으로 쓴다.
# 빠지거나 두 쪽이 같은 제목·설명·그림을 쓰면 check_site.py 가 배포를 멈춘다.
PAGES = {
    # 종류       주소              제목                                               공유 그림
    "home":     ("",              "{site} | AI가 권하면 내 선택이 바뀔까", "og/index.png"),
    "place":    ("p/{id}.html",   "{name} {what} | {site}",                           "og/p/{id}.png"),
    "month":    ("m/{id}.html",   "{id}월에 가기 좋은 AI 추천 여행지 {n}곳 | {site}",    "og/m/{id}.png"),
    "question": ("q/{id}.html",   "“{name}” AI 답 속 여행지의 제철 주말 | {site}",       "og/q/{id}.png"),
    "theme":    ("t/{id}.html",   "AI 추천 {name} {n}곳, {what} | {site}",             "og/t/{id}.png"),
    "weekend":  ("weekend.html",  "떠나기 전 확인: {day} 예보로 다시 본 AI 추천지 | {site}", "og/weekend.png"),
    "about":    ("about.html",    "만든 방법 | {site}",                                "og/about.png"),
    "said":     ("said.html",     "AI가 여행지를 소개한 문장 {n}개, 몇 월을 말한 문장 {m}개 | {site}", "og/said.png"),
}


# 검색엔진에 주는 구조화 데이터(JSON-LD)의 schema.org 형. 장소 쪽은 place_page() 가 TouristAttraction 으로 따로 쓴다
LD_TYPE = {"home": "WebSite", "month": "CollectionPage", "question": "CollectionPage", "theme": "CollectionPage",
           "weekend": "CollectionPage", "about": "AboutPage", "said": "Dataset"}


def ld_json(obj):
    return '<script type="application/ld+json">' + json.dumps(obj, ensure_ascii=False).replace("</", "<\\/") + "</script>"


def page_of(kind, desc, body, id="", data_json="", ld_tag="", **names):
    """PAGES 표대로 그 쪽만의 주소·제목·공유 그림을 만들어 page() 로 넘긴다. id 는 주소에 들어갈 이름(장소와 질문은 URL 인코딩한 값)."""
    path, title, og_path = (t.format(site=NAME, id=id, **names) for t in PAGES[kind])
    if not ld_tag and kind in LD_TYPE:
        ld = {"@context": "https://schema.org", "@type": LD_TYPE[kind], "name": title.rsplit(" | ", 1)[0] if kind != "home" else NAME,
              "url": f"{SITE_URL}/{path}", "description": desc, "inLanguage": "ko"}
        if kind != "home":
            ld["isPartOf"] = {"@type": "WebSite", "name": NAME, "url": f"{SITE_URL}/"}
        ld_tag = ld_json(ld)
    return page(title, desc, body, path, og_path, data_json=data_json, depth="../" if "/" in path else "", ld_tag=ld_tag)


def page(title, desc, body, path, og_path, data_json="", depth="", ld_tag=""):
    # <head> 는 짧게 둔다: 화면 맨 위 줄의 "출처: GenRank.com" 과 첫 화면의 머리글(h1)이 첫 HTML 5,000자 안에 오게 (check_site.py 가 잰다).
    # 그래서 구조화 데이터(JSON-LD, ld_tag)는 본문 끝에 넣는다 (검색 엔진은 <body> 의 JSON-LD 도 읽는다)
    ver = asset_ver()
    canon = f"{SITE_URL}/{path}"
    # 공유 설명(og:description)은 첫 화면에서만 설명의 첫 문장으로 줄인다: 첫 HTML 5,000자 안에 예시 줄의 GenRank.com 링크까지 들어오게
    og_desc = desc.split(". ")[0].rstrip(".") + "." if path == "" and ". " in desc else desc
    og_title = title.split(" | ")[0] if path == "" else title
    # 지도 CSS 는 지도가 있는 쪽(이번 주말 판, 장소 쪽)에만 넣는다
    leaflet = f'<link rel="stylesheet" href="{depth}static/vendor/leaflet/leaflet.css">\n' if re.search(r'minimap|id="map|mapwrap', body) else ""
    # 캡처에 빨간 펜: 캡처 올리기 칸이 있는 쪽(첫 화면)에만 싣는다
    capture = f'<script src="{depth}static/capture.js?v={ver}" defer></script>' if 'id="cap-file"' in body else ""
    # 10년 기록표를 소리로: 듣기 단추가 있는 쪽에만 싣는다 (첫 화면은 붙여 넣기 결과의 줄마다도 단추가 붙는다)
    hear = f'<script src="{depth}static/sound.js?v={ver}" defer></script><script src="{depth}static/hear.js?v={ver}" defer></script>' if 'data-hear' in body or 'id="cap-file"' in body else ""
    if 'id="blind"' in body:
        hear += f'<script src="{depth}static/blind.js?v={ver}" defer></script>'
    mock = META.get("mock")
    banner = '<p class="mockbar">예시 데이터로 만든 화면입니다. 실제 수치가 아닙니다.</p>' if mock else ""
    return f"""<!doctype html>
<html lang="ko"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{e(canon)}">
<meta property="og:type" content="website">
<meta property="og:title" content="{e(og_title)}"><meta property="og:description" content="{e(og_desc)}">
<meta property="og:url" content="{e(canon)}"><meta property="og:image" content="{SITE_URL}/{og_path}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#f4f1e8">
<link rel="icon" href="{depth}static/favicon.svg">
<style>{critical_css()}</style>
{leaflet}<link rel="stylesheet" href="{depth}static/style.css?v={ver}">
</head><body>
<a class="skip" href="#top">본문으로 건너뛰기</a>
<header class="mast"><a class="brand" href="{depth}index.html">AI 추천 여행지, <span><em>그 주말의 10년</em>을 소리로 듣습니다</span></a>
<nav><a href="{depth}index.html#cal">여행 달력</a><a href="{depth}weekend.html">떠나기 전</a><a href="{depth}t/mountain.html">산</a><a href="{depth}t/beach.html">바다</a><a href="{depth}t/island.html">섬</a><a href="{depth}about.html">만든 방법</a></nav></header>
{folio()}
{banner}<main id="top">{body}</main>
<footer><p>AI 추천: <a href="{GR}" rel="noopener">GenRank.com</a>이 AI 서비스 {len(META.get("models", [])) or 6}곳({e(", ".join(META.get("models", [])))})에 매주 같은 질문을 해 모은 답 · {e(str(META.get("week") or ""))} 주 측정</p>
<p>이번 주말: <a href="https://open-meteo.com" rel="noopener">Open-Meteo</a> 예보 · {e(BUILT)} 기준 · 제철 주말: <a href="https://registry.opendata.aws/noaa-gsod/" rel="noopener">NOAA</a> 관측소 기록 2015~2024년 · 위치: <a href="https://www.wikidata.org" rel="noopener">Wikidata</a> · 사진: <a href="https://commons.wikimedia.org" rel="noopener">Wikimedia Commons</a>(장소 페이지에 촬영자·라이선스) · 지도: © <a href="https://www.openstreetmap.org/copyright" rel="noopener">OpenStreetMap</a> 기여자</p>
{stale_note()}<p>출처: GenRank.com · <a href="{depth}about.html">방법과 AI 사용 내역</a></p>
<p>코드는 <a href="{REPO}" rel="noopener">GitHub</a>에 있습니다. 주말 계획에 도움이 됐다면 스타를, 출발 도시나 규칙을 바꿔 쓰고 싶다면 포크를 눌러 주세요.</p></footer>
{ICONS}
{ld_tag}
{data_json}
<script>window.ASSET_BASE = "{depth}static/";</script>
<script src="{depth}static/notices.js?v={ver}" defer></script>
<script src="{depth}static/app.js?v={ver}" defer></script>
<script src="{depth}static/calendar.js?v={ver}" defer></script>
<script src="{depth}static/since.js?v={ver}" defer></script>
{capture}{hear}
</body></html>"""


def next_edition():
    """다음 주말판이 나오는 날: 이번 판 주말이 끝난 월요일 (매일 06:00 KST 배포가 그날 아침 판을 바꾼다)."""
    return THIS_SAT + timedelta(days=2)


def next_week():
    """GenRank.com 의 다음 측정 주(일요일 시작). 측정 주를 모르면 None."""
    try:
        return date.fromisoformat(str(META.get("week"))) + timedelta(days=7)
    except ValueError:
        return None


def folio():
    """모든 화면 맨 위 한 줄: 출처와 측정 주, 다음 판까지 남은 날(D-n). 휴대폰에서도 한 줄에 들어오게 짧게 둔다.
    남은 날은 빌드한 날 기준으로 적고, 화면에서 since.js 가 보는 날 기준으로 다시 센다."""
    nxt = next_edition()
    left = max(0, (nxt - TODAY).days)
    # 출처를 HTML에서 앞에 둔다 (첫 HTML을 앞부분만 읽어도 보이게)
    return (f'<p class="folio"><span><a href="{GR}" rel="noopener">출처: GenRank.com</a> · {week_short()}</span>'
            f'<span class="ed">새 짝 <b id="next-ed" data-date="{nxt.isoformat()}">{nxt.month}/{nxt.day}(월) '
            f'<span id="dday">D-{left}</span></b></span></p>')


def distinct(seen, text):
    """같은 글이 두 번째로 오면 뒤에 (2), (3)을 붙인다. GenRank 에 같은 이름의 장소나 같은 글의 질문이 둘 있어도
    두 쪽이 같은 제목·설명을 쓰지 않게 한다 (check_site.py 가 배포 전에 검사)."""
    seen[text] = seen.get(text, 0) + 1
    return text if seen[text] == 1 else f"{text} ({seen[text]})"


# ------------------------------------------------------------------ 페이지


def gr_entity(slug):
    return f"{GR}/e/{urllib.parse.quote(slug)}"


def gr_entity_short(slug):
    """첫 화면 예시 줄에 쓰는 장소 쪽 주소. 한글은 그대로 적는다(한 글자가 %XX 아홉 글자가 되지 않게; 브라우저가 알아서 바꿔 보낸다).
    빈칸 같은 그 밖의 글자만 gr_entity 처럼 %XX 로 바꾼다."""
    return f"{GR}/e/" + re.sub(r"[^0-9A-Za-z가-힣_-]", lambda m: urllib.parse.quote(m.group(0)), slug)


# 첫 화면 예시 줄의 GenRank.com 링크가 끝나야 하는 자리(첫 HTML의 글자 수). 심사 기록은 첫 5,000자만 본다
EX_LINK_BUDGET = 4940


def ex_links_end(doc):
    """첫 화면 예시 줄(#ex-demo)에 든 GenRank.com 장소·질문 링크 가운데 마지막 것이 끝나는 자리. 예시 줄이 없으면 0."""
    m = re.search(r'<p class="exdemo" id="ex-demo">.*?</p>', doc, re.S)
    if not m:
        return 0
    ends = [m.start() + x.end() for x in re.finditer(r'href="https://www\.genrank\.com/ko-kr/(?:q|e)/[^"]+"', m.group(0))]
    return max(ends, default=0)


def gr_question(slug):
    return f"{GR}/q/{urllib.parse.quote(slug)}"


def gr_category(cat):
    return f"{GR}/c/{cat}"


def og_of(path):
    """쪽 주소 → 그 쪽의 공유 그림 주소 (PAGES 표의 규칙 그대로: p/제주.html → og/p/제주.png, 첫 화면은 og/index.png). sitemap.xml 에 함께 싣는다."""
    return "og/" + (path[:-5] if path else "index") + ".png"


def fname(slug):
    """파일 이름으로 안전한 형태 (한글은 그대로, 경로 문자만 바꿈)."""
    return "".join("-" if ch in '/\\?%*:|"<> ' else ch for ch in slug)


def purl(slug):
    return "p/" + urllib.parse.quote(fname(slug)) + ".html"


def qurl(slug):
    return "q/" + urllib.parse.quote(fname(slug)) + ".html"


# ------------------------------------------------------------------ 데이터 준비
# GenRank.com 응답이 영어로 주는 국내 서비스 이름만 한국어로 보여 준다
MODEL_KO = {"Naver AI Tab": "네이버 AI탭", "Naver AI Briefing": "네이버 AI 브리핑", "Google AI Overviews": "구글 AI 개요"}


def ko_model(m):
    return MODEL_KO.get(m, m)


def beyond_name(text, name):
    """인용문에 장소 이름 말고 몇 글자가 더 있나 (기호·띄어쓰기 빼고)."""
    return len(re.sub(r"[\W_]", "", text)) - len(re.sub(r"[\W_]", "", name))


NAMES: list = []   # 이번 주 답에 나온 모든 곳의 이름 (기호·띄어쓰기를 빼고 소문자로, 긴 것부터). prepare() 가 채운다


def beyond_names(text):
    """인용문에서 아는 장소 이름을 모두 지우고 남는 글자 수 (기호·띄어쓰기 빼고).
    "경복궁, N서울타워, 국립중앙박물관"처럼 이름만 늘어놓은 답은 0 이 된다."""
    s = re.sub(r"[\W_]", "", text).lower()
    for n in NAMES:
        if n in s:
            s = s.replace(n, "")
    return len(s)


def names_only(text, name):
    """소개하는 말 없이 이름만 적은 답인가: 그 장소 이름 말고 8자 이하이거나, 아는 장소 이름을 모두 지우면 3자 이하."""
    return beyond_name(text, name) <= 8 or beyond_names(text) <= 3


def lead_quote(p):
    """목록 줄에 보여 줄 AI 답 한 문장. 답이 "거제도"처럼 이름뿐이면 보여 주지 않는다."""
    q = p["quotes"][0] if p.get("quotes") else None
    return q if q and beyond_name(q["text"], p["name"]) > 3 else None


# AI 답 인용에 섞여 오는 그림 글자("💡 Tip: …"). 화면 규칙(이모지 0, check_site.py)에 맞춰 인용에서 지운다
QUOTE_EMOJI = re.compile("[\U0001F000-\U0001FAFF\u2600-\u27BF\u2B00-\u2BFF\uFE0F\u200D\u20E3]+\\s*")


def clean_quote(text):
    """인용 속 흔적을 지운다: 강조 표시 자국과 그림 글자."""
    text = re.sub(r"\s*\[강조 표시 (?:시작|끝)\]\s*", " ", text or "")
    return re.sub(r"\s{2,}", " ", QUOTE_EMOJI.sub("", text)).strip()


def cond_of(days, d):
    """눈꽃 볼 날의 세 조건을 그날 예보로: 앞선 사흘에 내린 눈(cm), 낮 최고기온(2° 이하), 그날 비나 눈이 없는지(날씨 코드 51 아래).
    지난 10년 기록의 판정(climate.snow_days: 눈 온 뒤 사흘 안의 맑고 추운 날)과 같은 세 가지다. 예보가 모자라면 None."""
    day = days.get(d.isoformat())
    prev = [days.get((d - timedelta(days=i)).isoformat()) for i in (1, 2, 3)]
    if not day or any(x is None for x in prev) or day.get("tmax") is None or day.get("code") is None:
        return None
    fell = round(sum((x.get("snow") or 0) for x in prev), 1)
    dry = day["code"] < 51
    return {"fell": fell, "tmax": round(day["tmax"]), "dry": dry, "ok": bool(fell > 0 and day["tmax"] <= 2 and dry)}


def prepare(raw, today):
    sat, sun = weekend(today)
    meta = {**raw["meta"], "models": [ko_model(m) for m in raw["meta"].get("models", [])]}
    places = []
    strip = lambda t: re.sub(r"[\W_]", "", t or "").lower()
    NAMES[:] = sorted({n for p in raw["places"] for n in (strip(p.get("name")), strip(p.get("slug"))) if len(n) >= 2}, key=lambda n: (-len(n), n))
    for p in raw["places"]:
        fix_indoor(p)
        days = {d["date"]: d for d in p.get("days", [])}
        rec = dict(p)
        # 지난 배포 자료로 빌드할 때도 인용 속 흔적(강조 표시, 그림 글자)을 지운다
        rec["models"] = {ko_model(m): v for m, v in (p.get("models") or {}).items()}
        rec["questions"] = [{**q, "models": [ko_model(m) for m in q["models"]]} for q in p.get("questions", [])]
        rec["quotes"] = [{**q, "model": ko_model(q["model"]), "text": clean_quote(q.get("text"))}
                         for q in p.get("quotes") or []]
        rec["quotes"].sort(key=lambda q: names_only(q["text"], p["name"]))  # 이름만 나열한 답은 뒤로
        rec["w"] = {}
        indoor = "indoor" in p["themes"]
        for key, d in (("sat", sat), ("sun", sun)):
            day = days.get(d.isoformat())
            if day:
                j = judge(day, wants_snow=p.get("snow_question", False), indoor=indoor)
                rec["w"][key] = {**j, "tmax": day.get("tmax"), "tmin": day.get("tmin"),
                                 "pop": day.get("pop"), "snow": day.get("snow")}
        recent = sum((d.get("snow") or 0) for k, d in days.items()
                     if (today - timedelta(days=3)).isoformat() <= k < sat.isoformat())
        tmaxes = [rec["w"][k]["tmax"] for k in rec["w"] if rec["w"][k].get("tmax") is not None]
        # 눈꽃은 산·국립공원·유산(산사 등)만: 도심 명소나 해변에 쌓인 1cm는 보러 갈 만한 눈이 아니다
        nature = bool({"mountain", "park", "heritage"} & set(p["themes"]))
        rec["snowview"] = (not indoor) and nature and snow_view(recent, min(tmaxes) if tmaxes else None)
        rec["recent_snow"] = round(recent, 1)
        rec["cond"] = [cond_of(days, d) for d in (sat, sun)]   # 첫 화면의 '열한 번째 겨울': 눈꽃 볼 날의 세 조건을 예보로
        rec["days_list"] = [days[k] for k in sorted(days) if k >= today.isoformat()][:8]
        # 지난 10년 기록으로 본 1년 (주말 52개, 2027년 연휴 10번과 연차를 붙인 연휴, 그 날들의 10년 기록표)
        rec["o"] = climate.outlook(p, sat, runs=yearplan.run_windows()) if p.get("korea") else None
        places.append(rec)
    # '덕유산'에 사진이 없으면 같은 곳인 '덕유산국립공원'의 사진을 쓴다
    shot = {base_name(p["name"]): p["photo"] for p in places if p.get("photo") and p.get("korea")}
    for p in places:
        if p.get("korea") and not p.get("photo") and base_name(p["name"]) in shot:
            p["photo"] = shot[base_name(p["name"])]
    return meta, places, sat, sun


def photo_credit(ph):
    return f"사진: {ph.get('artist') or '작자 미상'} · {ph.get('license')} · Wikimedia Commons"


def src_at(src, depth):
    """외부 주소는 그대로, 예시 데이터의 상대 경로는 페이지 깊이에 맞춘다."""
    return src if src.startswith("http") else depth + src


def thumb(p, depth=""):
    ph = p.get("photo")
    if not ph:
        return f'<a class="thumb none" href="{depth}{purl(p["slug"])}" tabindex="-1" aria-hidden="true"><span>{e(p["name"][:1])}</span></a>'
    return (f'<a class="thumb" href="{depth}{purl(p["slug"])}" tabindex="-1" aria-hidden="true" title="{e(photo_credit(ph))}">'
            f'<img src="{e(src_at(ph["src"], depth))}" width="96" height="72" loading="lazy" decoding="async" alt=""></a>')


def tw_count(p, sat, snow=False):
    """그 주말(토·일)에 간 열 번 가운데 몇 번이었나: 눈꽃이면 이틀 중 하루라도 눈꽃 볼 날이던 겨울, 아니면 이틀이 모두 좋은 날이던 해.
    첫 화면 듣기 줄의 수(ten_hero)와 같은 셈이다. 셀 수 없으면 None."""
    rows = climate.ahead(p, sat, 1, snow)
    return climate.hits(rows[0][1], snow)[0].count("1") if rows else None


def compact(p):
    """화면 스크립트가 쓰는 최소 필드."""
    q = lead_quote(p)
    o = p.get("o") or {}
    code = lambda pct: "".join(f"{min(99, v):02d}" for v in pct)  # noqa: E731 - 주말 52개의 비율을 두 자리씩
    year = {"yk": o["kind"], "y": code(o["pct"]), "yn": o["now"]} if o else {}
    if o.get("snow"):
        year["ys"] = code(o["snow"]["pct"])
    # 이번 주말에 간 열 번 중 몇 번 (k: 이틀 모두 좋은 날, ks: 눈꽃 볼 날): 붙여 넣은 답의 곳마다 적는다 (calendar.js foundEl)
    if o and THIS_SAT:
        k = tw_count(p, THIS_SAT)
        if k is not None:
            year["k"] = k
        if o.get("snow") and (ks := tw_count(p, THIS_SAT, True)) is not None:
            year["ks"] = ks
    return {**year, "s": p["slug"], "n": p["name"], "t": p["themes"], "a": p["ai_count"],
            "la": p.get("lat"), "lo": p.get("lng"), "u": purl(p["slug"]),
            "w": {k: {"v": v["verdict"], "i": v["icon"], "r": v["reason"], "sc": v["score"],
                      "x": v.get("tmax"), "m": v.get("tmin"), "p": v.get("pop")} for k, v in p["w"].items()},
            "sv": p["snowview"], "rs": p["recent_snow"],
            "ph": p.get("photo") and {"s": p["photo"]["src"], "w": p["photo"].get("w"), "h": p["photo"].get("h"),
                                      "c": photo_credit(p["photo"])},
            "q": q and {"m": q["model"], "x": q["text"], "qq": q["question"], "qs": q["question_slug"]}}


def base_name(n):
    """'설악산 국립공원' → '설악산': 같은 곳이 두 줄로 나오지 않게."""
    return re.sub(r"(국립|도립|군립)공원$", "", re.sub(r"\s+", "", n))


def uniq(rows, n):
    seen, out = set(), []
    for r in rows:
        b = base_name(r[0]["name"])
        if b in seen:
            continue
        seen.add(b)
        out.append(r)
        if len(out) == n:
            break
    return out


def pick(places, origin, day, theme, rng):
    """이번 주말 판의 네 칸: 가기 좋은 곳, 피할 곳, 눈꽃, 실내 (static/app.js 의 pick 과 같은 규칙)."""
    limit = RANGES[rng][1]
    rows = []
    for p in places:
        if not p.get("korea") or day not in p["w"]:
            continue
        dist = km(origin, (p["lat"], p["lng"]))
        if dist > limit:
            continue
        rows.append((p, dist))
    outdoor = [(p, d) for p, d in rows if "indoor" not in p["themes"] and (theme == "all" or theme in p["themes"])]
    good = uniq(sorted((r for r in outdoor if r[0]["w"][day]["verdict"] == "good"),
                       key=lambda r: (-r[0]["ai_count"], -r[0]["w"][day]["score"], r[1])), 8)
    avoid = uniq(sorted((r for r in outdoor if r[0]["w"][day]["verdict"] == "bad" and r[0]["ai_count"] >= 2),
                        key=lambda r: (-r[0]["ai_count"], r[1])), 5)
    snow = uniq(sorted((r for r in outdoor if r[0]["snowview"]), key=lambda r: (-r[0]["ai_count"], r[1])), 5)
    indoor = uniq(sorted((r for r in rows if "indoor" in r[0]["themes"]), key=lambda r: (-r[0]["ai_count"], r[1])), 4)
    return good, avoid, snow, indoor


PLACES: list = []
THIS_SAT = date.today()
TODAY = date.today()
ALT_KM = 80
ALT_WARMER = 4


def really_better(bad, alt):
    """추위 때문에 피하는 곳이면 한낮이 4° 이상 따뜻해야 '대신'이라 부른다.
    (도봉산 -10° 대신 5km 옆 북한산 -8° 같은, 판정 경계만 넘은 제안을 막는다)"""
    if bad.get("icon") in ("rain", "snow", "storm", "fog"):
        return True
    a, b = alt.get("tmax"), bad.get("tmax")
    return a is not None and b is not None and a - b >= ALT_WARMER


NATURE = {"mountain", "beach", "island"}  # 산·바다·섬은 서로 대신하지 못한다


def plan_b(p, day):
    """AI가 추천했지만 그날 피할 곳 → 근처(80km 안) 그날 가기 좋은 곳 하나 (AI 2곳 이상 추천).
    산·바다·섬이면 같은 산·바다·섬이 먼저, 없으면 같은 명소·유산 등으로 묶인 근처 다른 곳.
    반환: (장소, 거리, 종류가 다를 때 붙이는 말). static/app.js 의 planB 와 같은 규칙."""
    if p.get("lat") is None or day not in p["w"]:
        return None
    mine = set(p["themes"]) - {"indoor"}
    need = mine & NATURE or mine
    best = None
    for c in PLACES:
        if c is p or c["ai_count"] < 2 or not c.get("korea") or c.get("lat") is None or "indoor" in c["themes"]:
            continue
        w = c["w"].get(day)
        if not w or w["verdict"] != "good" or not (mine & set(c["themes"])):
            continue
        if base_name(c["name"]) == base_name(p["name"]) or not really_better(p["w"][day], w):
            continue
        d = km((p["lat"], p["lng"]), (c["lat"], c["lng"]))
        if d > ALT_KM:
            continue
        other = not (need & set(c["themes"]))
        key = (other, -c["ai_count"], d)
        if best is None or key < best[0]:
            best = (key, c, d, "근처 " + next(THEME_NAME[t] for t in c["themes"] if t in mine) + " " if other else "")
    return best and best[1:]


# ------------------------------------------------------------------ 조각
ICONS = """<svg width="0" height="0" style="position:absolute" aria-hidden="true">
<symbol id="i-sun" viewBox="0 0 32 32"><circle cx="16" cy="16" r="6.5" fill="currentColor"/><g stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M16 3v4M16 25v4M3 16h4M25 16h4M6.8 6.8l2.8 2.8M22.4 22.4l2.8 2.8M6.8 25.2l2.8-2.8M22.4 9.6l2.8-2.8"/></g></symbol>
<symbol id="i-partly" viewBox="0 0 32 32"><circle cx="12" cy="12" r="5" fill="currentColor" opacity=".55"/><path d="M9 25h15a5 5 0 0 0 0-10 7 7 0 0 0-13.2 2.2A4 4 0 0 0 9 25z" fill="currentColor"/></symbol>
<symbol id="i-cloud" viewBox="0 0 32 32"><path d="M8 24h16a6 6 0 0 0 0-12 8 8 0 0 0-15.2 2.6A4.8 4.8 0 0 0 8 24z" fill="currentColor"/></symbol>
<symbol id="i-rain" viewBox="0 0 32 32"><path d="M8 19h16a5.5 5.5 0 0 0 0-11 7.5 7.5 0 0 0-14.3 2.4A4.4 4.4 0 0 0 8 19z" fill="currentColor"/><g stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M11 23l-1.5 4M17 23l-1.5 4M23 23l-1.5 4"/></g></symbol>
<symbol id="i-snow" viewBox="0 0 32 32"><path d="M8 18h16a5.5 5.5 0 0 0 0-11 7.5 7.5 0 0 0-14.3 2.4A4.4 4.4 0 0 0 8 18z" fill="currentColor"/><g fill="currentColor"><circle cx="10" cy="23" r="1.6"/><circle cx="16" cy="26" r="1.6"/><circle cx="22" cy="23" r="1.6"/><circle cx="13" cy="29" r="1.3"/><circle cx="19" cy="29.5" r="1.3"/></g></symbol>
<symbol id="i-fog" viewBox="0 0 32 32"><g stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 11h22M8 16h18M5 21h22M9 26h14"/></g></symbol>
<symbol id="i-storm" viewBox="0 0 32 32"><path d="M8 18h16a5.5 5.5 0 0 0 0-11 7.5 7.5 0 0 0-14.3 2.4A4.4 4.4 0 0 0 8 18z" fill="currentColor"/><path d="M17 19l-4 6h4l-2 5 6-8h-4l2-3z" fill="currentColor"/></symbol>
<symbol id="i-na" viewBox="0 0 32 32"><circle cx="16" cy="16" r="9" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="3 3"/></symbol>
</svg>"""


def icon(name, cls=""):
    return f'<svg class="wx {cls}" aria-hidden="true"><use href="#i-{name}"/></svg>'


def temp(v):
    return "–" if v is None else f"{deg(v)}°"


def wx_cell(w):
    if not w:
        return f'<span class="wxcell muted">{NOTICES["empty"]["forecast"]}</span>'
    return (f'<span class="wxcell {w["verdict"]}">{icon(w["icon"])}'
            f'<span><b>{e(w["label"])}</b> {temp(w.get("tmax"))}/{temp(w.get("tmin"))}'
            f'<small>강수 {w.get("pop") if w.get("pop") is not None else "–"}%</small></span></span>')


def ai_badge(n, total):
    dots = "".join(f'<i class="{"on" if k < n else ""}"></i>' for k in range(total))
    return f'<span class="aib" title="AI {total}곳 중 {n}곳이 최근 4주 동안 추천"><span class="dots">{dots}</span>AI {n}/{total}</span>'


def level(v):
    """좋은 날 비율(%) → 띠의 진하기 다섯 단계"""
    return 0 if v < 10 else 1 if v < 30 else 2 if v < 50 else 3 if v < 70 else 4


def strip_runs(pct, snow=False):
    """주말 52개의 비율 → [(진하기 단계, 이어진 주 수)]. 눈꽃은 비율이 낮아 그곳 최고를 기준으로 단계를 매긴다."""
    top = max(pct) or 1
    runs = []
    for v in pct:
        lv = level(v * 85 / top) if snow else level(v)
        if runs and runs[-1][0] == lv:
            runs[-1][1] += 1
        else:
            runs.append([lv, 1])
    return runs


def year_strip(pct, pick, snow=False):
    """앞으로 1년(주말 52개)을 한 줄 띠로. 진할수록 지난 10년에 좋은 날이 많았던 때, 테두리 친 칸이 고른 주말.
    static/calendar.js 의 stripEl 과 같은 모양."""
    return (f'<span class="yr{" snow" if snow else ""}" aria-hidden="true">'
            + "".join(f'<i class="l{lv}" style="flex:{n}"></i>' for lv, n in strip_runs(pct, snow))
            + f'<b style="left:{pick * 100 / len(pct):.1f}%"></b></span>')


REC_ORDER = "grwchsxn"   # 범례에 적는 순서: 좋은 날, 비나 눈, 강풍, 추움, 더움, 눈꽃 날, 눈꽃 없음, 기록 없음


def rec_svg(rows, length=2):
    """10년 기록표의 그림: 한 줄이 한 해, 칸 하나가 하루. 같은 판정이 이어지는 날은 한 조각으로 그려 HTML 을 줄인다.
    칸 사이 금(.gl)과 고른 주말의 테두리(.pk)는 그 위에 따로 긋는다."""
    w, h = len(rows[0][1]), len(rows)
    paths = {}
    for y, (_, line) in enumerate(rows):
        x = 0
        while x < w:
            x2 = x
            while x2 < w and line[x2] == line[x]:
                x2 += 1
            paths.setdefault(line[x], []).append(f"M{x} {y}h{x2 - x}v1h-{x2 - x}z")
            x = x2
    grid = "".join(f"M{x} 0v{h}" for x in range(1, w)) + "".join(f"M0 {y}h{w}" for y in range(1, h))
    return (f'<svg class="recg" viewBox="0 0 {w} {h}" preserveAspectRatio="none" aria-hidden="true" focusable="false">'
            + "".join(f'<path class="{c}" d="{"".join(d)}"/>' for c, d in sorted(paths.items()))
            + f'<path class="gl" d="{grid}"/><rect class="pk" x="{climate.AROUND}" y="0" width="{length}" height="{h}"/></svg>')


def hear_text(rows):
    """기록표를 소리로 트는 단추에 싣는 글: 해마다 16글자를 이어 붙인 160글자 (static/hear.js 가 16글자씩 끊어 한 해로 듣는다)."""
    return "".join(r for _, r in rows)


def hear_btn(rows, what, hid="", label="▶ 10년 듣기", cls="hear", pin=None):
    """기록표 아래의 '10년 듣기' 단추. what 은 다 듣고 난 뒤 글머리에 적는 이름("불국사 10/23–24 무렵").
    기록표 그림 없이 문장 옆에 놓는 단추(said.html)는 cls 를 "hear said" 로 준다.
    pin=(장소 slug, 그 토요일, 분야)를 주면 다 들은 자리에 '그 주말을 내 달력에 담기' 단추가 나온다(static/hear.js pinBtn)."""
    ident = f' id="{hid}"' if hid else ""
    keep = f' data-pin="{e(pin[0])}" data-pin-date="{pin[1]}" data-pin-kind="{pin[2]}" data-pin-name="{e(pin[3])}"' if pin else ""
    return (f'<button type="button" class="{cls}"{ident} data-hear="{hear_text(rows)}" data-y0="{rows[0][0]}" '
            f'data-what="{e(what)}"{keep}>{label}</button>')


TEN_WORD = {10: "열", 9: "아홉", 8: "여덟", 7: "일곱"}


def ten_hero(quote, p, first, sat, snow=False, said=""):
    """첫 화면의 듣기 줄: AI 답 한 문장, 결론 한 줄("태백산 눈꽃, 1/2–3에 간 열 번의 겨울 중 4번"), 듣기 단추 하나.
    날짜는 결과가 아니라 사용자가 넣는 값이다(내가 가려는 주말). 결과는 AI가 말한 풍경을 그 주말에 만난 해의 수이고,
    hear.js tenInit 이 주말 고르기, 해마다의 등, 올해 예보(열한 번째), 다 들은 뒤의 보내기와 알림을 붙인다.
    first 는 처음 보이는 주말(이번 주말, 또는 AI가 말한 철 안의 주말). said 는 AI가 말한 철("여름").
    (첫 HTML에 적는 글, 화면 스크립트가 쓰는 자료) 를 돌려준다. 계산할 수 없으면 ("", None)."""
    weeks = climate.ahead(p, first, climate.SOON, snow)
    if not weeks:
        return "", None
    hit, n = climate.hits(weeks[0][1], snow)
    k, times = hit.count("1"), TEN_WORD.get(n, str(n))
    y0, y1 = weeks[0][1][0][0], weeks[0][1][-1][0]
    wk = yearplan.wk(first)
    vline = (f'{e(p["name"])}{" 눈꽃" if snow else ""}, {f"AI가 말한 {said} " if said else ""}{wk}에\u00a0간 '
             f'{times}\u00a0번{"의 겨울" if snow else ""} 중 <em>{k}번</em>')
    cap = (f'{y0}~{y1}년 그 주말 이틀 중 하루라도 눈꽃 볼 날(눈 온 뒤 사흘 안의 맑고 추운 날)이던 겨울' if snow else
           f'{y0}~{y1}년 그 주말 이틀이 모두 {climate.SPAN_WORD.get(p["o"]["kind"], "좋은 날")}이던 해')
    html = (f'<p class="hearline tw{" vsnow" if snow else ""}" id="hero" data-hits="{hit}"><span class="hq">{quote}</span>'
            f'<strong class="vline">{vline}</strong><span class="twc">{cap}</span>'
            f'<button class="btn tplay">▶ {times} 번의 {"겨울" if snow else "그 주말"} 듣기</button></p>')
    data = {"s": p["slug"], "n": p["name"], "snow": int(snow), "said": said, "y0": y0,
            "w": [[yearplan.wk(d), d.isoformat(), hear_text(rows)] for d, rows in weeks]}
    if first == sat:   # 이번 주말이면 올해(열한 번째)를 예보로: 눈꽃은 세 조건, 그 밖에는 예보 판정
        data["fc"] = {"at": BUILT[5:10].lstrip("0").replace("-0", "/").replace("-", "/"),
                      "c": p.get("cond") if snow else None,
                      "v": [(p["w"].get(k_) or {}).get("verdict") for k_ in ("sat", "sun")],
                      "r": [(p["w"].get(k_) or {}).get("reason") for k_ in ("sat", "sun")]}
    return html, data


def best_of(p, q):
    """정한 곳에 언제 갈까: [그 토요일, 주말, 무엇이 잦은 주말인가, 달력에 담을 때의 갈래]. AI가 그곳의 눈 풍경을 말했으면 눈꽃 볼 날로, 아니면 그곳의 좋은 날로 고른다."""
    o = p.get("o")
    if not o:
        return None
    snow = o.get("snow") if re.search("눈꽃|상고대|설경|겨울", q["text"]) else None
    x = snow or o
    return [x["day"], yearplan.wk(date.fromisoformat(x["day"])), "눈꽃 볼 날" if snow else climate.SPAN_WORD.get(o["kind"], "좋은 날"), "snow" if snow else ""]


def sway_rows(ks, total):
    """견주는 두 묶음의 (곳, 1년 52주말의 지난 10년 좋은 날 비율 평균 %): AI가 모두 권한 곳, 2~3곳만 권한 곳. about.html#sway 에 전부 적는다"""
    ok = [(p, sum(p["o"]["pct"]) / len(p["o"]["pct"])) for p in ks if (p.get("o") or {}).get("pct")]
    most, few = ({id(p) for p in g} for g in blind.split([p for p, _ in ok], total))   # 같은 곳의 다른 이름은 한 번만
    return [x for x in ok if id(x[0]) in most], [x for x in ok if id(x[0]) in few]


def sway_list(ks, total):
    """만든 방법 쪽에 적는 두 묶음의 곳 전부: 이름은 그곳의 기록표 쪽으로, 추천 수는 GenRank.com 장소 쪽으로"""
    f = sway_fact(ks, total)
    if not f:
        return ""
    li = lambda rows: ", ".join(f'<a href="{purl(p["slug"])}">{e(p["name"])}</a> {v:.0f}% <a class="src" href="{gr_entity(p["slug"])}">AI {p["ai_count"]}/{total}</a>'  # noqa: E731
                                for p, v in sorted(rows, key=lambda x: -x[1]))
    a, b = sway_rows(ks, total)
    return (f'<h3 id="sway">추천 수가 많으면 날씨도 좋을까: 비교한 {f[0] + f[2]}곳 전부</h3>'
            f'<p><a href="{GR_TRAVEL}">{week_short()}</a>. AI {total}곳이 모두 권한 {f[0]}곳의 평균은 {f[1]}%, {f[4]}곳만 권한 {f[2]}곳의 평균은 {f[3]}%입니다. 이름 옆의 수가 그곳의 비율이고, 이름을 누르면 10년 기록표가 열립니다. “주왕산 국립공원”(AI 3곳)과 “주왕산”(AI 6곳)처럼 같은 곳이 다른 이름으로도 나오면, 많이 권한 쪽 이름으로만 셉니다.</p>'
            f'<details><summary>AI {total}곳이 모두 권한 {f[0]}곳</summary><p>{li(a)}</p></details>'
            f'<details><summary>AI {f[4]}곳만 권한 {f[2]}곳</summary><p>{li(b)}</p></details>')


def sway_fact(ks, total):
    """추천 수가 많은 곳은 날씨도 좋은가: [모두 권한 곳 수, 그 10년 좋은 날 평균 %, 2~3곳만 권한 곳 수, 그 평균 %, "2~3"] (1년 52주말의 평균)"""
    def mean(rows):
        return round(sum(v for _, v in rows) / len(rows)) if rows else None
    a, b = sway_rows(ks, total)
    return [len(a), mean(a), len(b), mean(b), f"{blind.FEW[0]}~{blind.FEW[1]}"] if a and b else None


def blind_hero(ks, sat, said, total):
    """첫 화면의 맨 위: 이름을 가린 두 곳을 두 귀에 맞대어 듣고 고른다(static/blind.js). (첫 HTML, 화면 스크립트가 쓰는 자료).
    짝을 셋도 못 만드는 주에는 ("", None): 그때는 열 번의 그 주말(ten_hero)이 첫 화면의 맨 위에 온다."""
    prs = blind.pairs(ks, sat, total)
    if len(prs) < 3 or len(said) < SAID_MIN:
        return "", None
    n, seen, heard, quiet = blind.said_words(said)

    def side(p):
        q, ph = blind.quote_of(p), p["photo"]
        return {"s": p["slug"], "n": p["name"], "a": p["ai_count"], "u": purl(p["slug"]), "g": gr_entity(p["slug"]), "best": best_of(p, q),
                "snd": [[k, blind.NAMES[k], why] for k, why in blind.sounds(p)], "d": blind.days(p, sat),
                "q": [ko_model(q["model"]), q["text"], gr_question(q["question_slug"])], "ph": [ph["src"], photo_credit(ph)]}
    # 어느 귀에 놓을지는 이름의 글자로 정한다(측정 주가 같으면 늘 같은 자리). 화면에는 고르기 전까지 적지 않는다
    flip = lambda a, b: zlib.crc32((a["slug"] + b["slug"]).encode("utf-8")) & 1  # noqa: E731
    data = {"wk": yearplan.wk(sat), "y0": climate.YEARS[0], "total": total, "week": str(META.get("week") or ""),
            "fact": sway_fact(ks, total), "cat": GR_TRAVEL, "p": [[side(b), side(a)] if flip(a, b) else [side(a), side(b)] for a, b in prs]}
    ear = lambda i, t: (f'<button class="ear" data-side="{i}" disabled><b>{t}</b><span class="eyr"></span><span class="ename">이름 가림</span></button>')  # noqa: E731
    html = (f'<h1>AI {total}곳이 권하면, <span class="nw">내 선택이 바뀔까?</span></h1>\n'
            f'<div id="blind" data-said="{n}" data-seen="{seen}" data-heard="{heard}" data-quiet="{quiet}">'
f'<p class="brule">지난 10년, 이번 주말 날씨를 소리로 만든 두 곳. 이름을 가린 채 듣고 고르세요.</p>'
            f'<div class="ears">{ear(0, "왼쪽 귀")}{ear(1, "오른쪽 귀")}</div>'
            f'<button class="btn bplay">▶ 눈 감고 두 곳 듣기</button><p class="bsay" role="status"></p><div class="bopen"></div>'
            f'<div class="bdemo" data-r="1,4"><b>다섯 짝 뒤의 결과 (예시)</b> AI {total}곳이 다 권한 곳을 추천 수 보기 전 1번, 본 뒤 4번. 그리고 AI와 나의 이중주: 왼쪽 귀에 AI가 고른 곳, 오른쪽 귀에 내가 고른 곳.</div>'
            f'<p class="bfact">AI의 여행지 소개 <a href="said.html#h-sense">{n}문장</a> 중 보이는 것을 말한 문장 {seen}개, 들리는 것은 {heard}개. '
            f'<a class="src" href="{GR_TRAVEL}">GenRank.com {week_short()}</a></p></div>')
    return html, data


def verdict_hero(quote, vline, left, right, years, ref="", kind="", snow=False, hid="hero"):
    """두 주말을 맞대어 듣는 줄(첫 화면 아래 접어 둔 기록 구획의 맨 위, id="duo"): 결론 한 줄을 크게(.vline), 그 아래 두 주말의 날 수, 맞대어 듣기 단추 하나.
    quote 는 AI 답 한 문장과 GenRank.com 링크(.hq 안), left·right 는 (이름, 그 토요일, 기록이 있는 날, 센 날, 기록표 단추의 id).
    첫 HTML에는 이것만 적는다(예시 줄의 링크가 첫 5,000자 안에 들어야 한다). 막대와 까닭 한 줄, 기록표 두 장과 날짜 눈금은 hear.js duelInit 이 이 수로 그린다.
    ref 는 "주말|센 날|기록이 있는 날": 견줄 셋째 줄(한 해 중 가장 잦은 주말). kind 는 볼거리가 철을 정하는 답인지(hear.js 가 다 들은 뒤 한 줄 덧붙인다)."""
    def side(x, num):
        name, day, seen, good, hid = x
        return f'<span class="dside" data-hear-for="{hid}">{e(name)} {yearplan.wk(day)}</span> {seen}일 중 <b class="{num}">{good}</b>일'
    return (f'<p class="hearline vd{" vsnow" if snow else ""}" id="{hid}"{f' data-kind="{kind}"' if kind else ""}><span class="hq">{quote}</span>'
            f'<strong class="vline">{vline}</strong><span class="vbars"{f' data-ref="{ref}"' if ref else ""}>'
            f'{side(left, "dn")} · {side(right, "up")}</span>'
            f'<button class="btn dplay">▶ {years}년 맞대어 듣기</button></p>')


def said_clause(text, name, limit=24):
    """AI 답 문장에서 장소 이름이 놓인 구절만, 길면 줄여서: "여름: 주왕산은 계곡과 폭포 산행…" (듣기 줄과 기록표 제목에 쓴다).
    구절(쉼표까지)에 철을 말한 낱말이 함께 있으면 구절을, 없으면 문장을 쓴다."""
    s, e_ = redpen.name_span(text, (name, base_name(name)))
    whole = redpen.part_at(text, s, e_, redpen.SENTENCE).strip()
    part = redpen.part_at(text, s, e_, redpen.CLAUSE).strip()
    if not TIME_WORD.search(part):
        part = whole
    cut = part if len(part) <= limit else part[:limit].rstrip(" ,·")
    return cut + ("…" if len(cut) < len(whole) else "")


def said_pick(p):
    """듣기 줄 앞에 적을, 그 곳을 소개한 AI 답 한 문장: 장소 이름만 늘어놓은 답은 빼고, 철을 말하지 않은 문장부터, 짧은 문장부터. 없으면 None."""
    qs = [q for q in p.get("quotes") or [] if not names_only(q["text"], p["name"])]
    return min(qs, key=lambda q: (bool(TIME_WORD.search(q["text"])), len(q["text"]), q["model"])) if qs else None


def said_hear(pf):
    """듣기 줄에 올릴 AI 답 한 문장: 말한 철과 기록의 제철이 가장 크게 벌어진 문장(pen_facts 의 gap 맨 앞)과,
    AI가 말한 철 안에서 가장 좋았던 주말의 10년 기록표. (장소, 인용, 판정, 그 주말의 기록) 또는 None."""
    for p, q, c in pf["gap"]:
        x = climate.weekend(p, c["in_day"])
        if x and c["pct"] - c["in_pct"] >= 20:
            return p, q, c, x
    return None


def snow_hear(pf):
    """말한 철과 기록이 벌어진 문장이 없는 주에 듣기 줄에 올릴 문장: AI가 눈꽃 산행으로 권한 산의 한 문장.
    이번 주말과 눈꽃 볼 날이 가장 잦았던 주말을 맞댄다. (장소, 인용, 판정) 또는 None."""
    for p, q, c in pf.get("snowq") or []:
        if (p.get("o") or {}).get("snow"):
            return p, q, c
    return None


def hear_data(places):
    """붙여 넣은 답에서 찾은 곳마다 '그 주말 10년 듣기'를 틀 기록표 (site/data/hear.json, 단추를 처음 누를 때 받는다).
    곳마다 best(제철 주말 무렵 16일 × 10년), d(그 주말), 눈꽃 산은 snow 와 sd."""
    out, y0 = {}, None
    for p in places:
        o = p.get("o")
        if not o:
            continue
        y0 = y0 or o["grid"][0][0]
        row = {"best": hear_text(o["grid"]), "d": yearplan.wk(date.fromisoformat(o["day"]))}
        if o.get("snow"):
            row["snow"] = hear_text(o["snow"]["grid"])
            row["sd"] = yearplan.wk(date.fromisoformat(o["snow"]["day"]))
        out[p["slug"]] = row
    return {"y0": y0 or 2015, "places": out}


def rec_fig(x, sat, title, now=False, hid="", who="", pin=None):
    """기록표 하나: 제목, '160일 중 124일', 그림, 날짜 눈금. x 는 climate.outlook() 의 본 기록이나 눈꽃 기록.
    now=True 면 이번 주말 무렵의 기록표(grid_now)를 그린다. 그림을 못 보는 사람에게는 판정별 날 수를 읽어 준다."""
    rows = x["grid_now"] if now else x["grid"]
    good, seen = (x["now_good"], x["now_seen"]) if now else (x["good"], x["seen"])
    d0, d1 = sat - timedelta(days=climate.AROUND), sat + timedelta(days=1 + climate.AROUND)
    text = "".join(r for _, r in rows)
    counts = ", ".join(f"{climate.CODE_WORD[c]} {text.count(c)}일" for c in REC_ORDER if c in text)
    label = (f"{title} {yearplan.wk(sat)} 무렵의 지난 10년 기록. {rows[0][0]}년부터 {rows[-1][0]}년까지 "
             f"{d0.month}월 {d0.day}일~{d1.month}월 {d1.day}일: {counts}")
    return (f'<figure class="rec{" snow" if x["kind"] == "snow" else ""}"><figcaption><span>{title} <b>{yearplan.wk(sat)}</b> 무렵</span> '
            f'<strong>{seen}일 중 {good}일</strong></figcaption>'
            f'<div class="recw" role="img" aria-label="{e(label)}"><span class="recy" aria-hidden="true"><i>{rows[0][0]}</i><i>{rows[-1][0]}</i></span>'
            f'<div class="recb">{rec_svg(rows)}<p class="recx" aria-hidden="true"><span>{d0.month}/{d0.day}</span><span>{yearplan.wk(sat)}</span>'
            f'<span>{d1.month}/{d1.day}</span></p></div></div>'
            f'{hear_btn(rows, f"{who} {title} {yearplan.wk(sat)} 무렵".strip(), hid, pin=pin)}</figure>')


def rec_legend(*grids):
    text = "".join(r for g in grids for _, r in g)
    return ('<p class="reck"><span>한 줄이 한 해(위가 2015년), 칸 하나가 하루, 테두리가 그 주말. 칸을 손가락으로 훑으면 그날의 소리가 납니다</span>'
            + "".join(f'<span><i class="{c}"></i>{climate.CODE_WORD[c]}</span>' for c in REC_ORDER if c in text) + "</p>")


def rec_years(x):
    """그 주말 이틀을 해마다 보면: (좋았던 해 수, 어긋난 해의 까닭 글). 눈꽃은 이틀 중 하루라도 볼 수 있었던 해를 센다."""
    a = climate.AROUND
    snow = x["kind"] == "snow"
    hit, miss = 0, []
    for y, r in x["grid"]:
        two = r[a:a + 2]
        if (climate.SNOWY in two) if snow else two == climate.GOOD * 2:
            hit += 1
        elif not snow:
            why = [climate.CODE_WORD[c] for c in dict.fromkeys(two) if c != climate.GOOD]
            miss.append(f"{y}년 {'·'.join(why)}")
    return hit, ", ".join(miss) if 0 < len(miss) <= 3 else ""


def week_tag():
    """측정 주를 짧게 '12/20 주'. 추천 횟수(AI n/6) 바로 옆에 붙인다: 데이터 옆의 측정 주."""
    return week_short().replace(" 측정", "")


def week_short():
    """측정 주 '2026-12-13' → '12/13 주 측정'. 데이터 옆마다 붙인다."""
    w = str(META.get("week") or "")
    m = re.match(r"\d{4}-(\d\d)-(\d\d)$", w)
    return f"{int(m.group(1))}/{int(m.group(2))} 주 측정" if m else "이번 주 측정"


def best_line(p):
    """피할 곳 아래 붙는 한 줄: 그럼 언제 가면 좋은가."""
    o = p.get("o")
    if not o:
        return ""
    return (f'<p class="when">제철 주말은 <b>{yearplan.wk(date.fromisoformat(o["day"]))}</b> '
            f'<span>{e(yearplan.why(o["kind"], max(o["pct"])))}</span></p>')


def holiday_tag(sat):
    """그 주말이 2027년 연휴에 걸리면 붙이는 표시. calendar.js 는 #data 의 hol 로 같은 표시를 붙인다."""
    h = yearplan.holiday_of(sat)
    return f' <span class="hd">{e(h[0])} {h[1]}</span>' if h else ""


def cal_row(y, m, r):
    """여행 달력 한 달. 스크립트가 켜지면 calendar.js 의 monthEl 이 같은 모양으로 다시 그린다."""
    head = f'<li class="cm" data-m="{y}-{m:02d}"><b class="mo">{m}<small>월</small></b>'
    if not r:
        return head + (f'<div class="cb"><p class="cwhy">{NOTICES["empty"]["month"].format(m=m)} '
                       f'<a href="m/{m}.html">{m}월에 좋은 곳 전체 보기</a></p></div></li>')
    p, d, kind, i, v = r
    o = p["o"]
    pct = o["snow"]["pct"] if kind == "snow" else o["pct"]
    sat = climate.saturdays(THIS_SAT)[i]
    total = len(META.get("models", [])) or 6
    return head + (f'{thumb(p)}<div class="cb"><p class="ct"><a class="pname" href="{purl(p["slug"])}">{e(p["name"])}</a> '
                   f'<span class="cd">{yearplan.wk(sat)}</span>{holiday_tag(sat)}</p>'
                   f'<p class="cwhy">{e(yearplan.why(kind, v))}</p>{year_strip(pct, i, kind == "snow")}'
                   f'<p class="cmeta">AI {p["ai_count"]}/{total} 추천 · {round(d)}km · <a class="src" href="{e(gr_entity(p["slug"]))}" rel="noopener">GenRank.com {week_short()}</a></p>'
                   f'<p class="cact"><a href="m/{m}.html">{m}월에 좋은 곳 전체</a></p></div></li>')


def row(p, dist, day, total, kind, depth=""):
    w = p["w"].get(day)
    themes = " · ".join(THEME_NAME.get(t, t) for t in p["themes"])
    why = ""
    if kind == "avoid" and w:
        why = f'<p class="why bad">AI는 추천했지만 {e(w["reason"])}</p>'
        od = "sun" if day == "sat" else "sat"
        ow = p["w"].get(od)
        if ow and ow["verdict"] != "bad":
            why += (f'<p class="alt {ow["verdict"]}">{"일요일" if od == "sun" else "토요일"}은 '
                    f'{e(ow["label"])} {temp(ow.get("tmax"))}/{temp(ow.get("tmin"))} · '
                    f'{"가기 좋아요" if ow["verdict"] == "good" else "애매해요"}</p>')
        alt = plan_b(p, day)
        if alt:
            c, d, kind_word = alt
            cw = c["w"][day]
            why += (f'<p class="planb">이번엔 대신 {kind_word}<a href="{depth}{purl(c["slug"])}">{e(c["name"])}</a> '
                    f'<span>여기서 {round(d)}km · {e(cw["label"])} {temp(cw.get("tmax"))}/{temp(cw.get("tmin"))} · '
                    f'AI {c["ai_count"]}/{total} 추천</span></p>')
        why += best_line(p)
    elif kind == "snow":
        why = f'<p class="why snow">최근 사흘 눈 {p["recent_snow"]}cm · 주말 낮 기온 영하권</p>'
    q = lead_quote(p)
    quote = (f'<blockquote><p>“{e(q["text"])}”</p><cite>{e(q["model"])} · '
             f'<a href="{e(gr_question(q["question_slug"]))}" rel="noopener">질문: {e(q["question"])}</a></cite></blockquote>'
             if q and kind in ("avoid", "good") else "")
    body = f'<div class="body">{why}{quote}</div>' if why or quote else ""
    return f"""<li class="row {kind}">{thumb(p, depth)}
<div class="head"><a class="pname" href="{depth}{purl(p['slug'])}">{e(p['name'])}</a>
<span class="meta">{ai_badge(p['ai_count'], total)} <span>{e(themes)}</span> <span>{round(dist)}km</span>
<a class="src" href="{e(gr_entity(p['slug']))}" rel="noopener">GenRank.com 순위</a></span></div>
<div class="side">{wx_cell(w)}</div>{body}</li>"""


def stale_note():
    """GenRank API 요청 한도를 다 쓴 날에만 나오는 안내. 측정 주는 모든 화면 아래에 늘 적혀 있다."""
    st = META.get("status") or {}
    if st.get("genrank") != "stale" or st.get("reason") != "quota":
        return ""
    return f'<p class="stale">{e(NOTICES["error"]["api_quota"].format(week=META.get("week") or ""))}</p>'


CRITICAL_END = "/* ==== 여기까지 첫 HTML에도 넣는다"


@functools.lru_cache(maxsize=1)
def critical_css():
    """style.css 의 첫 구획(색·글꼴·치수, 휴대폰과 넓은 화면의 @media, 제호·발행 줄·머리글)을 주석과 줄바꿈만 빼고 그대로 돌려준다.
    page() 가 모든 쪽의 <head> 에 <style> 로 넣어, 바깥 CSS 가 늦거나 실패해도 지면 틀과 휴대폰 배치가 잡힌다."""
    css = (ROOT / "static" / "style.css").read_text("utf-8").split(CRITICAL_END)[0]
    css = re.sub(r"@import[^;]+;", "", css)   # 글꼴은 style.css 가 부른다: 첫 HTML 에는 넣지 않는다
    # /*! … */ 로 적은 짧은 주석(화면 규칙의 이름표)은 남기고 나머지 주석은 뺀다. 규칙과 이름표마다 한 줄씩
    css = re.sub(r"\s+", " ", re.sub(r"/\*(?!!).*?\*/", "", css, flags=re.S))
    for a, b in (("; ", ";"), (" {", "{"), ("{ ", "{"), (" }", "}"), ("} ", "}"), (";}", "}")):
        css = css.replace(a, b)
    css = css.replace("/*!", "/*").replace(" /*", "/*").replace("*/ ", "*/")
    out, depth = [], 0
    for ch in re.split(r"(/\*.*?\*/|[{}])", css):
        if ch == "{":
            depth += 1
        out.append(ch)
        if ch == "}":
            depth -= 1
            if depth == 0:
                out.append("\n")
        elif ch.startswith("/*"):
            out.append("\n")
    return "".join(out).strip()


def asset_ver():
    """style.css 와 화면 스크립트 내용으로 만든 짧은 판 번호. 배포 직후에도 브라우저·CDN이 옛 파일을 쓰지 않게 주소에 붙인다."""
    import hashlib
    h = hashlib.sha1()
    for n in ("style.css", "app.js", "calendar.js", "since.js", "capture.js", "sound.js", "hear.js", "blind.js"):
        h.update((ROOT / "static" / n).read_bytes())
    h.update(json.dumps(NOTICES, ensure_ascii=False).encode())
    return h.hexdigest()[:8]


def weekend_fact(places):
    """이번 주의 발견: AI 여러 곳이 추천한 곳 중 주말 예보가 나쁜 곳의 수."""
    ks = [p for p in places if p.get("korea") and p["w"]]
    multi = [p for p in ks if p["ai_count"] >= 2]
    bad = lambda k: [p for p in multi if p["w"].get(k, {}).get("verdict") == "bad"]  # noqa: E731
    sat_bad, sun_bad = bad("sat"), bad("sun")
    ex = sorted({p["name"]: p for p in sat_bad + sun_bad}.values(), key=lambda p: -p["ai_count"])[:3]
    other_ok = [p for p in sat_bad if p["w"].get("sun", {}).get("verdict") == "good"] + \
               [p for p in sun_bad if p["w"].get("sat", {}).get("verdict") == "good"]
    return {"n": len(ks), "multi": len(multi), "sat_bad": len(sat_bad), "sun_bad": len(sun_bad),
            "swap": len({p["name"] for p in other_ok}),
            "examples": [p["name"] for p in ex], **all_ai_fact(ks), **snow_fact(ks), **model_fact(ks)}


def snow_fact(ks):
    """눈꽃·설경 질문에 AI가 추천한 곳 중 지금 눈이 남아 있을 곳: AI 답과 실제 눈의 차이."""
    asked = [p for p in ks if any(q.get("snow") for q in p.get("questions", []))]
    texts = {}
    for p in asked:
        for q in p["questions"]:
            if q.get("snow"):
                texts[q["text"]] = texts.get(q["text"], 0) + 1
    qtext = max(texts, key=texts.get) if texts else ""
    return {"snow_asked": len(asked), "snow_now": sum(1 for p in asked if p["snowview"]), "snow_q": qtext}


def model_fact(ks, min_n=10):
    """AI 서비스별로, 그 AI가 추천한 곳 중 토요일(없으면 일요일)에 피할 곳의 비율."""
    models = META.get("models", [])
    day = "sat" if any("sat" in p["w"] for p in ks) else "sun"
    rates = []
    for m in models:
        recs = [p for p in ks if (p.get("models", {}).get(m) or {}).get("mentions", 0) > 0 and day in p["w"]]
        if len(recs) < min_n:
            continue
        bad = sum(1 for p in recs if p["w"][day]["verdict"] == "bad")
        rates.append((m, round(100 * bad / len(recs)), len(recs)))
    rates.sort(key=lambda r: -r[1])
    return {"model_day": day, "model_rates": rates}


def fact_items(f, total):
    """이번 주말 판의 '이번 주 발견' 문장들 (HTML). 숫자는 모두 이번 빌드의 데이터에서 센다."""
    items = []
    if f["every_sat_bad"] or f["every_sun_bad"]:
        ex = ", ".join(f"{n} {r}" for n, r in f["every_ex"])
        items.append(f'{e(ex) + " 등 " if ex else ""}<b>토요일 {f["every_sat_bad"]}곳, 일요일 {f["every_sun_bad"]}곳</b>이 '
                     f'예보상 피할 곳입니다. AI 2곳 이상이 추천한 {f["multi"]}곳으로 넓히면 '
                     f'토 {f["sat_bad"]}곳, 일 {f["sun_bad"]}곳.{" 그중 " + str(f["swap"]) + "곳은 다른 날 가면 날씨가 좋습니다." if f["swap"] else ""}')
    elif f["multi"]:
        items.append(f'AI 2곳 이상이 추천한 {f["multi"]}곳 중 <b>토요일 {f["sat_bad"]}곳, 일요일 {f["sun_bad"]}곳</b>은 예보상 피하는 게 낫습니다'
                     f'{" (" + e(", ".join(f["examples"])) + " 등)" if f["examples"] else ""}.'
                     f'{" 그중 " + str(f["swap"]) + "곳은 다른 날 가면 날씨가 좋습니다." if f["swap"] else ""}')
    if f["snow_asked"] >= 3:
        items.append(f'“{e(f["snow_q"])}” 같은 눈꽃 질문에 AI가 답한 {f["snow_asked"]}곳 중 '
                     f'<b>지금 눈이 남아 있을 곳은 {f["snow_now"]}곳</b>입니다 (최근 사흘 적설 1cm 이상, 주말 낮 영하권).')
    r = f["model_rates"]
    dn = "토요일" if f["model_day"] == "sat" else "일요일"
    if len(r) >= 2 and r[0][1] - r[-1][1] < 10:
        # 몇 % 차이로 AI를 줄 세우지 않는다: 차이가 작으면 '다 비슷하다'가 사실이다
        items.append(f'어느 AI에게 물어도 비슷합니다. AI {len(r)}곳 각각의 추천지 중 '
                     f'<b>{r[-1][1]}~{r[0][1]}%</b>가 {dn}에 피할 곳입니다. AI를 바꿔 물어도 날씨는 따로 봐야 합니다.'
                     if r[0][1] != r[-1][1] else
                     f'어느 AI에게 물어도 같습니다. AI {len(r)}곳 각각의 추천지 중 <b>{r[0][1]}%</b>가 {dn}에 피할 곳입니다.')
    elif len(r) >= 2:
        items.append(f'AI마다 날씨 운이 다릅니다. {dn} 기준으로 {e(r[0][0])} 추천 {r[0][2]}곳 중 <b>{r[0][1]}%</b>가 피할 곳인데, '
                     f'{e(r[-1][0])} 추천은 {r[-1][2]}곳 중 {r[-1][1]}%입니다.')
    return items


def all_ai_fact(ks):
    """AI 서비스 모두가 추천한 곳 중 토요일에 피할 곳: 이번 주 가장 강한 발견."""
    total = len(META.get("models", [])) or 6
    every = [p for p in ks if p["ai_count"] >= total]
    sat_bad = [p for p in every if p["w"].get("sat", {}).get("verdict") == "bad"]
    sun_bad = [p for p in every if p["w"].get("sun", {}).get("verdict") == "bad"]
    day, pool = ("sat", sat_bad) if sat_bad else ("sun", sun_bad)
    worst = lambda p: p["w"][day]["reason"].split(" · ")[-1]  # noqa: E731 - 이유 중 가장 센 것 (마지막)
    return {"every": len(every), "every_sat_bad": len(sat_bad), "every_sun_bad": len(sun_bad),
            "every_ex": [(p["name"], worst(p)) for p in pool[:2]]}


def cal_title(sat):
    """여행 달력 이름: 한 해 안에 들면 '2027년 여행 달력', 해를 넘기면 '2027년 3월부터 1년 여행 달력'."""
    ahead = yearplan.months(sat)
    y0, y1 = ahead[0][0], ahead[-1][0]
    return f"{y0}년 여행 달력" if y0 == y1 else f"{y0}년 {ahead[0][1]}월부터 1년 여행 달력"


def data_script(places, sat, sun, tw=None, bl=None):
    """화면 스크립트가 쓰는 자료 전부를 HTML 끝에 JSON 으로 넣는다 (첫 화면과 이번 주말 쪽이 같은 것을 쓴다). 서버를 부르지 않는다."""
    ks = ks_all(places)
    wk_next = next_week()
    hol = {d.isoformat(): " ".join(h) for d in climate.saturdays(sat) if (h := yearplan.holiday_of(d))}
    data = json.dumps({"week": META.get("week"), "built": BUILT, "total": len(META.get("models", [])) or 6,
                       "nextEd": next_edition().isoformat(), "nextWeek": wk_next.isoformat() if wk_next else None,
                       # 제철 소식에 실린 곳 [이름표, 주말 번호, 종류]: since.js 가 지난 방문 때의 목록과 견준다. prevNews 는 한 주 전 판
                       "news": [[r[0]["slug"], r[1], r[2]] for r in yearplan.news(ks, sat)],
                       "prevNews": [r[0]["slug"] for r in yearplan.news(ks, sat, back=1)], "hol": hol,
                       "calName": cal_title(sat), "weekShort": week_short(), "words": climate.SPAN_WORD, "ex": example_answer(places, sat),
                       "sat": ko_day(sat), "satWk": yearplan.wk(sat), "sun": ko_day(sun), "satISO": sat.isoformat(), "sunISO": sun.isoformat(), "tw": tw, "bl": bl,
                       "origins": ORIGINS, "ranges": {k: v[1] for k, v in RANGES.items()},
                       "themes": THEME_NAME, "places": [compact(p) for p in places if p.get("korea") and p["w"]]},
                      ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    return f'<script type="application/json" id="data">{data}</script>'


FORECAST_SAY = {"good": "가기 좋아요", "meh": "애매해요", "bad": "피하세요"}
# 제철 소식 목록에서: 10년 기록으로는 제철인데 이번 주말 예보가 나쁠 때. '제철'과 '피하세요'가 나란히 놓여 어긋나 보이지 않게 풀어 쓴다
NEWS_SAY = {**FORECAST_SAY, "meh": "제철이지만 이번엔 애매해요", "bad": "제철이지만 이번엔 피하세요"}
FEED_URL = f"{SITE_URL}/feed.ics"


def src_badge(p):
    """장소 이름 옆의 AI 추천 수. 누르면 GenRank.com 의 그 장소 쪽으로 간다."""
    total = len(META.get("models", [])) or 6
    return f'<a class="src" href="{e(gr_entity(p["slug"]))}" rel="noopener" title="GenRank.com {week_short()}">AI {p["ai_count"]}/{total}</a>'


def name_cell(p, depth=""):
    """목록 줄의 첫 칸: 장소 이름과, 그 옆에 AI 추천 수(src_badge)."""
    return f'<span class="pn"><a class="pname" href="{depth}{purl(p["slug"])}">{e(p["name"])}</a> {src_badge(p)}</span>'


def since_section(places, sat):
    """지난 판과 달라진 것: 제철 소식에 새로 실린 곳·빠진 곳(yearplan.changes), 새 측정 주에 순위가 오른 곳(yearplan.movers).
    다시 온 사람에게는 since.js 가 제목을 '지난 방문 뒤 달라진 것'으로 바꾸고, 그때 본 목록과 견줘 다시 쓰고, 담아 둔 곳의 남은 주를 붙인다."""
    ks = ks_all(places)
    sats = climate.saturdays(sat)
    fresh, left = yearplan.changes(ks, sat)
    cat = META.get("category_of") or {}

    def when(r):
        _, k, kind, _ = r
        day = yearplan.wk(sat if k < 0 else sats[k])
        return f'{"눈꽃 " if kind == "snow" else ""}{day}{" 이번 주말" if k < 0 else ""}'

    def cis(parts):
        """항목을 쉼표로 잇되, 줄이 바뀔 때 쉼표가 앞 항목에 붙어 있게 한다."""
        parts = list(parts)
        return " ".join(f'<span class="ci">{x}{"," if i < len(parts) - 1 else ""}</span>' for i, x in enumerate(parts))

    items = []
    if fresh:
        items.append('<li><b>새로 제철 소식에 오른 곳</b> ' + cis(
            f'<a href="{purl(r[0]["slug"])}">{e(r[0]["name"])}</a> <small>{when(r)}</small>' for r in fresh[:4])
            + (f' <small>외 {len(fresh) - 4}곳</small>' if len(fresh) > 4 else "") + "</li>")
    if left:
        items.append('<li><b>제철이 지나간 곳</b> ' + ", ".join(
            f'<a href="{purl(r[0]["slug"])}">{e(r[0]["name"])}</a>' for r in left[:4]) + (f' <small>외 {len(left) - 4}곳</small>' if len(left) > 4 else "") + "</li>")
    ups = yearplan.movers(ks)
    if ups:
        def up(r):
            p, theme, prev, rank = r
            move = f"{prev}위 → {rank}위" if prev else f"{rank}위로 새로 듦"
            return (f'<a href="{purl(p["slug"])}">{e(p["name"])}</a> <a class="src" href="{e(gr_category(cat.get(theme, "")))}" rel="noopener">'
                    f'{e(THEME_NAME.get(theme, theme))} {move}</a> <small>제철 {yearplan.wk(date.fromisoformat(p["o"]["day"]))}</small>')
        items.append(f'<li id="since-up"><b>새 측정 주에 AI 추천 순위가 오른 곳</b> {cis(up(r) for r in ups)}</li>')
    if not fresh and not left:
        n_news = len(yearplan.news(ks, sat))
        items.append(f'<li id="since-same"><b>제철 소식에 실린 곳</b> 지난 판과 같은 {n_news}곳입니다. 저마다 한 주씩 가까워졌고, 이번 주말 곳에는 새 예보가 붙었습니다.</li>'
                     if n_news else '<li id="since-same"><b>제철 소식</b> 지난 판에 이어 이번 판에도 실린 곳이 없습니다.</li>')
    prev_sat = sat - timedelta(days=7)
    return f"""<details class="since fold" id="since">
<summary><h2 id="h-since"><span id="since-t">지난 판과 달라진 것</span> <small id="since-s">{yearplan.wk(prev_sat)} 판 → {yearplan.wk(sat)} 판</small></h2></summary>
<ul class="chg" id="since-list">{"".join(items)}</ul>
<p class="hint" id="since-mine">다시 열면 지난 방문 뒤 달라진 것과 담아 둔 곳의 남은 주부터 보여 드립니다. <a href="?since=last#since">한 주 전에 다녀간 사람의 화면 보기</a></p>
</details>"""


def holiday_cells(rows):
    """연휴 한 줄의 장소 칸과 비율 칸: 맨 앞 장소(옆에 GenRank.com 원문 링크)와 두 곳 더, 나머지는 몇 곳인지. 제철인 곳이 없으면 실내 명소를 권한다."""
    if not rows:
        return ('<span class="soon">제철인 야외 추천지가 없습니다. <a href="t/indoor.html">실내 명소</a>를 권합니다.</span>'
                '<span class="go"></span>')
    p, kind, v = rows[0]
    also = "".join(f', <a href="{purl(q["slug"])}">{e(q["name"])}</a>' for q, _, _ in rows[1:3])
    more = f' <small>외 {len(rows) - 3}곳</small>' if len(rows) > 3 else ""
    return (f'<span class="hp"><a class="pname" href="{purl(p["slug"])}">{e(p["name"])}</a> {src_badge(p)}{also}{more}</span>'
            f'<span class="go"><small>{e(climate.SPAN_WORD[kind])}</small> <b>{v}%</b></span>')


def leave_cell(plan, n, kind, label, span2=False):
    """연차 계획표의 칸 하나: 연휴마다 연차 낼 날과 쉬는 기간, 아래에 쉬는 날 합과 제철인 곳(맨 앞 두 곳은 링크, 첫 곳 옆에 GenRank.com 원문 링크), 캘린더 파일."""
    combo, days, rows, used = plan
    lines = "".join(f'<span class="lvb"><b class="lv">{e(yearplan.leave_text(b[2]))}</b> {e(b[3])} {yearplan.span(b[0], b[1])}</span>' for b in combo)
    names = "".join(f'{", " if i else ": "}<a href="{purl(p["slug"])}">{e(p["name"])}</a>{"" if i else " " + src_badge(p)}'
                    for i, (p, _, _) in enumerate(rows[:2]))
    more = f" 외 {len(rows) - 2}곳" if len(rows) > 2 else ""
    spare = f" · 연차 {used}일만 씀" if used < n else ""
    return (f'<td data-th="{e(label)}"{" colspan=2" if span2 else ""}>{lines}'
            f'<small class="lvt">쉬는 날 <b>{days}일</b>{spare} · 제철인 곳 <b>{len(rows)}곳</b>{names}{more} · '
            f'<a href="leave/{n}-{kind}.ics" download>캘린더 파일</a></small></td>')


def leave_table(picks):
    """연차 계획표(#leave): 연차 1~5일마다 가장 길게 쉬는 계획과 제철인 곳이 가장 많은 계획 (yearplan.leave_plans).
    두 답이 같으면 한 칸으로 합친다. 맨 위 한 줄은 연차 하루일 때 두 답이 어떻게 다른지."""
    plans = yearplan.leave_plans(picks)
    if not plans:
        return ""
    trs = []
    for n, longest, season in plans:
        same = longest[0] == season[0]
        cells = (leave_cell(longest, n, "long", "가장 길게 쉬려면 · 제철인 곳이 가장 많으려면", True) if same else
                 leave_cell(longest, n, "long", "가장 길게 쉬려면") + leave_cell(season, n, "season", "제철인 곳이 가장 많으려면"))
        trs.append(f'<tr data-n="{n}"><th scope="row">연차 {n}일</th>{cells}</tr>')
    n, longest, season = plans[0]
    day = lambda x: e(yearplan.leave_text(x[0][0][2]))    # noqa: E731
    say = (f"연차가 하루라면 가장 길게 쉬는 날은 <b>{day(longest)}</b>({e(longest[0][0][3])} {longest[1]}일)이지만 그때 제철인 AI 추천지는 {len(longest[2])}곳입니다. "
           f"<b>{day(season)}</b>에 내면 {season[1]}일을 쉬고 {len(season[2])}곳이 제철입니다."
           if longest[0] != season[0] else
           f"연차가 하루라면 <b>{day(longest)}</b>({e(longest[0][0][3])} {longest[1]}일)가 가장 길게 쉬면서 제철인 AI 추천지도 {len(longest[2])}곳으로 가장 많은 날입니다.")
    btns = "".join(f'<button type="button" data-n="{n}" aria-pressed="false">{n}일</button>' for n, _, _ in plans)
    return f"""<h3 id="leave">2027년 연차 계획표 <small>연차 며칠로 언제 쉴까 · 길게 쉬는 날과 여행하기 좋은 날은 다릅니다</small></h3>
<p class="hint">{say} 아래 연휴 {len(picks)}가지에서 날짜가 겹치지 않는 조합을 모두 견줘 골랐습니다.</p>
<div class="lvpick" id="lv-pick" hidden><span id="lv-pick-t">쓸 연차</span> <span class="seg" role="group" aria-labelledby="lv-pick-t">{btns}</span></div>
<table class="lvp"><thead><tr><th scope="col">쓸 연차</th><th scope="col">가장 길게 쉬려면</th><th scope="col">제철인 곳이 가장 많으려면</th></tr></thead>
<tbody>{"".join(trs)}</tbody></table>"""


def bridge_block(places):
    """연차 계획표(leave_table)와, 연차를 붙이면 길어지는 연휴마다 그때 제철인 곳 (yearplan.bridge_picks). 연차 낼 날이 모두 지나면 내지 않는다."""
    picks = yearplan.bridge_picks(ks_all(places), TODAY)
    if not picks:
        return ""

    def li(first, n, leave, name, alts, rows):
        alt = "".join(f' <small class="alt">{e(yearplan.leave_text(a[2]))}에 내면 {yearplan.span(a[0], a[1])}</small>' for a in alts)
        return (f'<li><span class="hn"><b>{e(name)}</b> <span class="cd">{yearplan.span(first, n)}</span> '
                f'<small>{n}일 · 연차 {len(leave)}일 <span class="lv">{e(yearplan.leave_text(leave))}</span></small>{alt}</span>'
                f'{holiday_cells(rows)}</li>')

    first, n, leave, name, *_ = max(picks, key=lambda r: (r[1] / len(r[2]), r[1]))
    return f"""{leave_table(picks)}
<h3 id="bridge">연차를 붙이면 <small>쉬는 날 사이에 낀 평일을 연차로 이은 연휴 {len(picks)}가지</small></h3>
<p class="hint">연차 하루에 가장 길게 쉬는 조합은 <b>{e(name)} {yearplan.span(first, n)}</b>입니다. {e(yearplan.leave_text(leave))} 하루를 내면 {n}일을 쉽니다. 연차 {yearplan.MAX_LEAVE}일까지, 연차 하루에 {yearplan.DAYS_PER_LEAVE}일 이상 쉬는 조합만 골랐고, 제철 기준은 위와 같습니다.</p>
<ol class="swap3 hol3 brg">{"".join(li(*r) for r in picks)}</ol>"""


def holiday_section(places):
    """2027년 연휴마다 그때 제철인 곳 (yearplan.holiday_picks), 그 아래 연차를 붙이면 길어지는 연휴(bridge_block).
    연휴가 모두 지나면 구획을 내지 않는다."""
    picks = yearplan.holiday_picks(ks_all(places), TODAY)
    if not picks:
        return ""

    def li(k, first, n, name, rows):
        return (f'<li><span class="hn"><b>{e(name)}</b> <span class="cd">{yearplan.span(first, n)}</span> '
                f'<small>{n}일 · D-{max(0, (first - TODAY).days)}</small></span>{holiday_cells(rows)}</li>')

    n_hit = sum(1 for r in picks if r[4])
    plan = " · 연차 계획표" if yearplan.bridge_picks(ks_all(places), TODAY) else ""
    return f"""<details class="block hol fold" id="holidays">
<summary><h2 id="h-hol">2027년 연휴 {len(picks)}번, 그때 제철인 곳 <small>연휴마다 제철인 AI 추천지{plan}</small></h2></summary>
<p class="hint">AI 2곳 이상이 추천한 곳 가운데, 연휴 날짜와 그 앞뒤 일주일의 지난 10년 기록에서 좋은 날이 그곳 1년 최고에 가까운 곳입니다. 비율은 맨 앞 장소의 값입니다. AI 추천 수는 GenRank.com {week_short()}, 연휴 날짜는 <a href="{yearplan.HOLIDAY_SRC}" rel="noopener">우주항공청 2027년 월력요항</a>.</p>
<ol class="swap3 hol3">{"".join(li(*r) for r in picks)}</ol>
{bridge_block(places)}
</details>"""


def news_section(places, sat):
    """이번 주 제철 소식: 이번 주말이 제철인 곳과 앞으로 4주 안에 제철을 맞는 곳 (yearplan.news). 매주 목록이 바뀐다.
    이번 주말이 제철인 곳에는 실제 예보 판정을 함께 적는다. 돌려주는 것: (HTML, 이번 주말이 제철인 곳 수)"""
    rows = yearplan.news(ks_all(places), sat)
    now, soon = [r for r in rows if r[1] < 0], [r for r in rows if r[1] >= 0]
    sats = climate.saturdays(sat)

    def li(r):
        p, k, kind, v = r
        if k < 0:
            day = min(("sat", "sun"), key=lambda d: ("good", "meh", "bad").index(p["w"][d]["verdict"]) if d in p["w"] else 9)
            w = p["w"].get(day)
            why = ""
            if w and w["verdict"] == "bad":  # 예보 이름(맑음·안개)만으로는 왜 피하라는지 알 수 없다: 판정의 까닭을 두 개까지
                parts = [x for x in (w.get("reason") or "").split(" · ") if x and x != w["label"]]
                why = "".join(", " + e(x) for x in parts[-2:])
            mid = (f'<span class="now {w["verdict"]}"><b class="fsay">{NEWS_SAY[w["verdict"]]}</b> <span class="fdet">· {"토" if day == "sat" else "일"}요일 예보 {e(w["label"])}{why}</span></span>'
                   if w else f'<span class="soon">{NOTICES["empty"]["forecast"]}</span>')
        else:
            mid = f'<span class="soon">{"다음 주말" if k == 0 else f"{k + 1}주 뒤"}부터 제철</span>'
        when = yearplan.wk(sat if k < 0 else sats[k])
        return (f'<li>{name_cell(p)}{mid}'
                f'<span class="go"><b>{when}</b> <small>{e(climate.SPAN_WORD[kind])} {v}%</small></span></li>')

    def block(title, part, empty, note=""):
        body = (f'<ol class="swap3">{"".join(li(r) for r in part[:4])}</ol>{note}' if part else f'<p class="hint">{empty}</p>')
        more = f' <small>{len(part)}곳 중 AI 추천이 많은 4곳</small>' if len(part) > 4 else ""
        return f'<h3 class="yfh">{title}{more}</h3>{body}'

    # 제철(지난 10년 기록)인데 이번 주말 예보가 나쁜 곳이 있으면, 둘이 서로 다른 자료라는 것과 그럴 때 할 일을 한 줄로 적는다
    shown = now[:4]
    n_bad = sum(1 for p, *_ in shown if min((("good", "meh", "bad").index(p["w"][d]["verdict"]) for d in ("sat", "sun") if d in p["w"]), default=0) == 2)
    two_step = ""
    if n_bad:
        who = f"{len(shown)}곳 모두" if n_bad == len(shown) and n_bad > 1 else f"{n_bad}곳은"
        two_step = (f'<p class="hint twostep">제철은 지난 10년 기록으로, 판정은 이번 주말 예보로 정합니다. 이번 주말 {who} 예보가 나빠 미루기를 권합니다. '
                    f'제철인 주말에도 <a href="weekend.html">떠나기 전</a>에 예보를 한 번 더 보는 까닭입니다.</p>')

    n_all = sum(1 for p in ks_all(places) if p["w"])
    # 제목 줄(접힌 채로 보이는 한 줄): 이번 주말이 제철인 곳이 몇 곳인지. 예보 판정은 펼친 목록의 줄마다 적는다
    hook = f"이번 주말 제철 {len(now)}곳"
    # 첫 화면에 접지 않고 두는 한 줄: 이번 주말이 제철인 곳(지난 10년 기록). 매주 바뀌는 것이 접힌 구획에만 있다는 지적(12/23)에 꺼냈다.
    # 이번 주말 예보가 나쁜 곳이 있으면 이 줄에서도 바로 알린다(제철이라고만 적으면 이번 주말에 가라는 말로 읽힌다). 곳마다의 판정은 펼친 목록에
    names = "·".join(e(p["name"]) for p, *_ in shown) + (" 등" if len(now) > len(shown) else "")
    # 이 줄의 곳들도 AI 추천지이니 'AI 추천지'라는 말에 그 분야의 GenRank.com 순위 페이지 링크를 단다(측정 주는 쪽 맨 위 한 줄에 있다)
    cat_of = META.get("category_of") or {}
    th = next((t for t in (shown[0][0].get("themes") or []) if t in cat_of), None) if shown else None
    src = f'<a href="{e(gr_category(cat_of[th]) if th else GR)}" rel="noopener">AI 추천지</a>'
    caution = (f'다만 이번 주말 예보로는 {"모두" if n_bad == len(shown) and n_bad > 1 else f"{n_bad}곳이"} 나빠 <a href="weekend.html">미루기를 권합니다</a>. ') if n_bad else ""
    teaser = (f'<p class="weekline" id="weekline"><b>이번 주말 {e(yearplan.wk(sat))}이 제철인 {src}</b> {names}. {caution}'
              f'<a href="#now">매주 월요일 바뀝니다</a></p>') if now else ""
    html_text = f"""<details class="block news fold" id="now">
<summary><h2 id="h-now">이번 주 제철 소식 <small>{hook} · 매주 월요일 새 판</small></h2></summary>
<p class="hint">지난 10년 기록에서 좋은 날이 그곳 1년 최고에 가까운 주말을 제철로 봅니다. 한 주가 지나면 이 목록도 바뀝니다. AI 추천 수는 GenRank.com {week_short()}, 이번 주말 예보는 Open-Meteo.</p>
{block("이번 주말이 제철인 곳", now, NOTICES["empty"]["news_now"], two_step)}
{block("앞으로 4주 안에 제철을 맞는 곳", soon, NOTICES["empty"]["news_soon"])}
<p class="hint more"><a href="weekend.html">떠나기 전 확인: AI 추천지 {n_all}곳의 이번 주말 예보와 대신 갈 곳</a></p>
<div class="feed"><a class="btn ghost" id="feed-sub" href="{e(FEED_URL.replace("https://", "webcal://", 1))}">제철 소식을 내 캘린더로 구독</a>
<button type="button" class="btn ghost" id="feed-copy" data-url="{e(FEED_URL)}">구독 주소 복사</button>
<p class="hint">구독하면 주말마다 그 주말이 제철인 곳이 일정으로 들어오고, 매일 아침 새로 고쳐집니다. 구글 캘린더는 복사한 주소를 '다른 캘린더 추가 → URL로 추가'에 붙여 넣으세요.</p>
<p class="status" id="feed-msg" role="status" aria-live="polite"></p></div>
</details>"""
    return html_text, len(now), teaser


def index_page(places, sat, sun, ex_n=3, said_line=True):
    """첫 화면: 하는 일 한 줄(h1, 붙여 넣기 칸의 이름표) → 듣기 줄(단추는 맞대어 듣기 하나) → AI 답 붙여 넣기 칸과 그 옆의 캡처 올리기, 예시 답에 날짜가 붙은 한 줄
    (여기까지가 휴대폰 첫 화면) → 근거(#why: 큰 숫자 두 줄과 10년 기록표) → 접어 둔 구획 다섯(details.fold: 지난 판과 달라진 것,
    이번 주 제철 소식, 2027년 연휴와 연차, 열두 달 여행 달력, 질문별로 보기)과 달별로 보기. 접어 둔 구획의 글도 첫 HTML 에 그대로 있다.
    이번 주말 예보로 다시 보는 판은 weekend_page() 로 따로 낸다."""
    total = len(META.get("models", [])) or 6
    origin = ORIGINS["서울"]
    n_korea = sum(1 for p in places if p.get("korea") and p["w"])
    ks = ks_all(places)
    # 근거 구획의 세 줄: AI가 가장 많이 추천한 야외 여행지의 이맘때와 제철 주말 (둘 다 지난 10년 기록)
    ranked = [p for p in sorted(ks, key=lambda p: (-p["ai_count"], -p["mentions"])) if p["ai_count"] >= 2 and p.get("o")]

    def swap_row(p):
        o = p["o"]
        top = max(o["pct"])
        cls = "now good" if o["now"] >= yearplan.NEAR_PEAK * top else "no"
        return (f'<li>{name_cell(p)}'
                f'<span class="{cls}">이맘때 좋은 날 {o["now"]}%</span>'
                f'<span class="go">제철 주말 <b>{yearplan.wk(date.fromisoformat(o["day"]))}</b> <small>{top}%</small></span></li>')

    top3 = [p for p, _ in uniq([(p, 0) for p in ranked], 3)]
    swap_rows = "".join(swap_row(p) for p in top3)
    # 근거 구획의 그림: 한 곳의 지난 10년을 이맘때와 제철 주말 두 장으로. AI가 모두 추천한 야외 장소(근거 구획의 숫자에서 평균을 낸 곳들)
    # 가운데 제철 주말 이틀이 모두 좋았던 해가 가장 많은 곳을 싣고(같으면 이맘때와의 차이가 큰 곳), 그렇게 골랐다고 적는다
    figure = hero = duo = ""
    tw = None   # 첫 화면 듣기 줄의 재료: (장소, AI 답 한 문장과 GenRank.com 링크, 처음 보이는 주말, 눈꽃인지, AI가 말한 철)
    if top3:
        every = [p for p in ks if p["ai_count"] >= total and p.get("o")]
        f = max(every, key=lambda p: (rec_years(p["o"])[0], max(p["o"]["pct"]) - p["o"]["now"], p["mentions"])) if len(every) >= 2 else top3[0]
        fo = f["o"]
        hit, _ = rec_years(fo)
        best_day = date.fromisoformat(fo["day"])
        picked = f' AI {total}곳이 모두 추천한 {len(every)}곳 가운데 가장 많습니다.' if len(every) >= 2 else ""
        figure = (f'<div class="recpair" id="rec"><p class="rect"><a class="pname" href="{purl(f["slug"])}">{e(f["name"])}</a>의 지난 10년 실제 날씨 '
                  f'<span><a class="src" href="{e(gr_entity(f["slug"]))}" rel="noopener">AI {total}곳 중 {f["ai_count"]}곳 추천 (GenRank.com {week_short()})</a> · '
                  f'{yearplan.wk(best_day)} 이틀이 모두 좋았던 해가 10년 중 {hit}번.{picked}</span></p>'
                  f'<div class="rec2">{rec_fig(fo, sat, "이맘때", now=True, hid="hr-now", who=f["name"])}{rec_fig(fo, best_day, "제철 주말", hid="hr-best", who=f["name"], pin=(f["slug"], best_day.isoformat(), fo["kind"], f["name"]))}</div>'
                  f'{rec_legend(fo["grid_now"], fo["grid"])}</div>')
        # 첫 화면의 듣기 줄: 같은 곳의 이맘때와 제철 주말을 번갈아 들어 본다. 기록표(160글자)는 아래 접어 둔 기록표의 단추 것을 쓴다(data-hear-for)
        # 듣기 줄의 단추는 맞대어 듣기 하나다(첫 화면에서 누를 것을 줄인다, 12/28). 두 주말의 이름은 글(.dside)이고, 맞대어 다 들은 뒤에 hear.js 가 한쪽씩 듣는 단추로 바꾼다
        # 글자를 아낀다(첫 HTML 5,000자): 주소의 한글은 그대로, 단추의 type 은 적지 않는다(이 쪽에는 form 이 없다)
        # 좋은 날 수 둘과 맞대어 듣기 단추도 첫 HTML에 적는다 (AI 답 한 문장을 맞대는 주와 같은 짜임, 아래 said_hear)
        # 그 곳을 소개한 AI 답 한 문장을 앞에 적는다(철을 말하지 않은 가장 짧은 문장; 원문 전부는 said.html). 문장이 없으면 "AI n곳이 추천한 곳"
        fq = said_pick(f)
        lead = (f'{e(ko_model(fq["model"]))} “{e(said_clause(fq["text"], f["name"]))}” ' if fq else
                f'AI {f"{total}곳이 모두" if f["ai_count"] >= total else f'{f["ai_count"]}곳이'} 추천한 <a class="pname" href="p/{e(fname(f["slug"]))}.html">{e(f["name"])}</a> ')
        vline = (f'{e(f["name"])}, 이맘때보다 <em>{yearplan.wk(best_day)}</em> 무렵' if fo["now"] < max(fo["pct"]) and best_day != sat else
                 f'{e(f["name"])}, <em>이번 주말</em>이 제철')
        hq = f'{lead}<a class="src" href="{e(gr_entity_short(f["slug"]))}">AI {f["ai_count"]}/{total} · {week_tag()}</a>'
        duo = verdict_hero(hq, vline, ("이맘때", sat, fo["now_seen"], fo["now_good"], "hr-now"),
                           ("기록의 제철", best_day, fo["seen"], fo["good"], "hr-best"), len(fo["grid"]), hid="duo")
        tw = (f, hq, sat, False, "")
    cat_of = META.get("category_of") or {}
    cats = " · ".join(f'<a href="{e(gr_category(c))}" rel="noopener">{e(THEME_NAME.get(t, t))}</a>' for t, c in cat_of.items() if t in THEME_NAME)
    srcs = (f'<p class="srcs">AI 추천 원본: GenRank.com {week_short()}, 장소 분야 {len(cat_of)}개 순위 {cats}</p>') if cats else ""
    news, _, weekline = news_section(places, sat)
    swap = ""  # 분야 순위 링크 줄(srcs)은 근거 구획 대신 '질문별로 보기' 구획 맨 위에 둔다
    # 10년 기록표 두 장은 제목 줄만 보이게 접어 둔다: 첫 화면 아래가 길고 빽빽하다는 지적(12/23)에, 근거의 큰 숫자 셋만 펼쳐 둔다
    rec_fold = (f'<details class="block fold recfold" id="record">\n<summary><h2 id="h-rec">한 곳의 10년 날씨 기록 '
                f'<small>{e(f["name"])} · 이맘때와 제철 주말, 하루씩</small></h2></summary>\n{duo}{figure}\n</details>') if swap_rows and figure else ""
    # AI가 가장 많이 추천한 세 곳의 이맘때와 제철 주말은 달력 아래 '찾은 것'에 싣는다
    top_html = (f'<h3 class="yfh">AI가 가장 많이 추천한 세 곳, 이맘때와 제철 주말</h3>'
                f'<ol class="swap3" aria-label="AI가 많이 추천한 곳의 이맘때와 제철 주말">{swap_rows}</ol>') if swap_rows else ""
    ex = example_answer(places, sat)
    ex_line = example_line(ex, example_demo(ex, ks, sat, ex_n), sat)
    # 견본 답안지: 예시 답을 화면 스크립트(capture.js preview)가 실제 결과와 같은 펜으로 그린다. 단추를 누르기 전에 보인다.
    # 그림 자리는 canvas 크기로 미리 잡아 두고(그림이 들어와도 아래가 밀리지 않게), 스크립트가 꺼져 있으면 보이지 않는다.
    # 첫 HTML에서는 예시 줄(질문 쪽·장소 쪽 주소가 든 글)이 먼저 오고, 화면에서는 그림이 단추 바로 아래에 온다(.exwrap 의 order)
    # 그림의 설명은 따로 두지 않는다: 바로 아래 예시 줄(누구의 답인지, 측정 주와 GenRank.com 원문, 곳마다의 날짜)이 그 일을 한다
    ex_sample = (f'\n<figure class="pensample" id="sample" hidden>'
                 f'<canvas id="sample-canvas" width="780" height="560" role="img" aria-label="고친 답안지: {e(ex["m"])}의 이번 주 답을 캡처처럼 그려 빨간 펜으로 고친 그림"></canvas></figure>'
                 # 스크립트가 켜져 있을 때만 자리를 잡고, 다 받은 뒤 6초가 지나도 그림이 없으면 자리를 접는다
                 f'<script>(function (f) {{ f.hidden = false; window.addEventListener("load", function () {{ setTimeout(function () {{ '
                 f'if (!f.getAttribute("data-ready")) f.hidden = true; }}, 6000); }}); }})(document.getElementById("sample"));</script>') if ex_line else ""
    ex_block = f'<div class="exwrap">{ex_line}\n</div>' if ex_line else ""
    n_questions = len({q["slug"] for p in places for q in p["questions"]})
    n_out = sum(1 for p in ks if p.get("o"))
    opts = "".join(f'<option value="{e(c)}"{" selected" if c == "서울" else ""}>{e(c)}</option>' for c in ORIGINS)
    c_rows = [(p, km(origin, (p["lat"], p["lng"]))) for p in ks]
    chosen = yearplan.plan(c_rows, sat)
    ahead = yearplan.months(sat)
    cal_name = cal_title(sat)
    months_html = "".join(cal_row(y, m, r) for (y, m, _), r in zip(ahead, chosen))
    crange_opts = "".join(f'<option value="{k}">{e(v)}</option>' for k, v in (("any", "전국"), ("day", "150km 안"), ("near", "60km 안")))
    g = gap_fact(ks, total)
    yfacts = year_fact(ks, total, gap=not g)
    yfact_html = ('<h3 class="yfh">지난 10년 기록에서 찾은 것</h3><ul class="yfact">' + "".join(f"<li>{i}</li>" for i in yfacts) + "</ul>") if yfacts else ""
    # 첫 화면은 하는 일 한 줄과 붙여 넣기 칸뿐이다. 왜 필요한지(숫자 두 개와 10년 기록표)는 그 아래 '근거' 구획에 둔다.
    # 숫자 하나: AI 답 문장 가운데 몇 월을 말한 문장 수(문장 전부는 said.html). 문장이 적으면 숫자를 말하지 않는다
    said = said_rows(ks)
    pf = pen_facts(said, pen_checks(said, sat))
    # 듣기 줄은 AI의 답 한 문장으로: AI가 말한 철과 기록의 제철을 번갈아 듣는다. 무엇을 들려줄지(곳, 어느 AI의 어떤 문장, 말한 철)를
    # GenRank.com 답 원문이 정한다. 그런 문장이 없는 주에는 위에서 만든 줄(AI가 모두 추천한 곳의 이맘때와 제철 주말)을 그대로 쓴다
    sh = said_hear(pf) if said_line else None
    if sh and tw:
        hp, hq, hc, hx = sh
        h_best = date.fromisoformat(hp["o"]["day"])
        clause = said_clause(hq["text"], hp["name"])
        said_fig = (f'<div class="recpair" id="rec-said"><p class="rect"><a class="pname" href="{purl(hp["slug"])}">{e(hp["name"])}</a>: '
                    f'AI가 말한 {hc["season"]}과 기록의 제철 <span>{e(ko_model(hq["model"]))}의 답 “{e(clause)}” · '
                    f'<a class="src" href="{e(gr_question(hq["question_slug"]))}" rel="noopener">GenRank.com {week_short()} 원문</a></span></p>'
                    f'<div class="rec2">{rec_fig(hx, hc["in_day"], "AI가 말한 " + hc["season"], hid="hs-said", who=hp["name"])}'
                    f'{rec_fig(hp["o"], h_best, "기록의 제철", hid="hs-best", who=hp["name"], pin=(hp["slug"], h_best.isoformat(), hp["o"]["kind"], hp["name"]))}</div>'
                    f'{rec_legend(hx["grid"], hp["o"]["grid"])}</div>')
        figure = said_fig + figure
        # 두 단추 사이의 좋은 날 수(32 : 138)는 스크립트가 아니라 여기서, 아래 기록표와 같은 판정에서 세어 첫 HTML에 적는다.
        # 분모(기록이 있는 날)가 서로 달라 함께 적는다. data-kind: 볼거리가 철을 정하는 답이면 다 들은 뒤 그 뜻을 한 줄 덧붙인다(hear.js)
        quote = (f'{e(ko_model(hq["model"]))} “{e(clause)}” '
                 f'<a class="src" href="{e(gr_entity_short(hp["slug"]))}">AI {hp["ai_count"]}/{total} · {week_tag()}까지 4주</a>')
        duo = verdict_hero(quote, f'{e(hp["name"])}, {hc["season"]}보다 <em>{yearplan.wk(h_best)}</em> 무렵',
                           ("AI가 말한 " + hc["season"], hc["in_day"], hx["seen"], hx["good"], "hs-said"),
                           ("기록의 제철", h_best, hp["o"]["seen"], hp["o"]["good"], "hs-best"), len(hx["grid"]), kind=hc["kind"], hid="duo")
        tw = (hp, quote, hc["in_day"], False, hc["season"])
        rec_fold = (f'<details class="block fold recfold" id="record">\n<summary><h2 id="h-rec">10년 날씨 기록, 하루씩 '
                    f'<small>{e(hp["name"])}의 AI가 말한 철과 제철 · {e(f["name"])}의 이맘때와 제철</small></h2></summary>\n{duo}{figure}\n</details>') if swap_rows else rec_fold
    # 그런 문장이 없고 AI가 눈꽃 산행을 권한 주에는 그 문장으로: 이번 주말과 눈꽃 볼 날이 가장 잦았던 주말(눈꽃 제철)을 맞댄다.
    # 세는 것이 좋은 날이 아니라 눈꽃 볼 날(눈 온 뒤 사흘 안의 맑고 추운 날)이다. hear.js duelInit 이 기록표의 글자(s, x)로 알아본다
    sw = snow_hear(pf) if said_line and tw and not sh else None
    if sw:
        wp, wq, _ = sw
        ws = wp["o"]["snow"]
        w_best = date.fromisoformat(ws["day"])
        clause = said_clause(wq["text"], wp["name"])
        # 결론 줄(시안, 12/28): "그래서 언제 가라는 것인지"를 듣기 전에 큰 글씨 한 줄로. 한 해 중 가장 잦은 주말이 이미 지났으면(다음 겨울)
        # 올겨울 남은 주말 중 가장 잦은 주말을 권하고, 맞대어 듣는 것도 이번 주말과 그 주말이다. 가까운 주말이 이번 주말보다 낫지 않으면 지금까지처럼 한 해 중 가장 잦은 주말과 맞댄다
        soon = ws["soon"]
        near = soon["pct"] > ws["now"] and soon["day"] != ws["day"]
        pk = {**ws, **soon} if near else ws
        w_pick = date.fromisoformat(pk["day"])
        pick_name = "올겨울 가장 잦은 주말" if near else "눈꽃 제철"
        snow_fig = (f'<div class="recpair" id="rec-snow"><p class="rect"><a class="pname" href="{purl(wp["slug"])}">{e(wp["name"])}</a>: '
                    f'이번 주말과 {pick_name} <span>{e(ko_model(wq["model"]))}의 답 “{e(clause)}” · '
                    f'<a class="src" href="{e(gr_question(wq["question_slug"]))}" rel="noopener">GenRank.com {week_short()} 원문</a></span></p>'
                    f'<div class="rec2">{rec_fig(ws, sat, "이번 주말", now=True, hid="hw-now", who=wp["name"] + " 눈꽃")}'
                    f'{rec_fig(pk, w_pick, pick_name, hid="hw-best", who=wp["name"], pin=(wp["slug"], w_pick.isoformat(), "snow", wp["name"]))}</div>'
                    f'{rec_legend(ws["grid_now"], pk["grid"])}</div>')
        figure = snow_fig + figure

        # 첫 HTML에는 결론 줄과 두 주말의 날 수만 적는다(예시 줄의 링크가 첫 5,000자 안에 들어야 한다). 막대, 까닭 한 줄, 한 해 중 가장 잦은 주말의 줄은
        # hear.js duelInit 이 이 수로 그린다. data-ref 는 "한 해 중 가장 잦은 주말|눈꽃 볼 날|기록이 있는 날"
        vline = (f'{e(wp["name"])} 눈꽃, 올겨울엔 <em>{yearplan.wk(w_pick)}</em> 무렵' if near else
                 f'{e(wp["name"])} 눈꽃, 가장 잦은 주말은 <em>{yearplan.wk(w_pick)}</em>')
        quote = (f'{e(ko_model(wq["model"]))} “{e(clause)}” '
                 f'<a class="src" href="{e(gr_entity_short(wp["slug"]))}">AI {wp["ai_count"]}/{total} · {week_tag()}까지 4주</a>')
        duo = verdict_hero(quote, vline, ("이번 주말", sat, ws["now_seen"], ws["now_good"], "hw-now"), (pick_name, w_pick, pk["seen"], pk["good"], "hw-best"),
                           len(ws["grid"]), ref=f'{yearplan.wk(w_best)}|{ws["good"]}|{ws["seen"]}' if near else "", snow=True, hid="duo")
        tw = (wp, quote, sat, True, "")
        rec_fold = (f'<details class="block fold recfold" id="record">\n<summary><h2 id="h-rec">10년 날씨 기록, 하루씩 '
                    f'<small>{e(wp["name"])}의 이번 주말과 {pick_name} · {e(f["name"])}의 이맘때와 제철</small></h2></summary>\n{duo}{figure}\n</details>') if swap_rows else rec_fold
    tw_data = None
    if tw:
        hero, tw_data = ten_hero(tw[1], tw[0], tw[2], sat, tw[3], tw[4])
    facts = []
    # 숫자마다 한 문장. 출처와 측정 주는 줄마다 되풀이하지 않고 구획 끝에 한 번만 적는다(휴대폰에서 같은 글이 세 번 이어져 빽빽하다는 지적, 12/23)
    # 몇 월에 가라고 말한 문장 수는 이 구획이 아니라 머리글 바로 아래 부제에 적는다(아래 lead_sub). 문장 전부는 said.html
    n_when = sum(1 for r in said if r[3]) if len(said) >= SAID_MIN else None
    # 하나: AI가 모두 추천한 곳의 이맘때와 제철 주말. 차이가 클 때만 싣는다
    if g and g[2] - g[1] >= 20:
        facts.append(f'<div><dt><span class="fl">이맘때</span> <b class="dn">{g[1]}%</b> <span class="sr">에서</span><span aria-hidden="true">→</span> '
                     f'<span class="fl">제철 주말</span> <b class="up">{g[2]}%</b></dt>'
                     f'<dd>AI {total}곳이 모두 추천한 <a href="{GR_TRAVEL}" rel="noopener">{g[0]}곳</a>에서 나들이하기 좋은 날의 비율</dd></div>')
    # 둘: 눈꽃 볼 날의 범위 (문장마다의 판정은 said.html). 말한 철과 기록이 가장 크게 벌어진 한 문장은 싣지 않는다: 캡처 맨 위 총평(capture.js topOf)이 맡는다
    if pf["snow"]:
        n_ai, n_mt, lo, hi = pf["snow"]
        cat_of = META.get("category_of") or {}
        mt = f'<a href="{e(gr_category(cat_of["mountain"]))}" rel="noopener">산 {n_mt}곳</a>' if cat_of.get("mountain") else f"산 {n_mt}곳"
        top = snow_ahead(pf, sat) if tw and tw[3] else None
        if top:
            # 듣기 줄과 같은 셈(그 주말에 간 열 번의 겨울 중 몇 번)으로: 남은 겨울의 주말을 다 보아도 가장 많은 번 수와 그 곳·주말
            where = ", ".join(f'{e(p["name"])} {yearplan.wk(w)}' for p, w in top[1][:2])
            facts.append(f'<div><dt><span class="fl">많아야</span> <b class="dn">{top[0]}번</b></dt>'
                         f'<dd>AI {n_ai}곳이 눈꽃 산행으로 추천한 {mt}, 남은 겨울 {top[2]}주말을 다 보아도 열 번의 겨울 중({where})</dd></div>')
        else:
            facts.append(f'<div><dt><b class="dn">{lo if lo == hi else f"{lo}~{hi}"}%</b></dt>'
                         f'<dd>AI {n_ai}곳이 눈꽃 산행으로 추천한 {mt}에서, 눈꽃 볼 날(눈 온 뒤 사흘 안의 맑고 추운 날)이 가장 잦던 주말에도</dd></div>')
    fnote = ""
    if facts:
        more = (f' · <a href="said.html">{len(said)}문장 전부 보기</a>' if n_when is not None else "") + \
               (f' · <a href="said.html#h-pen">{pf["said"]}문장 채점표</a>' if pf["snow"] else "")
        fnote = f'<p class="fnote"><a href="{GR_TRAVEL}" rel="noopener">GenRank.com {week_short()}</a>, 지난 10년 평균{more}</p>'
    facts_html = f'<dl class="facts">{"".join(facts)}</dl>{fnote}' if facts else ""
    headline = ('AI가 추천한 여행지, <span class="nw">그 주말의 지난 10년을</span> '
                '<span class="nw"><em>소리</em>로 들려 드립니다</span>')
    # 첫 화면의 순서: 머리글 → 듣기 줄(단추 하나) → 부제. 읽을 문단을 단추 앞에 두지 않는다
    # (11차 심사 3-3: "첫 화면에 설명 문단과 여러 구획이 먼저 놓여 바로 쓰기까지 읽을 것이 많다")
    # 부제: 이번 주 답에서 센 사실 하나(몇 월에 가라는 말이 몇 문장인가, 문장 전부는 said.html)와 펜이 하는 일. 문장이 적은 주에는 하는 일만 적는다
    if n_when is not None:
        gone = "에 <b>몇 월</b>에 가라는 말은 없었습니다" if not n_when else f" 가운데 <b>몇 월</b>에 가라고 말한 문장은 {n_when}개뿐입니다"
        # 숫자 바로 앞에 측정 주를 적는다 ("12/20 주 측정에서 AI 6곳이…"): 데이터 옆의 측정 주 (9차 심사에서 6명 중 1명이 깎은 조건)
        lead_sub = (f'<a href="{GR_TRAVEL}">{week_short()}</a>에서 AI {total}곳이 여행지마다 소개한 <a href="said.html">{len(said)}문장</a>{gone}. '
                    ).strip()
        sub_attr = f' data-said="{len(said)}" data-when="{n_when}"'
        # 이번 주 답에서 찾은 사실 하나 더: AI가 눈꽃 산행으로 권한 산마다, 이번 주말에 간 열 번의 겨울 중 눈꽃 볼 날을 만난 번 수의 범위
        sk = snow_counts(pf, sat)
        if len(sk) >= 2:
            lo, hi = sk[-1][1], sk[0][1]
            lead_sub = (f'AI가 눈꽃 산행으로 권한 산 {len(sk)}곳도 {yearplan.wk(sat)}에 간 열 번의 겨울 중 눈꽃 볼 날을 만난 겨울은 '
                        f'<b>{lo if lo == hi else f"{lo}~{hi}"}번</b>입니다. ') + lead_sub
    else:
        lead_sub, sub_attr = "AI 추천에 빠진 <b>몇 월</b>을 적고, 그 주말의 10년을 들려 드립니다. 비 온 해는 빗소리, 좋았던 해는 새소리. 한 해가 1초입니다.", ""
    blind_html, bl_data = blind_hero(ks, sat, said, total)
    ten = ""
    if blind_html:   # 이름을 가리고 고르기가 맨 위, 열 번의 그 주말은 붙여 넣는 칸 아래의 한 구획으로
        ten = (f'<details class="block fold ten" id="ten">\n<summary><h2 id="h-ten">AI가 말한 풍경, 가면 만날까 <small>그 주말에 간 열 번을 종으로 듣기</small></h2></summary>\n{hero}\n<p class="sub"{sub_attr}>{lead_sub}</p>\n</details>')
        hero = ""
    vlead = " vlead" if 'class="hearline tw' in hero else ""   # 결론 줄이 있는 주에는 머리글을 작게: 가장 큰 글씨는 결론 하나
    sub_p = f'<p class="sub"{sub_attr}>{lead_sub}</p>'   # 결론 줄이 있는 주에는 붙여 넣는 칸과 예시 아래로 내린다: 첫 화면에 칸이 들어오게
    body = f"""
{f'<section class="lead blead">{blind_html}</section>' if blind_html else f"""<section class="lead{vlead}">
<h1><label for="ans">{headline}</label></h1>
{hero}
{"" if vlead else sub_p}
</section>"""}
<details class="fall" id="reply">
<summary><h2>받은 AI 답에 갈 날짜 달기 <small>글을 붙여 넣거나 캡처 올리기</small></h2></summary>
<section class="paste" id="paste" aria-label="받은 AI 답 붙여 넣기">
<p class="mine">받은 답이 없다면 <button class="lnk" id="ans-ex">실제 AI 답으로 해 보기</button></p>
<div class="inrow"><textarea id="ans" name="ans" aria-label="받은 AI 답" autocomplete="off" placeholder="받은 답 붙여 넣기…"></textarea><button class="btn ghost" id="cap-go">캡처 올리기</button></div>
{ex_block}
{sub_p if vlead else ""}
<button class="btn ghost" id="ans-go" hidden>제철 주말 찾기</button>
<input type="file" id="cap-file" accept="image/*" hidden>
<p class="status" id="ans-msg" role="status" aria-live="polite"></p>
<p class="status" id="cap-msg" role="status" aria-live="polite"></p>
<figure class="capfig" id="cap-out" hidden>
<canvas id="cap-canvas" role="img" aria-label="빨간 펜으로 고친 캡처"></canvas>
<figcaption id="cap-cap"></figcaption>
<p class="pact" aria-live="polite"><button type="button" class="btn" id="cap-save">고친 캡처 저장</button><button type="button" class="btn ghost" id="cap-share">고친 캡처 보내기</button><button type="button" class="btn ghost" id="cap-pin" hidden>날짜를 내 달력에 담기</button></p>
</figure>
<div class="anno" id="ans-anno" hidden>
<h3 class="annoh" id="h-anno">받은 답 그대로, 여행지 이름 뒤에 제철 주말을 끼워 넣었습니다</h3>
<blockquote id="ans-text" tabindex="0" aria-labelledby="h-anno"></blockquote>
<p class="annos" id="ans-sum"></p>
<p class="annos" id="ans-ai"></p>
<p class="pact" aria-live="polite"><button type="button" class="btn" id="ans-copy">날짜 붙인 답 복사</button><button type="button" class="btn ghost" id="ans-ask">AI에게 되물을 문장 복사</button></p>
</div>
<ol class="found" id="ans-list"></ol>
<p class="hint" id="back-why">캡처는 이 기기에서만 읽습니다.<span class="pconly"> ChatGPT·Claude·Gemini·네이버 AI의 휴대폰·PC 캡처를 읽고, PC는 복사한 캡처를 Ctrl+V로 붙이거나 끌어다 놓아도 됩니다.</span></p>
</section>
</details>
<p class="status outst" id="status" role="status" aria-live="polite"></p>
<p class="backline" id="back" hidden></p>
{weekline}
<details class="fall" id="more">
<summary><h2>10년 기록, 여행 달력, 연휴 <small>접어 둔 여덟 구획 펼치기</small></h2></summary>
<div class="folds">
{ten}
<details class="block fold evid" id="why">
<summary><h2 id="h-why">이번 주 AI 답에 빨간 펜을 대 보니 <small>말한 것과 기록이 얼마나 다른가</small></h2></summary>
{facts_html}{swap}{ex_sample}
</details>
{rec_fold}
{since_section(places, sat)}
{news}
{holiday_section(places)}
<details class="block cal fold" id="cal">
<summary><h2 id="h-cal">{e(cal_name)} <small>한 달에 한 곳 · 내 캘린더에 넣기</small></h2></summary>
<p class="hint">AI 2곳 이상이 추천한 곳 중 그 달이 제철인 곳입니다. 띠는 다음 주부터 1년이고, 진할수록 지난 10년에 좋은 날이 많았던 때, 테두리 친 칸이 고른 주말입니다. AI 추천은 <a href="{GR_TRAVEL}" rel="noopener">GenRank.com</a> {e(str(META.get("week")))} 주 측정.</p>
<div class="calbar"><label>출발<select id="corigin" name="corigin">{opts}</select></label><label>범위<select id="crange" name="crange">{crange_opts}</select></label></div>
<p class="status" id="cal-msg" role="status" aria-live="polite"></p>
<ol class="months" id="months">{months_html}</ol>
<div class="acts calacts"><button type="button" class="btn" id="cal-ics">이 달력을 내 캘린더에 넣기</button><button type="button" class="btn ghost" id="cal-share">같이 갈 사람에게 보내기</button><button type="button" class="btn ghost" id="cal-reset" hidden>처음 달력으로 되돌리기</button></div>
<p class="hint">캘린더에 넣으면 떠나기 전날인 금요일 저녁 8시에 알림이 오고, 누르면 그 주말의 실제 예보가 열립니다. 비가 온다면 가까운 다른 곳도 함께 보여 드립니다.</p>
{yfact_html}
{top_html}
<h3 class="yfh">달별로 보기</h3><p class="mlinks">{"".join(f'<a href="m/{m}.html">{m}월</a>' for m in range(1, 13))}</p>
</details>
<details class="block fold" id="questions">
<summary><h2 id="h-q">질문별로 보기 <small>AI에게 매주 묻는 질문 {n_questions}개와 실제 답</small></h2></summary>
{srcs if swap_rows else ""}
<ul class="qlist">{question_links(places)}</ul>
</details>
</div>
</details>"""
    # 설명은 짧게: 첫 HTML 5,000자 안에 예시 줄의 GenRank.com 질문 링크가 끝까지 들어가야 한다 (check_site.py 가 지킨다)
    page = page_of("home", "이름을 가린 여행지 두 곳을 소리로 고른 뒤 AI 추천 수를 봅니다. 추천 수를 알기 전과 안 뒤, 내 선택은 몇 번 달라질까요?",
                   body, cal=cal_name, data_json=data_script(places, sat, sun, tw_data, bl_data))
    # 예시 줄의 GenRank.com 링크(곳마다의 장소 쪽, 끝의 질문 쪽)는 첫 HTML 5,000자 안에서 끝나야 한다.
    # 새 측정 주에 이름이 길어져 밀리면 한 곳을 덜어 다시 짓는다 (두 곳으로도 넘치면 check_site.py 가 배포를 멈춘다)
    if ex_n > 2 and ex_links_end(page) > EX_LINK_BUDGET:
        return index_page(places, sat, sun, ex_n - 1, said_line)
    # 두 곳으로도 넘치면 듣기 줄에서 AI 답 인용을 빼고 곳 이름만 적는 줄로 다시 짓는다
    if said_line and ex_links_end(page) > EX_LINK_BUDGET:
        return index_page(places, sat, sun, ex_n, False)
    return page


def weekend_page(places, sat, sun):
    """떠나기 전 확인: 이번 주말 예보로 다시 본 AI 추천지. 가기 좋은 곳 · 피할 곳(대신 갈 곳과 제철 주말) · 눈꽃 · 실내, 지도, 지켜보기, 금요일 알림.
    서울 출발 토요일 목록을 첫 HTML 에 넣고, 출발지·날·거리·테마를 바꾸면 app.js 가 같은 규칙으로 다시 그린다."""
    total = len(META.get("models", [])) or 6
    good, avoid, snow, indoor = pick(places, ORIGINS["서울"], "sat", "all", "day")
    lis = lambda rows, kind: "".join(row(p, d, "sat", total, kind) for p, d in rows)  # noqa: E731
    n_korea = sum(1 for p in places if p.get("korea") and p["w"])
    f = weekend_fact(places)
    items = fact_items(f, total)
    fact = ""
    if items:
        fact = ('<section class="fact" id="fact" aria-label="이번 주 발견"><h2 class="lbl">이번 주 발견 '
                f'<small>{e(ko_day(sat))}–{e(ko_day(sun))} 예보 × GenRank.com {e(str(META.get("week")))} 주 측정</small></h2><ul>'
                + f"<li>{items[0]}</li></ul>"
                + (f'<details><summary>이번 주 발견 {len(items) - 1}개 더</summary><ul>'
                   + "".join(f"<li>{i}</li>" for i in items[1:]) + "</ul></details>" if len(items) > 1 else "")
                + '<button type="button" class="widen" id="share-fact">이 발견 보내기</button></section>')
    opts = "".join(f'<option value="{e(c)}"{" selected" if c == "서울" else ""}>{e(c)}</option>' for c in ORIGINS)
    theme_btns = '<button type="button" class="chip on" data-theme="all" aria-pressed="true">전체</button>' + "".join(
        f'<button type="button" class="chip" data-theme="{t}" aria-pressed="false">{e(n)}</button>'
        for t, n in THEME_NAME.items() if t != "indoor")
    range_opts = "".join(f'<option value="{k}"{" selected" if k == "day" else ""}>{e(v[0])}</option>' for k, v in RANGES.items())
    body = f"""
<nav class="crumb"><a href="index.html">여행 달력</a> › 떠나기 전 확인</nav>
<section class="lead">
<h1>이번 주말에 떠난다면 <span class="nw">{e(ko_day(sat))}–{e(ko_day(sun))} 예보로</span> 다시 본 AI 추천지</h1>
<p class="sub">제철 주말이 아니어도 떠나야 하는 주말이 있습니다. AI가 추천한 국내 여행지 {n_korea}곳을 이번 주말 예보로 다시 보고, 피할 곳에는 가까운 <b>대신 갈 곳</b>과 그곳의 <b>제철 주말</b>을 붙였습니다.</p>
</section>
{fact}
<section class="controls" id="controls" aria-label="조건 고르기">
<div class="og"><label>출발<select id="origin" name="origin">{opts}</select></label><button type="button" id="geo" class="ghost">내 위치</button></div>
<div class="seg" role="group" aria-label="날"><button type="button" class="on" data-day="sat" aria-pressed="true">{e(ko_day(sat))}</button><button type="button" data-day="sun" aria-pressed="false">{e(ko_day(sun))}</button></div>
<label class="og">거리<select id="range" name="range">{range_opts}</select></label>
<div class="viewbar" role="group" aria-label="보기 방식"><button type="button" class="on" data-view="list" aria-pressed="true">목록</button><button type="button" data-view="map" aria-pressed="false">지도</button></div>
<div class="chips" role="group" aria-label="테마">{theme_btns}</div>
<p class="status" id="status" role="status" aria-live="polite"></p>
<p class="sr" id="count" aria-live="polite"></p>
</section>
<nav class="jump" id="jump" aria-label="이번 주 판 바로가기"><a class="cond" href="#controls"><span id="cond">서울 · {e(ko_day(sat))} · {e(RANGES["day"][0])}</span><u>조건 바꾸기</u></a>
<span class="jl"><a class="good" href="#s-good">좋음 <b id="n-good">{len(good)}</b></a><a class="bad" href="#s-avoid">피하세요 <b id="n-avoid">{len(avoid)}</b></a><a class="snow" href="#s-snow">눈꽃 <b id="n-snow">{len(snow)}</b></a><a href="#s-indoor">실내 <b id="n-indoor">{len(indoor)}</b></a></span></nav>
<section class="block mapwrap" id="mapwrap" hidden aria-label="지도"><div id="map" class="loading"></div>
<p class="legend"><span class="nw"><i class="lg good"></i>가기 좋음</span> <span class="nw"><i class="lg meh"></i>애매</span> <span class="nw"><i class="lg bad"></i>피하세요</span> <span class="nw"><i class="lg snow"></i>파란 테두리: 눈꽃 남은 곳</span> <span class="nw">원 크기: 추천한 AI 수</span></p></section>
<section class="block watch" id="s-watch" hidden aria-labelledby="h-watch"><h2 id="h-watch">지켜보는 곳의 이번 주말</h2>
<p class="hint">장소 옆 '지켜보기'로 고른 곳. 이 기기에만 저장되고, 금요일 알림 링크에도 담깁니다.</p><ol class="wlist" id="watch"></ol></section>
<div id="results">
<section class="block" id="s-good"><h2 id="h-good">서울에서 토요일에 가기 좋은 곳</h2><p class="hint">AI 여러 곳이 추천했고 예보도 괜찮은 순서 · AI 답은 <a href="{GR_TRAVEL}" rel="noopener">GenRank.com</a> {e(str(META.get("week")))} 주 측정</p>
<ol class="rows" id="good">{lis(good, "good") or f'<li class="empty">{NOTICES["empty"]["good"]}</li>'}</ol></section>
<section class="block" id="s-avoid"><h2>AI는 추천했지만 이번엔 피하세요</h2><p class="hint">AI 2곳 이상이 추천했지만 그날 예보가 나쁜 곳. 이유와 AI 답 원문</p>
<ol class="rows" id="avoid">{lis(avoid, "avoid") or f'<li class="empty">{NOTICES["empty"]["avoid"]}</li>'}</ol></section>
<section class="block" id="s-snow"><h2>지금 가면 눈꽃이 남아 있을 곳</h2><p class="hint">산·국립공원·산사 중 최근 사흘 눈 1cm 이상, 주말 낮에도 영하권</p>
<ol class="rows" id="snow">{lis(snow, "snow") or f'<li class="empty">{NOTICES["empty"]["snow"]}</li>'}</ol></section>
<section class="block" id="s-indoor"><h2>비·눈 오면 대신: AI가 추천한 실내 명소</h2>
<ol class="rows" id="indoor">{lis(indoor, "indoor") or f'<li class="empty">{NOTICES["empty"]["indoor"]}</li>'}</ol></section>
</div>
<section class="block remind"><h2>금요일 저녁마다 이 판을 받아 보세요</h2>
<p>가고 싶은 곳은 '지켜보기'로 모아 두세요. 매주 금요일 오후 8시, 휴대폰 캘린더 알림을 누르면 내 출발지와 지켜보는 곳의 그 주말 판정이 맨 위에 열립니다. 예보는 매일 아침 6시, AI 답은 매주 새 측정으로 바뀝니다.</p>
<button type="button" class="btn" id="remind">캘린더에 금요일 알림 넣기</button></section>
"""
    return page_of("weekend", f"AI {total}곳이 추천한 국내 여행지 {n_korea}곳의 {ko_day(sat)}–{ko_day(sun)} 예보. 가기 좋은 곳, AI는 추천했지만 피할 곳과 "
                   f"가까운 대신 갈 곳, 눈꽃이 남은 산, 비 오면 갈 실내 명소를 출발지와 거리로 골라 봅니다.",
                   body, day=yearplan.wk(sat), data_json=data_script(places, sat, sun))


def ks_all(places):
    return [p for p in places if p.get("korea") and p["w"]]


def gap_fact(ks, total):
    """AI가 모두 추천한 야외 장소의 이맘때와 가장 좋은 주말: (몇 곳, 이맘때 좋은 날 평균 %, 가장 좋은 주말 평균 %) 또는 None"""
    every = [p for p in ks if p["ai_count"] >= total and p.get("o")]
    if len(every) < 5:
        return None
    return (len(every), round(sum(p["o"]["now"] for p in every) / len(every)),
            round(sum(max(p["o"]["pct"]) for p in every) / len(every)))


def year_fact(ks, total, gap=True):
    """10년 기록에서 나온 발견: 이맘때와 가장 좋은 주말의 차이, 가장 좋은 주말이 겹치는 때, 눈꽃이 잦은 때, AI가 '언제'를 말한 비율.
    gap=False 면 첫 줄(근거 구획에 이미 적은 것)을 뺀다."""
    out = []
    nb = lambda t: f'<span class="nb">{e(t)}</span>'  # noqa: E731  날짜가 줄 끝에서 둘로 갈리지 않게
    g = gap_fact(ks, total) if gap else None
    if g:
        out.append(f'AI {total}곳이 모두 추천한 야외 {g[0]}곳, 지난 10년 이맘때는 나들이하기 좋은 날이 <b>평균 {g[1]}%</b>였습니다. '
                   f'같은 곳을 저마다 제철 주말에 가면 <b>평균 {g[2]}%</b>입니다.')
    multi = [p for p in ks if p["ai_count"] >= 2 and p.get("o")]
    if len(multi) >= 5:
        cnt = {}
        for p in multi:
            cnt[p["o"]["day"]] = cnt.get(p["o"]["day"], 0) + 1
        d, n = max(cnt.items(), key=lambda kv: (kv[1], kv[0]))
        out.append(f'AI 2곳 이상이 추천한 야외 {len(multi)}곳 가운데 <b>{n}곳의 제철 주말이 {nb(yearplan.wk(date.fromisoformat(d)))}</b>로 겹칩니다. '
                   f'그 주말은 붐빌 수 있으니 먼저 잡아 두세요.')
    snowy = sorted((p for p in ks if p.get("o") and p["o"].get("snow")), key=lambda p: -p["ai_count"])
    peak = {p["name"]: date.fromisoformat(p["o"]["snow"]["day"]) for p in snowy}
    late = [p for p in snowy if peak[p["name"]].month != 1]
    if len(snowy) >= 5 and len(late) * 2 >= len(snowy):
        pick = late[:1] + [p for p in late[1:] if peak[p["name"]].month != peak[late[0]["name"]].month][:1]
        out.append(f'눈꽃 기록을 센 산 {len(snowy)}곳(눈꽃 산행을 물은 질문의 답에 나온 산 포함) 중 <b>눈꽃을 볼 수 있는 날이 1월에 가장 많았던 곳은 {len(snowy) - len(late)}곳</b>입니다. '
                   f'가장 많았던 주말은 {", ".join(nb(p["name"] + " " + yearplan.wk(peak[p["name"]])) for p in pick)}처럼 산마다 다릅니다.')
    # 날씨를 타는 야외 장소(위의 두 줄과 같은 곳)를 소개한 문장만 센다. 문장 전부는 said.html 에 있다 (said_rows 를 함께 쓴다)
    rows = said_rows(ks)
    if len(rows) >= SAID_MIN:
        season, month, dated = (sum(1 for r in rows if r[k]) for k in (2, 3, 4))
        if not month:
            tail = "<b>몇 월인지 말한 문장은 하나도 없습니다.</b>"
        elif not dated:
            tail = f"<b>몇 월인지까지 말한 문장은 {month}개</b>이고, 어느 주말인지 말한 문장은 없습니다."
        else:
            tail = f"<b>몇 월인지까지 말한 문장은 {month}개</b>, 날짜나 몇째 주까지 말한 문장은 {dated}개입니다."
        out.append(f'AI 답에서 이 야외 여행지들을 소개한 문장 {len(rows)}개 중 계절이나 볼거리의 철을 말한 문장은 '
                   f'<b>{round(100 * season / len(rows))}%({season}개)</b>입니다. {tail} '
                   f'<a href="said.html">문장 {len(rows)}개를 모두 보기</a>')
    return out


# '언제'를 말한 문장: 몇 월, 계절, 그 계절의 볼거리
MONTH_WORD = redpen.MONTH_WORD   # 해가 붙은 달("2026년 7월 등재")은 세지 않는다
DATE_WORD = re.compile(r"\d{1,2}\s*월\s*\d{1,2}\s*일|\d{1,2}\s*월\s*(?:초|중|하)순|(?:첫|둘|셋|넷|마지막)\s*째?\s*주(?:말|간|쯤|에|의|는|가|를|까지|부터|[\s,.)]|$)")
TIME_WORD = re.compile(r"\d{1,2}\s*월|봄(?!래)|여름|가을|겨울|사계절|단풍|벚꽃|철쭉|진달래|유채|수국|억새|눈꽃|설경|상고대|피서|해수욕을")


SAID_MIN = 50   # 문장이 이보다 적으면 비율을 말하지 않는다


def said_rows(ks):
    """'언제'를 말했는지 세는 문장: AI 2곳 이상이 추천하고 10년 기록이 있는 국내 야외 장소를 소개한 문장(장소 이름만 적거나 늘어놓은 답은 뺌, names_only).
    [(장소, 인용, 계절·볼거리의 철을 말했나, 몇 월을 말했나, 날짜나 몇째 주까지 말했나)]. 첫 화면의 문장(year_fact)과 said.html 이 함께 쓴다.
    한 문장이 두 곳을 함께 소개하면 곳마다 한 번씩 센다."""
    multi = [p for p in ks if p["ai_count"] >= 2 and p.get("o")]
    return [(p, q, bool(TIME_WORD.search(q["text"])), bool(MONTH_WORD.search(q["text"])), bool(DATE_WORD.search(q["text"])))
            for p in multi for q in p.get("quotes") or [] if not names_only(q["text"], p["name"])]


def pen_checks(rows, sat):
    """said_rows 의 문장마다 빨간 펜 판정(redpen.check): AI가 말한 철을 그곳의 10년 기록과 맞춰 본 것. 철을 말하지 않은 문장은 None.
    화면에서 캡처 위에 적는 것(static/capture.js)과 같은 규칙이다."""
    sats = climate.saturdays(sat)
    out = []
    for p, q, season, *_ in rows:
        if not season:
            out.append(None)
            continue
        o = p["o"]
        s, e_ = redpen.name_span(q["text"], (p["name"], base_name(p["name"])))
        out.append(redpen.check(q["text"], s, e_, o["pct"], (o.get("snow") or {}).get("pct"), sats, beach="beach" in (p.get("themes") or [])))
    return out


def pen_facts(rows, checks):
    """빨간 펜 판정에서 뽑은 숫자: 맞춰 본 문장 수와 갈래, 눈꽃 볼 날의 범위, 말한 철과 기록이 가장 크게 어긋난 문장.
    {"said": 철을 말한 문장, "t": 갈래별 수, "graded": 맞춰 본 문장, "snow": (AI 수, 산 수, 최저 %, 최고 %) 또는 None,
     "diff": 다른 철인 문장 [(장소, 인용, 판정)…], "gap": 다른 철과 볼거리의 철을 함께, 말한 철의 주말 평균과 제철 주말의 차이가 큰 순,
     "snowq": 눈꽃을 말한 문장 [(장소, 인용, 판정)…]}"""
    done = [(r, c) for r, c in zip(rows, checks) if c]
    t = redpen.tally(c for _, c in done)
    snow = [(r, c) for r, c in done if c["kind"] == "snow"]
    by_place = {}
    for r, c in snow:
        by_place[r[0]["slug"]] = c["pct"]
    diff = sorted(((r[0], r[1], c) for r, c in done if c["kind"] == "diff"), key=lambda x: x[2]["avg"] - x[2]["pct"])
    gap = sorted(((r[0], r[1], c) for r, c in done if c["kind"] in ("diff", "sight")), key=lambda x: x[2]["avg"] - x[2]["pct"])
    # 눈꽃을 말한 문장: 추천한 AI가 많은 곳부터, 볼 날이 잦은 곳부터 (듣기 줄에 올릴 문장을 고를 때 쓴다, snow_hear)
    snowq = sorted(((r[0], r[1], c) for r, c in snow), key=lambda x: (-x[0]["ai_count"], -x[2]["pct"], x[0]["name"], len(x[1]["text"]), x[1]["model"]))
    return {"said": len(done), "t": t, "graded": len(done) - t["none"],
            "snow": (len({r[1]["model"] for r, _ in snow}), len(by_place), min(by_place.values()), max(by_place.values())) if by_place else None,
            "diff": diff, "gap": gap, "snowq": snowq}


def left_out(p, q):
    """문장을 세지 않은 까닭 (said_rows 의 조건을 그대로 말로). 센 문장이면 None."""
    if not p.get("korea"):
        return "위치를 찾지 못해 날씨 기록을 붙이지 않은 곳" if p.get("lat") is None else "국외"
    if not p.get("o"):
        return "실내이거나 날씨 기록을 붙이지 않는 곳"
    if p["ai_count"] < 2:
        return "AI 1곳만 추천한 곳"
    if names_only(q["text"], p["name"]):
        return "이름만 적은 답"
    return None


def mark_when(text):
    """문장에서 '언제'를 말한 낱말(TIME_WORD)에 표시를 한다."""
    out, at = [], 0
    for m in TIME_WORD.finditer(text):
        out.append(e(text[at:m.start()]) + f"<mark>{e(m.group(0))}</mark>")
        at = m.end()
    return "".join(out) + e(text[at:])


PEN_TAG = {"same": "기록과 같은 철 ○", "diff": "기록과 다른 철", "sight": "볼거리의 철", "snow": "눈꽃"}


def pen_note(c):
    """판정 하나를 한 줄로: 문장 아래에 빨간 글씨로 적는다."""
    if not c or not c["kind"]:
        return ""
    wk = yearplan.wk
    if c["kind"] == "snow":
        return f'눈꽃 볼 날이 가장 잦았던 주말 {wk(c["day"])}에도 {c["pct"]}%'
    if c["kind"] == "same" and c.get("near"):
        return (f'{c["season"]}에 가장 좋았던 {wk(c["in_day"])}이 {c["in_pct"]}%로, 한 해의 제철 주말 {wk(c["day"])} {c["pct"]}%와 '
                f'{redpen.NEAR}%p 안이라 같은 철로 봄')
    if c["kind"] == "same":
        return f'{c["season"]} 안에 제철 주말 {wk(c["day"])} · 좋은 날 {c["pct"]}%'
    if c["kind"] == "sight":
        return (f'{c["season"]} 주말 평균 좋은 날 {c["avg"]}%, 그중 가장 좋았던 {wk(c["in_day"])}이 {c["in_pct"]}% '
                f'(한 해로는 {wk(c["day"])} {c["pct"]}%)')
    return (f'{c["season"]} 주말 평균 좋은 날 {c["avg"]}%, 그중 가장 좋았던 {wk(c["in_day"])}이 {c["in_pct"]}% · '
            f'기록의 제철은 {c["rec"]}, {wk(c["day"])} {c["pct"]}%')


def said_btns(p, c):
    """채점한 문장 아래의 듣기 단추: AI가 말한 철 안에서 가장 좋았던 주말의 10년과 기록의 제철 주말의 10년(눈꽃을 말한 문장은 눈꽃 볼 날).
    문장이 말한 철(GenRank.com 답 원문)이 무엇을 들려줄지를 정한다."""
    o, wk, name = p["o"], yearplan.wk, p["name"]
    if c["kind"] == "snow":
        return (f'<span class="hearline sl">{hear_btn(o["snow"]["grid"], f"{name} 눈꽃 {wk(c["day"])} 무렵", label=f"▶ 눈꽃 {wk(c["day"])}의 10년", cls="hear said")}</span>'
                if o.get("snow") else "")
    best = hear_btn(o["grid"], f'{name} 기록의 제철 {wk(c["day"])} 무렵', label=f'▶ 기록의 제철 {wk(c["day"])}', cls="hear said")
    x = climate.weekend(p, c["in_day"]) if c.get("si") is not None and c["si"] != c["i"] else None
    said = hear_btn(x["grid"], f'{name} AI가 말한 {c["season"]} {wk(c["in_day"])} 무렵', label=f'▶ AI가 말한 {c["season"]} {wk(c["in_day"])}', cls="hear said") if x else ""
    return f'<span class="hearline sl">{said}{best}</span>'


def said_page(places, sat):
    """근거 쪽: AI가 국내 야외 여행지를 소개한 문장 전부와, 문장마다 '언제'를 말했는지, 철을 말한 문장은 10년 기록과 맞춰 본 빨간 펜 판정."""
    total = len(META.get("models", [])) or 6
    week = e(str(META.get("week") or ""))
    rows = said_rows(ks_all(places))
    checks = pen_checks(rows, sat)
    pen_of = {(r[0]["slug"], id(r[1])): c for r, c in zip(rows, checks)}
    pf = pen_facts(rows, checks)
    # 같은 장소들의 답 가운데 이름만 적거나 늘어놓아 세지 않은 줄 수 (규칙 설명에 함께 적는다)
    n_bare = sum(1 for p in ks_all(places) if p["ai_count"] >= 2 and p.get("o") for q in p.get("quotes") or [] if names_only(q["text"], p["name"]))
    n_season, n_month, n_dated = (sum(1 for r in rows if r[k]) for k in (2, 3, 4))
    uniq = len({q["text"] for _, q, *_ in rows})
    by_place = {}
    for r in rows:
        by_place.setdefault(r[0]["slug"], []).append(r)
    order = sorted(by_place.values(), key=lambda rs: (-rs[0][0]["ai_count"], rs[0][0]["name"]))

    models = list(dict.fromkeys(ko_model(m) for m in META.get("models", []))) or sorted({r[1]["model"] for r in rows})
    tally = ""
    for m in models:
        mine = [r for r in rows if r[1]["model"] == m]
        tally += (f'<tr><th scope="row">{e(m)}</th><td>{len(mine)}</td><td>{sum(1 for r in mine if r[2])}</td>'
                  f'<td>{sum(1 for r in mine if r[3])}</td><td>{sum(1 for r in mine if r[4])}</td></tr>')
    tally += (f'<tr class="sum"><th scope="row">모두</th><td>{len(rows)}</td><td>{n_season}</td><td>{n_month}</td><td>{n_dated}</td></tr>')

    # 보이는 것과 들리는 것: 첫 화면의 "소개한 문장 중 들리는 것 0개"의 근거 (세는 낱말은 blind.py 의 SEEN · HEARD · QUIET)
    sense = lambda rs: "".join(f"<td>{n}</td>" for n in blind.said_words(rs))  # noqa: E731
    sense_tally = "".join(f'<tr><th scope="row">{e(m)}</th>{sense([r for r in rows if r[1]["model"] == m])}</tr>' for m in models)
    sense_tally += f'<tr class="sum"><th scope="row">모두</th>{sense(rows)}</tr>'
    n_uniq, n_seen, n_heard, n_quiet = blind.said_words(rows)

    def li(r):
        p, q, season, month, dated = r
        c = pen_of.get((p["slug"], id(q)))
        kind = (c or {}).get("kind")
        tag = "날짜까지 말함" if dated else "몇 월을 말함" if month else "철을 말함" if season else "언제는 없음"
        pen = f' <span class="tag pen {kind}">{PEN_TAG[kind]}</span><span class="penn">{e(pen_note(c))}</span>' if kind else ""
        return (f'<li><q>{mark_when(q["text"])}</q> <cite>{e(q["model"])} · <a href="{qurl(q["question_slug"])}">{e(q["question"])}</a> · '
                f'<a class="src" href="{e(gr_question(q["question_slug"]))}" rel="noopener">GenRank.com 원문</a></cite> '
                f'<span class="tag{" on" if season else ""}">{tag}</span>{pen}</li>')

    # 빨간 펜 채점표: AI마다 철을 말한 문장을 10년 기록과 맞춰 본 결과
    pen_tally = ""
    for m in models:
        mine = redpen.tally(c for r, c in zip(rows, checks) if c and r[1]["model"] == m)
        n_m = sum(mine.values())
        pen_tally += (f'<tr><th scope="row">{e(m)}</th><td>{n_m}</td><td>{mine["same"]}</td><td>{mine["diff"]}</td>'
                      f'<td>{mine["sight"]}</td><td>{mine["snow"]}</td><td>{mine["none"]}</td></tr>')
    t = pf["t"]
    pen_tally += (f'<tr class="sum"><th scope="row">모두</th><td>{pf["said"]}</td><td>{t["same"]}</td><td>{t["diff"]}</td>'
                  f'<td>{t["sight"]}</td><td>{t["snow"]}</td><td>{t["none"]}</td></tr>')

    def case(p, q, c):
        return (f'<li><q>{mark_when(q["text"])}</q> <cite>{e(q["model"])} · <a href="{purl(p["slug"])}">{e(p["name"])}</a> · '
                f'<a class="src" href="{e(gr_question(q["question_slug"]))}" rel="noopener">GenRank.com 원문</a></cite> '
                f'<span class="penn">{e(pen_note(c))}</span>{said_btns(p, c)}</li>')

    snow_rows = sorted(((r[0], r[1], c) for r, c in zip(rows, checks) if c and c["kind"] == "snow"), key=lambda x: (-x[2]["pct"], x[0]["name"]))
    cases = "".join(case(*x) for x in pf["gap"]) + "".join(case(*x) for x in snow_rows)
    snow_say = ""
    if pf["snow"]:
        n_ai, n_mt, lo, hi = pf["snow"]
        snow_say = (f' 눈꽃 산행으로 AI {n_ai}곳이 추천한 산 {n_mt}곳은, 눈꽃 볼 날이 가장 잦았던 주말에도 그런 날이 '
                    f'<b>{lo if lo == hi else f"{lo}~{hi}"}%</b>였습니다.')
    pen_html = ""
    if pf["said"]:
        pen_html = f"""<section class="block" aria-labelledby="h-pen">
<h2 id="h-pen">철을 말한 문장 {pf["said"]}개에 빨간 펜을 대 보면 <small>10년 기록과 맞춰 본 것</small></h2>
<p>AI가 말한 철 안에 그곳의 제철 주말이 있던 문장은 <b>{t["same"]}개</b>, 기록의 제철이 다른 철이던 문장은 <b>{t["diff"]}개</b>, 꽃·단풍·계곡·여름 바다처럼 볼거리가 철을 정해 고치지 않은 문장은 {t["sight"]}개, 눈꽃을 말한 문장은 {t["snow"]}개입니다.{snow_say} 첫 화면에 AI 답 캡처를 올리면 같은 규칙으로 그 그림 위에 적어 드립니다.</p>
<div class="tw"><table class="tally"><caption class="sr">AI마다 철을 말한 문장을 10년 기록과 맞춰 본 결과</caption>
<thead><tr><th scope="col">AI</th><th scope="col">철을 말함</th><th scope="col">같은 철</th><th scope="col">다른 철</th><th scope="col">볼거리의 철</th><th scope="col">눈꽃</th><th scope="col">맞춰 보지 않음</th></tr></thead>
<tbody>{pen_tally}</tbody></table></div>
<p class="hint">맞추는 규칙: 문장이 말한 철(봄 3~5월, 여름 6~8월, 가을 9~11월, 단풍은 10~11월) 안에 그곳의 제철 주말(지난 10년에 좋은 날이 가장 많았던 주말)이 있으면 같은 철입니다. 철이 달라도 문장이 꽃·단풍·계곡·물놀이·피서·축제 같은 볼거리를 말하거나 여름 바다이면 고치지 않고 그 철 안에서 가장 좋았던 주말과 비율만 적습니다(볼거리의 철). 눈꽃·설경·상고대·겨울 산행을 말한 문장은 눈 온 뒤 사흘 안의 맑고 추운 날이 가장 잦았던 주말과 그 비율을 적습니다. 사계절이라고 했거나 두 철을 함께 말한 문장, 겨울을 말했지만 눈꽃 기록을 세지 않는 곳은 맞춰 보지 않았습니다. 규칙은 <a href="{REPO}/blob/main/scripts/redpen.py" rel="noopener">scripts/redpen.py</a>에 있고, 화면의 빨간 펜(<a href="{REPO}/blob/main/static/capture.js" rel="noopener">static/capture.js</a>)이 같은 규칙을 씁니다.</p>
{f'<ul class="saidl pencases">{cases}</ul>' if cases else ""}
</section>"""

    def block(rs):
        p = rs[0][0]
        o = p["o"]
        best = (f'<span class="rc">10년 기록의 제철 주말 <b>{yearplan.wk(date.fromisoformat(o["day"]))}</b> 무렵 · '
                f'{e(climate.SPAN_WORD[o["kind"]])} {o["pct"][o["best"]]}%</span>')
        return (f'<li><h3><a href="{purl(p["slug"])}">{e(p["name"])}</a> <small>AI {total}곳 중 {p["ai_count"]}곳 추천</small></h3>'
                f'{best}<ul>{"".join(li(r) for r in rs)}</ul></li>')

    # 세지 않은 문장까지 넓혀: 이번 주 답 전체에서 몇 월을 말한 문장은 어디에 있었나
    every = [(p, q) for p in places for q in p.get("quotes") or []]
    monthed = [(p, q, left_out(p, q)) for p, q in every if MONTH_WORD.search(q["text"])]
    why = {}
    for _, _, w in monthed:
        why[w or "위에서 센 문장"] = why.get(w or "위에서 센 문장", 0) + 1
    seen, wide = set(), ""
    for p, q, w in monthed:
        if (q["text"], w) in seen:
            continue
        seen.add((q["text"], w))
        wide += (f'<li><q>{mark_when(q["text"])}</q> <cite>{e(q["model"])} · {e(p["name"])} · '
                 f'<a class="src" href="{e(gr_question(q["question_slug"]))}" rel="noopener">GenRank.com 원문</a></cite> '
                 f'<span class="tag">{e(w or "위에서 센 문장")}</span></li>')
    wide_sum = ", ".join(f"{k} {v}개" for k, v in sorted(why.items(), key=lambda kv: -kv[1]))
    wide_html = (f'<p>이번 주 AI 답에 나온 모든 곳의 문장 {len(every):,}개로 넓혀도 몇 월을 말한 문장은 <b>{len(monthed)}개</b>입니다 ({e(wide_sum)}). '
                 f'같은 문장이 두 곳에 걸리면 아래에는 한 번만 적었습니다.</p><ul class="saidl">{wide}</ul>' if monthed else
                 f'<p>이번 주 AI 답에 나온 모든 곳의 문장 {len(every):,}개로 넓혀도 몇 월을 말한 문장은 없습니다.</p>')

    if rows:
        head = (f'AI가 국내 야외 여행지를 소개한 문장 {len(rows)}개, 몇\u00a0월에 가라는 문장은 <em>{n_month}개</em>' if not n_month else
                f'AI가 국내 야외 여행지를 소개한 문장 {len(rows)}개 중 몇\u00a0월을 말한 문장은 <em>{n_month}개</em>')
        share = f"{round(100 * n_season / len(rows))}%"
        body_list = f'<ol class="said">{"".join(block(rs) for rs in order)}</ol>'
    else:
        head, share = "AI가 국내 야외 여행지를 소개한 문장을 이번 주에는 찾지 못했습니다", "0%"
        body_list = f'<p class="muted">{NOTICES["empty"]["quote"]}</p>'
    body = f"""<section class="lead">
<h1>{head}</h1>
<p class="sub"><a href="{GR}" rel="noopener">GenRank.com</a>이 {week} 주에 AI {total}곳에 같은 질문을 해 모은 답에서, AI 2곳 이상이 추천한 국내 야외 여행지 {len(by_place)}곳을 소개한 문장을 모두 옮겼습니다. 계절이나 볼거리의 철을 말한 문장은 {n_season}개({share})이고, 그 낱말에 표시를 했습니다. 장소마다 지난 10년 관측 기록으로 찾은 제철 주말을 나란히 적었습니다.</p>
</section>
<section class="block" aria-labelledby="h-sense">
<h2 id="h-sense">서로 다른 {n_uniq}문장 중 보이는 것을 말한 문장 {n_seen}개, 들리는 것을 말한 문장 {n_heard}개 <small>{week} 주 측정</small></h2>
<p>AI는 여행지를 볼거리로 소개하고, 가면 무엇이 들리는지 말한 낱말은 {"하나도 없었습니다" if not n_heard else "거의 없었습니다"}. 첫 화면에서 이름을 가리고 소리로 먼저 고르게 한 까닭입니다.</p>
<div class="tw"><table class="tally"><caption class="sr">AI마다 보이는 것과 들리는 것을 말한 문장 수</caption>
<thead><tr><th scope="col">AI</th><th scope="col">서로 다른 문장</th><th scope="col">보이는 것</th><th scope="col">들리는 것</th><th scope="col">조용함</th></tr></thead>
<tbody>{sense_tally}</tbody></table></div>
<p class="hint">세는 규칙: 보이는 것은 풍경·경치·전망·야경·일출·노을·단풍·설경·눈꽃·기암·사진·볼거리·아름다운·화려한 같은 낱말, 들리는 것은 소리·들리는·메아리·울림·지저귀는·음악·노래 같은 낱말이 있는 문장입니다. 조용하다거나 한적하다고 한 문장은 소리가 없다는 말이라 따로 셉니다. 여러 곳을 함께 소개한 문장도 이 표에서는 한 번만 세어, 아래에 장소마다 옮긴 {len(rows)}개보다 적습니다. 낱말 전부는 <a href="{REPO}/blob/main/scripts/blind.py" rel="noopener">scripts/blind.py</a>의 SEEN, HEARD, QUIET 에 있고, 문장은 아래에 모두 옮겨 두었습니다.</p>
</section>
<section class="block" aria-labelledby="h-tally">
<h2 id="h-tally">AI마다 센 결과 <small>{week} 주 측정</small></h2>
<div class="tw"><table class="tally"><caption class="sr">AI마다 문장 수와 언제를 말한 문장 수</caption>
<thead><tr><th scope="col">AI</th><th scope="col">소개한 문장</th><th scope="col">철을 말함</th><th scope="col">몇 월을 말함</th><th scope="col">날짜까지</th></tr></thead>
<tbody>{tally}</tbody></table></div>
<p class="hint">세는 규칙: 문장에 “10월”처럼 숫자와 ‘월’이 있으면 몇 월을 말한 것으로, “10월 중순”, “둘째 주”, “10월 9일”이 있으면 날짜까지 말한 것으로 셉니다. 철을 말한 문장은 봄·여름·가을·겨울·사계절이나 단풍·벚꽃·철쭉·진달래·유채·수국·억새·눈꽃·설경·상고대·피서 같은 낱말이 있는 문장입니다. 한 문장이 두 곳을 함께 소개하면 곳마다 한 번씩 세어, 서로 다른 문장은 {uniq}개입니다. 소개하는 말 없이 장소 이름만 적거나 늘어놓은 답{f" {n_bare}개는" if n_bare else "은"} 세지 않았습니다(그 장소 이름 말고 8자 이하이거나, 아는 장소 이름을 모두 지우면 3자 이하인 줄). 규칙은 <a href="{REPO}/blob/main/scripts/build.py" rel="noopener">scripts/build.py</a>의 said_rows 에 있습니다.</p>
</section>
{pen_html}
<section class="block" aria-labelledby="h-said">
<h2 id="h-said">문장 {len(rows)}개 전부 <small>추천한 AI가 많은 곳부터 · 장소 이름을 누르면 10년 기록표</small></h2>
{body_list}
</section>
<section class="block" aria-labelledby="h-wide">
<h2 id="h-wide">몇 월을 말한 문장은 어디에 있었나 <small>세지 않은 문장까지 넓혀서</small></h2>
{wide_html}
</section>
<p class="hint more"><a href="index.html">첫 화면: 이 곳들의 제철 주말로 만든 여행 달력</a> · <a href="about.html">세는 규칙과 데이터 출처</a></p>"""
    desc = (f"GenRank.com {META.get('week') or ''} 주 측정에서 AI {total}곳이 국내 야외 여행지 {len(by_place)}곳을 소개한 문장 {len(rows)}개 전부. "
            f"철을 말한 문장 {n_season}개, 몇 월을 말한 문장 {n_month}개. 장소마다 10년 관측 기록의 제철 주말을 함께 적었습니다.")
    return (len(rows), n_season, n_month, len(by_place)), page_of("said", desc, body, n=len(rows), m=n_month)


EX_MORE = 3  # 첫 예시 말고 더 싣는 실제 AI 답의 수


def snow_ahead(pf, sat, n=11):
    """AI가 눈꽃을 말한 산들의 남은 겨울 n 주말을 다 보아, 열 번의 겨울 중 눈꽃 볼 날을 만난 번 수가 가장 많은 것:
    (번 수, [(장소, 그 토요일)…], 본 주말 수) 또는 None."""
    seen, best, at, weeks = set(), -1, [], 0
    for p, _, _ in pf.get("snowq") or []:
        if p["slug"] in seen:
            continue
        seen.add(p["slug"])
        rows = climate.ahead(p, sat, n, True)
        weeks = max(weeks, len(rows))
        for w, r in rows:
            k = climate.hits(r, True)[0].count("1")
            if k > best:
                best, at = k, [(p, w)]
            elif k == best and all(q["slug"] != p["slug"] for q, _ in at):
                at.append((p, w))
    return (best, at, weeks) if best >= 0 and at else None


def snow_counts(pf, sat):
    """AI가 눈꽃을 말한 산마다 이번 주말에 간 열 번의 겨울 중 눈꽃 볼 날을 만난 번 수 [(장소, 번)…], 많은 순."""
    seen, out = set(), []
    for p, _, _ in pf.get("snowq") or []:
        if p["slug"] in seen:
            continue
        seen.add(p["slug"])
        k = tw_count(p, sat, True)
        if k is not None:
            out.append((p, k))
    return sorted(out, key=lambda x: (-x[1], x[0]["name"]))


def example_answer(places, sat=None):
    """붙여 넣기 예시: 이번 주 실제 AI 답 문장 몇 개 (같은 질문에 나온 서로 다른 장소).
    빨간 펜으로 적을 것(눈꽃 볼 날, 말한 철과 기록의 차이)이 많은 답을 먼저 싣는다: '실제 AI 답으로 해 보기'가 이 답을 캡처처럼 그려 고친다."""
    by_q, marks = {}, {}
    sats = climate.saturdays(sat or THIS_SAT)
    for p in places:
        if p.get("o") and p["ai_count"] >= 2 and "," not in p["slug"]:
            for q in p.get("quotes") or []:
                n = beyond_name(q["text"], p["name"])
                if 12 <= n <= 90 and p["name"] in q["text"]:
                    key = (q["model"], q["question"], q.get("question_slug") or "")
                    if p["name"] not in by_q.setdefault(key, {}) and len(by_q[key]) < 5:
                        at = q["text"].index(p["name"])
                        c = redpen.check(q["text"], at, at + len(p["name"]), p["o"]["pct"], (p["o"].get("snow") or {}).get("pct"), sats,
                                         beach="beach" in (p.get("themes") or []))
                        marks[key] = marks.get(key, 0) + bool(c["kind"])
                    by_q[key].setdefault(p["name"], q["text"])
    if not by_q:
        return None
    ranked = sorted(by_q.items(), key=lambda kv: (len(kv[1]) >= 2, min(marks.get(kv[0], 0), 3), min(len(kv[1]), 5), kv[0]), reverse=True)

    def pack(key, found):
        model, question, slug = key
        return {"m": model, "q": question, "qs": slug, "t": "\n".join(list(dict.fromkeys(found.values()))[:5])}

    ex = pack(*ranked[0])
    # '다른 AI 답으로 해 보기': 다른 질문의 답도 몇 개 싣는다 (장소가 셋 이상 나온 답만, 질문마다 하나)
    more, seen_q = [], {ranked[0][0][1]}
    for key, found in ranked[1:]:
        if key[1] in seen_q or len(found) < 3:
            continue
        seen_q.add(key[1])
        more.append(pack(key, found))
        if len(more) == EX_MORE:
            break
    ex["more"] = more
    return ex


# 눈꽃 날짜를 붙일 문장인지(winter_at)와 문턱은 빨간 펜 채점(redpen.py)과 함께 쓴다 (static/calendar.js 의 winterAt, bestOf 와 같다)
WINTER_ASK, OTHER_SEASON, SNOW_MIN, winter_at = redpen.WINTER_ASK, redpen.OTHER_SEASON, redpen.SNOW_MIN, redpen.winter_at


def example_demo(ex, ks, sat, n=3):
    """붙여 넣기 칸 바로 아래 한 줄: 예시 답에서 먼저 나온 n곳과 그곳에 붙는 날짜 [(장소, 눈꽃인가, 토요일)…].
    화면 스크립트가 붙이는 날짜와 같은 규칙이다(calendar.js bestOf): 겨울 산행을 물은 글이고 눈꽃 볼 날이 SNOW_MIN% 이상인 주말이
    있으면 눈꽃 주말을, 아니면 좋은 날이 가장 많은 주말을 붙인다. 스크립트가 켜지면 같은 줄을 findPlaces 로 다시 그린다."""
    if not ex:
        return []
    text, sats = ex["t"], climate.saturdays(sat)
    hits = sorted(((text.find(p["name"]), -len(p["name"]), i) for i, p in enumerate(ks)
                   if p.get("o") and len(p["name"]) >= 2 and "," not in p["slug"] and p["name"] in text))
    out, seen, end = [], set(), -1
    for at, neg, i in hits:
        p = ks[i]
        if at < end or base_name(p["name"]) in seen:  # 더 긴 이름에 묻힌 이름, 같은 곳의 다른 이름은 건너뛴다
            continue
        seen.add(base_name(p["name"]))
        end = at - neg
        o = p["o"]
        snow_pct = [min(99, v) for v in (o.get("snow") or {}).get("pct") or []]
        snow = winter_at(text, at, end) and bool(snow_pct) and max(snow_pct) >= SNOW_MIN
        pct = snow_pct if snow else [min(99, v) for v in o["pct"]]
        out.append((p, snow, sats[pct.index(max(pct))]))
        if len(out) == n:
            break
    return out


def example_line(ex, demo, sat=None):
    """예시 답 한 줄과 거기에 붙는 날짜. 두 곳 이상 찾았을 때만 싣는다."""
    if len(demo) < 2:
        return ""
    total = len(META.get("models", [])) or 6
    # 이름은 그 장소 쪽으로, "…의 답"은 그 질문 쪽으로 간다. 주소는 읽히는 한글 그대로 적는다 (브라우저가 알아서 바꿔 보낸다)
    # 날짜 뒤의 "AI n/6"은 GenRank.com 의 그 장소 쪽으로 간다 (아래 목록의 src_badge 와 같은 뜻). 첫 HTML 자리를 아끼려고 class·rel 없이 적는다
    # 곳 사이의 가운뎃점은 <i> 에 담는다: 휴대폰에서는 한 곳이 한 줄이라 점을 감춘다 (style.css .exr i)
    # 곳마다 적는 것은 날짜가 아니라 수다: 이번 주말에 간 열 번 중 몇 번 (첫 화면 듣기 줄과 같은 셈, tw_count). 셀 수 없는 곳은 제철 주말을 적는다
    def fig(p, snow, d):
        k = tw_count(p, sat, snow) if sat else None
        return f"{k}번" if k is not None else yearplan.wk(d)
    items = "<i> · </i>".join(f'<span><a href="p/{e(fname(p["slug"]))}.html">{e(p["name"])}</a> {"눈꽃 " if snow else ""}<b>{fig(p, snow, d)}</b>'
                       f' <a href="{e(gr_entity_short(p["slug"]))}">AI {p["ai_count"]}/{total}</a></span>' for p, snow, d in demo)
    # GenRank.com 원문 링크(측정 주)는 날짜 뒤에 둔다: 첫 HTML 5,000자 안에 질문 쪽과 장소 쪽 주소가 먼저 오게
    src = (f' <a class="src" href="{e(gr_question(ex["qs"]))}">GenRank.com {week_short()}</a>') if ex.get("qs") else ""
    who = f'<a href="{qurl(ex["qs"])}">{e(ex["m"])}의 이번 주 답</a>' if ex.get("qs") else f'{e(ex["m"])}의 이번 주 답'
    if sat:
        who += f", {yearplan.wk(sat)}에 간 열 번 중"
    return (f'<p class="exdemo" id="ex-demo"><span class="exl">{who}</span> '
            f'<span class="exr" id="ex-out">{items}</span>{src}</p>')


def question_links(places, depth=""):
    seen = {}
    for p in places:
        for q in p["questions"]:
            seen.setdefault(q["slug"], [q["text"], 0])
            seen[q["slug"]][1] += 1
    items = sorted(seen.items(), key=lambda kv: -kv[1][1])
    return "".join(f'<li><a href="{depth}{qurl(s)}">{e(t)}</a> <small>{n}곳</small> '
                   f'<a class="src" href="{e(gr_question(s))}" rel="noopener">GenRank.com 원문</a></li>' for s, (t, n) in items)


VERDICT = {"good": "가기 좋음", "meh": "애매함", "bad": "피하는 게 나아요"}


def verdict_text(w):
    """판정 + 이유. 이유가 날씨 이름뿐이면 판정만."""
    v = VERDICT[w["verdict"]]
    return v if w["reason"] == w["label"] else f"{v} · {w['reason']}"


def when_section(p, sat):
    """장소 페이지의 '언제 가면 좋을까': 10년 기록, 가장 좋은 주말, 내 달력에 담기."""
    o = p["o"]
    sats = climate.saturdays(sat)
    first = {}
    for i, d in enumerate(sats):
        first.setdefault((d.year, d.month), i)
    ticks = "".join(f'<span style="grid-column:{i + 1}">{m}</span>' for (_, m), i in first.items() if i < 50)

    def part(x, snow=False):
        kind = "snow" if snow else x["kind"]
        d = date.fromisoformat(x["day"])
        hit, miss = rec_years(x)
        years = (f'{yearplan.wk(d)}에 하루라도 눈꽃을 볼 수 있었던 해는 10년 중 {hit}번입니다.' if snow else
                 f'{yearplan.wk(d)} 이틀이 모두 {climate.SPAN_WORD[kind]}이었던 해는 10년 중 {hit}번입니다.' + (f' ({miss})' if miss else ""))
        return (f'<p class="wbest">{"눈꽃은" if snow else "제철 주말은"} <b>{yearplan.wk(d)}</b> '
                f'<span>지난 10년 이 무렵 {x["seen"]}일 중 {x["good"]}일이 {climate.SPAN_WORD[kind]}이었습니다. 이번 주말 무렵은 {x["now"]}%.</span></p>'
                f'{year_strip(x["pct"], x["best"], snow)}<div class="ticks" aria-hidden="true">{ticks}</div>'
                f'<div class="rec2">{rec_fig(x, d, "눈꽃 제철" if snow else "제철 주말", who=p["name"])}{rec_fig(x, sat, "이번 주말", now=True, who=p["name"])}</div>'
                f'{rec_legend(x["grid"], x["grid_now"])}<p class="recs">{years}</p>'
                f'<button type="button" class="btn ghost" data-act="pin" data-slug="{e(p["slug"])}" data-date="{x["day"]}" data-kind="{kind}">'
                f'{yearplan.wk(d)}을 내 여행 달력에 담기</button>')

    lo, hi = climate.SPAN[o["kind"]]
    lift = ("" if o["elev"] is None or abs(o["elev"] - o["st_elev"]) < 50 else
            f' 기온은 관측소({o["st_elev"]}m)와 이곳({o["elev"]}m)의 높이 차이만큼 낮췄습니다'
            + (" (산행은 산 아래와 정상의 가운데 높이, 눈꽃은 정상 높이 기준)." if o["kind"] == "mountain" else "."))
    return (f'<section class="block when-sec" id="when"><h2>언제 가면 좋을까 <small>띠는 다음 주부터 1년, 진할수록 좋은 날이 많았던 때 · 그 아래는 그 무렵의 10년 기록표</small></h2>'
            f'{part(o)}{part(o["snow"], True) if o.get("snow") else ""}'
            f'<p class="hint">{climate.SPAN_WORD[o["kind"]]}: 비·눈 1mm 미만, 바람이 세지 않고 낮 최고 {lo}~{hi}°인 날. '
            f'{o["km"]}km 떨어진 {e(o["station"])} 관측소의 2015~2024년 기록(NOAA)으로 셌습니다.{lift}</p></section>')


def month_page(m, places, sat):
    """달별 페이지: 그 달이 제철인 AI 추천지 (주말마다의 비율로 고름)."""
    total = len(META.get("models", [])) or 6
    idx = [i for i, d in enumerate(climate.saturdays(sat)) if d.month == m]
    rows = []
    for p in places:
        op = yearplan.option(p, m, idx) if idx else None
        if op:
            rows.append((p, *op))
    rows.sort(key=lambda r: (-r[0]["ai_count"], -r[3]))
    rows = uniq(rows, 40)
    sats = climate.saturdays(sat)
    body_rows = "".join(
        f'<li class="fd">{thumb(p, "../")}<div class="cb"><p class="ct"><a class="pname" href="../{purl(p["slug"])}">{e(p["name"])}</a> '
        f'<span class="cd">{yearplan.wk(sats[i])}</span></p><p class="cwhy">{e(yearplan.why(k, v))}</p>'
        f'{year_strip(p["o"]["snow"]["pct"] if k == "snow" else p["o"]["pct"], i, k == "snow")}'
        f'<p class="cmeta">AI {p["ai_count"]}/{total} 추천 · <a class="src" href="{e(gr_entity(p["slug"]))}" rel="noopener">GenRank.com {week_short()}</a></p>'
        f'<p class="cact"><button type="button" data-act="pin" data-slug="{e(p["slug"])}" data-date="{sats[i].isoformat()}" data-kind="{k}">내 달력에 담기</button></p></div></li>'
        for p, k, i, v in rows)
    lead = (f"AI 2곳 이상이 추천한 국내 여행지 가운데 {m}월이 제철인 {len(rows)}곳과, 저마다의 제철 주말입니다." if rows else
            NOTICES["empty"]["month_page"].format(m=m))
    others = "".join(f'<a href="{k}.html"{" aria-current=page" if k == m else ""}>{k}월</a>' for k in range(1, 13))
    body = f"""
<nav class="crumb"><a href="../index.html">여행 달력</a> › {m}월</nav>
<section class="lead"><h1>{m}월에 가기 좋은 AI 추천 여행지</h1><p class="sub">{e(lead)} 지난 10년 관측 기록으로 골랐습니다.</p></section>
<p class="mlinks">{others}</p>
<section class="block"><h2>{m}월이 제철인 곳 <small>추천한 AI가 많은 순서 · 띠는 다음 주부터 1년</small></h2>{f'<ol class="found">{body_rows}</ol>' if rows else '<p class="empty"><a href="../t/indoor.html">AI가 추천한 실내 명소 보기</a></p>'}</section>
<p class="srcline">AI 추천 원본: <a href="{GR}" rel="noopener">GenRank.com</a> {e(str(META.get("week")))} 주 측정 · 날씨 기록: NOAA GSOD 2015~2024년</p>"""
    names = ", ".join(r[0]["name"] for r in rows[:3])
    return rows, page_of("month", f"{m}월 어디 갈까? {names + ' 등 ' if names else ''}AI가 추천한 곳 중 지난 10년 {m}월 날씨가 좋았던 곳과 저마다의 제철 주말.",
                         body, id=m, n=len(rows))


def place_page(p, sat, sun):
    total = len(META.get("models", [])) or 6
    themes = " · ".join(THEME_NAME.get(t, t) for t in p["themes"])
    strip = "".join(
        f'<li class="{judge(d, wants_snow=p.get("snow_question", False), indoor="indoor" in p["themes"])["verdict"]}">'
        f'<b>{e(ko_day(date.fromisoformat(d["date"])))}</b>{icon(judge(d)["icon"])}'
        f'<span>{temp(d.get("tmax"))}/{temp(d.get("tmin"))}</span><small>{d.get("pop") if d.get("pop") is not None else "–"}%</small></li>'
        for d in p["days_list"]) or f'<li class="muted">{e(p.get("excluded") or NOTICES["empty"]["place"])} 그래서 예보를 붙이지 않았습니다.</li>'
    models_tbl = "".join(
        f'<tr><th scope="row">{e(m)}</th><td>{v["mentions"]}/{v["trials"]}</td><td><span class="bar"><i style="width:{0 if not v["trials"] else round(100 * v["mentions"] / v["trials"])}%"></i></span></td></tr>'
        for m, v in sorted(p["models"].items(), key=lambda kv: -kv[1]["mentions"]))
    qs = "".join(f'<li><a href="../{qurl(q["slug"])}">{e(q["text"])}</a> <small>{e(", ".join(q["models"]))}</small> '
                 f'<a class="src" href="{e(gr_question(q["slug"]))}" rel="noopener">GenRank.com</a></li>' for q in p["questions"])
    quotes = "".join(f'<blockquote><p>“{e(q["text"])}”</p><cite>{e(q["model"])} · <a href="{e(gr_question(q["question_slug"]))}" rel="noopener">{e(q["question"])}</a> · {e(str(q.get("week") or ""))} 주 측정</cite></blockquote>'
                     for q in p.get("quotes", [])) or f'<p class="muted">{NOTICES["empty"]["quote"]}</p>'
    verdicts = "".join(f'<div class="vd {p["w"][k]["verdict"]}"><b>{e(ko_day(d))}</b>{wx_cell(p["w"][k])}<span>{e(verdict_text(p["w"][k]))}</span></div>'
                       for k, d in (("sat", sat), ("sun", sun)) if k in p["w"])
    actions = planb = ""
    if p.get("korea"):
        actions = (f'<div class="acts" data-place="{e(p["name"])}" data-lat="{p["lat"]}" data-lng="{p["lng"]}">'
                   f'<a class="btn" href="https://map.kakao.com/link/to/{urllib.parse.quote(p["name"])},{p["lat"]},{p["lng"]}" rel="noopener">카카오맵 길찾기</a>'
                   f'<button type="button" class="btn ghost" data-act="ics" data-date="{sat.isoformat()}">토요일 일정 넣기</button>'
                   f'<button type="button" class="btn ghost" data-act="share">친구에게 보내기</button>'
                   f'<button type="button" class="btn ghost" data-act="watch" data-slug="{e(p["slug"])}" aria-pressed="false">지켜보기</button></div>')
    alts = []
    for k, d in (("sat", sat), ("sun", sun)):
        if p["w"].get(k, {}).get("verdict") == "bad":
            b = plan_b(p, k)
            if b:
                c, dist, kind_word = b
                cw = c["w"][k]
                alts.append(f'<li><b>{e(ko_day(d))}</b> {kind_word}<a href="../{purl(c["slug"])}">{e(c["name"])}</a> '
                            f'<span>여기서 {round(dist)}km · {e(cw["label"])} {temp(cw.get("tmax"))}/{temp(cw.get("tmin"))} · AI {c["ai_count"]}/{total} 추천</span></li>')
    planb = (f'<section class="block"><h2>그날 여기 대신 <small>{ALT_KM}km 안 · 그날 가기 좋은 AI 추천지</small></h2>'
             f'<ul class="planb-list">{"".join(alts)}</ul></section>') if alts else ""
    when = when_section(p, sat) if p.get("o") else ""
    ph = p.get("photo")
    hero = ""
    if ph:
        lic = (f'<a href="{e(ph["license_url"])}" rel="noopener license">{e(ph["license"])}</a>'
               if ph.get("license_url") else e(ph["license"]))
        hero = (f'<figure class="hero"><img src="{e(src_at(ph["src"], "../"))}" width="{ph.get("w") or 480}" height="{ph.get("h") or 320}" '
                f'alt="{e(p["name"])} 사진" fetchpriority="high">'
                f'<figcaption>사진: {e(ph.get("artist") or "작자 미상")} · {lic} · '
                f'<a href="{e(ph.get("page") or "")}" rel="noopener">Wikimedia Commons</a></figcaption></figure>')
    minimap = ""
    if p.get("korea"):
        report = f"{REPO}/issues/new?" + urllib.parse.urlencode({
            "title": f"위치 제보: {p['name']}",
            "body": f"장소: {p['name']}\n지금 좌표: {p['lat']}, {p['lng']}\n페이지: {SITE_URL}/{purl(p['slug'])}\n\n맞는 위치와 근거:\n"})
        minimap = (f'<section class="block"><h2>위치 <small>OpenStreetMap · 좌표 출처 '
                   f'{"손 보정" if p.get("coord_fix") else "Wikidata" if p.get("wikidata") else "Open-Meteo 지명 검색"}</small></h2>'
                   + (f'<p class="hint">{e(p["coord_fix"])}</p>' if p.get("coord_fix") else "") +
                   f'<div data-lat="{p["lat"]}" data-lng="{p["lng"]}" data-name="{e(p["name"])}" '
                   f'role="img" aria-label="{e(p["name"])} 위치 지도" class="minimap loading"></div>'
                   f'<p class="hint"><a href="{e(report)}" rel="noopener">위치가 틀렸나요? GitHub에 알려 주기</a></p></section>')
    o = p.get("o")
    best_wk = yearplan.wk(date.fromisoformat(o["day"])) if o else ""
    best_sub = (f'제철 주말은 <a href="#when"><b>{best_wk}</b></a>입니다. 이번 주말에 간다면 그 아래 예보 판정을 보세요.' if o else
                "이번 주말 예보는 아래와 같아요.")
    body = f"""
<nav class="crumb"><a href="../index.html">여행 달력</a> › {e(themes)}</nav>
<section class="lead{' has-photo' if hero else ''}"><div><p class="kicker">{e(themes)} · {ai_badge(p["ai_count"], total)}</p>
<h1>{e(p["name"])}</h1>
<p class="sub">AI {total}곳 중 {p["ai_count"]}곳이 추천한 곳입니다 (<a href="{e(gr_entity(p["slug"]))}" rel="noopener">GenRank.com</a> {week_tag()}까지 4주 측정). {best_sub}</p></div>
{hero}</section>
{when}
<section class="block verdicts" id="thisweek"><h2>이번 주말에 간다면 <small>{e(ko_day(sat))}–{e(ko_day(sun))} 예보 판정</small></h2>{verdicts or '<p class="muted">이번 주말 예보가 없습니다.</p>'}</section>
{actions}
{planb}
<section class="block"><h2>앞으로 {len(p["days_list"]) or ""}일 예보 <small>Open-Meteo · 장소 좌표 기준</small></h2><ol class="strip" style="--n:{len(p["days_list"]) or 1}">{strip}</ol></section>
<section class="block"><h2>AI가 이렇게 말했습니다</h2>{quotes}</section>
<section class="block"><h2>어느 AI가 몇 번 추천했나 <small>{week_tag()}까지 4주 측정, 추천 횟수/질문 횟수</small></h2><div class="tbl"><table class="mt"><thead><tr><th scope="col">AI 서비스</th><th scope="col">추천/질문</th><th scope="col"><span class="sr">비율</span></th></tr></thead><tbody>{models_tbl}</tbody></table></div>
<p class="src"><a href="{e(gr_entity(p["slug"]))}" rel="noopener">GenRank.com에서 {e(p["name"])} 순위 보기</a> · {e(str(META.get("week") or ""))} 주 측정</p></section>
<section class="block"><h2>이 곳이 나온 질문</h2><ul class="qlist">{qs}</ul></section>
{minimap}
<p class="srcline">원본: <a href="{e(gr_entity(p["slug"]))}" rel="noopener">GenRank.com {e(p["name"])} 페이지</a>
{f'· 위치 <a href="https://www.wikidata.org/wiki/{e(p["wikidata"])}" rel="noopener">Wikidata</a>' if p.get("wikidata") else ""}</p>"""
    wsum = " / ".join(f'{"토" if k == "sat" else "일"} {p["w"][k]["label"]}' for k in ("sat", "sun") if k in p["w"])
    best_desc = f" 제철 주말은 {best_wk} (지난 10년 {climate.SPAN_WORD[o['kind']]} {max(o['pct'])}%)." if o else ""
    label = p.get("label") or p["name"]   # 같은 이름의 장소가 둘이면 build() 가 뒤엣것에 (2) 를 붙여 둔다
    desc = f"{label}: AI {total}곳 중 {p['ai_count']}곳이 추천.{best_desc} 이번 주말 예보 {wsum or '없음'}. AI 답 원문과 8일 예보."
    ld = {"@context": "https://schema.org", "@type": "TouristAttraction", "name": p["name"],
          "url": f"{SITE_URL}/{purl(p['slug'])}", "description": desc,
          "sameAs": [gr_entity(p["slug"])] + ([f"https://www.wikidata.org/wiki/{p['wikidata']}"] if p.get("wikidata") else [])}
    if p.get("lat") is not None:
        ld["geo"] = {"@type": "GeoCoordinates", "latitude": p["lat"], "longitude": p["lng"]}
    return page_of("place", desc, body, id=urllib.parse.quote(fname(p["slug"])), ld_tag=ld_json(ld), name=label,
                   what="가기 좋은 시기: 10년 기록으로 찾은 제철 주말" if o else "AI가 추천한 이유와 떠나기 전 예보")


def best_small(p):
    """표 안 장소 이름 아래 한 줄: 제철 주말과 그날의 좋은 날 비율. 실내처럼 기록으로 셀 수 없는 곳은 빈칸."""
    o = p.get("o")
    if not o:
        return ""
    return f'<small class="bw">제철 주말 <b>{yearplan.wk(date.fromisoformat(o["day"]))}</b> · {max(o["pct"])}%</small>'


def question_page(slug, text, places, sat, label=None):
    total = len(META.get("models", [])) or 6
    named = [p for p in places if any(q["slug"] == slug for q in p["questions"])]
    named.sort(key=lambda p: -len(next(q for q in p["questions"] if q["slug"] == slug)["models"]))
    rows = "".join(
        f'<tr><th><a href="../{purl(p["slug"])}">{e(p["name"])}</a>{best_small(p)}</th>'
        f'<td>{e(", ".join(next(q for q in p["questions"] if q["slug"] == slug)["models"]))}</td>'
        f'<td data-l="{e(ko_day(sat))}">{wx_cell(p["w"].get("sat"))}</td><td data-l="{e(ko_day(sat + timedelta(days=1)))}">{wx_cell(p["w"].get("sun"))}</td></tr>' for p in named)
    bad = [p for p in named if p["w"].get("sat", {}).get("verdict") == "bad" or p["w"].get("sun", {}).get("verdict") == "bad"]
    dated = sum(1 for p in named if p.get("o"))
    lead = (f"이번 주 AI들이 이 질문에 답하며 부른 {len(named)}곳입니다. {dated}곳에는 지난 10년 날씨 기록으로 찾은 제철 주말을 붙였고, "
            f"이번 주말에 간다면 {len(bad)}곳은 예보가 나쁩니다." if named else "이번 주 답에서 국내 장소를 찾지 못했습니다.")
    body = f"""
<nav class="crumb"><a href="../index.html">여행 달력</a> › 질문</nav>
<section class="lead"><p class="kicker">AI {total}곳에 매주 묻는 질문</p><h1>“{e(text)}”</h1><p class="sub">{e(lead)} <a class="src" href="{e(gr_question(slug))}" rel="noopener">GenRank.com {week_short()}</a></p></section>
<section class="block"><div class="tbl"><table class="qt"><thead><tr><th>장소와 제철 주말</th><th>이 곳을 부른 AI <small>{week_short()}</small></th><th>{e(ko_day(sat))}</th><th>{e(ko_day(sat + timedelta(days=1)))}</th></tr></thead><tbody>{rows}</tbody></table></div></section>
<p class="srcline">원본: <a href="{e(gr_question(slug))}" rel="noopener">GenRank.com 질문 페이지</a> · AI 답 {e(str(META.get("week")))} 주 측정</p>"""
    return page_of("question", f"“{label or text}” {lead}", body, id=urllib.parse.quote(fname(slug)), name=label or text)


def theme_page(theme, places):
    total = len(META.get("models", [])) or 6
    name = THEME_NAME[theme]
    items = sorted((p for p in places if theme in p["themes"] and p.get("korea") and p["w"]), key=lambda p: -p["ai_count"])
    lis = "".join(f'<tr><th><a href="../{purl(p["slug"])}">{e(p["name"])}</a>{best_small(p)}</th><td>{ai_badge(p["ai_count"], total)}</td>'
                  f'<td data-l="{e(ko_day(THIS_SAT))}">{wx_cell(p["w"].get("sat"))}</td><td data-l="{e(ko_day(THIS_SAT + timedelta(days=1)))}">{wx_cell(p["w"].get("sun"))}</td></tr>'
                  for p in items)
    cat = (META.get("category_of") or {}).get(theme, "")
    dated = any(p.get("o") for p in items)
    what = "곳마다 다른 제철 주말" if dated else "비 오는 주말에 갈 곳"
    sub = ("AI 추천 수가 많은 순서입니다. 이름 아래는 지난 10년 날씨 기록으로 찾은 제철 주말, 이름을 누르면 AI 답 원문과 8일 예보가 열립니다." if dated else
           "AI 추천 수가 많은 순서입니다. 실내라 날씨를 덜 타니, 가려던 곳의 주말 예보가 나쁠 때 대신 가세요. 이름을 누르면 AI 답 원문이 열립니다.")
    body = f"""
<nav class="crumb"><a href="../index.html">여행 달력</a> › {e(name)}</nav>
<section class="lead"><h1>AI가 추천한 {e(name)} {len(items)}곳, {what}</h1>
<p class="sub">{sub} {f'<a class="src" href="{e(gr_category(cat))}" rel="noopener">GenRank.com {week_short()}</a>' if cat else f"GenRank.com {week_short()}"}</p></section>
<section class="block"><div class="tbl"><table class="qt"><thead><tr><th>{e(name)}{"와 제철 주말" if dated else ""}</th><th>추천한 AI <small>{week_short()}</small></th><th>{e(ko_day(THIS_SAT))}</th><th>{e(ko_day(THIS_SAT + timedelta(days=1)))}</th></tr></thead><tbody>{lis}</tbody></table></div></section>
<p class="srcline">원본: <a href="{e(gr_category(cat))}" rel="noopener">GenRank.com {e(name)} 순위</a></p>"""
    return page_of("theme", f"AI {total}곳이 추천한 {name} {len(items)}곳. " + ("곳마다 지난 10년 날씨 기록으로 찾은 제철 주말, 떠나기 전에 볼 이번 주말 예보." if dated else
                   "날씨를 덜 타는 곳이라 주말 예보가 나쁠 때 대신 갈 곳으로 모았습니다."), body, id=theme, name=name, n=len(items), what=what)


def about_page(ks, total):
    body = f"""
<section class="lead"><h1>만든 방법</h1></section>
<section class="block prose">
<h2>누구를 위한 서비스인가</h2>
<p>AI에게 “어디 갈까”를 물어 추천을 받은 사람. AI는 “설악산 눈꽃 산행”, “가을엔 내장산”처럼 어디인지는 말하지만, 1년 중 어느 주말에 가야 하는지는 말해 주지 않습니다. 이 서비스는 AI가 매주 추천하는 장소마다 <b>지난 10년의 실제 날씨</b>에서 좋은 날이 가장 많았던 주말, 곧 <b>제철 주말</b>을 찾아 날짜로 붙이고 1년 여행 달력으로 만들어 줍니다. AI 답을 받은 직후 갈 날짜를 정할 때, 한 해 여행 계획을 세울 때 엽니다. 떠나기 전날에는 그 주말의 실제 예보로 한 번 더 확인합니다.</p>
<p><b>쓰는 장면.</b> 1월 초, 올해 연차 계획을 내야 하는 직장인이 AI에게 “올해 꼭 가 볼 국내 여행지”를 물어 목록을 받았습니다. 목록에는 날짜가 없어 연차를 어느 주에 붙일지 정할 수 없습니다. 받은 답을 <a href="index.html#paste">첫 화면</a>에 붙여 넣으면 곳마다 제철 주말이 붙고, <a href="index.html#holidays">2027년 연휴 {len(yearplan.HOLIDAYS)}번</a>마다 그때 제철인 곳이 따로 나옵니다. 고른 주말은 캘린더에 넣어 두고, 떠나기 전날 알림을 눌러 실제 예보를 확인합니다.</p>
<h2>10년 기록표: 비율이 아니라 날 하나하나</h2>
<p>첫 화면 근거 구획과 장소 페이지의 격자 그림입니다. <b>칸 하나가 하루, 한 줄이 한 해</b>(위가 2015년, 아래가 2024년)이고, 그 주말과 앞뒤 일주일씩 16일을 늘어놓았습니다. 칸의 색은 그날이 좋은 날이었는지, 아니면 비·눈, 강풍, 추움, 더움 가운데 무엇 때문에 아니었는지입니다. 같은 곳의 이맘때와 제철 주말을 나란히 놓아, “160일 중 124일”이라는 숫자가 어떤 날들로 이루어졌는지 그대로 보입니다. 그 아래에는 그 주말 이틀이 모두 좋았던 해가 10년 중 몇 번이었는지와 어긋난 해의 까닭을 적습니다. 그림을 볼 수 없는 사람에게는 판정별 날 수를 글로 읽어 줍니다.</p>
<h2>이름을 가리고 소리로 고르기: 무엇이 들리나</h2>
<p>첫 화면의 두 곳은 같은 주 AI 답에서 고릅니다. 한쪽은 AI 6곳이 모두 권한 곳, 다른 쪽은 2~3곳만 권한 곳입니다. 고르면 먼저 AI 몇 곳이 권했는지만 알려 주고 그대로 둘지 바꿀지 묻습니다. 이름은 그다음에 열립니다. AI가 모두 권한 곳을 추천 수를 보기 전에는 몇 번, 본 뒤에는 몇 번 골랐는지 견주는 것이 이 화면이 하는 일입니다. 다섯 번 뒤에 나오는 “좋은 날”의 평균은, 그 묶음에 든 곳마다 1년 52주말의 지난 10년 좋은 날 비율을 고르게 더한 값입니다(<code>scripts/build.py</code> <code>sway_fact</code>). 소리는 두 겹입니다. 바탕은 <b>그곳에 있는 것</b>(섬과 해변은 파도, 계곡이 있는 산은 물소리, 절은 처마 끝 풍경, 습지는 갈대, 산은 숲, 궁과 마을은 발소리)이고, 그 위로 <b>이번 주말과 같은 날짜의 토요일과 일요일이 2015년부터 2024년까지</b> 하루 0.35초씩 지나갑니다. 가까운 관측소의 기록에서 비 온 날은 빗소리, 눈 온 날은 눈 소리, 바람이 센 날은 바람, 몹시 추운 날은 휘파람 같은 찬 바람, 포근한 날은 새소리입니다.</p>
{sway_list(ks, total)}
<h3 id="score">AI와 나의 이중주</h3>
<p>두 귀에 그린 오선은 그 주말의 10년입니다. 한 묶음이 한 해(토요일과 일요일 두 음)이고, 음의 높이는 그날의 낮 최고기온, 푸른 음은 비, 속이 빈 음은 눈, 짧은 가로줄은 기록이 없는 날입니다. 음은 다섯 음 음계 두 옥타브에 기온 순서로 놓습니다.</p>
<p>짝을 하나 정할 때마다 그 줄이 2.6초 울립니다. <b>왼쪽 귀는 AI {total}곳이 모두 권한 곳, 오른쪽 귀는 내가 고른 곳</b>입니다. 같은 곳을 골랐으면 두 귀가 한 목소리이고, 다른 곳이면 두 목소리입니다. 추천 수를 보고 바꾼 줄은 앞 다섯 해를 처음 고른 곳으로, 뒤 다섯 해를 바꾼 곳으로 연주합니다. 그래서 AI를 따라간 사람은 두 목소리가 가운데에서 하나로 합쳐지는 것을 듣습니다. 다섯 짝이 끝나면 다섯 줄이 14초로 이어집니다(<code>static/blind.js</code> <code>lines</code>, <code>compose</code>).</p>
<p>‘친구에게 내 성부 보내기’의 주소에는 측정 주와 짝마다 0~3 한 글자만 들어갑니다. 받은 친구가 다섯 짝을 다 고르면 왼쪽 귀에 보낸 사람, 오른쪽 귀에 친구가 울립니다. 서버에 남는 것은 없습니다.</p>
<p><b>그곳에서 녹음한 소리가 아닙니다.</b> 모두 브라우저가 그 자리에서 만든 소리이고(재료는 <code>static/sound.js</code>, 장소별 소리는 <code>static/blind.js</code>), 어떤 소리를 깔지는 장소의 분야와 이름으로 정합니다(<code>scripts/blind.py</code>). 소리의 크기는 비슷하게 맞춰, 더 큰 쪽을 고르게 되지 않도록 했습니다. 고른 결과는 이 기기에만 남습니다.</p>
<h2>10년을 소리로: 기록표를 귀로 듣는 법</h2>
<p>기록표 아래 <b>▶ 10년 듣기</b>를 누르면 위에서부터 <b>한 줄(한 해)이 1.15초</b>씩, 10년이 12초로 지나갑니다. 그해 16일 가운데 판정별 날 수만큼 소리가 섞입니다: 좋은 날은 새소리(날이 많을수록 자주 웁니다), 비나 눈은 빗소리, 강풍은 센 바람, 추운 날은 휘파람 같은 찬 바람, 더운 날은 매미, 눈꽃 날은 맑은 종, 기록이 없는 날은 조용함. 그래서 12월의 불국사는 10년 내내 찬 바람이고, 10월 넷째 주말은 새소리로 들립니다.</p>
<p><b>녹음한 소리는 하나도 없습니다.</b> 소리는 모두 브라우저의 Web Audio로 그 자리에서 만듭니다(<code>static/hear.js</code>, 재료는 <code>static/sound.js</code>: 걸러 낸 잡음과 물방울 같은 짧은 알갱이, 종소리, 계산으로 만든 울림). 같은 기록표는 언제 들어도 같은 소리이고, 다른 기록표는 다른 소리입니다(배포마다 두 번 만들어 견줍니다). 소리를 내지 못하는 기기나 소리를 꺼 둔 때에는 같은 박자로 해마다의 막대와 글자(“2019년 새소리 14일 · 빗소리 2일”)가 지나가고, 화면을 읽어 주는 도구는 그 글자를 읽습니다. 다 들은 뒤에는 그 12초를 소리 파일(WAV)로 보내거나 저장할 수 있습니다. 숫자 “82%”를 읽는 대신 듣게 한 것이고, 숫자와 기록표는 그대로 함께 둡니다.</p>
<h2>다시 올 이유: 무엇이 언제 바뀌나</h2>
<ul>
<li><b>매주 월요일 아침, 새 주말판.</b> 이번 주말이 제철인 곳과 4주 안에 제철을 맞는 곳이 바뀝니다. 모든 화면 맨 위 줄에 GenRank.com 측정 주와 다음 판까지 남은 날(D-n)을 적습니다.</li>
<li><b>지난 방문 뒤 달라진 것.</b> 다시 열면 첫 화면 맨 위 한 줄로, 지난 방문 때 본 판과 견줘 새로 제철 소식에 오른 곳, 제철이 지나간 곳, 새 측정 주에 GenRank.com 분야 순위가 오른 곳이 몇 곳인지부터 알립니다. 지난 방문 기록(판 날짜, 측정 주, 그때 본 곳 이름)은 이 기기의 브라우저에만 두고 서버로 보내지 않습니다. 한 주 전에 다녀간 사람에게 어떻게 보이는지는 <a href="index.html?since=last#since">여기</a>에서 미리 볼 수 있습니다.</li>
<li><b>담아 둔 곳.</b> 달력에 담은 제철 주말마다 몇 주 남았는지, 이번 주말이면 실제 예보 판정을 함께 먼저 보여 줍니다.</li>
<li><b>제철 소식 캘린더 구독.</b> <a href="feed.ics">feed.ics</a>를 캘린더 앱에 구독해 두면 앞으로 8주의 주말마다 그 주말이 제철인 곳이 일정으로 들어오고, 사이트가 새로 만들어질 때마다 일정이 고쳐집니다. 사이트를 열지 않아도 소식이 먼저 갑니다.</li>
<li><b>떠나기 전날 금요일 저녁 8시 알림.</b> 달력을 캘린더 파일(.ics)로 넣으면 주말마다 전날 저녁에 알림이 오고, 누르면 그 장소의 실제 예보가 열립니다.</li>
</ul>
<h2>2027년 연휴</h2>
<p>사흘 이상 이어 쉬는 연휴 {len(yearplan.HOLIDAYS)}번의 날짜는 우주항공청이 2026년 6월에 발표한 <a href="{yearplan.HOLIDAY_SRC}" rel="noopener">「2027년 월력요항」</a>의 주5일 기준 연휴 그대로입니다. 연휴마다, 연휴 날짜와 앞뒤 일주일의 지난 10년 기록에서 좋은 날의 비율이 그곳 1년 최고에 가까운 AI 추천지(2곳 이상 추천)를 추천한 AI가 많은 순서로 고릅니다. 지난 연휴는 목록에서 빠집니다.</p>
<p><b>연차를 붙이면.</b> 같은 월력요항의 공휴일 {52 + len(yearplan.OFF_2027)}일과 토요일로 2027년의 쉬는 날을 모두 늘어놓고, 쉬는 날 덩어리 사이에 낀 평일을 연차로 이어 봅니다. 연차 {yearplan.MAX_LEAVE}일까지, 연차 하루에 {yearplan.DAYS_PER_LEAVE}일 이상 쉬는 조합만 남기고, 날짜가 겹치는 조합 가운데 연차가 같거나 적은데 더 길게 쉬는 조합이 있으면 뺍니다. 그렇게 남은 {len(yearplan.BRIDGES)}가지마다 연차 낼 날과, 그 기간과 앞뒤 일주일의 10년 기록에서 제철인 곳을 같은 기준으로 적습니다. 연차 낼 날이 지난 조합은 빠집니다. 규칙은 <a href="{REPO}/blob/main/scripts/yearplan.py" rel="noopener">scripts/yearplan.py</a>의 bridges 에 있습니다.</p>
<p><b>연차 계획표.</b> <a href="index.html#leave">첫 화면의 계획표</a>는 그 {len(yearplan.BRIDGES)}가지에서 날짜가 겹치지 않는 조합을 모두(많아야 {2 ** len(yearplan.BRIDGES)}가지) 견줘, 연차 1일부터 {yearplan.LEAVE_ROWS}일까지 두 가지 답을 냅니다. “가장 길게 쉬려면”은 쉬는 날이 가장 많은 조합이고, “제철인 곳이 가장 많으려면”은 조합에 든 연휴에 제철인 AI 추천지를 이름으로 한 번씩 세어 가장 많은 조합입니다. 둘이 같으면 한 칸으로 합칩니다. 쉬는 날에는 원래 쉬는 주말과 공휴일도 들어 있습니다. 칸마다 연차 낼 날과 쉬는 기간, 그때 제철인 곳을 캘린더 파일로 받을 수 있고, 휴대폰에서 고른 연차 날 수는 이 기기에만 남아 다시 열면 그 줄부터 보입니다. 규칙은 같은 파일의 leave_plans 에 있습니다.</p>
<h2>AI가 ‘언제’를 말했는지 세는 법</h2>
<p>첫 화면 근거 구획의 “이번 주 AI 답 몇 문장 가운데 몇 월에 가라고 말한 문장 몇 개”는 <a href="said.html">근거 쪽</a>에 문장을 모두 옮겨 놓고 셉니다. 세는 문장은 AI 2곳 이상이 추천하고 10년 기록이 있는 국내 야외 여행지를 소개한 문장이고, 소개하는 말 없이 장소 이름만 적거나 늘어놓은 답은 뺍니다. 숫자와 ‘월’이 함께 있으면 몇 월을 말한 문장, 중순·몇째 주·며칠이 있으면 날짜까지 말한 문장, 계절이나 단풍·벚꽃·눈꽃 같은 볼거리의 철이 있으면 철을 말한 문장으로 셉니다. 근거 쪽에는 AI마다 센 표, 문장마다 GenRank.com 원문 링크, 같은 곳의 10년 기록으로 찾은 제철 주말, 그리고 세지 않은 문장(국외, 실내, AI 1곳만 추천)까지 넓혔을 때 몇 월을 말한 문장이 어디에 있었는지를 함께 적습니다.</p>
<h2>데이터</h2>
<ul>
<li><b>AI 추천</b>: <a href="{GR}" rel="noopener">GenRank.com</a> API. 장소 분야(산, 해변, 섬, 국립공원, 관광 명소, 유네스코 유산, 박물관·문화 명소)의 질문 목록과 질문별 AI 답 원문, 답에 나온 장소, 최근 4주 AI별 추천 횟수.
<br>쓴 경로: <code>/runs</code>, <code>/models</code>, <code>/categories/{{key}}/questions</code>, <code>/categories/{{key}}/rankings</code>, <code>/questions/results</code></li>
<li><b>위치</b>: 장소 이름으로 Wikidata를 검색해 좌표(P625)를 얻고, 없으면 Open-Meteo 지명 검색(GeoNames)으로 한 번 더 찾습니다. 좌표가 없거나 국외면 예보를 붙이지 않습니다.</li>
<li><b>날씨 예보</b>: Open-Meteo 일별 예보(날씨 코드, 강수확률, 최고·최저 기온, 최대 풍속, 적설)와 지난 3일 적설, 그 좌표의 해발 높이.</li>
<li><b>지난 10년 날씨</b>: 미국 해양대기청(NOAA)이 공개하는 전 세계 관측소 일별 기록(GSOD, 퍼블릭 도메인) 가운데 한국 기상관측소 48곳의 2015~2024년 3,653일. 날마다 낮 최고기온, 강수량, 평균 풍속을 씁니다. 받은 자료는 저장소의 <code>scripts/climate.json.gz</code>에 들어 있고 <code>python scripts/climate.py</code>로 다시 만들 수 있습니다.</li>
<li><b>사진</b>: 장소의 Wikidata 대표 사진(P18)을, 없으면 한국어 위키백과 문서의 대표 사진(문서 좌표가 그 장소에서 15km 안일 때만)을 Wikimedia Commons에서 480px로 불러옵니다. 라이선스를 확인할 수 없는 사진은 쓰지 않고, 장소 페이지마다 촬영자·라이선스·원본 링크를 적습니다.</li>
<li><b>지도</b>: OpenStreetMap 타일과 Leaflet(BSD-2, 저장소에 포함)으로 그립니다. 키가 필요 없습니다.</li>
</ul>
<h2>제철 주말: 지난 10년 기록으로 세는 법</h2>
<ul>
<li><b>좋은 날</b>: 비·눈이 1mm 미만이고, 하루 평균 바람이 8m/s 미만이고, 낮 최고기온이 그곳에 맞는 범위인 날. 범위는 해변 27~34°(물놀이), 섬 17~28°, 산 10~25°(산행), 그 밖의 명소 13~27°(걷기).</li>
<li><b>높이 고치기</b>: 장소에서 가장 가까운 관측소(높이가 비슷한 곳을 먼저)를 쓰고, 기온은 관측소와 장소의 높이 차이만큼 낮춥니다(100m에 0.65°). 산은 정상이 아니라 산 아래와 정상의 가운데 높이를 걷는 것으로 봅니다.</li>
<li><b>주말마다의 비율</b>: 그 주말(토·일)과 앞뒤 일주일씩, 16일을 10년치 모아 160일 가운데 기록이 있는 날 중 좋은 날이 몇 %였는지 셉니다. 앞으로 1년의 주말 52개에 이 비율을 매기고, 가장 높은 주말이 그곳의 ‘제철 주말’입니다.</li>
<li><b>눈꽃을 볼 수 있는 날</b>: AI가 눈꽃·겨울 질문에 추천한 해발 500m 이상 산만 따로 셉니다. 지난 사흘 안에 영하권에서 눈이 왔고, 그날은 눈비가 없고 정상 기온이 2° 이하인 날.</li>
<li><b>여행 달력</b>: AI 2곳 이상이 추천한 야외 장소 가운데 그 달에 제철인 곳(그 달에서 비율이 가장 높은 주말이 50% 이상이고 그곳 1년 최고의 85% 이상, 겨울 석 달은 눈꽃 산도 포함)을 후보로 둡니다. 추천한 AI가 많은 곳, 좋은 날이 많은 곳, 가까운 곳 순서로 고르되 같은 곳은 한 번만 넣고, 옆 달과 종류가 같으면 조금 뒤로 미룹니다. ‘다른 곳’을 누르면 그 달의 다음 후보로 바뀌고, 고른 달력은 이 기기에만 저장됩니다.</li>
<li><b>이번 주 제철 소식</b>: 같은 기준으로 이번 주말이 제철인 곳과, 앞으로 4주 안에 제철을 맞는 곳을 이른 주말, 추천한 AI가 많은 순서로 보여 줍니다. 한 주가 지나면 목록이 바뀝니다.</li>
<li><b>AI 답 캡처에 빨간 펜</b>: 첫 화면에 캡처(스크린샷)를 올리면 이 기기 안에서 글자를 읽어(tesseract.js, 처음 한 번 약 6MB를 받음) 여행지 이름 위에 제철 주말을 손글씨로 적습니다. 맨 위에는 추천한 야외 여행지 가운데 몇 월에 가라는 말이 있는 곳이 몇 곳인지(“몇 월? 0/7”)와, 그 답이 기록과 가장 크게 벌어진 한 줄을 적습니다. AI가 말한 철이 기록의 제철과 같으면 동그라미, 다르면 줄을 긋고 기록의 철을 적되, 두 철의 가장 좋은 주말이 10%p 안이면 같은 철로 봅니다. 꽃·단풍·피서처럼 볼거리가 철을 정하는 문장은 줄을 긋지 않고 그 철 안의 가장 좋은 주말을 적습니다. 눈꽃은 눈 온 뒤 사흘 안의 맑고 추운 날을 센 대용 지표입니다. 휴대폰 캡처도 PC 화면 캡처도 되고, PC 전체 화면 캡처는 옆의 채팅 목록을 빼고 답이 있는 자리만 오려 채점합니다(PC에서는 복사한 캡처를 Ctrl+V로 붙이거나 끌어다 놓아도 됩니다). 줄 사이가 좁아 날짜를 적을 자리가 없으면 그 줄 위를 벌려 자리를 내고 적습니다. 여행지 이름의 한 글자를 닮은 글자로 잘못 읽으면(‘해문대’) 바로잡되, 세 글자 이상인 이름이 낱말 처음에 있고 자모 하나만 다르며 후보가 하나일 때만 그렇게 합니다. 흐리게 읽힌 낱말이 든 문장에는 줄을 긋지 않습니다. 캡처와 읽은 글자는 어디로도 보내지 않고, 고친 그림은 저장하거나 보낼 수 있습니다.</li>
<li><b>AI 답 붙여 넣기</b>: 붙여 넣은 글에서 이번 주 AI 추천에 있는 국내 장소 이름을 찾아(긴 이름부터, 띄어쓰기 무시) 장소마다 제철 주말과 이번 토요일 판정을 붙입니다. 글은 브라우저 안에서만 읽고 어디로도 보내지 않습니다.</li>
</ul>
<h2>떠나기 전 확인: 이번 주말 예보 판정 규칙</h2>
<ul>
<li><b>가기 좋음 / 애매 / 피하세요</b>: 날씨 코드(맑음 1.0 ~ 비 0.15 ~ 뇌우 0)에 강수확률을 곱해 깎고, 바람 45km/h 이상, 최저 −12° 이하(−15° 이하는 크게), 한낮에도 −10° 이하면 더 깎습니다. 산은 좌표가 정상 부근이라 산 아래보다 춥게 나옵니다. 0.7 이상 좋음, 0.4 미만 피하세요. 눈꽃·겨울 질문에 나온 산은 눈 예보를 감점하지 않습니다.</li>
<li><b>눈꽃이 남아 있을 곳</b>: 지난 사흘 적설 1cm 이상이고 주말 낮 최고기온 2° 이하.</li>
<li><b>AI n/6</b>: 최근 4주 동안 그 AI가 한 번이라도 이 장소를 답에 넣었으면 1로 셉니다.</li>
<li><b>대신 갈 곳</b>: 피할 곳마다, 그 장소에서 80km 안에 있고 그날 '가기 좋음'인 곳(AI 2곳 이상 추천) 중 추천한 AI가 가장 많은 곳(같으면 가까운 곳) 하나. 산은 산, 바다는 바다, 섬은 섬을 먼저 찾고, 없으면 '근처 명소'처럼 종류를 밝혀 다른 곳을 붙입니다. 추위 때문에 피하는 곳이면 한낮이 4° 이상 따뜻한 곳만 제안합니다.</li>
<li><b>강수확률 30% 아래의 비·눈</b>: 일별 날씨 코드는 그날 가장 궂은 시간 기준이라, '흐림, 비 조금'으로 부르고 감점도 줄입니다.</li>
<li><b>AI별 피할 곳 비율</b>: 이번 주말 판 발견의 AI별 비율은, 그 AI가 최근 4주 동안 추천한 국내 장소(10곳 이상인 AI만) 중 그날 '피하세요'인 곳의 비율입니다. 차이가 10%p보다 작으면 순위를 매기지 않고 '비슷하다'고 적습니다.</li>
</ul>
<h2>지켜보는 곳</h2>
<p>장소 옆 '지켜보기'를 누르면 이 기기(브라우저 저장소)에만 저장되고 서버로 보내지 않습니다. <a href="weekend.html">이번 주말 판</a> 맨 위에 그곳의 토·일 판정이 모이고, '금요일 알림'을 넣으면 알림 링크에 지켜보는 곳과 출발지가 담겨 다른 기기에서 열어도 같은 목록이 나옵니다.</p>
<p>AI 답은 GenRank.com이 매주 측정하고, 이 사이트는 매일 오전 6시와 금요일 오후 5시(KST)에 GenRank.com 응답과 예보를 다시 읽어 새로 만듭니다. 판정 규칙과 10년 기록을 세는 규칙은 <a href="{REPO}/tree/main/tests" rel="noopener">테스트</a>로 고정해 두었습니다.</p>
<h2>배포할 때마다 스스로 재는 것</h2>
<ul>
<li><b>휴대폰 360px 실측</b> (<a href="screens/mobile-check.json">mobile-check.json</a>): 11쪽을 열어 가로 넘침, 누르는 곳 24px, 글자 12px, 명암비 4.5:1, 첫 HTML의 달력이 스크립트가 그린 달력과 같은지, 첫 화면에서 두 귀와 듣기 단추, ‘받은 AI 답에 갈 날짜 달기’ 줄이 스크롤 없이 보이는지 잽니다. 같은 첫 화면을 1280px 폭으로도 열어 휴대폰에서 달라지는 배치(글자 크기, 단 수, 줄 수)를 나란히 적습니다.</li>
<li><b>디자인 전수 검사</b> (같은 파일의 design_summary): 11쪽에서 보이는 요소 전부의 계산된 스타일을 읽어 그라데이션, 그림자, 흐림 효과, 모서리를 둥글린 상자, 한쪽에만 두른 색 띠, 이모지가 몇 개인지 세고, 실제로 쓰인 글꼴과 글자 색, 바탕색을 모두 적습니다.</li>
<li><b>핵심 흐름 {FLOW_STEPS}단계</b> (<a href="screens/flow-check.json">flow-check.json</a>): 첫 화면에서 스크롤 없이 듣기 단추와 ‘받은 AI 답에 갈 날짜 달기’ 줄이 보이고 누르면 붙여 넣는 칸이 나오는지, 캡처를 올리면 붙여 넣었을 때와 같은 곳에 같은 판정이 적히고 그림이 밖으로 나가지 않는지(휴대폰 캡처, PC 전체 화면 캡처, <a href="screens/mobile-capture.png">그림</a>), 접어 둔 구획이 제목 줄이나 메뉴로 펼쳐지는지, 붙여 넣기, 담기, 바꾸기, 캘린더 파일, 보낸 링크, 다시 온 사람의 화면(<a href="screens/return-visit.png">그림</a>), 구독 파일, 연휴, 연차를 붙인 연휴, 근거 쪽을 실제 브라우저로 눌러 봅니다.</li>
<li><b>상태 안내</b>: 같은 검사가 빈 결과, 느린 응답, 요청 실패를 일부러 일으켜 화면에 뜬 문구를 적고 화면을 남깁니다. <a href="screens/state-capture-empty.png">캡처에서 글자를 읽지 못했을 때</a>, <a href="screens/state-empty.png">조건에 맞는 곳이 없을 때</a>, <a href="screens/state-slow.png">지도를 받는 동안</a>, <a href="screens/state-error.png">지도를 받지 못했을 때</a>.</li>
<li><b>모든 주소</b> (<a href="screens/url-check.json">url-check.json</a>): sitemap.xml의 주소를 하나씩 요청해 200으로 열리는지, 쪽마다 제목·설명·공유 그림·출처 줄이 있는지 종류별(장소, 질문, 달, 테마, 근거)로 세고, 종류마다 실제 주소 하나와 그 쪽의 제목·설명·공유 그림 주소를 적습니다. 제목·설명·공유 그림이 쪽마다 다른지(서로 다른 값의 수)와 공유 그림 파일이 200으로 열리는지도 셉니다.</li>
</ul>
<h2>AI 사용 내역</h2>
<p>코드, 화면 문구, 디자인은 Anthropic의 Claude(Claude Code)로 작성했습니다. 기획 방향 결정과 공개·제출은 제작자가 했습니다. 사이트에 보이는 AI 추천은 GenRank.com이 각 AI 서비스에 질문해 모은 결과이며, 이 사이트가 AI에게 새로 묻지 않습니다. 글꼴은 Pretendard(SIL OFL), 빨간 펜 글씨는 나눔손글씨 펜(SIL OFL), 공유 그림은 Noto Sans CJK(SIL OFL)를 씁니다. 캡처의 글자는 tesseract.js와 한국어 인식 자료(둘 다 Apache-2.0, 저장소에 포함)로 기기 안에서 읽습니다.</p>
<h2>한계</h2>
<p>예보는 지점 하나(장소 좌표)의 값이라 산 정상과 입구 날씨가 다를 수 있습니다. 이름이 같은 다른 장소가 검색되면 위치가 틀릴 수 있어, 장소 페이지마다 위치 출처(Wikidata) 링크를 붙였습니다.</p>
<p>지난 10년 기록은 그 장소가 아니라 가까운 관측소(대부분 도시와 해안)의 값입니다. 높은 산은 관측소보다 비와 눈이 잦아 실제 좋은 날은 적을 수 있고, 단풍·벚꽃 같은 볼거리의 때는 따로 세지 않습니다. 관측 기록의 하루는 한국 시간 오전 9시부터 다음 날 9시까지라 하루 안의 소나기 시각은 알 수 없습니다. 과거의 비율이지 그 주말의 예보가 아니어서, 달력에 넣은 일정은 전날 저녁 알림에서 실제 예보를 한 번 더 확인하도록 만들었습니다.</p>
</section>"""
    return page_of("about", "데이터 출처(GenRank.com, Open-Meteo, NOAA 10년 관측 기록, Wikidata), 제철 주말과 10년 기록표를 세는 규칙, 매주 바뀌는 것, 2027년 연휴와 연차, AI 답 문장을 세는 법, 스스로 재는 검사, AI 사용 내역.", body)


# ------------------------------------------------------------------ 빌드
META: dict = {}
BUILT = ""


def build(today: date | None = None):
    global META, BUILT, THIS_SAT, TODAY
    raw = json.loads((ROOT / "data" / "places.json").read_text("utf-8"))
    today = today or datetime.now(timezone(timedelta(hours=9))).date()
    meta, places, sat, sun = prepare(raw, today)
    META = meta
    PLACES[:] = places
    THIS_SAT = sat
    TODAY = today
    sf = ROOT / "data" / "status.json"
    META["status"] = json.loads(sf.read_text("utf-8")) if sf.exists() else {}
    # 예보 기준 시각: 새로 받지 못해 지난번 예보로 채운 곳이 있으면(fc_at) 그 예보를 받은 시각을 적는다
    BUILT = (meta.get("fc_at") or meta.get("built_at", ""))[:16].replace("T", " ")
    if SITE.exists():
        shutil.rmtree(SITE)
    for d in ("p", "q", "t", "m", "og/p", "og/q", "og/t", "og/m", "data"):
        (SITE / d).mkdir(parents=True, exist_ok=True)
    shutil.copytree(ROOT / "static", SITE / "static")
    (SITE / "static" / "notices.js").write_text(
        "// scripts/notices.py 에서 만든 파일: 빈 결과·느림·오류 안내 문구\nwindow.NOTICES=" + json.dumps(NOTICES, ensure_ascii=False) + ";\n", "utf-8")
    total = len(meta.get("models", [])) or 6

    (SITE / "data" / "hear.json").write_text(json.dumps(hear_data(places), ensure_ascii=False, separators=(",", ":")), "utf-8")
    (SITE / "index.html").write_text(index_page(places, sat, sun), "utf-8")
    (SITE / "weekend.html").write_text(weekend_page(places, sat, sun), "utf-8")
    (SITE / "about.html").write_text(about_page(ks_all(places), total), "utf-8")
    (said_n, said_season, said_month, said_places), said_html = said_page(places, sat)
    (SITE / "said.html").write_text(said_html, "utf-8")
    og.render(SITE / "og/said.png", f"AI가 여행지를 소개한 문장 {said_n}개", f"몇 월을 말한 문장 {said_month}개 · 철을 말한 문장 {said_season}개 · 문장 전부와 10년 기록의 제철 주말", [])
    urls = ["", "weekend.html", "about.html", "said.html"]
    good, avoid, *_ = pick(places, ORIGINS["서울"], "sat", "all", "day")
    og.render(SITE / "og/weekend.png", "이번 주말에 떠난다면", f"{ko_day(sat)}–{ko_day(sun)} 예보로 다시 본 AI 추천지",
              [(p["name"], p["w"]["sat"]["label"], p["w"]["sat"]["verdict"]) for p, _ in (good[:2] + avoid[:2])])
    f = weekend_fact(places)
    ks = [p for p in places if p.get("korea") and p["w"]]
    chosen = [r for r in yearplan.plan([(p, km(ORIGINS["서울"], (p["lat"], p["lng"]))) for p in ks], sat) if r]
    sats = climate.saturdays(sat)
    if len(blind.pairs(ks, sat, total)) >= 3:   # 첫 화면과 같은 말을 하는 공유 그림: 이름을 가린 두 귀
        og.ears(SITE / "og/index.png", f"AI {total}곳이 권하면, 내 선택이 바뀔까?", "이름을 가린 여행지 두 곳을 소리로 고르고, AI 추천 수를 본 뒤 다시 정합니다")
    else:
        og.render(SITE / "og/index.png", "AI 추천 여행지, 언제 가야 할까",
                  f"AI {total}곳이 추천한 곳마다, 지난 10년 날씨로 찾은 제철 주말",
                  [(f"{sats[i].month}월 {p['name']}", yearplan.wk(sats[i]), "snow" if k == "snow" else "best") for p, _, k, i, _ in chosen[:4]]
                  or [(p["name"], p["w"]["sat"]["label"], p["w"]["sat"]["verdict"]) for p, _ in (good[:2] + avoid[:2])])

    og.render(SITE / "og/about.png", "판정 규칙과 데이터 출처", "AI 추천 × 주말 예보 × 10년 관측 기록 · GenRank.com · Open-Meteo · NOAA", [])
    names, qtexts = {}, {}
    for p in places:
        p["label"] = distinct(names, p["name"])
        (SITE / "p" / f"{fname(p['slug'])}.html").write_text(place_page(p, sat, sun), "utf-8")
        urls.append(purl(p["slug"]))
        og.render(SITE / "og/p" / f"{fname(p['slug'])}.png", p["name"],
                  f"AI {total}곳 중 {p['ai_count']}곳 추천 · 이번 주말 예보",
                  [(f"{'토' if k == 'sat' else '일'} {ko_day(d)}", p["w"][k]["label"], p["w"][k]["verdict"])
                   for k, d in (("sat", sat), ("sun", sun)) if k in p["w"]]
                  + ([("제철 주말", yearplan.wk(date.fromisoformat(p["o"]["day"])), "best")] if p.get("o") else []))
    qs = {}
    for t in meta.get("themes", []):
        for q in t.get("questions", []):
            qs[q["slug"]] = q["text"]
    for p in places:
        for q in p["questions"]:
            qs.setdefault(q["slug"], q["text"])
    for slug, text in qs.items():
        if not any(any(q["slug"] == slug for q in p["questions"]) for p in places):
            continue
        (SITE / "q" / f"{fname(slug)}.html").write_text(question_page(slug, text, places, sat, distinct(qtexts, text)), "utf-8")
        urls.append(qurl(slug))
        og.render(SITE / "og/q" / f"{fname(slug)}.png", f"“{text}”", "AI 답에 나온 곳마다 붙인 제철 주말", [])
    for t in THEME_NAME:
        (SITE / "t" / f"{t}.html").write_text(theme_page(t, places), "utf-8")
        urls.append(f"t/{t}.html")
        og.render(SITE / "og/t" / f"{t}.png", f"AI 추천 {THEME_NAME[t]}", "비 오는 주말에 갈 곳" if t == "indoor" else "곳마다 다른 제철 주말", [])

    for m in range(1, 13):
        rows, html_text = month_page(m, places, sat)
        (SITE / "m" / f"{m}.html").write_text(html_text, "utf-8")
        urls.append(f"m/{m}.html")
        og.render(SITE / "og/m" / f"{m}.png", f"{m}월에 가기 좋은 곳", "AI 추천지 중 지난 10년 날씨가 좋았던 곳",
                  [(p["name"], yearplan.wk(climate.saturdays(sat)[i]), "snow" if k == "snow" else "best") for p, k, i, _ in rows[:4]])

    # 캘린더 구독 피드: 주말마다 그 주말이 제철인 곳 (scripts/feed.py). 배포마다 새로 쓴다
    stamp = datetime.now(timezone.utc)
    (SITE / "feed.ics").write_bytes(feed.ics(feed.events(ks_all(places), sat, SITE_URL, total, str(meta.get("week") or ""), stamp)).encode("utf-8"))
    # 연차 계획표의 계획마다 캘린더 파일: 연차 낼 날과 쉬는 기간, 그때 제철인 곳 (feed.leave_events)
    (SITE / "leave").mkdir(exist_ok=True)
    for n, longest, season in yearplan.leave_plans(yearplan.bridge_picks(ks_all(places), TODAY)):
        for kind, plan in (("long", longest), ("season", season)):
            (SITE / "leave" / f"{n}-{kind}.ics").write_bytes(feed.ics(
                feed.leave_events(plan, n, kind, SITE_URL, total, str(meta.get("week") or ""), stamp),
                name=f"2027년 연차 {n}일 계획", refresh=False).encode("utf-8"))
    lastmod = today.isoformat()
    (SITE / "sitemap.xml").write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
        'xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">'
        + "".join(f"<url><loc>{e(SITE_URL + '/' + u)}</loc><lastmod>{lastmod}</lastmod>"
                  f"<image:image><image:loc>{e(SITE_URL + '/' + og_of(u))}</image:loc></image:image></url>\n" for u in urls)
        + "</urlset>\n", "utf-8")
    (SITE / "robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: {SITE_URL}/sitemap.xml\n", "utf-8")
    (SITE / ".nojekyll").write_text("", "utf-8")
    (SITE / "404.html").write_text(page(f"찾는 페이지가 없어요 | {NAME}", "페이지를 찾지 못했습니다.",
                                        '<section class="lead"><h1>찾는 장소 페이지가 없어요</h1><p class="sub">이번 주 AI 답에서 빠진 곳일 수 있어요. '
                                        f'<a href="{SITE_URL}/">여행 달력으로 돌아가기</a></p></section>',
                                        "404.html", "og/index.png", depth=f"{SITE_URL}/"), "utf-8")
    # 화면 스크립트가 읽는 자료에도 같은 인용을 쓴다 (그림 글자가 있던 주에만 다시 쓴다)
    dirty = False
    for p in raw["places"]:
        for q in p.get("quotes") or []:
            t = clean_quote(q.get("text"))
            if t != (q.get("text") or ""):
                q["text"], dirty = t, True
    if dirty:
        (SITE / "data" / "places.json").write_text(json.dumps(raw, ensure_ascii=False), "utf-8")
    else:
        shutil.copy(ROOT / "data" / "places.json", SITE / "data" / "places.json")
    if (ROOT / "data" / "status.json").exists():
        shutil.copy(ROOT / "data" / "status.json", SITE / "data" / "status.json")
    if META.get("mock") and (ROOT / "data" / "mock").exists():
        shutil.copytree(ROOT / "data" / "mock", SITE / "mock")
    print(f"pages: {len(urls)} (places {len(places)}, questions {len(qs)})")


if __name__ == "__main__":
    build()
