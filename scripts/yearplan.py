"""여행 달력: 앞으로 열두 달, 한 달에 한 곳을 그곳의 제철 주말에 꽂는다. 이번 주 제철 소식(news)도 같은 기준으로 고른다. (외부 호출 없음)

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


def wk(sat: date) -> str:
    """토요일 → '10/16–17', 달이 바뀌면 '7/31–8/1'."""
    sun = sat + timedelta(days=1)
    return f"{sat.month}/{sat.day}–" + (f"{sun.day}" if sun.month == sat.month else f"{sun.month}/{sun.day}")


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


def season_at(p, k, month):
    """한 주말이 그 장소의 제철인가: (종류, 비율) 또는 None. k 는 주말 번호(다음 주말이 0), 이번 주말은 -1. 기준은 option() 과 같다."""
    o = p.get("o")
    if not o or p["ai_count"] < 2:
        return None
    v = o["now"] if k < 0 else o["pct"][k]
    if v >= MIN_GOOD and v >= NEAR_PEAK * max(o["pct"]):
        return o["kind"], v
    s = o.get("snow")
    if s and month in WINTER:
        v = s["now"] if k < 0 else s["pct"][k]
        if v >= SNOW_MIN and v >= SNOW_NEAR * max(s["pct"]):
            return "snow", v
    return None


def news(places, this_sat, weeks=4):
    """이번 주 제철 소식: 이번 주말(-1)과 앞으로 몇 주 안에 제철을 맞는 곳 [(장소, 주말 번호, 종류, 비율)].
    한 곳은 가장 이른 주말에 한 번만. 이른 주말 → 추천한 AI가 많은 곳 → 비율이 높은 곳 순서. 한 주가 지나면 목록이 바뀐다."""
    out, seen = [], set()
    for k, sat in enumerate([this_sat] + saturdays(this_sat)[:weeks], start=-1):
        rows = [(p, k, *hit) for p in places if (hit := season_at(p, k, sat.month))]
        for r in sorted(rows, key=lambda r: (-r[0]["ai_count"], -r[3])):
            if base(r[0]["name"]) not in seen:
                seen.add(base(r[0]["name"]))
                out.append(r)
    return out


def why(kind, v):
    return f"지난 10년 이 무렵, {SPAN_WORD[kind]} {v}%"
