"""여행 달력에 한 달 한 곳을 꽂는 규칙과, 화면 안내 문구가 빠짐없이 있는지 검사한다."""
import re
import sys
import unittest
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import yearplan  # noqa: E402
from notices import NOTICES  # noqa: E402

SAT = date(2026, 12, 26)
MONTHS = yearplan.months(SAT)


def place(name, ai, peak_month, top=80, kind="town", snow_month=None):
    """peak_month 의 주말만 top%, 나머지는 20% 인 장소."""
    pct = [20] * 52
    for _, m, idx in MONTHS:
        if m == peak_month:
            for i in idx:
                pct[i] = top
    o = {"kind": kind, "pct": pct}
    if snow_month:
        sp = [0] * 52
        for _, m, idx in MONTHS:
            if m == snow_month:
                for i in idx:
                    sp[i] = 25
        o["snow"] = {"kind": "snow", "pct": sp}
    return {"name": name, "ai_count": ai, "o": o}


class LabelTest(unittest.TestCase):
    def test_weekend_label(self):
        self.assertEqual(yearplan.wk(date(2027, 10, 16)), "10/16–17")
        self.assertEqual(yearplan.wk(date(2027, 7, 31)), "7/31–8/1")

    def test_same_place_under_two_names(self):
        self.assertEqual(yearplan.base("설악산국립공원"), yearplan.base("설악산"))
        self.assertEqual(yearplan.base("한라산 국립공원"), "한라산")

    def test_twelve_months_start_with_next_weekend(self):
        self.assertEqual(len(MONTHS), 12)
        self.assertEqual(MONTHS[0][:2], (2027, 1))
        self.assertEqual(MONTHS[0][2][0], 0)
        self.assertTrue(all(4 <= len(idx) <= 5 for _, _, idx in MONTHS))

    def test_reason_line(self):
        self.assertEqual(yearplan.why("beach", 58), "지난 10년 이 무렵, 물놀이하기 좋은 날 58%")


class InSeasonTest(unittest.TestCase):
    def idx(self, month):
        return next(i for _, m, i in MONTHS if m == month)

    def test_peak_month_is_in_season(self):
        kind, i, v = yearplan.option(place("경복궁", 6, 10), 10, self.idx(10))
        self.assertEqual((kind, v), ("town", 80))
        self.assertIn(i, self.idx(10))

    def test_month_far_below_the_peak_is_not(self):
        self.assertIsNone(yearplan.option(place("경복궁", 6, 10), 3, self.idx(3)))

    def test_good_share_under_half_is_not_enough(self):
        self.assertIsNone(yearplan.option(place("겨울 바다", 6, 8, top=45), 8, self.idx(8)))

    def test_place_named_by_one_ai_is_left_out(self):
        self.assertIsNone(yearplan.option(place("동네 뒷산", 1, 10), 10, self.idx(10)))

    def test_snow_mountain_counts_only_in_winter(self):
        p = place("태백산", 5, 10, kind="mountain", snow_month=1)
        self.assertEqual(yearplan.option(p, 1, self.idx(1))[0], "snow")
        self.assertEqual(yearplan.option(p, 10, self.idx(10))[0], "mountain")
        p2 = place("태백산", 5, 10, kind="mountain", snow_month=4)
        self.assertIsNone(yearplan.option(p2, 4, self.idx(4)))   # 4월은 눈꽃 달이 아니다

    def test_indoor_place_has_no_season(self):
        self.assertIsNone(yearplan.option({"name": "박물관", "ai_count": 6, "o": None}, 10, self.idx(10)))


