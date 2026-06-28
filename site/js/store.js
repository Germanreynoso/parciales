/* store.js — progreso del estudiante en localStorage (sin backend). */
(function () {
  "use strict";
  var KEY = "cultivo.progress.v1";
  var state = load();

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return { answers: {}, cards: {}, exams: [], settings: {} };
  }
  var saveTimer = null;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
    }, 120);
  }

  var Store = {
    // ---- respuestas de práctica ----
    recordAnswer: function (qid, correct) {
      var a = state.answers[qid] || { seen: 0, ok: 0, miss: 0, last: null };
      a.seen++;
      if (correct) a.ok++; else a.miss++;
      a.last = correct ? "ok" : "miss";
      state.answers[qid] = a;
      save();
    },
    answerOf: function (qid) { return state.answers[qid] || null; },

    // ---- flashcards: 'know' | 'review' ----
    setCard: function (qid, status) { state.cards[qid] = status; save(); },
    cardOf: function (qid) { return state.cards[qid] || null; },

    // ---- simulacros ----
    recordExam: function (rec) { state.exams.unshift(rec); state.exams = state.exams.slice(0, 25); save(); },
    exams: function () { return state.exams; },

    // ---- settings ----
    get: function (k, def) { return state.settings[k] === undefined ? def : state.settings[k]; },
    set: function (k, v) { state.settings[k] = v; save(); },

    // ---- estadísticas agregadas ----
    stats: function (questions) {
      var total = questions.length, seen = 0, ok = 0, miss = 0;
      var byTema = {}, byParcial = { 1: { seen: 0, total: 0 }, 2: { seen: 0, total: 0 } };
      questions.forEach(function (q) {
        byParcial[q.parcial].total++;
        var t = byTema[q.temaKey] || (byTema[q.temaKey] = { seen: 0, ok: 0, total: 0 });
        t.total++;
        var a = state.answers[q.id];
        if (a && a.seen) {
          seen++; byParcial[q.parcial].seen++; t.seen++;
          if (a.last === "ok") ok++; else miss++;
          if (a.ok > 0) t.ok++;
        }
      });
      return { total: total, seen: seen, ok: ok, miss: miss, byTema: byTema, byParcial: byParcial,
               accuracy: seen ? Math.round((ok / seen) * 100) : 0 };
    },

    reset: function () { state = { answers: {}, cards: {}, exams: [], settings: state.settings }; save(); },
  };

  window.Store = Store;
})();
