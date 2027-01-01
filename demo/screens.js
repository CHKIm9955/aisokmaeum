// 사이트를 휴대폰(390×844)·PC(1280×900) 크기로 찍는다. README 가 이 그림을 보여 준다.
// 사용: node demo/screens.js <사이트 주소> <저장 폴더>
const { chromium } = require('playwright');
const base = process.argv[2] || 'http://localhost:8000/', out = process.argv[3] || 'site/screens';
(async () => {
  require('fs').mkdirSync(out, { recursive: true });
  const b = await chromium.launch(), phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, pc = { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 };
  const shot = async (name, opt, url, act, full) => { const p = await (await b.newContext(opt)).newPage(); await p.goto(base + url, { waitUntil: 'load' }); await p.waitForTimeout(700); if (act) await act(p); await p.screenshot({ path: `${out}/${name}.png`, fullPage: !!full }); await p.context().close(); };
  const go = async p => { await p.click('#jump'); await p.waitForTimeout(2300); };
  await shot('phone-now', phone, '');
  await shot('phone-1965', phone, '', go);
  await shot('phone-card', phone, '', async p => { await go(p); await p.click('.say a.pl.gone'); await p.waitForTimeout(300); });
  await shot('phone-table', phone, '?y=1965', p => p.locator('#qs').evaluate(x => x.scrollIntoView()));
  await shot('phone-ask', phone, 'ask.html#a=1965~%EC%97%84%EB%A7%88~1.3.6.8', async p => { await p.click('.asks li:nth-child(1) [data-v="1"]'); await p.click('.asks li:nth-child(2) [data-v="0"]'); });
  await shot('pc-1965', pc, '', go);
  await shot('pc-year', pc, 'y/1965.html');
  await shot('pc-question', pc, 'q/cultural-best-general-9.html?y=1965');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
