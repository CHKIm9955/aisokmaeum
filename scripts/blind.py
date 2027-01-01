"""이름을 가리고 소리로 고르기 (첫 화면의 #blind): 두 곳을 왼쪽 귀와 오른쪽 귀에 맞대고, 고른 뒤 AI 추천 수를 보여 주고 바꿀지 물은 다음 이름을 연다.

짝: 한쪽은 GenRank.com 측정에서 AI 6곳이 모두 권한 곳, 다른 쪽은 2~3곳만 권한 곳. 어느 귀인지는 적지 않는다.
소리의 재료는 두 가지다. 녹음한 소리가 아니라 static/blind.js 가 그 자리에서 만든다.
  1) 그곳에 있는 것: GenRank.com 이 그곳을 센 분야(해변, 섬, 산)와 AI 답 문장의 낱말(계곡, 갈대…), 장소 이름(절, 마을)
  2) 그 주말의 10년: 토·일 이틀의 관측 기록 10년치 (첫 화면의 다른 듣기와 같은 판정)
"""
import re

import climate
import redpen

FEW = (2, 3)      # '덜 권한 곳': 이만큼의 AI만 권한 곳
ROUNDS = 5
# 무엇이 들리는지 말한 낱말. '조용한·고요한'은 소리가 없다는 말이라 따로 센다
HEARD = re.compile(r"소리|들리|들려|들으며|귀를|귀에|메아리|울려|울림|지저귀|속삭|철썩|졸졸|음악|노래")
QUIET = re.compile(r"조용|고요|한적|적막")
SEEN = re.compile(r"풍경|경치|전망|경관|야경|조망|절경|한눈|볼거리|감상|사진|일출|일몰|노을|낙조|해돋이|화려|아름|수려|펼쳐|기암|단풍|설경|눈꽃|상고대|에메랄드|붉|드론쇼|구경")

TEMPLE = re.compile(r"(?:사|암|사찰|산사)$|용궁사|석굴암|해인사|산지승원|장경판전")
REED = re.compile(r"습지|늪|갯벌|갈대")
SHORE = re.compile(r"해변|해수욕장|해안|해상|태종대|대왕암|정동진|간절곶|용궁사")
WIDE = {"제주", "제주도", "부산", "서울", "강릉", "속초", "여수", "전주", "경주", "통영", "거제", "부여", "단양", "평창", "신안군"}   # 한 소리로 들려줄 수 없는 넓은 곳
INLAND = {"남이섬", "선재도", "강화도", "석모도", "교동도"}   # 섬 분야에 있지만 파도로 들려주지 않는 곳(강 가운데이거나 갯벌 쪽)
STREAM = re.compile(r"계곡|폭포|물길")
NAMES = {"wave": "파도", "stream": "계곡물", "temple": "처마 끝 풍경", "reed": "갈대", "forest": "숲을 지나는 바람", "steps": "걷는 발소리"}


def said_words(rows):
    """소개한 문장(build.said_rows)에서 센 것: (서로 다른 문장 수, 보이는 것을 말한 문장, 들리는 것을 말한 문장, 조용하다고 말한 문장).
    한 문장이 여러 곳을 함께 소개해도 여기서는 한 번만 센다."""
    t = {r[1]["text"] for r in rows}
    return len(t), *(sum(1 for x in t if w.search(x)) for w in (SEEN, HEARD, QUIET))


REGION = "서울|부산|제주|강릉|경주|전주|속초|여수|태안|거제|통영|강원|충남|충북|전남|전북|경남|경북|인천|대전|대구|울산"


def core(name):
    """같은 곳의 다른 이름을 맞대 볼 이름: '주왕산 국립공원'·'주왕산', '제주 (우도)'·'우도', '서울 창덕궁'·'창덕궁', '남산 공원'·'남산'."""
    n = re.sub(rf"^(?:{REGION})\s+(?=\S)", "", name).strip()
    n = re.sub(r"[\s()·]", "", n if n.startswith("(") else re.sub(r"\s*\([^)]*\)$", "", n))
    return re.sub(r"(?:국립|도립|군립)?공원$", "", n) or name


def split(ks, total):
    """첫 화면에서 견주는 두 묶음: (AI가 모두 권한 곳, 2~3곳만 권한 곳). 같은 곳이 다른 이름으로도 나오면 가장 많이 권한 이름 하나만 센다."""
    best = {}
    for p in sorted(ks, key=lambda p: (-p["ai_count"], -p["mentions"], p["name"], p["slug"])):
        best.setdefault(core(p["name"]), p)
    one = list(best.values())
    return [p for p in one if p["ai_count"] >= total], [p for p in one if p["ai_count"] in FEW]


def part_of(text, name):
    """AI 답 문장에서 그곳을 말한 구절만: 여러 곳을 늘어놓은 문장의 다른 곳 이야기를 그곳 소리로 쓰지 않게."""
    s, e = redpen.name_span(text, (name, name.split()[0]))
    return redpen.part_at(text, s, e, redpen.SENTENCE)


