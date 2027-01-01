"""GenRank.com 의 AI 답 원문과 facts/born.json(문을 연 해)으로 site/ 를 만든다.

쪽: 첫 화면, 질문 8쪽(q/), 태어난 해마다 한 쪽(y/), 장소마다 한 쪽(p/), 부모님이 답하는 쪽(ask.html), 전체 표(all.html), 만든 방법(about.html).
쪽마다 주소, <title>, 설명, 공유 그림이 다르다.
"""
import html
import json
import os
import re
import shutil
import statistics
import urllib.parse
from datetime import date
from pathlib import Path

import letters as L
import og

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site"
URL = os.environ.get("SITE_URL", "https://chkim9955.github.io/aisokmaeum").rstrip("/")
REPO = "https://github.com/CHKIm9955/aisokmaeum"
NAME = "그해엔 없던 곳"
GR = L.GR
NOW = date.today().year
EX = 1965                 # 보기로 쓰는 해
YEARS = range(1930, 2006)  # 태어난 해 쪽을 만드는 범위
e = lambda s: html.escape(str(s), quote=True)  # noqa: E731

# 쪽마다 다른 제목·설명·주소 (빈칸은 쪽의 내용으로 채운다)
PAGES = {
    "home": ("index.html", "엄마가 태어난 해로 돌려 보는 AI 여행 답 | {site}"),
    "q": ("q/{id}.html", "“{name}” AI 답에서 그해 없던 곳 | {site}"),
    "y": ("y/{id}.html", "{id}년생이 태어났을 때 없던 여행지 {n}곳 | {site}"),
    "p": ("p/{id}.html", "{name} {what} | {site}"),
    "all": ("all.html", "AI가 권한 국내 명소가 문을 연 해 전체 표 | {site}"),
    "ai": ("ai.html", "{name} | {site}"),
    "ask": ("ask.html", "여기 가 보셨어요? 부모님이 답하는 쪽 | {site}"),
    "about": ("about.html", "센 방법과 해의 근거 | {site}"),
}
made = []
NEWS = " · 매주 새로"
STATUS = ROOT / "data/status.json"


def quota_note():
    """GenRank.com API 한도를 다 써서 지난 자료로 만든 날에만 알린다."""
    st = json.loads(STATUS.read_text("utf-8")) if STATUS.exists() else {}
    return '<p class="empty">GenRank.com 자료 요청 한도를 다 써서 지난번에 받은 답으로 보여 드립니다. 내일 아침 6시에 다시 받습니다.</p>' if st.get("reason") == "quota" else ""


def md(iso):
    return f"{int(iso[5:7])}/{int(iso[8:10])}"


def josa(word, a, b):
    """받침이 있으면 a, 없으면 b."""
    c = ord(word[-1])
    return word + (a if 0xAC00 <= c <= 0xD7A3 and (c - 0xAC00) % 28 else b)


def what(d, short=False):
    """장소 한 곳의 해를 말로."""
    if d["kind"] == "nature":
        return "늘 있던 자연"
    y = d["year"]
    if d["kind"] == "old":
        return f"{y}년 무렵부터" if y < 1900 or y in (1930,) else f"{y}년부터"
    return f"{y}년" if short else f"{y}년에 문을 연 곳"


def gr_place(d, slugs):
    s = slugs.get(d["id"])
    return f"{GR}/e/{urllib.parse.quote(s)}" if s else f"{GR}/c/places-travel-attractions"


def page(kind, desc, body, week, id="", ruler="", data="", card=None, **names):
    path, title = (t.format(site=NAME, id=id, **names) for t in PAGES[kind])
    up = "../" * path.count("/")
    cover = "og/" + path.replace(".html", ".png")
    og.cover(SITE / cover, *(card or (title.split(" | ")[0], desc, [])))
    canon = f"{URL}/{'' if path == 'index.html' else path}"
    ld = {"@context": "https://schema.org", "@type": "WebSite" if kind == "home" else "WebPage", "name": title.split(" | ")[0],
          "description": desc, "url": canon, "inLanguage": "ko", "isBasedOn": "https://www.genrank.com/"}
    doc = f"""<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{e(title)}</title><meta name="description" content="{e(desc)}">
<link rel="canonical" href="{canon}"><link rel="stylesheet" href="{up}style.css"><link rel="icon" href="{up}favicon.svg">
<meta property="og:title" content="{e(title.split(' | ')[0])}"><meta property="og:description" content="{e(desc)}"><meta property="og:image" content="{URL}/{cover}"><meta name="twitter:card" content="summary_large_image">
</head><body class="{kind}" data-week="{week}" data-now="{NOW}" data-up="{up}">
<p class="folio">출처: <a href="{GR}/c/places-travel-attractions">GenRank.com</a> {md(week)} 주 AI 답 원문{NEWS if kind == "home" else ""}</p>
{body}
<footer><nav aria-label="다른 쪽"><a href="{up}index.html">{NAME}</a><a href="{up}all.html">문을 연 해 전체 표</a><a href="{up}about.html">센 방법</a><a href="{REPO}">코드</a></nav>
<p>AI 답과 추천 수는 <a href="https://www.genrank.com/">GenRank.com</a>, 해의 근거는 장소마다 적은 링크. AI(Claude)와 함께 만들었습니다.</p></footer>
{ruler}{data}<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False).replace('</', '<\\/')}</script>
<script src="{up}year.js" defer></script></body></html>
"""
    f = SITE / path
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(doc, "utf-8")
    made.append(canon)


