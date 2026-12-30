// Proveedores de IA compatibles con el formato OpenAI (Groq, Gemini, OpenRouter, xAI...).
// Lo usan Lucía (api/asistente.js) y el chat de turnos (api/reservar.js).
// Proveedores de IA compatibles con el formato OpenAI (Groq, Gemini, OpenRouter, xAI...).
// Mismo esquema que Aguamarina: AI_API_KEY, AI_BASE_URL y AI_MODEL (también _2 y _3 como respaldo).
// Acepta además los nombres SOFI_* para poder copiar los valores tal cual desde Aguamarina.
// Si no hay ninguno, usa XAI_API_KEY/GROQ_API_KEY y elige solo un modelo disponible en la cuenta.
const env = (n) => (process.env[n] || '').trim();

export function proveedores() {
  const out = [];
  for (const s of ['', '_2', '_3']) {
    const key = env('AI_API_KEY' + s) || env('SOFI_API_KEY' + s);
    const base = env('AI_BASE_URL' + s) || env('SOFI_BASE_URL' + s);
    const model = env('AI_MODEL' + s) || env('SOFI_MODEL' + s);
    if (key && base && model) out.push({ base: base.replace(/\/$/, ''), key, model });
  }
  if (out.length) return out;
  const key = env('GROQ_API_KEY') || env('XAI_API_KEY');
  if (!key) return [];
  const groq = key.startsWith('gsk_');
  return [{ base: groq ? 'https://api.groq.com/openai/v1' : 'https://api.x.ai/v1', key, model: '', auto: groq ? ['llama-3.3-70b-versatile', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'llama-3.1-8b-instant'] : ['grok-4.7', 'grok-4', 'grok-3'] }];
}

const cacheModelo = new Map();
async function resolverModelo(p) {
  if (p.model) return p.model;
  if (cacheModelo.has(p.base)) return cacheModelo.get(p.base);
  let m = p.auto[0];
  try {
    const r = await fetch(p.base + '/models', { headers: { Authorization: `Bearer ${p.key}` }, signal: AbortSignal.timeout(5000) });
    if (r.ok) {
      const ids = ((await r.json()).data || []).map((x) => x.id).filter((id) => id && !/whisper|guard|tts|embed|orpheus|playai|image|imagine|transcri/i.test(id));
      m = p.auto.find((x) => ids.includes(x)) || ids[0] || m;
      cacheModelo.set(p.base, m);
    }
  } catch { /* usa el primero de la lista */ }
  return m;
}

// Pregunta a un proveedor. Devuelve { texto } o { error }.
export async function preguntar(p, mensajes, ms = 20000) {
  const model = await resolverModelo(p);
  try {
    const r = await fetch(p.base + '/chat/completions', {
      method: 'POST',
      signal: AbortSignal.timeout(ms),
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${p.key}` },
      body: JSON.stringify({ model, temperature: 0.6, max_tokens: 900, ...(model.includes('gpt-oss') ? { reasoning_effort: 'low' } : {}), messages: mensajes }),
    });
    if (!r.ok) return { model, error: String(r.status), detalle: (await r.text()).slice(0, 220).replace(/(key|token)[^"]*/gi, '[…]') };
    const t = String((await r.json())?.choices?.[0]?.message?.content || '').trim();
    return t ? { model, texto: t } : { model, error: 'vacio' };
  } catch (e) { return { model, error: e?.name || 'err' }; }
}

// Entiende el motivo de un turno cuando las palabras del paciente no alcanzan. Solo viaja la frase,
// sin DNI, teléfono, correo ni el nombre con el que se presenta.
const OPCIONES_IA = ['consulta', 'arreglo', 'limpieza', 'control', 'dolor', 'bracket', 'ajuste', 'armado', 'conducto', 'extraccion', 'implante', 'corona'];
// "Soy celíaca" o "soy paciente" no son nombres; ante la duda ("soy juana") se tapa.
const NO_NOMBRE = /^(de|del|el|la|los|las|un|una|muy|re|yo|tu|su|mi|si|no|nuev|pacient|particular|alergic|diabetic|hipertens|celiac|asmatic|cardiac|anticoagul|epilep|embaraz|fumador|jubilad|estudiant|docent|maestr|afiliad|soci[oa]|mayor|menor|adult|mam|pap|madre|padre|hij|abuel|espos|marid|herman|ti[oa]$|zurd|diestr|miedos|nervios|sensible|vegan|vegetarian|intolerant|hemofil|oncolog|trasplant|vecin|client|consciente|joven|grande|chic|que|quien|el que|atencion)/i;
const TROZO = "(?:(?:de la|de los|del|de|la) )?(?!(?:y|e|o|dni|documento|tengo|tiene|quiero|quisiera|necesito|queria|me|mi|te|con|que|para|por|tomo|pero|cuanto|cuánto|como|cómo|cel|tel|celular|telefono|teléfono|hola|vivo|soy|estoy|es|le|se|puedo|atienden|trabajan)(?![\\p{L}]))[\\p{L}'’-]+";
const PRESENTA = new RegExp(`(?<![\\p{L}])(soy|me llamo|mi nombre es|mi apellido es|se llama|se llaman|nombre de|habla|nombre:|apellido:) +(${TROZO}(?: +${TROZO}){0,3})`, 'giu');
export const taparDatos = (t) => String(t || '')
  .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[correo]')
  .replace(/[(+]*\d[\d .()+-]{5,}\d|(?<![\d.,$])\b\d{6}\b(?![.,]?\d)/g, '[número]')
  .replace(PRESENTA, (todo, antes, n) => (/^(soy|habla)$/i.test(antes) && NO_NOMBRE.test(n.normalize('NFD').replace(/\p{M}/gu, '')) || /^la aten/i.test(n) ? todo : `${antes} [nombre]`));
export async function interpretarMotivo(texto) {
  const msgs = [
    { role: 'system', content: `Clasificá lo que pide un paciente de odontología. Respondé UNA sola palabra de esta lista: ${OPCIONES_IA.join(', ')}, ninguno. arreglo = caries, diente roto o empaste caído. bracket = se despegó o pincha un bracket. ajuste = control mensual de una ortodoncia ya puesta. armado = colocar la ortodoncia. consulta = primera vez, presupuesto, estética, prótesis o no se sabe. ninguno = no habla de su boca.` },
    { role: 'user', content: taparDatos(texto).slice(0, 300) },
  ];
  for (const p of proveedores()) {
    const r = await preguntar(p, msgs, 6000);
    const w = (r.texto || '').toLowerCase().normalize('NFD').replace(/[^a-z]/g, ' ').trim().split(/\s+/)[0];
    if (OPCIONES_IA.includes(w)) return w;
    if (r.texto) return null;
  }
  return null;
}
