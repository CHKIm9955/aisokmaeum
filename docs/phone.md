# 휴대폰 화면 배치도 (360×740 실측)

실제 배포 사이트를 휴대폰 크기(360×740, Chromium)로 열어 `demo/mobile_check.js`가 잰 값을 옮긴 글입니다. 잰 때는 2026-12-23 00:11 KST이고, 이 파일은 `scripts/phone_doc.py`가 [mobile-check.json](screens/mobile-check.json)에서 만들었습니다. 같은 화면의 그림은 [mobile-home.png](screens/mobile-home.png)(390×844), 붙여 넣은 뒤는 [mobile-paste.png](screens/mobile-paste.png)입니다.

## 첫 화면: 스크롤하기 전에 보이는 것

```
     0px ┬ 화면 맨 위
    18px │ 제호 (높이 21px, 아래 끝 39px)
    45px │ 메뉴 (높이 35px, 아래 끝 80px)
    95px │ 판 날짜와 출처 줄 (높이 53px, 아래 끝 148px)
   166px │ 하는 일 한 줄(머리글, 칸의 이름표) (높이 87px, 아래 끝 253px)
   261px │ '제철 주말'의 뜻 한 줄 (높이 48px, 아래 끝 309px)
   320px │ AI 답 붙여 넣기 칸 (높이 119px, 아래 끝 439px)
   450px │ '제철 주말 찾기' 단추 (높이 44px, 아래 끝 494px)
   450px │ '실제 AI 답으로 해 보기' 단추 (높이 44px, 아래 끝 494px)
   501px │ 예시 답에 붙는 날짜 (높이 104px, 아래 끝 605px)
   732px │ 근거 구획의 제목 (높이 54px, 아래 끝 786px)
   740px ┴ 여기까지가 스크롤 없이 보이는 첫 화면
   796px ┆ 근거: 큰 숫자와 그 뜻 (높이 267px, 아래 끝 1063px)
  1194px ┆ 10년 기록표 두 장 (높이 151px, 아래 끝 1345px)
  1480px ┆ 접어 둔 구획: 지난 판과 달라진 것 (높이 99px, 아래 끝 1579px)
  1579px ┆ 접어 둔 구획: 이번 주 제철 소식 (높이 99px, 아래 끝 1678px)
  1678px ┆ 접어 둔 구획: 2027년 연휴와 연차 (높이 124px, 아래 끝 1802px)
  1802px ┆ 접어 둔 구획: 열두 달 여행 달력 (높이 82px, 아래 끝 1884px)
  1940px ┆ 달별로 보기 (높이 123px, 아래 끝 2063px)
  2085px ┆ 접어 둔 구획: 질문별로 보기 (높이 99px, 아래 끝 2184px)
```

AI 답을 붙여 넣는 칸과 '제철 주말 찾기' 단추는 스크롤 없이 보입니다. 단추의 아래 끝이 위에서 493px이고 화면 높이는 740px입니다. 이 조건이 깨지면 실측 전체가 실패로 기록됩니다(`all_ok`).

