"""만든 사이트를 배포 전에 검사한다. 하나라도 어기면 배포를 멈춘다.

- 모든 HTML: <title>, meta description, canonical, og:image(파일 존재), noindex 없음
- 장소·질문 페이지: GenRank.com 링크와 측정 주간 표시
- 사이트 어디에도 API 키 모양(grk_)이 없음
- sitemap.xml에 모든 페이지가 들어 있음
"""
import re
from urllib.parse import quote, unquote
import sys
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent / "site"


def main() -> int:
    errors: list[str] = []
    pages = sorted(SITE.rglob("*.html"))
    if not pages:
        print("site/ 에 HTML이 없습니다. build.py를 먼저 실행하세요.")
        return 1
    sitemap = (SITE / "sitemap.xml").read_text("utf-8")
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
        m = re.search(r'<meta property="og:image" content="https://[^/]+/[^/]+/([^"]+)"', html)
        if m and not (SITE / unquote(m.group(1))).exists():
            errors.append(f"{rel}: og 이미지 파일 없음 ({m.group(1)})")
        if rel.startswith(("p/", "q/")):
            if "genrank.com/ko-kr/" not in html:
                errors.append(f"{rel}: GenRank.com 링크 없음")
            if "측정" not in html:
                errors.append(f"{rel}: 측정 주간 표시 없음")
        if rel != "404.html" and quote(f"/{rel}").replace("/index.html", "/") not in sitemap:
            errors.append(f"{rel}: sitemap.xml에 없음")
    for f in SITE.rglob("*"):
        if f.is_file() and f.suffix in {".html", ".js", ".json", ".css", ".xml", ".txt"}:
            if re.search(r"grk_[A-Za-z0-9]{8,}", f.read_text("utf-8", errors="ignore")):
                errors.append(f"{f.relative_to(SITE)}: API 키로 보이는 문자열")
    for e in errors[:50]:
        print("✗", e)
    print(f"페이지 {len(pages)}개 검사, 문제 {len(errors)}개")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
