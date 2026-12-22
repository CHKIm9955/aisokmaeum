"""캘린더 구독 피드(feed.ics): 주말마다 그 주말이 제철인 AI 추천 여행지를 일정 하나로 낸다. (외부 호출 없음)
연차 계획표의 계획마다 받아 넣는 캘린더 파일(leave/N-long.ics, leave/N-season.ics)도 여기서 만든다 (leave_events).

build.py 가 배포 때마다 site/feed.ics 를 새로 쓴다. 캘린더 앱이 이 주소를 구독해 두면 반나절마다 다시 읽어 가서,
사이트를 열지 않아도 이번 주말과 앞으로 몇 주의 제철 소식이 내 캘린더에 들어온다.
규격은 RFC 5545: 줄은 CRLF, 한 줄 75바이트까지(넘으면 다음 줄 첫 칸을 띄워 잇는다), 글 안의 쉼표·쌍반점·역빗금·줄바꿈은 앞에 역빗금.
"""
from __future__ import annotations

from datetime import date, datetime, timedelta

import yearplan
from climate import SPAN_WORD

WEEKS = 8   # 이번 주말부터 몇 주 치를 싣나


def esc(text: str) -> str:
    return str(text).replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\n", "\\n")


def fold(line: str) -> str:
    """한 줄을 75바이트 안으로 접는다 (한글 한 글자는 3바이트). 이어지는 줄은 빈칸 하나로 시작한다."""
    out, size = [""], 0
    for ch in line:
        b = len(ch.encode("utf-8"))
        if size + b > 75:
            out.append(" ")
            size = 1
        out[-1] += ch
        size += b
    return "\r\n".join(out)


def weekend_rows(places, this_sat: date, k: int):
    """주말 번호 k(이번 주말 -1)가 제철인 곳 [(장소, 종류, 비율)]. 추천한 AI가 많은 곳 → 비율이 높은 곳, 같은 곳은 한 번."""
    sat = this_sat + timedelta(days=7 * (k + 1))
    rows = sorted(((p, *hit) for p in places if (hit := yearplan.season_at(p, k, sat.month))), key=lambda r: (-r[0]["ai_count"], -r[2]))
    seen, out = set(), []
    for r in rows:
        if yearplan.base(r[0]["name"]) not in seen:
            seen.add(yearplan.base(r[0]["name"]))
            out.append(r)
    return out


def events(places, this_sat: date, site_url: str, total: int, week: str, stamp: datetime):
    """이번 주말부터 WEEKS 주: 제철인 곳이 있는 주말마다 종일 일정 하나(토~일)."""
    out = []
    for k in range(-1, WEEKS - 1):
        rows = weekend_rows(places, this_sat, k)
        if not rows:
            continue
        sat = this_sat + timedelta(days=7 * (k + 1))
        names = [p["name"] + (" 눈꽃" if kind == "snow" else "") for p, kind, _ in rows]
        title = "제철 주말: " + ", ".join(names[:2]) + (f" 외 {len(names) - 2}곳" if len(names) > 2 else "")
        lines = [f"{p['name']}: 지난 10년 이 무렵 {SPAN_WORD[kind]} {v}%, AI {total}곳 중 {p['ai_count']}곳 추천" for p, kind, v in rows[:8]]
        hol = yearplan.holiday_of(sat)
        body = ([f"{hol[0]} {hol[1]}"] if hol else []) + lines + [
            f"떠나기 전 실제 예보와 대신 갈 곳: {site_url}/weekend.html", f"AI 추천 출처: GenRank.com {week} 주 측정"]
        out += ["BEGIN:VEVENT", f"UID:{sat.isoformat()}@jecheol-weekend", f"DTSTAMP:{stamp:%Y%m%dT%H%M%SZ}",
                f"DTSTART;VALUE=DATE:{sat:%Y%m%d}", f"DTEND;VALUE=DATE:{sat + timedelta(days=2):%Y%m%d}",
                "SUMMARY:" + esc(title), "DESCRIPTION:" + esc("\n".join(body)), f"URL:{site_url}/#now", "TRANSP:TRANSPARENT", "END:VEVENT"]
    return out


def leave_events(plan, n: int, kind: str, site_url: str, total: int, week: str, stamp: datetime):
    """연차 계획 하나(yearplan.leave_plans 의 계획)를 일정으로: 연차 낼 날마다 '연차 내기' 하루, 쉬는 기간마다 종일 일정 하나.
    쉬는 기간 일정의 메모에 그때 제철인 AI 추천지를 여덟 곳까지 적는다."""
    out = []
    for first, days, leave, name, _alts, rows in plan[0]:
        for d in leave:
            out += ["BEGIN:VEVENT", f"UID:leave-{n}-{kind}-{d.isoformat()}@jecheol-weekend", f"DTSTAMP:{stamp:%Y%m%dT%H%M%SZ}",
                    f"DTSTART;VALUE=DATE:{d:%Y%m%d}", f"DTEND;VALUE=DATE:{d + timedelta(days=1):%Y%m%d}",
                    "SUMMARY:" + esc(f"연차 내기: {name} {yearplan.span(first, days)}"), f"URL:{site_url}/#leave", "TRANSP:OPAQUE", "END:VEVENT"]
        names = [p["name"] + (" 눈꽃" if k == "snow" else "") for p, k, _ in rows]
        title = f"{name} {days}일" + (": 제철 " + ", ".join(names[:2]) + (f" 외 {len(names) - 2}곳" if len(names) > 2 else "") if names else "")
        lines = [f"{p['name']}: 지난 10년 이 무렵 {SPAN_WORD[k]} {v}%, AI {total}곳 중 {p['ai_count']}곳 추천" for p, k, v in rows[:8]]
        body = [f"연차 {len(leave)}일({yearplan.leave_text(leave)})로 {days}일을 쉽니다."] + (lines or ["이때 제철인 야외 추천지는 없습니다."]) + [
            f"연차 계획표: {site_url}/#leave", f"AI 추천 출처: GenRank.com {week} 주 측정"]
        out += ["BEGIN:VEVENT", f"UID:break-{n}-{kind}-{first.isoformat()}@jecheol-weekend", f"DTSTAMP:{stamp:%Y%m%dT%H%M%SZ}",
                f"DTSTART;VALUE=DATE:{first:%Y%m%d}", f"DTEND;VALUE=DATE:{first + timedelta(days=days):%Y%m%d}",
                "SUMMARY:" + esc(title), "DESCRIPTION:" + esc("\n".join(body)), f"URL:{site_url}/#leave", "TRANSP:TRANSPARENT", "END:VEVENT"]
    return out


def ics(lines, name="제철 주말: AI 추천 여행지", refresh=True) -> str:
    """캘린더 파일 한 벌. refresh 는 구독 피드에만: 캘린더 앱이 반나절마다 다시 읽게 한다. 한 번 받아 넣는 파일(연차 계획)은 끈다."""
    head = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//jecheol-weekend//feed//KO", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
            "X-WR-CALNAME:" + esc(name), "X-WR-TIMEZONE:Asia/Seoul"] + (["REFRESH-INTERVAL;VALUE=DURATION:PT12H", "X-PUBLISHED-TTL:PT12H"] if refresh else [])
    return "\r\n".join(fold(x) for x in head + list(lines) + ["END:VCALENDAR"]) + "\r\n"
