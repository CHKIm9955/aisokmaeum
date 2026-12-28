/* 10년 기록표를 소리로 듣는다.
   기록표 한 줄(한 해, 그 주말과 앞뒤 일주일 16일)이 1.15초. 그 16일 가운데 판정별 날 수만큼 소리가 섞인다:
   좋은 날 새소리 · 비나 눈 빗소리 · 강풍 센 바람 · 추움 휘파람 같은 찬 바람 · 더움 매미 · 눈꽃 날 맑은 종 · 기록 없음 조용함.
   녹음 파일이 없다. 소리는 전부 Web Audio 로 그 자리에서 만든다(같은 기록표는 늘 같은 소리).
   소리를 못 내는 기기와 소리를 꺼 둔 사람에게는 같은 차례로 글자(해마다의 날 수)와 막대가 지나간다.
   단추: <button class="hear" data-hear="160글자" data-y0="2015" data-what="불국사 10/23–24 무렵">
         <button data-hear-for="단추 id"> 는 다른 단추의 기록표를 튼다 (첫 화면).
         <button data-hear-slug="불국사" data-hear-pick="best|now|snow"> 는 data/hear.json 에서 그곳의 기록표를 받아 튼다.
   손으로 듣기: 기록표 160칸(svg.recg)을 손가락으로 훑으면 지나는 칸의 하루가 소리 나고, 다 들은 막대(.hearbars)를 훑으면 그 해 1초만 다시 들린다.
         비나 눈이 온 날·해(눈꽃 기록표에서는 눈꽃 날)는 손끝이 떨린다(진동이 되는 기기). '폰을 기울여 듣기'는 폰이 기운 쪽으로 한 해씩 흘려보낸다.
   맞대기(첫 화면): 듣기 줄의 두 주말 이름이 가리키는 기록표 두 장을 해마다 마주 세워 그리고(duelInit), '맞대어 듣기'는 한 해씩 번갈아 들려준다. */
