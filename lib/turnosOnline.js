// Conecta la charla de turnos con la agenda real (Supabase), los pacientes y Google Calendar.
import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import { CALENDAR_ID, SOBRETURNOS_CALENDAR_ID, TIME_ZONE, CLINIC_ADDRESS, generarCodigoCorto, telefonoParaWhatsApp, getCalendarClient } from './googleCalendar.js';
import { agendaPrimariaActiva, leerAgendaRpc, escribirAgendaRpc } from './agendaSupabase.js';
import { listarConsolidadosSupabase } from './consolidadosSupabase.js';
import { obtenerHorariosConfig, obtenerReservaOnlinePausada, logActividad } from './adminConfig.js';
import { obtenerFeriadosAnio } from './feriados.js';
import { firmarToken, secretoAutoficha, baseSecreta } from './autoficha.js';
import { formatearDniConPuntos, soloDigitosDni } from './dni.js';
import { normalizarDni } from './pacientesSheet.js';
import { buscarConocido } from './reconocerPaciente.js';
import { avisarFallo } from './alertas.js';
import { conTimeout } from './sincronizarSupabase.js';
import { prepararAgenda, REGLAS, MOTIVOS, DIA, MIN, diaDe, horaDe, grupoDeAgenda, resumirHistoria, minimoPorMotivo, elegirOpciones, sigueValido } from './motorTurnos.js';
import { interpretarMotivo } from './ia.js';

// En la vista previa se lee la agenda real pero NO se escribe nada: todo turno es de prueba.
// En la web publicada también se puede probar así con ?prueba=1, solo desde una pestaña que ya entró
// a /gestion o /admin (viaja la clave en X-Prueba-Key). Sirve aunque la reserva esté pausada.
const modo = new AsyncLocalStorage();
export const esPrueba = (env = process.env) => env.VERCEL_ENV === 'preview' || env.TURNOS_PRUEBA === '1' || modo.getStore() === true;
const h256 = (x) => createHash('sha256').update(String(x)).digest();
function claveDePrueba(req) {
  const k = req.headers?.['x-prueba-key'];
  if (typeof k !== 'string' || !k || frenar(ipDe(req), 'clave-prueba', 60, 10 * 60000)) return false;
  return [process.env.GESTION_KEY, process.env.ADMIN_KEY].some((c) => c && timingSafeEqual(h256(k), h256(c)));
}
export const conModoPrueba = (fn) => (req, res) => modo.run(claveDePrueba(req), () => fn(req, res));
// En la vista previa las banderas de Supabase están apagadas (son solo de producción): se prenden
// únicamente para estas LECTURAS. Las escrituras siguen cortadas por esPrueba().
export const envLectura = () => (esPrueba() ? { ...process.env, SUPABASE_AGENDA_PRIMARY: '1', SUPABASE_WRITES_PRIMARY: '1' } : process.env);
const leer = (fn, p, timeoutMs) => leerAgendaRpc(fn, p, { timeoutMs, env: envLectura() });
export async function turnosOnlineActivos() { return esPrueba() || !(await obtenerReservaOnlinePausada()); }

// ---------- Estado cifrado ----------
const clave = () => {
  if (!process.env.GESTION_KEY) throw new Error('Falta GESTION_KEY');
  return createHash('sha256').update(`turnos-chat|${baseSecreta()}`).digest();
};
const VIDA_MS = 2 * 3600 * 1000;
export function cerrarEstado(s, ahora = Date.now(), vida = VIDA_MS) {
  const iv = randomBytes(12); const c = createCipheriv('aes-256-gcm', clave(), iv);
  const x = Buffer.concat([c.update(JSON.stringify({ e: ahora + vida, s }), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), x]).toString('base64url');
}
export function abrirEstado(t, ahora = Date.now()) {
  try {
    if (typeof t !== 'string' || !t || t.length > 8000) return null;
    const b = Buffer.from(t, 'base64url'); const d = createDecipheriv('aes-256-gcm', clave(), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    const o = JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'));
    return o.e > ahora ? o.s : null;
  } catch { return null; }
}

// ---------- Freno de abusos (por instancia, de mejor esfuerzo) ----------
const golpes = new Map();
// sumar=false solo mira si ya se pasó.
export function frenar(ip, tipo, max, ventanaMs, sumar = true) {
  const k = `${tipo}|${ip}`; const n = Date.now();
  const l = (golpes.get(k) || []).filter((t) => n - t < ventanaMs); if (!sumar) return l.length >= max; l.push(n); golpes.set(k, l);
  if (golpes.size > 5000) golpes.clear();
  return l.length > max;
}
export const ipDe = (req) => String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'x').split(',')[0].trim();

