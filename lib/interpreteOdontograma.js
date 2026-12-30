// Corrige o completa el odontograma con texto o voz ("el 36 tiene corona de antes", "el 18 no está").
// No toca Movimientos ni plata: guarda anotaciones aparte en la ficha (ficha.odontograma).
import { sinIdentidad } from './interpreteVisita.js';

const MODELO = 'claude-haiku-5-5';
export const MARCAS_ODONTOGRAMA = ['restauracion', 'caries', 'base', 'sellador', 'conducto', 'apertura', 'perno', 'extraccion', 'corona', 'provisorio', 'puente', 'carilla', 'implante', 'incrustacion', 'resto', 'infeccion', 'sensibilidad', 'fractura', 'movilidad', 'bracket', 'tubo', 'boton', 'attachment', 'banda', 'stripping', 'contencion', 'sano'];
const CARAS = ['oclusal', 'mesial', 'distal', 'vestibular', 'palatino'];
const ESTADOS = ['hecho', 'pendiente', 'quitar'];

const SISTEMA = `Sos el asistente del odontograma de un consultorio odontológico argentino (sistema FDI). El odontólogo te dice qué corregir o agregar en el odontograma de un paciente: trabajos viejos que no están cargados, cosas mal marcadas o pendientes. Hablás en español rioplatense, breve.

Devolvé una lista de cambios, uno por pieza y marca:
- pieza: número FDI válido (11-18, 21-28, 31-38, 41-48; de leche 51-55, 61-65, 71-75, 81-85). "6 sup izq" = 26, "el último de abajo a la derecha" = 48.
- marca: restauracion (arreglo, composite, amalgama), caries, base, sellador, conducto (terminado), apertura (conducto empezado), perno, extraccion (pieza ausente / no está / la sacaron), corona, provisorio, puente, carilla, implante, incrustacion, resto (resto radicular), infeccion, sensibilidad, fractura, movilidad, bracket, tubo, boton, attachment, banda, stripping, contencion, sano (la pieza está bien / sin nada).
- estado: hecho (ya está hecho o es así hoy), pendiente (falta hacer), quitar (está mal marcado, sacarlo).
- caras: solo para restauracion o caries (oclusal, mesial, distal, vestibular, palatino; incisal = oclusal, lingual = palatino). Si no dice, vacío.
- "está sano", "no tiene nada", "borrá todo del 16" = marca sano, estado quitar.
- Puente o contención "del 23 al 25": un cambio por cada pieza de los extremos con la misma marca.
- Si nombra una pieza que no existe o no queda claro qué pieza o qué marca, poné listo=false y una sola pregunta corta.
- resumen: una línea clara de lo que vas a cambiar. Ej.: "Corona hecha en 36 · Falta el 18".
- No inventes nada que no haya dicho.`;

const ESQUEMA = {
  type: 'object', additionalProperties: false,
  required: ['listo', 'pregunta', 'resumen', 'cambios'],
  properties: {
    listo: { type: 'boolean' }, pregunta: { type: 'string' }, resumen: { type: 'string' },
    cambios: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['pieza', 'marca', 'estado', 'caras'], properties: {
      pieza: { type: 'integer' }, marca: { type: 'string', enum: MARCAS_ODONTOGRAMA }, estado: { type: 'string', enum: ESTADOS },
      caras: { type: 'array', items: { type: 'string', enum: CARAS } },
    } } },
  },
};

export function piezaValida(p) {
  const n = Number(p); const c = Math.floor(n / 10), u = n % 10;
  return Number.isInteger(n) && ((c >= 1 && c <= 4 && u >= 1 && u <= 8) || (c >= 5 && c <= 8 && u >= 1 && u <= 5));
}

// Deja solo cambios válidos (también lo usa el motor de la ficha al guardar).
export function limpiarCambios(lista, malas = []) {
  const vistos = new Set(); const out = [];
  for (const c of Array.isArray(lista) ? lista.slice(0, 64) : []) {
    const pieza = Number(c?.pieza);
    if (!piezaValida(pieza)) { if (c?.pieza !== undefined) malas.push(c.pieza); continue; }
    const marca = MARCAS_ODONTOGRAMA.includes(c?.marca) ? c.marca : null;
    const estado = ESTADOS.includes(c?.estado) ? c.estado : null;
    if (!marca || !estado) continue;
    const caras = [...new Set((Array.isArray(c?.caras) ? c.caras : []).filter((x) => CARAS.includes(x)))];
    const clave = `${pieza}|${marca}|${estado}|${caras.join(',')}`;
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    out.push({ pieza, marca, estado, caras: ['restauracion', 'caries'].includes(marca) ? caras : [] });
  }
  return out;
}

export function validarOdontograma(r) {
  const malas = [];
  const cambios = limpiarCambios(r?.cambios, malas);
  let pregunta = String(r?.pregunta || '').trim().slice(0, 200);
  if (malas.length) pregunta = `La pieza ${malas[0]} no existe. ¿Cuál era?`;
  else if (!pregunta && !cambios.length) pregunta = '¿Qué pieza y qué hay que marcar?';
  // Si pregunta algo o dice que no está listo, no se ofrece guardar: siempre se muestra una pregunta.
  else if (!pregunta && r?.listo === false) pregunta = '¿Me lo repetís con la pieza y lo que hay que marcar?';
  return { listo: !pregunta && cambios.length > 0, pregunta, resumen: String(r?.resumen || '').trim().slice(0, 300), cambios };
}

export async function interpretarOdontograma({ mensajes, paciente, env = process.env, fetchImpl = globalThis.fetch, espera = 25000, pausa = 700 }) {
  const key = String(env.ANTHROPIC_API_KEY || '').trim();
  if (!key) return { ok: false, motivo: 'sin_clave' };
  const msgs = [];
  const todos = Array.isArray(mensajes) ? mensajes : [];
  for (const m of todos.length > 24 ? [todos[0], ...todos.slice(-23)] : todos) {
    const role = m?.rol === 'asistente' ? 'assistant' : 'user', content = sinIdentidad(m?.texto, paciente).trim();
    if (!content || (!msgs.length && role !== 'user')) continue;
    if (msgs.length && msgs[msgs.length - 1].role === role) msgs[msgs.length - 1].content += `\n${content}`;
    else msgs.push({ role, content });
  }
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return { ok: false, motivo: 'sin_texto' };
  let motivo = 'error', detalle = '';
  for (let intento = 0; intento < 2; intento += 1) {
    if (intento) await new Promise((r) => setTimeout(r, pausa));
    try {
      const res = await fetchImpl('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({ model: env.VISITA_MODELO || MODELO, max_tokens: 2000, system: SISTEMA, messages: msgs, output_config: { format: { type: 'json_schema', schema: ESQUEMA } } }),
        signal: AbortSignal.timeout(espera),
      });
      if (!res.ok) {
        motivo = `http_${res.status}`;
        try { const e = await res.json(); detalle = `${e?.error?.type || ''}: ${e?.error?.message || ''}`.slice(0, 300); } catch { detalle = ''; }
        if (res.status === 429 || res.status >= 500) continue;
        break;
      }
      const j = await res.json();
      if (j.stop_reason !== 'end_turn') { motivo = 'incompleto'; if (j.stop_reason === 'refusal') break; continue; }
      return { ok: true, odontograma: validarOdontograma(JSON.parse((j.content || []).map((c) => c.text || '').join(''))) };
    } catch (e) { motivo = e?.name === 'TimeoutError' ? 'demora' : 'error'; }
  }
  return { ok: false, motivo, detalle };
}
