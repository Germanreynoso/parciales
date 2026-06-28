# -*- coding: utf-8 -*-
"""
Extrae las 7 fuentes (PDF/DOCX) a pipeline/raw_questions.json.
Usa pymupdf (Unicode correcto). NO determina la respuesta final: captura
enunciado, opciones y pistas de correcta (markedCorrect en parasito;
selected_text+student_correct en REPASO). La IA hace la determinación final.
"""
import os, re, json, zipfile, html
import fitz  # pymupdf

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def pdf_text(fn):
    doc = fitz.open(os.path.join(BASE, fn))
    return "\n".join(p.get_text("text") for p in doc)

def docx_paragraphs(fn):
    z = zipfile.ZipFile(os.path.join(BASE, fn))
    xml = z.read("word/document.xml").decode("utf-8", "ignore")
    xml = re.sub(r"</w:p>", "\n", xml)
    xml = re.sub(r"<[^>]+>", "", xml)
    xml = html.unescape(xml).replace("\xa0", " ")
    return [ln.strip() for ln in xml.split("\n")]

def clean(s):
    s = (s or "").replace("\xa0", " ")
    s = re.sub(r"[ \t]+", " ", s)
    return s.strip(" .•-–").strip()

TERMINAL = (".", "?", "!", ":", ";")

# ================= A/B: numeradas con a./b./c. =================
def parse_numbered_abc(fn, source, parcial_hint):
    lines = [l.rstrip() for l in pdf_text(fn).split("\n")]
    qnum_re = re.compile(r"^\s*(\d{1,3})\.\s")
    opt_re  = re.compile(r"^\s*\(?([a-eA-E])[\.\)]\s")
    blocks, cur = [], None
    for ln in lines:
        if qnum_re.match(ln) and not opt_re.match(ln):
            if cur: blocks.append(cur)
            cur = [ln]
        elif cur is not None:
            cur.append(ln)
    if cur: blocks.append(cur)

    out = []
    for blk in blocks:
        oi = next((i for i, l in enumerate(blk) if opt_re.match(l)), None)
        if oi is None:
            continue
        qlines = blk[:oi]; qlines[0] = qnum_re.sub("", qlines[0], 1)
        question = clean(" ".join(qlines))
        options = _group_letter_options(blk[oi:], opt_re)
        if question and len(options) >= 2:
            out.append({"source": source, "parcial_hint": parcial_hint,
                        "question": question, "options": options, "markedCorrect": None})
    return out

def _group_letter_options(lines, opt_re):
    """Opciones con marcador a./b./...; une continuaciones hasta puntuación terminal."""
    opts = []
    for ln in lines:
        s = ln.strip()
        if not s:
            continue
        if opt_re.match(s):
            opts.append(opt_re.sub("", s, 1).strip())
        elif opts and not opts[-1].rstrip().endswith(TERMINAL):
            opts[-1] = (opts[-1] + " " + s).strip()
        # si la opción previa ya terminó y no hay marcador -> ignorar (ruido)
    return [clean(o) for o in opts if clean(o)]

# ================= C: parasito con correctas (dash en línea propia + highlights) =================
def _norm(s):
    s = s.lower()
    for a, b in [("áàä", "a"), ("éèë", "e"), ("íìï", "i"), ("óòö", "o"), ("úùü", "u")]:
        s = re.sub(f"[{a}]", b, s)
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]", " ", s)).strip()

