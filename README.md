# AI 추천 여행지, 이번 주말엔 가지 마세요

**https://chkim9955.github.io/aisokmaeum/** · 시연 영상: https://youtu.be/q1DjMf1CJr8

AI에게 여행지를 물으면 **어디**인지는 말해 주지만 **어느 주말**에 가야 하는지는 말해 주지 않습니다.
이 사이트는 [GenRank.com](https://www.genrank.com/ko-kr)이 매주 AI 6곳에 물어 모은 국내 여행지 추천마다

1. **이번 주말 예보**를 붙여 가도 되는지 판정하고,
2. **지난 10년의 실제 날씨**(기상관측소 48곳, 2015~2024년 3,653일)로 그곳에 가장 좋은 주말을 찾아,
3. 한 달에 한 곳씩 꽂은 **1년 여행 달력**으로 만들어 캘린더 파일(.ics)과 링크로 내보냅니다.
4. 내가 받은 **AI 답을 붙여 넣으면**, 그 글에 나온 여행지마다 갈 날짜를 붙여 줍니다.

**다른 참가작과 다른 점.** AI 추천에 이번 주말 예보를 붙이는 서비스는 이미 있습니다. 이 사이트가 내놓는 것은 이번 주말 목록이 아니라 **날짜**입니다. 장소마다 10년 기록으로 고른 가장 좋은 주말, 사용자가 고쳐 쓰는 열두 달 달력, 사용자가 가져온 AI 답에 날짜를 붙이는 도구입니다. 붙여 넣은 글, 출발지, 담은 곳이 다르면 사람마다 다른 달력이 나옵니다.

**이번 주에 나온 발견** (GenRank.com 2026-12-20 주 측정, 12/22 배포. 첫 화면에 매일 다시 셉니다)

- AI 6곳이 모두 추천한 야외 31곳은 지난 10년 이맘때 나들이하기 좋은 날이 평균 2%였고, 저마다 가장 좋은 주말에는 평균 82%입니다.
- AI 2곳 이상이 추천한 야외 184곳 중 75곳의 가장 좋은 주말이 10/16–17 한 주말에 겹칩니다.
- AI 답에서 이 야외 여행지들을 소개한 문장 222개 중 계절을 말한 문장은 13%, 몇 월인지 말한 문장은 0개입니다.
- 눈꽃을 볼 수 있는 날이 1월에 가장 많았던 산은 11곳 중 4곳뿐입니다. 설악산은 3/6–7, 지리산은 12/25–26입니다.

## 실행 방법

Python 3.12 이상. 외부 패키지는 공유 그림을 그리는 Pillow 하나입니다.

```bash
git clone https://github.com/CHKIm9955/aisokmaeum && cd aisokmaeum
pip install pillow
export GENRANK_API_KEY=발급받은_키     # GenRank.com 계정에서 발급
python scripts/fetch.py               # 1. GenRank.com API 응답을 data/genrank/ 에 저장
python scripts/enrich.py              # 2. 좌표(Wikidata)와 주말 예보(Open-Meteo)를 붙여 data/places.json
python scripts/build.py               # 3. 10년 기록(scripts/climate.json)을 붙여 site/ 에 정적 사이트 생성
python scripts/check_site.py          # 4. 배포 전 검사
python -m http.server -d site 8000    # 5. http://localhost:8000 에서 확인
python -m unittest discover tests     # 규칙 테스트 96개
```

API 키 없이 화면만 보려면 1·2번 대신 `python scripts/mock.py` (예시 데이터, 화면에 "예시 데이터"라고 표시).
배포는 `.github/workflows/deploy.yml`이 매일 06:00와 금요일 17:00(KST)에 같은 순서로 돌려 GitHub Pages에 올립니다. API 키는 저장소 Secret `GENRANK_API_KEY`에만 있고 브라우저로 내려가는 파일에는 들어가지 않습니다.

## 쓴 GenRank.com API 경로

모두 `GET https://www.genrank.com/api/v2` 아래, `language=ko` (`scripts/fetch.py`)

| 경로 | 쓰는 곳 |
|---|---|
| `/runs` | 측정 주. 새 주가 나왔을 때만 아래를 다시 받고, 아니면 저장해 둔 응답을 그대로 씀 |
| `/models` | 질문한 AI 6곳의 이름 |
| `/categories/{key}/questions` | 장소 분야 7개(산, 해변, 섬, 국립공원, 관광 명소, 유네스코 유산, 문화 명소)의 질문 목록 |
| `/categories/{key}/rankings` | 분야별 주간 순위 |
| `/questions/results?slugs=…` | 질문별 AI 답 원문, 답에 나온 장소, 최근 4주 AI별 추천 횟수. 화면의 "AI 5/6 추천", 인용문, 붙여 넣기 예시가 여기서 나옴 |

데이터가 나오는 자리마다 GenRank.com의 해당 페이지(`/ko-kr/e/…` 장소, `/ko-kr/q/…` 질문, `/ko-kr/c/…` 분야) 링크와 측정 주("GenRank.com 12/20 주 측정")를 붙입니다.

## 빈 결과, 느린 응답, API 오류를 화면에서 알리는 곳

안내 문구는 모두 `scripts/notices.py` 한 파일에 `empty`·`slow`·`error`로 나뉘어 있고, 빌드가 첫 HTML과 `static/notices.js`로 내보내 화면 스크립트가 같은 문구를 씁니다.

| 상황 | 화면에 나오는 것 | 띄우는 코드 |
|---|---|---|
| **빈 결과** | 조건에 맞는 곳이 없으면 "조건에 맞는 곳이 없어요. 거리를 넓히거나 다른 날을 골라 보세요."와 `150km까지 넓히기` 버튼. 그 달에 제철인 곳이 없으면 "이 거리 안에는 3월이 제철인 야외 추천지가 없습니다."와 3월 전체 링크. 붙여 넣은 글에 아는 여행지가 없으면 "아는 여행지를 찾지 못했어요. … '설악산', '경포해변'처럼 이름을 적어 보세요." | `static/app.js` `render()`, `static/calendar.js` `render()`·`look()`, `scripts/build.py` `cal_row()` |
| **느린 응답** | 지도 그림이 8초 넘게 안 오면 "지도 그림이 늦게 오고 있어요. 점은 눌러 볼 수 있고, 목록 보기가 더 빠릅니다." 예보가 36시간 넘게 그대로면 "예보가 … 기준이라 오래됐어요. 실제 날씨와 다를 수 있습니다." | `static/app.js` `baseMap()`, `built` 검사 |
| **API 오류** | GenRank.com이 한도 초과(HTTP 429)로 답하지 않으면 배포를 멈추지 않고 지난 측정 자료로 만들고, 모든 화면 아래에 "오늘 쓸 수 있는 GenRank API 요청을 다 써서, 지난번 받은 … 주 측정 자료를 보여 드립니다."를 띄웁니다. 서버 오류와 시간 초과는 5번까지 다시 묻고, 안 되면 저장해 둔 응답을 씁니다. | `scripts/fetch.py` `get()`·`QuotaExceeded`, `scripts/build.py` `stale_note()` |
| 그 밖의 오류 | 데이터·지도·위치·저장·받은 달력을 읽지 못하면 "데이터를 읽지 못했어요. 새로고침해 주세요."처럼 다음 할 일을 적은 문구 | `scripts/notices.py`의 `error` 10개 |

스크립트가 꺼져 있거나 늦어도 첫 HTML에 서울 기준 달력과 이번 주말 목록이 들어 있습니다.

## 디자인

주말판 신문 지면으로 정했습니다. 결정 사항은 `static/style.css` 맨 위에 적어 두었습니다.

- **색**: 종이색 바탕 `#f4f1e8`, 먹색 글자 `#1c1b18`. 뜻이 있는 색은 판정 셋(좋음 `#2f6b4f`, 애매 `#84600f`, 피하세요 `#b4432d`)과 눈꽃 `#3d6788`뿐이고, 모두 바탕과의 명암비가 4.5:1 이상입니다.
- **글꼴**: 머리기사·제목·달 숫자는 명조(Noto Serif KR 700), 본문은 Pretendard(PC 16px, 휴대폰 15px, 줄 높이 1.6). 날짜·기온·거리·%는 `tabular-nums`로 자리를 맞춥니다.
- **순서**: 머리기사(이번 주 발견) → 이번엔 피할 곳과 대신 갈 주말 3줄 → AI 답 붙여 넣기 → 열두 달 달력 → 이번 주말 판.
- **여백**: 구획은 괘선(겹줄, 먹선, 옅은 선)으로만 나눕니다. 그라데이션, 유리 효과, 그림자, 이모지, 색 띠 카드, 카드 격자가 없고, `check_site.py`가 `gradient(`·`backdrop-filter`·`box-shadow`와 이모지를 찾으면 배포를 멈춥니다.
- **그래프는 하나**: 앞으로 1년(주말 52개)을 초록 다섯 단계로 칠한 띠. 고른 주말만 먹색 테두리를 칩니다.
- **휴대폰**: 600px 아래에서 달력 한 줄은 [달 34px | 사진 72px | 내용], 버튼은 40px 이상. 배포마다 360×740 화면으로 7쪽을 열어 실제 값을 재고 하나라도 어긋나면 경고합니다(`demo/mobile_check.js`, 결과 [mobile-check.json](https://chkim9955.github.io/aisokmaeum/screens/mobile-check.json)). 붙여 넣기·담기·바꾸기·되돌리기·캘린더 파일·보낸 링크·출발지 바꾸기 9단계도 실제 브라우저로 눌러 봅니다([flow-check.json](https://chkim9955.github.io/aisokmaeum/screens/flow-check.json)).

  | 360px 화면에서 잰 값 (12/22 배포, 7쪽 모두) | |
  |---|---|
  | 가로 넘침 | 0px |
  | 본문 글자 / 줄 높이 | Pretendard 15px / 24px |
  | 머리기사 | Noto Serif KR 700, 22.7px |
  | 좌우 여백 | 20px |
  | 가장 작은 글자 | 12px (기준 12px 이상) |
  | 가장 작은 누르는 곳 | 24×35px (기준 24px 이상, 주요 버튼은 40px 이상) |
  | 글자와 바탕의 명암비 | 본문 15.2:1, 가장 옅은 글자 4.9:1 (기준 4.5:1 이상) |
  | 스크립트 없이 온 첫 HTML의 달력 | 스크립트가 그린 열두 달과 같음 |

## 페이지와 주소

전부 정적 HTML이고, 페이지마다 제목·설명(meta description)·canonical·공유 그림(og:image, 그 페이지 내용으로 그린 1200×630)이 다릅니다 (`scripts/build.py` `page()`). 하나라도 빠지거나 두 페이지가 같은 그림을 쓰면 `scripts/check_site.py`가 배포를 멈춥니다.

| 주소 | 제목(title) | 공유 그림 |
|---|---|---|
| [`/`](https://chkim9955.github.io/aisokmaeum/) | AI 추천 여행지, 이번 주말엔 가지 마세요 \| AI 답에 날짜를 붙이는 2027년 여행 달력 | `og/index.png` |
| [`/p/설악산.html`](https://chkim9955.github.io/aisokmaeum/p/%EC%84%A4%EC%95%85%EC%82%B0.html) 장소마다 | 설악산 가기 좋은 시기와 이번 주말 날씨 | `og/p/설악산.png` |
| [`/m/10.html`](https://chkim9955.github.io/aisokmaeum/m/10.html) 달마다 | 10월에 가기 좋은 AI 추천 여행지 | `og/m/10.png` |
| `/q/{질문}.html` 질문마다 | “겨울 눈꽃 산행하기 좋은 산 어디야?” AI 답과 이번 주말 날씨 | `og/q/{질문}.png` |
| [`/t/mountain.html`](https://chkim9955.github.io/aisokmaeum/t/mountain.html) 테마마다 | AI 추천 산 이번 주말 날씨 | `og/t/mountain.png` |
| [`/about.html`](https://chkim9955.github.io/aisokmaeum/about.html) | 만든 방법 | `og/about.png` |

전체 주소는 [sitemap.xml](https://chkim9955.github.io/aisokmaeum/sitemap.xml)에 있습니다. 고른 조건도 주소에 남습니다(`?from=부산&day=sun&theme=mountain&view=map`, 보낸 달력은 `?cal=…`).

## 누가, 언제 쓰나

- **AI에게 여행지를 추천받은 직후.** 답을 붙여 넣고 `언제 갈지 찾기`를 누르면 장소마다 이번 토요일 판정, 가장 좋은 주말, 1년 띠가 붙고 `내 달력에 담기`로 이어집니다.
- **올해 갈 곳을 정할 때.** 출발지와 범위를 고르면 달력이 바뀝니다. 달마다 `다른 곳`으로 바꾸고 `내 캘린더에 넣기`(.ics)나 `같이 갈 사람에게 보내기`(링크)로 내보냅니다.
- **떠나기 전날 금요일 저녁 8시.** 캘린더 알림을 누르면 그 장소 페이지에서 그 주말의 실제 예보가 열립니다. 예보가 나쁘면 80km 안의 대신 갈 AI 추천지를 보여 줍니다. 달력에 넣은 일정마다 이 사이트로 돌아올 이유가 생깁니다.
- **금요일 밤 이번 주말 갈 곳을 정할 때.** "이번 주말 판"에서 출발지·날·거리·테마로 갈 곳과 피할 곳을 고르고 목록과 지도를 오갑니다.

## 화면

| 휴대폰 첫 화면 | AI 답 붙여 넣기 | 여행 달력 | 장소 페이지 |
|---|---|---|---|
| <img src="https://chkim9955.github.io/aisokmaeum/screens/mobile-home.png" width="200" alt="머리기사와 이번엔 피할 곳 3줄"> | <img src="https://chkim9955.github.io/aisokmaeum/screens/mobile-paste.png" width="200" alt="붙여 넣은 AI 답에서 찾은 여행지와 가장 좋은 주말"> | <img src="https://chkim9955.github.io/aisokmaeum/screens/mobile-calendar.png" width="200" alt="한 달에 한 곳씩 꽂은 여행 달력"> | <img src="https://chkim9955.github.io/aisokmaeum/screens/mobile-place.png" width="200" alt="장소 페이지의 언제 가면 좋을까"> |

화면 그림은 배포할 때마다 그날 데이터로 다시 찍습니다(`demo/screens.js`). PC 화면: [desktop-home.png](https://chkim9955.github.io/aisokmaeum/screens/desktop-home.png), [desktop-calendar.png](https://chkim9955.github.io/aisokmaeum/screens/desktop-calendar.png)

## 데이터와 규칙

| 출처 | 쓰는 것 |
|---|---|
| GenRank.com API v2 | AI 6곳의 장소 추천, 답 원문, 최근 4주 추천 횟수, 측정 주 |
| [Open-Meteo](https://open-meteo.com/) | 장소 좌표의 8일 예보, 지난 3일 적설, 해발 높이 |
| [NOAA GSOD](https://registry.opendata.aws/noaa-gsod/) (퍼블릭 도메인) | 한국 관측소 48곳의 2015~2024년 일별 낮 최고기온·강수·바람. `scripts/climate.json`에 들어 있고 `python scripts/climate.py`로 다시 받음 |
| Wikidata, 한국어 위키백과, Wikimedia Commons | 좌표, 대표 사진과 촬영자·라이선스 |
| OpenStreetMap, Leaflet | 지도 |

- **이번 주말 판정** (`scripts/model.py`): 날씨 코드 점수에 강수확률, 바람, 혹한을 반영해 0.7 이상 가기 좋음, 0.4 미만 피하세요.
- **좋은 날** (`scripts/climate.py`): 비·눈 1mm 미만, 평균 바람 8m/s 미만, 낮 최고기온이 해변 27~34°, 섬 17~28°, 산 10~25°, 명소 13~27°. 기온은 관측소와 장소의 높이 차이만큼 낮춥니다(100m에 0.65°).
- **가장 좋은 주말**: 그 주말과 앞뒤 일주일을 10년치 모은 약 160일 가운데 좋은 날의 비율이 가장 높은 주말.
- **달력** (`scripts/yearplan.py`, 화면에서는 `static/calendar.js`가 같은 규칙): AI 2곳 이상이 추천했고 그 달이 제철(비율 50% 이상, 그곳 1년 최고의 85% 이상)인 곳 중 추천한 AI가 많은 순서. 같은 곳은 한 번만 넣고 옆 달과 종류가 겹치면 미룹니다. 겨울 석 달에는 눈꽃 산을 넣습니다.
- **한계**: 10년 기록은 가까운 관측소의 값이라 높은 산의 비와 눈은 실제보다 적게 잡힙니다. 과거의 비율이지 예보가 아니어서, 전날 알림에서 실제 예보를 다시 보게 했습니다.

판정 점수 전체, 좌표 손 보정 30곳, 상태별 안내 전체는 [docs/DETAILS.md](docs/DETAILS.md)에, 화면에서는 [만든 방법](https://chkim9955.github.io/aisokmaeum/about.html)에 있습니다.

## 포크해서 내 판 만들기

포크해서 Actions를 켜고, [GenRank.com](https://www.genrank.com/ko-kr)에서 받은 **본인 API 키**를 Secret `GENRANK_API_KEY`에 넣고, Pages의 Source를 GitHub Actions로, 저장소 변수 `SITE_URL`을 내 주소로 바꾼 뒤 "데이터 갱신 및 배포"를 한 번 실행합니다. 출발 도시는 `scripts/model.py`의 `ORIGINS`, 좋은 날의 기온 범위는 `scripts/climate.py`의 `SPAN`에서 바꿉니다. 위치가 틀린 곳은 장소 페이지의 "위치가 틀렸나요?" 링크로 알려 주세요. 도움이 됐다면 스타를 눌러 주세요.

## AI 사용 내역

이 저장소의 코드, 문구, 디자인은 Anthropic의 Claude(Claude Code)가 작성했고, 기획 방향과 공개·제출은 저장소 주인이 결정했습니다.
사이트가 보여 주는 AI 추천은 GenRank.com이 각 AI 서비스에 질문해 모은 결과이며, 이 사이트가 AI에게 새로 묻지 않습니다.

출처: GenRank.com · 예보: Open-Meteo (CC BY 4.0) · 10년 관측 기록: NOAA GSOD (퍼블릭 도메인) · 좌표: Wikidata (CC0) · 사진: Wikimedia Commons (사진마다 라이선스 표기) · 지도: © OpenStreetMap 기여자 (ODbL)
