# 휴대폰 화면 배치도 (360×740 실측)

실제 배포 사이트를 휴대폰 크기(360×740, Chromium)로 열어 `demo/mobile_check.js`가 잰 값을 옮긴 글입니다. 잰 때는 2026-12-23 18:32 KST이고, 이 파일은 `scripts/phone_doc.py`가 [mobile-check.json](screens/mobile-check.json)에서 만들었습니다. 같은 화면의 그림은 [mobile-home.png](screens/mobile-home.png)(390×844), 붙여 넣은 뒤는 [mobile-paste.png](screens/mobile-paste.png)입니다.

## 첫 화면: 스크롤하기 전에 보이는 것

```
     0px ┬ 화면 맨 위
    18px │ 제호 (높이 42px, 아래 끝 60px)
    66px │ 메뉴 (높이 35px, 아래 끝 101px)
   116px │ 출처와 다음 판 줄 (높이 31px, 아래 끝 147px)
   165px │ 하는 일 한 줄(머리글, 칸의 이름표) (높이 87px, 아래 끝 252px)
   260px │ 이번 주 답에서 센 것과 듣는 법(부제) (높이 101px, 아래 끝 361px)
   375px │ 듣기 줄(한 곳의 이맘때와 제철 주말, 10년을 소리로) (높이 73px, 아래 끝 448px)
   459px │ '캡처 올리기' 단추 (높이 44px, 아래 끝 503px)
   459px │ '실제 AI 답으로 해 보기' 단추 (높이 44px, 아래 끝 503px)
   510px │ 예시 답에 붙는 날짜 (높이 123px, 아래 끝 633px)
   645px │ AI 답 붙여 넣기 칸 (높이 71px, 아래 끝 716px)
   724px │ 다시 올 이유 한 줄 (높이 72px, 아래 끝 796px)
   740px ┴ 여기까지가 스크롤 없이 보이는 첫 화면
   840px ┆ 이번 주말 한 줄(이번 주말이 제철인 곳) (높이 80px, 아래 끝 920px)
   941px ┆ 근거 구획의 제목 (높이 27px, 아래 끝 968px)
   978px ┆ 근거: 큰 숫자와 그 뜻 (높이 210px, 아래 끝 1188px)
  1264px ┆ 근거: 고친 답안지 그림(견본) (높이 225px, 아래 끝 1489px)
  1538px ┆ 접어 둔 구획: 한 곳의 10년 기록표 (높이 62px, 아래 끝 1600px)
  1538px ┆ 접어 둔 구획: 지난 판과 달라진 것 (높이 62px, 아래 끝 1600px)
  1608px ┆ 접어 둔 구획: 이번 주 제철 소식 (높이 84px, 아래 끝 1692px)
  1608px ┆ 접어 둔 구획: 2027년 연휴와 연차 (높이 84px, 아래 끝 1692px)
  1700px ┆ 접어 둔 구획: 열두 달 여행 달력 (높이 62px, 아래 끝 1762px)
  1700px ┆ 접어 둔 구획: 질문별로 보기 (높이 62px, 아래 끝 1762px)
```

10년을 소리로 듣는 줄(단추 둘)과 그 아래 '캡처 올리기'·'실제 AI 답으로 해 보기' 단추는 스크롤 없이 통째로 보입니다. 듣기 줄의 아래 끝이 위에서 449px, 단추의 아래 끝이 503px이고 화면 높이는 740px입니다. 글로 붙여 넣는 칸은 그 아래에 있습니다. 이 조건이 깨지면 실측 전체가 실패로 기록됩니다(`all_ok`).

