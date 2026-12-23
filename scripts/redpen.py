"""빨간 펜 채점: AI가 여행지를 소개하며 말한 철을 지난 10년 기록의 제철 주말과 맞춰 본다.

화면에서는 static/capture.js(marksOf)가 같은 규칙으로 캡처 위에 적고, 여기서는 근거 쪽(said.html)의 문장마다 적는 판정과
첫 화면 근거 구획의 숫자를 만든다. 규칙을 고치면 두 곳을 같이 고칠 것.
철 이름과 달은 static/calendar.js 의 SEASONS, 눈꽃 날짜를 붙일 문장인지는 winterAt, 주말 고르기는 bestOf 와 같다."""
import re

WINTER_ASK = re.compile(r"눈꽃|설경|상고대|눈 ?산행|겨울")
OTHER_SEASON = re.compile(r"봄|여름|가을|단풍|벚꽃|철쭉|진달래|유채|수국|억새|피서")
SNOW_MIN = 15  # 눈꽃 주말을 붙이는 문턱: 눈꽃 볼 날이 가장 잦은 주말이 이 비율 이상
# 몇 월: "10월에 가라"의 10월. "2026년 7월 등재"처럼 해가 붙은 달은 언제 가라는 말이 아니라 날짜라서 세지 않는다 (static/capture.js 의 saysMonth 와 같은 규칙)
MONTH_WORD = re.compile(r"(?<!\d)(?<!\d{4}년)(?<!\d{4}년\s)\d{1,2}\s*월")
NEAR = 10      # 말한 철의 가장 좋은 주말이 한 해의 제철 주말과 이 %p 안이면 "다른 철"이라 하지 않고 같은 철로 본다
# (적는 이름, 큰 철, 이 철을 말한 낱말, 그 철의 달). 단풍을 말하면 가을 석 달이 아니라 10~11월에서 고른다
SEASONS = (
    ("단풍철", "가을", re.compile(r"단풍"), (10, 11)),
    ("봄", "봄", re.compile(r"봄|벚꽃|철쭉|진달래|유채"), (3, 4, 5)),
    ("여름", "여름", re.compile(r"여름|수국|피서"), (6, 7, 8)),
    ("가을", "가을", re.compile(r"가을|억새"), (9, 10, 11)),
)
# 볼거리가 철을 정하는 말: 날씨 기록만으로 "다른 철"이라고 고치지 않는다 (청산도 유채꽃은 봄에 핀다)
# 여름 바다도 그렇다: 좋은 날이 적어도 물놀이는 여름에 한다 (check 의 beach)
SIGHT = re.compile(r"단풍|벚꽃|철쭉|진달래|유채|수국|억새|꽃|피서|서늘|시원|더위|계곡|물놀이|해수욕|래프팅|축제")
SEASON_OF = {3: "봄", 4: "봄", 5: "봄", 6: "여름", 7: "여름", 8: "여름", 9: "가을", 10: "가을", 11: "가을", 12: "겨울", 1: "겨울", 2: "겨울"}
CLAUSE, SENTENCE = "\n.!?,;", "\n.!?"
KINDS = ("same", "diff", "sight", "snow")
KIND_WORD = {"same": "기록과 같은 철", "diff": "기록과 다른 철", "sight": "볼거리의 철", "snow": "눈꽃"}


def part_at(text, s, e, stop):
    """이름(text[s:e])이 놓인 구절: 앞뒤로 stop 글자를 만날 때까지."""
    a, b = s, e
    while a > 0 and text[a - 1] not in stop:
        a -= 1
    while b < len(text) and text[b] not in stop:
        b += 1
    return text[a:b]


def winter_at(text, s, e):
    """이 이름에 눈꽃 날짜를 붙일 글인가: 글이 겨울 산행을 말하되, 이름이 놓인 구절이나 문장이 다른 철만 말하면 아니다
    ('겨울 눈꽃은 덕유산, 가을 단풍은 내장산'의 내장산). 이름이 놓인 구절(쉼표까지)이 먼저다."""
    if not WINTER_ASK.search(text):
        return False
    part, sent = part_at(text, s, e, CLAUSE), part_at(text, s, e, SENTENCE)
    if WINTER_ASK.search(part):
        return True
    if OTHER_SEASON.search(part):
        return False
    return bool(WINTER_ASK.search(sent)) or not OTHER_SEASON.search(sent)


