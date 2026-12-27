"""10년 기록표를 소리로 듣는 단추와 자료(scripts/build.py 의 hear_text, hear_btn, hear_data). 실행: python -m unittest discover -s tests

소리 자체는 화면 스크립트(static/hear.js)가 만든다. 여기서는 그 스크립트가 받는 글의 꼴을 지킨다:
해마다 16글자(그 주말과 앞뒤 일주일) × 10년 = 160글자, 글자는 climate.py 의 판정 글자.
"""
import re
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import build  # noqa: E402
import climate  # noqa: E402

ROWS = [(2015 + i, ("g" * 10 + "r" * 3 + "c" * 2 + "n") if i % 2 else ("c" * 12 + "w" * 2 + "h" + "g")) for i in range(10)]
SNOW = [(2015 + i, "x" * 12 + "s" * 3 + "n") for i in range(10)]


class HearTextTest(unittest.TestCase):
    def test_해마다_16글자를_위에서부터_이어_붙인다(self):
        text = build.hear_text(ROWS)
        self.assertEqual(len(text), 160)
        self.assertEqual(text[:16], ROWS[0][1])
        self.assertEqual(text[-16:], ROWS[-1][1])

    def test_한_해의_칸_수는_기록표와_같다(self):
        self.assertEqual(len(ROWS[0][1]), 2 * climate.AROUND + 2)

    def test_화면_스크립트의_소리_표에_판정_글자가_모두_있다(self):
        js = (Path(build.ROOT) / "static" / "hear.js").read_text("utf-8")
        sound = re.search(r"var SOUND = \{([^}]*)\}", js).group(1)
        keys = set(re.findall(r"(\w): \"", sound))
        self.assertEqual(keys, set(climate.CODE_WORD), "hear.js 의 SOUND 와 climate.CODE_WORD 의 글자가 다름")
        self.assertIn("DAYS = 16", js)


class HearBtnTest(unittest.TestCase):
    def test_단추에_기록표와_첫_해와_이름이_실린다(self):
        html = build.hear_btn(ROWS, "불국사 제철 주말 10/23–24 무렵", "hr-best")
        self.assertIn(f'data-hear="{build.hear_text(ROWS)}"', html)
        self.assertIn('data-y0="2015"', html)
        self.assertIn('id="hr-best"', html)
        self.assertIn('data-what="불국사 제철 주말 10/23–24 무렵"', html)
        self.assertTrue(html.startswith('<button type="button" class="hear"'))

    def test_이름의_따옴표는_속성을_깨지_않는다(self):
        html = build.hear_btn(ROWS, '"따옴표" <산>')
        self.assertNotIn('"따옴표"', html)
        self.assertNotIn("<산>", html)

    def test_id를_주지_않으면_id가_없다(self):
        self.assertNotIn(" id=", build.hear_btn(ROWS, "x"))


class HearDataTest(unittest.TestCase):
    def place(self, slug, snow=False, record=True):
        o = {"grid": ROWS, "day": "2027-10-23"} if record else None
        if o and snow:
            o["snow"] = {"grid": SNOW, "day": "2027-01-09"}
        return {"slug": slug, "o": o}

    def test_기록이_있는_곳만_제철_주말과_함께_싣는다(self):
        d = build.hear_data([self.place("불국사"), self.place("실내 박물관", record=False)])
        self.assertEqual(d["y0"], 2015)
        self.assertEqual(list(d["places"]), ["불국사"])
        self.assertEqual(d["places"]["불국사"], {"best": build.hear_text(ROWS), "d": "10/23–24"})

    def test_눈꽃_산은_눈꽃_기록표와_그_주말도_싣는다(self):
        row = build.hear_data([self.place("태백산", snow=True)])["places"]["태백산"]
        self.assertEqual(row["snow"], build.hear_text(SNOW))
        self.assertEqual(row["sd"], "1/9–10")

    def test_곳이_없으면_빈_표(self):
        self.assertEqual(build.hear_data([]), {"y0": 2015, "places": {}})