// Una vez por hora por clave, entre todas las instancias. Si la base no contesta, alcanza con el freno de esta instancia.
export async function limitePorHora(clave) {
  if (frenar('todos', clave, 1, 3600e3)) return false;
  const url = String(process.env.SUPABASE_URL || '').replace(/\/$/, ''), key = process.env.SUPABASE_SERVICE_KEY;
  try {
    const r = await fetch(`${url}/rest/v1/rpc/consultorio_cuenta_limite`, { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_clave: h256(clave).toString('hex'), p_max: 1, p_segundos: 3600, p_sumar: true }), signal: AbortSignal.timeout(1200) });
    return r.ok ? (await r.json()) !== false : true;
  } catch { return true; }
}

// ---------- Lecturas ----------
const ms = (x) => new Date(x).getTime();
export async function leerAgenda(ahora) {
  if (!agendaPrimariaActiva(envLectura())) throw new Error('La agenda de Supabase no está activa');
  const desde = new Date(ahora - 8 * DIA).toISOString(), hasta = new Date(ahora + (REGLAS.horizonteDias + 8) * DIA).toISOString();
  const [datos, cfg] = await Promise.all([leer('consultorio_agenda_listar', { p_desde: desde, p_hasta: hasta }, 5000), obtenerHorariosConfig()]);
  if (!datos || !Array.isArray(datos.turnos)) throw new Error('No se pudo leer la agenda');
  const anios = [...new Set([diaDe(ahora).slice(0, 4), diaDe(ahora + REGLAS.horizonteDias * DIA).slice(0, 4)])];
  const feriados = (await Promise.all(anios.map((a) => obtenerFeriadosAnio(Number(a))))).flat().map((f) => f.fecha);
  // Un feriado marcado "Sí, se atiende" es un día común.
  const atendidos = new Set((datos.bloqueos || []).filter((b) => b.clase === 'feriado_atendido').map((b) => diaDe(ms(b.inicio))));
  return prepararAgenda({
    turnos: datos.turnos.map((t) => ({ ini: ms(t.inicio), fin: ms(t.fin), tipo: t.tipo })),
    bloqueos: (datos.bloqueos || []).filter((b) => b.clase !== 'feriado_atendido').map((b) => ({ ini: ms(b.inicio), fin: ms(b.fin) })),
    schedule: cfg.schedule, slotMinutes: cfg.slotMinutes, sobreMinutes: cfg.sobreturnoMinutes, feriados: feriados.filter((f) => !atendidos.has(f)),
  });
}

let directorio = { t: 0, filas: null };
export async function pacientes() {
  if (directorio.filas && Date.now() - directorio.t < 60000) return directorio.filas;
  const filas = await listarConsolidadosSupabase({ timeoutMs: 5000, env: envLectura() });
  if (!filas) throw new Error('No se pudo leer la lista de pacientes');
  directorio = { t: Date.now(), filas: filas.map((f) => ({ nombre: `${f.nombre || ''} ${f.apellido || ''}`.replace(/\s+/g, ' ').trim(), dni: normalizarDni(f.dni), tel: f.telefono === '-' ? '' : f.telefono || '', fichaId: f.ficha_id || '' })) };
  return directorio.filas;
}

export async function armarDeps(ahora = Date.now()) {
  const cfg = await obtenerHorariosConfig();
  let ag = null; const porDni = new Map();
  const turnosCrudos = async (dni) => {
    if (!normalizarDni(dni)) return []; // DNI de relleno: lo comparten muchos pacientes
    if (!porDni.has(dni)) {
      const f = await leer('consultorio_agenda_buscar_por_dni', { p_dni: dni }, 4000);
      if (!Array.isArray(f)) throw new Error('No se pudieron leer los turnos del paciente');
      porDni.set(dni, f);
    }
    return porDni.get(dni);
  };
  return {
    ahora, schedule: cfg.schedule,
    agenda: async ({ fresca } = {}) => { if (!ag || fresca) ag = await leerAgenda(ahora); return ag; },
    paciente: async (dni) => {
      if (!normalizarDni(dni)) return null;
      const filas = (await pacientes()).filter((f) => f.dni === dni);
      const turnos = await turnosCrudos(dni);
      const con = filas.find((f) => f.fichaId) || filas[0];
      if (!con && !turnos.length) return null;
      return { nombre: con?.nombre || turnos[0]?.paciente_nombre || '', fichaId: con?.fichaId || '', enBase: Boolean(con), telefonos: [...filas.map((f) => f.tel), ...turnos.filter(celularConfiable).map((t) => t.telefono)].filter(Boolean) };
    },
    buscarConocido: async (persona) => buscarConocido(persona, await pacientes()),
    turnosDe: async (dni) => (await turnosCrudos(dni)).map((t) => ({ ini: ms(t.inicio), motivo: t.motivo, id: t.id, codigo: t.codigo_corto, nombre: t.paciente_nombre })),
    interpretar: interpretarMotivo,
    crear: crearTurnoWeb,
    fallo: (e) => { console.error('turnos online:', e?.message || e); avisarFallo({ endpoint: 'turnos online', detalle: 'chat de turnos', error: e }).catch(() => {}); },
  };
}

