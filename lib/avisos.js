// Recordatorios de turnos al celular (web push). Los pide el reloj de la base cada hora (supabase/avisos_reloj.sql).
//  - El día anterior, desde las 10: pide confirmar o cambiar.
//  - El mismo día, unas dos horas antes.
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
  const hora = Number(horaDe(ahora).slice(0, 2)); if (hora < 9 || hora >= 21) return [];
  const manana = aMs(diaDe(ahora + DIA)), l = [];
  if (hora >= 10) l.push({ tipo: 'vispera', desde: manana, hasta: manana + DIA });
  l.push({ tipo: 'hoy', desde: ahora + 60 * MIN, hasta: Math.min(ahora + 150 * MIN, manana) });
  return l;
}
export function textoAviso(t, tipo) {
  const hora = horaDe(Date.parse(t.inicio)), de = t.titular ? 'Tenés' : `${String(t.nombre).split(' ')[0]} tiene`, que = t.sobre ? 'sobreturno' : 'turno';
  if (tipo === 'hoy') return { titulo: `Hoy a las ${hora}`, texto: `${de} ${que} en el consultorio. Te esperamos en Ameghino 410.` };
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
        try { await enviar(s, datos, { vapidDetails: { subject: SITIO, publicKey: k.publica, privateKey: k.privada }, TTL: q.tipo === 'hoy' ? 3600 : 6 * 3600, urgency: 'high', timeout: 8000 }); r.enviados += 1; }
        catch (e) { if ([404, 410].includes(e?.statusCode)) { r.vencidos += 1; await rpc('consultorio_avisos', { p: { accion: 'sacar', endpoint: s.endpoint } }).catch(() => {}); } else { r.fallas += 1; console.error('aviso:', e?.statusCode || e?.message); } }
      }));
    }
  }
  return r;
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
