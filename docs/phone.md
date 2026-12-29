# 휴대폰 화면 배치도 (360×740 실측)

실제 배포 사이트를 휴대폰 크기(360×740, Chromium)로 열어 `demo/mobile_check.js`가 잰 값을 옮긴 글입니다. 잰 때는 2026-12-30 01:08 KST이고, 이 파일은 `scripts/phone_doc.py`가 [mobile-check.json](screens/mobile-check.json)에서 만들었습니다. 같은 화면의 그림은 [mobile-home.png](screens/mobile-home.png)(390×844), 붙여 넣은 뒤는 [mobile-paste.png](screens/mobile-paste.png)입니다.

## 첫 화면: 스크롤하기 전에 보이는 것

```
     0px ┬ 화면 맨 위
    12px │ 제호 (높이 19px, 아래 끝 31px)
    31px │ 메뉴 (높이 44px, 아래 끝 75px)
    80px │ 출처와 다음 판 줄 (높이 31px, 아래 끝 111px)
   129px │ 하는 일 한 줄(머리글, 칸의 이름표) (높이 58px, 아래 끝 187px)
   193px │ 이름을 가리고 고르기(규칙 한 줄, 왼쪽 귀와 오른쪽 귀, 듣기 단추 하나, 이번 주 답에서 센 것) (높이 345px, 아래 끝 538px)
   740px ┴ 여기까지가 스크롤 없이 보이는 첫 화면
  1169px ┆ 듣기 줄(붙여 넣는 칸 아래: AI 답 한 문장, 내가 가려는 주말 고르기, 결론 한 줄(그 주말에 간 열 번 중 몇 번), 해마다의 동그라미 열 개와 올해, 듣기 단추 하나) (높이 461px, 아래 끝 1630px)
   839px ┆ 이번 주 답에서 센 것(예시 줄 아래) (높이 131px, 아래 끝 970px)
   559px ┆ '받은 AI 답이 있다면' 이름표 (높이 45px, 아래 끝 604px)
   560px ┆ 이름표 줄 끝의 '실제 AI 답으로 해 보기'(글 단추) (높이 44px, 아래 끝 604px)
   604px ┆ AI 답 붙여 넣기 칸 (높이 48px, 아래 끝 652px)
   604px ┆ 칸 옆의 '캡처 올리기' 단추 (높이 48px, 아래 끝 652px)
   666px ┆ 예시 답에 붙는 날짜 (높이 154px, 아래 끝 820px)
   978px ┆ 다시 올 이유 한 줄 (높이 72px, 아래 끝 1050px)
  1674px ┆ 근거 구획의 제목 (높이 27px, 아래 끝 1701px)
  1711px ┆ 근거: 큰 숫자와 그 뜻 (높이 242px, 아래 끝 1953px)
  2029px ┆ 근거: 고친 답안지 그림(견본) (높이 258px, 아래 끝 2287px)
  2337px ┆ 접어 둔 구획: 한 곳의 10년 기록표 (높이 62px, 아래 끝 2399px)
  2337px ┆ 접어 둔 구획: 지난 판과 달라진 것 (높이 62px, 아래 끝 2399px)
  2407px ┆ 접어 둔 구획: 이번 주 제철 소식 (높이 84px, 아래 끝 2491px)
  2407px ┆ 접어 둔 구획: 2027년 연휴와 연차 (높이 84px, 아래 끝 2491px)
  2498px ┆ 접어 둔 구획: 열두 달 여행 달력 (높이 62px, 아래 끝 2560px)
  2498px ┆ 접어 둔 구획: 질문별로 보기 (높이 62px, 아래 끝 2560px)
```

10년을 소리로 듣는 줄(내가 가려는 주말, 결론 한 줄, 해마다의 동그라미, 단추는 듣기 하나)과 그 아래 붙여 넣는 칸, '캡처 올리기', '실제 AI 답으로 해 보기'는 스크롤 없이 통째로 보입니다. 듣기 줄의 아래 끝이 위에서 539px, 붙여 넣는 칸과 '캡처 올리기'의 아래 끝이 652px이고 화면 높이는 740px입니다. 이 조건이 깨지면 실측 전체가 실패로 기록됩니다(`all_ok`).

