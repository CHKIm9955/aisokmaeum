// 휴대폰(390, 360)과 PC에서 핵심 흐름을 실제로 눌러 보고, 쪽마다 가로 넘침·누르는 곳 크기를 잰다.
// 사용: node demo/flow_check.js <사이트 주소> <결과 폴더>
const { chromium } = require('playwright'); const fs = require('fs');
const base = (process.argv[2] || 'http://localhost:8000/').replace(/\/?$/, '/'), out = process.argv[3] || 'site/screens';
(async () => {
  const b = await chromium.launch(), steps = [], errors = [];
  const ok = (name, v, got) => { steps.push({ step: name, ok: !!v, got }); console.log(v ? '✓' : '✗', name, got ?? ''); };
  const phone = w => ({ viewport: { width: w, height: 844 }, isMobile: true, hasTouch: true });
  const ctx = await b.newContext({ ...phone(390), acceptDownloads: true }); await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await ctx.addInitScript(() => { delete Navigator.prototype.share; });
  const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message));
  const num = s => p.$eval(s, x => +x.textContent), open = u => p.goto(base + u, { waitUntil: 'domcontentloaded' });
  await open(''); await p.waitForTimeout(3200); ok('처음 열면 저절로 한 번 지워진다', await p.inputValue('#ynum') === '1965' && await num('[data-c=full]') === 0);
  await open(''); await p.waitForTimeout(500);
  const full = await num('[data-c=full]');
  ok('처음에는 답이 온전하다', (await p.$$('a.pl.gone')).length === 0, `${full}곳`);
  await p.click('#jump'); await p.waitForTimeout(2200);
  ok('1965년으로: 남은 곳이 줄어든다', await num('[data-c=full]') < full, `${await num('[data-c=full]')}/${full}, 첫 문장 ${await num('[data-c=first]')}`);
  ok('수가 첫 화면 안에 보인다', await p.$eval('#cnt', x => x.getBoundingClientRect().bottom < document.querySelector('#ruler').getBoundingClientRect().top));
  await p.click('.say a.pl.gone'); await p.waitForSelector('.card');
  ok('빈자리를 누르면 해와 나이', /\d{4}년.*살 되던 해/.test(await p.textContent('.card p')), await p.textContent('.card p'));
  await p.keyboard.press('Escape'); ok('Esc로 닫힌다', !(await p.$('.card')));
  await p.click('[data-step="1"]'); ok('+ 단추로 한 해', await p.inputValue('#ynum') === '1966');
  await p.fill('#ynum', '1800'); await p.keyboard.press('Enter'); await p.waitForTimeout(100);
  ok('범위 밖 해는 까닭을 말하고 되돌린다', await p.inputValue('#ynum') === '1966' && /사이의/.test(await p.textContent('#cm')), await p.textContent('#cm'));
  await p.fill('#ynum', '1962'); await p.keyboard.press('Enter'); await p.waitForTimeout(100);
  await p.selectOption('#who', '아빠'); ok('누구를 바꾸면 글도 바뀐다', /아빠/.test(await p.textContent('#ask')));
  await p.click('.pic .tojump'); await p.waitForTimeout(2300);
  ok('1999년생 단추: 나로 바뀌고 그래도 0곳', await p.inputValue('#who') === '나' && await num('[data-c=full]') === 0 && !(await p.isVisible('#ask')), `${await p.inputValue('#ynum')}년 ${await num('[data-c=full]')}곳`);
  const [pic] = await Promise.all([p.waitForEvent('download'), p.click('#pic')]); ok('그림으로 보내기', fs.statSync(await pic.path()).size > 20000, pic.suggestedFilename());
  await p.fill('#ynum', '1962'); await p.keyboard.press('Enter'); await p.selectOption('#who', '아빠'); await p.waitForTimeout(100);
  const li = '#golist li:not([hidden])';
  await p.click(`${li} [data-v="0"]`); ok('아직을 누르면 길찾기·일정', await p.isVisible(`${li} .next`), await p.textContent('#left'));
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click(`${li} .ics`)]);
  ok('일정 파일이 받아진다', /VEVENT/.test(fs.readFileSync(await dl.path(), 'utf8')), dl.suggestedFilename());
  await p.selectOption('#region', { index: 2 }); await p.waitForTimeout(500);
  ok('지역을 바꾸면 그 지역만', (await p.$$(li)).length > 0, `${(await p.$$(li)).length}곳`);
  await p.selectOption('#region', ''); await p.waitForTimeout(200);
  await p.click('#ask'); await p.waitForTimeout(300); const link = (await p.evaluate(() => navigator.clipboard.readText())).split('\n')[1];
  ok('물어보기 링크: 자료는 # 뒤에만', /ask\.html#a=1962~/.test(link), link);
  // 부모님 쪽
  const mctx = await b.newContext(phone(390)); await mctx.grantPermissions(['clipboard-read', 'clipboard-write']); await mctx.addInitScript(() => { delete Navigator.prototype.share; });
  const m = await mctx.newPage(); m.on('pageerror', e => errors.push(e.message)); await m.goto(link); await m.waitForSelector('.asks li');
  ok('부모님 쪽: 장소가 큰 단추로', (await m.$eval('.asks button', x => x.offsetHeight)) >= 60, `${(await m.$$('.asks li')).length}곳`);
  await m.click('#reply'); ok('하나도 안 누르면 알려 준다', /한 곳/.test(await m.textContent('#askn')));
  await m.click('.asks li:nth-child(1) [data-v="1"]'); await m.click('.asks li:nth-child(2) [data-v="0"]'); await m.click('#reply'); await m.waitForTimeout(300);
  const rep = (await m.evaluate(() => navigator.clipboard.readText())).split('\n')[1];
  await p.goto('about:blank'); await p.goto(rep); await p.waitForTimeout(600);
  ok('답장을 열면 결과가 반영된다', /답장이 왔습니다/.test(await p.textContent('#back')), await p.textContent('#back'));
  await open(''); await p.waitForTimeout(500); ok('다시 오면 고른 해와 남은 곳이 그대로', await p.inputValue('#ynum') === '1962' && /남긴 곳/.test(await p.textContent('#back')), await p.textContent('#back'));
  await p.evaluate(() => { const s = JSON.parse(localStorage.born24); s.n = 'old'; s.k = s.k.slice(3); localStorage.born24 = JSON.stringify(s); });
  await open(''); await p.waitForTimeout(500); ok('새 주에는 새로 나온 이름', /새로 나온 곳 3/.test(await p.textContent('#back')), await p.textContent('#back'));
  await ctx.route('**/places.json', r => r.abort()); await open(''); await p.selectOption('#region', { index: 1 }); await p.waitForTimeout(300);
  ok('자료를 못 받으면 까닭과 할 일', /인터넷 연결/.test(await p.textContent('#goempty')), await p.textContent('#goempty')); await ctx.unroute('**/places.json');
  await open('ask.html'); ok('빈 링크로 연 부모님 쪽', /들어 있지 않습니다/.test(await p.textContent('#askempty')));
  await open('all.html'); await p.fill('#find', '없는곳'); ok('없는 이름', /없습니다/.test(await p.textContent('#noname')));
  const q = await (async () => { await open(''); return p.$eval('.qt a', a => a.getAttribute('href')); })();
  // 쪽마다 휴대폰에서 재기
  const size = {};
  for (const w of [390, 360]) { const c = await b.newContext(phone(w)), g = await c.newPage();
    for (const u of ['', q, 'y/1965.html', 'p/1.html', 'all.html', 'about.html', 'ask.html']) {
      await g.goto(base + u, { waitUntil: 'domcontentloaded' }); await g.waitForTimeout(250);
      const r = await g.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, height: document.documentElement.scrollHeight,
        small: [...document.querySelectorAll('button,select,input,summary,a')].filter(x => x.offsetParent && !x.closest('p,li p,.ans,td,th,.say,.names')).map(x => [x.getBoundingClientRect(), x]).filter(([r]) => r.width && r.height < 24).map(([, x]) => x.textContent.slice(0, 12)),
        tiny: [...document.querySelectorAll('body *')].filter(x => x.offsetParent && x.childNodes.length && [...x.childNodes].some(n => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(x).fontSize) < 12).length }));
      size[`${w} ${u || 'index'}`] = r; ok(`휴대폰 ${w}px ${u || '첫 화면'}: 넘침 없음, 누르는 곳 24px, 글자 12px`, r.over <= 0 && !r.small.length && !r.tiny, JSON.stringify(r)); } await c.close(); }
  const nojs = await (await b.newContext({ javaScriptEnabled: false })).newPage(); await nojs.goto(base); ok('스크립트가 꺼져도 답과 장소 쪽 링크', (await nojs.$$('.say a[href^="p/"]')).length > 0);
  ok('스크립트 오류 없음', !errors.length, errors.join(' | '));
  fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(`${out}/flow-check.json`, JSON.stringify({ site: base, at: new Date().toISOString(), all_ok: steps.every(s => s.ok), steps }, null, 1)); await b.close();
  console.log(`${steps.filter(s => s.ok).length}/${steps.length}`); if (!steps.every(s => s.ok)) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });
