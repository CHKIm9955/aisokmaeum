"""AI가 권한 국내 명소의 지은 해·연 해를 한국어 위키백과와 Wikidata에서 모아 본다(사람이 확인할 자료)."""
import json, re, time, urllib.parse, urllib.request
N = """국립중앙박물관|N서울타워|수원 화성|국립현대미술관|전주한옥마을|불국사|경복궁|북촌한옥마을|창덕궁|첨성대|감천문화마을|국립해양박물관|석굴암|대한민국역사박물관|국립경주박물관|대릉원|동궁과 월지|서울식물원|별마당 도서관|리움미술관|서울숲|종묘|국립과천과학관|안동 하회마을|서울시립미술관|낙산공원|동대문디자인플라자|국립중앙과학관|롯데월드타워|서울공예박물관|남이섬|해인사|롯데월드|더현대 서울|국립고궁박물관|국립어린이과학관|국립부여박물관|국립민속박물관|광안대교|전쟁기념관 (대한민국)|전쟁기념관|서울상상나라|경기전|경기도어린이박물관|세빛섬|남한산성|해운대블루라인파크|부산 그린레일웨이|순천만국가정원|송도센트럴파크|국립부산과학관|엘시티|예술의전당|빛의 시어터|아쿠아플라넷 제주|서대문자연사박물관|스타필드 코엑스몰|코엑스|광명동굴|북악스카이웨이|외도 보타니아|외도 (거제)|에코랜드|해동 용궁사|해동용궁사|경기도박물관|롯데월드몰|뮤지엄 산|국립제주박물관|서울역사박물관|국립항공박물관|국립공주박물관|오죽헌|양동마을|국립생태원|스페이스워크|한국민속촌|아침고요수목원|전주 전동성당|송도해상케이블카|부산에어크루즈|남산 케이블카|공산성|서울대공원|서울동물원|청계천|청계천 복원 사업|용두산공원|부산타워|독립기념관|서울어린이대공원|에버랜드|아르떼뮤지엄|만천하스카이워크|안성팜랜드|아모레퍼시픽미술관|부산현대미술관|병산서원|죽녹원|경의선숲길|화성행궁|광화문광장|남산골한옥마을|독일마을 (남해군)|남해독일마을|월정교|월영교|부석사|덕수궁|창경궁|화담숲|제주민속촌|한성백제박물관|부산박물관|국립수목원|63빌딩|광화문|반포대교|인사동|황리단길|제주올레|국립현대미술관 서울|자갈치시장|대구미술관|국립대구박물관|국립광주박물관|국립전주박물관|촉석루|익선동|국립한글박물관|아쿠아플라넷 일산|아쿠아플라넷 여수|코엑스 아쿠아리움|대관령양떼목장|흰여울문화마을|동피랑|여수해상케이블카|환구단|청와대|서울로7017|한국민속촌""".split("|")
def j(u):
    r = urllib.request.Request(u, headers={"User-Agent": "heritage-year-check/1.0"})
    for i in range(3):
        try: return json.load(urllib.request.urlopen(r, timeout=12))
        except Exception as e: err = e; time.sleep(1 + 2 * i)
    return {"err": str(err)}
Y = re.compile(r"1[0-9]{3}년|20[0-2][0-9]년|[3-9][0-9]{2}년")
K = re.compile("개관|개장|개원|개통|완공|준공|건립|설립|지어|지었|세워|세웠|중건|복원|재건|문을 열|열었|조성|창건|개방|이전|축조|소실|이건")
seen = set()
for n in N:
    if n in seen: continue
    seen.add(n)
    d = j("https://ko.wikipedia.org/w/api.php?" + urllib.parse.urlencode(dict(action="query", format="json", prop="extracts|pageprops", explaintext=1, redirects=1, titles=n)))
    if d.get("err"): print("ERR", n, d["err"]); continue
    pg = next(iter(d.get("query", {}).get("pages", {"x": {}}).values()))
    t = pg.get("extract") or ""; q = pg.get("pageprops", {}).get("wikibase_item")
    wd = []
    if q:
        e = j(f"https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=claims&ids={q}").get("entities", {}).get(q, {}).get("claims", {})
        for p in ("P571", "P1619", "P729", "P1249"):
            for c in e.get(p, []):
                v = c.get("mainsnak", {}).get("datavalue", {}).get("value", {})
                wd.append(p + ":" + str(v.get("time", ""))[:11])
    s = [x.strip() for x in re.split(r"(?<=다\.)\s+|\n+", t) if Y.search(x) and K.search(x)]
    print(f"## {n} → {pg.get('title')} {q} {wd} | " + " / ".join(x[:170] for x in s[:7]))
    time.sleep(0.3)