// ---------- Crear ----------
const QUE_REVISAR = { dni: 'revisar DNI', dniFicha: 'escribió mal el DNI', cuenta: 'verificar identidad', cel: 'tiene otro celular', consulta: 'dice que ya tuvo la consulta', ortodoncia: 'dice que tiene la ortodoncia acá' };
// El celular de un turno web con la identidad en duda lo escribió cualquiera: no prueba que sea el paciente de ese DNI.
const EN_DUDA = ['dni', 'dniFicha', 'cuenta', 'cel'].map((k) => QUE_REVISAR[k]);
export const celularConfiable = (t) => !String(t.motivo || '').split(' · ').some((x) => EN_DUDA.includes(x));
async function crearTurnoWeb(t) {
  if (esPrueba()) return { ok: true, codigo: '', prueba: true };
  const tel = telefonoParaWhatsApp(`+54${t.tel}`);
  const notas = [...new Set(t.revisar)].map((x) => QUE_REVISAR[x]).filter(Boolean);
  const motivo = [t.motivo, ...notas].join(' · ');
  const sobre = t.tipo === 'sobreturno';
  const payload = {
    inicio: new Date(t.ini).toISOString(), fin: new Date(t.fin).toISOString(), tipo: t.tipo, paciente_nombre: t.nombre, dni: t.dni, telefono: tel, email: '',
    motivo, paciente_nuevo: !!t.nuevo, telefono_verificado: true, confirmado: false, confirmacion_solicitada: false, codigo_corto: generarCodigoCorto(), ubicacion: CLINIC_ADDRESS,
    description_original: `Teléfono: ${tel}\nTeléfono verificado: Sí\nDNI: ${formatearDniConPuntos(t.dni)}\nEmail: -\nMotivo: ${motivo}\nPaciente nuevo: ${t.nuevo ? 'Sí' : 'No'}${t.apellido ? `\nNombre: ${t.pila}\nApellido: ${t.apellido}` : ''}${t.detalle ? `\nContó: ${t.detalle}` : ''}${t.dniEscrito ? `\nDNI que escribió: ${formatearDniConPuntos(t.dniEscrito)}` : ''}\nOrigen: ${t.voz === 'lucia' ? 'Lucía' : 'web'}`,
    calendar_id: sobre ? SOBRETURNOS_CALENDAR_ID : CALENDAR_ID,
  };
  // Una respuesta perdida puede haber guardado igual: se repite una vez (la función devuelve el mismo turno).
  let data, reintento = false;
  try { data = await escribirAgendaRpc('consultorio_agenda_crear_turno', payload); }
  catch { reintento = true; data = await escribirAgendaRpc('consultorio_agenda_crear_turno', payload); }
  if (!data.ok) return { ok: false, ocupado: ['ocupado', 'bloqueado'].includes(data.error) };
  const codigo = data.codigo_corto || payload.codigo_corto;
  const quien = t.cuenta ? 'paciente (Mi Consultorio)' : t.voz === 'lucia' ? 'paciente (Lucía)' : 'paciente (/turnos)';
  await logActividad({ tipo: 'turno_creado', detalle: `${t.nombre} — ${diaDe(t.ini)} ${horaDe(t.ini)}${sobre ? ' (sobreturno)' : ''}${notas.length ? ` — ${notas.join(', ')}` : ''}${t.parecidoA ? ` — se parece a la ficha de ${t.parecidoA}` : ''}${t.nuevo ? ' — paciente nuevo' : ''}`, actor: quien });
  if (!data.repetido || reintento) await conTimeout(espejarTurnoNuevo(data.id, { ...payload, codigo_corto: codigo }), 6000).catch((e) => console.error('Espejo de Calendar:', e.message));
  return { ok: true, codigo };
}

