// Recordatorios de turnos al celular (web push). Los pide el reloj de la base cada 10 minutos (supabase/avisos_reloj.sql).
//  - El día anterior, desde las 10: pide confirmar o cambiar.
//  - Media hora antes: que lo esperamos y, con amabilidad, que se cepille antes de salir.
//  - Al día siguiente de una visita: cómo estuvo y el link para opinar en Google (supabase/opiniones.sql).
// El texto se ve con el celular bloqueado: nunca dice el tratamiento.
import * as webpush from 'web-push';
import { timingSafeEqual, createHash } from 'node:crypto';
import { horaDe, diaDe, aMs, MIN, DIA } from './motorTurnos.js';

const SITIO = 'https://odfrancovinzon.vonn.com.ar';
let config = null;
export async function claves(rpc) {
  if (config?.publica && config?.reloj) return config;
  let c = await rpc('consultorio_avisos', { p: { accion: 'config' } });
  if (!c?.publica) { const k = webpush.generateVAPIDKeys(); c = await rpc('consultorio_avisos', { p: { accion: 'config', nuevos: { publica: k.publicKey, privada: k.privateKey } } }); }
  config = c; return c;
}
const igual = (a, b) => { const x = createHash('sha256').update(String(a || '')).digest(), y = createHash('sha256').update(String(b || '')).digest(); return Boolean(b) && timingSafeEqual(x, y); };
export const esElReloj = async (req, rpc) => igual(req.headers['x-avisos'], (await claves(rpc)).reloj);

