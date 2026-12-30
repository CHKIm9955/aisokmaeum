// 여행 달력과 'AI 답 붙여 넣기'.
//  1. 붙여 넣은 AI 답에서 여행지 이름을 찾아, 저마다 제철 주말(지난 10년 기록에서 좋은 날이 가장 많았던 주말)을 붙인다. 글은 이 화면 밖으로 나가지 않는다.
//  2. 열두 달에 한 곳씩 꽂은 달력을 만들고, 바꾸고, 캘린더 파일(.ics)로 내려받고, 링크로 보낸다.
// 고르는 규칙은 scripts/yearplan.py 와 같다. 계산에 쓰는 비율은 빌드할 때 HTML(#data)에 들어 있어 서버를 부르지 않는다.
// 화면에서 알리는 것: 빈 칸으로 누름 · 아는 여행지가 없음 · 그 달에 제철인 곳이 없음 · 받은 달력을 못 읽음 · 이 기기에 저장할 수 없음
(function () {
  "use strict";
  var W = window.WD;
  if (!W) return;
  var $ = W.$, $$ = W.$$, el = W.el, N = W.N;
  var KEY = "weekend-cal";
  var store = read();

  function read() {
    try {
      var o = JSON.parse(localStorage.getItem(KEY) || "{}") || {};
      return { pin: Array.isArray(o.pin) ? o.pin : [], skip: o.skip && typeof o.skip === "object" ? o.skip : {}, range: o.range };
    } catch (err) { return { pin: [], skip: {} }; }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(store)); return true; } catch (err) { return false; }
  }
  // 내 달력에 담기: 같은 곳·같은 주말은 한 번만
  function pin(slug, iso, kind) {
    store = read();
    if (!store.pin.some(function (x) { return x.s === slug && x.d === iso; })) store.pin.push({ s: slug, d: iso, k: kind });
    store.pin = store.pin.slice(-40);
    return save();
  }

  // 장소 페이지의 담기 버튼
  $$('button[data-act="pin"]').forEach(function (b) {
    b.addEventListener("click", function () {
      if (b.classList.contains("on")) { location.href = "../index.html#cal"; return; }
      var ok = pin(b.dataset.slug, b.dataset.date, b.dataset.kind);
      b.textContent = ok ? "담았어요. 내 달력 보기" : N.error.storage;
      b.classList.toggle("on", ok);
      b.disabled = !ok;
    });
  });

  var D = W.D;
  if (!D || !$("#months")) return;

  // ------------------------------------------------ 접어 둔 구획
  // 첫 화면은 붙여 넣기 칸과 근거만 펼쳐 두고, 나머지 구획은 제목과 한 줄 요약만 보이게 접어 둔다 (<details class="fold">).
  // 주소의 #이름이나 화면 안 링크가 접힌 구획(이나 그 안)을 가리키면 펼친 다음 그 자리로 간다. 받은 달력(?cal=)도 펼쳐서 보여 준다
  function unfold(node) {
    for (var d = node && node.closest("details"); d; d = d.parentElement && d.parentElement.closest("details")) d.open = true;
  }
  function targetOf(hash) {
    try { return hash.length > 1 ? document.getElementById(decodeURIComponent(hash.slice(1))) : null; } catch (err) { return null; }
  }
  function goHash() {
    var t = targetOf(location.hash);
    if (!t) return;
    unfold(t);
    t.scrollIntoView({ block: "start" });
  }
  window.addEventListener("hashchange", goHash);
  document.addEventListener("click", function (ev) {
    var a = ev.target.closest && ev.target.closest('a[href*="#"]');
    if (!a || a.origin !== location.origin || home(a.pathname) !== home(location.pathname)) return;
    var t = targetOf(a.hash);
    if (!t) return;
    unfold(t);
    if (a.pathname !== location.pathname) {  // 메뉴의 index.html#cal: 같은 쪽이니 새로 받지 않고 그 자리로 간다
      ev.preventDefault();
      try { history.pushState(null, "", a.hash); } catch (err) { /* file:// 등 */ }
      t.scrollIntoView({ block: "start" });
    }
  });
  function home(path) { return path.replace(/index\.html$/, ""); }
  W.unfold = unfold;
  var BY = W.BY, WINTER = [12, 1, 2];
  var SATS = [];
  for (var w0 = 1; w0 <= 52; w0++) SATS.push(W.addDays(D.satISO, 7 * w0));

  // ------------------------------------------------ 규칙 (yearplan.py)
  D.places.forEach(function (p) {
    if (!p.y) return;
    p.Y = W.pcts(p.y); p.top = Math.max.apply(null, p.Y);
    if (p.ys) { p.YS = W.pcts(p.ys); p.stop = Math.max.apply(null, p.YS); }
  });
  function months() {
    var out = [], by = {};
    SATS.forEach(function (iso, i) {
      var k = iso.slice(0, 7);
      if (!by[k]) { by[k] = { key: k, m: +iso.slice(5, 7), idx: [] }; out.push(by[k]); }
      by[k].idx.push(i);
    });
    return out.slice(0, 12);
  }
  var MONTHS = months();
  function bestIn(arr, idx) {
    var b = idx[0];
    idx.forEach(function (i) { if (arr[i] > arr[b]) b = i; });
    return b;
  }
  function option(p, mo) {
    if (!p.Y || p.a < 2) return null;
    var i = bestIn(p.Y, mo.idx), v = p.Y[i];
    if (v >= 50 && v >= 0.85 * p.top) return { p: p, k: p.yk, i: i, v: v };
    if (p.YS && WINTER.indexOf(mo.m) >= 0) {
      i = bestIn(p.YS, mo.idx); v = p.YS[i];
      if (v >= 15 && v >= 0.75 * p.stop) return { p: p, k: "snow", i: i, v: v };
    }
    return null;
  }
  // mine: 내가 담은 곳. 담은 달은 비워 두고, 담은 곳은 다른 달에 또 넣지 않는다
  function autoPlan(range, mine) {
    var o = W.originCoord(), lim = D.ranges[range];
    var rows = [];
    D.places.forEach(function (p) {
      var d = p.la == null ? 1e9 : W.km(o, [p.la, p.lo]);
      if (d <= lim) rows.push({ p: p, d: d });
    });
    var cands = MONTHS.map(function (mo) {
      return rows.map(function (r) { var c = option(r.p, mo); if (c) c.d = r.d; return c; }).filter(Boolean)
        .sort(function (a, b) { return b.p.a - a.p.a || b.v - a.v || Math.round(a.d) - Math.round(b.d); });
    });
    var chosen = MONTHS.map(function () { return null; }), used = {}, taken = {};
    (mine || []).forEach(function (c) {
      used[W.base(c.p.n)] = 1;
      MONTHS.forEach(function (mo, k) { if (mo.idx.indexOf(c.i) >= 0) taken[k] = 1; });
    });
    MONTHS.map(function (_, k) { return k; })
      .sort(function (a, b) { return cands[a].length - cands[b].length || a - b; })
      .forEach(function (k) {
        if (taken[k]) return;
        var near = [chosen[k - 1], chosen[k + 1]].filter(Boolean).map(function (c) { return c.k; });
        var same = function (c) { return near.indexOf(c.k) >= 0 ? 1 : 0; };  // 옆 달과 같은 종류인가
        var score = function (c) { return c.p.a - same(c); };
        var free = cands[k].filter(function (c) { return !used[W.base(c.p.n)]; });
        if (!free.length) return;
        var best = free.reduce(function (a, b) {
          var s = score(b) - score(a) || same(a) - same(b) || b.v - a.v || Math.round(a.d) - Math.round(b.d);
          return s > 0 ? b : a;
        });
        chosen[k] = best;
        used[W.base(best.p.n)] = 1;
      });
    // '다른 곳'을 누른 만큼 그 달의 다음 후보로 (다른 달에 이미 있는 곳은 건너뛴다)
    MONTHS.forEach(function (mo, k) {
      var n = store.skip[mo.key] || 0;
      if (!n || !chosen[k]) return;
      var others = {};
      (mine || []).forEach(function (c) { others[W.base(c.p.n)] = 1; });
      chosen.forEach(function (c, j) { if (c && j !== k) others[W.base(c.p.n)] = 1; });
      var first = chosen[k];
      var list = [first].concat(cands[k].filter(function (c) { return c.p !== first.p && !others[W.base(c.p.n)]; }));
      chosen[k] = list[n % list.length];
    });
    // 달마다 바꿀 수 있는 후보 수 ('다른 곳' 버튼은 둘 이상일 때만)
    var count = cands.map(function (list, k) {
      var others = {};
      (mine || []).forEach(function (c) { others[W.base(c.p.n)] = 1; });
      chosen.forEach(function (c, j) { if (c && j !== k) others[W.base(c.p.n)] = 1; });
      return list.filter(function (c) { return !others[W.base(c.p.n)]; }).length;
    });
    return { chosen: chosen, count: count };
  }

  // ------------------------------------------------ 그리기 (build.py cal_row, year_strip 과 같은 모양)
  function level(v) { return v < 10 ? 0 : v < 30 ? 1 : v < 50 ? 2 : v < 70 ? 3 : 4; }
  function stripEl(arr, pick, snow) {
    var top = Math.max.apply(null, arr) || 1, s = el("span", "yr" + (snow ? " snow" : "")), last = null, cell;
    s.setAttribute("aria-hidden", "true");
    arr.forEach(function (v) {  // 같은 단계가 이어지면 한 칸으로 넓힌다
      var lv = level(snow ? v * 85 / top : v);
      if (lv === last) { cell.style.flex = String(+cell.style.flexGrow + 1); return; }
      cell = el("i", "l" + lv); cell.style.flex = "1"; last = lv;
      s.appendChild(cell);
    });
    var mark = el("b");
    mark.style.left = (pick * 100 / arr.length).toFixed(1) + "%";
    s.appendChild(mark);
    return s;
  }
  function why(k, v) { return "지난 10년 이 무렵, " + D.words[k] + " " + v + "%"; }
  // 그 주말이 2027년 연휴에 걸리면 날짜 옆에 연휴 이름을 붙인다 (build.py holiday_tag 와 같은 모양, 자료는 #data 의 hol)
  function holidayTag(node, iso) {
    if (!D.hol || !D.hol[iso]) return;
    node.appendChild(document.createTextNode(" "));
    node.appendChild(el("span", "hd", D.hol[iso]));
  }
  function thumbEl(p) {
    var th = el("a", "thumb" + (p.ph ? "" : " none"));
    th.href = p.u; th.tabIndex = -1; th.setAttribute("aria-hidden", "true");
    if (!p.ph) { th.appendChild(el("span", "", p.n.slice(0, 1))); return th; }
    th.title = p.ph.c;
    var img = el("img");
    img.src = p.ph.s; img.width = 96; img.height = 72; img.alt = ""; img.loading = "lazy"; img.decoding = "async";
    th.appendChild(img);
    return th;
  }
  function smallBtn(text, fn) {
    var b = el("button", "", text);
    b.type = "button";
    b.addEventListener("click", fn);
    return b;
  }
  function entryEl(c, o, tools) {
    var frag = document.createDocumentFragment(), p = c.p;
    frag.appendChild(thumbEl(p));
    var cb = el("div", "cb"), ct = el("p", "ct"), a = el("a", "pname", p.n);
    a.href = p.u;
    ct.appendChild(a); ct.appendChild(document.createTextNode(" ")); ct.appendChild(el("span", "cd", W.wk(SATS[c.i] || c.iso)));
    holidayTag(ct, SATS[c.i]);
    cb.appendChild(ct);
    cb.appendChild(el("p", "cwhy", why(c.k, c.v)));
    cb.appendChild(stripEl(c.k === "snow" ? p.YS : p.Y, c.i, c.k === "snow"));
    var cm = el("p", "cmeta", "AI " + p.a + "/" + D.total + " 추천 · " + Math.round(W.km(o, [p.la, p.lo])) + "km · ");
    var src = el("a", "src", "GenRank.com " + D.weekShort);
    src.href = "https://www.genrank.com/ko-kr/e/" + encodeURIComponent(p.s); src.rel = "noopener";
    cm.appendChild(src);
    cb.appendChild(cm);
    if (tools) cb.appendChild(tools);
    frag.appendChild(cb);
    return frag;
  }
  // 담아 둔 것 → 그릴 수 있는 모양. 지난 주말이거나 이번 주 자료에 없는 곳은 뺀다
  function fromPin(x) {
    var p = BY[x.s], i = SATS.indexOf(x.d);
    if (!p || !p.Y || i < 0) return null;
    var snow = x.k === "snow" && p.YS;
    return { p: p, i: i, k: snow ? "snow" : p.yk, v: (snow ? p.YS : p.Y)[i], pin: x };
  }

  var shown = [], shared = null;
  if (W.sharedCal) {
    shared = W.sharedCal.split(",").map(function (s) {
      var a = s.split("~"), slug = a[0];
      try { slug = decodeURIComponent(a[0]); } catch (err) { /* 잘린 주소 */ }
      return fromPin({ s: slug, d: a[1], k: a[2] });
    }).filter(Boolean);
    if (!shared.length) {
      shared = null; W.sharedCal = null;
      note(N.error.shared_cal);
    }
  }
  function note(text, btn) {
    var n = $("#cal-msg");
    n.textContent = text || "";
    if (btn) { n.appendChild(document.createTextNode(" ")); n.appendChild(btn); }
  }

  var rangeSel = $("#crange"), originSel = $("#corigin");
  if (store.range && D.ranges[store.range]) rangeSel.value = store.range;
  function syncOrigin() {
    if (W.S.origin === "내 위치" && !$("option[value='내 위치']", originSel)) {
      var o = el("option", "", "내 위치"); o.value = "내 위치"; originSel.insertBefore(o, originSel.firstChild);
    }
    originSel.value = W.S.origin;
  }

  function render() {
    var o = W.originCoord(), ol = $("#months");
    var mine = shared || store.pin.map(fromPin).filter(Boolean);
    var auto = shared ? null : autoPlan(rangeSel.value, mine);
    shown = [];
    ol.textContent = "";
    MONTHS.forEach(function (mo, k) {
      var li = el("li", "cm"), num = el("b", "mo", String(mo.m));
      li.setAttribute("data-m", mo.key);
      num.appendChild(el("small", "", "월"));
      li.appendChild(num);
      var here = mine.filter(function (c) { return mo.idx.indexOf(c.i) >= 0; }).sort(function (a, b) { return a.i - b.i; });
      if (!here.length && auto && auto.chosen[k]) here = [auto.chosen[k]];
      here.forEach(function (c, j) {
        shown.push(c);
        var tools = el("p", "cact");
        if (shared) tools = null;
        else if (c.pin) {
          tools.appendChild(el("span", "mine", "내가 담은 곳"));
          tools.appendChild(smallBtn("빼기", function () {
            store.pin = store.pin.filter(function (x) { return x !== c.pin; });
            save(); render();
          }));
        } else {
          if (auto.count[k] > 1) tools.appendChild(smallBtn("다른 곳", function () {
            store.skip[mo.key] = (store.skip[mo.key] || 0) + 1;
            save(); render();
            var b = $('#months [data-m="' + mo.key + '"] button');
            if (b) b.focus({ preventScroll: true });
          }));
          var all = el("a", "", mo.m + "월에 좋은 곳 전체");
          all.href = "m/" + mo.m + ".html";
          tools.appendChild(all);
        }
        if (j) li.appendChild(el("span", "mo", ""));
        li.appendChild(entryEl(c, o, tools));
      });
      if (!here.length) {
        var cb = el("div", "cb"), pp = el("p", "cwhy", shared ? N.empty.shared_month : W.fill(N.empty.month, { m: mo.m }) + " ");
        if (!shared) {
          var more = el("a", "", mo.m + "월에 좋은 곳 전체 보기");
          more.href = "m/" + mo.m + ".html";
          pp.appendChild(more);
        }
        cb.appendChild(pp);
        li.appendChild(cb);
      }
      ol.appendChild(li);
    });
    $("#cal-ics").textContent = shown.length + "곳을 내 캘린더에 넣기";
    $("#cal-ics").disabled = $("#cal-share").disabled = !shown.length;
    $("#cal-reset").hidden = !shared && !store.pin.length && !Object.keys(store.skip).length;
    $("#cal-reset").textContent = shared ? "내 달력 만들기" : "처음 달력으로 되돌리기";
  }

  function events() {
    var stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z", out = [];
    shown.forEach(function (c) {
      var sat = SATS[c.i], url = W.absUrl(c.p.u);
      out.push("BEGIN:VEVENT", "UID:" + sat + "-" + encodeURIComponent(c.p.s) + "@ai-weekend", "DTSTAMP:" + stamp,
        "DTSTART;VALUE=DATE:" + sat.replace(/-/g, ""), "DTEND;VALUE=DATE:" + W.addDays(sat, 2).replace(/-/g, ""),
        "SUMMARY:" + W.esc(c.p.n + (c.k === "snow" ? " 눈꽃" : "") + " (제철 주말)"),
        "DESCRIPTION:" + W.esc(why(c.k, c.v) + "\n떠나기 전에 실제 예보 보기: " + url), "URL:" + url,
        "BEGIN:VALARM", "TRIGGER:-PT4H", "ACTION:DISPLAY", "DESCRIPTION:" + W.esc(c.p.n + ": 이번 주말 예보 확인"), "END:VALARM", "END:VEVENT");
    });
    return out;
  }
  $("#cal-ics").addEventListener("click", function () { W.download("my-year.ics", W.icsText(events())); });
  $("#cal-share").addEventListener("click", function () {
    var u = new URL(location.href.split(/[?#]/)[0]);
    u.searchParams.set("cal", shown.map(function (c) {  // 이름에 쉼표나 물결표가 있어도 깨지지 않게 이름만 한 번 더 감싼다
      return encodeURIComponent(c.p.s).replace(/~/g, "%7E") + "~" + SATS[c.i] + (c.k === "snow" ? "~snow" : "");
    }).join(","));
    if (W.S.origin !== "내 위치") u.searchParams.set("from", W.S.origin);
    W.share(D.calName + "\n" + shown.map(function (c) { return W.wk(SATS[c.i]) + " " + c.p.n; }).join("\n"), u.href + "#cal", $("#cal-share"));
  });
  $("#cal-reset").addEventListener("click", function () {
    var before = JSON.stringify(store), wasShared = shared;
    if (shared) { shared = null; W.sharedCal = null; note(""); W.setOrigin(W.S.origin); return; }
    store.pin = []; store.skip = {};
    save(); render();
    note("처음 달력으로 되돌렸어요.", smallBtn("되돌리기 취소", function () { store = JSON.parse(before); shared = wasShared; save(); render(); note(""); }));
  });
  originSel.addEventListener("change", function () { W.setOrigin(originSel.value); });
  document.addEventListener("originchange", function () { syncOrigin(); render(); });
  document.addEventListener("pinchange", function () { store = read(); if (!shared) render(); });  // 듣기 줄이 담은 주말을 새로고침 없이 달력에
  rangeSel.addEventListener("change", function () { store.range = rangeSel.value; save(); render(); });
  if (shared) note("받은 달력을 보고 있습니다. 내가 만든 달력은 그대로 있습니다.");
  syncOrigin();
  render();

  // ------------------------------------------------ AI 답 붙여 넣기
  var REGION = /^(서울|부산|인천|대구|대전|광주|울산|세종|제주도?|강원도?|경기도?|경주|전주|여수|통영|강릉|속초|안동|목포|순천|남해|거제|포항|춘천|공주|부여|단양|양양|태안|서귀포|충북|충남|전북|전남|경북|경남)\s+/;
  var AFTER = /[은는이가을를도에의와과로만랑,]/;  // 두 글자 이름 뒤에 올 수 있는 조사
  var AFTER2 = /^(까지|부터|처럼|보다|하고|으로|라면)/;  // 두 글자 조사 ('우도까지', '부산으로')
  var REGION_HEAD = new RegExp(REGION.source.replace(/\\s\+$/, ""));  // 띄어쓰기 없이 시작만 본다: '(서울/경기)', '(제주도)'
  var TAIL = /\s*(해수욕장|해변|국립공원|도립공원|군립공원)$/;  // '해운대 해수욕장'은 '해운대', '설악산국립공원'은 '설악산'이라고도 부른다
  var TAILS = ["해수욕장", "해변", "국립공원", "도립공원", "군립공원"];
  var VAGUE = /^(해수욕장|해변|한옥마을|역사유적지구|아쿠아리움|피크닉|후원|강원도|송도)$/;  // 지역 이름이나 괄호를 떼고 남은 말이 이러면 어느 곳인지 알 수 없다 ('속초 해수욕장'의 '해수욕장')
  var CITY = ["특별자치도", "특별자치시", "광역시", "특별시", "시", "군"];  // '강릉시', '부산광역시', '제주특별자치도'. 이름에 바로 붙어 있고 거기서 낱말이 끝날 때만
  function aliases() {
    var out = [];
    D.places.forEach(function (p) {
      var names = [p.n], own = p.n.replace(/\s+/g, "");
      [function (n) { return n.replace(/\s*\(.*?\)/g, "").trim(); }, function (n) { return n.replace(REGION, ""); },
        function (n) { return n.replace(TAIL, ""); }].forEach(function (cut) {
        names.slice().forEach(function (n) { var m = cut(n); if (names.indexOf(m) < 0) names.push(m); });
      });
      if (p.n === "제주") names.push("제주도");  // AI 답은 대개 '제주도'라고 쓴다. '제주(제철…)도'로 끊기지 않게 한 이름으로 읽는다
      if (p.n === "N서울타워") names.push("남산타워", "서울타워", "남산서울타워");
      var area = p.n.match(/^(\S+) 역사유적지구$/);  // '경주 역사유적지구'는 AI 답에서 그냥 '경주'다
      if (area) names.push(area[1]);
      // '강원 속초해수욕장'에서 꼬리를 떼면 '강원 속초'인데, 그 말은 해수욕장이 아니라 속초다: 지역 이름만 남은 별명은 버린다
      names = names.filter(function (n) { var rest = n.replace(REGION, ""); return n === p.n || rest === n || !REGION.test(rest + " "); });
      // '인천 (소야도)', '제주 (우도)': 앞이 시·도 이름이고 괄호 안이 그곳의 이름이면 '인천'이 아니라 '소야도'로 읽는다 ('남해 (섬)'의 괄호는 설명이라 그대로)
      var par = p.n.match(/^(\S+)\s*\(([^()]+)\)$/);
      if (par && (par[1] + " ").replace(REGION, "") === "" && !/^(섬|지역|장소)$/.test(par[2])) {
        names = names.filter(function (n) { return n === p.n || n.replace(/\s+/g, "") !== par[1]; });
        names.push(par[2]);
      }
      names.map(function (n) { return n.replace(/\s+/g, ""); })
        .filter(function (n, i, a) { return n.length >= 2 && a.indexOf(n) === i && (n === own || !VAGUE.test(n)); })
        .forEach(function (n) { out.push({ n: n, p: p, own: n === own ? 1 : 0 }); });
    });
    // 긴 이름부터 (성산일출봉을 성산으로 읽지 않게), 같은 이름이면 추천이 많은 곳, 그것도 같으면 그 이름이 제 이름인 곳('속초'는 속초 해수욕장이 아니라 속초)
    return out.sort(function (a, b) { return b.n.length - a.n.length || b.p.a - a.p.a || b.own - a.own; });
  }
  // 이름 뒤에 이어진 꼬리의 길이: '경포 해변', '설악산 국립공원', '강릉시'도 그 이름으로 읽고 날짜는 꼬리 뒤에 끼운다 (없으면 0)
  function tailLen(flat, at, nx) {
    for (var t = 0; t < TAILS.length; t++) if (flat.substr(nx, TAILS[t].length) === TAILS[t]) return TAILS[t].length;
    if (nx >= flat.length || at[nx] !== at[nx - 1] + 1) return 0;
    for (var c = 0; c < CITY.length; c++) {
      var end = nx + CITY[c].length;
      if (flat.substr(nx, CITY[c].length) !== CITY[c]) continue;
      var after = end < flat.length && at[end] === at[end - 1] + 1 ? flat[end] : "";
      if (!/[가-힣]/.test(after) || AFTER.test(after)) return CITY[c].length;
    }
    return 0;
  }
  var NAMES = null;
  // 글에서 찾은 여행지와 그 이름이 놓인 자리 [{p: 장소, s: 이름 첫 글자, e: 이름 끝 다음 글자}…] (글자 번호는 Array.from 기준). 글에 나온 차례대로.
  function findHits(text) {
    NAMES = NAMES || aliases();
    var chars = [], at = [], cps = Array.from(text);
    cps.forEach(function (ch, i) { if (!/\s/.test(ch)) { chars.push(ch); at.push(i); } });
    var flat = chars.join(""), used = [], hits = {}, occ = [];
    if (flat.length !== chars.length) flat = chars.map(function (c) { return c.length > 1 ? "■" : c; }).join("");
    NAMES.forEach(function (x) {
      for (var i = flat.indexOf(x.n); i >= 0; i = flat.indexOf(x.n, i + 1)) {
        var free = true;
        for (var j = i; j < i + x.n.length; j++) if (used[j]) free = false;
        if (!free) continue;
        var nx = i + x.n.length, ext = tailLen(flat, at, nx);
        for (var t = nx; t < nx + ext; t++) if (used[t]) ext = 0;
        if (x.n.length <= 3) {  // 짧은 이름은 낱말의 처음이어야 한다 ('다시 우도에'는 우도, '좌우도'는 아님)
          var glued = i > 0 && at[i] === at[i - 1] + 1 && /[가-힣A-Za-z0-9]/.test(flat[i - 1]);
          var tail = nx < flat.length && at[nx] === at[nx - 1] + 1 ? flat[nx] : "";
          var orEnd = tail === "나" && (nx + 1 >= flat.length || at[nx + 1] !== at[nx] + 1 || !/[가-힣]/.test(flat[nx + 1]));  // '우도나 제주'의 '나'
          if (glued || (x.n.length === 2 && !ext && /[가-힣]/.test(tail) && !AFTER.test(tail) && !AFTER2.test(flat.substr(nx, 2)) && !orEnd)) continue;
        }
        for (var k = i; k < nx + ext; k++) used[k] = 1;
        occ.push({ p: x.p, n: x.n, at: i, end: nx + ext });
      }
    });
    // 지역과 장소가 붙은 말('서울 아차산', '제주 만장굴', '부산 영도')은 뒤의 한 곳을 말한 것이다: 앞의 지역 이름에는 날짜를 붙이지 않는다.
    // 앞이 시·도 이름이고 뒤는 아닐 때, 둘 사이가 띄어쓰기 한 칸 이하일 때만 ('제주 부산'처럼 지역을 늘어놓은 말, 줄이 바뀐 말은 그대로 둔다)
    function region(o) { return REGION.test(o.n + " "); }
    var inOrder = occ.slice().sort(function (a, b) { return a.at - b.at; });
    inOrder.forEach(function (o, i) {
      var nx = inOrder[i + 1];
      if (!nx || nx.at !== o.end || nx.p === o.p || !region(o) || region(nx)) return;
      var gap = cps.slice(at[o.end - 1] + 1, at[nx.at]).join("");
      if (gap === "" || gap === " ") o.lead = true;
    });
    // 장소 뒤 괄호에 적은 소재지('소백산(충북 단양·경북 영주)', '북한산 (서울/경기)', '국립중앙박물관 (서울 용산구)')도 가 보라는 곳이 아니다:
    // 괄호가 장소 이름 바로 뒤에서 시·도 이름으로 시작하면 그 안의 이름에는 날짜를 붙이지 않는다 ('설악산 (공룡능선 & 대청봉)'은 그대로 둔다)
    inOrder.forEach(function (o) {
      var k = at[o.at] - 1;
      while (k >= 0 && cps[k] !== "(" && cps[k] !== ")" && cps[k] !== "\n") k--;
      if (k < 0 || cps[k] !== "(" || !REGION_HEAD.test(cps.slice(k + 1, k + 6).join(""))) return;
      var before = cps[k - 1] === " " ? k - 1 : k;  // 괄호 앞의 띄어쓰기 한 칸까지
      if (inOrder.some(function (x) { return x !== o && !x.lead && at[x.end - 1] + 1 === before; })) o.lead = true;
    });
    occ.forEach(function (o) {
      if (o.lead) return;
      var b = W.base(o.p.n);
      if (!hits[b] || o.at < hits[b].at) hits[b] = { p: hits[b] && hits[b].p.a > o.p.a ? hits[b].p : o.p, at: o.at, s: at[o.at], e: at[o.end - 1] + 1 };
    });
    return Object.keys(hits).map(function (b) { return hits[b]; }).sort(function (a, b) { return a.at - b.at; });
  }
  function findPlaces(text) { return findHits(text).map(function (h) { return h.p; }); }
  W.findPlaces = findPlaces;

  // 붙여 넣은 글의 한 곳에 붙일 주말. 겨울 산행을 물은 글이라도, 눈꽃을 볼 수 있는 날이 드문 곳(가장 잦은 주말도 15% 미만)은
  // 그곳의 제철 주말을 붙인다 (달력의 눈꽃 기준, build.py 의 example_demo 와 같다)
  var WINTER_ASK = /눈꽃|설경|상고대|눈 ?산행|겨울/;
  var OTHER_SEASON = /봄|여름|가을|단풍|벚꽃|철쭉|진달래|유채|수국|억새|피서/;
  // 이 이름에 눈꽃 날짜를 붙일 글인가: 글이 겨울 산행을 말하되, 이름이 놓인 문장이 다른 철만 말하면 아니다
  // ('가을 단풍은 설악산. 겨울 눈꽃은 덕유산'에서 설악산에는 눈꽃 날짜를 붙이지 않는다). build.py 의 winter_at 과 같다
  // 이름이 놓인 구절(쉼표까지)이 먼저다: '겨울 눈꽃은 덕유산, 가을 단풍은 내장산'에서 내장산에는 눈꽃 날짜를 붙이지 않는다
  function partAt(text, s, e, stop) {
    var cps = Array.from(text), a = s, b = e;
    while (a > 0 && !stop.test(cps[a - 1])) a--;
    while (b < cps.length && !stop.test(cps[b])) b++;
    return cps.slice(a, b).join("");
  }
  // 글 전체가 겨울 산행 이야기인가: 겨울을 말한 문장 가운데 여행지 이름이 없는 것이 있다 ('겨울 눈꽃 산행하기 좋은 산 어디야?' 같은 질문이나 머리말).
  // 겨울 말이 다른 곳을 소개한 문장에만 있으면('덕유산: 겨울철 설경으로 인기') 그 곳 이야기일 뿐이다: 철을 말하지 않은 다른 줄('지리산 (3도에 걸침)')에는 눈꽃 날짜를 붙이지 않는다.
  // 견본 답은 질문이 글에 없으니 W.askCtx 로 받는다. build.py 는 한 곳을 소개한 문장 하나씩 보므로 이 구분이 필요 없다
  var talkKey = null, talk = false;
  function winterTalk(text) {
    var key = (W.askCtx || "") + "\u0001" + text;
    if (key === talkKey) return talk;
    talkKey = key;
    talk = WINTER_ASK.test(W.askCtx || "") || text.split(/[\n.!?]/).some(function (sent) { return WINTER_ASK.test(sent) && !findHits(sent).length; });
    return talk;
  }
  function winterAt(text, s, e) {
    if (!WINTER_ASK.test(text) && !WINTER_ASK.test(W.askCtx || "")) return false;
    var part = partAt(text, s, e, /[\n.!?,;]/), sent = partAt(text, s, e, /[\n.!?]/);
    if (WINTER_ASK.test(part)) return true;
    if (OTHER_SEASON.test(part)) return false;
    return WINTER_ASK.test(sent) || (!OTHER_SEASON.test(sent) && winterTalk(text));
  }
  // AI가 철만 말한 문장('봄에는 청산도'): 한 해의 제철 주말 앞에, 그 철 안에서 좋은 날이 가장 많았던 주말도 함께 붙인다.
  // 이름이 놓인 구절(쉼표까지)에 철이 하나면 그 철, 구절에 철이 없으면 문장에서 찾는다. 철이 둘 이상이면 붙이지 않는다
  // 단풍을 말하면 가을 석 달이 아니라 10~11월에서 고른다 (같은 철 g 안에서는 앞에 적은 좁은 쪽이 먼저)
  var SEASONS = [
    { k: "단풍철", g: "가을", re: /단풍/, m: [10, 11] },
    { k: "봄", g: "봄", re: /봄|벚꽃|철쭉|진달래|유채/, m: [3, 4, 5] },
    { k: "여름", g: "여름", re: /여름|수국|피서/, m: [6, 7, 8] },
    { k: "가을", g: "가을", re: /가을|억새/, m: [9, 10, 11] }
  ];
  function seasonAt(text, s, e) {
    function named(stop) { var part = partAt(text, s, e, stop); return SEASONS.filter(function (x) { return x.re.test(part); }); }
    var f = named(/[\n.!?,;]/);
    if (!f.length) f = named(/[\n.!?]/);
    return f.length && f.every(function (x) { return x.g === f[0].g; }) ? f[0] : null;
  }
  W.seasonAt = seasonAt;
  // i: 한 해에서 고른 주말. si: AI가 말한 철 안에서 고른 주말(i 와 같거나 철을 말하지 않았으면 -1), sk: 그 철의 이름
  function bestOf(p, winterAsk, season) {
    var snow = !!(winterAsk && p.YS && p.stop >= 15), arr = snow ? p.YS : p.Y;
    var all = arr.map(function (_, k) { return k; }), i = bestIn(arr, all), si = -1;
    if (season && !winterAsk) {
      var idx = all.filter(function (k) { return season.m.indexOf(+SATS[k].slice(5, 7)) >= 0; });
      if (idx.length) si = bestIn(arr, idx);
      if (si === i) si = -1;
    }
    return { snow: snow, arr: arr, i: i, si: si, sk: si >= 0 ? season.k : "" };
  }
  // 찾은 곳 이름 옆의 AI 추천 수. 누르면 GenRank.com 의 그 장소 쪽으로 간다 (build.py 의 src_badge 와 같은 꼴)
  function aiBadge(p) {
    var s = el("a", "src", "AI " + p.a + "/" + D.total);
    s.href = "https://www.genrank.com/ko-kr/e/" + encodeURIComponent(p.s); s.rel = "noopener"; s.title = "GenRank.com " + D.weekShort;
    return s;
  }
  function foundEl(p, winterAsk, season) {
    var li = el("li", "fd"), cb = el("div", "cb"), ct = el("p", "ct"), a = el("a", "pname", p.n);
    li.appendChild(thumbEl(p));
    a.href = p.u;
    ct.appendChild(a);
    ct.appendChild(aiBadge(p));
    cb.appendChild(ct);
    // 떠나기 전 확인: 이번 토요일에 간다면 (실제 예보). 제철 주말 아래에 한 줄로 붙인다
    var w = p.w.sat, nowLine = null;
    if (w) {
      nowLine = el("p", "fnow " + w.v, D.sat + "에 간다면 " + { good: "괜찮아요", meh: "애매해요", bad: "피하세요" }[w.v] + ": " +
        (w.v === "good" ? (W.WORD[w.i] || "") + " " + W.t(w.x) + "/" + W.t(w.m) : w.r));
    }
    if (!p.Y) {
      cb.appendChild(el("p", "cwhy", "실내라 날씨를 덜 탑니다. 비나 눈 오는 주말에 남겨 두세요."));
      if (nowLine) cb.appendChild(nowLine);
      li.appendChild(cb);
      return { li: li };
    }
    var best = bestOf(p, winterAsk, season), snow = best.snow, arr = best.arr, i = best.i, k = snow ? "snow" : p.yk;
    // 먼저 이번 주말: 그 주말에 간 열 번 중 몇 번이었나 (첫 화면 듣기 줄과 같은 셈). 그 아래에 가장 잦았던 주말
    var kk = snow ? p.ks : p.k;
    if (kk != null && D.satWk) {
      var tk = el("p", "tenk", D.satWk + "에 간 열 번 중 ");
      tk.appendChild(el("b", "", kk + "번"));
      tk.appendChild(document.createTextNode(snow ? " (그 주말 이틀 중 하루라도 눈꽃 볼 날이던 겨울)" : " (그 주말 이틀이 모두 " + D.words[k] + "이던 해)"));
      cb.appendChild(tk);
    }
    var b = el("p", "when", snow ? "눈꽃 제철 주말은 " : "제철 주말은 ");
    b.appendChild(el("b", "", W.wk(SATS[i])));
    holidayTag(b, SATS[i]);
    cb.appendChild(b);
    cb.appendChild(el("p", "cwhy", why(k, arr[i])));
    if (best.sk) cb.appendChild(el("p", "cwhy", "AI가 말한 " + best.sk + "에 간다면 " + W.wk(SATS[best.si]) + ": " + D.words[k] + " " + arr[best.si] + "%"));
    cb.appendChild(stripEl(arr, i, !!snow));
    if (nowLine) cb.appendChild(nowLine);
    var tools = el("p", "cact"), btn = smallBtn("내 달력에 담기", add);
    function add() {
      if (btn.disabled) return;
      var ok = pin(p.s, SATS[i], k);
      btn.textContent = ok ? "담았어요" : N.error.storage;
      btn.disabled = true;
      shared = null; W.sharedCal = null;
      render();
      if (ok && !tools.querySelector("a")) {  // 담은 곳이 어디에 들어갔는지 바로 가 볼 수 있게 (달력은 접혀 있다)
        var see = el("a", "", "내 달력 보기");
        see.href = "#cal";
        tools.appendChild(see);
      }
    }
    tools.appendChild(btn);
    // 그 주말의 지난 10년을 소리로 (static/hear.js 가 data/hear.json 에서 그곳의 기록표를 받아 튼다)
    var hb = smallBtn("▶ 그 주말 10년 듣기", function () {});
    hb.className += " hear";
    hb.setAttribute("data-hear-slug", p.s); hb.setAttribute("data-hear-pick", snow ? "snow" : "best"); hb.setAttribute("data-name", p.n);
    tools.appendChild(hb);
    cb.appendChild(tools);
    li.appendChild(cb);
    return { li: li, add: add };
  }
  var box = $("#ans"), msg = $("#ans-msg"), list = $("#ans-list"), demo = $("#ex-demo"), demoOut = $("#ex-out");
  if (box) box.spellcheck = false; // 붙여 넣은 AI 답에 맞춤법 밑줄을 긋지 않는다 (첫 HTML을 줄이려고 속성을 여기서 건다)
  // 붙여 넣기 칸 아래 예시 한 줄: 첫 HTML에 적힌 것을, 아래 '실제 AI 답으로 해 보기'가 낼 결과와 같은 규칙으로 다시 그린다
  if (demoOut && D.ex) {
    // 곳 수는 첫 HTML에 실린 만큼 (build.py 가 첫 5,000자에 맞춰 세 곳이나 두 곳을 싣는다)
    var demoRows = findHits(D.ex.t).filter(function (h) { return h.p.Y; }).slice(0, demoOut.querySelectorAll("span").length || 3);
    if (demoRows.length >= 2) {
      demoOut.textContent = "";
      demoRows.forEach(function (h, n) {
        var p = h.p, best = bestOf(p, winterAt(D.ex.t, h.s, h.e)), sp = el("span"), a = el("a", "", p.n);
        a.href = p.u; // 이름은 그 장소 쪽으로 (첫 HTML의 예시 줄과 같게)
        sp.appendChild(a);
        sp.appendChild(document.createTextNode(best.snow ? " 눈꽃 " : " "));
        // 곳마다 적는 것은 이번 주말에 간 열 번 중 몇 번 (첫 HTML의 예시 줄, build.py tw_count 와 같은 수). 수가 없는 곳은 제철 주말
        var kk = best.snow ? p.ks : p.k;
        sp.appendChild(el("b", "", kk == null ? W.wk(SATS[best.i]) : kk + "번"));
        // 수 뒤의 AI n/6: GenRank.com 의 그 장소 쪽으로 (첫 HTML의 예시 줄과 같게, class 없이)
        var ai = el("a", "", "AI " + p.a + "/" + D.total);
        ai.href = "https://www.genrank.com/ko-kr/e/" + encodeURIComponent(p.s);
        sp.appendChild(document.createTextNode(" "));
        sp.appendChild(ai);
        if (n) demoOut.appendChild(el("i", "", " · "));
        demoOut.appendChild(sp);
      });
    }
  }
  // 날짜를 끼워 넣은 답: 붙여 넣은 글을 한 글자도 바꾸지 않고, 여행지 이름 바로 뒤에 (제철 10/23–24)를 끼운다.
  // 그대로 복사해 같이 갈 사람에게 보내거나, 날짜를 들고 AI에게 되물을 문장으로 복사한다. 아래 목록과 같은 규칙(bestOf)의 날짜다.
  var anno = $("#ans-anno"), annoText = $("#ans-text"), annoSum = $("#ans-sum"), annoAi = $("#ans-ai"), copyBtn = $("#ans-copy"), askBtn = $("#ans-ask"), annoPlain = "", askPlain = "";
  function tagOf(p, winterAsk, season) {
    if (!p.Y) return { t: "실내, 궂은 주말에" };
    var best = bestOf(p, winterAsk, season), d = W.wk(SATS[best.i]);
    return { t: (best.sk ? best.sk + "엔 " + W.wk(SATS[best.si]) + ", " : "") + (best.snow ? "눈꽃 제철 " : "제철 ") + d, d: d, i: best.i, snow: best.snow };
  }
  // 이 답만의 사실 한 줄: AI가 한 답에 묶어 준 곳들의 제철이 주말 몇 번으로 갈리는지 (달력 차례로)
  // 날짜("12/18–19")는 줄 끝에서 갈라지지 않게 한 덩이로 둔다. 글자는 그대로
  function keepDates(box, text, re) {
    text.split(re).forEach(function (s, i) { if (s) box.appendChild(i % 2 ? el("span", "nw", s) : document.createTextNode(s)); });
  }
  function spread(tags) {
    var by = {}, keys = [];
    tags.forEach(function (t) { if (!by[t.d]) { by[t.d] = { d: t.d, i: t.i, n: 0 }; keys.push(t.d); } by[t.d].n++; });
    if (tags.length < 2) return "";
    if (keys.length === 1) return "이 답의 " + tags.length + "곳은 모두 같은 주말(" + keys[0] + ")이 제철입니다.";
    var gs = keys.map(function (k) { return by[k]; }).sort(function (a, b) { return a.i - b.i; });
    return "AI가 한 답에 묶어 준 " + tags.length + "곳의 제철은 주말 " + gs.length + "번으로 갈립니다: " +
      gs.slice(0, 8).map(function (g) { return g.d + " " + g.n + "곳"; }).join(", ") + (gs.length > 8 ? " …" : "") + ".";
  }
  // 이 답만의 사실 둘째 줄: 이 답의 곳들을 다른 AI도 추천했는지 (GenRank.com 의 AI별 추천 수로 센다)
  function agree(ps) {
    if (ps.length < 2) return "";
    var all = ps.filter(function (p) { return p.a >= D.total; }).length;
    var solo = ps.filter(function (p) { return p.a === 1; });
    var one = solo.length ? "AI 한 곳만 추천한 곳은 " + solo.length + "곳(" + solo.slice(0, 2).map(function (p) { return p.n; }).join(", ") +
      (solo.length > 2 ? " 외" : "") + ")입니다" : "";
    return "이 " + ps.length + "곳 가운데 AI " + D.total + "곳이 모두 추천한 곳은 " +
      (all ? all + "곳" + (one ? ", " + one : "입니다") : one ? "없고, " + one : "없습니다");
  }
  function annotate(text, hits) {
    var cps = Array.from(text), pos = 0, plain = "", asks = [], tags = [];
    annoText.textContent = "";
    hits.forEach(function (h) {
      var tag = tagOf(h.p, h.w, h.sn), seg = cps.slice(pos, h.e).join(""), ins = "(" + tag.t + ")";
      annoText.appendChild(document.createTextNode(seg));
      keepDates(annoText.appendChild(el("b", "ins", "")), ins, /(\d+\/\d+[–-]\d+(?:\/\d+)?)/);
      plain += seg + ins;
      pos = h.e;
      if (tag.d) tags.push(tag);
      if (tag.d && asks.length < 15) asks.push(h.p.n + " " + tag.d + (tag.snow ? "(눈꽃)" : ""));
    });
    var rest = cps.slice(pos).join("");
    annoText.appendChild(document.createTextNode(rest));
    annoSum.textContent = ""; keepDates(annoSum, spread(tags), /(\d+\/\d+[–-]\d+(?:\/\d+)? \d+곳)/);
    annoSum.hidden = !annoSum.textContent;
    // 몇 곳을 AI가 모두 추천했는지 세는 줄: 센 값의 출처(GenRank.com 측정 주)를 링크로 붙인다
    var agreed = agree(hits.map(function (h) { return h.p; }));
    annoAi.textContent = agreed ? agreed + " (" : "";
    if (agreed) {
      var gr = el("a", "src", "GenRank.com " + D.weekShort);
      gr.href = "https://www.genrank.com/ko-kr"; gr.rel = "noopener";
      annoAi.appendChild(gr);
      annoAi.appendChild(document.createTextNode(")."));
    }
    annoAi.hidden = !agreed;
    annoPlain = (plain + rest).trim() + "\n\n제철 = 지난 10년 날씨 기록에서 좋은 날이 가장 많았던 주말 · " + location.origin + location.pathname;
    askPlain = asks.length ? "네가 추천한 곳마다 지난 10년 날씨 기록에서 좋은 날이 가장 많았던 주말(제철 주말)을 찾아 봤어.\n" + asks.join(", ") +
      ".\n이 날짜에 맞춰 어디부터 갈지 순서를 정하고, 한 곳마다 1박 2일 일정을 짜 줘." : "";
    askBtn.hidden = !askPlain;
    copyBtn.textContent = copyBtn.getAttribute("data-label");
    askBtn.textContent = askBtn.getAttribute("data-label");
    anno.classList.remove("fromcap");   // 캡처에서 읽은 글일 때만 capture.js 가 다시 붙인다
    anno.hidden = false;
    annoText.scrollTop = 0;
  }
  function copyTo(text, btn) {
    function done() { btn.textContent = "복사했어요"; }
    function fail() { btn.textContent = N.error.copy; }
    function byHand() {  // 클립보드 권한이 없는 브라우저: 보이지 않는 칸을 골라 복사한다
      try {
        var ta = document.createElement("textarea");
        ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select();
        var ok = document.execCommand("copy");
        document.body.removeChild(ta);
        if (ok) done(); else fail();
      } catch (err) { fail(); }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, byHand); else byHand();
  }
  [copyBtn, askBtn].forEach(function (b) { b.setAttribute("data-label", b.textContent); });
  copyBtn.addEventListener("click", function () { copyTo(annoPlain, copyBtn); });
  askBtn.addEventListener("click", function () { copyTo(askPlain, askBtn); });
  // 넣은 글이 줄 가운데서 잘려 보이지 않게 칸 높이를 글에 맞춘다 (휴대폰에서 여덟 줄까지, 넘으면 칸 안에서 민다)
  function fitBox() {
    var line = parseFloat(getComputedStyle(box).lineHeight) || 25;
    box.style.height = "0px";
    box.style.height = Math.max(71, Math.min(box.scrollHeight + 3, Math.round(line * 8 + 21))) + "px";
  }
  box.addEventListener("input", function () { if (box.value.indexOf("\n") >= 0 || box.scrollHeight > box.clientHeight + 2) fitBox(); });
  function look() {
    unfold(box);
    if (box.value.trim()) fitBox();
    list.textContent = "";
    anno.hidden = true;
    msg.classList.remove("ok");
    if (!box.value.trim()) { msg.textContent = N.empty.paste_blank; box.focus(); return; }
    var hits = findHits(box.value), ps = hits.map(function (h) { return h.p; });
    if (!ps.length) {
      msg.textContent = W.fill(N.empty.paste_none, { n: D.places.length });
      return;
    }
    hits.forEach(function (h) { h.w = winterAt(box.value, h.s, h.e); h.sn = seasonAt(box.value, h.s, h.e); });
    annotate(box.value, hits);
    if (demo) demo.hidden = true; // 내 답의 결과가 나오면 예시 한 줄은 접는다
    if ($("#sample")) $("#sample").hidden = true; // 그 아래 견본 답안지도
    var rows = hits.slice(0, 15).map(function (h) { return foundEl(h.p, h.w, h.sn); });
    var adds = rows.filter(function (r) { return r.add; });
    msg.classList.add("ok");
    msg.textContent = "여행지 " + ps.length + "곳을 찾아 제철 주말을 붙였습니다." + (ps.length > 15 ? " 아래 목록은 먼저 나온 15곳입니다." : "");
    if (adds.length > 1) {
      msg.appendChild(document.createTextNode(" "));
      var all = smallBtn(adds.length + "곳 모두 내 달력에 담기", function () {
        adds.forEach(function (r) { r.add(); });
        all.disabled = true; all.textContent = "모두 담았어요";
        msg.appendChild(document.createTextNode(" 다시 열면 남은 주부터, 그 주말에는 예보부터 보여 드립니다."));
        unfold($("#cal"));
        $("#cal").scrollIntoView({ behavior: "smooth", block: "start" });
      });
      msg.appendChild(all);
    }
    rows.forEach(function (r) { list.appendChild(r.li); });
  }
  $("#ans-go").addEventListener("click", look);
  // 붙여 넣는 순간 바로 찾는다: 단추를 따로 누르지 않아도 된다. 붙인 글이 칸에 들어간 다음 차례에 읽고,
  // 찾은 곳이 있으면 칸에서 나와 휴대폰 자판이 결과를 가리지 않게 한다
  box.addEventListener("paste", function () {
    setTimeout(function () { if (!box.value.trim()) return; look(); if (!anno.hidden) box.blur(); }, 0);
  });
  box.addEventListener("keydown", function (ev) { if (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey)) look(); });
  // 실제 AI 답으로 해 보기: 누를 때마다 다른 질문의 답으로 바뀐다 (GenRank.com 이 모은 답, build.py example_answer)
  var exs = D.ex ? [D.ex].concat(D.ex.more || []) : [], exAt = 0;
  if (!exs.length) $("#ans-ex").hidden = true;
  $("#ans-ex").addEventListener("click", function () {
    var x = exs[exAt % exs.length];
    exAt += 1;
    box.value = x.t; W.lastEx = x;
    W.askCtx = x.q; look(); W.askCtx = "";  // 이 답을 받은 질문이 겨울 산행을 물었으면 그 답의 산에는 눈꽃 날짜를 붙인다
    msg.insertBefore(document.createTextNode(x.m + " 답에서 가져온 문장입니다 (질문: “" + x.q + "”). "), msg.firstChild);
    if (exs.length > 1) this.textContent = "다른 AI 답으로 해 보기";
  });
  // 캡처에 빨간 펜(capture.js)이 같은 규칙으로 읽는다
  W.paste = { findHits: findHits, winterAt: winterAt, seasonAt: seasonAt, bestOf: bestOf, look: look, SATS: SATS,
    names: function () { NAMES = NAMES || aliases(); return NAMES.map(function (x) { return x.n; }); } };
  // 받은 달력 링크로 왔으면 달력을 펼쳐 두고, 주소에 #이름이 있으면 그 구획을 펼쳐 그 자리로 간다
  if (shared) unfold($("#cal"));
  goHash();
  // 그림이 늦게 들어와 자리가 밀려도 가리킨 구획이 화면에 남게, 다 받은 뒤 한 번 더 맞춘다
  if (location.hash && document.readyState !== "complete") window.addEventListener("load", goHash);
})();

