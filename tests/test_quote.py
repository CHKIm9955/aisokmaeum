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


if __name__ == "__main__":
    unittest.main()
