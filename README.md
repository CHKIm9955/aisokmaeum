# AI 추천 여행지, 그 주말의 10년을 소리로 듣습니다

**https://chkim9955.github.io/aisokmaeum/** · 시연 영상: https://youtu.be/qnT3QdgtIIc

<img src="docs/screens/mobile-home.png" width="190" align="right" alt="휴대폰 첫 화면">

**AI 6곳이 권하면, 내 선택이 바뀔까?** 이름을 가린 여행지 두 곳의 그 주말 10년 날씨를 악보와 7초 소리로 듣고 고릅니다. 이름 대신 **AI 몇 곳이 권했는지**(예: 3곳 대 6곳)만 보고 한 번 더 정하면 이름과 사진, AI가 한 말이 열립니다. 다섯 짝, 1분.

**결과는 AI와 나의 이중주.** 왼쪽 귀에 AI 6곳이 모두 권한 다섯 곳, 오른쪽 귀에 내가 고른 다섯 곳의 10년이 14초 동안 함께 울립니다. 같은 곳이면 한 목소리, 다르면 두 목소리, 추천 수를 보고 AI를 따라갔으면 **두 목소리가 가운데에서 하나로 합쳐집니다**. 짝마다 그 줄이 바로 들리고, 글로도 남습니다: "AI 6곳이 모두 권한 곳을 추천 수 보기 전 1번, 본 뒤 4번". 친구와도 할 수 있습니다.

