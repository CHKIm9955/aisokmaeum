"""data/ 의 GenRank.com 데이터로 정적 사이트(site/)를 만든다.

- 서버가 필요 없도록 빌드할 때 모든 계산을 끝내고 HTML·JSON으로 굽는다.
- API 키는 빌드 단계(fetch.py)에서만 쓰이고 결과물에는 들어가지 않는다.
"""
import html
import json
import os
import shutil
import statistics
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
SITE = ROOT / "site"
SITE_URL = os.environ.get("SITE_URL", "https://chkim9955.github.io/aisokmaeum").rstrip("/")
NAME = "AI 속마음"
TAGLINE = "AI 6종은 정말 같은 브랜드를 추천할까?"
SOURCE = '<a href="https://www.genrank.com" rel="noopener" target="_blank">GenRank.com</a>'

e = html.escape


# ---------------------------------------------------------------- 분석
def analyse(raw):
    rk, mx = raw["rankings"], raw["matrix"]
    cat = mx.get("category") or rk.get("category")
    models = [s for s in mx.get("surfaces", []) if s.get("role", "scored") == "scored"]
    mids = [m["model_id"] for m in models]
    prev = {r["id"]: r.get("previous_rank") for r in rk.get("rankings", [])}
    brands = []
    for row in mx.get("rows", []):
        by = {c["model_id"]: c for c in row.get("cells", [])}
        rates = []
        for mid in mids:
            c = by.get(mid)
            rates.append(None if not c or not c.get("trials") else c["mentions"] / c["trials"])
        valid = [r for r in rates if r is not None]
        if not valid:
            continue
        spread = statistics.pstdev(valid) if len(valid) > 1 else 0.0
        fans = sum(1 for r in valid if r >= 0.5)
        brands.append({"id": row["id"], "name": row["name"], "rank": row.get("rank"),
                       "prev": prev.get(row["id"]), "rates": rates,
                       "mean": sum(valid) / len(valid), "spread": spread, "fans": fans})
    brands.sort(key=lambda b: (b["rank"] or 999))
    if not brands or len(mids) < 2:
        return None

    # 모델별 1픽: 그 모델이 가장 자주 언급한 브랜드
    favs = []
    for i, m in enumerate(models):
        cand = [(b["rates"][i], b) for b in brands if b["rates"][i] is not None]
        if cand:
            r, b = max(cand, key=lambda x: x[0])
            favs.append({"model": m["name"], "brand": b["name"], "rate": r})
    top_name = brands[0]["name"]
    agree_top = sum(1 for f in favs if f["brand"] == top_name)

    # 한 AI만 유난히 미는 브랜드
    solos = []
    for b in brands:
        for i, r in enumerate(b["rates"]):
            others = [x for j, x in enumerate(b["rates"]) if j != i and x is not None]
            if r is not None and others and r >= 0.5 and statistics.median(others) <= r - 0.35:
                solos.append({"brand": b["name"], "model": models[i]["name"], "rate": r,
                              "others": statistics.median(others)})
    solos.sort(key=lambda s: s["rate"] - s["others"], reverse=True)

    top = brands[:6]
    disagreement = sum(b["spread"] for b in top) / len(top)
    return {"key": cat["key"], "name": cat.get("name_ko") or cat.get("name_en") or cat["key"],
            "week": rk.get("week_start"), "window": mx.get("window", {}),
            "models": [m["name"] for m in models], "brands": brands, "favs": favs,
            "agree_top": agree_top, "solos": solos[:3], "disagreement": disagreement}


def load():
    cats = []
    for f in sorted((DATA / "cat").glob("*.json")):
        a = analyse(json.loads(f.read_text("utf-8")))
        if a:
            cats.append(a)
    return cats


