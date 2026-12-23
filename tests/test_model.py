"""판정 규칙과 GenRank 결과 모으기를 검사한다. 실행: python -m unittest discover tests"""
import sys
import unittest
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import model  # noqa: E402


class WeekendTest(unittest.TestCase):
    def test_weekday_points_to_coming_weekend(self):
        self.assertEqual(model.weekend(date(2026, 12, 21)), (date(2026, 12, 26), date(2026, 12, 27)))

    def test_saturday_and_sunday_are_this_weekend(self):
        self.assertEqual(model.weekend(date(2026, 12, 26))[0], date(2026, 12, 26))
        self.assertEqual(model.weekend(date(2026, 12, 27)), (date(2026, 12, 26), date(2026, 12, 27)))

    def test_ko_day(self):
        self.assertEqual(model.ko_day(date(2026, 12, 26)), "12/26(토)")


class JudgeTest(unittest.TestCase):
    def day(self, **kw):
        d = {"code": 0, "pop": 0, "tmax": 5, "tmin": -2, "wind": 10, "snow": 0}
        d.update(kw)
        return d

    def test_clear_day_is_good(self):
        r = model.judge(self.day())
        self.assertEqual(r["verdict"], "good")
        self.assertEqual(r["reason"], "맑음")

    def test_rain_is_bad_and_says_why(self):
        r = model.judge(self.day(code=63, pop=90))
        self.assertEqual(r["verdict"], "bad")
        self.assertIn("강수확률 90%", r["reason"])

    def test_problems_lead_the_reason_on_clear_days(self):
        r = model.judge(self.day(wind=60, tmin=-15))
        self.assertTrue(r["reason"].startswith("바람"))
        self.assertNotIn("맑음", r["reason"])

    def test_snow_is_good_news_for_snow_seekers(self):
        plain = model.judge(self.day(code=73, pop=50))
        seeker = model.judge(self.day(code=73, pop=50), wants_snow=True)
        self.assertGreater(seeker["score"], plain["score"])

    def test_indoor_places_barely_care(self):
        r = model.judge(self.day(code=63, pop=90), indoor=True)
        self.assertEqual(r["verdict"], "good")

    def test_flurries_with_low_chance_are_not_avoid(self):
        r = model.judge(self.day(code=71, pop=21))
        self.assertEqual(r["verdict"], "meh")

    def test_bitter_cold_is_not_good(self):
        r = model.judge(self.day(tmin=-20))
        self.assertEqual(r["verdict"], "meh")
        self.assertEqual(r["reason"], "최저 -20°")

    def test_summit_freezing_all_day_is_avoid(self):
        # 설악산 대청봉 좌표: 한낮 -17°, 최저 -26°
        r = model.judge(self.day(tmax=-17, tmin=-26))
        self.assertEqual(r["verdict"], "bad")
        self.assertEqual(r["reason"], "최저 -26° · 한낮에도 -17°")

    def test_missing_forecast(self):
        r = model.judge({"code": None})
        self.assertEqual((r["verdict"], r["icon"]), ("meh", "na"))


class GeoTest(unittest.TestCase):
    def test_seoul_busan_distance(self):
        self.assertAlmostEqual(model.km((37.5665, 126.978), (35.1796, 129.0756)), 325, delta=10)

    def test_in_korea(self):
        self.assertTrue(model.in_korea(33.36, 126.53))   # 한라산
        self.assertFalse(model.in_korea(44.43, -110.59))  # 옐로스톤

    def test_snow_view(self):
        self.assertTrue(model.snow_view(3, 0))
        self.assertFalse(model.snow_view(3, 8))
        self.assertFalse(model.snow_view(0, -5))
        self.assertFalse(model.snow_view(3, None))


