// Netlify Function: proxy seguro al chat de Groq.
// La GROQ_API_KEY vive SOLO aqui (variable de entorno del servidor), nunca en el cliente.
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

const SYSTEM_BASE = `Sos un tutor experto de Microbiologia y Parasitologia medica (catedra de medicina, Argentina).
Ayudas a un estudiante que rinde dos parciales. Respondes en espanol, claro y conciso, con precision clinica.
Cuando sea util, distingui agente etiologico, factores de virulencia, diagnostico y tratamiento.
Si la pregunta es ambigua o esta fuera de microbiologia/parasitologia, decilo y reencauza al temario.
No inventes datos: si no estas seguro, aclaralo.`;

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return resp(204, "");
  if (event.httpMethod !== "POST") return resp(405, { error: "Metodo no permitido" });

  const key = process.env.GROQ_API_KEY;
  const model = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";
  if (!key) return resp(500, { error: "Falta GROQ_API_KEY en el servidor. Configurala con netlify env:set." });

  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch {
    return resp(400, { error: "JSON invalido" });
  }

  const incoming = Array.isArray(body.messages) ? body.messages.slice(-12) : [];
  const context = typeof body.context === "string" ? body.context.slice(0, 7000) : "";
  const msgs = incoming
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
  if (!msgs.length) return resp(400, { error: "No hay mensajes" });

  const system =
    SYSTEM_BASE +
    (context
      ? `\n\nMaterial de referencia del curso (preferilo como fuente; si la pregunta no se cubre aca, usa tu conocimiento medico):\n${context}`
      : "");

  const payload = {
    model,
    messages: [{ role: "system", content: system }, ...msgs],
    temperature: 0.3,
    max_tokens: 1024,
  };

  try {
    const r = await fetch(GROQ_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!r.ok) {
      const detail = (await r.text()).slice(0, 400);
      return resp(502, { error: "Error de Groq", detail });
    }
    const data = await r.json();
    const content = data?.choices?.[0]?.message?.content?.trim() || "No pude generar una respuesta.";
    return resp(200, { content, model });
  } catch (e) {
    return resp(502, { error: "No se pudo contactar a Groq", detail: String(e).slice(0, 300) });
  }
};

function resp(statusCode, payload) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
    body: typeof payload === "string" ? payload : JSON.stringify(payload),
  };
}
