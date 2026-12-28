import '../lib/guardiaSupabase.js';
import {
  getCalendarClient, CALENDAR_ID, SOBRETURNOS_CALENDAR_ID, SLOT_MINUTES, TIME_ZONE,
  toArgDate, eventBounds, crearTurno, formatArgDay, formatArgTime,
  extraerTelefono, extraerMotivo, extraerEsNuevoPaciente, extraerConfirmado, escribirConfirmado,
  extraerConfirmacionSolicitada, extraerCodigoCorto, asegurarCodigoCorto, extraerDni, extraerEmail, generarCodigoCorto,
  telefonoParaWhatsApp,
} from '../lib/googleCalendar.js';
import { avisarFallo } from '../lib/alertas.js';
import { rpcAdmin } from '../lib/adminSupabase.js';
import { firmarToken, secretoAutoficha } from '../lib/autoficha.js';
import { MOTIVOS, REGLAS } from '../lib/motorTurnos.js';
import { conReintentos } from '../lib/retry.js';
import { obtenerHorariosConfig, logActividad } from '../lib/adminConfig.js';
import { espejarTurnosBestEffort } from '../lib/espejoTurnos.js';
import { agendaPrimariaActiva, escribirAgendaRpc, leerAgendaRpc } from '../lib/agendaSupabase.js';
import { charlar } from '../lib/charlaTurnos.js';
import { isValidAdminKey } from '../lib/adminAuth.js';
import { estadoCharlaDeCuenta, estadoDeFicha, fichaTrasTurno } from '../lib/cuentas.js';
import {
  esPrueba, conModoPrueba, turnosOnlineActivos, cerrarEstado, abrirEstado, frenar, ipDe, armarDeps, linkDatos, puedeCambiar, armarIcs,
  turnoPorId, opcionesParaMover, sePuedeMoverA,
} from '../lib/turnosOnline.js';

// El ticket térmico imprime un QR también para sobreturnos (ver gestion/index.html),
// así que "obtener"/"cancelar" tienen que poder apuntar a SOBRETURNOS_CALENDAR_ID —
// nunca a un calendario arbitrario que mande el cliente: whitelist de los dos ids
// válidos, cualquier otra cosa cae al default de siempre (CALENDAR_ID).
function resolverCalendarId(calendarId) {
  return calendarId === SOBRETURNOS_CALENDAR_ID ? SOBRETURNOS_CALENDAR_ID : CALENDAR_ID;
}

export default conModoPrueba(handler);
async function handler(req, res) {
  // Link corto /t/CODIGO (rewrite en vercel.json, "/t/:codigo" -> "/api/reservar?codigo=:codigo")
  // — público, GET, sin key. Ver resolverCodigoCorto más abajo.
  if (req.method === 'GET' && req.query.codigo) {
    return resolverCodigoCorto(req, res);
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, message: 'Método no permitido.' });
  }

  const { accion } = req.body;
  // Mover/cancelar/consultar el turno, sin key: solo alcanza con el eventId — mismo
  // modelo de seguridad para las tres (ver decisions.md, "Modificar turno desde la
  // confirmación"). El nuevo horario de "mover" siempre sale del calendario/duración
  // normal (CALENDAR_ID, 30 min) — si el eventId que se mueve es un sobreturno
  // (calendarId = SOBRETURNOS_CALENDAR_ID), esto convierte el sobreturno en turno
  // común en vez de solo reprogramarlo (ver moverPropio). "obtener"/"cancelar" ya
  // aceptaban un calendarId whitelisteado para poder mostrar/cancelar sobreturnos.
  // Vista previa: si la agenda de Supabase no está disponible, nunca se toca Google Calendar.
  if (esPrueba() && !agendaPrimariaActiva() && ['cancelar', 'mover'].includes(accion)) return res.status(200).json({ success: false, message: 'La vista previa no puede cambiar turnos.' });
  if (accion === 'cancelar') return cancelarPropio(req, res);
  if (accion === 'mover') return moverPropio(req, res);
  if (accion === 'obtener') return obtenerPropio(req, res);
  if (accion === 'confirmar') return confirmarPropio(req, res);
  if (accion === 'buscar-email') return buscarEmailGuardado(req, res);

  if (accion === 'opciones-mover') return opcionesMover(req, res);

  // Los turnos nuevos se sacan SOLO conversando (accion 'charla'): es el único camino que pasa por
  // las reglas de Ayelén. La pausa también se controla acá, no solo en la pantalla (auditoría B7).
  if (accion !== 'charla') return res.status(400).json({ success: false, message: 'Entrá a /turnos para sacar tu turno.' });
  try {
    res.setHeader('Cache-Control', 'no-store');
    if (!(await turnosOnlineActivos())) return res.status(200).json({ pausada: true });
    if (frenar(ipDe(req), 'charla', 80, 10 * 60000)) return res.status(429).json({ error: 'demasiados_mensajes' });
    let estado = abrirEstado(req.body.estado);
    if (estado?.v !== 1) estado = null;
    // Desde la cuenta: la identidad sale de la sesión, nunca de lo que mande el navegador.
    if (req.body.cuenta && !estado && req.headers['x-ver-ficha']) { estado = isValidAdminKey(req.headers['x-prueba-key']) && await estadoDeFicha(String(req.headers['x-ver-ficha']).slice(0, 80), sugeridoDe(req.body)); if (!estado) return res.status(200).json({ sesion: false }); }
    if (req.body.cuenta && !estado) { estado = await estadoCharlaDeCuenta(req, String(req.body.persona || 'yo'), sugeridoDe(req.body)); if (!estado) return res.status(200).json({ sesion: false }); }
    // Probar muchos DNI seguidos no es algo que haga un paciente.
    if (['dni', 'tel', 'nombre'].includes(estado?.paso) && frenar(ipDe(req), 'identidad', 24, 30 * 60000)) return res.status(429).json({ error: 'demasiados_mensajes' });
    const deps = await armarDeps();
    const r = await charlar({ estado, valor: String(req.body.valor || '').slice(0, 60), texto: String(req.body.texto || ''), nombre: String(req.body.nombre || '').slice(0, 60), apellido: String(req.body.apellido || '').slice(0, 60), voz: 'guia', deps });
    // Con cuenta y sin ficha: se crea sola con el primer turno. Si falla, el turno queda igual.
    if (r.turno && req.body.cuenta && !r.turno.prueba) await fichaTrasTurno(req, String(req.body.persona || 'yo')).catch((e) => avisarFallo({ endpoint: 'api/reservar.js', detalle: 'ficha automática', error: e }).catch(() => {}));
    if (r.turno) r.turno.datos = req.body.cuenta ? '' : linkDatos(r.estado);
    return res.status(200).json({ ...r, estado: cerrarEstado(r.estado), vencido: Boolean(req.body.estado) && !estado });
  } catch (err) {
    console.error(err);
    await avisarFallo({ endpoint: 'api/reservar.js', detalle: 'charla de turnos', error: err });
    return res.status(500).json({ error: 'servicio_no_disponible' });
  }
}

