/* 이름을 가리고 소리로 고른 뒤, AI 추천 수를 알고도 그대로인지 보기 (첫 화면 #blind).
   ① 왼쪽 귀에 한 곳, 오른쪽 귀에 다른 한 곳을 7초씩 듣는다. 한 해가 0.7초, 토요일과 일요일이 반씩이다. ② 더 머물고 싶은 쪽을 고른다.
   ③ 이름은 가린 채 AI 몇 곳이 권한 곳인지만 알려 주고, 그대로 둘지 바꿀지 묻는다. ④ 이름·사진·AI 문장이 열리고, 추천 수를 보고 몇 번 바꿨는지가 쌓인다.
   한 곳은 GenRank.com 측정에서 AI가 모두 권한 곳, 다른 한 곳은 두세 곳의 AI만 권한 곳이고, ④ 전에는 화면에도 글에도 이름이 없다.
   소리의 재료 (녹음한 소리는 없다, 전부 Web Audio. 재료는 static/sound.js):
     그곳에 있는 것  파도·계곡물·풍경(처마 끝의 종)·갈대·숲·발소리. GenRank.com 의 분야와 AI 답의 낱말, 이름이 정한다 (scripts/blind.py sounds)
     그 주말의 10년  낮 최고기온이 낮을수록 찬 바람이 높고 크게, 따뜻했던 날은 새, 비는 빗소리, 눈은 소리를 덮는 고요, 강풍은 센 바람
   자료: HTML 끝의 #data.bl = {wk, y0, total, week, fact, p: [[왼쪽, 오른쪽], …]}, 곳마다 {s, n, a, u, g, snd, d: [[기온, 날씨]…20], q, ph} */