export async function espejarTurnoNuevo(id, turno) {
  if (process.env.AGENDA_ESPEJAR_CALENDAR === '0') return;
  try {
    const calendar = getCalendarClient(); const calendarId = turno.calendar_id || CALENDAR_ID;
    const requestBody = { id: String(id).replace(/-/g, ''),
      summary: turno.paciente_nombre, location: turno.ubicacion, description: `${turno.description_original}\nCódigo corto: ${turno.codigo_corto}`,
      start: { dateTime: turno.inicio, timeZone: TIME_ZONE }, end: { dateTime: turno.fin, timeZone: TIME_ZONE },
    };
    let data;
    try { ({ data } = await calendar.events.insert({ calendarId, requestBody })); }
    catch (e) { if (e?.code !== 409 && e?.response?.status !== 409) throw e; ({ data } = await calendar.events.get({ calendarId, eventId: requestBody.id })); }
    await escribirAgendaRpc('consultorio_agenda_guardar_calendar_id', { id, calendar_event_id: data.id });
  } catch (e) { console.error('No se pudo espejar turno en Calendar:', e?.message || e); }
}

// Link de 1 hora para completar los datos de SU ficha. Solo si el DNI y el celular coinciden.
export function linkDatos(s) {
  if (s?.nivel !== 'tel' || !s.fichaId || !process.env.GESTION_KEY) return '';
  return `/mis-datos/?t=${firmarToken({ fichaId: s.fichaId, ttlMs: 3600 * 1000, secreto: secretoAutoficha(process.env.GESTION_KEY) })}`;
}

export const puedeCambiar = (ini, ahora = Date.now()) => ms(ini) - ahora >= REGLAS.cancelarHastaMin * MIN;

// Invitación de calendario (.ics) con aviso el día anterior y dos horas antes.
export function armarIcs({ ini, fin, codigo, sobre, base }) {
  const f = (d) => new Date(d).toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const esc = (t) => t.replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n');
  const link = codigo ? `${base}/t/${codigo}` : '';
  const alarma = (t) => ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Turno con el Od. Franco Vinzón', `TRIGGER:${t}`, 'END:VALARM'];
  const lineas = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Franco Vinzon Odontologo//Turnos//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    `UID:turno-${codigo || f(ini)}@odfrancovinzon`, `DTSTAMP:${f(Date.now())}`, `DTSTART:${f(ini)}`, `DTEND:${f(fin)}`,
    `SUMMARY:${sobre ? 'Sobreturno' : 'Turno'} con el Od. Franco Vinzón`, `LOCATION:${esc('Ameghino 410, Concepción del Uruguay, Entre Ríos')}`,
    `DESCRIPTION:${esc(link ? `Para confirmar, cambiar o cancelar el turno entrá acá:\n${link}` : 'Turno en el consultorio del Od. Franco Vinzón')}`,
    ...(link ? [`URL:${link}`] : []), ...alarma('-P1D'), ...alarma('-PT2H'), 'END:VEVENT', 'END:VCALENDAR'];
  // Las líneas largas se cortan a 73 bytes, como pide el estándar.
  return lineas.map((l) => { const out = []; let c = ''; for (const ch of l) { if (Buffer.byteLength(c + ch) > 73) { out.push(c); c = ' '; } c += ch; } out.push(c); return out.join('\r\n'); }).join('\r\n') + '\r\n';
}

// ---------- Cambiar un turno desde su link ----------
export async function turnoPorId(id) {
  const r = await leer('consultorio_agenda_por_id', { p_id: id }, 4000);
  if (r === null) throw new Error('No se pudo leer el turno'); // no es lo mismo que "no existe"
  const t = Array.isArray(r) ? r[0] : r;
  return t && t.estado !== 'cancelado' ? t : null;
}
async function reglasDe(turno) {
  const g = grupoDeAgenda(turno.motivo); const motivo = MOTIVOS[g] ? g : 'consulta';
  let hist = null;
  if (motivo === 'ajuste' && normalizarDni(turno.dni)) {
    const l = await leer('consultorio_agenda_buscar_por_dni', { p_dni: soloDigitosDni(turno.dni) }, 4000);
    if (Array.isArray(l)) hist = resumirHistoria(l.filter((t) => t.id !== turno.id && ms(t.inicio) < ms(turno.inicio)).map((t) => ({ ini: ms(t.inicio), motivo: t.motivo })), Date.now());
  }
  return { motivo, desdeRegla: minimoPorMotivo(motivo, hist) };
}
export async function opcionesParaMover(turno, { franja = '', vistas = [] } = {}) {
  const ahora = Date.now(); const ag = await leerAgenda(ahora); const reglas = await reglasDe(turno);
  const base = { ...reglas, ahora, sinSobre: true, prefs: franja ? { franja } : {} };
  const ops = elegirOpciones(ag, { ...base, vistas });
  return ops.length ? ops : elegirOpciones(ag, base);
}
export async function sePuedeMoverA(turno, ini, fin) {
  const ahora = Date.now(); const ag = await leerAgenda(ahora);
  return sigueValido(ag, { ...(await reglasDe(turno)), ahora }, { ini, fin, tipo: 'turno' });
}