class QuoteTest(unittest.TestCase):
    def test_picks_sentence_with_name_and_strips_markdown(self):
        text = "추천 목록입니다.\n- **설악산**: 대청봉 눈꽃이 유명합니다. 덕유산도 좋아요."
        self.assertEqual(model.quote_for(text, "설악산"), "설악산: 대청봉 눈꽃이 유명합니다.")

    def test_long_sentence_is_cut(self):
        q = model.quote_for("지리산 " + "가" * 200, "지리산", limit=20)
        self.assertEqual(len(q), 20)
        self.assertTrue(q.endswith("…"))

    def test_markdown_table_row_keeps_only_the_cell(self):
        text = "| 지역 | 명소 |\n| 서울 | 경복궁, N서울타워 | 궁궐 |"
        self.assertEqual(model.quote_for(text, "경복궁"), "경복궁, N서울타워")

    def test_footnote_markers_are_removed(self):
        self.assertEqual(model.quote_for("도봉산은 준비가 필요합니다.[1] 다음", "도봉산"), "도봉산은 준비가 필요합니다.")

    def test_absent_name(self):
        self.assertIsNone(model.quote_for("아무 말", "한라산"))


class HighlightQuoteTest(unittest.TestCase):
    def test_google_highlight_markers_are_removed(self):
        q = model.quote_for("고르기는 어렵지만, [강조 표시 시작] 설악산 국립공원 [강조 표시 끝]이 대표적입니다.", "설악산 국립공원")
        self.assertNotIn("강조 표시", q)
        self.assertIn("설악산 국립공원", q)


class CollectTest(unittest.TestCase):
    RESULTS = [{
        "question": {"slug": "q-snow", "text": "겨울 눈꽃 산행하기 좋은 산 어디야?"},
        "week_start": "2026-12-14",
        "models": [{"model_id": "m1", "name": "GPT"}, {"model_id": "m2", "name": "Gemini"}],
        "entities": [{"id": 1, "slug": "seorak", "name": "설악산"}, {"id": 2, "slug": "deogyu", "name": "덕유산"}],
        "cells_4w": {"cells": [
            {"model_id": "m1", "entity_id": 1, "mentions": 4, "trials": 4},
            {"model_id": "m2", "entity_id": 1, "mentions": 2, "trials": 4},
            {"model_id": "m2", "entity_id": 2, "mentions": 0, "trials": 4},
        ]},
        "responses": [
            {"model_id": "m1", "status": "ok", "response_text": "설악산은 눈꽃 명소입니다.",
             "entities": [{"id": 1, "slug": "seorak", "name": "설악산", "role": "answer"}]},
            {"model_id": "m2", "status": "error", "response_text": "",
             "entities": [{"id": 2, "slug": "deogyu", "name": "덕유산", "role": "answer"}]},
        ],
    }, {
        "question": {"slug": "q-other", "text": "다른 테마"},
        "models": [], "entities": [], "responses": [],
    }]

    def test_collects_per_place(self):
        places = model.collect_places(self.RESULTS, {"q-snow": "mountain"})
        s = places["seorak"]
        self.assertEqual(s["ai_count"], 2)
        self.assertEqual(s["mentions"], 6)
        self.assertTrue(s["snow_question"])
        self.assertEqual(s["themes"], ["mountain"])
        self.assertEqual(s["quotes"][0]["model"], "GPT")
        self.assertEqual(s["quotes"][0]["week"], "2026-12-14")
        self.assertEqual(s["questions"][0]["models"], ["GPT"])

    def test_zero_mentions_and_failed_answers_do_not_count(self):
        places = model.collect_places(self.RESULTS, {"q-snow": "mountain"})
        self.assertEqual(places["deogyu"]["ai_count"], 0)
        self.assertEqual(places["deogyu"]["questions"], [])

    def test_unknown_question_is_skipped(self):
        self.assertEqual(model.collect_places(self.RESULTS[1:], {}), {})

    def test_global_model_names_merge_ids(self):
        res = [dict(self.RESULTS[0], models=[])]  # 질문별 모델 목록이 비어도
        places = model.collect_places(res, {"q-snow": "mountain"}, {"m1": "GPT", "m2": "Gemini"})
        self.assertEqual(set(places["seorak"]["models"]), {"GPT", "Gemini"})
        self.assertEqual(places["seorak"]["ai_count"], 2)


