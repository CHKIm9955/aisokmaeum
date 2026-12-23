"""'언제 가면 좋은가'를 세는 규칙을 검사한다 (scripts/climate.py). 실행: python -m unittest discover tests"""
import sys
import unittest
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import climate  # noqa: E402
from climate import DRY, UNKNOWN, WET, WINDY  # noqa: E402

SAT = date(2026, 12, 26)


def station(days):
    """days: {날짜: (낮 최고기온, 상태)} → 관측소 하나. 나머지 날은 '관측 없음'."""
    tmax, state = ["~"] * climate.DAYS, [UNKNOWN] * climate.DAYS
    for d, (t, s) in days.items():
        k = (d - climate.START).days
        tmax[k], state[k] = chr(t + 70), s
    return {"tmax": "".join(tmax), "state": "".join(state)}


def at(flags, d):
    return flags[(d - climate.START).days]


class GoodDayTest(unittest.TestCase):
    D = date(2020, 5, 10)

    def flag(self, t, state, shift=0, span=climate.SPAN["mountain"]):
        return at(climate.good_days(station({self.D: (t, state)}), shift, span), self.D)

    def test_dry_mild_day_is_good(self):
        self.assertEqual(self.flag(18, DRY), 1)

    def test_rain_or_strong_wind_is_not(self):
        self.assertEqual(self.flag(18, WET), 0)
        self.assertEqual(self.flag(18, WINDY), 0)

    def test_too_cold_or_too_hot_is_not(self):
        self.assertEqual(self.flag(5, DRY), 0)
        self.assertEqual(self.flag(31, DRY), 0)

    def test_each_kind_of_place_has_its_own_range(self):
        self.assertEqual(self.flag(31, DRY, span=climate.SPAN["beach"]), 1)   # 한여름 해변
        self.assertEqual(self.flag(22, DRY, span=climate.SPAN["beach"]), 0)   # 물에 들어가기엔 서늘

    def test_height_difference_lowers_the_temperature(self):
        self.assertEqual(self.flag(30, DRY, shift=-6.5), 1)   # 관측소 30°, 1000m 위는 23.5°
        self.assertEqual(self.flag(14, DRY, shift=-6.5), 0)   # 관측소 14°, 1000m 위는 7.5°

    def test_day_without_record_is_left_out(self):
        self.assertIsNone(self.flag(18, UNKNOWN))
        self.assertIsNone(at(climate.good_days(station({}), 0, climate.SPAN["town"]), self.D))


class SnowDayTest(unittest.TestCase):
    def flags(self, days, shift=0):
        return climate.snow_days(station(days), shift)

    def test_clear_cold_day_after_snow(self):
        d = {date(2021, 1, 10): (-3, WET), date(2021, 1, 11): (-2, DRY)}
        self.assertEqual(at(self.flags(d), date(2021, 1, 11)), 1)

    def test_rain_above_freezing_leaves_no_snow(self):
        d = {date(2021, 1, 10): (6, WET), date(2021, 1, 11): (-2, DRY)}
        self.assertEqual(at(self.flags(d), date(2021, 1, 11)), 0)

    def test_snow_melts_on_a_warm_day(self):
        d = {date(2021, 1, 10): (-3, WET), date(2021, 1, 11): (7, DRY)}
        self.assertEqual(at(self.flags(d), date(2021, 1, 11)), 0)

    def test_snow_older_than_three_days_does_not_count(self):
        d = {date(2021, 1, 6): (-3, WET), date(2021, 1, 7): (-2, DRY), date(2021, 1, 8): (-2, DRY),
             date(2021, 1, 9): (-2, DRY), date(2021, 1, 10): (-2, DRY)}
        f = self.flags(d)
        self.assertEqual(at(f, date(2021, 1, 9)), 1)
        self.assertEqual(at(f, date(2021, 1, 10)), 0)

    def test_summit_height_turns_cold_rain_into_snow(self):
        d = {date(2021, 3, 10): (8, WET), date(2021, 3, 11): (9, DRY)}
        self.assertEqual(at(self.flags(d), date(2021, 3, 11)), 0)
        self.assertEqual(at(self.flags(d, shift=-9), date(2021, 3, 11)), 1)   # 1400m 위는 영하