if __name__ == "__main__":
    unittest.main()


class SaidHearTest(unittest.TestCase):
    """AI가 말한 철을 소리로: 아무 주말의 기록표(climate.weekend), 듣기 줄에 올리는 인용(said_clause), 문장 옆 단추(said_btns)."""

    def place(self):
        return {"name": "주왕산", "slug": "주왕산", "themes": ["mountain"], "lat": 36.39, "lng": 129.17, "elev": 720, "korea": True}

    def test_weekend_matches_outlook_on_best_weekend(self):
        from datetime import date
        p, sat = self.place(), date(2026, 12, 26)
        o = climate.outlook(p, sat)
        w = climate.weekend(p, date.fromisoformat(o["day"]))
        self.assertEqual(w["grid"], o["grid"])
        self.assertEqual((w["pct"], w["good"], w["seen"]), (o["pct"][o["best"]], o["good"], o["seen"]))

    def test_weekend_grid_is_ten_years_of_sixteen_days(self):
        from datetime import date
        w = climate.weekend(self.place(), date(2027, 6, 5))
        self.assertEqual(len(w["grid"]), 10)
        self.assertTrue(all(len(r) == 16 and set(r) <= set("grwchn") for _, r in w["grid"]))
        self.assertEqual(sum(r.count("g") for _, r in w["grid"]), w["good"])

    def test_weekend_none_without_place(self):
        from datetime import date
        self.assertIsNone(climate.weekend({"name": "x", "themes": ["indoor"]}, date(2027, 6, 5)))

    def test_said_clause_keeps_the_season_and_cuts_at_the_comma(self):
        self.assertEqual(build.said_clause("여름: 주왕산은 계곡과 폭포 산행, 월출산은 암릉과 능선 조망으로 알려져 있습니다.", "주왕산"),
                         "여름: 주왕산은 계곡과 폭포 산행…")

    def test_said_clause_short_sentence_whole(self):
        self.assertEqual(build.said_clause("가을 단풍은 내장산", "내장산"), "가을 단풍은 내장산")

    def test_hear_btn_label_and_class(self):
        b = build.hear_btn([(2015 + i, "g" * 16) for i in range(10)], "주왕산 AI가 말한 여름 6/5–6 무렵", label="▶ AI가 말한 여름 6/5–6", cls="hear said")
        self.assertIn('class="hear said"', b)
        self.assertIn(">▶ AI가 말한 여름 6/5–6</button>", b)


class SnowHearTest(unittest.TestCase):
    """말한 철과 기록이 벌어진 문장이 없는 주의 듣기 줄: AI가 눈꽃 산행으로 권한 산의 문장(build.snow_hear)."""

    def row(self, name, ai, pct, snow=True):
        p = {"name": name, "slug": name, "ai_count": ai, "o": {"snow": {"pct": [pct]}} if snow else {}}
        return (p, {"text": name + "은 겨울 눈꽃 산행지입니다.", "model": "m"}, {"kind": "snow", "pct": pct})

    def test_추천한_AI가_많고_볼_날이_잦은_산의_문장을_고른다(self):
        pf = build.pen_facts([r[:2] + ("겨울", False) for r in (self.row("계방산", 5, 21), self.row("덕유산", 6, 18), self.row("태백산", 6, 32))],
                             [self.row("계방산", 5, 21)[2], self.row("덕유산", 6, 18)[2], self.row("태백산", 6, 32)[2]])
        self.assertEqual(build.snow_hear(pf)[0]["name"], "태백산")

    def test_눈꽃_기록표가_없는_산은_건너뛰고_없으면_None(self):
        a, b = self.row("한라산", 6, 40, snow=False), self.row("소백산", 4, 20)
        pf = build.pen_facts([a[:2] + ("겨울", False), b[:2] + ("겨울", False)], [a[2], b[2]])
        self.assertEqual(build.snow_hear(pf)[0]["name"], "소백산")
        self.assertIsNone(build.snow_hear({"snowq": []}))
