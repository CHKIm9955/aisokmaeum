"""GenRank 답 원문(Actions 캐시)에서 유산·궁궐 답만 골라 센다. 키는 쓰지 않는다."""
import json, re, sys
from collections import Counter, defaultdict
from pathlib import Path
R = json.loads(Path("data/genrank/results.json").read_text("utf-8"))
print("runs", Path("data/genrank/runs.json").read_text("utf-8")[:400])
r0 = R[0]
print("keys", list(r0), json.dumps(r0, ensure_ascii=False)[:1500])
def walk(r):
    for k in ("answers", "responses", "results", "model_results", "models"):
        if isinstance(r.get(k), list): return k, r[k]
    return None, []
k, a = walk(r0); print("answers key", k, list(a[0]) if a else None)
P = "경복궁 창덕궁 창경궁 덕수궁 경희궁 종묘 숭례문 광화문 북촌 불국사 석굴암 첨성대 대릉원 동궁과 월지|안압지 월정교 황룡사 분황사 수원화성|수원 화성|화성행궁 남한산성 해인사 전주 한옥마을|전주한옥마을 경기전 하회마을 양동마을 부석사 공산성 촉석루 오죽헌 광한루 황리단길".replace("동궁과 월지","동궁과_월지").replace("수원 화성","수원_화성").replace("전주 한옥마을","전주_한옥마을").split()
P = [p.replace("_", " ") for p in P]
B = "흥례문 근정문 근정전 사정전 수정전 경회루 강녕전 교태전 자경전 향원정 건청궁 집옥재 태원전 소주방 동궁 자선당 비현각 계조당 흥복전 돈화문 금천교 진선문 인정전 선정전 희정당 대조전 낙선재 부용정 후원|비원 대웅전 극락전 무설전 비로전 관음전 다보탑 석가탑|삼층석탑 장안문 팔달문 창룡문 화서문 방화수류정 공심돈 화성행궁 연무대 수어장대 행궁 장경판전 정전 영녕전 안채 충효당 양진당 만송정 부용대 무량수전 안양루 경기전 전동성당 오목대 월대".split()
RE = re.compile("복원|재건|중건|다시 지|새로 지|불타|불에 타|소실|헐|훼손|훼철|일제|콘크리트|19[0-9][0-9]년|20[0-2][0-9]년")
n = 0; S = defaultdict(lambda: [0, 0, Counter(), Counter(), set(), set()]); ctx = []; qs = Counter(); bm = Counter()
for r in R:
    _, aa = walk(r)
    q = r.get("question") or r.get("text") or r.get("slug")
    q = q if isinstance(q, str) else json.dumps(q, ensure_ascii=False)[:200]
    for x in aa:
        t = next((x[c] for c in ("answer", "text", "response", "content", "answer_text", "response_text", "raw") if isinstance(x.get(c), str)), "")
        m = str(x.get("model") or x.get("model_key") or x.get("name") or x.get("service"))
        if not t: continue
        n += 1
        hit = False
        for p in P:
            if re.search(p, t):
                hit = True; s = S[p]; s[0] += 1; s[2][m] += 1; s[4].add(q)
                ws = [t[max(0, y.start() - 50):y.end() + 130] for y in re.finditer(p, t)]
                for w in ws:
                    if RE.search(w):
                        s[1] += 1; s[3][m] += 1; ctx.append((p, m, q[:60], re.sub(r"\s+", " ", w))); break
        if hit: qs[q[:80]] += 1
        for b in B:
            if re.search(b, t): bm[b] += 1
print("답", n, "질문", len(R))
for p, s in sorted(S.items(), key=lambda z: -z[1][0]): print(p, "답", s[0], "AI", len(s[2]), dict(s[2]), "질문", len(s[4]), "연도·복원 낱말 곁", s[1])
print("건물 이름", bm.most_common())
print("질문들", len(qs)); [print(" ", c, q) for q, c in qs.most_common(60)]
print("=== 곁 글"); [print("|".join(c)) for c in ctx[:400]]
print("=== 전체 답")
import html
T = "경복궁|창덕궁|불국사|석굴암|월지|안압지|월정교|수원화성|수원 화성|화성행궁|종묘|첨성대|대릉원|하회|한옥마을|경기전|남한산성|해인사|부석사|공산성|덕수궁|창경궁|양동마을|오죽헌"
k = 0
for r in R:
    for x in r["responses"]:
        t = x.get("response_text") or ""
        if re.search(T, t):
            k += 1
            ls = [l.strip() for l in re.split(r"\n+|(?<=[.!?요다])\s+(?=[가-힣A-Z*])", t) if re.search(T, l)]
            print(f"@@{k}|{r['question']['slug']}|{r['question']['text']}|{x['model_id']}|" + " ⏎ ".join(s[:160] for s in ls)[:900])
print("편", k)