class PlanTest(unittest.TestCase):
    def names(self, rows):
        return [r and r[0]["name"] for r in yearplan.plan(rows, SAT)]

    def test_one_place_per_month_and_empty_month_stays_empty(self):
        got = self.names([(place("경복궁", 6, 10), 10), (place("해운대", 5, 8, kind="beach"), 320)])
        self.assertEqual(got[9], "경복궁")
        self.assertEqual(got[7], "해운대")
        self.assertEqual(sum(1 for n in got if n), 2)

    def test_more_ai_wins_then_better_weather_then_nearer(self):
        self.assertEqual(self.names([(place("가", 3, 10), 10), (place("나", 6, 10), 300)])[9], "나")
        self.assertEqual(self.names([(place("가", 6, 10, top=70), 10), (place("나", 6, 10, top=90), 300)])[9], "나")
        self.assertEqual(self.names([(place("가", 6, 10), 300), (place("나", 6, 10), 10)])[9], "나")

    def test_a_place_is_used_once_even_under_two_names(self):
        p = place("설악산", 6, 10)
        for _, m, idx in MONTHS:
            if m == 9:
                for i in idx:
                    p["o"]["pct"][i] = 80
        got = self.names([(p, 150), (place("설악산국립공원", 5, 9), 150)])
        self.assertEqual(sum(1 for n in got if n), 1)

    def test_neighbour_months_avoid_the_same_kind(self):
        rows = [(place("산 하나", 6, 9, kind="mountain"), 50), (place("산 둘", 6, 10, kind="mountain"), 50),
                (place("궁", 5, 10, kind="town"), 50)]
        got = self.names(rows)
        self.assertEqual((got[8], got[9]), ("산 하나", "궁"))   # 9월이 산이면 10월은 AI 1곳 적어도 다른 종류


class NewsTest(unittest.TestCase):
    """이번 주 제철 소식: 이번 주말과 앞으로 4주 안에 제철을 맞는 곳."""

    def spot(self, name, ai, now, ahead, top=80, kind="town"):
        """이번 주말 now%, 앞으로 ahead 번째 주말(0 이 다음 주말)부터 top%, 그 밖은 20% 인 장소."""
        pct = [20] * 52
        for i in range(ahead, ahead + 3):
            pct[i] = top
        return {"name": name, "ai_count": ai, "o": {"kind": kind, "pct": pct, "now": now}}

    def test_this_weekend_counts_when_near_the_places_own_peak(self):
        self.assertEqual(yearplan.season_at(self.spot("가", 6, 75, 20), -1, 12), ("town", 75))
        self.assertIsNone(yearplan.season_at(self.spot("가", 6, 60, 20), -1, 12))    # 최고 80%의 85%에 못 미침
        self.assertIsNone(yearplan.season_at(self.spot("가", 1, 80, 20), -1, 12))    # AI 1곳만 추천

    def test_earliest_weekend_first_then_more_ai_and_each_place_once(self):
        rows = yearplan.news([self.spot("이번 주", 3, 80, 30), self.spot("두 주 뒤", 6, 20, 1), self.spot("다음 주", 2, 20, 0),
                              self.spot("다음 주 둘", 5, 20, 0), self.spot("먼 훗날", 6, 20, 20)], SAT)
        self.assertEqual([(r[0]["name"], r[1]) for r in rows], [("이번 주", -1), ("다음 주 둘", 0), ("다음 주", 0), ("두 주 뒤", 1)])

    def test_snow_counts_only_in_winter_months(self):
        p = self.spot("태백산", 5, 20, 30, kind="mountain")
        p["o"]["snow"] = {"kind": "snow", "pct": [25] * 4 + [0] * 48, "now": 22}
        self.assertEqual(yearplan.season_at(p, -1, 12), ("snow", 22))
        self.assertIsNone(yearplan.season_at(p, -1, 4))
        self.assertEqual(yearplan.news([p], SAT)[0][1:], (-1, "snow", 22))


