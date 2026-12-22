# 휴대폰 화면 배치도 (360×740 실측)

실제 배포 사이트를 휴대폰 크기(360×740, Chromium)로 열어 `demo/mobile_check.js`가 잰 값을 옮긴 글입니다. 잰 때는 2026-12-22 19:09 KST이고, 이 파일은 `scripts/phone_doc.py`가 [mobile-check.json](screens/mobile-check.json)에서 만들었습니다. 같은 화면의 그림은 [mobile-home.png](screens/mobile-home.png)(390×844), 붙여 넣은 뒤는 [mobile-paste.png](screens/mobile-paste.png)입니다.

## 첫 화면: 스크롤하기 전에 보이는 것

```
     0px ┬ 화면 맨 위
    18px │ 제호 (높이 21px, 아래 끝 39px)
    45px │ 메뉴 (높이 35px, 아래 끝 80px)
    95px │ 판 날짜와 출처 줄 (높이 53px, 아래 끝 148px)
   166px │ 머리기사 (높이 87px, 아래 끝 253px)
   261px │ 머리기사 아래 설명 (높이 119px, 아래 끝 380px)
   407px │ 붙여 넣기 칸의 이름표 (높이 50px, 아래 끝 457px)
   464px │ AI 답 붙여 넣기 칸 (높이 70px, 아래 끝 534px)
   544px │ '제철 주말 찾기' 단추 (높이 44px, 아래 끝 588px)
   596px │ 예시 답에 붙는 날짜 (높이 90px, 아래 끝 686px)
   740px ┴ 여기까지가 스크롤 없이 보이는 첫 화면
   978px ┆ 10년 기록표 두 장 (높이 151px, 아래 끝 1129px)
  1319px ┆ 지난 판과 달라진 것 (높이 370px, 아래 끝 1689px)
  1689px ┆ 이번 주 제철 소식 (높이 1112px, 아래 끝 2801px)
  2801px ┆ 2027년 연휴와 연차 (높이 2474px, 아래 끝 5275px)
  5275px ┆ 열두 달 여행 달력 (높이 3645px, 아래 끝 8920px)
```

AI 답을 붙여 넣는 칸과 '제철 주말 찾기' 단추는 스크롤 없이 보입니다. 단추의 아래 끝이 위에서 588px이고 화면 높이는 740px입니다. 이 조건이 깨지면 실측 전체가 실패로 기록됩니다(`all_ok`).