def parse_parasito_correctas(fn, source):
    doc = fitz.open(os.path.join(BASE, fn))
    full = "\n".join(p.get_text("text") for p in doc)
    highlights = []
    for page in doc:
        for a in (page.annots() or []):
            if a.type[0] in (8, 9, 10, 11):
                words = page.get_text("words")
                t = clean(" ".join(w[4] for w in words if fitz.Rect(w[:4]).intersects(a.rect)))
                if len(t) > 3:
                    highlights.append(t)

    lines = [l.rstrip() for l in full.split("\n")]
    qnum_re = re.compile(r"^\s*(\d{1,3})\.\s")
    is_dash = lambda s: s.strip() == "-" or re.match(r"^-\s+\S", s.strip())
    blocks, cur = [], None
    for ln in lines:
        if qnum_re.match(ln):
            if cur: blocks.append(cur)
            cur = [ln]
        elif cur is not None:
            cur.append(ln)
    if cur: blocks.append(cur)

    out = []
    for blk in blocks:
        oi = next((i for i, l in enumerate(blk) if is_dash(l)), None)
        qlines = blk if oi is None else blk[:oi]
        qlines[0] = qnum_re.sub("", qlines[0], 1)
        question = clean(" ".join(qlines))
        options = []
        if oi is not None:
            curo = None
            for ln in blk[oi:]:
                s = ln.strip()
                if not s:
                    continue
                if s == "-" or re.match(r"^-\s+", s):
                    if curo is not None: options.append(curo)
                    curo = re.sub(r"^-\s*", "", s)
                elif curo is not None:
                    curo += " " + s
            if curo is not None: options.append(curo)
        options = [clean(o) for o in options if clean(o)]
        marked = None
        for h in highlights:
            hn = _norm(h)
            if len(hn) < 6: continue
            for o in options:
                on = _norm(o)
                if hn in on or on in hn or (len(hn) > 18 and hn[:30] in on):
                    marked = o; break
            if marked: break
        if question:
            out.append({"source": source, "parcial_hint": "mixto",
                        "question": question, "options": options, "markedCorrect": marked})
    return out

# ================= D/E: split por "Select one:" / "Seleccione una:" =================
def parse_select_one(fn, source, sep, parcial_hint, is_docx=False):
    text = "\n".join(docx_paragraphs(fn)) if is_docx else pdf_text(fn)
    parts = re.split(sep, text)
    opt_re = re.compile(r"^\s*\(?([a-eA-E])[\.\)]\s*")
    merge_cont = not is_docx     # en docx cada opción es un párrafo completo
    out = []
    pending_q = clean(parts[0])
    for part in parts[1:]:
        plines = [l.strip() for l in part.split("\n") if l.strip()]
        options, rest_start = [], len(plines)
        for i, ln in enumerate(plines):
            if opt_re.match(ln):
                options.append(opt_re.sub("", ln, 1).strip())
            elif options and merge_cont and not options[-1].rstrip().endswith(TERMINAL):
                options[-1] = (options[-1] + " " + ln).strip()   # continuación (solo PDF)
            elif options:
                rest_start = i; break       # empieza la próxima pregunta
        options = [clean(o) for o in options if clean(o)]
        if pending_q and len(options) >= 2:
            out.append({"source": source, "parcial_hint": parcial_hint,
                        "question": clean(pending_q), "options": options, "markedCorrect": None})
        pending_q = " ".join(plines[rest_start:])
    return out

# ================= F: 2do parcial micro docx (sin letras) =================
def parse_no_letter(fn, source, parcial_hint):
    paras = [p for p in docx_paragraphs(fn) if p.strip()]
    paras = [p for p in paras if not re.match(r"(?i)^preguntas .*micro", p)]
    is_q = lambda p: p.rstrip().endswith("?") or p.rstrip().endswith(":")
    out, i = [], 0
    while i < len(paras):
        if is_q(paras[i]):
            q, i = paras[i], i + 1
            opts = []
            while i < len(paras) and not is_q(paras[i]):
                opts.append(clean(paras[i])); i += 1
            if len(opts) >= 2:
                out.append({"source": source, "parcial_hint": parcial_hint,
                            "question": clean(q), "options": opts, "markedCorrect": None})
        else:
            i += 1
    return out