# ---------------------------------------------------------------- 템플릿
def page(title, desc, body, path, extra_head=""):
    canon = f"{SITE_URL}/{path}" if path else f"{SITE_URL}/"
    depth = "../" * path.count("/")
    return f"""<!doctype html>
<html lang="ko"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{e(canon)}">
<meta property="og:type" content="website"><meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}"><meta property="og:url" content="{e(canon)}">
<meta property="og:image" content="{SITE_URL}/static/og.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="{depth}static/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="{depth}static/style.css">
{extra_head}
</head><body>
<header class="top"><a class="logo" href="{depth}index.html">🔮 {NAME}</a>
<nav><a href="{depth}index.html#quiz">퀴즈</a><a href="{depth}index.html#split">엇갈린 추천</a><a href="{depth}about.html">만든 방법</a></nav></header>
<main>{MOCK_BANNER}{body}</main>
<footer><p>출처: {SOURCE} · AI 서비스들에 실제 추천 질문을 정기적으로 던진 결과를 재구성했습니다.</p>
<p>데이터 기준 주: {e(BUILD_WEEK)} · 매일 자동 갱신 · <a href="{depth}about.html">방법론과 AI 사용 내역</a></p></footer>
<script src="{depth}static/app.js" defer></script>
</body></html>"""


def pct(r):
    return "–" if r is None else f"{round(r * 100)}%"


def heat(r):
    if r is None:
        return 'class="na"'
    cls = 'hi' if r >= 0.6 else 'lo'
    return f'class="{cls}" style="--v:{r:.3f}"'


def move(b):
    if not b["prev"] or not b["rank"]:
        return '<span class="mv new">NEW</span>'
    d = b["prev"] - b["rank"]
    if d > 0:
        return f'<span class="mv up">▲{d}</span>'
    if d < 0:
        return f'<span class="mv down">▼{-d}</span>'
    return '<span class="mv same">–</span>'


def verdict(c):
    n = len(c["models"])
    if c["agree_top"] == n:
        return f"AI {n}종 <b>만장일치</b>"
    if c["agree_top"] >= n / 2:
        return f"AI {n}종 중 <b>{c['agree_top']}종</b>이 같은 1픽"
    return f"AI들 의견이 <b>크게 엇갈림</b> ({c['agree_top']}/{n}만 1위에 동의)"


def category_page(c):
    head_cells = "".join(f"<th>{e(m)}</th>" for m in c["models"])
    rows = []
    for b in c["brands"]:
        cells = "".join(f"<td {heat(r)}>{pct(r)}</td>" for r in b["rates"])
        rows.append(f'<tr><th class="b"><span class="rk">{b["rank"]}</span>{e(b["name"])} {move(b)}</th>'
                    f'{cells}<td class="agree">{b["fans"]}/{len(c["models"])}</td></tr>')
    favs = "".join(f'<li><b>{e(f["model"])}</b> → {e(f["brand"])} <small>({pct(f["rate"])})</small></li>'
                   for f in c["favs"])
    solos = "".join(f'<li><b>{e(s["brand"])}</b>: {e(s["model"])}는 {pct(s["rate"])} 추천, '
                    f'나머지 AI는 보통 {pct(s["others"])}</li>' for s in c["solos"]) \
        or "<li>한 AI만 유난히 미는 브랜드는 없었습니다.</li>"
    quiz = json.dumps(quiz_item(c), ensure_ascii=False).replace("</", "<\\/")
    top = c["brands"][0]["name"]
    desc = (f"{c['name']} 추천을 AI {len(c['models'])}종에게 물었더니 1위는 {top}. "
            f"AI별 추천 비율, AI마다 다른 1픽, 한 AI만 미는 브랜드까지 한눈에.")
    ld = json.dumps({"@context": "https://schema.org", "@type": "Dataset",
                     "name": f"{c['name']} AI 추천 비교", "description": desc,
                     "creator": {"@type": "Organization", "name": "GenRank.com", "url": "https://www.genrank.com"},
                     "temporalCoverage": f"{c['window'].get('from_week', '')}/{c['window'].get('to_week', '')}"},
                    ensure_ascii=False).replace("</", "<\\/")
    body = f"""
<section class="hero small"><p class="eyebrow">카테고리</p><h1>{e(c['name'])}: AI들은 어디를 추천할까?</h1>
<p class="verdict">{verdict(c)}</p></section>
<section class="card quiz" data-quiz='{e(quiz)}'><h2>먼저 맞혀 보세요</h2><div class="quiz-body"></div></section>
<section class="card"><h2>AI별 추천 비율</h2>
<p class="hint">각 칸은 그 AI에게 이 분야 추천 질문을 했을 때 해당 브랜드를 언급한 비율입니다. 진할수록 자주 추천.</p>
<div class="tbl"><table class="heat"><thead><tr><th>브랜드 (순위·변동)</th>{head_cells}<th>절반 이상 추천한 AI</th></tr></thead>
<tbody>{''.join(rows)}</tbody></table></div></section>
<div class="grid2">
<section class="card"><h2>AI마다 다른 1픽</h2><ul class="list">{favs}</ul></section>
<section class="card"><h2>한 AI만 유난히 미는 브랜드</h2><ul class="list">{solos}</ul></section>
</div>
<section class="card share"><button class="btn" data-share="{e(c['name'])} 추천, AI들은 {e(top)}를 골랐다">결과 공유하기</button>
<a class="btn ghost" href="https://www.genrank.com" target="_blank" rel="noopener">GenRank.com에서 원본 보기</a></section>
"""
    return page(f"{c['name']} 추천, AI 6종의 속마음 | {NAME}", desc, body, f"c/{c['key']}.html",
                f'<script type="application/ld+json">{ld}</script>')


