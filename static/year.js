// 태어난 해를 고르면 답에서 그해 없던 이름을 지운다. 기록은 이 기기(localStorage)에만, 보내는 링크는 주소의 # 뒤에만 담는다.
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const B = document.body, NOW = +B.dataset.now, UP = B.dataset.up || '', MIN = 1930, KEY = 'born24';
  const store = { get() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } },
    set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* 저장이 막힌 브라우저: 이번 화면에서만 쓴다 */ } } };
  const S = Object.assign({ v: {} }, store.get());      // y 해, w 누구, v {장소: 1 가 봤다 | 0 아직}, k 지난번 본 이름, t 지난번 날짜, n 지난번 주
  const save = () => store.set(S);
  const q = new URLSearchParams(location.search), h = new URLSearchParams(location.hash.slice(1));
  const okYear = y => Number.isInteger(+y) && +y >= MIN && +y <= NOW;
  const ga = w => w === '나' ? '내가' : w + (/[엄할]머?니$|나$/.test(w) || (w.charCodeAt(w.length - 1) - 0xac00) % 28 === 0 ? '가' : '이');
  const el = (t, a = {}, x) => { const n = document.createElement(t); for (const k in a) n.setAttribute(k, a[k]); if (x != null) n.textContent = x; return n; };
  const state = (y, p, Y) => !y || Y >= y ? 'here' : p && Y >= p ? 'moved' : 'gone';
  const who = () => S.w || '엄마', mine = () => who() === '나' ? '내 나이' : who();
  let Y = NOW, places = null;

  // ---- 답장을 받은 링크: #r=해~누구~가 본 곳~아직인 곳
  const reply = h.get('r');
  let replied = null;
  if (reply) {
    const [y, w, a, b] = reply.split('~');
    if (okYear(y)) {
      S.y = +y; S.w = w || '엄마';
      const ids = s => (s || '').split('.').filter(x => /^\d+$/.test(x));
      ids(a).forEach(i => S.v[i] = 1); ids(b).forEach(i => S.v[i] = 0);
      replied = [ids(a).length, ids(b).length]; save();
    }
    history.replaceState(null, '', location.pathname);
  }
  if (okYear(q.get('y'))) { S.y = +q.get('y'); save(); }

  // ---- 답 속의 이름
  const marks = $$('a.pl');
  marks.forEach(a => { const s = el('s', {}, a.textContent); a.textContent = ''; a.append(s); });
  function paint(say) {
    marks.forEach(a => {
      const y = +a.dataset.y || 0, p = +a.dataset.p || 0, st = state(y, p, Y), name = a.textContent;
      a.classList.toggle('gone', st === 'gone'); a.classList.toggle('moved', st === 'moved');
      a.dataset.t = st === 'gone' || st === 'moved' ? y : '';
      st === 'here' ? a.removeAttribute('aria-label') : a.setAttribute('aria-label', `${name}, ${Y}년에는 ${st === 'gone' ? '아직 없었음' : '다른 자리나 다른 쓰임'}, ${y}년에 문을 엶`);
    });
    const c = $('#cnt');
    if (c) {
      let zero = false; const sum = {};
      for (const k of ['first', 'full']) {
        const m = new Map($$(`[data-scope=${k}] a.pl`).map(a => [a.dataset.id, state(+a.dataset.y || 0, +a.dataset.p || 0, Y)]));
        const v = [...m.values()]; sum[k] = v; const left = v.filter(x => x === 'here').length;
        $(`[data-c=${k}]`, c).textContent = left; if (k === 'full') zero = !left;
      }
      c.classList.toggle('zero', zero); $('#cy').textContent = Y + '년';
      const g = sum.full.filter(x => x === 'gone').length, mv = sum.full.filter(x => x === 'moved').length;
      const young = sum.full.length && $$('[data-scope=full] a.pl').every(a => +a.dataset.y > Y);
      $('#cm').textContent = Y === NOW ? `아래 자를 ${ga(who())} 태어난 해까지 당겨 보세요 ` : zero ? `${young ? `${sum.full.length}곳 모두 지금 모습으로는 ${who()}보다 어려서, 안 가 ${who() === '나' ? '봤을' : '보셨을'} 수 있습니다.` : '지금 모습으로 문을 연 곳이 한 곳도 없습니다.'} ${!young && mv ? `(아직 없었음 ${g}, 다른 자리나 쓰임 ${mv})` : ''}`
        : g + mv ? `${g}곳은 아직 없었습니다${mv ? `. ${mv}곳은 다른 자리나 다른 쓰임이었습니다` : ''}. 빈자리를 누르면 까닭이 나옵니다.` : '모두 있던 해입니다.';
      if (Y === NOW) $('#cm').append(el('button', { type: 'button', class: 'tojump', id: 'jump', 'data-y': 1965 }, '1965년으로 돌려 보기'));
      // 센 결과 바로 아래에서 할 일로: 스무 살 뒤에 생긴 곳을 고르러 간다
      const late = new Set($$('[data-scope=full] a.pl').filter(a => +a.dataset.y > Y + 20).map(a => a.dataset.id)).size;
      if (Y !== NOW && late) $('#cm').append(' ', el('a', { href: '#go', class: 'togo' }, `${ga(who())} 안 가 본 곳 고르기`));
    }
    const T = Y === NOW ? 1965 : Y;
    $$('.yl').forEach(x => x.textContent = T);
    $$('tr[data-ys]').forEach(tr => {
      const v = tr.dataset.ys.split(',').map(x => x.split(':').map(Number)).map(([y, p]) => state(y, p, T)), n = v.length;
      const a = v.filter(x => x === 'here').length, b = v.filter(x => x === 'moved').length;
      $('.n b', tr).textContent = a; $('.b1', tr).setAttribute('width', a * 100 / n); $('.b2', tr).setAttribute('x', a * 100 / n); $('.b2', tr).setAttribute('width', b * 100 / n);
    });
    $$('.strips li').forEach(li => { const g = +li.dataset.med - T; $('i', li).textContent = g >= 0 ? `${mine()} ${g}살` : `${ga(who())} 태어나기 ${-g}년 전`; $('.bl', li).setAttribute('x', T - MIN - 0.3); });
    list();
  }

  // ---- 자
  const R = $('#ruler');
  function setYear(y, keep = true) {
    Y = Math.min(NOW, Math.max(MIN, Math.round(y))); if (R) { $('#yr').value = Y; $('#ynum').value = Y; $('#yr').setAttribute('aria-valuetext', `${Y}년`); }
    if (keep) { S.y = Y; save(); } closeCard(); paint();
  }
  if (R) {
    const sel = $('#who'); sel.value = who();
    sel.onchange = () => { S.w = sel.value; save(); names(); paint(); };
    R.addEventListener('pointerdown', () => { run++; });
    $('#yr').oninput = ev => setYear(+ev.target.value);
    $('#ynum').onchange = ev => { const v = parseInt(ev.target.value, 10); if (okYear(v)) setYear(v); else { ev.target.value = Y; note(`${MIN}년부터 ${NOW}년 사이의 네 자리 해를 넣어 주세요.`); } };
    $('#ynum').onfocus = ev => ev.target.select();
    R.addEventListener('submit', () => $('#ynum').blur());
    $$('[data-step]', R).forEach(b => b.onclick = () => setYear(Y + +b.dataset.step));
  }
  // 1965년으로: 자가 미끄러지며 이름이 하나씩 지워진다
  let run = 0;
  function slide(to, keep = true) {
    const me = ++run;
    if (matchMedia('(prefers-reduced-motion:reduce)').matches) return setYear(to, keep);
    const from = Y, t0 = performance.now(), ms = 1600;
    const f = t => { if (me !== run) return; const k = Math.min(1, (t - t0) / ms); setYear(from + (to - from) * k, keep && k === 1); if (k < 1) requestAnimationFrame(f); };
    requestAnimationFrame(f);
  }
  const names = () => { $$('.who').forEach(x => x.textContent = who()); $$('.whog').forEach(x => x.textContent = ga(who())); const s = $('#sendp'); if (s) s.hidden = who() === '나'; };
  function note(t) { const c = $('#cm') || $('#left'); if (c) c.textContent = t; }

  // ---- 지워진 자리를 누르면: 문을 연 해, 그때 나이, 근거
  let card = null, cardAt = null;
  function closeCard() { if (!card) return; card.remove(); card = null; $$('.pl.on').forEach(x => x.classList.remove('on')); if (cardAt && document.activeElement === document.body) cardAt.focus({ preventScroll: true }); }
  async function openCard(a) {
    closeCard(); cardAt = a; a.classList.add('on');
    const id = a.dataset.id, y = +a.dataset.y || 0, p = +a.dataset.p || 0, name = $('s', a).textContent;
    card = el('div', { class: 'card', role: 'dialog', 'aria-label': name }); const x = el('button', { class: 'x', type: 'button', 'aria-label': '닫기' }, '×'); x.onclick = closeCard;
    const who_ = who(), T = S.y && S.y !== NOW ? S.y : Y, age = y - T;
    const line = !y ? '산과 바다는 늘 있던 것으로 두었습니다.' : `${y}년에 지금 모습으로 문을 열었습니다.${p ? ` ${p}년부터 다른 자리나 다른 쓰임으로 있었습니다.` : ''}${T !== NOW && age > 0 ? ` ${ga(who_)} ${age}살 되던 해입니다.` : ''}`;
    const go = el('p', { class: 'go' }); go.append(el('a', { class: 'b', href: `${UP}p/${id}.html` }, '해의 근거'), act(id), el('a', { class: 'b', href: 'https://map.naver.com/p/search/' + encodeURIComponent(name) }, '길찾기'));
    const o = $('.src', a.closest('.letter')); if (o) go.append(el('a', { class: 'src', href: o.href }, '이 답의 GenRank.com 원문'));
    card.append(x, el('h3', {}, name), el('p', {}, line), go); document.body.append(card); x.focus({ preventScroll: true });
    const r = a.getBoundingClientRect(), top = card.getBoundingClientRect().top; if (r.bottom > top - 10) scrollBy({ top: r.bottom - top + 40 });
  }
  marks.forEach(a => a.addEventListener('click', ev => { if (ev.metaKey || ev.ctrlKey || !R) return; ev.preventDefault(); openCard(a); }));
  addEventListener('keydown', ev => { if (ev.key === 'Escape') closeCard(); });

  // ---- 가 봤다 / 아직
  function setSeen(id, v) { if (S.v[id] === v) delete S.v[id]; else S.v[id] = v; save(); sync(); }
  function act(id) { const d = el('span', { class: 'act', role: 'group' }); [['가 봤다', 1], ['아직', 0]].forEach(([t, v]) => d.append(el('button', { type: 'button', 'data-v': v, 'data-for': id, 'aria-pressed': S.v[id] === v }, t))); return d; }
  document.addEventListener('click', ev => {
    const b = ev.target.closest('.act button'); if (b) { const id = b.dataset.for || b.closest('li').dataset.id; return b.closest('.asks') ? pickAsk(b) : setSeen(id, +b.dataset.v); }
    const j = ev.target.closest('.tojump'); if (j) { const y = +j.dataset.y; if (y > 1985) { S.w = '나'; $('#who').value = '나'; names(); scrollTo({ top: 0, behavior: 'smooth' }); } return slide(y); }
    const i = ev.target.closest('.ics'); if (i) ics($('a', i.closest('li')).textContent);
  });
  let showAll = false;
  const more = $('#more'); if (more) more.onclick = () => { showAll = true; list(); };
  const GL = $('#golist'), base = GL ? [...GL.children] : [];
  function sync() {
    $$('.golist li').forEach(li => { const v = S.v[li.dataset.id]; $$('.act button', li).forEach(b => b.setAttribute('aria-pressed', v === +b.dataset.v)); li.classList.toggle('seen', v === 1); $('.next', li).hidden = v !== 0; });
    $$('.card .act button').forEach(b => b.setAttribute('aria-pressed', S.v[b.dataset.for] === +b.dataset.v));
    const L = $('#left'); if (!L || !GL) return;
    const vis = $$('li.on', GL), a = vis.filter(li => S.v[li.dataset.id] === 1).length, n = vis.filter(li => S.v[li.dataset.id] === 0).length;
    L.textContent = a + n ? `${vis.length}곳 중 가 본 곳 ${a}, 아직 ${n}${vis.length - a - n ? `, 안 고른 곳 ${vis.length - a - n}` : ''}` : '';
  }
  function list() {
    if (!GL) return sync();
    const T = Y === NOW ? 1965 : Y; let shown = 0, cut = 0;
    $$('li', GL).forEach(li => { const y = +li.dataset.y, ok = y > T + 20; li.hidden = !ok; li.classList.toggle('on', ok); if (ok && ++shown > 3 && !showAll) { li.hidden = true; cut++; } $('.age', li).textContent = ` · ${mine()} ${y - T}살`; });
    $('#morep').hidden = !cut; $('#more').textContent = `나머지 ${cut}곳 더 보기`;
    const E = $('#goempty'); E.hidden = shown > 0;
    if (!shown) E.textContent = `${ga(who())} 스무 살을 넘긴 ${T + 20}년 뒤에 생긴 곳이 이 목록에는 없습니다. 지역을 바꿔 보세요.`;
    sync();
  }
  const reg = $('#region');
  if (reg) reg.onchange = async () => {
    const E = $('#goempty');
    if (!reg.value) { GL.replaceChildren(...base); return list(); }
    try {
      E.hidden = false; E.textContent = '장소를 불러오는 중…';
      places = places || (await (await fetch(UP + 'data/places.json').then(r => { if (!r.ok) throw 0; return r; })).json()).places;
      const T = Y === NOW ? 1965 : Y;
      GL.replaceChildren(...places.filter(p => p.r === reg.value && p.y > T + 20 && p.k !== 'old').sort((a, b) => b.a - a.a || b.y - a.y).slice(0, 15).map(row)); list();
    } catch { reg.value = ''; GL.replaceChildren(...base); list(); E.hidden = false; E.textContent = '장소를 받지 못했습니다. 인터넷 연결을 확인하고 지역을 다시 골라 주세요. 원래 목록은 그대로 쓸 수 있습니다.'; }
  };
  function row(p) {
    const li = el('li', { 'data-id': p.id, 'data-y': p.y }), pn = el('div', { class: 'pn' }), s = el('span', {}, p.y + '년'), nx = el('div', { class: 'next' });
    s.append(el('em', { class: 'age' })); pn.append(el('a', { href: `${UP}p/${p.id}.html` }, p.n), s, el('a', { class: 'src', href: p.g }, `AI ${p.a}종이 권함`), ' ', el('a', { class: 'src', href: 'https://map.naver.com/p/search/' + encodeURIComponent(p.n) }, '길찾기'));
    nx.append(el('button', { type: 'button', class: 'ics' }, '일정에 넣기')); li.append(pn, act(p.id), nx); return li;
  }
  const day = $('#day'); const sat = new Date(); sat.setDate(sat.getDate() + ((6 - sat.getDay() + 7) % 7 || 7));
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; if (day) day.value = iso(sat);
  function ics(name) {
    const d = (day && day.value) || iso(sat), n = new Date(d + 'T00:00'); n.setDate(n.getDate() + 1); const c = s => s.replace(/-/g, '');
    const t = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//born24//KO', 'BEGIN:VEVENT', `UID:${c(d)}-${Date.now()}@born24`, `DTSTAMP:${c(d)}T000000Z`, `DTSTART;VALUE=DATE:${c(d)}`, `DTEND;VALUE=DATE:${c(iso(n))}`, `SUMMARY:${who() === '나' ? '' : who() + '와 '}${name}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const a = el('a', { href: URL.createObjectURL(new Blob([t], { type: 'text/calendar' })), download: `nadeuri-${d}.ics` }); document.body.append(a); a.click(); a.remove();
  }

  // ---- 링크 보내기 (공유 창이 없으면 복사, 복사도 막히면 주소를 보여 준다)
  async function share(title, text, url, out) {
    if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({ title, text, url }); return; } catch (x) { if (x.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(`${text}\n${url}`); out.textContent = '링크를 복사했습니다. 카카오톡이나 문자에 붙여 넣으세요.'; }
    catch { out.textContent = '복사가 막혀 있습니다. 이 주소를 길게 눌러 복사하세요: '; out.append(el('a', { href: url }, url)); }
  }
  // ---- 그림으로 보내기: 지워진 첫 문장을 편지지 한 장으로 그린다 (이 기기 안에서만)
  const pic = $('#pic');
  if (pic) pic.onclick = async () => {
    if (Y === NOW) { $('#picn').textContent = '자를 먼저 당겨 주세요. 지워진 답이 그림이 됩니다.'; return; }
    const W = 1080, P = 84, LH = 104, cv = el('canvas', { width: W, height: 1350 }), g = cv.getContext('2d'), css = getComputedStyle(document.documentElement), c = n => css.getPropertyValue(n).trim(), F = s => `${s} ${css.getPropertyValue('--hand')}`;
    g.fillStyle = c('--paper'); g.fillRect(0, 0, W, 1350); g.textBaseline = 'alphabetic';
    const ids = new Map($$('[data-scope=full] a.pl').map(a => [a.dataset.id, +a.dataset.y || 0])), all = ids.size, yg = [...ids.values()].filter(v => v > Y).length, me = who() === '나';
    const you = me ? '나' : who(), top = `${me ? '' : who() + ', '}여기 ${all}곳${yg === all ? ',' : ' 중'}`, low = yg === all ? `지금 모습은 다 ${you}보다 어려` : `${yg}곳은 지금 모습이 ${you}보다 어려`, say = `${top} ${low}`;
    const words = say + $('.asked').textContent + $('.say').textContent + '우리 어디부터 갈까? 붉은 해는 지금 모습으로 문을 연 해. 년생 기준 그해엔 없던 곳 답: GenRank.com 0123456789';
    await Promise.all(['400 50px', '700 60px'].map(s => document.fonts.load(F(s), words))).catch(() => {});
    g.fillStyle = c('--ink'); g.font = F('700 60px'); g.fillText(top, P, 120); g.fillText(low, P, 200);
    g.fillStyle = c('--muted'); g.font = F('400 36px'); g.fillText($('.asked').firstChild.textContent.trim(), P, 270);
    let x = P, y = 390; const base = () => { g.strokeStyle = c('--line'); g.lineWidth = 2; g.beginPath(); g.moveTo(P, y + 22); g.lineTo(W - P, y + 22); g.stroke(); }; base();
    const put = (t, color, gap) => { const w = Math.max(g.measureText(t).width, gap || 0); if (x + w > W - P && x > P) { x = P; y += LH; base(); if (!t.trim()) return; } if (gap) { g.strokeStyle = color; g.lineWidth = 4; g.setLineDash([14, 9]); g.beginPath(); g.moveTo(x, y + 18); g.lineTo(x + w, y + 18); g.stroke(); g.setLineDash([]); } g.fillStyle = color; g.fillText(t, x + (w - g.measureText(t).width) / 2, y); x += w; };
    for (const n of $('.say').childNodes) {
      g.font = F('400 50px');
      if (n.nodeType === 3) { n.textContent.split(/(?<=\s)/).forEach(t => put(t, c('--ink'))); continue; }
      const nm = $('s', n) ? $('s', n).textContent : n.textContent, w = g.measureText(nm).width;
      if (n.classList.contains('gone')) put(n.dataset.t, c('--red'), w);
      else { const x0 = x; put(nm, c(n.classList.contains('moved') ? '--muted' : '--ink')); if (n.classList.contains('moved')) { g.fillRect(x - w, y - 17, w, 3); put(' ' + n.dataset.t, c('--red')); } }
    }
    y += 190; g.fillStyle = c('--ink'); g.font = F('700 50px'); g.fillText(me ? '어디부터 갈까?' : '우리 어디부터 갈까?', P, y); g.fillStyle = c('--muted'); g.font = F('400 32px'); g.fillText(`붉은 해는 지금 모습으로 문을 연 해. ${Y}년생 기준`, P, y + 58);
    g.fillStyle = c('--wood'); g.fillRect(0, 1210, W, 140); g.fillStyle = c('--ink'); g.font = F('700 40px'); g.fillText('그해엔 없던 곳', P, 1295); g.font = F('400 30px'); const s = '답: GenRank.com'; g.fillText(s, W - P - g.measureText(s).width, 1293);
    const blob = await new Promise(r => cv.toBlob(r, 'image/png')), file = new File([blob], `${Y}.png`, { type: 'image/png' });
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], text: `${say}. 우리 어디부터 갈까? ${location.origin + location.pathname}?y=${Y}` }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    const a = el('a', { href: URL.createObjectURL(blob), download: `born-${Y}.png` }); document.body.append(a); a.click(); a.remove(); $('#picn').textContent = '그림을 저장했습니다.';
  };
  const at = p => new URL(UP + p, location.href).href.split('#')[0].split('?')[0];
  const ask = $('#ask');
  if (ask) ask.onclick = () => {
    const ids = $$('li.on', GL).map(li => li.dataset.id), out = $('.send small', ask.closest('section'));
    if (!ids.length) { out.textContent = '보낼 장소가 없습니다. 지역이나 해를 바꿔 주세요.'; return; }
    share('여기 가 보셨어요?', `${who() === '나' ? '' : who() + ', '}여기 가 보셨어요? 누르기만 하면 돼요.`, `${at('ask.html')}#a=${Y === NOW ? 1965 : Y}~${encodeURIComponent(who())}~${ids.join('.')}`, out);
  };

  // ---- 부모님이 답하는 쪽: ask.html#a=해~누구~장소들
  const A = $('#asks'), picked = {}; let askd = null;
  function pickAsk(b) { const li = b.closest('li'); picked[li.dataset.id] = +b.dataset.v; $$('button', li).forEach(x => x.setAttribute('aria-pressed', x === b)); const n = askd.ids.filter(i => !(i in picked)).length; $('#askn').textContent = n ? `${n}곳 남았습니다. 모르는 곳은 비워 두셔도 됩니다.` : '다 고르셨습니다.'; }
  async function openAsk() {
    const m = (h.get('a') || '').split('~'), ids = (m[2] || '').split('.').filter(x => /^\d+$/.test(x)).slice(0, 30);
    if (!okYear(m[0]) || !ids.length) return;
    const E = $('#askempty'); E.textContent = '장소를 불러오는 중…';
    try {
      const all = new Map((await (await fetch('data/places.json')).json()).places.map(p => [String(p.id), p])), got = ids.filter(i => all.has(i));
      if (!got.length) throw 0;
      askd = { y: m[0], w: m[1] || '엄마', ids: got }; E.hidden = true; $('#asksend').hidden = false;
      $('#askh').textContent = askd.w === '나' ? '여기 가 봤나요?' : `${askd.w}, 여기 가 보셨어요?`; $('#askp').textContent = `${got.length}곳입니다. ‘가 봤다’나 ‘아직’을 누르고 맨 아래에서 답장을 보내 주세요.`;
      A.append(...got.map(i => { const p = all.get(i), li = el('li', { 'data-id': i }); li.append(el('b', {}, p.n), el('span', {}, `${p.y}년에 생겼습니다 · ${p.r}`), act(i)); $$('button', li).forEach(b => b.setAttribute('aria-pressed', 'false')); return li; }));
    } catch { E.hidden = false; E.textContent = '장소를 불러오지 못했습니다. 잠시 뒤 이 쪽을 다시 열어 주세요.'; }
  }
  if (A) { openAsk(); $('#reply').onclick = () => {
    const a = askd.ids.filter(i => picked[i] === 1), b = askd.ids.filter(i => picked[i] === 0);
    if (!a.length && !b.length) { $('#askn').textContent = '한 곳이라도 눌러 주세요.'; return; }
    share('답장', `가 본 곳 ${a.length}곳, 아직인 곳 ${b.length}곳이에요.`, `${at('index.html')}#r=${askd.y}~${encodeURIComponent(askd.w)}~${a.join('.')}~${b.join('.')}`, $('#askn')); }; }

  // ---- 다시 왔을 때: 아직 안 간 곳, 지난번 뒤 새로 나온 이름
  async function back() {
    const K = $('#back'); if (!K) return;
    const yet = Object.values(S.v).filter(v => v === 0).length, bits = [];
    if (replied) bits.push(`${who()} 답장이 왔습니다. ${replied[0]}곳은 가 보셨고 ${replied[1]}곳은 아직입니다.`);
    else if (S.t && yet) bits.push(`지난번(${S.t})에 아직으로 남긴 곳이 ${yet}곳 있습니다.`);
    try {
      const d = await (await fetch(UP + 'data/places.json')).json(), ids = d.places.map(p => p.id);
      if (S.k && S.n && S.n !== d.week) { const old = new Set(S.k), nw = d.places.filter(p => !old.has(p.id)); if (nw.length) bits.push(`그 뒤 AI 답에 새로 나온 곳 ${nw.length}: ${nw.slice(0, 4).map(p => p.n).join(', ')}${nw.length > 4 ? ' 등' : ''}.`); }
      if (!replied || !S.k) S.k = ids; S.n = d.week;
    } catch { /* 못 받으면 지난 기록만 보인다 */ }
    S.t = `${new Date().getMonth() + 1}/${new Date().getDate()}`; save();
    if (bits.length) { K.textContent = bits.join(' ') + ' '; K.append(el('a', { href: '#go' }, '남은 곳 보기')); K.hidden = false; }
  }

  $$('.qt a[href^="#a"]').forEach(a => a.addEventListener('click', () => { const d = $(a.getAttribute('href')); if (d) d.open = true; }));

  // ---- 표에서 찾기, 기록 지우기
  const F = $('#find');
  if (F) F.oninput = () => { const k = F.value.replace(/\s/g, '').toLowerCase(); let n = 0; $$('#all tbody tr').forEach(tr => { const ok = tr.cells[0].textContent.replace(/\s/g, '').toLowerCase().includes(k); tr.hidden = !ok; if (ok) n++; }); const E = $('#noname'); E.hidden = n > 0; E.textContent = `‘${F.value}’은(는) 이번 주 AI 답에 없습니다. 짧게 넣어 보세요.`; };
  const W = $('#wipe'); if (W) W.onclick = () => { try { localStorage.removeItem(KEY); } catch { /* 저장소 없음 */ } $('#wiped').textContent = '지웠습니다.'; };

  names(); back();
  if (S.y && S.y !== NOW && R) setYear(S.y, false); else {
    paint();
    // 처음 온 사람에게는 자가 한 번 저절로 미끄러져 이름이 지워지는 것을 보여 준다. 먼저 손대면 멈춘다.
    if ($('#cnt') && R) { const me = run; setTimeout(() => { if (me === run && Y === NOW) slide(1965, false); }, 1100); }
  }
})();
