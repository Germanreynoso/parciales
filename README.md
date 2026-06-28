# Cultivo — Estudio de Microbiología y Parasitología

Sitio web para estudiar los **dos parciales** de Microbiología y Parasitología, armado a
partir de los parciales reales y el repaso integral de la cátedra.

- **366 preguntas** multiple choice, organizadas **por parcial y por tema**, con la
  **respuesta correcta + explicación** en cada una.
- Las **preguntas repetidas** (aparecen en varios parciales) están marcadas como
  **prioritarias** (★ Repetida ×N).
- **5 modos de estudio**: Práctica por tema · Simulacro cronometrado · Resúmenes por tema ·
  Flashcards · **Tutor IA**.
- **Tutor IA** con dos motores: chat real con **Groq** (cuando está publicado) y un
  **asistente offline** que responde con el material embebido (sin clave ni internet).

## Estructura

```
site/                      Lo que se publica (estático)
  index.html
  css/styles.css
  js/data.js               Datos generados (preguntas + resúmenes)  ← no editar a mano
  js/{store,ai,app}.js
netlify/functions/chat.js  Proxy seguro a Groq (la clave vive solo acá, en el server)
netlify.toml               Config de Netlify (publish=site, redirect /api/chat)
pipeline/                  Generación del dataset desde los PDF/DOCX (no se publica)
.env                       GROQ_API_KEY (LOCAL, ignorado por git)
```

## Correr localmente

**Opción rápida (offline):** abrí `site/index.html` con doble clic. Funcionan Práctica,
Simulacro, Resúmenes, Flashcards y el tutor en modo offline. (El chat con IA completa
necesita el server de Netlify; ver abajo.)

**Con el chat IA (Netlify Dev):**
```bash
npm i -g netlify-cli      # una vez
netlify dev               # sirve site/ + la function, levanta http://localhost:8888
```
`netlify dev` toma la `GROQ_API_KEY` del archivo `.env`.

## Configurar la IA (Groq)

1. Conseguí una clave en https://console.groq.com/keys
2. Local: copiá `.env.example` a `.env` y completá `GROQ_API_KEY` y `GROQ_MODEL`
   (`llama-3.3-70b-versatile`). **`.env` está en `.gitignore`: nunca se commitea.**
3. En Netlify, cargala como variable de entorno (ver deploy).

## Publicar en Netlify

```bash
npm i -g netlify-cli
netlify login                                   # abre el navegador (interactivo)
netlify init                                    # crea/enlaza el sitio
netlify env:set GROQ_API_KEY  TU_CLAVE_GROQ
netlify env:set GROQ_MODEL    llama-3.3-70b-versatile
netlify deploy --prod                           # publica (publish dir: site/)
```
> La clave **solo** se carga como variable de entorno en Netlify; no está en el código ni
> en el repo. El navegador del estudiante llama a `/api/chat`, que la function resuelve
> contra Groq sin exponer la clave.

## Regenerar el contenido (pipeline)

Si cambian los PDF/DOCX o querés rehacer las preguntas:
```bash
python pipeline/extract_raw.py        # PDFs/DOCX -> pipeline/raw_questions.json
python pipeline/dedup.py              # detecta repetidas -> unique_questions.json
python pipeline/make_batches.py       # arma lotes para la IA
# (correr el workflow de IA que escribe pipeline/out1 y out2)
python pipeline/assemble.py           # -> site/js/data.js
```
Requiere Python con `pymupdf`. La etapa de IA clasifica, responde, explica y verifica las
preguntas; usa como verdad las respuestas ya marcadas (parasito + repaso) y determina el
resto con conocimiento médico, con un pase de verificación independiente.

## Seguridad

- La `GROQ_API_KEY` vive solo en `.env` (local) y en las variables de entorno de Netlify.
- La function valida método, limita el largo del prompt y la cantidad de mensajes.
- **Recomendado:** rotá la clave en el panel de Groq si fue compartida en texto plano.

## Notas

- Sin framework ni build: HTML/CSS/JS plano + una function serverless.
- El progreso (preguntas vistas, flashcards, simulacros) se guarda en el navegador
  (`localStorage`), por dispositivo.