| 구획 | 화면에 적힌 글 | 위에서 | 높이 | 위 구획과의 간격 | 왼쪽 여백 · 폭 | 글꼴 | 글자색 | 첫 화면 안 |
|---|---|---|---|---|---|---|---|---|
| 제호 | AI 추천 여행지, 제철 주말은 따로 있습니다 | 18px | 21px | 18px | 20px · 316px | Noto Serif KR 700 17.6px | `#1c1b18` | 통째로 |
| 메뉴 | 여행 달력 떠나기 전 산 바다 섬 만든 방법 | 45px | 35px | 6px | 20px · 281px | Pretendard Variable 400 14.1px | `#1c1b18` | 통째로 |
| 판 날짜와 출처 줄 | 출처: GenRank.com · 12/20 주 측정 · 다음 측정 주 12/27 제52호 12/26–27 주말판 · 다음 판 … | 95px | 53px | 15px | 0px · 360px | Pretendard Variable 400 12.8px | `#6a665c` | 통째로 |
| 머리기사 | AI 6곳이 모두 추천한 31곳, 이맘때 좋은 날은 2%, 제철 주말엔 82% | 166px | 87px | 18px | 20px · 320px | Noto Serif KR 700 22.7px | `#1c1b18` | 통째로 |
| 머리기사 아래 설명 | 야외 여행지 31곳의 지난 10년 기상관측 기록 평균입니다. AI는 어디인지만 말하고 어느 주말인지는 말하지 않아서(이번 주 … | 261px | 119px | 8px | 20px · 320px | Pretendard Variable 400 14.9px | `#3b3a35` | 통째로 |
| 붙여 넣기 칸의 이름표 | AI에게 받은 추천을 붙여 넣으면, 제철 주말을 붙여 드립니다 | 407px | 50px | 27px | 20px · 320px | Noto Serif KR 700 18.4px | `#1c1b18` | 통째로 |
| AI 답 붙여 넣기 칸 | (빈 칸) 예: 가을에는 내장산 단풍길, 아이와 함께라면 경포해변을 추천합니다… | 464px | 70px | 7px | 20px · 320px | Pretendard Variable 400 16px | `#1c1b18` | 통째로 |
| '제철 주말 찾기' 단추 | 제철 주말 찾기 | 544px | 44px | 10px | 20px · 133px | Pretendard Variable 600 14.7px | `#f4f1e8` | 통째로 |
| 예시 답에 붙는 날짜 | 예: 네이버 AI탭의 답 겨울철 눈꽃과 능선 산행: 태백산, 소백산, 오대산에 붙는 날짜 태백산 눈꽃 12/18–19 · 소백… | 596px | 90px | 8px | 20px · 320px | Pretendard Variable 400 14.1px | `#6a665c` | 통째로 |
| 10년 기록표 두 장 | 이맘때 12/26–27 무렵 150일 중 5일 12/19 12/26–27 1/3 제철 주말 10/23–24 무렵 149일 중 … | 978px | 151px | 292px | 20px · 320px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |
| 지난 판과 달라진 것 | 지난 판과 달라진 것 12/19–20 판 → 12/26–27 판 · GenRank.com 12/20 주 측정 새 측정 주에 A… | 1319px | 370px | 190px | 20px · 320px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |
| 이번 주 제철 소식 | 이번 주 제철 소식 12/26–27 주말판 · 매주 월요일 아침 다음 주말판으로 바뀝니다 지난 10년 기록에서 좋은 날이 그곳… | 1689px | 1112px | 0px | 20px · 320px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |
| 2027년 연휴와 연차 | 2027년 연휴 10번, 그때 제철인 곳 연차 계획을 낼 때 · 사흘 넘게 쉬는 연휴 가운데 10번에 제철인 AI 추천지가 있… | 2801px | 2474px | 0px | 20px · 320px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |
| 열두 달 여행 달력 | 2027년 여행 달력 한 달에 한 곳, 그곳의 제철 주말 AI 2곳 이상이 추천한 곳 중 그 달이 제철인 곳입니다. 띠는 다음… | 5275px | 3645px | 0px | 20px · 320px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |

화면 폭 360px에서 좌우 여백은 20px씩이고 글이 놓이는 폭은 320px입니다. 받은 웹 글꼴: Pretendard Variable, Noto Serif KR.

## 휴대폰과 PC에서 달라지는 것

| 무엇 | 휴대폰 360px | PC 1280px |
|---|---|---|
| 제호와 메뉴 | 두 줄로 쌓음 | 한 줄에 나란히 |
| 본문 글자 | 15px | 16px |
| 머리기사 글자 | 22.7px | 37.6px |
| 머리기사 줄 수 | 3줄 | 2줄 |
| 본문 폭 | 360px | 880px |
| 10년 기록표 한 장 높이 | 84px | 108px |
| 열두 달 달력 | 1단 | 2단 |
| 달력 한 줄의 칸 | 38px 72px 190px | 44px 96px 230px |
| 연휴 목록 | 1단 | 2단 |
| 머리기사까지 높이 | 166px | 129px |

## 11쪽을 모두 잰 결과

| 쪽 | 가로 넘침 | 24px보다 작은 누르는 곳 | 12px보다 작은 글자 | 명암비 4.5:1 아래 | 가장 옅은 글자의 명암비 |
|---|---|---|---|---|---|
| 첫 화면 | 0px | 0곳 | 0곳 | 0곳 | 4.9:1 |
| 첫 화면, AI 답을 붙여 넣은 뒤 | 0px | 0곳 | 0곳 | 0곳 | 4.9:1 |
| 첫 화면, 한 주 전에 다녀간 사람 | 0px | 0곳 | 0곳 | 0곳 | 4.9:1 |
| 이번 주말 판 | 0px | 0곳 | 0곳 | 0곳 | 4.9:1 |
| 이번 주말 판 지도 | 0px | 0곳 | 0곳 | 0곳 | 4.9:1 |
| 장소 페이지 | 0px | 0곳 | 0곳 | 0곳 | 4.9:1 |
| 질문 페이지 | 0px | 0곳 | 0곳 | 0곳 | 4.9:1 |
| 달별 페이지 | 0px | 0곳 | 0곳 | 0곳 | 4.9:1 |
| 테마 페이지 | 0px | 0곳 | 0곳 | 0곳 | 4.9:1 |
| 근거 페이지(AI 답 문장 전부) | 0px | 0곳 | 0곳 | 0곳 | 4.9:1 |
| 방법 페이지 | 0px | 0곳 | 0곳 | 0곳 | 4.9:1 |

보이는 요소 10,080개에서 그라데이션 0, 그림자 0, 흐림 효과 0, 둥근 상자 0, 왼쪽 색 띠 0, 이모지 0. 글꼴은 Pretendard Variable, Noto Serif KR, monospace. 글자색 9가지: `#f4f1e8` `#1c1b18` `#6a665c` `#b4432d` `#2f6b4f` `#3b3a35` `#d8d2c2` `#84600f` `#3d6788`.

## 이 배치를 정한 코드 (`static/style.css`)

| 무엇 | 줄 | 그 줄 |
|---|---|---|
| 색과 글꼴 | `static/style.css:6` | `--paper:#f4f1e8; --paper2:#ebe6d8; --ink:#1c1b18; --muted:#6a665c; --rule:#d8d2c2;` |
| 글꼴 두 가지 | `static/style.css:9` | `--serif:"Noto Serif KR","AppleMyungjo","Batang",serif;` |
| 휴대폰(600px 아래) 치수 | `static/style.css:16` | `@media (max-width:600px){` |
| 휴대폰 치수 값 | `static/style.css:17` | `:root{--body:15px; --h1:1.42rem; --h1-gap:8px; --sub:.93rem; --lead-pad:18px 0 6px;` |
| 넓은 화면(900px 위) 2단 | `static/style.css:22` | `@media (min-width:900px){` |
| 좌우 여백 20px | `static/style.css:29` | `main,.mast,.folio,footer{max-width:880px;margin:0 auto;padding-left:20px;padding-right:20px}` |
| 제호 아래 겹줄 | `static/style.css:31` | `.mast{display:flex;flex-direction:var(--mast-dir);align-items:baseline;justify-content:space-between;gap:var(--mast-gap);padding-top:18px;padding-bottom:12px;border-bottom:3px double var(--ink)}` |
| 붙여 넣기 구획(머리기사 바로 아래) | `static/style.css:335` | `.paste{padding:12px 0 16px;border-top:1px solid var(--ink);margin-top:8px}` |
| 붙여 넣기 칸 | `static/style.css:338` | `.paste textarea{display:block;width:100%;max-width:40em;min-height:70px;font:16px/1.55 var(--sans);color:var(--ink);background:#fbf9f3;border:1.5px solid var(--ink);border-radius:0;padding:9px 12px;resize:vertical}` |

첫 화면의 구획 순서는 `scripts/build.py`의 `index_page()`가 정합니다: 머리기사(`section.lead`) → AI 답 붙여 넣기(`section.paste`) → 10년 기록표(`section.evid`). `scripts/check_site.py`는 이 순서가 바뀌면 배포를 멈춥니다.
