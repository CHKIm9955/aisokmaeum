// 시연 영상 녹화: 배포된 사이트를 휴대폰·PC 틀에 띄워 실제로 조작하고, 소개 영상 구성(도입 → 이름 → 기능 4장 → 숫자 → 마무리)으로 찍는다.
// 실행: node demo/record.js https://chkim9955.github.io/aisokmaeum/  → demo/out/*.webm, demo/out/cues.json
// 소리는 여기서 넣지 않는다. 내레이션 문장(demo/audio/narration.json)을 시작한 시각을 cues.json 에 적어 두면 demo/mix.py 가 목소리와 음악을 입힌다.
// 앞 문장이 끝나야 다음 문장을 시작하므로, 장면 길이는 문장 길이를 따라간다.
// 화면 속 기기는 같은 주소의 iframe 이라 휴대폰용 배치(@media max-width:600px)와 PC 배치가 실제 그대로 나온다.
// 화면에 나오는 AI 답, 여행지 수, 이맘때와 제철 주말의 비율, 문장 수, 쪽 수는 모두 그날 배포된 사이트에서 읽는다.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = (process.argv[2] || 'https://chkim9955.github.io/aisokmaeum/').replace(/\/?$/, '/');
const W = 1920, H = 1080;
const PHONE = { z: 1.5 }, DESK = { z: 1.2 };  // 틀 안 화면: 휴대폰 390×668 을 1.5배, PC 960×600 을 1.2배
const TITLE = 'AI 추천 여행지, 그 주말의 10년을 소리로 듣습니다';
const CHAPTERS = ['캡처에 빨간 펜', '여행 달력', '제철 소식', '떠나기 전 확인'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 내레이션 문장과 길이(초). 파일이 없으면 글자만 띄우고 3.5초씩 기다린다
const LINES = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'audio', 'narration.json'), 'utf8')); } catch (e) { return []; } })();
const LINE = Object.fromEntries(LINES.map((n) => [n.id, n]));

const STAGE = `<!doctype html><html lang="ko"><meta charset="utf-8"><title>시연</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@700&display=swap">
<style>
:root{--paper:#f4f1e8;--desk:#e6e0cf;--ink:#1c1b18;--muted:#6a665c;--rule:#cfc8b6;--good:#2f6b4f;--bad:#b4432d;--gold:#e9b53c;--ease:cubic-bezier(.2,.7,.2,1);
  --sans:"Pretendard Variable",Pretendard,"Noto Sans CJK KR","Noto Sans KR",sans-serif;--serif:"Noto Serif KR","Noto Serif CJK KR",serif}
*{box-sizing:border-box;margin:0;padding:0}
body{width:${W}px;height:${H}px;overflow:hidden;background:var(--desk);color:var(--ink);font-family:var(--sans);letter-spacing:-.01em;word-break:keep-all}
em{font-style:normal;background:linear-gradient(transparent 64%,#e9b53c99 64%)}

/* 기기 틀: 휴대폰과 PC. 안의 화면은 실제 사이트. 다음 화면을 안 보이는 틀에 미리 열어 두었다가 바꾼다 (셋째 틀은 지도 전용) */
.dev{position:absolute;background:var(--ink);box-shadow:0 30px 70px #1c1b182e;transition:opacity .45s ease,transform .7s var(--ease)}
.dev.off{opacity:0;transform:translateY(46px);pointer-events:none}
/* 같은 모양끼리 바꿀 때(휴대폰 → 휴대폰): 틀은 그대로 있고, 새 화면이 아래에 놓인 채 앞 화면이 위에서 걷힌다 */
.dev.still,.dev.still.off{transform:none;transition:opacity .4s ease}
.dev.still:not(.off){transition:none}
.scr{position:relative;overflow:hidden;background:var(--paper)}
iframe{border:0;display:block;transform-origin:0 0}
.dev.phone{left:150px;top:25px;padding:14px;border-radius:46px}
.dev.phone .scr{width:585px;height:1002px;border-radius:32px}
.dev.phone iframe{width:390px;height:668px;transform:scale(${PHONE.z})}
.dev.phone .bar{display:none}
.dev.desk{left:80px;top:138px;padding:0 1px 1px;border-radius:12px}
.dev.desk .scr{width:1152px;height:720px;border-radius:0 0 11px 11px}
.dev.desk iframe{width:960px;height:600px;transform:scale(${DESK.z})}
.bar{display:flex;align-items:center;gap:8px;height:40px;padding:0 16px;color:#cfc8b6;font-size:15px}
.bar i{width:11px;height:11px;border-radius:50%;background:#6a665c}
.bar span{margin-left:14px;background:#33312c;padding:4px 16px;border-radius:999px}
#p{position:absolute;left:-3000px;top:0;width:390px;height:668px;visibility:hidden}
.hl{position:absolute;border:3px solid var(--bad);border-radius:10px;opacity:0;box-shadow:0 0 0 3000px #1c1b1826;pointer-events:none;
  transition:opacity .3s,left .45s var(--ease),top .45s var(--ease),width .45s var(--ease),height .45s var(--ease)}
.hl.on{opacity:1}

/* 기기 옆 글: 장, 작은 제목, 큰 제목, 내레이션 문장, 숫자 */
#copy{position:absolute;top:120px;bottom:120px;display:flex;flex-direction:column;justify-content:center}
body.phone #copy{left:870px;right:110px}
body.desk #copy{left:1296px;right:64px}
#ch{display:flex;align-items:center;gap:14px;min-height:34px;margin-bottom:30px;font:600 23px var(--sans);color:var(--bad)}
#ch b{font:700 26px var(--serif)}
#ch:not(:empty)::after{content:"";width:90px;height:1px;background:var(--bad)}
#k{font-size:26px;color:var(--muted);margin-bottom:14px;min-height:36px}
#t{font:700 62px/1.28 var(--serif);letter-spacing:-.04em}
#s{font-size:31px;line-height:1.6;margin-top:30px;color:#3b3a35}
#x{margin-top:40px}
body.desk #ch{font-size:19px;margin-bottom:22px}
body.desk #ch b{font-size:22px}
body.desk #k{font-size:21px}
body.desk #t{font-size:44px}
body.desk #s{font-size:25px;margin-top:24px}
.in{animation:rise .62s var(--ease) both}
#t.in{animation-delay:.07s}
#s.in{animation-delay:.18s}
#x.in{animation-delay:.3s}
@keyframes rise{from{opacity:0;transform:translateY(24px)}to{opacity:1;transform:none}}
#prog{position:absolute;top:58px;display:flex;gap:30px;font-size:20px;color:#a39d8c;transition:opacity .4s}
body.phone #prog{left:870px}
body.desk #prog{left:1296px;gap:16px;font-size:15.5px}
#prog span{padding-bottom:8px;border-bottom:2px solid transparent;white-space:nowrap}
#prog .done{color:var(--muted)}
#prog .on{color:var(--ink);font-weight:700;border-color:var(--ink)}
#foot{position:absolute;bottom:44px;display:flex;justify-content:space-between;align-items:baseline;border-top:1px solid var(--ink);padding-top:14px;font-size:20px;color:var(--muted)}
body.phone #foot{left:870px;right:110px}
body.desk #foot{left:80px;right:64px}
#foot b{font:700 22px var(--serif);color:var(--ink);background:linear-gradient(transparent 64%,#e9b53c99 64%)}
.vs{display:flex;align-items:flex-end;gap:36px}
.vs div{display:flex;flex-direction:column;gap:8px}
.vs b{font:700 150px/1 var(--serif);letter-spacing:-.05em}
.vs b small{font-size:60px;margin-left:4px}
.vs .was b{color:var(--bad)}
.vs .best b{color:var(--good)}
.vs div>span{font-size:27px;color:var(--muted)}
.vs i{font:400 70px/1.7 var(--sans);color:#a39d8c}
.vsn{margin-top:22px;font-size:22px;color:var(--muted)}

/* 화면 전체를 쓰는 장면: 도입, 이름, 숫자, 마무리 */
#card{position:absolute;inset:0;z-index:5;background:var(--paper);display:flex;align-items:center;justify-content:center;transition:opacity .4s}
#card.off{opacity:0;pointer-events:none}
#cc{position:absolute;left:120px;right:120px;bottom:62px;z-index:6;text-align:center;font-size:33px;color:#4a4740}
#wipe{position:absolute;inset:0;z-index:9;background:var(--ink);display:flex;align-items:center;justify-content:center;clip-path:inset(0 100% 0 0)}
#wipe.move{transition:clip-path .5s cubic-bezier(.7,0,.3,1)}
#wipe b{font:700 54px var(--serif);color:var(--paper);letter-spacing:-.03em;box-shadow:inset 0 -.16em 0 var(--gold)}
.anim{opacity:0}
.go .anim{animation:rise .75s var(--ease) both;animation-delay:var(--d,0s)}

.hook{width:1380px;display:flex;flex-direction:column;gap:30px}
.hk{font-size:32px;color:var(--muted)}
.row{display:flex;opacity:0;transform:translateY(22px);transition:opacity .5s,transform .6s var(--ease)}
.row.in{opacity:1;transform:none}
.row.q{justify-content:flex-end}
.bub{max-width:1180px;padding:26px 40px;font-size:40px;line-height:1.55}
.q .bub{background:var(--ink);color:var(--paper);border-radius:30px 30px 6px 30px}
.a .bub{min-width:920px;background:#fbf9f3;border:1px solid var(--rule);border-radius:30px 30px 30px 6px}
.row.a small{display:block;font-size:24px;color:var(--muted);margin-bottom:10px}
#atext .c{opacity:0}
#atext mark{background:none;color:inherit;transition:box-shadow .5s}
.hit #atext mark{box-shadow:inset 0 -.42em 0 #e9b53c99}
.pw{display:grid;grid-template-rows:0fr;margin-top:-30px;transition:grid-template-rows .7s var(--ease),margin-top .7s var(--ease)}
.pw>div{min-height:0;overflow:hidden}
.punch-on .pw{grid-template-rows:1fr;margin-top:0}
.punch{margin-top:34px;text-align:center;font:700 86px/1.3 var(--serif);letter-spacing:-.04em;opacity:0;transform:translateY(26px);transition:opacity .6s,transform .7s var(--ease)}
.punch small{display:block;margin-top:20px;font:400 30px var(--sans);letter-spacing:-.01em;color:var(--muted)}
.punch-on .punch{opacity:1;transform:none}

.brand{text-align:center}
.bk{font-size:27px;color:var(--muted)}
.brand h1{margin-top:26px;font:700 112px/1.22 var(--serif);letter-spacing:-.05em}
.brand h1 span{display:block}
.eq{display:flex;justify-content:center;align-items:center;gap:34px;margin-top:64px;padding-top:44px;border-top:3px double var(--ink)}
.eq>*{opacity:0;transform:translateY(20px);transition:opacity .5s,transform .6s var(--ease)}
.eq div{display:flex;flex-direction:column;gap:8px;min-width:310px}
.eq b{font:700 54px/1.1 var(--serif);letter-spacing:-.04em}
.eq span{font-size:24px;color:var(--muted)}
.eq i{font:400 50px var(--sans);color:#a39d8c}
.eq .res b{color:var(--good)}
.eq-on .eq>*{opacity:1;transform:none}
.eq-on .eq>:nth-child(2),.eq-on .eq>:nth-child(3){transition-delay:1.5s}
.eq-on .eq>:nth-child(4),.eq-on .eq>:nth-child(5){transition-delay:3.4s}

.stats{width:1600px;text-align:center}
.st{font:700 66px/1.3 var(--serif);letter-spacing:-.04em}
.sg{display:grid;grid-template-columns:repeat(4,1fr);margin-top:64px;border-top:1px solid var(--ink);border-bottom:1px solid var(--ink)}
.sg div{padding:46px 10px 42px;display:flex;flex-direction:column;gap:14px}
.sg div+div{border-left:1px solid var(--rule)}
.sg b{font:700 104px/1 var(--serif);letter-spacing:-.05em}
.sg b small{font-size:44px;margin-left:4px}
.sg div>span{font-size:25px;line-height:1.45;color:var(--muted)}
.sf{margin-top:34px;font-size:23px;color:var(--muted)}

.end{text-align:center}
.tag{font:700 96px/1.3 var(--serif);letter-spacing:-.05em}
.tag span{display:block}
.sig{margin-top:56px;opacity:0;transform:translateY(20px);transition:opacity .7s,transform .7s var(--ease)}
.sig-on .sig{opacity:1;transform:none}
.sig h2{display:inline-block;padding-top:30px;border-top:3px double var(--ink);font:700 40px var(--serif);letter-spacing:-.03em}
.url{margin-top:14px;font:600 34px var(--sans)}
.cred{margin-top:28px;font-size:21px;line-height:1.7;color:var(--muted)}
</style>
<body class="phone">
${[0, 1, 2].map((i) => `<div class="dev phone off" id="d${i}"><div class="bar"><i></i><i></i><i></i><span>chkim9955.github.io/aisokmaeum</span></div><div class="scr"><iframe id="v${i}" allow="clipboard-write"></iframe><div class="hl"></div></div></div>`).join('\n')}
<iframe id="p"></iframe>
<div id="prog" style="opacity:0">${CHAPTERS.map((c, i) => `<span>0${i + 1} ${c}</span>`).join('')}</div>
<div id="copy"><div id="ch"></div><div id="k"></div><div id="t"></div><div id="s"></div><div id="x"></div></div>
<div id="foot"><b>10년을 소리로</b><span>출처: GenRank.com · 날씨 기록: NOAA · 예보: Open-Meteo</span></div>
<div id="card"></div><div id="cc"></div><div id="wipe"><b>10년을 소리로</b></div>
</body></html>`;