def ruler(places):
    """화면 아래에 붙는 자: 태어난 해를 고른다. 붉은 점은 이 쪽의 장소가 문을 연 해."""
    lo, span = 1930, NOW - 1930
    pct = lambda y: round((y - lo) * 100 / span, 2)  # noqa: E731
    ticks = "".join(f"M{y - lo} 0v{9 if y % 10 == 0 else 6 if y % 5 == 0 else 3.5}" for y in range(lo, NOW + 1))
    labels = "".join(f'<i style="left:{pct(y)}%">{y}</i>' for y in range(1930, NOW - 3, 10))
    dots = "".join(f'<u style="left:{pct(y)}%"></u>' for y in sorted({d["year"] for d in places if d.get("year", 0) >= lo and d["kind"] != "nature"}))
    return f"""<form class="ruler" id="ruler" aria-label="태어난 해 고르기" onsubmit="return false">
<div class="rtop"><label><span class="vh">누구</span><select id="who"><option>엄마<option>아빠<option>할머니<option>할아버지<option>나</select></label><span class="rw">태어난 해</span>
<button type="button" data-step="-1" aria-label="한 해 앞으로">−</button><input id="ynum" inputmode="numeric" maxlength="4" value="{NOW}" aria-label="태어난 해 숫자로 넣기"><button type="button" data-step="1" aria-label="한 해 뒤로">+</button></div>
<div class="rbar"><div class="rin" aria-hidden="true">{dots}<svg viewBox="0 0 {span} 10" preserveAspectRatio="none"><path d="{ticks}"/></svg>{labels}</div>
<input type="range" id="yr" min="{lo}" max="{NOW}" value="{NOW}" aria-label="태어난 해 자"></div></form>
"""


def li_place(d, slugs, nai, up=""):
    y = d.get("year", 0)
    return (f'<li data-id="{d["id"]}" data-y="{y}" data-k="{d["kind"]}"><div class="pn"><a href="{up}p/{d["id"]}.html">{e(d["name"])}</a>'
            f'<span>{e(what(d, True))}<em class="age"></em></span><a class="src" href="{gr_place(d, slugs)}">AI {nai}종이 권함</a> <a class="src" href="https://map.naver.com/p/search/{urllib.parse.quote(d["name"])}">길찾기</a></div>'
            f'<div class="act" role="group" aria-label="{e(d["name"])}"><button type="button" data-v="1" aria-pressed="false">가 봤다</button><button type="button" data-v="0" aria-pressed="false">아직</button></div>'
            f'<div class="next" hidden><button type="button" class="ics">일정에 넣기</button></div></li>')


def go_section(places, slugs, nai, up=""):
    rows = sorted((d for d in places if d["kind"] in ("open", "moved")), key=lambda d: -nai.get(d["id"], 0))
    regions = sorted({d["region"] for d in L.born()})
    return f"""<section id="go"><h2>아직 안 가 본 곳 고르기</h2>
<p><span class="whog">엄마가</span> 스무 살을 넘긴 뒤 지금 모습으로 문을 연 곳입니다. 가 본 곳을 지우면 다음 나들이 후보가 남습니다. 새 주의 답에 처음 나온 곳은 맨 위에서 알려 드립니다.</p>
<div class="pick"><label>지역 <select id="region"><option value="">이 답의 장소</option>{''.join(f'<option>{r}</option>' for r in regions)}</select></label><label>갈 날 <input type="date" id="day"></label></div>
<ul class="golist" id="golist">{''.join(li_place(d, slugs, nai.get(d["id"], 0), up) for d in rows)}</ul><p id="morep" hidden><button type="button" class="plain" id="more"></button></p><p class="empty" id="goempty" role="status" hidden></p>
<p class="left" id="left" role="status"></p>
<p class="send" id="sendp"><button type="button" class="main" id="ask"><span class="who">엄마</span>에게 물어보기</button><small>큰 글씨로 누르기만 하는 쪽이 링크로 갑니다. 링크에는 태어난 해와 장소 번호만 들어가고 서버에 남지 않습니다.</small></p></section>"""


