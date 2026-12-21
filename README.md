# 🔮 AI 속마음

**AI 6종은 정말 같은 브랜드를 추천할까?**

사람들이 검색창 대신 AI에게 "치킨 어디가 맛있어?", "노트북 뭐 사?"라고 묻는 시대입니다.
AI 속마음은 [GenRank.com](https://www.genrank.com) API 데이터로 **AI 서비스마다 추천이 얼마나 다른지** 보여 주는 웹 서비스입니다.

- **추천 맞히기 퀴즈**: "AI들이 가장 많이 추천한 곳은?", "ChatGPT만 유난히 미는 브랜드는?" 5문제
- **AI별 추천 비율 히트맵**: 분야마다 브랜드 × AI 서비스 표
- **AI마다 다른 1픽**, **한 AI만 미는 브랜드**, **AI들이 가장 엇갈린 분야 / 만장일치 분야**

## 구조

서버 없이 동작합니다. GenRank.com API는 브라우저에서 직접 부를 수 없고(CORS 없음) 키를 숨겨야 하므로,
GitHub Actions가 매일 데이터를 받아 정적 HTML로 구운 뒤 GitHub Pages에 배포합니다.

```
scripts/fetch.py   GenRank.com API → data/ (키는 GitHub Secret GENRANK_API_KEY)
scripts/build.py   data/ → site/ (분석, HTML, sitemap.xml, 구조화 데이터)
scripts/mock.py    키 없이 화면 개발용 가짜 데이터
static/            CSS, 퀴즈 JS, 아이콘
```

## 직접 실행

```bash
python scripts/mock.py && python scripts/build.py   # 가짜 데이터로 미리보기
GENRANK_API_KEY=grk_... python scripts/fetch.py && python scripts/build.py   # 실제 데이터
open site/index.html
```

외부 패키지가 필요 없습니다 (Python 표준 라이브러리만 사용).

## 계산 방법

- **AI별 추천 비율** = 해당 AI가 그 분야 질문에 브랜드를 언급한 횟수 ÷ 시도 횟수 (`/categories/{key}/matrix`, 최근 4주)
- **엇갈림 지수** = 상위 6개 브랜드에서 AI 간 추천 비율 표준편차의 평균
- **한 AI만 미는 브랜드** = 한 AI는 50% 이상, 나머지 AI 중앙값은 35%p 이상 낮음

## 데이터 출처

모든 순위·언급 데이터: [GenRank.com](https://www.genrank.com). 화면 하단과 각 페이지에 출처를 표시합니다.

## AI 사용 내역

코드, 문구 초안, 설계는 Anthropic **Claude**(AI 코딩 도구)로 작성했습니다. 기획 방향 결정, 검수, 배포는 제작자가 했습니다.
