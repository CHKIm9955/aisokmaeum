"""여행 달력에 한 달 한 곳을 꽂는 규칙과, 화면 안내 문구가 빠짐없이 있는지 검사한다."""
import re
import sys
import unittest
from datetime import date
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


if __name__ == "__main__":
    unittest.main()
