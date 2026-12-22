"""여행 달력: 앞으로 열두 달, 한 달에 한 곳을 그곳의 제철 주말에 꽂는다. 이번 주 제철 소식(news), 지난 판과 달라진 것(changes),
새 측정 주에 순위가 오른 곳(movers), 2027년 연휴마다 제철인 곳(holiday_picks)도 같은 기준으로 고른다. (외부 호출 없음)

고르는 규칙 (static/calendar.js 의 autoPlan 과 같다)
  1. AI 2곳 이상이 추천한 야외 장소 가운데, 그 달에 제철인 곳만 후보로 둔다.
     제철 = 그 달 가장 좋은 주말의 '좋은 날' 비율이 그곳 1년 최고의 85% 이상이고 50% 이상.
     12~2월에는 눈꽃 산도 넣는다 (눈꽃 날 비율이 그곳 최고의 75% 이상이고 15% 이상).
  2. 추천한 AI가 많은 곳 → 좋은 날이 많은 곳 → 가까운 곳 순서.
  3. 후보가 적은 달부터 채우고, 같은 곳은 한 번만. 옆 달과 종류(산·바다·섬·명소·눈꽃)가 같으면 AI 1곳만큼 뒤로 미루고,
     그래도 같으면 종류가 다른 곳을 먼저 넣는다.
"""
from __future__ import annotations

import re
from datetime import date, timedelta

from climate import SPAN_WORD, saturdays

NEAR_PEAK, MIN_GOOD = 0.85, 50
SNOW_NEAR, SNOW_MIN = 0.75, 15
WINTER = (12, 1, 2)

# 2027년의 사흘 이상 연휴 10번: (첫날, 날 수, 이름). 우주항공청 「2027년 월력요항」(2026-06-29 발표)의 주5일 기준 연휴 그대로.
HOLIDAY_SRC = "https://www.korea.kr/briefing/pressReleaseView.do?newsId=156768474"
HOLIDAYS = [(date(2027, 1, 1), 3, "새해 첫 연휴"), (date(2027, 2, 6), 4, "설 연휴"), (date(2027, 2, 27), 3, "삼일절 연휴"),
            (date(2027, 5, 1), 3, "노동절 연휴"), (date(2027, 7, 17), 3, "제헌절 연휴"), (date(2027, 8, 14), 3, "광복절 연휴"),
            (date(2027, 9, 14), 3, "추석 연휴"), (date(2027, 10, 2), 3, "개천절 연휴"), (date(2027, 10, 9), 3, "한글날 연휴"),
            (date(2027, 12, 25), 3, "성탄절 연휴")]


def wk(sat: date) -> str:
    """토요일 → '10/16–17', 달이 바뀌면 '7/31–8/1'."""
    sun = sat + timedelta(days=1)
    return f"{sat.month}/{sat.day}–" + (f"{sun.day}" if sun.month == sat.month else f"{sun.month}/{sun.day}")


def span(first: date, n: int) -> str:
    """연휴의 첫날과 날 수 → '10/9–11', 달이 바뀌면 '2/27–3/1'."""
    last = first + timedelta(days=n - 1)
    return f"{first.month}/{first.day}–" + (f"{last.day}" if last.month == first.month else f"{last.month}/{last.day}")


def base(n):
    return re.sub(r"(국립|도립|군립)공원$", "", re.sub(r"\s+", "", n))


def months(this_sat):
    """다음 주말이 든 달부터 열두 달: [(연, 월, [주말 번호…])]"""
    out = {}
    for i, s in enumerate(saturdays(this_sat)):
        out.setdefault((s.year, s.month), []).append(i)
    return [(y, m, idx) for (y, m), idx in out.items()][:12]


def best_in(pct, idx):
    i = max(idx, key=lambda k: (pct[k], -k))
    return i, pct[i]


def option(p, month, idx):
    """장소 하나가 그 달 후보인가: (종류, 주말 번호, 비율) 또는 None"""
    o = p.get("o")
    if not o or p["ai_count"] < 2:
        return None
    i, v = best_in(o["pct"], idx)
    if v >= MIN_GOOD and v >= NEAR_PEAK * max(o["pct"]):
        return o["kind"], i, v
    s = o.get("snow")
    if s and month in WINTER:
        i, v = best_in(s["pct"], idx)
        if v >= SNOW_MIN and v >= SNOW_NEAR * max(s["pct"]):
            return "snow", i, v
    return None


def candidates(rows, this_sat):
    """rows: [(장소, 거리)] → 달마다 후보 [(장소, 거리, 종류, 주말 번호, 비율)], 좋은 순서"""
    out = []
    for _, m, idx in months(this_sat):
        c = [(p, d, *op) for p, d in rows if (op := option(p, m, idx))]
        c.sort(key=lambda r: (-r[0]["ai_count"], -r[4], round(r[1])))
        out.append(c)
    return out


def plan(rows, this_sat):
    """달마다 한 곳. 제철인 곳이 없는 달은 None."""
    cands = candidates(rows, this_sat)
    chosen, used = [None] * len(cands), set()
    for k in sorted(range(len(cands)), key=lambda k: (len(cands[k]), k)):
        near = {chosen[j][2] for j in (k - 1, k + 1) if 0 <= j < len(cands) and chosen[j]}
        free = [r for r in cands[k] if base(r[0]["name"]) not in used]
        if not free:
            continue
        r = min(free, key=lambda r: (-(r[0]["ai_count"] - (r[2] in near)), r[2] in near, -r[4], round(r[1])))
        chosen[k] = r
        used.add(base(r[0]["name"]))
    return chosen


