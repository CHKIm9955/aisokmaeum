// 다시 올 이유를 맡는 스크립트 (모든 쪽에서 돈다).
//  1. 맨 위 머리줄의 '다음 판 D-n' 을 빌드한 날이 아니라 지금 보는 날(한국 시간) 기준으로 다시 센다.
//  2. 첫 화면 '지난 판과 달라진 것': 다시 온 사람에게는 지난 방문 때 본 제철 소식 목록과 견줘
//     '지난 방문 뒤 달라진 것'(새로 오른 곳, 제철이 지나간 곳, 새 측정 주에 순위가 오른 곳)으로 바꿔 쓴다.
//  3. 담아 둔 곳(여행 달력에 담은 제철 주말)마다 몇 주 남았는지, 이번 주말이면 실제 예보 판정을 먼저 보여 준다.
//  4. 제철 소식 캘린더 구독 주소를 복사한다.
// 지난 방문은 이 기기에만 둔다 (localStorage 'weekend-seen': 판 날짜, 측정 주, 그때 제철 소식에 실린 곳). 서버로 보내는 것은 없다.
// 주소에 ?since=last 를 붙이면 한 주 전에 다녀간 사람의 화면을 미리 본다 (저장된 기록은 건드리지 않는다).
(function () {
  "use strict";
  var W = window.WD;
  if (!W) return;
  var $ = W.$, el = W.el, N = W.N;
  var DAY = 864e5;
  function todayKST() { return new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); }
  function days(a, b) { return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / DAY); }
  function md(iso) { return +iso.slice(5, 7) + "/" + +iso.slice(8, 10); }

  // ------------------------------------------------ 1. 다음 판까지 남은 날
  var ne = $("#next-ed"), dd = $("#dday");
  if (ne && dd) {
    var left = days(todayKST(), ne.getAttribute("data-date"));
    dd.textContent = left > 0 ? "D-" + left : left === 0 ? "오늘 아침" : "새로 고치면 새 판";
  }

  // ------------------------------------------------ 4. 구독 주소 복사
  var copy = $("#feed-copy"), fmsg = $("#feed-msg");
  if (copy) copy.addEventListener("click", function () {
    var url = copy.getAttribute("data-url");
    var done = function () { fmsg.classList.add("ok"); fmsg.textContent = "구독 주소를 복사했어요. 캘린더 앱의 'URL로 추가'에 붙여 넣으세요."; };
    var fail = function () { fmsg.classList.remove("ok"); fmsg.textContent = N.error.copy + ". 이 주소를 직접 복사해 주세요: " + url; };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, fail); else fail();
  });

  // ------------------------------------------------ 2. 지난 방문 뒤 달라진 것 (첫 화면)
  var D = W.D, BY = W.BY, box = $("#since");
  if (!D || !BY || !box || !D.news) return;
  var KEY = "weekend-seen";
  var cur = { ed: D.satISO, wk: D.week || "", news: D.news.map(function (r) { return r[0]; }) };
  var preview = W.since === "last";  // app.js 가 주소에서 읽어 둔다
  function load(store) { try { return JSON.parse(store.getItem(KEY) || "null"); } catch (err) { return null; } }
  var prev;
  if (preview) {
    prev = { ed: W.addDays(D.satISO, -7), wk: D.week ? W.addDays(D.week, -7) : "", news: D.prevNews || [], at: Date.now() - 7 * DAY };
  } else {
    // 같은 방문 안에서 새로 고쳐도 같은 안내가 남도록, 이번 방문이 시작될 때의 기록을 탭에 따로 둔다
    prev = load(sessionStorage);
    if (!prev) {
      prev = load(localStorage);
      try { sessionStorage.setItem(KEY, JSON.stringify(prev || { first: true })); } catch (err) { /* 저장 불가 브라우저 */ }
    }
    try { localStorage.setItem(KEY, JSON.stringify({ ed: cur.ed, wk: cur.wk, news: cur.news, at: Date.now() })); } catch (err) { /* 저장 불가 브라우저 */ }
    if (prev && prev.first) prev = null;
  }
  if (prev && !(prev.ed && Array.isArray(prev.news))) prev = null;

  function place(slug) {
    var p = BY[slug], a = el("a", "", p.n);
    a.href = p.u;
    return a;
  }
  function item(label, nodes, empty) {
    var li = el("li");
    li.appendChild(el("b", "", label));
    li.appendChild(document.createTextNode(" "));
    if (!nodes.length) li.appendChild(document.createTextNode(empty));
    nodes.forEach(function (n, i) {
      var more = i < nodes.length - 1, ci = n.className === "ci";
      li.appendChild(n);
      // 줄이 바뀔 때 쉼표가 앞 항목에 붙어 있게 한다
      if (more && ci) n.appendChild(document.createTextNode(","));
      if (more) li.appendChild(document.createTextNode(ci ? " " : ", "));
    });
    return li;
  }
  function withNote(slug, note) {
    var f = el("span", "ci");
    f.appendChild(place(slug));
    f.appendChild(document.createTextNode(" "));
    f.appendChild(el("small", "", note));
    return f;
  }
  function whenText(r) {
    var k = r[1];
    return (r[2] === "snow" ? "눈꽃 " : "") + W.wk(W.addDays(D.satISO, 7 * (k + 1))) + (k < 0 ? " 이번 주말" : "");
  }

  var told = [], seenOn = "";  // 맨 위 한 줄에 먼저 알릴 것
  if (prev) {
    seenOn = md(new Date((prev.at || Date.now()) + 9 * 3600e3).toISOString().slice(0, 10));
    var newEd = prev.ed !== cur.ed, newWk = !!cur.wk && prev.wk !== cur.wk;
    box.classList.add("back");
    for (var up = box.parentElement && box.parentElement.closest("details"); up; up = up.parentElement && up.parentElement.closest("details")) up.open = true;
    box.open = true;  // 다시 온 사람에게는 접어 둔 이 구획을 펼쳐서 보여 준다
    if (newEd || newWk) {
      var list = $("#since-list"), up = $("#since-up");
      $("#since-t").textContent = "지난 방문 뒤 달라진 것";
      $("#since-s").textContent = seenOn + " 방문" + (newEd ? " · " + W.wk(prev.ed) + " 판 → " + W.wk(cur.ed) + " 판" : " · 같은 주말판") +
        (newWk ? " · 새 측정 주 " + md(cur.wk) : "");
      list.textContent = "";
      var fresh = [], gone = [];
      if (newEd) {
        fresh = D.news.filter(function (r) { return prev.news.indexOf(r[0]) < 0 && BY[r[0]]; });
        gone = prev.news.filter(function (s) { return cur.news.indexOf(s) < 0 && BY[s]; });
        if (fresh.length) list.appendChild(item("새로 제철 소식에 오른 곳", fresh.slice(0, 4).map(function (r) { return withNote(r[0], whenText(r)); }), ""));
        if (gone.length) list.appendChild(item("제철이 지나간 곳", gone.slice(0, 4).map(place), ""));
        if (fresh.length) told.push("새로 제철 소식에 오른 곳 " + fresh.length + "곳");
        if (gone.length) told.push("제철이 지나간 곳 " + gone.length + "곳");
      }
      if (newWk && up) {
        list.appendChild(up);
        told.push("AI 추천 순위가 오른 곳 " + up.querySelectorAll(".ci").length + "곳");
      }
      if (newEd && !fresh.length && !gone.length) {
        list.appendChild(item("제철 소식에 실린 곳", [], "그때 본 " + cur.news.length + "곳 그대로입니다. 저마다 한 주씩 가까워졌고, 이번 주말 곳에는 새 예보가 붙었습니다."));
        told.push("제철 소식 " + cur.news.length + "곳이 한 주씩 가까워짐");
      }
    } else {
      $("#since-s").textContent += " · " + seenOn + " 방문 때와 같은 판";
    }
  }

  // ------------------------------------------------ 3. 담아 둔 곳: 몇 주 남았나, 이번 주말이면 실제 예보
  var mine = $("#since-mine"), pins = [];
  try { pins = (JSON.parse(localStorage.getItem("weekend-cal") || "{}") || {}).pin || []; } catch (err) { pins = []; }
  pins = pins.filter(function (x) { return x && BY[x.s] && x.d >= D.satISO; }).sort(function (a, b) { return a.d < b.d ? -1 : 1; });
  if (pins.length) {
    mine.textContent = "";
    mine.classList.add("mine");
    mine.appendChild(el("b", "", "담아 둔 곳 " + pins.length + "곳"));
    pins.slice(0, 4).forEach(function (x) {
      var weeks = Math.round(days(D.satISO, x.d) / 7), p = BY[x.s], w = p.w && p.w.sat;
      var note = W.wk(x.d) + (weeks <= 0 ? " 이번 주말" : weeks === 1 ? " 다음 주말" : " " + weeks + "주 뒤");
      if (weeks <= 0 && w) note += " · " + D.sat + " 예보 " + (W.WORD[w.i] || "") + " " + { good: "가기 좋아요", meh: "애매해요", bad: "피하세요" }[w.v];
      mine.appendChild(withNote(x.s, note));
    });
    if (pins.length > 4) mine.appendChild(document.createTextNode("외 " + (pins.length - 4) + "곳 "));
    var go = el("a", "", "내 달력 보기");
    go.href = "#cal";
    mine.appendChild(go);
    var near = Math.round(days(D.satISO, pins[0].d) / 7);
    told.push("담아 둔 " + BY[pins[0].s].n + (near <= 0 ? " 이번 주말" : near === 1 ? " 다음 주말" : " " + near + "주 뒤"));
  } else if (prev) {
    mine.textContent = "담아 둔 곳이 없습니다. 제철 주말을 내 달력에 담아 두면, 다시 올 때 몇 주 남았는지부터 보여 드립니다.";
  }

  // 다시 온 사람에게는 첫 화면 맨 위 한 줄로 먼저 알린다 (누르면 '달라진 것'으로 내려간다)
  var line = $("#back");
  if (line && told.length) {
    // 첫 HTML 에서는 붙여 넣기 칸 아래에 숨겨 두고(칸이 첫 HTML 앞쪽에 오게), 보여 줄 때 본문 맨 위로 올린다
    var main = $("main");
    if (main && main.firstElementChild !== line) main.insertBefore(line, main.firstElementChild);
    line.appendChild(el("b", "", seenOn ? seenOn + " 방문 뒤" : "담아 둔 곳"));
    line.appendChild(document.createTextNode(" " + told.join(" · ") + " "));
    var see = el("a", "", "달라진 것 보기");
    see.href = "#since";
    line.appendChild(see);
    line.hidden = false;
  }
})();
