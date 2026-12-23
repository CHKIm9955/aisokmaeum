"""빨간 펜 채점(scripts/redpen.py): AI가 말한 철을 10년 기록의 제철 주말과 맞춰 보는 규칙. 실행: python -m unittest discover -s tests"""
import sys
import unittest
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import redpen  # noqa: E402

SATS = [date(2027, 1, 2) + timedelta(days=7 * i) for i in range(52)]


def year(**peaks):
    """한 해의 주말별 비율: 기본 10, 적어 준 달(m10=90)의 주말만 그 값."""
    return [peaks.get(f"m{d.month}", 10) for d in SATS]


def at(text, name):
    s = text.index(name)
    return s, s + len(name)


class SeasonAtTest(unittest.TestCase):
    def test_clause_before_sentence(self):
        t = "봄에는 청산도, 가을에는 내장산이 좋습니다."
        self.assertEqual(redpen.season_at(t, *at(t, "청산도"))[0], "봄")
        self.assertEqual(redpen.season_at(t, *at(t, "내장산"))[0], "가을")

    def test_falls_back_to_sentence(self):
        t = "여름에 가기 좋은 곳으로는, 주왕산이 있습니다."
        self.assertEqual(redpen.season_at(t, *at(t, "주왕산"))[0], "여름")

    def test_two_seasons_in_one_clause_is_none(self):
        t = "봄과 가을에 좋은 경주."
        self.assertIsNone(redpen.season_at(t, *at(t, "경주")))

    def test_foliage_is_narrow_autumn(self):
        t = "가을 단풍은 내장산."
        name, group, _, months = redpen.season_at(t, *at(t, "내장산"))
        self.assertEqual((name, group, months), ("단풍철", "가을", (10, 11)))

    def test_no_season(self):
        t = "사계절 내내 좋은 경복궁."
        self.assertIsNone(redpen.season_at(t, *at(t, "경복궁")))


class CheckTest(unittest.TestCase):
    def check(self, text, name, pct, snow=None):
        return redpen.check(text, *at(text, name), pct, snow, SATS)

    def test_same_season(self):
        c = self.check("가을에는 내장산을 추천합니다.", "내장산", year(m10=90))
        self.assertEqual(c["kind"], "same")
        self.assertEqual((c["day"].month, c["pct"]), (10, 90))

    def test_different_season_gives_average_of_named_season(self):
        c = self.check("여름에는 주왕산을 추천합니다.", "주왕산", year(m10=92, m7=20))
        self.assertEqual(c["kind"], "diff")
        self.assertEqual((c["rec"], c["season"], c["pct"]), ("가을", "여름", 92))
        self.assertEqual(c["in_pct"], 20)                       # 여름 안에서 가장 좋았던 주말
        summer = [20 if d.month == 7 else 10 for d in SATS if d.month in (6, 7, 8)]
        self.assertEqual(c["avg"], round(sum(summer) / len(summer)))

    def test_near_season_is_not_struck_out(self):
        """말한 철의 가장 좋은 주말이 한 해의 제철과 NEAR %p 안이면 '다른 철'이 아니라 같은 철로 본다."""
        c = self.check("가을에는 설악산을 추천합니다.", "설악산", year(m5=78, m10=78 - redpen.NEAR + 1))
        self.assertEqual((c["kind"], c["near"], c["rec"]), ("same", True, "봄"))
        c = self.check("가을에는 설악산을 추천합니다.", "설악산", year(m5=78, m10=78 - redpen.NEAR))
        self.assertEqual((c["kind"], c["near"]), ("diff", False))

    def test_sight_is_not_corrected(self):
        """볼거리가 철을 정하는 문장은 다른 철이어도 고치지 않는다 (유채꽃은 봄에 핀다)."""
        c = self.check("봄에는 청산도에서 유채꽃을 볼 수 있어요.", "청산도", year(m10=90, m5=60))
        self.assertEqual(c["kind"], "sight")
        self.assertEqual((c["in_day"].month, c["in_pct"]), (5, 60))
        c = self.check("여름에는 주왕산 계곡이 좋습니다.", "주왕산", year(m10=90))
        self.assertEqual(c["kind"], "sight")
        c = self.check("덕유산은 한여름에도 서늘합니다.", "덕유산", year(m10=90))
        self.assertEqual(c["kind"], "sight")

    def test_summer_beach_is_not_corrected(self):
        """여름 바다는 좋은 날이 적어도 고치지 않는다. 바다가 아닌 곳의 같은 문장은 다른 철이다."""
        t = "해운대는 여름에 붐빕니다."
        self.assertEqual(redpen.check(t, *at(t, "해운대"), year(m10=90), None, SATS, beach=True)["kind"], "sight")
        self.assertEqual(redpen.check(t, *at(t, "해운대"), year(m10=90), None, SATS)["kind"], "diff")

    def test_snow_sentence_uses_snow_record(self):
        c = self.check("겨울 눈꽃 산행은 태백산이 유명합니다.", "태백산", year(m10=90), snow=year(m1=32))
        self.assertEqual((c["kind"], c["pct"], c["day"].month), ("snow", 32, 1))

    def test_snow_below_threshold_is_not_graded(self):
        c = self.check("겨울 눈꽃 산행은 관악산도 좋습니다.", "관악산", year(m10=90), snow=year(m1=redpen.SNOW_MIN - 1))
        self.assertIsNone(c["kind"])
        self.assertEqual(c["pct"], 90)   # 눈꽃 볼 날이 드문 곳은 그곳의 제철 주말을 적는다

    def test_winter_clause_does_not_leak_to_other_clause(self):
        t = "겨울 눈꽃은 덕유산, 가을 단풍은 내장산."
        c = redpen.check(t, *at(t, "내장산"), year(m10=90), year(m1=40), SATS)
        self.assertEqual(c["kind"], "same")

    def test_no_season_word(self):
        c = self.check("경복궁은 사계절 내내 좋습니다.", "경복궁", year(m10=90))
        self.assertIsNone(c["kind"])

    def test_percent_is_capped_like_the_screen(self):
        c = self.check("가을에는 내장산.", "내장산", year(m10=100))
        self.assertEqual(c["pct"], 99)

    def test_tie_takes_the_earlier_weekend(self):
        c = self.check("가을에는 내장산.", "내장산", year(m5=80, m10=80))
        self.assertEqual((c["day"].month, c["kind"], c["near"]), (5, "same", True))   # 비율이 같으면 말한 철도 제철로 본다