class ShareTest(unittest.TestCase):
    def test_counts_the_weekend_and_a_week_each_side_over_ten_years(self):
        flags = [1] * climate.DAYS
        pct, good, seen = climate.share(flags, date(2027, 10, 16))
        self.assertEqual((pct, good, seen), (100, 160, 160))   # (토·일 + 앞뒤 7일) 16일 × 10년

    def test_share_is_good_days_over_days_with_a_record(self):
        flags = [None] * climate.DAYS
        for y in range(2015, 2025):
            k = (date(y, 10, 16) - climate.START).days
            flags[k], flags[k + 1], flags[k + 2], flags[k + 3] = 1, 0, 0, 0
        self.assertEqual(climate.share(flags, date(2027, 10, 16)), (25, 10, 40))

    def test_no_record_gives_zero(self):
        self.assertEqual(climate.share([None] * climate.DAYS, date(2027, 10, 16)), (0, 0, 0))

    def test_next_52_saturdays_start_the_week_after(self):
        s = climate.saturdays(SAT)
        self.assertEqual((len(s), s[0], s[-1]), (52, date(2027, 1, 2), date(2027, 12, 25)))
        self.assertTrue(all(d.weekday() == 5 for d in s))


class KindTest(unittest.TestCase):
    def test_kind_decides_the_temperature_range(self):
        k = climate.kind_of
        self.assertEqual(k({"name": "해운대 해수욕장", "themes": ["beach"]}), "beach")
        self.assertEqual(k({"name": "협재해변", "themes": ["island", "beach"]}), "beach")
        self.assertEqual(k({"name": "설악산", "themes": ["mountain", "park"]}), "mountain")
        self.assertEqual(k({"name": "울릉도", "themes": ["island"]}), "island")
        self.assertEqual(k({"name": "경복궁", "themes": ["sight"]}), "town")

    def test_indoor_places_are_not_counted(self):
        self.assertIsNone(climate.kind_of({"name": "국립중앙박물관", "themes": ["indoor"]}))
        self.assertIsNone(climate.outlook({"name": "국립중앙박물관", "themes": ["indoor"], "lat": 37.52, "lng": 126.98}, SAT))

    def test_place_without_coordinates_is_not_counted(self):
        self.assertIsNone(climate.outlook({"name": "어딘가", "themes": ["sight"], "lat": None, "lng": None}, SAT))


class RecordTest(unittest.TestCase):
    """저장소에 든 실제 관측 기록(scripts/climate.json.gz)으로 계산한 결과가 상식과 맞는지."""

    def test_file_holds_ten_years_for_every_station(self):
        sts = climate.stations()
        self.assertGreaterEqual(len(sts), 45)
        for s in sts:
            self.assertEqual((len(s["tmax"]), len(s["state"])), (climate.DAYS, climate.DAYS), s["name"])

    def test_nearest_station_prefers_similar_height(self):
        st, _ = climate.nearest(37.68, 128.72, 800)   # 대관령 근처 800m
        self.assertEqual(st["name"], "대관령")
        st, km = climate.nearest(37.5796, 126.9770, 40)   # 경복궁
        self.assertEqual(st["name"], "서울")
        self.assertLess(km, 10)

    def test_beach_is_best_in_midsummer(self):
        o = climate.outlook({"name": "해운대 해수욕장", "themes": ["beach"], "lat": 35.1587, "lng": 129.1604, "elev": 5}, SAT)
        self.assertEqual(o["kind"], "beach")
        self.assertIn(date.fromisoformat(o["day"]).month, (7, 8))
        self.assertLess(o["now"], 5)   # 12월 말은 물놀이 철이 아니다
        self.assertEqual(len(o["pct"]), 52)

    def test_palace_is_best_in_spring_or_autumn_not_midsummer(self):
        o = climate.outlook({"name": "경복궁", "themes": ["sight"], "lat": 37.5796, "lng": 126.9770, "elev": 40}, SAT)
        self.assertIn(date.fromisoformat(o["day"]).month, (4, 5, 6, 9, 10))
        self.assertGreater(max(o["pct"]), 70)

    def test_high_mountain_gets_a_snow_series_in_winter(self):
        p = {"name": "설악산", "themes": ["mountain"], "lat": 38.1194, "lng": 128.4656, "elev": 1690, "snow_question": True}
        o = climate.outlook(p, SAT)
        self.assertNotIn(date.fromisoformat(o["day"]).month, (12, 1, 2))          # 산행은 겨울이 제철이 아니고
        self.assertIn(date.fromisoformat(o["snow"]["day"]).month, (12, 1, 2, 3))  # 눈꽃은 겨울~초봄
        self.assertGreater(o["elev"] - o["st_elev"], 1000)

    def test_low_hill_or_no_snow_question_has_no_snow_series(self):
        low = {"name": "아차산", "themes": ["mountain"], "lat": 37.5703, "lng": 127.1036, "elev": 260, "snow_question": True}
        self.assertNotIn("snow", climate.outlook(low, SAT))
        high = {"name": "설악산", "themes": ["mountain"], "lat": 38.1194, "lng": 128.4656, "elev": 1690}
        self.assertNotIn("snow", climate.outlook(high, SAT))

    def test_mountain_called_a_snow_hike_in_an_answer_gets_a_snow_series(self):
        """질문은 눈꽃을 묻지 않았어도 AI 답 문장이 그 산을 눈꽃 산행지로 부르면 눈꽃 기록을 센다.
        "겨울철 눈꽃과 능선 산행: 태백산, 소백산, 오대산"의 오대산에 5월 말 날짜만 적히던 것을 막는다."""
        said = {"name": "오대산", "themes": ["mountain"], "lat": 37.7942, "lng": 128.5433, "elev": 1532,
                "quotes": [{"text": "겨울철 눈꽃과 능선 산행: 태백산, 소백산, 오대산"}]}
        self.assertTrue(climate.snow_said(said))
        self.assertIn("snow", climate.outlook(said, SAT))

    def test_other_season_clause_or_no_name_is_not_a_snow_hike(self):
        fall = {"name": "내장산", "themes": ["mountain"], "lat": 35.4833, "lng": 126.8833, "elev": 763,
                "quotes": [{"text": "겨울 눈꽃은 덕유산, 가을 단풍은 내장산이 좋습니다."}]}
        self.assertFalse(climate.snow_said(fall))
        self.assertNotIn("snow", climate.outlook(fall, SAT))
        other = {"name": "오대산", "themes": ["mountain"], "lat": 37.7942, "lng": 128.5433, "elev": 1532,
                 "quotes": [{"text": "선재길 단풍을 천천히 즐기기 좋아요."}, {"text": "겨울엔 태백산 눈꽃이 유명합니다."}]}
        self.assertFalse(climate.snow_said(other))