// 연차 계획표(#leave): 휴대폰에서는 고른 연차의 줄만 보인다. 고른 값은 이 기기에만 남겨('weekend-leave') 다시 열면 그 줄부터 보인다.
// 스크립트가 없으면 고르는 단추가 숨은 채로 다섯 줄이 모두 보인다.
(function () {
  "use strict";
  var table = document.querySelector(".lvp"), bar = document.getElementById("lv-pick");
  if (!table || !bar) return;
  var rows = [].slice.call(table.querySelectorAll("tbody tr")), btns = [].slice.call(bar.querySelectorAll("button"));
  function pick(n, keep) {
    rows.forEach(function (tr) { tr.classList.toggle("on", tr.getAttribute("data-n") === n); });
    btns.forEach(function (b) {
      var on = b.getAttribute("data-n") === n;
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    table.classList.add("picked");
    if (keep) { try { localStorage.setItem("weekend-leave", n); } catch (err) { /* 저장 불가 브라우저 */ } }
  }
  var saved = null;
  try { saved = localStorage.getItem("weekend-leave"); } catch (err) { saved = null; }
  var has = rows.some(function (tr) { return tr.getAttribute("data-n") === saved; });
  bar.hidden = false;
  pick(has ? saved : rows[0].getAttribute("data-n"), false);
  btns.forEach(function (b) { b.addEventListener("click", function () { pick(b.getAttribute("data-n"), true); }); });
})();