// Fecha y motivo que trae el botón de la app. Solo ordenan la búsqueda: las reglas de la agenda se aplican igual.
function sugeridoDe({ fecha, motivo, elegido }) {
  const d = /^20\d\d-\d\d-\d\d$/.test(fecha) ? Date.parse(`${fecha}T12:00:00-03:00`) : NaN;
  if (!(d > Date.now() - 864e5 && d < Date.now() + REGLAS.horizonteDias * 864e5)) return null;
  const m = Object.hasOwn(MOTIVOS, String(motivo)) ? motivo : '';
  return { desde: fecha, motivo: m, elegido: Boolean(elegido && m) };
}

async function opcionesMover(req, res) {
  try {
    res.setHeader('Cache-Control', 'no-store');
    if (!(await turnosOnlineActivos())) return res.status(200).json({ success: false, message: 'Para cambiar el turno escribinos por WhatsApp.' });
    if (frenar(ipDe(req), 'mover', 40, 10 * 60000)) return res.status(429).json({ success: false, message: 'Probá de nuevo en unos minutos.' });
    const turno = await turnoPorId(String(req.body.eventId || ''));
    if (!turno) return res.status(200).json({ success: false, message: 'No encontramos ese turno.' });
    if (!puedeCambiar(turno.inicio)) return res.status(200).json({ success: false, message: FALTA_POCO });
    const vistas = (Array.isArray(req.body.vistas) ? req.body.vistas : []).map(Number).filter(Number.isFinite).slice(0, 60);
    const opciones = await opcionesParaMover(turno, { franja: ['mañana', 'tarde'].includes(req.body.franja) ? req.body.franja : '', vistas });
    return res.status(200).json({ success: true, opciones: opciones.map((o) => ({ ...o, date: formatArgDay(new Date(o.ini)), time: formatArgTime(new Date(o.ini)) })) });
  } catch (err) {
    console.error(err);
    await avisarFallo({ endpoint: 'api/reservar.js', detalle: 'opciones para mover', error: err });
    return res.status(500).json({ success: false, message: 'No pudimos ver la agenda. Probá de nuevo o escribinos por WhatsApp.' });
  }
}
const FALTA_POCO = 'Falta menos de una hora para el turno: avisanos por WhatsApp y lo resolvemos.';

async function borrarEspejo(calendarId, eventId) {
  if (!eventId || process.env.AGENDA_ESPEJAR_CALENDAR === '0') return;
  try { await getCalendarClient().events.delete({ calendarId: resolverCalendarId(calendarId), eventId }); }
  catch (e) { console.error('No se pudo borrar espejo de Calendar:', e?.message || e); }
}

