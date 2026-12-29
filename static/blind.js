/* 이름을 가리고 소리로 고르기 (첫 화면 #blind).
   왼쪽 귀에 한 곳, 오른쪽 귀에 다른 한 곳을 10초씩 들려준다. 한 해가 1초, 토요일과 일요일이 0.5초씩이다.
   한 곳은 GenRank.com 측정에서 AI가 모두 권한 곳, 다른 한 곳은 두세 곳의 AI만 권한 곳이고, 고르기 전에는 화면에도 글에도 이름이 없다.
   소리의 재료 (녹음한 소리는 없다, 전부 Web Audio):
     그곳에 있는 것  파도·계곡물·풍경(처마 끝의 종)·갈대·숲·발소리. GenRank.com 의 분야와 AI 답의 낱말, 이름이 정한다 (scripts/blind.py sounds)
     그 주말의 10년  낮 최고기온이 낮을수록 찬 바람이 높고 크게, 따뜻했던 날은 새, 비는 빗소리, 눈은 소리를 덮는 고요, 강풍은 센 바람
   자료: HTML 끝의 #data.bl = {wk, y0, total, week, p: [[왼쪽, 오른쪽], …]}, 곳마다 {s, n, a, u, g, snd, d: [[기온, 날씨]…20], q, ph} */