(function () {
  "use strict";
  var YEAR = 1.15, TAIL = 0.5, DAYS = 16;
  var WORD = { g: "좋은 날", r: "비나 눈", w: "강풍", c: "추움", h: "더움", n: "기록 없음", s: "눈꽃 날", x: "눈꽃 없음" };
  var SOUND = { g: "새소리", r: "빗소리", w: "센 바람", c: "찬 바람", h: "매미", n: "조용함", s: "맑은 종", x: "낮은 바람" };
  var ORDER = ["g", "s", "r", "w", "c", "h", "x", "n"];

  function rowsOf(text) { // "gggr…"(해마다 16글자를 이어 붙인 글) → ["gggr…", …]
    var out = [];
    for (var i = 0; i + DAYS <= text.length; i += DAYS) out.push(text.slice(i, i + DAYS));
    return out;
  }
  function counts(row) {
    var c = {};
    for (var i = 0; i < row.length; i++) c[row[i]] = (c[row[i]] || 0) + 1;
    return c;
  }
  function seedOf(text) {
    var h = 2166136261;
    for (var i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) { // mulberry32: 같은 기록표는 같은 소리
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------------------------------------------------------------- 소리 만들기 (AudioContext 와 OfflineAudioContext 에 같이 쓴다)
  function noise(ctx, rand) {
    var n = Math.floor(ctx.sampleRate * 2), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = rand() * 2 - 1;
    return buf;
  }
  function swell(g, t0, dur, peak) {
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + 0.12);
    g.gain.setValueAtTime(peak, t0 + dur - 0.2);
    g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
  }
  function bed(ctx, buf, out, t0, dur, peak, type, f0, f1, q) { // 걸러 낸 바람·빗소리
    var src = ctx.createBufferSource(), flt = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buf; src.loop = true;
    flt.type = type; flt.Q.value = q || 0.7;
    flt.frequency.setValueAtTime(f0, t0);
    flt.frequency.linearRampToValueAtTime(f1, t0 + dur * 0.5);
    flt.frequency.linearRampToValueAtTime(f0 * 1.1, t0 + dur);
    swell(g, t0, dur, peak);
    src.connect(flt); flt.connect(g); g.connect(out);
    src.start(t0); src.stop(t0 + dur + 0.05);
  }
  function ping(ctx, out, t, f0, f1, dur, peak, type) { // 짧은 음 하나 (새, 빗방울, 종)
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + Math.min(0.012, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function year(ctx, buf, out, t0, row, rand, len) { // len: 한 해의 길이(초). 주지 않으면 1.15초, 맞대기는 0.58초
    var c = counts(row), n = row.length, dur = len || YEAR, i, k, t, f;
    var share = function (ch) { return (c[ch] || 0) / n; }, amp = function (ch) { return Math.pow(share(ch), 0.85); }; // 날 수에 거의 비례: 16일 중 이틀 온 비가 그해를 덮지 않게
    ping(ctx, out, t0, 520, 500, 0.05, 0.035, "triangle"); // 해가 바뀌는 자리
    if (c.r) {
      bed(ctx, buf, out, t0, dur, 0.6 * amp("r"), "bandpass", 2600, 3400, 0.5);
      for (i = 0, k = Math.round(share("r") * 16); i < k; i++) {
        t = t0 + 0.05 + rand() * (dur - 0.15); f = 1700 + rand() * 2600;
        ping(ctx, out, t, f, f * 0.55, 0.035, 0.1);
      }
    }
    if (c.w) bed(ctx, buf, out, t0, dur, 1.1 * amp("w"), "bandpass", 380, 1100, 1.4); // 휴대폰 스피커로도 들리는 높이
    if (c.c) {
      bed(ctx, buf, out, t0, dur, 0.75 * amp("c"), "bandpass", 1350, 2300, 14);
      bed(ctx, buf, out, t0, dur, 0.4 * amp("c"), "bandpass", 420, 640, 0.9);
    }
    if (c.x) bed(ctx, buf, out, t0, dur, 0.5 * amp("x"), "bandpass", 420, 620, 0.8);
    if (c.h) { // 매미: 높은 톱니파를 잘게 떨게 하고 두 번 운다
      var o = ctx.createOscillator(), o2 = ctx.createOscillator(), trem = ctx.createOscillator(), tg = ctx.createGain(), g = ctx.createGain(), hp = ctx.createBiquadFilter();
      o.type = "sawtooth"; o.frequency.value = 4150; o2.type = "sawtooth"; o2.frequency.value = 4420;
      trem.type = "square"; trem.frequency.value = 44; tg.gain.value = 0.5;
      hp.type = "highpass"; hp.frequency.value = 2500;
      g.gain.setValueAtTime(0.0001, t0);
      for (i = 0; i < 2; i++) {
        t = t0 + 0.05 + i * (dur / 2 - 0.02);
        g.gain.linearRampToValueAtTime(0.13 * amp("h"), t + 0.16);
        g.gain.linearRampToValueAtTime(0.0001, t + dur / 2 - 0.06);
      }
      var am = ctx.createGain(); am.gain.value = 0.5;
      trem.connect(tg); tg.connect(am.gain);
      o.connect(hp); o2.connect(hp); hp.connect(am); am.connect(g); g.connect(out);
      o.start(t0); o2.start(t0); trem.start(t0); o.stop(t0 + dur); o2.stop(t0 + dur); trem.stop(t0 + dur);
    }
    if (c.g) { // 새: 좋은 날이 많을수록 자주 운다
      for (i = 0, k = 1 + Math.round(share("g") * 7); i < k; i++) {
        t = t0 + 0.04 + rand() * (dur - 0.3); f = 2300 + rand() * 1500;
        ping(ctx, out, t, f, f * 1.45, 0.07, 0.3);
        ping(ctx, out, t + 0.085, f * 1.3, f * 0.92, 0.08, 0.25);
        if (rand() < 0.5) ping(ctx, out, t + 0.18, f * 1.1, f * 1.5, 0.06, 0.2);
      }
    }
    if (c.s) { // 눈꽃 날: 맑은 종
      var bell = [1760, 2093, 2637, 3136];
      for (i = 0, k = 1 + Math.round(share("s") * 6); i < k; i++) {
        t = t0 + 0.03 + rand() * (dur - 0.45);
        ping(ctx, out, t, bell[Math.floor(rand() * 4)], bell[0] * 0.999, 0.55, 0.2, "triangle");
      }
    }
  }
  function schedule(ctx, text, t0) {
    var rows = rowsOf(text), rand = rng(seedOf(text)), buf = noise(ctx, rand);
    var master = ctx.createGain(), comp = ctx.createDynamicsCompressor();
    master.gain.value = 1.25;
    master.connect(comp); comp.connect(ctx.destination);
    for (var y = 0; y < rows.length; y++) year(ctx, buf, master, t0 + y * YEAR, rows[y], rand);
    return { master: master, seconds: rows.length * YEAR + TAIL, rows: rows };
  }

  // 화면 밖에서 같은 소리를 파일로 (시연 영상에 실제 소리를 싣는 데 쓴다): WAV 를 base64 로
  function render(text) {
    var Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!Off) return Promise.reject(new Error("OfflineAudioContext 없음"));
    var sr = 44100, secs = rowsOf(text).length * YEAR + TAIL, ctx = new Off(1, Math.ceil(sr * secs), sr);
    schedule(ctx, text, 0);
    return ctx.startRendering().then(function (buf) { return wavOf(buf, sr, secs); });
  }
  // 손가락으로 훑은 칸들을 같은 소리로 파일에 (시연 영상용): chars 의 글자 하나가 하루, step 초마다 한 칸
  function renderDays(chars, step) {
    var Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!Off) return Promise.reject(new Error("OfflineAudioContext 없음"));
    var sr = 44100, secs = chars.length * step + TAIL, ctx = new Off(1, Math.ceil(sr * secs), sr);
    var rand = rng(seedOf(chars)), buf = noise(ctx, rand), master = ctx.createGain(), comp = ctx.createDynamicsCompressor();
    master.gain.value = 1.25; master.connect(comp); comp.connect(ctx.destination);
    for (var i = 0; i < chars.length; i++) day(ctx, buf, master, 0.02 + i * step, chars.charAt(i), rand);
    return ctx.startRendering().then(function (b) { return wavOf(b, sr, secs); });
  }
  // 맞대어 듣기(첫 화면)의 소리: 한 해씩 왼쪽 반 박, 오른쪽 반 박. 화면과 파일(시연 영상용 renderDuel)이 같은 줄을 쓴다
  function duelSchedule(ctx, out, rowsL, rowsR, t0, rand) {
    var buf = noise(ctx, rand);
    for (var k = 0; k < 2 * rowsL.length; k++) year(ctx, buf, out, t0 + k * HALF, (k & 1 ? rowsR : rowsL)[k >> 1], rand, HALF - 0.02);
  }
  function renderDuel(textL, textR) {
    var Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!Off) return Promise.reject(new Error("OfflineAudioContext 없음"));
    var rowsL = rowsOf(textL), rowsR = rowsOf(textR), sr = 44100, secs = 2 * rowsL.length * HALF + TAIL, ctx = new Off(1, Math.ceil(sr * secs), sr);
    var master = ctx.createGain(), comp = ctx.createDynamicsCompressor();
    master.gain.value = 1.25; master.connect(comp); comp.connect(ctx.destination);
    duelSchedule(ctx, master, rowsL, rowsR, 0.02, rng(seedOf(textL + textR)));
    return ctx.startRendering().then(function (b) { return wavOf(b, sr, secs); });
  }
  function wavOf(buf, sr, secs) {
    {
      var d = buf.getChannelData(0), n = d.length, out = new DataView(new ArrayBuffer(44 + n * 2)), i;
      var put = function (at, s) { for (var j = 0; j < s.length; j++) out.setUint8(at + j, s.charCodeAt(j)); };
      put(0, "RIFF"); out.setUint32(4, 36 + n * 2, true); put(8, "WAVEfmt "); out.setUint32(16, 16, true); out.setUint16(20, 1, true);
      out.setUint16(22, 1, true); out.setUint32(24, sr, true); out.setUint32(28, sr * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true);
      put(36, "data"); out.setUint32(40, n * 2, true);
      for (i = 0; i < n; i++) out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i])) * 32767, true);
      var bytes = new Uint8Array(out.buffer), bin = "";
      for (i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
      return { wav: btoa(bin), seconds: secs, peak: d.reduce(function (m, v) { return Math.max(m, Math.abs(v)); }, 0) };
    }
  }

  // 하루 하나의 짧은 소리 (손가락으로 기록표를 훑을 때): 한 해 소리와 같은 재료를 0.2초로
  function puff(ctx, buf, out, t, dur, peak, f0, f1, q) {
    var src = ctx.createBufferSource(), flt = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buf; src.loop = true;
    flt.type = "bandpass"; flt.Q.value = q;
    flt.frequency.setValueAtTime(f0, t); flt.frequency.linearRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + 0.03); g.gain.linearRampToValueAtTime(0.0001, t + dur);
    src.connect(flt); flt.connect(g); g.connect(out);
    src.start(t, (t * 7) % 1.5); src.stop(t + dur + 0.02);
  }
  function day(ctx, buf, out, t, ch, rand) {
    var f;
    if (ch === "g") { f = 2300 + rand() * 1500; ping(ctx, out, t, f, f * 1.45, 0.07, 0.3); ping(ctx, out, t + 0.085, f * 1.3, f * 0.92, 0.08, 0.25); }
    else if (ch === "r") { puff(ctx, buf, out, t, 0.2, 0.55, 2600, 3400, 0.5); f = 1700 + rand() * 2600; ping(ctx, out, t + 0.03, f, f * 0.55, 0.035, 0.12); ping(ctx, out, t + 0.11, f * 1.2, f * 0.6, 0.035, 0.1); }
    else if (ch === "w") puff(ctx, buf, out, t, 0.22, 1.0, 380, 1100, 1.4);
    else if (ch === "c") { puff(ctx, buf, out, t, 0.22, 0.7, 1350, 2300, 14); puff(ctx, buf, out, t, 0.22, 0.35, 420, 640, 0.9); }
    else if (ch === "x") puff(ctx, buf, out, t, 0.2, 0.45, 420, 620, 0.8);
    else if (ch === "s") ping(ctx, out, t, [1760, 2093, 2637, 3136][Math.floor(rand() * 4)], 1758, 0.45, 0.2, "triangle");
    else if (ch === "h") {
      var o = ctx.createOscillator(), trem = ctx.createOscillator(), tg = ctx.createGain(), am = ctx.createGain(), g = ctx.createGain(), hp = ctx.createBiquadFilter();
      o.type = "sawtooth"; o.frequency.value = 4150; trem.type = "square"; trem.frequency.value = 44; tg.gain.value = 0.5; am.gain.value = 0.5;
      hp.type = "highpass"; hp.frequency.value = 2500;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.12, t + 0.05); g.gain.linearRampToValueAtTime(0.0001, t + 0.2);
      trem.connect(tg); tg.connect(am.gain); o.connect(hp); hp.connect(am); am.connect(g); g.connect(out);
      o.start(t); trem.start(t); o.stop(t + 0.22); trem.stop(t + 0.22);
    }
  }

  // ---------------------------------------------------------------- 글자로 옮기기
  function yearLine(y, row) {
    var c = counts(row);
    return y + "년 " + ORDER.filter(function (k) { return c[k]; }).map(function (k) { return SOUND[k] + " " + c[k] + "일"; }).join(" · ");
  }
  function summary(text, what) {
    var c = counts(text), seen = text.length - (c.n || 0);
    var parts = ORDER.filter(function (k) { return c[k] && k !== "n"; }).map(function (k) { return SOUND[k] + "(" + WORD[k] + ") " + c[k] + "일"; });
    return (what ? what + "의 " : "") + "10년을 들었습니다. 기록이 있는 " + seen + "일 가운데 " + parts.join(", ") + ".";
  }

  // ---------------------------------------------------------------- 화면
  var ctx = null, now = null; // now: 지금 트는 것 {btn, master, timer, viz}
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function vizFor(btn) { // 단추 아래에 해마다 막대 하나(판정별 날 수를 쌓은 것)와 글자 한 줄. 한 번 만들고 다시 쓴다
    // 자리: 기록표 두 장이 나란한 곳(.rec2)은 그 두 장 바로 아래에 하나(두 단추가 함께 쓴다), 홀로 선 기록표는 그 그림 안, 그 밖에는 단추 줄 바로 아래
    var pair = btn.closest(".rec2"), fig = pair ? null : btn.closest("figure"), host = pair || (fig ? null : (btn.closest(".hearline, p, li") || btn.parentNode));
    var v = fig ? fig.querySelector(".hearviz") : host.nextElementSibling;
    if (v && v.classList && v.classList.contains("hearviz")) return v;
    v = el("div", "hearviz");
    v.appendChild(el("div", "hearbars"));
    var cap = el("p", "hearcap"); cap.setAttribute("role", "status"); cap.setAttribute("aria-live", "polite");
    v.appendChild(cap);
    if (fig) fig.appendChild(v); else host.parentNode.insertBefore(v, host.nextSibling); // 기록표 안의 단추는 그 그림 안에, 그 밖에는 단추 줄 바로 아래에
    return v;
  }
  function drawBars(v, rows, y0) {
    var box = v.firstChild;
    box.textContent = "";
    rows.forEach(function (row, i) {
      var col = el("span", "hb"), c = counts(row);
      col.title = yearLine(y0 + i, row);
      ORDER.forEach(function (k) { if (c[k]) { var s = el("i", k); s.style.flexGrow = c[k]; col.appendChild(s); } });
      col.appendChild(el("b", "", String(y0 + i).slice(2)));
      box.appendChild(col);
    });
  }
  function label(btn, playing) {
    if (!btn.getAttribute("data-label")) btn.setAttribute("data-label", btn.textContent);
    btn.textContent = playing ? "■ 멈추기" : btn.getAttribute("data-label");
    btn.setAttribute("aria-pressed", playing ? "true" : "false");
  }
  function stop() {
    if (!now) return;
    var n = now; now = null;
    clearInterval(n.timer);
    try { n.master.gain.cancelScheduledValues(0); n.master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.03); setTimeout(function () { try { n.master.disconnect(); } catch (e) { /* 이미 끊김 */ } }, 200); } catch (e) { /* 소리 없이 튼 경우 */ }
    label(n.btn, false);
    [].forEach.call(n.viz.querySelectorAll(".hb.on"), function (x) { x.classList.remove("on"); });
    if (n.btn._duel) n.btn._duel(-1); // 첫 화면의 맞대기 그림을 제자리로
  }
  function unlock() { // 휴대폰 브라우저는 누른 바로 그 자리에서 소리를 열어야 한다 (기록을 받아 온 뒤에 열면 막힌다)
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!ctx) ctx = new AC();
      if (ctx.state === "suspended") ctx.resume();
    } catch (e) { /* 소리 없이 글자로 */ }
  }
  function play(btn, text, y0, what, pin) {
    stop();
    var rows = rowsOf(text), v = vizFor(btn), cap = capOf(v), silent = false, t0, master = null; // 안내 줄은 이름으로 찾는다: 한 번 다 들은 뒤에는 그 아래에 단추가 붙어 맨 끝 요소가 아니다
    if (!rows.length) return;
    drawBars(v, rows, y0);
    v._hear = { rows: rows, y0: y0, text: text };
    tiltOff();
    [].forEach.call(v.querySelectorAll(".hearkeep, .hearpin, .hearhand"), function (x) { x.remove(); });
    try {
      unlock();
      t0 = ctx.currentTime + 0.08;
      master = schedule(ctx, text, t0).master;
    } catch (e) { silent = true; t0 = Date.now() / 1000; }
    var clock = function () { return silent ? Date.now() / 1000 : ctx.currentTime; };
    label(btn, true);
    v.setAttribute("data-state", "playing");
    var last = -1, cols = v.firstChild.children;
    now = { btn: btn, master: master || { gain: { cancelScheduledValues: function () {}, setTargetAtTime: function () {} }, disconnect: function () {} }, viz: v };
    now.timer = setInterval(function () {
      var i = Math.floor((clock() - t0) / YEAR);
      if (i === last || i < 0) return;
      last = i;
      [].forEach.call(cols, function (x, k) { x.classList.toggle("on", k === i); });
      if (btn._duel) btn._duel(i); // 첫 화면의 단추: 맞대기 그림에서도 그 해까지의 줄이 켜진다
      if (i < rows.length) { cap.textContent = yearLine(y0 + i, rows[i]); return; }
      var me = now; stop();
      if (me) {
        cap.textContent = summary(text, what) + (silent ? " 이 브라우저는 소리를 내지 못해 글자로 보여 드렸습니다." : "");
        v.setAttribute("data-state", "done");
        keepBtn(v, text, what);
        pinBtn(v, pin);
        handHint(v);
      }
    }, 60);
    cap.textContent = (what ? what + ": " : "") + "한 해가 1초쯤입니다. 소리가 꺼져 있어도 글자로 지나갑니다.";
  }

  // 다 들은 뒤: 그 12초를 소리 파일(WAV)로 만들어 보내거나 저장한다. 함께 갈 사람에게 "그 주말은 이런 소리"를 보내는 데 쓴다
  // duel = {make: 소리를 만드는 함수, note: 함께 보내는 한 줄}: 첫 화면에서 두 주말을 맞대어 들은 뒤에는 그 12초를 보낸다
  function keepBtn(v, text, what, duel) {
    var old = v.querySelector(".hearkeep");
    if (old) old.remove();
    if (!(window.OfflineAudioContext || window.webkitOfflineAudioContext)) return;
    var b = el("button", "hearkeep", "이 12초를 소리 파일로 보내기·저장");
    b.type = "button";
    b.addEventListener("click", function () {
      b.disabled = true; b.textContent = "소리 파일을 만드는 중…";
      (duel ? duel.make() : render(text)).then(function (r) {
        var bin = atob(r.wav), bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        var name = ((what || "10년").replace(/[\/\\?%*:|"<> ]+/g, "-") + "-10년.wav"), file = null;
        try { file = new File([bytes], name, { type: "audio/wav" }); } catch (e) { /* File 을 못 만드는 브라우저는 내려받기로 */ }
        var note = duel ? duel.note : (what ? what + "의 " : "") + "지난 10년. 한 해가 1초: 비 온 해는 빗소리, 좋았던 해는 새소리.";
        if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
          return navigator.share({ files: [file], title: name, text: note }).then(function () { b.textContent = "보냈어요"; },
            function () { b.disabled = false; b.textContent = "이 12초를 소리 파일로 보내기·저장"; });
        }
        var a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([bytes], { type: "audio/wav" })); a.download = name;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
        b.textContent = "저장했어요 (" + name + ")";
      }).catch(function () { b.disabled = false; b.textContent = "소리 파일을 만들지 못했어요. 다시 눌러 주세요"; });
    });
    v.appendChild(b);
  }

  // 다 들은 뒤의 다음 할 일: 방금 들은 제철 주말을 내 달력에 담는다 (달력 calendar.js 와 같은 자리 localStorage 'weekend-cal' 에, 같은 꼴로)
  function pinBtn(v, pin) {
    if (!pin || !pin.s || !pin.d) return;
    // 이름 끝 글자에 받침이 있으면 "을", 없으면 "를" (한글이 아니면 "을(를)")
    var name = pin.n || "이곳", last = name.charCodeAt(name.length - 1);
    var eul = last >= 0xAC00 && last <= 0xD7A3 ? ((last - 0xAC00) % 28 ? "을" : "를") : "을(를)";
    var md = pin.d.slice(5).split("-"), b = el("button", "hearpin", +md[0] + "/" + +md[1] + " 주말 " + name + eul + " 내 달력에 담기");
    b.type = "button";
    b.addEventListener("click", function () {
      if (b.getAttribute("data-on")) { location.href = (document.getElementById("cal") ? "" : "../index.html") + "#cal"; return; }
      try {
        var o = JSON.parse(localStorage.getItem("weekend-cal") || "{}") || {};
        if (!Array.isArray(o.pin)) o.pin = [];
        if (!o.pin.some(function (x) { return x.s === pin.s && x.d === pin.d; })) o.pin.push({ s: pin.s, d: pin.d, k: pin.k });
        o.pin = o.pin.slice(-40);
        localStorage.setItem("weekend-cal", JSON.stringify(o));
        b.textContent = "담았어요. 내 달력 보기"; b.setAttribute("data-on", "1");
      } catch (e) { b.textContent = "이 브라우저에는 담아 둘 수 없어요"; b.disabled = true; }
    });
    v.insertBefore(b, v.querySelector(".hearkeep"));
  }

  // ---------------------------------------------------------------- 손으로 듣기: 훑기, 진동, 기울이기
  function capOf(v) { return v.querySelector(".hearcap"); }
  var hand = null; // {out, buf, rand}: 훑는 소리가 나가는 길 (한 번 만들고 다시 쓴다)
  function handOut() {
    unlock();
    if (!ctx) return null;
    if (!hand) {
      var master = ctx.createGain(), comp = ctx.createDynamicsCompressor(), rand = rng(20151024);
      master.gain.value = 1.25; master.connect(comp); comp.connect(ctx.destination);
      hand = { out: master, buf: noise(ctx, rand), rand: rand };
    }
    return hand;
  }
  function buzz(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* 진동이 없는 기기 */ } }
  var WHEN = 7; // 기록표 한 줄 16일 가운데 그 주말 토요일의 자리 (climate.AROUND)
  function dayWord(col) {
    return col < WHEN ? "토요일 " + (WHEN - col) + "일 전" : col === WHEN ? "그 주말 토요일" : col === WHEN + 1 ? "그 주말 일요일" : "일요일 " + (col - WHEN - 1) + "일 뒤";
  }
  function yearOnce(v, i) { // 막대 하나: 그 해 1초만 다시
    var h = v._hear;
    if (!h || i < 0 || i >= h.rows.length) return;
    if (now) stop();
    var o = handOut(), row = h.rows[i], cols = v.firstChild.children;
    if (o) { try { year(ctx, o.buf, o.out, ctx.currentTime + 0.02, row, rng(seedOf(h.text) + i)); } catch (e) { /* 글자로만 */ } }
    var rain = (counts(row).r || 0) + (counts(row).s || 0); // 비나 눈이 온 날, 눈꽃 기록표에서는 눈꽃 날
    if (rain) buzz(Math.min(400, 40 * rain));
    [].forEach.call(cols, function (x, k) { x.classList.toggle("on", k === i); });
    capOf(v).textContent = yearLine(h.y0 + i, row);
  }
  function cellOnce(svg, row, col) { // 기록표 한 칸: 그날의 소리
    var d = svg._duel, fig = d ? null : svg.closest("figure"), btn = fig && fig.querySelector("[data-hear]"); // d: 첫 화면 맞대기 그림의 한쪽 {text, y0, say}
    if (!d && !btn) return;
    var text = d ? d.text : btn.getAttribute("data-hear"), ch = text.charAt(row * DAYS + col), y0 = d ? d.y0 : +(btn.getAttribute("data-y0") || 2015);
    if (!ch) return;
    if (now) stop();
    var o = handOut();
    if (o) { try { day(ctx, o.buf, o.out, ctx.currentTime + 0.01, ch, o.rand); } catch (e) { /* 글자로만 */ } }
    if (ch === "r" || ch === "s") buzz(25);
    var mark = svg.querySelector(".hd");
    if (!mark) { mark = document.createElementNS("http://www.w3.org/2000/svg", "rect"); mark.setAttribute("class", "hd"); mark.setAttribute("width", 1); mark.setAttribute("height", 1); svg.appendChild(mark); }
    mark.setAttribute("x", col); mark.setAttribute("y", row);
    (d ? d.say : capOf(vizFor(btn))).textContent = (y0 + row) + "년 " + (d ? d.when + " 무렵, " : "") + dayWord(col) + ": " + SOUND[ch] + " (" + WORD[ch] + ")";
  }
  var drag = null; // {el, key}
  function onHand(ev) {
    if (ev.type === "pointerdown") {
      var el = ev.target.closest && ev.target.closest("svg.recg, .hearbars");
      if (!el || (ev.pointerType === "mouse" && ev.button !== 0)) return;
      if (el.classList.contains("hearbars") && !(el.parentNode._hear)) return;
      drag = { el: el, key: "" };
    }
    if (!drag) return;
    if (ev.type === "pointerup" || ev.type === "pointercancel") { drag = null; return; }
    var r = drag.el.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width, y = (ev.clientY - r.top) / r.height;
    if (x < 0 || x >= 1 || y < -0.5 || y >= 1.5) return;
    if (drag.el.classList.contains("hearbars")) {
      var n = drag.el.children.length, i = Math.floor(x * n);
      if (drag.key === "y" + i) return;
      drag.key = "y" + i; yearOnce(drag.el.parentNode, i);
    } else {
      var rows = 10, row = Math.max(0, Math.min(rows - 1, Math.floor(y * rows))), col = Math.floor(x * DAYS);
      var vb = drag.el.viewBox && drag.el.viewBox.baseVal; if (vb && vb.height) { rows = vb.height; row = Math.max(0, Math.min(rows - 1, Math.floor(y * rows))); }
      if (drag.key === row + ":" + col) return;
      drag.key = row + ":" + col; cellOnce(drag.el, row, col);
    }
  }
  ["pointerdown", "pointermove", "pointerup", "pointercancel"].forEach(function (k) { document.addEventListener(k, onHand); });

  // 폰을 기울여 듣기: 기운 쪽으로 한 해씩. 왼쪽 끝이 첫 해, 오른쪽 끝이 마지막 해
  var tilt = null; // {v, btn, last, got, timer, wait}
  function tiltOff() {
    if (!tilt) return;
    var t = tilt; tilt = null;
    window.removeEventListener("deviceorientation", onTilt);
    clearTimeout(t.timer); clearTimeout(t.wait);
    if (t.btn.isConnected) { t.btn.textContent = "폰을 기울여 듣기"; t.btn.setAttribute("aria-pressed", "false"); }
  }
  function onTilt(ev) {
    if (!tilt || ev.gamma == null) return;
    tilt.got = true;
    var a = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
    var lean = a === 90 ? ev.beta : (a === 270 || a === -90) ? -ev.beta : ev.gamma; // 가로로 든 폰은 앞뒤 기울기가 좌우
    var n = tilt.v._hear.rows.length, pos = Math.max(0, Math.min(n - 0.001, (lean + 30) / 60 * n));
    if (tilt.last >= 0 && Math.abs(pos - (tilt.last + 0.5)) < 0.75) return; // 경계에서 떨지 않게
    var i = Math.floor(pos);
    if (i === tilt.last) return;
    tilt.last = i; yearOnce(tilt.v, i);
  }
  function tiltOn(v, btn) {
    if (tilt && tilt.btn === btn) { tiltOff(); return; }
    tiltOff();
    handOut();
    var start = function () {
      tilt = { v: v, btn: btn, last: -1, got: false };
      btn.textContent = "■ 기울이기 멈추기"; btn.setAttribute("aria-pressed", "true");
      capOf(v).textContent = "폰을 왼쪽으로 기울이면 " + v._hear.y0 + "년 쪽으로, 오른쪽으로 기울이면 " + (v._hear.y0 + v._hear.rows.length - 1) + "년 쪽으로 한 해씩 흘러갑니다.";
      window.addEventListener("deviceorientation", onTilt);
      tilt.wait = setTimeout(function () { if (tilt && !tilt.got) { tiltOff(); capOf(v).textContent = "이 기기는 기울기를 알려 주지 않아요. 막대를 손가락으로 훑어 보세요."; } }, 2000);
      tilt.timer = setTimeout(tiltOff, 60000);
    };
    var D = window.DeviceOrientationEvent;
    if (D && typeof D.requestPermission === "function") { // 아이폰은 누른 자리에서 허락을 받아야 한다
      D.requestPermission().then(function (s) { if (s === "granted") start(); else capOf(v).textContent = "기울기 권한이 꺼져 있어요. 막대를 손가락으로 훑어 보세요."; },
        function () { capOf(v).textContent = "기울기를 읽지 못했어요. 막대를 손가락으로 훑어 보세요."; });
    } else start();
  }
  function handHint(v) { // 다 들은 뒤: 막대를 훑거나 폰을 기울여 해마다 다시 듣는다는 한 줄과 단추
    var p = el("p", "hearhand", "막대를 손가락으로 훑으면 그 해만 다시 들립니다" + (navigator.vibrate ? (/s/.test(v._hear ? v._hear.text : "") ? ". 눈꽃 날이 있던 해는 손끝이 떨려요." : ". 비 온 해는 손끝이 떨려요.") : "."));
    if (window.DeviceOrientationEvent && (navigator.maxTouchPoints || "ontouchstart" in window)) {
      var b = el("button", "heartilt", "폰을 기울여 듣기");
      b.type = "button"; b.setAttribute("aria-pressed", "false");
      b.addEventListener("click", function () { tiltOn(v, b); });
      p.appendChild(b);
    }
    v.insertBefore(p, capOf(v).nextSibling);
  }

  // ---------------------------------------------------------------- 첫 화면의 맞대기
  // 듣기 줄(#hero)의 두 주말 이름(data-hear-for)이 가리키는 기록표 두 장(AI가 말한 철의 주말과 기록의 제철)을 해마다 마주 세운다: 가운데에 좋은 날 수 둘,
  // 그 아래 왼쪽·오른쪽에 10년씩. '맞대어 듣기'는 한 해씩 번갈아(왼쪽 0.6초, 오른쪽 0.6초) 들려주며 줄을 켜고 수를 올린다.
  // 그림은 여기서 그린다: 기록표 160글자는 아래 접어 둔 기록표의 단추(data-hear)에 이미 있고, 첫 HTML 의 글자 수를 늘리지 않는다
  var NS = "http://www.w3.org/2000/svg", HALF = 0.6;
  function goodOf(row) { var c = counts(row); return (c.g || 0) + (c.s || 0); }
  function svgEl(tag, attrs, parent) { var n = document.createElementNS(NS, tag); for (var k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.appendChild(n); return n; }
  function duelSide(side, say) { // 한쪽 기록표: 한 줄이 한 해(줄마다 따로 켜고 끌 수 있게 묶는다), 같은 판정이 이어지는 날은 한 조각
    var rows = side.rows, h = rows.length, x, x2, grid = "";
    var svg = svgEl("svg", { "class": "recg dg", viewBox: "0 0 " + DAYS + " " + h, preserveAspectRatio: "none", role: "img",
      "aria-label": side.name + " 무렵의 지난 " + h + "년: 기록이 있는 " + side.seen + "일 중 " + (/s/.test(side.text) || /x/.test(side.text) ? "눈꽃 볼 날 " : "좋은 날 ") + side.good + "일" });
    side.lines = rows.map(function (row, y) {
      var g = svgEl("g", { "class": "dr" }, svg);
      for (x = 0; x < DAYS; x = x2) {
        for (x2 = x; x2 < DAYS && row[x2] === row[x]; x2++) { /* 같은 판정이 끝나는 자리까지 */ }
        svgEl("path", { "class": row[x], d: "M" + x + " " + y + "h" + (x2 - x) + "v1h-" + (x2 - x) + "z" }, g);
      }
      return g;
    });
    for (x = 1; x < DAYS; x++) grid += "M" + x + " 0v" + h;
    for (x = 1; x < h; x++) grid += "M0 " + x + "h" + DAYS;
    svgEl("path", { "class": "gl", d: grid }, svg);
    svgEl("rect", { "class": "pk0", x: WHEN, y: 0, width: 2, height: h }, svg); // 진한 칸 위에서도 테두리가 보이게 종이색 테를 먼저
    svgEl("rect", { "class": "pk", x: WHEN, y: 0, width: 2, height: h }, svg);
    svg._duel = { text: side.text, y0: side.y0, say: say, when: side.when };
    return svg;
  }
  function duelInit() {
    // 듣기 줄에서 누를 것은 맞대어 듣기 하나다. 두 주말의 이름(.dside)은 글이고, 맞대어 다 들은 뒤에 한쪽씩 듣는 단추로 바뀐다(아래 solo)
    var hero = document.getElementById("hero"), bs = hero ? hero.querySelectorAll("[data-hear-for]") : [];
    if (bs.length !== 2 || hero.querySelector(".duel")) return;
    var vd = hero.classList.contains("vd"); // 결론 줄이 있는 첫 화면: 수는 막대 줄에 적혀 있고, 기록표는 근거로 아래에 날짜 눈금과 함께 놓인다
    var sides = [].map.call(bs, function (b) {
      var s = document.getElementById(b.getAttribute("data-hear-for")), text = (s && s.getAttribute("data-hear")) || "";
      var name = b.textContent.replace(/^[▶\s]+/, "").replace(/\s+/g, " ");
      return { btn: b, text: text, rows: rowsOf(text), y0: +((s && s.getAttribute("data-y0")) || 2015), name: name, when: (name.match(/\d+\/\d+[–-]\d+(?:\/\d+)?/) || [name])[0],
        good: (text.match(/[gs]/g) || []).length, seen: text.replace(/n/g, "").length };
    });
    var L = sides[0], R = sides[1], n = L.rows.length;
    if (!n || R.rows.length !== n || L.y0 !== R.y0 || L.text.length !== n * DAYS) { // 맞댈 기록표가 없으면 단추도 감춘다
      var dead = hero.querySelector(".dplay");
      if (dead) dead.hidden = true;
      return;
    }
    var wins = 0, lost = 0, y;
    for (y = 0; y < n; y++) { if (goodOf(R.rows[y]) > goodOf(L.rows[y])) wins++; else if (goodOf(R.rows[y]) < goodOf(L.rows[y])) lost++; }
    // 눈꽃 기록표(글자 s, x)를 맞대는 주에는 세는 것이 좋은 날이 아니라 눈꽃 볼 날이다
    var snow = /[sx]/.test(L.text + R.text) && !/g/.test(L.text + R.text), GW = snow ? "눈꽃 볼 날" : "좋은 날";
    // 좁은 화면에서는 단추 옆 안내를 두 줄로 줄인다
    var narrow = window.matchMedia && window.matchMedia("(max-width:600px)").matches;
    var GD = snow ? GW + "(눈 온 뒤 사흘 안의 맑고 추운 날)" : GW; // 눈꽃 볼 날은 뜻을 바로 옆에 적는다: 수만 보고는 무엇을 센 것인지 알기 어렵다는 지적(12/28)
    var rest = vd ? "한 줄이 한 해, 한 칸이 하루. 진한 칸이 " + GD + (narrow ? "입니다." : ", 테두리가 그 주말입니다. 칸을 훑으면 그날의 소리가 납니다.")
      : narrow ? "진한 칸이 " + GD + ". 칸을 훑으면 소리가 납니다." : "진한 칸이 " + GD + ", 테두리가 그 주말입니다. 칸을 훑으면 그날의 소리가 납니다.";
    // 절반을 넘지 못한 해 수만 적으면 결론과 어긋나 보인다: 반대쪽이 더 많았던 해와 같았던 해도 함께 적는다
    var verdict = (wins === n ? n + "년 모두 " + R.when + " 무렵에 " + GW + "이 더 많았습니다. "
      : wins * 2 > n ? n + "년 가운데 " + wins + "년은 " + R.when + " 무렵에 " + GW + "이 더 많았습니다. "
      : n + "년 가운데 " + wins + "년은 " + R.when + " 무렵, " + lost + "년은 " + L.when + " 무렵에 " + GW + "이 더 많았습니다" + (n - wins - lost ? "(" + (n - wins - lost) + "년은 같음). " : ". ")) +
      L.seen + "일 중 " + L.good + "일 대 " + R.seen + "일 중 " + R.good + "일.";

    // 좋은 날 수 둘 (두 주말 이름 사이)
    // 첫 HTML에 이미 적혀 있으면(build.py 가 같은 기록표로 센 수) 그 자리를 쓰고, 없으면 여기서 만든다
    var score = hero.querySelector(".dscore") || (vd && hero.querySelector(".vbars")), nL = score && score.querySelector(".dn"), nR = score && score.querySelector(".up");
    if (!nL || !nR) {
      if (score) score.remove();
      score = el("span", "dscore"); var nums = el("span"); nL = el("b", "dn", String(L.good)); nR = el("b", "up", String(R.good));
      nums.appendChild(nL); nums.appendChild(el("i", "", ":")); nums.appendChild(nR);
      score.appendChild(nums); var cap = el("small", "", "지난 " + n + "년 " + GW); cap.appendChild(el("em", "dx", " " + L.seen + "일·" + R.seen + "일 중")); // 두 쪽의 분모(기록이 있는 날 수)가 달라 함께 적는다
      score.appendChild(cap);
      hero.insertBefore(score, R.btn);
    }
    if (vd) {
      // 첫 HTML의 날 수 두 개를 막대 줄로 바꾼다: 이름과 날짜, 며칠 중 며칠, 0~100% 막대, 몇 %. 값을 견줄 때는 칸보다 막대가 읽기 쉽다
      var pctOf = function (g, s) { return s ? Math.round(100 * g / s) : 0; };
      var row = function (cls, label, seen, good, pct) {
        var r = el("span", "vb" + cls), l = el("span", "vl"), c = el("small", "", seen + "일 중 "), t = el("i", "vt"), f = el("i");
        l.appendChild(label); c.appendChild(good); c.appendChild(document.createTextNode("일")); l.appendChild(c);
        f.style.width = pct + "%"; t.appendChild(f);
        r.appendChild(l); r.appendChild(t); r.appendChild(el("span", "vp", pct + "%"));
        return r;
      };
      var ref = (score.getAttribute("data-ref") || "").split("|"), rowsNew = [row("", L.btn, L.seen, nL, pctOf(L.good, L.seen)), row(" pick", R.btn, R.seen, nR, pctOf(R.good, R.seen))];
      if (ref.length === 3) rowsNew.push(row(" ref", el("span", "", "한 해 중 가장 잦은 주말 " + ref[0]), ref[2], document.createTextNode(ref[1]), pctOf(+ref[1], +ref[2])));
      score.textContent = "";
      rowsNew.forEach(function (r) { score.appendChild(r); });
      hero.insertBefore(el("span", "vwhy", "지난 " + n + "년 그 무렵, " + (R.good && R.seen / R.good >= 1.5 ? Math.round(R.seen / R.good) + "일에 하루꼴로 " : R.seen + "일 중 " + R.good + "일이 ") + GW + (narrow ? "" : "이었습니다.")), score);
    }
    if (!vd) score.setAttribute("role", "img"); // 막대 줄은 글 그대로 읽힌다
    if (!vd) score.setAttribute("aria-label", GW + ": " + L.name + " 무렵 " + L.seen + "일 중 " + L.good + "일, " + R.name + " 무렵 " + R.seen + "일 중 " + R.good + "일");

    // 기록표 두 장과 가운데 해
    var box = el("span", "duel"), grid = el("span", "dgrid"), yrs = el("span", "dyr"), say = el("span", "dsay", rest), key = el("span", "dkey"), act = el("span", "dact");
    say.setAttribute("role", "status"); say.setAttribute("aria-live", "polite");
    yrs.setAttribute("aria-hidden", "true");
    for (y = 0; y < n; y++) yrs.appendChild(el("i", "", String(L.y0 + y)));
    grid.appendChild(duelSide(L, say)); grid.appendChild(yrs); grid.appendChild(duelSide(R, say));
    // 결론 줄이 있는 화면: 기록표 위에 무엇의 기록인지, 아래에 가로 16일의 날짜(첫날, 그 주말, 끝날)를 적는다. 가로 칸을 달로 읽는 사람이 있었다(12/28)
    var axis = null;
    if (vd) {
      axis = el("span", "dax");
      axis.setAttribute("aria-hidden", "true");
      [L, R].forEach(function (s, k) {
        var a = el("span", "dx" + k), m = s.when.match(/^(\d+)\/(\d+)/), md = function (d) { return (d.getMonth() + 1) + "/" + d.getDate(); };
        // 가로 16일의 첫날과 끝날: 그 주말 토요일에서 WHEN 일 앞, DAYS - WHEN - 1 일 뒤 (해가 넘어가도 달과 날만 적는다)
        [m ? md(new Date(2027, m[1] - 1, m[2] - WHEN)) : "", s.when, m ? md(new Date(2027, m[1] - 1, +m[2] + DAYS - WHEN - 1)) : ""].forEach(function (t) { a.appendChild(el("i", "", t)); });
        axis.appendChild(a);
        if (!k) axis.appendChild(el("span", "dxm", "해"));
      });
    }
    // 범례: 맞대기는 색을 둘로 줄인다(좋은 날은 진하게, 그 밖의 날은 옅게). 그날이 비였는지 더위였는지는 칸을 훑으면 소리와 글로 나온다
    var both = L.text + R.text, other = [];
    function chip(cls, text) { var s = el("span", "", text); s.insertBefore(el("i", cls), s.firstChild); key.appendChild(s); }
    ORDER.forEach(function (k) { if (both.indexOf(k) < 0) return; if (k === "g" || k === "s") chip(k, WORD[k]); else if (k !== "n") other.push(WORD[k]); });
    if (other.length) { chip("o", "그 밖의 날"); key.lastChild.appendChild(el("span", "dx", "(" + other.join(", ") + ")")); } // 좁은 화면에서는 괄호 안을 뺀다
    if (both.indexOf("n") >= 0) chip("n", WORD.n);
    var go = hero.querySelector(".dplay") || el("button", "btn dplay"); // 첫 HTML에 적혀 있으면 그 단추를 쓴다
    go.textContent = "▶ " + n + "년 맞대어 듣기";
    go.type = "button"; go.setAttribute("aria-pressed", "false");
    act.appendChild(go);
    if (!vd) act.appendChild(say); // 결론 줄이 있는 화면에서는 안내와 듣는 중의 글이 기록표 아래에 놓인다: 글의 줄 수가 바뀌어도 훑던 칸이 손끝에서 밀리지 않게
    if (vd) { box.appendChild(act); box.appendChild(grid); box.appendChild(axis); box.appendChild(say); box.appendChild(key); }
    else { box.appendChild(grid); box.appendChild(key); box.appendChild(act); }
    hero.appendChild(box);
    hero.classList.add("duo");

    // 그림: 왼쪽은 a 해까지, 오른쪽은 b 해까지 켜고 그때까지의 좋은 날 수를 적는다. on: 지금 들리는 해.
    // won: 두 쪽을 다 들은 해의 숫자를 좋은 날이 더 많았던 쪽의 색으로 (맞대어 들을 때와 다 들은 뒤)
    function paint(a, b, on, won) {
      var sl = 0, sr = 0, gl, gr;
      for (var y = 0; y < n; y++) {
        L.lines[y].style.opacity = y < a ? 1 : 0.2; R.lines[y].style.opacity = y < b ? 1 : 0.2;
        gl = goodOf(L.rows[y]); gr = goodOf(R.rows[y]);
        if (y < a) sl += gl;
        if (y < b) sr += gr;
        yrs.children[y].className = y === on ? "on" : won && y < a && y < b && gl !== gr ? (gr > gl ? "wr" : "wl") : "";
      }
      nL.textContent = sl; nR.textContent = sr;
    }
    function still(text, won) { paint(n, n, -1, won); say.textContent = text || rest; }
    // 듣기 줄의 단추 하나로 한쪽만 들을 때: 그쪽 줄이 한 해씩 켜진다
    function one(s, left) {
      return function (i) {
        if (i < 0 || i >= n) { still(); return; }
        paint(left ? i + 1 : n, left ? n : i + 1, i); // 그 해의 글은 아래 막대 그림의 한 줄이 적는다
        say.textContent = rest;
      };
    }
    // 맞대어 다 들은 뒤: 두 주말의 이름을 한쪽씩 듣는 단추로 바꾼다 (처음에는 누를 것이 맞대어 듣기 하나뿐이게)
    function solo() {
      [L, R].forEach(function (s, k) {
        if (s.btn.tagName === "BUTTON") return;
        var b = el("button", k ? "btn ghost hear" : "btn hear", "▶ " + s.btn.textContent);
        b.type = "button"; b.setAttribute("data-hear-for", s.btn.getAttribute("data-hear-for")); b.setAttribute("aria-pressed", "false");
        b._duel = one(s, !k);
        s.btn.parentNode.replaceChild(b, s.btn); s.btn = b;
      });
    }

    // 맞대어 다 들은 뒤의 다음 할 일: 기록의 제철 주말을 내 달력에 담고, 맞댄 12초를 소리 파일로 보낸다.
    // 볼거리가 철을 정하는 답(계곡, 꽃, 단풍)이면 좋은 날이 무엇을 센 것인지와, 그 철에서는 어느 주말이 가장 좋았는지도 적는다
    function next() {
      var old = box.querySelector(".dnext"), nx = el("span", "dnext"), src = document.getElementById(R.btn.getAttribute("data-hear-for"));
      if (old) old.remove();
      pinBtn(nx, src && src.getAttribute("data-pin") ? { s: src.getAttribute("data-pin"), d: src.getAttribute("data-pin-date"), k: src.getAttribute("data-pin-kind"), n: src.getAttribute("data-pin-name") } : null);
      keepBtn(nx, "", L.when + " 대 " + R.when, { make: function () { return renderDuel(L.text, R.text); },
        note: L.name + "과 " + R.name + "의 지난 " + n + "년을 한 해씩 번갈아. " + (snow ? "눈꽃 볼 날은 맑은 종소리, 그 밖의 날은 낮은 바람 소리." : "좋은 날은 새소리, 비는 빗소리, 더위는 매미.") });
      var season = (L.name.match(/말한\s+(\S+)/) || [])[1];
      if (hero.getAttribute("data-kind") === "sight" && season)
        nx.appendChild(el("span", "dnote", "좋은 날은 걷기 좋은 날씨만 센 것입니다. " + season + " 볼거리가 목적이라면 " + season + " 가운데는 " + L.when + " 무렵이 가장 좋았습니다."));
      if (snow && R.seen)
        nx.appendChild(el("span", "dnote", "눈꽃 볼 날은 눈이 온 뒤 사흘 안의 맑고 추운 날만 센 것입니다. " + (/올겨울/.test(R.name) ? "올겨울 남은 주말 중 가장 잦은 " : "가장 잦았던 ") + R.when + " 무렵에도 " + R.seen + "일 중 " + R.good + "일(" + Math.round(100 * R.good / R.seen) + "%)이었습니다."));
      if (nx.firstChild) box.appendChild(nx);
      solo();
    }

    go.addEventListener("click", function () {
      if (now && now.btn === go) { stop(); return; }
      stop();
      tiltOff();
      var old = hero.nextElementSibling; // 한쪽만 듣다 만 막대 그림은 치운다: 맞대어 들을 때는 기록표 두 장이 그림이다
      if (old && old.classList.contains("hearviz")) old.parentNode.removeChild(old);
      old = box.querySelector(".dnext");
      if (old) old.remove();
      var silent = false, t0, master = null;
      try {
        unlock();
        t0 = ctx.currentTime + 0.08;
        var comp = ctx.createDynamicsCompressor();
        master = ctx.createGain(); master.gain.value = 1.25; master.connect(comp); comp.connect(ctx.destination);
        duelSchedule(ctx, master, L.rows, R.rows, t0, rng(seedOf(L.text + R.text)));
      } catch (e) { silent = true; t0 = Date.now() / 1000; }
      var clock = function () { return silent ? Date.now() / 1000 : ctx.currentTime; }, last = -1;
      label(go, true);
      go._duel = function () { still(); };
      now = { btn: go, master: master || { gain: { cancelScheduledValues: function () {}, setTargetAtTime: function () {} }, disconnect: function () {} }, viz: box };
      paint(0, 0, -1);
      now.timer = setInterval(function () {
        var k = Math.floor((clock() - t0) / HALF);
        if (k === last || k < 0) return;
        last = k;
        if (k < 2 * n) {
          var yy = k >> 1, s = k & 1 ? R : L;
          paint(yy + 1, (k + 1) >> 1, yy, true);
          say.textContent = (L.y0 + yy) + "년 " + s.when + " 무렵: " + GW + " " + goodOf(s.rows[yy]) + "일";
          if (counts(s.rows[yy]).r) buzz(25);
          return;
        }
        var me = now; stop();
        if (me) { still(verdict + (silent ? " 이 브라우저는 소리를 내지 못해 그림으로 보여 드렸습니다." : ""), true); next(); }
      }, 50);
    });
  }

  var grids = null; // data/hear.json: {y0: 2015, places: {slug: {best: "…160글자", d: "10/23–24", snow: "…", sd: "1/9–10"}}}
  function loadGrids(base) {
    if (!grids) grids = fetch(base + "data/hear.json").then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
    return grids;
  }
  function onClick(ev) {
    var btn = ev.target.closest && ev.target.closest("[data-hear],button[data-hear-for],[data-hear-slug]");
    if (!btn) return;
    ev.preventDefault();
    if (now && now.btn === btn) { stop(); return; }
    var src = btn;
    if (btn.hasAttribute("data-hear-for")) src = document.getElementById(btn.getAttribute("data-hear-for")) || btn;
    if (src.hasAttribute("data-hear")) {
      play(btn, src.getAttribute("data-hear"), +(src.getAttribute("data-y0") || 2015), btn.getAttribute("data-what") || src.getAttribute("data-what") || "",
        src.getAttribute("data-pin") ? { s: src.getAttribute("data-pin"), d: src.getAttribute("data-pin-date"), k: src.getAttribute("data-pin-kind"), n: src.getAttribute("data-pin-name") } : null);
      return;
    }
    var slug = btn.getAttribute("data-hear-slug"), pick = btn.getAttribute("data-hear-pick") || "best";
    var v = vizFor(btn);
    unlock();
    capOf(v).textContent = "10년 기록을 받는 중…";
    loadGrids(btn.getAttribute("data-base") || "").then(function (all) {
      var g = all.places && all.places[slug];
      if (!g || !g[pick]) { capOf(v).textContent = "이곳은 10년 기록표가 없어 들려 드릴 수 없어요."; return; }
      var day = pick === "snow" ? g.sd : g.d, name = btn.getAttribute("data-name") || slug;
      play(btn, g[pick], all.y0 || 2015, name + " " + (pick === "snow" ? "눈꽃 " : "") + day + " 무렵");
    }).catch(function () { grids = null; capOf(v).textContent = "10년 기록을 받지 못했어요. 연결을 확인하고 다시 눌러 주세요."; });
  }
  document.addEventListener("click", onClick);
  duelInit();
  document.addEventListener("visibilitychange", function () { if (document.hidden) { stop(); tiltOff(); } });

  window.Hear = { render: render, renderDays: renderDays, renderDuel: renderDuel, HALF: HALF, summary: summary, yearLine: yearLine, rowsOf: rowsOf, counts: counts, stop: stop, YEAR: YEAR, TAIL: TAIL,
                  playing: function () { return !!now; }, yearOnce: yearOnce, cellOnce: cellOnce };
})();