쪽 전체 길이는 처음 열었을 때 2,135px로 화면 2.9장입니다. 구획 6개(#record, #since, #now, #holidays, #cal, #questions)를 제목과 한 줄 요약만 보이게 접어 두었기 때문이고, 모두 펼치면 12,741px입니다. 처음부터 펼쳐 둔 것은 붙여 넣기 칸(높이 71px)과 근거(큰 숫자와 10년 기록표)뿐입니다. 접은 채로 본문에 보이는 글은 728자입니다.

| 구획 | 화면에 적힌 글 | 위에서 | 높이 | 위 구획과의 간격 | 왼쪽 여백 · 폭 | 글꼴 | 글자색 | 첫 화면 안 |
|---|---|---|---|---|---|---|---|---|
| 제호 | AI 추천 여행지, 그 주말의 10년을 소리로 듣습니다 | 18px | 42px | 18px | 20px · 320px | Noto Serif KR 700 17.6px | `#1c1b18` | 통째로 |
| 메뉴 | 여행 달력 떠나기 전 산 바다 섬 만든 방법 | 66px | 35px | 6px | 20px · 281px | Pretendard Variable 400 14.1px | `#1c1b18` | 통째로 |
| 출처와 다음 판 줄 | 출처: GenRank.com · 12/20 주 측정 다음 판 12/28(월) D-5 | 116px | 31px | 15px | 0px · 360px | Pretendard Variable 400 12px | `#56524a` | 통째로 |
| 하는 일 한 줄(머리글, 칸의 이름표) | AI가 추천한 여행지, 그 주말의 지난 10년을 소리로 들려 드립니다 | 165px | 87px | 18px | 20px · 320px | Noto Serif KR 700 22.7px | `#1c1b18` | 통째로 |
| 이번 주 답에서 센 것과 듣는 법(부제) | 12/20 주 측정에서 AI 6곳이 여행지를 소개한 205문장에 몇 월에 가라는 말은 없었습니다. 아래 단추를 누르면 한 해가… | 260px | 101px | 8px | 20px · 320px | Pretendard Variable 400 14.9px | `#3b3a35` | 통째로 |
| 듣기 줄(한 곳의 이맘때와 제철 주말, 10년을 소리로) | 불국사 AI 6/6 ▶ 이맘때 12/26–27 ▶ 제철 10/23–24 | 375px | 73px | 14px | 20px · 320px | Pretendard Variable 400 15px | `#1c1b18` | 통째로 |
| '캡처 올리기' 단추 | 캡처 올리기 | 459px | 44px | 11px | 20px · 124px | Pretendard Variable 600 14.7px | `#f4f1e8` | 통째로 |
| '실제 AI 답으로 해 보기' 단추 | 실제 AI 답으로 해 보기 | 459px | 44px | -44px | 152px · 188px | Pretendard Variable 600 14.7px | `#1c1b18` | 통째로 |
| 예시 답에 붙는 날짜 | 네이버 AI탭의 이번 주 답, 앞으로 1년 안의 제철 주말 태백산 눈꽃 12/18–19 AI 6/6 소백산 눈꽃 12/18–1… | 510px | 123px | 7px | 20px · 320px | Pretendard Variable 400 14.1px | `#56524a` | 통째로 |
| AI 답 붙여 넣기 칸 | (빈 칸) 캡처가 없으면 단톡방에서 받은 AI 답을 글로 붙여 넣으세요… | 645px | 71px | 12px | 20px · 320px | Pretendard Variable 400 16px | `#1c1b18` | 통째로 |
| 다시 올 이유 한 줄 | 적힌 날짜를 내 달력에 담아 두면, 다시 열 때 남은 주와 그 주말 예보부터 보여 드립니다. 캡처는 이 기기에서만 읽습니다. | 724px | 72px | 8px | 20px · 320px | Pretendard Variable 400 15px | `#56524a` | 윗부분 |
| 이번 주말 한 줄(이번 주말이 제철인 곳) | 이번 주말 12/26–27이 제철인 AI 추천지 지리산·소백산·태백산·함백산. 매주 월요일 바뀝니다 | 840px | 80px | 44px | 20px · 320px | Pretendard Variable 400 14.7px | `#1c1b18` | 아래(스크롤) |
| 근거 구획의 제목 | 이번 주 AI 답에 빨간 펜을 대 보니 | 941px | 27px | 21px | 20px · 320px | Noto Serif KR 700 20px | `#1c1b18` | 아래(스크롤) |
| 근거: 큰 숫자와 그 뜻 | 2% 에서 → 82% AI 6곳이 모두 추천한 31곳의 좋은 날, 이맘때와 제철 주말 18~32% AI 5곳이 눈꽃 산행으로 … | 978px | 210px | 10px | 20px · 320px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |
| 근거: 고친 답안지 그림(견본) |  | 1264px | 225px | 76px | 20px · 320px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |
| 접어 둔 구획: 한 곳의 10년 기록표 | 한 곳의 10년 날씨 기록 | 1538px | 62px | 49px | 20px · 156px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |
| 접어 둔 구획: 지난 판과 달라진 것 | 지난 판과 달라진 것 | 1538px | 62px | -62px | 184px · 156px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |
| 접어 둔 구획: 이번 주 제철 소식 | 이번 주 제철 소식 | 1608px | 84px | 8px | 20px · 156px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |
| 접어 둔 구획: 2027년 연휴와 연차 | 2027년 연휴 10번, 그때 제철인 곳 | 1608px | 84px | -84px | 184px · 156px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |
| 접어 둔 구획: 열두 달 여행 달력 | 2027년 여행 달력 | 1700px | 62px | 8px | 20px · 156px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |
| 접어 둔 구획: 질문별로 보기 | 질문별로 보기 | 1700px | 62px | -62px | 184px · 156px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |

화면 폭 360px에서 좌우 여백은 20px씩이고 글이 놓이는 폭은 320px입니다. 받은 웹 글꼴: Pretendard Variable, Noto Serif KR, Nanum Pen Script.

## 휴대폰과 PC에서 달라지는 것

| 무엇 | 휴대폰 360px | PC 1280px |
|---|---|---|
| 제호와 메뉴 | 두 줄로 쌓음 | 한 줄에 나란히 |
| 본문 글자 | 15px | 16px |
| 머리글 글자 | 22.7px | 37.6px |
| 머리글 줄 수 | 3줄 | 2줄 |
| 붙여 넣기 칸 높이 | 71px | 119px |
| 쪽 전체 길이(구획을 접은 채) | 2135px | 1709px |
| 본문 폭 | 360px | 880px |
| 10년 기록표 한 장 높이 | 84px | 108px |
| 열두 달 달력 | 1단 | 2단 |
| 달력 한 줄의 칸 | 38px 72px 190px | 44px 96px 230px |
| 연휴 목록 | 1단 | 2단 |
| 머리글까지 높이 | 165px | 129px |

## 11쪽을 모두 잰 결과

| 쪽 | 가로 넘침 | 24px보다 작은 누르는 곳 | 12px보다 작은 글자 | 명암비 4.5:1 아래 | 가장 옅은 글자의 명암비 |
|---|---|---|---|---|---|
| 첫 화면 | 0px | 0곳 | 0곳 | 0곳 | 4.9:1 |
| 첫 화면, 견본 답을 빨간 펜으로 채점한 뒤 | 0px | 0곳 | 0곳 | 0곳 | 4.9:1 |
| 첫 화면, 한 주 전에 다녀간 사람 | 0px | 0곳 | 0곳 | 0곳 | 4.9:1 |
| 이번 주말 판 | 0px | 0곳 | 0곳 | 0곳 | 4.9:1 |
| 이번 주말 판 지도 | 0px | 0곳 | 0곳 | 0곳 | 4.9:1 |
| 장소 페이지 | 0px | 0곳 | 0곳 | 0곳 | 4.9:1 |
| 질문 페이지 | 0px | 0곳 | 0곳 | 0곳 | 4.9:1 |
| 달별 페이지 | 0px | 0곳 | 0곳 | 0곳 | 5.6:1 |
| 테마 페이지 | 0px | 0곳 | 0곳 | 0곳 | 4.9:1 |
| 근거 페이지(AI 답 문장 전부) | 0px | 0곳 | 0곳 | 0곳 | 4.9:1 |
| 방법 페이지 | 0px | 0곳 | 0곳 | 0곳 | 6.9:1 |

보이는 요소 10,545개에서 그라데이션 0, 그림자 0, 흐림 효과 0, 둥근 상자 1, 왼쪽 색 띠 0, 이모지 0. 글꼴은 Pretendard Variable, Noto Serif KR, monospace. 글자색 8가지: `#f4f1e8` `#1c1b18` `#56524a` `#b4432d` `#3b3a35` `#2f6b4f` `#84600f` `#d8d2c2`.

## 이 배치를 정한 코드 (`static/style.css`)

| 무엇 | 줄 | 그 줄 |
|---|---|---|
| 색과 글꼴 | `static/style.css:6` | `--paper:#f4f1e8; --paper2:#ebe6d8; --ink:#1c1b18; --muted:#56524a; --rule:#d8d2c2;` |
| 글꼴 두 가지 | `static/style.css:9` | `--serif:"Noto Serif KR","AppleMyungjo","Batang",serif;` |
| 휴대폰(600px 아래) 치수 | `static/style.css:15` | `@media (max-width:600px){` |
| 휴대폰 치수 값 | `static/style.css:16` | `:root{--body:15px; --h1:1.42rem; --h1-gap:8px; --sub:.93rem; --lead-pad:18px 0 6px;` |
| 넓은 화면(900px 위) 2단 | `static/style.css:48` | `@media (min-width:900px){` |
| 좌우 여백 20px | `static/style.css:21` | `main,.mast,.folio,footer{max-width:880px;margin:0 auto;padding-left:20px;padding-right:20px}` |
| 제호 아래 겹줄 | `static/style.css:23` | `.mast{display:flex;flex-direction:var(--mast-dir);align-items:baseline;justify-content:space-between;gap:var(--mast-gap);padding-top:18px;padding-bottom:12px;border-bottom:3px double var(--ink)}` |
| 붙여 넣기 구획(머리글 바로 아래) | `static/style.css:339` | `.paste{padding:6px 0 16px}` |
| 붙여 넣기 칸 | `static/style.css:341` | `.paste textarea{display:block;width:100%;max-width:40em;min-height:118px;font:16px/1.55 var(--sans);color:var(--ink);background:#fbf9f3;border:1.5px solid var(--ink);border-radius:0;padding:9px 12px;resize:vertical}` |
| 근거의 큰 숫자 | `static/style.css:363` | `.facts dt{font:700 1.55rem/1.2 var(--serif);letter-spacing:-.03em;font-variant-numeric:tabular-nums;white-space:nowrap}` |
| 접어 둔 구획의 제목 줄 | `static/style.css:374` | `details.fold>summary{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:0 12px;padding:16px 0;cursor:pointer;list-style:none}` |
| 펼치기 표시 | `static/style.css:378` | `details.fold>summary::after{content:"펼치기";font-size:.86rem;font-weight:600;color:var(--ink);border:1px solid var(--ink);padding:7px 10px;white-space:nowrap}` |
| 접어 둔 구획 여섯을 작은 단추로(PC 세 칸) | `static/style.css:642` | `.folds{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;padding:18px 0 8px;border-top:1px solid var(--ink)}` |
| 휴대폰에서는 두 칸 | `static/style.css:650` | `@media (max-width:600px){.folds{grid-template-columns:repeat(2,minmax(0,1fr))}}` |

첫 화면의 구획 순서는 `scripts/build.py`의 `index_page()`가 정합니다: 하는 일 한 줄(`section.lead`의 h1)과 이번 주 답에서 센 것 한 줄(부제) → 10년을 소리로 듣는 줄(`p#hero`: 한 곳의 이맘때와 제철 주말), 단추 둘, 예시 한 줄, 글로 붙여 넣는 칸(`section.paste`) → 이번 주말 한 줄 → 근거(`section.evid`: 큰 숫자 둘과 출처 한 줄, 고친 답안지 그림) → 접어 둔 구획 여섯(`div.folds` 안의 `details.fold`: 한 곳의 10년 기록표, 지난 판과 달라진 것, 이번 주 제철 소식, 2027년 연휴와 연차, 열두 달 여행 달력, 질문별로 보기. 닫혀 있을 때는 제목만 적힌 작은 단추로 휴대폰 두 칸·PC 세 칸에 나란히 놓이고, 누르면 그 자리에서 쪽 너비로 펼쳐집니다). `scripts/check_site.py`는 이 순서가 바뀌거나 접어 둘 구획이 펼쳐진 채 나가면 배포를 멈춥니다.