(function () {
  "use strict";
  var box = document.getElementById("blind"), H = window.Hear, D = null;
  if (!box || !H) return;
  try { D = JSON.parse(document.getElementById("data").textContent).bl; } catch (e) { D = null; }
  if (!D || !D.p || !D.p.length) return;
  var T = H.tools, el = T.el, YEAR = 1, YEARS = 10, SIDE = YEARS * YEAR, GAP = 0.7;
  var EAR = ["왼쪽 귀", "오른쪽 귀"], KEY = "blind-ear";
  var go = box.querySelector(".bplay"), say = box.querySelector(".bsay"), open = box.querySelector(".bopen"), ears = [].slice.call(box.querySelectorAll(".ear"));
  var ctx = null, now = null, cur = 0, picked = false, mine = load();

  function load() { // 이번 측정 주에 고른 것: {week, k: {짝 번호: 0|1}}. 새 측정 주가 오면 비운다
    try { var o = JSON.parse(localStorage.getItem(KEY) || "null"); if (o && o.week === D.week && o.k) return o; } catch (e) { /* 담아 둘 수 없는 브라우저 */ }
    return { week: D.week, k: {} };
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(mine)); } catch (e) { /* 이번 방문에만 기억 */ } }

  // ------------------------------------------------ 소리
  function env(g, points) { g.gain.setValueAtTime(points[0][1], points[0][0]); for (var i = 1; i < points.length; i++) g.gain.linearRampToValueAtTime(points[i][1], points[i][0]); }
  function hiss(ctx, buf, out, type, freq, q, points) { // 걸러 낸 잡음 한 줄: points 는 [시각, 크기]
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = buf; s.loop = true; f.type = type; f.Q.value = q;
    if (freq.length) { f.frequency.setValueAtTime(freq[0], points[0][0]); f.frequency.linearRampToValueAtTime(freq[1], points[points.length - 1][0]); } else f.frequency.value = freq;
    env(g, points); s.connect(f); f.connect(g); g.connect(out);
    s.start(points[0][0]); s.stop(points[points.length - 1][0] + 0.05);
  }
  var PLACE = {
    wave: function (ctx, buf, out, t, len, r) { // 파도: 밀려와 부서지고 물러난다
      hiss(ctx, buf, out, "lowpass", 260, 0.6, [[t, 0], [t + 0.6, 0.5], [t + len - 0.6, 0.5], [t + len, 0]]);
      for (var x = t - 0.6; x < t + len - 1.5; x += 3.1 + r() * 0.6) {
        var a = Math.max(t, x), b = x + 1.5, c = Math.min(t + len, x + 4);
        hiss(ctx, buf, out, "lowpass", [500, 2600], 0.4, [[a, 0], [b, 0.95], [b + 0.35, 0.7], [c, 0]]);
        hiss(ctx, buf, out, "highpass", 3800, 0.5, [[b - 0.2 > a ? b - 0.2 : a, 0], [b + 0.15, 0.24], [c, 0]]);
      }
    },
    stream: function (ctx, buf, out, t, len, r) { // 계곡물: 낮은 물살 위로 물방울이 쉼 없이
      hiss(ctx, buf, out, "bandpass", 900, 0.5, [[t, 0], [t + 0.5, 0.42], [t + len - 0.5, 0.42], [t + len, 0]]);
      for (var x = t + 0.1; x < t + len - 0.15; x += 0.018 + r() * 0.055) { var f = 420 + r() * 1300; T.ping(ctx, out, x, f, f * (1.25 + r() * 0.5), 0.035 + r() * 0.05, 0.05 + r() * 0.09); }
    },
    temple: function (ctx, buf, out, t, len, r) { // 처마 끝 풍경: 드문드문, 길게 남는다
      hiss(ctx, buf, out, "bandpass", 340, 0.7, [[t, 0], [t + 1, 0.22], [t + len - 1, 0.22], [t + len, 0]]);
      for (var x = t + 0.4; x < t + len - 1.6; x += 1.3 + r() * 1.5) {
        for (var i = 0, n = 1 + Math.floor(r() * 3); i < n; i++) {
          var f = [1568, 1760, 2093, 2349][Math.floor(r() * 4)], y = x + i * (0.12 + r() * 0.2);
          T.ping(ctx, out, y, f, f * 0.999, 1.7, 0.2, "sine"); T.ping(ctx, out, y, f * 2.76, f * 2.75, 0.8, 0.07);
        }
      }
    },
    reed: function (ctx, buf, out, t, len, r) { // 갈대: 마른 잎이 쓸린다
      for (var x = t; x < t + len - 0.8; x += 0.9 + r() * 0.9) hiss(ctx, buf, out, "highpass", 2600 + r() * 900, 0.7, [[x, 0.02], [x + 0.35, 0.3 + r() * 0.2], [Math.min(t + len, x + 1.7), 0]]);
    },
    forest: function (ctx, buf, out, t, len, r) { // 숲: 큰 바람이 나무 사이를 지난다
      for (var x = t; x < t + len - 1.2; x += 1.9 + r() * 1.2) {
        var c = Math.min(t + len, x + 3.4), m = x + 1.2;
        hiss(ctx, buf, out, "bandpass", [360, 620], 0.8, [[x, 0.03], [m, 0.75 + r() * 0.3], [c, 0]]);
        hiss(ctx, buf, out, "highpass", 4200, 0.4, [[x, 0], [m, 0.1], [c, 0]]);
      }
    },
    steps: function (ctx, buf, out, t, len, r) { // 발소리: 마당과 골목을 걷는다
      for (var x = t + 0.25, k = 0; x < t + len - 0.2; x += 0.52 + r() * 0.05, k++) {
        hiss(ctx, buf, out, "bandpass", k % 2 ? 1500 : 1250, 1.1, [[x, 0], [x + 0.012, 1], [x + 0.09, 0.12], [x + 0.17, 0]]);
        T.ping(ctx, out, x, 150, 70, 0.09, 0.4);
      }
    }
  };
  var LOUD = { wave: 1, stream: 1.3, temple: 1.8, reed: 1.5, forest: 1.7, steps: 1.7 }; // 어느 쪽이 더 크게 들려 고르지 않게, 소리마다 크기를 비슷하게 맞춘다
  function day(ctx, buf, out, t, len, d, r) { // 하루 0.5초: 기온과 날씨
    var c = d[0], w = d[1];
    if (w === "n" || c == null) return;
    if (w === "s") { hiss(ctx, buf, out, "lowpass", 500, 0.5, [[t, 0], [t + 0.1, 0.25], [t + len, 0]]); for (var i = 0; i < 3; i++) T.ping(ctx, out, t + r() * len * 0.8, 3136 + r() * 900, 3100, 0.18, 0.05); return; }
    if (w === "r") { hiss(ctx, buf, out, "bandpass", 3000, 0.5, [[t, 0], [t + 0.06, 0.5], [t + len - 0.06, 0.5], [t + len, 0]]); for (i = 0; i < 9; i++) { var f = 1700 + r() * 2600; T.ping(ctx, out, t + r() * (len - 0.05), f, f * 0.55, 0.035, 0.09); } return; }
    if (w === "w") hiss(ctx, buf, out, "bandpass", [380, 1000], 1.4, [[t, 0], [t + len * 0.4, 1], [t + len, 0]]);
    if (c <= 4) { var p = Math.min(1, (5 - c) / 12); hiss(ctx, buf, out, "bandpass", [1100 + 900 * p, 1500 + 1100 * p], 14, [[t, 0], [t + len * 0.4, 0.25 + 0.85 * p], [t + len, 0]]); }
    else if (c >= 8) for (i = 0; i < 1 + Math.min(3, Math.floor((c - 8) / 3)); i++) { var b = t + 0.03 + r() * (len - 0.28), g = 2300 + r() * 1400; T.ping(ctx, out, b, g, g * 1.4, 0.07, 0.17); T.ping(ctx, out, b + 0.085, g * 1.3, g * 0.92, 0.08, 0.15); }
  }
  function place(ctx, out, p, side, t0) {
    var pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null, dst = out, r = T.rng(T.seedOf(p.s)), buf = T.noise(ctx, r);
    if (pan) { pan.pan.value = side ? 0.92 : -0.92; pan.connect(out); dst = pan; }
    p.snd.forEach(function (x, i) { var g = ctx.createGain(); g.gain.value = (i ? 0.4 : 1) * LOUD[x[0]]; g.connect(dst); PLACE[x[0]](ctx, buf, g, t0, SIDE, r); });
    p.d.forEach(function (d, i) { day(ctx, buf, dst, t0 + i * YEAR / 2, YEAR / 2, d, r); });
  }
  function start(ctx, pair, t0) {
    var m = ctx.createGain(), comp = ctx.createDynamicsCompressor();
    m.gain.value = 1.8; m.connect(comp); comp.connect(ctx.destination);
    place(ctx, m, pair[0], 0, t0); place(ctx, m, pair[1], 1, t0 + SIDE + GAP);
    return m;
  }
  function render(i, side) { // 화면 밖에서 같은 소리를 파일로 (검사와 시연 영상): side 를 주면 한쪽만
    var Off = window.OfflineAudioContext || window.webkitOfflineAudioContext, sr = 44100, secs = side == null ? SIDE * 2 + GAP + 0.6 : SIDE + 0.4, c = new Off(side == null ? 2 : 1, Math.ceil(sr * secs), sr);
    if (side == null) start(c, D.p[i], 0.02); else place(c, c.destination, D.p[i][side], side, 0.02);
    return c.startRendering().then(function (b) { var w = T.wavOf(b, sr, secs); w.buffer = b; return w; });
  }

  // ------------------------------------------------ 화면
  function bars(ear) { var y = ear.querySelector(".eyr"); y.textContent = ""; for (var i = 0; i < YEARS; i++) y.appendChild(el("i")); return y.children; }
  function light(side, n) { // 지금 들리는 해까지 채운다
    ears.forEach(function (e, k) {
      e.classList.toggle("on", k === side);
      [].forEach.call(e.querySelectorAll(".eyr i"), function (b, j) { b.className = (k < side || side < 0 && n) || (k === side && j <= n) ? "f" : ""; });
    });
  }
  function lock(v) { ears.forEach(function (e) { e.disabled = v; }); }
  function reset() {
    picked = false; open.textContent = "";
    ears.forEach(function (e, k) {
      e.className = "ear"; e.removeAttribute("aria-pressed"); bars(e);
      e.querySelector("b").textContent = EAR[k]; e.querySelector(".ename").textContent = "이름 가림";
    });
    lock(true); go.hidden = false;
    go.textContent = "▶ 눈 감고 두 곳 듣기"; go.setAttribute("aria-pressed", "false");
  }
  function halt() {
    if (!now) return;
    var n = now; now = null;
    clearInterval(n.timer);
    try { n.m.gain.cancelScheduledValues(0); n.m.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.06); setTimeout(function () { n.m.disconnect(); }, 400); } catch (e) { /* 소리 없이 튼 경우 */ }
    box.classList.remove("live");
  }
  function speak(text) { // 눈을 감고 있으니 이름도 말로. 읽어 주는 목소리가 없는 기기에서는 글자로만
    try { var u = new SpeechSynthesisUtterance(text); u.lang = "ko-KR"; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { /* 글자로만 */ }
  }
  function listen() {
    if (now) { halt(); light(-1, 0); say.textContent = "멈췄습니다."; go.textContent = "▶ 처음부터 다시 듣기"; go.setAttribute("aria-pressed", "false"); return; }
    H.stop(); try { speechSynthesis.cancel(); } catch (e) { /* 없음 */ }
    reset();
    var pair = D.p[cur], silent = false, m = null, t0;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!ctx) ctx = new AC();
      if (ctx.state === "suspended") ctx.resume();
      t0 = ctx.currentTime + 0.1; m = start(ctx, pair, t0);
    } catch (e) { silent = true; t0 = Date.now() / 1000; }
    var clock = function () { return silent ? Date.now() / 1000 : ctx.currentTime; }, last = "";
    go.textContent = "■ 멈추기"; go.setAttribute("aria-pressed", "true");
    box.classList.add("live"); lock(false);
    now = { m: m, timer: setInterval(function () {
      var x = clock() - t0, side = x < SIDE + GAP ? 0 : 1, i = Math.min(YEARS - 1, Math.floor((side ? x - SIDE - GAP : x) / YEAR));
      if (x < 0) return;
      if (x >= SIDE * 2 + GAP + 0.3) {
        halt(); light(-1, 1); go.textContent = "▶ 다시 듣기"; go.setAttribute("aria-pressed", "false");
        say.textContent = "더 머물고 싶은 쪽을 누르세요. 키보드는 ← → 입니다." + (silent ? " 이 브라우저는 소리를 내지 못합니다." : "");
        return;
      }
      if (last === side + ":" + i) return;
      if (last.charAt(0) !== String(side)) { say.textContent = EAR[side] + ", " + (D.y0) + "년부터 " + (D.y0 + YEARS - 1) + "년까지 " + D.wk + "의 소리"; T.buzz(side ? [30, 80, 30] : 30); }
      last = side + ":" + i; light(side, i);
    }, 60) };
  }
  function avg(p) { var t = p.d.map(function (x) { return x[0]; }).filter(function (x) { return x != null; }); return Math.round(t.reduce(function (a, b) { return a + b; }, 0) / t.length); }
  function wet(p) { return p.d.filter(function (x) { return x[1] === "r" || x[1] === "s"; }).length; }
  function link(t, href, cls) { var a = el("a", cls || "", t); a.href = href; if (/^https/.test(href)) a.rel = "noopener"; return a; }
  function josa(w, a, b) { var c = w.charCodeAt(w.length - 1); return w + (c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 ? a : b); }

  function pick(k, quiet) { // 고르면 두 곳의 이름이 열린다
    if (picked) return;
    halt(); picked = true; lock(true);
    var pair = D.p[cur], me = pair[k], other = pair[1 - k], few = me.a < D.total;
    mine.k[cur] = k; save();
    ears.forEach(function (e, j) {
      var p = pair[j]; e.className = "ear named" + (j === k ? " chosen" : ""); e.setAttribute("aria-pressed", j === k ? "true" : "false");
      e.querySelector("b").textContent = j === k ? "내 귀가 고른 곳" : "다른 쪽"; e.querySelector(".ename").textContent = p.n;
      var y = e.querySelector(".eyr"); y.textContent = "AI " + D.total + "곳 중 " + p.a + "곳이 권함";
    });
    say.textContent = "";
    open.textContent = "";
    open.appendChild(el("strong", "bres", few ? "AI " + D.total + "곳 중 " + me.a + "곳만 권한 " + josa(me.n, "을", "를") + " 골랐습니다." : "AI " + D.total + "곳이 모두 권한 " + josa(me.n, "을", "를") + " 골랐습니다."));
    if (me.ph) { var fig = el("figure", "bph"), im = el("img"); im.src = me.ph[0]; im.alt = me.n; im.loading = "lazy"; im.width = 320; im.height = 180; im.onerror = function () { fig.remove(); }; fig.appendChild(im); fig.appendChild(el("figcaption", "", me.ph[1])); open.appendChild(fig); }
    var q = el("p", "bq", me.q[0] + ": “" + me.q[1] + "” "); q.appendChild(link("GenRank.com 원문", me.q[2], "src")); open.appendChild(q);
    open.appendChild(el("p", "bh", "들은 소리: " + me.snd.map(function (x) { return x[1] + "(" + x[2] + ")"; }).join(" · ") + ". 지난 10년 " + D.wk + "의 낮 최고기온은 평균 " + avg(me) + "°, 비나 눈은 20일 중 " + wet(me) + "일."));
    var acts = el("p", "bacts"), done = Object.keys(mine.k).length, left = D.p.length - done;
    if (left) { var nx = el("button", "btn bnext", "▶ 다음 두 곳 듣기 (" + left + "번 남음)"); nx.type = "button"; nx.addEventListener("click", function () { do { cur = (cur + 1) % D.p.length; } while (mine.k[cur] != null); listen(); }); acts.appendChild(nx); }
    var sh = el("button", "btn ghost", "이 두 곳, 친구도 눈 감고 고르게"); sh.type = "button"; sh.addEventListener("click", function () { share(sh, k); }); acts.appendChild(sh);
    acts.appendChild(link(me.n + " 언제 갈까", me.u, "bmore"));
    open.appendChild(acts);
    tally();
    go.hidden = true;
    if (!quiet) speak(me.n + ". AI " + D.total + "곳 중 " + me.a + "곳이 권했습니다. 다른 쪽은 " + other.n + ".");
  }
  function tally() { // 이번 주에 고른 곳 모두: 다시 열어도 남아 있고, 새 측정 주에 새 짝으로 바뀐다
    var ks = Object.keys(mine.k), old = box.querySelector(".btally"), few = 0;
    if (old) old.remove();
    if (!ks.length) return;
    var p = el("p", "btally"), names = el("span");
    ks.forEach(function (i, j) { var x = D.p[i] && D.p[i][mine.k[i]]; if (!x) return; if (x.a < D.total) few++; if (j) names.appendChild(document.createTextNode(", ")); names.appendChild(link(x.n, x.u)); });
    p.appendChild(el("b", "", ks.length + "번 중 " + few + "번, 내 귀는 AI가 덜 권한 쪽을 골랐습니다. "));
    p.appendChild(names);
    if (ks.length === D.p.length) p.appendChild(el("span", "", ". 새 두 곳은 다음 측정 주에 바뀝니다."));
    open.parentNode.insertBefore(p, open.nextSibling);
  }
  function share(b, k) {
    var pr = D.p[cur], url = location.href.split("#")[0] + "#b=" + encodeURIComponent(pr[0].s) + "~" + encodeURIComponent(pr[1].s), text = "눈 감고 두 곳을 들어 봐. 이름은 안 알려 줄게. 나는 " + (k ? "오른쪽" : "왼쪽") + "을 골랐어. 너는?";
    if (navigator.share) { navigator.share({ text: text, url: url }).then(function () { b.textContent = "보냈어요"; }, function () { /* 닫음 */ }); return; }
    if (navigator.clipboard) navigator.clipboard.writeText(text + " " + url).then(function () { b.textContent = "보낼 글과 주소를 복사했어요"; }, function () { b.textContent = "복사하지 못했어요. 주소창의 주소를 보내 주세요"; });
    history.replaceState(null, "", url);
  }

  ears.forEach(function (e, k) { e.type = "button"; e.addEventListener("click", function () { pick(k); }); });
  go.type = "button"; go.addEventListener("click", listen);
  document.addEventListener("keydown", function (ev) { // 눈을 감은 채로: ← → 로 고른다
    if (picked || ears[0].disabled || /^(INPUT|TEXTAREA|SELECT)$/.test((ev.target || {}).tagName || "")) return;
    if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") { ev.preventDefault(); pick(ev.key === "ArrowRight" ? 1 : 0); }
  });
  document.addEventListener("visibilitychange", function () { if (document.hidden && now) { listen(); } });
  document.addEventListener("click", function (ev) { if (now && ev.target.closest && ev.target.closest("[data-hear],[data-hear-for],[data-hear-slug],.tplay,.dplay")) { halt(); reset(); say.textContent = ""; } }, true);

  // 받은 주소에 짝이 적혀 있으면(#b=곳~곳) 그 짝부터. 지난 측정 주의 짝이면 그렇다고 알린다
  var m = location.hash.match(/^#b=([^~]+)~(.+)$/);
  reset();
  if (m) {
    var a = decodeURIComponent(m[1]), b = decodeURIComponent(m[2]), at = -1;
    D.p.forEach(function (x, i) { if (x[0].s === a && x[1].s === b) at = i; });
    if (at >= 0) { cur = at; say.textContent = "친구가 고른 두 곳입니다. 이름은 고른 뒤에 열립니다."; }
    else say.textContent = "받은 두 곳은 지난 측정 주의 것이라, 이번 주의 두 곳을 들려 드립니다.";
  } else for (var i = 0; i < D.p.length; i++) if (mine.k[i] == null) { cur = i; break; }
  tally();
  window.Blind = { render: render, pairs: D.p, pick: pick, SIDE: SIDE, GAP: GAP };
})();
