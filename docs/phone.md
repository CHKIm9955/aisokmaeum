# 휴대폰 화면 배치도 (360×740 실측)

실제 배포 사이트를 휴대폰 크기(360×740, Chromium)로 열어 `demo/mobile_check.js`가 잰 값을 옮긴 글입니다. 잰 때는 2026-12-26 22:58 KST이고, 이 파일은 `scripts/phone_doc.py`가 [mobile-check.json](screens/mobile-check.json)에서 만들었습니다. 같은 화면의 그림은 [mobile-home.png](screens/mobile-home.png)(390×844), 붙여 넣은 뒤는 [mobile-paste.png](screens/mobile-paste.png)입니다.

## 첫 화면: 스크롤하기 전에 보이는 것

```
     0px ┬ 화면 맨 위
    18px │ 제호 (높이 46px, 아래 끝 64px)
    64px │ 메뉴 (높이 44px, 아래 끝 108px)
   113px │ 출처와 다음 판 줄 (높이 31px, 아래 끝 144px)
   162px │ 하는 일 한 줄(머리글, 칸의 이름표) (높이 87px, 아래 끝 249px)
   257px │ 듣기 줄(AI 답 한 문장, 듣기 단추 둘과 그 사이 좋은 날 수 둘, 10년씩 마주 선 기록표 두 장, 맞대어 듣기) (높이 296px, 아래 끝 553px)
   559px │ 이번 주 답에서 센 것(부제, 듣기 줄 아래) (높이 50px, 아래 끝 609px)
   639px │ '받은 AI 답이 있다면' 이름표 (높이 35px, 아래 끝 674px)
   680px │ '캡처 올리기' 단추 (높이 44px, 아래 끝 724px)
   680px │ '실제 AI 답으로 해 보기' 단추 (높이 44px, 아래 끝 724px)
   732px │ AI 답 붙여 넣기 칸 (높이 71px, 아래 끝 803px)
   740px ┴ 여기까지가 스크롤 없이 보이는 첫 화면
   809px ┆ 예시 답에 붙는 날짜 (높이 123px, 아래 끝 932px)
   946px ┆ 다시 올 이유 한 줄 (높이 72px, 아래 끝 1018px)
  1052px ┆ 이번 주말 한 줄(이번 주말이 제철인 곳) (높이 102px, 아래 끝 1154px)
  1176px ┆ 근거 구획의 제목 (높이 27px, 아래 끝 1203px)
  1213px ┆ 근거: 큰 숫자와 그 뜻 (높이 210px, 아래 끝 1423px)
  1498px ┆ 근거: 고친 답안지 그림(견본) (높이 232px, 아래 끝 1730px)
  1779px ┆ 접어 둔 구획: 한 곳의 10년 기록표 (높이 62px, 아래 끝 1841px)
  1779px ┆ 접어 둔 구획: 지난 판과 달라진 것 (높이 62px, 아래 끝 1841px)
  1849px ┆ 접어 둔 구획: 이번 주 제철 소식 (높이 84px, 아래 끝 1933px)
  1849px ┆ 접어 둔 구획: 2027년 연휴와 연차 (높이 84px, 아래 끝 1933px)
  1941px ┆ 접어 둔 구획: 열두 달 여행 달력 (높이 62px, 아래 끝 2003px)
  1941px ┆ 접어 둔 구획: 질문별로 보기 (높이 62px, 아래 끝 2003px)
```

10년을 소리로 듣는 줄(두 주말 맞대기)과 그 아래 '캡처 올리기'·'실제 AI 답으로 해 보기' 단추는 스크롤 없이 통째로 보입니다. 듣기 줄의 아래 끝이 위에서 553px, 단추의 아래 끝이 724px이고 화면 높이는 740px입니다. 글로 붙여 넣는 칸은 그 아래에 있습니다. 이 조건이 깨지면 실측 전체가 실패로 기록됩니다(`all_ok`).

