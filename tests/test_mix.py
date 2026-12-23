"""시연 영상에 내레이션을 놓는 자리와 자막을 검사한다 (demo/mix.py). 실행: python -m unittest discover tests"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "demo"))

import mix  # noqa: E402

LINES = {"n01": {"id": "n01", "text": "첫 문장", "sec": 4.0}, "n02": {"id": "n02", "text": "둘째 문장", "sec": 3.0}}


class PlanTest(unittest.TestCase):
    def test_잘라_낸_앞부분만큼_당긴다(self):
        spec = {"trim": 3.0, "cues": [{"id": "n01", "at": 3.5}, {"id": "n02", "at": 8.25}]}
        self.assertEqual(mix.plan(spec, LINES, lambda cid: True), [("n01", 0.5), ("n02", 5.25)])

    def test_잘라_낸_부분에_걸린_문장은_0초에_놓는다(self):
        spec = {"trim": 3.0, "cues": [{"id": "n01", "at": 2.0}]}
        self.assertEqual(mix.plan(spec, LINES, lambda cid: True), [("n01", 0.0)])

    def test_대본에_없거나_소리_파일이_없는_문장은_뺀다(self):
        spec = {"trim": 0, "cues": [{"id": "n01", "at": 1.0}, {"id": "n99", "at": 2.0}, {"id": "n02", "at": 6.0}]}
        self.assertEqual(mix.plan(spec, LINES, lambda cid: cid != "n02"), [("n01", 1.0)])

    def test_빈_기록이면_놓을_문장이_없다(self):
        self.assertEqual(mix.plan({}, LINES, lambda cid: True), [])


class SoundsTest(unittest.TestCase):
    """사이트가 낸 소리(10년 듣기)를 놓는 자리: cues.json 의 sounds."""

    def test_누른_시각에서_잘라_낸_앞부분을_빼고_파일이_있는_것만_놓는다(self):
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / "hr-now.wav").write_bytes(b"RIFF")
            spec = {"trim": 2.0, "sounds": [{"file": "hr-now.wav", "at": 30.58, "sec": 5.75}, {"file": "hr-best.wav", "at": 40.0, "sec": 5.75}]}
            self.assertEqual(mix.sounds_of(spec, Path(d)), [(Path(d) / "hr-now.wav", 28.58, 5.75)])

    def test_소리가_없는_기록이면_놓을_것이_없다(self):
        self.assertEqual(mix.sounds_of({"trim": 1.0, "cues": []}, Path(".")), [])

    def test_길이가_0인_소리는_뺀다(self):
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / "a.wav").write_bytes(b"RIFF")
            self.assertEqual(mix.sounds_of({"sounds": [{"file": "a.wav", "at": 3.0, "sec": 0}]}, Path(d)), [])


class SrtTest(unittest.TestCase):
    def test_문장_길이만큼_자막을_띄운다(self):
        out = mix.srt([("n01", 0.5), ("n02", 6.0)], LINES)
        self.assertIn("1\n00:00:00,500 --> 00:00:04,500\n첫 문장\n", out)
        self.assertIn("2\n00:00:06,000 --> 00:00:09,000\n둘째 문장\n", out)

    def test_다음_문장과_겹치면_그_앞에서_끊는다(self):
        out = mix.srt([("n01", 0.5), ("n02", 3.0)], LINES)
        self.assertIn("00:00:00,500 --> 00:00:02,950", out)

    def test_한_시간이_넘어도_시각을_바르게_적는다(self):
        self.assertEqual(mix.stamp(3723.456), "01:02:03,456")


if __name__ == "__main__":
    unittest.main()