쪽 전체 길이는 처음 열었을 때 2,549px로 화면 3.4장입니다. 구획 5개(#since, #now, #holidays, #cal, #questions)를 제목과 한 줄 요약만 보이게 접어 두었기 때문이고, 모두 펼치면 12,145px입니다. 처음부터 펼쳐 둔 것은 붙여 넣기 칸(높이 119px)과 근거(큰 숫자와 10년 기록표)뿐입니다. 접은 채로 본문에 보이는 글은 1,206자입니다.

| 구획 | 화면에 적힌 글 | 위에서 | 높이 | 위 구획과의 간격 | 왼쪽 여백 · 폭 | 글꼴 | 글자색 | 첫 화면 안 |
|---|---|---|---|---|---|---|---|---|
| 제호 | AI 추천 여행지, 제철 주말은 따로 있습니다 | 18px | 21px | 18px | 20px · 316px | Noto Serif KR 700 17.6px | `#1c1b18` | 통째로 |
| 메뉴 | 여행 달력 떠나기 전 산 바다 섬 만든 방법 | 45px | 35px | 6px | 20px · 281px | Pretendard Variable 400 14.1px | `#1c1b18` | 통째로 |
| 판 날짜와 출처 줄 | 출처: GenRank.com · 12/20 주 측정 · 다음 측정 주 12/27 제52호 12/26–27 주말판 · 다음 판 … | 95px | 53px | 15px | 0px · 360px | Pretendard Variable 400 12.8px | `#56524a` | 통째로 |
| 하는 일 한 줄(머리글, 칸의 이름표) | AI에게 받은 여행지 추천을 붙여 넣으면, 제철 주말을 붙여 드립니다 | 166px | 87px | 18px | 20px · 320px | Noto Serif KR 700 22.7px | `#1c1b18` | 통째로 |
| '제철 주말'의 뜻 한 줄 | 제철 주말은 지난 10년 날씨 기록에서 좋은 날이 가장 많았던 주말입니다. | 261px | 48px | 8px | 20px · 320px | Pretendard Variable 400 14.9px | `#3b3a35` | 통째로 |
| AI 답 붙여 넣기 칸 | (빈 칸) 예: 가을에는 내장산 단풍길, 아이와 함께라면 해운대를 추천합니다… | 320px | 119px | 11px | 20px · 320px | Pretendard Variable 400 16px | `#1c1b18` | 통째로 |
| '제철 주말 찾기' 단추 | 제철 주말 찾기 | 450px | 44px | 11px | 20px · 133px | Pretendard Variable 600 14.7px | `#f4f1e8` | 통째로 |
| '실제 AI 답으로 해 보기' 단추 | 실제 AI 답으로 해 보기 | 450px | 44px | -44px | 161px · 180px | Pretendard Variable 600 14.7px | `#1c1b18` | 통째로 |
| 예시 답에 붙는 날짜 | 네이버 AI탭의 답 (GenRank.com 원문)에는 이렇게 붙습니다 태백산 눈꽃 12/18–19 · 소백산 눈꽃 12/18–… | 501px | 104px | 7px | 20px · 320px | Pretendard Variable 400 14.1px | `#56524a` | 통째로 |
| 근거 구획의 제목 | AI는 어디만 말하고 언제는 말하지 않습니다 | 732px | 54px | 127px | 20px · 320px | Noto Serif KR 700 20px | `#1c1b18` | 윗부분 |
| 근거: 큰 숫자와 그 뜻 | 0개 이번 주 AI 답 205문장 가운데 몇 월에 가라고 말한 문장. 문장 205개 전부 보기 · GenRank.com 12/… | 796px | 267px | 10px | 20px · 320px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |
| 10년 기록표 두 장 | 이맘때 12/26–27 무렵 150일 중 5일 12/19 12/26–27 1/3 제철 주말 10/23–24 무렵 149일 중 … | 1194px | 151px | 131px | 20px · 320px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |
| 접어 둔 구획: 지난 판과 달라진 것 | 지난 판과 달라진 것 12/19–20 판 → 12/26–27 판 · GenRank.com 12/20 주 측정 | 1480px | 99px | 135px | 20px · 320px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |
| 접어 둔 구획: 이번 주 제철 소식 | 이번 주 제철 소식 12/26–27 주말판 · 이번 주말이 제철인 곳 4곳, 4주 안에 제철을 맞는 곳 3곳 · 매주 월요일 … | 1579px | 99px | 0px | 20px · 320px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |
| 접어 둔 구획: 2027년 연휴와 연차 | 2027년 연휴 10번, 그때 제철인 곳 사흘 넘게 쉬는 연휴 가운데 10번에 제철인 AI 추천지 · 연차 계획표 | 1678px | 124px | 0px | 20px · 320px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |
| 접어 둔 구획: 열두 달 여행 달력 | 2027년 여행 달력 한 달에 한 곳, 그곳의 제철 주말 · 내 캘린더에 넣기 | 1802px | 82px | 0px | 20px · 320px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |
| 달별로 보기 | 1월 2월 3월 4월 5월 6월 7월 8월 9월 10월 11월 12월 | 1940px | 123px | 56px | 20px · 320px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |
| 접어 둔 구획: 질문별로 보기 | 질문별로 보기 AI 6곳에 매주 묻는 질문 30개 · 질문마다 답에 나온 곳과 제철 주말 | 2085px | 99px | 22px | 20px · 320px | Pretendard Variable 400 15px | `#1c1b18` | 아래(스크롤) |

화면 폭 360px에서 좌우 여백은 20px씩이고 글이 놓이는 폭은 320px입니다. 받은 웹 글꼴: Pretendard Variable, Noto Serif KR.

## 휴대폰과 PC에서 달라지는 것

| 무엇 | 휴대폰 360px | PC 1280px |
|---|---|---|
| 제호와 메뉴 | 두 줄로 쌓음 | 한 줄에 나란히 |
| 본문 글자 | 15px | 16px |
| 머리글 글자 | 22.7px | 37.6px |
| 머리글 줄 수 | 3줄 | 2줄 |
| 쪽 전체 길이(구획을 접은 채) | 2549px | 1957px |
| 본문 폭 | 360px | 880px |
| 10년 기록표 한 장 높이 | 84px | 108px |
| 열두 달 달력 | 1단 | 2단 |
| 달력 한 줄의 칸 | 38px 72px 190px | 44px 96px 230px |
| 연휴 목록 | 1단 | 2단 |
| 머리글까지 높이 | 166px | 129px |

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
| 달별 페이지 | 0px | 0곳 | 0곳 | 0곳 | 5.6:1 |
| 테마 페이지 | 0px | 0곳 | 0곳 | 0곳 | 4.9:1 |
| 근거 페이지(AI 답 문장 전부) | 0px | 0곳 | 0곳 | 0곳 | 4.9:1 |
| 방법 페이지 | 0px | 0곳 | 0곳 | 0곳 | 6.9:1 |

보이는 요소 10,189개에서 그라데이션 0, 그림자 0, 흐림 효과 0, 둥근 상자 0, 왼쪽 색 띠 0, 이모지 0. 글꼴은 Pretendard Variable, Noto Serif KR, monospace. 글자색 9가지: `#f4f1e8` `#1c1b18` `#56524a` `#2f6b4f` `#3b3a35` `#b4432d` `#d8d2c2` `#84600f` `#3d6788`.

## 이 배치를 정한 코드 (`static/style.css`)

| 무엇 | 줄 | 그 줄 |
|---|---|---|
| 색과 글꼴 | `static/style.css:6` | `--paper:#f4f1e8; --paper2:#ebe6d8; --ink:#1c1b18; --muted:#56524a; --rule:#d8d2c2;` |
| 글꼴 두 가지 | `static/style.css:9` | `--serif:"Noto Serif KR","AppleMyungjo","Batang",serif;` |
| 휴대폰(600px 아래) 치수 | `static/style.css:15` | `@media (max-width:600px){` |
| 휴대폰 치수 값 | `static/style.css:16` | `:root{--body:15px; --h1:1.42rem; --h1-gap:8px; --sub:.93rem; --lead-pad:18px 0 6px;` |
| 넓은 화면(900px 위) 2단 | `static/style.css:47` | `@media (min-width:900px){` |
| 좌우 여백 20px | `static/style.css:23` | `main,.mast,.folio,footer{max-width:880px;margin:0 auto;padding-left:20px;padding-right:20px}` |
| 제호 아래 겹줄 | `static/style.css:25` | `.mast{display:flex;flex-direction:var(--mast-dir);align-items:baseline;justify-content:space-between;gap:var(--mast-gap);padding-top:18px;padding-bottom:12px;border-bottom:3px double var(--ink)}` |
| 붙여 넣기 구획(머리글 바로 아래) | `static/style.css:338` | `.paste{padding:6px 0 16px}` |
| 붙여 넣기 칸 | `static/style.css:340` | `.paste textarea{display:block;width:100%;max-width:40em;min-height:118px;font:16px/1.55 var(--sans);color:var(--ink);background:#fbf9f3;border:1.5px solid var(--ink);border-radius:0;padding:9px 12px;resize:vertical}` |
| 근거의 큰 숫자 | `static/style.css:356` | `.facts dt{font:700 1.55rem/1.2 var(--serif);letter-spacing:-.03em;font-variant-numeric:tabular-nums;white-space:nowrap}` |
| 접어 둔 구획의 제목 줄 | `static/style.css:366` | `details.fold>summary{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:0 12px;padding:16px 0;cursor:pointer;list-style:none}` |
| 펼치기 표시 | `static/style.css:370` | `details.fold>summary::after{content:"펼치기";font-size:.86rem;font-weight:600;color:var(--ink);border:1px solid var(--ink);padding:7px 10px;white-space:nowrap}` |

첫 화면의 구획 순서는 `scripts/build.py`의 `index_page()`가 정합니다: 하는 일 한 줄(`section.lead`의 h1) → AI 답 붙여 넣기(`section.paste`) → 근거(`section.evid`: 큰 숫자와 10년 기록표) → 접어 둔 구획(`details.fold`: 지난 판과 달라진 것, 이번 주 제철 소식, 2027년 연휴와 연차, 열두 달 여행 달력, 질문별로 보기). `scripts/check_site.py`는 이 순서가 바뀌거나 접어 둘 구획이 펼쳐진 채 나가면 배포를 멈춥니다.
