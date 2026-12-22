// 핵심 흐름 검사: 배포 전에 실제 브라우저로 눌러 본다. 결과는 site/screens/flow-check.json 에 남는다.
// 사용: node demo/flow_check.js <로컬 주소> <저장 폴더>
//  1. AI 답 붙여 넣기 → 여행지를 찾아 날짜를 붙인다 / 빈 칸과 모르는 글에는 안내가 나온다
//  2. 찾은 곳을 달력에 담으면 그 달에 '내가 담은 곳'으로 들어가고, 새로 열어도 남는다
//  3. '다른 곳'을 누르면 그 달의 다음 후보로 바뀌고, '처음 달력으로 되돌리기'와 '되돌리기 취소'가 된다
//  4. 캘린더 파일(.ics)에 달마다 일정과 전날 저녁 알림이 들어간다
//  5. 보낸 링크(?cal=)를 열면 같은 달력이 '받은 달력'으로 열리고, 내 달력은 그대로다
//  6. 출발지를 바꾸면 달력이 바뀌고, 이번 주말 판(weekend.html)도 같은 출발지로 열린다
//  7. 이번 주말 판에서 일요일로 바꾸면 목록과 주소가 바뀌고, 그 주소를 새로 열면 같은 판이 나온다
//  8. 판이 첫 화면에 있던 때의 링크(?day= ?watch=)는 이번 주말 판으로 넘어간다
//  9. 첫 화면에 이번 주 제철 소식이 있고, 이번 주말 판으로 가는 길이 있다
const { chromium } = require('playwright');
const fs = require('fs');
const base = process.argv[2] || 'http://localhost:8000/';
const out = process.argv[3] || 'site/screens';

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', acceptDownloads: true });
  const pg = await ctx.newPage();
  await pg.route(/tile\.openstreetmap\.org/, r => r.abort());
  const errors = [];
  pg.on('pageerror', e => errors.push(String(e)));
  const steps = [];
  const step = async (name, fn) => {
    try { const note = await fn(); steps.push({ step: name, ok: true, note: note || '' }); }
    catch (e) { steps.push({ step: name, ok: false, note: String(e.message || e).split('\n')[0] }); }
  };
  const need = (cond, msg) => { if (!cond) throw new Error(msg); };
  const names = page => page.$$eval('#months li.cm', ls => ls.map(li => (li.querySelector('.pname') || {}).textContent || ''));
  await pg.goto(base, { waitUntil: 'load' });
  await pg.evaluate(() => localStorage.clear());
  await pg.reload({ waitUntil: 'load' });
  const first = await names(pg);
  const filled = first.filter(Boolean).length;

  await step('빈 칸으로 누르면 안내', async () => {
    await pg.click('#ans-go');
    const m = await pg.textContent('#ans-msg');
    need(/붙여 넣어 주세요/.test(m), m);
    return m;
  });
  await step('아는 여행지가 없는 글이면 안내', async () => {
    await pg.fill('#ans', '오늘 저녁은 김치찌개를 먹었습니다.');
    await pg.click('#ans-go');
    const m = await pg.textContent('#ans-msg');
    need(/찾지 못했어요/.test(m) && (await pg.$$('#ans-list li')).length === 0, m);
    return m;
  });
  await step('AI 답을 붙여 넣으면 장소마다 날짜가 붙는다', async () => {
    const ex = await pg.evaluate(() => JSON.parse(document.getElementById('data').textContent).ex);
    need(ex && ex.t, '예시로 쓸 AI 답이 없음');
    await pg.fill('#ans', ex.t);
    await pg.click('#ans-go');
    const rows = await pg.$$eval('#ans-list li', ls => ls.map(li => li.querySelector('.pname').textContent + ' ' + ((li.querySelector('.when b') || {}).textContent || '실내')));
    need(rows.length >= 1, '찾은 곳 0');
    return rows.join(', ');
  });
  await step('달력에 담으면 그 달에 들어가고 새로 열어도 남는다', async () => {
    const btn = await pg.$('#ans-list .cact button');
    need(btn, '담기 버튼 없음');
    const pinned = await pg.$eval('#ans-list li:has(.cact button) .pname', a => a.textContent);
    await btn.click();
    need((await pg.$$eval('#months .mine', x => x.length)) === 1, '달력에 안 들어감');
    await pg.reload({ waitUntil: 'load' });
    const mine = await pg.$$eval('#months li.cm:has(.mine) .pname', a => a.map(x => x.textContent));
    need(mine.includes(pinned), '새로 열자 사라짐: ' + mine);
    await pg.click('#months li.cm:has(.mine) .cact button');
    need((await pg.$$eval('#months .mine', x => x.length)) === 0, '빼기가 안 됨');
    return pinned;
  });
  await step('다른 곳으로 바꾸고 되돌린다', async () => {
    const btn = await pg.$('#months .cact button');
    need(btn, '다른 곳 버튼이 있는 달이 없음');
    const key = await btn.evaluate(x => x.closest('li').getAttribute('data-m'));
    const sel = '#months li[data-m="' + key + '"] .pname';
    const name = () => pg.$eval(sel, a => a.textContent);
    const before = await name();
    await btn.click();
    const after = await name();
    need(after !== before, '그대로임: ' + before);
    need(await pg.isVisible('#cal-reset'), '되돌리기 버튼이 안 보임');
    await pg.click('#cal-reset');
    need(await name() === before, '처음으로 안 돌아감');
    await pg.click('#cal-msg button');
    need(await name() === after, '취소가 안 됨');
    await pg.click('#cal-reset');
    return key + ': ' + before + ' → ' + after + ' → ' + before;
  });
  await step('캘린더 파일에 일정과 전날 저녁 알림이 들어간다', async () => {
    const [dl] = await Promise.all([pg.waitForEvent('download'), pg.click('#cal-ics')]);
    const text = fs.readFileSync(await dl.path(), 'utf8');
    const n = (text.match(/BEGIN:VEVENT/g) || []).length;
    need(n === filled, '일정 ' + n + '개, 달력 ' + filled + '곳');
    need((text.match(/TRIGGER:-PT4H/g) || []).length === n && /DTSTART;VALUE=DATE:\d{8}/.test(text), '알림이나 날짜가 빠짐');
    return '일정 ' + n + '개';
  });
  await step('보낸 링크를 열면 같은 달력이 받은 달력으로 열린다', async () => {
    const link = await pg.evaluate(() => {
      let got = '';
      try { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); } catch (e) { /* 없으면 그대로 */ }
      navigator.clipboard.writeText = t => { got = t; return Promise.resolve(); };
      document.getElementById('cal-share').click();
      return new Promise(r => setTimeout(() => r(got), 150));
    });
    const url = (link.match(/https?:\/\/\S+/) || [])[0];
    need(url && url.includes('cal='), '링크가 없음: ' + link.slice(0, 80));
    const octx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR' });
    const other = await octx.newPage();
    await other.route(/tile\.openstreetmap\.org/, r => r.abort());
    await other.goto(url, { waitUntil: 'load' });
    const theirs = await names(other);
    need(JSON.stringify(theirs) === JSON.stringify(first), '달력이 다름');
    need(/받은 달력/.test(await other.textContent('#cal-msg')), '받은 달력 안내가 없음');
    need(new URL(other.url()).searchParams.get('cal'), '주소에서 달력이 사라짐');
    await other.click('#cal-reset');
    need(!/받은 달력/.test(await other.textContent('#cal-msg')), '내 달력으로 안 바뀜');
    await octx.close();
    return theirs.filter(Boolean).length + '곳';
  });
  await step('주말이 지난 받은 달력은 안내하고 새 달력을 보여 준다', async () => {
    await pg.goto(new URL('?cal=' + encodeURIComponent('없는곳~2020-01-04'), base).href, { waitUntil: 'load' });
    const m = await pg.textContent('#cal-msg');
    need(/읽지 못했어요/.test(m), m);
    need(JSON.stringify(await names(pg)) === JSON.stringify(first), '새 달력이 아님');
    return m;
  });
  await step('출발지를 바꾸면 달력이 바뀌고, 이번 주말 판도 같은 출발지로 열린다', async () => {
    await pg.goto(base, { waitUntil: 'load' });
    await pg.selectOption('#corigin', '부산');
    await pg.selectOption('#crange', 'near');
    const near = (await names(pg)).filter(Boolean).length;
    await pg.selectOption('#crange', 'any');
    const all = (await names(pg)).filter(Boolean).length;
    await pg.goto(new URL('weekend.html', base).href, { waitUntil: 'load' });
    need(await pg.$eval('#origin', s => s.value) === '부산', '이번 주말 판 출발지가 안 바뀜');
    need(/부산/.test(await pg.textContent('#h-good')), '목록 제목이 안 바뀜');
    return '부산 60km 안 ' + near + '달, 전국 ' + all + '달, 이번 주말 판도 부산 출발';
  });
  await step('이번 주말 판: 일요일로 바꾸면 목록과 주소가 바뀌고, 그 주소로 같은 판이 열린다', async () => {
    await pg.click('.seg button[data-day="sun"]');
    need(/일요일/.test(await pg.textContent('#h-good')), '일요일 판으로 안 바뀜');
    const u = new URL(pg.url());
    need(u.pathname.endsWith('weekend.html') && u.searchParams.get('day') === 'sun' && u.searchParams.get('from') === '부산', '주소에 조건이 없음: ' + u.search);
    const rows = sel => pg.$$eval(sel, ls => ls.map(li => (li.querySelector('.pname') || {}).textContent || li.textContent.trim().slice(0, 12)));
    const before = JSON.stringify([await rows('#good li'), await rows('#avoid li')]);
    await pg.reload({ waitUntil: 'load' });
    need(JSON.stringify([await rows('#good li'), await rows('#avoid li')]) === before, '새로 열자 목록이 달라짐');
    return decodeURIComponent(u.search) + ' · 가기 좋은 곳 ' + (await pg.$$('#good li.row')).length + '곳, 피할 곳 ' + (await pg.$$('#avoid li.row')).length + '곳';
  });
  await step('판이 첫 화면에 있던 때의 링크는 이번 주말 판으로 넘어간다', async () => {
    await pg.goto(new URL('?day=sun&from=' + encodeURIComponent('대구'), base).href, { waitUntil: 'load' });
    await pg.waitForURL(/weekend\.html/, { timeout: 5000 });
    need(/대구에서 일요일/.test(await pg.textContent('#h-good')), '조건이 안 넘어감: ' + await pg.textContent('#h-good'));
    return new URL(pg.url()).pathname.split('/').pop() + decodeURIComponent(new URL(pg.url()).search);
  });
  await step('첫 화면에 이번 주 제철 소식이 있고 이번 주말 판으로 이어진다', async () => {
    await pg.evaluate(() => localStorage.clear());
    await pg.goto(base, { waitUntil: 'load' });
    const title = await pg.textContent('#h-now');
    const n = (await pg.$$('#now .swap3 li')).length, empty = (await pg.$$('#now p.hint')).length;
    need(/제철 소식/.test(title) && (n > 0 || empty > 1), '제철 소식이 비어 있음');
    need(!(await pg.$('#results')), '첫 화면에 이번 주말 판이 남아 있음');
    await pg.click('#now .more a');
    await pg.waitForURL(/weekend\.html/, { timeout: 5000 });
    need((await pg.$$('#good li')).length > 0, '이번 주말 판이 비어 있음');
    return '제철 소식 ' + n + '줄';
  });
  await b.close();
  const report = { checked_at: new Date().toISOString(), all_ok: steps.every(s => s.ok) && !errors.length, script_errors: errors, steps };
  fs.writeFileSync(out + '/flow-check.json', JSON.stringify(report, null, 2));
  for (const s of steps) console.log((s.ok ? '✓ ' : '✗ ') + s.step + (s.note ? ' (' + s.note.slice(0, 90) + ')' : ''));
  if (errors.length) console.log('스크립트 오류:', errors.slice(0, 3));
  if (!report.all_ok) console.log('::warning::핵심 흐름 검사에서 고칠 곳이 나왔습니다 (site/screens/flow-check.json)');
})().catch(e => { console.error(e); process.exit(1); });
