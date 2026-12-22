# AI 추천 여행지, 이번 주말엔 가지 마세요

**https://chkim9955.github.io/aisokmaeum/**

시연 영상 (90초): https://youtu.be/q1DjMf1CJr8

AI 6곳에 "겨울에 가볼 만한 산", "주말에 갈 바다"를 물으면 늘 같은 곳을 추천합니다.
그런데 AI는 이번 주말 그곳에 비가 오는지, 영하 15도인지 모릅니다.
이 사이트는 [GenRank.com](https://www.genrank.com/ko-kr)이 매주 AI들에게 물어 모은 장소 추천에
이번 주말 예보를 붙여서 **갈 곳 / AI는 추천했지만 이번 주말엔 피할 곳 / 눈이 남아 있을 곳**을 나눠 보여 줍니다.
피할 곳마다 **다른 날은 괜찮은지**, **80km 안에 대신 갈 AI 추천지**가 어디인지도 함께 붙입니다.

| 휴대폰 첫 화면 | 피할 곳 | 지도 | 장소 페이지 |
|---|---|---|---|
| <img src="https://chkim9955.github.io/aisokmaeum/screens/mobile-home.png" width="200" alt="휴대폰 첫 화면: 이번 주 발견, 출발지·날·거리 고르기, 칸별 개수 요약 줄"> | <img src="https://chkim9955.github.io/aisokmaeum/screens/mobile-avoid.png" width="200" alt="AI는 추천했지만 이번엔 피할 곳: 이유와 AI 답 원문"> | <img src="https://chkim9955.github.io/aisokmaeum/screens/mobile-map.png" width="200" alt="지도 보기: 판정 색과 추천한 AI 수로 그린 원"> | <img src="https://chkim9955.github.io/aisokmaeum/screens/mobile-place.png" width="200" alt="장소 페이지: 사진, 토·일 판정, 길찾기·일정·보내기"> |

화면 그림은 배포할 때마다 그날 데이터로 다시 찍습니다 (`demo/screens.js`). PC 화면: [desktop-home.png](https://chkim9955.github.io/aisokmaeum/screens/desktop-home.png)

## 누가, 언제 쓰나

- **목요일~금요일 밤, 주말 나들이 장소를 정하는 사람.** 출발지(13개 도시 또는 내 위치), 토/일, 거리(60km·150km·전국), 테마(산·바다·섬·국립공원·명소·유산·실내)를 고르면 바로 목록이 바뀝니다.
- 장소마다 바로 할 일이 있습니다: **카카오맵 길찾기**, **캘린더에 넣기**(.ics), **같이 갈 사람에게 보내기**.
- 피할 곳에서 바로 다음 수: "일요일 판 보기"(날 바꾸기) 또는 **"대신 …"**(80km 안, 그날 가기 좋은 AI 추천지. 예: 12/26 토요일 눈·강풍 예보인 선유도 대신 61km 떨어진 원산도).
- 다시 올 이유: 가고 싶은 곳을 **지켜보기**로 모아 두면 첫 화면 맨 위에 그곳의 토·일 판정이 모입니다. "금요일 알림 넣기"로 매주 금요일 20:00 캘린더 알림을 넣으면, 알림 링크에 출발지와 지켜보는 곳이 담겨 어느 기기에서 열어도 그 목록이 먼저 나옵니다. 예보는 매일 06:00(KST)·금요일 17:00, AI 답은 매주 새 측정으로 바뀝니다.

## 이번 주 발견 (첫 화면 맨 위, 매 빌드마다 데이터에서 다시 셈)

이 서비스가 아니면 알 수 없는 것: AI 답(GenRank.com)과 그 장소 좌표의 예보를 맞대어야만 나오는 숫자입니다. `scripts/build.py`의 `weekend_fact`, `snow_fact`, `model_fact`.

1. **AI 6곳이 모두 추천한 곳 중 이번 토·일 피할 곳의 수**와 예 (예: 2026-12-20 주 측정, 12/26 예보로 35곳 중 13곳. 설악산 대청봉 좌표는 한낮에도 −18°).
2. **눈꽃 질문과 실제 눈의 차이**: "겨울 눈꽃 산행하기 좋은 산" 같은 질문에 AI가 답한 곳 중, 지난 사흘 실제로 눈이 1cm 이상 왔고 주말 낮에도 영하라 눈이 남아 있을 곳은 몇 곳인지.
3. **날씨를 피해 추천한 AI가 있나**: AI별로, 그 AI가 추천한 국내 장소 중 토요일에 피할 곳의 비율. 차이가 10%p보다 작으면 순위를 매기지 않고 "비슷하다"고 적습니다 (12/26 예보로는 AI 모두 19~25%).

"이 발견 보내기" 버튼으로 이 문장들을 그대로 공유합니다.

## 화면

| 주소 | 내용 |
|---|---|
| `/` | 출발지·날·거리·테마별 갈 곳, 피할 곳, 눈 볼 곳, 날씨 나쁠 때 실내. 목록/지도 전환 (`?view=map`) |
| `/p/{장소}.html` | 장소 하나: 대표 사진(촬영자·라이선스 표기), 위치 지도, 토·일 판정과 이유, 8일 예보, 어느 AI가 어떤 질문에 추천했는지, AI 답 원문 한 줄, GenRank 장소 페이지 링크 |
| `/q/{질문}.html` | GenRank 질문 하나: 이번 주 AI들이 부른 장소와 각 장소의 주말 날씨 |
| `/t/{테마}.html` | 테마별 전체 목록 |
| `/about.html` | 판정 규칙, 데이터 출처, AI 사용 내역, 한계 |

모든 페이지는 정적 HTML이라 검색엔진이 그대로 읽고, 페이지마다 제목·설명·공유 그림(og:image)이 따로 있습니다.

## 데이터

| 출처 | 쓰는 것 | 언제 |
|---|---|---|
| GenRank.com API v2 | AI 6곳의 장소 추천, 답 원문, 최근 4주 언급 횟수, 측정 주간 | 빌드마다 `/runs` 한 번으로 새 측정 주인지 확인. 새 주면 전부 다시 받고, 같은 주면 저장해 둔 응답을 그대로 씀 (`scripts/fetch.py`) |
| [Open-Meteo](https://open-meteo.com/) | 장소 좌표별 8일 예보(날씨 코드, 강수확률, 최고·최저 기온, 바람, 적설)와 지난 3일 적설 | 매일 06:00, 금요일 17:00 |
| [Wikidata](https://www.wikidata.org/) | 장소 이름 → 좌표(P625), 대표 사진(P18) | 처음 한 번, 이후 캐시 |
| [한국어 위키백과](https://ko.wikipedia.org/) | Wikidata에 사진이 없을 때 문서 대표 사진의 파일 이름 (문서 좌표가 15km 안일 때만) | 처음 한 번, 이후 캐시 |
| [Wikimedia Commons](https://commons.wikimedia.org/) | 사진 480px 썸네일, 촬영자, 라이선스 (라이선스 없으면 안 씀) | 처음 한 번, 이후 캐시 |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) | 지도 타일 (Leaflet 1.9.4를 `static/vendor/`에 포함, BSD-2) | 브라우저에서 |

쓰는 GenRank API 경로 (모두 GET, `https://www.genrank.com/api/v2`, `language=ko`):

```
/runs                                최근 측정 주 (화면의 "측정 주간")
/models                              질문한 AI 서비스 목록
/categories/{key}/questions          분야별 질문 (places-travel-mountains, -beaches, -islands, -parks, -attractions, -unesco, places-cultural)
/categories/{key}/rankings           분야별 주간 순위
/questions/results?slugs=a,b,…       질문별 AI 답 원문·언급 장소·최근 4주 모델별 언급 (50개씩)
```

장소, 질문, 분야가 나오는 자리마다 GenRank.com의 해당 페이지(`/ko-kr/e/…`, `/ko-kr/q/…`, `/ko-kr/c/…`)로 링크합니다.

## 빈 값, 느림, 오류를 화면에서 알리는 곳

| 상황 | 화면에 보이는 것 | 코드 |
|---|---|---|
| 조건에 맞는 곳이 없음 | 칸마다 이유 문장 + 다음 행동 버튼 ("150km까지 넓히기", 피할 곳·눈꽃은 "전국 N곳 보기") | `static/app.js` `render()`의 `EMPTY` |
| 지켜보는 곳이 없음 | 그 칸을 숨기고, 금요일 알림 칸에서 쓰는 법을 안내 | `renderWatch()` |
| 자바스크립트가 느리거나 꺼짐 | 첫 HTML에 서울·토요일 결과가 이미 들어 있어 그대로 읽힘 | `scripts/build.py` `index_page()` |
| 지도 스크립트를 못 받음 | 지도 자리에 "지도를 불러오지 못했어요. 새로고침해 주세요." | `withLeaflet()` |
| 지도 그림이 8초 넘게 안 옴 (느린 망) | "지도 그림이 늦게 오고 있어요. 점은 눌러 볼 수 있고, 목록 보기가 더 빠릅니다." | `baseMap()` |
| 지도 그림 일부 실패 | "지도 그림 일부를 받지 못했어요. 점과 목록은 그대로 쓸 수 있습니다." | `baseMap()` `tileerror` |
| 사진을 못 받음 | 빈 네모 대신 장소 이름 첫 글자, 장소 페이지는 사진 칸을 접음 | 이미지 `error` 처리 |
| 위치 권한 거부 / 시간 초과 / 미지원 | 각각 다른 문구로 "출발 도시를 골라 주세요" | `#geo` 클릭 처리 |
| 예보가 36시간 넘게 그대로 | 화면 위에 "예보가 … 기준이라 오래됐어요" | `built` 검사 |
| 예보가 없는 날 | "예보 없음", 순위에서 뺌 | `scripts/model.py` `judge()` |
| 좌표를 못 찾았거나, 국외이거나, 장소가 아닌 답 (예: 국립공원공단) | 목록에서 빼고, 장소 페이지에 그 이유 | `place_page()` |
| GenRank.com API 한도 초과 (429) | 배포를 멈추지 않고 지난 측정 자료로 만들고, 모든 화면 아래에 "오늘 쓸 수 있는 GenRank API 요청을 다 써서, 지난번 받은 … 주 측정 자료를 보여 드립니다" | `scripts/fetch.py` `QuotaExceeded`, `stale_note()` |
| GenRank.com 서버 오류·시간 초과 | 다시 물어보고(최대 5번), 그래도 안 되면 지난 측정 자료로 배포. 어느 주 자료인지는 모든 화면 아래에 늘 표시, 까닭은 Actions 경고에 남김 | `scripts/fetch.py` |
| Open-Meteo 한도 초과 | 65초 쉬고 다시 묻기(3번), 그래도 실패하면 Actions 경고 | `scripts/enrich.py` `_forecasts()` |

## 만듦새

- 정적 생성: `scripts/build.py`가 모든 화면을 HTML로 만들어 첫 응답에 내용이 다 들어 있습니다. `page()`가 페이지마다 제목, 설명, canonical, og:image(`scripts/og.py`가 그 페이지 결과로 그린 1200×630)를 따로 씁니다.
- 지면 디자인: 종이색 바탕, 먹색 글자, 판정 색 세 가지(좋음 초록, 애매 황토, 피하세요 벽돌)와 눈 색 하나. 제목은 Noto Serif KR, 본문은 Pretendard. 숫자 칸은 tabular-nums.
- 휴대폰(`static/style.css`의 `@media (max-width:600px)`): 조건 고르기를 두 줄 격자로, 테마는 한 줄 가로 스크롤, 결과 줄은 사진(72px)·이름·날씨를 위에 두고 이유·AI 답(두 줄로 자름)·할 일을 아래 전체 폭으로. 칸별 개수 요약 줄은 위에 붙어 따라오고 누르면 그 칸으로 갑니다(`scroll-padding-top: 64px`로 제목을 가리지 않음). 본문 16px/1.6, 제목은 `clamp()`로 휴대폰 1.55rem, 한글은 `word-break: keep-all`로 낱말 중간에서 끊지 않습니다.
- **휴대폰 자동 검사** (`demo/mobile_check.js`, 배포마다): 360×740 화면으로 첫 화면·지도·장소·질문·방법 페이지를 열어 가로 넘침 0px, 버튼·선택 상자·할 일 링크 24×24px 이상(WCAG 2.2 2.5.8), 보이는 글자 12px 이상을 잽니다. 결과: [mobile-check.json](https://chkim9955.github.io/aisokmaeum/screens/mobile-check.json)
- **흔한 AI 디자인 요소를 쓰지 않음**: 그라데이션, 유리 효과, 그림자, 이모지 아이콘, 색 띠 카드, 카드 격자가 없습니다. 아이콘은 이 사이트용으로 그린 날씨 SVG 8개(`<symbol>`), 구분은 신문처럼 선(rule)으로 합니다. `scripts/check_site.py`가 배포마다 `style.css`의 `gradient(`·`backdrop-filter`·`box-shadow`와 화면 글의 이모지를 찾아 있으면 배포를 멈춥니다.
- 페이지마다 공유 그림이 다릅니다: 장소마다 `og/p/{장소}.png`, 질문 `og/q/…`, 테마 `og/t/…`, 첫 화면·방법 페이지 각각. 같은 그림을 두 페이지가 쓰면 `check_site.py`가 배포를 멈춥니다. 예: `/p/설악산.html` → `og/p/설악산.png`(이번 주말 토·일 판정을 그린 그림)
- 접근성: 건너뛰기 링크, 버튼 `aria-pressed`, 결과 수 `aria-live`, 키보드 초점 표시, 이미지 크기 지정과 지연 로딩.
- 상태는 주소에 남습니다(`?from=부산&day=sun&theme=mountain&view=map`). 받은 링크를 열면 같은 화면이 나옵니다.

## 판정 규칙 (`scripts/model.py`)

- 날씨 기본 점수: 맑음 1.0, 구름 조금 0.95, 흐림 0.8, 안개 0.55, 눈 0.45, 비 0.15, 뇌우 0
- 강수확률만큼 깎고(최대 −62%), 바람 45km/h 이상 ×0.6, 최저기온 −12° 이하 ×0.8, −15° 이하 ×0.6, 한낮 최고기온 −10° 이하 ×0.6 (산 정상 좌표에서 흔함)
- 비·눈 코드라도 강수확률이 30% 아래면 흐림(0.75)으로 보고, 60%까지 서서히 비·눈 점수로 옮깁니다 (일별 코드는 그날 가장 궂은 시간 기준이라서)
- 질문에 눈꽃·설경·겨울이 들어간 장소는 눈 예보를 좋은 소식(0.9)으로 봅니다
- 실내 명소는 날씨 영향을 1/4만 받습니다
- 0.7 이상 **가기 좋음**, 0.4 이상 **애매**, 그 아래 **피하기**
- "피할 곳"은 AI 2곳 이상이 추천했는데 판정이 피하기인 곳만
- "대신 갈 곳"은 피할 곳에서 80km 안, 그날 가기 좋음이고 AI 2곳 이상이 추천한 곳 중 추천한 AI가 가장 많은 곳(같으면 가까운 곳). 산은 산, 바다는 바다, 섬은 섬이 먼저이고 없으면 "근처 명소"처럼 종류를 밝혀 다른 곳을 붙임. 추위 때문에 피하는 곳이면 한낮이 4° 이상 따뜻한 곳만 (도봉산 대신 5km 옆 북한산 같은 제안을 막음). `plan_b()`와 `app.js`의 `planB()`가 같은 규칙
- 강수확률 30% 아래의 비·눈 코드는 '흐림, 비 조금'으로 부릅니다 ('가기 좋음' 옆에 '비'가 붙어 헷갈리지 않게)
- "눈 볼 곳"은 산·국립공원·유산(산사 등) 중 지난 3일 적설 1cm 이상이고 주말 최고기온 2° 이하인 곳 (도심 명소·해변 제외)

## 좌표 손 보정 (`scripts/coords_fix.json`)

Wikidata가 동명 지명이나 섬 한가운데(고지대)를 돌려줘 예보가 틀리는 곳은 손으로 고치고(30곳) 근거를 적어 둡니다. 장소 페이지의 지도 위에도 그 근거가 보입니다. 동명의 다른 곳이었으면 그 항목의 사진도 쓰지 않습니다. 대표 사진 자리에 행정구역 지도(거제도)나 지하철역 승강장(용마산, 다대포해수욕장)이 들어 있던 곳은 `is_view()`가 걸러 냅니다. 국외(황룡, 나고야성)·기관(국립공원공단)·도 전체(강원도)·어느 곳인지 확인 못 한 동명 장소(영취산 등) 11곳은 예보를 붙이지 않습니다. 예: '제주'가 한라산 고지대 좌표로 잡혀 최고기온 -10°로 나오던 것을 제주시로, '대천'이 경북 동명 지명으로 잡히던 것을 보령 대천해수욕장으로.

## 직접 실행

Python 3.11 이상. 외부 패키지는 공유 그림용 Pillow 하나입니다.

```bash
pip install pillow
export GENRANK_API_KEY=grk_...        # GenRank.com 계정에서 발급
python scripts/fetch.py               # GenRank → data/genrank/
python scripts/enrich.py              # Wikidata 좌표 + Open-Meteo 예보 → data/places.json
python scripts/build.py               # → site/
python scripts/check_site.py          # 메타 태그, GenRank 링크, 키 노출 검사
python -m http.server -d site 8000
```

API 키 없이 화면만 보려면 `python scripts/mock.py && python scripts/build.py` (예시 데이터, 화면에 "예시 데이터" 표시).

테스트: `python -m unittest discover tests`

## 배포

`.github/workflows/deploy.yml`이 매일 06:00 KST와 금요일 17:00 KST에 테스트 → 수집 → 예보 결합 → 빌드 → 검사 → GitHub Pages 배포를 합니다.
API 키는 저장소 Secret `GENRANK_API_KEY`에만 있고, 브라우저로 내려가는 파일에는 들어가지 않습니다(`check_site.py`가 매번 확인).

## 고치거나 내 판 만들기

- **위치가 틀린 곳을 찾았다면**: 장소 페이지의 "위치가 틀렸나요?" 링크로 알려 주거나, 포크해서 `scripts/coords_fix.json`에 `"장소 이름": [위도, 경도, "근거"]` 한 줄을 더해 PR을 보내 주세요.
- **출발 도시 더하기**: `scripts/model.py`의 `ORIGINS`에 `"포항": (36.0190, 129.3435)`처럼 한 줄을 더하면 화면의 출발 목록과 거리 계산에 바로 들어갑니다.
- **판정 기준 바꾸기**: 추위에 강하다면 `scripts/model.py`의 `judge()` 기준 기온을 바꾸고 `tests/test_model.py`를 함께 고칩니다.
- **내 저장소에서 돌리기**
  1. 이 저장소를 포크하고 Actions 탭에서 워크플로를 켭니다.
  2. [GenRank.com](https://www.genrank.com/ko-kr)에서 **본인 API 키**를 받아 저장소 Secret `GENRANK_API_KEY`에 넣습니다. 키는 여럿이 함께 쓰지 않습니다.
  3. Settings → Pages의 Source를 GitHub Actions로 바꾸고, 저장소 변수 `SITE_URL`에 내 주소(`https://아이디.github.io/aisokmaeum`)를 넣습니다.
  4. Actions에서 "데이터 갱신 및 배포"를 한 번 실행하면 그 뒤로 매일 새로 만들어집니다.

도움이 됐다면 스타를 눌러 주세요. 다음 주말에 다시 찾기도 쉬워집니다.

## AI 사용 내역

이 저장소의 코드, 문구, 디자인은 Anthropic의 Claude(Claude Code)가 작성했고, 기획 방향과 공개·제출은 저장소 주인이 결정했습니다.
사이트가 보여 주는 AI 추천은 GenRank.com이 각 AI 서비스에 질문해 모은 결과이며, 이 사이트가 AI에게 새로 묻지 않습니다.

출처: GenRank.com · 예보: Open-Meteo (CC BY 4.0) · 좌표: Wikidata (CC0) · 사진: Wikimedia Commons (사진마다 라이선스 표기) · 지도: © OpenStreetMap 기여자 (ODbL)