export function queAvisar(ahora) {
  const hora = Number(horaDe(ahora).slice(0, 2)); if (hora < 7 || hora >= 21) return []; // desde las 7 por los turnos de primera hora
  const manana = aMs(diaDe(ahora + DIA)), l = [];
  if (hora >= 10) l.push({ tipo: 'vispera', desde: manana, hasta: manana + DIA });
  l.push({ tipo: 'hoy', desde: ahora + 25 * MIN, hasta: Math.min(ahora + 45 * MIN, manana) });
  return l;
}
export function textoAviso(t, tipo) {
  const hora = horaDe(Date.parse(t.inicio)), de = t.titular ? 'Tenés' : `${String(t.nombre).split(' ')[0]} tiene`, que = t.sobre ? 'sobreturno' : 'turno';
  if (tipo === 'hoy') return t.titular ? { titulo: 'En media hora nos vemos', texto: `Tu ${que} es a las ${hora}, en Ameghino 410. Si llegás, una cepillada antes de salir y listo. ¡Te esperamos!` }
    : { titulo: `En media hora es el ${que} de ${String(t.nombre).split(' ')[0]}`, texto: `A las ${hora}, en Ameghino 410. Si llegan, una cepillada antes de salir y listo. ¡Los esperamos!` };
  return { titulo: `Mañana a las ${hora}`, texto: t.confirmado ? `${de} ${que} en el consultorio. Ya está confirmado.` : `${de} ${que} en el consultorio. Tocá para confirmar o cambiar la fecha.` };
}
export async function mandarAvisos(rpc, ahora = Date.now(), enviar = webpush.sendNotification) {
  const k = await claves(rpc), r = { avisos: 0, enviados: 0, vencidos: 0, fallas: 0 };
  for (const q of queAvisar(ahora)) {
    const lista = await rpc('consultorio_avisos', { p: { accion: 'tomar', tipo: q.tipo, desde: new Date(q.desde).toISOString(), hasta: new Date(q.hasta).toISOString() } });
    // Dos turnos pegados de la misma persona son una visita: un solo aviso, con la hora del primero.
    const orden = (Array.isArray(lista) ? lista : []).sort((a, b) => Date.parse(a.inicio) - Date.parse(b.inicio)), ultimo = new Map();
    for (const t of orden) {
      const quien = `${t.nombre}|${t.celulares?.[0]?.endpoint || t.turno}`, ini = Date.parse(t.inicio), previo = ultimo.get(quien); ultimo.set(quien, ini);
      if (previo && ini - previo <= 30 * MIN) continue;
      r.avisos += 1; const x = textoAviso(t, q.tipo), datos = JSON.stringify({ ...x, turno: t.turno, confirmar: q.tipo === 'vispera' && !t.confirmado });
      await Promise.all((t.celulares || []).map(async (s) => {
        try { await enviar(s, datos, { vapidDetails: { subject: SITIO, publicKey: k.publica, privateKey: k.privada }, TTL: q.tipo === 'hoy' ? 1500 : 6 * 3600, urgency: 'high', timeout: 8000 }); r.enviados += 1; }
        catch (e) { if ([404, 410].includes(e?.statusCode)) { r.vencidos += 1; await rpc('consultorio_avisos', { p: { accion: 'sacar', endpoint: s.endpoint } }).catch(() => {}); } else { r.fallas += 1; console.error('aviso:', e?.statusCode || e?.message); } }
      }));
    }
  }
  return r;
}
// Al otro día de la visita, a las 11. Si la base todavía no tiene la función, no pasa nada: los recordatorios ya salieron.
export async function mandarOpiniones(rpc, ahora = Date.now(), enviar = webpush.sendNotification) {
  const hora = Number(horaDe(ahora).slice(0, 2)); if (hora < 11 || hora >= 14) return 0;
  const desde = aMs(diaDe(ahora - DIA)), l = await rpc('consultorio_opiniones', { p: { accion: 'tomar', desde: new Date(desde).toISOString() } }); if (!Array.isArray(l) || !l.length) return 0;
  const k = await claves(rpc); let n = 0;
  for (const x of l) {
    const datos = JSON.stringify({ titulo: x.titular ? '¿Cómo estuvo tu visita de ayer?' : `¿Cómo estuvo la visita de ${String(x.nombre).split(' ')[0]} ayer?`, texto: 'Si tenés un minuto, tu opinión en Google nos ayuda mucho. Si no, en otro momento.', abrir: 'opinar' });
    await Promise.all((x.celulares || []).map((s) => enviar(s, datos, { vapidDetails: { subject: SITIO, publicKey: k.publica, privateKey: k.privada }, TTL: 9 * 3600, urgency: 'normal', timeout: 8000 }).then(() => { n += 1; }, (e) => { console.error('opinión:', e?.statusCode || e?.message); })));
  }
  return n;
}
// Se sacó los alineadores para comer y pasó un rato largo. Un solo aviso, sin nombrar qué: se lee con el celular bloqueado.
export async function mandarAlineadores(rpc, enviar = webpush.sendNotification) {
  const l = await rpc('consultorio_alineador', { p: { accion: 'tomar' } }); if (!Array.isArray(l) || !l.length) return 0;
  const k = await claves(rpc); let n = 0;
  for (const x of l) {
    const datos = JSON.stringify(x.titular ? { titulo: '¿Ya terminaste de comer?', texto: 'Un cepillado y a ponértelos. Tocá para marcar que ya están.', abrir: 'alineador' } : { titulo: `¿Ya terminó de comer ${String(x.nombre).split(' ')[0]}?`, texto: 'Un cepillado y a ponérselos. Tocá para marcar que ya están.', abrir: 'alineador' });
    await Promise.all((x.celulares || []).map((s) => enviar(s, datos, { vapidDetails: { subject: SITIO, publicKey: k.publica, privateKey: k.privada }, TTL: 1800, urgency: 'high', timeout: 8000 }).then(() => { n += 1; }, (e) => { console.error('alineador:', e?.statusCode || e?.message); })));
  }
  return n;
}
// Una notificación de prueba al celular que la pide.
export async function avisoDePrueba(rpc, s, enviar = webpush.sendNotification) {
  const k = await claves(rpc);
  try { await enviar({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ titulo: 'Las notificaciones funcionan', texto: 'Así te vamos a avisar el día antes de cada turno.', turno: 'prueba', confirmar: false }), { vapidDetails: { subject: SITIO, publicKey: k.publica, privateKey: k.privada }, TTL: 300, urgency: 'high', timeout: 8000 }); return { ok: true }; }
  catch (e) { console.error('aviso de prueba:', e?.statusCode || e?.message); return { ok: false, message: [404, 410].includes(e?.statusCode) ? 'Este celular dejó de estar conectado. Cerrá la app, abrila y probá de nuevo.' : 'No se pudo enviar. Probá en un rato.' }; }
}
// Solo servicios de avisos conocidos: el servidor no le pega a cualquier dirección que mande un navegador.
const SERVICIOS = /^https:\/\/([a-z0-9-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)\//;
export function suscripcionValida(s) {
  const e = String(s?.endpoint || ''), p = String(s?.keys?.p256dh || ''), a = String(s?.keys?.auth || '');
  return e.length <= 600 && SERVICIOS.test(e) && /^[\w-]{80,100}=*$/.test(p) && /^[\w-]{16,40}=*$/.test(a) ? { endpoint: e, p256dh: p, auth: a } : null;
}