# ================= G: REPASO INTEGRAL (Google Form corregido) =================
def parse_repaso(fn, source):
    GREEN, RED, SELECTED = 0x1e8e3e, 0xd93025, 0x202124
    doc = fitz.open(os.path.join(BASE, fn))
    score_re = re.compile(r"^([01])/1$")
    footer_re = re.compile(
        r"(docs\.google|REPASO INTEGRAL|MATERIA|COMPLETA|Puntos totales|"
        r"Direcci.n de correo|@|^\d+/\d+$|^\d{1,2}/\d{1,2}/\d{4}|^[A-Za-z]{20,}$|^\*?$)")

    stems, groups = [], []
    cur_stem = cur_group = None

    def push_stem():
        nonlocal cur_stem
        if cur_stem and cur_stem["text"].strip():
            cur_stem["text"] = clean(cur_stem["text"]); stems.append(cur_stem)
        cur_stem = None

    def push_group():
        nonlocal cur_group
        if cur_group and cur_group["options"]:
            groups.append(cur_group)
        cur_group = None

    for page in doc:
        for b in page.get_text("dict")["blocks"]:
            for l in b.get("lines", []):
                spans = [s for s in l["spans"] if s["text"].strip()]
                if not spans: continue
                txt = "".join(s["text"] for s in spans).strip()
                color = spans[0]["color"]
                if score_re.match(txt):                 # score primero (define grupo)
                    push_group()
                    cur_group = {"correct": txt[0] == "1", "options": []}
                    continue
                if footer_re.search(txt):
                    continue
                if color in (GREEN, RED):               # línea de enunciado
                    push_group()
                    if cur_stem is None:
                        cur_stem = {"text": txt, "correct": color == GREEN}
                    else:
                        cur_stem["text"] += " " + txt
                    if txt.endswith("*"):
                        push_stem()
                    continue
                # opción
                if cur_stem is not None: push_stem()
                if cur_group is None: cur_group = {"correct": None, "options": []}
                cur_group["options"].append({"text": clean(txt), "selected": color == SELECTED})
    push_stem(); push_group()

    # Re-sincroniza stems<->groups por el flag de correcto (1/1 vs verde) para
    # tolerar grupos fantasma / deriva de conteo entre páginas.
    out, j, aligned = [], 0, 0
    for st in stems:
        while j < len(groups) and groups[j]["correct"] is None:
            j += 1
        gr = groups[j] if j < len(groups) else None
        if gr and gr["correct"] != st["correct"] and j + 1 < len(groups) \
                and groups[j + 1]["correct"] == st["correct"]:
            j += 1; gr = groups[j]          # salta grupo extra
        if gr:
            opt_lines = [o["text"] for o in gr["options"] if o["text"]]
            selected = " ".join(o["text"] for o in gr["options"] if o["selected"]).strip() or None
            ok = gr["correct"] == st["correct"]
            aligned += int(ok)
            j += 1
        else:
            opt_lines, selected, ok = [], None, False
        out.append({
            "source": source, "parcial_hint": "mixto",
            "question": st["text"], "options": opt_lines, "needs_segmentation": True,
            "markedCorrect": (selected if (st["correct"] and ok) else None),
            "selected_text": selected, "student_correct": st["correct"],
        })
    return out, len(stems), len(groups), aligned

# ===================== MAIN =====================
def main():
    data, counts = [], {}
    def add(items, key):
        data.extend(items); counts[key] = len(items)

    add(parse_numbered_abc("1ER PARCIAL DE MICRO 1er y 2do turno.pdf",
                           "1er Parcial Micro (1er/2do turno)", "1"), "1er_parcial_micro")
    add(parse_numbered_abc("Copia de 1º Parcial Integrador- MICRO.pdf",
                           "1er Parcial Integrador Micro", "1"), "integrador_micro")
    add(parse_parasito_correctas("Parasito con correctas 11.pdf",
                           "Parasito con correctas"), "parasito_correctas")
    add(parse_select_one("Parcial microbiología 2342020.pdf",
                           "Parcial Micro 2342020", r"Select one:", "2"), "micro_2342020")
    add(parse_select_one("Parcial parasito - Comisión 1 - 2° cursado.docx",
                           "Parcial Parasito Comisión 1", r"Seleccione una:", "2", is_docx=True),
                           "parasito_comision1")
    add(parse_no_letter("Preguntas 2do parcial Micro.docx",
                           "Preguntas 2do Parcial Micro", "2"), "2do_parcial_micro")
    rep, nst, ngr, aligned = parse_repaso(
        "REPASO INTEGRAL - MICRO (MATERIA COMPLETA) corregido.pdf", "Repaso Integral Micro")
    add(rep, "repaso_integral")

    for i, q in enumerate(data):
        q["id"] = i + 1

    out_path = os.path.join(BASE, "pipeline", "raw_questions.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)

    print("=== Conteo por fuente ===")
    for k, v in counts.items():
        print(f"  {k:24s}: {v}")
    print(f"REPASO stems={nst} groups={ngr} alineados(score==color)={aligned}")
    print(f"TOTAL preguntas crudas: {len(data)}")
    par_marked = sum(1 for q in data if q["source"] == "Parasito con correctas" and q["markedCorrect"])
    rep_marked = sum(1 for q in data if q["source"] == "Repaso Integral Micro" and q["markedCorrect"])
    print(f"parasito con correcta marcada: {par_marked}/59 | repaso con selected(correcto): {rep_marked}")
    print(f"Salida: {out_path}")

if __name__ == "__main__":
    main()
