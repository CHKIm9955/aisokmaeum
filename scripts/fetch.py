"""1단계: GenRank.com API에서 장소 분야의 질문·AI 답변·순위를 받아 data/genrank/ 에 저장한다.

받은 응답은 data/genrank/ 에 저장해 두고 쓴다(배포 사이에는 Actions 캐시로 넘긴다). 매일 06:00 KST 배포 때 /runs 를
한 번 물어, 새 측정 주가 나왔을 때만 전부 다시 받아 갱신하고 같은 주면 저장해 둔 응답을 그대로 쓴다(main()).
받지 못하면 지난번 응답으로 만들고 까닭을 status.json 에 남긴다(한도를 다 썼을 때는 화면에도 알린다).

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
import shutil
import sys
import time
from datetime import datetime, timedelta, timezone
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from model import THEMES  # noqa: E402

BASE = "https://www.genrank.com/api/v2"
OUT = Path(__file__).resolve().parent.parent / "data" / "genrank"


class QuotaExceeded(RuntimeError):
    """API 키의 요청 한도(하루 1,000건 등)를 다 씀. 한도가 다시 찰 때까지 몇 번을 물어도 같다."""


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
            kind = QuotaExceeded if e.code == 429 else RuntimeError
            raise kind(f"{path} → HTTP {e.code}: {body[:200]}") from e
        except urllib.error.URLError:
            if attempt < 4:
                time.sleep(5)
                continue
            raise
    raise RuntimeError(f"{path} 요청 실패")


def save(name, obj, out):
    (out / name).write_text(json.dumps(obj, ensure_ascii=False), "utf-8")


def fetch_all(out):
    save("runs.json", get("/runs", weeks=2), out)
    save("models.json", get("/models"), out)

    questions, rankings = {}, {}
    for theme, _, cat in THEMES:
        qs = get(f"/categories/{cat}/questions", limit=100).get("questions", [])
        # 전국 단위, 지금도 묻고 있는 질문만
        questions[theme] = [q for q in qs if not q.get("region_id") and q.get("status", "active") == "active"]
        rankings[theme] = get(f"/categories/{cat}/rankings", limit=50)
        print(f"{theme}: 질문 {len(questions[theme])}개")
    save("questions.json", questions, out)
    save("rankings.json", rankings, out)

    slugs = sorted({q["slug"] for qs in questions.values() for q in qs})
    results, missing = [], []
    for i in range(0, len(slugs), 50):
        part = get("/questions/results", slugs=",".join(slugs[i:i + 50]))
        results += part.get("results", [])
        missing += part.get("missing", [])
    save("results.json", results, out)
    print(f"질문 결과 {len(results)}개, 없음 {len(missing)}개")


def latest_week(runs):
    done = [r.get("week_start") for r in (runs or {}).get("runs", []) if r.get("status") == "completed"]
    return max(done) if done else None


def main():
    """새로 받은 자료가 다 모였을 때만 data/genrank/ 를 바꾼다.
    실패하면 지난번 자료(Actions 캐시)를 그대로 쓰고, 까닭(한도 초과 quota / 그 밖 error)을 status.json 에 남긴다.
    화면 안내는 한도를 다 썼을 때만 띄운다 (build.py stale_note)."""
    now = datetime.now(timezone(timedelta(hours=9))).isoformat(timespec="minutes")
    tmp = OUT.parent / "genrank.new"
    shutil.rmtree(tmp, ignore_errors=True)
    tmp.mkdir(parents=True)
    status_file = OUT.parent / "status.json"
    try:
        # 하루 1000회 한도를 아끼려고, 새 측정 주가 나왔을 때만 전부 다시 받는다 (/runs 1회)
        if (OUT / "results.json").exists() and (OUT / "runs.json").exists():
            old = latest_week(json.loads((OUT / "runs.json").read_text("utf-8")))
            new = latest_week(get("/runs", weeks=2))
            if old and old == new:
                shutil.rmtree(tmp, ignore_errors=True)
                status_file.write_text(json.dumps({"genrank": "fresh", "at": now, "week": new, "reused": True},
                                                  ensure_ascii=False), "utf-8")
                print(f"측정 주 {new} 그대로: 지난번 받은 자료를 씁니다.")
                return
        fetch_all(tmp)
    except Exception as e:  # noqa: BLE001 - 어떤 실패든 지난 자료로 버틴다
        msg = str(e).replace(os.environ.get("GENRANK_API_KEY") or "\0", "***")[:300]
        print(f"GenRank 수집 실패: {msg}")
        print(f"::warning title=GenRank 수집 실패::{msg}")  # Actions 요약에 남긴다
        shutil.rmtree(tmp, ignore_errors=True)
        if (OUT / "results.json").exists() or (OUT.parent / "prev_places.json").exists():
            status_file.write_text(json.dumps({"genrank": "stale", "at": now, "error": msg,
                                               "reason": "quota" if isinstance(e, QuotaExceeded) else "error"},
                                              ensure_ascii=False), "utf-8")
            print("지난번에 받은 GenRank 자료로 계속합니다.")
            return
        sys.exit(1)
    shutil.rmtree(OUT, ignore_errors=True)
    tmp.rename(OUT)
    status_file.write_text(json.dumps({"genrank": "fresh", "at": now}, ensure_ascii=False), "utf-8")


if __name__ == "__main__":
    main()
