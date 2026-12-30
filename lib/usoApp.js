// Métricas de uso para /admin: usuarios activos de Mi Consultorio, quién agenda y qué se le pregunta a la IA.
// De las preguntas se guarda solo el tema: ni el texto ni quién la hizo. Contar nunca demora ni frena al paciente.
import { limpio, diaDe } from './motorTurnos.js';

async function rpc(p, ms) {
  const url = String(process.env.SUPABASE_URL || '').replace(/\/$/, ''), key = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) throw new Error('Supabase no configurado');
  const r = await fetch(`${url}/rest/v1/rpc/consultorio_uso_app`, { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p }), signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(`uso_app: HTTP ${r.status}`);
  return r.json();
}
export const resumenUso = (dias = 30) => rpc({ accion: 'resumen', dias }, 8000);

const vistos = new Set();
// app: abrió Mi Consultorio desde el ícono. Si ese día ya había entrado por el navegador, se anota otra vez.
export async function anotarUso(id, app = false) {
  const k = `${id}|${diaDe(Date.now())}${app ? '|app' : ''}`; if (vistos.has(k)) return;
  if (vistos.size > 5000) vistos.clear();
  vistos.add(k);
  await rpc({ accion: 'visto', id, ...(app ? { app: true } : {}) }, 1500).catch((e) => { vistos.delete(k); console.error('uso:', e?.message || e); });
}

// Del más puntual al más general: gana el primero que coincide.
const TEMAS = [
  ['urgencia', /\b(duel\w*|dolor\w*|molest\w*|hinchad\w*|hinchazon|inflamad\w*|sangr\w*|infeccion|flemon|pus|fiebre|urgen\w*|golpe\w*|se me (rompio|salio|cayo|partio|despego|aflojo))\b/],
  ['cobertura', /\b(obra social|obras sociales|prepaga|mutual|cobertura|ospe\w*|osde|oser|pami|iosper|sancor|medicus|swiss|osseg|federada|dasuten)\b/],
  ['precio', /\b(precio\w*|cuanto (sale|cuesta|esta|cobra\w*|vale)|cuesta|costo|cuotas|financ\w*|pag(o|ar|os)|presupuesto|tarjeta|efectivo|transferencia)\b/],
  ['cambiar', /\b(cancel\w*|reprogram\w*|cambi\w* .{0,20}turno|mover .{0,12}turno|no puedo ir)\b/],
  ['proximo', /\b(cuando|cada cuanto)\b.{0,30}\b(toca|vuelvo|volver|tengo que ir|proximo|control|ajuste|turno)\b|\b(proximo|mi) turno\b|\bcuando (me |le )?(toca|corresponde)\b/],
  ['historial', /\b(que (se )?(me |le )?(hizo|hicieron|hicimos)|ultima vez|mi historia|que tratamiento\w* (tengo|tuve|me))\b/],
  ['cuidados', /\b(puedo (comer|tomar|fumar|cepillar\w*|hacer)|que (puedo )?com(er|o)|cuidado\w*|despues de(l| la)?|cepillo|cepillar\w*|hilo dental|enjuague)\b/],
  ['medicacion', /\b(ibuprofeno|amoxicilina|antibiotic\w*|calmante\w*|paracetamol|remedio\w*|medicament\w*|pastilla\w*)\b/],
  ['ortodoncia', /\b(ortodoncia|bracket\w*|alineador\w*|aparato\w*|invisalign|ajuste)\b/],
  ['implante', /\b(implante\w*|protesis|corona\w*|puente\w*|dentadura)\b/],
  ['estetica', /\b(blanque\w*|carilla\w*|estetic\w*)\b/],
  ['limpieza', /\b(limpieza\w*|sarro|encia\w*)\b/],
  ['conducto', /\b(conducto\w*|endodoncia|extraccion\w*|muela\w* de juicio|sacar (la|una) muela|caries|arreglo\w*)\b/],
  ['ninos', /\b(hij[oa]s?|nen[eao]s?|nin[oa]s?|chic[oa]s?|bebe)\b/],
  ['horarios', /\b(horario\w*|abren|cierran|abierto|atienden|atiende|direccion|donde (queda|esta|estan)|ubicacion|telefono)\b/],
  ['turno', /\b(turno\w*|cita|agend\w*|reserv\w*)\b/],
  ['saludo', /^(hola|buenas|buen dia|buenos dias|buenas tardes|gracias|muchas gracias|ok|dale|listo|si|no)\b.{0,12}$/],
];
export function temaDePregunta(texto) { const m = limpio(texto); return (TEMAS.find(([, r]) => r.test(m)) || ['otras'])[0]; }
export async function anotarPregunta(canal, texto) {
  const tema = temaDePregunta(texto); if (tema === 'saludo') return;
  await rpc({ accion: 'pregunta', canal, tema }, 1500).catch((e) => console.error('uso:', e?.message || e));
}
