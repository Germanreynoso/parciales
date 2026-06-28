# -*- coding: utf-8 -*-
"""Divide unique_questions.json en lotes para el workflow de IA.
- batches/all_XX.json  -> fase 1 (clasificar/responder/explicar TODAS)
- batches/verify_XX.json -> fase 2 (re-verificar solo las SIN ground truth)
Crea también los directorios de salida out1/ out2/ summaries/.
"""
import os, json

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PIPE = os.path.join(BASE, "pipeline")

def chunk(lst, n):
    return [lst[i:i + n] for i in range(0, len(lst), n)]

def main():
    data = json.load(open(os.path.join(PIPE, "unique_questions.json"), encoding="utf-8"))
    for d in ("batches", "out1", "out2", "summaries"):
        os.makedirs(os.path.join(PIPE, d), exist_ok=True)

    # fase 1: todas
    all_paths = []
    for i, group in enumerate(chunk(data, 12)):
        slim = [{
            "id": q["id"], "question": q["question"], "options": q["options"],
            "alt_option_sets": q.get("alt_option_sets"),
            "markedCorrect": q.get("markedCorrect"),
            "needs_segmentation": q.get("needs_segmentation", False),
            "frequency": q["frequency"], "parcial_hints": q.get("parcial_hints"),
        } for q in group]
        p = os.path.join(PIPE, "batches", f"all_{i:02d}.json")
        json.dump(slim, open(p, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        all_paths.append(os.path.relpath(p, BASE).replace("\\", "/"))

    # fase 2: solo las sin ground truth (markedCorrect nulo)
    nogt = [q for q in data if not q.get("markedCorrect")]
    verify_paths = []
    for i, group in enumerate(chunk(nogt, 15)):
        slim = [{"id": q["id"], "question": q["question"], "options": q["options"],
                 "needs_segmentation": q.get("needs_segmentation", False),
                 "alt_option_sets": q.get("alt_option_sets")} for q in group]
        p = os.path.join(PIPE, "batches", f"verify_{i:02d}.json")
        json.dump(slim, open(p, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        verify_paths.append(os.path.relpath(p, BASE).replace("\\", "/"))

    manifest = {"all": all_paths, "verify": verify_paths,
                "total": len(data), "no_ground_truth": len(nogt)}
    json.dump(manifest, open(os.path.join(PIPE, "manifest.json"), "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)
    print(f"fase1 lotes: {len(all_paths)} (366 preguntas)")
    print(f"fase2 lotes: {len(verify_paths)} ({len(nogt)} sin ground truth)")
    print("manifest:", os.path.join(PIPE, "manifest.json"))

if __name__ == "__main__":
    main()
