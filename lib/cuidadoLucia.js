// Lo que no puede depender de la IA: los avisos de urgencia y la revisión de lo que contesta. Lo usan la web y la cuenta.
export const AVISO_GUARDIA = 'Si te cuesta respirar o tragar, andá ya a una guardia médica, no esperes el turno.';
export const avisoUrgente = (u, abierto) => (u === 'guardia' ? `${AVISO_GUARDIA} Y avisale a Franco. [[URGENCIAS]]`
  : abierto ? 'Si es urgente, escribile ahora a Ayelén así te ven lo antes posible. [[WHATSAPP]]'
    : 'Si es urgente, ahora el consultorio está cerrado: escribile directamente a Franco. [[URGENCIAS]]');

const REMEDIO = '(?:ibuprofeno|ibupirac|paracetamol|amoxicilina|amoxidal|clavul[aá]nico|azitromicina|clindamicina|metronidazol|penicilina|diclofenac|ketorolac|naproxeno|dexametasona|tramadol|aspirina|antibi[oó]ticos?|analg[eé]sicos?|antiinflamatorios?|calmantes?)';
const DOSIS = [
  /\d\s*(mg|miligramos)\b/i,
  new RegExp(`${REMEDIO}[^.!?\\n]{0,40}\\b(\\d{3,4}\\b|cada \\d+|\\d+ veces|cada (seis|ocho|doce) horas)`, 'i'),
  new RegExp(`(?<![\\p{L}])(tom[aá]|tomate|tomá te|(?<!si )pod[eé]s tomar(te)?|te conviene tomar) (?:un |una |alg[uú]n |el |la |dos |\\d )?${REMEDIO}`, 'iu'),
];
const PRECIO = [/\$\s*\d/, /\b\d[\d.,]*\s*(mil|lucas|pesos|d[oó]lares|usd)(?![\p{L}])/iu, /\b(sale|cuesta|cobra(n|mos)?|valor|precio)\b[^.!?\n]{0,30}\b\d{4,}|\b(sale|cuesta|cobra(n|mos)?|valor|precio)\b[^!?\n]{0,30}\b\d{1,3}\.\d{3}\b/i];
// Dentro de la charla libre nadie agenda: lo hace el sistema. En la cuenta sí puede contarle que YA tiene un turno.
const HECHO = /(?<!\p{L})(te|lo|la|ya) (agend[eé]|anot[eé]|reserv[eé]|saqu[eé]|cancel[eé]|cambi[eé])(?!\p{L})/iu;
const AGENDADO = /(?<!\p{L})(qued[oó]|qued[aá]s|est[aá]s?|ya ten[eé]s) (el |tu )?(turno )?(ya )?(agendad|reservad|anotad|confirmad)[oa]|(?<!\p{L})te esper(o|amos) (el |hoy|ma[nñ]ana)[^.!?\n]{0,30}\d/iu;
const CONDICION = /(?<!\p{L})(si|cuando|no|nunca|todav[ií]a|una vez que|hasta que)(?!\p{L})/iu;

export const esBasura = (t) => { const x = String(t || '').trim(); return !/\p{L}{2}/u.test(x.replace(/\[\[[^\]]*\]\]/g, 'marca')) || /^(null|undefined|true|false|nan)$/i.test(x) || /^(\{|\[(?!\[)|<|```)/.test(x) || /"\w+"\s*:/.test(x); };

// Devuelve '' si está bien, o la frase que va en su lugar.
export function reemplazo(t, { cuenta = false, online = true } = {}) {
  const x = String(t || ''), con = (f, m) => (cuenta ? f : `${f} ${m}`);
  if (esBasura(x)) return con('Perdón, no te pude contestar bien. Escribile al consultorio y te ayudan.', '[[WHATSAPP]]');
  if (DOSIS.some((r) => r.test(x))) return con('Qué remedio tomar y cuánto te lo tiene que decir Franco, porque depende de tu caso. Escribile al consultorio y te orientan.', '[[WHATSAPP]]');
  if (PRECIO.some((r) => r.test(x))) return con('El precio depende de cada caso y te lo confirman en el consultorio. Escribile a Ayelén y te cuenta.', '[[WHATSAPP]]');
  if (x.split(/(?<=[.!?\n,])\s*/).some((o) => (HECHO.test(o) || (!cuenta && AGENDADO.test(o))) && !CONDICION.test(o) && !/[?¿]/.test(o))) return cuenta ? 'Yo no puedo sacar ni cambiar turnos. Lo hacés vos desde Inicio, o se lo pedís a Ayelén.' : online ? 'Ese turno todavía no está agendado. Si querés te busco lugar: escribime "quiero un turno".' : 'Ese turno todavía no está agendado. Escribile a Ayelén y te lo da. [[WHATSAPP]]';
  return '';
}