def season_at(text, s, e):
    """이름이 놓인 구절이 말한 철 하나. 구절에 없으면 문장에서 찾고, 서로 다른 철을 함께 말했으면 None."""
    for stop in (CLAUSE, SENTENCE):
        part = part_at(text, s, e, stop)
        found = [x for x in SEASONS if x[2].search(part)]
        if found:
            return found[0] if all(x[1] == found[0][1] for x in found) else None
    return None


def best_in(arr, idx):
    """idx 가운데 값이 가장 큰 자리 (같으면 앞선 주말)."""
    b = idx[0]
    for i in idx:
        if arr[i] > arr[b]:
            b = i
    return b


def name_span(text, names):
    """문장에서 장소 이름이 놓인 자리 (s, e). 여러 이름 가운데 먼저 찾은 것. 못 찾으면 문장 전체."""
    for n in names:
        at = text.find(n) if n else -1
        if at >= 0:
            return at, at + len(n)
    return 0, len(text)


def check(text, s, e, pct, snow_pct, sats, beach=False):
    """문장 속 장소 하나(이름이 text[s:e])에 빨간 펜을 대면 무엇을 적는가.

    pct 는 주말마다 좋은 날 비율(1년, sats 와 같은 순서), snow_pct 는 눈꽃 볼 날 비율(기록이 없으면 None), sats 는 그 토요일들,
    beach 는 장소 분야가 바다인가(여름을 말했으면 볼거리의 철로 본다).
    돌려주는 값의 kind:
      "snow"  겨울 산행을 말한 문장이고 눈꽃 기록이 있는 곳. 눈꽃 볼 날이 가장 잦았던 주말(i)과 그 비율(pct)
      "same"  말한 철 안에 한 해의 제철 주말이 있다. 또는 볼거리를 말하지 않았어도 그 철의 가장 좋은 주말이 제철 주말과 NEAR %p 안이다(near)
      "sight" 철은 다르지만 문장이 볼거리(단풍·꽃·계곡·피서…)를 말하거나 여름 바다다. 고치지 않고 그 철 안의 가장 좋은 주말(si)과 비율만 적는다
      "diff"  말한 철과 기록의 제철이 다르다. avg 는 말한 철 주말들의 평균
      None    철을 말하지 않았거나, 서로 다른 철을 함께 말했거나, 겨울을 말했는데 눈꽃 기록이 없는 곳"""
    winter = winter_at(text, s, e)
    snow_arr = [min(99, v) for v in snow_pct or []]
    snow = winter and bool(snow_arr) and max(snow_arr) >= SNOW_MIN
    arr = snow_arr if snow else [min(99, v) for v in pct]
    every = list(range(len(arr)))
    i = best_in(arr, every)
    out = {"kind": "snow" if snow else None, "i": i, "pct": arr[i], "day": sats[i]}
    season = None if snow or winter else season_at(text, s, e)
    idx = [k for k in every if season and sats[k].month in season[3]]
    if not idx:
        return out
    si = best_in(arr, idx)
    out.update(season=season[0], si=si, in_pct=arr[si], in_day=sats[si], rec=SEASON_OF[sats[i].month],
               avg=round(sum(arr[k] for k in idx) / len(idx)))
    sight = SIGHT.search(part_at(text, s, e, SENTENCE)) or (beach and season[1] == "여름")
    near = not sight and si != i and arr[i] - arr[si] < NEAR
    out["kind"] = "same" if si == i or near else "sight" if sight else "diff"
    out["near"] = near
    return out


def tally(checks):
    """판정들을 세어 {"same": n, "diff": n, "sight": n, "snow": n, "none": n}."""
    out = dict.fromkeys(KINDS + ("none",), 0)
    for c in checks:
        out[(c or {}).get("kind") or "none"] += 1
    return out