def value_at(x, k):
    """주말 번호 k 의 비율: 다음 주말이 0, 이번 주말 -1, 지난 주말 -2."""
    return x["now"] if k == -1 else x.get("prev", 0) if k == -2 else x["pct"][k]


def season_at(p, k, month):
    """한 주말이 그 장소의 제철인가: (종류, 비율) 또는 None. k 는 주말 번호(value_at). 기준은 option() 과 같다."""
    o = p.get("o")
    if not o or p["ai_count"] < 2:
        return None
    v = value_at(o, k)
    if v >= MIN_GOOD and v >= NEAR_PEAK * max(o["pct"]):
        return o["kind"], v
    s = o.get("snow")
    if s and month in WINTER:
        v = value_at(s, k)
        if v >= SNOW_MIN and v >= SNOW_NEAR * max(s["pct"]):
            return "snow", v
    return None


def news(places, this_sat, weeks=4, back=0):
    """이번 주 제철 소식: 이번 주말(-1)과 앞으로 몇 주 안에 제철을 맞는 곳 [(장소, 주말 번호, 종류, 비율)].
    한 곳은 가장 이른 주말에 한 번만. 이른 주말 → 추천한 AI가 많은 곳 → 비율이 높은 곳 순서. 한 주가 지나면 목록이 바뀐다.
    back=1 이면 한 주 전 판(지난 주말부터)의 목록을 같은 번호 체계로 돌려준다."""
    out, seen = [], set()
    for k in range(-1 - back, weeks - back):
        sat = this_sat + timedelta(days=7 * (k + 1))
        rows = [(p, k, *hit) for p in places if (hit := season_at(p, k, sat.month))]
        for r in sorted(rows, key=lambda r: (-r[0]["ai_count"], -r[3])):
            if base(r[0]["name"]) not in seen:
                seen.add(base(r[0]["name"]))
                out.append(r)
    return out


def why(kind, v):
    return f"지난 10년 이 무렵, {SPAN_WORD[kind]} {v}%"


def changes(places, this_sat, weeks=4):
    """지난 주말판과 견준 이번 판의 제철 소식: (새로 실린 곳 [(장소, 주말 번호, 종류, 비율)], 빠진 곳 [(장소, …)])."""
    before, now = news(places, this_sat, weeks, back=1), news(places, this_sat, weeks)
    was, here = {base(r[0]["name"]) for r in before}, {base(r[0]["name"]) for r in now}
    return [r for r in now if base(r[0]["name"]) not in was], [r for r in before if base(r[0]["name"]) not in here]


def movers(places, n=3):
    """새 측정 주에 GenRank.com 분야 순위가 오른 야외 여행지 [(장소, 분야, 지난 순위, 이번 순위)]. 많이 오른 순서, 한 곳은 한 번.
    지난 순위가 없으면(새로 순위에 든 곳) 지난 순위를 None 으로 둔다."""
    out = []
    for p in places:
        if not p.get("o") or p["ai_count"] < 2:
            continue
        best = None
        for theme, r in (p.get("rank") or {}).items():
            if not r.get("rank"):
                continue
            gain = (r["prev"] - r["rank"]) if r.get("prev") else 0
            if (r.get("prev") is None or gain > 0) and (best is None or gain > best[0]):
                best = (gain, theme, r.get("prev"), r["rank"])
        if best:
            out.append((best[0], p, *best[1:]))
    out.sort(key=lambda r: (-r[0], r[4], -r[1]["ai_count"]))
    seen, picked = set(), []
    for _, p, theme, prev, rank in out:
        if base(p["name"]) not in seen:
            seen.add(base(p["name"]))
            picked.append((p, theme, prev, rank))
    return picked[:n]


def holiday_hit(p, k, month):
    """연휴 하나가 그 장소의 제철인가: (종류, 비율) 또는 None. k 는 HOLIDAYS 의 번호. 기준은 주말(option)과 같다."""
    o = p.get("o")
    if not o or p["ai_count"] < 2 or len(o.get("runs") or []) <= k:
        return None
    v = o["runs"][k]
    if v >= MIN_GOOD and v >= NEAR_PEAK * max(o["pct"]):
        return o["kind"], v
    s = o.get("snow")
    if s and month in WINTER and len(s.get("runs") or []) > k:
        v = s["runs"][k]
        if v >= SNOW_MIN and v >= SNOW_NEAR * max(s["pct"]):
            return "snow", v
    return None


def holiday_picks(places, today):
    """아직 오지 않은 연휴마다 제철인 곳: [(번호, 첫날, 날 수, 이름, [(장소, 종류, 비율)…])]. 추천한 AI가 많은 곳 → 비율이 높은 곳 순서."""
    out = []
    for k, (first, n, name) in enumerate(HOLIDAYS):
        if first + timedelta(days=n - 1) < today:
            continue
        rows = [(p, *hit) for p in places if (hit := holiday_hit(p, k, first.month))]
        rows.sort(key=lambda r: (-r[0]["ai_count"], -r[2]))
        seen, uniq = set(), []
        for r in rows:
            if base(r[0]["name"]) not in seen:
                seen.add(base(r[0]["name"]))
                uniq.append(r)
        out.append((k, first, n, name, uniq))
    return out


def holiday_of(sat: date):
    """그 주말이 연휴에 걸리면 연휴 이름과 날짜: ('한글날 연휴', '10/9–11'). 아니면 None."""
    for first, n, name in HOLIDAYS:
        if sat <= first + timedelta(days=n - 1) and sat + timedelta(days=1) >= first:   # 토·일 중 하루라도 연휴 안
            return name, span(first, n)
    return None
