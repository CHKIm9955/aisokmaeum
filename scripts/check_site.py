"""만든 site/ 를 배포 전에 검사한다. 하나라도 어기면 배포를 멈춘다.

- 쪽마다 <title>·설명·공유 그림·주소(canonical)가 있고 서로 다름, JSON-LD 가 읽힘, noindex 없음, sitemap 에 모두 들어 있음
- 쪽마다 맨 위 줄에 "출처: GenRank.com" (첫 HTML 5,000자 안), 데이터 옆에 GenRank.com 링크
- 첫 화면: 답 첫 문장·이름 링크·센 수가 스크립트 없이 온 HTML 에 있고, 적힌 수가 자료로 다시 센 수와 같음
- 해가 있는 장소는 모두 근거 링크가 있음, 사이트 안 링크가 모두 열림
- 키 모양(grk_) 없음, style.css 에 그라데이션·유리 효과·그림자 없음, 이모지 없음
"""
import json
import re
import sys
from pathlib import Path
from urllib.parse import unquote

import letters as L

SITE = Path(__file__).resolve().parent.parent / "site"
EMOJI = re.compile("[\U0001F300-\U0001FAFF\u2600-\u26FF\u2705\u2714\u274C\u2B50]")


def main():
    bad, seen = [], {"title": {}, "description": {}, "og": {}}
    pages = sorted(SITE.rglob("*.html"))
    sitemap = (SITE / "sitemap.xml").read_text("utf-8")
    for f in pages:
        rel, h = f.relative_to(SITE).as_posix(), f.read_text("utf-8")
        got = {"title": re.search(r"<title>([^<]{4,})</title>", h), "description": re.search(r'<meta name="description" content="([^"]{10,})"', h),
               "og": re.search(r'<meta property="og:image" content="https://[^"]+?/(og/[^"]+)"', h), "canonical": re.search(r'<link rel="canonical" href="(https://[^"]+)"', h)}
        bad += [f"{rel}: {k} 없음" for k, v in got.items() if not v]
        if rel != "404.html":
            for k in seen:
                if got[k] and seen[k].setdefault(got[k][1], rel) != rel:
                    bad.append(f"{rel}: {k} 이(가) {seen[k][got[k][1]]} 와 같음")
            if got["canonical"] and f"<loc>{got['canonical'][1]}</loc>" not in sitemap:
                bad.append(f"{rel}: sitemap 에 없음")
        if got["og"] and not (SITE / got["og"][1]).exists():
            bad.append(f"{rel}: 공유 그림 파일 없음")
        try:
            json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>', h, re.S)[1].replace("<\\/", "</"))["@type"]
        except (TypeError, ValueError, KeyError):
            bad.append(f"{rel}: JSON-LD 없음")
        top = re.sub(r"<[^>]+>", "", h[:5000].split("</head>")[-1].split("<main")[0])
        if "출처: GenRank.com" not in top:
            bad.append(f"{rel}: 첫 5,000자 안 맨 위에 출처 없음")
        if "noindex" in h or "grk_" in h:
            bad.append(f"{rel}: noindex 또는 키 모양")
        if EMOJI.search(h):
            bad.append(f"{rel}: 이모지 {EMOJI.search(h)[0]}")
        for u in re.findall(r'(?:href|src)="([^"#?]+)[^"]*"', h):
            if not re.match(r"[a-z]+:", u) and not (f.parent / unquote(u)).exists():
                bad.append(f"{rel}: 끊긴 링크 {u}")
        if rel[:2] in ("p/", "q/") and 'href="https://www.genrank.com/ko-kr/q/' not in h:
            bad.append(f"{rel}: GenRank.com 원문 링크 없음")

    home = (SITE / "index.html").read_text("utf-8")
    q, a, sent = L.headline(L.load(), 1965)
    here, gone, moved, n = L.tally(a["places"], 1965)
    text = re.sub(r"<[^>]+>", "", home)
    if home.find('data-scope="first"') < 0 or home.find('id="cnt"') > 4900:
        bad.append(f"첫 화면: 편지와 수가 첫 5,000자 안에 없음 ({home.find('id=' + chr(34) + 'cnt')})")
    y0 = min(d["year"] for d in a["places"])
    want = [f"AI가 권한 {n}곳이 1965년생", f"(아직 없었음 {gone}, 다른 자리나 다른 쓰임 {moved})"] if here == 0 else [f"이 답의 {n}곳 중"]
    if here == 0 and L.tally(a["places"], y0 - 1)[0]:
        bad.append(f"첫 화면: {y0 - 1}년에 남는 곳이 있음")
    if any(w not in text for w in want) or (here == 0 and f"{y0 - 1}년생으로 돌려도 한 곳도" not in text):
        bad.append("첫 화면: 적힌 수가 다시 센 수와 다름")
    if sent[:20] not in text:
        bad.append("첫 화면: 답의 첫 문장이 원문과 다름")
    for d in L.born():
        if d["kind"] != "nature" and not str(d.get("src", "")).startswith("http"):
            bad.append(f"born.json: {d['name']} 근거 링크 없음")
    css = (SITE / "style.css").read_text("utf-8")
    bad += [f"style.css: {w}" for w in ("gradient(", "backdrop-filter", "box-shadow", "text-shadow") if w in css]
    for f in SITE.rglob("*"):
        if f.suffix in (".js", ".json", ".xml", ".txt") and "grk_" in f.read_text("utf-8"):
            bad.append(f"{f.name}: 키 모양")
    print("\n".join(bad[:40]) if bad else f"쪽 {len(pages)}개 검사 통과")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