async function espejarEventoActualizado(turno, cambios) {
  if (process.env.AGENDA_ESPEJAR_CALENDAR === '0') return;
  try {
    const calendar = getCalendarClient();
    if (cambios.calendar_id && cambios.calendar_id !== turno.calendar_id && turno.id) {
      const requestBody = { id: String(turno.id).replace(/-/g, ''),
        summary: turno.paciente_nombre || '', location: turno.ubicacion || '', description: turno.description_original || '',
        start: { dateTime: cambios.inicio, timeZone: TIME_ZONE }, end: { dateTime: cambios.fin, timeZone: TIME_ZONE },
      };
      let nuevo;
      try { ({ data: nuevo } = await calendar.events.insert({ calendarId: cambios.calendar_id, requestBody })); }
      catch (e) { if (e?.code !== 409 && e?.response?.status !== 409) throw e; ({ data: nuevo } = await calendar.events.get({ calendarId: cambios.calendar_id, eventId: requestBody.id })); }
      await escribirAgendaRpc('consultorio_agenda_guardar_calendar_id', { id: turno.id, calendar_event_id: nuevo.id });
      if (turno.calendar_event_id) try { await calendar.events.delete({ calendarId: resolverCalendarId(turno.calendar_id), eventId: turno.calendar_event_id }); } catch { /* el evento nuevo ya quedó creado */ }
      return;
    }
    if (!turno.calendar_event_id) return;
    const requestBody = {};
    if (cambios.inicio) { requestBody.start = { dateTime: cambios.inicio, timeZone: TIME_ZONE }; requestBody.end = { dateTime: cambios.fin, timeZone: TIME_ZONE }; }
    if (typeof cambios.confirmado === 'boolean') {
      const { data } = await calendar.events.get({ calendarId: resolverCalendarId(turno.calendar_id), eventId: turno.calendar_event_id });
      requestBody.description = escribirConfirmado(data.description || '', cambios.confirmado);
    }
    if (Object.keys(requestBody).length) await calendar.events.patch({ calendarId: resolverCalendarId(turno.calendar_id), eventId: turno.calendar_event_id, requestBody });
  } catch (e) { console.error('No se pudo actualizar espejo de Calendar:', e?.message || e); }
}

// Email condicional (ver el pedido): si ya hay un email guardado de un turno
// anterior con el mismo DNI+teléfono, /turnos no vuelve a pedirlo. Búsqueda por
// texto (`q`) del DNI en los dos calendarios, sin límite de fecha (mismo criterio
// que resolverCodigoCorto), confirmando DNI Y teléfono exactos antes de devolver
// nada — `q` es difusa, podría traer falsos positivos.
async function buscarEmailGuardado(req, res) {
  try {
    const { dni, telefono } = req.body;
    const dniNorm = String(dni || '').replace(/\D/g, '');
    if (!dniNorm || /^(\d)\1*$/.test(dniNorm) || !telefono) return res.status(200).json({ email: null });

    if (agendaPrimariaActiva()) {
      const filas = await leerAgendaRpc('consultorio_agenda_buscar_por_dni', { p_dni: dniNorm }, { timeoutMs: 2200 });
      if (filas !== null) {
        const candidatos = Array.isArray(filas) ? filas : (filas?.turnos || []);
        const telNorm = normalizarComparacionTelefono(telefono);
        const turno = candidatos.find((t) => String(t.dni || '').replace(/\D/g, '') === dniNorm
          && normalizarComparacionTelefono(t.telefono || '') === telNorm && t.email);
        return res.status(200).json({ email: turno?.email || null });
      }
    }

    const calendar = getCalendarClient();
    const [principal, principalPuntos, sobreturnos] = await Promise.all([
      conReintentos(() => calendar.events.list({ calendarId: CALENDAR_ID, q: dniNorm, maxResults: 50, singleEvents: true })),
      conReintentos(() => calendar.events.list({ calendarId: CALENDAR_ID, q: formatearDniConPuntos(dniNorm), maxResults: 50, singleEvents: true })),
      conReintentos(() => calendar.events.list({ calendarId: SOBRETURNOS_CALENDAR_ID, q: dniNorm, maxResults: 50, singleEvents: true })),
    ]);
    const candidatos = [...(principal.data.items || []), ...(principalPuntos.data.items || []), ...(sobreturnos.data.items || [])];

    for (const ev of candidatos) {
      const desc = ev.description || '';
      if (extraerDni(desc).replace(/\D/g, '') !== dniNorm) continue;
      if (extraerTelefono(desc) !== telefono && normalizarComparacionTelefono(extraerTelefono(desc)) !== normalizarComparacionTelefono(telefono)) continue;
      const email = extraerEmail(desc);
      if (email) return res.status(200).json({ email });
    }
    res.status(200).json({ email: null });
  } catch (err) {
    console.error(err);
    res.status(200).json({ email: null }); // nunca bloquear el formulario de /turnos por esto
  }
}

// Últimos 10 dígitos, para que un teléfono guardado con o sin código de país siga
// matcheando (mismo criterio que normalizarTelefonoMapeo en lib/pacientesSheet.js).
function normalizarComparacionTelefono(tel) {
  return (tel || '').replace(/\D/g, '').slice(-10);
}