class ChangeTest(unittest.TestCase):
    """다시 온 사람에게 먼저 보여 줄 것: 지난 판과 달라진 제철 소식, 순위가 오른 곳."""

    def spot(self, name, ai, prev, now, ahead, top=80):
        pct = [20] * 52
        for i in range(ahead, ahead + 3):
            pct[i] = top
        return {"name": name, "ai_count": ai, "o": {"kind": "town", "pct": pct, "now": now, "prev": prev}}

    def test_last_edition_starts_one_weekend_earlier(self):
        p = self.spot("지난 주말이 제철", 4, 80, 20, 30)
        self.assertEqual(yearplan.news([p], SAT), [])
        self.assertEqual([(r[0]["name"], r[1]) for r in yearplan.news([p], SAT, back=1)], [("지난 주말이 제철", -2)])

    def test_new_and_gone_since_last_edition(self):
        stay = self.spot("계속", 5, 20, 80, 30)        # 지난 판에서는 '다음 주말부터', 이번 판에서는 '이번 주말'
        gone = self.spot("지나감", 4, 80, 20, 30)       # 지난 주말이 제철이었고 이제 지남
        new = self.spot("새로", 3, 20, 20, 3)           # 4주 뒤부터 제철: 지난 판의 4주 창에는 없었다
        fresh, left = yearplan.changes([stay, gone, new], SAT)
        self.assertEqual([r[0]["name"] for r in fresh], ["새로"])
        self.assertEqual([r[0]["name"] for r in left], ["지나감"])

    def test_movers_are_outdoor_places_whose_rank_went_up(self):
        def ranked(name, prev, rank, ai=3):
            p = self.spot(name, ai, 20, 20, 30)
            p["rank"] = {"mountain": {"rank": rank, "prev": prev}}
            return p
        up, big, down, same = ranked("조금", 5, 4), ranked("많이", 15, 6), ranked("내림", 3, 9), ranked("그대로", 2, 2)
        newcomer = ranked("새로 든 곳", None, 12)
        indoor = {"name": "박물관", "ai_count": 6, "o": None, "rank": {"indoor": {"rank": 1, "prev": 9}}}
        got = yearplan.movers([up, big, down, same, newcomer, indoor], n=5)
        self.assertEqual([(p["name"], prev, rank) for p, _, prev, rank in got], [("많이", 15, 6), ("조금", 5, 4), ("새로 든 곳", None, 12)])


class HolidayTest(unittest.TestCase):
    """2027년 연휴 10번(우주항공청 월력요항)마다 제철인 곳."""

    def spot(self, name, ai, runs, top=80, snow_runs=None):
        o = {"kind": "town", "pct": [20] * 51 + [top], "runs": runs}
        if snow_runs:
            o["snow"] = {"kind": "snow", "pct": [25] + [0] * 51, "runs": snow_runs}
        return {"name": name, "ai_count": ai, "o": o}

    def test_ten_long_weekends_of_2027(self):
        self.assertEqual([yearplan.span(d, n) for d, n, _ in yearplan.HOLIDAYS],
                         ["1/1–3", "2/6–9", "2/27–3/1", "5/1–3", "7/17–19", "8/14–16", "9/14–16", "10/2–4", "10/9–11", "12/25–27"])
        self.assertEqual(sum(n for _, n, _ in yearplan.HOLIDAYS), 31)

    def test_holiday_counts_by_the_same_rule_as_a_weekend(self):
        runs = [0] * 10
        runs[8] = 75
        self.assertEqual(yearplan.holiday_hit(self.spot("가", 3, runs), 8, 10), ("town", 75))
        self.assertIsNone(yearplan.holiday_hit(self.spot("가", 3, runs), 7, 10))             # 그 연휴는 0%
        self.assertIsNone(yearplan.holiday_hit(self.spot("가", 1, runs), 8, 10))             # AI 1곳만 추천
        runs[8] = 60
        self.assertIsNone(yearplan.holiday_hit(self.spot("가", 3, runs), 8, 10))             # 최고 80%의 85%에 못 미침

    def test_snow_mountain_counts_for_a_winter_holiday_only(self):
        p = self.spot("태백산", 4, [0] * 10, snow_runs=[22] + [0] * 3 + [22] + [0] * 5)
        self.assertEqual(yearplan.holiday_hit(p, 0, 1), ("snow", 22))
        self.assertIsNone(yearplan.holiday_hit(p, 4, 7))

    def test_past_holidays_drop_and_more_ai_comes_first(self):
        runs = [0] * 10
        runs[9] = 80
        a, b = self.spot("둘", 2, runs), self.spot("여섯", 6, runs)
        got = yearplan.holiday_picks([a, b, self.spot("여섯 국립공원", 5, runs)], date(2027, 10, 12))
        self.assertEqual([name for _, _, _, name, _ in got], ["성탄절 연휴"])
        self.assertEqual([r[0]["name"] for r in got[0][4]], ["여섯", "둘"])   # 같은 곳의 다른 이름은 한 번만

    def test_weekend_inside_a_holiday_gets_its_name(self):
        self.assertEqual(yearplan.holiday_of(date(2027, 10, 9)), ("한글날 연휴", "10/9–11"))
        self.assertEqual(yearplan.holiday_of(date(2027, 1, 2)), ("새해 첫 연휴", "1/1–3"))
        self.assertIsNone(yearplan.holiday_of(date(2027, 9, 11)))    # 추석 연휴(화~목)는 주말에 걸리지 않는다
        self.assertIsNone(yearplan.holiday_of(date(2027, 10, 16)))


