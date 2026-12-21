// AI 속마음: 퀴즈와 공유 버튼. 데이터는 빌드 때 HTML에 구워 둔 JSON만 쓴다.
(function () {
  "use strict";

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function pct(v) { return v == null ? "–" : Math.round(v * 100) + "%"; }

  // 질문 하나 만들기
  function makeQuestion(item, allowSolo) {
    var brands = item.brands;
    if (allowSolo && item.solo && Math.random() < 0.4) {
      var solo = brands.filter(function (b) { return b.name === item.solo.brand; })[0];
      var mi = item.models.indexOf(item.solo.model);
      if (solo && mi >= 0) {
        var others = shuffle(brands.filter(function (b) { return b !== solo; })).slice(0, 3);
        return {
          cat: item.cat, key: item.key,
          text: "“" + item.cat + "” 추천에서 " + item.solo.model + "만 유난히 많이 언급한 곳은?",
          choices: shuffle([solo].concat(others)), answer: solo.name,
          explain: function (b) { return item.solo.model + " " + pct(b.rates[mi]) + " · AI 평균 " + pct(b.mean); },
          value: function (b) { return b.rates[mi] || 0; }
        };
      }
    }
    // 화면에 보여 주는 값(AI 평균 언급률)과 정답이 항상 일치하도록 언급률 1위를 정답으로 삼는다
    var byMean = brands.slice().sort(function (a, b) { return b.mean - a.mean; });
    var top = byMean[0];
    var rest = shuffle(byMean.slice(1)).slice(0, 3);
    return {
      cat: item.cat, key: item.key,
      text: "AI " + item.models.length + "종에게 “" + item.cat + "” 추천을 물었습니다. 가장 많이 추천받은 곳은?",
      choices: shuffle([top].concat(rest)), answer: top.name,
      explain: function (b) { return "AI 평균 " + pct(b.mean) + " 추천"; },
      value: function (b) { return b.mean; }
    };
  }

  function runQuiz(root, questions, onDone) {
    var body = root.querySelector(".quiz-body");
    var i = 0, score = 0;

    function show() {
      body.textContent = "";
      if (i >= questions.length) return onDone(body, score, questions.length);
      var q = questions[i];
      if (questions.length > 1) body.appendChild(el("p", "step", (i + 1) + " / " + questions.length));
      body.appendChild(el("p", "q", q.text));
      var box = el("div", "choices");
      q.choices.forEach(function (b) {
        var btn = el("button", "choice", b.name);
        btn.type = "button";
        btn.addEventListener("click", function () { answer(b, box, q); });
        box.appendChild(btn);
      });
      body.appendChild(box);
    }

    function answer(picked, box, q) {
      var right = picked.name === q.answer;
      if (right) score++;
      var max = Math.max.apply(null, q.choices.map(q.value)) || 1;
      box.textContent = "";
      q.choices.slice().sort(function (a, b) { return q.value(b) - q.value(a); }).forEach(function (b) {
        var row = el("div", "bar" + (b.name === q.answer ? " ok" : "") + (b === picked && !right ? " no" : ""));
        var fill = el("span", "fill");
        fill.style.width = Math.max(4, Math.round(q.value(b) / max * 100)) + "%";
        row.appendChild(fill);
        row.appendChild(el("span", "lbl", b.name));
        row.appendChild(el("span", "val", q.explain(b)));
        box.appendChild(row);
      });
      body.appendChild(el("p", "result " + (right ? "good" : "bad"), right ? "정답! AI들과 생각이 같네요." : "아쉬워요. 정답은 " + q.answer + "입니다."));
      var nav = el("div", "nav");
      var more = el("a", "btn ghost", "이 분야 자세히 보기");
      more.href = (location.pathname.indexOf("/c/") >= 0 ? "" : "c/") + encodeURIComponent(q.key) + ".html";
      nav.appendChild(more);
      if (questions.length > 1) {
        var next = el("button", "btn", i + 1 < questions.length ? "다음 문제" : "결과 보기");
        next.type = "button";
        next.addEventListener("click", function () { i++; show(); });
        nav.appendChild(next);
      }
      body.appendChild(nav);
    }
    show();
  }

  function finish(body, score, total) {
    body.appendChild(el("p", "q", total + "문제 중 " + score + "문제 맞혔어요"));
    var msg = score === total ? "당신이 바로 AI의 속마음을 읽는 사람." :
      score >= total / 2 ? "AI와 꽤 통하는 편이네요." : "AI들은 당신과 다른 곳을 추천하고 있었어요.";
    body.appendChild(el("p", "result good", msg));
    var nav = el("div", "nav");
    var again = el("button", "btn", "다시 하기");
    again.type = "button";
    again.addEventListener("click", function () { location.hash = "quiz"; location.reload(); });
    var share = el("button", "btn ghost", "점수 공유하기");
    share.type = "button";
    share.setAttribute("data-share", "AI 속마음 퀴즈 " + total + "문제 중 " + score + "문제 맞힘. AI들의 추천, 맞힐 수 있어?");
    nav.appendChild(share); nav.appendChild(again);
    body.appendChild(nav);
    bindShare(share);
  }

  function bindShare(btn) {
    btn.addEventListener("click", function () {
      var text = btn.getAttribute("data-share");
      var url = location.href.split("#")[0];
      if (navigator.share) {
        navigator.share({ title: "AI 속마음", text: text, url: url }).catch(function () {});
      } else if (navigator.clipboard) {
        navigator.clipboard.writeText(text + " " + url).then(function () {
          btn.textContent = "링크를 복사했어요";
        });
      }
    });
  }

  document.querySelectorAll("[data-pool]").forEach(function (root) {
    var pool;
    try { pool = JSON.parse(root.getAttribute("data-pool")); } catch (err) { return; }
    var qs = shuffle(pool).slice(0, 5).map(function (it) { return makeQuestion(it, true); });
    if (qs.length) runQuiz(root, qs, finish);
  });
  document.querySelectorAll("[data-quiz]").forEach(function (root) {
    var item;
    try { item = JSON.parse(root.getAttribute("data-quiz")); } catch (err) { return; }
    if (!item) { root.remove(); return; }
    runQuiz(root, [makeQuestion(item, false)], function () {});
  });
  document.querySelectorAll("button[data-share]").forEach(bindShare);
})();