// Punto de entrada del QR del ticket térmico (ver gestion/index.html): dado un
// eventId, devuelve nombre/fecha/hora para que /turnos pueda mostrar "Tu turno" y
// habilitar Cambiar día y horario / Cancelar sin haber pasado por la reserva en esa
// misma carga de página. Mismo modelo de seguridad que mover/cancelar (conocer el
// id alcanza) — no expone teléfono ni nada más de la description.
async function obtenerPropio(req, res) {
  try {
    const { eventId, calendarId } = req.body;
    if (!eventId) {
      return res.status(200).json({ success: false, message: 'Falta el turno a consultar.' });
    }
    if (agendaPrimariaActiva()) {
      const resultado = await leerAgendaRpc('consultorio_agenda_por_id', { p_id: eventId }, { timeoutMs: 2200 });
      let ev = Array.isArray(resultado) ? resultado[0] : resultado;
      if (resultado !== null) {
        if (!ev || ev.estado === 'cancelado') return res.status(200).json({ success: false, message: 'No encontramos ese turno. Puede que ya haya sido cancelado.' });
        if (!ev.codigo_corto) {
          const actualizado = await escribirAgendaRpc('consultorio_agenda_asegurar_codigo', { id: eventId, codigo_corto: generarCodigoCorto() });
          ev = actualizado.turno || ev;
        }
        const start = new Date(ev.inicio);
        return res.status(200).json({ success: true, nombre: ev.paciente_nombre || '', date: formatArgDay(start), time: formatArgTime(start), confirmado: !!ev.confirmado,
          confirmacionSolicitada: !!ev.confirmacion_solicitada, codigoCorto: ev.codigo_corto || '', tipo: ev.tipo || 'turno', inicio: ev.inicio, fin: ev.fin,
          online: await turnosOnlineActivos().catch(() => false), puedeCambiar: puedeCambiar(ev.inicio) });
      }
      // Supabase no contestó: no es que el turno no exista (los id propios no están en Calendar).
      if (/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(String(eventId))) return res.status(503).json({ success: false, reintentar: true, message: 'No pudimos ver tu turno. Probá de nuevo en un momento.' });
    }
    const calendar = getCalendarClient();
    const { data: ev } = await conReintentos(() => calendar.events.get({ calendarId: resolverCalendarId(calendarId), eventId }));
    // Un turno recién cancelado no siempre tira error en events.get de entrada —
    // Google Calendar puede devolver el recurso igual con status: 'cancelled'
    // (tombstone) en vez de un 404 inmediato. Bug real encontrado probando el QR
    // de punta a punta: sin este chequeo, un turno ya cancelado seguía
    // mostrándose como válido (con botones de Cambiar/Cancelar de nuevo).
    if (ev.status === 'cancelled') {
      return res.status(200).json({ success: false, message: 'No encontramos ese turno. Puede que ya haya sido cancelado.' });
    }
    const { start } = eventBounds(ev);
    // Asegura el código corto acá también (turnos viejos, creados antes de este
    // cambio, podrían no tenerlo todavía) — así /turnos puede armar el link corto
    // para "Guardar acceso a mi turno" sin importar por dónde se llegó a esta pantalla.
    const codigoCorto = await asegurarCodigoCorto(calendar, resolverCalendarId(calendarId), eventId, ev.description || '');
    res.status(200).json({
      success: true,
      nombre: ev.summary || '',
      date: formatArgDay(start),
      time: formatArgTime(start),
      confirmado: extraerConfirmado(ev.description || ''),
      confirmacionSolicitada: extraerConfirmacionSolicitada(ev.description || ''),
      codigoCorto,
    });
  } catch (err) {
    // events.get tira si el turno ya no existe (cancelado, o id inválido/de otro
    // calendario) — se trata como "no encontrado" sin filtrar el motivo exacto.
    console.error(err);
    res.status(200).json({ success: false, message: 'No encontramos ese turno. Puede que ya haya sido cancelado.' });
  }
}