class BridgeTest(unittest.TestCase):
    """연차를 붙이면 길어지는 2027년 연휴: 쉬는 날 덩어리 사이의 평일을 연차로 잇는 조합."""

    def test_rest_days_match_the_official_calendar(self):
        days = [date(2027, 1, 1) + timedelta(days=k) for k in range(365)]
        sundays = sum(1 for d in days if d.weekday() == 6)
        self.assertEqual(sundays, 52)
        self.assertTrue(all(d.weekday() != 6 for d in yearplan.OFF_2027))       # 일요일과 겹친 공휴일은 일요일로 센다
        self.assertEqual(sundays + len(yearplan.OFF_2027), 72)                  # 월력요항: 공휴일 72일
        self.assertEqual(sum(1 for d in days if yearplan.is_off(d)), 119)       # 월력요항: 주5일 근무자가 쉬는 날 119일

    def test_every_long_weekend_is_made_of_rest_days(self):
        for first, n, name in yearplan.HOLIDAYS:
            self.assertTrue(all(yearplan.is_off(first + timedelta(days=k)) for k in range(n)), name)

    def test_seven_ways_to_stretch_a_holiday(self):
        got = [(yearplan.span(d, n), n, yearplan.leave_text(leave), name) for d, n, leave, name, _ in yearplan.BRIDGES]
        self.assertEqual(got, [
            ("2/6–14", 9, "2/10(수)–12(금)", "설"),
            ("5/1–5", 5, "5/4(화)", "노동절·어린이날"),
            ("5/1–9", 9, "5/4(화), 5/6(목)–7(금)", "노동절·어린이날"),
            ("5/13–16", 4, "5/14(금)", "부처님오신날"),
            ("9/11–16", 6, "9/13(월)", "추석"),
            ("9/11–19", 9, "9/13(월), 9/17(금)", "추석"),
            ("10/2–11", 10, "10/5(화)–8(금)", "개천절·한글날"),
        ])

    def test_each_one_obeys_the_rule(self):
        for first, n, leave, name, alts in yearplan.BRIDGES:
            for f, m, lv in [(first, n, leave)] + alts:
                days = [f + timedelta(days=k) for k in range(m)]
                self.assertTrue(1 <= len(lv) <= yearplan.MAX_LEAVE, name)
                self.assertGreaterEqual(m, yearplan.DAYS_PER_LEAVE * len(lv), name)
                self.assertEqual([d for d in days if not yearplan.is_off(d)], lv, name)       # 낀 평일은 모두 연차
                self.assertTrue(yearplan.is_off(days[0]) and yearplan.is_off(days[-1]), name)
                self.assertFalse(yearplan.is_off(days[0] - timedelta(days=1)), name)          # 앞뒤로 더 늘릴 수 없는 덩어리
                self.assertFalse(yearplan.is_off(days[-1] + timedelta(days=1)), name)

    def test_same_cost_same_length_is_kept_as_another_choice(self):
        chuseok = next(b for b in yearplan.BRIDGES if yearplan.span(b[0], b[1]) == "9/11–16")
        self.assertEqual([(yearplan.span(f, m), yearplan.leave_text(lv)) for f, m, lv in chuseok[4]], [("9/14–19", "9/17(금)")])
        self.assertEqual(sum(len(b[4]) for b in yearplan.BRIDGES), 1)

    def test_no_shorter_break_for_the_same_or_more_leave(self):
        spans = {(yearplan.span(d, n), len(leave)) for d, n, leave, *_ in yearplan.BRIDGES}
        self.assertNotIn(("5/5–9", 2), spans)      # 연차 이틀로 닷새: 연차 하루로 닷새(5/1–5)가 있다
        self.assertNotIn(("2/27–3/7", 4), spans)   # 연차 나흘로 아흐레는 하루에 2.25일이라 기준 미달

    def test_leave_text(self):
        d = lambda m, day: date(2027, m, day)  # noqa: E731
        self.assertEqual(yearplan.leave_text([d(9, 13)]), "9/13(월)")
        self.assertEqual(yearplan.leave_text([d(2, 10), d(2, 11), d(2, 12)]), "2/10(수)–12(금)")
        self.assertEqual(yearplan.leave_text([d(5, 4), d(5, 6), d(5, 7)]), "5/4(화), 5/6(목)–7(금)")
        self.assertEqual(yearplan.leave_text([d(9, 30), d(10, 1)]), "9/30(목)–10/1(금)")

    def test_windows_follow_the_ten_holidays(self):
        w = yearplan.run_windows()
        self.assertEqual(len(w), len(yearplan.HOLIDAYS) + len(yearplan.BRIDGES))
        self.assertEqual(w[:10], [(d, n) for d, n, _ in yearplan.HOLIDAYS])
        self.assertEqual(w[10], (date(2027, 2, 6), 9))

    def test_picks_use_the_bridge_window_and_drop_spent_ones(self):
        k = len(yearplan.HOLIDAYS)
        runs = [0] * (k + len(yearplan.BRIDGES))
        runs[k + 4] = 80                                   # 추석 9/11–16 창
        o = {"kind": "town", "pct": [20] * 51 + [80], "runs": runs}
        a, b = {"name": "둘", "ai_count": 2, "o": o}, {"name": "여섯", "ai_count": 6, "o": o}
        got = yearplan.bridge_picks([a, b, {"name": "하나", "ai_count": 1, "o": o}], date(2026, 12, 22))
        self.assertEqual(len(got), 7)
        self.assertEqual([[r[0]["name"] for r in g[5]] for g in got], [[], [], [], [], ["여섯", "둘"], [], []])
        self.assertEqual(got[4][5][0][1:], ("town", 80))
        later = yearplan.bridge_picks([a, b], date(2027, 9, 13))      # 9/13(월)은 이미 연차를 낼 수 없는 날
        self.assertEqual([yearplan.span(g[0], g[1]) for g in later], ["10/2–11"])
        self.assertEqual(yearplan.bridge_picks([a, b], date(2027, 10, 5)), [])

    def _leave_places(self):
        """연차를 붙인 연휴 번호: 1 = 5/4(화) 5일, 2 = 5/4·6·7 9일, 3 = 5/14(금) 4일, 4 = 9/13(월) 6일, 5 = 9/13·17 9일."""
        k = len(yearplan.HOLIDAYS)

        def place(name, ai, *hot):
            runs = [0] * (k + len(yearplan.BRIDGES))
            for j in hot:
                runs[k + j] = 80
            return {"name": name, "ai_count": ai, "o": {"kind": "town", "pct": [20] * 51 + [80], "runs": runs}}
        return [place("봄산", 3, 1, 2), place("봄섬", 2, 1, 2, 3), place("가을산", 4, 4, 5)]

    def test_one_leave_day_longest_break_is_not_the_one_with_most_places_in_season(self):
        plans = yearplan.leave_plans(yearplan.bridge_picks(self._leave_places(), date(2026, 12, 22)))
        self.assertEqual([n for n, _, _ in plans], [1, 2, 3, 4, 5])
        show = lambda plan: ([yearplan.leave_text(b[2]) for b in plan[0]], plan[1], [r[0]["name"] for r in plan[2]], plan[3])   # noqa: E731
        _, longest, season = plans[0]
        self.assertEqual(show(longest), (["9/13(월)"], 6, ["가을산"], 1))            # 하루로 가장 길게: 추석 엿새
        self.assertEqual(show(season), (["5/4(화)"], 5, ["봄산", "봄섬"], 1))        # 제철인 곳이 가장 많게: 5월 닷새

    def test_leave_plans_never_pair_overlapping_breaks_and_never_shrink(self):
        plans = yearplan.leave_plans(yearplan.bridge_picks(self._leave_places(), date(2026, 12, 22)))
        for n, longest, season in plans:
            for combo, days, places, used in (longest, season):
                self.assertLessEqual(used, n)
                self.assertEqual(used, sum(len(b[2]) for b in combo))
                self.assertEqual(days, sum(b[1] for b in combo))
                ends = sorted((b[0], b[0] + timedelta(days=b[1] - 1)) for b in combo)
                self.assertTrue(all(a[1] < b[0] for a, b in zip(ends, ends[1:])))      # 5/1–5 와 5/1–9 를 함께 고르지 않는다
                self.assertEqual(len({r[0]["name"] for r in places}), len(places))       # 같은 곳은 한 번만 센다
            self.assertGreaterEqual(longest[1], season[1])
            self.assertGreaterEqual(len(season[2]), len(longest[2]))
        self.assertEqual([p[1][1] for p in plans], [6, 11, 15, 18, 20])                  # 연차 1~5일로 가장 길게 쉬는 날 수
        self.assertEqual(sorted(len(p[2][2]) for p in plans), [len(p[2][2]) for p in plans])

    def test_leave_plans_drop_days_that_can_no_longer_be_taken(self):
        late = yearplan.leave_plans(yearplan.bridge_picks(self._leave_places(), date(2027, 9, 13)))
        self.assertEqual([n for n, _, _ in late], [4, 5])                                # 남은 것은 연차 4일짜리 개천절·한글날뿐
        self.assertEqual(yearplan.leave_plans([]), [])