def sounds(p):
    """그곳에 있는 것의 소리 [(소리, 근거)] 많아야 둘. 근거는 이름을 연 뒤 화면에 적는다."""
    name, th, out = p["name"], p["themes"], []
    for q in p.get("quotes") or []:
        # 곳 이름이 하나뿐인 구절에서만 낱말을 읽는다
        part = part_of(q["text"], name)
        m = STREAM.search(part) or REED.search(part)
        if m and name.split()[0] in part and part.count(",") + part.count("·") < 2:
            out.append(("stream" if STREAM.search(m.group()) else "reed", f'AI 답의 낱말 “{m.group()}”'))
            break
    if TEMPLE.search(name):
        out.append(("temple", "절"))
    if REED.search(name):
        out.append(("reed", "이름의 습지"))
    if SHORE.search(name) or (("beach" in th or "island" in th) and name not in INLAND):
        out.append(("wave", f'GenRank.com {"해변" if "beach" in th else "섬"} 분야' if th and {"beach", "island"} & set(th) else "이름의 바닷가"))
    if "mountain" in th or "park" in th:
        out.append(("forest", f'GenRank.com {"산" if "mountain" in th else "국립공원"} 분야'))
    if not out:
        out.append(("steps", "걸어서 도는 곳"))
    seen, res = set(), []
    for k, why in out:
        if k not in seen:
            seen.add(k)
            res.append((k, why))
    return res[:2]


def quote_of(p):
    """이름을 연 뒤 보여 줄 AI 답 한 문장: 그곳 하나를 소개한 문장(그곳 이름으로 시작하고, 여러 곳을 늘어놓지 않은 것) 가운데 가장 짧은 것. 없으면 None."""
    name = p["name"].split(" (")[0]
    key = name.replace(" ", "")
    ok = []
    for q in p.get("quotes") or []:
        t = q["text"].replace(" ", "")
        i = t.find(key)
        if i == 0 and t.count("·") + t.count(",") + t.count("/") <= 2 and len(t) - len(key) >= 10 and re.match(r"(?:\([^)]*\))?(?::|—|은|는|이|가|에서)", t[len(key):]):
            ok.append(q)
    return min(ok, key=lambda q: (len(q["text"]), q["model"])) if ok else None


def pairs(ks, sat, total):
    """짝 다섯: [(AI가 모두 권한 곳, 2~3곳만 권한 곳)]. 두 곳의 큰 소리가 서로 다르고, 사진과 소개 문장과 10년 기록이 있는 곳만.
    많이 불린 순서로 고르고, 같은 소리의 짝이 되풀이되지 않게 돌아가며 고른다. 같은 측정 주에는 늘 같은 짝이다."""
    def fit(p):
        return p["name"] not in WIDE and p.get("photo") and quote_of(p) and days(p, sat)
    by = lambda p: (-p["mentions"], p["name"])  # noqa: E731
    most, less = split(ks, total)
    top = sorted((p for p in most if fit(p)), key=by)
    few = sorted((p for p in less if fit(p)), key=by)
    out, combos, names = [], {}, set()
    while len(out) < ROUNDS:
        best = None
        for i, a in enumerate(top):
            for j, b in enumerate(few):
                ka, kb = sounds(a)[0][0], sounds(b)[0][0]
                if ka == kb or {a["name"][:2], b["name"][:2]} & names or a["name"][:2] == b["name"][:2]:
                    continue
                cost = i + j + 40 * (combos.get(("a", ka), 0) + combos.get(("b", kb), 0)) + 60 * combos.get(frozenset((ka, kb)), 0)
                if best is None or cost < best[0]:
                    best = (cost, a, b, ka, kb)
        if not best:
            break
        _, a, b, ka, kb = best
        for k in (("a", ka), ("b", kb), frozenset((ka, kb))):
            combos[k] = combos.get(k, 0) + 1
        names |= {a["name"][:2], b["name"][:2]}
        out.append((a, b))
    return out


def days(p, sat):
    """그 주말 이틀의 10년, 하루씩: [[낮 최고기온, 날씨]…] 20일 (날씨: d 맑거나 흐림, r 비, s 눈, w 강풍, n 기록 없음).
    기온은 관측소와의 높이 차만큼 고친 값이고, 비나 눈이 온 날 낮 최고기온이 1도 이하이면 눈으로 본다. 계산할 수 없으면 []."""
    site = climate.site_of(p)
    if not site:
        return []
    st, shift = site[1], site[5]
    out = []
    for y in range(climate.YEARS[0], climate.YEARS[1] + 1):
        k = (climate.same_day(sat, y) - climate.START).days
        for i in (k, k + 1):
            t = climate.tmax_of(st["tmax"][i]) if i < climate.DAYS else None
            state = st["state"][i] if i < climate.DAYS else climate.UNKNOWN
            if t is None or state == climate.UNKNOWN:
                out.append([None, "n"])
            else:
                t = round(t + shift)
                out.append([t, "w" if state == climate.WINDY else "d" if state != climate.WET else "s" if t <= 1 else "r"])
    return out if sum(1 for t, _ in out if t is not None) >= 12 else []