// Resuelve el link corto /t/CODIGO -> redirige (302) al link largo real
// (/turno?eventId=...&calendarId=...&tipo=...). Público, sin key: el código de 6
// caracteres cumple el mismo rol que el eventId largo (conocerlo alcanza), ver
// decisions.md sobre el modelo de seguridad de mover/cancelar/obtener/confirmar.
// Busca por texto (`q`) en los dos calendarios, sin límite de fecha — mismo criterio
// que telefonoDesdeTurnos en api/gestion/pacientes.js — y confirma el match EXACTO
// contra la description antes de redirigir, porque `q` es búsqueda difusa (podría
// devolver falsos positivos si el código apareciera suelto en otro campo).
async function resolverCodigoCorto(req, res) {
  const codigo = (req.query.codigo || '').toString().trim().toUpperCase();
  if (!codigo) return paginaLinkInvalido(res);

  try {
    if (agendaPrimariaActiva()) {
      const encontrado = await leerAgendaRpc('consultorio_agenda_por_codigo', { p_codigo: codigo }, { timeoutMs: 2200 });
      if (encontrado !== null) {
        const row = Array.isArray(encontrado) ? encontrado[0] : encontrado;
        if (!row) return paginaLinkInvalido(res);
        if (req.query.confirmar) {
          const ua = String(req.headers['user-agent'] || '');
          const esRobot = req.method === 'HEAD' || /bot|crawl|spider|preview|whatsapp|facebookexternalhit|slack|telegram|embedly|curl|wget|python|node-fetch/i.test(ua);
          const start = new Date(row.inicio);
          const detalle = `${row.paciente_nombre || 'tu turno'} — ${formatArgDay(start)} a las ${formatArgTime(start)}hs`;
          if (esRobot || esPrueba()) return paginaConfirmacion(res, { confirmado: false, detalle });
          const confirmado = await escribirAgendaRpc('consultorio_agenda_confirmar', { id: row.id, confirmado: true });
          await espejarEventoActualizado(confirmado.turno || row, { confirmado: true });
          await logActividad({ tipo: 'turno_confirmado', detalle: `${row.paciente_nombre || 'paciente'} — ${formatArgDay(start)} ${formatArgTime(start)}hs`, actor: 'paciente (link)' });
          return paginaConfirmacion(res, { confirmado: true, detalle });
        }
        if (req.query.ics) {
          res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
          res.setHeader('Content-Disposition', 'inline; filename="turno.ics"');
          res.setHeader('Cache-Control', 'no-store');
          return res.status(200).send(armarIcs({ ini: row.inicio, fin: row.fin, codigo: row.codigo_corto, sobre: row.tipo === 'sobreturno', base: `https://${req.headers.host}` }));
        }
        const params = new URLSearchParams({ eventId: row.id });
        if (row.tipo === 'sobreturno') params.set('tipo', 'sobreturno');
        return res.redirect(302, `/turno?${params.toString()}`);
      }
    }
    const calendar = getCalendarClient();
    const [principal, sobreturnos] = await Promise.all([
      conReintentos(() => calendar.events.list({ calendarId: CALENDAR_ID, q: codigo, maxResults: 50, singleEvents: true })),
      conReintentos(() => calendar.events.list({ calendarId: SOBRETURNOS_CALENDAR_ID, q: codigo, maxResults: 50, singleEvents: true })),
    ]);

    const candidatos = [
      ...(principal.data.items || []).map((ev) => ({ ev, calendarId: CALENDAR_ID })),
      ...(sobreturnos.data.items || []).map((ev) => ({ ev, calendarId: SOBRETURNOS_CALENDAR_ID })),
    ];
    const match = candidatos.find(({ ev }) => ev.status !== 'cancelled' && extraerCodigoCorto(ev.description) === codigo);
    if (!match) return paginaLinkInvalido(res);

    // Link de confirmación (/c/CODIGO): al abrirlo el turno queda confirmado, sin tocar
    // ningún botón. Los "robots" que arman la vista previa del link (WhatsApp, etc.) NO
    // confirman: solo ven una página neutra. Confirmar de nuevo no hace daño (idempotente).
    if (req.query.confirmar) {
      const ua = String(req.headers['user-agent'] || '');
      const esRobot = req.method === 'HEAD' || /bot|crawl|spider|preview|whatsapp|facebookexternalhit|slack|telegram|embedly|curl|wget|python|node-fetch/i.test(ua);
      const { start } = eventBounds(match.ev);
      const detalle = `${match.ev.summary || 'tu turno'} — ${formatArgDay(start)} a las ${formatArgTime(start)}hs`;
      if (esRobot) return paginaConfirmacion(res, { confirmado: false, detalle });
      if (!extraerConfirmado(match.ev.description)) {
        await conReintentos(() => calendar.events.patch({
          calendarId: match.calendarId, eventId: match.ev.id,
          requestBody: { description: escribirConfirmado(match.ev.description || '', true) },
        }));
        await logActividad({ tipo: 'turno_confirmado', detalle: `${match.ev.summary || 'paciente'} — ${formatArgDay(start)} ${formatArgTime(start)}hs`, actor: 'paciente (link)' });
        await espejarTurnosBestEffort();
      }
      // Botón "Revisar mis datos": lleva al mismo formulario del QR, con un acceso de 1 hora a
      // SU ficha. Solo si se la identifica sin dudas (DNI; o teléfono único si no hay DNI).
      let datos = '';
      try {
        const desc = match.ev.description || '';
        const fichaId = await rpcAdmin('consultorio_ficha_por_identidad', { p_dni: extraerDni(desc) || '', p_telefono: extraerTelefono(desc) || '' });
        if (typeof fichaId === 'string' && fichaId && process.env.GESTION_KEY) {
          datos = `/mis-datos/?t=${firmarToken({ fichaId, ttlMs: 3600 * 1000, secreto: secretoAutoficha(process.env.GESTION_KEY) })}`;
        }
      } catch { /* sin botón de datos, el turno igual quedó confirmado */ }
      return paginaConfirmacion(res, { confirmado: true, detalle, datos });
    }

    const params = new URLSearchParams({ eventId: match.ev.id });
    if (match.calendarId === SOBRETURNOS_CALENDAR_ID) {
      params.set('calendarId', match.calendarId);
      params.set('tipo', 'sobreturno');
    }
    res.redirect(302, `/turno?${params.toString()}`);
  } catch (err) {
    console.error(err);
    await avisarFallo({ endpoint: 'api/reservar.js', detalle: 'resolver código corto', error: err });
    paginaLinkInvalido(res);
  }
}

