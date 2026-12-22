// 휴대폰 화면 검사: 배포마다 360px(작은 안드로이드) 폭으로 10쪽(첫 화면 셋, 이번 주말 판 둘, 장소·질문·달·테마·방법)을 열어 재고,
// 결과를 site/screens/mobile-check.json 에 남긴다.
// 사용: node demo/mobile_check.js <로컬 주소> <저장 폴더>
// 재는 것
//  - 가로 넘침: 페이지가 화면 폭보다 넓어 옆으로 밀리지 않는가
//  - 누르는 곳 크기: 버튼·선택 상자·할 일 링크가 24×24px 이상인가 (WCAG 2.2, 2.5.8). 문장 속 링크는 제외
//  - 글자 크기: 보이는 글자가 12px 이상인가
//  - 명암비: 보이는 글자와 그 바탕의 명암비가 4.5:1 이상인가 (24px 이상이거나 굵은 18.66px 이상은 3:1, WCAG 2.2 1.4.3). 꾸밈 글자(aria-hidden)는 제외
//  - 겹침: 위에 붙는 요약 줄이 제목을 가리지 않도록 scroll-padding 이 있는가
//  - 실제 값(measured): 본문·제목 글꼴과 크기, 줄 높이, 좌우 여백, 가장 작은 글자와 누르는 곳, 글자와 바탕의 명암비(가장 옅은 글자 포함), 첫 화면의 구획 순서
//  - 달력: 스크립트 없이 온 첫 HTML의 열두 달과, 스크립트가 다시 그린 열두 달이 같은 곳·같은 주말인가
//  - 붙여 넣기: '실제 AI 답으로 해 보기'를 누르면 여행지를 찾아 날짜를 붙이는가
const { chromium } = require('playwright');
const fs = require('fs');
const base = process.argv[2] || 'http://localhost:8000/';
const out = process.argv[3] || 'site/screens';

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await pg.route(/tile\.openstreetmap\.org/, r => r.abort());
  await pg.goto(base, { waitUntil: 'domcontentloaded' });
  const place = await pg.$eval('.swap3 .pname, #months .pname', a => a.getAttribute('href')).catch(() => null);
  const q = await pg.$eval('.qlist a', a => a.getAttribute('href')).catch(() => null);
  const month = await pg.$eval('#months .cact a[href^="m/"]', a => a.getAttribute('href')).catch(() => 'm/10.html');
  // 첫 HTML(스크립트 실행 전)의 달력과 지금 화면의 달력을 견준다
  const calendar = await pg.evaluate(async () => {
    const pick = doc => [...doc.querySelectorAll('#months li.cm')].map(li => [li.getAttribute('data-m'),
      (li.querySelector('.pname') || {}).textContent || '', (li.querySelector('.cd') || {}).textContent || ''].join(' ').trim());
    const first = pick(new DOMParser().parseFromString(await (await fetch(location.pathname)).text(), 'text/html'));
    const now = pick(document);
    return { months: now.length, filled: now.filter(x => x.length > 8).length, same_as_first_html: JSON.stringify(first) === JSON.stringify(now),
      differs: first.map((x, i) => x === now[i] ? null : x + ' → ' + now[i]).filter(Boolean) };
  });
  const pages = [['첫 화면', ''], ['첫 화면, AI 답을 붙여 넣은 뒤', '', '#ans-ex'], ['첫 화면, 한 주 전에 다녀간 사람', '?since=last'],
    ['이번 주말 판', 'weekend.html'], ['이번 주말 판 지도', 'weekend.html?view=map']];
  if (place) pages.push(['장소 페이지', place]);
  if (q) pages.push(['질문 페이지', q]);
  pages.push(['달별 페이지', month], ['테마 페이지', 't/mountain.html'], ['방법 페이지', 'about.html']);
  const results = [];
  let pasted = null;
  for (const [name, path, click] of pages) {
    await pg.goto(new URL(path, base).href, { waitUntil: 'load' });
    await pg.waitForTimeout(300);
    if (click && await pg.$(click + ':not([hidden])')) {
      await pg.click(click);
      await pg.waitForTimeout(200);
      pasted = await pg.evaluate(() => ({ found: document.querySelectorAll('#ans-list li').length, message: document.querySelector('#ans-msg').textContent.slice(0, 120) }));
    }
    const r = await pg.evaluate(() => {
      const vis = el => { const s = getComputedStyle(el), r = el.getBoundingClientRect(); return s.visibility !== 'hidden' && s.display !== 'none' && r.width > 0 && r.height > 0; };
      const overflow = document.documentElement.scrollWidth - window.innerWidth;
      const small = [];
      let minTarget = null, minText = 99, lowest = 99;
      const rgb = c => (c.match(/[\d.]+/g) || []).map(Number);
      const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
      const ratio = (a, b) => { const x = lum(a), y = lum(b); return Math.round((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) * 10) / 10; };
      const bgOf = el => { for (let n = el; n; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor); if (c.length >= 3 && (c.length < 4 || c[3] > 0.5)) return c; } return [255, 255, 255]; };
      document.querySelectorAll('button, select, .ract a, .acts a, .jl a, .chip, .seg button, .cond, .crumb a, .cact a, .mlinks a, .more a, .mast nav a, .folio a, .pn .src, .srcs a, .chg .src, .rect .src, .feed a, .backline a, .qlist .src').forEach(el => {
        if (!vis(el) || el.closest('.leaflet-container')) return;
        const r = el.getBoundingClientRect();
        if (!minTarget || Math.min(r.width, r.height) < Math.min(minTarget[0], minTarget[1])) minTarget = [Math.round(r.width), Math.round(r.height)];
        if (r.width < 24 || r.height < 24) small.push((el.textContent || el.tagName).trim().slice(0, 20) + ` ${Math.round(r.width)}×${Math.round(r.height)}`);
      });
      const tiny = new Set(), faint = new Set();
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let n, texts = 0;
      while ((n = walker.nextNode())) {
        const p = n.parentElement;
        if (!n.textContent.trim() || !p || !vis(p) || p.closest('.leaflet-container, .sr, script, style')) continue;
        texts++;
        const ps = getComputedStyle(p), fs = parseFloat(ps.fontSize);
        minText = Math.min(minText, fs);
        if (!p.closest('[aria-hidden="true"]')) {
          const c = ratio(rgb(ps.color), bgOf(p)), large = fs >= 24 || (fs >= 18.66 && parseInt(ps.fontWeight, 10) >= 700);
          lowest = Math.min(lowest, c);
          if (c < (large ? 3 : 4.5)) faint.add(p.tagName.toLowerCase() + '.' + (p.className || '') + ' ' + c + ':1');
        }
        if (fs < 12) tiny.add(p.tagName.toLowerCase() + '.' + (p.className || '') + ' ' + fs + 'px');
      }
      const sp = getComputedStyle(document.documentElement).scrollPaddingTop;
      const body = getComputedStyle(document.body), h1 = document.querySelector('h1'), hs = h1 && getComputedStyle(h1);
      // 좌우 여백은 본문에서 처음 보이는 글의 왼쪽 끝으로 잰다 (숨겨 둔 줄, 바탕색 띠 안의 줄은 건너뛴다)
      const first = [...document.querySelectorAll('main h1, main p, main h2')].find(el => el.getClientRects().length && !el.closest('.backline'));
      const fam = st => st.fontFamily.split(',')[0].replace(/["']/g, '').trim();
      const measured = {
        body_font: fam(body) + ' ' + parseFloat(body.fontSize) + 'px / ' + Math.round(parseFloat(body.lineHeight) * 10) / 10 + 'px',
        h1_font: hs ? fam(hs) + ' ' + hs.fontWeight + ' ' + Math.round(parseFloat(hs.fontSize) * 10) / 10 + 'px' : null,
        side_margin_px: first ? Math.round(first.getBoundingClientRect().left) : null,
        smallest_text_px: minText === 99 ? null : minText,
        smallest_target_px: minTarget ? minTarget.join('×') : null,
        text_contrast: ratio(rgb(body.color), bgOf(document.body)) + ':1',
        lowest_text_contrast: (lowest === 99 ? null : lowest + ':1'),
        colors: { paper: body.backgroundColor, ink: body.color },
        sections: [...document.querySelectorAll('main > section')].map(s => ((s.querySelector('h1, h2') || {}).textContent || s.id || '').trim().replace(/\s+/g, ' ').slice(0, 24)),
      };
      return { overflow_px: Math.max(0, overflow), targets_under_24px: small, text_nodes: texts, text_under_12px: [...tiny], text_low_contrast: [...faint], scroll_padding_top: sp, measured };
    });
    results.push({ page: name, path, ...r, ok: r.overflow_px === 0 && !r.targets_under_24px.length && !r.text_under_12px.length && !r.text_low_contrast.length });
  }
  await b.close();
  const report = { viewport: '360×740', checked_at: new Date().toISOString(),
    all_ok: results.every(r => r.ok) && calendar.same_as_first_html && (!pasted || pasted.found > 0), calendar, pasted, results };
  fs.writeFileSync(out + '/mobile-check.json', JSON.stringify(report, null, 2));
  console.log((calendar.same_as_first_html ? '✓' : '✗') + ` 달력 ${calendar.filled}/${calendar.months}달, 첫 HTML과 ` + (calendar.same_as_first_html ? '같음' : '다름 ' + JSON.stringify(calendar.differs)));
  if (pasted) console.log((pasted.found ? '✓' : '✗') + ` 붙여 넣기: 여행지 ${pasted.found}곳`);
  for (const r of results) console.log((r.ok ? '✓' : '✗') + ' ' + r.page + (r.ok ? '' : ' ' + JSON.stringify({ o: r.overflow_px, t: r.targets_under_24px, f: r.text_under_12px, c: r.text_low_contrast })));
  if (!report.all_ok) console.log('::warning::휴대폰 화면 검사에서 고칠 곳이 나왔습니다 (site/screens/mobile-check.json)');
})();