class RetiredModelTest(unittest.TestCase):
    def test_models_outside_list_are_ignored(self):
        places = model.collect_places(CollectTest.RESULTS, {"q-snow": "mountain"}, {"m1": "GPT"})
        self.assertEqual(set(places["seorak"]["models"]), {"GPT"})
        self.assertEqual(places["seorak"]["ai_count"], 1)


class ModelIdMismatchTest(unittest.TestCase):
    def test_names_match_even_when_ids_differ(self):
        places = model.collect_places(CollectTest.RESULTS, {"q-snow": "mountain"}, {"u1": "GPT", "u2": "Gemini"})
        self.assertEqual(places["seorak"]["ai_count"], 2)


class IndoorTest(unittest.TestCase):
    def test_palace_from_cultural_category_is_not_indoor(self):
        p = model.fix_indoor({"name": "경복궁", "themes": ["indoor", "heritage"]})
        self.assertEqual(p["themes"], ["heritage", "sight"])

    def test_museum_is_indoor_even_from_sight_category(self):
        p = model.fix_indoor({"name": "국립중앙박물관", "themes": ["sight"]})
        self.assertIn("indoor", p["themes"])

    def test_mountain_stays_mountain(self):
        p = model.fix_indoor({"name": "설악산 국립공원", "themes": ["indoor", "mountain"]})
        self.assertEqual(p["themes"], ["mountain", "sight"])


if __name__ == "__main__":
    unittest.main()


class DegreeTest(unittest.TestCase):
    def test_half_rounds_away_from_zero_like_the_page_script(self):
        self.assertEqual([model.deg(v) for v in (-21.5, -20.5, -0.4, 0.5, 2.4)], [-22, -21, 0, 1, 2])


class LowChanceRainLabelTest(unittest.TestCase):
    def test_low_chance_rain_is_called_cloudy(self):
        r = model.judge({"code": 63, "pop": 20, "tmax": 5, "tmin": -2, "wind": 10})
        self.assertEqual(r["icon"], "cloud")
        self.assertTrue(r["label"].startswith("흐림"))

    def test_likely_rain_keeps_rain_label(self):
        r = model.judge({"code": 63, "pop": 80, "tmax": 5, "tmin": -2, "wind": 10})
        self.assertEqual(r["icon"], "rain")


def _place(name, themes, lat, lng, ai, sat, models=None):
    v = {"verdict": sat, "icon": "snow" if sat == "bad" else "sun", "label": "맑음", "tmax": 3, "tmin": -4, "reason": "맑음"}
    return {"slug": name, "name": name, "themes": themes, "lat": lat, "lng": lng, "korea": True,
            "ai_count": ai, "w": {"sat": v}, "models": models or {}, "questions": [], "snowview": False}