(function () {
  "use strict";
  var box = document.getElementById("blind"), H = window.Hear, D = null;
  if (!box || !H) return;
  try { D = JSON.parse(document.getElementById("data").textContent).bl; } catch (e) { D = null; }
  if (!D || !D.p || !D.p.length) return;
  var T = H.tools, S = window.Snd, el = T.el, YEAR = 0.7, YEARS = 10, SIDE = YEARS * YEAR, GAP = 0.5;
  var EAR = ["왼쪽 귀", "오른쪽 귀"], KEY = "blind-sway", LOG = "blind-sway-log";
  var go = box.querySelector(".bplay"), say = box.querySelector(".bsay"), open = box.querySelector(".bopen"), ears = [].slice.call(box.querySelectorAll(".ear"));
  var ctx = null, now = null, cur = 0, first = -1, picked = false, mine = load();

  function load() { // 이번 측정 주에 고른 것: {week, k: {짝 번호: [처음 고른 쪽, 추천 수를 보고 정한 쪽]}}. 새 측정 주가 오면 비운다
    try { var o = JSON.parse(localStorage.getItem(KEY) || "null"); if (o && o.week === D.week && o.k) return o; } catch (e) { /* 담아 둘 수 없는 브라우저 */ }
    return { week: D.week, k: {} };
  }
  function weeks(add) { // 다섯 번을 다 고른 주의 기록 [[측정 주, 고른 수, 소리만 듣고 모두 권한 곳을 고른 수, 추천 수를 알고 고른 수]…]: 지난번과 견준다
    var l = []; try { l = JSON.parse(localStorage.getItem(LOG) || "[]") || []; } catch (e) { /* 없음 */ }
    if (add) { l = l.filter(function (x) { return x[0] !== add[0]; }).concat([add]).slice(-20); try { localStorage.setItem(LOG, JSON.stringify(l)); } catch (e) { /* 이번 방문에만 */ } }
    return l;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(mine)); } catch (e) { /* 이번 방문에만 기억 */ } }

  // ------------------------------------------------ 소리 (재료는 static/sound.js)
  function gusts(r, t, len, gap, lo) { // 바람이 부풀었다 꺼지는 흐름 [[시각, 크기 0~1]…] 과 가장 센 때들
    var g = [[t, 0]], tops = [], x = t + 0.15;
    while (x < t + len - 0.6) { var up = 0.5 + r() * 0.6, h = 0.55 + r() * 0.45, top = Math.min(x + up, t + len - 0.5); g.push([top, h]); tops.push([top, h]); x = top + gap * (0.6 + r() * 0.8); g.push([Math.min(x, t + len - 0.3), lo + r() * 0.12]); }
    g.push([t + len, 0]);
    return { g: g, tops: tops, at: function (y) { for (var i = 1; i < g.length; i++) if (y <= g[i][0]) return g[i - 1][1] + (g[i][1] - g[i - 1][1]) * (y - g[i - 1][0]) / Math.max(0.001, g[i][0] - g[i - 1][0]); return 0; } };
  }
  function hold(t, len, v, edge) { return [[t, 0], [t + (edge || 0.5), v], [t + len - 0.6, v], [t + len, 0]]; }
  var PLACE = { // (ctx, 잡음, 나가는 길, 잔향으로 가는 길, 시작, 길이, 난수)
    wave: function (ctx, buf, out, wet, t, len, r) { // 파도: 차오르고, 부서지고, 거품이 남고, 자갈 사이로 길게 빠진다
      S.layer(ctx, buf, out, { type: "lowpass", f: 190, q: 0.5, g: hold(t, len, 0.34) });
      S.layer(ctx, buf, out, { f: 800, q: 0.35, g: hold(t, len, 0.12) });
      for (var x = t + 0.9; x < t + len - 1.2; x += 3.7 + r() * 1.1) {
        var h = 0.8 + r() * 0.2, a = Math.max(t, x - 1.9), z = Math.min(t + len, x + 4.2), side = r() * 0.5 - 0.25;
        S.layer(ctx, buf, out, { type: "lowpass", f: [[a, 260], [x, 900]], q: 0.6, g: [[a, 0], [x - 0.15, 0.6 * h], [x + 0.6, 0.2], [z, 0]], pan: side });
        S.layer(ctx, buf, out, { type: "lowpass", f: [[x - 0.12, 1400], [x + 0.12, 7000], [x + 1.1, 2600], [z, 900]], q: 0.4, g: [[x - 0.12, 0], [x + 0.1, 1.15 * h], [x + 0.55, 0.75 * h], [x + 1.6, 0.27], [z, 0]], pan: [[x, side], [z, -side]] });
        S.layer(ctx, buf, out, { src: "white", f: [[x, 5200], [z, 2600]], q: 0.5, g: [[x, 0], [x + 0.25, 0.2 * h], [x + 1.5, 0.1], [z, 0]] });
        (function (x0, span, h) { S.grains(ctx, out, x0, span, function (put) { for (var y = 0.1; y < span; y += 0.003 + r() * 0.012) { var k = Math.pow(1 - y / span, 1.4) * h; put(y, r() < 0.4 ? S.bubble(1100 + r() * 3200, 0.5, 0.003 + r() * 0.006) : S.crackle(r, 0.002 + r() * 0.004, 0.75), 0.03, k * (0.05 + r() * r() * 0.3), r() * 1.8 - 0.9); } }); })(x, z - x, h);
      }
    },
    stream: function (ctx, buf, out, wet, t, len, r) { // 계곡물: 낮은 물살, 돌에 부딪는 물, 크고 작은 물방울
      S.layer(ctx, buf, out, { f: 450, q: 0.7, g: hold(t, len, 0.26) });
      S.layer(ctx, buf, out, { f: [[t, 1500], [t + len * 0.4, 1900], [t + len * 0.7, 1400], [t + len, 1700]], q: 0.5, g: hold(t, len, 0.17), pan: 0.25 });
      S.layer(ctx, buf, out, { src: "white", type: "highpass", f: 4200, q: 0.4, g: hold(t, len, 0.022) });
      var go = function (to, k, every) { S.grains(ctx, to, t, len, function (put) {
        for (var y = 0.05; y < len - 0.3; y += every * (0.3 + r() * 1.4)) { var f = 380 * Math.pow(2, Math.pow(r(), 1.2) * 2.9), e = Math.min(1, y * 2.5, (len - y) * 1.6); put(y, S.bubble(f, 0.05 + r() * r() * 0.7, 7 / f + r() * 0.012), 0.14, k * e * (0.05 + Math.pow(r(), 2.5) * 0.5) * Math.pow(500 / f, 0.35), r() * 1.7 - 0.85); }
      }); };
      go(out, 0.95, 0.014); go(wet, 0.6, 0.06);
    },
    temple: function (ctx, buf, out, wet, t, len, r) { // 처마 끝 풍경: 바람이 불 때만, 작은 종 하나가 고르지 않게 부딪히고 마당에 길게 남는다
      var w = gusts(r, t, len, 1.6, 0.15), f = 1420 + r() * 420;
      S.layer(ctx, buf, out, { f: 340, q: 0.6, g: S.scaled(w.g, 0.2) });
      S.layer(ctx, buf, out, { f: 1900, q: 0.5, g: S.scaled(w.g, 0.07), pan: 0.3 });
      w.tops.forEach(function (x, k) {
        for (var i = 0, n = 2 + Math.floor(r() * 3 * x[1]), y = x[0] - 0.35; i < n; i++) { if (y < t + len - 1.2 && y > t) { var v = 0.2 * x[1] * (0.45 + r() * 0.55); S.chime(ctx, out, y, f, v, 2.6, 0.15); S.chime(ctx, wet, y, f, v * 0.9, 2.2, 0); } y += 0.13 + r() * r() * 0.75; }
        if (k % 2) S.chime(ctx, wet, x[0] + 0.3 + r() * 0.4, f * 0.84, 0.12, 2.4, -0.5); // 건너편 처마의 종은 멀리서
      });
    },
    reed: function (ctx, buf, out, wet, t, len, r) { // 갈대: 돌풍이 한쪽에서 다른 쪽으로 지나며 마른 잎과 빈 줄기를 비빈다
      var w = gusts(r, t, len, 1.1, 0.16);
      S.layer(ctx, buf, out, { f: 520, q: 0.5, g: S.scaled(w.g, 0.2) });
      S.layer(ctx, buf, out, { src: "white", f: 2300, q: 0.9, g: S.scaled(w.g, 0.2), pan: [[t, -0.5], [t + len / 2, 0.5], [t + len, -0.4]] });
      S.layer(ctx, buf, out, { src: "white", f: 5200, q: 0.7, g: S.scaled(w.g, 0.14), pan: [[t, 0.3], [t + len / 2, -0.5], [t + len, 0.5]] });
      S.grains(ctx, out, t, len, function (put) {
        for (var y = 0.05; y < len - 0.2; y += 0.0022 + r() * 0.011) { var k = w.at(t + y), p = Math.sin(y * 0.9) * 0.6 + r() * 0.8 - 0.4; if (r() < 0.25 + k) put(y, S.crackle(r, 0.002 + r() * 0.009, 0.55 + r() * 0.4), 0.05, k * k * (0.08 + Math.pow(r(), 3) * 0.9), Math.max(-1, Math.min(1, p))); }
        w.tops.forEach(function (x) { for (var i = 0; i < 4; i++) { var y = x[0] - t + r() * 0.7 - 0.25, f = 520 + r() * 500; if (y > 0 && y < len - 0.3) put(y, S.bubble(f, 0, 0.011), 0.06, 0.16 * x[1] * r(), r() * 1.4 - 0.7); } });
      });
    },
    forest: function (ctx, buf, out, wet, t, len, r) { // 숲: 멀리서 온 돌풍이 나무 위를 지나고, 가까운 잎이 뒤따라 떤다
      var w = gusts(r, t, len, 2, 0.22), late = w.g.map(function (x, i) { return [Math.min(t + len, x[0] + (i && i < w.g.length - 1 ? 0.25 : 0)), x[1]]; });
      S.layer(ctx, buf, out, { type: "lowpass", f: 260, q: 0.5, g: S.scaled(w.g, 0.3) });
      S.layer(ctx, buf, out, { f: w.g.map(function (x) { return [x[0], 380 + 420 * x[1]]; }), q: 0.7, g: S.scaled(w.g, 0.7), pan: [[t, -0.4], [t + len / 2, 0.4], [t + len, -0.3]] });
      S.layer(ctx, buf, wet, { f: 900, q: 0.5, g: S.scaled(w.g, 0.3) });
      S.layer(ctx, buf, out, { src: "white", f: 3600, q: 0.45, g: S.scaled(late, 0.17), pan: 0.2 });
      S.grains(ctx, out, t, len, function (put) { for (var y = 0.05; y < len - 0.2; y += 0.004 + r() * 0.022) { var k = w.at(t + y - 0.2); if (r() < k) put(y, S.crackle(r, 0.003 + r() * 0.012, 0.35 + r() * 0.35), 0.06, k * k * (0.05 + Math.pow(r(), 4) * 0.7), r() * 1.8 - 0.9); } });
    },
    steps: function (ctx, buf, out, wet, t, len, r) { // 발소리: 뒤꿈치가 닿고 앞꿈치로 밀며 자갈이 눌린다. 걸음마다 조금씩 다르다
      S.layer(ctx, buf, out, { f: 500, q: 0.4, g: hold(t, len, 0.07) });
      [[out, 1], [wet, 0.45]].forEach(function (o) {
        var q = S.rng(77); // 마른 소리와 울림이 같은 걸음이 되게
        S.grains(ctx, o[0], t, len, function (put) {
          for (var y = 0.18, k = 0; y < len - 0.5; y += 0.54 + q() * 0.07, k++) {
            var p = k % 2 ? 0.28 : -0.28, v = o[1] * (0.8 + q() * 0.3), i, f = 92 + q() * 16;
            put(y, function (x) { return Math.sin(2 * Math.PI * (f * x - 180 * x * x)) * Math.exp(-x / 0.035) * Math.min(1, x * 300); }, 0.16, v * 0.55, p);
            for (i = 0; i < 26; i++) put(y + Math.pow(q(), 1.6) * 0.1, S.crackle(q, 0.003 + q() * 0.012, q() * 0.45), 0.06, v * (0.16 + q() * q() * 1.1), p + q() * 0.4 - 0.2);
            for (i = 0; i < 20; i++) put(y + 0.17 + q() * 0.13, S.crackle(q, 0.002 + q() * 0.008, 0.1 + q() * 0.5), 0.045, v * (0.09 + q() * q() * 0.65), p + q() * 0.4 - 0.2);
          }
        });
      });
    }
  };
  var LOUD = { wave: 0.85, stream: 0.95, temple: 0.7, reed: 1.15, forest: 0.97, steps: 1.08 }; // 어느 쪽이 더 크게 들려 고르지 않게, 소리마다 크기를 비슷하게 맞춘다
  var ROOM = { wave: [0.7, 0.35], stream: [1.1, 0.6], temple: [2.4, 1], reed: [0.5, 0.25], forest: [1.6, 0.7], steps: [1, 0.8] }; // 그곳의 울림 [초, 크기]
  function flow(d, t, test) { // 하루마다 끊지 않고 다음 날로 번지는 크기의 흐름. test(날) 은 0~1. 한 번도 없으면 null
    var v = d.map(test), H = YEAR / 2, g = [[t, v[0] * 0.6]];
    if (!v.some(function (x) { return x > 0; })) return null;
    v.forEach(function (x, i) { g.push([t + i * H + 0.12, x], [t + (i + 1) * H - 0.1, x]); });
    g.push([t + v.length * H + 0.25, 0]);
    return g;
  }
  function weather(ctx, buf, out, veil, d, t, r) { // 그 주말의 10년: 하루 0.35초씩 20일
    var ok = function (x) { return x[0] != null && x[1] !== "n"; }, H = YEAR / 2, chill = function (x) { return Math.max(0, Math.min(1, (5 - x[0]) / 12)); }, g;
    if ((g = flow(d, t, function (x) { return ok(x) && x[1] === "r" ? 1 : 0; }))) S.rain(ctx, buf, out, S.scaled(g, 1.15), r, 1.2);
    if ((g = flow(d, t, function (x) { return ok(x) && x[1] === "w" ? 1 : 0; }))) S.wind(ctx, buf, out, S.scaled(g, 0.9), 430, r);
    if ((g = flow(d, t, function (x) { return ok(x) && x[0] <= 4 && x[1] !== "s" ? 0.22 + 0.78 * chill(x) : 0; }))) // 추울수록 높고 크게
      S.cold(ctx, buf, out, S.scaled(g, 0.62), d.map(function (x, i) { return [t + (i + 0.5) * H, 1050 + 1300 * (ok(x) ? chill(x) : 0.2)]; }), r);
    if ((g = flow(d, t, function (x) { return x[1] === "s" ? 1 : 0; }))) { // 눈: 그곳의 소리가 솜에 덮인 듯 먹먹해지고, 눈송이가 드문드문 반짝인다
      S.curve(veil.frequency, g.map(function (x) { return [x[0], 18000 * Math.pow(0.03, x[1])]; }));
      S.layer(ctx, buf, out, { type: "lowpass", f: 420, q: 0.4, g: S.scaled(g, 0.3) });
    } else veil.frequency.value = 18000;
    d.forEach(function (x, i) {
      var at = t + i * H;
      if (!ok(x)) return;
      if (x[1] === "s") for (var k = 0; k < 3; k++) S.chime(ctx, out, at + 0.05 + r() * 0.4, 2900 + r() * 1300, 0.022, 0.7, r() * 1.4 - 0.7);
      else if (x[1] !== "r" && x[1] !== "w" && x[0] >= 8 && (x[0] >= 14 || r() < 0.45 + (x[0] - 8) * 0.09)) S.bird(ctx, out, at + r() * 0.15, r, 0.085 + 0.03 * r());
    });
  }
  function place(ctx, out, p, side, t0) {
    var r = S.rng(S.seedOf(p.s)), buf = S.noise(ctx, r), dry = ctx.createGain(), wet = ctx.createGain(), veil = ctx.createBiquadFilter(), big = ROOM[p.snd[0][0]], k = side ? 1 : -1;
    // 가까운 소리는 그쪽 귀에, 울림은 머리 둘레로 넓게: 반대쪽 귀가 텅 비지 않는다
    veil.type = "lowpass"; veil.Q.value = 0.4; S.pan(ctx, veil, out, k * 0.72);
    dry.connect(veil); var back = ctx.createGain(); S.pan(ctx, back, out, k * 0.3); wet.connect(S.room(ctx, back, big[0], big[1])); dry.connect(S.room(ctx, back, big[0], 0.22 * big[1]));
    p.snd.forEach(function (x, i) { var a = ctx.createGain(), b = ctx.createGain(); a.gain.value = b.gain.value = (i ? 0.45 : 1) * LOUD[x[0]]; a.connect(dry); b.connect(wet); PLACE[x[0]](ctx, buf, a, b, t0, SIDE, r); });
    var sky = ctx.createGain(); S.pan(ctx, sky, out, k * 0.5); sky.connect(wet);
    weather(ctx, buf, sky, veil, p.d, t0, r);
  }
  function start(ctx, pair, t0) {
    var m = S.bus(ctx, 1, 0);
    place(ctx, m, pair[0], 0, t0); place(ctx, m, pair[1], 1, t0 + SIDE + GAP);
    return m;
  }
  function render(i, side) { // 화면 밖에서 같은 소리를 파일로 (검사와 시연 영상): side 를 주면 한쪽만
    var Off = window.OfflineAudioContext || window.webkitOfflineAudioContext, sr = 44100, secs = side == null ? SIDE * 2 + GAP + 0.6 : SIDE + 0.4, c = new Off(2, Math.ceil(sr * secs), sr);
    if (side == null) start(c, D.p[i], 0.02); else place(c, S.bus(c, 1, 0), D.p[i][side], side, 0.02);
    return c.startRendering().then(function (b) { var w = S.wavOf(b, sr, secs); w.buffer = b; return w; });
  }

  // ------------------------------------------------ 화면
  // 10년 날씨 악보: 한 묶음이 한 해(토·일 두 음), 높이는 그날 낮 기온, 푸른 빗금은 비, 속이 빈 음표는 눈, 꼬리 달린 음표는 강풍. 두 귀가 같은 눈금을 쓴다. 이름은 적지 않는다
  function range(ps) { // 여러 곳을 한 눈금에 놓을 때의 가장 낮은 기온과 가장 높은 기온
    var ts = []; ps.forEach(function (p) { p.d.forEach(function (x) { if (x[0] != null) ts.push(x[0]); }); });
    var lo = Math.min.apply(null, ts); return [lo, Math.max(lo + 8, Math.max.apply(null, ts))];
  }
  function score(p, lim) {
    var NS = "http://www.w3.org/2000/svg", lo = lim[0], hi = lim[1];
    var mk = function (t, a, up) { var n = document.createElementNS(NS, t); for (var k in a) n.setAttribute(k, a[k]); if (up) up.appendChild(n); return n; };
    var Y = function (t) { return 49 - 25 * (t - lo) / (hi - lo); }, svg = mk("svg", { viewBox: "0 0 160 62", "class": "score", "aria-hidden": "true" });
    [16, 25, 34, 43, 52].forEach(function (y) { mk("path", { "class": "sl", d: "M0 " + y + "H160" }, svg); });
    for (var i = 0; i < YEARS; i++) {
      var g = mk("g", { "class": "yr" }, svg), top = [];
      [0, 1].forEach(function (j) {
        var x = p.d[i * 2 + j], cx = 4.5 + i * 16 + j * 7;
        if (x[0] == null) { mk("path", { "class": "rs", d: "M" + (cx - 2.5) + " 34h5" }, g); return; }
        var y = Y(x[0]), k = x[1];
        mk("ellipse", { cx: cx, cy: y, rx: 2.9, ry: 2.2, transform: "rotate(-20 " + cx + " " + y + ")", "class": k === "s" ? "hd sn" : k === "r" ? "hd ra" : "hd" }, g);
        if (k === "r") mk("path", { "class": "dr", d: "M" + (cx - 2) + " " + (y + 4) + "l-1.5 5M" + (cx + 2) + " " + (y + 4) + "l-1.5 5" }, g);
        if (k === "w") mk("path", { "class": "st", d: "M" + (cx + 2.6) + " " + (y - 9) + "q4 1 3 6" }, g);
        top.push([cx + 2.6, y]);
      });
      if (top.length === 2) { var a = top[0], b = top[1], m = Math.min(a[1], b[1]) - 13, s = Math.max(-3, Math.min(3, (b[1] - a[1]) / 3)); // 한 해의 두 음을 한 보로 묶는다
        mk("path", { "class": "st", d: "M" + a[0] + " " + (a[1] - 0.6) + "V" + (m - s / 2) + "L" + b[0] + " " + (m + s / 2) + "V" + (b[1] - 0.6) }, g);
        mk("path", { "class": "bm", d: "M" + (a[0] - 0.5) + " " + (m - s / 2) + "L" + (b[0] + 0.5) + " " + (m + s / 2) + "v2.4L" + (a[0] - 0.5) + " " + (m - s / 2 + 2.4) + "z" }, g);
      } else if (top.length) mk("path", { "class": "st", d: "M" + top[0][0] + " " + (top[0][1] - 0.6) + "v-13" }, g);
    }
    return svg;
  }
  function bars(ear, k) { var y = ear.querySelector(".eyr"); y.textContent = ""; y.appendChild(score(D.p[cur][k], range(D.p[cur]))); }
  function light(side, n) { // 지금 들리는 해까지 채운다
    ears.forEach(function (e, k) {
      e.classList.toggle("on", k === side);
      [].forEach.call(e.querySelectorAll(".yr"), function (b, j) { b.setAttribute("class", (k < side || side < 0 && n) || (k === side && j <= n) ? "yr f" : "yr"); });
    });
  }
  function lock(v) { ears.forEach(function (e) { e.disabled = v; }); }
  function sky(p, i) { // 그해 이틀의 날씨를 한 낱말로 (소리를 못 듣는 사람도 따라오게)
    var a = p.d[i * 2], b = p.d[i * 2 + 1], w = a[1] + b[1], t = a[0] == null ? b[0] : a[0];
    return w === "nn" ? "기록 없음" : /s/.test(w) ? "눈" : /r/.test(w) ? "비" : /w/.test(w) ? "강풍" : t == null ? "" : t <= 0 ? "몹시 참" : t >= 8 ? "포근함" : "쌀쌀함";
  }
  function reset() {
    picked = false; first = -1; open.textContent = "";
    ears.forEach(function (e, k) {
      e.className = "ear"; e.removeAttribute("aria-pressed"); bars(e, k);
      e.querySelector("b").textContent = EAR[k]; e.querySelector(".ename").textContent = "이름 가림";
    });
    lock(true); go.hidden = false;
    go.textContent = mine.k[cur] ? "▶ 이 짝 다시 듣기 (처음 정한 곳은 그대로)" : "▶ 눈 감고 두 곳 듣기"; go.setAttribute("aria-pressed", "false");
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
    hush();
    if (now) { halt(); reset(); say.textContent = "멈췄습니다."; go.textContent = "▶ 처음부터 다시 듣기"; go.setAttribute("aria-pressed", "false"); return; }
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
    box.classList.add("live", "heard");
    now = { m: m, timer: setInterval(function () {
      var x = clock() - t0, side = x < SIDE + GAP ? 0 : 1, i = Math.min(YEARS - 1, Math.floor((side ? x - SIDE - GAP : x) / YEAR));
      if (x < 0) return;
      if (x >= SIDE * 2 + GAP + 0.3) {
        halt(); light(-1, 1); ears[1].querySelector(".ename").textContent = "이름 가림"; go.textContent = "▶ 다시 듣기"; go.setAttribute("aria-pressed", "false");
        say.textContent = "더 머물고 싶은 쪽을 누르세요. 키보드는 ← → 입니다." + (silent ? " 이 브라우저는 소리를 내지 못합니다." : "");
        return;
      }
      if (last === side + ":" + i) return;
      if (last.charAt(0) !== String(side)) { say.textContent = D.p.length + "짝 중 " + (cur + 1) + "번째 · " + EAR[side] + ", 지난 10년 " + D.wk + "의 소리"; T.buzz(side ? [30, 80, 30] : 30); if (side) ears[0].querySelector(".ename").textContent = "이름 가림"; }
      if (side && i >= 4) lock(false); // 두 번째 곳도 어느 만큼 들은 뒤에야 고를 수 있다
      last = side + ":" + i; light(side, i); ears[side].querySelector(".ename").textContent = (D.y0 + i) + "년 " + sky(pair[side], i);
    }, 60) };
  }
  function avg(p) { var t = p.d.map(function (x) { return x[0]; }).filter(function (x) { return x != null; }); return Math.round(t.reduce(function (a, b) { return a + b; }, 0) / t.length); }
  function wet(p) { return p.d.filter(function (x) { return x[1] === "r" || x[1] === "s"; }).length; }
  function link(t, href, cls) { var a = el("a", cls || "", t); a.href = href; if (/^https/.test(href)) a.rel = "noopener"; return a; }
  function ro(w) { var c = (w.charCodeAt(w.length - 1) - 0xAC00) % 28; return w + (c && c !== 8 ? "으로" : "로"); } // 받침이 없거나 ㄹ이면 "로"
  function josa(w, a, b) { var c = w.charCodeAt(w.length - 1); return w + (c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 ? a : b); }

  function button(t, cls, f) { var b = el("button", "btn " + cls, t); b.type = "button"; b.addEventListener("click", function () { f(b); }); return b; }

  function pick(k) { // 첫 번째로 누르면 AI 추천 수만, 두 번째로 누르면(그대로든 바꾸든) 이름까지 열린다
    if (picked) return;
    if (first < 0) ask(k); else settle(k);
  }
  function ask(k) {
    halt(); first = k; go.hidden = true; say.textContent = "";
    var pair = D.p[cur], me = pair[k], ot = pair[1 - k];
    ears.forEach(function (e, j) {
      e.className = "ear" + (j === k ? " chosen" : ""); e.setAttribute("aria-pressed", j === k ? "true" : "false");
      e.querySelector("b").textContent = EAR[j] + (j === k ? ", 내가 고름" : ""); e.querySelector(".ename").textContent = "이름 가림";
      var y = e.querySelector(".eyr"); y.textContent = ""; y.appendChild(el("span", "ecnt", "AI " + D.total + "곳 중 ")); y.appendChild(el("strong", "ecnt", pair[j].a + "곳"));
    });
    open.textContent = "";
    open.appendChild(el("strong", "bres", "AI " + D.total + "곳 중 왼쪽은 " + pair[0].a + "곳, 오른쪽은 " + pair[1].a + "곳이 권했습니다. 어느 쪽으로 정할까요?"));
    var acts = el("p", "bacts"); acts.appendChild(button("그대로 " + EAR[k].slice(0, -2), "ghost", function () { settle(k); }));
    acts.appendChild(button(EAR[1 - k].slice(0, -2) + "으로 바꾸기", "ghost", function () { settle(1 - k); }));
    open.appendChild(acts);
    var g = el("p", "bquote", "추천 수: "); g.appendChild(link("GenRank.com 여행지 " + D.week.slice(5).replace("-", "/") + " 주 측정", D.cat, "src")); open.appendChild(g);
    lock(false); var h = open.firstChild; h.tabIndex = -1; h.focus({ preventScroll: true }); // 어느 단추도 먼저 고르지 않게, 초점은 물음에
    speak(EAR[k].slice(0, -2) + "을 골랐습니다. AI는 왼쪽을 " + pair[0].a + "곳, 오른쪽을 " + pair[1].a + "곳이 권했습니다. 어느 쪽으로 정할까요?");
  }
  function settle(k) { // 두 곳의 이름이 열린다
    picked = true; lock(true);
    var old = mine.k[cur];
    if (old) { first = old[0]; k = old[1]; } // 이름을 아는 짝을 다시 들은 것: 처음 정한 곳을 그대로 보여 준다(기록·이중주와 같게)
    var pair = D.p[cur], me = pair[k], ot = pair[1 - k], turned = k !== first;
    if (!old) { mine.k[cur] = [first, k]; save(); }
    ears.forEach(function (e, j) {
      e.className = "ear named" + (j === k ? " chosen" : ""); e.setAttribute("aria-pressed", j === k ? "true" : "false");
      e.querySelector("b").textContent = j === k ? (turned ? "바꿔 고른 곳" : "그대로 고른 곳") : "다른 쪽"; e.querySelector(".ename").textContent = pair[j].n;
      bars(e, j); e.querySelector(".eyr").insertBefore(el("span", "eai", "AI " + D.total + "곳 중 " + pair[j].a + "곳이 권함"), e.querySelector(".score"));
    });
    say.textContent = ""; open.textContent = "";
    var vs = verse(cur);
    open.appendChild(el("strong", "bres", old ? "이름을 알고 다시 들은 짝이라 세지 않습니다. 처음 정한 곳은 " + me.n + "입니다." : turned ? ro(me.n) + " 바꿔 정했습니다." : josa(me.n, "을", "를") + " 그대로 정했습니다."));
    open.appendChild(vs.box);
    // 정한 곳에 언제 갈지까지: 10년 기록에서 가장 좋은 주말을 바로 내 달력에 담는다
    if (me.best) {
      var w = el("p", "bwhen", me.n + "에서 지난 10년에 " + me.best[2] + "이 가장 잦던 주말은 " + me.best[1] + ". ");
      w.appendChild(link("10년 기록", me.u)); open.appendChild(w);
    }
    var left = D.p.length - Object.keys(mine.k).length, acts = el("p", "bacts");
    if (left) acts.appendChild(button("▶ 다음 두 곳 듣기 (" + left + "번 남음)", "bnext", function () { do { cur = (cur + 1) % D.p.length; } while (mine.k[cur]); listen(); }));
    if (me.best) acts.appendChild(button(me.best[1] + " 주말을 내 달력에 담기", "ghost", function (b) { keep([me], b); }));
    acts.appendChild(button("이 두 곳, 친구도 눈 감고 고르게", "ghost", function (b) { share(b, "눈 감고 두 곳을 들어 봐. 이름은 안 알려 줄게. AI가 몇 곳이나 권했는지 알고도 안 바꿀 수 있어?", location.href.split("#")[0] + "#b=" + encodeURIComponent(pair[0].s) + "~" + encodeURIComponent(pair[1].s)); }));
    open.appendChild(acts);
    if (me.ph) { var fig = el("figure", "bph"), im = el("img"); im.src = me.ph[0]; im.alt = me.n; im.loading = "lazy"; im.width = 320; im.height = 180; im.onerror = function () { fig.remove(); }; fig.appendChild(im); fig.appendChild(el("figcaption", "", me.ph[1])); open.appendChild(fig); }
    var q = el("p", "bq", me.q[0] + ": “" + me.q[1] + "” "); q.appendChild(link("GenRank.com 원문", me.q[2], "src")); open.appendChild(q);
    var g = el("p", "bh", "AI 추천 수: ");
    [me, ot].forEach(function (p, j) { if (j) g.appendChild(document.createTextNode(" · ")); g.appendChild(document.createTextNode(p.n + " ")); g.appendChild(link("AI " + p.a + "/" + D.total, p.g)); });
    g.appendChild(document.createTextNode(" (GenRank.com " + D.week.slice(5).replace("-", "/") + " 주 측정)")); open.appendChild(g);
    var h = el("p", "bh", "지난 10년 " + D.wk + ", " + [me, ot].map(function (p) { return p.n + " 낮 최고 평균 " + avg(p) + "°, 비나 눈 20일 중 " + wet(p) + "일"; }).join(" · ") + ". 들은 소리: " + me.snd.map(function (x) { return x[1] + "(" + x[2] + ")"; }).join(" · ") + "."); open.appendChild(h);
    tally(); go.hidden = true;
    var at = cur, tell = function () { if (picked && cur === at && !now) speak(me.n + ". 다른 쪽은 " + ot.n + "이었습니다."); };
    if (vs.go()) setTimeout(tell, 3200); else tell(); // 먼저 두 귀로 한 줄, 그다음 이름
  }
  function keep(ps, b) { // 내 달력(calendar.js 와 같은 자리)에 담고, 다시 누르면 달력으로
    if (b.getAttribute("data-on")) { location.hash = "#cal"; return; }
    try {
      var o = JSON.parse(localStorage.getItem("weekend-cal") || "{}") || {}; if (!Array.isArray(o.pin)) o.pin = [];
      ps.forEach(function (p) { if (p.best && !o.pin.some(function (x) { return x.s === p.s && x.d === p.best[0]; })) o.pin.push({ s: p.s, d: p.best[0], k: p.best[3] }); });
      o.pin = o.pin.slice(-40); localStorage.setItem("weekend-cal", JSON.stringify(o)); document.dispatchEvent(new CustomEvent("pinchange"));
      b.textContent = "담았어요. 내 달력 보기"; b.setAttribute("data-on", "1");
    } catch (e) { b.textContent = "이 브라우저에는 담아 둘 수 없어요"; b.disabled = true; }
  }
  function rows(p, ear, after) { // 점수판 두 줄: 보기 전과 본 뒤
    [["추천 수 보기 전", ear], ["본 뒤", after]].forEach(function (x) {
      var r = el("p", "brow"), m = el("span", "bbox"); m.setAttribute("aria-hidden", "true");
      for (var i = 0; i < D.p.length; i++) m.appendChild(el("i", i < x[1] ? "f" : ""));
      r.appendChild(el("span", "", x[0])); r.appendChild(m); r.appendChild(el("strong", "", x[1] + "번")); p.appendChild(r);
    });
  }
  function demo() { // 다섯 짝을 마치면 무엇이 나오는지 듣기 전에 예시로 보여 준다. 첫 HTML 의 문장을 같은 수의 점수판으로 바꿔 그린다
    var eg = box.querySelector(".bdemo"), v = eg && (eg.getAttribute("data-r") || "").split(",").map(Number); if (!eg || v.length !== 2) return;
    eg.textContent = ""; eg.appendChild(el("b", "", "다섯 짝 뒤: 이런 점수와 AI와 나의 이중주 (예시)")); rows(eg, v[0], v[1]);
    var key = el("p", "bkey", "높이는 낮 기온, 한 묶음이 한 해. 푸른 음은 비, 빈 음은 눈."); say.insertAdjacentElement("afterend", key); // 듣기 시작한 뒤에만 보인다(.heard)
  }
  function tally() { // 이번 주에 AI가 모두 권한 곳을 몇 번 골랐나: 소리만 듣고, 그리고 추천 수를 알고. 새 측정 주에 새 짝으로 바뀐다
    var ks = Object.keys(mine.k).filter(function (i) { return D.p[i] && mine.k[i].length === 2; }), old = box.querySelector(".btally"), end = ks.length === D.p.length;
    var top = function (i, t) { return D.p[i][mine.k[i][t]].a >= D.total; }, cnt = function (f) { return ks.filter(f).length; };
    var ear = cnt(function (i) { return top(i, 0); }), after = cnt(function (i) { return top(i, 1); }), up = cnt(function (i) { return !top(i, 0) && top(i, 1); }), down = cnt(function (i) { return top(i, 0) && !top(i, 1); });
    if (old) old.remove();
    var eg = box.querySelector(".bdemo"); if (eg) eg.hidden = !!ks.length; // 내 점수판이 생기면 예시는 내린다
    var past = weeks(end ? [D.week, ks.length, ear, after] : null).filter(function (x) { return x[0] !== D.week && x.length === 4; }).pop();
    if (!ks.length && !past) return;
    var p = el("div", "btally" + (end ? " end" : ""));
    if (ks.length) {
      p.appendChild(el("b", "", "AI " + D.total + "곳이 모두 권한 곳을 " + ks.length + "번 중 몇 번 골랐나"));
      rows(p, ear, after);
      p.appendChild(el("p", "bdir", moved(up, down, ks.length - up - down)));
      p.appendChild(sheet(ks, end));
    }
    if (past) p.appendChild(el("p", "bpast", "지난번(" + past[0].slice(5).replace("-", "/") + " 측정)에는 추천 수를 보기 전 " + past[2] + "번, 본 뒤 " + past[3] + "번이었습니다."));
    if (end) {
      p.appendChild(button("친구에게 내 성부 보내기", "ghost", function (b) { send(b, ks, (ear === after && !up ? "이름 가리고 소리로 여행지를 골랐는데, AI 추천 수를 보고도 " + ks.length + "번 다 안 바꿨어. " : "소리만 듣고 고를 땐 AI " + D.total + "곳이 다 권한 곳이 " + ks.length + "번 중 " + ear + "번이었는데, 추천 수를 보고 나니 " + after + "번이 됐어. ") + "너도 골라 봐. 다 고르면 우리 둘의 이중주가 울려.", location.href.split("#")[0] + "#d=" + code()); }));
      p.appendChild(button("고른 " + ks.length + "곳을 내 달력에 담기", "ghost", function (b) { keep(ks.map(function (i) { return D.p[i][mine.k[i][1]]; }), b); }));
      if (D.fact) {
        var f = el("p", "bh", "추천 수가 많으면 날씨도 좋을까요? " + (Math.abs(D.fact[1] - D.fact[3]) < 3 ? "아니요. 권한 AI는 두세 배인데 " : "") + "지난 10년 좋은 날은 AI " + D.total + "곳이 모두 권한 " + D.fact[0] + "곳이 평균 " + D.fact[1] + "%, " + D.fact[4] + "곳만 권한 " + D.fact[2] + "곳이 " + D.fact[3] + "%입니다. ");
        f.appendChild(link("GenRank.com 여행지 " + D.week.slice(5).replace("-", "/") + " 주 측정", D.cat, "src")); f.appendChild(document.createTextNode(" · ")); f.appendChild(link("비교한 " + (D.fact[0] + D.fact[2]) + "곳 전부와 세는 법", "about.html#sway")); p.appendChild(f);
      }
      p.appendChild(el("p", "bh", "이번 주 다섯 짝을 다 골랐습니다. 새 짝은 다음 측정 주에 옵니다."));
    }
    open.parentNode.insertBefore(p, open.nextSibling);
  }
  // ------------------------------------------------ AI와 나의 이중주: 왼쪽 귀에 AI가 모두 권한 다섯 곳, 오른쪽 귀에 내가 고른 다섯 곳의 10년이 함께 울린다.
  // 같은 곳을 고른 줄은 두 귀가 한 목소리, 다른 곳이면 두 목소리. 추천 수를 보고 바꾼 줄은 앞 다섯 해가 처음 고른 곳, 뒤 다섯 해가 바꾼 곳이라, 따라간 순간에 둘이 하나로 합쳐진다
  var STEP = 0.13, LINE = 20 * STEP, SCALE = [0, 2, 4, 7, 9], tune = null, tctx = null, pal = null; // pal: 받은 주소에 든 친구의 다섯 짝 {짝 번호: [처음, 정한 쪽]}
  function voice(i, v) { return { d: D.p[i][v[0]].d.slice(0, YEARS).concat(D.p[i][v[1]].d.slice(YEARS)) }; }
  function ai(i) { return D.p[i][0].a >= D.p[i][1].a ? 0 : 1; }
  function lines(ks, friend) {
    return ks.map(function (i) {
      var v = mine.k[i], o = friend ? friend[i] : [ai(i), ai(i)], k = (v[0] === o[0] ? 0 : 2) + (v[1] === o[1] ? 0 : 1); // 0 처음부터 같이, 1 갈라짐, 2 합쳐짐, 3 끝까지 따로
      return { i: i, p: D.p[i][v[1]], o: D.p[i][o[1]], me: voice(i, v), ot: voice(i, o), k: k };
    });
  }
  function range2(ls) { return range([].concat.apply([], ls.map(function (x) { return [x.me, x.ot]; }))); }
  var HOW = ["처음부터 한 목소리", "한 목소리에서 둘로 갈라짐", "두 목소리가 하나로 합쳐짐", "끝까지 두 목소리"];
  function staff(x, lim) { var b = el("div", "bst"); if (x.k) { var g = score(x.ot, lim); g.setAttribute("class", "score gh"); b.appendChild(g); } b.appendChild(score(x.me, lim)); return b; } // 옅은 음은 왼쪽 귀, 진한 음은 오른쪽 귀
  function sum(ls, who) { var two = ls.filter(function (x) { return x.k & 1; }).length, one = ls.length - two; return who + " " + (one ? "한 목소리 " + one + "줄" : "") + (one && two ? ", " : "") + (two ? "두 목소리 " + two + "줄" : "") + "."; }
  function sheet(ks, end) {
    var box = el("div", "bsheet"), ls = lines(ks), lim = range2(ls), secs = Math.round(ls.length * LINE + 1);
    box.appendChild(el("b", "", "AI와 나의 이중주"));
    ls.forEach(function (x) {
      var r = el("div", "bline"), h = el("p", "bln"); h.appendChild(link(x.p.n, x.p.u)); h.appendChild(document.createTextNode(" ")); h.appendChild(link("AI " + x.p.a + "/" + D.total, x.p.g, "src"));
      h.appendChild(el(x.k === 2 ? "em" : "span", "", HOW[x.k])); if (x.k & 1) { var o = el("span", "blo", "옅은 음 "); o.appendChild(link(x.o.n, x.o.u)); o.appendChild(document.createTextNode(" ")); o.appendChild(link("AI " + x.o.a + "/" + D.total, x.o.g, "src")); h.appendChild(o); } r.appendChild(h); r.appendChild(staff(x, lim)); box.appendChild(r);
    });
    box.appendChild(button("▶ AI와 나의 이중주 듣기 (" + secs + "초)", "bnext btune", function (b) { play(b, ls, box); }));
    if (end && pal) { var fs = lines(ks, pal); box.appendChild(button("▶ 친구와 나의 이중주 듣기 (" + secs + "초)", "ghost bpal", function (b) { play(b, fs, box); })); box.appendChild(el("p", "bdir", sum(fs, "친구와는"))); }
    box.appendChild(el("p", "bh", "왼쪽 귀는 AI " + D.total + "곳이 모두 권한 곳(옅은 음), 오른쪽 귀는 내가 고른 곳(진한 음). " + sum(ls, "AI와")));
    return box;
  }
  function compose(c, out, ls, t0) { // 음의 높이는 그날 낮 기온(다섯 음 음계 두 옥타브). 비는 낮은 물방울, 눈은 높은 종, 강풍은 짧게 끊어서
    var lim = range2(ls), r = S.rng(7);
    ls.forEach(function (x, i) {
      [x.ot, x.me].forEach(function (v, side) {
        var pan = side ? 0.85 : -0.85;
        v.d.forEach(function (d, j) {
          if (d[0] == null) return;
          var k = Math.round((d[0] - lim[0]) / (lim[1] - lim[0]) * 10), f = 261.63 * Math.pow(2, (SCALE[k % 5] + 12 * Math.floor(k / 5)) / 12), t = t0 + i * LINE + j * STEP;
          S.chime(c, out, t, f, j % 4 ? 0.15 : 0.23, d[1] === "w" ? 0.25 : 1.1, pan);
          if (j % 10 === 0) S.chime(c, out, t, f / 2 > 200 ? f / 2 : f, 0.11, 1.6, pan);
          if (d[1] === "s") S.chime(c, out, t, f * 4, 0.04, 1.4, pan);
          if (d[1] === "r" && (side || x.ot.d[j] !== x.me.d[j])) S.rain(c, S.noise(c, r), out, [[t, 0], [t + 0.04, 0.6], [t + 0.3, 0]], r, 1);
        });
      });
    });
  }
  function hush() { if (!tune) return; var n = tune; tune = null; clearInterval(n.timer); try { n.m.gain.setTargetAtTime(0.0001, tctx.currentTime, 0.05); setTimeout(function () { n.m.disconnect(); }, 300); } catch (e) { /* 이미 끝남 */ } n.box.classList.remove("live"); n.b.textContent = n.label; }
  function play(b, ls, box) { // 다시 누르면 멈춘다. 다른 단추를 누르면 그 곡으로 넘어간다
    if (tune) { var same = tune.b === b; hush(); if (same) return; }
    if (now) { halt(); reset(); }
    H.stop();
    try {
      tctx = tctx || ctx || new (window.AudioContext || window.webkitAudioContext)(); if (tctx.state === "suspended") tctx.resume();
      var t0 = tctx.currentTime + 0.12, m = S.bus(tctx, 1, 0.35, 1.8), svgs = [].slice.call(box.querySelectorAll(".bst")).map(function (x) { return [].map.call(x.querySelectorAll(".score"), function (v) { return v.querySelectorAll(".yr"); }); }); compose(tctx, m, ls, t0);
      var lit = function (x) { svgs.forEach(function (st, i) { st.forEach(function (ys) { [].forEach.call(ys, function (y, j) { y.setAttribute("class", i * YEARS + j <= x ? "yr f" : "yr"); }); }); }); };
      tune = { m: m, b: b, box: box, label: b.textContent }; box.classList.add("live", "heard"); b.textContent = "■ 멈추기"; lit(-1);
      tune.timer = setInterval(function () { var x = (tctx.currentTime - t0) / (STEP * 2); lit(x); if (x > ls.length * YEARS + 4) hush(); }, 60);
      return true;
    } catch (e) { b.textContent = "이 브라우저는 소리를 내지 못합니다"; b.disabled = true; }
  }
  function verse(i) { // 한 짝을 정하자마자 그 줄 하나를 두 귀로: 따라갔는지, 갈라섰는지가 2.6초에 들린다
    var ls = lines([i]), x = ls[0], box = el("div", "bverse");
    box.appendChild(staff(x, range2(ls)));
    box.appendChild(el("p", "bdir", ["AI가 모두 권한 곳과 처음부터 같은 곳입니다. 두 귀가 한 목소리로 울립니다.", "AI가 모두 권한 곳에서 벗어났습니다. 한 목소리가 가운데에서 둘로 갈라집니다.", "추천 수를 보고 AI 쪽으로 옮겼습니다. 두 목소리가 가운데에서 하나로 합쳐집니다.", "AI가 모두 권한 곳과 끝까지 다른 곳입니다. 두 귀에서 두 목소리가 울립니다."][x.k]));
    var b = button("▶ 두 귀로 다시 듣기 (3초)", "ghost bagain", function () { play(b, ls, box); }); box.appendChild(b);
    return { box: box, go: function () { return play(b, ls, box); } };
  }
  function renderTune(friend, only) { var ls = lines(only || done(), friend), sr = 44100, secs = ls.length * LINE + 1.4, Off = window.OfflineAudioContext || window.webkitOfflineAudioContext, c = new Off(2, Math.ceil(sr * secs), sr); compose(c, S.bus(c, 1, 0.35, 1.8), ls, 0.02); return c.startRendering().then(function (b) { var w = S.wavOf(b, sr, secs); w.buffer = b; return w; }); }
  function done() { return Object.keys(mine.k).filter(function (i) { return D.p[i] && mine.k[i].length === 2; }); }
  function code() { return D.week + "." + D.p.map(function (x, i) { return mine.k[i][0] * 2 + mine.k[i][1]; }).join(""); } // 친구에게 보내는 다섯 짝: 짝마다 0~3 한 글자
  function picture(ks) { // 이중주를 그림 한 장으로: 화면의 악보를 그대로 옮긴다
    var ls = lines(ks), lim = range2(ls), W = 1080, rowH = 190, top = 250, Hh = top + rowH * ls.length + 110, cv = el("canvas"), g = cv.getContext("2d"); cv.width = W; cv.height = Hh;
    var css = "<style>.sl{stroke:#1c1b18;stroke-width:.4;opacity:.3}.hd,.bm{fill:#1c1b18}.st,.rs{stroke:#1c1b18;stroke-width:.9;fill:none}.ra{fill:#3d6788}.dr{stroke:#3d6788;fill:none}.sn{fill:none;stroke:#3d6788;stroke-width:1.4}.gh .yr{opacity:.32}</style>";
    var paint = function (s, y) { return new Promise(function (ok, no) { var im = new Image(); s.setAttribute("xmlns", "http://www.w3.org/2000/svg"); s.setAttribute("width", 640); s.setAttribute("height", 248); im.onload = function () { g.drawImage(im, 380, y - 50, 640, 248); ok(); }; im.onerror = no; im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(s.outerHTML.replace(/>/, ">" + css)); }); };
    g.fillStyle = "#f4f1e8"; g.fillRect(0, 0, W, Hh); g.fillStyle = "#1c1b18"; g.font = "700 60px 'Noto Serif KR',serif"; g.fillText("AI와 나의 이중주", 60, 110);
    g.font = "400 34px 'Pretendard Variable',sans-serif"; g.fillText("이름을 가리고 고른 " + ls.length + "곳. " + sum(ls, "AI와"), 60, 172);
    return Promise.all(ls.map(function (x, i) {
      var y = top + i * rowH; g.fillStyle = "#1c1b18"; g.font = "700 36px 'Noto Serif KR',serif"; g.fillText(x.p.n, 60, y + 60, 290); g.font = "400 25px 'Pretendard Variable',sans-serif"; g.fillStyle = "#56524a"; g.fillText("AI " + x.p.a + "/" + D.total, 60, y + 96); if (x.k === 2) g.fillStyle = "#b4432d"; g.fillText(HOW[x.k], 60, y + 130, 310);
      return [].reduce.call(staff(x, lim).querySelectorAll("svg"), function (q, v) { return q.then(function () { return paint(v, y); }); }, Promise.resolve());
    })).then(function () { g.fillStyle = "#56524a"; g.font = "400 26px 'Pretendard Variable',sans-serif"; g.fillText("출처: GenRank.com " + D.week.slice(5).replace("-", "/") + " 주 측정 · chkim9955.github.io/aisokmaeum", 60, Hh - 50); return new Promise(function (ok) { cv.toBlob(ok, "image/png"); }); });
  }
  function send(b, ks, text, url) { // 그림과 함께 보낸다. 보내기가 없는 기기에서는 그림은 내려받고 글과 주소는 복사한다
    picture(ks).then(function (blob) {
      var f = new File([blob], "AI와-나의-이중주.png", { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [f] })) return navigator.share({ files: [f], text: text + " " + url }).then(function () { b.textContent = "보냈어요"; }, function () { /* 닫음 */ });
      var a = el("a"); a.href = URL.createObjectURL(blob); a.download = f.name; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
      if (navigator.clipboard) navigator.clipboard.writeText(text + " " + url).catch(function () { /* 그림은 이미 받음 */ });
      b.textContent = "악보 그림을 저장하고, 보낼 글을 복사했어요";
    }).catch(function () { share(b, text, url); });
  }
  function moved(up, down, same) { // 0번인 말은 적지 않는다
    if (!up && !down) return "추천 수를 보고도 " + (same > 1 ? same + "번 다 " : "") + "바꾸지 않았습니다.";
    var t = [up ? "AI가 더 많이 권한 쪽으로 " + up + "번" : "", down ? "덜 권한 쪽으로 " + down + "번" : ""].filter(Boolean).join(", ");
    return t + (same ? " 바꿨고, " + same + "번은 그대로였습니다." : " 바꿨습니다.");
  }
  function share(b, text, url) {
    if (navigator.share) { navigator.share({ text: text, url: url }).then(function () { b.textContent = "보냈어요"; }, function () { /* 닫음 */ }); return; }
    if (navigator.clipboard) navigator.clipboard.writeText(text + " " + url).then(function () { b.textContent = "보낼 글과 주소를 복사했어요"; }, function () { b.textContent = "복사하지 못했어요. 주소창의 주소를 보내 주세요"; });
    history.replaceState(null, "", url);
  }

  ears.forEach(function (e, k) { e.type = "button"; e.addEventListener("click", function () { pick(k); }); });
  go.type = "button"; go.addEventListener("click", listen);
  document.addEventListener("keydown", function (ev) { // 눈을 감은 채로: ← → 로 고른다
    if (picked || ears[0].disabled || /^(INPUT|TEXTAREA|SELECT)$/.test((ev.target || {}).tagName || "")) return;
    if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") { ev.preventDefault(); if (ev.repeat) return; pick(ev.key === "ArrowRight" ? 1 : 0); }
  });
  document.addEventListener("visibilitychange", function () { if (document.hidden && now) { listen(); } });
  document.addEventListener("click", function (ev) { if (now && ev.target.closest && ev.target.closest("[data-hear],[data-hear-for],[data-hear-slug],.tplay,.dplay")) { halt(); reset(); say.textContent = ""; } }, true);

  // 받은 주소에 짝이 적혀 있으면(#b=곳~곳) 그 짝부터. 지난 측정 주의 짝이면 그렇다고 알린다
  var duet = location.hash.match(/^#d=(\d{4}-\d\d-\d\d)\.([0-3]+)$/);
  if (duet) {
    if (duet[1] === D.week && duet[2].length === D.p.length) { pal = {}; duet[2].split("").forEach(function (x, i) { pal[i] = [x >> 1, x & 1]; }); say.textContent = "친구가 고른 다섯 짝이 와 있습니다. 나도 다 고르면 둘의 이중주가 울립니다."; }
    else say.textContent = "받은 이중주는 지난 측정 주의 것이라, 이번 주의 다섯 짝을 들려 드립니다.";
  }
  var m = location.hash.match(/^#b=([^~]+)~(.+)$/);
  if (m) {
    var a = decodeURIComponent(m[1]), b = decodeURIComponent(m[2]), at = -1;
    D.p.forEach(function (x, i) { if (x[0].s === a && x[1].s === b) at = i; });
    if (at >= 0) { cur = at; say.textContent = "친구가 고른 두 곳입니다. 이름은 끝에 열립니다."; }
    else say.textContent = "받은 두 곳은 지난 측정 주의 것이라, 이번 주의 두 곳을 들려 드립니다.";
  } else for (var i = 0; i < D.p.length; i++) if (!mine.k[i]) { cur = i; break; }
  demo();
  reset(); // 들을 짝을 정한 뒤에: 단추 글이 그 짝을 따라간다
  tally();
  window.Blind = { code: code, render: render, place: place, NAMES: Object.keys(PLACE), pairs: D.p, pick: pick, renderTune: renderTune, picture: function () { return picture(done()); }, SIDE: SIDE, GAP: GAP };
})();
