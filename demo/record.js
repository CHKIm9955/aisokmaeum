// 데모 영상 녹화: 휴대폰 크기 화면(390×680)에 배포된 사이트를 띄워 실제로 조작하고, 옆에 설명을 적는다.
// 실행: node demo/record.js https://chkim9955.github.io/aisokmaeum/  → demo/out/*.webm
// 화면 속 휴대폰은 같은 주소의 iframe이라 휴대폰용 배치(@media max-width:600px)가 그대로 나온다.
const { chromium } = require('playwright');

const BASE = (process.argv[2] || 'https://chkim9955.github.io/aisokmaeum/').replace(/\/?$/, '/');
const W = 1920, H = 1080, PW = 390, PH = 680, Z = 1.5;
const TITLE = 'AI 추천 여행지, 이번 주말엔 가지 마세요';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const STAGE = `<!doctype html><html lang="ko"><meta charset="utf-8"><title>시연</title><style>
*{box-sizing:border-box}body{margin:0;width:${W}px;height:${H}px;overflow:hidden;background:#e3ddcb;color:#1c1b18;font-family:"Noto Sans CJK KR",sans-serif}
#ph{position:absolute;left:150px;top:${(H - PH * Z) / 2}px;width:${PW * Z}px;height:${PH * Z}px;border:3px solid #1c1b18;overflow:hidden;background:#f4f1e8}
iframe{border:0;width:${PW}px;height:${PH}px;transform:scale(${Z});transform-origin:0 0}
#side{position:absolute;left:860px;right:110px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center}
#k{font-size:26px;color:#6a665c;margin-bottom:20px}
#t{font:700 58px/1.35 "Noto Serif CJK KR","Noto Serif KR",serif;word-break:keep-all;letter-spacing:-.03em}
#s{font-size:32px;line-height:1.55;margin-top:26px;color:#3b3a35;word-break:keep-all;white-space:pre-line}
#f{position:absolute;left:860px;right:110px;bottom:46px;font-size:22px;color:#6a665c;border-top:1px solid #1c1b18;padding-top:14px}
</style><div id="ph"><iframe id="v" allow="clipboard-write"></iframe></div>
<div id="side"><div id="k"></div><div id="t"></div><div id="s"></div></div>
<div id="f">${TITLE} · 출처: GenRank.com · 예보: Open-Meteo</div></html>`;

const say = (page, k, t, s = '') => page.evaluate(([a, b, c]) => {
  document.getElementById('k').textContent = a;
  document.getElementById('t').textContent = b;
  document.getElementById('s').textContent = c;
}, [k, t, s]);

// 제목이 붙어 있는 요약 줄에 가리지 않게 내려간다
async function to(f, sel, off = 16) {
  await f.evaluate(([q, o]) => {
    const el = document.querySelector(q), bar = document.querySelector('.jump');
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - (bar ? bar.offsetHeight : 0) - o, behavior: 'smooth' });
  }, [sel, off]);
  await sleep(1100);
}

// 누른 자리에 원을 보여 주고 누른다
async function tap(f, sel) {
  const ok = await f.evaluate((q) => {
    const el = document.querySelector(q);
    if (!el) return false;
    const r = el.getBoundingClientRect(), d = document.createElement('div');
    d.style.cssText = `position:fixed;left:${r.left + r.width / 2 - 24}px;top:${r.top + r.height / 2 - 24}px;width:48px;height:48px;` +
      'border-radius:50%;border:3px solid #b4432d;background:#b4432d33;z-index:99999;pointer-events:none';
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 700);
    return true;
  }, sel);
  if (!ok) return false;
  await sleep(500);
  await f.evaluate((q) => { const el = document.querySelector(q); if (el) el.click(); }, sel);
  return true;
}
const has = (f, sel) => f.$$eval(sel, (x) => x.length).catch(() => 0);
const setQuiet = (f, o, d) => f.evaluate(([a, b]) => {
  const s = document.querySelector('#origin');
  s.value = a; s.dispatchEvent(new Event('change'));
  document.querySelector(`.seg button[data-day="${b}"]`).click();
}, [o, d]);

