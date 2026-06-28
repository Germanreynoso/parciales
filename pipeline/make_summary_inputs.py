# -*- coding: utf-8 -*-
"""Agrupa las preguntas finales por tema y crea pipeline/sum_in/<temaKey>.json
para alimentar el workflow de resumenes."""
import os, re, json

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PIPE = os.path.join(BASE, "pipeline")

def load_data():
    txt = open(os.path.join(BASE, "site", "js", "data.js"), encoding="utf-8").read()
    txt = txt[txt.index("{"):txt.rindex("}") + 1]
    return json.loads(txt)

def main():
    data = load_data()
    os.makedirs(os.path.join(PIPE, "sum_in"), exist_ok=True)
    by = {}
    for q in data["questions"]:
        by.setdefault(q["temaKey"], []).append(q)
    tmeta = {t["key"]: t for t in data["temas"]}
    keys = []
    for k, qs in by.items():
        t = tmeta[k]
        payload = {
            "temaKey": k, "label": t["label"], "subject": t["subject"], "parcial": t["parcial"],
            "questions": [{
                "subtema": q["subtema"],
                "question": q["question"],
                "correct": q["options"][q["correctIndex"]],
                "explanation": q["explanation"],
            } for q in qs],
        }
        p = os.path.join(PIPE, "sum_in", f"{k}.json")
        json.dump(payload, open(p, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        keys.append(k)
    print("temas:", len(keys))
    print(json.dumps(keys))

if __name__ == "__main__":
    main()
