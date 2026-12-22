// 데모 영상 녹화: 휴대폰 크기 화면(390×680)에 배포된 사이트를 띄워 실제로 조작하고, 옆에 설명을 적는다.
// 실행: node demo/record.js https://chkim9955.github.io/aisokmaeum/  → demo/out/*.webm
// 화면 속 휴대폰은 같은 주소의 iframe이라 휴대폰용 배치(@media max-width:600px)가 그대로 나온다.
// 순서: 머리기사 → AI 답 붙여 넣기 → 1년 여행 달력(담기·다른 곳·캘린더·보내기) → 10년 기록에서 찾은 것 → 이번 주 제철 소식
//       → 달별 페이지 → 장소 페이지(제철 주말, 이번 주말 예보, AI 답 원문) → 이번 주말 판(피할 곳, 지도) → 끝
const { chromium } = require('playwright');

const BASE = (process.argv[2] || 'https://chkim9955.github.io/aisokmaeum/').replace(/\/?$/, '/');
const W = 1920, H = 1080, PW = 390, PH = 680, Z = 1.5;
const TITLE = 'AI 추천 여행지, 제철 주말은 따로 있습니다';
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
#p{position:absolute;left:-2000px;top:0;width:${PW}px;height:${PH}px;visibility:hidden}
</style><div id="ph"><iframe id="v" allow="clipboard-write"></iframe></div><iframe id="p"></iframe>
<div id="side"><div id="k"></div><div id="t"></div><div id="s"></div></div>
<div id="f">${TITLE} · 출처: GenRank.com · 날씨 기록: NOAA · 예보: Open-Meteo</div></html>`;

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

// 이번 주말 판에서 보여 줄 것이 가장 많은 출발지·날 (그 주 날씨에 따라 다르다): 피할 곳, 대신 갈 곳
async function bestSetup(f) {
  let best = { origin: '서울', day: 'sat', n: -1 };
  const origins = await f.$$eval('#origin option', (os) => os.map((o) => o.value).filter((v) => v !== '내 위치'));
  for (const origin of origins) for (const day of ['sat', 'sun']) {
    await setQuiet(f, origin, day);
    const n = (await has(f, '#avoid li.row')) * 4 + (await has(f, '#avoid .planb')) * 8 + (await has(f, '#avoid .when')) * 2;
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
  // 이번 주말 판에서 보여 줄 조건은 화면 밖 틀에서 미리 고른다 (저장된 조건은 지워 둔다)
  const probe = async () => {
    await page.evaluate((u) => new Promise((ok) => { const v = document.getElementById('p'); v.onload = ok; v.src = u; }), BASE + 'weekend.html?fresh=' + fresh);
    const pf = await (await page.$('#p')).contentFrame();
    const best = await bestSetup(pf);
    await pf.evaluate(() => localStorage.removeItem('weekend-prefs'));
    await page.evaluate(() => document.getElementById('p').remove());
    return best;
  };

  // 1. 문제
  await say(page, 'GenRank.com 개발 트랙 시연', 'AI는 여행지를 추천할 때 “어디”만 말하고 “언제”는 말하지 않습니다', TITLE);
  let f = await open('');
  const placeHref = await f.$eval('.swap3 .pname, #months .pname', (a) => a.getAttribute('href')).catch(() => null);
  const t0 = Date.now();
  const best = await probe().catch(() => ({ origin: '서울', day: 'sat' }));
  await sleep(Math.max(0, 3600 - (Date.now() - t0)));

  // 2. 머리기사
  await say(page, '첫 화면', '같은 곳도 이맘때와 제철 주말은 이렇게 다릅니다',
    '여행지마다 가까운 기상관측소의 지난 10년 기록에서 나들이하기 좋은 날이 가장 많았던 주말을 찾았습니다');
  await sleep(5200);

  // 3. AI 답 붙여 넣기
  await to(f, '#paste');
  await say(page, 'AI 답 붙여 넣기', 'AI에게 받은 추천을 그대로 붙여 넣습니다', 'ChatGPT, Claude, Gemini, 네이버 AI 무엇이든. 글은 이 화면 밖으로 나가지 않습니다');
  await sleep(1800);
  await tap(f, '#ans-ex');
  await sleep(900);
  await to(f, '#ans-msg', 70);
  await say(page, 'AI 답 붙여 넣기', '장소마다 제철 주말이 날짜로 붙습니다', '띠는 앞으로 1년, 진할수록 지난 10년에 좋은 날이 많았던 때입니다');
  await sleep(3800);
  if (await has(f, '#ans-list li') > 1) { await to(f, '#ans-list li:nth-child(2)', 150); await sleep(2200); await to(f, '#ans-msg', 70); }
  const pinned = (await tap(f, '#ans-msg button')) || (await tap(f, '#ans-list .cact button'));
  await sleep(1700);

  // 4. 1년 여행 달력
  await to(f, '#cal');
  await say(page, '1년 여행 달력', pinned ? '담은 곳이 달력에 들어갑니다' : '한 달에 한 곳, 그곳의 제철 주말',
    '나머지 달은 AI 2곳 이상이 추천한 곳 가운데 그 달이 제철인 곳으로 채웁니다');
  await sleep(3600);
  await to(f, '#months li.cm:nth-child(4)');
  await sleep(1600);
  await to(f, '#months li.cm:nth-child(8)');
  await sleep(1600);
  const other = await f.evaluate(() => {
    const b = [...document.querySelectorAll('#months .cact button')].find((x) => x.textContent === '다른 곳');
    if (!b) return false;
    b.id = '__other'; b.closest('li').id = '__om';
    return true;
  });
  if (other) {
    await to(f, '#__om');
    await say(page, '1년 여행 달력', '마음에 안 드는 달은 ‘다른 곳’', '그 달이 제철인 다음 후보로 바뀝니다. 출발지와 거리도 고를 수 있습니다');
    await sleep(1400);
    await tap(f, '#__other');
    await sleep(2600);
  }

  // 5. 캘린더에 넣기, 보내기
  await to(f, '.calacts', 260);
  await say(page, '내 캘린더로', '휴대폰 캘린더에 한 번에 넣습니다', '떠나기 전 금요일 저녁에 알림이 오고, 누르면 그 주말의 실제 예보가 열립니다');
  await sleep(1500);
  await tap(f, '#cal-ics');
  await sleep(2600);
  await page.focus('#v').catch(() => {});
  if (await tap(f, '#cal-share')) {
    await say(page, '같이 갈 사람에게', '달력을 링크 하나로 보냅니다', '받은 사람은 같은 달력을 보고, 자기 달력은 따로 만들 수 있습니다');
    await sleep(3200);
  }

  // 6. 10년 기록에서 찾은 것
  if (await has(f, '#cal .yfh')) {
    await to(f, '#cal .yfh');
    await say(page, '10년 기록에서 찾은 것', 'AI 답 문장에서 “언제”를 세어 봤습니다', '계절을 말한 문장, 몇 월인지 말한 문장 수와 제철 주말이 겹치는 주를 매주 다시 셉니다');
    await sleep(4800);
  }

  // 7. 이번 주 제철 소식
  await to(f, '#now');
  await say(page, '다시 올 이유', '이번 주 제철 소식', '이번 주말이 제철인 곳과 앞으로 4주 안에 제철을 맞는 곳. 매주 월요일 다음 주말판으로 바뀝니다');
  await sleep(5000);

  // 8. 달별 페이지
  f = await open('m/10.html');
  await say(page, '달별 페이지', '10월에 가기 좋은 AI 추천 여행지', '달마다, 장소마다, 질문마다 주소가 따로 있어 검색에서 바로 들어옵니다');
  await sleep(2800);
  if (await tap(f, 'button[data-act="pin"]')) await sleep(2200);

  // 9. 장소 페이지
  if (placeHref) {
    f = await open(placeHref);
    await say(page, '장소 페이지', '언제 가면 좋을까', '가까운 기상관측소의 2015~2024년 기록으로 주말마다 좋은 날을 셌습니다');
    await sleep(2200);
    await to(f, '#when');
    await sleep(3600);
    await to(f, '#thisweek');
    await say(page, '떠나기 전 확인', '이번 주말에 간다면: 실제 예보 판정', '예보가 나쁘면 이유와 가까운 대신 갈 곳을 함께 보여 줍니다');
    await sleep(4200);
    await f.evaluate(() => { const b = document.querySelector('blockquote'); if (b) b.closest('section').scrollIntoView({ behavior: 'smooth' }); });
    await say(page, '근거', 'AI가 실제로 한 말과 질문, 측정 주', '모든 인용은 GenRank.com의 원래 질문 페이지로 이어집니다');
    await sleep(4200);
  }

  // 10. 이번 주말 판: 제철이 아니어도 떠나야 한다면
  await say(page, '이번 주말 판', '제철이 아니어도 떠나야 한다면', 'AI 추천지를 이번 주말 예보로 다시 봅니다. 출발지, 날, 거리, 테마를 고릅니다');
  f = await open('weekend.html?from=' + encodeURIComponent(best.origin) + '&day=' + best.day);
  await sleep(3600);
  if (await has(f, '#avoid li.row')) {
    await to(f, '#s-avoid');
    await say(page, '피할 곳', 'AI는 추천했지만 이번엔 피하세요', '이유, 가까운 대신 갈 곳, 그리고 그곳의 제철 주말을 함께 보여 줍니다');
    await sleep(5200);
  } else {
    await to(f, '#s-good');
    await say(page, '가기 좋은 곳', 'AI 여러 곳이 추천했고 예보도 괜찮은 순서', '길찾기, 일정 넣기, 보내기, 지켜보기를 바로 누릅니다');
    await sleep(4200);
  }
  await f.evaluate(() => { const r = document.querySelector('#range'); r.value = 'any'; r.dispatchEvent(new Event('change')); document.querySelector('#controls').scrollIntoView(); });
  await tap(f, '.viewbar button[data-view="map"]');
  await sleep(300);
  await to(f, '#mapwrap', 8);
  await say(page, '지도', '전국의 AI 추천지를 판정 색으로', '원이 클수록 여러 AI가 추천한 곳, 파란 테두리는 눈꽃이 남은 곳');
  await sleep(4600);

  // 11. 끝
  f = await open('');
  await say(page, 'chkim9955.github.io/aisokmaeum', TITLE,
    'AI 추천: GenRank.com API v2\n날씨 기록: NOAA GSOD 2015~2024 · 예보: Open-Meteo\n좌표: Wikidata · 지도: OpenStreetMap\n코드·문구·디자인: Claude(Claude Code)로 작성');
  await sleep(4800);

  await ctx.close();
  await browser.close();
})();