function escaparHtml(t) { return String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
// Identidad de las pantallas del paciente (assets/paciente.css), en línea para no depender de ningún archivo.
const ESTILO_PAGINA = `<meta name="theme-color" content="#F3F5F8"><style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #F3F5F8; color: #14243A; font: 400 16px/1.4 -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; letter-spacing: -.011em; -webkit-font-smoothing: antialiased; }
  main { width: min(400px, 100%); margin: 0 auto; padding: calc(12vh + env(safe-area-inset-top)) 16px 32px; }
  svg { display: block; width: 32px; height: 32px; margin: 0 0 8px -4px; color: #1C6B3C; }
  h1 { font-size: 26px; font-weight: 700; line-height: 1.12; letter-spacing: -.026em; text-wrap: balance; }
  p { margin-top: 6px; color: #56637A; } p b { font-weight: 500; color: #14243A; }
  a { display: flex; align-items: center; justify-content: center; min-height: 46px; border-radius: 12px; color: #1E3A5F; text-decoration: none; }
  a.btn { margin-top: 20px; background: #1E3A5F; color: #fff; font-weight: 600; } a.btn + a { margin-top: 4px; } p + a:not(.btn) { margin-top: 14px; justify-content: flex-start; }
  a:focus-visible { outline: 3px solid rgba(30,58,95,.45); outline-offset: 2px; }
</style>`;
function paginaConfirmacion(res, { confirmado, detalle, datos }) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  // "Nombre — 2026-12-28 a las 10:30hs" se muestra como "Nombre" y "Lunes 28 de diciembre, 10:30 hs".
  const [, nombre, fecha, hora] = String(detalle).match(/^(.*) — (\d{4}-\d{2}-\d{2}) a las (\d{1,2}:\d{2})hs$/s) || [];
  const dia = fecha ? new Intl.DateTimeFormat('es-AR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(`${fecha}T12:00:00Z`)).replace(',', '') : '';
  const linea = dia ? `<b>${escaparHtml(`${dia[0].toUpperCase()}${dia.slice(1)}, ${hora} hs`)}</b><br>${escaparHtml(nombre)}` : escaparHtml(detalle);
  res.status(200).send(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Confirmación de turno | Franco Vinzón Odontólogo</title>
<meta property="og:title" content="Confirmá tu turno"><meta property="og:description" content="Franco Vinzón Odontólogo">
${ESTILO_PAGINA}</head>
<body><main>
  ${confirmado ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>' : ''}
  <h1>${confirmado ? 'Turno confirmado' : 'Confirmá tu turno'}</h1>
  <p>${linea}</p>
  <p>${confirmado ? 'Gracias por avisar, te esperamos.' : 'Abrí este link desde tu celular para confirmarlo.'}</p>
  ${confirmado && datos ? `<a class="btn" href="${escaparHtml(datos)}">Revisar mis datos</a>` : ''}
  ${confirmado ? '<a href="https://wa.me/5403442457764">Cambiar o cancelar por WhatsApp</a>' : ''}
</main></body></html>`);
}

// Página simple (sin depender de ningún archivo estático) para un código corto
// inválido o vencido (turno cancelado, o alguien tipeó mal el link) — mismo número de
// WhatsApp del consultorio que usa el resto del sitio.
function paginaLinkInvalido(res) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.status(404).send(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Link no válido | Franco Vinzón Odontólogo</title>
${ESTILO_PAGINA}</head>
<body><main>
  <h1>Este link ya no sirve</h1>
  <p>Puede que el turno esté cancelado. Escribinos y te ayudamos.</p>
  <a class="btn" href="https://wa.me/5403442457764">Escribirnos por WhatsApp</a>
</main></body></html>`);
}

// Acción 'confirmar' — el paciente toca "Confirmo el turno" desde /turno (link que
// ahora también va en el mensaje de WhatsApp de recordatorio, ver gestion/index.html).
// Mismo modelo de seguridad que obtener/mover/cancelar: conocer el eventId alcanza, sin
// key. A propósito SIN ninguna restricción de fecha (a diferencia de una eventual
// restricción de "no tocar el mismo día" para mover/cancelar): confirmar asistencia el
// mismo día del turno sigue siendo útil, así que esta acción está disponible siempre.
async function confirmarPropio(req, res) {
  try {
    const { eventId, calendarId } = req.body;
    if (!eventId) {
      return res.status(200).json({ success: false, message: 'Falta el turno a confirmar.' });
    }
    if (esPrueba()) return res.status(200).json({ success: true, message: 'Confirmado (prueba: no se tocó la agenda).' });
    if (agendaPrimariaActiva()) {
      const r = await escribirAgendaRpc('consultorio_agenda_confirmar', { id: eventId, confirmado: true });
      if (!r.ok) return res.status(200).json({ success: false, message: 'No encontramos ese turno. Puede que ya haya sido cancelado.' });
      await espejarEventoActualizado(r.turno || { id: eventId }, { confirmado: true });
      return res.status(200).json({ success: true, message: '¡Turno confirmado! Gracias por avisarnos.' });
    }
    const calendar = getCalendarClient();
    const calId = resolverCalendarId(calendarId);
    const { data: ev } = await conReintentos(() => calendar.events.get({ calendarId: calId, eventId }));
    if (ev.status === 'cancelled') {
      return res.status(200).json({ success: false, message: 'No encontramos ese turno. Puede que ya haya sido cancelado.' });
    }
    const nuevaDescripcion = escribirConfirmado(ev.description || '', true);
    await conReintentos(() => calendar.events.patch({ calendarId: calId, eventId, requestBody: { description: nuevaDescripcion } }));
    const { start: fechaConfirmado } = eventBounds(ev);
    await logActividad({
      tipo: 'turno_confirmado',
      detalle: `${ev.summary || 'paciente'} — ${formatArgDay(fechaConfirmado)} ${formatArgTime(fechaConfirmado)}hs`,
      actor: 'paciente (/turno)',
    });
    await espejarTurnosBestEffort();
    res.status(200).json({ success: true, message: '¡Turno confirmado! Gracias por avisarnos.' });
  } catch (err) {
    console.error(err);
    await avisarFallo({ endpoint: 'api/reservar.js', detalle: 'confirmar turno (propio)', error: err });
    res.status(500).json({ success: false, message: 'No se pudo confirmar el turno. Probá de nuevo.' });
  }
}

async function cancelarPropio(req, res) {
  try {
    const { eventId, calendarId } = req.body;
    if (!eventId) {
      return res.status(200).json({ success: false, message: 'Falta el turno a cancelar.' });
    }
    if (agendaPrimariaActiva()) {
      const turno = await turnoPorId(eventId);
      if (turno && !puedeCambiar(turno.inicio)) return res.status(200).json({ success: false, message: FALTA_POCO });
      if (esPrueba()) return res.status(200).json({ success: true, message: 'Turno cancelado (prueba: no se tocó la agenda).' });
      const r = await escribirAgendaRpc('consultorio_agenda_cancelar', { id: eventId });
      if (!r.ok) return res.status(200).json({ success: false, message: 'No encontramos ese turno. Puede que ya haya sido cancelado.' });
      await borrarEspejo(r.calendar_id, r.calendar_event_id);
      await logActividad({ tipo: 'turno_cancelado', detalle: turno ? `${turno.paciente_nombre || 'paciente'} — ${formatArgDay(new Date(turno.inicio))} ${formatArgTime(new Date(turno.inicio))}hs` : eventId, actor: 'paciente (/turno)' });
      return res.status(200).json({ success: true, message: 'Turno cancelado.' });
    }
    const calendar = getCalendarClient();
    const calId = resolverCalendarId(calendarId);
    let detalleLegible = eventId;
    try {
      const { data: ev } = await conReintentos(() => calendar.events.get({ calendarId: calId, eventId }));
      const { start } = eventBounds(ev);
      detalleLegible = `${ev.summary || 'paciente'} — ${formatArgDay(start)} ${formatArgTime(start)}hs`;
    } catch { /* eventId pelado como último recurso, no bloquea la cancelación */ }

    await conReintentos(() => calendar.events.delete({ calendarId: calId, eventId }));
    await logActividad({ tipo: 'turno_cancelado', detalle: detalleLegible, actor: 'paciente (/turno)' });
    await espejarTurnosBestEffort();
    res.status(200).json({ success: true, message: 'Turno cancelado.' });
  } catch (err) {
    console.error(err);
    await avisarFallo({ endpoint: 'api/reservar.js', detalle: 'cancelar turno (propio)', error: err });
    res.status(500).json({ success: false, message: 'No se pudo cancelar el turno. Probá de nuevo.' });
  }
}

async function moverPropio(req, res) {
  try {
    const { eventId, date, time, calendarId } = req.body;
    if (!eventId || !date || !time) {
      return res.status(200).json({ success: false, message: 'Faltan datos para reprogramar.' });
    }

    if (agendaPrimariaActiva()) {
      const { slotMinutes } = await obtenerHorariosConfig();
      const inicio = toArgDate(date, time);
      const turno = await turnoPorId(eventId);
      if (!turno) return res.status(200).json({ success: false, message: 'No encontramos ese turno. Puede que ya haya sido cancelado.' });
      if (!(await turnosOnlineActivos())) return res.status(200).json({ success: false, message: 'Para cambiar el turno escribinos por WhatsApp.' });
      // Reintento tras perder la respuesta: ya quedó en ese horario.
      if (new Date(turno.inicio).getTime() === inicio.getTime() && turno.tipo !== 'sobreturno') return res.status(200).json({ success: true, message: `Turno reprogramado para el ${date} a las ${time} hs (hora Argentina).`, eventId: turno.id || eventId, codigoCorto: turno.codigo_corto || '' });
      if (!puedeCambiar(turno.inicio)) return res.status(200).json({ success: false, message: FALTA_POCO });
      if (!(await sePuedeMoverA(turno, inicio.getTime(), inicio.getTime() + slotMinutes * 60000))) return res.status(200).json({ success: false, message: 'Justo se ocupó ese horario. Elegí otro disponible.' });
      if (esPrueba()) return res.status(200).json({ success: true, prueba: true, message: 'Turno cambiado (prueba: no se tocó la agenda).', eventId, codigoCorto: turno.codigo_corto || '' });
      const r = await escribirAgendaRpc('consultorio_agenda_mover', { id: eventId, inicio: inicio.toISOString(), fin: new Date(inicio.getTime() + slotMinutes * 60000).toISOString(), calendar_id: CALENDAR_ID });
      if (!r.ok) return res.status(200).json({ success: false, message: 'Justo se ocupó ese horario. Elegí otro disponible.' });
      const turnoActualizado = r.turno || { id: eventId };
      if (r.calendar_anterior) turnoActualizado.calendar_id = r.calendar_anterior;
      if (r.calendar_event_id_anterior !== undefined) turnoActualizado.calendar_event_id = r.calendar_event_id_anterior;
      await espejarEventoActualizado(turnoActualizado, { inicio: inicio.toISOString(), fin: new Date(inicio.getTime() + slotMinutes * 60000).toISOString(), calendar_id: CALENDAR_ID });
      await logActividad({ tipo: 'turno_reprogramado', detalle: `${turno.paciente_nombre || 'paciente'} — pasó a ${date} ${time}hs`, actor: 'paciente (/turno)' });
      return res.status(200).json({ success: true, message: `Turno reprogramado para el ${date} a las ${time} hs (hora Argentina).`, eventId: r.id || eventId, codigoCorto: r.codigo_corto || '' });
    }

    const calendar = getCalendarClient();
    const origenSobreturno = calendarId === SOBRETURNOS_CALENDAR_ID;
    const newStart = toArgDate(date, time);
    const newEnd = new Date(newStart.getTime() + SLOT_MINUTES * 60000);

    // El horario elegido siempre es del calendario principal (30 min) — tanto para
    // reprogramar un turno común como para convertir un sobreturno en uno — así que
    // el chequeo de solapamiento es siempre contra CALENDAR_ID.
    const { data: existing } = await conReintentos(() => calendar.events.list({
      calendarId: CALENDAR_ID,
      timeMin: newStart.toISOString(),
      timeMax: newEnd.toISOString(),
      singleEvents: true,
    }));

    const overlapping = (existing.items || []).some((ev) => {
      if (ev.id === eventId) return false;
      const { start: evStart, end: evEnd } = eventBounds(ev);
      return newStart < evEnd && newEnd > evStart;
    });

    if (overlapping) {
      return res.status(200).json({ success: false, message: 'Justo se ocupó ese horario. Elegí otro disponible.' });
    }

    if (origenSobreturno) {
      // Convertir sobreturno -> turno común: el paciente eligió un horario del
      // calendario normal (30 min) desde /turno, que no tiene selector de horarios
      // de sobreturno (15 min) — no alcanza con mover fecha/hora, hay que recrear
      // el evento en el otro calendario con la duración correcta. Se crea primero
      // el turno nuevo y recién si sale bien se borra el sobreturno viejo, para no
      // perder el turno si algo falla en el medio (ver decisions.md).
      const { data: original } = await conReintentos(() => calendar.events.get({ calendarId: SOBRETURNOS_CALENDAR_ID, eventId }));
      if (original.status === 'cancelled') {
        return res.status(200).json({ success: false, message: 'No encontramos ese turno. Puede que ya haya sido cancelado.' });
      }

      const partes = (original.summary || '').trim().split(/\s+/);
      const nombre = partes.shift() || '';
      const apellido = partes.join(' ');

      const resultado = await crearTurno(calendar, {
        date,
        time,
        nombre,
        apellido,
        telefono: extraerTelefono(original.description || ''),
        motivo: extraerMotivo(original.description || ''),
        esNuevo: extraerEsNuevoPaciente(original.description || ''),
        origen: 'conversion-sobreturno',
      });
      if (!resultado.success) return res.status(200).json(resultado);

      await conReintentos(() => calendar.events.delete({ calendarId: SOBRETURNOS_CALENDAR_ID, eventId }));
      await logActividad({
        tipo: 'turno_reprogramado',
        detalle: `${original.summary || 'paciente'} — pasó a ${date} ${time}hs`,
        actor: 'paciente (/turno)',
      });

      await espejarTurnosBestEffort();
      return res.status(200).json({
        success: true,
        message: `Turno reprogramado para el ${date} a las ${time} hs (hora Argentina).`,
        eventId: resultado.eventId,
        calendarId: CALENDAR_ID,
        codigoCorto: resultado.codigoCorto,
      });
    }

    // Se asegura el código corto antes de reprogramar (un turno viejo podría no
    // tenerlo todavía) — para turnos que ya lo tienen esto es solo una lectura, no
    // agrega ninguna escritura de más. Ver asegurarCodigoCorto en lib/googleCalendar.js.
    const { data: original } = await conReintentos(() => calendar.events.get({ calendarId: CALENDAR_ID, eventId }));
    const codigoCorto = await asegurarCodigoCorto(calendar, CALENDAR_ID, eventId, original.description || '');

    await conReintentos(() => calendar.events.patch({
      calendarId: CALENDAR_ID,
      eventId,
      requestBody: {
        start: { dateTime: newStart.toISOString(), timeZone: TIME_ZONE },
        end: { dateTime: newEnd.toISOString(), timeZone: TIME_ZONE },
      },
    }));

    await logActividad({
      tipo: 'turno_reprogramado',
      detalle: `${original.summary || 'paciente'} — pasó a ${date} ${time}hs`,
      actor: 'paciente (/turno)',
    });

    await espejarTurnosBestEffort();
    res.status(200).json({
      success: true,
      message: `Turno reprogramado para el ${date} a las ${time} hs (hora Argentina).`,
      eventId,
      calendarId: CALENDAR_ID,
      codigoCorto,
    });
  } catch (err) {
    console.error(err);
    await avisarFallo({ endpoint: 'api/reservar.js', detalle: 'mover turno (propio)', error: err });
    res.status(500).json({ success: false, message: 'No se pudo reprogramar el turno. Probá de nuevo.' });
  }
}
