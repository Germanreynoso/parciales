/* ai.js — Tutor: chat real vía Groq (Netlify function) con fallback a un
   asistente offline que responde con el material embebido. */
(function () {
  "use strict";
  var DATA = window.STUDY_DATA || { questions: [], summaries: {}, temas: [] };

  var STOP = "de la el los las un una y o en con para por que es son del al se su sus como cual cuales este esta cuál".split(" ");
  function norm(s) {
    return (s || "").toLowerCase()
      .normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9ñ ]/g, " ").replace(/\s+/g, " ").trim();
  }
  function tokens(s) { return norm(s).split(" ").filter(function (w) { return w.length > 2 && STOP.indexOf(w) < 0; }); }

  // índice simple de preguntas
  var qIndex = DATA.questions.map(function (q) {
    return { q: q, text: norm(q.question + " " + q.subtema + " " + (q.options || []).join(" ") + " " + (q.explanation || "")) };
  });

  function searchQuestions(query, n) {
    var terms = tokens(query);
    if (!terms.length) return [];
    var scored = qIndex.map(function (it) {
      var s = 0;
      terms.forEach(function (t) { if (it.text.indexOf(t) >= 0) s += 1; });
      // bonus si el subtema matchea
      var sub = norm(it.q.subtema);
      terms.forEach(function (t) { if (sub.indexOf(t) >= 0) s += 1.5; });
      if (it.q.important) s += 0.3;
      return { q: it.q, s: s };
    }).filter(function (x) { return x.s > 0; });
    scored.sort(function (a, b) { return b.s - a.s; });
    return scored.slice(0, n || 5).map(function (x) { return x.q; });
  }

  function temaForQuery(query) {
    var terms = tokens(query);
    var best = null, bestS = 0;
    (DATA.temas || []).forEach(function (t) {
      var txt = norm(t.label);
      var s = 0; terms.forEach(function (w) { if (txt.indexOf(w) >= 0) s++; });
      if (s > bestS) { bestS = s; best = t; }
    });
    return best;
  }

  // ---- contexto para el chat real (RAG-lite) ----
  function buildContext(query) {
    var parts = [];
    var hits = searchQuestions(query, 6);
    var t = temaForQuery(query);
    if (t && DATA.summaries[t.key]) {
      parts.push("# Resumen: " + t.label + "\n" + DATA.summaries[t.key]);
    }
    hits.forEach(function (q) {
      var ans = q.options[q.correctIndex];
      parts.push("P: " + q.question + "\nR correcta: " + ans + (q.explanation ? "\nNota: " + q.explanation : ""));
    });
    return parts.join("\n\n").slice(0, 6500);
  }

  // ---- respuesta offline ----
  function offlineAnswer(query) {
    var hits = searchQuestions(query, 4);
    var t = temaForQuery(query);
    if (!hits.length && !(t && DATA.summaries[t.key])) {
      return { content: "No encontré nada en el material sobre eso. Probá con el nombre de un microorganismo, parásito o concepto (ej. \"Streptococcus pyogenes\", \"hidatidosis\", \"antibiograma\"). El chat con IA completa funciona cuando la página está publicada en Netlify.", refs: [] };
    }
    var out = [];
    if (t && DATA.summaries[t.key]) {
      var sum = DATA.summaries[t.key].replace(/[#*]/g, "").split("\n").filter(Boolean).slice(0, 4).join(" ");
      out.push(sum);
    }
    if (hits.length) {
      out.push("\nEn el banco de preguntas:");
      hits.slice(0, 3).forEach(function (q) {
        out.push("• " + q.question.slice(0, 130) + (q.question.length > 130 ? "…" : "") +
          "\n   → " + q.options[q.correctIndex] + (q.explanation ? " (" + q.explanation + ")" : ""));
      });
    }
    return { content: out.join("\n"), refs: hits.map(function (q) { return q.subtema; }) };
  }

  var ONLINE = typeof location !== "undefined" && location.protocol !== "file:";

  async function chat(history) {
    var lastUser = "";
    for (var i = history.length - 1; i >= 0; i--) { if (history[i].role === "user") { lastUser = history[i].content; break; } }
    if (ONLINE) {
      try {
        var res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages: history, context: buildContext(lastUser) }),
        });
        if (res.ok) {
          var data = await res.json();
          if (data && data.content) return { content: data.content, mode: "ia" };
        }
      } catch (e) { /* cae a offline */ }
    }
    var off = offlineAnswer(lastUser);
    return { content: off.content, mode: "offline", refs: off.refs };
  }

  window.AI = {
    online: ONLINE,
    chat: chat,
    offlineAnswer: offlineAnswer,
    searchQuestions: searchQuestions,
  };
})();