쪽 전체 길이는 처음 열었을 때 2,956px로 화면 4장입니다. 구획 6개(#record, #since, #now, #holidays, #cal, #questions)를 제목과 한 줄 요약만 보이게 접어 두었기 때문이고, 모두 펼치면 14,481px입니다. 처음부터 펼쳐 둔 것은 붙여 넣기 칸(높이 48px)과 근거(큰 숫자와 10년 기록표)뿐입니다. 접은 채로 본문에 보이는 글은 1,366자입니다.

| 구획 | 화면에 적힌 글 | 위에서 | 높이 | 위 구획과의 간격 | 왼쪽 여백 · 폭 | 글꼴 | 글자색 | 첫 화면 안 |
|---|---|---|---|---|---|---|---|---|
| 제호 | AI 추천 여행지, 그 주말의 10년을 소리로 듣습니다 | 12px | 19px | 12px | 20px · 299px | Noto Serif KR 700 14.4px | `#1c1b18` | 통째로 |
| 메뉴 | 여행 달력 떠나기 전 산 바다 섬 만든 방법 | 31px | 44px | 0px | 20px · 334px | Pretendard Variable 400 14.1px | `#1c1b18` | 통째로 |
| 출처와 다음 판 줄 | 출처: GenRank.com · 12/27 주 측정 다음 판 1/4(월) D-5 | 80px | 31px | 5px | 0px · 360px | Pretendard Variable 400 12px | `#56524a` | 통째로 |
| 하는 일 한 줄(머리글, 칸의 이름표) | 이름을 가리면, 어디에 더 머물고 싶나요? | 129px | 58px | 18px | 20px · 320px | Noto Serif KR 700 22.7px | `#1c1b18` | 통째로 |
| 이름을 가리고 고르기(규칙 한 줄, 왼쪽 귀와 오른쪽 귀, 듣기 단추 하나, 이번 주 답에서 센 것) | 한쪽은 AI 6곳이 모두 권한 곳, 다른 쪽은 2~3곳만 권한 곳. 눈을 감고 듣다가 더 머물고 싶은 쪽을 누르면 이름이 열립… | 193px | 345px | 6px | 20px · 320px | Pretendard Variable 400 15px | `#1c1b18` | 통째로 |
| 듣기 줄(붙여 넣는 칸 아래: AI 답 한 문장, 내가 가려는 주말 고르기, 결론 한 줄(그 주말에 간 열 번 중 몇 번), 해마다의 동그라미 열 개와 올해, 듣기 단추 하나) | Claude Haiku 5.5 “태백산(강원 태백): 겨울마다 상고대와 눈꽃…” AI 6/6 · 12/27 주까지 4주 내가 … | 1169px | 461px | 631px | 20px · 320px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |
| 이번 주 답에서 센 것(예시 줄 아래) | AI가 눈꽃 산행으로 권한 산 5곳도 1/2–3에 간 열 번의 겨울 중 눈꽃 볼 날을 만난 겨울은 0~4번입니다. 12/27 … | 839px | 131px | -791px | 20px · 320px | Pretendard Variable 400 14.9px | `#3b3a35` | 아래(스크롤) |
| '받은 AI 답이 있다면' 이름표 | 받은 AI 답이 있다면 실제 AI 답으로 해 보기 | 559px | 45px | -411px | 20px · 320px | Pretendard Variable 600 13.8px | `#56524a` | 통째로 |
| 이름표 줄 끝의 '실제 AI 답으로 해 보기'(글 단추) | 실제 AI 답으로 해 보기 | 560px | 44px | -44px | 202px · 138px | Pretendard Variable 600 13.8px | `#1c1b18` | 통째로 |
| AI 답 붙여 넣기 칸 | (빈 칸) 받은 답 붙여 넣기… | 604px | 48px | 0px | 20px · 209px | Pretendard Variable 400 16px | `#1c1b18` | 통째로 |
| 칸 옆의 '캡처 올리기' 단추 | 캡처 올리기 | 604px | 48px | -48px | 237px · 103px | Pretendard Variable 600 14.7px | `#1c1b18` | 통째로 |
| 예시 답에 붙는 날짜 | 구글 AI 개요의 이번 주 답, 1/2–3에 간 열 번 중 덕유산 눈꽃 0번 AI 6/6 태백산 눈꽃 4번 AI 6/6 소백산… | 666px | 154px | 14px | 20px · 320px | Pretendard Variable 400 14.1px | `#56524a` | 윗부분 |
| 다시 올 이유 한 줄 | 적힌 날짜를 내 달력에 담아 두면, 다시 열 때 남은 주와 그 주말 예보부터 보여 드립니다. 캡처는 이 기기에서만 읽습니다. | 978px | 72px | 158px | 20px · 320px | Pretendard Variable 400 15px | `#56524a` | 아래(스크롤) |
| 근거 구획의 제목 | 이번 주 AI 답에 빨간 펜을 대 보니 | 1674px | 27px | 624px | 20px · 320px | Noto Serif KR 700 20px | `#1c1b18` | 아래(스크롤) |
| 근거: 큰 숫자와 그 뜻 | 이맘때 2% 에서 → 제철 주말 82% AI 6곳이 모두 추천한 32곳에서 나들이하기 좋은 날의 비율 많아야 5번 AI 3곳이… | 1711px | 242px | 10px | 20px · 320px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |
| 근거: 고친 답안지 그림(견본) |  | 2029px | 258px | 76px | 20px · 320px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |
| 접어 둔 구획: 한 곳의 10년 기록표 | 10년 날씨 기록, 하루씩 | 2337px | 62px | 50px | 20px · 156px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |
| 접어 둔 구획: 지난 판과 달라진 것 | 지난 판과 달라진 것 | 2337px | 62px | -62px | 184px · 156px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |
| 접어 둔 구획: 이번 주 제철 소식 | 이번 주 제철 소식 | 2407px | 84px | 8px | 20px · 156px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |
| 접어 둔 구획: 2027년 연휴와 연차 | 2027년 연휴 10번, 그때 제철인 곳 | 2407px | 84px | -84px | 184px · 156px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |
| 접어 둔 구획: 열두 달 여행 달력 | 2027년 여행 달력 | 2498px | 62px | 7px | 20px · 156px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |
| 접어 둔 구획: 질문별로 보기 | 질문별로 보기 | 2498px | 62px | -62px | 184px · 156px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |

화면 폭 360px에서 좌우 여백은 20px씩이고 글이 놓이는 폭은 334px입니다. 받은 웹 글꼴: Noto Serif KR, Nanum Pen Script.

## 휴대폰과 PC에서 달라지는 것

| 무엇 | 휴대폰 360px | PC 1280px |
|---|---|---|
| 제호와 메뉴 | 두 줄로 쌓음 | 한 줄에 나란히 |
| 본문 글자 | 15px | 16px |
| 머리글 글자 | 22.7px | 37.6px |
| 머리글 줄 수 | 2줄 | 1줄 |
| 붙여 넣기 칸 높이 | 48px | 118px |
| 쪽 전체 길이(구획을 접은 채) | 2956px | 2470px |
| 본문 폭 | 360px | 880px |
| 10년 기록표 한 장 높이 | 84px | 108px |
| 열두 달 달력 | 1단 | 2단 |
| 달력 한 줄의 칸 | 38px 72px 190px | 44px 96px 230px |
| 연휴 목록 | 1단 | 2단 |

## 폭 여섯 가지에서 다섯 쪽씩 잰 것

첫 화면, 채점표, 장소 쪽, 질문 쪽, 달 쪽을 폭마다 열어 잰 값입니다. 단추는 button, a.btn, summary 가운데 가장 낮은 것.

| 폭 | 옆으로 넘침 | 가장 낮은 단추 | 가장 작은 글자 | 제호와 메뉴 | 첫 화면 듣기 단추 끝 |
|---|---|---|---|---|---|
| 320px | 0px | 44px | 12px | 제호 아래 메뉴 | 577px (스크롤 없이) |
| 360px | 0px | 44px | 12px | 제호 아래 메뉴 | 539px (스크롤 없이) |
| 390px | 0px | 44px | 12px | 제호 아래 메뉴 | 539px (스크롤 없이) |
| 412px | 0px | 44px | 12px | 제호 아래 메뉴 | 539px (스크롤 없이) |
| 768px | 0px | 44px | 12px | 제호 옆 메뉴 | 515px (스크롤 없이) |
| 1280px | 0px | 44px | 12px | 제호 옆 메뉴 | 517px (스크롤 없이) |

## 11쪽을 모두 잰 결과

| 쪽 | 가로 넘침 | 24px보다 작은 누르는 곳 | 12px보다 작은 글자 | 명암비 4.5:1 아래 | 가장 옅은 글자의 명암비 |
|---|---|---|---|---|---|
| 첫 화면 | 0px | 0곳 | 0곳 | 0곳 | 4.8:1 |
| 첫 화면, 견본 답을 빨간 펜으로 채점한 뒤 | 0px | 0곳 | 0곳 | 0곳 | 4.8:1 |
| 첫 화면, 한 주 전에 다녀간 사람 | 0px | 0곳 | 0곳 | 0곳 | 4.8:1 |
| 이번 주말 판 | 0px | 0곳 | 0곳 | 0곳 | 4.9:1 |
| 이번 주말 판 지도 | 0px | 0곳 | 0곳 | 0곳 | 4.9:1 |
| 장소 페이지 | 0px | 0곳 | 0곳 | 0곳 | 4.9:1 |
| 질문 페이지 | 0px | 0곳 | 0곳 | 0곳 | 4.9:1 |
| 달별 페이지 | 0px | 0곳 | 0곳 | 0곳 | 5.6:1 |
| 테마 페이지 | 0px | 0곳 | 0곳 | 0곳 | 4.9:1 |
| 근거 페이지(AI 답 문장 전부) | 0px | 0곳 | 0곳 | 0곳 | 4.9:1 |
| 방법 페이지 | 0px | 0곳 | 0곳 | 0곳 | 6.9:1 |

보이는 요소 10,871개에서 그라데이션 0, 그림자 0, 흐림 효과 0, 둥근 상자 2, 왼쪽 색 띠 0, 이모지 0. 글꼴은 Pretendard Variable, Noto Serif KR, monospace. 글자색 9가지: `#f4f1e8` `#1c1b18` `#56524a` `#3b3a35` `#2f6b4f` `#b4432d` `#3d6788` `#d8d2c2` `#84600f`.

## 이 배치를 정한 코드 (`static/style.css`)

| 무엇 | 줄 | 그 줄 |
|---|---|---|
| 색과 글꼴 | `static/style.css:10` | `--paper:#f4f1e8; --paper2:#ebe6d8; /* 종이 */` |
| 글꼴 두 가지 | `static/style.css:14` | `--serif:"Noto Serif KR","AppleMyungjo","Batang",serif; /* 제호와 제목 */` |
| 휴대폰(600px 아래) 치수 | `static/style.css:21` | `@media (max-width:600px){` |
| 휴대폰 치수 값 | `static/style.css:22` | `:root{--body:15px; --h1:1.42rem; --h1-gap:8px; --sub:.93rem; --lead-pad:18px 0 6px;` |
| 넓은 화면(900px 위) 2단 | `static/style.css:57` | `@media (min-width:900px){` |
| 좌우 여백 20px | `static/style.css:28` | `main,.mast,.folio,footer{max-width:880px;margin:0 auto;padding-left:20px;padding-right:20px}` |
| 제호 아래 겹줄 | `static/style.css:30` | `.mast{display:flex;flex-direction:var(--mast-dir);align-items:baseline;justify-content:space-between;gap:var(--mast-gap);padding-top:18px;padding-bottom:12px;border-bottom:3px double var(--ink)}` |
| 첫 화면의 두 귀(왼쪽, 오른쪽 같은 너비) | `static/style.css:901` | `.ears{display:grid;grid-template-columns:1fr 1fr;gap:10px}` |
| 아래 구획의 열 번의 겨울 듣기 줄(한 단: AI 답, 주말 고르기, 결론 한 줄, 동그라미, 단추) | `static/style.css:851` | `.hearline.tw{display:grid;grid-template-columns:minmax(0,1fr);gap:0;max-width:40em}` |
| 해마다의 동그라미 열 개와 올해(11칸, 칸마다 높이 44px) | `static/style.css:857` | `.twl{display:grid;grid-template-columns:repeat(11,minmax(0,1fr));gap:2px;margin:12px 0 10px;max-width:27em}` |
| 기록 구획의 맞대기(세 칸: 왼쪽 이름, 날 수, 오른쪽 이름) | `static/style.css:762` | `.hearline.duo{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:6px 10px;max-width:40em}` |
| 맞대기 기록표: 좋은 날만 진하게 | `static/style.css:783` | `.dg .r,.dg .w,.dg .c,.dg .h,.dg .x{fill:#ecd8cc}` |
| 붙여 넣기 구획(머리글 바로 아래) | `static/style.css:348` | `.paste{padding:6px 0 16px}` |
| 붙여 넣기 칸 | `static/style.css:350` | `.paste textarea{display:block;width:100%;max-width:40em;min-height:118px;font:16px/1.55 var(--sans);color:var(--ink);background:#fbf9f3;border:1.5px solid var(--ink);border-radius:0;padding:9px 12px;resize:vertical}` |
| 근거의 큰 숫자 | `static/style.css:382` | `.facts dt{font:700 1.55rem/1.2 var(--serif);letter-spacing:-.03em;font-variant-numeric:tabular-nums;white-space:nowrap}` |
| 접어 둔 구획의 제목 줄 | `static/style.css:394` | `details.fold>summary{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:0 12px;padding:16px 0;cursor:pointer;list-style:none}` |
| 펼치기 표시 | `static/style.css:398` | `details.fold>summary::after{content:"펼치기";font-size:.86rem;font-weight:600;color:var(--ink);border:1px solid var(--ink);padding:7px 10px;white-space:nowrap}` |
| 접어 둔 구획 여섯을 작은 단추로(PC 세 칸) | `static/style.css:663` | `.folds{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;padding:18px 0 8px;border-top:1px solid var(--ink)}` |
| 휴대폰에서는 두 칸 | `static/style.css:671` | `@media (max-width:600px){.folds{grid-template-columns:repeat(2,minmax(0,1fr))}}` |

첫 화면의 구획 순서는 `scripts/build.py`의 `index_page()`가 정합니다: 하는 일 한 줄(`section.lead`의 h1) 바로 아래에 이름을 가리고 고르기(`div#blind`: 규칙 한 줄, 왼쪽 귀와 오른쪽 귀 두 칸, 단추는 `▶ 눈 감고 두 곳 듣기` 하나, 고르면 그 자리에 이름과 AI 답이 열림. 짝과 소리의 종류는 `scripts/blind.py`, 화면과 소리는 `static/blind.js`)와 센 것 한 줄(`p.bfact`) → 이름표 "받은 AI 답이 있다면"(줄 끝에 글 단추 '실제 AI 답으로 해 보기'), 글로 붙여 넣는 칸과 그 옆의 '캡처 올리기', 예시 한 줄, 이번 주 답에서 센 것 한 줄(부제)(`section.paste`) → AI가 말한 풍경을 열 번의 그 주말로 듣는 줄(`section.ten` 안의 `p#hero`, `static/hear.js` `tenInit()`) → 이번 주말 한 줄 → 근거(`section.evid`: 큰 숫자 둘과 출처 한 줄, 고친 답안지 그림) → 접어 둔 구획 여섯(`div.folds` 안의 `details.fold`: 두 주말 맞대어 듣기와 한 곳의 10년 기록표, 지난 판과 달라진 것, 이번 주 제철 소식, 2027년 연휴와 연차, 열두 달 여행 달력, 질문별로 보기. 닫혀 있을 때는 제목만 적힌 작은 단추로 휴대폰 두 칸·PC 세 칸에 나란히 놓이고, 누르면 그 자리에서 쪽 너비로 펼쳐집니다). `scripts/check_site.py`는 이 순서가 바뀌거나 접어 둘 구획이 펼쳐진 채 나가면 배포를 멈춥니다.
