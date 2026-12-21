# AI는 주말 날씨를 모른다

**https://chkim9955.github.io/aisokmaeum/**

AI 6곳에 "겨울에 가볼 만한 산", "주말에 갈 바다"를 물으면 늘 같은 곳을 추천합니다.
그런데 AI는 이번 주말 그곳에 비가 오는지, 영하 15도인지 모릅니다.
이 사이트는 [GenRank.com](https://www.genrank.com/ko-kr)이 매주 AI들에게 물어 모은 장소 추천에
이번 주말 예보를 붙여서 **갈 곳 / AI는 추천했지만 이번 주말엔 피할 곳 / 눈이 남아 있을 곳**을 나눠 보여 줍니다.

| 휴대폰 첫 화면 | 피할 곳 | 지도 | 장소 페이지 |
|---|---|---|---|
| <img src="https://chkim9955.github.io/aisokmaeum/screens/mobile-home.png" width="200" alt="휴대폰 첫 화면: 이번 주 발견, 출발지·날·거리 고르기, 칸별 개수 요약 줄"> | <img src="https://chkim9955.github.io/aisokmaeum/screens/mobile-avoid.png" width="200" alt="AI는 추천했지만 이번엔 피할 곳: 이유와 AI 답 원문"> | <img src="https://chkim9955.github.io/aisokmaeum/screens/mobile-map.png" width="200" alt="지도 보기: 판정 색과 추천한 AI 수로 그린 원"> | <img src="https://chkim9955.github.io/aisokmaeum/screens/mobile-place.png" width="200" alt="장소 페이지: 사진, 토·일 판정, 길찾기·일정·보내기"> |

화면 그림은 배포할 때마다 그날 데이터로 다시 찍습니다 (`demo/screens.js`). PC 화면: [desktop-home.png](https://chkim9955.github.io/aisokmaeum/screens/desktop-home.png)

## 누가, 언제 쓰나

- **목요일~금요일 밤, 주말 나들이 장소를 정하는 사람.** 출발지(13개 도시 또는 내 위치), 토/일, 거리(60km·150km·전국), 테마(산·바다·섬·국립공원·명소·유산·실내)를 고르면 바로 목록이 바뀝니다.
- 장소마다 바로 할 일이 있습니다: **카카오맵 길찾기**, **캘린더에 넣기**(.ics), **같이 갈 사람에게 보내기**.
- 다시 올 이유: 예보는 매일 06:00(KST), 금요일 17:00에 한 번 더 바뀝니다. 첫 화면의 "금요일 알림 받기"로 매주 금요일 20:00 캘린더 알림을 넣을 수 있습니다.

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

## 만듦새

- 정적 생성: `scripts/build.py`가 모든 화면을 HTML로 만들어 첫 응답에 내용이 다 들어 있습니다. `page()`가 페이지마다 제목, 설명, canonical, og:image(`scripts/og.py`가 그 페이지 결과로 그린 1200×630)를 따로 씁니다.
- 지면 디자인: 종이색 바탕, 먹색 글자, 판정 색 세 가지(좋음 초록, 애매 황토, 피하세요 벽돌)와 눈 색 하나. 제목은 Noto Serif KR, 본문은 Pretendard. 숫자 칸은 tabular-nums.
- 휴대폰(`static/style.css`의 `@media (max-width:600px)`): 조건 고르기를 두 줄 격자로, 테마는 한 줄 가로 스크롤, 결과 줄은 사진·이름·날씨를 위에 두고 이유·AI 답·할 일을 아래 전체 폭으로. 칸별 개수 요약 줄은 위에 붙어 따라오고 누르면 그 칸으로 갑니다.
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
- "눈 볼 곳"은 산·국립공원·유산(산사 등) 중 지난 3일 적설 1cm 이상이고 주말 최고기온 2° 이하인 곳 (도심 명소·해변 제외)

## 좌표 손 보정 (`scripts/coords_fix.json`)

Wikidata가 동명 지명이나 섬 한가운데(고지대)를 돌려줘 예보가 틀리는 곳은 손으로 고치고 근거를 적어 둡니다. 예: '제주'가 한라산 고지대 좌표로 잡혀 최고기온 -10°로 나오던 것을 제주시로, '대천'이 경북 동명 지명으로 잡히던 것을 보령 대천해수욕장으로.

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

## 빈 값, 느림, 오류

- 예보가 없는 날은 "예보 없음"으로 표시하고 목록 순위를 매기지 않습니다.
- 좌표를 못 찾았거나 국외인 장소(예: AI가 국립공원 질문에 옐로스톤을 답한 경우)는 목록에서 빠지고, 장소 페이지에 그 이유를 적습니다.
- 조건에 맞는 곳이 없으면 그 자리에 "150km까지 넓히기" 같은 버튼을 보여 줍니다.
- 데이터가 36시간 넘게 갱신되지 않으면 화면 위에 알립니다.
- 위치 권한 거부, 위치 시간 초과는 각각 다른 문구로 알립니다.
- 지도를 불러오는 동안 "지도를 불러오는 중…", 실패하면 "지도를 불러오지 못했어요"를 그 자리에 보여 줍니다.
- GenRank.com 응답이 오류(예: 하루 요청 한도)거나 느려서 시간 초과되면 배포를 멈추지 않고 지난번 받은 자료로 만들고, 모든 화면 아래에 "GenRank.com 응답을 받지 못해 지난번 측정 자료를 씁니다"를 적습니다. 실패 이유는 Actions 경고로 남깁니다.

## AI 사용 내역

이 저장소의 코드, 문구, 디자인은 Anthropic의 Claude(Claude Code)가 작성했고, 기획 방향과 공개·제출은 저장소 주인이 결정했습니다.
사이트가 보여 주는 AI 추천은 GenRank.com이 각 AI 서비스에 질문해 모은 결과이며, 이 사이트가 AI에게 새로 묻지 않습니다.

출처: GenRank.com · 예보: Open-Meteo (CC BY 4.0) · 좌표: Wikidata (CC0) · 사진: Wikimedia Commons (사진마다 라이선스 표기) · 지도: © OpenStreetMap 기여자 (ODbL)