class PlanBTest(unittest.TestCase):
    def setUp(self):
        import build
        self.build = build
        self.bad = _place("설악산", ["mountain"], 38.12, 128.47, 6, "bad")
        self.near_good = _place("오대산", ["mountain"], 37.79, 128.54, 4, "good")      # 약 37km
        self.near_more_ai = _place("치악산", ["mountain"], 37.37, 128.05, 5, "good")   # 약 92km: 80km 밖
        self.same_base = _place("설악산 국립공원", ["mountain", "park"], 38.11, 128.46, 6, "good")
        self.beach = _place("경포해변", ["beach"], 37.80, 128.90, 6, "good")
        build.PLACES[:] = [self.bad, self.near_good, self.near_more_ai, self.same_base, self.beach]

    def test_picks_nearby_same_theme_good_place(self):
        c, d, kind_word = self.build.plan_b(self.bad, "sat")
        self.assertEqual(c["name"], "오대산")
        self.assertLess(d, 80)
        self.assertEqual(kind_word, "")

    def test_mountain_beats_sight_and_sight_is_labelled(self):
        self.bad["themes"].append("sight")
        temple = _place("낙산사", ["heritage", "sight"], 38.12, 128.63, 6, "good")
        self.build.PLACES.append(temple)
        self.assertEqual(self.build.plan_b(self.bad, "sat")[0]["name"], "오대산")  # 추천한 AI가 적어도 산이 먼저
        self.build.PLACES.remove(self.near_good)
        c, _, kind_word = self.build.plan_b(self.bad, "sat")
        self.assertEqual((c["name"], kind_word), ("낙산사", "근처 명소 "))

    def test_cold_place_needs_clearly_warmer_alternative(self):
        self.bad["w"]["sat"].update(icon="sun", tmax=-10)
        self.near_good["w"]["sat"].update(icon="sun", tmax=-8)
        self.assertIsNone(self.build.plan_b(self.bad, "sat"))
        self.near_good["w"]["sat"]["tmax"] = -5
        self.assertEqual(self.build.plan_b(self.bad, "sat")[0]["name"], "오대산")

    def test_place_named_by_one_ai_is_not_offered(self):
        self.near_good["ai_count"] = 1
        self.assertIsNone(self.build.plan_b(self.bad, "sat"))

    def test_none_when_nothing_good_nearby(self):
        self.near_good["w"]["sat"]["verdict"] = "bad"
        self.assertIsNone(self.build.plan_b(self.bad, "sat"))


class StaleNoteTest(unittest.TestCase):
    def note(self, status):
        import build
        old = dict(build.META)
        build.META.clear()
        build.META.update(week="2026-12-20", status=status)
        try:
            return build.stale_note()
        finally:
            build.META.clear()
            build.META.update(old)

    def test_shown_only_when_quota_is_used_up(self):
        self.assertIn("2026-12-20 주 측정 자료", self.note({"genrank": "stale", "reason": "quota"}))
        self.assertEqual(self.note({"genrank": "stale", "reason": "error"}), "")
        self.assertEqual(self.note({"genrank": "fresh"}), "")

    def test_only_429_counts_as_quota(self):
        import io
        import os
        import urllib.error
        from unittest import mock

        import fetch
        for code, kind in ((429, fetch.QuotaExceeded), (403, RuntimeError)):
            err = urllib.error.HTTPError("u", code, "x", {}, io.BytesIO(b'{"code":"QUOTA_EXCEEDED"}'))
            with mock.patch.dict(os.environ, GENRANK_API_KEY="test"), \
                    mock.patch("urllib.request.urlopen", side_effect=err), self.assertRaises(RuntimeError) as got:
                fetch.get("/runs")
            self.assertIs(type(got.exception), kind)


class LeadQuoteTest(unittest.TestCase):
    def test_name_only_answer_is_not_a_quote(self):
        from build import lead_quote
        self.assertIsNone(lead_quote({"name": "거제도", "quotes": [{"text": "거제도"}]}))
        self.assertIsNone(lead_quote({"name": "국립제주박물관", "quotes": [{"text": "국립제주박물관 — 제주"}]}))
        self.assertIsNotNone(lead_quote({"name": "경복궁", "quotes": [{"text": "경복궁: 조선의 정궁이에요."}]}))


