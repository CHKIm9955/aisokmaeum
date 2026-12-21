"""1단계: GenRank.com API에서 장소 분야의 질문·AI 답변·순위를 받아 data/genrank/ 에 저장한다.

쓰는 API (모두 GET, https://www.genrank.com/api/v2):
  /runs                              최근 측정 주
  /models                            질문한 AI 서비스 6곳
  /categories/{key}/questions        분야별 질문 목록
  /categories/{key}/rankings         분야별 주간 순위
  /questions/results?slugs=…         질문별 AI 답 원문·언급 장소·최근 4주 언급 횟수 (최대 50개씩)

API 키는 환경변수 GENRANK_API_KEY 로만 받는다. 저장소와 화면에는 키가 들어가지 않는다.
"""
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from model import THEMES  # noqa: E402

BASE = "https://www.genrank.com/api/v2"
OUT = Path(__file__).resolve().parent.parent / "data" / "genrank"


def get(path, **params):
    key = os.environ.get("GENRANK_API_KEY")
    if not key:
        sys.exit("GENRANK_API_KEY 환경변수가 없습니다.")
    params.setdefault("language", "ko")
    url = f"{BASE}{path}?{urllib.parse.urlencode(params)}"
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {key}",
                                               "User-Agent": "ai-weekend-weather/1.0"})
    for attempt in range(5):
        try:
            with urllib.request.urlopen(req, timeout=40) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", "replace")
            if e.code == 429 and "QUOTA_EXCEEDED" not in body:
                time.sleep(min(int(e.headers.get("Retry-After") or 10), 90))
                continue
            if e.code in (500, 502, 503, 504) and attempt < 4:
                time.sleep(5 * (attempt + 1))
                continue
            raise RuntimeError(f"{path} → HTTP {e.code}: {body[:200]}") from e
        except urllib.error.URLError:
            if attempt < 4:
                time.sleep(5)
                continue
            raise
    raise RuntimeError(f"{path} 요청 실패")


def save(name, obj):
    (OUT / name).write_text(json.dumps(obj, ensure_ascii=False), "utf-8")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    save("runs.json", get("/runs", weeks=2))
    save("models.json", get("/models"))

    questions, rankings = {}, {}
    for theme, _, cat in THEMES:
        qs = get(f"/categories/{cat}/questions", limit=100).get("questions", [])
        # 전국 단위, 지금도 묻고 있는 질문만
        questions[theme] = [q for q in qs if not q.get("region_id") and q.get("status", "active") == "active"]
        rankings[theme] = get(f"/categories/{cat}/rankings", limit=50)
        print(f"{theme}: 질문 {len(questions[theme])}개")
    save("questions.json", questions)
    save("rankings.json", rankings)

    slugs = sorted({q["slug"] for qs in questions.values() for q in qs})
    results, missing = [], []
    for i in range(0, len(slugs), 50):
        part = get("/questions/results", slugs=",".join(slugs[i:i + 50]))
        results += part.get("results", [])
        missing += part.get("missing", [])
    save("results.json", results)
    print(f"질문 결과 {len(results)}개, 없음 {len(missing)}개")


if __name__ == "__main__":
    main()
