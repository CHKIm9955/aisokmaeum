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

async function smoothTo(page, selector, offset = 24) {
  // 붙어 있는 조건 막대(sticky) 높이만큼 더 내려서 제목이 가리지 않게
  await page.evaluate(([sel, off]) => {
    const cap = document.getElementById('__cap');
    if (cap) cap.style.opacity = '0';  // 움직이는 동안엔 이전 자막을 숨긴다
    const el = document.querySelector(sel);
    const bar = document.querySelector('.jump');
    const stick = bar && getComputedStyle(bar).position === 'sticky' && sel !== '#controls' ? bar.offsetHeight + 24 : 0;
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - off - stick, behavior: 'smooth' });
  }, [selector, offset]);
  await sleep(1300);
}

// 제목 카드가 덮고 있을 때 쓰는 조작 (마우스 대신 DOM 이벤트)
const setQuiet = (page, origin, day) => page.evaluate(([o, d]) => {
  const sel = document.querySelector('#origin');
  sel.value = o; sel.dispatchEvent(new Event('change'));
  document.querySelector(`.seg button[data-day="${d}"]`).click();
}, [origin, day]);

const has = (page, sel) => page.$$eval(sel, (els) => els.length).catch(() => 0);

// 피할 곳이 가장 많이 나오는 출발지·날을 고른다 (그 주 날씨에 따라 다름)
async function bestSetup(page) {
  let best = { origin: '서울', day: 'sat', n: -1 };
  const origins = await page.$$eval('#origin option', (os) => os.map((o) => o.value).filter((v) => v !== '내 위치'));
  for (const origin of origins) {
    for (const day of ['sat', 'sun']) {
      await setQuiet(page, origin, day);
      // 피할 곳이 많고, 그중 다른 날은 괜찮은 곳(날 바꾸기 제안)이 있으면 더 좋다
      const n = (await has(page, '#avoid li.row')) * 10 + (await has(page, '#avoid .swap')) * 6;
      const g = await has(page, '#good li.row');
      if (g >= 3 && n > best.n) best = { origin, day, n };
    }
  }
  return best;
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
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(BASE).origin }).catch(() => {});
  const page = await ctx.newPage();
  await page.goto(BASE + '?fresh=' + Date.now(), { waitUntil: 'networkidle' });  // CDN에 남은 옛 HTML을 피한다

  // 1. 문제
  await card(page, 'AI에게 "주말에 갈 만한 산"을 물으면\n날씨는 빼고 답합니다', 'AI 추천 여행지, 이번 주말엔 가지 마세요 · GenRank.com 데이터로 만든 주말 나들이 판');
  // 제목 카드가 덮고 있는 동안 이번 주에 보여 주기 좋은 조합을 찾고 처음 상태로 돌린다
  const t0 = Date.now();
  const best = await bestSetup(page);
  await setQuiet(page, '서울', 'sat');
  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(Math.max(0, 4000 - (Date.now() - t0)));
  await uncard(page);

  // 2. 첫 화면과 이번 주 발견
  await caption(page, 'AI 6곳이 추천한 장소에 이번 주말 예보를 붙였습니다', 'GenRank.com 주간 측정 + Open-Meteo 예보 + Wikidata 좌표');
  await sleep(3500);
  if (await page.$('.fact')) {
    await smoothTo(page, '.fact', 260);
    await caption(page, '이번 주 발견: AI 여러 곳이 추천했지만 주말엔 피해야 할 곳의 수', '매일 새 예보로 다시 계산합니다');
    await sleep(4000);
  }

  // 3. 조건 바꾸기
  await smoothTo(page, '#controls', 10);
  await caption(page, '출발지와 날만 고르면 목록이 바로 바뀝니다');
  await sleep(1200);
  await page.click('.chip[data-theme="mountain"]');
  await sleep(1800);
  await page.click('.chip[data-theme="all"]');
  await sleep(600);
  await page.selectOption('#origin', best.origin);
  await sleep(1500);
  await page.click(`.seg button[data-day="${best.day}"]`);
  await sleep(1800);

  // 4. 가기 좋은 곳
  await smoothTo(page, '#h-good', 60);
  await caption(page, '가기 좋은 곳: AI 여러 곳이 추천했고 예보도 괜찮은 순서', '장소마다 길찾기 · 일정 넣기 · 보내기');
  await sleep(4500);

  // 5. 피할 곳
  if (await has(page, '#avoid li.row')) {
    await smoothTo(page, '#avoid', 60);
    await caption(page, 'AI는 추천했지만 이번엔 피하세요', '이유(강수확률·바람·기온)와 AI 답 원문을 함께 보여 줍니다');
    await sleep(5500);
    const swap = await page.$('#avoid .swap');
    if (swap) {
      await smoothTo(page, '#avoid .alt', 260);
      await caption(page, '다른 날은 괜찮으면 그날 날씨를 보여 주고', '버튼 하나로 그날 판으로 바꿉니다');
      await sleep(3000);
      await swap.click();
      await sleep(1600);
      await caption(page, '날이 바뀌자 목록이 그날 예보로 다시 정렬됩니다', '피할 곳이었던 곳이 가기 좋은 곳으로');
      await sleep(4000);
      await page.click(`.seg button[data-day="${best.day}"]`);
      await sleep(500);
    }
  }

  // 6. 눈꽃 (눈 소식이 있는 주에만)
  if (await has(page, '#snow li.row')) {
    await smoothTo(page, '#snow', 60);
    await caption(page, '최근 눈이 왔고 주말에도 영하권인 곳', '"겨울 눈꽃 산행" 질문에 나온 곳은 눈 예보를 좋은 소식으로 봅니다');
    await sleep(4000);
  }

  // 7. 실내 대안
  if (await has(page, '#indoor li.row')) {
    await smoothTo(page, '#indoor', 60);
    await caption(page, '비·눈 오면 대신 갈 곳', 'AI가 추천한 박물관·미술관 중 가까운 곳');
    await sleep(3500);
  }

  // 7-1. 지도
  await smoothTo(page, '#controls', 10);
  await page.click('.viewbar button[data-view="map"]');
  await caption(page, '지도로 보기: 예보 색으로 칠한 AI 추천 장소', '원 크기는 추천한 AI 수 · 누르면 사진과 주말 날씨');
  await sleep(2500);
  const dot = await page.$$('.leaflet-interactive');
  if (dot.length > 3) { await dot[dot.length - 2].click({ force: true }); }
  await sleep(3500);
  await page.click('.viewbar button[data-view="list"]');
  await sleep(600);

  // 8. 장소 페이지 (피할 곳이 있으면 그 첫 장소: 왜 피해야 하는지 보여 주기 좋다)
  const link = await page.$('#avoid .pname') || await page.$('#good .pname');
  if (link) {
    const name = (await link.textContent()).trim();
    await Promise.all([page.waitForLoadState('networkidle'), link.click()]);
    await caption(page, name + ': 사진, 토·일 판정과 이유', '카카오맵 길찾기 · 캘린더에 넣기 · 친구에게 보내기');
    await sleep(4000);
    const shareBtn = await page.$('.acts [data-act="share"]');
    if (shareBtn) {
      await shareBtn.click();
      await caption(page, '같이 갈 사람에게: 판정과 예보가 담긴 문구와 링크를 복사', '받은 사람은 같은 장소 페이지를 엽니다');
      await sleep(3500);
    }
    await smoothTo(page, '.strip', 70);
    await caption(page, '앞으로의 일별 예보', 'Open-Meteo · 장소 좌표 기준');
    await sleep(3000);
    await smoothTo(page, 'blockquote', 70);
    await caption(page, 'AI가 실제로 한 말과 질문, 측정 주간', '모든 인용은 GenRank.com 질문 페이지로 연결됩니다');
    await sleep(4500);
    await smoothTo(page, '.mt', 90);
    await caption(page, '어느 AI가 최근 4주 동안 몇 번 추천했나', 'GenRank.com /questions/results 의 모델별 언급 횟수');
    await sleep(4500);
  }

  // 9. 끝
  await page.goto(BASE + 'about.html', { waitUntil: 'networkidle' });
  await card(page, 'AI 추천 여행지, 이번 주말엔 가지 마세요', 'chkim9955.github.io/aisokmaeum\n출처: GenRank.com · 예보: Open-Meteo · 좌표: Wikidata\n코드·문구·디자인: Claude(Claude Code)로 작성');
  await sleep(4500);

  await ctx.close();
  await browser.close();
})();