class WikiPhotoTest(unittest.TestCase):
    def test_maps_and_station_platforms_are_not_views(self):
        from enrich import is_view
        self.assertFalse(is_view("500px-Map_Geoje-si.png"))
        self.assertFalse(is_view("500px-Busan-subway-095-Dadaepo-beach-station-platform-20180401.jpg"))
        self.assertFalse(is_view("%EC%9A%A9%EB%A7%88%EC%82%B0%EC%97%AD.jpg"))  # 용마산역.jpg
        self.assertTrue(is_view("Maple_leaves_at_Naejangsan.JPG"))
        self.assertTrue(is_view("%EC%84%9C%EC%9A%B8%EC%97%AD%EC%82%AC%EB%B0%95%EB%AC%BC%EA%B4%80.jpg"))  # 서울역사박물관.jpg

    def test_uses_only_pages_about_the_same_spot(self):
        import enrich
        pages = {"덕유산": {"title": "덕유산", "pageimage": "Deogyusan.jpg", "coordinates": [{"lat": 35.86, "lon": 127.75}]},
                 "선유도": {"title": "선유도", "pageimage": "Seonyudo_Park.jpg", "coordinates": [{"lat": 37.54, "lon": 126.90}]},
                 "부여": {"title": "부여", "pageimage": "Buyeo_map.svg", "coordinates": [{"lat": 36.28, "lon": 126.91}]}}

        def fake(url, tries=3):
            if "ko.wikipedia.org" in url:
                return {"query": {"pages": pages}}
            self.assertNotIn("Seonyudo", url)  # 서울 선유도공원 사진을 군산 선유도에 붙이지 않는다
            return {"query": {"pages": {"1": {"title": "File:Deogyusan.jpg", "imageinfo": [{
                "thumburl": "https://upload.wikimedia.org/d.jpg", "extmetadata": {"LicenseShortName": {"value": "CC BY 4.0"}}}]}}}}

        places = [{"slug": "a", "name": "덕유산", "lat": 35.86, "lng": 127.75},
                  {"slug": "b", "name": "선유도", "lat": 35.81, "lng": 126.41},
                  {"slug": "c", "name": "부여", "lat": 36.28, "lng": 126.91}]
        real, enrich.http_json = enrich.http_json, fake
        try:
            cache = enrich.wiki_photos(places, {})
        finally:
            enrich.http_json = real
        self.assertEqual(cache["ko:a"]["license"], "CC BY 4.0")
        self.assertEqual((cache["ko:b"], cache["ko:c"]), ({}, {}))


class FixesTest(unittest.TestCase):
    def setUp(self):
        import enrich
        self.places = {n: {"slug": n, "name": n} for n in ("Ansan", "제주", "황룡", "오대산")}
        self.cache = {n: {"lat": 37.0, "lng": 128.0, "wikidata": "Q1"} for n in self.places}
        fixes = {"Ansan": [37.577, 126.946, "근거", "다른 항목"], "제주": [33.4996, 126.5312, "근거"],
                 "_이름": {"Ansan": "안산"}, "_제외": {"황룡": "중국의 자연유산"}}
        for _ in range(2):  # 지난 배포 자료로 다시 돌려도 같은 결과여야 한다
            enrich.apply_fixes(self.places, self.cache, fixes)

    def test_wrong_item_loses_its_photo_and_link(self):
        p = self.places["Ansan"]
        self.assertEqual((p["name"], p["lat"], p["wikidata"]), ("안산", 37.577, None))

    def test_rough_coordinate_keeps_the_item(self):
        self.assertEqual((self.places["제주"]["lat"], self.places["제주"]["wikidata"]), (33.4996, "Q1"))

    def test_excluded_place_gets_no_forecast(self):
        self.assertFalse(self.places["황룡"]["korea"])
        self.assertTrue(self.places["오대산"]["korea"])


class IndoorMallCaveTest(unittest.TestCase):
    def test_mall_and_show_cave_are_indoor_but_heritage_area_is_not(self):
        t = lambda n: model.fix_indoor({"name": n, "themes": ["sight"]})["themes"]  # noqa: E731
        self.assertIn("indoor", t("코엑스몰"))
        self.assertIn("indoor", t("고수동굴"))
        self.assertNotIn("indoor", t("제주 화산섬과 용암동굴"))
        self.assertNotIn("indoor", t("롯데월드타워 (서울스카이)"))


