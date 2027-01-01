"""AI가 권한 국내 명소의 지은 해·연 해를 한국어 위키백과와 Wikidata에서 모아 본다(사람이 확인할 자료)."""
import json, re, time, urllib.parse, urllib.request
N = """불국사|경복궁|북촌한옥마을|창덕궁|첨성대|대릉원|경주 동궁과 월지|서울식물원|별마당 도서관|리움미술관|서울숲|동대문디자인플라자|국립중앙과학관|롯데월드타워|서울공예박물관|남이섬|국립민속박물관|광안대교|전쟁기념관|서울상상나라|경기전|국립부산과학관|엘시티|예술의전당|아쿠아플라넷 제주|외도 (거제시)|외도보타니아|에코랜드|해동용궁사|경기도박물관|국립공주박물관|오죽헌|경주 양동마을|국립생태원|한국민속촌|서울대공원|청계천|용두산공원|부산타워|백남준아트센터|아모레퍼시픽미술관|부산현대미술관|병산서원|죽녹원|경의선숲길|화성행궁|덕수궁|창경궁|인사동|황리단길|제주올레|국립한글박물관|아쿠아플라넷 일산|아쿠아플라넷 여수|북서울미술관|대전 오월드|대전오월드|레고랜드 코리아 리조트|고수동굴|충주호|충주댐|국립춘천박물관|목포자연사박물관|국립세계문자박물관|삼성화재교통박물관|국립태권도박물관|태권도원|오디움|국립농업박물관|국립기상박물관|철도박물관|국립진주박물관|한국은행 화폐박물관|세종문화회관|세화미술관|롯데뮤지엄|광장시장|인천어린이과학관|서울시립과학관|세미원|용평리조트|하이원리조트|권금성|설악케이블카|엑스포과학공원|한밭수목원|통영케이블카|한려수도조망케이블카|속초시 아바이마을|아바이마을|정동심곡바다부채길|무릉별유천지|롯데월드 어드벤처 부산|스타필드 하남|스타필드 수원|벡스코|스누피가든|반포대교|여의도한강공원|반포한강공원|석촌호수|용산아이파크몰|IFC 서울|하이커 그라운드|타임스퀘어 (서울)|삼일교|청계광장|송도 센트럴파크|별마로천문대|더베이 101|새연교|해인사 장경판전|영주 부석사|여수해양공원|이순신광장|이사부길|조선왕릉|관방제림|단양강 잔도|팔각정 (서울)|그라운드시소|포항 스페이스워크|국립민속박물관 파주관|서울우리소리박물관|우리옛돌박물관|해남공룡박물관|국립어린이박물관|롯데월드 아쿠아리움|코엑스 아쿠아리움|행리단길|소록대교|청풍호반케이블카|삼악산 호수케이블카|활옥동굴|간절곶|호미곶|송파책박물관|시몬스 테라스|퐁피두센터 한화|창원과학체험관|전주 남부시장|인제 원대리 자작나무숲|부산 송도해수욕장|안목해변""".split("|")
def j(u):
    r = urllib.request.Request(u, headers={"User-Agent": "heritage-year-check/1.0"})
    for i in range(3):
        try: return json.load(urllib.request.urlopen(r, timeout=12))
        except Exception as e: err = e; time.sleep(6 + 10 * i)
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
    time.sleep(2.2)
