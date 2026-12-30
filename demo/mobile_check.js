// 휴대폰 화면 검사: 배포마다 360px(작은 안드로이드) 폭으로 11쪽(첫 화면 셋, 이번 주말 판 둘, 장소·질문·달·테마·근거·방법)을 열어 재고,
// 결과를 site/screens/mobile-check.json 에 남긴다.
// 사용: node demo/mobile_check.js <로컬 주소> <저장 폴더>
// 재는 것
//  - 가로 넘침: 페이지가 화면 폭보다 넓어 옆으로 밀리지 않는가
//  - 누르는 곳 크기: 버튼·선택 상자·할 일 링크가 24×24px 이상인가 (WCAG 2.2, 2.5.8). 문장 속 링크는 제외
//  - 글자 크기: 보이는 글자가 12px 이상인가
//  - 명암비: 보이는 글자와 그 바탕의 명암비가 4.5:1 이상인가 (24px 이상이거나 굵은 18.66px 이상은 3:1, WCAG 2.2 1.4.3). 꾸밈 글자(aria-hidden)는 제외
//  - 겹침: 위에 붙는 요약 줄이 제목을 가리지 않도록 scroll-padding 이 있는가
//  - 실제 값(measured): 본문·제목 글꼴과 크기, 줄 높이, 좌우 여백, 가장 작은 글자와 누르는 곳, 글자와 바탕의 명암비(가장 옅은 글자 포함), 첫 화면의 구획 순서
//  - 디자인 전수 검사(design): 보이는 요소 전부의 계산된 스타일을 읽어 그라데이션, 그림자, 흐림 효과, 모서리를 둥글린 상자,
//    왼쪽에만 굵은 색 띠를 두른 상자, 이모지가 몇 개인지 세고, 실제로 쓰인 글꼴·글자 색·바탕색을 모두 적는다 (쪽마다, 그리고 전체 합계 design_summary)
//  - 첫 화면 배치(first_screen): 휴대폰 화면에서 구획마다 위에서 몇 px에 놓이고 몇 px 높이인지, 글꼴과 글자 색
//  - 휴대폰과 PC의 차이(responsive): 같은 첫 화면을 1280px 폭으로도 열어, 휴대폰에서 달라지는 배치(글자 크기, 단 수, 줄 수)를 나란히 적는다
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
  const pages = [['첫 화면', ''], ['첫 화면, 견본 답을 빨간 펜으로 채점한 뒤', '', '#ans-ex'], ['첫 화면, 한 주 전에 다녀간 사람', '?since=last'],
    ['이번 주말 판', 'weekend.html'], ['이번 주말 판 지도', 'weekend.html?view=map']];
  if (place) pages.push(['장소 페이지', place]);
  if (q) pages.push(['질문 페이지', q]);
  pages.push(['달별 페이지', month], ['테마 페이지', 't/mountain.html'], ['근거 페이지(AI 답 문장 전부)', 'said.html'], ['방법 페이지', 'about.html']);
  const results = [];
  let pasted = null;
  for (const [name, path, click] of pages) {
    await pg.goto(new URL(path, base).href, { waitUntil: 'load' });
    await pg.waitForTimeout(300);
    if (click && await pg.$('#reply:not([open])')) await pg.click('#reply > summary');
    if (click && await pg.$(click + ':not([hidden])')) {
      await pg.click(click);
      // 견본 답을 캡처로 그려 빨간 펜으로 채점한 그림이 나올 때까지 기다린 다음 잰다
      await pg.waitForFunction(() => { const m = document.querySelector('#cap-msg'); return m && m.classList.contains('ok'); }, null, { timeout: 8000 }).catch(() => {});
      await pg.waitForTimeout(200);
      pasted = await pg.evaluate(() => { const c = document.querySelector('#cap-canvas'), f = document.querySelector('#cap-out');
        return { found: document.querySelectorAll('#ans-list li').length, message: document.querySelector('#ans-msg').textContent.slice(0, 120),
          capture: f && !f.hidden ? { message: document.querySelector('#cap-msg').textContent.slice(0, 120), drawn_px: c.width + '×' + c.height, shown_width_px: Math.round(c.getBoundingClientRect().width),
            read_aloud: (c.getAttribute('aria-label') || '').slice(0, 200) } : null }; });
    }
    // 접어 둔 구획(<details>)은 모두 펼쳐서 잰다: 접힌 채로는 그 안의 글과 누르는 곳이 검사에서 빠진다. 접힌 채의 길이는 따로 적는다
    const folded = await pg.evaluate(() => {
      const ds = [...document.querySelectorAll('details')], closed = ds.filter(d => !d.open).length, h = document.documentElement.scrollHeight;
      ds.forEach(d => { d.open = true; });
      return { folds: ds.length, closed_by_default: closed, page_height_folded_px: h, page_height_all_open_px: document.documentElement.scrollHeight };
    });
    await pg.waitForTimeout(100);
    const r = await pg.evaluate(() => {
      const vis = el => { const s = getComputedStyle(el), r = el.getBoundingClientRect(); return s.visibility !== 'hidden' && s.display !== 'none' && r.width > 0 && r.height > 0; };
      const overflow = document.documentElement.scrollWidth - window.innerWidth;
      const small = [];
      let minTarget = null, minText = 99, lowest = 99;
      const rgb = c => (c.match(/[\d.]+/g) || []).map(Number);
      const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
      const ratio = (a, b) => { const x = lum(a), y = lum(b); return Math.round((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) * 10) / 10; };
      const bgOf = el => { for (let n = el; n; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor); if (c.length >= 3 && (c.length < 4 || c[3] > 0.5)) return c; } return [255, 255, 255]; };
      document.querySelectorAll('button, select, .ract a, .acts a, .jl a, .chip, .seg button, .cond, .crumb a, .cact a, .mlinks a, .more a, .mast nav a, .folio a, .pn .src, .srcs a, .chg .src, .rect .src, .feed a, .backline a, .qlist .src, .said cite a, .saidl cite a').forEach(el => {
        if (!vis(el) || el.closest('.leaflet-container')) return;
        const r = el.getBoundingClientRect();
        if (!minTarget || Math.min(r.width, r.height) < Math.min(minTarget[0], minTarget[1])) minTarget = [Math.round(r.width), Math.round(r.height)];
        if (r.width < 24 || r.height < 24) small.push((el.textContent || el.tagName).trim().slice(0, 20) + ` ${Math.round(r.width)}×${Math.round(r.height)}`);
      });
      const tiny = new Set(), faint = new Set(), inks = new Set(), fonts = new Set();
      const hex = c => '#' + c.slice(0, 3).map(v => Math.round(v).toString(16).padStart(2, '0')).join('') + (c.length > 3 && c[3] < 1 ? ' ' + Math.round(c[3] * 100) + '%' : '');
      const fam = st => st.fontFamily.split(',')[0].replace(/["']/g, '').trim();
      const emojiRe = /[\u{1F300}-\u{1FAFF}\u2600-\u26FF\u2705\u2714\u274C\u2B50]/u;
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let n, texts = 0, emoji = 0;
      while ((n = walker.nextNode())) {
        const p = n.parentElement;
        if (!n.textContent.trim() || !p || !vis(p) || p.closest('.leaflet-container, .sr, script, style')) continue;
        texts++;
        const ps = getComputedStyle(p), fs = parseFloat(ps.fontSize);
        inks.add(hex(rgb(ps.color)));
        fonts.add(fam(ps));
        if (emojiRe.test(n.textContent)) emoji++;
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
      // 디자인 전수 검사: 보이는 요소 전부의 계산된 스타일. 지도 타일과 그림 안쪽은 뺀다
      const tagOf = el => el.tagName.toLowerCase() + (el.id ? '#' + el.id : el.classList.length ? '.' + el.classList[0] : '');
      let seen = 0, gradients = 0, shadows = 0, filters = 0;
      const rounded = new Set(), marks = new Set(), bands = new Set(), fills = new Set(), dataFills = new Set();
      document.querySelectorAll('body *').forEach(el => {
        if (!vis(el) || el.closest('.leaflet-container, svg, script, style')) return;
        seen++;
        const st = getComputedStyle(el), r = el.getBoundingClientRect();
        if (/gradient\(/.test(st.backgroundImage)) gradients++;
        if (st.boxShadow !== 'none' || st.textShadow !== 'none') shadows++;
        if ((st.backdropFilter && st.backdropFilter !== 'none') || (st.filter && st.filter !== 'none')) filters++;
        const rad = Math.max(...['TopLeft', 'TopRight', 'BottomLeft', 'BottomRight'].map(k => parseFloat(st['border' + k + 'Radius']) || 0));
        if (rad > 0) (Math.min(r.width, r.height) > 16 ? rounded : marks).add(tagOf(el) + ' ' + rad + 'px');
        const bw = ['Top', 'Right', 'Bottom', 'Left'].map(k => parseFloat(st['border' + k + 'Width']) || 0);
        if (bw[3] >= 3 && !bw[0] && !bw[1] && !bw[2]) bands.add(tagOf(el));
        const bg = rgb(st.backgroundColor);
        if (bg.length >= 3 && (bg.length < 4 || bg[3] > 0)) (el.closest('.recg, .yr, .rec, .strip, .dots, .lg, .cells') ? dataFills : fills).add(hex(bg));
      });
      const design = { elements: seen, gradients, shadows, filters, rounded_boxes: [...rounded], round_marks_under_16px: [...marks], left_color_bands: [...bands], emoji,
        fonts: [...fonts], text_colors: [...inks], fill_colors: [...fills], data_graphic_colors: [...dataFills] };
      const measured = {
        body_font: fam(body) + ' ' + parseFloat(body.fontSize) + 'px / ' + Math.round(parseFloat(body.lineHeight) * 10) / 10 + 'px',
        h1_font: hs ? fam(hs) + ' ' + hs.fontWeight + ' ' + Math.round(parseFloat(hs.fontSize) * 10) / 10 + 'px' : null,
        side_margin_px: first ? Math.round(first.getBoundingClientRect().left) : null,
        smallest_text_px: minText === 99 ? null : minText,
        smallest_target_px: minTarget ? minTarget.join('×') : null,
        text_contrast: ratio(rgb(body.color), bgOf(document.body)) + ':1',
        lowest_text_contrast: (lowest === 99 ? null : lowest + ':1'),
        colors: { paper: body.backgroundColor, ink: body.color },
        sections: [...document.querySelectorAll('main > section, main > details, main .folds > details')].map(s => ((s.querySelector('h1, h2') || {}).textContent || s.id || '').trim().replace(/\s+/g, ' ').slice(0, 24)),
      };
      return { overflow_px: Math.max(0, overflow), targets_under_24px: small, text_nodes: texts, text_under_12px: [...tiny], text_low_contrast: [...faint], scroll_padding_top: sp, measured, design };
    });
    results.push({ page: name, path, ...folded, ...r, ok: r.overflow_px === 0 && !r.targets_under_24px.length && !r.text_under_12px.length && !r.text_low_contrast.length });
  }
  // 첫 화면 배치: 같은 쪽을 휴대폰(360×740)과 PC(1280×800)로 열어 구획의 자리와 글꼴을 재고, 달라지는 것을 나란히 적는다
  const layoutOf = async (page) => {
    await page.goto(base, { waitUntil: 'load' });
    // 근거 구획의 견본 답안지가 그려진 뒤에 잰다 (그림 높이가 미리 잡아 둔 자리와 몇 px 다를 수 있다)
    await page.waitForFunction(() => { const f = document.querySelector('#sample'); return !f || f.hidden || f.getAttribute('data-ready'); }, null, { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(300);
    return page.evaluate(() => {
      const fam = st => st.fontFamily.split(',')[0].replace(/["']/g, '').trim();
      const rgb = c => (c.match(/[\d.]+/g) || []).map(Number);
      const hex = c => '#' + rgb(c).slice(0, 3).map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
      const cols = sel => { const el = document.querySelector(sel); return el ? getComputedStyle(el).gridTemplateColumns.split(' ').filter(Boolean).length : null; };
      const px = (sel, prop) => { const el = document.querySelector(sel); return el ? Math.round(parseFloat(getComputedStyle(el)[prop]) * 10) / 10 : null; };
      const lines = sel => { const el = document.querySelector(sel); if (!el) return null; const st = getComputedStyle(el); return Math.round(el.getBoundingClientRect().height / parseFloat(st.lineHeight)); };
      const blocks = [['제호', '.brand'], ['메뉴', '.mast nav'], ['출처와 다음 판 줄', '.folio'], ['하는 일 한 줄(머리글, 칸의 이름표)', 'main h1'], ['이름을 가리고 고르기(규칙 한 줄, 왼쪽 귀와 오른쪽 귀, 듣기 단추 하나, 이번 주 답에서 센 것)', '#blind'], ['접어 둔 구획: AI가 말한 풍경과 열 번의 겨울 듣기', '#ten'], ['이번 주 답에서 센 것(예시 줄 아래)', '.paste .sub'], ["'받은 AI 답에 갈 날짜 달기' 줄(누르면 붙여 넣는 칸과 캡처 올리기)", '#reply > summary'],
        ["이름표 줄 끝의 '실제 AI 답으로 해 보기'(글 단추)", '#ans-ex'], ['AI 답 붙여 넣기 칸', '#ans'], ["칸 옆의 '캡처 올리기' 단추", '#cap-go'], ['예시 답에 붙는 날짜', '#ex-demo'],
        ['다시 올 이유 한 줄', '#back-why'], ['이번 주말 한 줄(이번 주말이 제철인 곳)', '#weekline'], ['접어 둔 구획: 빨간 펜을 대 본 근거', '#why'], ['접어 둔 구획: 한 곳의 10년 기록표', '#record'],
        ['접어 둔 구획: 지난 판과 달라진 것', '#since'], ['접어 둔 구획: 이번 주 제철 소식', '#now'],
        ['접어 둔 구획: 2027년 연휴와 연차', '#holidays'], ['접어 둔 구획: 열두 달 여행 달력', '#cal'], ['접어 둔 구획: 질문별로 보기', '#questions']].map(([name, sel]) => {
        const el = document.querySelector(sel);
        if (!el || !el.getClientRects().length) return null;
        const r = el.getBoundingClientRect(), st = getComputedStyle(el);
        const text = (el.matches('textarea, input') ? '(빈 칸) ' + (el.placeholder || '') : el.innerText || '').trim().replace(/\s+/g, ' ');
        return { block: name, text: text.length > 70 ? text.slice(0, 70) + '…' : text, top: Math.round(r.top + scrollY), left: Math.round(r.left), width: Math.round(r.width), height: Math.round(r.height),
          font: fam(st) + ' ' + st.fontWeight + ' ' + Math.round(parseFloat(st.fontSize) * 10) / 10 + 'px', color: hex(st.color), in_first_view: r.top + scrollY < innerHeight,
          whole_in_first_view: r.bottom + scrollY <= innerHeight };
      }).filter(Boolean);
      const mast = document.querySelector('.mast');
      const rec = document.querySelector('#rec .recg') || document.querySelector('#rec .rec');
      // 설명을 읽지 않고 바로 쓸 수 있는가: 두 귀와 듣기 단추 하나(#blind. 짝을 못 만든 주에는 듣기 줄 #hero)와 그 아래 '받은 AI 답에 갈 날짜 달기' 줄이 스크롤 없이 통째로 보여야 한다
      const go = document.querySelector('#cap-go'), exb = document.querySelector('#ans-ex'), box = document.querySelector('#ans'), blind = document.querySelector('#blind'), hero = blind || document.querySelector('#hero');
      const bot = el => el.getBoundingClientRect().bottom + scrollY;
      const rep = document.querySelector('#reply > summary');
      const use_now = !!(go && exb && box && hero && rep) && (blind ? blind.querySelectorAll('.ear').length === 2 && blind.querySelectorAll('.btn').length === 1 : hero.querySelectorAll('.twl button').length === 10 && !!hero.querySelector('.tplay')) && bot(hero) <= bot(rep) && bot(rep) <= innerHeight;
      // 쪽 길이: 처음 열었을 때(구획을 접은 채)와 모두 펼쳤을 때. 그 아래 치수는 펼친 채로 잰다
      const folds = [...document.querySelectorAll('main details.fold')], pageH = document.documentElement.scrollHeight;
      const length = { folded_px: pageH, folded_screens: Math.round(pageH / innerHeight * 10) / 10, folds: folds.map(d => d.id), closed_by_default: folds.filter(d => !d.open).length,
        text_chars_folded: document.querySelector('main').innerText.length, box_height_px: box ? (box.closest('details').open = true, Math.round(box.getBoundingClientRect().height)) : null };
      const repBottom = rep ? Math.round(bot(rep)) : null;
      document.querySelectorAll('#more').forEach(d => { d.open = true; }); folds.forEach(d => { d.open = true; });
      length.all_open_px = document.documentElement.scrollHeight;
      return { viewport: innerWidth + '×' + innerHeight, listen_and_buttons_without_scrolling: use_now, length,
        reply_row_bottom_px: repBottom, listen_line_bottom_px: hero ? Math.round(bot(hero)) : null, blocks,
        facts: { '제호와 메뉴': mast ? (getComputedStyle(mast).flexDirection === 'column' ? '두 줄로 쌓음' : '한 줄에 나란히') : null,
          '본문 글자': px('body', 'fontSize') + 'px', '머리글 글자': px('main h1', 'fontSize') + 'px', '머리글 줄 수': lines('main h1') + '줄',
          '붙여 넣기 칸 높이': length.box_height_px + 'px', '쪽 전체 길이(구획을 접은 채)': length.folded_px + 'px',
          '좌우 여백': px('main', 'paddingLeft') + 'px', '본문 폭': Math.round(document.querySelector('main').getBoundingClientRect().width) + 'px',
          '10년 기록표 한 장 높이': rec ? Math.round(rec.getBoundingClientRect().height) + 'px' : null,
          '열두 달 달력': cols('#months') + '단', '달력 한 줄의 칸': (document.querySelector('.cm') ? getComputedStyle(document.querySelector('.cm')).gridTemplateColumns : ''),
          '연휴 목록': cols('#holidays .hol3') + '단', '머리글까지 높이': Math.round((document.querySelector('main h1') || document.body).getBoundingClientRect().top + scrollY) + 'px',
          '웹 글꼴(받은 것)': [...new Set([...document.fonts].filter(f => f.status === 'loaded').map(f => f.family.replace(/["']/g, '')))].join(', ') || '없음(대체 글꼴로 그림)' } };
    });
  };
  const phone = await layoutOf(pg);
  const wide = await b.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  await wide.route(/tile\.openstreetmap\.org/, r => r.abort());
  const pc = await layoutOf(wide);
  const responsive = Object.keys(phone.facts).filter(k => phone.facts[k] !== pc.facts[k]).map(k => ({ what: k, phone_360: phone.facts[k], pc_1280: pc.facts[k] }));
  // 폭 여섯 가지에서 다섯 쪽씩: 옆으로 넘치는 px, 가장 낮은 단추, 가장 작은 글자, 첫 화면에서 듣기 단추가 스크롤 없이 보이는지
  const widths = [];
  for (const w of [320, 360, 390, 412, 768, 1280]) {
    const wp = await b.newPage({ viewport: { width: w, height: w < 600 ? 740 : 800 }, deviceScaleFactor: 1, isMobile: w < 600, hasTouch: w < 600 });
    await wp.route(/tile\.openstreetmap\.org/, r => r.abort());
    const row = { width: w, pages: 0, overflow_px: 0, lowest_button_px: null, smallest_text_px: null };
    for (const path of ['', 'said.html', place, q, month]) {
      if (path === null) continue;
      await wp.goto(base + path, { waitUntil: 'domcontentloaded' });
      await wp.evaluate(() => document.fonts.ready);
      const m = await wp.evaluate(() => {
        const vis = el => { const s = getComputedStyle(el), r = el.getBoundingClientRect(); return s.visibility !== 'hidden' && s.display !== 'none' && r.width > 0 && r.height > 0; };
        let btn = 999, text = 99;
        document.querySelectorAll('button, a.btn, summary').forEach(el => { if (vis(el) && !el.closest('.leaflet-container')) btn = Math.min(btn, Math.round(el.getBoundingClientRect().height)); });
        const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let n; (n = tw.nextNode());) { const el = n.parentElement; if (n.nodeValue.trim() && el && vis(el) && !el.closest('.leaflet-container, svg')) text = Math.min(text, parseFloat(getComputedStyle(el).fontSize)); }
        const hero = document.querySelector('#blind') || document.querySelector('#hero'), mast = document.querySelector('.mast');
        return { overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth), btn: btn === 999 ? null : btn, text: text === 99 ? null : Math.round(text * 10) / 10,
          hero_bottom: hero ? Math.round(hero.getBoundingClientRect().bottom + scrollY) : null, mast: mast ? getComputedStyle(mast).flexDirection : null, vh: innerHeight };
      });
      row.pages++;
      row.overflow_px = Math.max(row.overflow_px, m.overflow);
      if (m.btn !== null) row.lowest_button_px = row.lowest_button_px === null ? m.btn : Math.min(row.lowest_button_px, m.btn);
      if (m.text !== null) row.smallest_text_px = row.smallest_text_px === null ? m.text : Math.min(row.smallest_text_px, m.text);
      if (path === '') { row.masthead = m.mast === 'column' ? '제호 아래 메뉴' : '제호 옆 메뉴'; row.listen_buttons_bottom_px = m.hero_bottom; row.listen_buttons_without_scrolling = m.hero_bottom !== null && m.hero_bottom <= m.vh; }
    }
    widths.push(row);
    await wp.close();
  }
  await b.close();
  const uni = k => [...new Set(results.flatMap(r => r.design[k]))];
  const sum = k => results.reduce((a, r) => a + r.design[k], 0);
  const design_summary = { pages: results.length, elements: sum('elements'), gradients: sum('gradients'), shadows: sum('shadows'), filters: sum('filters'),
    rounded_boxes: uni('rounded_boxes'), round_marks_under_16px: uni('round_marks_under_16px'), left_color_bands: uni('left_color_bands'), emoji: sum('emoji'),
    fonts: uni('fonts'), text_colors: uni('text_colors'), fill_colors: uni('fill_colors'), data_graphic_colors: uni('data_graphic_colors') };
  const report = { viewport: '360×740', checked_at: new Date().toISOString(),
    all_ok: results.every(r => r.ok) && calendar.same_as_first_html && (!pasted || pasted.found > 0) && phone.listen_and_buttons_without_scrolling && widths.every(x => x.overflow_px === 0 && x.listen_buttons_without_scrolling), calendar, pasted,
    design_summary, first_screen: phone, responsive, widths, results };
  fs.writeFileSync(out + '/mobile-check.json', JSON.stringify(report, null, 2));
  console.log((calendar.same_as_first_html ? '✓' : '✗') + ` 달력 ${calendar.filled}/${calendar.months}달, 첫 HTML과 ` + (calendar.same_as_first_html ? '같음' : '다름 ' + JSON.stringify(calendar.differs)));
  if (pasted) console.log((pasted.found ? '✓' : '✗') + ` 붙여 넣기: 여행지 ${pasted.found}곳`);
  console.log(`디자인 전수 검사 ${design_summary.pages}쪽, 요소 ${design_summary.elements}개: 그라데이션 ${design_summary.gradients}, 그림자 ${design_summary.shadows}, 흐림 ${design_summary.filters}, ` +
    `둥근 상자 ${design_summary.rounded_boxes.length}, 왼쪽 색 띠 ${design_summary.left_color_bands.length}, 이모지 ${design_summary.emoji} · 글꼴 ${design_summary.fonts.join(', ')} · ` +
    `글자 색 ${design_summary.text_colors.length}가지, 바탕색 ${design_summary.fill_colors.length}가지`);
  console.log('휴대폰과 PC에서 달라지는 것: ' + responsive.map(x => `${x.what} ${x.phone_360} / ${x.pc_1280}`).join(' · '));
  for (const x of widths) console.log((x.overflow_px === 0 && x.listen_buttons_without_scrolling ? '✓' : '✗') + ` 폭 ${x.width}: ${x.pages}쪽, 넘침 ${x.overflow_px}px, 가장 낮은 단추 ${x.lowest_button_px}px, 가장 작은 글자 ${x.smallest_text_px}px, ${x.masthead}, 듣기 단추 끝 ${x.listen_buttons_bottom_px}px`);
  for (const r of results) console.log((r.ok ? '✓' : '✗') + ' ' + r.page + (r.ok ? '' : ' ' + JSON.stringify({ o: r.overflow_px, t: r.targets_under_24px, f: r.text_under_12px, c: r.text_low_contrast })));
  if (!report.all_ok) console.log('::warning::휴대폰 화면 검사에서 고칠 곳이 나왔습니다 (site/screens/mobile-check.json)');
})();
