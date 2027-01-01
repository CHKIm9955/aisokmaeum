"""facts/born.json 에 적은 해가 근거 쪽에 정말 적혀 있는지 하나씩 열어 본다.

- 한국어 위키백과는 본문 글을 API로 받고, 그 밖의 쪽은 HTML에서 글만 남긴다.
- 그 해(예: 2019년, 2019.5.1, '2019)가 든 문장을 찾아 적는다. 없으면 '없음', 못 열면 '못 엶'.
- 결과는 facts/born_check.json. 사람이 읽고 표를 고치는 데 쓰고, 화면의 '근거 확인' 수도 여기서 센다.
"""
import html
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VERB = re.compile("개관|개장|개원|개통|완공|준공|건립|설립|지어|지었|세워|세웠|중건|복원|열었|열고|열린|열렸|문 연|문을|조성|창건|개방|이전|오픈|개점|시작|open|built|found|생겨|운행|운항|공개|축조")


def get(url, tries=2):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; year-check/1.0)"})
    for i in range(tries):
        try:
            raw = urllib.request.urlopen(req, timeout=12).read()
            break
        except Exception:
            if i == tries - 1:
                raise
            time.sleep(4)
    for enc in ("utf-8", "euc-kr"):
        try:
            return raw.decode(enc)
        except UnicodeDecodeError:
            pass
    return raw.decode("utf-8", "replace")


def text_of(src):
    if src.startswith("https://ko.wikipedia.org/wiki/"):
        title = urllib.parse.unquote(src.rsplit("/", 1)[1])
        q = urllib.parse.urlencode(dict(action="query", format="json", prop="extracts", explaintext=1, redirects=1, titles=title))
        d = json.loads(get("https://ko.wikipedia.org/w/api.php?" + q))
        time.sleep(1.5)
        return next(iter(d["query"]["pages"].values())).get("extract") or ""
    t = get(src)
    t = re.sub(r"(?is)<(script|style)\b.*?</\1>", " ", t)
    return html.unescape(re.sub(r"<[^>]+>", " ", t))


def find(text, year):
    pat = re.compile(rf"(?<!\d){year}(?!\d)|['‘’]{str(year)[2:]}년")
    hits = [s.strip() for s in re.split(r"(?<=[다요음]\.)\s+|\n+|(?<=\.)\s{2,}", text) if pat.search(s)]
    hits.sort(key=lambda s: not VERB.search(s))
    if not hits:
        return ""
    s = re.sub(r"\s+", " ", hits[0])
    i = pat.search(s).start() if pat.search(s) else 0
    return s[max(0, i - 50):i + 90]


def one(d):
    name, r = look(d)
    print("OK " if r["ok"] else "?? " if r["ok"] is None else "NO ", name, d.get("year"), d.get("prior", ""), "|",
          r.get("why") or r.get("year"), "|", r.get("prior", ""), flush=True)
    return name, r


def look(d):
    try:
        t = text_of(d["src"])
    except Exception as e:  # noqa: BLE001
        return d["name"], {"ok": None, "why": str(e)[:80]}
    r = {"ok": True}
    for k in ("year", "prior"):
        if d.get(k):
            r[k] = find(t, d[k])
            r["ok"] = r["ok"] and bool(r[k]) if k == "year" else r["ok"]
    return d["name"], r


def main():
    rows = [d for d in json.loads((ROOT / "facts/born.json").read_text("utf-8")) if d.get("src")]
    wiki = [d for d in rows if "ko.wikipedia" in d["src"]]
    rest = [d for d in rows if "ko.wikipedia" not in d["src"]]
    with ThreadPoolExecutor(6) as ex:
        f = ex.map(one, rest)
        out = dict(one(d) for d in wiki)
        out.update(f)
    (ROOT / "facts/born_check.json").write_text(json.dumps(out, ensure_ascii=False, indent=0) + "\n", "utf-8")
    print("확인", sum(bool(r["ok"]) for r in out.values()), "/", len(out))


if __name__ == "__main__":
    sys.exit(main())
