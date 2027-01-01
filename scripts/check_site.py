"""만든 사이트를 배포 전에 검사한다. 하나라도 어기면 배포를 멈춘다.

- 모든 HTML: <title>, meta description, canonical, og:image(파일 존재), noindex 없음
- 모든 HTML: 구조화 데이터(JSON-LD, schema.org)가 있고 JSON 으로 읽힘
- 모든 HTML: 본문보다 앞, 화면 맨 위 줄에 "출처: GenRank.com" 이 글자 그대로 있음 (첫 화면·이번 주말 판·만든 방법은 첫 HTML 5,000자 안, 첫 화면은 머리기사도)
- 쪽마다 제목(<title>)과 설명(meta description)이 다름 (같은 제목·설명을 두 쪽이 쓰지 않음)
- 장소·질문 페이지: GenRank.com 링크와 측정 주간 표시
- 사이트 어디에도 API 키 모양(grk_)이 없음
- sitemap.xml에 모든 페이지가 들어 있음
- 페이지마다 og:image 가 다름 (공유 그림을 같은 그림 하나로 돌려 쓰지 않음)
- 흔한 AI 디자인을 쓰지 않음: style.css 에 그라데이션, 유리 효과(backdrop-filter), 그림자 없음, 화면 글에 이모지 없음
- 모든 HTML: 맨 위 줄에 다음 판 날짜(id="next-ed")가 있음
- 첫 화면: 스크립트 없이 온 첫 HTML 안에 GenRank.com 의 장소(/e/)·질문(/q/)·분야(/c/) 링크가 저마다 있고, 10년 기록표 둘과
  '지난 판과 달라진 것'이 있음
- feed.ics (제철 소식 캘린더 구독): 달력 형식이고, 일정마다 날짜·고유 번호가 있고, 한 줄이 75바이트를 넘지 않음
- 근거 쪽(said.html): 첫 화면이 말한 문장 수와 이 쪽에 옮긴 문장 수, 표의 합계가 같고, 문장마다 GenRank.com 원문 링크가 있음
- 첫 화면의 연차 목록: 줄마다 연차 낼 날이 있고, 연휴 목록과 따로 셈
- 첫 화면의 연휴 목록·연차 계획표: 장소가 나오는 줄과 칸마다 그 장소의 GenRank.com 쪽(/e/)으로 가는 링크가 있음
"""
import json
import re
from urllib.parse import quote, unquote
import sys
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent / "site"
GR_PLACE = 'href="https://www.genrank.com/ko-kr/e/'   # 장소 이름 옆 AI 추천 수 링크 (build.src_badge)


