// 데모 영상 녹화: 배포된 사이트를 실제로 조작하며 자막을 얹어 녹화한다.
// 실행: node demo/record.js https://chkim9955.github.io/aisokmaeum/  → demo/out/*.webm
const { chromium } = require('playwright');

const BASE = (process.argv[2] || 'https://chkim9955.github.io/aisokmaeum/').replace(/\/?$/, '/');
const W = 1280, H = 720;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function caption(page, text, sub = '') {
  await page.evaluate(([t, s]) => {
    let el = document.getElementById('__cap');
    if (!el) {
      el = document.createElement('div');
      el.id = '__cap';
      el.style.cssText = 'position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:99999;' +
        'max-width:86%;background:#1c1b18;color:#f4f1e8;padding:14px 22px;font:600 21px/1.4 "Noto Sans CJK KR",sans-serif;' +
        'text-align:center;box-shadow:0 4px 18px #0004;transition:opacity .25s';
      document.body.appendChild(el);
    }
    el.innerHTML = '';
    const a = document.createElement('div'); a.textContent = t; el.appendChild(a);
    if (s) { const b = document.createElement('div'); b.textContent = s; b.style.cssText = 'font-weight:400;font-size:18px;opacity:.8;margin-top:4px'; el.appendChild(b); }
    el.style.opacity = t ? '1' : '0';
  }, [text, sub]);
}

async function card(page, title, sub) {
  await page.evaluate(([t, s]) => {
    const el = document.createElement('div');
    el.id = '__card';
    el.style.cssText = 'position:fixed;inset:0;z-index:99998;background:#f4f1e8;display:flex;flex-direction:column;' +
      'align-items:center;justify-content:center;text-align:center;color:#1c1b18;padding:40px';
    const h = document.createElement('div'); h.textContent = t;
    h.style.cssText = 'font:700 46px/1.35 "Noto Serif CJK KR","Noto Serif KR",serif;max-width:1000px;word-break:keep-all';
    const p = document.createElement('div'); p.textContent = s;
    p.style.cssText = 'font:400 24px/1.5 "Noto Sans CJK KR",sans-serif;margin-top:22px;color:#6a665c;white-space:pre-line';
    el.appendChild(h); el.appendChild(p); document.body.appendChild(el);
  }, [title, sub]);
}
const uncard = (page) => page.evaluate(() => { const c = document.getElementById('__card'); if (c) c.remove(); });

async function smoothTo(page, selector, offset = 90) {
  await page.evaluate(([sel, off]) => {
    const el = document.querySelector(sel);
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - off, behavior: 'smooth' });
  }, [selector, offset]);
  await sleep(1200);
}

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1,
    recordVideo: { dir: 'demo/out', size: { width: W, height: H } }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  // 영상에서 글자가 잘 보이도록 글자와 본문 폭을 키운다
  await ctx.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      st.textContent = 'html{font-size:20px}body{font-size:20px}main,.mast,footer,.mockbar{max-width:1120px}.wx{width:34px;height:34px}';
      document.head.appendChild(st);
    });
  });
  const page = await ctx.newPage();
  await page.goto(BASE, { waitUntil: 'networkidle' });

  // 1. 문제
  await card(page, 'AI에게 "주말에 갈 만한 산"을 물으면\n날씨는 빼고 답합니다', 'AI는 주말 날씨를 모른다 · GenRank.com 데이터로 만든 주말 나들이 판');
  await sleep(4000);
  await uncard(page);

  // 2. 첫 화면과 이번 주 발견
  await caption(page, 'AI 6곳이 추천한 장소에 이번 주말 예보를 붙였습니다', 'GenRank.com 주간 측정 + Open-Meteo 예보 + Wikidata 좌표');
  await sleep(3500);
  if (await page.$('.fact')) {
    await smoothTo(page, '.fact', 220);
    await caption(page, '이번 주 발견: AI 여러 곳이 추천했지만 주말엔 피해야 할 곳의 수', '매일 새 예보로 다시 계산합니다');
    await sleep(4000);
  }

  // 3. 조건 바꾸기
  await smoothTo(page, '#controls', 10);
  await caption(page, '출발지와 날만 고르면 목록이 바로 바뀝니다');
  await page.selectOption('#origin', '부산');
  await sleep(1500);
  await page.click('.seg button[data-day="sun"]');
  await sleep(1500);
  await page.click('.chip[data-theme="beach"]');
  await sleep(2200);
  await page.click('.chip[data-theme="all"]');
  await page.selectOption('#origin', '서울');
  await page.click('.seg button[data-day="sat"]');
  await sleep(1000);

  // 4. 가기 좋은 곳
  await smoothTo(page, '#h-good', 140);
  await caption(page, '가기 좋은 곳: AI 여러 곳이 추천했고 예보도 괜찮은 순서', '장소마다 길찾기 · 일정 넣기 · 보내기');
  await sleep(4500);

  // 5. 피할 곳
  await smoothTo(page, '#avoid', 170);
  await caption(page, 'AI는 추천했지만 이번엔 피하세요', '이유(강수확률·바람·기온)와 AI 답 원문을 함께 보여 줍니다');
  await sleep(5000);

  // 6. 눈꽃
  await smoothTo(page, '#snow', 170);
  await caption(page, '최근 눈이 왔고 주말에도 영하권인 곳', '"겨울 눈꽃 산행" 질문에 나온 곳은 눈 예보를 좋은 소식으로 봅니다');
  await sleep(4000);

  // 7. 장소 페이지
  const link = await page.$('#good .pname') || await page.$('.rows .pname');
  if (link) {
    const name = (await link.textContent()).trim();
    await Promise.all([page.waitForLoadState('networkidle'), link.click()]);
    await caption(page, name + ': 토·일 판정과 이유', '카카오맵 길찾기 · 캘린더에 넣기 · 친구에게 보내기');
    await sleep(4500);
    await smoothTo(page, '.strip', 160);
    await caption(page, '앞으로의 일별 예보', 'Open-Meteo · 장소 좌표 기준');
    await sleep(3000);
    await smoothTo(page, 'blockquote', 140);
    await caption(page, 'AI가 실제로 한 말과 질문, 측정 주간', '모든 인용은 GenRank.com 질문 페이지로 연결됩니다');
    await sleep(4500);
    await smoothTo(page, '.mt', 140);
    await caption(page, '어느 AI가 최근 4주 동안 몇 번 추천했나', 'GenRank.com /questions/results 의 모델별 언급 횟수');
    await sleep(4500);
  }

  // 9. 끝
  await page.goto(BASE + 'about.html', { waitUntil: 'networkidle' });
  await card(page, 'AI는 주말 날씨를 모른다', 'chkim9955.github.io/aisokmaeum\n출처: GenRank.com · 예보: Open-Meteo · 좌표: Wikidata\n코드·문구·디자인: Claude(Claude Code)로 작성');
  await sleep(4500);

  await ctx.close();
  await browser.close();
})();