// 보여 줄 것이 가장 많은 출발지·날 (그 주 날씨에 따라 다르다): 피할 곳, 대신 갈 곳, 날 바꾸기
async function bestSetup(f) {
  let best = { origin: '서울', day: 'sat', n: -1 };
  const origins = await f.$$eval('#origin option', (os) => os.map((o) => o.value).filter((v) => v !== '내 위치'));
  for (const origin of origins) for (const day of ['sat', 'sun']) {
    await setQuiet(f, origin, day);
    const n = (await has(f, '#avoid li.row')) * 4 + (await has(f, '#avoid .planb')) * 8 + (await has(f, '#avoid .swap') ? 14 : 0);
    if (await has(f, '#good li.row') >= 3 && n > best.n) best = { origin, day, n };
  }
  return best;
}

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1,
    recordVideo: { dir: 'demo/out', size: { width: W, height: H } }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(BASE).origin }).catch(() => {});
  const page = await ctx.newPage();
  await page.route(BASE + '__stage', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: STAGE }));
  await page.goto(BASE + '__stage');
  const fresh = Date.now();  // CDN에 남은 옛 HTML을 피한다
  const open = async (path) => {
    await page.evaluate((u) => new Promise((ok) => { const v = document.getElementById('v'); v.onload = ok; v.src = u; }), BASE + path + (path.includes('?') ? '&' : '?') + 'fresh=' + fresh);
    await sleep(400);
    return (await (await page.$('#v')).contentFrame());
  };

  // 1. 문제
  await say(page, 'GenRank.com 개발 트랙 시연', 'AI에게 “주말에 갈 만한 산”을 물으면, 날씨는 빼고 답합니다', TITLE);
  let f = await open('');
  const t0 = Date.now();
  await page.evaluate(() => { document.getElementById('v').style.visibility = 'hidden'; });
  const best = await bestSetup(f);
  await setQuiet(f, '서울', 'sat');
  await f.evaluate(() => window.scrollTo(0, 0));
  await sleep(Math.max(0, 3500 - (Date.now() - t0)));
  await page.evaluate(() => { document.getElementById('v').style.visibility = ''; });

  // 2. 머리기사와 발견
  await say(page, '첫 화면', '이번 주 머리기사: AI가 다 추천했는데 가면 안 되는 곳', 'AI 답(GenRank.com)과 그 장소의 예보를 맞대어 매일 다시 셉니다');
  await sleep(4500);
  if (await has(f, '.fact summary')) {
    await to(f, '#fact', -40);
    await tap(f, '.fact summary');
    await say(page, '이번 주 발견', '눈꽃 명소에 정말 눈이 있나?\nAI를 바꾸면 나아지나?', '질문의 답과 실제 적설, AI별 비율까지 숫자로 보여 줍니다');
    await sleep(5500);
    await tap(f, '.fact summary');
  }

  // 3. 조건
  await f.evaluate(() => document.querySelector('#controls').scrollIntoView({ behavior: 'smooth' }));
  await sleep(900);
  await say(page, '고르기', '출발지와 날만 고르면 바로 바뀝니다', '거리와 테마도 고를 수 있고, 조건은 주소에 남아 그대로 보낼 수 있습니다');
  await sleep(1500);
  await f.selectOption('#origin', best.origin);
  await sleep(1300);
  await tap(f, `.seg button[data-day="${best.day}"]`);
  await sleep(1800);

  // 4. 가기 좋은 곳
  await to(f, '#s-good');
  await say(page, '가기 좋은 곳', 'AI 여러 곳이 추천했고, 예보도 괜찮은 순서', '길찾기, 일정 넣기, 보내기, 지켜보기를 바로 누릅니다');
  await sleep(4200);

  // 5. 피할 곳 → 대신 갈 곳 → 날 바꾸기
  if (await has(f, '#avoid li.row')) {
    await to(f, '#s-avoid');
    await say(page, '피할 곳', 'AI는 추천했지만, 이번엔 피하세요', '이유(기온·강수확률·바람)와 AI가 한 말을 나란히 보여 줍니다');
    await sleep(4800);
    if (await has(f, '#avoid .planb')) {
      await f.evaluate(() => { document.querySelector('#avoid .planb').closest('li').id = '__pb'; });
      await to(f, '#__pb');
      await say(page, '대신 갈 곳', '그날 거기 말고 여기', '80km 안, 같은 테마, 그날 날씨가 확실히 나은 AI 추천지를 붙여 줍니다');
      await sleep(4800);
    }
    if (await has(f, '#avoid .swap')) {
      await f.evaluate(() => { document.querySelector('#avoid .swap').closest('li').id = '__sw'; });
      await to(f, '#__sw');
      await say(page, '날 바꾸기', '다른 날이 괜찮으면 날을 바꿉니다', '버튼 하나로 목록이 그날 예보로 다시 정렬됩니다');
      await sleep(2600);
      await tap(f, '#avoid .swap');
      await sleep(3600);
      await f.evaluate((d) => document.querySelector(`.seg button[data-day="${d}"]`).click(), best.day);
      await sleep(400);
    }
  }

  // 6. 지켜보기
  await to(f, '#s-good');
  await say(page, '지켜보기', '가고 싶은 곳은 지켜보기', '');
  await tap(f, '#good li:nth-child(1) .watchb');
  await sleep(700);
  if (await has(f, '#avoid .watchb')) { await to(f, '#s-avoid'); await tap(f, '#avoid .watchb'); await sleep(700); }
  await to(f, '#s-watch');
  await say(page, '다시 올 이유', '다음 주에 오면 그곳의 토·일 판정이 맨 위에', '금요일 저녁 캘린더 알림에 이 목록이 담깁니다');
  await sleep(4800);

  // 7. 지도
  await f.evaluate(() => { const r = document.querySelector('#range'); r.value = 'any'; r.dispatchEvent(new Event('change')); document.querySelector('#controls').scrollIntoView(); });
  await tap(f, '.viewbar button[data-view="map"]');
  await sleep(300);
  await to(f, '#mapwrap', 8);
  await say(page, '지도', '전국의 AI 추천지를 판정 색으로', '원이 클수록 여러 AI가 추천한 곳, 파란 테두리는 눈꽃이 남은 곳');
  await sleep(5200);

  // 8. 장소 페이지 (피할 곳 중 하나)
  const href = await f.evaluate(() => { document.querySelector('.viewbar button[data-view="list"]').click(); const a = document.querySelector('#avoid .pname') || document.querySelector('#good .pname'); return a.getAttribute('href'); });
  f = await open(href);
  await say(page, '장소 페이지', '토·일 판정과 이유', '사진, 길찾기, 일정, 대신 갈 곳, 8일 예보');
  await sleep(3800);
  await f.evaluate(() => { const a = document.querySelector('.acts'); a.scrollIntoView({ block: 'center', behavior: 'smooth' }); });
  await sleep(900);
  await page.focus('#v').catch(() => {});
  if (await tap(f, '.acts [data-act="share"]')) {
    await say(page, '보내기', '같이 갈 사람에게 판정이 담긴 링크를', '');
    await sleep(3000);
  }
  await f.evaluate(() => { const b = document.querySelector('blockquote'); if (b) b.closest('section').scrollIntoView({ behavior: 'smooth' }); });
  await sleep(900);
  await say(page, '근거', 'AI가 실제로 한 말과 질문, 측정 주', '모든 인용은 GenRank.com 원래 질문 페이지로 이어집니다');
  await sleep(4500);
  await f.evaluate(() => { const b = document.querySelector('.mt'); if (b) b.closest('section').scrollIntoView({ behavior: 'smooth' }); });
  await say(page, '근거', '어느 AI가 최근 4주 동안 몇 번 추천했나', 'GenRank.com /questions/results');
  await sleep(4000);

  // 9. 끝
  f = await open('');
  await say(page, 'chkim9955.github.io/aisokmaeum', TITLE, '출처: GenRank.com API v2\n예보: Open-Meteo · 좌표: Wikidata · 지도: OpenStreetMap\n코드·문구·디자인: Claude(Claude Code)로 작성');
  await sleep(4500);

  await ctx.close();
  await browser.close();
})();