class NoticeTest(unittest.TestCase):
    """빈 결과·느린 응답·오류 안내는 scripts/notices.py 한 곳에 있고, 화면 스크립트가 쓰는 이름이 모두 거기 있어야 한다."""

    def test_three_kinds_of_notice_exist(self):
        for kind in ("empty", "slow", "error"):
            self.assertGreaterEqual(len(NOTICES[kind]), 3, kind)
            self.assertTrue(all(len(v) >= 4 for v in NOTICES[kind].values()))

    def test_every_notice_the_scripts_use_is_defined(self):
        used = set()
        for f in ("app.js", "calendar.js"):
            used |= set(re.findall(r"\bN\.(empty|slow|error)\.(\w+)", (ROOT / "static" / f).read_text("utf-8")))
        self.assertGreaterEqual(len(used), 12)
        for kind, key in sorted(used):
            self.assertIn(key, NOTICES[kind], f"N.{kind}.{key}")
        for key in ("good", "avoid", "snow", "indoor"):   # app.js 가 칸 이름으로 찾는 빈 결과 문구
            self.assertIn(key, NOTICES["empty"])

    def test_error_notices_say_what_to_do_next(self):
        for key in ("data", "map", "geo_denied", "geo_fail", "geo_unsupported"):
            self.assertRegex(NOTICES["error"][key], "새로고침|골라 주세요")
        self.assertIn("{week}", NOTICES["error"]["api_quota"])


