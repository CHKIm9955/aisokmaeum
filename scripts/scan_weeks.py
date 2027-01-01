"""지난 주들의 답도 받을 수 있는지 확인한다(요청 몇 번)."""
import sys, re, json
sys.path.insert(0, "scripts")
from fetch import get
S = "cultural-landmarks-must-see-destinations-ko,landmarks-must-see-travelers-ko,travel-attractions-best-general,travel-attractions-best-general-3,travel-unesco-best-general,travel-unesco-best-general-2,unesco-world-heritage-sites-visit-ko,attractions-families-ko,educational-attractions-families-ko"
for p in ({"week": "2026-12-20"}, {"week_start": "2026-12-20"}, {"week": "2026-12-06"}):
    try:
        d = get("/questions/results", slugs=S, **p)
        print(p, [k for k in d], json.dumps(d.get("meta"), ensure_ascii=False)[:600])
        for r in d.get("results", []):
            print("  ", r["question"]["slug"], r["week_start"], [x["week_start"] for x in r["responses"]][:6], sum("경복궁" in (x.get("response_text") or "") for x in r["responses"]))
    except Exception as e:
        print(p, "실패", str(e)[:400])
