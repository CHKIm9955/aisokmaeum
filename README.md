# AI 추천 여행지, 제철 주말은 따로 있습니다

**https://chkim9955.github.io/aisokmaeum/** · 시연 영상: https://youtu.be/iBYAp-QElMY

AI에게 여행지를 물으면 **어디**인지는 말해 주지만 **언제**인지는 말해 주지 않습니다. 이번 주 AI 답에서 야외 여행지를 소개한 216문장 가운데 몇 월인지 말한 문장은 하나도 없습니다.
이 사이트는 [GenRank.com](https://www.genrank.com/ko-kr)이 매주 AI 6곳에 물어 모은 국내 여행지 466곳마다 **제철 주말**을 찾습니다. 제철 주말은 지난 10년의 실제 날씨(기상관측소 48곳, 2015~2024년 3,653일)에서 그곳에 좋은 날이 가장 많았던 주말입니다.

1. **AI 답 붙여 넣기.** 받은 답을 붙여 넣으면 글에 나온 여행지마다 제철 주말이 날짜로 붙습니다. 글은 기기 밖으로 나가지 않습니다.
2. **1년 여행 달력.** 담은 곳은 그 달에, 나머지 달은 그 달이 제철인 AI 추천지로 채웁니다. 캘린더 파일(.ics)과 링크로 내보냅니다.
3. **이번 주 제철 소식.** 매주 월요일 새 주말판에 이번 주말이 제철인 곳과 4주 안에 제철을 맞는 곳이 올라옵니다.
4. **떠나기 전 확인.** 장소 페이지와 [이번 주말 판](https://chkim9955.github.io/aisokmaeum/weekend.html)에서 그 주말의 실제 예보로 다시 보고, 예보가 나쁘면 가까운 대신 갈 곳을 붙입니다.

## 실행 방법

Python 3.12 이상. 외부 패키지는 공유 그림을 그리는 Pillow 하나입니다.

```bash
git clone https://github.com/CHKIm9955/aisokmaeum && cd aisokmaeum
pip install pillow
export GENRANK_API_KEY=발급받은_키     # GenRank.com 계정에서 발급
python scripts/fetch.py               # 1. GenRank.com API 응답을 data/genrank/ 에 저장
python scripts/enrich.py              # 2. 좌표와 주말 예보를 붙여 data/places.json
python scripts/build.py               # 3. 10년 기록으로 제철 주말을 세어 site/ 에 정적 사이트 생성
python scripts/check_site.py          # 4. 배포 전 검사
python -m http.server -d site 8000    # 5. http://localhost:8000 에서 확인
python -m unittest discover tests     # 규칙 테스트 106개
```

키 없이 화면만 보려면 1·2번 대신 `python scripts/mock.py`(예시 데이터). 배포는 `.github/workflows/deploy.yml`이 매일 06:00와 금요일 17:00(KST)에 같은 순서로 돌려 GitHub Pages에 올립니다. 키는 저장소 Secret `GENRANK_API_KEY`에만 있고 브라우저로 가는 파일에는 없습니다.

## 쓴 GenRank.com API 경로

모두 `GET https://www.genrank.com/api/v2`, `language=ko` (`scripts/fetch.py`)

| 경로 | 쓰는 곳 |
|---|---|
| `/runs` | 측정 주. 새 주가 나왔을 때만 아래를 다시 받고, 아니면 저장해 둔 응답을 씀 |
| `/models` | 질문한 AI 6곳의 이름 |
| `/categories/{key}/questions` | 장소 분야 7개(산, 해변, 섬, 국립공원, 관광 명소, 유네스코 유산, 문화 명소)의 질문 |
| `/categories/{key}/rankings` | 분야별 주간 순위 |
| `/questions/results?slugs=…` | AI 답 원문, 답에 나온 장소, 최근 4주 AI별 추천 횟수. "AI 5/6 추천", 인용문, 붙여 넣기 예시가 여기서 나옴 |

모든 화면 맨 위에 "출처: GenRank.com"과 측정 주를 적고, 데이터가 나오는 자리마다 GenRank.com의 해당 페이지(`/ko-kr/e/…` 장소, `/ko-kr/q/…` 질문, `/ko-kr/c/…` 분야)로 링크합니다.

## 빈 결과, 느린 응답, API 오류를 화면에서 알리는 곳

안내 문구 28개는 `scripts/notices.py` 한 파일에 `empty`·`slow`·`error`로 나뉘어 있습니다. 빌드가 이 문구를 첫 HTML에 쓰고 `static/notices.js`로도 내보내, 화면 스크립트가 같은 문구를 씁니다.

| 상황 | 화면에 나오는 것 | 코드 |
|---|---|---|
| **빈 결과** | 붙여 넣은 글: "아는 여행지를 찾지 못했어요. … '설악산', '경포해변'처럼 이름을 적어 보세요." 달력: "이 거리 안에는 3월이 제철인 야외 추천지가 없습니다." 제철 소식: "이번 주말이 제철인 AI 추천지는 없습니다. 아래에서 곧 제철을 맞는 곳을 보세요." 이번 주말 판: "조건에 맞는 곳이 없어요."와 `150km까지 넓히기` 버튼 | `calendar.js` `look()`·`render()`, `build.py` `news_section()`, `app.js` `render()` |
| **느린 응답** | 지도 그림이 8초 넘게 안 오면 "지도 그림이 늦게 오고 있어요." 예보가 36시간 넘게 그대로면 "예보가 … 기준이라 오래됐어요. 실제 날씨와 다를 수 있습니다." | `app.js` `baseMap()` |
| **API 오류** | GenRank.com이 한도 초과(HTTP 429)로 답하지 않으면 지난 측정 자료로 배포하고 "오늘 쓸 수 있는 GenRank API 요청을 다 써서, 지난번 받은 … 주 측정 자료를 보여 드립니다."를 띄웁니다. 서버 오류와 시간 초과는 5번까지 다시 묻습니다. | `fetch.py` `get()`·`QuotaExceeded`, `build.py` `stale_note()` |
| 그 밖의 오류 | 데이터·지도·위치·저장·받은 달력: "위치 권한이 꺼져 있어요. 출발 도시를 골라 주세요."처럼 다음 할 일을 적음 | `notices.py` `error` 10개 |

스크립트가 꺼져 있어도 첫 HTML에 서울 기준 열두 달 달력과 이번 주 제철 소식이 들어 있습니다.

## 휴대폰 화면: 코드와 잰 값

색, 글꼴, 치수는 `static/style.css` 맨 위에서 정하고 휴대폰 값은 바로 아래 `@media`에서 바꿉니다. 이 구획은 모든 쪽의 첫 HTML `<style>`에도 들어갑니다(`build.py` `critical_css()`).

```css
:root{ --paper:#f4f1e8; --ink:#1c1b18; --good:#2f6b4f; --meh:#84600f; --bad:#b4432d; --snow:#3d6788;
  --body:16px; --h1:clamp(1.55rem,4.6vw,2.35rem); --mast-dir:row; --cm-cols:52px 96px minmax(0,1fr) }
/* 휴대폰(600px 아래): 본문 15px, 머리기사 22.7px, 제호와 메뉴는 두 줄, 달력 한 줄은 [달 34px | 사진 72px | 내용] */
@media (max-width:600px){
  :root{ --body:15px; --h1:1.42rem; --mast-dir:column; --cm-cols:34px 72px minmax(0,1fr) }
}
```

배포마다 `demo/mobile_check.js`가 360×740 화면으로 9쪽을 열어 잰 값을 공개하고([mobile-check.json](https://chkim9955.github.io/aisokmaeum/screens/mobile-check.json)), 어긋난 곳이 있으면 배포 기록에 경고를 남깁니다. 12/22 배포는 9쪽 모두 가로 넘침 0px, 가장 작은 글자 12px, 누르는 곳 24×35px 이상, 명암비 4.9:1 이상입니다.

## 쪽마다 다른 주소, 제목, 설명, 공유 그림

정적 HTML 1,835쪽(장소 1,783, 질문 30, 달 12, 테마 7, 첫 화면, 이번 주말 판, 만든 방법)입니다. 쪽 종류마다 주소·제목·공유 그림을 정한 표가 `scripts/build.py` 맨 위에 있고, 설명은 쪽을 만드는 함수가 그 쪽 내용으로 씁니다.

```python
PAGES = {
    # 종류       주소              제목                                               공유 그림
    "home":     ("",              "{site} | AI 답에 날짜를 붙이는 {cal}",               "og/index.png"),
    "place":    ("p/{id}.html",   "{name} {what} | {site}",                           "og/p/{id}.png"),
    "month":    ("m/{id}.html",   "{id}월에 가기 좋은 AI 추천 여행지 {n}곳 | {site}",    "og/m/{id}.png"),
    "question": ("q/{id}.html",   "“{name}” AI 답 속 여행지의 제철 주말 | {site}",       "og/q/{id}.png"),
    "theme":    ("t/{id}.html",   "AI 추천 {name} {n}곳, {what} | {site}",             "og/t/{id}.png"),
    "weekend":  ("weekend.html",  "이번 주말에 떠난다면: {day} 예보로 다시 본 AI 추천지 | {site}", "og/weekend.png"),
    "about":    ("about.html",    "만든 방법 | {site}",                                "og/about.png"),
}
```

제목·설명·canonical·공유 그림(그 쪽 내용으로 그린 1200×630, `scripts/og.py`)·구조화 데이터(JSON-LD) 가운데 하나라도 빠지거나 두 쪽이 같은 제목·설명·그림을 쓰면 `check_site.py`가 배포를 멈춥니다. 12/22 배포에서 나온 [`/p/설악산.html`](https://chkim9955.github.io/aisokmaeum/p/%EC%84%A4%EC%95%85%EC%82%B0.html)의 `<head>`:

```html
<title>설악산 가기 좋은 시기와 이번 주말 날씨 | AI 추천 여행지, 제철 주말은 따로 있습니다</title>
<meta name="description" content="설악산: AI 6곳 중 6곳이 추천. 제철 주말은 5/29–30 (지난 10년 산행하기 좋은 날 78%). 이번 주말 예보 토 구름 조금 / 일 흐림, 눈 조금. AI 답 원문과 8일 예보.">
<link rel="canonical" href="https://chkim9955.github.io/aisokmaeum/p/%EC%84%A4%EC%95%85%EC%82%B0.html">
<meta property="og:image" content="https://chkim9955.github.io/aisokmaeum/og/p/%EC%84%A4%EC%95%85%EC%82%B0.png">
<script type="application/ld+json">{"@context": "https://schema.org", "@type": "TouristAttraction", "name": "설악산", "url": "…/p/%EC%84%A4%EC%95%85%EC%82%B0.html", "description": "…",
  "sameAs": ["https://www.genrank.com/ko-kr/e/%EC%84%A4%EC%95%85%EC%82%B0"], "geo": {"@type": "GeoCoordinates", "latitude": 38.11887, "longitude": 128.46722}}</script>
```

구조화 데이터는 쪽 종류에 맞춰 씁니다(`build.py` `LD_TYPE`): 첫 화면 `WebSite`, 달·질문·테마·이번 주말 판 `CollectionPage`, 장소 `TouristAttraction`(좌표와 GenRank.com 원래 페이지 `sameAs`). 설명의 예보 문구는 배포할 때마다 그날 예보로 바뀝니다.

| 주소 | 제목 (12/22 배포) |
|---|---|
| [`/`](https://chkim9955.github.io/aisokmaeum/) | AI 추천 여행지, 제철 주말은 따로 있습니다 \| AI 답에 날짜를 붙이는 2027년 여행 달력 |
| [`/m/10.html`](https://chkim9955.github.io/aisokmaeum/m/10.html) 달마다 | 10월에 가기 좋은 AI 추천 여행지 40곳 |
| [`/q/mountains-hiking-ko.html`](https://chkim9955.github.io/aisokmaeum/q/mountains-hiking-ko.html) 질문마다 | “등산하기 가장 좋은 산은 어디인가?” AI 답 속 여행지의 제철 주말 |
| [`/t/mountain.html`](https://chkim9955.github.io/aisokmaeum/t/mountain.html) 테마마다 | AI 추천 산 72곳, 제철 주말과 이번 주말 날씨 |
| [`/weekend.html`](https://chkim9955.github.io/aisokmaeum/weekend.html) | 이번 주말에 떠난다면: 12/26–27 예보로 다시 본 AI 추천지 |
| [`/about.html`](https://chkim9955.github.io/aisokmaeum/about.html) | 만든 방법 |

전체 주소는 [sitemap.xml](https://chkim9955.github.io/aisokmaeum/sitemap.xml)에 있고, 고른 조건도 주소에 남습니다(`weekend.html?from=부산&day=sun&theme=mountain&view=map`, 보낸 달력은 `?cal=…`).

## 디자인과 검사

주말판 신문 지면으로 정했습니다. `demo/flow_check.js`가 배포마다 붙여 넣기·담기·바꾸기·되돌리기·캘린더 파일·보낸 링크·제철 소식 등 12단계를 실제 브라우저로 눌러 봅니다([flow-check.json](https://chkim9955.github.io/aisokmaeum/screens/flow-check.json)).

| 휴대폰 360px에서 잰 것 (12/22 배포, 9쪽 모두) | 값 |
|---|---|
| 가로 넘침 | 0px |
| 본문 | Pretendard 15px, 줄 높이 24px (PC 16px) |
| 머리기사 | Noto Serif KR 700, 22.7px |
| 좌우 여백 | 20px |
| 가장 작은 글자 / 누르는 곳 | 12px / 24×35px (주요 버튼 40px 이상) |
| 글자와 바탕의 명암비 | 본문 15.2:1, 가장 옅은 글자 4.9:1 |
| 첫 HTML의 달력 | 스크립트가 그린 열두 달과 같음 |

- **색**: 종이색 `#f4f1e8`, 먹색 `#1c1b18`. 뜻이 있는 색은 판정 셋(좋음, 애매, 피하세요)과 눈꽃뿐입니다.
- **순서**: 머리기사(이맘때와 제철 주말의 차이) → AI 답 붙여 넣기 → 열두 달 달력 → 이번 주 제철 소식 → 달별 보기.
- **구획**: 괘선(겹줄, 먹선, 옅은 선)으로만 나눕니다. 그라데이션, 유리 효과, 그림자, 이모지, 색 띠 카드, 카드 격자가 없고, `check_site.py`가 `gradient(`·`backdrop-filter`·`box-shadow`와 이모지를 찾으면 배포를 멈춥니다.
- **그래프는 하나**: 앞으로 1년(주말 52개)을 초록 다섯 단계로 칠한 띠. 제철 주말만 먹색 테두리.

## 이번 주에 나온 발견

GenRank.com 2026-12-20 주 측정, 12/22 배포. 첫 화면에서 매일 다시 셉니다.

- AI 6곳이 모두 추천한 야외 31곳은 지난 10년 이맘때 나들이하기 좋은 날이 평균 2%였고, 저마다의 제철 주말에는 평균 82%입니다. 제주는 0% → 10/16–17에 76%, 설악산은 0% → 5/29–30에 78%, 지리산은 0% → 10/23–24에 81%입니다.
- AI 답에서 이 야외 여행지들을 소개한 문장 216개 중 계절을 말한 문장은 13%(28개), 몇 월인지 말한 문장은 0개입니다.
- AI 2곳 이상이 추천한 야외 184곳 중 75곳의 제철 주말이 10/16–17 한 주말에 겹칩니다. 달력은 그 주말에 몰리지 않게 곳마다 다른 달로 나눕니다.
- 눈꽃을 볼 수 있는 날이 1월에 가장 많았던 산은 11곳 중 4곳뿐입니다. 설악산은 3/6–7, 지리산은 12/25–26입니다.
- 이번 주 제철 소식(12/26–27 주말판): 이번 주말이 눈꽃 제철인 곳은 지리산, 소백산, 태백산, 함백산 4곳이고, 덕유산, 계방산, 발왕산이 4주 안에 제철을 맞습니다.

## 누가, 언제 쓰나

- **AI에게 여행지를 추천받은 직후.** 답을 붙여 넣고 `제철 주말 찾기`를 누르면 장소마다 제철 주말, 1년 띠, 이번 주말에 간다면 어떤지가 붙고 `내 달력에 담기`로 이어집니다.
- **올해 갈 곳을 정할 때.** 출발지와 범위를 고르면 달력이 바뀝니다. 달마다 `다른 곳`으로 바꾸고 `내 캘린더에 넣기`(.ics)나 `같이 갈 사람에게 보내기`(링크)로 내보냅니다.
- **매주 월요일.** 새 주말판의 "이번 주 제철 소식"에 이번 주말이 제철인 곳과 곧 제철을 맞는 곳이 바뀌어 올라옵니다. 제철은 한 해에 한두 주뿐이라, 이 목록은 매주 달라집니다.
- **떠나기 전날 금요일 저녁 8시.** 캘린더 알림을 누르면 그 장소 페이지에서 그 주말의 실제 예보가 열립니다. 예보가 나쁘면 80km 안의 대신 갈 AI 추천지를 보여 줍니다. 달력에 넣은 일정마다 이 사이트로 돌아올 이유가 생깁니다.

## 화면

| 휴대폰 첫 화면 | AI 답 붙여 넣기 | 여행 달력 | 이번 주 제철 소식 | 장소 페이지 |
|---|---|---|---|---|
| <img src="https://chkim9955.github.io/aisokmaeum/screens/mobile-home.png" width="160" alt="머리기사와 이맘때·제철 주말 비교 3줄"> | <img src="https://chkim9955.github.io/aisokmaeum/screens/mobile-paste.png" width="160" alt="붙여 넣은 AI 답에서 찾은 여행지와 제철 주말"> | <img src="https://chkim9955.github.io/aisokmaeum/screens/mobile-calendar.png" width="160" alt="한 달에 한 곳씩 꽂은 여행 달력"> | <img src="https://chkim9955.github.io/aisokmaeum/screens/mobile-news.png" width="160" alt="이번 주말이 제철인 곳과 곧 제철을 맞는 곳"> | <img src="https://chkim9955.github.io/aisokmaeum/screens/mobile-place.png" width="160" alt="장소 페이지의 언제 가면 좋을까"> |

화면 그림은 배포할 때마다 그날 데이터로 다시 찍습니다(`demo/screens.js`). 그 밖의 화면: [이번 주말 판](https://chkim9955.github.io/aisokmaeum/screens/mobile-avoid.png), [지도](https://chkim9955.github.io/aisokmaeum/screens/mobile-map.png), [PC 첫 화면](https://chkim9955.github.io/aisokmaeum/screens/desktop-home.png), [PC 달력](https://chkim9955.github.io/aisokmaeum/screens/desktop-calendar.png)

## 데이터와 규칙

| 출처 | 쓰는 것 |
|---|---|
| GenRank.com API v2 | AI 6곳의 장소 추천, 답 원문, 최근 4주 추천 횟수, 측정 주 |
| [NOAA GSOD](https://registry.opendata.aws/noaa-gsod/) (퍼블릭 도메인) | 한국 관측소 48곳의 2015~2024년 일별 낮 최고기온·강수·바람. `scripts/climate.json.gz`에 들어 있고 `python scripts/climate.py`로 다시 받음 |
| [Open-Meteo](https://open-meteo.com/) | 장소 좌표의 8일 예보, 지난 3일 적설, 해발 높이 |
| Wikidata, 한국어 위키백과, Wikimedia Commons | 좌표, 대표 사진과 촬영자·라이선스 |
| OpenStreetMap, Leaflet | 지도 |

- **좋은 날** (`scripts/climate.py`): 비·눈 1mm 미만, 평균 바람 8m/s 미만, 낮 최고기온이 해변 27~34°, 섬 17~28°, 산 10~25°, 명소 13~27°. 기온은 관측소와 장소의 높이 차이만큼 낮춥니다(100m에 0.65°).
- **제철 주말**: 그 주말과 앞뒤 일주일을 10년치 모은 약 160일 가운데 좋은 날의 비율이 가장 높은 주말. 화면에 "155일 중 132일"처럼 센 날 수를 함께 적습니다.
- **달력** (`scripts/yearplan.py`, 화면에서는 `static/calendar.js`가 같은 규칙): AI 2곳 이상이 추천했고 그 달이 제철(비율 50% 이상, 그곳 1년 최고의 85% 이상)인 곳 중 추천한 AI가 많은 순서. 같은 곳은 한 번만 넣고 옆 달과 종류가 겹치면 미룹니다. 겨울 석 달에는 눈꽃 산을 넣습니다.
- **이번 주 제철 소식** (`yearplan.py` `news()`): 이번 주말이 제철인 곳, 그리고 앞으로 4주 안에 새로 제철을 맞는 곳. 월요일에 주말판이 바뀌면 다시 셉니다.
- **이번 주말 판정** (`scripts/model.py`): 날씨 코드 점수에 강수확률, 바람, 혹한을 반영해 0.7 이상 가기 좋음, 0.4 미만 피하세요.
- **한계**: 10년 기록은 가까운 관측소의 값이라 높은 산의 비와 눈은 실제보다 적게 잡힙니다. 과거의 비율이지 예보가 아니어서, 떠나기 전에 실제 예보를 다시 보게 했습니다.

판정 점수 전체, 10년 기록과 달력 규칙, 좌표 손 보정 30곳, 상태별 안내 전체는 [docs/DETAILS.md](docs/DETAILS.md)에, 화면에서는 [만든 방법](https://chkim9955.github.io/aisokmaeum/about.html)에 있습니다.

## 시연 영상을 만드는 방법

`demo/record.js`가 배포된 사이트를 휴대폰 틀과 PC 틀에 띄워 실제로 누르고 내려 보며 녹화하고, `demo/mix.py`가 문장마다 내레이션을 놓고 배경음악을 깝니다. 영상에 나오는 AI 답, 여행지 수, 비율은 녹화하는 날 사이트에서 읽은 값입니다. `.github/workflows/demo.yml`을 실행하면 그날 판으로 다시 만들어 `demo-video` 브랜치에 올립니다. 내레이션은 ElevenLabs의 AI 음성이고 배경음악은 Suno로 만든 연주곡입니다.

## 포크해서 내 판 만들기

포크해서 Actions를 켜고, [GenRank.com](https://www.genrank.com/ko-kr)에서 받은 **본인 API 키**를 Secret `GENRANK_API_KEY`에 넣고, Pages의 Source를 GitHub Actions로, 저장소 변수 `SITE_URL`을 내 주소로 바꾼 뒤 "데이터 갱신 및 배포"를 한 번 실행합니다. 출발 도시는 `scripts/model.py`의 `ORIGINS`, 좋은 날의 기온 범위는 `scripts/climate.py`의 `SPAN`에서 바꿉니다. 위치가 틀린 곳은 장소 페이지의 "위치가 틀렸나요?" 링크로 알려 주세요. 도움이 됐다면 스타를 눌러 주세요.

## AI 사용 내역

이 저장소의 코드, 문구, 디자인, 시연 영상의 대본과 편집은 Anthropic의 Claude(Claude Code)가 작성했고, 기획 방향과 공개·제출은 저장소 주인이 결정했습니다. 시연 영상의 내레이션은 ElevenLabs의 AI 음성으로, 배경음악은 Suno로 만들었습니다.
사이트가 보여 주는 AI 추천은 GenRank.com이 각 AI 서비스에 질문해 모은 결과이며, 이 사이트가 AI에게 새로 묻지 않습니다.

출처: GenRank.com · 예보: Open-Meteo (CC BY 4.0) · 10년 관측 기록: NOAA GSOD (퍼블릭 도메인) · 좌표: Wikidata (CC0) · 사진: Wikimedia Commons (사진마다 라이선스 표기) · 지도: © OpenStreetMap 기여자 (ODbL)
