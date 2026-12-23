"""API 키·인터넷 없이 화면을 만들어 보기 위한 예시 data/places.json 생성기.

실제 배포에서는 쓰지 않는다. 만든 화면에는 '예시 데이터' 띠가 붙는다.
"""
import json
import random
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
random.seed(3)
MODELS = ["ChatGPT", "네이버 AI 브리핑", "네이버 AI탭", "Claude", "Gemini", "구글 AI 개요"]
# (이름, 테마, 위도, 경도, 높이 m)
PLACES = [
    ("설악산", "mountain", 38.1194, 128.4656, 1690), ("한라산", "mountain", 33.3617, 126.5292, 1930),
    ("북한산", "mountain", 37.6586, 126.9779, 800), ("덕유산", "mountain", 35.8600, 127.7461, 1590),
    ("아차산", "mountain", 37.5703, 127.1036, 260), ("지리산", "mountain", 35.3369, 127.7306, 1880),
    ("태백산", "mountain", 37.0956, 128.9150, 1550), ("소백산", "mountain", 36.9572, 128.4847, 1420),
    ("내장산", "mountain", 35.4780, 126.8890, 640), ("치악산", "mountain", 37.3650, 128.0550, 1270),
    ("관악산", "mountain", 37.4430, 126.9640, 610), ("무등산", "mountain", 35.1340, 126.9890, 1150),
    ("해운대 해수욕장", "beach", 35.1587, 129.1604, 5), ("경포해변", "beach", 37.8055, 128.9083, 4),
    ("협재 해수욕장", "beach", 33.3940, 126.2397, 4), ("을왕리 해수욕장", "beach", 37.4471, 126.3726, 6),
    ("대천해수욕장", "beach", 36.3060, 126.5160, 5), ("함덕해수욕장", "beach", 33.5430, 126.6690, 4),
    ("울릉도", "island", 37.4844, 130.9057, 320), ("남이섬", "island", 37.7913, 127.5256, 50),
    ("거제도", "island", 34.8806, 128.6211, 60), ("우도", "island", 33.5060, 126.9530, 30),
    ("선유도", "island", 35.8130, 126.4110, 12), ("N서울타워", "sight", 37.5512, 126.9883, 240),
    ("경복궁", "sight", 37.5796, 126.9770, 40), ("감천문화마을", "sight", 35.0975, 129.0106, 110),
    ("전주한옥마을", "sight", 35.8150, 127.1530, 45), ("성산일출봉", "sight", 33.4580, 126.9420, 90),
    ("불국사", "heritage", 35.7900, 129.3320, 250), ("하회마을", "heritage", 36.5390, 128.5180, 90),
    ("수원화성", "heritage", 37.2870, 127.0140, 60), ("오대산 국립공원", "park", 37.7950, 128.5430, 1400),
    ("국립중앙박물관", "indoor", 37.5240, 126.9803, 20), ("국립현대미술관 서울", "indoor", 37.5787, 126.9800, 40),
    ("부산현대미술관", "indoor", 35.1092, 128.9420, 5), ("옐로스톤 국립공원", "park", 44.6, -110.5, 2400),
]
QS = {
    "mountain": [("winter-snow-mountains", "겨울 눈꽃 산행하기 좋은 산 어디야?"),
                 ("mountains-hiking-ko", "등산하기 가장 좋은 산은 어디인가?")],
    "beach": [("beaches-winter-ko", "겨울 바다 보러 가기 좋은 해변 추천해 줘")],
    "island": [("islands-weekend-ko", "주말에 다녀오기 좋은 섬 추천해 줘")],
    "sight": [("attractions-seoul-ko", "서울 관광 명소 추천해 줘")],
    "heritage": [("unesco-korea-ko", "한국의 유네스코 세계유산 추천해 줘")],
    "indoor": [("museums-best-ko", "가볼 만한 박물관 추천해 줘")],
    "park": [("parks-world-ko", "세계에서 가장 아름다운 국립공원은?")],
}