// 무대 쪽 동작 (무대 페이지 안에서 돈다). 글은 모두 textContent 나 esc() 를 거쳐 넣는다
function stageInit(chapters) {
  const $ = (s) => document.querySelector(s);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const replay = (el) => { el.classList.remove('in'); void el.offsetWidth; el.classList.add('in'); };
  const card = $('#card');
  const S = (window.S = {});

  // 쓸 글자의 글꼴 조각을 미리 받아 둔다 (녹화 중에 글꼴이 바뀌어 보이지 않게)
  S.ready = (text) => Promise.race([wait(6000), Promise.all(['400 30px "Pretendard Variable"', '600 30px "Pretendard Variable"', '700 30px "Pretendard Variable"', '700 60px "Noto Serif KR"']
    .map((f) => document.fonts.load(f, text))).catch(() => {})]);
  // 안 보이는 틀 i 를 휴대폰이나 PC 모양으로 바꿔 둔다 (그 안에 다음 화면을 미리 연다)
  S.devMode = (i, m) => { $('#d' + i).className = 'dev off ' + m; };
  // 틀 i 를 올리고 다른 틀은 내린다. 옆 글도 같은 순간에 바꾼다
  S.swap = (i, m, n, k, t, s) => {
    document.querySelectorAll('.hl').forEach((h) => h.classList.remove('on'));
    // 같은 모양끼리(휴대폰 → 휴대폰)는 틀을 움직이지 않고 화면만 바꾼다
    const now = $('.dev:not(.off)'), inc = $('#d' + i), same = !!now && now !== inc && now.classList.contains(m);
    document.body.className = m;
    document.querySelectorAll('.dev').forEach((d) => {
      d.classList.toggle('still', same && (d === now || d === inc));
      d.style.zIndex = same && d === inc ? 1 : same && d === now ? 2 : '';
      d.classList.toggle('off', d !== inc);
    });
    if (n != null) S.chapter(n);
    if (t != null) S.say(k, t, s);
  };
  S.hl = (r) => {
    if (!r) { document.querySelectorAll('.hl').forEach((h) => h.classList.remove('on')); return; }
    const h = $('.dev:not(.off) .hl');
    if (!h) return;
    const pos = { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' };
    if (h.classList.contains('on')) Object.assign(h.style, pos);
    else { h.style.transition = 'none'; Object.assign(h.style, pos); void h.offsetWidth; h.style.transition = ''; }  // 꺼져 있었으면 그 자리에서 나타난다
    h.classList.add('on');
  };
  S.say = (k, t, s) => {
    [['k', k], ['t', t], ['s', s]].forEach(([id, v]) => {
      const el = $('#' + id);
      if (v == null || el.textContent === v) return;
      el.textContent = v;
      replay(el);
    });
  };
  S.extra = (html) => { const x = $('#x'); x.innerHTML = html || ''; if (html) replay(x); };
  S.chapter = (n) => {
    document.querySelectorAll('#prog span').forEach((sp, i) => { sp.className = i + 1 < n ? 'done' : i + 1 === n ? 'on' : n > chapters.length ? 'done' : ''; });
    $('#prog').style.opacity = n ? 1 : 0;
    const ch = $('#ch');
    ch.innerHTML = n && n <= chapters.length ? '<b>0' + n + '</b>' + esc(chapters[n - 1]) : '';
    if (ch.innerHTML) replay(ch);
  };
  S.cc = (t) => { $('#cc').textContent = t || ''; };
  S.go = () => { card.firstElementChild.classList.add('go'); };
  S.cardOn = (on) => { card.classList.toggle('off', !on); };
  S.count = () => {
    document.querySelectorAll('[data-to]').forEach((el) => {
      const to = +el.dataset.to, t0 = performance.now(), ms = 1100;
      el.removeAttribute('data-to');
      const step = (now) => {
        const p = Math.min(1, (now - t0) / ms);
        el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))).toLocaleString('ko-KR');
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  };
  // 장면 사이: 먹색 판이 왼쪽에서 덮고(wipeIn), 내용을 바꾼 뒤, 오른쪽으로 걷힌다(wipeOut)
  S.wipeIn = async () => { const w = $('#wipe'); w.classList.add('move'); w.style.clipPath = 'inset(0 0 0 0)'; await wait(520); };
  S.wipeOut = async () => {
    const w = $('#wipe');
    w.style.clipPath = 'inset(0 0 0 100%)';
    await wait(520);
    w.classList.remove('move');
    w.style.clipPath = 'inset(0 100% 0 0)';
  };

  // 도입: 실제 질문과 AI 답(GenRank.com 측정)을 대화처럼 보여 준다
  S.hook = (ex) => {
    const line = (t) => {
      let out = '', i = 0;
      const hits = [];
      ex.names.forEach((n) => { let at = t.indexOf(n); while (at >= 0) { if (!hits.some((h) => at < h[1] && at + n.length > h[0])) hits.push([at, at + n.length]); at = t.indexOf(n, at + n.length); } });
      hits.sort((a, b) => a[0] - b[0]).forEach(([a, b]) => { out += esc(t.slice(i, a)) + '<mark>' + esc(t.slice(a, b)) + '</mark>'; i = b; });
      return '<p>' + out + esc(t.slice(i)) + '</p>';
    };
    card.innerHTML = '<div class="hook"><p class="hk">AI에게 물었습니다</p><div class="row q"><p class="bub">' + esc(ex.question) + '</p></div>' +
      '<div class="row a"><div class="bub"><small>' + esc(ex.model) + '의 답 · GenRank.com ' + esc(ex.week) + '</small><div id="atext">' + ex.lines.map(line).join('') + '</div></div></div>' +
      '<div class="pw"><div><p class="punch">어디는 있는데, <em>언제</em>가 없습니다.' + (ex.fact ? '<small>' + esc(ex.fact) + '</small>' : '') + '</p></div></div></div>';
    // 답은 한 글자씩 나타난다
    const walk = document.createTreeWalker($('#atext'), NodeFilter.SHOW_TEXT);
    const texts = [];
    while (walk.nextNode()) texts.push(walk.currentNode);
    texts.forEach((node) => {
      const frag = document.createDocumentFragment();
      [...node.textContent].forEach((c) => { const sp = document.createElement('span'); sp.className = 'c'; sp.textContent = c; frag.appendChild(sp); });
      node.replaceWith(frag);
    });
  };
  S.hookQ = () => { $('.hook .q').classList.add('in'); };
  S.hookA = async (ms) => {
    $('.hook .a').classList.add('in');
    await wait(350);
    const cs = [...document.querySelectorAll('#atext .c')], each = ms / Math.max(1, cs.length);
    for (let i = 0; i < cs.length; i++) { cs[i].style.opacity = 1; if (i % 2) await wait(each * 2); }
  };
  S.hookHit = () => { $('.hook').classList.add('hit'); };
  S.hookPunch = () => { $('.hook').classList.add('punch-on'); };

  S.brand = (places) => {
    card.innerHTML = '<div class="brand"><p class="bk anim">GenRank.com AI 추천 데이터 × 지난 10년 날씨 기록</p>' +
      '<h1><span class="anim" style="--d:.15s">AI 추천 여행지,</span><span class="anim" style="--d:.4s"><em>그 주말의 10년</em>을 소리로 듣습니다</span></h1>' +
      '<div class="eq"><div><b>' + esc(places) + '곳</b><span>AI가 추천한 국내 여행지</span></div><i>×</i><div><b>10년</b><span>기상관측소 48곳의 날씨 기록</span></div><i>=</i>' +
      '<div class="res"><b>제철 주말</b><span>좋은 날이 가장 많았던 주말</span></div></div></div>';
  };
  S.brandEq = () => { $('.brand').classList.add('eq-on'); };

  S.stats = (items) => {
    card.innerHTML = '<div class="stats"><p class="st anim">AI의 추천에, 10년의 날씨를 더했습니다</p><div class="sg">' +
      items.map((s, i) => '<div class="anim" style="--d:' + (0.2 + i * 0.15) + 's"><b><span data-to="' + (+s.n) + '">0</span><small>' + esc(s.u) + '</small></b><span>' + esc(s.l) + '</span></div>').join('') +
      '</div><p class="sf anim" style="--d:.9s">출처: GenRank.com API · NOAA 관측 기록(GSOD) · Open-Meteo 예보</p></div>';
  };
  S.end = (title, url) => {
    card.innerHTML = '<div class="end"><p class="tag"><span class="anim" style="--d:.2s">어디로 갈지는 AI에게,</span><span class="anim" style="--d:2s"><em>언제</em> 갈지는 지난 10년의 소리로</span></p>' +
      '<div class="sig"><h2>' + esc(title) + '</h2><p class="url">' + esc(url) + '</p>' +
      '<p class="cred">AI 추천: GenRank.com API · 날씨 기록: NOAA GSOD 2015~2024 · 예보: Open-Meteo · 좌표: Wikidata · 지도: OpenStreetMap<br>' +
      '코드·문구·디자인: Claude(Claude Code) · 내레이션: ElevenLabs AI 음성 · 음악: Suno</p></div></div>';
  };
  S.endSig = () => { $('.end').classList.add('sig-on'); };
}

// 제목이 붙어 있는 요약 줄에 가리지 않게 내려간다
async function to(f, sel, off = 16, smooth = true) {
  await f.evaluate(([q, o, sm]) => {
    const el = document.querySelector(q), bar = document.querySelector('.jump');
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - (bar ? bar.offsetHeight : 0) - o, behavior: sm ? 'smooth' : 'instant' });
  }, [sel, off, smooth]);
  await sleep(smooth ? 1000 : 120);
}