def strips(qs):
    """AI마다 권한 곳이 문을 연 해를 점으로 늘어놓는다. 세로 줄은 한가운데(중앙값)."""
    by, src, most = {}, {}, {}   # src: AI마다 국내 명소를 가장 많이 권한 질문의 원문
    for q in qs:
        for a in q["answers"]:
            if len(a["places"]) > most.get(a["ai"], 0):
                most[a["ai"]], src[a["ai"]] = len(a["places"]), q["slug"]
            for d in a["places"]:
                if d["kind"] != "nature":
                    by.setdefault(a["ai"], {})[d["id"]] = d["year"]
    rows = sorted((statistics.median_low(v.values()), len(v), ai, list(v.values())) for ai, v in by.items() if len(v) >= 10)
    if len(rows) < 2:
        return "", "", ""
    lo, span = 1930, NOW - 1930
    out = []
    for m, n, ai, ys in rows:
        dots = "".join(f'<circle cx="{y - lo}" cy="{6 - 2.6 * (ys[:i].count(y) % 3)}" r="1.1"/>' for i, y in enumerate(ys) if y >= lo)
        old = sum(y < lo for y in ys)
        out.append(f'<li data-med="{m}"><a class="ai" href="{GR}/q/{src[ai]}">{e(ai)}</a><span class="ag"><i>엄마 {m - EX}살</i> 한가운데 {m}년 · {n}곳{f" (1930년 전 {old})" if old else ""}</span>'
                   f'<svg viewBox="-2 -2 {span + 4} 10" role="img" aria-label="{e(ai)}의 답에 나온 곳이 문을 연 해, 한가운데 {m}년"><rect class="bl" x="{EX - lo - .3}" y="-2" width=".6" height="10"/>{dots}<rect class="md" x="{m - lo - .5}" y="-2" width="1" height="10"/></svg></li>')
    big = [r for r in rows if r[1] >= 20] or rows   # 제목은 스무 곳 넘게 권한 AI끼리 견준다
    a, z = big[0], big[-1]
    asks = ", ".join(f'<a href="{GR}/q/{q["slug"]}">{e(q["text"])}</a>' for q in qs)
    head = f"이번 주 {josa(a[2], '과', '와')} {josa(z[2], '이', '가')} 권한 곳은 한가운데가 {z[0] - a[0]}년 차이 납니다"
    line = f"같은 질문 {len(qs)}개에 권한 곳의 한가운데가 {josa(a[2], '은', '는')} {a[0]}년({a[1]}곳), {josa(z[2], '은', '는')} {z[0]}년({z[1]}곳)입니다. 지금 모습으로 문을 연 해로 셌습니다."
    return head, line, f"""<section id="ais">
<p>질문 {len(qs)}개에 AI마다 권한 곳을 문을 연 해 순서로 놓았습니다. 한가운데가 {e(josa(a[2], "은", "는"))} {a[0]}년, {e(josa(z[2], "은", "는"))} {z[0]}년입니다. 산과 바다는 빼고 셌습니다. 답 원문: {asks}.</p>
<ul class="strips">{''.join(out)}</ul><p class="key"><i class="kd"></i>문을 연 해 <i class="km"></i>한가운데 <i class="kb"></i><span class="whog">엄마가</span> 태어난 해 <a class="src" href="{GR}/c/places-travel-attractions">GenRank.com {md(qs[0]['week'])} 주</a></p></section>"""


def count_cells(places):
    here, gone, moved, n = L.tally(places, EX)
    ys = ",".join(f'{0 if d["kind"] == "nature" else d["year"]}' + (f':{d["prior"]}' if d.get("prior") else "") for d in places)
    return (f'data-ys="{ys}"', f'<td class="n"><b>{here}</b>/{n}</td><td class="bar"><svg viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true"><rect class="b0" width="100" height="8"/>'
            f'<rect class="b2" x="{here * 100 / n:.1f}" width="{moved * 100 / n:.1f}" height="8"/><rect class="b1" width="{here * 100 / n:.1f}" height="8"/></svg></td>')


def letter(a, sentence, q, up=""):
    """첫 화면의 편지: AI가 쓴 첫 문장 그대로 + 답 전체."""
    t = a["resp"]["response_text"]
    i = t.find(sentence)
    marks = [(s - i, x - i, d, n) for s, x, d, n in a["marks"] if s >= i and x <= i + len(sentence)]
    return L.mark_html(sentence, marks, up), len({m[2]["id"] for m in marks if m[2]})


