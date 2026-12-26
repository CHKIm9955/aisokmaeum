"""AI 답 인용을 화면에 싣기 전에 지우는 것 (build.clean_quote): 강조 표시 자국과 그림 글자.
12/27 주 답 하나가 "💡 Tip: …"으로 시작해 이모지 검사(check_site.py)가 배포를 멈춘 뒤에 넣었다."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import build  # noqa: E402


class CleanQuote(unittest.TestCase):
    def test_picture_letters_are_removed(self):
        self.assertEqual(build.clean_quote("💡 Tip: 처음 만나는 사이라면 성수동을 추천합니다."), "Tip: 처음 만나는 사이라면 성수동을 추천합니다.")
        self.assertEqual(build.clean_quote("태백산 ❄️ 눈꽃 ⭐ 산행"), "태백산 눈꽃 산행")

    def test_emphasis_marks_and_plain_text(self):
        self.assertEqual(build.clean_quote("[강조 표시 시작] 주왕산 [강조 표시 끝]은 가을에"), "주왕산 은 가을에")
        self.assertEqual(build.clean_quote("설악산: 단풍과 기암괴석 (1,708m)"), "설악산: 단풍과 기암괴석 (1,708m)")
        self.assertEqual(build.clean_quote(None), "")


class SaidPick(unittest.TestCase):
    """말한 철이 기록과 어긋난 문장이 없는 주에, 듣기 줄 앞에 적을 그 곳의 AI 답 한 문장 (build.said_pick)."""

    def test_shortest_sentence_without_a_season(self):
        p = {"name": "불국사", "quotes": [
            {"model": "Naver AI Tab", "text": "한국의 전통문화를 경험하고 싶다면 서울 경복궁, 경주 불국사·석굴암, 안동 하회마을을 추천해요."},
            {"model": "Claude Haiku 5.5", "text": "불국사와 석굴암: 신라 불교 예술의 정수로, 유네스코 세계문화유산이에요."},
            {"model": "GPT-6 Luna", "text": "불국사는 가을 단풍이 좋아요."}]}
        self.assertEqual(build.said_pick(p)["model"], "Claude Haiku 5.5")  # 철을 말한 문장은 짧아도 뒤로

    def test_names_only_answers_are_skipped(self):
        self.assertIsNone(build.said_pick({"name": "불국사", "quotes": [{"model": "GPT-6 Luna", "text": "불국사, 석굴암, 첨성대"}]}))
        self.assertIsNone(build.said_pick({"name": "불국사"}))


if __name__ == "__main__":
    unittest.main()