def quiz_item(c):
    top = c["brands"][:8]
    if len(top) < 4:
        return None
    return {"key": c["key"], "cat": c["name"], "models": c["models"],
            "brands": [{"name": b["name"], "mean": round(b["mean"], 3),
                        "rates": [None if r is None else round(r, 3) for r in b["rates"]]}
                       for b in top],
            "solo": c["solos"][0] if c["solos"] else None}


def index_page(cats):
    def n_picks(c):
        return len(set(f["brand"] for f in c["favs"]))
    # 엇갈림: AI별 1픽이 여러 갈래인 분야를 우선, 같으면 추천 비율 편차가 큰 순
    split = sorted((c for c in cats if n_picks(c) >= 2),
                   key=lambda c: (n_picks(c), c["disagreement"]), reverse=True)[:8]
    unanimous = sorted((c for c in cats if n_picks(c) == 1 and c["agree_top"] == len(c["models"])),
                       key=lambda c: c["brands"][0]["mean"], reverse=True)[:8]

    def li(c, note):
        return (f'<li><a href="c/{e(c["key"])}.html"><b>{e(c["name"])}</b>'
                f'<span>{note}</span></a></li>')
    split_html = "".join(li(c, f'AI별 1픽이 {n_picks(c)}갈래') for c in split)
    una_html = "".join(li(c, f'모두 {e(c["brands"][0]["name"])}') for c in unanimous) \
        or "<li>이번 주에는 만장일치 카테고리가 없습니다.</li>"
    all_html = "".join(f'<a class="chip" href="c/{e(c["key"])}.html">{e(c["name"])}</a>'
                       for c in sorted(cats, key=lambda c: c["name"]))
    pool = json.dumps([q for q in (quiz_item(c) for c in cats) if q], ensure_ascii=False).replace("</", "<\\/")
    n_models = len(cats[0]["models"]) if cats else 6
    desc = (f"ChatGPT·Gemini 등 AI {n_models}종에게 실제로 추천을 물은 데이터로 만든 퀴즈와 비교표. "
            f"{len(cats)}개 분야에서 AI들이 어디를 추천하고 어디서 엇갈리는지 확인하세요.")
    body = f"""
<section class="hero"><p class="eyebrow">AI 추천 데이터 놀이터</p><h1>{TAGLINE}</h1>
<p>사람들이 AI에게 “어디가 좋아?”라고 묻는 시대. {len(cats)}개 분야에서 AI {n_models}종의 대답을 비교했습니다.</p>
<a class="btn" href="#quiz">5문제 퀴즈 시작</a></section>
<section id="quiz" class="card quiz big" data-pool='{e(pool)}'><h2>AI 속마음 퀴즈</h2><div class="quiz-body"></div></section>
<div class="grid2">
<section id="split" class="card"><h2>🤯 AI들이 가장 엇갈린 분야</h2><ul class="rank-list">{split_html}</ul></section>
<section class="card"><h2>🤝 AI들이 만장일치인 분야</h2><ul class="rank-list">{una_html}</ul></section>
</div>
<section class="card"><h2>전체 분야</h2><div class="chips">{all_html}</div></section>
"""
    ld = json.dumps({"@context": "https://schema.org", "@type": "WebSite", "name": NAME,
                     "url": SITE_URL + "/", "description": desc}, ensure_ascii=False)
    return page(f"{NAME}: {TAGLINE}", desc, body, "",
                f'<script type="application/ld+json">{ld}</script>')


