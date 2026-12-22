// 공용 도구(일정 .ics, 공유, 지도, 지켜보기)와 '이번 주말에 떠난다면' 판(weekend.html)의 화면 스크립트.
// 첫 화면에서는 출발지와 저장만 맡고, 여행 달력과 AI 답 붙여 넣기는 calendar.js 가 그린다.
// 데이터는 빌드할 때 HTML에 넣어 둔 JSON(#data)만 쓴다. 서버 호출이 없어 API 키가 화면에 나갈 일이 없다.
// 화면에서 알리는 것: 결과 없음(EMPTY + 넓히기 버튼) · 지도 그림이 8초 넘게 느림/실패(baseMap) · 데이터를 못 읽음(#status)
//                    · 36시간 넘은 예보(built) · 위치 권한 거부/실패(#geo) · 사진 실패(noPhoto)
(function () {
  "use strict";

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function svgIcon(name) {
    var ns = "http://www.w3.org/2000/svg";
    var s = document.createElementNS(ns, "svg");
    s.setAttribute("class", "wx");
    s.setAttribute("aria-hidden", "true");
    var u = document.createElementNS(ns, "use");
    u.setAttribute("href", "#i-" + name);
    s.appendChild(u);
    return s;
  }
  function km(a, b) {
    var R = 6371, r = Math.PI / 180;
    var dLat = (b[0] - a[0]) * r, dLon = (b[1] - a[1]) * r;
    var h = Math.pow(Math.sin(dLat / 2), 2) + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.pow(Math.sin(dLon / 2), 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  // .5는 0에서 먼 쪽으로 (model.py deg 와 같은 반올림): -21.5 → -22
  function t(v) { return v == null ? "–" : (v < 0 && v > -0.5 ? 0 : Math.sign(v) * Math.round(Math.abs(v))) + "°"; }
  var N = window.NOTICES || { empty: {}, slow: {}, error: {} };  // scripts/notices.py 의 안내 문구
  function fill(text, vals) { return String(text || "").replace(/\{(\w+)\}/g, function (_, k) { return vals[k]; }); }
  var WORD = { sun: "맑음", partly: "구름 조금", cloud: "흐림", fog: "안개", rain: "비", snow: "눈", storm: "뇌우", na: "예보 없음" };

  // ---------------------------------------------------------- 공용 동작: 일정(.ics), 공유
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function icsText(lines) {
    return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ai-weekend-weather//KO", "CALSCALE:GREGORIAN"]
      .concat(lines).concat(["END:VCALENDAR"]).map(fold).join("\r\n") + "\r\n";
  }
  // 캘린더 규격(RFC 5545)은 한 줄 75바이트까지: 긴 링크는 다음 줄로 접는다 (한글 한 글자는 3바이트)
  function fold(line) {
    var out = "", n = 0;
    Array.from(line).forEach(function (ch) {
      var b = encodeURIComponent(ch).replace(/%../g, "x").length;
      if (n + b > 73) { out += "\r\n "; n = 1; }
      out += ch; n += b;
    });
    return out;
  }
  function esc(s) { return String(s).replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n"); }
  function download(name, text) {
    var blob = new Blob([text], { type: "text/calendar;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function dayEvent(place, isoDate, note, url) {
    var d = isoDate.replace(/-/g, "");
    var next = new Date(isoDate + "T00:00:00");
    next.setDate(next.getDate() + 1);
    var d2 = next.getFullYear() + pad(next.getMonth() + 1) + pad(next.getDate());
    download("weekend-" + d + ".ics", icsText([
      "BEGIN:VEVENT", "UID:" + d + "-" + encodeURIComponent(place) + "@ai-weekend",
      "DTSTAMP:" + new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z",
      "DTSTART;VALUE=DATE:" + d, "DTEND;VALUE=DATE:" + d2,
      "SUMMARY:" + esc(place + " 나들이"), "DESCRIPTION:" + esc(note + "\n" + url), "URL:" + url, "END:VEVENT"]));
  }
  function share(text, url, btn) {
    if (navigator.share) {
      navigator.share({ title: document.title, text: text, url: url }).catch(function () {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(text + "\n" + url).then(function () { btn.textContent = "링크를 복사했어요"; },
        function () { btn.textContent = N.error.copy; });
    }
  }
  function absUrl(rel) { return new URL(rel, location.href).href; }

  // 토요일 → '10/16–17' (yearplan.py wk 와 같다)
  function wk(iso) {
    var d = new Date(iso + "T00:00:00Z"), n = new Date(d.getTime() + 864e5);
    return (d.getUTCMonth() + 1) + "/" + d.getUTCDate() + "–" +
      (n.getUTCMonth() === d.getUTCMonth() ? "" : (n.getUTCMonth() + 1) + "/") + n.getUTCDate();
  }
  function addDays(iso, n) { return new Date(Date.parse(iso + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10); }
  // 주말 52개의 비율: "0012…" → [0, 12, …]
  function pcts(code) { return (code || "").match(/\d\d/g).map(Number); }
  var WD = window.WD = { $: $, $$: $$, el: el, km: km, pad: pad, esc: esc, icsText: icsText, download: download, share: share,
    absUrl: absUrl, N: N, fill: fill, wk: wk, addDays: addDays, pcts: pcts, t: t, WORD: WORD, noPhoto: noPhoto };

  // 지켜보는 곳: 이 기기에만 저장 (localStorage). 금요일 알림 링크의 ?watch= 로 다른 기기에서도 같은 목록을 연다
  function getWatch() {
    try { var a = JSON.parse(localStorage.getItem("weekend-watch") || "[]"); return Array.isArray(a) ? a : []; } catch (err) { return []; }
  }
  function hasWatch() {
    try { return localStorage.getItem("weekend-watch") !== null; } catch (err) { return false; }
  }
  function setWatch(a) {
    try { localStorage.setItem("weekend-watch", JSON.stringify(a.slice(0, 12))); } catch (err) { /* 저장 불가 브라우저 */ }
  }
  function toggleWatch(slug) {
    var a = getWatch(), i = a.indexOf(slug);
    if (i >= 0) a.splice(i, 1); else a.unshift(slug);
    setWatch(a);
    return i < 0;
  }
  function watchBtn(b, slug) {
    var on = getWatch().indexOf(slug) >= 0;
    b.textContent = on ? "지켜보는 중" : "지켜보기";
    b.setAttribute("aria-pressed", on);
    b.classList.toggle("on", on);
  }

  // 사진을 못 받으면 그 자리에 이름 첫 글자 (빈 네모를 남기지 않는다)
  document.addEventListener("error", function (ev) { noPhoto(ev.target); }, true);
  $$(".thumb img, .hero img").forEach(function (img) { if (img.complete && !img.naturalWidth && img.loading !== "lazy") noPhoto(img); });
  function noPhoto(img) {
    if (!img || img.tagName !== "IMG") return;
    var box = img.closest(".thumb, .hero");
    if (!box) return;
    if (box.classList.contains("thumb")) {
      var name = (box.parentNode.querySelector(".pname") || {}).textContent || "";
      box.classList.add("none");
      box.textContent = "";
      box.appendChild(el("span", "", name.slice(0, 1)));
    } else {
      box.hidden = true;
    }
  }

  // 장소 페이지 버튼
  $$(".acts").forEach(function (box) {
    var name = box.getAttribute("data-place");
    box.addEventListener("click", function (ev) {
      var b = ev.target.closest("button[data-act]");
      if (!b) return;
      var vd = $(".vd b") ? $$(".vd").map(function (v) { return v.textContent.replace(/\s+/g, " ").trim(); }).join(" / ") : "";
      if (b.getAttribute("data-act") === "ics") dayEvent(name, b.getAttribute("data-date"), "예보: " + vd, location.href);
      if (b.getAttribute("data-act") === "share") share(name + " 이번 주말 날씨와 AI 추천: " + vd, location.href, b);
      if (b.getAttribute("data-act") === "watch") { toggleWatch(b.getAttribute("data-slug")); watchBtn(b, b.getAttribute("data-slug")); }
    });
  });
  $$('button[data-act="watch"]').forEach(function (b) { watchBtn(b, b.getAttribute("data-slug")); });

  // ---------------------------------------------------------- 지도 (Leaflet + OpenStreetMap, 키 없음)
  var leafletCbs = null;
  function withLeaflet(cb) {
    if (window.L) return cb(window.L);
    if (leafletCbs) { leafletCbs.push(cb); return; }
    leafletCbs = [cb];
    var sc = document.createElement("script");
    sc.src = (window.ASSET_BASE || "static/") + "vendor/leaflet/leaflet.js";
    sc.onload = function () { leafletCbs.forEach(function (f) { f(window.L); }); };
    sc.onerror = function () {
      $$(".minimap, #map").forEach(function (m) { m.textContent = N.error.map; m.classList.remove("loading"); m.classList.add("maperr"); m.setAttribute("role", "status"); });
    };
    document.head.appendChild(sc);
  }
  function baseMap(L, node, opts) {
    node.classList.remove("loading");
    var m = L.map(node, Object.assign({ scrollWheelZoom: false, attributionControl: true }, opts || {}));
    m.attributionControl.setPrefix('<a href="https://leafletjs.com" rel="noopener">Leaflet</a>');
    var tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 18, attribution: "© <a href=\"https://www.openstreetmap.org/copyright\">OpenStreetMap</a> 기여자"
    }).addTo(m);
    // 지도 그림이 8초 넘게 안 오면 (느린 망) 그 위에 알린다. 점과 팝업은 그림 없이도 쓸 수 있다
    var slow = setTimeout(function () {
      var n = el("p", "mapnote", N.slow.tiles + (node.id === "map" ? " 점은 눌러 볼 수 있고, 목록 보기가 더 빠릅니다." : " 길찾기 버튼은 바로 쓸 수 있습니다."));
      n.setAttribute("role", "status");
      node.parentNode.insertBefore(n, node.nextSibling);
      tiles.once("load", function () { n.remove(); });
    }, 8000);
    tiles.once("load", function () { clearTimeout(slow); });
    tiles.on("tileerror", function () {
      if (node.getAttribute("data-tileerr")) return;
      node.setAttribute("data-tileerr", "1");
      var n = el("p", "mapnote", N.error.tiles + (node.id === "map" ? " 점과 목록은 그대로 쓸 수 있습니다." : " 길찾기 버튼은 그대로 쓸 수 있습니다."));
      n.setAttribute("role", "status");
      node.parentNode.insertBefore(n, node.nextSibling);
    });
    return m;
  }
  var COLOR = { good: "#2f6b4f", meh: "#84600f", bad: "#b4432d", snow: "#3d6788" };

  $$(".minimap").forEach(function (node) {
    var lat = +node.getAttribute("data-lat"), lng = +node.getAttribute("data-lng");
    if (isNaN(lat) || isNaN(lng)) return;
    var io = "IntersectionObserver" in window ? new IntersectionObserver(function (es) {
      if (!es[0].isIntersecting) return;
      io.disconnect();
      withLeaflet(function (L) {
        var m = baseMap(L, node).setView([lat, lng], 11);
        L.circleMarker([lat, lng], { radius: 9, color: "#1c1b18", weight: 2, fillColor: "#b4432d", fillOpacity: 0.9 })
          .addTo(m).bindTooltip(node.getAttribute("data-name"), { permanent: true, direction: "top", offset: [0, -8] });
      });
    }, { rootMargin: "200px" }) : null;
    if (io) io.observe(node); else withLeaflet(function () {});
  });

  // ---------------------------------------------------------- 자료와 조건 (첫 화면, 이번 주말 판)
  var dataEl = $("#data");
  if (!dataEl) return;
  var status = $("#status") || el("p");
  var D;
  try { D = JSON.parse(dataEl.textContent); } catch (err) {
    status.textContent = N.error.data;
    return;
  }
  WD.D = D;
  var BOARD = !!$("#results");  // 이번 주말 판은 weekend.html 에만 있다
  var saved = {};
  try { saved = JSON.parse(localStorage.getItem("weekend-prefs") || "{}"); } catch (err) { saved = {}; }
  var S = {
    origin: saved.origin && (D.origins[saved.origin] || saved.origin === "내 위치") ? saved.origin : "서울",
    coord: saved.coord || null,
    day: "sat",
    theme: saved.theme || "all",
    range: saved.range || "day"
  };
  if (S.origin === "내 위치" && !S.coord) S.origin = "서울";
  // 주소에 담긴 조건이 저장된 조건보다 먼저 (링크를 받은 사람이 같은 화면을 보도록). 내 위치 좌표는 주소에 넣지 않는다.
  var Q = new URLSearchParams(location.search);
  if (Q.get("from") && D.origins[Q.get("from")]) S.origin = Q.get("from");
  if (Q.get("day") === "sun" || Q.get("day") === "sat") S.day = Q.get("day");
  if (Q.get("theme") && (Q.get("theme") === "all" || D.themes[Q.get("theme")])) S.theme = Q.get("theme");
  if (Q.get("range") && D.ranges[Q.get("range")]) S.range = Q.get("range");
  S.view = Q.get("view") === "map" ? "map" : "list";
  // 금요일 알림 링크에 담긴 지켜보는 곳: 이 기기에 목록이 아직 없을 때만 쓴다 (여기서 뺀 곳이 매주 되살아나지 않게)
  if (Q.get("watch") && !hasWatch()) setWatch(Q.get("watch").split(",").filter(Boolean));
  // 판이 첫 화면에 있던 때의 링크(금요일 알림, 보낸 판)는 이번 주말 판으로 넘긴다
  if (!BOARD && !Q.get("cal") && ["watch", "day", "theme", "range", "view"].some(function (k) { return Q.get(k); })) {
    location.replace("weekend.html" + location.search);
    return;
  }
  var BY = {};
  D.places.forEach(function (p) { BY[p.s] = p; });
  WD.S = S; WD.BY = BY; WD.base = base; WD.sharedCal = Q.get("cal"); WD.since = Q.get("since");

  // 오래된 데이터 안내 (매일 새로 만드는데 36시간 넘게 그대로면)
  var built = new Date((D.built || "").replace(" ", "T") + ":00+09:00");
  if (!isNaN(built) && Date.now() - built.getTime() > 36 * 3600 * 1000) {
    status.textContent = fill(N.slow.forecast, { built: D.built });
  }

  function originCoord() { return S.origin === "내 위치" ? S.coord : D.origins[S.origin]; }
  WD.originCoord = originCoord;
  // 출발지는 여행 달력(첫 화면)과 이번 주말 판이 함께 쓴다: 한쪽에서 고르면 저장해 두고 다른 쪽도 따른다
  WD.setOrigin = function (v) { S.origin = v; if (sel) sel.value = v; render(); originChanged(); };
  function originChanged() { document.dispatchEvent(new CustomEvent("originchange")); }

  // 지도용: 거리·테마 조건에 맞는 모든 곳 (판정 무관)
  function inRange() {
    var o = originCoord(), lim = D.ranges[S.range], day = S.day, out = [];
    D.places.forEach(function (p) {
      if (!p.w[day] || p.la == null) return;
      if (S.theme !== "all" && p.t.indexOf(S.theme) < 0) return;
      var dist = km(o, [p.la, p.lo]);
      if (dist <= lim) out.push({ p: p, d: dist });
    });
    return out;
  }

  var MAP = null, LAYER = null;
  function popupEl(r) {
    var p = r.p, w = p.w[S.day];
    var box = el("div", "pop");
    if (p.ph) {
      var img = el("img");
      img.src = p.ph.s; img.alt = ""; img.width = 200; img.height = Math.round(200 * (p.ph.h || 3) / (p.ph.w || 4));
      box.appendChild(img);
    }
    var a = el("a", "pname", p.n); a.href = p.u; box.appendChild(a);
    box.appendChild(el("div", "pmeta", "AI " + p.a + "/" + D.total + " 추천 · " + Math.round(r.d) + "km"));
    var v = { good: "가기 좋음", meh: "애매함", bad: "피하는 게 나아요" }[w.v];
    box.appendChild(el("div", "pwx " + w.v, (WORD[w.i] || "") + " " + t(w.x) + "/" + t(w.m) + " · " + v));
    if (w.v !== "good" && w.r && w.r !== WORD[w.i]) box.appendChild(el("div", "pwhy", w.r));
    var gr = el("a", "src", "GenRank.com 순위 · " + D.week + " 주 측정");
    gr.href = "https://www.genrank.com/ko-kr/e/" + encodeURIComponent(p.s);
    gr.rel = "noopener";
    box.appendChild(gr);
    if (p.ph) box.appendChild(el("div", "pcredit", p.ph.c));
    return box;
  }
  function renderMap() {
    if (S.view !== "map") return;
    withLeaflet(function (L) {
      if (!MAP) {
        MAP = baseMap(L, $("#map"));
        LAYER = L.layerGroup().addTo(MAP);
      }
      LAYER.clearLayers();
      var rows = inRange(), o = originCoord(), pts = [o];
      rows.sort(function (a, b) { return a.p.a - b.p.a; });  // 많이 추천된 곳이 위에 오도록
      rows.forEach(function (r) {
        // 안쪽 색은 언제나 판정, 눈꽃은 파란 테두리 (눈이 있어도 피할 곳이면 피할 곳으로 보여야 한다)
        var w = r.p.w[S.day];
        L.circleMarker([r.p.la, r.p.lo], {
          radius: 4 + r.p.a * 1.3, color: r.p.sv ? COLOR.snow : "#1c1b18", weight: r.p.sv ? 4 : 1, fillColor: COLOR[w.v], fillOpacity: 0.85
        }).bindPopup(popupEl(r), { maxWidth: 240 }).addTo(LAYER);
        pts.push([r.p.la, r.p.lo]);
      });
      L.circleMarker(o, { radius: 7, color: "#1c1b18", weight: 3, fillColor: "#fff", fillOpacity: 1 })
        .bindTooltip("출발: " + S.origin, { permanent: true, direction: "right", offset: [8, 0] }).addTo(LAYER);
      MAP.invalidateSize();
      if (pts.length > 1) MAP.fitBounds(pts, { padding: [24, 24], maxZoom: 11 }); else MAP.setView(o, 9);
      var cnt = $("#count");
      if (cnt) cnt.textContent = "지도에 " + rows.length + "곳";
    });
  }
  function setView(v) {
    S.view = v;
    $$(".viewbar button").forEach(function (b) {
      var on = b.getAttribute("data-view") === v;
      b.classList.toggle("on", on); b.setAttribute("aria-pressed", on);
    });
    $("#mapwrap").hidden = v !== "map";
    $("#results").hidden = v === "map";
    render();
  }

  // "설악산"과 "설악산 국립공원"처럼 같은 곳은 한 줄만 (앞선 줄을 남긴다). build.py 의 uniq 와 같은 규칙
  function base(n) { return n.replace(/\s+/g, "").replace(/(국립|도립|군립)공원$/, ""); }
  function uniq(rows, n) {
    var seen = {}, out = [];
    for (var i = 0; i < rows.length && out.length < n; i++) {
      var b = base(rows[i].p.n);
      if (seen[b]) continue;
      seen[b] = 1;
      out.push(rows[i]);
    }
    return out;
  }

  function pick() {
    var o = originCoord(), lim = D.ranges[S.range], day = S.day;
    var rows = [];
    D.places.forEach(function (p) {
      if (!p.w[day] || p.la == null) return;
      var dist = km(o, [p.la, p.lo]);
      if (dist <= lim) rows.push({ p: p, d: dist });
    });
    var isIndoor = function (r) { return r.p.t.indexOf("indoor") >= 0; };
    var outdoor = rows.filter(function (r) { return !isIndoor(r) && (S.theme === "all" || r.p.t.indexOf(S.theme) >= 0); });
    var byAi = function (a, b) { return b.p.a - a.p.a || a.d - b.d; };
    return {
      good: uniq(outdoor.filter(function (r) { return r.p.w[day].v === "good"; })
        .sort(function (a, b) { return b.p.a - a.p.a || b.p.w[day].sc - a.p.w[day].sc || a.d - b.d; }), 8),
      avoid: uniq(outdoor.filter(function (r) { return r.p.w[day].v === "bad" && r.p.a >= 2; }).sort(byAi), 5),
      snow: uniq(outdoor.filter(function (r) { return r.p.sv; }).sort(byAi), 5),
      indoor: uniq(rows.filter(isIndoor).sort(byAi), 4)
    };
  }

  // 추위 때문에 피하는 곳이면 한낮이 4° 이상 따뜻해야 '대신'이라 부른다 (build.py really_better 와 같은 규칙)
  function reallyBetter(bad, alt) {
    if (["rain", "snow", "storm", "fog"].indexOf(bad.i) >= 0) return true;
    return alt.x != null && bad.x != null && alt.x - bad.x >= 4;
  }
  // AI가 추천했지만 그날 피할 곳 → 80km 안, 그날 가기 좋은 곳 하나. 산·바다·섬은 같은 종류가 먼저 (build.py plan_b 와 같은 규칙)
  function planB(p, day) {
    if (p.la == null) return null;
    var best = null;
    var mine = p.t.filter(function (k) { return k !== "indoor"; });
    var nature = mine.filter(function (k) { return k === "mountain" || k === "beach" || k === "island"; });
    var need = nature.length ? nature : mine;
    D.places.forEach(function (c) {
      if (c === p || c.a < 2 || c.la == null || c.t.indexOf("indoor") >= 0) return;
      var w = c.w[day];
      if (!w || w.v !== "good" || base(c.n) === base(p.n) || !reallyBetter(p.w[day], w)) return;
      var shared = c.t.filter(function (k) { return mine.indexOf(k) >= 0; });
      if (!shared.length) return;
      var d = km([p.la, p.lo], [c.la, c.lo]);
      if (d > 80) return;
      var other = shared.some(function (k) { return need.indexOf(k) >= 0; }) ? 0 : 1;
      if (!best || other < best.o || (other === best.o && (c.a > best.c.a || (c.a === best.c.a && d < best.d)))) {
        best = { c: c, d: d, o: other, k: other ? "근처 " + D.themes[shared[0]] + " " : "" };
      }
    });
    return best;
  }

  function aiBadge(n) {
    var s = el("span", "aib");
    s.title = "AI " + D.total + "곳 중 " + n + "곳이 최근 4주 동안 추천";
    var dots = el("span", "dots");
    for (var k = 0; k < D.total; k++) dots.appendChild(el("i", k < n ? "on" : ""));
    s.appendChild(dots);
    s.appendChild(document.createTextNode("AI " + n + "/" + D.total));
    return s;
  }

  function rowEl(r, kind) {
    var p = r.p, w = p.w[S.day];
    var li = el("li", "row " + kind);
    var th = el("a", "thumb" + (p.ph ? "" : " none"));
    th.href = p.u;
    th.tabIndex = -1;
    th.setAttribute("aria-hidden", "true");
    if (p.ph) {
      th.title = p.ph.c;
      var img = el("img");
      img.src = p.ph.s; img.width = 96; img.height = 72; img.alt = ""; img.loading = "lazy"; img.decoding = "async";
      th.appendChild(img);
    } else {
      th.appendChild(el("span", "", p.n.slice(0, 1)));
    }
    li.appendChild(th);
    var head = el("div", "head");
    var a = el("a", "pname", p.n);
    a.href = p.u;
    head.appendChild(a);
    var meta = el("span", "meta");
    meta.appendChild(aiBadge(p.a));
    meta.appendChild(el("span", "", p.t.map(function (k) { return D.themes[k] || k; }).join(" · ")));
    meta.appendChild(el("span", "", Math.round(r.d) + "km"));
    var src = el("a", "src", "GenRank.com 순위");
    src.href = "https://www.genrank.com/ko-kr/e/" + encodeURIComponent(p.s);
    src.rel = "noopener";
    meta.appendChild(src);
    head.appendChild(meta);
    li.appendChild(head);
    li.appendChild(sideEl(w));
    var main = el("div", "body");
    if (kind === "avoid") {
      main.appendChild(el("p", "why bad", "AI는 추천했지만 " + w.r));
      // 다른 날은 괜찮으면 날을 바꾸자고 제안한다
      var od = S.day === "sat" ? "sun" : "sat", ow = p.w[od];
      if (ow && ow.v !== "bad") {
        var alt = el("p", "alt " + ow.v, (od === "sun" ? "일요일 " + D.sun : "토요일 " + D.sat) + "은 " +
          (WORD[ow.i] || "") + " " + t(ow.x) + "/" + t(ow.m) + " · " + (ow.v === "good" ? "가기 좋아요" : "애매해요") + " ");
        var sw = el("button", "swap", (od === "sun" ? "일요일" : "토요일") + " 판 보기");
        sw.type = "button";
        sw.addEventListener("click", function () {
          setDay(od);
          var h = $("#s-good");
          if (h) h.scrollIntoView({ behavior: "smooth", block: "start" });
        });
        alt.appendChild(sw);
        main.appendChild(alt);
      }
      if (p.y) {  // 그럼 언제 가면 좋은가 (build.py best_line 과 같다)
        var ys = pcts(p.y), top = Math.max.apply(null, ys);
        var wp = el("p", "when", "제철 주말은 ");
        wp.appendChild(el("b", "", wk(addDays(D.satISO, 7 * (ys.indexOf(top) + 1)))));
        wp.appendChild(document.createTextNode(" "));
        wp.appendChild(el("span", "", "지난 10년 이 무렵, " + D.words[p.yk] + " " + top + "%"));
        main.appendChild(wp);
      }
      var pb = planB(p, S.day);
      if (pb) {
        var cw = pb.c.w[S.day];
        var pl = el("p", "planb", "이번엔 대신 " + pb.k);
        var pa = el("a", "", pb.c.n);
        pa.href = pb.c.u;
        pl.appendChild(pa);
        pl.appendChild(document.createTextNode(" "));
        pl.appendChild(el("span", "", "여기서 " + Math.round(pb.d) + "km · " + (WORD[cw.i] || "") + " " + t(cw.x) + "/" + t(cw.m) +
          " · AI " + pb.c.a + "/" + D.total + " 추천"));
        main.appendChild(pl);
      }
    }
    if (kind === "snow") main.appendChild(el("p", "why snow", "최근 사흘 눈 " + p.rs + "cm · 주말 낮 기온 영하권"));
    if (p.q && (kind === "avoid" || kind === "good")) {
      var bq = el("blockquote");
      bq.appendChild(el("p", "", "“" + p.q.x + "”"));
      var cite = el("cite", "", p.q.m + " · ");
      var qa = el("a", "", "질문: " + p.q.qq);
      qa.href = "https://www.genrank.com/ko-kr/q/" + encodeURIComponent(p.q.qs);
      qa.rel = "noopener";
      cite.appendChild(qa);
      bq.appendChild(cite);
      main.appendChild(bq);
    }
    // 바로 할 일
    var acts = el("div", "ract");
    var nav = el("a", "", "길찾기");
    nav.href = "https://map.kakao.com/link/to/" + encodeURIComponent(p.n) + "," + p.la + "," + p.lo;
    nav.rel = "noopener";
    acts.appendChild(nav);
    var dateIso = S.day === "sat" ? D.satISO : D.sunISO;
    var dayLabel = S.day === "sat" ? D.sat : D.sun;
    var note = dayLabel + " " + (WORD[w.i] || "") + " " + t(w.x) + "/" + t(w.m) + ", 강수 " + (w.p == null ? "–" : w.p) + "%";
    var ics = el("button", "", "일정 넣기");
    ics.type = "button";
    ics.addEventListener("click", function () { dayEvent(p.n, dateIso, note + " · AI " + p.a + "/" + D.total + " 추천", absUrl(p.u)); });
    acts.appendChild(ics);
    var sh = el("button", "", "보내기");
    sh.type = "button";
    sh.addEventListener("click", function () { share(p.n + " 어때? " + note + " (AI " + p.a + "곳 추천)", absUrl(p.u), sh); });
    acts.appendChild(sh);
    var wb = el("button", "watchb");
    wb.type = "button";
    wb.dataset.slug = p.s;
    watchBtn(wb, p.s);
    wb.addEventListener("click", function () { toggleWatch(p.s); syncWatch(p.s); });
    acts.appendChild(wb);
    main.appendChild(acts);
    li.appendChild(main);
    return li;
  }

  function sideEl(w) {
    var side = el("div", "side");
    var cell = el("span", "wxcell " + w.v);
    cell.appendChild(svgIcon(w.i));
    var txt = el("span");
    var b = el("b", "", WORD[w.i] || "");
    txt.appendChild(b);
    txt.appendChild(document.createTextNode(" " + t(w.x) + "/" + t(w.m)));
    txt.appendChild(el("small", "", "강수 " + (w.p == null ? "–" : w.p) + "%"));
    cell.appendChild(txt);
    side.appendChild(cell);
    return side;
  }

  var EMPTY = N.empty;  // 칸마다 결과가 없을 때의 문구 (good, avoid, snow, indoor)

  // 지켜보는 곳: 출발지·거리와 상관없이 토·일 판정을 함께 보여 준다 (다시 와서 제일 먼저 볼 것)
  function renderWatch() {
    var box = $("#s-watch"), ol = $("#watch");
    if (!box || !ol) return;
    var list = getWatch().map(function (sl) { return BY[sl]; }).filter(Boolean);
    box.hidden = !list.length;
    ol.textContent = "";
    var o = originCoord();
    list.forEach(function (p) {
      var li = el("li", "w");
      var a = el("a", "pname", p.n);
      a.href = p.u;
      li.appendChild(a);
      if (o && p.la != null) li.appendChild(el("span", "dist", Math.round(km(o, [p.la, p.lo])) + "km"));
      ["sat", "sun"].forEach(function (k) {
        var w = p.w[k];
        if (!w) return;
        var c = el("span", "wd " + w.v);
        c.appendChild(el("b", "", k === "sat" ? "토" : "일"));
        c.appendChild(document.createTextNode(" " + (WORD[w.i] || "") + " " + t(w.x) + "/" + t(w.m) + " · " +
          ({ good: "좋음", meh: "애매", bad: "피하세요" })[w.v]));
        li.appendChild(c);
      });
      var x = el("button", "unwatch", "빼기");
      x.type = "button";
      x.setAttribute("aria-label", p.n + " 지켜보기 그만");
      x.addEventListener("click", function () { toggleWatch(p.s); syncWatch(p.s); });
      li.appendChild(x);
      ol.appendChild(li);
    });
  }

  // 같은 곳이 여러 칸에 나올 수 있어 버튼을 모두 맞춘다. 목록이 위에 생겨도 보던 자리는 그대로 둔다
  function syncWatch(slug) {
    var btn = $$(".watchb").filter(function (b) { return b.dataset.slug === slug; });
    var y = btn.length ? btn[0].getBoundingClientRect().top : null;
    btn.forEach(function (b) { watchBtn(b, slug); });
    renderWatch();
    if (y != null) window.scrollBy(0, btn[0].getBoundingClientRect().top - y);
  }

  function render() {
    if (BOARD) drawBoard();
    var u = new URLSearchParams();
    if (S.origin !== "서울" && S.origin !== "내 위치") u.set("from", S.origin);
    if (BOARD) {
      if (S.day !== "sat") u.set("day", S.day);
      if (S.theme !== "all") u.set("theme", S.theme);
      if (S.range !== "day") u.set("range", S.range);
      if (S.view === "map") u.set("view", "map");
    }
    if (WD.sharedCal) u.set("cal", WD.sharedCal);
    if (WD.since) u.set("since", WD.since);  // 한 주 전에 다녀간 사람의 화면 미리 보기 (since.js)
    var qs = u.toString();
    try { history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + location.hash); } catch (err) { /* file:// 등 */ }
    try { localStorage.setItem("weekend-prefs", JSON.stringify({ origin: S.origin, coord: S.coord, theme: S.theme, range: S.range })); } catch (err) { /* 저장 불가 브라우저 */ }
  }

  function drawBoard() {
    renderWatch();
    var res = pick();
    ["good", "avoid", "snow", "indoor"].forEach(function (k) {
      var ol = $("#" + k);
      ol.textContent = "";
      if (!res[k].length) {
        var li = el("li", "empty", EMPTY[k]);
        var wider = { near: "day", day: "any" }[S.range];
        var label = wider === "day" ? "150km까지 넓히기" : "전국으로 넓히기";
        if (k === "avoid" || k === "snow") {
          // 거리 안에 없어도 전국엔 있을 수 있다: 몇 곳인지 알려 주고 넓히게 한다
          wider = null;
          if (S.range !== "any") {
            var keep = S.range;
            S.range = "any";
            var n = pick()[k].length;
            S.range = keep;
            if (n) { wider = "any"; label = "전국 " + n + "곳 보기"; }
          }
        }
        if (wider && k !== "indoor") {
          var b = el("button", "widen", label);
          b.type = "button";
          b.addEventListener("click", function () { S.range = wider; $("#range").value = wider; render(); });
          li.appendChild(document.createTextNode(" "));
          li.appendChild(b);
        }
        ol.appendChild(li);
        return;
      }
      res[k].forEach(function (r) { ol.appendChild(rowEl(r, k)); });
    });
    var cnt = $("#count");
    if (cnt) cnt.textContent = "가기 좋은 곳 " + res.good.length + "곳, 피할 곳 " + res.avoid.length + "곳";
    ["good", "avoid", "snow", "indoor"].forEach(function (k) {
      var n = $("#n-" + k);
      if (n) { n.textContent = res[k].length; n.parentNode.classList.toggle("zero", !res[k].length); }
    });
    var cond = $("#cond"), rsel = $("#range");
    if (cond) cond.textContent = S.origin + " · " + (S.day === "sat" ? D.sat : D.sun) + " · " +
      (rsel && rsel.selectedIndex >= 0 ? rsel.options[rsel.selectedIndex].textContent : "");
    var themeName = S.theme === "all" ? "" : " " + (D.themes[S.theme] || "");
    $("#h-good").textContent = S.origin + "에서 " + (S.day === "sat" ? "토요일" : "일요일") + "에 가기 좋은" + themeName + " 곳";
    renderMap();
  }

  // 조건 바꾸기 (이번 주말 판에만 있다)
  var sel = $("#origin");
  if (!BOARD) { render(); return; }
  if (S.origin === "내 위치") {
    var opt = el("option", "", "내 위치");
    opt.value = "내 위치";
    sel.insertBefore(opt, sel.firstChild);
  }
  sel.value = S.origin;
  sel.addEventListener("change", function () { WD.setOrigin(sel.value); });
  $("#range").value = S.range;
  $("#range").addEventListener("change", function () { S.range = $("#range").value; render(); });
  function setDay(d) {
    S.day = d;
    $$(".seg button").forEach(function (x) {
      var on = x.getAttribute("data-day") === d;
      x.classList.toggle("on", on); x.setAttribute("aria-pressed", on);
    });
    render();
  }
  $$(".seg button").forEach(function (b) {
    var isOn = b.getAttribute("data-day") === S.day;
    b.classList.toggle("on", isOn);
    b.setAttribute("aria-pressed", isOn);
    b.addEventListener("click", function () { setDay(b.getAttribute("data-day")); });
  });
  $$(".chip").forEach(function (b) {
    if (b.getAttribute("data-theme") === S.theme) {
      $$(".chip").forEach(function (x) { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); });
    }
    b.addEventListener("click", function () {
      S.theme = b.getAttribute("data-theme");
      $$(".chip").forEach(function (x) { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); });
      render();
    });
  });
  $("#geo").addEventListener("click", function () {
    if (!navigator.geolocation) { status.textContent = N.error.geo_unsupported; return; }
    status.textContent = N.slow.geo;
    status.style.color = "var(--muted)";
    navigator.geolocation.getCurrentPosition(function (pos) {
      S.coord = [pos.coords.latitude, pos.coords.longitude];
      S.origin = "내 위치";
      if (!$("option[value='내 위치']", sel)) {
        var o = el("option", "", "내 위치");
        o.value = "내 위치";
        sel.insertBefore(o, sel.firstChild);
      }
      sel.value = "내 위치";
      status.textContent = "";
      status.style.color = "";
      render();
      originChanged();
    }, function (err) {
      status.style.color = "";
      status.textContent = err.code === 1 ? N.error.geo_denied : N.error.geo_fail;
    }, { timeout: 10000, maximumAge: 600000 });
  });
  $("#remind").addEventListener("click", function () {
    var now = new Date(), fri = new Date(now);
    fri.setDate(now.getDate() + ((5 - now.getDay() + 7) % 7));
    var d = fri.getFullYear() + pad(fri.getMonth() + 1) + pad(fri.getDate());
    var u0 = new URL(location.href.split("#")[0]);
    var wl = getWatch();
    if (wl.length) u0.searchParams.set("watch", wl.join(","));
    if (S.origin !== "서울" && S.origin !== "내 위치") u0.searchParams.set("from", S.origin);
    var url = u0.href;
    download("weekend-friday.ics", icsText([
      "BEGIN:VEVENT", "UID:friday-weekend@ai-weekend", "DTSTAMP:" + new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z",
      "DTSTART;TZID=Asia/Seoul:" + d + "T200000", "DURATION:PT10M", "RRULE:FREQ=WEEKLY;BYDAY=FR",
      "SUMMARY:이번 주말 가도 될까 (AI 추천 × 주말 예보)", "DESCRIPTION:" + esc(url), "URL:" + url,
      "BEGIN:VALARM", "TRIGGER:PT0M", "ACTION:DISPLAY", "DESCRIPTION:주말판 확인", "END:VALARM", "END:VEVENT"]));
  });

  var sf = $("#share-fact");
  if (sf) sf.addEventListener("click", function () {
    var txt = $$("#fact li").map(function (li) { return "· " + li.textContent.trim(); }).join("\n");
    share($("h1").textContent.replace(/\s+/g, " ").trim() + "\n" + txt, location.href.split("?")[0], sf);
  });

  // 요약 줄의 바로가기: 지도 보기 중이면 목록으로 돌려 놓고 해당 칸으로 간다
  $$(".jl a").forEach(function (a) {
    a.addEventListener("click", function () { if (S.view === "map") setView("list"); });
  });
  $$(".viewbar button").forEach(function (b) {
    b.addEventListener("click", function () { setView(b.getAttribute("data-view")); });
  });
  if (S.view === "map") setView("map"); else render();
})();
