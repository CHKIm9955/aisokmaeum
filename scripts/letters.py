"""AI가 쓴 여행 답(GenRank.com 원문)에서 장소 이름을 찾고, 그 장소가 문을 연 해와 맞댄다.

- 이름: GenRank.com 이 그 답에서 뽑은 장소만 본다. 원문에서 그 이름(띄어쓰기만 무시)이나 facts/born.json 의 다른 이름을
  글자 그대로 찾은 곳에 표시한다. 찾지 못한 이름은 표시하지도, 세지도 않는다.
- 해: facts/born.json. 시설은 지금 모습으로 문을 연 해, 옛 건물과 마을은 생긴 해, 자연은 늘 있었던 것으로 둔다.
- 상태는 넷: here 있었음 / gone 아직 없었음 / moved 다른 자리·다른 쓰임 / dot 문을 연 해 기록을 못 찾음(세지 않음)
"""
import html
import json
import re
from functools import lru_cache
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GR = "https://www.genrank.com/ko-kr"

# 국내 명소를 묻는 질문 여덟. 섬·산·해변처럼 자연을 묻는 질문은 해를 돌려도 달라지지 않아 뺐다.
QUESTIONS = [
    "travel-attractions-best-general-2", "cultural-best-general-9", "cultural-best-general-8",
    "travel-attractions-best-general-3", "travel-attractions-best-general-4", "educational-attractions-families-ko",
    "attractions-families-ko", "travel-attractions-best-general",
]
AI_NAME = {
    "openai/gpt-6-luna": "GPT-6 Luna", "anthropic/claude-haiku-5.5": "Claude Haiku 5.5",
    "google/gemini-3.5-flash-lite": "Gemini 3.5 Flash-Lite", "serpapi/google-ai-overview": "Google AI 개요",
    "serpapi/naver-ai-overview": "네이버 AI 브리핑", "serpapi/naver-ai-mode": "네이버 AI 탭",
}
# 도시·동네·축제 이름: 문을 연 해가 없어 세지 않고 표시도 하지 않는다
AREAS = set("""제주 경주 전주 부산 강원도 강릉 속초 인제 평창 전남 안동 단양 인천 대구 대전 서울 여수 춘천 제천 거제도 지리산
성수동 연남동 서촌 송파 해방촌 경리단길 삼청동 안국동 삼각지 한남 청담동 황리단길 송리단길 서순라길 소월길 대관령 무창포 을숙도""".split())
AREA_RE = re.compile(r"축제|빛초롱|마켓$|야시장$|온천권$|^(충북|충청도|전남|경북|강원|서울|수원) |스키장$|^방탈출")


@lru_cache(maxsize=1)
def born():
    rows = json.loads((ROOT / "facts/born.json").read_text("utf-8"))
    check = ROOT / "facts/born_check.json"
    seen = json.loads(check.read_text("utf-8")) if check.exists() else {}
    for d in rows:
        d["ok"] = bool((seen.get(d["name"]) or {}).get("ok"))
        d["said"] = (seen.get(d["name"]) or {}).get("year", "")
    return rows


@lru_cache(maxsize=1)
def by_name():
    return {key(n): d for d in born() for n in [d["name"], *d.get("alias", [])]}


def key(name):
    return re.sub(r"\s+", "", name).lower()


def is_area(name):
    return name in AREAS or bool(AREA_RE.search(name))


def state(d, year):
    """그해의 상태. d 는 born.json 한 줄, 없으면 None."""
    if d is None:
        return "dot"
    if d["kind"] == "nature" or year >= d["year"]:
        return "here"
    return "moved" if d.get("prior") and year >= d["prior"] else "gone"


def _pat(name):
    body = r"\s*".join(re.escape(c) for c in re.sub(r"\s+", "", name))
    tail = r"(?!록)" if name == "우도" else ""
    return rf"(?<![가-힣A-Za-z]){body}{tail}"


def spots(resp):
    """답 하나 → (표시할 자리 [(시작, 끝, 장소 또는 None, 이름)], 센 장소 {id: 장소}, 기록 못 찾은 이름 [..])."""
    text = resp.get("response_text") or ""
    names = {}
    for e in resp.get("entities") or []:
        d = by_name().get(key(e["name"]))
        if d is None and is_area(e["name"]):
            continue
        if d:
            for n in [d["name"], *d.get("alias", [])]:
                names[n] = d
        names.setdefault(e["name"], d)
    if not names:
        return [], {}, []
    order = sorted(names, key=lambda n: -len(key(n)))
    rx = re.compile("|".join(f"(?P<n{i}>{_pat(n)})" for i, n in enumerate(order)))
    link = [m.span() for m in re.finditer(r"\]\([^)]*\)|https?://\S+", text)]
    marks, counted, dots = [], {}, []
    for m in rx.finditer(text):
        if any(a <= m.start() < b for a, b in link):
            continue
        n = order[int(m.lastgroup[1:])]
        d = names[n]
        marks.append((m.start(), m.end(), d, n))
        if d:
            counted[d["id"]] = d
        elif n not in dots:
            dots.append(n)
    return marks, counted, dots


def tally(places, year):
    """장소들 → 그해 (남은 수, 아직 없던 수, 다른 자리 수, 모두)."""
    s = [state(d, year) for d in places]
    return s.count("here"), s.count("gone"), s.count("moved"), len(s)


def first_sentence(text):
    """답의 첫 문장 (마침표까지)."""
    line = next((x for x in text.split("\n") if x.strip()), "")
    m = re.match(r".*?[다요죠]\.(?=\s|$)", line)
    return m.group(0) if m else line