class HelpersTest(unittest.TestCase):
    def test_name_span_falls_back_to_whole_text(self):
        self.assertEqual(redpen.name_span("여름엔 주왕산", ("주왕산",)), (4, 7))
        self.assertEqual(redpen.name_span("여름엔 거기", ("주왕산", "")), (0, 6))

    def test_tally_counts_every_kind(self):
        t = redpen.tally([{"kind": "same"}, {"kind": "snow"}, {"kind": None}, None, {"kind": "diff"}])
        self.assertEqual(t, {"same": 1, "diff": 1, "sight": 0, "snow": 1, "none": 2})

    def test_month_word_skips_calendar_dates(self):
        """몇 월을 말했나: 해가 붙은 달은 등재·개관 같은 날짜라서 언제 가라는 말로 세지 않는다."""
        said = ["10월에 가면 좋습니다", "푸꾸옥은 12월부터 2월까지 강수량이 적습니다", "지금 시기(12월)에는", "5 월 초가 좋아요", "26년 7월에"]
        dates = ["2021년 등재 이후 2026년 7월 확대 등재를 거쳐", "2025년 11월 정식 개관하며", "2026년7월 개장", "2026년 12월 개통", "가을 단풍이 좋습니다"]
        for text in said:
            self.assertTrue(redpen.MONTH_WORD.search(text), text)
        for text in dates:
            self.assertFalse(redpen.MONTH_WORD.search(text), text)
        self.assertTrue(redpen.MONTH_WORD.search("2026년 7월 등재된 곳으로 10월이 좋습니다"))

    def test_rules_match_the_screen_script(self):
        """화면의 빨간 펜(static/capture.js, calendar.js)과 낱말 목록이 같아야 한다."""
        root = Path(__file__).resolve().parents[1] / "static"
        cap, cal = (root / "capture.js").read_text("utf-8"), (root / "calendar.js").read_text("utf-8")
        self.assertIn("var SIGHT = /" + redpen.SIGHT.pattern + "/", cap)
        self.assertIn("var NEAR = %d;" % redpen.NEAR, cap)
        # 몇 월: 해가 붙은 달("2026년 7월 등재")은 세지 않는다. build.py 의 MONTH_WORD 와 같은 규칙
        self.assertIn("var MONTH_ANY = /(\\d{4}년\\s?)?\\d{1,2}\\s*월/g;", cap)
        self.assertIn("if (!m[1]) return true;", cap)
        self.assertIn("var WINTER_ASK = /" + redpen.WINTER_ASK.pattern + "/", cal)
        self.assertIn("var OTHER_SEASON = /" + redpen.OTHER_SEASON.pattern + "/", cal)
        for name, group, word, months in redpen.SEASONS:
            self.assertIn('{ k: "%s", g: "%s", re: /%s/, m: [%s] }' % (name, group, word.pattern, ", ".join(map(str, months))), cal)


if __name__ == "__main__":
    unittest.main()
