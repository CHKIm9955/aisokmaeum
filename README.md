# 그해엔 없던 곳: AI 여행 답을 엄마가 태어난 해로 돌려 보기

**https://chkim9955.github.io/aisokmaeum/**

<img src="docs/screens/phone-1965.png" width="200" align="right" alt="휴대폰 첫 화면. 자를 1965년에 두자 AI 답의 첫 문장에서 서울식물원과 더 현대 서울이 지워지고 그 자리에 2019, 2021이 붉게 남았다">

AI에게 "엄마랑 어디 갈까" 물으면 이름이 줄줄이 나옵니다. 화면 아래 노란 자를 **엄마가 태어난 해**까지 당기면 그 답에서 그해 아직 없던 곳의 이름이 지워지고, 빈자리에 문을 연 해만 남습니다. 빈자리를 누르면 "2019년에 문을 열었습니다. 엄마가 54살 되던 해입니다."와 근거가 나옵니다.

**찾은 사실.** [GenRank.com](https://www.genrank.com/ko-kr/q/travel-attractions-best-general-2) 12/27 주에 Google AI 개요가 "비 오는 날 가기 좋은 실내 명소 추천해 줘"에 답한 11곳은 **지금 모습으로는 1965년생 엄마보다 모두 어립니다.** 9곳은 1965년에 아직 없었고, 국립중앙박물관은 다른 자리에, 빛의 시어터는 워커힐 공연장이었습니다. **1999년생으로 돌려도 한 곳도 남지 않습니다.** 지금 모습으로 가장 먼저 연 곳이 2000년이기 때문입니다.

**AI마다도 다릅니다.** 같은 질문 8개에 권한 곳들의 한가운데가 GPT-6 Luna는 1990년(엄마 25살), Gemini 3.5 Flash-Lite는 2009년(44살)으로 19년 벌어집니다. AI를 바꾸면 부모님이 이미 아는 곳과 처음 볼 곳이 갈립니다. `/ai.html`에 여섯 AI가 권한 곳의 해를 점으로 늘어놓았습니다.

질문을 바꿔도 달라집니다.

| AI 6종에게 물은 말 (GenRank.com 12/27 주) | 1965년에도 있던 곳 |
|---|---|
| [요즘 가볼 만한 미술관](https://www.genrank.com/ko-kr/q/cultural-best-general-9) | 15곳 중 **0** |
| [국내 박물관 중에 가볼 만한 곳](https://www.genrank.com/ko-kr/q/cultural-best-general-8) | 28곳 중 **0** |
| [비 오는 날 가기 좋은 실내 명소](https://www.genrank.com/ko-kr/q/travel-attractions-best-general-2) | 30곳 중 **2** (인천 개항장, 차이나타운) |
| [국내 관광 명소](https://www.genrank.com/ko-kr/q/travel-attractions-best-general) | 45곳 중 **31** (산, 바다, 궁궐, 옛 마을) |

## 누가 언제 여나

부모님과 갈 곳을 AI에게 물었는데, 나온 곳을 이미 가 보셨는지 모를 때 엽니다.

1. 자를 당기거나 해를 숫자로 넣습니다(− + 단추). 처음 열면 자가 한 번 저절로 1965년까지 미끄러집니다. 엄마, 아빠, 할머니, 할아버지, 나 가운데 고릅니다.
   `이 장면을 그림으로 보내기`: 이름이 지워진 문장과 "엄마, 여기 11곳, 지금 모습은 다 엄마보다 어려. 우리 어디부터 갈까?"를 쓴 편지지 한 장이 휴대폰 공유 창으로 갑니다(기기 안에서 그림).
2. **아직 안 가 본 곳 고르기**: 스무 살을 넘긴 뒤 생긴 곳만 나옵니다. `가 봤다`와 `아직`을 누르면 `아직`에 길찾기와 `일정에 넣기`(.ics)가 붙습니다.
3. 모르면 **엄마에게 물어보기**: 링크를 받은 부모님은 큰 단추 둘만 누르고 답장을 보냅니다. 답장을 열면 목록이 채워집니다.
4. 다시 오면 남겨 둔 곳과 그 뒤 AI 답에 **새로 나온 이름**이 맨 위에 뜹니다. 새 주의 답은 아침 6시에 들어옵니다.

태어난 해와 가 본 곳은 그 기기(localStorage)와 링크의 `#` 뒤에만 있습니다. 서버로 가지 않습니다.

## 데이터가 나온 곳으로 가는 링크 (배포된 첫 HTML 그대로)

```html
<p class="asked">“비 오는 날 가기 좋은 실내 명소 추천해 줘” <a class="src" href="https://www.genrank.com/ko-kr/q/travel-attractions-best-general-2">Google AI 개요의 답 · 12/27 주</a></p>
<p class="say">… 해결할 수 있는 <a class="pl" href="p/1.html" data-id="1" data-y="2019">서울식물원</a>, <a class="pl" href="p/2.html" data-id="2" data-y="2005" data-p="1945">국립중앙박물관</a>, …
<li data-id="2" data-y="2005"> … <a class="src" href="https://www.genrank.com/ko-kr/e/국립중앙박물관">AI 6종이 권함</a>
```

## 쪽마다 다른 주소와 제목

| 주소 | `<title>` |
|---|---|
| `/` | 엄마가 태어난 해로 돌려 보는 AI 여행 답 |
| `/q/cultural-best-general-8.html` (질문 8쪽) | “국내 박물관 중에 가볼 만한 곳 추천해 줘” AI 답에서 그해 없던 곳 |
| `/y/1965.html` (1930~2005년, 76쪽) | 1965년생이 태어났을 때 없던 여행지 108곳 |
| `/p/1.html` (장소 162쪽) | 서울식물원 문을 연 해와 그때 부모님 나이 |
| `/ai.html` | 이번 주 GPT-6 Luna와 Gemini 3.5 Flash-Lite가 권한 곳은 한가운데가 19년 차이 납니다 |
| `/all.html` `/about.html` `/ask.html` | 전체 표 · 센 방법 · 부모님이 답하는 쪽 |

설명과 공유 그림(`og/…png`)도 쪽마다 다릅니다(`scripts/build.py`의 `PAGES`와 `page()`, `scripts/og.py`). `sitemap.xml`에 모두 들어 있고, 답 글은 스크립트 없이 온 HTML에 있습니다.

## 어떻게 만드나

`scripts/fetch.py`가 GenRank.com API(`https://www.genrank.com/api/v2`)에서 받아 `data/genrank/`에 둡니다.

| 경로 | 쓰는 곳 |
|---|---|
| `GET /runs` | 새 주가 나왔는지. 같은 주면 저장한 응답을 그대로 씀 |
| `GET /models` | AI 이름 |
| `GET /categories/{key}/questions`, `/rankings` | 명소와 문화 공간의 질문 |
| `GET /questions/results?slugs=…` | **답 원문과 그 답에서 뽑은 장소 이름.** 화면의 편지, 지워지는 이름, 모든 수가 여기서 나옴 |

`scripts/letters.py`는 답이 말한 장소 이름을 원문에서 글자 그대로 찾아 `facts/born.json`의 해와 맞댑니다. 상태는 넷입니다.

- **있었음**: 시설은 지금 모습으로 문을 연 해부터, 옛 건물은 생긴 해부터. 산과 바다는 늘 있음
- **다른 자리·다른 쓰임**: 이름이나 건물은 있었지만 지금과 달랐던 때. 남은 곳으로 세지 않음
- **아직 없었음**
- **기록 못 찾음**: 점선으로 두고 세지 않음

해마다 근거 링크가 있습니다. `scripts/check_years.py`가 그 쪽을 열어 같은 해가 개관, 개장 같은 말과 함께 적혀 있는지 다시 봅니다. 결과는 `facts/born_check.json`에 문장째 남깁니다.

## 안 될 때

API 한도를 다 쓰면 지난주 답으로 만들고 첫 화면에 그렇게 적습니다. 범위 밖 해, 빈 목록, 장소 자료를 못 받았을 때, 잘못된 링크, 복사가 막힌 브라우저마다 까닭과 할 일을 적습니다(`static/year.js`). 지도와 글꼴을 못 받아도 글은 읽힙니다.

## 직접 돌리기

```bash
export GENRANK_API_KEY=...        # 저장소에 적지 마세요. 배포에서는 GitHub Secret
pip install pillow
python scripts/fetch.py           # data/genrank/
python scripts/build.py           # site/
python scripts/check_site.py      # 적힌 수, 링크, 출처, 키 노출 검사
python -m unittest discover tests
python -m http.server -d site 8000
node demo/flow_check.js http://localhost:8000/   # 휴대폰에서 눌러 보는 검사
```

`.github/workflows/deploy.yml`이 매일 아침 6시에 같은 순서로 돌립니다.

## 알려진 한계

- 해는 공개된 기록을 따랐습니다. 연대가 여럿인 옛 건물은 널리 쓰는 쪽입니다. 틀린 해를 찾으면 [이슈](https://github.com/CHKIm9955/aisokmaeum/issues)로 알려 주세요.
- 첫 문장에 이름이 없거나 기록을 못 찾은 답도 있습니다. AI가 지금 무엇을 권하는지에 대한 통계가 아니라, 그 주에 받은 답 48편을 센 것입니다.

## 만든 사람, 라이선스

기획 방향과 승인, 계정은 본인. 코드, 문구, 디자인, 조사는 Claude(Claude Code)와 함께 했고, 개념을 정할 때 ChatGPT와 Gemini의 의견을 들었습니다. 글꼴 Pretendard, 고운바탕(SIL OFL). 코드는 MIT, GenRank.com의 답과 근거 쪽의 글은 저마다의 권리를 따릅니다.
