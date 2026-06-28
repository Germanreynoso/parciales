/* app.js — router + vistas de Cultivo (SPA sin build). */
(function () {
  "use strict";
  var DATA = window.STUDY_DATA || { questions: [], temas: [], summaries: {}, meta: {} };
  var Q = DATA.questions || [];
  var TEMAS = DATA.temas || [];
  var Store = window.Store, AI = window.AI;

  /* ---------------- helpers DOM ---------------- */
  function el(tag, props) {
    var n = document.createElement(tag);
    props = props || {};
    for (var k in props) {
      if (k === "class") n.className = props[k];
      else if (k === "html") n.innerHTML = props[k];
      else if (k === "text") n.textContent = props[k];
      else if (k.slice(0, 2) === "on" && typeof props[k] === "function") n.addEventListener(k.slice(2), props[k]);
      else if (props[k] != null) n.setAttribute(k, props[k]);
    }
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c == null) continue;
      if (Array.isArray(c)) c.forEach(function (x) { if (x != null) n.appendChild(typeof x === "string" ? document.createTextNode(x) : x); });
      else n.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    }
    return n;
  }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function plural(n, s, p) { return n + " " + (n === 1 ? s : (p || s + "s")); }

  /* ---------------- iconos ---------------- */
  var IC = {
    inicio: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
    practica: 'M9 11l3 3 8-8M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11',
    simulacro: 'M12 8v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9 1h6',
    resumenes: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20M4 19.5A2.5 2.5 0 0 0 6.5 22H20V2H6.5A2.5 2.5 0 0 0 4 4.5v15z',
    flashcards: 'M3 7l9-4 9 4-9 4-9-4zM3 12l9 4 9-4M3 17l9 4 9-4',
    tutor: 'M21 11.5a8.38 8.38 0 0 1-8.5 8.5 8.5 8.5 0 0 1-3.8-.9L3 21l1.9-5.7A8.5 8.5 0 0 1 12.5 3 8.38 8.38 0 0 1 21 11.5z',
  };
  function icon(name, cls) {
    var s = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(s, "svg");
    svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor"); svg.setAttribute("stroke-width", "1.9");
    svg.setAttribute("stroke-linecap", "round"); svg.setAttribute("stroke-linejoin", "round");
    if (cls) svg.setAttribute("class", cls);
    var p = document.createElementNS(s, "path"); p.setAttribute("d", IC[name]); svg.appendChild(p);
    return svg;
  }
  // placa de Petri con anillo de progreso (firma visual)
  function plate(pct, size, colorA, colorB) {
    size = size || 64; pct = Math.max(0, Math.min(100, pct || 0));
    var s = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(s, "svg");
    svg.setAttribute("viewBox", "0 0 100 100"); svg.setAttribute("width", size); svg.setAttribute("height", size);
    var r = 42, c = 2 * Math.PI * r;
    function circ(rr, stroke, w, dash) {
      var ci = document.createElementNS(s, "circle");
      ci.setAttribute("cx", 50); ci.setAttribute("cy", 50); ci.setAttribute("r", rr);
      ci.setAttribute("fill", "none"); ci.setAttribute("stroke", stroke); ci.setAttribute("stroke-width", w);
      if (dash) { ci.setAttribute("stroke-dasharray", c); ci.setAttribute("stroke-dashoffset", c * (1 - pct / 100));
        ci.setAttribute("stroke-linecap", "round"); ci.setAttribute("transform", "rotate(-90 50 50)"); }
      return ci;
    }
    svg.appendChild(circ(r, "#e1e9e4", 7));
    svg.appendChild(circ(r, colorA || "#6a2cb0", 7, true));
    svg.appendChild(circ(22, (colorB || "#0e8c7f") + "55", 5));
    var dot = document.createElementNS(s, "circle");
    dot.setAttribute("cx", 50); dot.setAttribute("cy", 50); dot.setAttribute("r", 5); dot.setAttribute("fill", colorB || "#0e8c7f");
    svg.appendChild(dot);
    return svg;
  }
  function brandGlyph() {
    var s = "http://www.w3.org/2000/svg", svg = document.createElementNS(s, "svg");
    svg.setAttribute("viewBox", "0 0 32 32"); svg.setAttribute("width", 30); svg.setAttribute("height", 30); svg.setAttribute("class", "plate-glyph");
    function ci(r, st, w, f) { var c = document.createElementNS(s, "circle"); c.setAttribute("cx", 16); c.setAttribute("cy", 16); c.setAttribute("r", r); c.setAttribute("fill", f || "none"); if (st) { c.setAttribute("stroke", st); c.setAttribute("stroke-width", w); } return c; }
    svg.appendChild(ci(13, "#9a6be0", 2.5)); svg.appendChild(ci(6.5, "#16c2ad", 2)); svg.appendChild(ci(1.7, null, 0, "#ff6f91"));
    return svg;
  }

  /* ---------------- meta de temas ---------------- */
  function temasBy(parcial, subject) {
    return TEMAS.filter(function (t) {
      return (parcial === "all" || t.parcial === parcial) && (subject === "all" || t.subject === subject) && t.count > 0;
    });
  }
  function subjLabel(s) { return s === "Microbiologia" ? "Microbiología" : "Parasitología"; }
  function subjClass(s) { return s === "Microbiologia" ? "micro" : "parasito"; }

  /* ================= NAV ================= */
  var ROUTES = [
    { id: "inicio", label: "Inicio", icon: "inicio" },
    { id: "practica", label: "Práctica", icon: "practica" },
    { id: "simulacro", label: "Simulacro", icon: "simulacro" },
    { id: "resumenes", label: "Resúmenes", icon: "resumenes" },
    { id: "flashcards", label: "Flashcards", icon: "flashcards" },
    { id: "tutor", label: "Tutor IA", icon: "tutor" },
  ];
  function renderNav() {
    var sb = document.getElementById("sidebar"); clear(sb);
    sb.appendChild(el("div", { class: "brand" }, brandGlyph(), el("div", {}, el("b", { text: "Cultivo" }), el("small", { text: "Micro · Parasito" }))));
    ROUTES.forEach(function (r) {
      sb.appendChild(el("button", { class: "nav-item" + (current === r.id ? " active" : ""), onclick: function () { go(r.id); } }, icon(r.icon), el("span", { text: r.label })));
    });
    sb.appendChild(el("div", { class: "nav-spacer" }));
    var mode = AI.online ? el("div", { class: "nav-foot" }, el("span", { class: "dot" }), "Chat IA disponible") : el("div", { class: "nav-foot" }, el("span", { class: "dot off" }), "Modo offline (abrí en Netlify para chat IA)");
    sb.appendChild(mode);
    sb.appendChild(el("div", { class: "nav-foot", html: (DATA.meta && DATA.meta.totalQuestions ? DATA.meta.totalQuestions : Q.length) + " preguntas · 2 parciales" }));

    var tb = document.getElementById("tabbar"); clear(tb);
    ROUTES.forEach(function (r) {
      tb.appendChild(el("button", { class: current === r.id ? "active" : "", onclick: function () { go(r.id); } }, icon(r.icon), el("span", { text: r.label })));
    });
  }

  /* ================= ROUTER ================= */
  var current = "inicio";
  function go(id) { location.hash = "#/" + id; }
  function route() {
    var id = (location.hash.replace(/^#\//, "") || "inicio").split("?")[0];
    if (!ROUTES.some(function (r) { return r.id === id; })) id = "inicio";
    current = id; renderNav();
    var view = document.getElementById("view"); clear(view);
    var wrap = el("div", { class: "view-wrap" });
    view.appendChild(wrap);
    VIEWS[id](wrap);
    view.focus();
    document.querySelector(".main").scrollTop = 0; window.scrollTo(0, 0);
  }

  /* ================= VIEWS ================= */
  var VIEWS = {};

  /* ---- INICIO / dashboard ---- */
  VIEWS.inicio = function (root) {
    var st = Store.stats(Q);
    root.appendChild(el("div", { class: "page-head" },
      el("div", { class: "eyebrow", text: "Consola de estudio" }),
      el("h1", { text: "Dos parciales, un solo cultivo." }),
      el("p", { text: "Banco de " + Q.length + " preguntas reales de exámenes, organizadas por parcial y tema, con la respuesta correcta explicada. Las repetidas están marcadas como prioritarias." })
    ));

    // dos placas de parcial
    var grid = el("div", { class: "grid two" });
    [1, 2].forEach(function (p) {
      var qs = Q.filter(function (q) { return q.parcial === p; });
      var pst = st.byParcial[p];
      var pct = pst.total ? Math.round((pst.seen / pst.total) * 100) : 0;
      var temas = temasBy(p, "all");
      grid.appendChild(el("button", { class: "parcial-plate", onclick: function () { practiceSetup = { parcial: p, subject: "all", temaKey: "all", onlyImportant: false }; go("practica"); } },
        el("div", { class: "ring-wrap" }, plate(pct, 84, p === 1 ? "#6a2cb0" : "#0e8c7f", p === 1 ? "#0e8c7f" : "#6a2cb0")),
        el("div", {},
          el("div", { class: "eyebrow", text: "Parcial " + p }),
          el("h3", { text: p === 1 ? "Respiratorio · Cardio · SNC" : "Gastro · Hepatitis · ITU/ITS · Piel" }),
          el("div", { class: "meta", text: plural(qs.length, "pregunta") + " · " + plural(temas.length, "tema") + " · " + pct + "% visto" }),
          el("div", { class: "tag-row" },
            el("span", { class: "pill micro", text: "Micro " + qs.filter(function (q) { return q.subject === "Microbiologia"; }).length }),
            el("span", { class: "pill parasito", text: "Parasito " + qs.filter(function (q) { return q.subject === "Parasitologia"; }).length })
          )
        )
      ));
    });
    root.appendChild(grid);

    // stats
    var imp = Q.filter(function (q) { return q.important; }).length;
    root.appendChild(el("div", { class: "stat-row" },
      el("div", { class: "stat" }, el("div", { class: "n v", text: st.seen }), el("div", { class: "l", text: "preguntas practicadas" })),
      el("div", { class: "stat" }, el("div", { class: "n t", text: st.accuracy + "%" }), el("div", { class: "l", text: "aciertos" })),
      el("div", { class: "stat" }, el("div", { class: "n a", text: imp }), el("div", { class: "l", text: "repetidas (prioritarias)" })),
      el("div", { class: "stat" }, el("div", { class: "n", text: Store.exams().length }), el("div", { class: "l", text: "simulacros hechos" }))
    ));

    // accesos rápidos
    root.appendChild(el("div", { class: "section-title" }, el("h2", { text: "Empezar ahora" }), el("div", { class: "rule" })));
    var quick = el("div", { class: "grid three" });
    quick.appendChild(quickCard("practica", "Practicar por tema", "Elegí parcial y tema, respondé y mirá la explicación.", "#6a2cb0"));
    quick.appendChild(quickCard("simulacro", "Simulacro cronometrado", "Examen de un parcial entero con nota final.", "#0e8c7f"));
    quick.appendChild(quickCard("tutor", "Preguntarle al tutor", "Resolvé dudas con la IA o el asistente offline.", "#c98a00"));
    root.appendChild(quick);
  };
  function quickCard(route, title, desc, color) {
    return el("button", { class: "card", style: "text-align:left;cursor:pointer;border-left:3px solid " + color, onclick: function () { go(route); } },
      el("h3", { text: title, style: "font-size:16px;margin-bottom:6px" }),
      el("p", { text: desc, style: "color:var(--ink-soft);font-size:13.5px;margin:0" })
    );
  }

  /* ---- PRÁCTICA ---- */
  var practiceSetup = { parcial: "all", subject: "all", temaKey: "all", onlyImportant: false };
  VIEWS.practica = function (root) {
    var s = practiceSetup;
    root.appendChild(el("div", { class: "page-head" }, el("div", { class: "eyebrow", text: "Práctica" }), el("h1", { text: "Banco de preguntas" })));

    var filters = el("div", { class: "filters" });
    // parcial
    filters.appendChild(filterRow("Parcial", [["all", "Ambos"], [1, "Parcial 1"], [2, "Parcial 2"]], s.parcial, function (v) { s.parcial = v; if (!temaValid()) s.temaKey = "all"; rerender(); }));
    // materia
    filters.appendChild(filterRow("Materia", [["all", "Ambas"], ["Microbiologia", "Microbiología"], ["Parasitologia", "Parasitología"]], s.subject, function (v) { s.subject = v; if (!temaValid()) s.temaKey = "all"; rerender(); }));
    // tema
    var temaOpts = [["all", "Todos"]].concat(temasBy(s.parcial, s.subject).map(function (t) { return [t.key, t.label.replace(/\(.*\)/, "").trim()]; }));
    filters.appendChild(filterRow("Tema", temaOpts, s.temaKey, function (v) { s.temaKey = v; rerender(); }));
    // importantes
    var impRow = el("div", { class: "filter-group" }, el("span", { class: "lbl", text: "Filtro" }),
      el("button", { class: "chip" + (s.onlyImportant ? " on imp" : ""), onclick: function () { s.onlyImportant = !s.onlyImportant; rerender(); } }, "★ Solo repetidas/importantes"));
    filters.appendChild(impRow);
    root.appendChild(filters);

    function temaValid() { return s.temaKey === "all" || temasBy(s.parcial, s.subject).some(function (t) { return t.key === s.temaKey; }); }
    function rerender() { VIEWS.practica(clearRoot(root)); }

    var deck = buildDeck(s);
    var holder = el("div", {});
    root.appendChild(holder);
    if (!deck.length) { holder.appendChild(emptyState("No hay preguntas con esos filtros.")); return; }
    runDeck(holder, deck);
  };
  function clearRoot(root) { var v = root.parentNode; clear(v); var w = el("div", { class: "view-wrap" }); v.appendChild(w); return w; }
  function buildDeck(s) {
    var d = Q.filter(function (q) {
      if (s.parcial !== "all" && q.parcial !== s.parcial) return false;
      if (s.subject !== "all" && q.subject !== s.subject) return false;
      if (s.temaKey !== "all" && q.temaKey !== s.temaKey) return false;
      if (s.onlyImportant && !q.important) return false;
      return true;
    });
    return shuffle(d);
  }
  function runDeck(holder, deck) {
    var idx = 0, answered = 0, correct = 0;
    function render() {
      clear(holder);
      if (idx >= deck.length) { holder.appendChild(deckDone(answered, correct, function () { idx = 0; answered = 0; correct = 0; deck = shuffle(deck); render(); })); return; }
      var q = deck[idx];
      var card = el("div", { class: "q-card" });
      // top
      var top = el("div", { class: "q-top" },
        el("span", { class: "pill " + subjClass(q.subject), text: subjLabel(q.subject) }),
        el("span", { class: "pill p" + q.parcial, text: "Parcial " + q.parcial }),
        q.important ? el("span", { class: "badge-imp", text: "★ Repetida ×" + q.frequency }) : null,
        el("span", { class: "spacer" }),
        el("span", { class: "q-counter", text: (idx + 1) + " / " + deck.length })
      );
      var body = el("div", { class: "q-body" },
        el("div", { class: "q-sub", text: q.subtema || "" }),
        el("div", { class: "q-text", text: q.question })
      );
      var opts = el("div", { class: "options" });
      var done = false;
      q.options.forEach(function (o, i) {
        var b = el("button", { class: "opt" },
          el("span", { class: "key", text: String.fromCharCode(65 + i) }), el("span", { text: o }));
        b.addEventListener("click", function () {
          if (done) return; done = true;
          var ok = i === q.correctIndex;
          answered++; if (ok) correct++;
          Store.recordAnswer(q.id, ok);
          Array.prototype.forEach.call(opts.children, function (cb, ci) {
            cb.disabled = true;
            if (ci === q.correctIndex) cb.classList.add("correct");
            else if (ci === i) cb.classList.add("wrong");
            else cb.classList.add("dim");
          });
          body.appendChild(el("div", { class: "explain" + (ok ? "" : " miss") },
            el("b", { text: ok ? "✓ Correcto. " : "✗ Incorrecto. " }),
            el("span", { text: q.explanation || ("La respuesta correcta es: " + q.options[q.correctIndex]) })));
          foot.querySelector(".next").removeAttribute("disabled");
          foot.querySelector(".next").focus();
        });
        opts.appendChild(b);
      });
      body.appendChild(opts);
      var foot = el("div", { class: "q-foot" },
        el("span", { class: "src-note", text: (q.sources || []).join(" · ") }),
        el("span", { class: "spacer" }),
        el("button", { class: "btn ghost sm", onclick: function () { idx++; render(); } }, "Saltar"),
        el("button", { class: "btn sm next", disabled: "true", onclick: function () { idx++; render(); } }, idx + 1 >= deck.length ? "Terminar" : "Siguiente →")
      );
      card.appendChild(top); card.appendChild(body); card.appendChild(foot);
      holder.appendChild(card);
    }
    render();
  }
  function deckDone(answered, correct, again) {
    var pct = answered ? Math.round((correct / answered) * 100) : 0;
    return el("div", { class: "card pad-lg", style: "text-align:center" },
      plate(pct, 96, "#0e8c7f", "#6a2cb0"),
      el("h2", { text: "¡Tanda completa!", style: "margin:14px 0 6px" }),
      el("p", { text: correct + " / " + answered + " correctas (" + pct + "%)", style: "color:var(--ink-soft);margin:0 0 18px" }),
      el("button", { class: "btn", onclick: again }, "Repetir mezclado")
    );
  }

  /* ---- SIMULACRO ---- */
  VIEWS.simulacro = function (root) {
    root.appendChild(el("div", { class: "page-head" }, el("div", { class: "eyebrow", text: "Simulacro" }),
      el("h1", { text: "Examen cronometrado" }), el("p", { text: "Mezcla preguntas de un parcial, con prioridad a las repetidas. Corrige al final." })));
    var cfg = { parcial: 1, subject: "all", n: 30 };
    var box = el("div", { class: "card pad-lg" });
    box.appendChild(el("div", { class: "filters" },
      filterRow("Parcial", [[1, "Parcial 1"], [2, "Parcial 2"]], cfg.parcial, function (v) { cfg.parcial = v; }),
      filterRow("Materia", [["all", "Ambas"], ["Microbiologia", "Microbiología"], ["Parasitologia", "Parasitología"]], cfg.subject, function (v) { cfg.subject = v; }),
      filterRow("Cantidad", [[20, "20"], [30, "30"], [40, "40"]], cfg.n, function (v) { cfg.n = v; })
    ));
    box.appendChild(el("button", { class: "btn teal", onclick: function () { startExam(root, cfg); } }, "Comenzar simulacro"));
    root.appendChild(box);

    var hist = Store.exams();
    if (hist.length) {
      root.appendChild(el("div", { class: "section-title" }, el("h2", { text: "Tus simulacros" }), el("div", { class: "rule" })));
      var list = el("div", { class: "tema-list" });
      hist.slice(0, 6).forEach(function (e) {
        var pct = Math.round((e.correct / e.total) * 100);
        list.appendChild(el("div", { class: "tema-row" },
          el("div", { class: "colony", style: "background:" + (pct >= 60 ? "var(--teal-50)" : "var(--rose-50)") }, plate(pct, 34, pct >= 60 ? "#0e8c7f" : "#cf3360", "#6a2cb0")),
          el("div", {}, el("h4", { text: "Parcial " + e.parcial + " · " + (e.subject === "all" ? "Ambas" : subjLabel(e.subject)) }), el("div", { class: "meta", text: e.correct + "/" + e.total + " (" + pct + "%) · " + e.date })),
          el("span", { class: "spacer" })));
      });
      root.appendChild(list);
    }
  };
  function startExam(root, cfg) {
    var pool = Q.filter(function (q) { return q.parcial === cfg.parcial && (cfg.subject === "all" || q.subject === cfg.subject); });
    var imp = shuffle(pool.filter(function (q) { return q.important; }));
    var rest = shuffle(pool.filter(function (q) { return !q.important; }));
    var deck = imp.concat(rest).slice(0, Math.min(cfg.n, pool.length));
    deck = shuffle(deck);
    if (deck.length < 3) { return; }
    var answers = new Array(deck.length).fill(null);
    var idx = 0, secs = deck.length * 60, timer;
    var v = clearRoot(root);

    var hud = el("div", { class: "exam-hud" },
      el("span", { class: "timer", id: "exam-timer" }), el("span", { class: "prog" }, el("i", { id: "exam-prog" })),
      el("button", { class: "btn ghost sm", onclick: finish }, "Terminar"));
    v.appendChild(hud);
    var holder = el("div", { style: "margin-top:18px" }); v.appendChild(holder);

    function tick() {
      secs--; var m = Math.floor(secs / 60), s = secs % 60;
      var t = document.getElementById("exam-timer");
      if (t) { t.textContent = m + ":" + (s < 10 ? "0" : "") + s; if (secs < 60) t.classList.add("low"); }
      if (secs <= 0) finish();
    }
    timer = setInterval(tick, 1000);

    function renderQ() {
      clear(holder);
      var q = deck[idx];
      var prog = document.getElementById("exam-prog"); if (prog) prog.style.width = Math.round((idx / deck.length) * 100) + "%";
      var card = el("div", { class: "q-card" });
      card.appendChild(el("div", { class: "q-top" },
        el("span", { class: "pill " + subjClass(q.subject), text: subjLabel(q.subject) }),
        el("span", { class: "spacer" }), el("span", { class: "q-counter", text: (idx + 1) + " / " + deck.length })));
      var body = el("div", { class: "q-body" }, el("div", { class: "q-sub", text: q.subtema || "" }), el("div", { class: "q-text", text: q.question }));
      var opts = el("div", { class: "options" });
      q.options.forEach(function (o, i) {
        var b = el("button", { class: "opt" + (answers[idx] === i ? " correct" : "") }, el("span", { class: "key", text: String.fromCharCode(65 + i) }), el("span", { text: o }));
        b.addEventListener("click", function () { answers[idx] = i; renderQ(); });
        opts.appendChild(b);
      });
      body.appendChild(opts); card.appendChild(body);
      card.appendChild(el("div", { class: "q-foot" },
        el("button", { class: "btn ghost sm", disabled: idx === 0 ? "true" : null, onclick: function () { if (idx > 0) { idx--; renderQ(); } } }, "← Anterior"),
        el("span", { class: "spacer" }),
        idx + 1 >= deck.length
          ? el("button", { class: "btn teal sm", onclick: finish }, "Corregir")
          : el("button", { class: "btn sm", onclick: function () { idx++; renderQ(); } }, "Siguiente →")));
      holder.appendChild(card);
    }
    function finish() {
      clearInterval(timer);
      var correct = 0;
      deck.forEach(function (q, i) { if (answers[i] === q.correctIndex) { correct++; Store.recordAnswer(q.id, true); } else if (answers[i] != null) { Store.recordAnswer(q.id, false); } });
      Store.recordExam({ parcial: cfg.parcial, subject: cfg.subject, total: deck.length, correct: correct, date: new Date().toLocaleDateString("es-AR") });
      showResult(holder, hud, deck, answers, correct);
    }
    renderQ();
  }
  function showResult(holder, hud, deck, answers, correct) {
    hud.style.display = "none"; clear(holder);
    var pct = Math.round((correct / deck.length) * 100), pass = pct >= 60;
    holder.appendChild(el("div", { class: "card pad-lg" },
      el("div", { class: "result-score" },
        el("div", { class: "big " + (pass ? "pass" : "fail"), text: pct + "%" }),
        el("p", { text: correct + " / " + deck.length + " correctas — " + (pass ? "¡Aprobado!" : "A repasar"), style: "color:var(--ink-soft);margin:6px 0 0" })),
      el("div", { style: "display:flex;gap:10px;justify-content:center;margin-top:8px" },
        el("button", { class: "btn", onclick: function () { go("simulacro"); } }, "Otro simulacro"),
        el("button", { class: "btn ghost", onclick: function () { go("inicio"); } }, "Inicio"))));
    holder.appendChild(el("div", { class: "section-title" }, el("h2", { text: "Repaso de respuestas" }), el("div", { class: "rule" })));
    deck.forEach(function (q, i) {
      var ok = answers[i] === q.correctIndex;
      var card = el("div", { class: "q-card", style: "margin-bottom:12px" });
      card.appendChild(el("div", { class: "q-body" },
        el("div", { class: "q-sub", text: (ok ? "✓ " : "✗ ") + (q.subtema || "") + " · Parcial " + q.parcial }),
        el("div", { class: "q-text", style: "font-size:15.5px", text: q.question }),
        el("div", { class: "explain" + (ok ? "" : " miss") },
          el("b", { text: "Correcta: " }), el("span", { text: q.options[q.correctIndex] }),
          answers[i] != null && !ok ? el("div", { style: "margin-top:4px;color:var(--rose)" }, "Tu respuesta: " + q.options[answers[i]]) : null,
          q.explanation ? el("div", { style: "margin-top:6px;color:var(--ink-soft)" }, q.explanation) : null)));
      holder.appendChild(card);
    });
  }

  /* ---- RESÚMENES ---- */
  VIEWS.resumenes = function (root) {
    root.appendChild(el("div", { class: "page-head" }, el("div", { class: "eyebrow", text: "Resúmenes" }),
      el("h1", { text: "Apuntes por tema" }), el("p", { text: "Repaso rápido de cada tema antes de practicar." })));
    [1, 2].forEach(function (p) {
      var temas = temasBy(p, "all").filter(function (t) { return DATA.summaries[t.key]; });
      if (!temas.length) return;
      root.appendChild(el("div", { class: "section-title" }, el("h2", { text: "Parcial " + p }), el("div", { class: "rule" })));
      var list = el("div", { class: "tema-list" });
      temas.forEach(function (t) {
        list.appendChild(el("button", { class: "tema-row", onclick: function () { openSummary(root, t); } },
          el("div", { class: "colony", style: "background:" + (t.subject === "Microbiologia" ? "var(--violet-50)" : "var(--teal-50)") }, plate(0, 34, t.subject === "Microbiologia" ? "#6a2cb0" : "#0e8c7f", t.subject === "Microbiologia" ? "#6a2cb0" : "#0e8c7f")),
          el("div", {}, el("h4", { text: t.label }), el("div", { class: "meta", text: subjLabel(t.subject) + " · " + plural(t.count, "pregunta") })),
          el("span", { class: "spacer" }), el("span", { class: "pill", text: "Leer →" })));
      });
      root.appendChild(list);
    });
  };
  function openSummary(root, t) {
    var v = clearRoot(root);
    v.appendChild(el("button", { class: "btn ghost sm", onclick: function () { route(); }, style: "margin-bottom:16px" }, "← Volver a temas"));
    var reader = el("div", { class: "reader" });
    reader.appendChild(el("div", { class: "eyebrow", text: subjLabel(t.subject) + " · Parcial " + t.parcial }));
    reader.appendChild(el("h2", { text: t.label }));
    mdInto(reader, DATA.summaries[t.key] || "Sin resumen.");
    v.appendChild(reader);
    v.appendChild(el("button", { class: "btn", style: "margin-top:18px", onclick: function () { practiceSetup = { parcial: t.parcial, subject: t.subject, temaKey: t.key, onlyImportant: false }; go("practica"); } }, "Practicar este tema →"));
  }
  // mini-markdown -> DOM
  function mdInto(parent, md) {
    var lines = md.split("\n"), ul = null;
    function inline(s) { return s.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/`(.+?)`/g, "<code>$1</code>"); }
    lines.forEach(function (ln) {
      var t = ln.trim();
      if (!t) { ul = null; return; }
      if (/^#{1,3}\s/.test(t)) { ul = null; parent.appendChild(el("h3", { html: inline(t.replace(/^#{1,3}\s/, "")) })); }
      else if (/^[-•*]\s/.test(t)) { if (!ul) { ul = el("ul"); parent.appendChild(ul); } ul.appendChild(el("li", { html: inline(t.replace(/^[-•*]\s/, "")) })); }
      else { ul = null; parent.appendChild(el("p", { html: inline(t) })); }
    });
  }

  /* ---- FLASHCARDS ---- */
  var fcSetup = { parcial: "all", subject: "all", temaKey: "all" };
  VIEWS.flashcards = function (root) {
    var s = fcSetup;
    root.appendChild(el("div", { class: "page-head" }, el("div", { class: "eyebrow", text: "Flashcards" }), el("h1", { text: "Repaso rápido" })));
    var filters = el("div", { class: "filters" });
    filters.appendChild(filterRow("Parcial", [["all", "Ambos"], [1, "P1"], [2, "P2"]], s.parcial, function (v) { s.parcial = v; s.temaKey = "all"; VIEWS.flashcards(clearRoot(root)); }));
    filters.appendChild(filterRow("Materia", [["all", "Ambas"], ["Microbiologia", "Micro"], ["Parasitologia", "Parasito"]], s.subject, function (v) { s.subject = v; s.temaKey = "all"; VIEWS.flashcards(clearRoot(root)); }));
    var temaOpts = [["all", "Todos"]].concat(temasBy(s.parcial, s.subject).map(function (t) { return [t.key, t.label.replace(/\(.*\)/, "").trim()]; }));
    filters.appendChild(filterRow("Tema", temaOpts, s.temaKey, function (v) { s.temaKey = v; VIEWS.flashcards(clearRoot(root)); }));
    root.appendChild(filters);

    var deck = shuffle(Q.filter(function (q) {
      return (s.parcial === "all" || q.parcial === s.parcial) && (s.subject === "all" || q.subject === s.subject) && (s.temaKey === "all" || q.temaKey === s.temaKey);
    }));
    var stage = el("div", { class: "fc-stage" });
    root.appendChild(stage);
    if (!deck.length) { stage.appendChild(emptyState("Sin tarjetas para ese filtro.")); return; }
    runCards(stage, deck);
  };
  function runCards(stage, deck) {
    var idx = 0;
    function render() {
      clear(stage);
      if (idx >= deck.length) { stage.appendChild(el("div", { class: "card pad-lg", style: "text-align:center" }, el("h2", { text: "Terminaste el mazo" }), el("button", { class: "btn", style: "margin-top:14px", onclick: function () { idx = 0; deck = shuffle(deck); render(); } }, "De nuevo"))); return; }
      var q = deck[idx];
      var fc = el("div", { class: "flashcard" });
      var inner = el("div", { class: "fc-inner" },
        el("div", { class: "fc-face front" }, el("span", { class: "tag", text: q.subtema || subjLabel(q.subject) }), el("div", { class: "q", text: q.question }), el("div", { class: "hint", text: "Tocá para ver la respuesta" })),
        el("div", { class: "fc-face back" }, el("span", { class: "tag", text: "Respuesta" }), el("div", { class: "a", text: q.options[q.correctIndex] }), el("div", { class: "ex", text: q.explanation || "" }), el("div", { class: "hint", text: "¿La sabías?" })));
      fc.appendChild(inner);
      fc.addEventListener("click", function () { fc.classList.toggle("flipped"); });
      stage.appendChild(fc);
      stage.appendChild(el("div", { style: "display:flex;gap:10px;align-items:center" },
        el("button", { class: "btn ghost sm", onclick: function () { Store.setCard(q.id, "review"); idx++; render(); } }, "↻ Repasar"),
        el("span", { class: "q-counter", text: (idx + 1) + " / " + deck.length }),
        el("button", { class: "btn teal sm", onclick: function () { Store.setCard(q.id, "know"); idx++; render(); } }, "✓ La sabía")));
    }
    render();
  }

  /* ---- TUTOR / CHAT ---- */
  var chatHistory = [];
  VIEWS.tutor = function (root) {
    var chat = el("div", { class: "chat" });
    chat.appendChild(el("div", { class: "chat-head" },
      icon("tutor"), el("b", { text: "Tutor de Micro/Parasito", style: "font-family:var(--font-display)" }),
      el("span", { class: "mode" }, el("span", { class: "dot" + (AI.online ? "" : " off") }), AI.online ? "IA (Groq)" : "Offline")));
    var log = el("div", { class: "chat-log" });
    chat.appendChild(log);
    var ta = el("textarea", { rows: "1", placeholder: AI.online ? "Preguntá lo que quieras del temario…" : "Asistente offline: buscá un tema, microorganismo o parásito…" });
    var form = el("form", { class: "chat-form", onsubmit: function (e) { e.preventDefault(); send(); } }, ta, el("button", { class: "btn", type: "submit" }, "Enviar"));
    chat.appendChild(form);
    root.appendChild(chat);
    ta.addEventListener("input", function () { ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 140) + "px"; });
    ta.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } });

    function paint() {
      clear(log);
      if (!chatHistory.length) {
        var sug = el("div", { class: "suggest" });
        ["¿Factores de virulencia de S. pyogenes?", "Diferencia entre MEAP y MEAS", "Diagnóstico de Chagas connatal", "Tratamiento de hidatidosis"].forEach(function (qx) {
          sug.appendChild(el("button", { class: "chip", onclick: function () { ta.value = qx; send(); } }, qx));
        });
        log.appendChild(el("div", { class: "chat-empty" }, el("p", { text: AI.online ? "Preguntá sobre cualquier tema de los dos parciales. El tutor usa el material del curso como referencia." : "Estás en modo offline: respondo con el banco de preguntas y los resúmenes. Para chat con IA completa, abrí la versión publicada en Netlify." }), sug));
        return;
      }
      chatHistory.forEach(function (m) {
        var b = el("div", { class: "msg " + (m.role === "user" ? "user" : "bot") }, m.content);
        if (m.refs && m.refs.length) b.appendChild(el("span", { class: "ref", text: "Relacionado: " + m.refs.slice(0, 4).join(", ") }));
        log.appendChild(b);
      });
      log.scrollTop = log.scrollHeight;
    }
    var busy = false;
    function send() {
      var text = ta.value.trim(); if (!text || busy) return;
      chatHistory.push({ role: "user", content: text }); ta.value = ""; ta.style.height = "auto"; paint();
      busy = true;
      var typing = el("div", { class: "msg bot" }, el("span", { class: "typing" }, el("i"), el("i"), el("i")));
      log.appendChild(typing); log.scrollTop = log.scrollHeight;
      AI.chat(chatHistory.map(function (m) { return { role: m.role, content: m.content }; })).then(function (res) {
        chatHistory.push({ role: "assistant", content: res.content, refs: res.refs }); busy = false; paint();
      }).catch(function () {
        chatHistory.push({ role: "assistant", content: "Hubo un error. Probá de nuevo." }); busy = false; paint();
      });
    }
    paint();
  };

  /* ---- comunes ---- */
  function filterRow(label, opts, val, onpick) {
    var row = el("div", { class: "filter-group" }, el("span", { class: "lbl", text: label }));
    opts.forEach(function (o) {
      row.appendChild(el("button", { class: "chip" + (String(o[0]) === String(val) ? " on" : ""), onclick: function () { onpick(o[0]); } }, o[1]));
    });
    return row;
  }
  function emptyState(msg) { return el("div", { class: "empty" }, icon("practica"), el("p", { text: msg })); }

  /* ================= init ================= */
  window.addEventListener("hashchange", route);
  if (!location.hash) location.hash = "#/inicio";
  route();
})();