// 누른 자리에 원이 퍼지는 것을 보여 주고 누른다
async function tap(f, sel) {
  const ok = await f.evaluate((q) => {
    const el = document.querySelector(q);
    if (!el) return false;
    const r = el.getBoundingClientRect(), d = document.createElement('div');
    d.style.cssText = `position:fixed;left:${r.left + r.width / 2 - 26}px;top:${r.top + r.height / 2 - 26}px;width:52px;height:52px;` +
      'border-radius:50%;border:3px solid #b4432d;background:#b4432d33;z-index:99999;pointer-events:none';
    document.body.appendChild(d);
    d.animate([{ transform: 'scale(.5)', opacity: 1 }, { transform: 'scale(1)', opacity: 1, offset: 0.55 }, { transform: 'scale(1.35)', opacity: 0 }], { duration: 750, easing: 'ease-out', fill: 'forwards' });
    setTimeout(() => d.remove(), 800);
    return true;
  }, sel);
  if (!ok) return false;
  await sleep(480);
  await f.evaluate((q) => { const el = document.querySelector(q); if (el) el.click(); }, sel);
  return true;
}
const has = (f, sel) => f.$$eval(sel, (x) => x.length).catch(() => 0);
// 접어 둔 구획(details.fold): 화면 밖에서 준비할 때는 바로 펼치고(unfold), 보여 줄 때는 제목 줄을 눌러 펼친다(tapFold)
const unfold = (f, sel) => f.evaluate((q) => {
  for (let el = document.querySelector(q); el; el = el.parentElement) if (el.tagName === 'DETAILS') el.open = true;
}, sel).catch(() => {});
async function tapFold(f, sel) {
  await f.evaluate((q) => { const d = document.querySelector(q), m = d && d.closest('#more'); if (m) m.open = true; }, sel).catch(() => {});
  const closed = await f.$eval(sel, (d) => d.tagName === 'DETAILS' && !d.open).catch(() => false);
  if (!closed) return false;
  await tap(f, sel + ' > summary');
  await sleep(350);
  return true;
}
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
  const t00 = Date.now();  // 녹화는 페이지가 생길 때 시작한다
  const page = await ctx.newPage();
  await page.route(BASE + '__stage', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: STAGE }));
  await page.goto(BASE + '__stage');
  await page.evaluate(stageInit, CHAPTERS);
  const st = (name, ...args) => page.evaluate(([n, a]) => window.S[n](...a), [name, args]);

  const fresh = Date.now();  // CDN에 남은 옛 HTML을 피한다
  let nth = 0;
  const load = async (id, p) => {
    const url = BASE + p + (p.includes('?') ? '&' : '?') + 'fresh=' + fresh + '-' + (++nth);
    await page.evaluate(([i, u]) => new Promise((ok) => { const v = document.getElementById(i); v.onload = ok; v.src = u; }), [id, url]);
    await sleep(350);
    return (await page.$('#' + id)).contentFrame();
  };
  // 틀은 셋(d0, d1, d2). 쪽을 옮길 때는 안 보이는 틀에 다음 화면을 미리 열어 두고(prepare) 장면이 바뀌는 순간에
  // 올린다(show). 그래서 빈 화면이 나오지 않는다. d2 는 지도 전용이다 (타일을 받는 데 오래 걸릴 수 있어 일찍 열어 둔다)
  let cur = 0, Z = PHONE.z;
  const open = (p) => load('v' + cur, p);
  const prepare = async (mode, p, prep, i = (cur === 0 ? 1 : 0)) => {
    await st('devMode', i, mode);
    const fr = await load('v' + i, p);
    if (prep) await prep(fr);
    return { i, mode, f: fr };
  };
  const show = async (next, chapter, k, t, s) => {
    await st('swap', next.i, next.mode, chapter, k, t, s);
    cur = next.i;
    Z = (next.mode === 'desk' ? DESK : PHONE).z;
    await sleep(620);
    return next.f;
  };
  // 화면 속 한 곳을 테두리로 짚는다
  const spot = async (f, sel, pad = 8) => {
    const r = await f.evaluate((q) => {
      const el = document.querySelector(q);
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { x: b.left, y: b.top, w: b.width, h: b.height, vw: innerWidth, vh: innerHeight };
    }, sel).catch(() => null);
    if (!r || !r.w) return st('hl', null);
    const x0 = Math.max(4, r.x - pad), y0 = Math.max(4, r.y - pad), x1 = Math.min(r.vw - 4, r.x + r.w + pad), y1 = Math.min(r.vh - 4, r.y + r.h + pad);
    if (y1 - y0 < 16) return st('hl', null);
    return st('hl', { x: x0 * Z, y: y0 * Z, w: (x1 - x0) * Z, h: (y1 - y0) * Z });
  };
  // 내레이션: 앞 문장이 끝난 뒤에 시작하고, 시작한 시각을 적어 둔다
  const cues = [], sounds = [];
  let until = 0;
  const rest = async (extra = 0) => { const gap = until - Date.now() + extra; if (gap > 0) await sleep(gap); };
  const voice = async (id) => {
    await rest();
    const n = LINE[id] || { text: '', sec: 3.5 };
    cues.push({ id, at: +((Date.now() - t00) / 1000).toFixed(2) });
    until = Date.now() + n.sec * 1000 + 380;
    return n.text;
  };
  const wipe = async (mid) => { await st('wipeIn'); await mid(); await sleep(120); await st('wipeOut'); };

  // 준비 (영상에서는 잘라 낸다): 첫 화면을 틀 안에 열고, 그날 자료에서 보여 줄 것을 읽는다
  let f = await open('');
  const info = await f.evaluate(() => {
    const D = JSON.parse(document.getElementById('data').textContent);
    const names = D.places.map((p) => p.n).sort((a, b) => b.length - a.length);
    // 근거 구획(#why)의 큰 숫자 두 줄: "0개 / 이번 주 AI 답 216문장 가운데…", "2% → 82% / AI 6곳이 모두 추천한 31곳…"
    const facts = [...document.querySelectorAll('#why .facts > div')].map((d) => d.textContent.replace(/\s+/g, ' ').trim());
    const vs = (facts.find((t) => /모두 추천한/.test(t)) || '').match(/(\d+)%[^%]*?(\d+)%.*?모두 추천한\s*([\d,]+)곳/);
    const li = [...document.querySelectorAll('#cal li, #cal p')].find((el) => el.textContent.includes('소개한 문장'));
    const sent = li && li.textContent.match(/소개한 문장 ([\d,]+)개/);
    const bolds = li ? li.querySelectorAll('b') : [];
    const bold = bolds[bolds.length - 1];  // 마지막 굵은 글: 몇 월인지 말한 문장이 몇 개인가
    // 도입에 띄울 AI 답: 화면에 넘치지 않게 한 문장은 56자까지, 모두 네 줄(한 줄 약 28자)까지
    const lines = [];
    let rows = 0;
    (D.ex ? D.ex.t.split('\n') : []).slice(0, 3).forEach((t) => {
      const cut = t.length > 56 ? t.slice(0, 54).replace(/\s+\S*$/, '') + '…' : t, need = Math.ceil(cut.length / 28);
      if (!lines.length || rows + need <= 4) { lines.push(cut); rows += need; }
    });
    const top = document.querySelector('.swap3 .pname, #months .pname');
    // 문장 수: 몇 월에 가라고 말한 문장이 몇 개인가 (머리글 아래 부제의 data-said, data-when. 문장 전부는 said.html)
    const subEl = document.querySelector('.lead .sub[data-said]');
    const sd = subEl && [null, subEl.dataset.when, subEl.dataset.said];
    return {
      said: sd && { n: sd[2], month: +sd[1] },
      places: D.places.length, total: D.total, week: D.weekShort,
      vs: vs && { n: vs[3], now: +vs[1], best: +vs[2] },
      ex: D.ex && { model: D.ex.m, question: D.ex.q, text: D.ex.t, week: D.weekShort, lines, names: names.filter((n) => lines.some((t) => t.includes(n))),
        fact: sent && bold ? 'AI 답 ' + sent[1] + '문장 가운데 ' + bold.textContent.replace(/\.$/, '') + (/다$/.test(bold.textContent.replace(/\.$/, '')) ? '' : '뿐입니다') : '' },
      placeHref: top ? top.getAttribute('href') : null,
    };
  });
  const pages = await page.evaluate(async (u) => { try { return (await (await fetch(u)).text()).split('<loc>').length - 1; } catch (e) { return 0; } }, BASE + 'sitemap.xml');
  // 1장에서 올릴 캡처: 그날의 실제 AI 답(GenRank.com 이 받은 답)을 휴대폰 채팅 화면처럼 띄워 찍는다. 녹화와 다른 창에서 찍어 영상에는 안 나온다
  const capPng = info.ex ? await (async () => {
    const c2 = await browser.newContext({ viewport: { width: 390, height: 760 }, deviceScaleFactor: 3, locale: 'ko-KR' });
    const p2 = await c2.newPage();
    const esc = (t) => String(t).replace(/[&<]/g, (ch) => ({ '&': '&amp;', '<': '&lt;' })[ch]);
    await p2.setContent('<!doctype html><meta charset="utf-8"><body style="margin:0;background:#fff;color:#111;font:16px/1.75 \'Noto Sans CJK KR\',\'Noto Sans KR\',sans-serif">' +
      '<div style="padding:10px 18px 0;font-size:12px;display:flex;justify-content:space-between"><span>9:41</span><span>LTE</span></div>' +
      '<div style="padding:12px 18px;border-bottom:1px solid #e6e6e6;font-weight:700;font-size:17px">' + esc(info.ex.model) + '</div>' +
      '<div style="margin:18px 16px 4px auto;width:max-content;max-width:72%;background:#f0f0f0;border-radius:18px;padding:9px 15px">' + esc(info.ex.question) + '</div>' +
      '<div style="padding:16px 18px 26px;white-space:pre-wrap">' + esc(info.ex.text) + '</div></body>');
    const h = await p2.evaluate(() => Math.ceil(document.body.getBoundingClientRect().height));   // 글이 끝나는 데까지만 찍는다
    await p2.setViewportSize({ width: 390, height: Math.min(1500, Math.max(360, h)) });
    const buf = await p2.screenshot();
    await c2.close();
    return buf;
  })().catch(() => null) : null;
  // 이번 주말 판에서 보여 줄 조건은 화면 밖 틀에서 미리 고른다 (저장된 조건은 지워 둔다)
  const best = await (async () => {
    const pf = await load('p', 'weekend.html');
    const b = await bestSetup(pf);
    await pf.evaluate(() => localStorage.removeItem('weekend-prefs'));
    await page.evaluate(() => document.getElementById('p').remove());
    return b;
  })().catch(() => ({ origin: '서울', day: 'sat' }));
  const wk = 'weekend.html?from=' + encodeURIComponent(best.origin) + '&day=' + best.day;
  if (info.ex) await st('hook', info.ex);
  else await page.evaluate(() => { document.getElementById('card').innerHTML = '<div class="hook punch-on"><p class="punch">AI는 어디만 말하고, <em>언제</em>는 말하지 않습니다.</p></div>'; });
  await st('ready', JSON.stringify(info) + LINES.map((n) => n.text).join('') + CHAPTERS.join('') + TITLE +
    'AI 답 캡처에 빨간 펜 캡처를 올리면 그 그림 위에 갈 날짜가 적힙니다 맨 위에는 총평: 몇 월을 말했나 글자는 기기 안에서만, 고친 그림은 저장·보내기 한 달에 한 곳, 그곳의 제철 주말 마음에 안 드는 달은 ‘다른 곳’ 내 캘린더에 넣고 링크로 보냅니다 ' +
    '매주 월요일, 이번 주 제철 소식 언제 가면 좋을까 떠나기 전, 실제 예보로 한 번 더 피할 곳엔 이유와 대신 갈 곳 예보가 좋은 곳부터 전국 AI 추천지를 지도 한 장에 AI가 실제로 한 말, 그대로 같은 곳, 다른 주말 ' +
    '이맘때 좋은 날 평균 지난 기록 다시 올 이유 근거 지도 장소 페이지 이번 주말 판 어디는 있는데, 언제가 없습니다 물었습니다 측정 관측소 쪽 일 곳 숫자 0123456789%' +
    '10년 기록표: 칸 하나가 하루, 한 줄이 한 해 다시 열면, 달라진 것부터 캘린더 구독, 그리고 2027년 연휴 연차를 붙이면 길어지는 연휴 문장 중 몇 월을 말한 문장 개 전부 공개');
  await sleep(500);
  // 첫 화면(눈 감고 두 곳 듣기)에 쓸 소리 셋: 첫 짝, 정한 뒤의 한 줄(3초), 다섯 짝 뒤의 이중주. 모두 사이트가 내는 그 소리다
  // PICKS 는 [보기 전, 본 뒤] 고른 곳이 AI 6곳 모두 권한 곳인지(1): 첫 짝은 다른 쪽을 골랐다가 AI를 따라 바꾼다
  const PICKS = [[0, 1], [1, 1], [0, 1], [0, 0], [0, 1]];
  const pickAll = (n) => f.evaluate(([ps, k]) => { ps.slice(0, k).forEach((t, i) => {
    const p = window.Blind.pairs[i], top = p[0].a >= p[1].a ? 0 : 1, next = document.querySelector('.bopen .bnext');
    if (next) next.click();
    window.Blind.pick(t[0] ? top : 1 - top); window.Blind.pick(t[1] ? top : 1 - top);
  }); }, [PICKS, n]);
  const blind = await f.evaluate(() => {
    const B = window.Blind;
    if (!B || !B.renderTune || !document.querySelector('#blind .bplay')) return null;
    return B.render(0).then((r) => ({ wav: r.wav, sec: r.buffer.duration, top: B.pairs[0][0].a >= B.pairs[0][1].a ? 0 : 1 }));
  }).catch(() => null);
  if (blind) {
    await pickAll(5);
    const t = await f.evaluate(async () => {
      const a = await window.Blind.renderTune(null, [0]), b = await window.Blind.renderTune();
      return [[a.wav, a.buffer.duration], [b.wav, b.buffer.duration]];
    });
    blind.line = t[0][1]; blind.tune = t[1][1];
    [['pair.wav', blind.wav], ['line.wav', t[0][0]], ['tune.wav', t[1][0]]].forEach(([n, w]) => fs.writeFileSync('demo/out/' + n, Buffer.from(w, 'base64')));
    await f.evaluate(() => Object.keys(localStorage).filter((k) => /blind/.test(k)).forEach((k) => localStorage.removeItem(k)));
    f = await open('');
    await st('ready', 'AI 6곳이 권하면, 내 선택이 바뀔까? 이름은 가린 채 귀로만 왼쪽 귀 한 곳 오른쪽 귀 한 곳 추천 수만 공개 그대로 둘까, 바꿀까 두 귀로 한 줄 왼쪽은 AI, 오른쪽은 나 다섯 짝 뒤 보기 전의 나, 본 뒤의 나 ' +
      'AI와 나의 이중주 다섯 짝이 한 곡으로 친구에게 내 성부 보내기 친구와 나의 이중주로 GenRank.com API가 모은 AI 답 × 지난 10년 날씨 기록');
    await st('cardOn', false);
    await st('swap', 0, 'phone', null, 'GenRank.com API가 모은 AI 답 × 지난 10년 날씨 기록', 'AI 6곳이 권하면, 내 선택이 바뀔까?', '');
    await sleep(700);
  }
  // 첫 장면에 쓸 것: 첫 화면 듣기 줄의 결론("…에 간 열 번의 겨울 중 4번")과 그 열 번의 소리. 화면에서 나는 소리는 녹화에 담기지 않으므로
  // 같은 기록으로 같은 소리를 파일로 만들어 둔다(Hear.renderTen: '이 12초 보내기'가 만드는 그 파일) → mix.py 가 단추를 누른 시각에 놓는다
  const ten = blind ? null : await f.evaluate(async () => {
    const h = document.getElementById('hero'), D = (JSON.parse(document.getElementById('data').textContent) || {}).tw;
    if (!h || !D || !h.querySelector('.tplay') || !window.Hear || !window.Hear.renderTen) return null;
    const y = h.querySelector('.twl .y11'), sel = h.querySelector('#tw-w');
    const r = await window.Hear.renderTen(D.w[0][2], !!D.snow, y && y._ok != null ? !!y._ok : null);
    return { line: h.querySelector('.vline').textContent.replace(/\s+/g, ' ').trim(), snow: !!D.snow, wav: r.wav, sec: r.seconds || (D.w[0][2].length / 16 + 1) * window.Hear.STEP,
      next: sel && sel.options.length > 1 ? sel.options[1].value : null };
  }).catch(() => null);
  if (ten) {
    fs.writeFileSync('demo/out/ten.wav', Buffer.from(ten.wav, 'base64'));
    await st('ready', ten.line + 'GenRank.com API가 모은 AI 답 × 지난 10년 날씨 기록 열 번을 소리로 한 해에 1초 종이 울리면 눈꽃 볼 날을 만난 겨울 새소리만 들리면 이틀이 모두 좋았던 해 ' +
      '열한 번째는 올해: 오늘 받은 예보로 같은 조건을 따집니다 들은 뒤에는 같이 갈 사람에게 보내고, 전날 저녁 알림 주말을 바꾸면 결론도 그 주말의 기록으로 AI 답: GenRank.com API · 날씨: 지난 10년 관측 기록');
    await st('cardOn', false);
    await st('swap', 0, 'phone', null, 'GenRank.com API가 모은 AI 답 × 지난 10년 날씨 기록', ten.line, '');
    await sleep(700);
  }
  const start = Date.now();

  // 첫 장면: 첫 화면 그대로. 이름을 가리고 두 곳을 듣고, 추천 수를 보고 바꾸고, 두 귀로 한 줄, 다섯 짝 뒤의 점수판과 이중주
  if (blind) {
    const sound = (file, sec) => sounds.push({ file, at: +((Date.now() - t00) / 1000 + 0.1).toFixed(2), sec: +sec.toFixed(2) });
    await sleep(200);
    await spot(f, '#blind .ears');
    await st('say', null, null, await voice('v01'));
    await rest(100);
    await spot(f, '#blind .bplay');
    await sleep(250);
    await tap(f, '#blind .bplay');
    sound('pair.wav', blind.sec);
    await spot(f, '#blind .ears');
    await st('say', '이름은 가린 채 귀로만', '왼쪽 귀 한 곳, 오른쪽 귀 한 곳', '');
    await f.waitForFunction(() => /다시 듣기/.test(document.querySelector('#blind .bplay').textContent), null, { timeout: 25000 }).catch(() => {});
    await sleep(250);
    // 모두 권한 곳이 아닌 쪽을 먼저 고른다 → 이름은 아직, 추천 수만
    await tap(f, `#blind .ear[data-side="${1 - blind.top}"]`);
    await sleep(200);
    await spot(f, '#blind .bopen .bacts');
    await st('say', '추천 수만 공개', '그대로 둘까, 바꿀까', await voice('v02'));
    await rest(100);
    await tap(f, '#blind .bopen .bacts button:nth-child(2)');
    sound('line.wav', blind.line);
    await to(f, '#blind .ears', 60);
    await spot(f, '#blind .bverse');
    await st('say', '두 귀로 한 줄', '왼쪽은 AI, 오른쪽은 나', '');
    await sleep(Math.max(600, blind.line * 1000 - 1300));
    await st('say', null, null, await voice('v03'));
    await rest(250);
    // 다섯 짝을 다 고른 화면은 안 보이는 틀에 미리 열어 두었다가 올린다
    await f.evaluate(() => Object.keys(localStorage).filter((k) => /blind/.test(k)).forEach((k) => localStorage.removeItem(k)));
    const five = await prepare('phone', '', async (fr) => { f = fr; await pickAll(5); await sleep(300); await to(fr, '#blind .btally', 14, false); });
    f = await show(five, null, '다섯 짝 뒤', '보기 전의 나, 본 뒤의 나', '');
    await spot(f, '#blind .btally .bboard, #blind .btally');
    await st('say', null, null, await voice('v04'));
    await rest(100);
    await to(f, '#blind .bsheet', 20);
    await tap(f, '#blind .btune');
    sound('tune.wav', blind.tune);
    await spot(f, '#blind .bsheet');
    await st('say', 'AI와 나의 이중주', '다섯 짝이 한 곡으로', '');
    await sleep(blind.tune * 1000 + 200);
    until = Date.now();
    await to(f, '#blind .bsheet .btune', 200);
    await spot(f, '#blind .btune');
    await st('say', '친구에게 내 성부 보내기', '친구와 나의 이중주로', await voice('v05'));
    await rest(400);
    await wipe(async () => { await st('cc', ''); await st('hl', null); await st('cardOn', true); });
    await f.evaluate(() => Object.keys(localStorage).filter((k) => /blind/.test(k)).forEach((k) => localStorage.removeItem(k)));
    f = await load('v0', ''); cur = 0;   // 뒤 장면들은 첫째 틀에서 이어진다
  }

  // 첫 장면: 결론부터 보여 주고(첫 5초 안에 수가 보인다), 열 번을 듣고, 올해 예보와 다음에 할 일까지
  if (ten) {
    if (await has(f, 'details#ten')) { await unfold(f, '#ten'); await to(f, '#hero', 10); }
    await sleep(300);
    await spot(f, '#hero .vline');
    await st('say', null, null, await voice('n00'));   // 내레이션 글은 기기 옆에 (아래 자막 자리는 휴대폰 틀과 겹친다)
    await rest(200);
    const tenId = ten.snow ? 'n00w' : 'n00g';
    await spot(f, '#hero .twl');
    await st('say', '열 번을 소리로', ten.snow ? '종이 울리면 눈꽃 볼 날을 만난 겨울' : '새소리만 들리면 이틀이 모두 좋았던 해', LINE[tenId] ? await voice(tenId) : '한 해에 1초');
    await rest(200);
    await spot(f, '#hero .tplay');
    await sleep(300);
    await tap(f, '#hero .tplay');
    const at = +((Date.now() - t00) / 1000).toFixed(2);
    await spot(f, '#hero .twl');
    await f.waitForFunction(() => document.getElementById('hero').getAttribute('data-state') === 'done', null, { timeout: 25000 }).catch(() => {});
    sounds.push({ file: 'ten.wav', at: at + 0.08, sec: +(+ten.sec).toFixed(2) });
    until = Date.now() + 500;
    await rest();
    // 열한 번째는 올해: 예보로 같은 조건을 따진 칸, 그리고 보내기와 알림
    await to(f, '#hero .twl', 60);
    if (await has(f, '#hero .tw11')) {
      await spot(f, '#hero .tw11');
      await st('say', '열한 번째는 올해', '오늘 받은 예보로 같은 조건을 따집니다', LINE.n00y ? await voice('n00y') : '');
      await rest(250);
    }
    if (await has(f, '#hero .dnext')) {
      await to(f, '#hero .tw11', 30);
      await spot(f, '#hero .dnext');
      await st('say', '들은 뒤에는', '같이 갈 사람에게 보내고, 전날 저녁 알림', LINE.n00z ? await voice('n00z') : '');
      await rest(250);
    }
    // 가려는 주말을 바꾸면 결론과 동그라미가 그 주말의 기록으로 바뀐다
    if (ten.next) {
      await to(f, '#hero', 10);
      await spot(f, '#hero .twpick');
      await sleep(500);
      await f.evaluate((v) => { const s = document.getElementById('tw-w'); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); }, ten.next);
      await sleep(300);
      const line2 = await f.$eval('#hero .vline', (v) => v.textContent.replace(/\s+/g, ' ').trim()).catch(() => '');
      await st('say', '주말을 바꾸면', line2 || '결론도 그 주말의 기록으로', LINE.n00v ? await voice('n00v') : '');
      await spot(f, '#hero .vline');
      await rest(400);
    }
    await wipe(async () => { await st('cc', ''); await st('hl', null); await st('cardOn', true); });
  }

  // 도입: AI는 어디만 말한다
  await sleep(450);
  await st('cc', await voice('n01'));
  if (info.ex) {
    await st('hookQ');
    await sleep(800);
    await st('hookA', 2100);
    await sleep(250);
    await st('hookHit');
  }
  await st('cc', await voice('n02'));
  await st('hookPunch');
  await rest(250);

  // 이름
  await wipe(async () => { await st('cc', ''); await st('brand', info.places.toLocaleString('ko-KR')); });
  await st('cc', await voice('n03'));
  await st('go');
  await st('cc', await voice('n04'));
  await st('brandEq');
  await rest(300);

  // 근거: 같은 곳, 다른 주말 (첫 화면의 붙여 넣기 칸 바로 아래 구획)
  await wipe(async () => {
    await st('cc', '');
    await st('cardOn', false);
    await unfold(f, '#record');  // 10년 기록표는 접어 둔 구획이라 화면 밖에서 미리 펼친다
    await unfold(f, '#why');
    await to(f, '#why', 10, false);
    await st('swap', 0, 'phone', null, '지난 10년 날씨 기록', '같은 곳, 다른 주말', '');
  });
  await st('say', null, null, await voice('n05'));
  if (info.vs) {
    await st('extra', `<div class="vs"><div class="was"><b><span data-to="${info.vs.now}">0</span><small>%</small></b><span>이맘때 좋은 날</span></div><i>→</i>` +
      `<div class="best"><b><span data-to="${info.vs.best}">0</span><small>%</small></b><span>제철 주말</span></div></div>` +
      `<p class="vsn">AI ${info.total}곳이 모두 추천한 야외 여행지 ${info.vs.n}곳 평균 · 지난 10년 기록</p>`);
    await sleep(350);
    await st('count');
  }
  await sleep(500);
  // 10년 기록표: 같은 곳의 이맘때(왼쪽)와 제철 주말(오른쪽). 칸 하나가 하루, 한 줄이 한 해
  await to(f, '#rec', 10);
  await spot(f, '#rec .rec2, #rec');
  await rest(300);
  if (LINE.n05b && !LINE.n05s && await has(f, '#rec')) {
    await st('say', null, '10년 기록표: 칸 하나가 하루, 한 줄이 한 해', await voice('n05b'));
    await rest(400);
  }
  // 10년을 소리로: 기록표 두 장의 듣기 단추를 차례로 눌러 다섯 해씩 듣는다.
  // 화면에서 나는 소리는 녹화에 담기지 않는다. 그래서 같은 기록표로 같은 소리를 파일로 만들어 두고(Hear.render → demo/out/hear-*.wav),
  // 단추를 누른 시각과 멈춘 시각을 cues.json 의 sounds 에 적어 mix.py 가 그 자리에 놓는다 (녹음한 효과음이 아니라 사이트가 내는 그 소리)
  if (!ten && !blind && await has(f, '#rec button.hear')) {   // 첫 장면에서 열 번을 이미 들은 판에서는 건너뛴다
    const saidPair = await has(f, '#rec-said #hs-said');
    // 첫 화면에 맞대기(두 주말을 10년씩 마주 세운 그림)가 있으면 소리 장면은 거기서 찍는다: 한 해씩 번갈아 다섯 해
    const duel = await has(f, '#hero .dplay');
    // 눈꽃 문장을 맞대는 주(듣기 줄의 두 주말이 hw-now, hw-best): 이번 주말과 눈꽃 제철의 눈꽃 볼 날
    const snowPair = !saidPair && await has(f, '#hero [data-hear-for="hw-now"]');
    const ids = saidPair ? ['hs-said', 'hs-best'] : snowPair ? ['hw-now', 'hw-best'] : ['hr-now', 'hr-best'];
    if (duel) { await to(f, '#hero', 10); await spot(f, '#hero .duel'); await rest(200); }
    else if (saidPair) { await to(f, '#rec-said', 10); await spot(f, '#rec-said .rec2, #rec-said'); await rest(200); }
    // 내레이션: AI 답 한 문장을 맞대는 주에는 n05s("AI가 말한 철과 기록의 제철을…"), 없는 주에는 n05r("이맘때와 기록의 제철을…")
    const sayId = saidPair ? 'n05s' : snowPair && LINE.n05w ? 'n05w' : LINE.n05r ? 'n05r' : 'n05s';
    if (LINE[sayId]) { await st('say', '10년을 소리로', saidPair ? 'AI가 말한 철과 기록의 제철, 한 해가 1초' : snowPair ? '이번 주말과 눈꽃 제철, 한 해가 1초' : '이맘때와 기록의 제철, 한 해가 1초', await voice(sayId)); await rest(250); }
    // AI 답 한 문장의 기록표 두 장(#rec-said: AI가 말한 철, 기록의 제철)이 있으면 그것을, 없는 주에는 한 곳의 이맘때와 제철 주말을 듣는다
    const heard = saidPair
      ? await f.evaluate(() => ['hs-said', 'hs-best'].map((i) => [i, ((document.getElementById(i).closest('figure').querySelector('figcaption span') || {}).textContent || '').replace(/\s+/g, ' ').trim() + '의 10년']))
      : [['hr-now', '이맘때의 10년: 추운 해는 찬 바람 소리'], ['hr-best', '제철 주말의 10년: 좋았던 해는 새소리']];
    // 오른쪽 숫자도 이 두 장의 것으로 바꾼다: 기록표 위에 적힌 "136일 중 32일", "150일 중 138일" (좋은 날 수)
    if (saidPair || snowPair) {
      const pair = await f.evaluate((two) => two.map((i) => {
        const fig = document.getElementById(i).closest('figure');
        const m = ((fig.querySelector('figcaption strong') || {}).textContent || '').match(/(\d+)일 중 (\d+)일/);
        const name = ((fig.querySelector('figcaption span') || {}).textContent || '').replace(/\s+/g, ' ').replace(/ 무렵$/, '').trim();
        return m ? { seen: +m[1], good: +m[2], name } : null;
      }), ids);
      if (pair[0] && pair[1]) {
        await st('extra', `<div class="vs"><div class="was"><b><span data-to="${pair[0].good}">0</span><small>일</small></b><span>${pair[0].name}, ${pair[0].seen}일 중 ${snowPair ? '눈꽃 볼 날' : '좋은 날'}</span></div><i>→</i>` +
          `<div class="best"><b><span data-to="${pair[1].good}">0</span><small>일</small></b><span>${pair[1].name}, ${pair[1].seen}일 중</span></div></div>` +
          `<p class="vsn">같은 곳, 지난 10년 그 주말 무렵의 날씨 기록</p>`);
        await sleep(200);
        await st('count');
      }
    }
    if (duel) {
      const made = await f.evaluate(async (ids) => {
        const a = document.getElementById(ids[0]), b = document.getElementById(ids[1]);
        if (!a || !b || !window.Hear || !window.Hear.renderDuel) return null;
        const r = await window.Hear.renderDuel(a.getAttribute('data-hear'), b.getAttribute('data-hear'));
        return { wav: r.wav, half: window.Hear.HALF };
      }, ids).catch(() => null);
      if (made) {
        fs.writeFileSync('demo/out/duel.wav', Buffer.from(made.wav, 'base64'));
        await st('say', '10년을 소리로', saidPair ? '두 주말을 한 해씩 번갈아: 왼쪽은 AI가 말한 철, 오른쪽은 기록의 제철' : snowPair ? '두 주말을 한 해씩 번갈아: 왼쪽은 이번 주말, 오른쪽은 눈꽃 제철' : '두 주말을 한 해씩 번갈아: 왼쪽은 이맘때, 오른쪽은 기록의 제철', '');
        await spot(f, '#hero .dplay');
        await sleep(350);
        await tap(f, '#hero .dplay');
        const at = +((Date.now() - t00) / 1000).toFixed(2);
        await sleep(Math.round(made.half * 10 * 1000) - 400);  // 다섯 해: 왼쪽·오른쪽 반 박씩 열 번
        await tap(f, '#hero .dplay');                           // 다시 누르면 멈춘다
        sounds.push({ file: 'duel.wav', at: at + 0.08, sec: +(made.half * 10).toFixed(2) });
        until = Date.now() + 300;
        await rest();
      }
    }
    for (const [id, title] of duel ? [] : heard) {
      const made = await f.evaluate(async (i) => {
        const b = document.getElementById(i);
        if (!b || !window.Hear) return null;
        const r = await window.Hear.render(b.getAttribute('data-hear'));
        return { wav: r.wav, year: window.Hear.YEAR };
      }, id).catch(() => null);
      if (!made) continue;
      fs.writeFileSync('demo/out/' + id + '.wav', Buffer.from(made.wav, 'base64'));
      await st('say', '10년을 소리로', title, '');
      await spot(f, '#' + id);
      await sleep(350);
      await tap(f, '#' + id);
      const at = +((Date.now() - t00) / 1000).toFixed(2);
      await sleep(Math.round(made.year * 5 * 1000) - 400);  // 다섯 해 (tap 은 0.48초 뒤에 누른다)
      await tap(f, '#' + id);                                 // 다시 누르면 멈춘다
      sounds.push({ file: id + '.wav', at: at + 0.08, sec: +(made.year * 5).toFixed(2) });
      until = Date.now() + 300;
      await rest();
    }
    // 손으로 듣기: 기록표 한 줄(날씨가 가장 여러 가지였던 해)을 손가락으로 훑는다. 칸마다 그날의 소리가 나고 칸에 테두리가 옮겨 간다
    const handId = ids[0];
    const hand = await f.evaluate(async (i) => {
      const b = document.getElementById(i);
      if (!b || !window.Hear || !window.Hear.renderDays) return null;
      const t = b.getAttribute('data-hear');
      let row = 0, most = 0;
      for (let y = 0; y < t.length / 16; y++) { const kinds = new Set(t.slice(y * 16, y * 16 + 16).replace(/n/g, '')).size; if (kinds >= most) { most = kinds; row = y; } }
      const r = await window.Hear.renderDays(t.slice(row * 16, row * 16 + 16), 0.2);
      return { wav: r.wav, sec: r.seconds, row };
    }, handId).catch(() => null);
    if (hand) {
      fs.writeFileSync('demo/out/hand.wav', Buffer.from(hand.wav, 'base64'));
      await st('say', '손으로 듣기', snowPair ? '기록표를 손가락으로 훑으면 칸마다 그날의 소리: 눈꽃 볼 날은 맑은 종' : '기록표를 손가락으로 훑으면 칸마다 그날의 소리, 비 온 날은 진동', '');
      await spot(f, duel ? '#hero .dgrid' : saidPair ? '#rec-said svg.recg' : '#rec svg.recg');
      await sleep(500);
      const at = +((Date.now() - t00) / 1000).toFixed(2);
      await f.evaluate(async ({ i, row, duel }) => {  // 맞대기가 있으면 그 왼쪽 장(같은 기록표)을 훑는다
        const svg = duel ? document.querySelector('#hero svg.dg') : document.getElementById(i).closest('figure').querySelector('svg.recg');
        for (let c = 0; c < 16; c++) { window.Hear.cellOnce(svg, row, c); await new Promise((r) => setTimeout(r, 200)); }
      }, { i: handId, row: hand.row, duel });
      sounds.push({ file: 'hand.wav', at: at + 0.03, sec: +hand.sec.toFixed(2) });
      await sleep(700);
    }
    await spot(f, duel ? '#hero .duel' : saidPair ? '#rec-said .rec2, #rec-said' : '#rec .rec2, #rec');
  }

  // 1장. AI 답 캡처에 빨간 펜: 그날의 실제 AI 답을 찍은 캡처를 올리면, 그 그림 위에 총평과 갈 날짜가 적혀 돌아온다
  await st('hl', null);
  await st('extra', '');
  await st('chapter', 1);
  await st('say', 'AI 답 캡처에 빨간 펜', '캡처를 올리면 그 그림 위에 갈 날짜가 적힙니다', await voice('n06p'));
  if (await has(f, '#reply')) await tapFold(f, '#reply');
  await to(f, '#paste');
  await sleep(900);
  const penDone = (ms) => f.waitForFunction(() => document.querySelector('#cap-msg').classList.contains('ok'), null, { timeout: ms }).then(() => true, () => false);
  let graded = false;
  if (capPng) {
    await spot(f, '#cap-go');
    await sleep(700);
    await st('hl', null);
    await f.setInputFiles('#cap-file', { name: 'capture.png', mimeType: 'image/png', buffer: capPng });   // 글자 읽는 도구를 받는 안내가 잠깐 뜬다
    graded = await penDone(60000);
  }
  if (!graded) { await tap(f, '#ans-ex'); graded = await penDone(8000); }   // 캡처를 못 읽으면 견본(실제 AI 답으로 해 보기)으로
  await sleep(700);
  await to(f, '#cap-out', 6);
  await rest(200);
  // 맨 위의 총평("몇 월? n/N"과 가장 크게 벌어진 한 줄)과 이름 위의 날짜
  await st('say', null, '맨 위에는 총평: 몇 월을 말했나', await voice('n06q'));
  await rest(300);
  // 아래의 근거 띠와 저장·보내기
  await to(f, '#cap-cap', 520);
  await st('say', null, '글자는 기기 안에서만, 고친 그림은 저장·보내기', await voice('n07p'));
  await sleep(900);
  await to(f, '#cap-save', 420);
  await spot(f, '#cap-out .pact');
  const pasted = await f.$eval('#ans-list li a[href]', (a) => a.getAttribute('href')).catch(() => null);
  const placeHref = pasted || info.placeHref;
  await rest(150);
  await st('hl', null);
  // 읽은 여행지는 아래 목록에 그대로 나온다: 한 곳을 달력에 담는다
  await to(f, '#ans-list', 70);
  await spot(f, '#ans-list li');
  await sleep(900);
  await st('hl', null);
  (await tap(f, '#ans-msg button')) || (await tap(f, '#ans-list .cact button'));
  await sleep(500);

  // 2장. 1년 여행 달력 (PC 화면). 담은 곳이 달력에 들어가야 하므로, 담은 뒤에 연다
  let next = await prepare('desk', '', async (fr) => { await unfold(fr, '#cal'); await to(fr, '#cal', 12, false); });
  await sleep(300);
  f = await show(next, 2, '1년 여행 달력', '한 달에 한 곳, 그곳의 제철 주말', await voice('n08'));
  await sleep(300);
  await spot(f, '#months li.cm');
  await sleep(2100);
  await st('hl', null);
  await to(f, '#months li.cm:nth-child(4)');
  await sleep(900);
  await to(f, '#months li.cm:nth-child(7)');
  await rest();
  const other = await f.evaluate(() => {
    const b = [...document.querySelectorAll('#months .cact button')].filter((x) => x.textContent === '다른 곳').find((x) => x.getBoundingClientRect().top > 80) ||
      [...document.querySelectorAll('#months .cact button')].find((x) => x.textContent === '다른 곳');
    if (!b) return -1;
    const li = b.closest('li');
    b.id = '__other'; li.id = '__om';
    return [...li.parentNode.children].indexOf(li);
  });
  if (other >= 0) {
    await to(f, '#__om', 150);
    await st('say', null, '마음에 안 드는 달은 ‘다른 곳’', await voice('n09'));
    await spot(f, '#__om');
    await sleep(1100);
    await tap(f, '#__other');
    await sleep(450);
    // 달력을 다시 그리면 붙여 둔 id 가 사라지므로, 같은 자리의 줄을 다시 짚는다
    await f.evaluate((i) => { const li = document.querySelector('#months').children[i]; if (li) li.id = '__om'; }, other);
    await spot(f, '#__om');
    await rest(200);
  }
  await st('hl', null);
  await to(f, '.calacts', 330);
  await st('say', null, '내 캘린더에 넣고, 링크로 보냅니다', await voice('n10'));
  await spot(f, '.calacts');
  await sleep(1200);
  await tap(f, '#cal-ics');
  await sleep(1700);
  await page.focus('#v' + cur).catch(() => {});
  await tap(f, '#cal-share');
  await sleep(900);

  // 3장. 이번 주 제철 소식 (휴대폰)
  next = await prepare('phone', '', async (fr) => {
    await fr.evaluate(() => document.querySelectorAll('#now ol').forEach((ol, i) => { ol.id = '__n' + (i + 1); }));
    await to(fr, '#now', 12, false);
  });
  await rest(400);
  f = await show(next, 3, '다시 올 이유', '매주 월요일, 이번 주 제철 소식', await voice('n11'));
  await sleep(500);
  await tapFold(f, '#now');  // 접어 둔 구획은 제목 줄을 누르면 펼쳐진다
  await to(f, '#now', 12);
  await spot(f, '#__n1');
  await sleep(2700);
  if (await has(f, '#__n2')) {
    await st('hl', null);
    await to(f, '#__n2', 190);
    await spot(f, '#__n2');
  }
  // 다시 온 사람의 화면 (?since=last: 한 주 전에 다녀간 사람): 맨 위 한 줄로 먼저 알리고, '지난 방문 뒤 달라진 것'으로 이어진다.
  // 1장에서 담아 둔 곳이 있어 '담아 둔 곳'이 몇 주 남았는지도 함께 나온다
  if (LINE.n11b) {
    next = await prepare('phone', '?since=last');
    await rest(300);
    f = await show(next, null, '다시 올 이유', '다시 열면, 달라진 것부터', await voice('n11b'));
    await sleep(400);
    if (await has(f, '#back:not([hidden])')) { await spot(f, '#back'); await sleep(2400); }
    await st('hl', null);
    await to(f, '#since', 10);
    await spot(f, '#since');
    await rest(300);
  }
  // 제철 소식 캘린더 구독과 2027년 연휴마다 제철인 곳
  if (LINE.n11c && await has(f, '.feed')) {
    await st('hl', null);
    await unfold(f, '.feed');
    await to(f, '.feed', 150);
    await st('say', null, '캘린더 구독, 그리고 2027년 연휴', await voice('n11c'));
    await spot(f, '.feed');
    await sleep(2500);
    if (await has(f, '#holidays')) {
      await st('hl', null);
      await to(f, '#holidays', 10);
      await tapFold(f, '#holidays');
      await sleep(300);
      await spot(f, '#holidays .hol3');
    }
    await rest(300);
  }
  // 연차 계획표: 연차 며칠이면 언제 쉬는가 (연차 낼 날과 그때 제철인 곳). 휴대폰에서는 '2일'을 눌러 줄을 바꿔 본다.
  // 계획표가 없는 판(연차 낼 날이 모두 지남)이면 그 아래 '연차를 붙이면' 목록을 비춘다
  if (LINE.n11d && await has(f, '#bridge')) {
    const plan = await has(f, '#leave');
    await st('hl', null);
    await unfold(f, '#bridge');
    await to(f, plan ? '#leave' : '#bridge', 10);
    await st('say', null, plan ? '연차 계획표: 연차 며칠로 언제 쉴까' : '연차를 붙이면 길어지는 연휴', await voice('n11d'));
    await sleep(300);
    await spot(f, plan ? '.lvp' : '#holidays .brg');
    if (plan && await f.$eval('#lv-pick', (el) => el.offsetHeight > 0).catch(() => false)) {
      await sleep(2800);
      await tap(f, '#lv-pick button[data-n="2"]');
      await sleep(300);
      await spot(f, '.lvp');
    }
    await rest(300);
  }
  // 4장. 떠나기 전 확인: 장소 페이지 → 이번 주말 판 → 지도
  // 지도는 타일을 받는 데 오래 걸릴 수 있다. 4장이 시작될 때 셋째 틀에서 열어 두고, 차례가 오면 올린다
  const mapNext = prepare('desk', wk + '&range=any&view=map', async (fr) => { await sleep(1800); await to(fr, '#mapwrap', 8, false); }, 2);
  mapNext.catch(() => {});
  if (placeHref) {
    next = await prepare('phone', placeHref);
    await rest(300);
    f = await show(next, 4, '장소 페이지', '언제 가면 좋을까', await voice('n12'));
    await sleep(350);
    await to(f, '#when', 14);
    await spot(f, '#when');
    await rest(250);
    await st('hl', null);
    await to(f, '#thisweek', 14);
    await st('say', '떠나기 전 확인', '실제 예보로 한 번 더', await voice('n13'));
    await spot(f, '#thisweek');
  }
  // 이번 주말 판: 앞 문장이 나가는 동안 안 보이는 틀에 열어 둔다 (지도 쪽이 먼저 열려 범위가 저장되므로 범위를 적어 준다)
  let avoid = false;
  next = await prepare('phone', wk + '&range=day', async (fr) => {
    avoid = await fr.evaluate(() => {
      const alt = document.querySelector('#avoid .planb');
      const row = alt ? alt.closest('li.row') : document.querySelector('#avoid li.row');
      if (row) row.id = '__av';
      return !!row;
    });
  });
  await rest(placeHref ? 250 : 300);
  if (avoid) {
    f = await show(next, placeHref ? null : 4, '이번 주말 판', '피할 곳엔 이유와 대신 갈 곳', await voice('n14'));
    await sleep(350);
    await to(f, '#__av', 96);
    await spot(f, '#__av');
  } else {
    f = await show(next, placeHref ? null : 4, '이번 주말 판', '예보가 좋은 곳부터', await voice('n14b'));
    await sleep(350);
    await to(f, '#s-good', 14);
    await spot(f, '#good li.row');
  }
  // 지도 (PC 화면)
  next = await mapNext;
  await rest(250);
  f = await show(next, null, '지도', '전국 AI 추천지를 지도 한 장에', await voice('n15'));
  await sleep(1500);

  // 근거: AI가 실제로 한 말
  if (placeHref) {
    next = await prepare('phone', placeHref, (fr) => fr.evaluate(() => {
      const b = document.querySelector('blockquote');
      if (b) window.scrollTo({ top: (b.closest('section') || b).getBoundingClientRect().top + scrollY - 14, behavior: 'instant' });
    }));
    await rest(600);
    f = await show(next, CHAPTERS.length + 1, '근거', 'AI가 실제로 한 말, 그대로', await voice('n16'));
    await sleep(250);
    await spot(f, 'blockquote');
    await rest(300);
    // 근거 쪽: AI 답 문장을 모두 옮겨 놓고 센 표. 몇 월을 말한 문장이 0개인 주에만 이 문장을 읽는다
    if (LINE.n16b && info.said && info.said.month === 0) {
      next = await prepare('phone', 'said.html');
      await rest(300);
      f = await show(next, null, '근거', 'AI 답 ' + info.said.n + '문장 중 몇 월을 말한 문장 0개, 전부 공개', await voice('n16b'));
      await sleep(900);
      await st('hl', null);
      await to(f, '#h-tally', 10);
      await spot(f, '.tally');
      await sleep(2600);
      await st('hl', null);
      await to(f, '#h-said', 10);
      await sleep(300);
      await spot(f, '.said > li');
      await rest(300);
    }
  } else {
    await rest(600);
    await st('chapter', CHAPTERS.length + 1);
  }

  // 숫자
  await wipe(async () => {
    await st('hl', null);
    await st('stats', [{ n: info.places, u: '곳', l: 'AI가 추천한 국내 여행지' }, { n: 48, u: '곳', l: '전국 기상관측소' }, { n: 3653, u: '일', l: '2015~2024년 날씨 기록' }]
      .concat(pages ? [{ n: pages, u: '쪽', l: '장소·달·질문마다 따로 열리는 페이지' }] : []));
    await st('cardOn', true);
  });
  await st('cc', await voice('n17'));
  await st('go');
  await sleep(500);
  await st('count');
  await rest(500);

  // 마무리
  await wipe(async () => { await st('cc', ''); await st('end', TITLE, new URL(BASE).host + new URL(BASE).pathname.replace(/\/$/, '')); });
  await voice('n18');
  await st('go');
  await sleep(3300);
  await st('endSig');
  await rest(2600);

  const end = Date.now();
  await ctx.close();
  await browser.close();
  fs.writeFileSync('demo/out/cues.json', JSON.stringify({ trim: +((start - t00) / 1000).toFixed(2), duration: +((end - t00) / 1000).toFixed(2), cues, sounds }, null, 1) + '\n');
  console.log('문장 ' + cues.length + '개, ' + ((end - start) / 1000).toFixed(1) + '초 (앞 ' + ((start - t00) / 1000).toFixed(1) + '초는 잘라 낸다)');
})();
