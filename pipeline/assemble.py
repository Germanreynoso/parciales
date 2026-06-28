# -*- coding: utf-8 -*-
"""Ensambla out1/ (procesadas) + out2/ (verificacion) + metadatos -> site/js/data.js.
Incluye resumenes de pipeline/summaries/<temaKey>.md si existen.
"""
import os, re, json, glob, datetime

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PIPE = os.path.join(BASE, "pipeline")

# temaKey -> (subject, parcial, label).  El orden define el orden en la UI.
TAXO = [
    ("micro_grales",      ("Microbiologia", 1, "Generalidades y agentes")),
    ("micro_dx",          ("Microbiologia", 1, "Diagnóstico microbiológico")),
    ("micro_resp",        ("Microbiologia", 1, "Infecciones respiratorias")),
    ("micro_cardio",      ("Microbiologia", 1, "Infecciones cardiovasculares")),
    ("micro_snc",         ("Microbiologia", 1, "Infecciones del sistema nervioso")),
    ("micro_gastro",      ("Microbiologia", 2, "Infecciones gastrointestinales")),
    ("micro_hepatitis",   ("Microbiologia", 2, "Hepatitis virales")),
    ("micro_itu_its",     ("Microbiologia", 2, "Infecciones genitourinarias e ITS")),
    ("micro_piel",        ("Microbiologia", 2, "Infecciones de piel y partes blandas")),
    ("para_grales",       ("Parasitologia", 1, "Parasitología: Generalidades")),
    ("para_dx",           ("Parasitologia", 1, "Parasitología: Diagnóstico")),
    ("para_resp",         ("Parasitologia", 1, "Parásitos respiratorios (Cryptosporidium, Hidatidosis)")),
    ("para_cardio",       ("Parasitologia", 1, "Parásitos cardiovasculares (Chagas, Toxoplasmosis)")),
    ("para_snc",          ("Parasitologia", 1, "Parásitos del SNC (amebas, cisticercosis)")),
    ("para_intestinales", ("Parasitologia", 2, "Parásitos intestinales")),
    ("para_hemo",         ("Parasitologia", 2, "Hemoparásitos y tisulares (Paludismo, Leishmania)")),
    ("para_ecto",         ("Parasitologia", 2, "Ectoparásitos (escabiosis, pediculosis)")),
]
TAX = dict(TAXO)

def norm(s):
    s = (s or "").lower()
    for a, b in [("áàä", "a"), ("éèë", "e"), ("íìï", "i"), ("óòö", "o"), ("úùü", "u"), ("ñ", "n")]:
        s = re.sub(f"[{a}]", b, s)
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]", " ", s)).strip()

def load_dir(sub):
    out = {}
    for fp in glob.glob(os.path.join(PIPE, sub, "*.json")):
        try:
            arr = json.load(open(fp, encoding="utf-8"))
            for o in arr:
                if isinstance(o, dict) and "id" in o:
                    out[o["id"]] = o
        except Exception as e:
            print(f"  [warn] no pude leer {fp}: {e}")
    return out

def main():
    proc = load_dir("out1")
    verif = load_dir("out2")
    meta_src = {q["id"]: q for q in json.load(open(os.path.join(PIPE, "unique_questions.json"), encoding="utf-8"))}

    questions, problems, disagreements = [], [], 0
    for qid, p in sorted(proc.items()):
        tk = p.get("temaKey")
        if tk not in TAX:
            # fallback por subject
            subj = p.get("subject", "Microbiologia")
            tk = "para_grales" if "aras" in subj else "micro_grales"
            problems.append((qid, "temaKey invalido -> " + tk))
        subject, parcial, _ = TAX[tk]
        options = [o for o in (p.get("options") or []) if isinstance(o, str) and o.strip()]
        ci = p.get("correctIndex", 0)
        if not isinstance(ci, int) or ci < 0 or ci >= len(options):
            # intenta ubicar por correctText
            ct = norm(p.get("correctText", ""))
            ci = next((i for i, o in enumerate(options) if norm(o) == ct), 0)
        if len(options) < 2:
            problems.append((qid, "menos de 2 opciones")); continue

        src = meta_src.get(qid, {})
        freq = src.get("frequency", 1)
        conf = p.get("confidence", "media")

        # cross-check con verificacion independiente
        if qid in verif:
            vct = norm(verif[qid].get("correctText", ""))
            if vct and norm(options[ci]) != vct:
                # ¿coincide con otra opcion? si si, hay desacuerdo real
                alt = next((i for i, o in enumerate(options) if norm(o) == vct), None)
                if alt is not None and alt != ci:
                    disagreements += 1
                    conf = "baja"

        questions.append({
            "id": qid, "subject": subject, "parcial": parcial, "temaKey": tk,
            "subtema": (p.get("subtema") or "").strip(),
            "question": (p.get("question") or "").strip(),
            "options": options, "correctIndex": ci,
            "explanation": (p.get("explanation") or "").strip(),
            "confidence": conf, "frequency": freq,
            "sources": src.get("sources", []),
            "important": freq > 1,
        })

    # temas con conteo
    counts = {}
    for q in questions:
        counts[q["temaKey"]] = counts.get(q["temaKey"], 0) + 1
    temas = [{"key": k, "label": v[2], "subject": v[0], "parcial": v[1], "count": counts.get(k, 0)}
             for k, v in TAXO]

    # resumenes
    summaries = {}
    for k, _ in TAXO:
        for ext in ("md", "txt"):
            fp = os.path.join(PIPE, "summaries", f"{k}.{ext}")
            if os.path.exists(fp):
                summaries[k] = open(fp, encoding="utf-8").read().strip()
                break

    data = {
        "meta": {
            "generated": datetime.date.today().isoformat(),
            "totalQuestions": len(questions),
            "repeated": sum(1 for q in questions if q["important"]),
            "sources": sorted({s for q in questions for s in q["sources"]}),
        },
        "temas": temas, "summaries": summaries, "questions": questions,
    }

    out = os.path.join(BASE, "site", "js", "data.js")
    with open(out, "w", encoding="utf-8") as f:
        f.write("/* data.js — generado por pipeline/assemble.py. No editar a mano. */\n")
        f.write("window.STUDY_DATA = ")
        json.dump(data, f, ensure_ascii=False, indent=0)
        f.write(";\n")

    print(f"procesadas: {len(proc)} | ensambladas: {len(questions)} | problemas: {len(problems)}")
    print(f"desacuerdos con verificacion (confianza baja): {disagreements}")
    print(f"repetidas/importantes: {data['meta']['repeated']}")
    print(f"resumenes incluidos: {len(summaries)}/17")
    print("conteo por tema:")
    for k, v in TAXO:
        print(f"   {k:18s} P{v[1]} {counts.get(k,0):3d}  {v[2]}")
    if problems[:8]:
        print("primeros problemas:", problems[:8])
    print("salida:", out)

if __name__ == "__main__":
    main()