def main():
    shutil.rmtree(SITE, ignore_errors=True)
    SITE.mkdir()
    qs = L.load()
    week = qs[0]["week"]
    slugs, nai, said = {}, {}, {}
    for q in qs:
        for en in q["entities"]:
            d = L.by_name().get(L.key(en["name"]))
            if d:
                slugs.setdefault(d["id"], en["slug"])
                if L.key(en["name"]) == L.key(d["name"]):
                    slugs[d["id"]] = en["slug"]
        for a in q["answers"]:
            for d in a["places"]:
                said.setdefault(d["id"], []).append((q, a))
    nai = {i: len({a["model"] for _, a in v}) for i, v in said.items()}
    allp = [d for d in L.born() if d["id"] in said]
    tot = L.tally(allp, EX)

    # ---- 첫 화면
    hq, ha, sent = L.headline(qs, EX)
    first_html, nf = letter(ha, sent, hq)
    here, gone, moved, n = L.tally(ha["places"], EX)
    fh = L.tally([m[2] for m in {m[2]["id"]: m for m in ha["marks"] if m[2] and m[1] <= ha["resp"]["response_text"].find(sent) + len(sent)}.values()], EX)[0]
    zero = f"지금 모습으로 문을 연 곳은 {'한 곳도 없습니다' if here == 0 else f'{here}곳뿐입니다'}"
    rows = []
    for q in sorted(qs, key=lambda q: L.tally(q["places"], EX)[0] / max(1, len(q["places"]))):
        att, cells = count_cells(q["places"])
        rows.append(f'<tr {att}><th scope="row"><a href="q/{q["slug"]}.html">{e(q["text"])}</a><a class="src" href="{GR}/q/{q["slug"]}">GenRank.com 원문</a></th>{cells}</tr>')
    y0 = min((d["year"] for d in ha["places"] if L.state(d, EX) != "here"), default=0)
    young = sum(d["year"] > EX for d in ha["places"] if d["kind"] != "nature")
    old_ = f"AI가 권한 {n}곳이 지금 모습으로는 {EX}년생 엄마보다 {'모두 어립니다' if young == n else f'{young}곳 어립니다'}."
    split = f"(아직 없었음 {gone}, 다른 자리나 다른 쓰임 {moved})"
    if here == 0 and y0:   # 몇 년생까지 한 곳도 안 남는지: 지금 모습으로 가장 먼저 연 해의 앞 해
        still = f"{y0 - 1}년생으로 돌려도 한 곳도 남지 않습니다. 지금 모습으로 가장 먼저 연 곳이 {y0}년이기 때문입니다. {EX}년에는 {gone}곳이 아직 없었고 {moved}곳은 다른 자리나 다른 쓰임이었습니다."
        tw = f'<button type="button" class="tojump" data-y="{y0 - 1}">{y0 - 1}년생도 0곳?</button> '
    else:
        still, tw = f"{EX}년으로 돌리면 이 답의 {n}곳 중 {zero} {split}.", ""
    desc = (f"AI가 “{hq['text']}”에 답한 {n}곳을 {EX}년으로 돌리면 {zero}. 부모님이 태어난 해까지 자를 당기면 이름이 지워지고, 아직 안 가 본 곳이 남습니다.")
    ai_head, ai_line, ai_body = strips(qs)
    QH = '<thead><tr><th scope="col">AI에게 물은 말</th><th scope="col">남은 곳</th><th scope="col"><span class="vh">막대</span></th></tr></thead>'
    body = f"""<main><h1>엄마가 태어난 해엔,<br>AI가 권한 여행지가 있었을까?</h1>
<p class="back" id="back" hidden></p>{quota_note()}
<article class="letter" id="letter"><p class="asked">“{e(hq['text'])}” <a class="src" href="{GR}/q/{hq['slug']}">{e(ha['ai'])}의 답 · {md(week)} 주</a></p>
<p class="say" data-scope="first">{first_html}</p>
<p class="cnt" id="cnt" aria-live="polite"><b id="cy">{NOW}년</b> <span>첫 문장 <b data-c="first">{nf}</b>/{nf}곳</span> <span>답 전체 <b data-c="full">{n}</b>/{n}곳</span> <span id="cm">아래 자를 <span class="whog">엄마가</span> 태어난 해까지 당겨 보세요 <button type="button" class="tojump" id="jump" data-y="{EX}">{EX}년으로 돌려 보기</button></span></p>
<p class="pic"><button type="button" id="pic">이 장면을 그림으로 보내기</button> {tw}<small id="picn" role="status"></small></p>
<details id="full"><summary>답 전체 {n}곳 펼치기</summary><div class="ans" data-scope="full">{L.render(ha['resp'])}</div></details></article>
<section class="fact"><p><b>{old_}</b> {still}</p><p><a href="about.html#count">센 방법</a> <a class="src" href="{GR}/q/{hq['slug']}">GenRank.com 원문</a></p></section>
{go_section(ha['places'], slugs, nai)}
<section id="qs"><h2><span class="yl">{EX}</span>년에도 있었던 곳</h2><p>AI 6종의 답을 모두 돌린 수입니다. 산과 바다, 옛 마을은 남고 실내는 거의 남지 않습니다.</p>
<table class="qt">{QH}<tbody>{''.join(rows[:2] + rows[-1:])}</tbody></table>
<details class="more"><summary>나머지 질문 {len(rows) - 3}개</summary><table class="qt">{QH}<tbody>{''.join(rows[2:-1])}</tbody></table></details>
<p class="key"><i class="k1"></i>있었음 <i class="k2"></i>다른 자리·다른 쓰임 <i class="k0"></i>아직 없었음 <a class="src" href="{GR}/c/places-travel-attractions">GenRank.com {md(week)} 주</a></p></section>
<section id="two"><h2><a href="ai.html">{e(ai_head)}</a></h2><p>{e(ai_line)} <a href="ai.html">여섯 AI를 점으로 견주기</a> <a class="src" href="{GR}/c/places-travel-attractions">GenRank.com {md(week)} 주</a></p></section></main>"""
    page("home", desc, body, week, ruler=ruler(ha["places"]),
         card=(f"엄마가 태어난 {EX}년엔 없던 곳", f"“{hq['text']}” · {ha['ai']}의 답 {n}곳 중 {here}곳",
               [d["name"] for d in ha["places"]][:6]))

    # ---- 질문 쪽
    for q in qs:
        h, g, m, k = L.tally(q["places"], EX)
        rows, arts = [], []
        first = next((i for i, a in enumerate(q["answers"]) if a["places"]), 0)
        for i, a in enumerate(q["answers"]):
            if a["places"]:
                att, cells = count_cells(a["places"])
                rows.append(f'<tr {att}><th scope="row"><a href="#a{i}">{e(a["ai"])}</a></th>{cells}</tr>')
            else:
                rows.append(f'<tr><th scope="row"><a href="#a{i}">{e(a["ai"])}</a></th><td class="n" colspan="2">국내 명소 이름 없음</td></tr>')
            dots = f'<p class="dots">문을 연 해의 기록을 못 찾아 세지 않은 이름: {e(", ".join(a["dots"]))}</p>' if a["dots"] else ""
            arts.append(f'<details class="letter" id="a{i}"{" open" if i == first else ""}><summary>{e(a["ai"])}의 답{f" · {len(a["places"])}곳" if a["places"] else ""}</summary><p class="asked"><a class="src" href="{GR}/q/{q["slug"]}">GenRank.com 원문 · {md(q["week"])} 주</a></p><div class="ans">{L.render(a["resp"], "../")}</div>{dots}</details>')
        others = " ".join(f'<a href="{x["slug"]}.html">{e(x["text"])}</a>' for x in qs if x is not q)
        left = [d["name"] for d in q["places"] if L.state(d, EX) == "here"]
        desc = (f"AI 6종이 “{q['text']}”에 답한 {k}곳 중 {EX}년에도 있던 곳은 {h}곳" + (f"({', '.join(left[:3])}{' 등' if len(left) > 3 else ''})" if left else "") + ". 태어난 해를 바꾸면 답에서 이름이 지워집니다.")
        body = f"""<main><p class="crumb"><a href="../index.html">{NAME}</a></p><h1>“{e(q['text'])}”</h1>
<p class="lead"><b><span class="yl">{EX}</span>년에도 있던 곳</b>을 AI마다 셌습니다. 아래 자를 당기면 답 여섯 편에서 이름이 지워집니다.</p>
<table class="qt"><thead><tr><th scope="col">AI</th><th scope="col">남은 곳</th><th scope="col"><span class="vh">막대</span></th></tr></thead><tbody>{''.join(rows)}</tbody></table>
<p class="key"><i class="k1"></i>있었음 <i class="k2"></i>다른 자리·다른 쓰임 <i class="k0"></i>아직 없었음</p>
{''.join(arts)}{go_section(q['places'], slugs, nai, '../')}
<section><h2>다른 질문</h2><p class="ylinks">{others}</p></section></main>"""
        page("q", desc, body, week, id=q["slug"], name=q["text"], ruler=ruler(q["places"]),
             card=(f"{EX}년에도 있던 곳 {h}/{k}", f"“{q['text']}” · AI 6종의 답", [d["name"] for d in q["places"] if L.state(d, EX) != "here"][:6]))

    # ---- 태어난 해 쪽
    for y in YEARS:
        none = [d for d in allp if L.state(d, y) == "gone"]
        mv = [d for d in allp if L.state(d, y) == "moved"]
        stay = [d for d in allp if L.state(d, y) == "here"]
        groups = []
        for lo in range(0, NOW - y + 1, 10):
            g = sorted((d for d in none + mv if lo <= d["year"] - y < lo + 10), key=lambda d: d["year"])
            if g:
                lab = "열 살 전" if lo == 0 else f"{lo}대"
                groups.append(f'<section><h2>{lab}에 생긴 곳 {len(g)}</h2><ul class="tl">' + "".join(
                    f'<li><b>{d["year"]}</b> <a href="../p/{d["id"]}.html">{e(d["name"])}</a> <span>{d["year"] - y}살</span><a class="src" href="{gr_place(d, slugs)}">AI {nai[d["id"]]}종</a></li>' for d in g) + "</ul></section>")
        twenty = [d for d in none + mv if d["year"] - y > 20]
        newest = sorted(none, key=lambda d: -d["year"])[:3]
        desc = (f"AI가 권한 국내 명소 {len(allp)}곳 중 {y}년에 아직 없던 곳은 {len(none)}곳입니다. 스무 살을 넘긴 뒤 생긴 곳이 {len(twenty)}곳이고, 가장 새 곳은 "
                + ", ".join(f"{d['name']}({d['year'] - y}살)" for d in newest) + "입니다.")
        nav = " ".join(f'<a href="{v}.html">{v}년생</a>' for v in (y - 1, y + 1) if v in YEARS)
        body = f"""<main><p class="crumb"><a href="../index.html">{NAME}</a></p><h1>{y}년생이 태어났을 때<br>없던 여행지 {len(none)}곳</h1>
<p class="lead">AI 6종이 이번 주 권한 국내 명소 {len(allp)}곳을 나이로 늘어놓았습니다. 그해 아직 없던 곳이 <b>{len(none)}곳</b>, 다른 자리나 다른 쓰임이던 곳이 <b>{len(mv)}곳</b>입니다. 스무 살을 넘긴 뒤 지금 모습으로 문을 연 곳은 {len(twenty)}곳입니다.</p>
<p class="send"><a class="main" href="../index.html?y={y}">이 해로 AI 답 돌려 보기</a></p>
{''.join(groups)}
<section><h2>태어날 때도 있던 곳 {len(stay)}</h2><p class="names">{', '.join(f'<a href="../p/{d["id"]}.html">{e(d["name"])}</a>' for d in stay)}</p></section>
<p class="ylinks">{nav}</p></main>"""
        page("y", desc, body, week, id=y, n=len(none), card=(f"{y}년생이 태어났을 때 없던 여행지 {len(none)}곳", f"AI가 권한 국내 명소 {len(allp)}곳 중", [d["name"] for d in newest + none][:6]))

    # ---- 장소 쪽
    for d in allp:
        q_lines, best = [], {}
        for q, a in said[d["id"]]:
            t = a["resp"]["response_text"]
            s, x = next((m[0], m[1]) for m in a["marks"] if m[2] and m[2]["id"] == d["id"])
            ls, le = t.rfind("\n", 0, s) + 1, t.find("\n", x)
            line = re.sub(r"\s*\(?\[[^\]]*\]\([^)]*\)\)?|\[\d+\]|[*#|`]+", " ", t[ls:le if le > 0 else len(t)])
            line = re.sub("[\U0001F300-\U0001FAFF\u2600-\u27BF\uFE0F]", "", re.sub(r"\s+", " ", line)).strip(" -•")
            line = re.sub(r"\s*\[[\d, ]+\]", "", line)
            if len(line) > len(best.get(a["ai"], ("",))[0]) and len(line) < 400:
                best[a["ai"]] = (line, q)
        for ai, (line, q) in best.items():
            if len(line) < len(d["name"]) + 12:
                continue
            q_lines.append(f'<li><p>{e(line[:180])}{"…" if len(line) > 180 else ""}</p><a class="src" href="{GR}/q/{q["slug"]}">{e(ai)} · “{e(q["text"])}” · GenRank.com 원문</a></li>')
        if not q_lines:
            q, a = said[d["id"]][0]
            q_lines.append(f'<li><p>이름만 적었습니다.</p><a class="src" href="{GR}/q/{q["slug"]}">{e(a["ai"])} · “{e(q["text"])}” · GenRank.com 원문</a></li>')
        near = sorted((x for x in allp if x is not d and x["region"] == d["region"] and x.get("year") and d.get("year")), key=lambda x: abs(x["year"] - d["year"]))[:5]
        if d["kind"] == "nature":
            born_line = f"{josa(d['name'], '은', '는')} 자연이라 문을 연 해가 없습니다. 어느 해로 돌려도 지워지지 않습니다."
        else:
            born_line = f"{josa(d['name'], '은', '는')} {what(d)}{'입니다' if d['kind'] != 'old' else ' 있던 곳입니다'}."
        src = ""
        if d.get("src"):
            host = "위키백과" if "wikipedia" in d["src"].lower() else urllib.parse.urlparse(d["src"]).netloc.removeprefix("www.")
            quote_ = f'<q>{e(d["said"])}</q> ' if d["said"] and "ko.wikipedia" in d["src"] else ""
            src = f'<p class="why">{quote_}<a href="{e(d["src"])}">{d["year"]}년의 근거: {e(host)}</a></p>'
        ages = "" if d["kind"] == "nature" else '<table class="ages"><thead><tr><th scope="col">태어난 해</th><th scope="col">이곳이 문을 연 때</th></tr></thead><tbody>' + "".join(
            f'<tr><th scope="row"><a href="../y/{y}.html">{y}년생</a></th><td>{f"{d["year"] - y}살" if d["year"] >= y else "태어나기 전"}</td></tr>' for y in (1940, 1950, 1960, 1970, 1980, 1990)) + "</tbody></table>"
        w = "늘 있던 자연, AI가 권한 까닭" if d["kind"] == "nature" else ("생긴 해와 그때 부모님 나이" if d["kind"] == "old" else "문을 연 해와 그때 부모님 나이")
        desc = f"{born_line} 이번 주 AI {nai[d['id']]}종이 답에서 권했습니다. " + (d.get("note", "") + "." if d.get("note") else f"{d['region']}에 있습니다.")
        body = f"""<main data-place="{d['id']}"><p class="crumb"><a href="../index.html">{NAME}</a></p><h1>{e(d['name'])}</h1>
<p class="lead">{e(born_line)} {e(d.get('note', ''))}{'.' if d.get('note') else ''}</p>{src}{ages}
<ul class="golist">{li_place(d, slugs, nai[d['id']], '../')}</ul>
{f'<section><h2>AI가 한 말</h2><ul class="saids">' + ''.join(q_lines) + '</ul></section>' if q_lines else ''}
{f'<section><h2>비슷한 때 생긴 {e(d["region"])}의 곳</h2><p class="names">' + ', '.join(f'<a href="{x["id"]}.html">{e(x["name"])}</a> {x["year"]}' for x in near) + '</p></section>' if near else ''}</main>"""
        page("p", desc, body, week, id=d["id"], name=d["name"], what=w, card=(d["name"], born_line, []))

    # ---- 전체 표, 부모님 쪽, 방법
    tr = "".join(f'<tr><th scope="row"><a href="p/{d["id"]}.html">{e(d["name"])}</a><small>{d["region"]}</small></th><td>{e(what(d, True))}{f"<small>{d["prior"]}년부터 다른 모습</small>" if d.get("prior") else ""}{f"<small><a href={chr(34)}{e(d["src"])}{chr(34)}>해의 근거</a></small>" if d.get("src") else ""}</td>'
                 f'<td><a href="{gr_place(d, slugs)}">AI {nai[d["id"]]}종</a></td></tr>'
                 for d in sorted(allp, key=lambda d: -(d.get("year") or 0)))
    page("all", f"AI 6종이 이번 주 권한 국내 명소 {len(allp)}곳의 문을 연 해와 근거 링크를 새 곳부터 모은 표. 이름으로 찾을 수 있습니다.",
         f"""<main><p class="crumb"><a href="index.html">{NAME}</a></p><h1>AI가 권한 국내 명소가<br>문을 연 해</h1><p class="lead">{len(allp)}곳, 새 곳부터. 이 가운데 {EX}년에도 있던 곳은 {tot[0]}곳입니다.</p>
<label class="find">이름으로 찾기 <input id="find" type="search" placeholder="예: 서울숲…" autocomplete="off"></label><p class="empty" id="noname" role="status" hidden></p>
<div class="tw"><table class="all" id="all"><thead><tr><th scope="col">이름</th><th scope="col">해</th><th scope="col">권한 AI</th></tr></thead><tbody>{tr}</tbody></table></div>
<section><h2>태어난 해로 바로 보기</h2><p class="ylinks">{' '.join(f'<a href="y/{y}.html">{y}년생</a>' for y in range(1940, 1996, 5))}</p></section></main>""", week)
    page("ai", ai_line + " 부모님이 태어난 해와 견주면 AI마다 권하는 곳의 나이가 보입니다.",
         f"""<main><p class="crumb"><a href="index.html">{NAME}</a></p><h1>{e(ai_head)}</h1>{ai_body}
<p class="send"><a class="main" href="index.html">답 하나를 태어난 해로 돌려 보기</a></p></main>""", week, name=ai_head)
    page("ask", "자녀가 보낸 링크로 여는 쪽입니다. 큰 글씨로 ‘가 봤다’와 ‘아직’만 누르고 답장을 보냅니다.",
         f"""<main><h1 id="askh">여기 가 보셨어요?</h1><p class="lead" id="askp">{NAME}에서 받은 링크로 열면 장소가 나옵니다.</p><ol class="asks" id="asks"></ol>
<p class="send" id="asksend" hidden><button type="button" class="main" id="reply">답장 보내기</button><small id="askn" role="status"></small></p>
<p class="empty" id="askempty">이 주소에는 장소가 들어 있지 않습니다. <a href="index.html">첫 화면</a>에서 ‘물어보기’를 누르면 링크를 만들 수 있습니다.</p></main>""", week)
    ok = sum(d["ok"] for d in allp if d.get("src"))
    withsrc = sum(1 for d in allp if d.get("src"))
    dots = sorted({x for q in qs for a in q["answers"] for x in a["dots"]})
    page("about", f"AI 답 {sum(len(q['answers']) for q in qs)}편에서 이름을 글자 그대로 찾고, 장소 {len(allp)}곳이 문을 연 해를 근거 링크와 함께 맞댄 방법과 세지 않은 것.",
         f"""<main><p class="crumb"><a href="index.html">{NAME}</a></p><h1>센 방법과 해의 근거</h1>
<section id="count"><h2>무엇을 셌나</h2><p><a href="{GR}/c/places-travel-attractions">GenRank.com</a>이 {md(week)} 주의 답으로 낸 질문 {len(qs)}개의 AI 답 {sum(len(q['answers']) for q in qs)}편입니다(GenRank.com이 답을 받은 날은 {md(ha["at"])}): {", ".join(f'<a href="{GR}/q/{q["slug"]}">{e(q["text"])}</a>' for q in qs)}. GenRank.com이 그 답에서 뽑은 장소 이름을 원문에서 글자 그대로 찾고(띄어쓰기만 무시, <a href="{REPO}/blob/main/scripts/letters.py">scripts/letters.py</a>), 국내 명소만 셉니다. 도시·동네·축제 이름은 세지 않습니다. 같은 곳의 다른 이름(남산서울타워와 N서울타워)은 하나로 셉니다.</p></section>
<section><h2>해는 이렇게 정했습니다</h2><ul><li><b>시설</b>은 지금 모습으로 일반이 들어갈 수 있게 된 해입니다.</li><li><b>옛 건물과 마을</b>은 생긴 해입니다. 연대가 여럿이면 널리 쓰는 쪽을 적었습니다.</li><li><b>산, 바다, 동굴</b>은 늘 있던 것으로 두었습니다. 길이나 케이블카가 놓이기 전이라도 지우지 않습니다.</li><li><b>다른 자리·다른 쓰임</b>은 그 해에 이름이나 건물은 있었지만 지금과 자리나 쓰임이 달랐던 곳입니다. 남은 곳으로 세지 않습니다.</li></ul>
<p>해가 있는 {withsrc}곳 모두에 근거 링크를 달았고, {ok}곳은 <a href="{REPO}/blob/main/scripts/check_years.py">프로그램이 그 쪽을 열어</a> 같은 해가 적혀 있는지 다시 봤습니다.</p></section>
<section><h2>세지 않은 이름</h2><p>문을 연 해의 기록을 찾지 못한 {len(dots)}곳은 답에 점선으로 두고 세지 않았습니다: {e(', '.join(dots))}.</p></section>
<section><h2>언제 바뀌나</h2><p>GenRank.com이 새 주의 답을 내면 다음 날 아침 6시에 첫 화면의 답과 수가 바뀝니다. 지난번에 없던 이름은 다시 왔을 때 맨 위에 알려 드립니다.</p></section>
<section><h2>남기는 것</h2><p>태어난 해와 가 본 곳은 이 기기에만 남습니다. 링크로 보낼 때도 주소의 # 뒤에만 들어가 서버로 가지 않습니다. <button type="button" id="wipe">이 기기의 기록 지우기</button> <span id="wiped" role="status"></span></p></section></main>""", week)

    for f in ("style.css", "year.js", "favicon.svg"):
        shutil.copy(ROOT / "static" / f, SITE / f)
    (SITE / "data").mkdir()
    (SITE / "data/places.json").write_text(json.dumps({"week": week, "places": [
        dict(id=d["id"], n=d["name"], y=0 if d["kind"] == "nature" else d["year"], k=d["kind"], r=d["region"], a=nai[d["id"]], g=gr_place(d, slugs)) for d in allp]},
        ensure_ascii=False, separators=(",", ":")), "utf-8")
    nf_ = (SITE / "index.html").read_text("utf-8")
    nf_ = re.sub(r"<main>.*?</main>", f'<main><h1>이 주소는 그해에도 없었습니다</h1><p class="lead">주소가 바뀌었거나 잘못 적혔습니다. <a href="{URL}/">첫 화면</a>이나 <a href="{URL}/all.html">전체 표</a>에서 찾아보세요.</p></main>', nf_, flags=re.S)
    nf_ = re.sub(r'<form class="ruler".*?</form>', "", nf_, flags=re.S).replace("<title>", "<title>없는 주소 | ").replace('href="style.css"', f'href="{URL}/style.css"')
    (SITE / "404.html").write_text(nf_, "utf-8")
    (SITE / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + "".join(
        f"<url><loc>{u}</loc></url>" for u in made) + "</urlset>\n", "utf-8")
    (SITE / "robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: {URL}/sitemap.xml\n", "utf-8")
    print(f"쪽 {len(made)}개, 장소 {len(allp)}곳, {EX}년 (남음, 없음, 다른 자리, 모두) {tot}, 첫 화면: {ha['ai']} “{hq['text']}” {here}/{n}")


if __name__ == "__main__":
    main()