class ModelFactTest(unittest.TestCase):
    def test_rate_per_model(self):
        import build
        build.META = {"models": ["A", "B"]}
        ks = []
        for i in range(10):
            ks.append(_place(f"a{i}", ["mountain"], 37, 128, 1, "bad" if i < 4 else "good", {"A": {"mentions": 1}}))
            ks.append(_place(f"b{i}", ["mountain"], 37, 128, 1, "bad" if i < 1 else "good", {"B": {"mentions": 2}}))
        r = build.model_fact(ks)
        self.assertEqual(r["model_rates"], [("A", 40, 10), ("B", 10, 10)])

    def test_small_gap_is_not_ranked(self):
        import build
        f = {"every_sat_bad": 0, "every_sun_bad": 0, "multi": 0, "snow_asked": 0, "model_day": "sat",
             "model_rates": [("A", 25, 124), ("B", 20, 245)]}
        text = build.fact_items(f, 6)[0]
        self.assertIn("20~25%", text)
        self.assertNotIn("A ", text.replace("AI ", ""))


class ExampleDemoTest(unittest.TestCase):
    """붙여 넣기 칸 아래 예시 한 줄(build.example_demo): 화면 스크립트가 붙이는 날짜와 같은 규칙인지."""
    SAT = date(2026, 12, 26)

    def place(self, name, best, snow_best=None, snow_top=0):
        pct = [10] * 52
        pct[best] = 80
        o = {"pct": pct}
        if snow_best is not None:
            snow = [0] * 52
            snow[snow_best] = snow_top
            o["snow"] = {"pct": snow}
        return {"slug": name, "name": name, "o": o}

    def setUp(self):
        import build
        import climate
        self.build, self.sats = build, climate.saturdays(self.SAT)

    def test_winter_answer_gets_snow_weekend_only_where_snow_is_common(self):
        ks = [self.place("태백산", 42, snow_best=3, snow_top=40), self.place("오대산", 22, snow_best=3, snow_top=10)]
        ex = {"t": "겨울철 눈꽃 산행: 태백산, 오대산"}
        rows = self.build.example_demo(ex, ks, self.SAT)
        self.assertEqual([(p["name"], snow, d) for p, snow, d in rows],
                         [("태백산", True, self.sats[3]), ("오대산", False, self.sats[22])])

    def test_answer_that_is_not_about_winter_gets_the_best_weekend(self):
        ks = [self.place("태백산", 42, snow_best=3, snow_top=40)]
        rows = self.build.example_demo({"t": "철쭉이 좋은 태백산"}, ks, self.SAT)
        self.assertEqual([(snow, d) for _, snow, d in rows], [(False, self.sats[42])])

    def test_snow_weekend_goes_only_to_the_clause_that_talks_about_winter(self):
        ks = [self.place("덕유산", 42, snow_best=3, snow_top=40), self.place("내장산", 43, snow_best=4, snow_top=40),
              self.place("태백산", 41, snow_best=5, snow_top=40)]
        rows = self.build.example_demo({"t": "겨울 눈꽃은 덕유산, 가을 단풍은 내장산. 태백산도 좋아요"}, ks, self.SAT)
        self.assertEqual([(p["name"], snow, d) for p, snow, d in rows],
                         [("덕유산", True, self.sats[3]), ("내장산", False, self.sats[43]), ("태백산", True, self.sats[5])])

    def test_places_come_in_the_order_of_the_answer_and_a_longer_name_wins(self):
        ks = [self.place("남산", 5), self.place("경주 남산", 6), self.place("설악산 국립공원", 7), self.place("설악산", 8), self.place("한라산", 9)]
        ex = {"t": "한라산과 경주 남산, 그리고 설악산 국립공원과 설악산"}
        rows = self.build.example_demo(ex, ks, self.SAT)
        self.assertEqual([p["name"] for p, _, _ in rows], ["한라산", "경주 남산", "설악산 국립공원"])  # 묻힌 '남산', 같은 곳 '설악산'은 빠진다

    def test_line_is_left_out_when_fewer_than_two_places_are_found(self):
        ks = [self.place("한라산", 9)]
        ex = {"t": "한라산", "m": "AI"}
        self.assertEqual(self.build.example_line(ex, self.build.example_demo(ex, ks, self.SAT)), "")
        self.assertEqual(self.build.example_demo(None, ks, self.SAT), [])

    def test_each_place_in_the_line_links_to_its_genrank_page_next_to_the_date(self):
        ks = [dict(self.place("태백산", 42), ai_count=6), dict(self.place("경주 남산", 6), ai_count=4), dict(self.place("한라산", 9), ai_count=5)]
        ex = {"t": "태백산과 경주 남산, 한라산", "m": "어느 AI", "qs": "mountains-hiking-ko"}
        line = self.build.example_line(ex, self.build.example_demo(ex, ks, self.SAT, 2))
        self.assertEqual(line.count("<span><a href="), 2)  # 두 곳만 실으라고 하면 두 곳
        self.assertRegex(line, r'<b>[\d/–]+</b> <a href="https://www\.genrank\.com/ko-kr/e/태백산">AI 6/\d</a></span>')
        self.assertIn('href="https://www.genrank.com/ko-kr/e/경주%20남산">AI 4/', line)  # 한글은 그대로, 빈칸만 바꾼다
        self.assertIn('href="https://www.genrank.com/ko-kr/q/mountains-hiking-ko"', line)
        # 예시 줄의 GenRank.com 링크 가운데 마지막(질문 쪽)이 끝나는 자리를 잰다
        doc = "x" * 100 + line
        self.assertEqual(self.build.ex_links_end(doc), 100 + line.index('mountains-hiking-ko"', line.index("genrank.com/ko-kr/q/")) + len('mountains-hiking-ko"'))
        self.assertEqual(self.build.ex_links_end("<p>예시 줄 없음</p>"), 0)