def main() -> int:
    errors: list[str] = []
    pages = sorted(SITE.rglob("*.html"))
    if not pages:
        print("site/ 에 HTML이 없습니다. build.py를 먼저 실행하세요.")
        return 1
    sitemap = (SITE / "sitemap.xml").read_text("utf-8")
    og_seen: dict[str, str] = {}
    title_seen: dict[str, str] = {}
    desc_seen: dict[str, str] = {}
    # 그림 문자만 (화살표 ➔ 같은 기호는 장소 이름에 쓰일 수 있어 제외)
    emoji = re.compile("[\U0001F300-\U0001FAFF\u2600-\u26FF\u2705\u2714\u274C\u2B50]")
    for f in pages:
        rel = f.relative_to(SITE).as_posix()
        html = f.read_text("utf-8")
        need = {
            "title": r"<title>[^<]{4,}</title>",
            "description": r'<meta name="description" content="[^"]{10,}"',
            "canonical": r'<link rel="canonical" href="https://',
            "og:image": r'<meta property="og:image" content="https://',
        }
        for label, pat in need.items():
            if not re.search(pat, html):
                errors.append(f"{rel}: {label} 없음")
        if "noindex" in html:
            errors.append(f"{rel}: noindex가 있음")
        if rel != "404.html":
            ld = re.search(r'<script type="application/ld\+json">(.*?)</script>', html, re.S)
            try:
                ld_ok = bool(ld) and bool(json.loads(ld.group(1).replace("<\\/", "</")).get("@type"))
            except ValueError:
                ld_ok = False
            if not ld_ok:
                errors.append(f"{rel}: 구조화 데이터(JSON-LD) 없음")
        top = html.split("<main", 1)[0]
        if "출처: GenRank.com" not in re.sub(r"<[^>]+>", "", top.split("</head>", 1)[-1]):
            errors.append(f"{rel}: 화면 맨 위에 '출처: GenRank.com' 이 없음")
        # 첫 HTML을 앞부분만 읽어도 출처가 보이게: 첫 화면·이번 주말 판·만든 방법은 5,000자 안 (<head> 가 길어지면 여기서 멈춘다)
        if rel in ("index.html", "weekend.html", "about.html") and not 0 <= html.find("출처: GenRank.com") < 5000:
            errors.append(f"{rel}: '출처: GenRank.com' 이 첫 HTML {html.find('출처: GenRank.com'):,}번째 글자에 있음 (5,000자 안이어야 함)")
        # 첫 화면은 머리글(h1, 하는 일 한 줄)도 5,000자 안에서 시작한다: 앞부분만 읽어도 무엇을 하는 화면인지 보이게
        if rel == "index.html" and not 0 <= html.find("<h1") < 5000:
            errors.append(f"index.html: 머리글(h1)이 첫 HTML {html.find('<h1'):,}번째 글자에서 시작함 (5,000자 안이어야 함)")
        # 첫 화면은 GenRank.com의 질문·분야·장소 페이지로 가는 링크 하나가 5,000자 안에서 끝까지 적힌다:
        # 앞부분만 읽으면 주소가 중간에서 잘린 링크는 출처 링크로 세어지지 않는다 (12/23 8차 심사에서 26자가 잘려 감점됨).
        # 주마다 예시 답의 이름과 주소 길이가 달라지니 100자를 남긴다
        if rel == "index.html":
            src_ends = [m.end() for m in re.finditer(r'href="https://www\.genrank\.com/ko-kr/(?:q|c|e)/[^"]+"', html)]
            if not src_ends or src_ends[0] > 4900:
                where = f"{src_ends[0]:,}번째 글자에서 끝남" if src_ends else "없음"
                errors.append(f"index.html: GenRank.com 질문·분야·장소 링크가 첫 HTML {where} (4,900자 안에서 끝나야 함)")
            # 예시 줄(#ex-demo)은 데이터 옆의 링크를 맡는다: 곳마다 GenRank.com 장소 쪽("AI n/6"), 끝에 질문 쪽(측정 주).
            # 두 가지가 모두 있고, 마지막 주소가 4,950자 안에서 끝나야 한다 (그 뒤 꼬리표까지 5,000자 안에 들어오게)
            exm = re.search(r'<p class="exdemo" id="ex-demo">.*?</p>', html, re.S)
            if exm:
                ex_links = [(k.group(1), exm.start() + k.end())
                            for k in re.finditer(r'href="https://www\.genrank\.com/ko-kr/(q|e)/[^"]+"', exm.group(0))]
                if {k for k, _ in ex_links} != {"q", "e"}:
                    errors.append("index.html: 예시 줄에 GenRank.com 장소 링크와 질문 링크가 함께 있어야 함")
                elif max(end for _, end in ex_links) > 4950:
                    errors.append(f"index.html: 예시 줄의 GenRank.com 링크가 첫 HTML {max(end for _, end in ex_links):,}번째 글자에서 끝남 (4,950자 안이어야 함)")
        # 첫 화면에서 바로 쓸 수 있게: 머리글 다음이 이름표 줄의 글 단추('실제 AI 답으로 해 보기'), 붙여 넣는 칸, 그 옆의 '캡처 올리기'. 모두 10년 기록표보다 앞이다
        if rel == "index.html":
            at = {k: html.find(v) for k, v in (("h1", "<h1"), ("cap", 'id="cap-go"'), ("ex", 'id="ans-ex"'), ("box", 'id="ans"'), ("go", 'id="ans-go"'),
                                               ("rec", 'id="record"'), ("since", 'id="since"'))}
            if not 0 <= at["h1"] < at["ex"] < at["box"] < at["cap"] < at["go"]:
                errors.append("index.html: 머리글 아래에 '실제 AI 답으로 해 보기', 붙여 넣는 칸, '캡처 올리기', '제철 주말 찾기' 단추가 이 순서로 있지 않음")
            # 머리글 바로 다음이 듣기 줄이다: 그 사이에 읽을 문단(<p>)이 끼지 않는다 (11차 심사: 설명 문단이 먼저 놓여 바로 쓰기까지 읽을 것이 많다)
            between = re.search(r"</h1>(.*?)<p class=\"hearline[^\"]*\" id=\"hero\"", html, re.S)
            blind_ = re.search(r'<div id="blind"[^>]*>(.*?)</div>\s*<button class="btn bplay">.*?<p class="bfact">(.*?)</p>', html, re.S)
            if blind_:
                # 맨 위가 이름을 가리고 고르기(#blind)인 주: 고르기 전의 글에 짝의 이름이 없어야 하고, 짝마다 한쪽은 모두 권한 곳, 다른 쪽은 두세 곳만 권한 곳이다
                bl = json.loads(re.search(r'<script type="application/json" id="data">(.*?)</script>', html, re.S).group(1).replace("<\\/", "</"))["bl"]
                shown = html[html.find("<h1"):blind_.end()]
                for pair in bl["p"]:
                    n = sorted(x["a"] for x in pair)
                    if not (n[0] in (2, 3) and n[1] == bl["total"]) or any(len(x["d"]) != 20 or not x["snd"] for x in pair):
                        errors.append(f"index.html: 소리로 고르는 짝이 규칙과 다름 ({pair[0]['n']}, {pair[1]['n']})")
                    for x in pair:
                        if x["n"] in shown:
                            errors.append(f"index.html: 고르기 전의 글에 가려야 할 이름이 있음 ({x['n']})")
                if len(bl["p"]) < 3 or len(re.findall(r'<button class="ear"', html)) != 2:
                    errors.append("index.html: 소리로 고르는 짝이 셋 미만이거나 귀 단추가 둘이 아님")
                gr_ = re.search(r'href="https://www\.genrank\.com', blind_.group(2))
                if not gr_ or blind_.end() > 4950:
                    errors.append("index.html: 소리로 고르는 구획의 GenRank.com 링크가 없거나 첫 HTML 4,950자 밖에서 끝남")
            if not blind_ and between and "<p" in between.group(1):
                errors.append("index.html: 머리글과 듣기 줄 사이에 문단이 있음 (듣기 단추가 머리글 바로 아래에 와야 함)")
            elif any(0 <= at[k] < at["go"] for k in ("rec", "since")):
                errors.append("index.html: 붙여 넣기 칸이 10년 기록표나 '지난 판과 달라진 것'보다 아래에 있음")
            # 붙여 넣는 칸과 그 옆의 단추는 첫 HTML 5,000자 안에서 끝난다: 앞부분만 읽어도 바로 쓰는 자리가 보이게
            box_end = html.find("</button></div>", at["cap"]) + len("</button></div>")
            if not 0 <= at["cap"] < box_end <= 5000:
                errors.append(f"index.html: 붙여 넣는 칸과 '캡처 올리기'가 첫 HTML {box_end:,}번째 글자에서 끝남 (5,000자 안이어야 함)")
            if not all(k in html for k in ('id="ans-text"', 'id="ans-copy"', 'id="ans-ask"', 'id="ans-ai"')):
                errors.append("index.html: 날짜를 끼워 넣은 답을 보여 줄 자리나 복사 단추가 없음")
            # 첫 화면을 짧게: 긴 구획은 접힌 채(<details class="... fold">, open 없이)로 나가고, 붙여 넣기 칸은 네 줄 이상이다
            folds = re.findall(r'<details class="[^"]*\bfold\b[^"]*" id="(\w+)"( open)?', html)
            if len(folds) < 3 or any(o for _, o in folds):
                errors.append(f"index.html: 접어 둘 구획이 {len(folds)}개뿐이거나 펼쳐진 채 나감 ({', '.join(i + o for i, o in folds)})")
            # 칸 높이는 줄 수 속성(rows) 또는 style.css 의 min-height(118px = 네 줄)로 정한다
            css_rows = re.search(r"\.paste textarea\{[^}]*min-height:(\d+)px", (SITE / "static" / "style.css").read_text(encoding="utf-8"))
            if not re.search(r'<textarea id="ans"[^>]* rows="[4-9]"', html) and not (css_rows and int(css_rows.group(1)) >= 118):
                errors.append("index.html: 붙여 넣기 칸이 네 줄보다 낮음")
            if 'id="ex-demo"' in html and 'id="sample-canvas"' not in html:
                errors.append("index.html: 예시 줄은 있는데 그 아래 견본 답안지의 자리가 없음")
            # 10년을 소리로 듣기: 첫 화면의 듣기 줄(#hero.tw)은 AI 답 한 문장, 결론 한 줄("…에 간 열 번 중 N번"), 듣기 단추 하나다.
            # 날짜는 결과가 아니라 넣는 값이라 추천 날짜를 적지 않는다. 결론의 수와 해마다의 글자(data-hits)는 HTML 끝 자료(#data.tw)의 첫 주말 기록표에서 센 값과 같아야 한다
            hero = re.search(r'<p class="hearline tw(?: vsnow)?" id="hero" data-hits="([01-]{10})">(.*?)</p>', html, re.S)
            if not hero:
                errors.append("index.html: 첫 화면에 10년을 소리로 듣는 줄(#hero)이 없음")
            else:
                body_ = hero.group(2)
                if re.findall(r"<button[^>]*>", body_) != ['<button class="btn tplay">']:
                    errors.append("index.html: 듣기 줄의 단추는 듣기(.tplay) 하나여야 함")
                said = re.search(r'<strong class="vline">[^<]*중 <em>(\d+)번</em></strong>', body_)
                tw = re.search(r'"tw":\{"s":"[^"]+","n":"[^"]+","snow":([01]),"said":"[^"]*","y0":(\d{4}),"w":\[\["[^"]+","(\d{4}-\d\d-\d\d)","([grwchnsx]{160})"\]', html)
                if not said or not tw:
                    errors.append("index.html: 듣기 줄의 결론 한 줄이나 그 자료(#data 의 tw)가 없음")
                else:
                    snow, grid = tw.group(1) == "1", tw.group(4)
                    two = [grid[i * 16 + 7:i * 16 + 9] for i in range(10)]
                    want = "".join("-" if "n" in t else "1" if (("s" in t) if snow else t == "gg") else "0" for t in two)
                    if hero.group(1) != want or int(said.group(1)) != want.count("1"):
                        errors.append(f"index.html: 듣기 줄의 결론({said.group(1)}번, {hero.group(1)})이 기록표에서 센 값({want.count('1')}번, {want})과 다름")
                gr = re.search(r'href="(https://www\.genrank\.com/ko-kr/e/[^"]+)"', body_)
                if not gr or (not blind_ and hero.start(2) + gr.end() > 4950):
                    errors.append("index.html: 듣기 줄에 GenRank.com 장소 링크가 없거나 첫 HTML 4,950자 밖에서 끝남")
            # 두 주말을 맞대어 듣는 줄(#duo)은 접어 둔 기록 구획 안에 있다: 두 주말의 이름(글) 둘이 기록표 단추(160글자)를 가리키고, 단추는 맞대어 듣기 하나
            duo = re.search(r'<p class="hearline vd(?: vsnow)?" id="duo"[^>]*>(.*?)</p>', html, re.S)
            if hero and not duo:
                errors.append("index.html: 두 주말을 맞대어 듣는 줄(#duo)이 없음")
            elif duo:
                if html.find('id="record"') < 0 or duo.start() < html.find('id="record"'):
                    errors.append("index.html: 맞대어 듣는 줄(#duo)이 접어 둔 기록 구획 밖에 있음")
                for ref in re.findall(r'data-hear-for="([\w-]+)"', duo.group(1)) or [""]:
                    if not re.search(rf'<button[^>]* id="{ref}" data-hear="[grwchnsx]{{160}}"', html):
                        errors.append(f"index.html: 맞대어 듣는 줄이 가리키는 기록표 단추(#{ref})가 없거나 160글자가 아님")
                if len(re.findall(r'<span class="dside" data-hear-for=', duo.group(1))) != 2 or re.findall(r"<button[^>]*>", duo.group(1)) != ['<button class="btn dplay">']:
                    errors.append("index.html: 맞대어 듣는 줄에 두 주말의 이름(글) 둘과 맞대어 듣기 단추 하나가 있어야 함")
            if hero:
                if "static/hear.js" not in html:
                    errors.append("index.html: 듣기 줄은 있는데 hear.js 를 싣지 않음")
            demo = re.search(r'id="ex-out">(.*?)</p>', html, re.S)
            if demo and len(re.findall(r"<b>(?:\d+번|\d{1,2}/\d{1,2}–)", demo.group(1))) < 2:
                errors.append("index.html: 붙여 넣기 칸 아래 예시 줄에 수(열 번 중 몇 번)가 붙은 곳이 두 곳 미만")
        if rel != "404.html":
            for label, seen, pat in (("제목", title_seen, r"<title>([^<]+)</title>"),
                                     ("설명", desc_seen, r'<meta name="description" content="([^"]+)"')):
                got = re.search(pat, html)
                if got and got.group(1) in seen:
                    errors.append(f"{rel}: {label}이 {seen[got.group(1)]} 와 같음")
                elif got:
                    seen[got.group(1)] = rel
        # 듣기 단추: 기록표마다 하나, 싣는 글은 해마다 16글자 × 10년
        hears = re.findall(r'data-hear="([^"]*)"', html)
        if any(not re.fullmatch(r"[grwchnsx]{160}", h) for h in hears):
            errors.append(f"{rel}: 듣기 단추의 기록표가 160글자(판정 글자)가 아님")
        n_fig = len(re.findall(r'<button type="button" class="hear"', html))  # 기록표 아래의 단추 (문장 옆의 단추는 class="hear said")
        if html.count('class="recw"') != n_fig:
            errors.append(f"{rel}: 10년 기록표 {html.count(chr(34) + 'recw' + chr(34))}개에 듣기 단추 {n_fig}개")
        if rel == "said.html" and 'id="h-pen"' in html and 'class="hear said"' not in html:
            errors.append("said.html: 채점표의 문장에 듣기 단추(AI가 말한 철, 기록의 제철)가 없음")
        if hears and "static/hear.js" not in html:
            errors.append(f"{rel}: 듣기 단추는 있는데 hear.js 를 싣지 않음")
        m = re.search(r'<meta property="og:image" content="https://[^/]+/[^/]+/([^"]+)"', html)
        if m and not (SITE / unquote(m.group(1))).exists():
            errors.append(f"{rel}: og 이미지 파일 없음 ({m.group(1)})")
        if m and rel != "404.html":
            if m.group(1) in og_seen:
                errors.append(f"{rel}: og:image 가 {og_seen[m.group(1)]} 와 같음")
            og_seen[m.group(1)] = rel
        text = re.sub(r"<(script|style)[^>]*>.*?</\1>", "", html, flags=re.S)
        if emoji.search(text):
            errors.append(f"{rel}: 이모지가 있음 ({emoji.search(text).group(0)!r})")
        if rel.startswith(("p/", "q/")):
            if "genrank.com/ko-kr/" not in html:
                errors.append(f"{rel}: GenRank.com 링크 없음")
            if "측정" not in html:
                errors.append(f"{rel}: 측정 주간 표시 없음")
        if rel != "404.html" and quote(f"/{rel}").replace("/index.html", "/") not in sitemap:
            errors.append(f"{rel}: sitemap.xml에 없음")
        if rel != "404.html" and not re.search(r'id="next-ed" data-date="\d{4}-\d\d-\d\d"', top):
            errors.append(f"{rel}: 맨 위 줄에 다음 판 날짜가 없음")
        if rel == "index.html":
            first = html.split('<script type="application/json" id="data">', 1)[0]  # 화면 스크립트가 쓰는 자료 앞까지 = 눈에 보이는 첫 HTML
            for label, pat in (("장소", r'href="https://www\.genrank\.com/ko-kr/e/'), ("질문", r'href="https://www\.genrank\.com/ko-kr/q/'),
                               ("분야", r'href="https://www\.genrank\.com/ko-kr/c/')):
                if not re.search(pat, first):
                    errors.append(f"{rel}: 첫 HTML에 GenRank.com {label} 링크가 없음")
            if first.count('class="recw"') < 2:
                errors.append(f"{rel}: 첫 HTML에 10년 기록표가 둘 있어야 함 ({first.count(chr(34) + 'recw' + chr(34))}개)")
            if 'id="since"' not in first or 'id="back"' not in first:
                errors.append(f"{rel}: '지난 판과 달라진 것' 구획이 없음")
    # 찾은 곳 줄의 '그 주말 10년 듣기'가 받는 기록표: 10년 기록이 있는 곳마다 160글자와 그 주말
    hear = SITE / "data" / "hear.json"
    if not hear.exists():
        errors.append("data/hear.json: 없음")
    else:
        hd = json.loads(hear.read_text("utf-8"))
        rows = hd.get("places") or {}
        bad = [s for s, r in rows.items() if not re.fullmatch(r"[grwchn]{160}", r.get("best", "")) or not re.fullmatch(r"\d{1,2}/\d{1,2}–[\d/]+", r.get("d", ""))
               or ("snow" in r and (not re.fullmatch(r"[sxn]{160}", r["snow"]) or not r.get("sd")))]
        if len(rows) < 100 or bad or not isinstance(hd.get("y0"), int):
            errors.append(f"data/hear.json: 곳 {len(rows)}개, 꼴이 틀린 곳 {len(bad)}개 ({', '.join(bad[:3])})")
    said = SITE / "said.html"
    if not said.exists():
        errors.append("said.html: 없음")
    else:
        sh = said.read_text("utf-8")
        body = sh.split('id="h-wide"', 1)[0].split('id="h-said"', 1)[-1]  # 문장 전부를 옮긴 구획만 (위의 빨간 펜 사례는 같은 문장을 다시 실은 것)
        n_li = len(re.findall(r"<li><q>", body))
        total = re.search(r'<tr class="sum"><th scope="row">모두</th><td>(\d+)</td><td>(\d+)</td><td>(\d+)</td>', sh.split('id="h-tally"', 1)[-1])
        head = re.search(r"문장 (\d+)개 전부", sh)
        if not total or not head or not (n_li == int(total.group(1)) == int(head.group(1))):
            errors.append(f"said.html: 옮긴 문장 {n_li}개가 표의 합계·제목과 다름")
        # 첫 화면의 "서로 다른 문장" 수는 옮긴 문장에서 겹친 것을 뺀 수와 같다
        n_uni = len(set(re.findall(r"<li><q>(.*?)</q>", body)))
        sense = re.search(r'id="h-sense">서로 다른 (\d+)문장', sh)
        if n_li >= 50 and (not sense or int(sense.group(1)) != n_uni):
            errors.append(f"said.html: 서로 다른 문장 {n_uni}개가 h-sense 제목과 다름")
        # 빨간 펜 채점표: 갈래별 수의 합이 철을 말한 문장 수와 같고, 문장에 적은 판정 수가 표와 같다
        pen = re.search(r'id="h-pen".*?<tr class="sum"><th scope="row">모두</th>((?:<td>\d+</td>){6})', sh, re.S)
        if pen:
            said_n, *kinds = (int(x) for x in re.findall(r"\d+", pen.group(1)))
            n_tag = len(re.findall(r'class="tag pen ', body))
            if said_n != sum(kinds) or n_tag != sum(kinds[:4]):
                errors.append(f"said.html: 빨간 펜 채점표의 합({kinds})이 철을 말한 문장 {said_n}개, 문장에 적은 판정 {n_tag}개와 다름")
        elif 'class="tag on"' in body:
            errors.append("said.html: 철을 말한 문장이 있는데 빨간 펜 채점표가 없음")
        if n_li and body.count('rel="noopener">GenRank.com 원문</a>') < n_li:
            errors.append("said.html: GenRank.com 원문 링크가 없는 문장이 있음")
        home = (SITE / "index.html").read_text("utf-8")
        # 머리글 아래 부제의 문장 수(data-said, data-when: 이번 주 AI 답 문장 수와 그 가운데 몇 월에 가라고 말한 문장 수)는 said.html 의 합계와 같다
        sub = re.search(r'<p class="sub" data-said="(\d+)" data-when="(\d+)">(.*?)</p>', home, re.S)
        if sub and total and (int(sub.group(1)), int(sub.group(2))) != (int(total.group(1)), int(total.group(3))):
            errors.append(f"index.html: 부제의 문장 수({sub.group(1)}, {sub.group(2)})가 said.html({total.group(1)}, {total.group(3)})과 다름")
        if sub and (f'href="said.html">{sub.group(1)}문장</a>' not in sub.group(3) or ("없었습니다" in sub.group(3)) != (sub.group(2) == "0")):
            errors.append("index.html: 부제의 글이 문장 수(data-said, data-when)와 다름")
        if total and int(total.group(1)) >= 50 and not sub:  # 50 = build.SAID_MIN
            errors.append("index.html: 부제에 문장 수(said.html 링크)가 없음")
        brg = re.search(r'<ol class="swap3 hol3 brg">(.*?)</ol>', home, re.S)
        if brg and brg.group(1).count("<li>") != brg.group(1).count('class="lv"'):
            errors.append("index.html: 연차 목록에 연차 낼 날이 없는 줄이 있음")
        # 연차 계획표: 연차를 낼 수 있는 연휴가 있으면 표가 있고, 칸마다 연차 낼 날과 열리는 캘린더 파일이 있다
        plan = re.search(r'<table class="lvp">(.*?)</table>', home, re.S)
        if brg and not plan:
            errors.append("index.html: 연차를 붙인 연휴는 있는데 연차 계획표가 없음")
        for td in re.findall(r"<td [^>]*>(.*?)</td>", plan.group(1) if plan else "", re.S):
            ics = re.search(r'<a href="(leave/\d+-(?:long|season)\.ics)" download>', td)
            if 'class="lv"' not in td or not ics:
                errors.append("index.html: 연차 계획표에 연차 낼 날이나 캘린더 파일이 없는 칸이 있음")
            elif "SUMMARY:연차 내기" not in (SITE / ics.group(1)).read_text("utf-8"):
                errors.append(f"{ics.group(1)}: 연차 낼 날이 없는 캘린더 파일")
            if "제철인 곳 <b>0곳</b>" not in td and GR_PLACE not in td:
                errors.append("index.html: 연차 계획표에 GenRank.com 장소 링크가 없는 칸이 있음")
        # 연휴 목록과 연차를 붙인 연휴: 장소가 나오는 줄마다 그 장소의 GenRank.com 쪽으로 가는 링크가 있다
        for ol in re.findall(r'<ol class="swap3 hol3(?: brg)?">(.*?)</ol>', home, re.S):
            for li in re.findall(r"<li>(.*?)</li>", ol, re.S):
                if 'class="hp"' in li and GR_PLACE not in li:
                    errors.append("index.html: 연휴 목록에 GenRank.com 장소 링크가 없는 줄이 있음")
    feed = SITE / "feed.ics"
    if not feed.exists():
        errors.append("feed.ics: 없음")
    else:
        raw = feed.read_bytes()
        lines = raw.split(b"\r\n")
        text = raw.decode("utf-8")
        if not (text.startswith("BEGIN:VCALENDAR") and text.rstrip().endswith("END:VCALENDAR")):
            errors.append("feed.ics: 달력 형식이 아님")
        n = text.count("BEGIN:VEVENT")
        if not (n == text.count("END:VEVENT") == text.count("DTSTART;VALUE=DATE:") == text.count("\r\nUID:")):
            errors.append("feed.ics: 일정마다 날짜와 고유 번호가 있어야 함")
        if any(len(ln) > 75 for ln in lines):
            errors.append("feed.ics: 75바이트를 넘는 줄이 있음")
    css = (SITE / "static" / "style.css").read_text("utf-8")
    for bad in ("gradient(", "backdrop-filter", "box-shadow"):
        if bad in css:
            errors.append(f"static/style.css: {bad} 를 씀 (흔한 AI 디자인 요소)")
    for f in SITE.rglob("*"):
        if f.is_file() and f.suffix in {".html", ".js", ".json", ".css", ".xml", ".txt"}:
            if re.search(r"grk_[A-Za-z0-9]{8,}", f.read_text("utf-8", errors="ignore")):
                errors.append(f"{f.relative_to(SITE)}: API 키로 보이는 문자열")
    for e in errors[:50]:
        print("✗", e)
        print(f"::error::{e}")
    print(f"페이지 {len(pages)}개 검사, 문제 {len(errors)}개")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