쪽 전체 길이는 처음 열었을 때 2,376px로 화면 3.2장입니다. 구획 6개(#record, #since, #now, #holidays, #cal, #questions)를 제목과 한 줄 요약만 보이게 접어 두었기 때문이고, 모두 펼치면 13,708px입니다. 처음부터 펼쳐 둔 것은 붙여 넣기 칸(높이 71px)과 근거(큰 숫자와 10년 기록표)뿐입니다. 접은 채로 본문에 보이는 글은 918자입니다.

| 구획 | 화면에 적힌 글 | 위에서 | 높이 | 위 구획과의 간격 | 왼쪽 여백 · 폭 | 글꼴 | 글자색 | 첫 화면 안 |
|---|---|---|---|---|---|---|---|---|
| 제호 | AI 추천 여행지, 그 주말의 10년을 소리로 듣습니다 | 18px | 46px | 18px | 20px · 320px | Noto Serif KR 700 17.6px | `#1c1b18` | 통째로 |
| 메뉴 | 여행 달력 떠나기 전 산 바다 섬 만든 방법 | 64px | 44px | 0px | 20px · 334px | Pretendard Variable 400 14.1px | `#1c1b18` | 통째로 |
| 출처와 다음 판 줄 | 출처: GenRank.com · 12/20 주 측정 다음 판 12/28(월) D-2 | 113px | 31px | 5px | 0px · 360px | Pretendard Variable 400 12px | `#56524a` | 통째로 |
| 하는 일 한 줄(머리글, 칸의 이름표) | AI가 추천한 여행지, 그 주말의 지난 10년을 소리로 들려 드립니다 | 162px | 87px | 18px | 20px · 320px | Noto Serif KR 700 22.7px | `#1c1b18` | 통째로 |
| 듣기 줄(AI 답 한 문장, 듣기 단추 둘과 그 사이 좋은 날 수 둘, 10년씩 마주 선 기록표 두 장, 맞대어 듣기) | Claude Haiku 5.5 “여름: 주왕산은 계곡과 폭포 산행…” AI 6/6 · 12/20 주까지 4주 ▶ AI가 말한 … | 257px | 296px | 8px | 20px · 320px | Pretendard Variable 400 15px | `#1c1b18` | 통째로 |
| 이번 주 답에서 센 것(부제, 듣기 줄 아래) | 12/20 주 측정에서 AI 6곳이 여행지를 소개한 205문장에 몇 월에 가라는 말은 없었습니다. | 559px | 50px | 6px | 20px · 320px | Pretendard Variable 400 13.8px | `#56524a` | 통째로 |
| '받은 AI 답이 있다면' 이름표 | 받은 AI 답이 있다면 | 639px | 35px | 30px | 20px · 320px | Pretendard Variable 600 13.8px | `#56524a` | 통째로 |
| '캡처 올리기' 단추 | 캡처 올리기 | 680px | 44px | 6px | 20px · 124px | Pretendard Variable 600 14.7px | `#f4f1e8` | 통째로 |
| '실제 AI 답으로 해 보기' 단추 | 실제 AI 답으로 해 보기 | 680px | 44px | -44px | 152px · 188px | Pretendard Variable 600 14.7px | `#1c1b18` | 통째로 |
| AI 답 붙여 넣기 칸 | (빈 칸) 받은 답을 글로 붙여 넣어도 됩니다… | 732px | 71px | 8px | 20px · 320px | Pretendard Variable 400 16px | `#1c1b18` | 윗부분 |
| 예시 답에 붙는 날짜 | 네이버 AI탭의 이번 주 답 태백산 눈꽃 12/18–19 AI 6/6 소백산 눈꽃 12/18–19 AI 6/6 GenRank.… | 809px | 123px | 6px | 20px · 320px | Pretendard Variable 400 14.1px | `#56524a` | 아래(스크롤) |
| 다시 올 이유 한 줄 | 적힌 날짜를 내 달력에 담아 두면, 다시 열 때 남은 주와 그 주말 예보부터 보여 드립니다. 캡처는 이 기기에서만 읽습니다. | 946px | 72px | 14px | 20px · 320px | Pretendard Variable 400 15px | `#56524a` | 아래(스크롤) |
| 이번 주말 한 줄(이번 주말이 제철인 곳) | 이번 주말 12/26–27이 제철인 AI 추천지 지리산·소백산·태백산·함백산. 다만 이번 주말 예보로는 모두 나빠 미루기를 권… | 1052px | 102px | 34px | 20px · 320px | Pretendard Variable 400 14.7px | `#1c1b18` | 아래(스크롤) |
| 근거 구획의 제목 | 이번 주 AI 답에 빨간 펜을 대 보니 | 1176px | 27px | 22px | 20px · 320px | Noto Serif KR 700 20px | `#1c1b18` | 아래(스크롤) |
| 근거: 큰 숫자와 그 뜻 | 2% 에서 → 82% AI 6곳이 모두 추천한 31곳의 좋은 날, 이맘때와 제철 주말 18~32% AI 5곳이 눈꽃 산행으로 … | 1213px | 210px | 10px | 20px · 320px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |
| 근거: 고친 답안지 그림(견본) |  | 1498px | 232px | 75px | 20px · 320px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |
| 접어 둔 구획: 한 곳의 10년 기록표 | 10년 날씨 기록, 하루씩 | 1779px | 62px | 49px | 20px · 156px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |
| 접어 둔 구획: 지난 판과 달라진 것 | 지난 판과 달라진 것 | 1779px | 62px | -62px | 184px · 156px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |
| 접어 둔 구획: 이번 주 제철 소식 | 이번 주 제철 소식 | 1849px | 84px | 8px | 20px · 156px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |
| 접어 둔 구획: 2027년 연휴와 연차 | 2027년 연휴 10번, 그때 제철인 곳 | 1849px | 84px | -84px | 184px · 156px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |
| 접어 둔 구획: 열두 달 여행 달력 | 2027년 여행 달력 | 1941px | 62px | 8px | 20px · 156px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |
| 접어 둔 구획: 질문별로 보기 | 질문별로 보기 | 1941px | 62px | -62px | 184px · 156px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |

화면 폭 360px에서 좌우 여백은 20px씩이고 글이 놓이는 폭은 334px입니다. 받은 웹 글꼴: Pretendard Variable, Noto Serif KR, Nanum Pen Script.

## 휴대폰과 PC에서 달라지는 것

| 무엇 | 휴대폰 360px | PC 1280px |
|---|---|---|
| 제호와 메뉴 | 두 줄로 쌓음 | 한 줄에 나란히 |
| 본문 글자 | 15px | 16px |
| 머리글 글자 | 22.7px | 37.6px |
| 머리글 줄 수 | 3줄 | 2줄 |
| 붙여 넣기 칸 높이 | 71px | 119px |
| 쪽 전체 길이(구획을 접은 채) | 2376px | 2048px |
| 본문 폭 | 360px | 880px |
| 10년 기록표 한 장 높이 | 84px | 108px |
| 열두 달 달력 | 1단 | 2단 |
| 달력 한 줄의 칸 | 38px 72px 190px | 44px 96px 230px |
| 연휴 목록 | 1단 | 2단 |
| 머리글까지 높이 | 162px | 129px |

## 폭 여섯 가지에서 다섯 쪽씩 잰 것

첫 화면, 채점표, 장소 쪽, 질문 쪽, 달 쪽을 폭마다 열어 잰 값입니다. 단추는 button, a.btn, summary 가운데 가장 낮은 것.

| 폭 | 옆으로 넘침 | 가장 낮은 단추 | 가장 작은 글자 | 제호와 메뉴 | 첫 화면 듣기 단추 끝 |
|---|---|---|---|---|---|
| 320px | 0px | 44px | 11px | 제호 아래 메뉴 | 611px (스크롤 없이) |
| 360px | 0px | 44px | 12px | 제호 아래 메뉴 | 553px (스크롤 없이) |
| 390px | 0px | 44px | 12px | 제호 아래 메뉴 | 553px (스크롤 없이) |
| 412px | 0px | 44px | 12px | 제호 아래 메뉴 | 530px (스크롤 없이) |
| 768px | 0px | 44px | 12px | 제호 옆 메뉴 | 545px (스크롤 없이) |
| 1280px | 0px | 44px | 12px | 제호 옆 메뉴 | 551px (스크롤 없이) |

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

보이는 요소 10,841개에서 그라데이션 0, 그림자 0, 흐림 효과 0, 둥근 상자 1, 왼쪽 색 띠 0, 이모지 0. 글꼴은 Pretendard Variable, Noto Serif KR, monospace. 글자색 8가지: `#f4f1e8` `#1c1b18` `#56524a` `#b4432d` `#3b3a35` `#2f6b4f` `#d8d2c2` `#84600f`.

## 이 배치를 정한 코드 (`static/style.css`)

| 무엇 | 줄 | 그 줄 |
|---|---|---|
| 색과 글꼴 | `static/style.css:7` | `--paper:#f4f1e8; --paper2:#ebe6d8; /* 종이 */` |
| 글꼴 두 가지 | `static/style.css:11` | `--serif:"Noto Serif KR","AppleMyungjo","Batang",serif; /* 제호와 제목 */` |
| 휴대폰(600px 아래) 치수 | `static/style.css:18` | `@media (max-width:600px){` |
| 휴대폰 치수 값 | `static/style.css:19` | `:root{--body:15px; --h1:1.42rem; --h1-gap:8px; --sub:.93rem; --lead-pad:18px 0 6px;` |
| 넓은 화면(900px 위) 2단 | `static/style.css:54` | `@media (min-width:900px){` |
| 좌우 여백 20px | `static/style.css:25` | `main,.mast,.folio,footer{max-width:880px;margin:0 auto;padding-left:20px;padding-right:20px}` |
| 제호 아래 겹줄 | `static/style.css:27` | `.mast{display:flex;flex-direction:var(--mast-dir);align-items:baseline;justify-content:space-between;gap:var(--mast-gap);padding-top:18px;padding-bottom:12px;border-bottom:3px double var(--ink)}` |
| 첫 화면의 맞대기(세 칸: 왼쪽 단추, 좋은 날 수, 오른쪽 단추) | `static/style.css:750` | `.hearline.duo{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:6px 10px;max-width:40em}` |
| 맞대기 기록표: 좋은 날만 진하게 | `static/style.css:766` | `.dg .r,.dg .w,.dg .c,.dg .h,.dg .x{fill:#ecd8cc}` |
| 붙여 넣기 구획(머리글 바로 아래) | `static/style.css:345` | `.paste{padding:6px 0 16px}` |
| 붙여 넣기 칸 | `static/style.css:347` | `.paste textarea{display:block;width:100%;max-width:40em;min-height:118px;font:16px/1.55 var(--sans);color:var(--ink);background:#fbf9f3;border:1.5px solid var(--ink);border-radius:0;padding:9px 12px;resize:vertical}` |
| 근거의 큰 숫자 | `static/style.css:372` | `.facts dt{font:700 1.55rem/1.2 var(--serif);letter-spacing:-.03em;font-variant-numeric:tabular-nums;white-space:nowrap}` |
| 접어 둔 구획의 제목 줄 | `static/style.css:383` | `details.fold>summary{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:0 12px;padding:16px 0;cursor:pointer;list-style:none}` |
| 펼치기 표시 | `static/style.css:387` | `details.fold>summary::after{content:"펼치기";font-size:.86rem;font-weight:600;color:var(--ink);border:1px solid var(--ink);padding:7px 10px;white-space:nowrap}` |
| 접어 둔 구획 여섯을 작은 단추로(PC 세 칸) | `static/style.css:651` | `.folds{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;padding:18px 0 8px;border-top:1px solid var(--ink)}` |
| 휴대폰에서는 두 칸 | `static/style.css:659` | `@media (max-width:600px){.folds{grid-template-columns:repeat(2,minmax(0,1fr))}}` |

첫 화면의 구획 순서는 `scripts/build.py`의 `index_page()`가 정합니다: 하는 일 한 줄(`section.lead`의 h1) 바로 아래에 10년을 소리로 듣는 줄(`p#hero`: 그 주 AI 답 한 문장과 두 주말 맞대기. `▶ AI가 말한 철`과 `▶ 기록의 제철` 사이에 좋은 날 수 둘, 10년 기록표 두 장, `▶ 10년 맞대어 듣기`. `static/hear.js` `duelInit()`이 그림), 그 아래 이번 주 답에서 센 것 한 줄(부제) → 이름표 "받은 AI 답이 있다면", 단추 둘, 글로 붙여 넣는 칸, 예시 한 줄(`section.paste`) → 이번 주말 한 줄 → 근거(`section.evid`: 큰 숫자 둘과 출처 한 줄, 고친 답안지 그림) → 접어 둔 구획 여섯(`div.folds` 안의 `details.fold`: 한 곳의 10년 기록표, 지난 판과 달라진 것, 이번 주 제철 소식, 2027년 연휴와 연차, 열두 달 여행 달력, 질문별로 보기. 닫혀 있을 때는 제목만 적힌 작은 단추로 휴대폰 두 칸·PC 세 칸에 나란히 놓이고, 누르면 그 자리에서 쪽 너비로 펼쳐집니다). `scripts/check_site.py`는 이 순서가 바뀌거나 접어 둘 구획이 펼쳐진 채 나가면 배포를 멈춥니다.