class StripTest(unittest.TestCase):
    def test_strip_merges_equal_neighbours_and_keeps_52_weeks(self):
        import build
        runs = build.strip_runs([0] * 10 + [35] * 5 + [80] * 7 + [35] * 30)
        self.assertEqual(runs, [[0, 10], [2, 5], [4, 7], [2, 30]])
        self.assertEqual(sum(n for _, n in runs), 52)

    def test_snow_strip_is_scaled_to_its_own_peak(self):
        import build
        self.assertEqual(build.strip_runs([0, 25], snow=True), [[0, 1], [4, 1]])
        self.assertEqual(build.strip_runs([0, 25]), [[0, 1], [1, 1]])


class WhenSentenceTest(unittest.TestCase):
    """AI 답이 '언제'를 말했는지 세는 규칙."""

    def places(self, texts, indoor="국립현대미술관에서 1월 10일까지 볼 수 있는 전시가 있습니다."):
        o = {"now": 2, "pct": [80], "day": "2027-10-16"}
        out = [{"name": f"산{i}", "ai_count": 2, "o": o, "quotes": [{"text": t}]} for i, t in enumerate(texts)]
        return out + [{"name": "국립현대미술관", "ai_count": 6, "o": None, "quotes": [{"text": indoor}]}]

    def test_date_words(self):
        import build
        for t in ("10월 23일에 가세요", "10월 하순이 절정", "11월 첫째 주가 좋아요", "4월 마지막 주말"):
            self.assertTrue(build.DATE_WORD.search(t), t)
        for t in ("마지막 주차장에서 내립니다", "첫 주자로 추천", "가을 단풍이 좋아요", "10월에 가세요"):
            self.assertFalse(build.DATE_WORD.search(t), t)

    def test_counts_only_outdoor_places_and_says_no_month(self):
        import build
        texts = ["가을 단풍이 아름다운 능선길입니다"] * 10 + ["정상까지 두 시간이면 오르는 산입니다"] * 50
        text = build.year_fact(self.places(texts), 6)[-1]
        self.assertIn("문장 60개", text)           # 실내 미술관의 전시 날짜는 세지 않는다
        self.assertIn("17%(10개)", text)
        self.assertIn("몇 월인지 말한 문장은 하나도 없습니다", text)

    def test_snow_peak_is_not_always_january(self):
        import build
        def mt(name, day, n):
            return {"name": name, "ai_count": n, "quotes": [], "o": {"now": 0, "pct": [70], "day": "2027-05-29", "snow": {"day": day}}}
        ks = [mt("설악산", "2027-03-06", 6), mt("지리산", "2027-12-25", 6), mt("태백산", "2027-12-18", 5),
              mt("한라산", "2027-01-30", 6), mt("덕유산", "2027-01-16", 6)]
        text = re.sub(r"<[^>]+>", "", [t for t in build.year_fact(ks, 6) if "눈꽃" in t][0])
        self.assertIn("눈꽃 기록을 센 산 5곳(", text)
        self.assertIn("1월에 가장 많았던 곳은 2곳", text)
        self.assertIn("설악산 3/6–7, 지리산 12/25–26", text)
        mostly_jan = [mt(f"산{i}", "2027-01-16", 6) for i in range(4)] + [mt("설악산", "2027-03-06", 6)]
        self.assertFalse([t for t in build.year_fact(mostly_jan, 6) if "눈꽃" in t])

    def test_says_how_many_sentences_name_a_month(self):
        import build
        texts = ["10월에 단풍이 절정인 산입니다"] * 3 + ["10월 하순이면 단풍이 절정인 산입니다"] + ["정상까지 두 시간이면 오르는 산입니다"] * 56
        text = build.year_fact(self.places(texts), 6)[-1]
        self.assertIn("몇 월인지까지 말한 문장은 4개", text)
        self.assertIn("날짜나 몇째 주까지 말한 문장은 1개", text)
        only_month = build.year_fact(self.places(texts[:3] + texts[4:] + texts[4:5]), 6)[-1]
        self.assertIn("어느 주말인지 말한 문장은 없습니다", only_month)

    def test_fact_links_to_the_page_with_every_sentence(self):
        import build
        texts = ["가을 단풍이 아름다운 능선길입니다"] * 10 + ["정상까지 두 시간이면 오르는 산입니다"] * 50
        ks = self.places(texts)
        self.assertIn('<a href="said.html">문장 60개를 모두 보기</a>', build.year_fact(ks, 6)[-1])
        rows = build.said_rows(ks)
        self.assertEqual(len(rows), 60)                                    # 첫 화면의 숫자와 근거 쪽의 줄 수는 같은 함수에서 나온다
        self.assertEqual(sum(1 for r in rows if r[2]), 10)
        self.assertEqual(sum(1 for r in rows if r[3]), 0)
        self.assertFalse(build.year_fact(self.places(texts[:40]), 6)[-1:] and "said.html" in build.year_fact(self.places(texts[:40]), 6)[-1])

    def test_why_a_sentence_is_left_out(self):
        import build
        o, q = {"pct": [80]}, {"text": "1월 10일까지 볼 수 있는 전시가 있습니다"}
        self.assertEqual(build.left_out({"name": "푸켓", "korea": False, "lat": 7.9, "ai_count": 3, "o": None}, q), "국외")
        self.assertEqual(build.left_out({"name": "대천해수욕장", "korea": False, "lat": None, "ai_count": 6, "o": None}, q), "위치를 찾지 못해 날씨 기록을 붙이지 않은 곳")
        self.assertEqual(build.left_out({"name": "미술관", "korea": True, "ai_count": 6, "o": None}, q), "실내이거나 날씨 기록을 붙이지 않는 곳")
        self.assertEqual(build.left_out({"name": "뒷산", "korea": True, "ai_count": 1, "o": o}, q), "AI 1곳만 추천한 곳")
        self.assertEqual(build.left_out({"name": "설악산", "korea": True, "ai_count": 3, "o": o}, {"text": "설악산 국립공원"}), "이름만 적은 답")
        self.assertIsNone(build.left_out({"name": "설악산", "korea": True, "ai_count": 3, "o": o}, q))

    def test_a_line_that_only_lists_place_names_is_not_a_sentence(self):
        """"경복궁, N서울타워, 국립중앙박물관"처럼 이름만 늘어놓은 답은 소개한 문장으로 세지 않는다."""
        import build
        o = {"pct": [80]}
        old = build.NAMES[:]
        build.NAMES[:] = sorted(["경복궁", "n서울타워", "국립중앙박물관", "설악산", "공룡능선", "대청봉", "강원도"], key=lambda n: (-len(n), n))
        try:
            tower = {"name": "N서울타워", "korea": True, "ai_count": 6, "o": o}
            self.assertEqual(build.beyond_names("경복궁, N서울타워, 국립중앙박물관"), 0)
            self.assertEqual(build.left_out(tower, {"text": "경복궁, N서울타워, 국립중앙박물관"}), "이름만 적은 답")
            self.assertEqual(build.left_out({"name": "대청봉", "korea": True, "ai_count": 2, "o": o}, {"text": "강원도 설악산 (공룡능선 & 대청봉)"}), "이름만 적은 답")
            said = {"text": "N서울타워: 남산에서 시내 전경을 내려다보기 좋은 야경·전망 명소입니다."}
            self.assertIsNone(build.left_out(tower, said))
            tower["quotes"] = [{"text": "경복궁, N서울타워, 국립중앙박물관"}, said]
            self.assertEqual([r[1]["text"] for r in build.said_rows([tower])], [said["text"]])
        finally:
            build.NAMES[:] = old

    def test_marks_the_words_that_say_when(self):
        import build
        self.assertEqual(build.mark_when("가을 단풍 <명소>"), "<mark>가을</mark> <mark>단풍</mark> &lt;명소&gt;")
        self.assertEqual(build.mark_when("10월에 가세요"), "<mark>10월</mark>에 가세요")
        self.assertEqual(build.mark_when("봄래식당 옆 주차장"), "봄래식당 옆 주차장")


if __name__ == "__main__":
    unittest.main()
