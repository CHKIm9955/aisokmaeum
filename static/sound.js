/* 소리의 재료. 녹음 파일은 하나도 없고, 여기서 만든 재료를 hear.js(10년 듣기)와 blind.js(이름 가리고 듣기)가 같이 쓴다.
   모든 난수는 씨앗에서 나오므로 같은 기록은 늘 같은 소리다. AudioContext 와 OfflineAudioContext 에 같이 쓴다.
   무엇으로 진짜 같게 만드나
     공간   만들어 낸 잔향(room): 산사 마당과 골짜기는 길게, 바닷가와 갈대밭은 짧게
     폭     왼쪽과 오른쪽 귀에 서로 다른 잡음을 넣어 소리가 머릿속 한 점에 뭉치지 않게
     알갱이 물방울, 거품, 자갈, 마른 잎은 수백 개의 짧은 소리를 하나씩 놓아 만든다(grains)
     이어짐 날씨는 하루마다 끊지 않고 다음 날로 번지게 */
(function () {
  "use strict";
  function seedOf(text) {
    var h = 2166136261;
    for (var i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) { // mulberry32
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ------------------------------------------------ 잡음: 흰 것(물보라, 잎)과 분홍(바람, 물의 몸통). 두 귀에 서로 다르게, 4초
  function noise(ctx, r) {
    var sr = ctx.sampleRate, n = Math.floor(sr * 4), fade = Math.floor(sr * 0.25), out = { white: ctx.createBuffer(2, n, sr), pink: ctx.createBuffer(2, n, sr) };
    for (var c = 0; c < 2; c++) {
      var w = out.white.getChannelData(c), p = out.pink.getChannelData(c), a = 0, b = 0, d = 0, i, k;
      var W = new Float32Array(n + fade), P = new Float32Array(n + fade);
      for (i = 0; i < n + fade; i++) {
        var x = W[i] = r() * 2 - 1;
        a = 0.99765 * a + x * 0.0990460; b = 0.96300 * b + x * 0.2965164; d = 0.57000 * d + x * 1.0526913;
        P[i] = (a + b + d + x * 0.1848) * 0.21;
      }
      for (i = 0; i < n; i++) { // 되풀이되는 이음매를 겹쳐 지운다
        k = i < fade ? Math.sqrt(i / fade) : 1; var q = i < fade ? Math.sqrt(1 - i / fade) : 0;
        w[i] = W[i] * k + (q ? W[n + i] * q : 0); p[i] = P[i] * k + (q ? P[n + i] * q : 0);
      }
    }
    out.r = r;
    return out;
  }
  function curve(param, pts) { // [[시각, 값]…] 을 곧은 선으로 잇는다
    param.setValueAtTime(pts[0][1], pts[0][0]);
    for (var i = 1; i < pts.length; i++) param.linearRampToValueAtTime(pts[i][1], Math.max(pts[i][0], pts[i - 1][0] + 0.001));
  }
  // 걸러 낸 잡음 한 겹. o: {src: "pink"|"white", type, f: 수 또는 [[시각, Hz]…], q, g: [[시각, 크기]…], pan: 수 또는 [[시각, -1~1]…]}
  function layer(ctx, buf, out, o) {
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), end = o.g[o.g.length - 1][0], t0 = o.g[0][0];
    s.buffer = buf[o.src || "pink"]; s.loop = true; f.type = o.type || "bandpass"; f.Q.value = o.q || 0.7;
    if (typeof o.f === "number") f.frequency.value = o.f; else curve(f.frequency, o.f);
    curve(g.gain, o.g); s.connect(f); f.connect(g); pan(ctx, g, out, o.pan);
    s.start(t0, buf.r() * 3.5); s.stop(end + 0.05);
    return f;
  }
  function pan(ctx, node, out, p) {
    if (p == null || !ctx.createStereoPanner) { node.connect(out); return; }
    var s = ctx.createStereoPanner();
    if (typeof p === "number") s.pan.value = p; else curve(s.pan, p);
    node.connect(s); s.connect(out);
  }
  // 짧은 소리 수백 개를 한 장에 그려 한 번에 튼다. put(시각, 소리 함수(지난 초) , 길이, 크기, 좌우 -1~1)
  function grains(ctx, out, t0, secs, draw) {
    var sr = ctx.sampleRate, n = Math.ceil(sr * (secs + 0.4)), b = ctx.createBuffer(2, n, sr), L = b.getChannelData(0), R = b.getChannelData(1);
    draw(function (at, fn, dur, amp, side) {
      var i = Math.floor(at * sr), m = Math.min(n - i, Math.floor(dur * sr)), l = amp * Math.cos((side + 1) * Math.PI / 4), r = amp * Math.sin((side + 1) * Math.PI / 4);
      if (i < 0) return;
      for (var k = 0; k < m; k++) { var v = fn(k / sr, k); L[i + k] += v * l; R[i + k] += v * r; }
    });
    var s = ctx.createBufferSource(); s.buffer = b; s.connect(out); s.start(t0);
  }
  function bubble(f, rise, dec) { return function (x) { return Math.sin(2 * Math.PI * f * (x + rise * x * x * 6)) * Math.exp(-x / dec) * Math.min(1, x * 900); }; }
  function crackle(r, dec, bright) { // 마른 잎, 자갈, 거품 하나: 짧게 스러지는 잡음 (bright 0~1: 클수록 날카롭다)
    var z = 0, y = 0;
    return function (x) { var w = r() * 2 - 1, h = w - z * bright; z = w; y += 0.5 * (h - y); return 1.7 * y * Math.exp(-x / dec) * Math.min(1, x * 2500); };
  }

  // ------------------------------------------------ 공간과 나가는 길
  function room(ctx, out, secs, wet, bright) { // 만들어 낸 잔향. 돌려주는 곳에 소리를 넣으면 울려서 나간다
    var sr = ctx.sampleRate, n = Math.floor(sr * secs), b = ctx.createBuffer(2, n, sr), r = rng(1492), c, i;
    for (c = 0; c < 2; c++) {
      var d = b.getChannelData(c), z = 0;
      for (i = 0; i < n; i++) { var x = i / n, k = 0.75 - 0.6 * Math.min(1, x * 1.6) + (bright || 0); z += Math.max(0.06, Math.min(0.95, k)) * ((r() * 2 - 1) - z); d[i] = z * Math.pow(1 - x, 1.5) * Math.exp(-5 * x) * Math.min(1, i / (sr * 0.012)); }
    }
    var v = ctx.createConvolver(), g = ctx.createGain(); v.buffer = b; g.gain.value = wet; v.connect(g); g.connect(out);
    return v;
  }
  function bus(ctx, gain, wet, secs) { // 모든 소리가 지나는 끝: 크기 → (잔향) → 넘치지 않게 누르기 → 스피커. 멈출 때는 돌려받은 것의 크기를 내린다
    var m = ctx.createGain(), low = ctx.createBiquadFilter(), c = ctx.createDynamicsCompressor(), end = ctx.createGain();
    m.gain.value = gain; low.type = "highpass"; low.frequency.value = 45;
    c.threshold.value = -14; c.knee.value = 12; c.ratio.value = 5; c.attack.value = 0.006; c.release.value = 0.22; end.gain.value = 0.62;
    m.connect(low); low.connect(c); if (wet) low.connect(room(ctx, c, secs || 1.1, wet));
    c.connect(end); end.connect(ctx.destination);
    return m;
  }

  // ------------------------------------------------ 음이 있는 소리
  function tone(ctx, out, t, pts, dur, peak, p, second) { // 부드러운 휘파람 한 음절: pts 는 [[0~1, Hz]…]
    var o = ctx.createOscillator(), g = ctx.createGain();
    curve(o.frequency, pts.map(function (x) { return [t + x[0] * dur, x[1]]; }));
    curve(g.gain, [[t, 0], [t + dur * 0.22, peak], [t + dur * 0.6, peak * 0.75], [t + dur, 0]]);
    o.connect(g); pan(ctx, g, out, p); o.start(t); o.stop(t + dur + 0.02);
    if (second) tone(ctx, out, t, pts.map(function (x) { return [x[0], x[1] * 2.01]; }), dur, peak * second, p);
  }
  function bird(ctx, out, t, r, peak, p) { // 새 한 마리의 한 마디. 세 가지 노래를 돌아가며
    var f = 2700 + r() * 1100, k = r(), i, side = p == null ? r() * 1.2 - 0.6 : p;
    if (k < 0.4) { // 박새처럼: 높은 음, 낮은 음을 두 번
      for (i = 0; i < 2; i++) { tone(ctx, out, t + i * 0.19, [[0, f * 1.42], [0.3, f * 1.5], [1, f * 1.4]], 0.075, peak * (1 - i * 0.2), side, 0.08); tone(ctx, out, t + i * 0.19 + 0.085, [[0, f * 1.12], [1, f * 1.03]], 0.09, peak * 0.85 * (1 - i * 0.2), side, 0.08); }
    } else if (k < 0.72) { // 굴러가는 노래: 점점 잦아드는 짧은 떨림
      for (i = 0; i < 6; i++) tone(ctx, out, t + i * 0.052, [[0, f * 1.05], [0.45, f * 1.3], [1, f * 0.98]], 0.045, peak * (0.95 - i * 0.12), side, 0.05);
    } else { // 길게 끄는 휘파람 뒤 짧은 꺾임
      tone(ctx, out, t, [[0, f * 0.86], [0.5, f * 0.93], [1, f * 0.9]], 0.16, peak * 0.8, side, 0.04); tone(ctx, out, t + 0.18, [[0, f], [0.35, f * 1.35], [1, f * 1.08]], 0.1, peak, side, 0.06);
    }
    return 0.4;
  }
  // 작은 종 하나를 치는 소리. 부분음 다섯이 저마다 다른 빠르기로 스러지고, 바탕음은 둘이 살짝 어긋나 일렁인다
  var PART = [[1, 1, 1], [1.0035, 0.55, 0.95], [2.71, 0.42, 0.55], [5.18, 0.2, 0.28], [8.35, 0.08, 0.14]];
  function chime(ctx, out, t, f, peak, dec, p) {
    var g0 = ctx.createGain(); pan(ctx, g0, out, p);
    PART.forEach(function (x) {
      if (f * x[0] > 14000) return;
      var o = ctx.createOscillator(), g = ctx.createGain(), d = Math.max(0.08, dec * x[2]);
      o.frequency.value = f * x[0]; g.gain.setValueAtTime(0.00001, t); g.gain.linearRampToValueAtTime(peak * x[1], t + 0.002); g.gain.exponentialRampToValueAtTime(peak * x[1] * 0.001, t + d);
      o.connect(g); g.connect(g0); o.start(t); o.stop(t + d + 0.02);
    });
  }
  function tick(ctx, out, t, peak) { // 해가 바뀌는 자리: 나무를 살짝 두드린 소리
    [[620, 0.05, 1], [1490, 0.025, 0.4]].forEach(function (x) {
      var o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = x[0];
      g.gain.setValueAtTime(0.00001, t); g.gain.linearRampToValueAtTime(peak * x[2], t + 0.002); g.gain.exponentialRampToValueAtTime(0.00001, t + x[1]);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + x[1] + 0.01);
    });
  }
  function cicada(ctx, out, t, dur, peak, p) { // 참매미: 맴, 맴, 맴, 매애
    var am = ctx.createGain(), g = ctx.createGain(), bp = ctx.createBiquadFilter(), tr = ctx.createOscillator(), tg = ctx.createGain(), pts = [[t, 0]], n = Math.max(1, Math.round(dur / 0.24)), i, s = dur / n;
    for (i = 0; i < n; i++) { var x = t + i * s; pts.push([x + s * 0.4, peak * (i === n - 1 ? 1 : 0.85)], [x + s * 0.72, peak * 0.7], [x + s * 0.98, i === n - 1 ? 0 : peak * 0.12]); }
    bp.type = "bandpass"; bp.frequency.value = 4300; bp.Q.value = 1.6; am.gain.value = 0.62; tr.frequency.value = 118; tg.gain.value = 0.38; tr.connect(tg); tg.connect(am.gain);
    [3870, 4010, 4240].forEach(function (f) { var o = ctx.createOscillator(); o.type = "triangle"; o.frequency.value = f; o.connect(am); o.start(t); o.stop(t + dur + 0.02); });
    am.connect(bp); bp.connect(g); curve(g.gain, pts); pan(ctx, g, out, p); tr.start(t); tr.stop(t + dur + 0.02);
  }

  // ------------------------------------------------ 날씨: g 는 크기의 흐름 [[시각, 0~1]…]
  function scaled(g, k) { return g.map(function (x) { return [x[0], x[1] * k]; }); }
  function rain(ctx, buf, out, g, r, drops) { // 멀리 고르게 내리는 비 + 가까이 떨어지는 방울
    var t0 = g[0][0], secs = g[g.length - 1][0] - t0;
    layer(ctx, buf, out, { src: "white", type: "bandpass", f: 5200, q: 0.35, g: scaled(g, 0.16) });
    layer(ctx, buf, out, { type: "bandpass", f: 1100, q: 0.4, g: scaled(g, 0.3) });
    var level = function (x) { for (var i = 1; i < g.length; i++) if (x <= g[i][0]) { var a = g[i - 1], b = g[i]; return a[1] + (b[1] - a[1]) * (x - a[0]) / Math.max(0.001, b[0] - a[0]); } return 0; };
    grains(ctx, out, t0, secs, function (put) {
      for (var x = 0; x < secs; x += 0.004 + r() * 0.045 / (drops || 1)) {
        var v = level(t0 + x), f = 900 + Math.pow(r(), 2) * 4200;
        if (v > 0.02) { put(x, bubble(f, 0.6, 0.004 + r() * 0.012), 0.06, v * (0.05 + Math.pow(r(), 4) * 0.7), r() * 1.8 - 0.9); if (r() < 0.5) put(x, crackle(r, 0.0025, 0.8), 0.014, v * 0.16 * r(), r() * 1.8 - 0.9); }
      }
    });
  }
  function wind(ctx, buf, out, g, base, r) { // 센 바람: 낮은 몸통과 휘도는 가운데 소리가 따로 부풀었다 꺼진다
    var t0 = g[0][0], secs = g[g.length - 1][0] - t0, a = [], b = [], x;
    for (x = 0; x <= secs + 0.3; x += 0.28 + r() * 0.3) { a.push([t0 + x, base * (0.7 + r() * 0.9)]); b.push([t0 + x, base * (2.1 + r() * 1.5)]); }
    layer(ctx, buf, out, { type: "lowpass", f: 320, q: 0.5, g: scaled(g, 0.9) });
    layer(ctx, buf, out, { f: a, q: 1.1, g: scaled(g, 1.2), pan: -0.25 });
    layer(ctx, buf, out, { f: b, q: 1.6, g: scaled(g, 0.6), pan: 0.3 });
  }
  function cold(ctx, buf, out, g, f, r) { // 찬 바람: 문틈에서 우는 소리. f 는 휘파람 높이 [[시각, Hz]…], 추울수록 높다
    var wob = f.map(function (x) { return [x[0], x[1] * (0.96 + r() * 0.08)]; });
    layer(ctx, buf, out, { f: 520, q: 0.6, g: scaled(g, 0.55) });
    layer(ctx, buf, out, { f: wob, q: 11, g: scaled(g, 1.5), pan: -0.2 });
    layer(ctx, buf, out, { f: wob.map(function (x) { return [x[0], x[1] * 1.52]; }), q: 14, g: scaled(g, 0.8), pan: 0.3 });
  }
  function air(ctx, buf, out, t0, t1, peak) { // 아무 일도 없을 때의 공기: 소리가 뚝 끊기지 않게 아주 낮게 깔린다
    layer(ctx, buf, out, { type: "lowpass", f: 480, q: 0.4, g: [[t0, 0], [t0 + 0.25, peak], [t1 - 0.4, peak], [t1, 0]] });
  }

  function wavOf(buf, sr, secs) { // WAV 를 base64 로
    var ch = [], C = buf.numberOfChannels, n = buf.length, i, c, peak = 0;
    for (c = 0; c < C; c++) ch.push(buf.getChannelData(c));
    var out = new DataView(new ArrayBuffer(44 + n * 2 * C)), put = function (at, s) { for (var j = 0; j < s.length; j++) out.setUint8(at + j, s.charCodeAt(j)); };
    put(0, "RIFF"); out.setUint32(4, 36 + n * 2 * C, true); put(8, "WAVEfmt "); out.setUint32(16, 16, true); out.setUint16(20, 1, true);
    out.setUint16(22, C, true); out.setUint32(24, sr, true); out.setUint32(28, sr * 2 * C, true); out.setUint16(32, 2 * C, true); out.setUint16(34, 16, true);
    put(36, "data"); out.setUint32(40, n * 2 * C, true);
    for (i = 0; i < n; i++) for (c = 0; c < C; c++) { var v = ch[c][i]; if (Math.abs(v) > peak) peak = Math.abs(v); out.setInt16(44 + (i * C + c) * 2, Math.max(-1, Math.min(1, v)) * 32767, true); }
    var bytes = new Uint8Array(out.buffer), bin = "";
    for (i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    return { wav: btoa(bin), seconds: secs, peak: peak };
  }

  window.Snd = { seedOf: seedOf, rng: rng, noise: noise, layer: layer, pan: pan, grains: grains, bubble: bubble, crackle: crackle, room: room, bus: bus, bird: bird, chime: chime, tick: tick,
                 cicada: cicada, rain: rain, wind: wind, cold: cold, air: air, curve: curve, scaled: scaled, wavOf: wavOf };
})();