def about_page():
    body = f"""
<section class="hero small"><h1>만든 방법</h1></section>
<section class="card prose">
<h2>데이터</h2>
<p>모든 숫자는 {SOURCE} API에서 가져옵니다. GenRank.com은 사람들이 실제로 묻는 추천 질문을 여러 AI 서비스에 정기적으로 던지고, 답변에 나온 브랜드를 집계합니다.</p>
<ul><li><b>AI별 추천 비율</b> = 해당 AI가 그 분야 질문에 답할 때 브랜드를 언급한 횟수 ÷ 질문 시도 횟수 (최근 4주 창)</li>
<li><b>AI 1픽</b> = 그 AI가 가장 자주 언급한 브랜드</li>
<li><b>엇갈림 지수</b> = 상위 6개 브랜드의 AI 간 추천 비율 표준편차 평균. 높을수록 AI마다 말이 다릅니다.</li>
<li><b>한 AI만 미는 브랜드</b> = 한 AI는 50% 이상 추천하는데 나머지 AI의 중앙값은 그보다 35%p 이상 낮은 경우</li></ul>
<p>순위와 변동(▲▼)은 GenRank.com 주간 순위를 그대로 씁니다. 데이터는 매일 자동으로 갱신됩니다.</p>
<h2>AI 사용 내역</h2>
<p>이 사이트의 코드와 문구 초안은 Anthropic의 Claude(AI 코딩 도구)로 작성했고, 기획 방향과 검수·배포는 제작자가 했습니다. 브랜드 순위 데이터 자체는 GenRank.com이 수집한 것입니다.</p>
<h2>한계</h2>
<p>AI의 답변은 질문 문구, 시점, 검색 결과에 따라 달라집니다. 이 사이트는 “AI가 무엇을 추천하는가”를 보여 줄 뿐, 브랜드의 실제 품질을 평가하지 않습니다.</p>
</section>"""
    return page(f"만든 방법 | {NAME}", "AI 속마음의 데이터 출처, 계산 방법, AI 사용 내역", body, "about.html")


def build():
    global BUILD_WEEK
    cats = load()
    if not cats:
        raise SystemExit("data/cat 에 데이터가 없습니다. fetch.py 또는 mock.py를 먼저 실행하세요.")
    BUILD_WEEK = max((c["week"] or "") for c in cats) or str(date.today())
    if SITE.exists():
        shutil.rmtree(SITE)
    (SITE / "c").mkdir(parents=True)
    shutil.copytree(ROOT / "static", SITE / "static")
    (SITE / "index.html").write_text(index_page(cats), "utf-8")
    (SITE / "about.html").write_text(about_page(), "utf-8")
    for c in cats:
        (SITE / "c" / f"{c['key']}.html").write_text(category_page(c), "utf-8")
    urls = [f"{SITE_URL}/", f"{SITE_URL}/about.html"] + [f"{SITE_URL}/c/{c['key']}.html" for c in cats]
    (SITE / "sitemap.xml").write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
        + "".join(f"<url><loc>{e(u)}</loc><lastmod>{date.today()}</lastmod></url>" for u in urls)
        + "</urlset>\n", "utf-8")
    (SITE / "robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: {SITE_URL}/sitemap.xml\n", "utf-8")
    (SITE / ".nojekyll").write_text("", "utf-8")
    # 원본 응답 일부를 출처와 함께 공개 (재사용·검증용)
    (SITE / "data").mkdir(exist_ok=True)
    shutil.copy(DATA / "categories.json", SITE / "data" / "categories.json")
    print(f"built {len(cats)} categories → {SITE}")


BUILD_WEEK = ""
MOCK_BANNER = ('<p class="mock">⚠️ 개발용 예시 데이터로 만든 화면입니다. 실제 수치가 아닙니다.</p>'
               if (DATA / "MOCK").exists() else "")
if __name__ == "__main__":
    build()
