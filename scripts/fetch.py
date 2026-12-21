"""GenRank.com API에서 카테고리·순위·모델별 언급 데이터를 받아 data/ 에 저장한다.

API 키는 환경변수 GENRANK_API_KEY 로만 받는다 (저장소에 올리지 않음).
호출 수를 아끼려고 카테고리 하나당 rankings + matrix 2회만 부른다.
"""
import json
import os
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

BASE = "https://www.genrank.com/api/v2"
DATA = Path(__file__).resolve().parent.parent / "data"
LANG = "ko"


def get(path, **params):
    key = os.environ.get("GENRANK_API_KEY")
    if not key:
        sys.exit("GENRANK_API_KEY 환경변수가 없습니다.")
    params.setdefault("language", LANG)
    url = f"{BASE}{path}?{urllib.parse.urlencode(params, doseq=True)}"
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {key}",
                                               "User-Agent": "aisokmaeum/1.0"})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                remaining = r.headers.get("X-RateLimit-Remaining")
                body = json.load(r)
                if remaining == "0":
                    time.sleep(6)
                return body
        except urllib.error.HTTPError as e:
            if e.code == 429:
                wait = int(e.headers.get("Retry-After") or 10)
                info = e.read().decode("utf-8", "replace")
                if "QUOTA_EXCEEDED" in info:
                    raise
                time.sleep(min(wait, 90))
                continue
            if e.code in (502, 503) and attempt < 3:
                time.sleep(5)
                continue
            raise
    raise RuntimeError(f"요청 실패: {path}")


def main():
    max_cats = int(os.environ.get("MAX_CATEGORIES", "120"))
    DATA.mkdir(exist_ok=True)
    (DATA / "cat").mkdir(exist_ok=True)

    models = get("/models")
    (DATA / "models.json").write_text(json.dumps(models, ensure_ascii=False), "utf-8")

    cats = get("/categories", limit=1000)
    (DATA / "categories.json").write_text(json.dumps(cats, ensure_ascii=False), "utf-8")

    # 질문·브랜드가 많은 전국 단위 카테고리부터 (지역 단위는 matrix가 없음)
    # 퀴즈가 재미있으려면 "치킨", "노트북"처럼 구체적인 하위 분야가 좋다.
    # 하위 분야(level 1 이상)를 질문 수 순으로 먼저, 넓은 상위 분야는 뒤에 둔다.
    pool = [c for c in cats.get("categories", [])
            if c.get("brands", 0) >= 4 and c.get("questions", 0) >= 1]
    pool.sort(key=lambda c: (min(c.get("level", 0), 1), c.get("questions", 0), c.get("brands", 0)),
              reverse=True)

    done = 0
    for c in pool:
        if done >= max_cats:
            break
        key = c["key"]
        out = DATA / "cat" / f"{key}.json"
        try:
            rankings = get(f"/categories/{key}/rankings", limit=20)
            matrix = get(f"/categories/{key}/matrix", limit=10)
        except urllib.error.HTTPError as e:
            print(f"skip {key}: HTTP {e.code}", file=sys.stderr)
            if e.code == 429:
                break
            continue
        out.write_text(json.dumps({"rankings": rankings, "matrix": matrix},
                                  ensure_ascii=False), "utf-8")
        done += 1
        print(f"[{done}/{max_cats}] {key}")
    print(f"완료: {done}개 카테고리")


if __name__ == "__main__":
    main()
