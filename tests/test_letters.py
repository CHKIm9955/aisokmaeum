import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import letters as L  # noqa: E402

OPEN = {"id": 1, "kind": "open", "year": 2005}
MOVED = {"id": 2, "kind": "moved", "year": 2005, "prior": 1945}
NATURE = {"id": 3, "kind": "nature"}


class State(unittest.TestCase):
    def test_open_year_itself_counts_as_there(self):
        self.assertEqual([L.state(OPEN, y) for y in (2004, 2005, 2006)], ["gone", "here", "here"])

    def test_moved_has_three_states(self):
        self.assertEqual([L.state(MOVED, y) for y in (1944, 1945, 2004, 2005)], ["gone", "moved", "moved", "here"])

    def test_nature_never_erased(self):
        self.assertEqual(L.state(NATURE, 1930), "here")

    def test_tally_adds_up(self):
        self.assertEqual(L.tally([OPEN, MOVED, NATURE], 1965), (1, 1, 1, 3))


class Spots(unittest.TestCase):
    def find(self, text, *names):
        return [(text[s:e], d and d["name"]) for s, e, d, _ in L.spots({"response_text": text, "entities": [{"name": n} for n in names]})[0]]

    def test_only_names_genrank_listed(self):
        self.assertEqual(self.find("서울숲과 경복궁", "경복궁"), [("경복궁", "경복궁")])

    def test_short_name_inside_longer_word_is_not_a_match(self):
        self.assertEqual(self.find("코엑스 아쿠아리움에 가세요", "리움미술관"), [])


class Table(unittest.TestCase):
    def test_every_year_has_a_source(self):
        for d in L.born():
            if d["kind"] != "nature":
                self.assertTrue(d["src"].startswith("http"), d["name"])
                self.assertLessEqual(d["year"], 2026, d["name"])
            if d.get("prior"):
                self.assertLess(d["prior"], d["year"], d["name"])

    def test_ids_unique(self):
        ids = [d["id"] for d in L.born()]
        self.assertEqual(len(ids), len(set(ids)))


if __name__ == "__main__":
    unittest.main()
