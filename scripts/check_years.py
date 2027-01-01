"""facts/born.json 에 적은 해가 근거 쪽에 정말 적혀 있는지 하나씩 열어 본다.

- 한국어 위키백과는 본문 글을 API로 받고, 그 밖의 쪽은 HTML에서 글만 남긴다.
- 그 해(예: 2019년, 2019.5.1, '2019)가 든 문장을 찾아 적는다. 없으면 '없음', 못 열면 '못 엶'.
- 그 해 둘레에 '개관', '문을', '이전' 같은 말이 함께 있어야 확인으로 친다(기사 날짜만 맞은 것은 확인이 아니다).
- 이미 확인한 곳은 다시 열지 않는다. 결과는 facts/born_check.json. 사람이 읽고 표를 고치는 데 쓰고, 화면의 '근거 확인' 수도 여기서 센다.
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
            time.sleep(4 if 'wikipedia' not in url else 40)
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
        time.sleep(6)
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


def opening(t, d):
    names = [re.sub(r"\s+", "", n) for n in [d["name"], *d.get("alias", [])]]
    for x in re.split(r"(?<=[다요음]\.)\s+|\n+", t):
        x = re.sub(r"\s+", " ", x).strip()
        if len(x) < 400 and any(n in x.replace(" ", "") for n in names) and re.search("문을 연|문 연|문 열|개관|개장|개원|오픈|개통|개점|선보", x):
            return x[:160]
    return ""


def near(t):
    """고칠 때 볼 문장: 해와 개관 같은 말이 함께 있는 곳."""
    return [re.sub(r"\s+", " ", m.group(0)) for m in re.finditer(r".{0,40}(?:1[0-9]|20)\d\d년?.{0,60}", t) if VERB.search(m.group(0))][:5]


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
            if k == "year":
                r["ok"] = bool(r[k] and VERB.search(r[k]))
                if not r["ok"] and "wikipedia" not in d["src"]:
                    # 기사: 그 해에 나온 글이고, 이름과 '문을 연다' 같은 말이 한 문장에 있으면 확인 ("오는 26일 문을 연다")
                    said = opening(t, d)
                    if said and re.search(rf"(?<!\d){d['year']}\s*(?:[.\-/년]\s*\d{{1,2}})", t + d["src"]):
                        r["year"], r["ok"] = f"{d['year']}년 기사: {said}", True
                if not r["ok"]:
                    r["why"] = "후보: " + " / ".join(near(t))
    return d["name"], r


def main():
    rows = [d for d in json.loads((ROOT / "facts/born.json").read_text("utf-8")) if d.get("src")]
    f = ROOT / "facts/born_check.json"
    done = json.loads(f.read_text("utf-8")) if f.exists() else {}
    keep = {d["name"]: done[d["name"]] for d in rows if (done.get(d["name"]) or {}).get("ok") and VERB.search(done[d["name"]].get("year") or "")
            and re.search(rf"(?<!\d){d['year']}(?!\d)", done[d["name"]]["year"])}
    rows = [d for d in rows if d["name"] not in keep]
    wiki = [d for d in rows if "ko.wikipedia" in d["src"]]
    rest = [d for d in rows if "ko.wikipedia" not in d["src"]]
    with ThreadPoolExecutor(6) as ex:
        got = ex.map(one, rest)
        out = dict(one(d) for d in wiki)
        out.update(got)
    out = {**keep, **out}
    (ROOT / "facts/born_check.json").write_text(json.dumps(out, ensure_ascii=False, indent=0) + "\n", "utf-8")
    print("확인", sum(bool(r["ok"]) for r in out.values()), "/", len(out))


if __name__ == "__main__":
    sys.exit(main())
