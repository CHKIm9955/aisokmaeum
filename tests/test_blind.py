import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import blind  # noqa: E402


def place(name, ai, mentions=1):
    return {"name": name, "slug": name, "ai_count": ai, "mentions": mentions}


class SamePlaceTest(unittest.TestCase):
    def test_other_names_of_one_place_are_counted_once(self):
        ks = [place("주왕산 국립공원", 3), place("주왕산", 6), place("서울 창덕궁", 2), place("창덕궁", 6), place("제주 (우도)", 3), place("우도", 6),
              place("전주", 3), place("전주 한옥마을", 6), place("해인사", 3), place("안산 (서울 서대문)", 3)]
        most, few = blind.split(ks, 6)
        self.assertEqual({p["name"] for p in most}, {"주왕산", "창덕궁", "우도", "전주 한옥마을"})
        self.assertEqual({p["name"] for p in few}, {"전주", "해인사", "안산 (서울 서대문)"})

    def test_a_sentence_about_two_places_is_counted_once(self):
        q = {"text": "야경이 아름다운 곳은 가와 나입니다."}
        self.assertEqual(blind.said_words([(None, q), (None, q), (None, {"text": "파도 소리가 들리는 곳"})]), (2, 1, 1, 0))