def mark_html(text, marks, up=""):
    """글을 이스케이프하며 장소 이름 자리에 표시를 단다. 링크를 꺼도 장소 쪽으로 갈 수 있게 <a> 로 쓴다."""
    out, at = [], 0
    for a, b, d, n in marks:
        out.append(html.escape(text[at:a], quote=False))
        t = html.escape(re.sub(r"\s+", " ", text[a:b]), quote=False)
        if d is None:
            out.append(f'<span class="pl dot" title="문을 연 해의 기록을 못 찾은 이름">{t}</span>')
        else:
            y = f' data-y="{d["year"]}"' if d.get("year") and d["kind"] != "nature" else ""
            p = f' data-p="{d["prior"]}"' if d.get("prior") else ""
            out.append(f'<a class="pl" href="{up}p/{d["id"]}.html" data-id="{d["id"]}"{y}{p}>{t}</a>')
        at = b
    out.append(html.escape(text[at:], quote=False))
    return "".join(out)


def render(resp, up=""):
    """답 원문(마크다운)을 읽을 수 있는 HTML로. 제목, 목록, 표, 굵은 글자만 다루고 링크는 글자만 남긴다."""
    marks, _, _ = spots(resp)
    body = mark_html(resp["response_text"], marks, up)
    body = re.sub(r"\s*\(\[[^\]]*\]\([^)]*\)\)", "", body)
    body = re.sub(r"!?\[((?:[^\[\]]|\[\d+\])*)\]\([^)]*\)", r"\1", body)
    body = re.sub(r"(?:\[\d+\]\s*)+", "", body)
    body = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", body).replace("**", "")
    body = re.sub("[\U0001F300-\U0001FAFF\u2600-\u27BF\uFE0F]", "", body)
    out, lst, table = [], False, False
    for raw in body.split("\n"):
        s = raw.strip()
        if s and lst and not re.match(r"[-*•]\s", s):
            out.append("</ul>")
            lst = False
        is_row = s.count("|") >= 2 and not s.startswith("#")
        if table and not is_row and s:
            out.append("</table></div>")
            table = False
        if not s or re.fullmatch(r"[-*_]{3,}", s):
            continue
        if is_row:
            if re.fullmatch(r"[\s|:\-]+", s):
                continue
            cells = [c.strip() for c in s.strip("|").split("|")]
            tag = "td" if table else "th"
            if not table:
                out.append('<div class="tw" tabindex="0" role="group" aria-label="답에 있던 표"><table>')
                table = True
            out.append("<tr>" + "".join(f"<{tag}>{c}</{tag}>" for c in cells) + "</tr>")
        elif s.startswith("#"):
            out.append(f"<h4>{s.lstrip('# ')}</h4>")
        elif re.match(r"[-*•]\s", s):
            if not lst:
                out.append("<ul>")
                lst = True
            out.append(f"<li>{s[1:].strip()}</li>")
        else:
            out.append(f"<p>{s}</p>")
    out += ["</ul>"] * lst + ["</table></div>"] * table
    return "\n".join(out)


def load():
    raw = json.loads((ROOT / "data/genrank/results.json").read_text("utf-8"))
    raw = raw if isinstance(raw, list) else raw.get("results", raw)
    got = {r["question"]["slug"]: r for r in raw}
    out = []
    for slug in QUESTIONS:
        r = got.get(slug)
        if not r:
            continue
        answers = []
        for x in sorted(r["responses"], key=lambda x: list(AI_NAME).index(x["model_id"]) if x["model_id"] in AI_NAME else 9):
            marks, counted, dots = spots(x)
            answers.append(dict(ai=AI_NAME.get(x["model_id"], x["model_id"]), model=x["model_id"], resp=x, marks=marks,
                                places=list(counted.values()), dots=dots, at=(x.get("measured_at") or "")[:10]))
        allp = {d["id"]: d for a in answers for d in a["places"]}
        out.append(dict(slug=slug, text=r["question"]["text"], week=r["week_start"], answers=answers, places=list(allp.values()),
                        entities=[e for x in r["responses"] for e in x["entities"]]))
    return out


def headline(qs, year=1965):
    """첫 화면에 올릴 답 하나: 첫 문장에 이름이 셋 넘게 있고, 모르는 이름이 적고, 그해 남는 곳이 가장 적은 답."""
    best = None
    for q in qs:
        for a in q["answers"]:
            fs = first_sentence(a["resp"]["response_text"])
            n_first = len({m[2]["id"] for m in a["marks"] if m[2] and m[1] <= a["resp"]["response_text"].find(fs) + len(fs)})
            if n_first < 3 or len(a["places"]) < 6:
                continue
            here, gone, moved, n = tally(a["places"], year)
            score = (here / n + len(a["dots"]) / (n + len(a["dots"])), -n)
            if best is None or score < best[0]:
                best = (score, q, a, fs)
    return best[1:] if best else None


if __name__ == "__main__":
    qs = load()
    unknown = {}
    for q in qs:
        print("##", q["text"], "모두", tally(q["places"], 1965))
        for a in q["answers"]:
            print("  ", a["ai"], "1965 (남음, 없음, 다른 자리, 모두)", tally(a["places"], 1965), "| 못 찾음", a["dots"],
                  "| 남음", [d["name"] for d in a["places"] if state(d, 1965) == "here"])
            for e in a["resp"]["entities"]:
                d = by_name().get(key(e["name"]))
                if d and d["id"] not in {p["id"] for p in a["places"]}:
                    print("      글자로 못 찾음:", e["name"])
    h = headline(qs)
    print("첫 화면:", h[0]["text"], h[1]["ai"], h[2])
