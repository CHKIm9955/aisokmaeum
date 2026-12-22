"""캘린더 구독 피드(scripts/feed.py)가 규격대로 나오는지 검사한다."""
import sys
import unittest
from datetime import date, datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import feed  # noqa: E402

SAT = date(2026, 12, 26)
STAMP = datetime(2026, 12, 22, 4, 0, tzinfo=timezone.utc)


def spot(name, ai, now, ahead, top=80):
    pct = [20] * 52
    for i in range(ahead, ahead + 2):
        pct[i] = top
    return {"name": name, "ai_count": ai, "o": {"kind": "town", "pct": pct, "now": now}}


class FeedTest(unittest.TestCase):
    def lines(self, places):
        return feed.events(places, SAT, "https://example.com/site", 6, "2026-12-20", STAMP)

    def test_one_all_day_event_per_weekend_in_season(self):
        got = self.lines([spot("이번 주", 3, 80, 30), spot("다음 주", 6, 20, 0), spot("먼 훗날", 6, 20, 20)])
        starts = [x for x in got if x.startswith("DTSTART")]
        self.assertEqual(starts, ["DTSTART;VALUE=DATE:20261226", "DTSTART;VALUE=DATE:20270102", "DTSTART;VALUE=DATE:20270109"])
        self.assertIn("DTEND;VALUE=DATE:20261228", got)            # 토~일 이틀: 끝은 월요일 0시
        self.assertEqual(sum(1 for x in got if x == "BEGIN:VEVENT"), sum(1 for x in got if x == "END:VEVENT"))

    def test_title_names_two_places_and_counts_the_rest(self):
        got = self.lines([spot("가", 6, 80, 30), spot("나", 5, 80, 30), spot("다", 4, 80, 30), spot("가 국립공원", 3, 80, 30)])
        self.assertIn("SUMMARY:제철 주말: 가\\, 나 외 1곳", got)      # 같은 곳의 다른 이름은 한 번만 센다

    def test_weekend_inside_a_holiday_says_so(self):
        got = self.lines([spot("가", 6, 20, 0)])
        self.assertTrue(any(x.startswith("DESCRIPTION:새해 첫 연휴 1/1–3") for x in got))

    def test_text_is_escaped(self):
        self.assertEqual(feed.esc("a,b;c\\d\ne"), "a\\,b\\;c\\\\d\\ne")

    def test_lines_are_folded_to_75_bytes_and_end_with_crlf(self):
        text = feed.ics(self.lines([spot("이름이아주긴여행지" * 6, 6, 80, 30)]))
        self.assertTrue(text.startswith("BEGIN:VCALENDAR\r\n") and text.endswith("END:VCALENDAR\r\n"))
        self.assertNotIn("\n", text.replace("\r\n", ""))
        for line in text.split("\r\n"):
            self.assertLessEqual(len(line.encode("utf-8")), 75, line)
        unfolded = text.replace("\r\n ", "")
        self.assertIn("이름이아주긴여행지" * 6, unfolded)             # 접은 줄을 이으면 원래 글이 된다

    def test_no_place_in_season_gives_an_empty_but_valid_calendar(self):
        text = feed.ics(self.lines([]))
        self.assertNotIn("VEVENT", text)
        self.assertIn("X-WR-CALNAME", text)


if __name__ == "__main__":
    unittest.main()