**찾은 사실.** 추천 수는 날씨를 말해 주지 않습니다. [GenRank.com](https://www.genrank.com/ko-kr/c/places-travel-attractions) 12/27 주에 AI 6곳이 모두 권한 국내 32곳의 지난 10년 좋은 날은 평균 33%, 2~3곳만 권한 102곳은 32%([비교한 134곳 전부](https://chkim9955.github.io/aisokmaeum/about.html#sway)). 그리고 AI가 여행지를 소개한 문장 197개 중 무엇이 들리는지 말한 문장은 **0개**([문장 전부](https://chkim9955.github.io/aisokmaeum/said.html)). 그래서 소리로 먼저 고릅니다.

**누가 언제.** AI에게 갈 곳을 물었는데 답마다 같은 유명한 곳만 나와, 내가 가고 싶은 곳인지 모르겠는 사람이 주말 계획을 정하기 전에.

**하는 일.** `▶ 눈 감고 두 곳 듣기` → 왼쪽·오른쪽이나 ← → 로 고르기 → `그대로`·`바꾸기` → 이름과 가기 좋은 주말 → `내 달력에 담기`, `다음 두 곳 듣기`(다섯 짝) → `AI와 나의 이중주 듣기` → `친구에게 내 성부 보내기`. 월요일마다 짝이 바뀌고 지난번과 견줍니다. 받은 AI 답의 글이나 캡처를 넣는 칸도 있습니다.

**API 응답이 짝과 소리를 정합니다.** 몇 곳의 AI가 권했는지가 짝과 물음을, 분야가 파도(섬·해변)와 숲(산)을, 답 원문의 낱말이 계곡물(주왕산 "계곡길 산책")을 정하고, 그 주말 10년의 비·눈·바람·기온이 한 해 0.7초씩 그 위로 지나갑니다. 녹음이 아니라 [sound.js](static/sound.js)가 자료로 합성한 소리입니다.

## 자료 옆의 GenRank.com 링크

이름과 함께 열리는 AI 문장 옆에 그 질문 쪽(`/q/…`), 두 곳의 추천 수 "AI 3/6"과 예시 줄의 곳마다 "AI 6/6"에 그 장소 쪽(`/e/…`)이 붙습니다.

```html
<p class="bfact">AI가 여행지를 소개한 <a href="said.html">197문장</a> 중 들리는 것을 말한 문장은 0개. <a class="src" href="https://www.genrank.com/ko-kr/c/places-travel-attractions">GenRank.com 12/27 주 측정</a></p>
<a href="p/덕유산.html">덕유산</a> 눈꽃 <b>0번</b> <a href="https://www.genrank.com/ko-kr/e/덕유산">AI 6/6</a> …
<a class="src" href="https://www.genrank.com/ko-kr/q/travel-mountains-best-general-2">GenRank.com 12/27 주 측정</a>
```

## 화면 규칙

종이 `#f4f1e8`에 먹 `#1c1b18`, 구획은 괘선, 색은 날씨 판정에만, 먹색으로 채운 단추는 `▶ 눈 감고 두 곳 듣기` 하나([style.css](static/style.css)).

```css
.ears{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.bplay{display:block;width:100%;min-height:52px}
```

배포마다 360×740으로 잰 자리([mobile-check.json](docs/screens/mobile-check.json), px): 제목 129~187 · 규칙 한 줄, 귀 두 칸, 듣기 단추, 센 것 한 줄 193~582 · 붙여 넣는 칸과 `캡처 올리기` 637~685(모두 스크롤 없이). 폭 320~1280 여섯에서 넘친 쪽 0, 글자 대비 4.8:1 이상, 그라데이션·그림자·이모지 0.

## 쪽마다 다른 주소·제목·설명·공유 그림

```python
PAGES = {"place": ("p/{id}.html", "{name} {what} | {site}", "og/p/{id}.png"), "question": ("q/{id}.html", …), …}  # build.py:44
def page_of(kind, desc, body, id="", …):  # :66 쪽마다 주소·제목·설명·그림을 따로
    path, title, og_path = (t.format(site=NAME, id=id, **names) for t in PAGES[kind])
<meta property="og:image" content="{SITE_URL}/{og_path}">  # :104 page()가 쪽마다 적는다
```
```html
<!-- https://chkim9955.github.io/aisokmaeum/p/태백산.html -->
<title>태백산 가기 좋은 시기: 10년 기록으로 찾은 제철 주말 | …</title>
<meta name="description" content="태백산: AI 6곳 중 6곳이 추천. 제철 주말은 10/2–3 (… 산행하기 좋은 날 81%). …">
<meta property="og:image" content="https://chkim9955.github.io/aisokmaeum/og/p/%ED%83%9C%EB%B0%B1%EC%82%B0.png">
<!-- https://chkim9955.github.io/aisokmaeum/q/mountains-hiking-ko.html -->
<title>“등산하기 가장 좋은 산은 어디인가?” AI 답 속 여행지의 제철 주말 | …</title>
```
```json
// url-check.json: sitemap.xml 주소 전부
"ok_200_with_title_description_og_image_source": 1794,
"distinct": {"pages": 1794, "titles": 1794, "descriptions": 1794, "og_images": 1794}
```

## 안 될 때 화면에 나오는 말

```js
// hear.js:855 느린 응답과 요청 실패를 단추 아래에 적는다
capOf(v).textContent = "10년 기록을 받는 중…";
.catch(function () { capOf(v).textContent = "10년 기록을 받지 못했어요. 연결을 확인하고 다시 눌러 주세요."; });
```
```python
# fetch.py:111 새 측정 주일 때만 다시 받고, :128 API가 실패하면 지난 자료로 만들고 까닭을 남긴다
status_file.write_text(json.dumps({"genrank": "stale", "reason": "quota" if isinstance(e, QuotaExceeded) else "error"}))
# build.py:821 한도 초과(429)면 모든 화면에 알림. 그 밖의 실패는 지난 자료와 그 측정 주를 맨 위에 적음
    return f'<p class="stale">{e(NOTICES["error"]["api_quota"].format(week=…))}</p>'
    # 12/27 배포에 실제로 뜬 글: "오늘 쓸 수 있는 GenRank API 요청을 다 써서, 지난번 받은 2026-12-20 주 측정 자료를…"
```

```python
# notices.py:10 빈 결과
"good": "조건에 맞는 곳이 없어요. 거리를 넓히거나 다른 날을 골라 보세요.",
```

배포마다 [flow_check.js](demo/flow_check.js)가 실제로 일으켜 화면에 뜬 글([flow-check.json](docs/screens/flow-check.json) `states`): 위 셋과 "지도를 불러오는 중…".

## 실행 방법

```bash
pip install pillow && export GENRANK_API_KEY=키  # 키가 없으면 python scripts/mock.py
python scripts/fetch.py && python scripts/enrich.py && python scripts/build.py && python scripts/check_site.py
python -m http.server -d site 8000  # 테스트 197개
```

배포는 `deploy.yml`(매일 06:00), 키는 저장소 Secret에만. 코드는 MIT([LICENSE](LICENSE)).

## 쓴 GenRank.com API 경로

`GET https://www.genrank.com/api/v2` ([fetch.py](scripts/fetch.py)): `/runs` 측정 주 · `/models` AI 6곳 · `/categories/{key}/questions`·`/rankings` 분야 7개의 질문과 주간 순위 · `/questions/results?slugs=…` AI 답 원문, 답에 나온 장소, AI별 추천 횟수(듣기 줄의 문장과 "AI 6/6").

## 화면과 코드에서 그대로 옮긴 것 (12/30 배포 뒤 실제 사이트에서 잰 값)

1. **다섯 짝을 마친 화면.** 12/27 주의 짝으로 실제로 끝까지 고른 화면의 글입니다([그림](docs/screens/mobile-duet.png)).
   ```
   AI 6곳이 모두 권한 곳을 5번 중 몇 번 골랐나
     추천 수 보기 전 ■□□□□ 1번 / 본 뒤 ■■■■□ 4번
     AI가 더 많이 권한 쪽으로 3번 바꿨고, 2번은 그대로였습니다.
   AI와 나의 이중주
     설악산 AI 6/6            두 목소리가 하나로 합쳐짐
     경복궁 AI 6/6            처음부터 한 목소리
     불국사 AI 6/6            두 목소리가 하나로 합쳐짐
     국립생태원 AI 3/6        끝까지 두 목소리
     주왕산 AI 6/6            두 목소리가 하나로 합쳐짐
     [▶ AI와 나의 이중주 듣기 (14초)]
     왼쪽 귀는 AI 6곳이 모두 권한 곳(옅은 음), 오른쪽 귀는 내가 고른 곳(진한 음). AI와 한 목소리 4줄, 두 목소리 1줄.
     [친구에게 내 성부 보내기] [고른 5곳을 내 달력에 담기]
   추천 수가 많으면 날씨도 좋을까요? 지난 10년 좋은 날은 AI 6곳이 모두 권한 32곳이 평균 33%, 2~3곳만 권한 102곳이 32%였습니다.
     GenRank.com 여행지 12/27 주 측정 · 비교한 134곳 전부와 세는 법
   ```
   음의 높이는 그날의 낮 최고기온입니다(다섯 음 음계 두 옥타브, `blind.js` `compose`). 바꾼 줄은 앞 다섯 해를 처음 고른 곳, 뒤 다섯 해를 바꾼 곳으로 연주합니다(`lines`). 친구에게 보내는 주소에는 측정 주와 짝마다 0~3 한 글자뿐입니다(`#d=2026-12-27.10201`).
   **이름을 가리고 소리로 고르기.** 첫 화면의 두 귀. 12/27 주의 다섯 짝: 거문도(3)·설악산(6), 경복궁(6)·덕유산국립공원(3), 불국사(6)·가야고분군(2), 국립생태원(3)·울릉도(6), 태안해안국립공원(3)·주왕산(6). 괄호는 권한 AI 수. 소리는 두 겹입니다: 그곳에 있는 것(`blind.py` `sounds`: 파도, 계곡물, 처마 끝 풍경, 갈대, 숲, 발소리)과 그 주말 토·일의 10년(`days`: 관측소의 낮 최고기온과 비·눈·강풍, 하루 0.35초). 어느 쪽이 더 커서 고르지 않게 소리마다 크기를 비슷하게 맞춥니다(`blind.js` `LOUD`). 두 번째 곳을 3초쯤 들어야 고를 수 있고, 고르면(`ask`) 이름은 가린 채 AI 추천 수와 `그대로`·`바꾸기`만, 정하면(`settle`) 이름과 사진, AI 문장이 열립니다. 모두 권한 곳을 추천 수를 보기 전에 몇 번, 본 뒤에 몇 번 골랐는지, 어느 쪽으로 몇 번 바꿨는지 셉니다(`tally`). 기록은 이 기기의 브라우저에만 남고, 다섯 번을 다 고른 주는 다음번에 "지난번에는 …"으로 나옵니다.
   **소리.** 재료는 `static/sound.js`(좌우가 다른 잡음, 물방울·자갈·잎의 짧은 알갱이, 종, 계산으로 만든 울림, 소리가 넘치지 않게 누르는 마지막 단). 12/30에 새로 만들었습니다. 앞 판은 다섯 짝 모두 최대치를 넘어 깨졌고 사이사이 소리가 뚝 끊겼으며, 새 판은 최대치 0.6~0.9, 짝의 크기 차이는 2 LUFS 안쪽입니다.
   **AI의 말을 열 번의 겨울로.** 접어 둔 구획 "AI가 말한 풍경, 가면 만날까"에 그 주 AI 답 한 문장(12/27 주: Claude Haiku 5.5 "태백산(강원 태백): 겨울마다 상고대와 눈꽃…", AI 6곳이 모두 추천), "내가 가려는 주말"을 고르는 칸(남은 겨울 11주, `climate.py` `ahead`), 큰 글씨 결론 한 줄 "태백산 눈꽃, 1/2–3에 간 열 번의 겨울 중 4번"(`climate.py` `hits`: 그 주말 이틀 중 하루라도 눈꽃 볼 날이던 겨울), 해마다의 동그라미 열 개와 올해, 단추 `▶ 열 번의 겨울 듣기`. 누르면 한 해에 1.1초씩 12초: 만난 겨울(2016, 2018, 2020, 2024년)에만 종, 나머지는 낮은 바람, 열한 번째 박은 올해 예보(`hear.js` `tenSchedule`). 그 아래 올해 예보 한 칸과 `이 12초 보내기`, `전날 저녁 8시 알림`(.ics). 주말을 1/9–10으로 바꾸면 5번, 2/13–14는 0번. 두 주말을 10년씩 마주 세워 듣는 맞대기와 16일 × 10년 기록표는 접어 둔 "10년 날씨 기록" 구획에 있습니다.
2. **받은 AI 답으로.** 캡처를 올리거나 글을 붙이면 여행지마다 "1/2–3에 간 열 번 중 몇 번"이 먼저 적히고, 그 아래 **제철 주말**(지난 10년에 좋은 날이 가장 많았던 주말), `▶ 그 주말 10년 듣기`, "AI 6/6", "출처: GenRank.com".
3. **채점표.** 철을 말한 19문장: 기록과 같은 철 2, 볼거리의 철 2, 눈꽃 7. AI 3곳이 눈꽃 산행으로 추천한 산 5곳은 남은 겨울 열한 주말을 다 보아도 열 번의 겨울 중 많아야 5번(태백산 1/9–10, 설악산 1/23–24).
4. **2027년 연차 계획표와 여행 달력.** 추석 6일엔 제철인 AI 추천지 1곳, 5/14(금) 4일엔 47곳.
5. **다시 열면 담아 둔 날짜부터.** 남은 주, 월요일마다 새 판(다음 판 D-n).

휴대폰 360×740 첫 화면, 위에서 몇 px (전체 [docs/phone.md](docs/phone.md))

```
  12 제호 Noto Serif KR 700 14.4px 한 줄, 아래 겹줄
  31 메뉴 한 줄, 높이 44
  80 맨 위 줄 "출처: GenRank.com · 12/27 주 측정", "다음 판 1/4(월) D-5"
 129 h1 "AI 6곳이 권하면, 내 선택이 바뀔까?" 두 줄, 끝 187px
 193 규칙 한 줄 "지난 10년, 이번 주말의 날씨를 소리로 만든 여행지 두 곳. 이름을 가린 채 듣고 더 끌리는 쪽을 고르세요."
     [왼쪽 귀 · 이름 가림] [오른쪽 귀 · 이름 가림] 칸마다 10년 날씨의 악보(높이는 낮 기온, 한 묶음이 한 해, 푸른 음은 비, 빈 음은 눈), 듣는 동안 해와 날씨("2017년 쌀쌀함")
     [▶ 눈 감고 두 곳 듣기]
     다섯 짝 뒤의 예시 "추천 수 보기 전 1번 / 본 뒤 4번"
     센 것 한 줄 "AI가 여행지를 소개한 197문장 중 들리는 것을 말한 문장은 0개. GenRank.com 12/27 주 측정", 끝 582px
 592 "받은 AI 답이 있다면", 줄 끝에 글 단추 "실제 AI 답으로 해 보기"
 637 글로 붙여 넣는 칸 한 줄과 그 옆 [캡처 올리기], 끝 685px (여기까지 스크롤 없이. 누르거나 글이 들어오면 네 줄로 펴짐)
     그 아래 예시(곳마다 "열 번 중 몇 번"), 나머지 여덟 구획은 한 줄 "10년 기록, 여행 달력, 연휴"로 접어 둠. 쪽 전체 1,376px(1.9화면)
```

화면 그림: [첫 화면](docs/screens/mobile-home.png) · [채점표](docs/screens/mobile-said.png) · [PC](docs/screens/desktop-home.png)

```css
/* static/style.css :6 :25 :15 발췌. 종이·먹·괘선, 빨간 펜 #c8281c */
:root{--paper:#f4f1e8; --ink:#1c1b18; --rule:#d8d2c2; --serif:"Noto Serif KR"; --body:16px}
@media (max-width:600px){:root{--body:15px; --h1:1.42rem; --mast-dir:column}}
```

```python
# scripts/build.py:44 발췌. 쪽 종류마다 주소·<title>·og:image가 다르고, 겹치면 배포를 멈춤
PAGES = {
    "place":    ("p/{id}.html", "{name} {what} | {site}", "og/p/{id}.png"),
    "question": ("q/{id}.html", "“{name}” AI 답 속 여행지의 제철 주말 | {site}", "og/q/{id}.png"),
    …}
# → /p/제주.html <title>제주 가기 좋은 시기: 10년 기록으로 찾은 제철 주말 | …</title>
#   <meta name="description" content="제주: AI 6곳 중 6곳이 추천. 제철 주말은 10/16–17 (… 좋은 날 76%). …">
# 자료 옆 링크와 측정 주 → <a class="src" href="https://www.genrank.com/ko-kr/e/태백산">AI 6/6 · 12/27 주까지 4주</a>
f'<a class="src" href="{e(gr_entity_short(f["slug"]))}">AI {f["ai_count"]}/{total} · {week_tag()}</a></span>'
# :770 API 한도 초과면 모든 쪽에 알림(fetch.py:122 어떤 실패든 지난 자료로)
return f'<p class="stale">{e(NOTICES["error"]["api_quota"].format(week=…))}</p>'
```

- **따로 열리는 주소**: 장소 `/p/태백산.html` 등 1,741 · 질문 `/q/mountains-hiking-ko.html` 등 30 · 분야 `/t/mountain.html` 등 7 · 달 `/m/10.html` 등 12. sitemap 1,794개 모두 200, 제목·설명·`og:image` 각 1,794가지(`url-check.json`).
- **11쪽 전수 검사**: 요소 11,169개에 그라데이션·그림자·색 띠·이모지 0, 가로 넘침 0px(`mobile-check.json`).

```js
// 화면의 상태 안내(notices.py). 실제 화면 docs/screens/state-*.png
say(N.slow.cap_load); // 느림 "글자 읽는 도구를 받는 중…"
say(N.empty.cap_text); // 빈 결과 "캡처에서 글자를 읽지 못했어요. …"
status.textContent = N.error.data; // app.js 요청 실패 "데이터를 읽지 못했어요. 새로고침해 주세요."
```

## 다시 올 이유: 무엇이 언제 바뀌나

| 언제 | 바뀌는 것 | 코드 |
|---|---|---|
| 다시 열 때 | 고친 캡처 아래 `날짜를 내 달력에 담기`로 담아 둔 곳이 맨 위 한 줄에 먼저: "12/16 방문 뒤 AI 추천 순위가 오른 곳 3곳 · 제철 소식 8곳이 한 주씩 가까워짐 · 담아 둔 태백산 51주 뒤". 담아 둔 곳이 이번 주말이면 실제 예보 판정부터 | `static/capture.js:16` `#cap-pin`, `static/since.js` |
| 매주 월요일 | 새 주말판. 이번 주 제철 소식, "지난 판과 달라진 것", 맨 위의 "다음 판 12/28(월) D-2" | `scripts/yearplan.py` `news()`·`changes()`, `build.py` `folio()` |
| GenRank.com의 새 측정 주 | 첫 화면의 고친 답안지(그 주의 실제 답)와 채점표, AI 추천 횟수와 순위, "새 측정 주에 AI 추천 순위가 오른 곳" (12/27 주: 창덕궁 유산 76위 → 36위, 광교산 산 83위 → 45위) | `yearplan.py` `movers()` |
| 매일 06:00 | 사이트를 열지 않아도 | 구독한 캘린더에 제철인 곳이 있는 주말마다 일정이 들어오고(`feed.ics`), 달력에 넣은 일정은 전날 금요일 저녁 8시 알림이 그 장소의 실제 예보로 이어짐 | `scripts/feed.py`, `static/app.js` |

지난 방문 기록은 이 기기에만 둡니다(`localStorage`). 처음 온 사람도 주소 뒤에 [`?since=last`](https://chkim9955.github.io/aisokmaeum/?since=last#since)를 붙이면 한 주 전에 다녀간 사람의 화면을 볼 수 있습니다.

## 빈 결과, 느린 응답, API 오류를 화면에서 알리는 곳

안내 문구 37개는 `scripts/notices.py` 한 파일에 `empty`(16)·`slow`(8)·`error`(13)로 나뉘어 있습니다. 빌드가 이 문구를 첫 HTML에 쓰고 `static/notices.js`로도 내보내, 화면 스크립트가 같은 문구를 씁니다. 아래 "실제 화면"은 12/27에 배포된 사이트에서 그 상황을 만들어 찍은 것입니다(`demo/flow_check.js`).

| 상황 | 화면에 나오는 것 | 실제 화면 | 코드 |
|---|---|---|---|
| **빈 결과** | 이번 주말 판(서울 출발, 60km 안, 실내): "조건에 맞는 곳이 없어요. 거리를 넓히거나 다른 날을 골라 보세요."와 `150km까지 넓히기` 버튼. 붙여 넣은 글: "아는 여행지를 찾지 못했어요. … '설악산', '해운대'처럼 이름을 적어 보세요." 달력: "이 거리 안에는 3월이 제철인 야외 추천지가 없습니다." 캡처: "캡처에서 글자를 읽지 못했어요. 글씨가 또렷하게 보이도록 다시 캡처하거나, AI 답을 글로 붙여 넣어 주세요.", "글자는 읽었지만 아는 여행지 이름이 없어요. … 여행지 이름이 보이게 캡처해 주세요." | [state-empty.png](docs/screens/state-empty.png), [state-capture-empty.png](docs/screens/state-capture-empty.png) | `app.js` `render()`, `calendar.js` `look()`·`render()`, `capture.js` `run()`, `build.py` `news_section()` |
| **느린 응답** | 지도를 받는 동안 "지도를 불러오는 중…", 지도 그림이 8초 넘게 안 오면 "지도 그림이 늦게 오고 있어요." 예보가 36시간 넘게 그대로면 "예보가 … 기준이라 오래됐어요. 실제 날씨와 다를 수 있습니다." 캡처를 처음 올리면 "글자 읽는 도구를 받는 중… 처음 한 번만 약 6MB를 받고, 캡처는 이 기기 밖으로 나가지 않습니다.", 20초를 넘기면 "글자 읽기가 오래 걸리고 있어요. 조금 더 기다리거나, AI 답을 글로 붙여 넣으면 바로 됩니다." | [state-slow.png](docs/screens/state-slow.png) | `app.js` `baseMap()`, `capture.js` `read()` |
| **요청 실패** | "지도를 불러오지 못했어요. 새로고침해 주세요.", "지도 그림 일부를 받지 못했어요. 점과 목록은 그대로 쓸 수 있습니다.", "위치 권한이 꺼져 있어요. 출발 도시를 골라 주세요.", "데이터를 읽지 못했어요. 새로고침해 주세요." 캡처: "글자 읽는 도구를 받지 못했어요. 연결을 확인하고 다시 올리거나, AI 답을 글로 붙여 넣어 주세요.", "그림을 열지 못했어요. PNG나 JPG로 된 캡처를 올려 주세요." | [state-error.png](docs/screens/state-error.png) | `app.js` `baseMap()`, `capture.js` `read()`, `notices.py` `error` |
| **API 오류** | GenRank.com이 한도 초과(HTTP 429)로 답하지 않으면 지난 측정 자료로 배포하고 "오늘 쓸 수 있는 GenRank API 요청을 다 써서, 지난번 받은 2026-12-20 주 측정 자료를 보여 드립니다."를 띄웁니다(한도를 다 쓴 12/22 오후 배포가 이 상태였습니다). 서버 오류와 시간 초과는 5번까지 다시 묻습니다. | 실제 사이트의 모든 쪽 아래 | `fetch.py` `get()`·`QuotaExceeded`, `build.py` `stale_note()` |

10년 듣기(`static/hear.js`)도 같은 세 상황을 알립니다. 느림: "10년 기록을 받는 중…", 빈 결과: "이곳은 10년 기록표가 없어 들려 드릴 수 없어요.", 실패: "10년 기록을 받지 못했어요. 연결을 확인하고 다시 눌러 주세요."와 "소리 파일을 만들지 못했어요. 다시 눌러 주세요". 소리를 못 내는 브라우저에서는 같은 박자로 글자만 지나가고 그 사실을 끝에 적습니다.

스크립트가 꺼져 있어도 첫 HTML에 서울 기준 열두 달 달력, 10년 기록표, 이번 주 제철 소식, 2027년 연휴가 들어 있습니다(접어 둔 구획도 `<details>` 안에 그대로 있습니다).

## 휴대폰 화면: 코드와 잰 값

색, 글꼴, 치수는 `static/style.css` 맨 위에서 정하고 휴대폰 값은 바로 아래 `@media`에서 바꿉니다. 이 구획은 모든 쪽의 첫 HTML `<style>`에도 들어갑니다(`build.py` `critical_css()`). 아래는 그 가운데 일부입니다.

```css
:root{ --paper:#f4f1e8; --ink:#1c1b18; --good:#2f6b4f; --meh:#84600f; --bad:#b4432d; --snow:#3d6788;
  --body:16px; --h1:clamp(1.55rem,4.6vw,2.35rem); --mast-dir:row }
/* 휴대폰(600px 아래): 본문 15px, 머리글 22.7px, 제호와 메뉴는 두 줄 */
@media (max-width:600px){
  :root{ --body:15px; --h1:1.42rem; --mast-dir:column }
}
/* 둘째 구획(첫 HTML에는 넣지 않음): 달력 한 줄은 [달 38px | 사진 72px | 내용], 10년 기록표 높이 84px, 넓은 화면(900px 위)은 달력과 연휴 목록 두 단 */
:root{ --cm-cols:52px 96px minmax(0,1fr); --rec-h:108px; --months-cols:1fr }
@media (max-width:600px){ :root{ --cm-cols:38px 72px minmax(0,1fr); --rec-h:84px } }
@media (min-width:900px){ :root{ --months-cols:1fr 1fr; --cm-cols:44px 96px minmax(0,1fr) } }
```

`demo/mobile_check.js`가 360×740 화면으로 11쪽을 열어 재고, 같은 쪽을 PC 1280px로도 열어 달라지는 것을 적습니다. 배포 전에는 만든 사이트를 재서 [사이트에 공개](https://chkim9955.github.io/aisokmaeum/screens/mobile-check.json)하고, 배포 뒤에는 실제 사이트를 재서 [docs/screens/mobile-check.json](docs/screens/mobile-check.json)에 둡니다.

| 12/31 배포 뒤 실측, 360px | 값 |
|---|---|
| 잰 쪽 | 첫 화면, AI 답을 붙여 넣은 뒤, 한 주 전에 다녀간 사람의 첫 화면, 이번 주말 판, 그 지도, 장소, 질문, 달, 테마, 근거(AI 답 문장 전부), 만든 방법 |
| 가로 넘침 | 11쪽 모두 0px |
| 본문 | Pretendard 15px, 줄 높이 24px (PC 16px) |
| 머리글(h1) | Noto Serif KR 700, 22.7px (두 줄) |
| 좌우 여백 | 20px |
| 가장 작은 글자 / 누르는 곳 | 12px / 24×31px (주요 버튼 40px 이상) |
| 글자와 바탕의 명암비 | 본문 15.2:1, 가장 옅은 글자 4.8:1 |
| 첫 HTML의 달력 | 스크립트가 그린 열두 달과 같음 |

첫 화면이 위에서부터 어떻게 놓이는지도 잽니다(같은 파일의 `first_screen`, 글로 옮긴 배치도는 [docs/phone.md](docs/phone.md)). 제호부터 글로 붙여 넣는 칸까지 360×740 첫 화면 안에 통째로 들어옵니다: 머리글 129~187px, 이름을 가리고 고르기(규칙 한 줄, 귀 두 칸, 단추 `▶ 눈 감고 두 곳 듣기`, 다섯 짝 뒤의 예시, 센 것 한 줄) 193~582px, 이름표 "받은 AI 답이 있다면" 592~637px, 글로 붙여 넣는 칸과 그 옆 `캡처 올리기` 637~685px. 쪽 전체는 1,376px(1.9화면)입니다(모두 펼치면 14,481px). 귀 두 칸과 단추들이 스크롤 없이 통째로 보이지 않으면 실측 전체가 실패(`all_ok: false`)로 기록됩니다.

| 위에서부터 | 위치 | 글꼴 | 글자색 |
|---|---|---|---|
| 제호 (한 줄) | 12px | Noto Serif KR 700, 14.4px | `#1c1b18` |
| 메뉴 (한 줄, 높이 44px) | 31px | Pretendard 14.1px | `#1c1b18` |
| 맨 위 한 줄("출처: GenRank.com · 12/27 주 측정", "다음 판 1/4(월) D-5") | 80px | Pretendard 12px | `#56524a` |
| 하는 일 한 문장(h1) "AI 6곳이 권하면, 내 선택이 바뀔까?" | 129px, 2줄, 아래 끝 187px | Noto Serif KR 700, 22.7px | `#1c1b18` |
| 이름을 가리고 고르기: 규칙 한 줄, 귀 두 칸(10년 날씨의 악보), 단추 `▶ 눈 감고 두 곳 듣기` 하나(높이 52px), 다섯 짝 뒤의 예시, 센 것 한 줄 | 193px, 아래 끝 582px | Pretendard 15px, 가린 이름은 Noto Serif KR 700 | `#1c1b18` |
| 이름표 "받은 AI 답이 있다면" (위에 옅은 선) | 592px, 아래 끝 637px | Pretendard 600, 13.8px | `#56524a` |
| 이름표 줄 끝의 글 단추 '실제 AI 답으로 해 보기' | 593px, 아래 끝 637px | Pretendard 600, 13.8px | `#1c1b18` |
| 글로 붙여 넣는 칸 (휴대폰에서는 한 줄, 누르거나 글이 들어오면 네 줄) | 637px, 아래 끝 685px (첫 화면 740px 안) | Pretendard 16px | `#1c1b18` |
| 칸 옆의 '캡처 올리기' 단추 | 637px, 아래 끝 685px | Pretendard 600, 14.7px | `#1c1b18` (먹색 테두리) |
| 예시 한 줄 "구글 AI 개요의 이번 주 답, 1/2–3에 간 열 번 중 덕유산 눈꽃 0번 AI 6/6 태백산 눈꽃 4번 AI 6/6" | 699px, 아래 끝 822px | Pretendard 14.1px | `#56524a` |
| "캡처는 이 기기에서만 읽습니다." (담아 둔 주말이 있으면 그 주말 예보) | 836px, 아래 끝 860px | Pretendard 15px | `#56524a` |
| 한 줄로 접은 나머지 "10년 기록, 여행 달력, 연휴 (접어 둔 여덟 구획 펼치기)": 누르면 제목 줄 여덟(하나 47px)이 나오고, 다시 누르면 그 구획이 펼쳐짐 | 단추 줄 하나 | Noto Serif KR 700 | `#1c1b18` |

| 달라지는 것 (`responsive`) | 휴대폰 360px | PC 1280px |
|---|---|---|
| 제호와 메뉴 | 두 줄로 쌓음 | 한 줄에 나란히 |
| 본문 글자 | 15px | 16px |
| 머리글 글자 | 22.7px | 37.6px |
| 머리글 줄 수 | 2줄 | 1줄 |
| 붙여 넣기 칸 높이 | 48px (누르면 118px) | 118px |
| 쪽 전체 길이(구획을 접은 채) | 1376px | 1310px |
| 본문 폭 | 360px | 880px |
| 10년 기록표 한 장 높이 | 84px | 108px |
| 열두 달 달력 | 1단 | 2단 |
| 달력 한 줄의 칸 | 38px 72px 190px | 44px 96px 230px |
| 연휴 목록 | 1단 | 2단 |

## 쪽마다 다른 주소, 제목, 설명, 공유 그림

정적 HTML 1,794쪽(장소 1,741, 질문 30, 달 12, 테마 7, 첫 화면, 이번 주말 판, 만든 방법, 근거)입니다. 쪽 종류마다 주소·제목·공유 그림을 정한 표가 `scripts/build.py` 맨 위에 있고, 설명은 쪽을 만드는 함수가 그 쪽 내용으로 씁니다.

```python
PAGES = {
    # 종류       주소              제목                                               공유 그림
    "home":     ("",              "{site} | 제철 주말 {cal}", "og/index.png"),
    "place":    ("p/{id}.html",   "{name} {what} | {site}",                           "og/p/{id}.png"),
    "month":    ("m/{id}.html",   "{id}월에 가기 좋은 AI 추천 여행지 {n}곳 | {site}",    "og/m/{id}.png"),
    "question": ("q/{id}.html",   "“{name}” AI 답 속 여행지의 제철 주말 | {site}",       "og/q/{id}.png"),
    "theme":    ("t/{id}.html",   "AI 추천 {name} {n}곳, {what} | {site}",             "og/t/{id}.png"),
    "weekend":  ("weekend.html",  "떠나기 전 확인: {day} 예보로 다시 본 AI 추천지 | {site}", "og/weekend.png"),
    "about":    ("about.html",    "만든 방법 | {site}",                                "og/about.png"),
    "said":     ("said.html",     "AI가 여행지를 소개한 문장 {n}개, 몇 월을 말한 문장 {m}개 | {site}", "og/said.png"),
}
```

제목·설명·canonical·공유 그림(그 쪽 내용으로 그린 1200×630, `scripts/og.py`)·구조화 데이터(JSON-LD) 가운데 하나라도 빠지거나 두 쪽이 같은 제목·설명·그림을 쓰면 `check_site.py`가 배포를 멈춥니다. 배포 뒤에는 `demo/url_check.js`가 sitemap의 주소 1,794개를 하나씩 실제로 열어 200 응답, 제목, 설명, `og:image`, "출처: GenRank.com"을 보고, 공유 그림 파일 1,794개도 하나씩 요청합니다. 12/27 실제 사이트는 모두 통과했고 제목 1,794가지, 설명 1,794가지, 공유 그림 1,794가지로 겹치는 쪽이 없습니다([url-check.json](docs/screens/url-check.json)). 12/27 배포에서 나온 [`/p/설악산.html`](https://chkim9955.github.io/aisokmaeum/p/%EC%84%A4%EC%95%85%EC%82%B0.html):

```html
<title>설악산 가기 좋은 시기: 10년 기록으로 찾은 제철 주말 | AI 추천 여행지, 그 주말의 10년을 소리로 듣습니다</title>
<meta name="description" content="설악산: AI 6곳 중 6곳이 추천. 제철 주말은 5/29–30 (지난 10년 산행하기 좋은 날 78%). 이번 주말 예보 토 … / 일 …. AI 답 원문과 8일 예보.">
<link rel="canonical" href="https://chkim9955.github.io/aisokmaeum/p/%EC%84%A4%EC%95%85%EC%82%B0.html">
<meta property="og:image" content="https://chkim9955.github.io/aisokmaeum/og/p/%EC%84%A4%EC%95%85%EC%82%B0.png">
<!-- 본문 끝 -->
<script type="application/ld+json">{"@context": "https://schema.org", "@type": "TouristAttraction", "name": "설악산", "url": "…/p/%EC%84%A4%EC%95%85%EC%82%B0.html", "description": "…",
  "sameAs": ["https://www.genrank.com/ko-kr/e/%EC%84%A4%EC%95%85%EC%82%B0"], "geo": {"@type": "GeoCoordinates", "latitude": 38.11887, "longitude": 128.46722}}</script>
```

구조화 데이터는 쪽 종류에 맞춰 씁니다(`build.py` `LD_TYPE`): 첫 화면 `WebSite`, 달·질문·테마·이번 주말 판 `CollectionPage`, 장소 `TouristAttraction`(좌표와 GenRank.com 원래 페이지 `sameAs`), 근거 쪽 `Dataset`. 설명의 예보 문구는 배포할 때마다 그날 예보로 바뀝니다. `<head>`를 짧게 두려고 구조화 데이터는 본문 끝에 넣었고, 그래서 "출처: GenRank.com"이 모든 쪽의 첫 HTML 5,000자 안에 옵니다.

| 주소 | 제목 (12/27 배포) |
|---|---|
| [`/`](https://chkim9955.github.io/aisokmaeum/) | AI 추천 여행지, 그 주말의 10년을 소리로 듣습니다 \| 제철 주말 2027년 여행 달력 |
| [`/m/10.html`](https://chkim9955.github.io/aisokmaeum/m/10.html) 달마다 | 10월에 가기 좋은 AI 추천 여행지 40곳 |
| [`/q/mountains-hiking-ko.html`](https://chkim9955.github.io/aisokmaeum/q/mountains-hiking-ko.html) 질문마다 | “등산하기 가장 좋은 산은 어디인가?” AI 답 속 여행지의 제철 주말 |
| [`/t/mountain.html`](https://chkim9955.github.io/aisokmaeum/t/mountain.html) 테마마다 | AI 추천 산 69곳, 곳마다 다른 제철 주말 |
| [`/weekend.html`](https://chkim9955.github.io/aisokmaeum/weekend.html) | 떠나기 전 확인: 1/2–3 예보로 다시 본 AI 추천지 |
| [`/said.html`](https://chkim9955.github.io/aisokmaeum/said.html) | AI가 여행지를 소개한 문장 197개, 몇 월을 말한 문장 0개 |
| [`/about.html`](https://chkim9955.github.io/aisokmaeum/about.html) | 만든 방법 |

| 쪽 종류 | 쪽 수 | 실제로 연 주소 | 그 쪽의 공유 그림 (`og:image`) |
|---|---|---|---|
| 장소 | 1,741 | [`/p/제주.html`](https://chkim9955.github.io/aisokmaeum/p/%EC%A0%9C%EC%A3%BC.html) | [`/og/p/제주.png`](https://chkim9955.github.io/aisokmaeum/og/p/%EC%A0%9C%EC%A3%BC.png) |
| 질문 | 30 | [`/q/beaches-world-ko.html`](https://chkim9955.github.io/aisokmaeum/q/beaches-world-ko.html) | [`/og/q/beaches-world-ko.png`](https://chkim9955.github.io/aisokmaeum/og/q/beaches-world-ko.png) |
| 달 | 12 | [`/m/4.html`](https://chkim9955.github.io/aisokmaeum/m/4.html) | [`/og/m/4.png`](https://chkim9955.github.io/aisokmaeum/og/m/4.png) |
| 테마 | 7 | [`/t/park.html`](https://chkim9955.github.io/aisokmaeum/t/park.html) | [`/og/t/park.png`](https://chkim9955.github.io/aisokmaeum/og/t/park.png) |
| 근거 | 1 | [`/said.html`](https://chkim9955.github.io/aisokmaeum/said.html) | [`/og/said.png`](https://chkim9955.github.io/aisokmaeum/og/said.png) |

전체 주소는 [sitemap.xml](https://chkim9955.github.io/aisokmaeum/sitemap.xml)에 쪽마다의 공유 그림 주소(`image:loc`)와 함께 있고, 고른 조건도 주소에 남습니다(`weekend.html?from=부산&day=sun&theme=mountain&view=map`, 보낸 달력은 `?cal=…`).

## 디자인과 검사

주말판 신문 지면으로 정했습니다.

- **색**: 종이색 `#f4f1e8`, 먹색 `#1c1b18`. 뜻이 있는 색은 판정 셋(좋음, 애매, 피하세요)과 눈꽃, 그리고 10년 기록표의 날씨 넷(비나 눈, 강풍, 추움, 더움)뿐입니다.
- **순서**: 하는 일 한 문장(h1) → 이름을 가리고 고르기(`#blind`: 규칙 한 줄, 귀 두 칸, 단추 하나, 센 것 한 줄) → 이름표 "받은 AI 답이 있다면"(줄 끝에 글 단추 `실제 AI 답으로 해 보기`) → 글로 붙여 넣는 칸과 그 옆 `캡처 올리기`(여기까지가 360×740 휴대폰 첫 화면) → 예시 한 줄(누구의 이번 주 답인지, 곳마다 "열 번 중 몇 번", GenRank.com 측정 주) → 다시 올 이유 한 줄 → 이번 주말 한 줄(이번 주말이 제철인 곳이 있는 주에만, 매주 바뀜) → 나머지는 한 줄(`details#more`, "10년 기록, 여행 달력, 연휴"). 누르면 접어 둔 구획 여덟이 나옵니다(AI가 말한 풍경을 그 주말에 간 열 번의 종으로 듣는 줄, AI 답에 빨간 펜을 대 본 근거(큰 숫자 둘과 고친 답안지 견본), 10년 날씨 기록과 두 주말 맞대어 듣기, 지난 판과 달라진 것, 이번 주 제철 소식, 2027년 연휴와 연차, 열두 달 달력과 달별 보기, 질문별 보기). 접어 둔 구획은 닫혀 있을 때 제목 한 줄씩 차례로 놓이고, 누르거나 메뉴·`#이름` 주소로 오면 그 자리에서 쪽 너비로 펼쳐집니다(`static/calendar.js` `unfold()`, `static/style.css` `.folds`). 듣기 줄의 동그라미와 올해 칸은 스크립트가 첫 HTML의 기록(주말마다 160글자)으로 그립니다(`static/hear.js` `tenInit()`; 스크립트가 꺼져도 결론 한 줄과 센 법은 첫 HTML에 그대로 있습니다). 기록표는 색 둘(좋은 날 `#2f6b4f`이나 눈꽃 볼 날 `#3d6788`, 그 밖의 날은 옅게)이고 기록 없는 날은 종이색입니다.
- **구획**: 괘선(겹줄, 먹선, 옅은 선)으로만 나눕니다. 그라데이션, 유리 효과, 그림자, 이모지, 색 띠 카드, 카드 격자가 없고, `check_site.py`가 `gradient(`·`backdrop-filter`·`box-shadow`와 이모지를 찾으면 배포를 멈춥니다.
- **전수 검사**: `demo/mobile_check.js`가 11쪽의 보이는 요소 11,169개를 하나씩 보아 그라데이션 0, 그림자 0, 흐림 효과 0, 왼쪽 색 띠 0, 이모지 0을 확인했습니다. 둥근 테두리는 채점표에서 "기록과 같은 철 ○"에 친 빨간 펜 동그라미(`.tag.pen.same`) 하나뿐입니다. 쓰인 글꼴은 Noto Serif KR과 Pretendard(코드 글자만 고정폭), 글자색 9가지, 면 색 10가지입니다([mobile-check.json](docs/screens/mobile-check.json)의 `design_summary`).
- **그래프는 둘**: 앞으로 1년(주말 52개)을 초록 다섯 단계로 칠한 띠, 그리고 같은 주말의 10년을 날 하나하나로 보이는 기록표. 제철 주말만 먹색 테두리. 소리로 들을 때 나오는 해마다의 막대 열 개는 이 기록표와 같은 색을 씁니다(`.hb`).

배포마다 도는 검사는 다섯입니다. 규칙 테스트 197개(`tests/`)와 만든 쪽 전부를 보는 `check_site.py`는 어기면 배포를 멈춥니다. 휴대폰 실측(`demo/mobile_check.js`), 핵심 흐름(`demo/flow_check.js`), 모든 주소 확인(`demo/url_check.js`)은 결과를 공개하고 어긋나면 배포 기록에 경고를 남깁니다. 핵심 흐름은 실제 브라우저로 37단계를 눌러 봅니다([flow-check.json](docs/screens/flow-check.json)): 첫 화면의 맞대기에 날 수 둘(이번 주는 눈꽃 볼 날)과 10년씩 마주 선 기록표가 보이고 그 수가 기록표에서 센 것과 같은지, `▶ 10년 맞대어 듣기`를 누르면 한 해씩 번갈아 줄이 켜지며 수가 올라가고 끝나면 한 줄이 남는지, 맞대기의 칸을 훑으면 그날이 적히는지, 한쪽 듣기 단추를 누르면 10년이 한 해씩 지나가고, 끝난 뒤 한 줄의 날 수가 기록표와 같은지, 다 들은 막대를 손가락으로 훑으면 그 해만 다시 들리고 기록표의 칸을 훑으면 그날의 소리와 판정이 적히는지, 듣기 줄의 인용문이 채점표(`said.html`)의 답 원문에 그대로 있는지(말한 철을 맞대는 주에는 첫 단추가 그 철인지), 같은 기록표를 두 번 소리로 만들면 같은 소리이고 다른 기록표와는 다른지(12/27: 표본 차이 1 눈금, 다른 단추의 기록표와는 25,134 눈금), 첫 화면에서 스크롤 없이 `캡처 올리기`와 붙여 넣기 칸이 보이는지, 근거 구획의 고친 답안지 견본이 단추를 누르기 전에 그려져 있고 그 총평이 같은 답을 실제로 돌린 결과와 같은지, 휴대폰 캡처를 올리면 붙여 넣었을 때와 같은 곳을 읽어 빨간 펜으로 적고 밖으로 나간 요청이 0건인지([고친 캡처](docs/screens/mobile-capture.png)), PC 전체 화면 캡처(1920×1080, 옆에 채팅 목록)를 Ctrl+V로 붙여도 같은 판정인지([고친 캡처](docs/screens/pc-capture.png)), 견본 답을 채점한 뒤 그 아래 `날짜를 내 달력에 담기`로 담고 다시 열면 맨 위 한 줄에 담아 둔 곳이 나오는지, 글자 없는 그림과 도구를 받지 못했을 때의 안내, 접어 둔 구획 다섯이 제목 줄·메뉴·`#이름` 주소로 펼쳐지는지, 빈 칸과 모르는 글 안내, AI 답에 날짜 붙이기, 달력에 담기, 다른 곳으로 바꾸고 되돌리기, 캘린더 파일, 보낸 링크, 지난 받은 달력 안내, 출발지 바꾸기, 이번 주말 판의 날 바꾸기, 옛 링크 넘기기, 제철 소식, 다음 판 D-n, 다시 온 사람의 맨 위 한 줄, `?since=last` 미리 보기, 구독 파일, 연휴와 10년 기록표, 연차를 붙인 연휴의 규칙, 연차 계획표(줄마다 두 계획과 캘린더 파일, 고른 줄이 다시 열어도 남는지), 근거 쪽의 문장 수가 첫 화면과 같은지, 그리고 빈 결과·느린 응답·요청 실패 화면.

## 이번 주에 나온 발견

GenRank.com 2026-12-27 주 측정, 12/27 배포. 첫 화면에서 매일 다시 셉니다.

- AI 3곳이 눈꽃 산행으로 추천한 산 5곳은, 지난 10년 눈꽃 볼 날(눈 온 뒤 사흘 안의 맑고 추운 날)이 가장 잦았던 주말에도 태백산 32%, 설악산 23%, 계방산 21%, 덕유산·태기산 18%였습니다. 가장 잦은 곳도 기록이 있는 날 셋 중 하나입니다.
- 철을 말한 19문장을 10년 기록과 맞춰 보면 기록과 같은 철 2, 다른 철 0, 볼거리(꽃·단풍·계곡·여름 바다)가 철을 정해 고치지 않은 문장 2, 눈꽃 7, 맞춰 보지 않은 문장 8입니다([문장마다의 판정](https://chkim9955.github.io/aisokmaeum/said.html)). 구글 AI 개요가 단풍 명산으로 꼽은 오대산은 단풍철 주말 평균이 39%, 그중 가장 좋았던 10/2–3이 61%, 한 해로는 5/29–30이 79%입니다.
- AI 6곳이 모두 추천한 야외 32곳은 지난 10년 이맘때 나들이하기 좋은 날이 평균 2%였고, 저마다의 제철 주말에는 평균 82%입니다. 제주는 1% → 10/16–17에 76%, 설악산은 0% → 5/29–30에 78%, 지리산은 0% → 10/23–24에 81%입니다.
- 그 32곳 가운데 제철 주말이 가장 한결같았던 곳은 불국사입니다. 10/23–24 무렵 149일 중 125일이 좋은 날이었고, 그 주말 이틀이 모두 좋았던 해가 10년 중 9번입니다. 이맘때(1/2–3 무렵)는 145일 중 1일입니다.
- AI 답에서 이 야외 여행지들을 소개한 문장 197개 중 계절을 말한 문장은 10%(19개), 몇 월인지 말한 문장은 0개입니다. AI마다 세어도 같습니다(Claude Haiku 5.5 59문장, 구글 AI 개요 47, Gemini 3.5 Flash-Lite 28, GPT-6 Luna 27, 네이버 AI 브리핑 25, 네이버 AI탭 11, 모두 0개). "경복궁, N서울타워, 국립중앙박물관"처럼 소개하는 말 없이 이름만 늘어놓은 답 65개는 세지 않았습니다. 문장 전부와 원문 링크는 [근거 쪽](https://chkim9955.github.io/aisokmaeum/said.html)에 있습니다.
- 지난 측정 주(12/20)에는 Claude Haiku 5.5가 여름 계곡 산행으로 꼽은 주왕산이 첫 화면에 올랐습니다: 여름의 가장 좋은 주말 6/5–6 무렵 136일 중 좋은 날 32일, 기록의 제철 10/23–24 무렵 150일 중 138일. 답이 바뀌면 첫 화면도 바뀝니다.
- 2027년에 연차 하루로 가장 길게 쉬는 조합은 추석입니다. 9/13(월) 하루를 내면 9/11–16 엿새를 쉽니다. 그런데 그때 제철인 AI 추천지는 설악산 1곳뿐입니다. 5/14(금) 하루를 내면 5/13–16 나흘을 쉬고, 그때는 덕유산·지리산 등 47곳이 제철입니다.
- 2027년에 사흘 이상 쉬는 연휴는 10번입니다. 노동절 연휴(5/1–3)에는 덕유산·태백산·소백산 등 38곳이, 한글날 연휴(10/9–11)에는 덕유산·한라산·수원화성 등 109곳이 제철입니다. 새해 첫 연휴(1/1–3)에는 지리산이 눈꽃 제철입니다.
- 이번 주 제철 소식(1/2–3 주말판): 이번 주말이 제철인 AI 추천지는 없습니다. 앞으로 4주 안에 제철을 맞는 곳은 7곳이고, 지리산·태백산·덕유산·계방산은 2주 뒤(1/16–17)부터 눈꽃 제철입니다.

## 누가, 언제 쓰나

- **AI가 추천한 곳이 그 주말에 정말 좋은지 궁금할 때.** 첫 화면의 듣기 단추나 장소 쪽 기록표의 `▶ 10년 듣기`를 누르면 12초 만에 답이 들립니다. 표를 읽지 않아도 "10년 내내 찬 바람"인지 "10년 내내 새소리"인지 알 수 있고, 다 들은 뒤 `이 12초를 소리 파일로 보내기·저장`으로 같이 갈 사람에게 보냅니다.
- **AI 여행 추천 캡처를 받았을 때.** 단톡방에 올라온 캡처든 내가 AI에게 물어 찍은 캡처든, 어디인지만 있고 언제인지는 없습니다. `캡처 올리기`로 올리면(PC는 Ctrl+V) 그 그림 위에 빨간 펜으로 갈 날짜가 적혀 돌아오고, `고친 캡처 저장`·`보내기`로 그 방에 되돌려 보냅니다.
- **새해 연차 계획을 낼 때.** 답을 글로 붙여 넣으면 받은 글이 여행지 이름 뒤에 날짜가 끼워진 채 그대로 돌아옵니다(`날짜 붙인 답 복사`로 같이 갈 사람에게, `AI에게 되물을 문장 복사`로 그 날짜에 맞춘 일정을 AI에게 다시 묻기). 그 아래 장소마다 AI 추천 수(GenRank.com 링크), 제철 주말, 1년 띠, 10년 기록이 붙고 `내 달력에 담기`로 이어집니다. "2027년 연휴 10번"과 그 아래 "연차를 붙이면"에서 연휴마다, 연차 낼 날마다 그때 제철인 곳을 바로 고를 수도 있습니다.
- **올해 갈 곳을 정할 때.** 출발지와 범위를 고르면 달력이 바뀝니다. 달마다 `다른 곳`으로 바꾸고 `내 캘린더에 넣기`(.ics)나 `같이 갈 사람에게 보내기`(링크)로 내보냅니다.
- **매주 월요일.** 새 주말판의 "이번 주 제철 소식"에 이번 주말이 제철인 곳과 곧 제철을 맞는 곳이 바뀌어 올라옵니다. 제철은 한 해에 한두 주뿐이라 이 목록은 매주 달라지고, 다시 열면 지난 방문 뒤 달라진 것부터 보입니다.
- **떠나기 전날 금요일 저녁 8시.** 캘린더 알림을 누르면 그 장소 페이지에서 그 주말의 실제 예보가 열립니다. 예보가 나쁘면 80km 안의 대신 갈 AI 추천지를 보여 줍니다.

## 화면

모두 12/29에 배포된 실제 사이트를 찍은 것입니다(`demo/screens.js`, `demo/flow_check.js`).

| 이번 주 제철 소식 | 지난 방문 뒤 달라진 것 | 장소 페이지 | 이번 주말 판 | 지도 |
|---|---|---|---|---|
| <img src="docs/screens/mobile-news.png" width="150" alt="이번 주말이 제철인 곳과 곧 제철을 맞는 곳"> | <img src="docs/screens/mobile-since.png" width="150" alt="지난 방문 뒤 달라진 것"> | <img src="docs/screens/mobile-place.png" width="150" alt="장소 페이지의 언제 가면 좋을까와 10년 기록표"> | <img src="docs/screens/mobile-avoid.png" width="150" alt="예보가 나쁜 곳과 대신 갈 곳"> | <img src="docs/screens/mobile-map.png" width="150" alt="전국 AI 추천지 지도"> |

| 캡처에 빨간 펜 (휴대폰 캡처) | PC 전체 화면 캡처 | 견본 답으로 해 보기 | 글자 없는 그림을 올렸을 때 |
|---|---|---|---|
| <img src="docs/screens/mobile-capture.png" width="170" alt="휴대폰 캡처 위에 빨간 펜으로 몇 월? 0/6과 이름마다 갈 날짜"> | <img src="docs/screens/pc-capture.png" width="170" alt="PC 전체 화면 캡처에서 답이 있는 자리만 오려 빨간 펜으로 적은 그림"> | <img src="docs/screens/mobile-sample.png" width="170" alt="GenRank.com의 실제 AI 답을 캡처로 그려 채점한 견본"> | <img src="docs/screens/state-capture-empty.png" width="170" alt="캡처에서 글자를 읽지 못했을 때의 안내"> |

| 첫 화면 | AI 답 붙여 넣기 | 여행 달력 | 2027년 연휴 | 연차 계획표 |
|---|---|---|---|---|
| <img src="docs/screens/mobile-home.png" width="150" alt="휴대폰 첫 화면: 제호, 출처 줄, AI 6곳이 권하면 내 선택이 바뀔까, 왼쪽 귀와 오른쪽 귀, 눈 감고 두 곳 듣기 단추, 붙여 넣는 칸과 캡처 올리기"> | <img src="docs/screens/mobile-paste.png" width="150" alt="AI 답을 붙여 넣으면 장소마다 제철 주말"> | <img src="docs/screens/mobile-calendar.png" width="150" alt="열두 달 여행 달력"> | <img src="docs/screens/mobile-holidays.png" width="150" alt="2027년 연휴 10번과 그때 제철인 곳"> | <img src="docs/screens/mobile-leave.png" width="150" alt="2027년 연차 계획표: 연차 며칠이면 가장 길게 쉬는 날과 제철인 곳이 가장 많은 날"> |

| AI 답 문장 전부 | 문장마다 원문 링크 | 한 주 뒤 다시 온 사람 | 빈 결과 | PC 1280px |
|---|---|---|---|---|
| <img src="docs/screens/mobile-said.png" width="150" alt="근거 쪽: AI마다 센 표"> | <img src="docs/screens/mobile-said-list.png" width="150" alt="근거 쪽: 장소마다 AI 답 문장과 GenRank.com 원문 링크"> | <img src="docs/screens/return-visit.png" width="150" alt="다시 온 사람에게 맨 위에서 달라진 것부터"> | <img src="docs/screens/state-empty.png" width="150" alt="조건에 맞는 곳이 없을 때의 안내"> | <img src="docs/screens/desktop-home.png" width="150" alt="PC 첫 화면"> |

PC 1280×900: [첫 화면](docs/screens/desktop-home.png), [달력](docs/screens/desktop-calendar.png), [연휴와 연차](docs/screens/desktop-holidays.png), [근거 쪽](docs/screens/desktop-said.png). 배포할 때마다 그날 데이터로 다시 찍은 그림은 사이트의 [/screens/](https://chkim9955.github.io/aisokmaeum/screens/mobile-home.png)에도 있습니다.

## 데이터와 규칙

| 출처 | 쓰는 것 |
|---|---|
| GenRank.com API v2 | AI 6곳의 장소 추천, 답 원문, 최근 4주 추천 횟수, 분야 순위와 지난 순위, 측정 주 |
| [NOAA GSOD](https://registry.opendata.aws/noaa-gsod/) (퍼블릭 도메인) | 한국 관측소 48곳의 2015~2024년 일별 낮 최고기온·강수·바람. `scripts/climate.json.gz`에 들어 있고 `python scripts/climate.py`로 다시 받음 |
| [우주항공청 2027년 월력요항](https://www.korea.kr/briefing/pressReleaseView.do?newsId=156768474) | 2027년 공휴일. 사흘 이상 쉬는 연휴 10번(`scripts/yearplan.py` `HOLIDAYS`)과 연차를 붙이면 길어지는 연휴 7가지(`bridges()`) |
| [Open-Meteo](https://open-meteo.com/) | 장소 좌표의 8일 예보, 지난 3일 적설, 해발 높이 |
| Wikidata, 한국어 위키백과, Wikimedia Commons | 좌표, 대표 사진과 촬영자·라이선스 |
| OpenStreetMap, Leaflet | 지도 |
| [tesseract.js](https://github.com/naptha/tesseract.js) 7과 한국어 인식 자료 (Apache-2.0) | 캡처의 글자를 기기 안에서 읽음. `static/vendor/tesseract/`에 들어 있어 캡처가 다른 서버로 가지 않음 |
| 나눔손글씨 펜 (SIL OFL 1.1) | 빨간 펜 글씨. `static/vendor/pen/` |

- **좋은 날** (`scripts/climate.py`): 비·눈 1mm 미만, 평균 바람 8m/s 미만, 낮 최고기온이 해변 27~34°, 섬 17~28°, 산 10~25°, 명소 13~27°. 기온은 관측소와 장소의 높이 차이만큼 낮춥니다(100m에 0.65°).
- **제철 주말**: 그 주말과 앞뒤 일주일을 10년치 모은 약 160일 가운데 좋은 날의 비율이 가장 높은 주말. 화면에 "149일 중 125일"처럼 센 날 수를 함께 적습니다.
- **10년 기록표** (`climate.py` `window_rows()`, `build.py` `rec_fig()`): 그 주말 앞뒤 일주일의 날 하나하나를 한 해에 한 줄씩 그립니다. 좋은 날은 초록, 나머지는 까닭(비나 눈, 강풍, 추움, 더움)의 색입니다. 첫 화면 근거 구획에는 AI가 모두 추천한 곳 가운데 제철 주말 이틀이 모두 좋았던 해가 가장 많은 곳을 싣습니다.
- **달력** (`scripts/yearplan.py`, 화면에서는 `static/calendar.js`가 같은 규칙): AI 2곳 이상이 추천했고 그 달이 제철(비율 50% 이상, 그곳 1년 최고의 85% 이상)인 곳 중 추천한 AI가 많은 순서. 같은 곳은 한 번만 넣고 옆 달과 종류가 겹치면 미룹니다. 겨울 석 달에는 눈꽃 산을 넣습니다.
- **이번 주 제철 소식** (`yearplan.py` `news()`): 이번 주말이 제철인 곳, 그리고 앞으로 4주 안에 새로 제철을 맞는 곳. 월요일에 주말판이 바뀌면 다시 셉니다. 같은 기준으로 앞으로 8주를 보아, 제철인 곳이 있는 주말마다 일정 하나를 캘린더 구독 파일 `feed.ics`에 씁니다(12/23 배포는 6개, `scripts/feed.py`).
- **2027년 연휴** (`yearplan.py` `holiday_picks()`): 연휴 날짜와 그 앞뒤 일주일의 10년 기록에서 좋은 날이 그곳 1년 최고에 가까운 곳.
- **연차를 붙이면** (`yearplan.py` `bridges()`·`bridge_picks()`): 2027년의 쉬는 날(주말과 공휴일) 덩어리 사이에 낀 평일을 연차로 이어 봅니다. 연차 4일까지, 연차 하루에 2.5일 이상 쉬는 조합만 남기고, 날짜가 겹치면 연차가 같거나 적은데 더 길게 쉬는 쪽만 둡니다. 남은 7가지마다 연차 낼 날과 그 기간에 제철인 곳을 적습니다.
- **연차 계획표** (`yearplan.py` `leave_plans()`): 그 7가지에서 날짜가 겹치지 않는 조합을 모두 견줘 연차 1~5일마다 두 가지 답을 냅니다. "가장 길게 쉬려면"은 쉬는 날이 가장 많은 조합, "제철인 곳이 가장 많으려면"은 조합에 든 연휴에 제철인 AI 추천지를 이름으로 한 번씩 세어 가장 많은 조합입니다. 칸마다 연차 낼 날과 쉬는 기간을 캘린더 파일(`leave/N-long.ics`, `leave/N-season.ics`)로 줍니다.
- **AI가 '언제'를 말했는지** (`build.py` `said_rows()`·`said_page()`): AI 2곳 이상이 추천하고 10년 기록이 있는 국내 야외 여행지를 소개한 문장을 모두 옮겨 놓고 셉니다. 소개하는 말 없이 장소 이름만 적거나 늘어놓은 답은 뺍니다. 숫자와 '월'이 함께 있으면 몇 월을 말한 문장, 계절이나 단풍·벚꽃·눈꽃 같은 낱말이 있으면 철을 말한 문장입니다. 문장 수와 표의 합계, 첫 화면의 숫자가 서로 다르면 `check_site.py`가 배포를 멈춥니다.
- **빨간 펜** (`scripts/redpen.py`, 화면에서는 `static/capture.js`가 같은 규칙, `tests/test_redpen.py`가 둘을 묶음): 캡처의 글자를 기기 안에서 읽어 여행지 이름 위에 제철 주말을 적습니다. 문장이 철을 말했으면 그 철의 가장 좋은 주말을 한 해의 제철 주말과 견줘, 10%p 안이면 같은 철(동그라미), 아니면 다른 철(줄을 긋고 기록의 철). 꽃·단풍·계곡·피서·축제 같은 볼거리 말이 있거나 여름 바다이면 고치지 않고 그 철 안의 가장 좋은 주말만 적습니다. 눈꽃은 볼 날의 비율. 맨 위에는 야외 여행지 가운데 몇 월에 가라는 말이 있는 곳 수("몇 월? 0/7")와 기록과 가장 크게 벌어진 한 줄. PC 전체 화면 캡처는 답이 있는 자리만 오리고, 줄 사이가 좁으면 줄을 벌려 적고, 흐리게 읽힌 낱말이 든 문장에는 줄을 긋지 않습니다. 시험: 휴대폰 캡처 24장(글꼴 3 × 배율 2 × 밝음·어두움 × 글 3)과 PC 캡처 8장이 글로 붙여 넣었을 때와 같은 곳, 같은 판정.
- **10년을 소리로** (`static/hear.js`, 기록표는 `build.py` `hear_text()`·`hear_data()`): 10년 기록표의 160칸(한 해 16일 × 10년)을 한 해 1.15초씩 Web Audio로 그 자리에서 소리로 만듭니다. 좋은 날은 새소리(짧게 올라가는 사인파), 비나 눈은 빗소리(잡음과 물방울 알갱이), 강풍은 부풀었다 꺼지는 센 바람, 추운 날은 가늘고 높은 찬 바람, 더운 날은 매미, 눈꽃 볼 날은 종. 그 해에 그 날씨인 날이 많을수록 그 소리가 커집니다(날 수 비율의 0.85제곱). 녹음 파일은 없고, 난수의 씨앗을 기록표에서 만들기 때문에 같은 기록표는 늘 같은 소리입니다(`tests/test_hear.py`, `flow_check.js`가 두 번 만들어 견줌). 다 들으면 날 수를 센 한 줄이 남고, `OfflineAudioContext`로 같은 소리를 WAV 파일로 만들어 보내거나 저장합니다. 붙여 넣기·캡처 결과의 줄에서는 `data/hear.json`(약 85KB, 눌렀을 때만 받음)에서 그곳의 기록표를 읽습니다. 소리를 못 내는 브라우저에서는 같은 박자로 막대와 글자가 지나가고 "이 브라우저는 소리를 내지 못해 글자로 보여 드렸습니다."를 덧붙입니다.
- **이번 주말 판정** (`scripts/model.py`): 날씨 코드 점수에 강수확률, 바람, 혹한을 반영해 0.7 이상 가기 좋음, 0.4 미만 피하세요. "피하세요"에는 까닭(최저 -24°, 바람 50km/h 등)을 함께 적습니다.
- **한계**: 10년 기록은 가까운 관측소의 값이라 높은 산의 비와 눈은 실제보다 적게 잡힙니다. 과거의 비율이지 예보가 아니어서, 떠나기 전에 실제 예보를 다시 보게 했습니다.

판정 점수 전체, 10년 기록과 달력 규칙, 좌표 손 보정 30곳, 상태별 안내 전체는 [docs/DETAILS.md](docs/DETAILS.md)에, 화면에서는 [만든 방법](https://chkim9955.github.io/aisokmaeum/about.html)에 있습니다.

## 시연 영상을 만드는 방법

`demo/record.js`가 배포된 사이트를 휴대폰 틀과 PC 틀에 띄워 실제로 누르고 내려 보며 녹화하고, `demo/mix.py`가 문장마다 내레이션을 놓고 배경음악을 깝니다. 듣기 단추를 누르는 장면의 소리는 효과음을 따로 넣은 것이 아니라, 녹화 중에 사이트의 `Hear.renderTen()`이 그 열 번의 겨울 기록으로 만든 소리 파일을 누른 시각에 그대로 놓은 것입니다(`cues.json`의 `sounds`). 지금 공개된 시연 영상은 12/29 판으로, "열 번의 겨울 듣기"부터 보여 줍니다(이름을 가리고 고르기는 그 뒤에 넣었습니다). 영상에 나오는 AI 답, 여행지 수, 비율은 녹화하는 날 사이트에서 읽은 값입니다. `.github/workflows/demo.yml`을 실행하면 그날 판으로 다시 만들고, 같은 실행에서 실제 사이트의 화면 캡처와 실측 결과(`docs/screens/`)도 함께 만들어 `demo-video` 브랜치에 올립니다. 내레이션은 ElevenLabs의 AI 음성이고 배경음악은 Suno로 만든 연주곡입니다.

## 포크해서 내 판 만들기

포크해서 Actions를 켜고, [GenRank.com](https://www.genrank.com/ko-kr)에서 받은 **본인 API 키**를 Secret `GENRANK_API_KEY`에 넣고, Pages의 Source를 GitHub Actions로, 저장소 변수 `SITE_URL`을 내 주소로 바꾼 뒤 "데이터 갱신 및 배포"를 한 번 실행합니다. 출발 도시는 `scripts/model.py`의 `ORIGINS`, 좋은 날의 기온 범위는 `scripts/climate.py`의 `SPAN`에서 바꿉니다. 위치가 틀린 곳은 장소 페이지의 "위치가 틀렸나요?" 링크로 알려 주세요. 도움이 됐다면 스타를 눌러 주세요.

## 라이선스

이 저장소에서 직접 쓴 코드와 문서는 [MIT 라이선스](LICENSE)입니다. 가져다 쓴 것은 MIT에 들지 않고 저마다의 조건을 따릅니다: GenRank.com이 모은 AI 답 문장과 순위(`data/places.json`에 옮겨 적은 것), NOAA GSOD 관측 기록(퍼블릭 도메인), Open-Meteo 예보(CC BY 4.0), Wikidata 좌표(CC0), Wikimedia Commons 사진(사진마다 적힌 라이선스), OpenStreetMap 지도(ODbL), 글꼴 Pretendard·Noto Serif KR·나눔손글씨 펜(SIL OFL), tesseract.js(Apache-2.0), Leaflet(BSD-2), 시연 영상의 내레이션(ElevenLabs)과 배경음악(Suno).

## AI 사용 내역

이 저장소의 코드, 문구, 디자인, 시연 영상의 대본과 편집은 Anthropic의 Claude(Claude Code)가 작성했고, 기획 방향과 공개·제출은 저장소 주인이 결정했습니다. 시연 영상의 내레이션은 ElevenLabs의 AI 음성으로, 배경음악은 Suno로 만들었습니다. 사이트의 "10년 듣기" 소리는 AI가 만든 음원이나 녹음이 아니라, 브라우저가 10년 날씨 기록표로 그 자리에서 합성하는 소리입니다(`static/sound.js`, `static/hear.js`, `static/blind.js`).
사이트가 보여 주는 AI 추천은 GenRank.com이 각 AI 서비스에 질문해 모은 결과이며, 이 사이트가 AI에게 새로 묻지 않습니다.

출처: GenRank.com · 예보: Open-Meteo (CC BY 4.0) · 10년 관측 기록: NOAA GSOD (퍼블릭 도메인) · 좌표: Wikidata (CC0) · 사진: Wikimedia Commons (사진마다 라이선스 표기) · 지도: © OpenStreetMap 기여자 (ODbL)