class SourceBadgeTest(unittest.TestCase):
    """연휴 목록과 연차 계획표: 장소가 나오는 줄마다 그 장소의 GenRank.com 쪽으로 가는 링크(build.src_badge)가 붙는지."""

    KIND = "beach"   # climate.SPAN_WORD 의 열쇠

    def setUp(self):
        import build
        self.build, self.old = build, dict(build.META)
        build.META.clear()
        build.META.update(week="2026-12-20", models=["a", "b", "c", "d", "e", "f"])

    def tearDown(self):
        self.build.META.clear()
        self.build.META.update(self.old)

    def place(self, name, n):
        return {"slug": name, "name": name, "ai_count": n}

    def test_badge_links_to_the_place_on_genrank_with_count_and_week(self):
        a = self.build.src_badge(self.place("태백산", 5))
        self.assertIn('href="https://www.genrank.com/ko-kr/e/%ED%83%9C%EB%B0%B1%EC%82%B0"', a)
        self.assertIn(">AI 5/6</a>", a)
        self.assertIn("12/20 주 측정", a)

    def test_holiday_row_has_one_badge_on_the_first_place(self):
        rows = [(self.place("태백산", 6), self.KIND, 80), (self.place("덕유산", 4), self.KIND, 70)]
        cell = self.build.holiday_cells(rows)
        self.assertEqual(cell.count("genrank.com/ko-kr/e/"), 1)
        self.assertLess(cell.index("태백산</a>"), cell.index("AI 6/6"))
        self.assertLess(cell.index("AI 6/6"), cell.index("덕유산"))

    def test_holiday_row_without_places_has_no_badge(self):
        self.assertNotIn("genrank.com", self.build.holiday_cells([]))

    def test_leave_cell_has_badge_on_the_first_place(self):
        from datetime import date as d
        rows = [(self.place("태백산", 6), self.KIND, 80), (self.place("덕유산", 4), self.KIND, 70), (self.place("소백산", 3), self.KIND, 60)]
        plan = ([(d(2027, 9, 11), 6, [d(2027, 9, 13)], "추석")], 6, rows, 1)
        cell = self.build.leave_cell(plan, 1, "long", "가장 길게 쉬려면")
        self.assertEqual(cell.count("genrank.com/ko-kr/e/"), 1)
        self.assertIn("제철인 곳 <b>3곳</b>", cell)
        self.assertIn("외 1곳", cell)
