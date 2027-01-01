// 핵심 흐름 검사: 배포 전에 실제 브라우저로 눌러 본다. 결과는 site/screens/flow-check.json 에 남는다.
// 사용: node demo/flow_check.js <로컬 주소> <저장 폴더>
//  0. 첫 화면: 붙여 넣기 칸이 스크롤 없이 보이고, 나머지 구획은 접혀 있다가 제목 줄·메뉴·주소의 #이름으로 펼쳐진다
//  0-2. 캡처 올리기: 예시 답을 휴대폰 캡처처럼 찍어 올리면 그 그림 위에 총평과 갈 날짜가 적히고, 그림은 어디로도 보내지 않는다 / 저장 / 글자 없는 그림·도구를 못 받을 때의 안내
//  1. AI 답 붙여 넣기 → 여행지를 찾아 날짜를 붙인다 / 빈 칸과 모르는 글에는 안내가 나온다 / 붙여 넣은 글이 날짜가 끼워진 채 돌아오고 복사된다
//  2. 찾은 곳을 달력에 담으면 그 달에 '내가 담은 곳'으로 들어가고, 새로 열어도 남는다
//  3. '다른 곳'을 누르면 그 달의 다음 후보로 바뀌고, '처음 달력으로 되돌리기'와 '되돌리기 취소'가 된다
//  4. 캘린더 파일(.ics)에 달마다 일정과 전날 저녁 알림이 들어간다
//  5. 보낸 링크(?cal=)를 열면 같은 달력이 '받은 달력'으로 열리고, 내 달력은 그대로다
//  6. 출발지를 바꾸면 달력이 바뀌고, 이번 주말 판(weekend.html)도 같은 출발지로 열린다
//  7. 이번 주말 판에서 일요일로 바꾸면 목록과 주소가 바뀌고, 그 주소를 새로 열면 같은 판이 나온다
//  8. 판이 첫 화면에 있던 때의 링크(?day= ?watch=)는 이번 주말 판으로 넘어간다
//  9. 첫 화면에 이번 주 제철 소식이 있고, 이번 주말 판으로 가는 길이 있다
// 10. 다시 올 이유: 다음 판까지 남은 날, 다시 온 사람에게 맨 위에서 먼저 알리는 '지난 방문 뒤 달라진 것'과 담아 둔 곳,
//     한 주 전에 다녀간 사람의 화면 미리 보기(?since=last), 제철 소식 캘린더 구독 파일(feed.ics)
// 11. 2027년 연휴마다 제철인 곳과 10년 기록표
// 11-2. 연차를 붙이면 길어지는 연휴: 줄마다 연차 낼 날과 쉬는 날 수가 있고, 연차 하루에 2.5일 이상 쉰다
// 11-3. 근거 쪽(said.html): 첫 화면의 숫자 옆 링크로 들어가면 AI 답 문장 전부와 AI마다 센 표가 있고, 숫자가 첫 화면과 같다
// 12. 상태 안내: 빈 결과·느린 응답·요청 실패를 실제로 일으켜 화면에 뜬 문구를 적고(states), 화면을 state-*.png 로 남긴다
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
  const step = async (name, fn) => { if (process.env.ONLY && !process.env.ONLY.split('|').some(k => name.includes(k))) return; // 고치는 동안에는 그 단계만: ONLY='이름을 가리고'
    try { const note = await fn(); steps.push({ step: name, ok: true, note: note || '' }); }
    catch (e) { steps.push({ step: name, ok: false, note: String(e.message || e).split('\n')[0] }); }
  };
  const need = (cond, msg) => { if (!cond) throw new Error(msg); };
  const names = page => page.$$eval('#months li.cm', ls => ls.map(li => (li.querySelector('.pname') || {}).textContent || ''));
  // 첫 화면의 접어 둔 구획(<details class="fold">)은 사람이 하듯 제목 줄을 눌러 펼친 다음에 그 안을 누른다
  const openFold = async (page, sel) => { if (await page.$(sel) && await page.$eval(sel, d => !!d.closest('#more:not([open])'))) await page.click('#more > summary'); if (!(await page.$eval(sel, d => d.open))) await page.click(sel + ' > summary'); };
  await pg.goto(base, { waitUntil: 'load' });
  await pg.evaluate(() => localStorage.clear());
  await pg.reload({ waitUntil: 'load' });
  const first = await names(pg);
  const filled = first.filter(Boolean).length;

  // 설명을 읽지 않고 바로 쓸 수 있는가: 휴대폰 화면(390×844)을 열자마자 칸과 단추가 보이고, 그 아래 예시 한 줄이 무엇이 나오는지 알려 준다
  let demoLine = '', demoLinks = [];
  await step("첫 화면을 열면 스크롤 없이 고르기와 '받은 AI 답에 갈 날짜 달기' 줄이 보이고, 그 줄을 누르면 붙여 넣는 칸과 '캡처 올리기'가 나오며, 예시 답의 곳마다 붙는 수(이번 주말에 간 열 번 중 몇 번)가 첫 HTML에도 같게 적혀 있다", async () => {
    const r = await pg.evaluate(async () => {
      const q = sel => document.querySelector(sel).getBoundingClientRect();
      const norm = el => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
      const gr = doc => [...doc.querySelectorAll('#ex-out a[href^="https://www.genrank.com/"]')].map(a => new URL(a.getAttribute('href')).href);
      let res = await fetch(location.pathname, { cache: 'no-store' });
      for (let i = 1; !res.ok && i <= 3; i++) { await new Promise(ok => setTimeout(ok, 1500 * i)); res = await fetch(location.pathname, { cache: 'no-store' }); }
      const raw = new DOMParser().parseFromString(await res.text(), 'text/html');
      const rep = document.querySelector('#reply'), was = rep.open, row = Math.round(q('#reply > summary').bottom); rep.querySelector('summary').click();
      const shut = document.documentElement.scrollHeight;
      return { was, row, opened: rep.open, shut, y: scrollY, vh: innerHeight, boxTop: Math.round(q('#ans').top), boxBottom: Math.round(q('#ans').bottom), go: Math.round(q('#cap-go').bottom), ex: Math.round(q('#ans-ex').bottom), goTop: Math.round(q('#cap-go').top), textGo: document.querySelector('#ans-go').hidden,
        order: [...document.querySelectorAll('main > section, main > details')].slice(0, 3).map(x => x.id || x.className.split(' ')[0]).join(' → '),
        folds: [...document.querySelectorAll('main details.fold')].map(d => d.id + (d.open ? '(펼쳐짐)' : '')), pageH: document.documentElement.scrollHeight,
        shown: norm(document.querySelector('#ex-out')), first: norm(raw.querySelector('#ex-out')), lead: norm(document.querySelector('#ex-demo')).slice(0, 60),
        // 예시 줄의 곳마다 붙는 GenRank.com 장소 쪽 링크: 화면에 그려진 것과 첫 HTML에 적힌 것 (한글 주소는 같은 꼴로 바꿔 견준다)
        links: gr(document), firstLinks: gr(raw) };
    });
    need(r.y === 0 && !r.was && r.row > 0 && r.row <= r.vh && r.opened && r.goTop > r.row && r.boxTop > r.row, "'받은 AI 답' 줄이 첫 화면 밖이거나 눌러도 칸이 안 나옴: " + JSON.stringify(r));
    need(r.textGo, "글을 쓰기 전인데 '제철 주말 찾기' 단추가 보임");
    need(r.order === 'lead → reply → more', '첫 화면 순서: ' + r.order);
    need(r.folds.length >= 3 && !r.folds.some(x => /펼쳐짐/.test(x)), '접어 두어야 할 구획이 처음부터 펼쳐져 있음: ' + r.folds.join(', '));
    need(r.shown && r.shown.split(' · ').length >= 2 && r.shown === r.first, '예시 줄이 첫 HTML과 다름: ' + r.first + ' / ' + r.shown);
    need(r.links.length === r.shown.split(' · ').length && r.links.every(u => /\/ko-kr\/e\//.test(u)) && JSON.stringify(r.links) === JSON.stringify(r.firstLinks),
      '예시 줄의 곳마다 GenRank.com 장소 링크가 없거나 첫 HTML과 다름: ' + r.firstLinks.join(' ') + ' / ' + r.links.join(' '));
    demoLine = r.shown;
    demoLinks = r.links;
    return `'받은 AI 답에 갈 날짜 달기' 줄 아래 끝 ${r.row}px (화면 ${r.vh}px), 누르면 칸 ${r.boxTop}~${r.boxBottom}px · 순서 ${r.order} · 접어 둔 구획 ${r.folds.length}개(${r.folds.join(', ')}) · 쪽 전체 ${r.pageH}px(화면 ${(r.pageH / r.vh).toFixed(1)}장) · 예시: ${r.shown}`;
  });
  // 이름을 가리고 소리로 고르기(#blind): 고르기 전에는 이름이 없고, 누르면 두 귀가 차례로 들리고, 고르면 두 곳의 이름과 AI 답이 열린다
  const blindTop = await pg.evaluate(() => !!document.querySelector('#blind'));
  if (blindTop) await step('이름을 가리고 고른 뒤 추천 수를 보고 다시 정하기: 첫 화면에 두 귀와 듣기 단추 하나가 보이고, 두 번째 곳이 들리기 전에는 고를 수 없고, ← → 로 고르면 이름은 가린 채 AI 추천 수와 그대로·바꾸기가 나오고, 정하면 이름과 답 원문이 열린다. 몇 번 바꿨는지가 다시 열어도 남고, 다섯 번이 끝나면 결과와 지난번 기록이 나온다', async () => {
    const read = () => pg.evaluate(() => { const b = document.querySelector('#blind'), t = q => (b.querySelector(q) || {}).textContent || '', r = b.querySelector('.bplay').getBoundingClientRect();
      return { names: window.Blind.pairs.flat().map(x => x.n), a: window.Blind.pairs[0].map(x => x.a), shown: document.querySelector('.lead').innerText, ears: [...b.querySelectorAll('.ear')].map(x => ({ d: x.disabled, h: Math.round(x.getBoundingClientRect().height), n: x.querySelector('.ename').textContent, c: x.querySelector('.eyr').textContent, f: x.querySelectorAll('.yr.f').length })),
        go: t('.bplay'), goB: Math.round(r.bottom + scrollY), goH: Math.round(r.height), vh: innerHeight, res: t('.bres'), q: t('.bq'), src: (b.querySelector('.bq a') || {}).href || '', acts: [...b.querySelectorAll('.bacts .btn')].map(x => x.textContent), tally: t('.btally'), say: t('.bsay') }; });
    await pg.evaluate(() => scrollTo(0, 0));
    const a = await read();
    need(a.ears.length === 2 && a.ears.every(x => x.d && x.h >= 100 && x.n === '이름 가림') && a.goH >= 44 && a.goB <= a.vh, '두 귀나 듣기 단추가 첫 화면에 없음: ' + JSON.stringify(a.ears) + ' ' + a.goB);
    need(!a.names.some(n => a.shown.includes(n)), '고르기 전에 이름이 보임');
    await pg.click('.bplay'); await pg.waitForTimeout(2600);
    const m = await read();
    need(m.ears[0].f >= 2 && m.ears[1].f === 0 && m.ears.every(x => x.d) && /^20\d\d년/.test(m.ears[0].n) && /멈추기/.test(m.go) && /왼쪽 귀/.test(m.say) && !m.names.some(n => m.shown.includes(n)), '듣는 동안의 화면이 다름: ' + JSON.stringify(m.ears) + m.say);
    await pg.waitForFunction(() => !document.querySelector('.ear').disabled, null, { timeout: 15000 });
    const k = a.a[0] < a.a[1] ? 0 : 1, key = i => pg.keyboard.press(i ? 'ArrowRight' : 'ArrowLeft'); // 덜 권한 쪽을 고르고, 추천 수를 본 뒤 바꾼다
    await key(k); await pg.waitForTimeout(200);
    const w = await read();
    need(/어느 쪽으로 정할까요/.test(w.res) && w.ears.every((x, i) => !x.d && x.n === '이름 가림' && x.c.includes(a.a[i] + '곳')) && w.acts.length === 2 && /그대로/.test(w.acts[0]) && /바꾸기/.test(w.acts[1]) && !w.tally && !w.names.some(n => w.shown.includes(n)), '추천 수만 보여 주는 화면이 다름: ' + JSON.stringify(w));
    await pg.hover('.ear.chosen'); await pg.waitForTimeout(100); // 마우스를 얹어도 고른 칸의 흰 글자가 묻히지 않아야 한다
    const hv = await pg.evaluate(() => { const c = getComputedStyle(document.querySelector('.ear.chosen')); return [c.color, c.backgroundColor]; });
    need(hv[1] === 'rgb(28, 27, 24)' && hv[0] !== hv[1], '고른 칸에 마우스를 얹으면 글자가 묻힘: ' + hv);
    await key(1 - k); await pg.waitForTimeout(200);
    const e = await read(), n = e.ears.map(x => x.n);
    need(n[0] === e.names[0] && n[1] === e.names[1] && e.res.includes(n[1 - k]) && /바꿔 정했습니다/.test(e.res) && /genrank\.com\/ko-kr\/q\//.test(e.src) && /“.+”/.test(e.q) && /다음 두 곳/.test(e.acts[0]) && /내 달력에 담기/.test(e.acts[1]) && /친구/.test(e.acts[2]) && /1번 중 몇 번.*추천 수 보기 전0번본 뒤1번/.test(e.tally), '정한 뒤의 화면이 다름: ' + JSON.stringify(e));
    const wh = await pg.evaluate(() => ({ when: document.querySelector('.bwhen').textContent, gr: [...document.querySelectorAll('.bopen a')].map(x => decodeURI(x.href)).filter(u => /ko-kr\/e\//.test(u)).length }));
    need(wh.gr === 2 && /가장 잦던 주말은 \d+\//.test(wh.when), '정한 곳의 주말이나 두 곳의 GenRank.com 장소 링크가 없음: ' + JSON.stringify(wh));
    await pg.click('.bacts .btn:nth-child(2)');
    need((await pg.evaluate(() => JSON.parse(localStorage.getItem('weekend-cal')).pin.length)) === 1 && /담았어요/.test(await pg.textContent('.bacts .btn:nth-child(2)')), '정한 곳이 내 달력에 담기지 않음');
    need((await pg.evaluate(() => [...document.querySelectorAll('#months .mine')].length)) === 1, '담은 주말이 새로고침 전의 달력에 보이지 않음');
    await pg.evaluate(() => { localStorage.removeItem('weekend-cal'); document.dispatchEvent(new CustomEvent('pinchange')); });
    const said = (await (await pg.request.get(new URL('said.html', pg.url()).href)).text()).replace(/<[^>]+>/g, '');
    need(said.includes((e.q.match(/“(.+)”/) || [])[1]), '열린 AI 답이 근거 쪽의 원문에 없음: ' + e.q);
    const wav = await pg.evaluate(async () => { const out = []; for (let i = 0; i < 2; i++) for (let s = 0; s < 2; s++) { const x = await Blind.render(i, s), d = x.buffer.getChannelData(0); let q = 0; for (const c of [0, 1]) for (const v of x.buffer.getChannelData(c)) q += v * v; out.push({ rms: Math.sqrt(q / d.length / 2), wav: x.wav, d }); }
      const again = await Blind.render(0, 0); const e = again.buffer.getChannelData(0); // 같은 씨앗이면 같은 소리(브라우저가 울림을 나눠 계산하며 생기는 차이는 소리의 1,000분의 1(-60dB)까지)
      return { same: e.length === out[0].d.length && Math.sqrt(e.reduce((q, v, k) => q + (v - out[0].d[k]) ** 2, 0) / e.reduce((q, v) => q + v * v, 0)) < 1e-3, diff: out[0].wav !== out[1].wav, rms: out.map(x => +x.rms.toFixed(3)) }; });
    need(wav.same && wav.diff && wav.rms.every(x => x > 0.02) && Math.max(...wav.rms) / Math.min(...wav.rms) < 2.5, '소리가 비었거나 두 곳이 같거나 크기가 크게 다름: ' + JSON.stringify(wav.rms));
    await pg.reload({ waitUntil: 'load' }); await pg.waitForTimeout(400);
    const back = await read();
    need(/추천 수 보기 전0번본 뒤1번/.test(back.tally) && back.tally.includes(n[1 - k]) && back.ears[0].n === '이름 가림', '다시 열었을 때 고른 곳이 남아 있지 않음: ' + back.tally);
    need(/눈 감고 두 곳 듣기/.test(back.go), '다시 열면 아직 듣지 않은 짝부터여야 함: ' + back.go);
    // 다섯 번을 다 고르면 결과가, 지난 측정 주의 기록이 있으면 그것과 함께 나온다
    await pg.evaluate(() => { localStorage.setItem('blind-sway-log', JSON.stringify([['2000-01-02', 5, 1, 4]])); for (let i = 1; i < Blind.pairs.length; i++) { const b = document.querySelector('.bnext'); if (b) b.click(); Blind.pick(0); Blind.pick(0); } });
    const end = await read(), all = end.names.length / 2;
    need(new RegExp(all + '번 중 몇 번').test(end.tally) && /더 많이 권한 쪽으로 1번 바꿨고, 4번은 그대로/.test(end.tally) && /지난번\(01\/02 측정\)에는 추천 수를 보기 전 1번, 본 뒤 4번/.test(end.tally) && /추천 수가 많으면 날씨도 좋을까요.+\d+%/.test(end.tally) && /AI와 나의 이중주 듣기.*친구에게 내 성부 보내기/.test(end.tally), '다섯 번 뒤의 결과가 다름: ' + end.tally);
    const sh = await pg.evaluate(async () => { const L = [...document.querySelectorAll('.bsheet .bline')], w = await Blind.renderTune(), d = w.buffer ? w.buffer.getChannelData(0) : null, pic = await Blind.picture();
      return { n: L.length, yr: L.map(x => x.querySelectorAll('.yr').length), sw: L.filter(x => /합쳐짐/.test(x.textContent)).length, gh: L.filter(x => x.querySelector('.gh')).length, split: Blind.pairs.filter((x, i) => i && x[0].a < x[1].a).length + 1, merge: await (async () => { const t = await Blind.renderTune(null, ['0']), b = t.buffer, l = b.getChannelData(0), r = b.getChannelData(1), sr = b.sampleRate, gap = (from, to) => { let q = 0, e = 0; for (let i = from * sr | 0; i < to * sr; i++) { q += (l[i] - r[i]) ** 2; e += (l[i] + r[i]) ** 2; } return Math.sqrt(q / e); }; return [gap(0.1, 1.2), gap(2.0, 2.6)]; })(), wav: w.wav.length, pic: pic.size, demo: document.querySelector('.bdemo').hidden, gr: L.every(x => /ko-kr\/e\//.test(decodeURI(x.querySelector('.src').href))) }; });
    need(sh.n === all && sh.yr.every(x => x === 10 || x === 20) && sh.sw === 1 && sh.gh === sh.split && sh.merge[0] > sh.merge[1] * 1.3 && sh.wav > 1e6 && sh.pic > 20000 && sh.demo && sh.gr, '내 악보가 다름: ' + JSON.stringify(sh));
    await pg.click('.btune'); await pg.waitForTimeout(1500);
    need(await pg.evaluate(() => /멈추기/.test(document.querySelector('.btune').textContent) && document.querySelectorAll('.bsheet .yr.f').length >= 3), '내 악보 듣기가 나아가지 않음');
    await pg.click('.btune');
    // 친구에게서 받은 성부: 내가 다섯 짝을 다 골랐으면 둘의 이중주 단추가, 지난 주의 것이면 그렇다는 말이 나온다
    const code = await pg.evaluate(() => Blind.code()), at = pg.url().split('#')[0];
    need(/^\d{4}-\d\d-\d\d\.[0-3]{5}$/.test(code), '친구에게 보내는 글자가 이상함: ' + code);
    await pg.goto('about:blank'); await pg.goto(at + '#d=' + code); await pg.waitForTimeout(400);
    const pal = await pg.evaluate(() => ({ say: document.querySelector('.bsay').textContent, b: (document.querySelector('.bpal') || {}).textContent, t: document.querySelector('.bsheet').textContent }));
    need(/친구가 고른 다섯 짝/.test(pal.say) && /친구와 나의 이중주 듣기/.test(pal.b) && /친구와는 한 목소리 5줄\./.test(pal.t), '친구와의 이중주가 다름: ' + JSON.stringify(pal));
    await pg.goto('about:blank'); await pg.goto(at + '#d=2000-01-02.00000'); await pg.waitForTimeout(400);
    need(/지난 측정 주/.test(await pg.textContent('.bsay')) && !(await pg.$('.bpal')), '지난 주의 이중주를 가리지 못함');
    await pg.goto('about:blank'); await pg.goto(at); await pg.waitForTimeout(300);
    await pg.evaluate(() => { localStorage.removeItem('blind-sway'); localStorage.removeItem('blind-sway-log'); }); await pg.reload({ waitUntil: 'load' }); await pg.waitForTimeout(400);
    return `${n.join(' 대 ')} (AI ${e.a.join('곳, ')}곳), 추천 수를 본 뒤: ${w.res} → ${e.res} 다섯 번 뒤: ${end.tally.slice(0, 60)}… 소리 크기 ${wav.rms.join('·')}`;
  });
  // 첫 화면의 듣기 줄(#hero.tw): 날짜는 넣는 값(내가 가려는 주말), 결과는 그 주말에 간 열 번 중 몇 번. 수와 동그라미는 HTML 끝 자료(#data.tw)의 기록표에서 센 것과 같아야 한다
  if (await pg.$('details#ten')) await openFold(pg, '#ten');
  await step('첫 화면의 듣기 줄: AI 답 한 문장 아래 결론 한 줄(그 주말에 간 열 번 중 몇 번)과 해마다의 동그라미 열 개, 올해 하나가 보이고, 누를 것은 주말 고르기와 듣기 단추 하나이며, 누르면 한 해씩 켜지고, 끝나면 몇 번이었는지 한 줄, 올해 예보(열한 번째), 같이 갈 사람에게 보내기와 전날 저녁 알림 단추가 남는다', async () => {
    const read = () => pg.evaluate(() => {
      const h = document.querySelector('#hero'), D = JSON.parse(document.getElementById('data').textContent).tw, q = s => h.querySelector(s), go = q('.tplay'), sel = q('#tw-w');
      const g = D.w[sel ? sel.selectedIndex : 0][2], snow = !!D.snow, two = [...Array(10)].map((_, y) => g.substr(y * 16 + 7, 2));
      const want = two.map(t => /n/.test(t) ? '-' : (snow ? /s/.test(t) : t === 'gg') ? '1' : '0').join('');
      return { want, hits: h.getAttribute('data-hits'), em: (q('.vline em') || {}).textContent || '', vline: (q('.vline') || {}).textContent || '', say: (q('.dsay') || {}).textContent || '', snow,
        lamps: [...h.querySelectorAll('.twl button')].map(x => x.className.split(' ')[0]), y11: (q('.twl .y11') || {}).className || '', opts: sel ? sel.options.length : 0, wk: sel ? sel.options[sel.selectedIndex].textContent : '',
        btns: [...h.querySelectorAll('button')].filter(x => !x.closest('.twl') && !x.closest('.dnext')).map(x => x.className), pre: [...h.querySelectorAll('.dnext.brief button')].map(x => ({ t: x.textContent, h: Math.round(x.getBoundingClientRect().height), b: Math.round(x.getBoundingClientRect().bottom + scrollY) })), t11: (q('.tw11') || {}).textContent || '', go: go ? go.textContent : '', goH: go ? Math.round(go.getBoundingClientRect().height) : 0,
        bottom: Math.round(h.getBoundingClientRect().bottom + scrollY), vh: innerHeight, state: h.getAttribute('data-state') || '', quote: (q('.hq') || {}).textContent || '', gr: (q('a.src') || {}).href || '',
        fc: !!D.fc, seen: g.replace(/n/g, '').length, good: (g.match(/[gs]/g) || []).length, playing: window.Hear.playing(), name: D.n, iso: D.w.map(w => w[1]) };
    });
    await pg.evaluate(() => scrollTo(0, 0));
    const a = await read(), k = (a.want.match(/1/g) || []).length;
    need(a.hits === a.want && a.em === k + '번' && a.vline.includes(a.name) && /에\s간/.test(a.vline), '결론 한 줄이 기록표에서 센 값과 다름: ' + a.vline + ' / ' + a.hits + ' / ' + a.want);
    need(a.lamps.length === 10 && a.lamps.every((c, y) => c === (a.want[y] === '1' ? 'on' : a.want[y] === '0' ? 'off' : 'na')) && /y11/.test(a.y11), '해마다의 동그라미가 기록표와 다름: ' + a.lamps.join(' '));
    need(a.btns.length === 1 && /tplay/.test(a.btns[0]) && /듣기/.test(a.go) && a.goH >= 44 && (blindTop || a.bottom <= a.vh), '듣기 단추가 하나가 아니거나 낮거나 첫 화면 밖: ' + a.btns.join(' | ') + ' ' + a.goH + 'px, 아래 끝 ' + a.bottom + 'px');
    // 듣기 전에도 올해(예보)의 한 칸과 보내기·알림 단추가 첫 화면에 보인다: 다 듣지 않아도 다음에 할 일이 있다
    need(/올해/.test(a.t11) && a.pre.length === 2 && /보내기/.test(a.pre[0].t) && /알림/.test(a.pre[1].t) && a.pre.every(x => x.h >= 44 && (blindTop || x.b <= a.vh)), '듣기 전의 올해 칸이나 보내기·알림 단추가 없거나 낮거나 첫 화면 밖: ' + a.t11 + ' ' + JSON.stringify(a.pre));
    need(a.opts >= 8 && /genrank\.com\/ko-kr\/e\//.test(a.gr), '주말 고르기가 없거나 GenRank.com 장소 링크가 없음: ' + a.opts);
    // 듣기 줄의 AI 답 한 문장은 근거 쪽(said.html)의 AI 답 원문에 있다
    if (/“/.test(a.quote)) {
      const q = (a.quote.match(/“([^”…]+)/) || [])[1] || '';
      const src = await (await pg.request.get(new URL('said.html', pg.url()).href)).text();
      need(q.length >= 6 && src.replace(/<[^>]+>/g, '').includes(q), '듣기 줄의 AI 답 인용이 근거 쪽의 답 원문에 없음: ' + q);
    }
    await pg.click('#hero .tplay');
    await pg.waitForFunction(() => /^20\d\d년 /.test(document.querySelector('#hero .dsay').textContent), null, { timeout: 5000 });
    await pg.waitForTimeout(2500);
    const mid = await read(), lit = mid.lamps.filter(c => c !== 'wait').length;
    need(mid.playing && /멈추기/.test(mid.go) && lit >= 1 && lit < 10 && /^20\d\d년 .+: /.test(mid.say), '트는 동안 한 해씩 켜지지 않음: ' + JSON.stringify(mid.lamps) + ' ' + mid.say);
    await pg.waitForFunction(() => document.querySelector('#hero').getAttribute('data-state') === 'done', null, { timeout: 20000 });
    const end = await read();
    need(!end.playing && JSON.stringify(end.lamps) === JSON.stringify(a.lamps) && (k ? end.say.includes(k + '번') : /없었|한 번도/.test(end.say)) && end.say.includes(end.seen + '일 중 ' + end.good + '일'), '끝난 뒤의 한 줄이 기록표와 다름: ' + end.say);
    const after = await pg.evaluate(() => { const h = document.querySelector('#hero'); return { t11: (h.querySelector('.tw11') || {}).textContent || '', q: (h.querySelector('.dq') || {}).textContent || '',
      nx: [...h.querySelectorAll('.dnext button')].map(x => ({ t: x.textContent, h: Math.round(x.getBoundingClientRect().height) })), more: (h.querySelector('.twmore') || {}).textContent || '' }; });
    need(/열한 번째/.test(after.t11) && (!a.fc || /예보/.test(after.t11)), '다 들은 뒤 올해(열한 번째)의 줄이 없음: ' + after.t11);
    need(after.nx.length === 2 && /보내기/.test(after.nx[0].t) && /알림/.test(after.nx[1].t) && after.nx.every(x => x.h >= 44) && /갈래/.test(after.q), '다 들은 뒤 보내기·알림 단추가 없거나 낮음: ' + JSON.stringify(after.nx));
    // 동그라미 하나를 누르면 그 해만 다시 들리고 그 해의 글이 적힌다
    await pg.click('#hero .twl button:nth-child(4)');
    await pg.waitForTimeout(150);
    const one = await read();
    need(/^2018년 /.test(one.say), '동그라미를 눌렀는데 그 해가 적히지 않음: ' + one.say);
    // 다른 주말을 고르면 결론과 동그라미가 그 주말의 기록으로 바뀐다
    await pg.selectOption('#tw-w', { index: 2 });
    await pg.waitForTimeout(150);
    const b = await read(), kb = (b.want.match(/1/g) || []).length;
    need(b.hits === b.want && b.em === kb + '번' && b.vline.includes(b.wk.split(' ')[0]) && b.lamps.every((c, y) => c === (b.want[y] === '1' ? 'on' : b.want[y] === '0' ? 'off' : 'na')) && !b.state, '주말을 바꿨는데 결론이 그 주말의 기록과 다름: ' + b.vline + ' / ' + b.want);
    // 같은 기록표는 같은 소리, 소리 파일은 12초 안팎
    const wav = await pg.evaluate(async () => { const D = JSON.parse(document.getElementById('data').textContent).tw; const x = await window.Hear.renderTen(D.w[0][2], !!D.snow, true), y = await window.Hear.renderTen(D.w[0][2], !!D.snow, true);
      return { same: x.wav === y.wav, sec: x.seconds, peak: x.peak }; });
    need(wav.sec > 11 && wav.sec < 13.5 && wav.peak > 0.05 && wav.peak <= 1, '열 번의 소리 파일이 만들어지지 않음: ' + JSON.stringify(wav));
    // 받은 주소에 주말이 적혀 있으면 그 주말부터 보인다. 처음 주말로 되돌려 둔다
    await pg.selectOption('#tw-w', { index: 0 });
    return `“${a.vline}” (기록표에서 센 값과 같음: ${a.want}) · 동그라미 10개와 올해 · 단추 “${a.go}” 높이 ${a.goH}px, 듣기 줄 아래 끝 ${a.bottom}px(화면 ${a.vh}px) · 고를 수 있는 주말 ${a.opts}개 · 트는 중 “${mid.say}” · 끝난 뒤 “${end.say}” · ${after.t11.slice(0, 60)}… · ${after.q} · “${after.nx[0].t}” ${after.nx[0].h}px, “${after.nx[1].t}” ${after.nx[1].h}px · 동그라미를 누르면 “${one.say}” · ${b.wk}로 바꾸면 “${b.vline}” · 소리 파일 ${wav.sec.toFixed(1)}초`;
  });
  // 두 주말 맞대기(접어 둔 기록 구획의 맨 위, #duo): 맞대는 줄의 두 주말 이름이 가리키는 기록표 두 장을 해마다 마주 세운 그림. 수와 줄은 기록표(160글자)에서 센 것과 같아야 한다
  await step('기록 구획의 두 주말 맞대기: 좋은 날(눈꽃을 맞대는 주에는 눈꽃 볼 날) 수 둘과 10년씩 마주 선 기록표가 보이고, 그 줄의 단추는 맞대어 듣기 하나이고, 누르면 한 해씩 번갈아 줄이 켜지며 수가 올라가고, 끝나면 몇 해가 더 좋았는지 한 줄과 그 주말을 달력에 담는 단추가 남는다', async () => {
    const read = () => pg.evaluate(() => {
      const h = document.querySelector('#duo'), t = [...h.querySelectorAll('[data-hear-for]')].map(x => document.getElementById(x.getAttribute('data-hear-for')).getAttribute('data-hear'));
      const good = x => (x.match(/[gs]/g) || []).length, q = s => h.querySelector(s), go = q('.dplay');
      return { want: t.map(good), seen: t.map(x => x.replace(/n/g, '').length), l: +(q('.dn') || {}).textContent, r: +(q('.up') || {}).textContent, what: /s/.test(t.join('')) ? '눈꽃 볼 날' : '좋은 날', say: (q('.dsay') || {}).textContent || '',
        lines: [...h.querySelectorAll('svg.dg')].map(s => s.querySelectorAll('.dr').length), lit: [...h.querySelectorAll('svg.dg')].map(s => [...s.querySelectorAll('.dr')].filter(g => g.style.opacity !== '0.2').length),
        btns: [...h.querySelectorAll('button')].map(x => x.className), years: [...h.querySelectorAll('.dyr i')].map(x => x.textContent), go: go ? go.textContent : '', goH: go ? Math.round(go.getBoundingClientRect().height) : 0, bottom: Math.round(h.getBoundingClientRect().bottom), vh: innerHeight,
        wins: (() => { let w = 0; for (let y = 0; y < 10; y++) if (good(t[1].slice(y * 16, y * 16 + 16)) > good(t[0].slice(y * 16, y * 16 + 16))) w++; return w; })(), playing: window.Hear.playing() };
    });
    await pg.evaluate(() => { document.getElementById('more').open = document.getElementById('record').open = true; document.querySelector('#duo').scrollIntoView({ block: 'start' }); });
    await pg.waitForTimeout(200);
    const a = await read();
    need(a.l === a.want[0] && a.r === a.want[1], '맞대기의 좋은 날 수가 기록표와 다름: ' + a.l + ' : ' + a.r + ' / ' + a.want.join(' : '));
    need(a.lines.length === 2 && a.lines.every(n => n === 10) && a.years.length === 10 && a.years[0] === '2015', '맞대기 기록표가 10년씩 두 장이 아님: ' + JSON.stringify(a.lines));
    need(/맞대어 듣기/.test(a.go) && a.goH >= 44, '맞대어 듣기 단추가 없거나 낮음: ' + a.go + ' ' + a.goH + 'px');
    need(a.btns.length === 1 && /dplay/.test(a.btns[0]), '듣기 줄의 단추가 맞대어 듣기 하나가 아님: ' + a.btns.join(' | '));
    await pg.click('#duo .dplay');
    await pg.waitForFunction(() => /^20\d\d년 /.test(document.querySelector('#duo .dsay').textContent), null, { timeout: 5000 });
    await pg.waitForTimeout(2500);
    const mid = await read();
    need(mid.playing && /멈추기/.test(mid.go) && mid.l <= a.l && mid.r <= a.r && mid.l + mid.r < a.l + a.r && mid.lit[0] >= 1 && mid.lit[0] < 10 && mid.lit[0] - mid.lit[1] >= 0 && mid.lit[0] - mid.lit[1] <= 1, '트는 동안 줄과 수가 번갈아 올라가지 않음: ' + JSON.stringify(mid));
    await pg.waitForFunction(() => /더 많았습니다/.test(document.querySelector('#duo .dsay').textContent), null, { timeout: 20000 });
    const end = await read();
    const said = end.wins === 10 ? '10년 모두' : '10년 가운데 ' + end.wins + '년은';
    need(!end.playing && end.l === a.l && end.r === a.r && end.lit.every(n => n === 10) && end.say.includes(said) && end.say.includes(end.seen[0] + '일 중 ' + a.l + '일 대 ' + end.seen[1] + '일 중 ' + a.r + '일'), '끝난 뒤의 한 줄이 기록표와 다름: ' + end.say);
    // 다 들은 뒤에는 다음에 할 일이 바로 아래에 있다: 그 주말을 달력에 담는 단추와 들은 소리를 보내는 단추(높이 44px 이상)
    const nx = await pg.evaluate(() => [...document.querySelectorAll('#duo .dnext button')].map(x => ({ t: x.textContent, h: Math.round(x.getBoundingClientRect().height), pin: x.classList.contains('hearpin') })));
    need(nx.length === 2 && nx[0].pin && /달력에 담기/.test(nx[0].t) && /소리 파일/.test(nx[1].t) && nx.every(x => x.h >= 44), '맞대어 들은 뒤 담기·보내기 단추가 없거나 낮음: ' + JSON.stringify(nx));
    // 다 들은 뒤에는 두 주말의 이름이 한쪽씩 듣는 단추로 바뀐다 (높이 44px 이상)
    const solo = await pg.evaluate(() => [...document.querySelectorAll('#duo > button[data-hear-for], #duo .vl button[data-hear-for]')].map(x => ({ t: x.textContent.replace(/\s+/g, ' '), h: Math.round(x.getBoundingClientRect().height) })));
    need(solo.length === 2 && solo.every(x => /^▶ /.test(x.t) && x.h >= 44), '맞대어 들은 뒤 한쪽씩 듣는 단추가 없거나 낮음: ' + JSON.stringify(solo));
    // 맞대기 기록표의 칸을 훑으면 그날의 소리와 판정이 적힌다 (오른쪽 장, 셋째 해의 열째 날)
    const cell = await pg.evaluate(() => { const s = document.querySelectorAll('#duo svg.dg')[1]; s.scrollIntoView({ block: 'center' }); const b = s.getBoundingClientRect(); return { x: b.left + b.width * 9.5 / 16, y: b.top + b.height * 2.5 / 10 }; });
    await pg.mouse.move(cell.x, cell.y); await pg.mouse.down(); await pg.mouse.move(cell.x + 1, cell.y); await pg.mouse.up();
    await pg.waitForTimeout(150);
    const touch = await read();
    need(/^2017년 .+ 무렵, .+: .+ \(.+\)$/.test(touch.say), '맞대기 칸을 훑었는데 그날이 적히지 않음: ' + touch.say);
    return `${a.what} ${a.l} : ${a.r} (기록표에서 센 값과 같음) · 기록표 10년씩 두 장 · 단추 “${a.go}” 높이 ${a.goH}px · 트는 중 “${mid.say}” ${mid.l} : ${mid.r} · 끝난 뒤 “${end.say}” · 이어서 “${nx[0].t}” ${nx[0].h}px, “${nx[1].t}” ${nx[1].h}px, 한쪽씩 듣는 단추 “${solo[0].t}” “${solo[1].t}” · 칸을 훑으면 “${touch.say}”`;
  });
  // 10년을 소리로 듣기: 맞대는 줄에서 맞대어 다 들은 뒤 한쪽씩 듣는 단추. 누르면 해마다 막대와 글자가 차례로 지나가고(소리를 못 내는 기기에서도), 끝나면 그 기록표의 날 수를 센 한 줄이 남는다
  await step('맞대어 다 들은 뒤 한쪽씩 듣는 단추를 누르면 그 주말의 지난 10년이 한 해씩 지나가고, 끝나면 날 수를 센 한 줄이 남는다', async () => {
    const r0 = await pg.evaluate(() => {
      const h = document.querySelector('#duo'), bs = [...h.querySelectorAll('button[data-hear-for]')], b = h.getBoundingClientRect();
      return { bottom: Math.round(b.bottom), vh: innerHeight, labels: bs.map(x => x.textContent), refs: bs.map(x => { const s = document.getElementById(x.getAttribute('data-hear-for')); return s ? s.getAttribute('data-hear') : ''; }),
        gr: h.querySelector('a.src').href, ids: bs.map(x => x.getAttribute('data-hear-for')), quote: (h.querySelector('.hq') || {}).textContent || '' };
    });
    need(r0.refs.length === 2 && r0.refs.every(x => /^[grwchnsx]{160}$/.test(x)) && r0.refs[0] !== r0.refs[1], '한쪽씩 듣는 단추 둘의 기록표가 없거나 같음');
    need(/genrank\.com\/ko-kr\/e\//.test(r0.gr), '맞대는 줄에 GenRank.com 장소 링크가 없음');
    // 듣기 줄에 AI 답 한 문장이 있으면: 그 문장이 근거 쪽(said.html)의 AI 답 원문에 있고, 말한 철을 맞대는 주에는 첫 단추가 그 문장이 말한 철이다
    if (/“/.test(r0.quote)) {
      const q = (r0.quote.match(/“([^”…]+)/) || [])[1] || '';
      const src = await (await pg.request.get(new URL('said.html', pg.url()).href)).text();
      need(q.length >= 6 && src.replace(/<[^>]+>/g, '').includes(q), '듣기 줄의 AI 답 인용이 근거 쪽의 답 원문에 없음: ' + q);
      // 말한 철과 기록이 벌어진 문장이 없는 주에는 그 곳을 소개한 문장을 적고 이맘때와 제철을 맞댄다(단추가 hr-now). 그때는 철을 보지 않는다
      if (r0.ids[0] === 'hs-said') need(/AI가 말한 (봄|여름|가을|겨울|단풍철)/.test(r0.labels[0]) && r0.quote.includes((r0.labels[0].match(/AI가 말한 (\S+)/) || [])[1].replace('철', '')), '첫 단추가 인용한 문장의 철이 아님: ' + r0.labels[0] + ' / ' + r0.quote);
    }
    const [idA, idB] = r0.ids, btnA = `#duo button[data-hear-for="${idA}"]`, btnB = `#duo button[data-hear-for="${idB}"]`;
    await pg.click(btnB);
    await pg.waitForFunction(() => /^20\d\d년 /.test((document.querySelector('#duo + .hearviz .hearcap') || {}).textContent || ''), null, { timeout: 5000 });
    const mid = await pg.evaluate(sel => ({ cap: document.querySelector('#duo + .hearviz .hearcap').textContent, bars: document.querySelectorAll('#duo + .hearviz .hb').length,
      on: document.querySelectorAll('#duo + .hearviz .hb.on').length, btn: document.querySelector(sel).textContent, playing: window.Hear.playing() }), btnB);
    need(mid.bars === 10 && mid.on === 1 && mid.playing && /멈추기/.test(mid.btn), '트는 동안 막대 10개 중 하나가 켜지지 않음: ' + JSON.stringify(mid));
    // 다른 단추를 누르면 앞의 것은 멈추고 그것이 튼다. 다시 누르면 멈춘다
    await pg.click(btnA);
    await pg.waitForTimeout(300);
    const sw = await pg.evaluate(() => [...document.querySelectorAll('#duo button[data-hear-for]')].map(x => x.textContent));
    need(/멈추기/.test(sw[0]) && !/멈추기/.test(sw[1]), '다른 단추를 눌렀는데 앞의 것이 멈추지 않음: ' + sw.join(' | '));
    await pg.click(btnA);
    need(!(await pg.evaluate(() => window.Hear.playing())), '다시 눌렀는데 멈추지 않음');
    // 끝까지 듣는다 (10년 × 1.15초)
    await pg.click(btnB);
    await pg.waitForFunction(() => (document.querySelector('#duo + .hearviz') || { getAttribute() {} }).getAttribute('data-state') === 'done', null, { timeout: 20000 });
    const end = await pg.evaluate(id => { const t = document.getElementById(id).getAttribute('data-hear'); return { cap: document.querySelector('#duo + .hearviz .hearcap').textContent, good: (t.match(/[gs]/g) || []).length, snow: /s|x/.test(t) && !/g/.test(t), seen: t.replace(/n/g, '').length, playing: window.Hear.playing(),
      keep: (document.querySelector('#duo + .hearviz .hearkeep') || {}).textContent || '' }; }, idB);
    need(/소리 파일/.test(end.keep), '다 들은 뒤 소리 파일로 보내기·저장 단추가 없음');
    need(!end.playing && end.cap.includes('기록이 있는 ' + end.seen + '일') && end.cap.includes((end.snow ? '맑은 종(눈꽃 날) ' : '새소리(좋은 날) ') + end.good + '일'), '끝난 뒤의 한 줄이 기록표와 다름: ' + end.cap);
    // 다 들은 뒤(보내기 단추가 붙은 뒤) 다시 눌러도 해마다 글자가 바뀌고, 끝나면 같은 한 줄로 돌아온다
    await pg.click(btnB);
    await pg.waitForFunction(() => /^20\d\d년 /.test((document.querySelector('#duo + .hearviz .hearcap') || {}).textContent || ''), null, { timeout: 5000 });
    await pg.waitForFunction(() => (document.querySelector('#duo + .hearviz') || { getAttribute() {} }).getAttribute('data-state') === 'done', null, { timeout: 20000 });
    const again = await pg.evaluate(() => document.querySelector('#duo + .hearviz .hearcap').textContent);
    need(again === end.cap, '다시 들은 뒤의 한 줄이 처음과 다름: ' + again);
    // 같은 기록표는 늘 같은 소리: 화면 밖에서 두 번 만들어 견준다 (녹음 파일이 아니라 기록표에서 만든 소리)
    const wav = await pg.evaluate(async ([ia, ib]) => { const t = document.getElementById(ib).getAttribute('data-hear'), n = document.getElementById(ia).getAttribute('data-hear');
      const a = await window.Hear.render(t), b = await window.Hear.render(t), c = await window.Hear.render(n);
      // 표본 값의 가장 큰 차이(16비트 눈금): 같은 기록표를 두 번 만들면 반올림 한 눈금 안에서 같고, 다른 기록표와는 크게 다르다
      const pcm = w => { const s = atob(w), o = new Int16Array((s.length - 44) / 2); for (let i = 0; i < o.length; i++) o[i] = (s.charCodeAt(44 + i * 2) | (s.charCodeAt(45 + i * 2) << 8)) << 16 >> 16; return o; };
      const gap = (x, y) => { let m = 0; for (let i = 0; i < x.length; i++) { const d = Math.abs(x[i] - y[i]); if (d > m) m = d; } return m; };
      const A = pcm(a.wav), B = pcm(b.wav), C = pcm(c.wav);
      return { same: gap(A, B), other: gap(A, C), seconds: a.seconds, peak: Math.max(a.peak, c.peak), kb: Math.round(a.wav.length * 3 / 4 / 1024) }; }, [idA, idB]);
    need(wav.same <= 2 && wav.other > 1000 && wav.peak > 0.1 && wav.peak <= 1, '소리가 기록표대로 만들어지지 않음: ' + JSON.stringify(wav));
    return `${r0.quote ? r0.quote.trim() + ' · ' : ''}단추 ${r0.labels.join(' / ')} · 트는 중 “${mid.cap}” · 끝난 뒤 “${end.cap}” · 소리 ${wav.seconds}초, 같은 기록표는 같은 소리(두 번 만들어 표본 차이 ${wav.same} 눈금, 다른 단추의 기록표와는 ${wav.other} 눈금), 가장 큰 진폭 ${wav.peak.toFixed(2)}`;
  });
  await step('다 들은 막대를 손가락으로 훑으면 그 해만 다시 들리고, 기록표의 칸을 훑으면 그날의 소리와 판정이 적힌다', async () => {
    const hint = await pg.evaluate(() => (document.querySelector('#duo + .hearviz .hearhand') || {}).textContent || '');
    need(/훑으면/.test(hint), '다 들은 뒤 훑어 듣는다는 안내가 없음');
    const drag = async (sel, fx, fy, n) => {
      const r = await pg.evaluate(s => { const x = document.querySelector(s); x.scrollIntoView({ block: 'center' }); const b = x.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; }, sel);
      const seen = [];
      await pg.mouse.move(r.x + r.w * 0.5 / n, r.y + r.h * fy); await pg.mouse.down();
      for (const i of fx) { await pg.mouse.move(r.x + r.w * (i + 0.5) / n, r.y + r.h * fy); await pg.waitForTimeout(80); seen.push(await pg.evaluate(() => document.querySelector('#duo + .hearviz .hearcap').textContent)); }
      await pg.mouse.up();
      return seen;
    };
    const years = await drag('#duo + .hearviz .hearbars', [0, 4, 9], 0.4, 10);
    need(/^2015년 /.test(years[0]) && /^2019년 /.test(years[1]) && /^2024년 /.test(years[2]), '막대를 훑어도 그 해가 나오지 않음: ' + JSON.stringify(years));
    const made = await pg.evaluate(async () => { const b = document.querySelector('figure.rec [data-hear]'); const t = b.getAttribute('data-hear'); const r = await window.Hear.renderDays(t.slice(0, 16), 0.2);
      const svg = b.closest('figure').querySelector('svg.recg'); window.Hear.cellOnce(svg, 2, 7);
      const pair = b.closest('.rec2'), v = pair ? pair.nextElementSibling : b.closest('figure').querySelector('.hearviz');
      return { sec: r.seconds, peak: r.peak, cap: v.querySelector('.hearcap').textContent, ch: t.charAt(2 * 16 + 7), mark: !!svg.querySelector('.hd') }; });
    need(/^2017년 그 주말 토요일: /.test(made.cap) && made.mark, '기록표 칸을 훑어도 그날이 적히지 않음: ' + JSON.stringify(made));
    need(made.peak <= 1 && made.sec > 3, '칸 소리가 만들어지지 않음: ' + JSON.stringify(made));
    await pg.evaluate(() => { document.getElementById('record').open = false; scrollTo(0, 0); });
    return `막대 훑기 “${years[0]}” → “${years[2]}” · 칸 훑기 “${made.cap}” · 한 줄 16칸 소리 ${made.sec.toFixed(1)}초`;
  });
  // 견본 답안지(고친 캡처의 윗부분)는 근거 구획에 실제 결과와 같은 규칙으로 그려져 있다
  await step('근거 구획을 펼치면 견본 답안지가 단추를 누르지 않아도 그려져 있고, 맨 위 총평이 같은 답을 실제로 돌린 결과와 같다', async () => {
    await openFold(pg, '#why');
    await pg.waitForFunction(() => { const f = document.querySelector('#sample'); return f && (f.hidden || f.getAttribute('data-ready')); }, null, { timeout: 10000 });
    const r = await pg.evaluate(() => {
      const f = document.querySelector('#sample'), c = document.querySelector('#sample-canvas'), b = c.getBoundingClientRect(), W = window.WD, ex = W.D.ex;
      W.askCtx = ex.q || ''; const top = W.capMarks(ex.t).top; W.askCtx = '';
      // 빨간 펜 화소: 손글씨가 실제로 그려졌는지 센다
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let red = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] > 170 && d[i + 1] < 90 && d[i + 2] < 80) red++;
      return { hidden: f.hidden, ready: f.getAttribute('data-ready'), mark: top && top.mark, line: top && top.line, label: c.getAttribute('aria-label') || '',
        top: Math.round(b.top + scrollY), w: Math.round(b.width), h: Math.round(b.height), red, vh: innerHeight };
    });
    need(!r.hidden && r.ready, '견본 답안지가 그려지지 않음');
    need(r.ready === r.mark && r.label.includes(r.line), '견본의 총평이 실제 결과와 다름: ' + r.ready + ' / ' + r.mark + ' / ' + r.line);
    need(r.red > 800, '견본에 빨간 펜 자국이 없음: ' + r.red);
    return `위에서 ${r.top}px(화면 ${r.vh}px)에 ${r.w}×${r.h}px · “${r.mark}” · ${r.line} · 빨간 펜 화소 ${r.red}개`;
  });
  await step('접어 둔 구획은 제목 줄을 누르면 펼쳐지고, 메뉴나 주소의 #이름으로 오면 스스로 펼쳐져 그 자리가 보인다', async () => {
    const state = sel => pg.$eval(sel, d => d.open);
    await pg.click('#now > summary');
    need(await state('#now') && await pg.isVisible('#now .feed'), '제목 줄을 눌러도 안 펼쳐짐');
    await pg.click('#now > summary');
    need(!(await state('#now')), '다시 눌러도 안 접힘');
    await Promise.all([pg.waitForFunction(() => document.getElementById('cal').open, null, { timeout: 8000 }), pg.click('.mast nav a[href$="#cal"]')]);
    const calTop = await pg.$eval('#cal', d => Math.round(d.getBoundingClientRect().top));
    need(await pg.isVisible('#months') && calTop >= 0 && calTop < 300, "메뉴의 '여행 달력'을 눌렀는데 달력이 화면에 없음 (위에서 " + calTop + 'px)');
    let leaveTop = null;
    if (await pg.$('#leave')) {
      await pg.goto('about:blank');
      await pg.goto(new URL('#leave', base).href, { waitUntil: 'load' });
      await pg.waitForTimeout(300);
      leaveTop = await pg.$eval('#leave', h => Math.round(h.getBoundingClientRect().top));
      need(await state('#holidays') && await pg.isVisible('#leave') && leaveTop >= 0 && leaveTop < 300, '주소에 #leave 를 달고 열었는데 연차 계획표가 화면에 없음 (위에서 ' + leaveTop + 'px)');
      need(!(await state('#cal')), '가리키지 않은 구획까지 펼쳐짐');
    }
    await pg.goto(base, { waitUntil: 'load' });
    return "제목 줄로 펼치고 접기 · 메뉴 '여행 달력' → 달력이 위에서 " + calTop + 'px' + (leaveTop === null ? '' : ' · #leave 로 열면 연차 계획표가 위에서 ' + leaveTop + 'px');
  });
  await step("글을 쓰면 '제철 주말 찾기' 단추가 나오고, 칸을 비우고 누르면 안내", async () => {
    await openFold(pg, '#reply');
    await pg.fill('#ans', '가');
    need(await pg.isVisible('#ans-go'), "글을 써도 '제철 주말 찾기' 단추가 안 나옴");
    await pg.fill('#ans', '');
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
  await step('AI 답을 붙여 넣으면 장소마다 이번 주말에 간 열 번 중 몇 번인지와 제철 주말이 붙는다', async () => {
    const ex = await pg.evaluate(() => JSON.parse(document.getElementById('data').textContent).ex);
    need(ex && ex.t, '예시로 쓸 AI 답이 없음');
    await pg.fill('#ans', ex.t);
    await pg.click('#ans-go');
    const found = await pg.$$eval('#ans-list li', ls => ls.map(li => ({ row: li.querySelector('.pname').textContent + ' ' + ((li.querySelector('.when b') || {}).textContent || '실내'),
      ten: li.querySelector('.pname').textContent + ' ' + ((li.querySelector('.tenk b') || li.querySelector('.when b') || {}).textContent || ''), tenText: (li.querySelector('.tenk') || {}).textContent || '',
      ai: (li.querySelector('.ct .src') || {}).textContent || '', gr: (li.querySelector('.ct .src') || {}).href || '' })));
    const rows = found.map(x => x.row);
    need(rows.length >= 1, '찾은 곳 0');
    // 첫 화면의 예시 한 줄은 여기서 나온 결과(야외 여행지 앞의 두세 곳)와 같아야 하고, 결과가 나오면 접힌다.
    // 예시 줄은 곳마다 날짜 뒤에 "AI n/6"(GenRank.com 의 그 장소 쪽 링크)을 단다: 결과 목록의 같은 곳 숫자·주소와 같아야 한다
    const outdoor = found.filter(x => !/ 실내$/.test(x.row)).slice(0, demoLine.split(' · ').length);
    // 예시 줄의 곳마다 붙는 것은 수(이번 주말에 간 열 번 중 몇 번)다: 결과 목록의 같은 곳 첫 줄(.tenk)의 수와 같아야 한다
    const want = outdoor.map(x => x.ten + ' ' + x.ai).join(' · ');
    need(demoLine.replace(/ 눈꽃 /g, ' ') === want, '예시 줄과 실제 결과가 다름: ' + demoLine + ' / ' + want);
    need(outdoor.every(x => /에 간 열 번 중 \d+번/.test(x.tenText)), '결과 목록의 곳마다 "그 주말에 간 열 번 중 몇 번" 줄이 없음: ' + outdoor.map(x => x.tenText).join(' / '));
    need(JSON.stringify(demoLinks) === JSON.stringify(outdoor.map(x => x.gr)), '예시 줄의 GenRank.com 장소 링크가 결과 목록과 다름: ' + demoLinks.join(' ') + ' / ' + outdoor.map(x => x.gr).join(' '));
    need(await pg.$eval('#ex-demo', x => x.hidden), '결과가 나왔는데 예시 줄이 남아 있음');
    return found.map(x => x.tenText ? x.row + ' (' + x.tenText.replace(/ \(.*$/, '') + ')' : x.row).join(', ');
  });
  await step('붙여 넣은 답이 날짜가 끼워진 채 그대로 돌아오고, 그 글과 AI에게 되물을 문장을 복사한다', async () => {
    const ex = await pg.evaluate(() => JSON.parse(document.getElementById('data').textContent).ex);
    const r = await pg.evaluate(() => {
      const t = document.querySelector('#ans-text');
      return { hidden: document.querySelector('#ans-anno').hidden, text: t.textContent, ins: [...t.querySelectorAll('.ins')].map(b => b.textContent),
        rows: [...document.querySelectorAll('#ans-list li')].map(li => [li.querySelector('.pname').textContent, (li.querySelector('.when b') || {}).textContent || '']) };
    });
    need(!r.hidden && r.ins.length >= 1 && r.ins.length === r.rows.length, '끼운 날짜 ' + r.ins.length + '개, 목록 ' + r.rows.length + '곳');
    // 끼운 것만 빼면 붙여 넣은 글과 한 글자도 다르지 않다
    let plain = r.text;
    r.ins.forEach(x => { plain = plain.replace(x, ''); });
    need(plain === ex.t, '끼운 날짜를 빼면 붙여 넣은 글과 달라짐');
    // 아래 목록과 같은 날짜가 글 안에 끼워져 있다
    r.rows.forEach(([name, d]) => { if (d) need(r.text.includes('제철 ' + d + ')'), name + '의 날짜 ' + d + '가 글에 없음'); });
    // 이 답만의 한 줄: 제철이 주말 몇 번으로 갈리는지. 주말마다 센 곳 수를 더하면 날짜가 붙은 곳 수와 같다
    const sum = await pg.textContent('#ans-sum');
    const dated = r.rows.filter(x => x[1]).length;
    if (dated >= 2) {
      const parts = [...sum.matchAll(/(\d{1,2}\/\d{1,2}–[\d/]+) (\d+)곳/g)];
      const same = /모두 같은 주말/.test(sum);
      need(same || parts.reduce((n, m) => n + +m[2], 0) === dated, '한 줄 요약의 곳 수가 다름: ' + sum);
      need(same || new Set(r.rows.filter(x => x[1]).map(x => x[1])).size === parts.length, '한 줄 요약의 주말 수가 다름: ' + sum);
    }
    // 찾은 곳마다 이름 옆에 AI 추천 수가 GenRank.com 링크로 붙고, 둘째 줄이 그 수를 센 것과 맞는다
    const ai = await pg.evaluate(() => ({ line: document.querySelector('#ans-ai').textContent,
      badges: [...document.querySelectorAll('#ans-list li')].map(li => { const b = li.querySelector('.ct .src'); return b ? [b.textContent, b.href] : null; }) }));
    need(ai.badges.every(b => b && /^AI \d+\/\d+$/.test(b[0]) && b[1].startsWith('https://www.genrank.com/ko-kr/e/')), '찾은 곳에 GenRank.com 링크가 없음');
    if (ai.badges.length >= 2 && ai.badges.length < 15) {
      const full = ai.badges.filter(b => { const m = b[0].match(/(\d+)\/(\d+)/); return m[1] === m[2]; }).length;
      const m = ai.line.match(/모두 추천한 곳은 (\d+)곳/);
      need(m ? +m[1] === full : full === 0 && /모두 추천한 곳은 없/.test(ai.line), 'AI 추천 수 한 줄이 목록과 다름: ' + ai.line);
      need(ai.line.startsWith('이 ' + ai.badges.length + '곳 가운데') && /GenRank\.com \d+\/\d+ 주 측정/.test(ai.line), 'AI 추천 수 한 줄의 꼴이 다름: ' + ai.line);
    }
    // 복사: 클립보드로 넘기는 글을 받아 본다
    await pg.evaluate(() => { window.__copied = []; navigator.clipboard.writeText = t => { window.__copied.push(t); return Promise.resolve(); }; });
    await pg.click('#ans-copy');
    await pg.waitForFunction(() => document.querySelector('#ans-copy').textContent === '복사했어요', null, { timeout: 3000 });
    await pg.click('#ans-ask');
    await pg.waitForFunction(() => document.querySelector('#ans-ask').textContent === '복사했어요', null, { timeout: 3000 });
    const [copied, ask] = await pg.evaluate(() => window.__copied);
    need(copied.startsWith(r.text.trim()) && /제철 = 지난 10년 날씨 기록/.test(copied), '복사한 글이 화면과 다름: ' + String(copied).slice(0, 80));
    need(/일정을 짜 줘/.test(ask) && r.rows.filter(x => x[1]).every(([n, d]) => ask.includes(n + ' ' + d)), 'AI에게 되물을 문장에 날짜가 빠짐: ' + String(ask).slice(0, 80));
    // 이름에 꼬리가 붙어도('제주도', '강릉시') 낱말을 끊지 않고 그 뒤에 날짜를 끼운다. 단추를 누르지 않고 붙여 넣기만 해도 결과가 나온다. 끝나면 예시 답으로 되돌린다
    const has = await pg.evaluate(() => { const ns = JSON.parse(document.getElementById('data').textContent).places.map(p => p.n); return ns.includes('제주') && ns.includes('강릉'); });
    if (has) {
      await pg.fill('#ans', '제주도와 강릉시 여행');
      await pg.$eval('#ans', b => b.dispatchEvent(new Event('paste', { bubbles: true })));
      await pg.waitForFunction(() => document.querySelectorAll('#ans-text .ins').length === 2, null, { timeout: 3000 });
      const before = await pg.$$eval('#ans-text .ins', a => a.map(x => (x.previousSibling ? x.previousSibling.textContent : '').slice(-3)));
      need(before[0] === '제주도' && before[1] === '강릉시', '날짜가 낱말 가운데에 끼워짐: ' + before.join(' / '));
      // AI가 철만 말한 문장: 그 철 안에서 좋은 날이 가장 많았던 주말을 한 해의 제철 앞에 함께 붙인다. '제주나'의 '나'는 조사로 읽는다
      await pg.fill('#ans', '봄에는 제주나 강릉이 좋아요');
      await pg.$eval('#ans', b => b.dispatchEvent(new Event('paste', { bubbles: true })));
      await pg.waitForFunction(() => document.querySelector('#ans-text').textContent.startsWith('봄에는') && document.querySelectorAll('#ans-text .ins').length === 2, null, { timeout: 3000 });
      const sp = await pg.evaluate(() => ({ ins: [...document.querySelectorAll('#ans-text .ins')].map(x => x.textContent),
        said: [...document.querySelectorAll('#ans-list .cwhy')].filter(x => /^AI가 말한 봄에 간다면 \d+\/\d+/.test(x.textContent)).length }));
      need(sp.ins.every(x => /^\((봄엔 \d+\/\d+–[\d/]+, )?제철 \d+\/\d+–[\d/]+\)$/.test(x)), '철을 말한 문장에 붙은 날짜가 이상함: ' + sp.ins.join(' '));
      need(sp.ins.filter(x => x.startsWith('(봄엔 ')).length === sp.said, '글에 끼운 봄 날짜와 목록의 봄 줄 수가 다름: ' + sp.ins.join(' ') + ' / ' + sp.said);
      await pg.fill('#ans', ex.t);
      await pg.click('#ans-go');
      await pg.waitForFunction(n => document.querySelectorAll('#ans-list li').length === n, r.rows.length, { timeout: 3000 });
    }
    return r.text.replace(/\s+/g, ' ').slice(0, 90) + '… / ' + sum + ' / 되물을 문장: ' + ask.split('\n')[1];
  });
  await step('달력에 담으면 그 달에 들어가고 새로 열어도 남는다', async () => {
    const btn = await pg.$('#ans-list .cact button');
    need(btn, '담기 버튼 없음');
    const pinned = await pg.$eval('#ans-list li:has(.cact button) .pname', a => a.textContent);
    await btn.click();
    need((await pg.$$eval('#months .mine', x => x.length)) === 1, '달력에 안 들어감');
    // 달력은 접혀 있다: 담은 자리 옆 '내 달력 보기'를 누르면 펼쳐져 담은 달이 보인다
    await pg.click('#ans-list .cact a[href="#cal"]');
    need(await pg.$eval('#cal', d => d.open) && await pg.isVisible('#months .mine'), "'내 달력 보기'를 눌러도 담은 달이 안 보임");
    await pg.reload({ waitUntil: 'load' });
    await openFold(pg, '#cal');
    const mine = await pg.$$eval('#months li.cm:has(.mine) .pname', a => a.map(x => x.textContent));
    need(mine.includes(pinned), '새로 열자 사라짐: ' + mine);
    await pg.click('#months li.cm:has(.mine) .cact button');
    need((await pg.$$eval('#months .mine', x => x.length)) === 0, '빼기가 안 됨');
    return pinned;
  });
  await step('다른 곳으로 바꾸고 되돌린다', async () => {
    await openFold(pg, '#cal');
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
    await openFold(pg, '#cal');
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
    need(await other.$eval('#cal', d => d.open) && await other.isVisible('#cal-msg'), '받은 달력이 접힌 채로 열림');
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
    await openFold(pg, '#cal');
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
    await openFold(pg, '#now');
    await pg.click('#now .more a');
    await pg.waitForURL(/weekend\.html/, { timeout: 5000 });
    need((await pg.$$('#good li')).length > 0, '이번 주말 판이 비어 있음');
    return '제철 소식 ' + n + '줄';
  });
  // ---------------------------------------------------------------- 다시 올 이유
  const fresh = async () => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    const p = await c.newPage();
    await p.route(/tile\.openstreetmap\.org/, r => r.abort());
    return [c, p];
  };
  await step('다음 판까지 남은 날을 오늘(한국 시간) 기준으로 센다', async () => {
    await pg.goto(base, { waitUntil: 'load' });
    const r = await pg.evaluate(() => {
      const ne = document.getElementById('next-ed'), today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
      const left = Math.round((Date.parse(ne.getAttribute('data-date') + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / 864e5);
      return { text: ne.textContent.trim(), dday: document.getElementById('dday').textContent, left };
    });
    need(r.dday === (r.left > 0 ? 'D-' + r.left : r.left === 0 ? '오늘 아침' : '새로 고치면 새 판'), JSON.stringify(r));
    return '다음 판 ' + r.text;
  });
  await step('다시 온 사람에게는 맨 위에서 지난 방문 뒤 달라진 것과 담아 둔 곳을 먼저 알린다', async () => {
    // 제철 주말 하나를 담아 두고, 한 주 전에 다녀간 기록(지난 판, 지난 측정 주, 그때 본 제철 소식)을 넣은 뒤 새 방문으로 연다
    const [octx, p2] = await fresh();
    await p2.goto(base, { waitUntil: 'load' });
    await openFold(p2, '#reply');
    await p2.click('#ans-ex');
    const btn = await p2.$('#ans-list .cact button');
    if (btn) await btn.click();
    const pins = await p2.evaluate(() => {
      const D = JSON.parse(document.getElementById('data').textContent);
      const back = iso => new Date(Date.parse(iso + 'T00:00:00Z') - 7 * 864e5).toISOString().slice(0, 10);
      localStorage.setItem('weekend-seen', JSON.stringify({ ed: back(D.satISO), wk: D.week ? back(D.week) : '', news: D.prevNews || [], at: Date.now() - 7 * 864e5 }));
      sessionStorage.clear();
      return ((JSON.parse(localStorage.getItem('weekend-cal') || '{}') || {}).pin || []).length;
    });
    await p2.reload({ waitUntil: 'load' });
    await p2.evaluate(() => window.scrollTo(0, 0));
    const r = await p2.evaluate(() => {
      const line = document.getElementById('back');
      return { line: line.hidden ? '' : line.textContent.replace(/\s+/g, ' ').trim(), top: Math.round(line.getBoundingClientRect().top + scrollY), open: document.getElementById('since').open,
        title: document.getElementById('since-t').textContent, mine: document.getElementById('since-mine').textContent.replace(/\s+/g, ' ').trim() };
    });
    need(r.title === '지난 방문 뒤 달라진 것', '제목이 안 바뀜: ' + r.title);
    need(r.open, "다시 온 사람인데 '달라진 것' 구획이 접혀 있음");
    need(r.line && r.top < 400, '맨 위 한 줄이 없음 (위에서 ' + r.top + 'px)');
    need(!pins || /담아 둔 곳 \d+곳/.test(r.mine), '담아 둔 곳이 안 보임: ' + r.mine);
    await p2.screenshot({ path: out + '/return-visit.png' });
    await p2.reload({ waitUntil: 'load' });
    need(await p2.textContent('#since-t') === '지난 방문 뒤 달라진 것', '같은 방문 안에서 새로 고치자 안내가 사라짐');
    const p3 = await octx.newPage();  // 다음 방문 (새 탭): 그사이 판이 바뀌지 않았으면 같은 판이라고 알린다
    await p3.goto(base, { waitUntil: 'load' });
    const again = await p3.textContent('#since-s');
    need(/같은 판/.test(again), '다음 방문에 같은 판 안내가 없음: ' + again);
    await octx.close();
    return '위에서 ' + r.top + 'px: ' + r.line.slice(0, 120);
  });
  await step('한 주 전에 다녀간 사람의 화면 미리 보기(?since=last)는 저장된 기록을 바꾸지 않는다', async () => {
    const [octx, p2] = await fresh();
    await p2.goto(new URL('?since=last', base).href, { waitUntil: 'load' });
    const r = await p2.evaluate(() => ({ title: document.getElementById('since-t').textContent, sub: document.getElementById('since-s').textContent,
      stored: localStorage.getItem('weekend-seen'), items: [...document.querySelectorAll('#since-list li > b')].map(x => x.textContent) }));
    await octx.close();
    need(r.title === '지난 방문 뒤 달라진 것', r.title);
    need(r.stored === null, '미리 보기가 기록을 남김');
    return r.sub + ' · ' + r.items.join(', ');
  });
  await step('제철 소식 캘린더 구독 파일(feed.ics)에 앞으로 8주의 제철 주말이 일정으로 들어 있다', async () => {
    await pg.goto(base, { waitUntil: 'load' });
    const r = await pg.evaluate(async () => {
      // GitHub Pages가 잠깐 429를 줄 때가 있어, 200이 아닐 때만 세 번까지 다시 받는다
      let res = await fetch('feed.ics', { cache: 'no-store' });
      for (let i = 1; !res.ok && i <= 3; i++) { await new Promise(ok => setTimeout(ok, 1500 * i)); res = await fetch('feed.ics', { cache: 'no-store' }); }
      const text = (await res.text()).replace(/\r?\n /g, '');
      let got = '';
      navigator.clipboard.writeText = t => { got = t; return Promise.resolve(); };
      document.getElementById('feed-copy').click();
      await new Promise(ok => setTimeout(ok, 120));
      return { events: (text.match(/BEGIN:VEVENT/g) || []).length, dates: (text.match(/DTSTART;VALUE=DATE:\d{8}/g) || []).length,
        cal: /^BEGIN:VCALENDAR/.test(text) && /END:VCALENDAR\s*$/.test(text), refresh: /REFRESH-INTERVAL/.test(text),
        first: ((text.match(/SUMMARY:(.*)/) || [])[1] || '').trim().replace(/\\,/g, ','),
        href: document.getElementById('feed-sub').getAttribute('href'), copied: got, msg: document.getElementById('feed-msg').textContent };
    });
    need(r.cal && r.refresh && r.events >= 1 && r.events === r.dates, JSON.stringify(r).slice(0, 200));
    need(/^webcal:\/\/.+feed\.ics$/.test(r.href) && /^https?:\/\/.+feed\.ics$/.test(r.copied) && /복사했어요/.test(r.msg), '구독 주소: ' + r.href + ' / ' + r.copied + ' / ' + r.msg);
    return '일정 ' + r.events + '개, 첫 일정 ' + r.first.slice(0, 60);
  });
  await step('2027년 연휴마다 그때 제철인 곳이 있고, 장소 페이지의 10년 기록표로 이어진다', async () => {
    const r = await pg.evaluate(() => ({ rows: document.querySelectorAll('#holidays ol:not(.brg) li').length, hit: document.querySelectorAll('#holidays ol:not(.brg) li .hp').length,
      first: ((document.querySelector('#holidays ol:not(.brg) li') || {}).textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60),
      href: (document.querySelector('#holidays ol:not(.brg) .hp a') || document.createElement('a')).getAttribute('href'),
      grids: [...document.querySelectorAll('#rec .recw')].map(x => x.getAttribute('aria-label') || '') }));
    need(r.grids.length === 2 && r.grids.every(x => /지난 10년 기록/.test(x)), '첫 화면 기록표가 없음: ' + r.grids.length);
    if (!r.rows) return '연휴가 모두 지나 구획이 없음 · 기록표 ' + r.grids.length + '개';
    need(r.hit >= 1 && r.href, '연휴 ' + r.rows + '번 가운데 제철인 곳이 하나도 없음');
    await pg.goto(new URL(r.href, base).href, { waitUntil: 'load' });
    const g = await pg.$$eval('#when .recw', xs => xs.map(x => x.getAttribute('aria-label') || ''));
    need(g.length >= 2, '장소 페이지 기록표가 없음');
    return '연휴 ' + r.rows + '번 중 ' + r.hit + '번에 제철인 곳 · ' + r.first + ' · ' + g[0].slice(0, 70);
  });
  await step('연차를 붙이면 길어지는 연휴: 줄마다 연차 낼 날과 쉬는 날 수가 있고, 연차 하루에 2.5일 이상 쉰다', async () => {
    await pg.goto(base, { waitUntil: 'load' });
    const rows = await pg.$$eval('#holidays ol.brg li', xs => xs.map(li => {
      const t = (li.querySelector('.hn') || li).textContent.replace(/\s+/g, ' ').trim();
      const m = t.match(/(\d+)일 · 연차 (\d+)일/);
      return { t: t.slice(0, 70), days: m ? +m[1] : 0, leave: m ? +m[2] : 0, lv: (li.querySelector('.lv') || {}).textContent || '', place: !!li.querySelector('.hp a, .soon a') };
    }));
    if (!rows.length) return '연차를 낼 수 있는 조합이 모두 지나 목록이 없음';
    const bad = rows.filter(x => !x.days || !x.leave || x.leave > 4 || x.days < 2.5 * x.leave || !/\d+\/\d+\([월화수목금]\)/.test(x.lv) || !x.place);
    need(!bad.length, '규칙에 어긋난 줄: ' + JSON.stringify(bad).slice(0, 200));
    const best = rows.slice().sort((a, b) => b.days / b.leave - a.days / a.leave)[0];
    return rows.length + '가지 · 연차 하루에 가장 길게: ' + best.t;
  });
  await step('연차 계획표: 연차 1일부터 줄마다 두 계획과 캘린더 파일이 있고, 연차가 늘어도 쉬는 날과 제철인 곳이 줄지 않으며, 휴대폰에서 고른 줄이 다시 열어도 남는다', async () => {
    await pg.goto(base, { waitUntil: 'load' });
    const rows = await pg.$$eval('.lvp tbody tr', xs => xs.map(tr => {
      const cell = td => { const t = td.textContent.replace(/\s+/g, ' '); const d = t.match(/쉬는 날 (\d+)일/), p = t.match(/제철인 곳 (\d+)곳/);
        return { days: d ? +d[1] : 0, places: p ? +p[1] : -1, leave: td.querySelectorAll('.lv').length, ics: (td.querySelector('a[download]') || document.createElement('a')).getAttribute('href') }; };
      return { n: +tr.dataset.n, cells: [...tr.querySelectorAll('td')].map(cell) };
    }));
    if (!rows.length) return '연차를 낼 수 있는 조합이 모두 지나 계획표가 없음';
    const bad = rows.filter(r => !r.cells.length || r.cells.some(c => !c.days || c.places < 0 || !c.leave || !c.ics));
    need(!bad.length, '빈 칸이 있는 줄: ' + JSON.stringify(bad).slice(0, 200));
    const longs = rows.map(r => r.cells[0].days), seas = rows.map(r => r.cells[r.cells.length - 1].places);
    need(longs.every((v, i) => !i || v >= longs[i - 1]) && seas.every((v, i) => !i || v >= seas[i - 1]), '연차가 늘었는데 쉬는 날이나 제철인 곳이 줄어듦: ' + longs.join(',') + ' / ' + seas.join(','));
    need(rows.every(r => r.cells[0].days >= r.cells[r.cells.length - 1].days && r.cells[r.cells.length - 1].places >= r.cells[0].places), '두 계획의 기준이 뒤바뀜');
    const ics = await pg.evaluate(async (href) => { let r = await fetch(href, { cache: 'no-store' });
      for (let i = 1; !r.ok && i <= 3; i++) { await new Promise(ok => setTimeout(ok, 1500 * i)); r = await fetch(href, { cache: 'no-store' }); }
      const t = await r.text(); return { ok: r.ok, ev: (t.match(/BEGIN:VEVENT/g) || []).length, leave: (t.match(/SUMMARY:연차 내기/g) || []).length }; }, rows[0].cells[rows[0].cells.length - 1].ics);
    need(ics.ok && ics.ev >= 2 && ics.leave >= 1, '캘린더 파일에 연차 낼 날이나 쉬는 기간이 없음: ' + JSON.stringify(ics));
    const pick = rows.length > 1 ? String(rows[1].n) : String(rows[0].n);
    await openFold(pg, '#holidays');
    await pg.click('#lv-pick button[data-n="' + pick + '"]');
    await pg.reload({ waitUntil: 'load' });
    await openFold(pg, '#holidays');
    const kept = await pg.evaluate(() => ({ on: [...document.querySelectorAll('.lvp tbody tr')].filter(tr => tr.offsetHeight > 0).map(tr => tr.dataset.n), pressed: (document.querySelector('#lv-pick button[aria-pressed="true"]') || {}).textContent }));
    need(kept.on.length === 1 && kept.on[0] === pick, '고른 줄만 보이지 않거나 다시 열었을 때 남지 않음: ' + JSON.stringify(kept));
    const lead = (await pg.$eval('#leave + .hint', el => el.textContent)).replace(/\s+/g, ' ').trim();
    return rows.length + '줄 · 가장 길게 ' + longs.join('/') + '일 · 제철인 곳 ' + seas.join('/') + '곳 · 다시 열어도 ' + kept.pressed + ' · ' + lead.slice(0, 110);
  });
  await step("근거 쪽: 머리글 아래 부제의 문장 수를 누르면 AI 답 문장 전부와 AI마다 센 표가 있고, 숫자가 첫 화면과 같다", async () => {
    await pg.goto(base, { waitUntil: 'load' });
    const link = await pg.$('.lead .sub[data-said] a[href="said.html"]');
    const sub = link ? await link.evaluate(a => { const p = a.closest('.sub'); return { n: +p.dataset.said, when: +p.dataset.when, text: p.textContent.replace(/\s+/g, ' ').trim() }; }) : null;
    const said = sub && sub.text;
    if (sub) await openFold(pg, '#why');
    need(!sub || await pg.isVisible('#why a[href="said.html"]'), '근거 구획에 문장 전부 보기 링크가 없음');
    if (link) await Promise.all([pg.waitForNavigation({ waitUntil: 'load' }), link.click()]);
    else await pg.goto(new URL('said.html', base).href, { waitUntil: 'load' });
    const r = await pg.evaluate(() => {
      const num = x => +(x || '').replace(/\D/g, '');
      const sum = [...document.querySelectorAll('[aria-labelledby="h-tally"] .tally .sum td')].map(td => num(td.textContent));
      return { h1: document.querySelector('h1').textContent.replace(/\s+/g, ' ').trim(), sum, ais: document.querySelectorAll('[aria-labelledby="h-tally"] .tally tbody tr:not(.sum)').length,
        rows: document.querySelectorAll('.said > li > ul > li').length, places: document.querySelectorAll('.said > li').length,
        marked: document.querySelectorAll('.said mark').length, src: document.querySelectorAll('.said a.src[href*="genrank.com"]').length,
        best: document.querySelectorAll('.said .rc').length, wide: document.querySelectorAll('.saidl li').length };
    });
    need(r.rows === r.sum[0] && r.src === r.rows && r.best === r.places, '문장 수가 표와 다르거나 원문 링크·제철 주말이 빠짐: ' + JSON.stringify(r).slice(0, 200));
    need(!r.rows || (r.ais >= 2 && r.marked >= r.sum[1]), 'AI마다 센 표나 표시가 없음: ' + JSON.stringify(r).slice(0, 200));
    if (said) {
      need(sub.n === r.sum[0] && sub.when === r.sum[2] && said.includes(sub.n + '문장') && /없었습니다/.test(said) === (sub.when === 0),
        '첫 화면 "' + said + '"과 근거 쪽 합계 ' + r.sum.join('/') + '가 다름');
    }
    return r.h1 + ' · 장소 ' + r.places + '곳, AI ' + r.ais + '곳, 철을 말한 문장 ' + r.sum[1] + '개' + (said ? ' · 첫 화면: ' + said : ' · 첫 화면에는 문장이 적어 숫자를 싣지 않음');
  });

  // ---------------------------------------------------------------- 상태 안내: 실제로 일으켜 화면에 뜬 문구를 적고 화면을 남긴다
  const states = {};
  // 캡처 올리기. 캡처로 쓸 그림은 예시 답을 휴대폰 화면(390px, 2배)에 채팅처럼 띄워 찍는다
  const shot = async text => {
    const c2 = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ko-KR' });
    const p = await c2.newPage();
    const esc = t => t.replace(/[&<]/g, ch => ({ '&': '&amp;', '<': '&lt;' })[ch]);
    await p.setContent('<!doctype html><meta charset="utf-8"><body style="margin:0;background:#fff;font:16px/1.75 sans-serif;color:#111"><div style="padding:14px 18px;border-bottom:1px solid #e6e6e6;font-weight:700">AI 답</div><div style="padding:22px 18px;white-space:pre-wrap">' + esc(text) + '</div></body>');
    const h = await p.evaluate(() => Math.ceil(document.body.getBoundingClientRect().height));
    await p.setViewportSize({ width: 390, height: Math.min(1600, Math.max(240, h)) });
    const buf = await p.screenshot();
    await c2.close();
    return buf;
  };
  const capDone = page => page.waitForFunction(() => { const m = document.querySelector('#cap-msg'); return m.classList.contains('ok') || /못했어요|없어요/.test(m.textContent); }, null, { timeout: 120000 });
  let capPng = null;
  states.capture = {};
  await step('캡처를 올리면 그 그림 위에 빨간 펜으로 총평과 갈 날짜가 적히고, 그림은 어디로도 보내지 않는다', async () => {
    const [octx, p2] = await fresh();
    await p2.goto(base, { waitUntil: 'load' });
    const ex = await p2.evaluate(() => JSON.parse(document.getElementById('data').textContent).ex);
    need(ex && ex.t, '예시로 쓸 AI 답이 없음');
    capPng = await shot(ex.t);
    const sent = [];
    p2.on('request', r => { if (r.method() !== 'GET') sent.push(r.method() + ' ' + new URL(r.url()).host); });
    // 읽는 동안 뜨는 안내는 몇백 ms 사이에 바뀐다. 한 순간만 읽으면 실행마다 다른 문구가 잡히니, 바뀔 때마다 모아 둔다
    await p2.evaluate(() => { const m = document.querySelector('#cap-msg'); window.__capSeen = [];
      new MutationObserver(() => { const t = m.textContent.trim(); if (t && window.__capSeen[window.__capSeen.length - 1] !== t) window.__capSeen.push(t); }).observe(m, { childList: true, characterData: true, subtree: true }); });
    const t0 = Date.now();
    await p2.setInputFiles('#cap-file', { name: 'capture.png', mimeType: 'image/png', buffer: capPng });
    await capDone(p2);
    const loading = (await p2.evaluate(() => window.__capSeen)).filter(t => !/빨간 펜으로 적었습니다/.test(t)).join(' / ');
    need(/중…/.test(loading), '읽는 동안의 안내가 보이지 않음: ' + loading);
    const ms = Date.now() - t0;
    const r = await p2.evaluate(() => { const c = document.querySelector('#cap-canvas'); return { msg: document.querySelector('#cap-msg').textContent.trim(), ok: document.querySelector('#cap-msg').classList.contains('ok'),
      shown: !document.querySelector('#cap-out').hidden, w: c.width, h: c.height, aria: c.getAttribute('aria-label') || '', cap: document.querySelector('#cap-cap').textContent,
      rows: [...document.querySelectorAll('#ans-list li .pname')].map(x => x.textContent), text: document.querySelector('#ans').value }; });
    // 같은 글을 붙여 넣었을 때 찾는 곳 수와 견준다
    const want = await p2.evaluate(t => window.WD.capMarks(t).rows.length, ex.t);
    await p2.evaluate(() => document.querySelector('#cap-out').scrollIntoView({ block: 'start' }));
    await p2.screenshot({ path: out + '/mobile-capture.png' });
    need(r.ok && r.shown && /빨간 펜으로 적었습니다/.test(r.msg), r.msg);
    need(r.rows.length >= 1 && r.rows.length === want, '캡처에서 읽은 곳 ' + r.rows.length + '곳, 같은 글을 붙여 넣으면 ' + want + '곳');
    need(r.h > r.w * 0.3 && /몇 월에 가라는 말이 있는 곳 \d+곳/.test(r.aria) && r.rows.some(n => r.aria.includes(n)), '그림에 총평이나 이름이 없음: ' + r.aria.slice(0, 120));
    need(!sent.length, '그림을 읽는 동안 밖으로 나간 요청이 있음: ' + sent.join(', '));
    const [dl] = await Promise.all([p2.waitForEvent('download', { timeout: 8000 }), p2.click('#cap-save')]);
    need(/\.png$/.test(dl.suggestedFilename()) && (await p2.textContent('#cap-save')) === '저장했어요', '저장이 안 됨: ' + dl.suggestedFilename());
    states.capture.slow = loading;
    states.capture.result = r.aria.slice(0, 400);
    await octx.close();
    return r.msg + ' · ' + r.rows.length + '곳(붙여 넣기와 같음) · ' + ms + 'ms · 밖으로 나간 요청 0건 · ' + r.aria.split('. ').slice(1, 3).join('. ') + ' · ' + dl.suggestedFilename() + ' 저장';
  });
  // PC에서 찍은 전체 화면 캡처: 옆에 채팅 목록이 있고 글자가 화면 폭에 견주어 작다 (1920×1080, 16px)
  const shotPc = async text => {
    const c2 = await b.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, locale: 'ko-KR' });
    const p = await c2.newPage();
    const esc = t => t.replace(/[&<]/g, ch => ({ '&': '&amp;', '<': '&lt;' })[ch]);
    await p.setContent('<!doctype html><meta charset="utf-8"><body style="margin:0;background:#fff;color:#0d0d0d;font:16px/1.75 sans-serif;display:flex;min-height:100vh">' +
      '<div style="width:260px;flex:none;background:#f9f9f9;padding:14px;font-size:14px;line-height:2.4">새 채팅<br>채팅 검색<br><br>오늘<br>회의록 정리<br>주간 보고 초안</div>' +
      '<div style="flex:1;min-width:0"><div style="padding:14px 20px;font-size:18px;font-weight:600">AI 답</div><div style="max-width:768px;margin:0 auto;padding:20px 24px;white-space:pre-wrap">' + esc(text) + '</div></div></body>');
    const buf = await p.screenshot();
    await c2.close();
    return buf;
  };
  await step('PC 전체 화면 캡처(1920×1080, 옆에 채팅 목록)를 복사해 Ctrl+V로 붙여도 같은 곳을 읽고 같은 판정을 적는다', async () => {
    const [octx, p2] = await fresh();
    await p2.goto(base, { waitUntil: 'load' });
    const ex = await p2.evaluate(() => JSON.parse(document.getElementById('data').textContent).ex);
    need(ex && ex.t, '예시로 쓸 AI 답이 없음');
    // 파일을 고르지 않고, 화면을 찍어 복사한 그림을 쪽에 붙여 넣는다 (PC에서 가장 흔한 길)
    await p2.evaluate(b64 => {
      const bin = atob(b64), u = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      const dt = new DataTransfer();
      dt.items.add(new File([u], 'pc.png', { type: 'image/png' }));
      document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    }, (await shotPc(ex.t)).toString('base64'));
    await capDone(p2);
    const r = await p2.evaluate(t => { const c = document.querySelector('#cap-canvas'); return { msg: document.querySelector('#cap-msg').textContent.trim(), w: c.width, h: c.height, aria: c.getAttribute('aria-label') || '',
      rows: [...document.querySelectorAll('#ans-list li .pname')].map(x => x.textContent), want: window.WD.capMarks(t).rows.map(x => ({ n: x.p.n, say: x.p.n + ' ' + x.say })), png: c.toDataURL('image/png') }; }, ex.t);
    fs.writeFileSync(out + '/pc-capture.png', Buffer.from(r.png.split(',')[1], 'base64'));
    await octx.close();
    const miss = r.want.filter(x => !r.rows.includes(x.n)).map(x => x.n), off = r.want.filter(x => !r.aria.includes(x.say)).map(x => x.n);
    need(/빨간 펜으로 적었습니다/.test(r.msg) && !miss.length, r.msg + (miss.length ? ' / 못 읽은 곳: ' + miss.join(', ') : ''));
    need(!off.length, '붙여 넣었을 때와 판정이 다른 곳: ' + off.join(', '));
    return r.rows.length + '곳(붙여 넣기와 같은 곳, 같은 판정) · 고친 그림 ' + r.w + '×' + r.h + 'px';
  });
  await step("캡처가 없으면 '실제 AI 답으로 해 보기'가 GenRank.com의 답을 캡처로 그려 같은 펜으로 채점하고, 적힌 날짜를 그 아래 단추로 내 달력에 담는다", async () => {
    const [octx, p2] = await fresh();
    await p2.goto(base, { waitUntil: 'load' });
    await openFold(p2, '#reply');
    await p2.click('#ans-ex');
    await capDone(p2);
    const r = await p2.evaluate(() => ({ msg: document.querySelector('#cap-msg').textContent.trim(), shown: !document.querySelector('#cap-out').hidden,
      aria: document.querySelector('#cap-canvas').getAttribute('aria-label') || '', rows: document.querySelectorAll('#ans-list li').length }));
    need(r.shown && /^견본입니다/.test(r.msg) && r.rows >= 1 && /몇 월에 가라는 말이 있는 곳/.test(r.aria), r.msg + ' / ' + r.aria.slice(0, 100));
    // 고친 캡처 바로 아래 '날짜를 내 달력에 담기': 누르면 이 기기에 담기고, 다시 열면 맨 위 한 줄이 담아 둔 곳의 남은 주부터 알린다
    need(await p2.isVisible('#cap-pin'), "고친 캡처 아래에 '날짜를 내 달력에 담기' 단추가 없음");
    await p2.click('#cap-pin');
    const pinned = await p2.evaluate(() => ({ n: ((JSON.parse(localStorage.getItem('weekend-cal') || '{}') || {}).pin || []).length,
      btn: document.querySelector('#cap-pin').textContent, off: document.querySelector('#cap-pin').disabled, msg: document.querySelector('#cap-msg').textContent.trim() }));
    need(pinned.n >= 1 && pinned.off && /담았/.test(pinned.btn) && /다시 열면/.test(pinned.msg), '담기지 않음: ' + JSON.stringify(pinned));
    await p2.goto(base, { waitUntil: 'load' });
    await p2.waitForSelector('#back:not([hidden])', { timeout: 5000 });
    const back = (await p2.textContent('#back')).replace(/\s+/g, ' ').trim();
    await octx.close();
    need(/담아 둔/.test(back), '다시 열었는데 맨 위에 담아 둔 곳이 없음: ' + back);
    return r.msg + ' · ' + r.aria.split('. ').slice(1, 3).join('. ') + ' · ' + pinned.n + '곳 담음 · 다시 열면: ' + back;
  });
  await step('글자가 없는 그림을 올리면 까닭과 대신 할 일을 알린다', async () => {
    const [octx, p2] = await fresh();
    await p2.goto(base, { waitUntil: 'load' });
    await p2.setInputFiles('#cap-file', { name: 'blank.png', mimeType: 'image/png', buffer: await shot('') });
    await capDone(p2);
    const m = (await p2.textContent('#cap-msg')).trim();
    await p2.evaluate(() => document.querySelector('#paste').scrollIntoView({ block: 'center' }));
    await p2.screenshot({ path: out + '/state-capture-empty.png' });
    await octx.close();
    need(/읽지 못했어요/.test(m) && /붙여 넣어 주세요/.test(m), m);
    states.capture.empty = m;
    return m;
  });
  await step('글자 읽는 도구를 받지 못하면 무엇이 안 됐는지와 대신 할 일을 알린다', async () => {
    const [octx, p2] = await fresh();
    await p2.route(/vendor\/tesseract\//, r => r.abort());
    await p2.goto(base, { waitUntil: 'load' });
    await p2.setInputFiles('#cap-file', { name: 'capture.png', mimeType: 'image/png', buffer: capPng || await shot('태백산') });
    await p2.waitForFunction(() => /받지 못했어요/.test(document.querySelector('#cap-msg').textContent), null, { timeout: 30000 });
    const m = (await p2.textContent('#cap-msg')).trim();
    await octx.close();
    need(/다시 올리거나/.test(m), m);
    states.capture.error = m;
    return m;
  });
  await step('빈 결과: 조건에 맞는 곳이 없으면 까닭을 알리고 넓히기 버튼을 준다', async () => {
    await pg.goto(new URL('weekend.html', base).href, { waitUntil: 'load' });
    const D = await pg.evaluate(() => { const d = JSON.parse(document.getElementById('data').textContent); return { origins: Object.keys(d.origins), themes: Object.keys(d.themes) }; });
    let found = null;
    for (const from of D.origins) {
      for (const theme of D.themes) {
        await pg.goto(new URL('weekend.html?range=near&theme=' + theme + '&from=' + encodeURIComponent(from), base).href, { waitUntil: 'load' });
        if (await pg.$('#good li.empty button.widen')) { found = from + ' 출발, 60km 안, ' + theme; break; }
      }
      if (found) break;
    }
    need(found, '빈 결과가 나오는 조건을 찾지 못함');
    const text = (await pg.textContent('#good li.empty')).replace(/\s+/g, ' ').trim();
    need(/없어요/.test(text), text);
    await pg.evaluate(() => document.querySelector('#good li.empty').scrollIntoView({ block: 'center' }));
    await pg.screenshot({ path: out + '/state-empty.png' });
    await pg.click('#good li.empty button.widen');
    need(await pg.$eval('#range', x => x.value) === 'day', '넓히기를 눌러도 거리가 안 바뀜');
    states.empty = { when: found, shown: text };
    return found + ': ' + text;
  });
  await step('느린 응답: 지도를 받는 동안 불러오는 중이라고 알리고, 예보가 오래되면 기준 시각을 알린다', async () => {
    const [octx, p2] = await fresh();
    await p2.route(/vendor\/leaflet\/leaflet\.js/, async r => { await new Promise(ok => setTimeout(ok, 2500)); r.continue().catch(() => {}); });
    await p2.goto(new URL('weekend.html?view=map', base).href, { waitUntil: 'domcontentloaded' });
    await p2.waitForSelector('#map.loading', { state: 'visible', timeout: 4000 });
    const map = await p2.evaluate(() => getComputedStyle(document.querySelector('#map.loading'), '::after').content.replace(/^"|"$/g, ''));
    need(/불러오는 중/.test(map), map);
    await p2.evaluate(() => document.querySelector('#map').scrollIntoView({ block: 'center' }));
    await p2.screenshot({ path: out + '/state-slow.png' });
    await p2.waitForSelector('#map:not(.loading)', { timeout: 10000 });
    // 지도 그림(타일)을 못 받으면 점과 목록은 그대로 쓸 수 있다고 알린다 (이 검사는 타일 요청을 모두 막아 둔다)
    await p2.waitForSelector('.mapnote', { timeout: 10000 });
    const tiles = (await p2.textContent('.mapnote')).trim();
    const p3 = await octx.newPage();  // 사흘 뒤의 시계로 연다: 예보가 36시간 넘게 그대로인 경우
    await p3.addInitScript(() => { const real = Date.now.bind(Date); Date.now = () => real() + 3 * 864e5; });
    await p3.goto(new URL('weekend.html', base).href, { waitUntil: 'load' });
    const stale = (await p3.textContent('#status')).trim();
    await octx.close();
    need(/오래됐어요/.test(stale), '오래된 예보 안내가 없음: ' + stale);
    states.slow = { map_loading: map, forecast_older_than_36h: stale };
    states.error = { map_tiles: tiles };
    return map + ' / ' + stale;
  });
  await step('요청 실패: 지도·위치·자료를 받지 못하면 무엇이 안 됐는지와 다음에 할 일을 알린다', async () => {
    const [octx, p2] = await fresh();  // 위치 권한을 주지 않은 브라우저
    await p2.route(/vendor\/leaflet\/leaflet\.js/, r => r.abort());
    await p2.goto(new URL('weekend.html?view=map', base).href, { waitUntil: 'load' });
    await p2.waitForSelector('#map.maperr', { timeout: 6000 });
    const map = (await p2.textContent('#map')).trim();
    need(/불러오지 못했어요/.test(map), map);
    await p2.evaluate(() => document.querySelector('#map').scrollIntoView({ block: 'center' }));
    await p2.screenshot({ path: out + '/state-error.png' });
    await p2.goto(new URL('weekend.html', base).href, { waitUntil: 'load' });
    await p2.click('#geo');
    await p2.waitForFunction(() => /골라 주세요/.test(document.getElementById('status').textContent), null, { timeout: 8000 });
    const geo = (await p2.textContent('#status')).trim();
    // 자료가 깨진 채로 온 경우 (첫 HTML 끝의 JSON 이 잘림)
    await p2.route(u => /weekend\.html$/.test(u.pathname), async r => {
      const res = await r.fetch();
      r.fulfill({ response: res, body: (await res.text()).replace('<script type="application/json" id="data">', '<script type="application/json" id="data">{잘린 자료') });
    });
    await p2.goto(new URL('weekend.html', base).href, { waitUntil: 'load' });
    const data = (await p2.textContent('#status')).trim();
    need(/읽지 못했어요/.test(data), '자료 오류 안내가 없음: ' + data);
    // 붙여 넣은 답의 '그 주말 10년 듣기': 기록표(data/hear.json)가 늦게 오다 끊기면 받는 중이라고 알린 뒤 무엇이 안 됐는지 알린다
    await p2.unroute(u => /weekend\.html$/.test(u.pathname)).catch(() => {});
    await p2.route(/data\/hear\.json/, async r => { await new Promise(f => setTimeout(f, 1200)); await r.abort(); });
    await p2.goto(base, { waitUntil: 'load' });
    await openFold(p2, '#reply');
    await p2.fill('#ans', await p2.evaluate(() => JSON.parse(document.getElementById('data').textContent).ex.t));
    await p2.click('#ans-go');
    await p2.click('#ans-list [data-hear-slug]');
    const capText = () => p2.$$eval('#ans-list .hearcap', cs => cs.map(c => c.textContent.trim()).filter(Boolean)[0] || '');
    const hearSlow = await capText();
    need(/받는 중/.test(hearSlow), '10년 기록을 받는 동안의 안내가 없음: ' + hearSlow);
    await p2.waitForFunction(() => [].some.call(document.querySelectorAll('#ans-list .hearcap'), c => /받지 못했어요/.test(c.textContent)), null, { timeout: 6000 });
    const hearErr = await capText();
    await octx.close();
    states.slow = Object.assign(states.slow || {}, { hear_loading: hearSlow });
    states.error = Object.assign(states.error || {}, { map_script: map, location: geo, data, hear: hearErr });
    return [map, geo, data, hearSlow, hearErr].join(' / ');
  });
  await b.close();
  const report = { checked_at: new Date().toISOString(), all_ok: steps.every(s => s.ok) && !errors.length, script_errors: errors, states, steps };
  fs.writeFileSync(out + '/flow-check.json', JSON.stringify(report, null, 2));
  for (const s of steps) console.log((s.ok ? '✓ ' : '✗ ') + s.step + (s.note ? ' (' + s.note.slice(0, 90) + ')' : ''));
  if (errors.length) console.log('스크립트 오류:', errors.slice(0, 3));
  if (!report.all_ok) console.log('::warning::핵심 흐름 검사에서 고칠 곳이 나왔습니다 (site/screens/flow-check.json)');
})().catch(e => { console.error(e); process.exit(1); });
