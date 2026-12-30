// AI 답 캡처에 빨간 펜: 캡처(스크린샷)를 올리면 그 그림 위에 갈 날짜를 손글씨로 적어 돌려준다.
//  1. 글자 읽기는 이 기기 안에서만 한다 (static/vendor/tesseract, 처음 한 번 약 6MB). 그림은 어디로도 보내지 않는다.
//  2. 읽은 글에서 여행지 이름과 AI가 말한 철을 찾는 규칙은 붙여 넣기와 같다 (calendar.js 의 findHits · seasonAt · winterAt · bestOf).
//  3. 이름 위에 제철 주말을 적고, AI가 말한 철이 10년 기록과 같으면 동그라미, 다르면 줄을 긋고 기록의 철을 적는다.
//     꽃·단풍·물놀이처럼 볼거리가 철을 정하는 문장은 줄을 긋지 않고 그 철 안에서 가장 좋았던 주말만 적는다.
//  4. 고친 그림 아래에 근거(곳마다 날짜와 비율, 출처)를 붙여 한 장으로 저장하거나 보낸다.
// 화면에서 알리는 것: 도구를 받는 중 · 글자를 읽는 중 · 오래 걸림 · 도구를 못 받음 · 그림을 못 엶 · 글자가 없음 · 아는 여행지가 없음
(function () {
  "use strict";
  var W = window.WD, P = W && W.paste;
  if (!P) return;
  var $ = W.$, el = W.el, N = W.N, D = W.D, SATS = P.SATS;
  var fileIn = $("#cap-file"), goBtn = $("#cap-go"), fig = $("#cap-out"), canvas = $("#cap-canvas"), cap = $("#cap-cap"), msg = $("#cap-msg");
  var saveBtn = $("#cap-save"), shareBtn = $("#cap-share"), box = $("#ans"), textBtn = $("#ans-go"), zone = $("#reply") || $("#paste");
  // 날짜를 내 달력에 담기: 붙여 넣기 쪽 목록의 '모두 담기'(곳이 하나면 그 곳의 담기)를 고친 캡처 바로 아래에서 누르게 한다
  var pinBtn = $("#cap-pin"), pinTo = null;
  if (pinBtn) pinBtn.addEventListener("click", function () {
    if (!pinTo || pinBtn.disabled) return;
    pinTo.click(); pinBtn.disabled = true; pinBtn.textContent = "담았어요";
    say("날짜를 내 달력에 담았습니다. 다시 열면 남은 주부터, 그 주말에는 예보부터 보여 드립니다.", true);
  });
  if (!fileIn || !canvas || !box) return;
  var BASE = new URL((window.ASSET_BASE || "static/") + "vendor/", location.href).href;
  var PEN = "#c8281c", PEN_DARK = "#ff6f61", PAPER = "#f4f1e8", INK = "#1c1b18", MUTED = "#56524a";
  var HAND = '"Nanum Pen Script", "Nanum Brush Script", cursive', SANS = '"Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
  // 손글씨로 쓰는 글자: 글꼴은 이 글자가 든 조각만 받는다 (총평 한 줄의 글자는 그때그때 더한다)
  var PEN_GLYPHS = "0123456789/–~%·○?:→() 볼날기록은봄여름가을겨울실내여행지곳에갈날짜를적었습니다눈꽃몇월가장잦은도번면한두세네다섯여일곱덟아홉열말철이과같의제중주";
  var MAX_PIX = 6e6, MIN_W = 700;   // 큰 캡처는 넓이 600만 화소까지만. 폭으로 줄이면 PC 전체 화면 캡처의 글자가 12px 아래로 작아져 못 읽는다

  // ------------------------------------------------ 알림
  var slowTimer = null;
  function say(text, ok) {
    clearTimeout(slowTimer);
    msg.textContent = text || "";
    msg.classList.toggle("ok", !!ok);
  }
  function busy(on) { goBtn.disabled = on; zone.classList.toggle("busy", on); }

  // ------------------------------------------------ 글자 읽기 (기기 안)
  var workerP = null, penCss = null;
  function loadScript(src) {
    return new Promise(function (ok, fail) {
      var s = document.createElement("script");
      s.src = src; s.onload = ok; s.onerror = function () { fail(new Error("script")); };
      document.head.appendChild(s);
    });
  }
  function reader() {
    if (workerP) return workerP;
    workerP = loadScript(BASE + "tesseract/tesseract.min.js").then(function () {
      return window.Tesseract.createWorker("kor", 1, { workerPath: BASE + "tesseract/worker.min.js", corePath: BASE + "tesseract/core/", langPath: BASE + "tesseract/lang/", gzip: true });
    });
    workerP.catch(function () { workerP = null; });  // 다음에 다시 받아 볼 수 있게
    return workerP;
  }
  // 손글씨 글꼴: 쓸 글자만 골라 받는다 (unicode-range 로 나뉜 조각). 못 받으면 기기의 흘림 글꼴로 그린다
  function penFont(sample) {
    if (!penCss) {
      penCss = document.createElement("link");
      penCss.rel = "stylesheet"; penCss.href = BASE + "pen/pen.css";
      document.head.appendChild(penCss);
    }
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    var wait = new Promise(function (ok) { setTimeout(ok, 2500); });
    var css = new Promise(function (ok) { if (penCss.sheet) ok(); else { penCss.addEventListener("load", ok); penCss.addEventListener("error", ok); } });
    return Promise.race([wait, css.then(function () {
      return Promise.all([document.fonts.load('40px "Nanum Pen Script"', sample), document.fonts.load('600 20px "Pretendard Variable"', sample)]);
    }).catch(function () { /* 기기 글꼴로 */ })]);
  }

  // ------------------------------------------------ 읽은 글자 → 글 한 덩어리와 글자마다의 자리
  // doc.lines[i] = {chars: [{ch, x0, y0, x1, y1}…], full: 줄이 오른쪽 끝까지 차서 다음 줄로 이어짐}
  function docFromOcr(data) {
    var rows = [], hs = [];
    (data.blocks || []).forEach(function (b) {
      (b.paragraphs || []).forEach(function (pg) {
        (pg.lines || []).forEach(function (ln) {
          var ws = (ln.words || []).filter(function (wd) { return wd.bbox && (wd.text || "").trim(); });
          if (ws.length) { rows.push({ ln: ln, words: ws, block: b }); hs.push(ln.bbox.y1 - ln.bbox.y0); }
        });
      });
    });
    // 단 나누기: PC 화면 캡처는 옆에 채팅 목록이 있어, 한 줄로 읽으면 목록의 글이 답 문장 앞에 붙는다.
    // 또렷이 읽힌 낱말이 하나도 걸치지 않는 세로 빈 띠(글자 높이의 세 배 이상)를 찾고, 그 양쪽에 글이 나란히 있는 줄이 둘 이상이면 단의 경계로 본다
    var h = median(hs) || 1, spans = [], cuts = [];
    rows.forEach(function (r) { r.words.forEach(function (wd) { if (wd.confidence >= 50) spans.push([wd.bbox.x0, wd.bbox.x1]); }); });
    spans.sort(function (a, b) { return a[0] - b[0]; });
    var reach = spans.length ? spans[0][1] : 0;
    spans.forEach(function (sp) {
      if (sp[0] - reach >= h * 3) {
        var x = (sp[0] + reach) / 2, both = rows.filter(function (r) {
          return r.words.some(function (wd) { return wd.bbox.x1 <= x; }) && r.words.some(function (wd) { return wd.bbox.x0 >= x; });
        }).length;
        if (both >= 2) cuts.push(x);
      }
      reach = Math.max(reach, sp[1]);
    });
    function colOf(q) { var cx = (q.x0 + q.x1) / 2, c = 0; cuts.forEach(function (x) { if (cx > x) c++; }); return c; }
    // 줄의 글(띄어쓰기는 ln.text 를 따른다: 낱말 상자는 한글을 글자마다 쪼개 놓기도 한다)에 글자 상자와 믿음값을 차례로 붙이고, 단이 바뀌는 데서 조각을 나눈다.
    // 글자 수와 글자 상자 수가 안 맞는 줄은 줄 상자를 고르게 나눈다
    var cols = [];
    rows.forEach(function (r) {
      var ln = r.ln, syms = [];
      r.words.forEach(function (wd) { (wd.symbols || []).forEach(function (sy) { syms.push({ b: sy.bbox, cf: wd.confidence }); }); });
      var cps = Array.from((ln.text || "").replace(/\s+$/, "")), n = cps.filter(function (c) { return !/\s/.test(c); }).length, k = 0;
      if (!n) return;
      var even = n !== syms.length, bw = (ln.bbox.x1 - ln.bbox.x0) / cps.length, parts = [], cur = null;
      cps.forEach(function (ch, i) {
        if (/\s/.test(ch)) { if (cur) cur.chars.push({ ch: " " }); return; }
        var q = even ? { x0: ln.bbox.x0 + bw * i, x1: ln.bbox.x0 + bw * (i + 1), y0: ln.bbox.y0, y1: ln.bbox.y1 } : syms[k].b;
        var cf = even ? ln.confidence : syms[k].cf, c = colOf(q);   // cf: 그 글자가 든 낱말을 얼마나 또렷이 읽었나 (0~100)
        k++;
        if (!cur || cur.col !== c) { cur = { col: c, chars: [], all: 0, good: 0, sum: 0, x0: Infinity, y0: Infinity, x1: 0, y1: 0 }; parts.push(cur); }
        cur.chars.push({ ch: ch, x0: q.x0, y0: q.y0, x1: q.x1, y1: q.y1, cf: cf });
        cur.all++; cur.sum += cf; if (cf >= 60) cur.good++;
        cur.x0 = Math.min(cur.x0, q.x0); cur.y0 = Math.min(cur.y0, q.y0); cur.x1 = Math.max(cur.x1, q.x1); cur.y1 = Math.max(cur.y1, q.y1);
      });
      parts.forEach(function (pt) {
        while (pt.chars.length && pt.chars[pt.chars.length - 1].ch === " ") pt.chars.pop();
        // 글자 상자가 두 줄에 걸쳐 잡히는 일이 있다 (그러면 밑줄과 날짜가 엉뚱한 줄에 적힌다): 줄의 가운데 값에서 크게 벗어난 상자는 줄에 맞춘다
        var boxed = pt.chars.filter(function (c) { return c.x1; });
        var my0 = median(boxed.map(function (c) { return c.y0; })), my1 = median(boxed.map(function (c) { return c.y1; })), mh = my1 - my0;
        if (mh > 0) {
          pt.y0 = Infinity; pt.y1 = 0;
          boxed.forEach(function (c) {
            if (c.y0 < my0 - mh * 0.5 || c.y1 > my1 + mh * 0.5) { c.y0 = my0; c.y1 = my1; }
            pt.y0 = Math.min(pt.y0, c.y0); pt.y1 = Math.max(pt.y1, c.y1);
          });
        }
        // 상태 표시줄의 시계나 아이콘처럼 글자로 읽히지 않은 줄은 버린다. 한 글자만 흐려도 믿음값이 떨어지므로,
        // 줄의 믿음값이 낮아도 또렷이 읽힌 낱말이 글자 수로 절반을 넘으면 둔다 (여행지 이름이 든 줄을 통째로 잃지 않게)
        var conf = parts.length === 1 ? ln.confidence : pt.sum / pt.all;
        if (conf < 50 && pt.good * 2 <= pt.all) return;
        (cols[pt.col] = cols[pt.col] || []).push({ chars: pt.chars, x0: pt.x0, x1: pt.x1, y0: pt.y0, y1: pt.y1, block: r.block, n: pt.all });
      });
    });
    // 글이 많은 단부터(답이 먼저 오게), 단 안에서는 위에서 아래로
    var lines = [];
    cols.filter(Boolean).map(function (c) { return { c: c, n: c.reduce(function (a, ln) { return a + ln.n; }, 0), right: Math.max.apply(null, c.map(function (ln) { return ln.x1; })) }; })
      .sort(function (a, b) { return b.n - a.n; })
      .forEach(function (col, ci) {
        col.c.sort(function (a, b) { return a.y0 - b.y0; }).forEach(function (ln, k) {
          var lh = ln.y1 - ln.y0, nx = col.c[k + 1];
          ln.full = !!nx && nx.block === ln.block && ln.x1 >= col.right - lh * 1.6 && nx.y0 - ln.y1 < lh * 1.2;
          delete ln.block; delete ln.n;
          lines.push(ln);
        });
      });
    return { lines: lines };
  }
  // 글자 읽기가 여행지 이름의 한 글자를 닮은 글자로 잘못 읽은 것을 고친다 ('해문대' → '해운대').
  // 세 글자 이상인 이름이 낱말 처음에 있고, 한 글자의 자모 하나(첫소리·가운뎃소리·받침 중 하나)만 다르며, 그런 이름이 하나뿐일 때만.
  // 끝 글자가 조사나 어미일 수 있으면('제주로'의 '로', '만지고'의 '고') 그대로 둔다. 붙여 넣은 글에는 쓰지 않는다.
  var JOSA = /[로도는은을를이가에와과의만서고며면지니게나다요네죠라자기]/, HOLES = null, EXACT = null;   // 조사와 흔한 어미 ('만지고'를 섬 이름 '만지도'로 고치지 않게)
  var AFTER_NAME = /^(해수욕장|해변|국립공원|도립공원|군립공원|은|는|이|가|을|를|에|의|도|와|과|로|으로|에서|에는|에도|까지|부터|처럼|보다|하고|이나|나|만|이며|이고|입니다|이다|시|군)/;
  function jamo(ch) { var c = ch.charCodeAt(0) - 0xAC00; return [Math.floor(c / 588), Math.floor(c % 588 / 28), c % 28]; }
  function mend(doc) {
    if (!HOLES) {
      HOLES = {}; EXACT = {};
      P.names().forEach(function (n) {
        EXACT[n] = 1;
        if (n.length < 3 || !/^[가-힣]+$/.test(n)) return;
        for (var j = 0; j < n.length; j++) { var k = n.slice(0, j) + "?" + n.slice(j + 1); (HOLES[k] = HOLES[k] || []).push(n); }
      });
    }
    var fixed = 0;
    doc.lines.forEach(function (ln) {
      var cs = ln.chars;
      for (var i = 0; i < cs.length; i++) {
        if (!/[가-힣]/.test(cs[i].ch) || (i > 0 && /[가-힣A-Za-z0-9]/.test(cs[i - 1].ch))) continue;   // 낱말의 처음만
        var word = "";
        for (var e = i; e < cs.length && /[가-힣]/.test(cs[e].ch); e++) word += cs[e].ch;
        for (var L = Math.min(8, word.length); L >= 3; L--) {
          var win = word.substr(0, L), found = null, many = false;
          if (EXACT[win]) break;
          for (var j = 0; j < L; j++) {
            if (j === L - 1 && JOSA.test(win[j])) continue;
            var a = jamo(win[j]);
            (HOLES[win.slice(0, j) + "?" + win.slice(j + 1)] || []).forEach(function (n) {
              var b = jamo(n[j]);
              if ((a[0] !== b[0]) + (a[1] !== b[1]) + (a[2] !== b[2]) !== 1) return;
              if (found && found.n !== n) many = true;
              found = { n: n, j: j };
            });
          }
          if (!found || many) continue;
          // 이름 뒤가 낱말의 끝이거나 조사·'해수욕장' 같은 꼬리일 때만 ('정동전망대'를 '정동진'+'망대'로, '대청호반'을 '대청도'+'반'으로 읽지 않게).
          // 끝 글자의 받침이 생기거나 없어지는데 뒤에 조사가 붙어 있으면 그대로 둔다 ('반월동으로'를 '반월도으로'로 고치지 않게)
          var rest = word.substr(L), a2 = jamo(win[found.j]), b2 = jamo(found.n[found.j]);
          if (rest && !AFTER_NAME.test(rest)) continue;
          if (rest && found.j === L - 1 && !a2[2] !== !b2[2]) continue;
          cs[i + found.j].ch = found.n[found.j]; fixed++; break;
        }
      }
    });
    // 볼거리 말에서 자주 틀리는 글자 둘: '단품'은 단풍, 낱말 처음의 '꽂'은 꽃 ('책꽂이'·'꽃꽂이'는 앞에 글자가 붙어 있어 그대로)
    doc.lines.forEach(function (ln) {
      var cs = ln.chars;
      for (var i = 0; i < cs.length; i++) {
        var prev = i > 0 ? cs[i - 1].ch : " ";
        if (cs[i].ch === "꽂" && !/[가-힣]/.test(prev)) { cs[i].ch = "꽃"; fixed++; }
        if (cs[i].ch === "품" && prev === "단" && !(i > 1 && /[가-힣]/.test(cs[i - 2].ch))) { cs[i].ch = "풍"; fixed++; }
      }
    });
    return fixed;
  }
  W.capMend = function (text) { var d = { lines: text.split("\n").map(function (l) { return { chars: Array.from(l).map(function (c) { return { ch: c }; }) }; }) }; mend(d); return d.lines.map(function (l) { return l.chars.map(function (c) { return c.ch; }).join(""); }).join("\n"); };
  function textOf(doc) {
    var text = "", at = [];  // at[글자 번호] = 그 글자의 자리 (띄어쓰기와 줄바꿈은 null)
    doc.lines.forEach(function (ln, li) {
      ln.chars.forEach(function (c) { text += c.ch; at.push(c.x1 ? { l: li, x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1, cf: c.cf } : null); });
      if (li < doc.lines.length - 1) { text += ln.full ? " " : "\n"; at.push(null); }
    });
    return { text: text, at: at };
  }
  // 글자 번호 [s, e) 가 놓인 자리: 줄마다 상자 하나
  function boxes(at, s, e) {
    var by = {}, out = [];
    for (var i = s; i < e; i++) {
      var c = at[i];
      if (!c) continue;
      if (!by[c.l]) { by[c.l] = { l: c.l, x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1 }; out.push(by[c.l]); }
      var b = by[c.l];
      b.x0 = Math.min(b.x0, c.x0); b.y0 = Math.min(b.y0, c.y0); b.x1 = Math.max(b.x1, c.x1); b.y1 = Math.max(b.y1, c.y1);
    }
    return out;
  }

  // ------------------------------------------------ 무엇을 적을지 (규칙)
  var WINTER_WORD = /눈꽃|설경|상고대|눈 ?산행/, WINTER_ANY = /눈꽃|설경|상고대|눈 ?산행|겨울/;
  // 볼거리가 철을 정하는 말: 날씨 기록만으로 "다른 철"이라고 고치지 않는다 (청산도 유채꽃은 봄에 핀다)
  // 여름 바다도 그렇다: 좋은 날이 적어도 물놀이는 여름에 한다 (장소 분야가 바다이고 말한 철이 여름이면 볼거리의 철로 본다)
  var SIGHT = /단풍|벚꽃|철쭉|진달래|유채|수국|억새|꽃|피서|서늘|시원|더위|계곡|물놀이|해수욕|래프팅|축제/;
  // 몇 월: "10월에 가라"의 10월. "2026년 7월 등재"처럼 해가 붙은 달은 언제 가라는 말이 아니라 날짜라서 세지 않는다 (build.py 의 MONTH_WORD 와 같은 규칙)
  var MONTH_ANY = /(\d{4}년\s?)?\d{1,2}\s*월/g;
  function saysMonth(s) { var m; MONTH_ANY.lastIndex = 0; while ((m = MONTH_ANY.exec(s))) if (!m[1]) return true; return false; }
  var NEAR = 10;  // 말한 철의 가장 좋은 주말이 한 해의 제철 주말과 이 %p 안이면 줄을 긋지 않고 같은 철로 본다 (redpen.py 의 NEAR)
  var BLUR = 60;  // 캡처의 낱말 믿음값이 이보다 낮으면 흐리게 읽힌 것으로 본다
  var LOW = 50;  // 볼거리의 철: 그 철의 가장 좋은 주말도 좋은 날이 이보다 드물면 이름 위 날짜 옆에 비율을 함께 적는다
  var SEASON_OF = { 3: "봄", 4: "봄", 5: "봄", 6: "여름", 7: "여름", 8: "여름", 9: "가을", 10: "가을", 11: "가을", 12: "겨울", 1: "겨울", 2: "겨울" };
  function bounds(cps, s, e, stop) {
    var a = s, b = e;
    while (a > 0 && !stop.test(cps[a - 1])) a--;
    while (b < cps.length && !stop.test(cps[b])) b++;
    return [a, b];
  }
  // 이름이 놓인 구절(없으면 문장)에서 re 에 맞는 말의 글자 번호 [s, e). calendar.js 의 seasonAt · winterAt 이 보는 범위와 같다
  function wordSpan(cps, s, e, re, sentence) {
    var scopes = [bounds(cps, s, e, /[\n.!?,;]/), bounds(cps, s, e, /[\n.!?]/)];
    if (sentence) scopes.shift();
    for (var i = 0; i < scopes.length; i++) {
      var part = cps.slice(scopes[i][0], scopes[i][1]).join(""), m = re.exec(part);
      if (m) { var a = scopes[i][0] + Array.from(part.slice(0, m.index)).length; return [a, a + Array.from(m[0]).length]; }
    }
    return null;
  }
  function marksOf(text, at) {
    var cps = Array.from(text), hits = P.findHits(text), words = {}, rows = [];
    // 철을 말한 낱말 하나에 여러 곳이 걸릴 때: 같은 철과 다른 철이 섞이면 동그라미도 줄도 치지 않고 밑줄만 긋는다
    function note(key, span, kind, rec) {
      var x = words[key];
      if (!x) { words[key] = { kind: kind, span: span, rec: rec || "" }; return; }
      if (x.kind !== kind) x.kind = x.kind === "snow" || kind === "snow" ? "snow" : "sight";
      else if (kind === "diff" && x.rec !== rec) x.rec = "";
    }
    hits.forEach(function (h) {
      var p = h.p, w = P.winterAt(text, h.s, h.e), sn = P.seasonAt(text, h.s, h.e), row = { p: p, name: boxes(at, h.s, h.e) };
      var sent = bounds(cps, h.s, h.e, /[\n.!?]/);
      row.area = boxes(at, sent[0], sent[1]);  // 그 문장이 놓인 자리 (넓은 캡처에서 오려 낼 곳을 정할 때 쓴다)
      row.month = saysMonth(cps.slice(sent[0], sent[1]).join(""));  // 그 곳을 소개한 문장에 "10월"처럼 몇 월이 있나
      rows.push(row);
      if (!p.Y) { row.note = "실내"; row.line = row.say = "실내라 날씨를 덜 탑니다"; return; }
      var best = P.bestOf(p, w, sn), date = W.wk(SATS[best.i]), pct = best.arr[best.i], word = D.words[best.snow ? "snow" : p.yk];
      row.mon = +SATS[best.i].slice(5, 7);
      row.note = date; row.line = date + " · " + (best.snow ? "눈꽃 볼 날 " : "좋은 날 ") + pct + "%"; row.say = date + ", " + word + " " + pct + "%";
      if (best.snow) {
        // 눈꽃을 말한 문장: 이름 위에 눈꽃 볼 날이 가장 잦았던 주말, 눈꽃이라는 말 위에 그 주말의 비율
        var ws = wordSpan(cps, h.s, h.e, WINTER_WORD, 1) || wordSpan(cps, h.s, h.e, WINTER_ANY, 1);
        row.kind = "snow"; row.pct = pct;
        if (ws) { var k = ws.join("-"); if (!words[k] || !words[k].pcts) words[k] = { kind: "snow", span: ws, pcts: [] }; words[k].pcts.push(pct); }
        return;
      }
      if (!sn || w) return;
      var span = wordSpan(cps, h.s, h.e, sn.re), scope = bounds(cps, h.s, h.e, /[\n.!?]/);
      var sight = SIGHT.test(cps.slice(scope[0], scope[1]).join("")) || (sn.g === "여름" && (p.t || []).indexOf("beach") >= 0);
      // 캡처에서 흐리게 읽힌 낱말이 든 문장에는 줄을 긋지 않는다: '벚꽃' 같은 볼거리 말을 못 읽었을 수 있다 (붙여 넣은 글에는 믿음값이 없어 해당 없음)
      for (var q = scope[0]; q < scope[1] && !sight; q++) if (at[q] && at[q].cf < BLUR) sight = true;
      var rec = SEASON_OF[+SATS[best.i].slice(5, 7)], key = span ? span.join("-") : "";
      if (best.si < 0) {  // 그 철 안에 한 해의 제철 주말이 있다
        row.kind = "same"; row.line += " · AI가 말한 " + sn.k + " ○"; row.say += ", AI가 말한 " + sn.k + "과 같은 철";
        if (span) note(key, span, "same");
        return;
      }
      var inDate = W.wk(SATS[best.si]), inPct = best.arr[best.si];
      row.gap = { k: sn.k, a: inPct, b: pct, rec: rec, date: date };
      if (sight) {  // 볼거리 철: 그 철 안에서 가장 좋았던 주말을 이름 위에, 한 해의 제철은 아래 근거에
        row.kind = "sight"; row.note = inDate + (inPct < LOW ? " " + inPct + "%" : "");  // 그 철의 가장 좋은 주말도 좋은 날이 드물면 비율까지
        row.line = sn.k + "엔 " + inDate + " " + inPct + "% · 한 해로는 " + date + " " + pct + "%";
        row.say = sn.k + "엔 " + inDate + ", " + word + " " + inPct + "% (한 해로는 " + date + " " + pct + "%)";
        if (span) note(key, span, "sight");
        return;
      }
      if (pct - inPct < NEAR) {  // 그 철도 제철 못지않다: 동그라미를 치고 그 철 안의 가장 좋은 주말을 적는다
        row.kind = "same"; row.note = inDate;
        row.line = sn.k + "엔 " + inDate + " " + inPct + "% ○ · 한 해로는 " + date + " " + pct + "%";
        row.say = sn.k + "엔 " + inDate + ", " + word + " " + inPct + "%, 한 해의 제철 " + date + " " + pct + "%와 비슷해 AI가 말한 " + sn.k + "과 같은 철로 봄";
        if (span) note(key, span, "same");
        return;
      }
      row.kind = "diff";
      row.line = date + " · 좋은 날 " + pct + "% (" + sn.k + "엔 " + inDate + " " + inPct + "%)";
      row.say = date + ", " + word + " " + pct + "% (AI가 말한 " + sn.k + "엔 " + inDate + " " + inPct + "%)";
      if (span) note(key, span, "diff", rec);
    });
    var ws2 = Object.keys(words).map(function (k) {
      var x = words[k];
      x.box = boxes(at, x.span[0], x.span[1]);
      if (x.kind === "snow") { var lo = Math.min.apply(null, x.pcts), hi = Math.max.apply(null, x.pcts); x.note = "볼 날 " + (lo === hi ? hi : lo + "~" + hi) + "%"; }
      if (x.kind === "diff") x.note = x.rec ? "기록은 " + x.rec : "";

      return x;
    });
    return { rows: rows, words: ws2, hits: hits, top: topOf(rows) };
  }
  // 맨 위에 크게 적는 총평: 추천한 야외 여행지 가운데 몇 월을 말한 곳 n/N, 그리고 이 답에서 기록과 가장 크게 벌어진 한 줄.
  // 한 줄은 다른 철 → 눈꽃 → 볼거리 철(30%p 넘게 벌어질 때) → 같은 철 → 제철이 몰린 달 순서로 고른다
  var TIMES = { 2: "두", 3: "세", 4: "네", 5: "다섯", 6: "여섯", 7: "일곱", 8: "여덟", 9: "아홉", 10: "열" };
  function topOf(rows) {
    var seen = {}, out = rows.filter(function (r) { if (!r.p.Y || seen[r.p.s]) return false; seen[r.p.s] = 1; return true; });
    if (!out.length) return null;
    var said = {}; rows.forEach(function (r) { if (r.month) said[r.p.s] = 1; });
    var n = out.filter(function (r) { return said[r.p.s]; }).length, N = out.length, line = "";
    function of(kind) { return out.filter(function (r) { return r.kind === kind; }); }
    function widest(a) { return a.slice().sort(function (x, y) { return (y.gap.b - y.gap.a) - (x.gap.b - x.gap.a); })[0]; }
    var diff = of("diff").filter(function (r) { return r.gap.b - r.gap.a >= 20; }), snow = of("snow"), sight = of("sight").filter(function (r) { return r.gap.b - r.gap.a >= 30; }), same = of("same");
    if (diff.length) { var d = widest(diff); line = d.p.n + ": " + d.gap.k + " " + d.gap.a + "% → " + d.gap.rec + " " + d.gap.b + "%"; }
    else if (snow.length) {
      var hi = Math.max.apply(null, snow.map(function (r) { return r.pct; })), k = Math.round(100 / Math.max(1, hi));
      line = hi <= 40 && TIMES[k] ? "눈꽃은 " + (snow.length > 1 ? "가장 잦은 곳도 " : "") + TIMES[k] + " 번 가면 한 번 (" + hi + "%)" : "눈꽃 볼 날은 가장 잦은 주말에 " + hi + "%";
    }
    else if (sight.length) { var g = widest(sight); line = g.p.n + ": " + g.gap.k + " " + g.gap.a + "% → " + g.gap.date + " " + g.gap.b + "%"; }
    else if (same.length) line = "말한 철이 기록과 같은 곳 " + same.length + "곳";
    else {
      var cnt = {}, top = 0;
      out.forEach(function (r) { cnt[r.mon] = (cnt[r.mon] || 0) + 1; if (!top || cnt[r.mon] > cnt[top]) top = r.mon; });
      line = N === 1 ? out[0].p.n + "의 제철은 " + top + "월" : "기록의 제철은 " + N + "곳 " + (cnt[top] === N ? "모두 " : "중 " + cnt[top] + "곳이 ") + top + "월";
    }
    return { n: n, N: N, mark: "몇 월? " + n + "/" + N, line: line,
      cap: "야외 " + N + "곳 중 몇 월을 말한 곳 " + n + "곳",
      why: "추천한 야외 여행지 " + N + "곳 가운데 몇 월에 가라는 말이 있는 곳 " + n + "곳" };
  }
  W.capMarks = function (text) { var d = { lines: [{ chars: Array.from(text).map(function (c) { return { ch: c }; }) }] }; return marksOf(text, textOf(d).at); };

  // ------------------------------------------------ 빨간 펜 (그리기)
  function rng(seed) { var x = seed % 2147483647 || 7; return function () { x = x * 16807 % 2147483647; return x / 2147483647 - 0.5; }; }
  function penLine(ctx, x0, y0, x1, y1, lw, seed) {
    var r = rng(seed), n = Math.max(2, Math.round(Math.abs(x1 - x0) / (lw * 9))), j = lw * 0.9;
    ctx.beginPath();
    ctx.moveTo(x0 - lw, y0 + r() * j);
    for (var i = 1; i <= n; i++) {
      var t = i / n, px = x0 + (x1 - x0) * t, py = y0 + (y1 - y0) * t;
      ctx.quadraticCurveTo(px - (x1 - x0) / n / 2, py + r() * j * 2, px + (i === n ? lw : 0), py + r() * j);
    }
    ctx.lineWidth = lw; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.stroke();
  }
  function penRing(ctx, b, lw, seed) {
    var r = rng(seed), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, rx = (b.x1 - b.x0) / 2 + lw * 3.2, ry = (b.y1 - b.y0) / 2 + lw * 2.6;
    ctx.beginPath();
    for (var i = 0; i <= 26; i++) {  // 한 바퀴를 조금 넘겨 끝이 겹치게: 손으로 친 동그라미
      var a = -2.2 + i / 24 * Math.PI * 2, k = 1 + r() * 0.07 + i * 0.004;
      var px = cx + Math.cos(a) * rx * k, py = cy + Math.sin(a) * ry * k;
      if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    }
    ctx.lineWidth = lw; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.stroke();
  }
  // 손글씨 한 마디: 글자 뒤에 바탕색 테두리를 둘러 캡처의 글자 위에서도 읽히게 한다
  function penText(ctx, text, x, y, size, bg) {
    ctx.save();
    ctx.font = size + "px " + HAND;
    ctx.translate(x, y); ctx.rotate(-0.035);
    ctx.lineJoin = "round"; ctx.lineWidth = size * 0.22; ctx.strokeStyle = bg; ctx.strokeText(text, 0, 0);
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }
  // 적을 자리 고르기: 낱말 바로 위에 쓴다. 한 줄에 적을 것이 여럿이면 왼쪽으로 조금 밀고, 그래도 겹치면 그 줄의 글씨를 함께 줄인다
  function layout(ctx, notes, w, size, lw) {
    var rows = {};
    notes.forEach(function (n) { (rows[n.b.l] = rows[n.b.l] || []).push(n); });
    Object.keys(rows).forEach(function (k) {
      var row = rows[k].sort(function (a, b) { return a.b.x0 - b.b.x0; }), scales = [1, 0.92, 0.84, 0.76, 0.7];
      for (var t = 0; t < scales.length; t++) {
        var sz = Math.round(size * scales[t]), gap = sz * 0.2, ok = true;
        ctx.font = sz + "px " + HAND;
        row.forEach(function (n) { n.sz = sz; n.tw = ctx.measureText(n.text).width; n.x = n.b.x0 - lw; });
        for (var i = row.length - 1; i >= 0; i--) {
          var lim = i === row.length - 1 ? w - 6 : row[i + 1].x - gap;
          if (row[i].x + row[i].tw > lim) row[i].x = lim - row[i].tw;
        }
        for (var j = 0; j < row.length; j++) {
          var min = j ? row[j - 1].x + row[j - 1].tw + gap : 4, moved = row[j].b.x0 - lw - row[j].x;
          if (row[j].x < min - 0.5 || moved > row[j].tw * (row[j].word ? 0.9 : 0.3)) ok = false;
        }
        if (ok || t === scales.length - 1) break;
      }
      row.forEach(function (n) { n.x = Math.max(4, n.x); });
    });
  }
  function median(a) { var s = a.slice().sort(function (x, y) { return x - y; }); return s.length ? s[s.length >> 1] : 0; }
  function bgOf(ctx, w, h) {
    var d = ctx.getImageData(0, 0, w, h).data, r = 0, g = 0, b = 0, n = 0, step = Math.max(1, Math.floor(w * h / 4000)) * 4;
    for (var i = 0; i < d.length; i += step) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
    r = Math.round(r / n); g = Math.round(g / n); b = Math.round(b / n);
    return { css: "rgb(" + r + "," + g + "," + b + ")", dark: r * 0.3 + g * 0.59 + b * 0.11 < 110 };
  }
  function glyphH(doc) {
    var hs = [];
    doc.lines.forEach(function (ln) { ln.chars.forEach(function (c) { if (c.x1 && /[가-힣]/.test(c.ch)) hs.push(c.y1 - c.y0); }); });
    return median(hs);
  }
  // PC 화면 캡처처럼 글자에 견주어 폭이 넓은 그림은 여행지를 소개한 문장들이 놓인 자리만 오려 낸다 (옆의 채팅 목록과 빈 곳은 뺀다).
  // 글자가 작으면 두 배로 키워 펜 글씨가 또렷하게 한다. 오려 냈으면 그 캔버스를 돌려주고 doc 의 자리를 거기에 맞춘다
  function focus(src, doc, m) {
    var ch = glyphH(doc), w = src.width, h = src.height;
    if (!ch || w / ch <= 40) return null;
    var x0 = w, y0 = h, x1 = 0, y1 = 0;
    m.rows.forEach(function (r) { (r.area || []).concat(r.name || []).forEach(function (b) { x0 = Math.min(x0, b.x0); y0 = Math.min(y0, b.y0); x1 = Math.max(x1, b.x1); y1 = Math.max(y1, b.y1); }); });
    if (x1 <= x0 || y1 <= y0) return null;
    x0 = Math.max(0, Math.round(x0 - ch * 4)); y0 = Math.max(0, Math.round(y0 - ch * 5)); y1 = Math.min(h, Math.round(y1 + ch * 3));
    x1 = Math.min(w, Math.round(Math.max(x1 + ch * 2.5, x0 + ch * 30)));
    // 위아래 끝이 글줄을 반으로 자르지 않게: 끝에 걸친 줄은 통째로 넣는다
    var ty = y0, by = y1;
    doc.lines.forEach(function (ln) {
      if (!(ln.x1 > ln.x0) || ln.x1 < x0 || ln.x0 > x1) return;
      if (ln.y0 < by && ln.y1 + ch * 0.4 > by) y1 = Math.max(y1, Math.min(h, Math.round(ln.y1 + ch * 0.45)));
      if (ln.y1 > ty && ln.y0 - ch * 0.4 < ty) y0 = Math.min(y0, Math.max(0, Math.round(ln.y0 - ch * 0.45)));
    });
    if ((x1 - x0) * (y1 - y0) > w * h * 0.7) return null;
    var k = ch < 22 ? 2 : 1, c = document.createElement("canvas");
    c.width = (x1 - x0) * k; c.height = (y1 - y0) * k;
    var ctx = c.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(src, x0, y0, x1 - x0, y1 - y0, 0, 0, c.width, c.height);
    doc.lines.forEach(function (ln) {
      ln.chars.forEach(function (q) { if (q.x1) { q.x0 = (q.x0 - x0) * k; q.x1 = (q.x1 - x0) * k; q.y0 = (q.y0 - y0) * k; q.y1 = (q.y1 - y0) * k; } });
      ln.x0 = (ln.x0 - x0) * k; ln.x1 = (ln.x1 - x0) * k; ln.y0 = (ln.y0 - y0) * k; ln.y1 = (ln.y1 - y0) * k;
    });
    return c;
  }
  // 줄 사이가 좁은 캡처는 날짜를 적을 줄 위를 벌려 자리를 낸다: 그 줄과 윗줄 사이에서 글자가 지나가지 않는 가로줄 하나를 늘여 끼운다
  // (말풍선 테두리나 배경은 그대로 이어진다). 깨끗한 가로줄이 없으면 그 줄은 그대로 둔다. 벌렸으면 새 캔버스를 돌려주고 doc 의 자리를 맞춘다
  function spread(src, doc, m) {
    var ch = glyphH(doc), w = src.width, h = src.height;
    if (!ch) return null;
    var need = Math.round(ch * 1.3), want = {}, box = doc.lines.map(function (ln) {
      var b = null;
      ln.chars.forEach(function (c) {
        if (!c.x1) return;
        if (!b) b = { x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1 };
        else { b.x0 = Math.min(b.x0, c.x0); b.y0 = Math.min(b.y0, c.y0); b.x1 = Math.max(b.x1, c.x1); b.y1 = Math.max(b.y1, c.y1); }
      });
      return b;
    });
    m.rows.forEach(function (r) { if (r.note && r.name[0]) want[r.name[0].l] = 1; });
    m.words.forEach(function (x) { if (x.note && x.box[0]) want[x.box[0].l] = 1; });
    var sctx = src.getContext("2d"), cuts = {};
    function lum(d, i) { return d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; }
    Object.keys(want).forEach(function (li) {
      var ln = box[li], prev = 0;
      if (!ln) return;
      box.forEach(function (o) { if (o && o !== ln && (o.y0 + o.y1) / 2 < ln.y0 && o.x0 < ln.x1 && o.x1 > ln.x0) prev = Math.max(prev, o.y1); });
      var gap = ln.y0 - prev;
      if (gap >= need) return;
      var a = Math.max(1, Math.floor(Math.min(prev, ln.y0) - ch * 0.15)), b = Math.min(h - 2, Math.ceil(Math.max(prev, ln.y0) + ch * 0.15));
      if (b < a) return;
      var d = sctx.getImageData(0, a - 1, w, b - a + 3).data, best = -1, score = 1e9, mid = (prev + ln.y0) / 2;
      for (var y = a; y <= b; y++) {
        var o1 = (y - a) * w * 4, o2 = o1 + w * 4, o3 = o2 + w * 4, n = 0;   // 윗줄, 이 줄, 아랫줄: 위아래와 같은 가로줄이 깨끗한 줄
        for (var x = 0; x < w; x++) {
          var v = lum(d, o2 + x * 4);
          if (Math.abs(v - lum(d, o1 + x * 4)) > 18 || Math.abs(v - lum(d, o3 + x * 4)) > 18) n++;
        }
        if (n < score || (n === score && Math.abs(y - mid) < Math.abs(best - mid))) { score = n; best = y; }
      }
      if (score > Math.max(2, w * 0.003)) return;
      cuts[best] = Math.max(cuts[best] || 0, Math.round(need - Math.max(0, gap)));
    });
    var ys = Object.keys(cuts).map(Number).sort(function (p, q) { return p - q; });
    if (!ys.length) return null;
    var add = 0;
    ys.forEach(function (y) { add += cuts[y]; });
    var c = document.createElement("canvas");
    c.width = w; c.height = h + add;
    var ctx = c.getContext("2d"), sy = 0, dy = 0;
    ctx.imageSmoothingEnabled = false;
    ys.forEach(function (y) {
      if (y > sy) ctx.drawImage(src, 0, sy, w, y - sy, 0, dy, w, y - sy);
      dy += y - sy;
      ctx.drawImage(src, 0, y, w, 1, 0, dy, w, cuts[y]);
      dy += cuts[y]; sy = y;
    });
    ctx.drawImage(src, 0, sy, w, h - sy, 0, dy, w, h - sy);
    doc.lines.forEach(function (ln, i) {
      if (!box[i]) return;
      var mid = (box[i].y0 + box[i].y1) / 2, s = 0;
      ys.forEach(function (y) { if (mid > y) s += cuts[y]; });
      if (!s) return;
      ln.chars.forEach(function (q) { if (q.x1) { q.y0 += s; q.y1 += s; } });
      if (ln.y1 > ln.y0) { ln.y0 += s; ln.y1 += s; }
    });
    return c;
  }
  // src: 캡처를 그려 둔 캔버스. 그 위에 표시를 하고 아래에 근거 띠를 붙여 canvas 에 낸다
  // target: 다른 캔버스에 그릴 때 (첫 화면의 견본 답안지)
  function paint(src, doc, m, credit, target) {
    var out = target || canvas;
    var w = src.width, h = src.height, sctx = src.getContext("2d"), bg = bgOf(sctx, w, h);
    var ch = glyphH(doc) || w / 24, lw = Math.max(2, ch * 0.075), size = Math.round(ch * 1.32), pen = bg.dark ? PEN_DARK : PEN;
    // 띠의 글자 크기: 휴대폰 캡처는 폭의 1/100. PC 전체 화면 캡처처럼 글자에 견주어 폭이 넓으면 캡처 속 글자 크기를 따라 줄인다
    var u = Math.min(w / 100, Math.max(w / 240, ch / 3.9 * 1.6)), rows = m.rows.filter(function (r) { return r.line; }).slice(0, 8), fs = Math.round(u * 3.6), lh = fs * 1.6, small = Math.round(fs * 0.88);   // 휴대폰 폭(390)에 맞춰 보일 때 줄 글자 12.6px, 작은 글 10px
    var same = m.rows.filter(function (r) { return r.kind === "same"; }).length, diff = m.rows.filter(function (r) { return r.kind === "diff"; }).length;
    var said = m.rows.filter(function (r) { return r.kind; }).length;
    // 실내(미술관·박물관)만 나온 답에는 날짜를 적지 않는다: 띠의 머리말도 그렇게 말한다
    var outN = m.rows.filter(function (r) { return r.p.Y; }).length, monthN = m.rows.filter(function (r) { return r.p.Y && r.month; }).length;
    var head = !outN ? "여행지 " + m.rows.length + "곳은 실내라 날짜를 적지 않았습니다" : outN < m.rows.length ? "여행지 " + m.rows.length + "곳 중 야외 " + outN + "곳에 갈 날짜를 적었습니다" : "여행지 " + m.rows.length + "곳에 갈 날짜를 적었습니다";
    var snowPct = m.rows.filter(function (r) { return r.kind === "snow"; }).map(function (r) { return r.pct; });
    var parts = [];
    if (same + diff) parts.push("말한 철이 기록과 같은 곳 " + same + "곳" + (diff ? ", 다른 곳 " + diff + "곳" : ""));
    if (snowPct.length) {
      var slo = Math.min.apply(null, snowPct), shi = Math.max.apply(null, snowPct);
      parts.push("눈꽃 볼 날 " + (slo === shi ? shi : slo + "~" + shi) + "%");
    }
    var verdict = parts.length ? parts.join(" · ") : said ? "AI가 말한 볼거리의 철 안에서 고른 날짜입니다" : !outN ? "실내는 날씨를 덜 타서 제철 주말을 고르지 않습니다"
      : monthN ? "AI가 몇 월을 말한 곳은 " + monthN + "곳입니다" : "AI는 이 답에서 언제 가라고 말하지 않았습니다";
    // GenRank.com 의 수: 이 답의 여행지를 다른 AI들도 추천했나. 줄마다 오른쪽 끝에 "AI n/N", 띠 머리에 모두 추천한 곳과 한 곳만 추천한 곳의 수
    var T = D.total, seenP = {}, uniq = m.rows.filter(function (r) { if (!r.p.a || seenP[r.p.s]) return false; seenP[r.p.s] = 1; return true; });
    var allN = uniq.filter(function (r) { return r.p.a >= T; }).length, soloN = uniq.filter(function (r) { return r.p.a === 1; }).length;
    var agree = !uniq.length ? "" : allN || soloN ? [allN ? "AI " + T + "곳이 모두 추천한 곳 " + allN + "곳" : "", soloN ? "한 곳만 추천한 곳 " + soloN + "곳" : ""].filter(Boolean).join(" · ")
      : "AI " + T + "곳 가운데 추천한 수는 줄 끝에";
    var ctx = out.getContext("2d");
    var host = (document.querySelector('link[rel="canonical"]') || {}).href || location.href;
    host = host.replace(/^https?:\/\//, "").replace(/(index\.html)?([?#].*)?$/, "").replace(/\/$/, "");
    var notes = ["빨간 글씨: 지난 10년(2015~2024) 관측 기록에서 좋은 날이 가장 많았던 주말" + (m.rows.some(function (r) { return r.kind === "snow"; }) ? ". 눈꽃 볼 날은 눈 온 뒤 사흘 안의 맑고 추운 날" : ""),
      credit, "출처: GenRank.com " + D.weekShort + (uniq.length ? "(줄 끝 AI n/" + T + ": AI " + T + "곳 중 추천한 수)" : "") + " · NOAA 관측소 기록 · " + host];
    ctx.font = "500 " + small + "px " + SANS;
    var smallLines = [];
    notes.forEach(function (t) { wrapTo(ctx, t, w - u * 8).forEach(function (l) { smallLines.push(l); }); });
    var footH = Math.round(u * 5 + fs * 2.3 + (verdict ? lh : 0) + (agree ? lh : 0) + rows.length * lh + (m.rows.length > rows.length ? lh : 0) + lh * 0.5 + smallLines.length * small * 1.6 + u * 4);
    // 맨 위 총평 띠: 선생님이 답안지 위에 적듯 "몇 월? n/N"에 동그라미, 옆에 이 답에서 가장 크게 벌어진 한 줄
    var top = m.top, topH = 0, markSz = Math.round(u * 10.5), lineSz = Math.round(u * 6.2), lineRows = [], markW = 0;
    if (top) {
      ctx.font = markSz + "px " + HAND; markW = ctx.measureText(top.mark).width;
      ctx.font = lineSz + "px " + HAND;
      var room = w - u * 4 - markW - u * 13;
      if (room < w * 0.34) room = w - u * 8;   // 좁으면 한 줄은 점수 아래로
      lineRows = wrapTo(ctx, top.line, room).slice(0, 2);
      topH = Math.round(room === w - u * 8 ? u * 17 + lineRows.length * lineSz * 1.05 + small * 2.2 : Math.max(u * 19, u * 6 + lineRows.length * lineSz * 1.05 + small * 2.6));
    }
    out.width = w; out.height = topH + h + footH;
    ctx = out.getContext("2d");
    if (top) {
      ctx.fillStyle = PAPER; ctx.fillRect(0, 0, w, topH);
      ctx.fillStyle = INK; ctx.fillRect(0, topH - Math.max(2, u * 0.35), w, Math.max(2, u * 0.35)); ctx.fillRect(0, topH - u * 0.9 - Math.max(1, u * 0.15), w, Math.max(1, u * 0.15));
      ctx.strokeStyle = PEN; ctx.fillStyle = PEN; ctx.textBaseline = "alphabetic";
      var mx = u * 7, my = u * 12.2;
      penText(ctx, top.mark, mx, my, markSz, PAPER);
      penRing(ctx, { x0: mx - u * 0.6, y0: my - markSz * 0.78, x1: mx + markW + u * 0.6, y1: my + markSz * 0.16 }, Math.max(2.5, u * 0.42), 211);
      var below = room === w - u * 8, lx = below ? u * 4 : mx + markW + u * 7, ly = below ? u * 17 + lineSz * 0.75 : (lineRows.length > 1 ? u * 7.6 : u * 10.2);
      lineRows.forEach(function (t, i) { penText(ctx, t, lx, ly + i * lineSz * 1.05, lineSz, PAPER); });
      ctx.fillStyle = MUTED; ctx.font = "500 " + small + "px " + SANS;
      ctx.fillText(fit(ctx, top.cap, w - lx - u * 3), lx, ly + (lineRows.length - 1) * lineSz * 1.05 + small * 1.9);
    }
    ctx.save();
    ctx.translate(0, topH);
    ctx.drawImage(src, 0, 0);
    ctx.strokeStyle = pen; ctx.fillStyle = pen; ctx.textBaseline = "alphabetic";
    var notes = [];
    // 이름: 밑줄과 그 위의 날짜
    m.rows.forEach(function (r, i) {
      r.name.forEach(function (b, k) {
        penLine(ctx, b.x0, b.y1 + lw * 1.6, b.x1, b.y1 + lw * 1.6, lw, 31 + i * 7 + k);
        if (k === 0 && r.note) notes.push({ text: r.note, b: b });
      });
    });
    // AI가 말한 철: 같으면 동그라미, 다르면 줄을 긋고 기록의 철, 볼거리 철은 물결 밑줄, 눈꽃은 볼 날의 비율
    m.words.forEach(function (x, i) {
      x.box.forEach(function (b, k) {
        if (x.kind === "same") penRing(ctx, b, lw, 97 + i * 13 + k);
        else if (x.kind === "diff") { penLine(ctx, b.x0, (b.y0 + b.y1) / 2 + lw, b.x1, (b.y0 + b.y1) / 2 - lw, lw * 1.15, 53 + i * 11 + k); }
        else penLine(ctx, b.x0, b.y1 + lw * 1.6, b.x1, b.y1 + lw * 1.6, lw, 71 + i * 5 + k);
        if (k === 0 && x.note) notes.push({ text: x.note, b: b, word: 1 });
      });
    });
    layout(ctx, notes, w, size, lw);
    notes.forEach(function (n) { penText(ctx, n.text, n.x, n.b.y0 - lw * 1.2, n.sz, bg.css); });
    ctx.restore();
    // 근거 띠
    var y = topH + h;
    ctx.fillStyle = PAPER; ctx.fillRect(0, y, w, footH);
    ctx.fillStyle = INK; ctx.fillRect(0, y, w, Math.max(2, u * 0.35)); ctx.fillRect(0, y + u * 0.9, w, Math.max(1, u * 0.15));
    var x0 = u * 4;
    y += u * 5 + fs * 1.5;
    ctx.fillStyle = PEN; ctx.font = Math.round(fs * 1.75) + "px " + HAND;
    ctx.fillText(head, x0, y);
    y += fs * 0.8;
    ctx.fillStyle = INK; ctx.font = "600 " + fs + "px " + SANS;
    if (verdict) { y += lh * 0.9; ctx.fillText(fit(ctx, verdict, w - x0 * 2), x0, y); y += lh * 0.1; }
    if (agree) { y += lh * 0.9; ctx.font = "500 " + fs + "px " + SANS; ctx.fillText(fit(ctx, agree, w - x0 * 2), x0, y); y += lh * 0.1; }
    ctx.font = "700 " + fs + "px " + SANS;
    var nameW = Math.min(w * 0.24, Math.max.apply(null, rows.map(function (r) { return ctx.measureText(r.p.n).width; })));
    rows.forEach(function (r) {
      y += lh;
      ctx.font = "700 " + fs + "px " + SANS; ctx.fillStyle = INK;
      var nm = fit(ctx, r.p.n, nameW);
      ctx.fillText(nm, x0, y);
      var nx = x0 + nameW + fs * 0.7;
      ctx.font = "500 " + fs + "px " + SANS; ctx.fillStyle = r.kind === "diff" || r.kind === "snow" ? PEN : INK;
      var tag = r.p.a ? "AI " + r.p.a + "/" + T : "", tagW = 0;
      var tagFs = Math.round(fs * 0.9);   // 줄 글자보다 조금 작게: 휴대폰 화면에서도 읽히는 크기
      if (tag) { ctx.font = "500 " + tagFs + "px " + SANS; tagW = ctx.measureText(tag).width + fs * 0.8; ctx.font = "500 " + fs + "px " + SANS; }
      var room = w - nx - x0 - tagW, lw2 = ctx.measureText(r.line).width;
      if (lw2 > room) ctx.font = "500 " + Math.max(Math.round(fs * 0.8), Math.floor(fs * room / lw2)) + "px " + SANS;
      ctx.fillText(fit(ctx, r.line, room), nx, y);
      if (tag) { ctx.font = "500 " + tagFs + "px " + SANS; ctx.fillStyle = MUTED; ctx.textAlign = "right"; ctx.fillText(tag, w - x0, y); ctx.textAlign = "left"; }
    });
    if (m.rows.length > rows.length) { y += lh; ctx.fillStyle = MUTED; ctx.fillText("그 밖에 " + (m.rows.length - rows.length) + "곳", x0, y); }
    ctx.font = "500 " + small + "px " + SANS; ctx.fillStyle = MUTED;
    y += lh * 0.5;
    smallLines.forEach(function (t) { y += small * 1.6; ctx.fillText(t, x0, y); });
    return { head: head, verdict: verdict, agree: agree, top: top, topH: topH, wide: w / ch > 40, show: Math.round(w * 18 / ch) };   // wide: PC 화면 캡처처럼 글자에 견주어 폭이 넓은 그림. show: 캡처 글자가 본문 글자쯤으로 보이는 폭(넓은 화면에서 손글씨가 깨알이 되지 않게)
  }
  function wrapTo(ctx, text, max) {
    var out = [], cur = "";
    text.split(" ").forEach(function (wd) {
      var nx = cur ? cur + " " + wd : wd;
      if (cur && ctx.measureText(nx).width > max) { out.push(cur); cur = wd; } else cur = nx;
    });
    if (cur) out.push(cur);
    return out;
  }
  function fit(ctx, text, max) {
    if (ctx.measureText(text).width <= max) return text;
    var cps = Array.from(text);
    while (cps.length > 2 && ctx.measureText(cps.join("") + "…").width > max) cps.pop();
    return cps.join("") + "…";
  }

  // ------------------------------------------------ 한 번 돌리기
  // 글을 붙여 넣기 칸에 넣어 목록과 '내 달력에 담기'는 붙여 넣기와 똑같이 나오게 하고, 그림에는 빨간 펜을 댄다
  function run(src, doc, credit, listed) {
    var t = textOf(doc);
    if (t.text.replace(/\s/g, "").length < 4) { fig.hidden = true; say(N.empty.cap_text); return Promise.resolve(false); }
    if (textBtn) textBtn.hidden = false;
    if (!listed) {
      box.value = t.text; P.look();
      // 캡처에서 읽은 글에는 상태 표시줄이나 잘못 읽은 글자가 섞인다: 글에 날짜를 끼운 보기는 접고(고친 그림이 그 일을 한다), 읽은 글은 위 칸에서 고칠 수 있다
      var an = $("#ans-anno"); if (an) an.classList.add("fromcap");
    }  // 견본은 붙여 넣기 쪽이 이미 목록을 냈다: 다시 그리면 막 누르려던 '담기' 단추가 바뀐다
    var m = marksOf(t.text, t.at);
    if (!m.rows.length) { fig.hidden = true; say(W.fill(N.empty.cap_place, { n: D.places.length })); return Promise.resolve(false); }
    var cut = focus(src, doc, m);
    if (cut) { src = cut; t = textOf(doc); m = marksOf(t.text, t.at); }
    var roomy = !listed && spread(src, doc, m);   // 견본은 줄 사이를 넉넉히 그려 두었다
    if (roomy) { src = roomy; t = textOf(doc); m = marksOf(t.text, t.at); }
    return penFont(PEN_GLYPHS + (m.top ? m.top.line : "")).then(function () {
      var r = paint(src, doc, m, credit);
      fig.classList.toggle("wide", !!r.wide);
      canvas.style.maxWidth = r.wide ? "" : Math.max(420, r.show) + "px";
      canvas.setAttribute("aria-label", "빨간 펜으로 고친 캡처. " + (r.top ? r.top.why + ". " + r.top.line + ". " : "") + m.rows.slice(0, 12).map(function (x) { return x.p.n + " " + x.say + (x.p.a ? ", AI " + D.total + "곳 중 " + x.p.a + "곳 추천" : ""); }).join(". ") + (m.words.length ? ". " +
        m.words.map(function (x) { return Array.from(t.text).slice(x.span[0], x.span[1]).join("") + ({ same: "에 동그라미", diff: "에 줄, " + (x.note || "기록은 다른 철"), sight: "에 밑줄", snow: " 위에 " + x.note })[x.kind]; }).join(". ") : ""));
      cap.textContent = (r.top ? "맨 위의 “" + r.top.mark + "”는 " + r.top.why + "이라는 뜻입니다. " : "") + r.verdict + ". " + (r.agree ? "줄 끝의 AI n/" + D.total + "은 GenRank.com이 물은 AI " + D.total + "곳 중 그곳을 추천한 수입니다. " : "") + "빨간 날짜는 지난 10년 날씨 기록에서 좋은 날이 가장 많았던 주말이고, 동그라미는 AI가 말한 철이 기록과 같다는 표시, 줄을 그은 철은 기록과 다른 철입니다.";
      fig.hidden = false;
      saveBtn.textContent = saveBtn.getAttribute("data-label"); shareBtn.textContent = shareBtn.getAttribute("data-label");
      if (pinBtn) {
        pinTo = document.querySelector("#ans-msg button:not([disabled])") || document.querySelector("#ans-list .cact button:not([disabled])");
        pinBtn.hidden = !pinTo; pinBtn.disabled = false; pinBtn.textContent = "날짜를 내 달력에 담기";
      }
      say("캡처에서 여행지 " + m.rows.length + "곳을 읽어 빨간 펜으로 적었습니다.", true);
      fig.scrollIntoView({ behavior: "smooth", block: "nearest" });
      return true;
    });
  }

  // ------------------------------------------------ 내 캡처
  function draw(img) {
    var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, k = w * h > MAX_PIX ? Math.sqrt(MAX_PIX / (w * h)) : w < MIN_W ? Math.min(2, MIN_W / w) : 1;
    var c = document.createElement("canvas");
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    var ctx = c.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c;
  }
  function open(file) {
    return new Promise(function (ok, fail) {
      if (!file || !/^image\//.test(file.type || "image/png")) { fail(new Error("type")); return; }
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); ok(img); };
      img.onerror = function () { URL.revokeObjectURL(url); fail(new Error("image")); };
      img.src = url;
    });
  }
  function read(file) {
    var src = null;
    if (zone.tagName === "DETAILS") zone.open = true; // 접어 둔 채로 캡처를 붙이거나 끌어다 놓아도 결과가 보이게
    busy(true);
    fig.hidden = true;
    say(N.slow.cap_open);
    return open(file).then(function (img) {
      src = draw(img);
      say(workerP ? N.slow.cap_read : N.slow.cap_load);
      slowTimer = setTimeout(function () { msg.textContent = N.slow.cap_long; }, 20000);
      return reader();
    }, function () { throw new Error("image"); }).then(function (wk) {
      if (msg.textContent === N.slow.cap_load) msg.textContent = N.slow.cap_read;
      return wk.recognize(src, {}, { blocks: true });
    }).then(function (r) {
      clearTimeout(slowTimer);
      var doc = docFromOcr(r.data);
      mend(doc);
      return run(src, doc, "글자는 이 기기 안에서만 읽었습니다");
    }).catch(function (err) {
      say(err && err.message === "image" ? N.error.cap_image : err && err.message === "type" ? N.error.cap_image : N.error.cap_load);
    }).then(function () { busy(false); fileIn.value = ""; });
  }
  W.capRead = read;
  goBtn.addEventListener("click", function () { fileIn.click(); });
  fileIn.addEventListener("change", function () { if (fileIn.files && fileIn.files[0]) read(fileIn.files[0]); });
  // 캡처를 복사해 두었다면 붙여 넣어도 된다 (칸 안에서든 밖에서든). 글을 붙이면 붙여 넣기 쪽이 받는다
  document.addEventListener("paste", function (ev) {
    var items = (ev.clipboardData && ev.clipboardData.items) || [];
    for (var i = 0; i < items.length; i++) {
      if (items[i].kind === "file" && /^image\//.test(items[i].type)) { ev.preventDefault(); read(items[i].getAsFile()); return; }
    }
  });
  zone.addEventListener("dragover", function (ev) { ev.preventDefault(); zone.classList.add("over"); });
  zone.addEventListener("dragleave", function () { zone.classList.remove("over"); });
  zone.addEventListener("drop", function (ev) {
    ev.preventDefault(); zone.classList.remove("over");
    var f = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
    if (f) read(f);
  });
  // PC(넓은 화면에 마우스)에서는 칸의 안내 글을 끌어다 놓기와 Ctrl+V로 바꾼다. 휴대폰은 첫 HTML의 글 그대로
  if (window.matchMedia && window.matchMedia("(min-width:601px) and (pointer:fine)").matches) {
    box.placeholder = "AI 답 캡처를 여기에 끌어다 놓거나 Ctrl+V로 붙이세요. 글로 붙여 넣어도 됩니다…";
  }
  // 글로 쓰면 '제철 주말 찾기' 단추가 나온다 (붙여 넣으면 단추 없이 바로 찾는다)
  // 글로 붙여 넣는 사람에게만 '제철 주말 찾기' 단추를 보인다 (한 번 보이면 칸을 비워도 남아, 빈 칸으로 누르면 안내가 나온다)
  if (textBtn) box.addEventListener("input", function () { if (box.value.trim()) textBtn.hidden = false; });

  // ------------------------------------------------ 견본: GenRank.com 이 받은 실제 AI 답을 캡처처럼 그려 같은 펜으로 고친다 (글자 자리를 알고 그리므로 바로 나온다)
  // bare: 질문 말풍선 없이 (첫 화면의 견본 답안지는 답만 보인다)
  function sample(x, bare) {
    var w = 780, pad = 36, fs = 31, lh = 66, c = document.createElement("canvas"), ctx = c.getContext("2d"), lines = [], y = 0;
    function wrap(text, font, max) {
      ctx.font = font;
      var out = [];
      text.split("\n").forEach(function (para) {
        var cur = "", words = para.split(/(\s+)/);
        words.forEach(function (wd) {
          if (ctx.measureText(cur + wd).width <= max) { cur += wd; return; }
          if (cur.trim()) { out.push({ t: cur.replace(/\s+$/, ""), full: true }); cur = ""; }
          wd = wd.replace(/^\s+/, "");
          Array.from(wd).forEach(function (ch) {
            if (ctx.measureText(cur + ch).width > max) { out.push({ t: cur, full: true }); cur = ""; }
            cur += ch;
          });
        });
        out.push({ t: cur.replace(/\s+$/, ""), full: false });
      });
      return out.filter(function (l, i, a) { return l.t || (i && a[i - 1].t); });
    }
    var bodyFont = "400 " + fs + "px " + SANS, body = wrap(x.t, bodyFont, w - pad * 2), q = wrap(x.q || "국내 여행지 추천해 줘", "400 27px " + SANS, w * 0.62);
    var qh = bare ? 0 : q.length * 40 + 30, h = 96 + 28 + qh + 34 + body.length * lh + 40;
    c.width = w; c.height = h;
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#111111"; ctx.font = "700 30px " + SANS; ctx.textBaseline = "alphabetic";
    ctx.fillText(x.m, pad, 60);
    ctx.fillStyle = "#e6e6e6"; ctx.fillRect(0, 95, w, 1);
    var qw = 0;
    ctx.font = "400 27px " + SANS;
    q.forEach(function (l) { qw = Math.max(qw, ctx.measureText(l.t).width); });
    var bx = w - pad - qw - 44, by = 96 + 28;
    if (!bare) {
      ctx.fillStyle = "#f0f0f0";
      if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(bx, by, qw + 44, qh, 26); ctx.fill(); } else ctx.fillRect(bx, by, qw + 44, qh);
      q.forEach(function (l, i) { ctx.fillStyle = "#111111"; ctx.fillText(l.t, bx + 22, by + 44 + i * 40); });
    }
    ctx.fillStyle = "#111111";
    y = by + qh + 34;
    ctx.font = bodyFont;
    body.forEach(function (l, i) {
      var base = y + i * lh + fs, x = pad, chars = [];
      Array.from(l.t).forEach(function (ch) {
        var cw = ctx.measureText(ch).width;
        if (/\s/.test(ch)) chars.push({ ch: " " }); else { ctx.fillText(ch, x, base); chars.push({ ch: ch, x0: x, y0: base - fs * 0.86, x1: x + cw, y1: base + fs * 0.1 }); }
        x += cw;
      });
      if (chars.length) lines.push({ chars: chars, full: l.full });
      else if (lines.length) lines[lines.length - 1].full = false;
    });
    return { src: c, doc: { lines: lines } };
  }
  var exBtn = $("#ans-ex");
  if (exBtn) exBtn.addEventListener("click", function () {
    var x = W.lastEx;
    if (!x) return;
    var note = msg.previousElementSibling;  // 붙여 넣기 쪽 알림(어느 AI의 답인지)은 그대로 둔다
    penFont(x.t + x.m + (x.q || "")).then(function () {
      var s = sample(x), keep = note && note.id === "ans-msg" ? note.textContent : "";
      W.askCtx = x.q || "";  // 견본 그림의 글에는 질문이 없다: 겨울 산행을 물은 답인지 따로 알린다 (calendar.js winterTalk)
      run(s.src, s.doc, "견본: " + x.m + "의 답(GenRank.com " + D.weekShort + ")을 캡처처럼 그린 그림", true).then(function (ok) {
        W.askCtx = "";
        if (ok) say("견본입니다. " + x.m + "의 실제 답을 캡처처럼 그려 빨간 펜으로 적었습니다. 내 캡처는 ‘캡처 올리기’로 올리세요.", true);
        if (keep && note.textContent.indexOf("답에서 가져온 문장") < 0) note.insertBefore(document.createTextNode(x.m + " 답에서 가져온 문장입니다 (질문: “" + x.q + "”). "), note.firstChild);
      });
    });
  });

  // ------------------------------------------------ 첫 화면의 견본 답안지
  // 단추를 누르기 전에, 이번 주 실제 AI 답 하나를 위와 같은 규칙·같은 펜으로 고친 그림의 윗부분(총평 띠와 답의 앞 몇 줄)을 보여 준다.
  // 자리는 첫 HTML의 canvas 크기로 미리 잡혀 있어 그림이 들어와도 아래 글이 밀리지 않는다. 내 결과가 나오면 접힌다 (calendar.js look)
  var pvFig = $("#sample"), pvCanvas = $("#sample-canvas"), PV_LINES = 4;
  function preview() {
    var x = D.ex;
    if (!pvFig || !pvCanvas) return;
    if (!x) { pvFig.hidden = true; return; }
    // 답의 글자는 본문 글꼴로 그린다: 그 글자 조각이 올 때까지만 기다린다 (손글씨 글꼴은 아래에서, 쓸 글자만)
    var wait = new Promise(function (ok) { setTimeout(ok, 2500); });
    var body = document.fonts && document.fonts.load
      ? Promise.all([document.fonts.load('400 31px "Pretendard Variable"', x.t), document.fonts.load('700 30px "Pretendard Variable"', x.m)]).catch(function () { /* 기기 글꼴로 */ })
      : Promise.resolve();
    Promise.race([wait, body]).then(function () {
      var s = sample(x, true), t = textOf(s.doc);
      W.askCtx = x.q || "";   // 견본 그림의 글에는 질문이 없다 (위 '견본'과 같다)
      var m = marksOf(t.text, t.at);
      W.askCtx = "";
      if (!m.rows.length || !m.top) { pvFig.hidden = true; return; }
      return penFont(PEN_GLYPHS + m.top.line).then(function () {
        var off = document.createElement("canvas"), r = paint(s.src, s.doc, m, "", off);
        // 답이 길면 앞의 몇 줄까지만: 줄과 줄 사이에서 자른다 (한 줄만 남기고 자르지는 않는다)
        var lines = s.doc.lines, n = lines.length > PV_LINES + 1 ? PV_LINES : lines.length, y1 = 0;
        lines[n - 1].chars.forEach(function (c) { if (c.y1 > y1) y1 = c.y1; });
        var cut = Math.min(s.src.height, Math.round(y1 + 26));
        pvCanvas.width = off.width; pvCanvas.height = r.topH + cut;
        pvCanvas.getContext("2d").drawImage(off, 0, 0);
        pvCanvas.setAttribute("aria-label", "고친 답안지: " + x.m + "의 이번 주 답을 캡처처럼 그려 빨간 펜으로 고친 그림. 맨 위에 “" + r.top.mark + "”(" + r.top.why + ")와 “" + r.top.line + "”. " +
          m.rows.slice(0, 6).map(function (q) { return q.p.n + " 위에 " + q.note; }).join(", "));
        pvFig.setAttribute("data-ready", r.top.mark);
      });
    }).catch(function () { pvFig.hidden = true; });
  }
  if (pvFig && pvCanvas && !pvFig.hidden) {
    // 그리기 전의 빈 자리에는 종이 바탕과 한 줄 안내
    var pctx = pvCanvas.getContext("2d");
    pctx.fillStyle = PAPER; pctx.fillRect(0, 0, pvCanvas.width, pvCanvas.height);
    pctx.fillStyle = MUTED; pctx.font = "500 30px " + SANS; pctx.textAlign = "center";
    pctx.fillText("고친 답안지를 그리는 중…", pvCanvas.width / 2, pvCanvas.height / 2);
    preview();
  }

  // ------------------------------------------------ 저장 · 보내기
  function blob() { return new Promise(function (ok) { canvas.toBlob(ok, "image/png"); }); }
  [saveBtn, shareBtn].forEach(function (b) { b.setAttribute("data-label", b.textContent); });
  saveBtn.addEventListener("click", function () {
    blob().then(function (b) {
      if (!b) { saveBtn.textContent = N.error.cap_save; return; }
      var a = document.createElement("a"), url = URL.createObjectURL(b);
      a.href = url; a.download = "ai-answer-red-pen.png";
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      saveBtn.textContent = "저장했어요";
    });
  });
  var canShare = false;
  try { canShare = !!(navigator.canShare && navigator.canShare({ files: [new File([""], "a.png", { type: "image/png" })] })); } catch (err) { canShare = false; }
  shareBtn.hidden = !canShare;
  shareBtn.addEventListener("click", function () {
    blob().then(function (b) {
      if (!b) { shareBtn.textContent = N.error.cap_save; return; }
      var f = new File([b], "ai-answer-red-pen.png", { type: "image/png" });
      return navigator.share({ files: [f], text: "AI가 추천한 여행지에 갈 날짜를 적었어요 (지난 10년 날씨 기록) " + location.origin + location.pathname })
        .then(function () { shareBtn.textContent = "보냈어요"; }, function (err) { if (!err || err.name !== "AbortError") shareBtn.textContent = N.error.cap_save; });
    });
  });
})();