class RecordGridTest(unittest.TestCase):
    """10년 기록표: 비율을 센 바로 그 날들을 해마다 한 줄로 보여 준다."""
    D = date(2020, 5, 10)

    def code(self, t, state, shift=0, span=climate.SPAN["mountain"]):
        return climate.day_codes(station({self.D: (t, state)}), shift, span)[(self.D - climate.START).days]

    def test_each_day_gets_one_reason(self):
        self.assertEqual(self.code(18, DRY), climate.GOOD)
        self.assertEqual(self.code(18, WET), climate.RAIN)
        self.assertEqual(self.code(18, WINDY), climate.WIND)
        self.assertEqual(self.code(5, DRY), climate.COLD)
        self.assertEqual(self.code(31, DRY), climate.HOT)
        self.assertEqual(self.code(18, UNKNOWN), climate.NONE)
        self.assertEqual(self.code(30, DRY, shift=-6.5), climate.GOOD)   # 높이만큼 낮춘 기온으로 본다

    def test_good_code_is_exactly_the_good_day(self):
        st = climate.stations()[0]
        flags = climate.good_days(st, -2.0, climate.SPAN["town"])
        codes = climate.day_codes(st, -2.0, climate.SPAN["town"])
        self.assertEqual([None if c == climate.NONE else int(c == climate.GOOD) for c in codes], flags)

    def test_rows_are_the_days_the_share_counted(self):
        st = climate.stations()[0]
        flags = climate.good_days(st, 0, climate.SPAN["town"])
        codes = climate.day_codes(st, 0, climate.SPAN["town"])
        for sat in (date(2027, 5, 29), date(2027, 1, 2), date(2027, 12, 25)):   # 자료의 처음과 끝에 걸리는 주말도
            rows = climate.window_rows(codes, sat)
            self.assertEqual([y for y, _ in rows], list(range(2015, 2025)))
            self.assertTrue(all(len(r) == 16 for _, r in rows))
            text = "".join(r for _, r in rows)
            _, good, seen = climate.share(flags, sat)
            self.assertEqual((text.count(climate.GOOD), len(text) - text.count(climate.NONE)), (good, seen))

    def test_outlook_carries_both_grids_and_holiday_shares(self):
        p = {"name": "설악산", "themes": ["mountain"], "lat": 38.1194, "lng": 128.4656, "elev": 1690, "snow_question": True}
        o = climate.outlook(p, SAT, runs=[(date(2027, 10, 9), 3)])
        best = "".join(r for _, r in o["grid"])
        self.assertEqual(best.count(climate.GOOD), o["good"])
        now = "".join(r for _, r in o["grid_now"])
        self.assertEqual((now.count(climate.GOOD), len(now) - now.count(climate.NONE)), (o["now_good"], o["now_seen"]))
        self.assertEqual(len(o["runs"]), 1)
        self.assertTrue(set("".join(r for _, r in o["snow"]["grid"])) <= {climate.SNOWY, climate.PLAIN, climate.NONE})

    def test_three_day_holiday_counts_one_more_day_a_year(self):
        self.assertEqual(climate.share([1] * climate.DAYS, date(2027, 10, 9), 3), (100, 170, 170))


if __name__ == "__main__":
    unittest.main()