def mock_photo(i, name):
    """예시 화면용 단색 그림 (실제 사진 아님). site/mock/ 에 복사된다."""
    from PIL import Image, ImageDraw
    out = ROOT / "data" / "mock"
    out.mkdir(parents=True, exist_ok=True)
    hues = [(96, 124, 104), (70, 104, 136), (150, 120, 84), (120, 92, 110), (84, 120, 120)]
    im = Image.new("RGB", (480, 320), hues[i % len(hues)])
    d = ImageDraw.Draw(im)
    d.polygon([(0, 320), (160, 140), (260, 230), (360, 110), (480, 320)], fill=tuple(c // 2 for c in hues[i % len(hues)]))
    f = out / f"p{i}.jpg"
    im.save(f, quality=80)
    return f"mock/p{i}.jpg"


# 예시 문장: 철을 말하지 않은 것, 철만 말한 것, 볼거리의 철을 말한 것, 눈꽃을 말한 것을 섞어 빨간 펜 판정이 갈래마다 나오게 한다
SAY = ["{name}은(는) 사계절 내내 많은 사람이 찾는 곳으로, 특히 이맘때 풍경이 아름답습니다.",
       "여름에는 {name}을(를) 추천합니다.",
       "가을에 걷기 좋은 {name}.",
       "{name}은(는) 겨울 눈꽃과 상고대로 유명합니다.",
       "봄 벚꽃이 피면 {name}이(가) 좋습니다."]


def main():
    today = date.today()
    places = []
    for name, theme, lat, lng, elev in PLACES:
        n_ai = random.randint(1, 6)
        models = {m: {"mentions": random.randint(1, 4) if i < n_ai else 0, "trials": 4}
                  for i, m in enumerate(random.sample(MODELS, 6))}
        qs = [{"slug": s, "text": t, "models": [m for m, v in models.items() if v["mentions"]],
               "snow": "눈" in t} for s, t in QS[theme]]
        days = []
        for k in range(-3, 8):
            d = today + timedelta(days=k)
            code = random.choice([0, 1, 2, 3, 3, 61, 63, 71, 73, 0])
            snow = round(random.uniform(1, 6), 1) if code in (71, 73) else 0
            days.append({"date": d.isoformat(), "code": code, "pop": random.choice([0, 10, 20, 60, 80]),
                         "tmax": random.randint(-6, 8), "tmin": random.randint(-14, 0),
                         "wind": random.randint(5, 50), "snow": snow})
        korea = 33 <= lat <= 39
        photo = None
        if len(places) % 3 != 2:  # 셋 중 하나는 사진 없음(빈 상태 확인용)
            photo = {"src": mock_photo(len(places), name), "w": 480, "h": 320, "page": "https://commons.wikimedia.org/",
                     "license": "CC BY-SA 4.0", "license_url": "https://creativecommons.org/licenses/by-sa/4.0",
                     "artist": "예시 촬영자"}
        places.append({
            "slug": name, "id": name, "name": name, "themes": [theme], "models": models, "photo": photo,
            "questions": qs, "ai_count": n_ai, "mentions": sum(v["mentions"] for v in models.values()),
            "snow_question": any(q["snow"] for q in qs),
            "quotes": [{"model": qs[0]["models"][0] if qs[0]["models"] else MODELS[0],
                        "text": SAY[len(places) % len(SAY)].format(name=name),
                        "question": qs[0]["text"], "question_slug": qs[0]["slug"], "week": "2026-12-13"}],
            "rank": {theme: {"rank": random.randint(1, 20), "prev": random.randint(1, 20)}},
            "lat": lat, "lng": lng, "elev": elev, "korea": korea, "days": days if korea else [],
            "wikidata": "Q0"})
    themes = [("mountain", "산", "places-travel-mountains"), ("beach", "바다", "places-travel-beaches"),
              ("island", "섬", "places-travel-islands"), ("park", "국립공원", "places-travel-parks"),
              ("sight", "명소", "places-travel-attractions"), ("heritage", "유산", "places-travel-unesco"),
              ("indoor", "실내", "places-cultural")]
    meta = {"built_at": datetime.now(timezone(timedelta(hours=9))).isoformat(timespec="minutes"),
            "week": "2026-12-13", "models": MODELS, "mock": True,
            "themes": [{"key": k, "name": n, "category": c,
                        "questions": [{"slug": s, "text": t} for s, t in QS.get(k, [])]} for k, n, c in themes],
            "category_of": {k: c for k, _, c in themes}}
    (ROOT / "data").mkdir(exist_ok=True)
    (ROOT / "data" / "places.json").write_text(json.dumps({"meta": meta, "places": places},
                                                           ensure_ascii=False), "utf-8")
    print("예시 데이터:", len(places), "곳")


if __name__ == "__main__":
    main()
