# -*- coding: utf-8 -*-
"""
Agrupa preguntas casi-duplicadas (repetidas = más importantes) y elige el mejor
representante por cluster. Entrada: pipeline/raw_questions.json.
Salida: pipeline/unique_questions.json con frequency, sources, markedCorrect.
"""
import os, re, json
from difflib import SequenceMatcher

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def norm(s):
    s = (s or "").lower()
    for a, b in [("áàä", "a"), ("éèë", "e"), ("íìï", "i"), ("óòö", "o"), ("úùü", "u"), ("ñ", "n")]:
        s = re.sub(f"[{a}]", b, s)
    s = re.sub(r"[^a-z0-9 ]", " ", s)
    return re.sub(r"\s+", " ", s).strip()

def opt_sig(options):
    # firma robusta del set de opciones (lo más discriminante de una pregunta)
    return " | ".join(sorted(norm(o)[:40] for o in options if o))

def ratio(a, b):
    return SequenceMatcher(None, a, b).ratio()

def main():
    data = json.load(open(os.path.join(BASE, "pipeline", "raw_questions.json"), encoding="utf-8"))
    data = [q for q in data if len(q.get("options", [])) >= 2]   # descarta sin opciones

    # precompute firmas
    for q in data:
        q["_nq"] = norm(q["question"])
        q["_os"] = opt_sig(q["options"])

    # union-find
    parent = list(range(len(data)))
    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]; x = parent[x]
        return x
    def union(a, b):
        ra, rb = find(a), find(b)
        if ra != rb: parent[rb] = ra

    # bucket por las 2 primeras opciones normalizadas para evitar O(n^2) total
    from collections import defaultdict
    buckets = defaultdict(list)
    for i, q in enumerate(data):
        key = q["_os"][:18]   # prefijo de la 1ª opción ordenada
        buckets[key].append(i)
    # además compara dentro de ventanas por similitud de opciones (global ligero)
    # comparación principal: dentro de cada bucket
    for idxs in buckets.values():
        for a in range(len(idxs)):
            for b in range(a + 1, len(idxs)):
                i, j = idxs[a], idxs[b]
                if ratio(data[i]["_os"], data[j]["_os"]) > 0.80 and \
                   ratio(data[i]["_nq"], data[j]["_nq"]) > 0.55:
                    union(i, j)
    # segunda pasada global por similitud de enunciado alto (captura repeticiones
    # con opciones reordenadas/levemente distintas)
    n = len(data)
    for i in range(n):
        for j in range(i + 1, n):
            if find(i) == find(j):
                continue
            if abs(len(data[i]["_nq"]) - len(data[j]["_nq"])) > 40:
                continue
            if ratio(data[i]["_nq"], data[j]["_nq"]) > 0.88 and \
               ratio(data[i]["_os"], data[j]["_os"]) > 0.6:
                union(i, j)

    clusters = defaultdict(list)
    for i in range(n):
        clusters[find(i)].append(i)

    def rep_score(q):
        # mejor representante: opciones limpias (3-4), no REPASO sin segmentar,
        # con markedCorrect si existe
        s = 0
        if 3 <= len(q["options"]) <= 5: s += 3
        if not q.get("needs_segmentation"): s += 4
        if q.get("markedCorrect"): s += 2
        if q["source"] != "Repaso Integral Micro": s += 1
        return s

    out = []
    for cid, members in clusters.items():
        ms = [data[i] for i in members]
        rep = max(ms, key=rep_score)
        marked = next((m["markedCorrect"] for m in ms if m.get("markedCorrect")), None)
        sources = sorted(set(m["source"] for m in ms))
        hints = sorted(set(m.get("parcial_hint", "mixto") for m in ms))
        # opciones candidatas de todos los miembros (ayuda a la IA a segmentar REPASO)
        all_opts = []
        for m in ms:
            if m["options"] not in all_opts:
                all_opts.append(m["options"])
        out.append({
            "question": rep["question"],
            "options": rep["options"],
            "alt_option_sets": all_opts if len(all_opts) > 1 else None,
            "markedCorrect": marked,
            "selected_text": rep.get("selected_text"),
            "needs_segmentation": rep.get("needs_segmentation", False),
            "frequency": len(members),
            "sources": sources,
            "parcial_hints": hints,
        })

    out.sort(key=lambda q: -q["frequency"])
    for i, q in enumerate(out):
        q["id"] = i + 1

    json.dump(out, open(os.path.join(BASE, "pipeline", "unique_questions.json"), "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)

    rep1 = sum(1 for q in out if q["frequency"] > 1)
    print(f"crudas (con opciones): {n}")
    print(f"clusters únicos: {len(out)}")
    print(f"repetidas (frequency>1): {rep1}  | máx frecuencia: {out[0]['frequency']}")
    print(f"con markedCorrect (ground truth): {sum(1 for q in out if q['markedCorrect'])}")
    print("\n=== Top repetidas (más importantes) ===")
    for q in out[:6]:
        print(f"  [x{q['frequency']}] {q['question'][:75]}  ({','.join(q['sources'])[:50]})")

if __name__ == "__main__":
    main()
