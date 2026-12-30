// 사이트를 휴대폰(390×844)·PC(1280×900) 크기로 찍는다. 배포 직전에는 site/screens/ 에 (배포된 사이트의 /screens/),
// 배포 뒤에는 실제 사이트를 찍어 저장소의 docs/screens/ 에 넣는다 (.github/workflows/demo.yml). README가 이 그림을 보여 준다.
// 사용: node demo/screens.js <사이트 주소> <저장 폴더>   (SHOT_SCALE=1 이면 화면 크기 그대로, 기본은 2배 선명도)
const { chromium } = require('playwright');
const base = process.argv[2] || 'http://localhost:8000/';
const out = process.argv[3] || 'site/screens';
const scale = +process.env.SHOT_SCALE || 2;

(async () => {
  const fs = require('fs');
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch();
  // 이번 주말 판(weekend.html)은 그날 데이터에서 '피할 곳'이 가장 많이 나오는 출발지·날을 골라 찍는다 (빈 칸만 찍히지 않도록)
  const probe = await (await b.newContext()).newPage();
  await probe.goto(base + 'weekend.html', { waitUntil: 'load' });
  const best = await probe.evaluate(() => {
    const D = JSON.parse(document.getElementById('data').textContent);
    let top = { q: '', n: -1 };
    for (const o of Object.keys(D.origins)) for (const d of ['sat', 'sun']) {
      document.getElementById('origin').value = o;
      document.getElementById('origin').dispatchEvent(new Event('change'));
      document.querySelector(`.seg button[data-day="${d}"]`).click();
      const n = document.querySelectorAll('#avoid li.row').length * 10 + document.querySelectorAll('#good li.row').length;
      if (n > top.n) top = { q: `?from=${encodeURIComponent(o)}&day=${d}`, n };
    }
    localStorage.clear();
    return top.q;
  });
  console.log('고른 조건:', decodeURIComponent(best));
  const shots = [
    { name: 'mobile-home', w: 390, h: 844, path: '' },
    { name: 'mobile-heard', w: 390, h: 844, path: '', heard: true, go: '.twpick' },  // 열 번의 겨울을 다 들은 뒤: 올해 예보(열한 번째), 보내기, 전날 저녁 알림
    { name: 'mobile-duet', w: 390, h: 844, path: '', duet: true, go: '.btally' },  // 다섯 짝을 다 고른 뒤: 점수판과 AI와 나의 이중주 (보기 전 1번, 본 뒤 4번)
    { name: 'mobile-home-whole', w: 390, h: 844, path: '', full: true },  // 처음 열었을 때의 쪽 전체 (구획을 접은 채)
    { name: 'mobile-paste', w: 390, h: 844, path: '', click: '#ans-ex', go: '#paste' },
    { name: 'mobile-sample', w: 390, h: 844, path: '', click: '#ans-ex', go: '#cap-out' },  // 견본 답을 캡처로 그려 빨간 펜으로 채점한 그림
    { name: 'mobile-calendar', w: 390, h: 844, path: '', go: '#cal' },
    { name: 'mobile-since', w: 390, h: 844, path: '?since=last', go: '#since' },
    { name: 'mobile-news', w: 390, h: 844, path: '', go: '#now' },
    { name: 'mobile-holidays', w: 390, h: 844, path: '', go: '#holidays' },
    { name: 'mobile-leave', w: 390, h: 844, path: '', go: '#leave' },
    { name: 'mobile-bridge', w: 390, h: 844, path: '', go: '#bridge' },
    { name: 'mobile-said', w: 390, h: 844, path: 'said.html' },
    { name: 'mobile-said-list', w: 390, h: 844, path: 'said.html', go: '#h-said' },
    { name: 'mobile-avoid', w: 390, h: 844, path: 'weekend.html' + best, go: '#s-avoid' },
    { name: 'mobile-map', w: 390, h: 844, path: 'weekend.html?view=map', go: '#mapwrap' },
    { name: 'desktop-home', w: 1280, h: 900, path: '' },
    { name: 'desktop-calendar', w: 1280, h: 900, path: '', go: '#cal' },
    { name: 'desktop-holidays', w: 1280, h: 900, path: '', go: '#holidays' },
    { name: 'desktop-leave', w: 1280, h: 900, path: '', go: '#leave' },
    { name: 'desktop-said', w: 1280, h: 900, path: 'said.html' },
  ];
  for (const s of shots) {
    const ctx = await b.newContext({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: scale, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    const pg = await ctx.newPage();
    await pg.goto(base + s.path, { waitUntil: 'networkidle' });
    if (s.click && await pg.$('#reply:not([open])')) await pg.click('#reply > summary');
    if (s.click && await pg.$(s.click + ':not([hidden])')) {
      await pg.click(s.click);
      await pg.waitForFunction(() => { const m = document.querySelector('#cap-msg'); return m && m.classList.contains('ok'); }, null, { timeout: 8000 }).catch(() => {});
    }
    if (s.duet) { // 실제로 다섯 짝을 고른다: 보기 전에는 1번, 본 뒤에는 4번 모두 권한 곳
      await pg.evaluate(() => { [[0, 1], [1, 1], [0, 1], [0, 0], [0, 1]].forEach((t, i) => { const p = Blind.pairs[i], top = p[0].a >= p[1].a ? 0 : 1, n = document.querySelector('.bopen .bnext'); if (n) n.click(); Blind.pick(t[0] ? top : 1 - top); Blind.pick(t[1] ? top : 1 - top); }); });
      await pg.waitForTimeout(4500);
    }
    if (s.heard && await pg.$('#hero .tplay')) {
      await pg.evaluate(() => { for (let d = document.querySelector('details#ten'); d; d = d.parentElement && d.parentElement.closest('details')) d.open = true; });
      await pg.click('#hero .tplay');
      await pg.waitForFunction(() => document.querySelector('#hero').getAttribute('data-state') === 'done', null, { timeout: 25000 }).catch(() => {});
    }
    // 접어 둔 구획(<details class="fold">) 안을 찍을 때는 그 구획을 펼친 다음 그 자리로 간다
    if (s.go) await pg.evaluate(sel => {
      const el = document.querySelector(sel);
      if (!el) return;
      for (let d = el.closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) d.open = true;
      window.scrollTo(0, el.getBoundingClientRect().top + scrollY - 12);
    }, s.go);
    // 첫 화면의 견본 답안지는 글꼴을 받은 뒤에 그려진다: 그려질 때까지 기다린다
    await pg.waitForFunction(() => { const f = document.querySelector('#sample'); return !f || f.hidden || f.getAttribute('data-ready'); }, null, { timeout: 10000 }).catch(() => {});
    await pg.waitForTimeout(1500);
    await pg.screenshot({ path: `${out}/${s.name}.png`, fullPage: !!s.full });
    await ctx.close();
  }
  // 장소 페이지: 이번 주말 판의 '피하세요' 첫 곳, 없으면 '가기 좋은 곳' 첫 곳
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: scale, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  const pg = await ctx.newPage();
  await pg.goto(base + 'weekend.html' + best, { waitUntil: 'networkidle' });
  const href = await pg.evaluate(() => (document.querySelector('#avoid .pname') || document.querySelector('#good .pname') || {}).href);
  if (href) {
    await pg.goto(href, { waitUntil: 'networkidle' });
    await pg.evaluate(() => { const el = document.querySelector('#when'); if (el) window.scrollTo(0, el.getBoundingClientRect().top + scrollY - 12); });
    await pg.waitForTimeout(800);
    await pg.screenshot({ path: `${out}/mobile-place.png` });
  }
  await b.close();
  console.log('찍은 화면:', fs.readdirSync(out).join(', '));
})().catch(e => { console.error(e); process.exit(1); });
