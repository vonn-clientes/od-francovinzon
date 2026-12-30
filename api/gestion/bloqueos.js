import '../../lib/guardiaSupabase.js';
import {
  getCalendarClient, CALENDAR_ID, BLOCK_MARKER, FERIADO_ATENDIDO_MARKER, TIME_ZONE, pad2, toArgDate, eventBounds, isValidGestionKey,
} from '../../lib/googleCalendar.js';
import { avisarFallo } from '../../lib/alertas.js';
import { espejarTurnosBestEffort } from '../../lib/espejoTurnos.js';
import { agendaPrimariaActiva, escribirAgendaRpc, eventosAgenda } from '../../lib/agendaSupabase.js';
import { conFreno } from '../../lib/frenoClaves.js';

// La base responde "ok, sin id" cuando ya había algún bloqueo en ese rango, aunque cubra solo una parte
// (y entonces no bloquea nada más). Solo está hecho si uno de los que había lo cubre entero.
async function yaCubierto(start, end) {
  const evs = await eventosAgenda(start.toISOString(), end.toISOString());
  return (evs || []).some((e) => e.__tipo === 'bloqueo' && eventBounds(e).start <= start && eventBounds(e).end >= end);
}

function nextDayStr(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + 1));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

// Bloquear/desbloquear un día completo y bloquear un horario puntual comparten ruta
// (distinguidos por `modo`) para no pasarnos del límite de funciones serverless del
// plan gratuito de Vercel (fusiona lo que antes eran bloqueo-dia.js + bloquear-horario.js).
export default conFreno(handler);
async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, message: 'Método no permitido.' });
  }

  const { key, date, motivo, accion, horaInicio, horaFin, modo, id } = req.body;

  if (!isValidGestionKey(key)) {
    return res.status(401).json({ success: false, message: 'No autorizado.' });
  }

  try {
    // Un horario puntual (la fila bloqueada de la agenda), por su id.
    if (accion === 'desbloquear-horario') {
      if (!id) return res.status(400).json({ success: false, message: 'Falta el bloqueo.' });
      if (agendaPrimariaActiva()) {
        const r = await escribirAgendaRpc('consultorio_agenda_borrar_bloqueo', { id, clase: 'bloqueo' });
        if (!r.ok) return res.status(200).json({ success: false, message: 'Ese horario ya no estaba bloqueado.' });
        await borrarEspejos(r.eventos || []);
      } else {
        await getCalendarClient().events.delete({ calendarId: CALENDAR_ID, eventId: id });
        await espejarTurnosBestEffort();
      }
      return res.status(200).json({ success: true, message: 'Horario desbloqueado.' });
    }
    if (agendaPrimariaActiva()) {
      if (modo === 'horario') {
        const start = toArgDate(date, horaInicio), end = toArgDate(date, horaFin);
        if (!(end > start)) return res.status(200).json({ success: false, message: 'La hora de fin tiene que ser posterior a la de inicio.' });
        const r = await escribirAgendaRpc('consultorio_agenda_crear_bloqueo', { inicio: start.toISOString(), fin: end.toISOString(), dia_completo: false, clase: 'bloqueo', motivo: motivo || '', calendar_id: 'odontologofrancovinzon@gmail.com' });
        if (!r.ok) return res.status(200).json({ success: false, message: r.error === 'hay_turnos' ? 'No se bloqueó: hay turnos en ese horario. Movelos o cancelalos primero.' : 'No se pudo bloquear ese horario.' });
        if (!r.id && !(await yaCubierto(start, end))) return res.status(200).json({ success: false, message: 'No se bloqueó: una parte de ese horario ya está bloqueada. Bloqueá solo lo que falta.' });
        await espejarBloqueo(r.id, { date, horaInicio, horaFin, motivo, day: false });
        return res.status(200).json({ success: true, message: `Bloqueado de ${horaInicio} a ${horaFin} el ${date}.` });
      }
      if (accion === 'desbloquear' || accion === 'desmarcar-feriado-atendido') {
        const clase = accion === 'desbloquear' ? 'bloqueo' : 'feriado_atendido';
        const r = await escribirAgendaRpc('consultorio_agenda_borrar_bloqueo', { fecha: date, clase });
        if (!r.ok) return res.status(200).json({ success: false, message: accion === 'desbloquear' ? 'Ese día no está bloqueado.' : 'Ese feriado no está marcado como atendido.' });
        await borrarEspejos(r.eventos || []);
        return res.status(200).json({ success: true, message: accion === 'desbloquear' ? `Día ${date} desbloqueado.` : `Feriado del ${date} desmarcado.` });
      }
      if (accion === 'marcar-feriado-atendido') {
        const r = await escribirAgendaRpc('consultorio_agenda_crear_bloqueo', { inicio: toArgDate(date, '00:00').toISOString(), fin: toArgDate(nextDayStr(date), '00:00').toISOString(), dia_completo: true, clase: 'feriado_atendido', motivo: 'FERIADO_ATENDIDO', calendar_id: 'odontologofrancovinzon@gmail.com' });
        if (r.ok) await espejarBloqueo(r.id, { date, motivo: 'FERIADO_ATENDIDO', day: true, feriado: true });
        return res.status(200).json(r.ok ? { success: true, message: `Feriado del ${date} marcado como atendido.` } : { success: false, message: 'No se pudo marcar el feriado.' });
      }
      const desde = toArgDate(date, '00:00'), hasta = toArgDate(nextDayStr(date), '00:00');
      const r = await escribirAgendaRpc('consultorio_agenda_crear_bloqueo', { inicio: desde.toISOString(), fin: hasta.toISOString(), dia_completo: true, clase: 'bloqueo', motivo: motivo || '', calendar_id: 'odontologofrancovinzon@gmail.com' });
      if (!r.ok) return res.status(200).json({ success: false, message: r.error === 'hay_turnos' ? 'No se bloqueó: ese día tiene turnos. Movelos o cancelalos primero.' : 'No se pudo bloquear el día.' });
      if (!r.id && !(await yaCubierto(desde, hasta))) return res.status(200).json({ success: false, message: 'No se bloqueó: ese día ya tiene un horario bloqueado. Bloqueá el resto con "Bloquear horario".' });
      await espejarBloqueo(r.id, { date, motivo, day: true });
      return res.status(200).json({ success: true, message: `Día ${date} bloqueado.` });
    }
    const calendar = getCalendarClient();

    if (modo === 'horario') return await bloquearHorario(calendar, req, res);

    if (accion === 'desbloquear') {
      const dayStart = toArgDate(date, '00:00');
      const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60000);

      const { data } = await calendar.events.list({
        calendarId: CALENDAR_ID,
        timeMin: dayStart.toISOString(),
        timeMax: dayEnd.toISOString(),
        singleEvents: true,
      });

      const bloqueos = (data.items || []).filter(
        (ev) => !ev.start.dateTime && (ev.description || '').includes(BLOCK_MARKER)
      );

      if (bloqueos.length === 0) {
        return res.status(200).json({ success: false, message: 'Ese día no está bloqueado.' });
      }

      await Promise.all(
        bloqueos.map((ev) => calendar.events.delete({ calendarId: CALENDAR_ID, eventId: ev.id }))
      );

      await espejarTurnosBestEffort();

      return res.status(200).json({ success: true, message: `Día ${date} desbloqueado.` });
    }

    // Marcador de "feriado que se atiende" (feature 2026-08-24 — ver lib/feriados.js):
    // la tarea "¿Se atiende este día?" escribe esto cuando la secretaria dice que SÍ se
    // atiende, para no volver a preguntar. Mismo patrón de evento marcador que el
    // bloqueo (BLOCK_MARKER), sin base de datos propia. Idempotente: si ya existe el
    // marcador, no duplica.
    if (accion === 'marcar-feriado-atendido') {
      const dayStart = toArgDate(date, '00:00');
      const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60000);
      const { data } = await calendar.events.list({
        calendarId: CALENDAR_ID,
        timeMin: dayStart.toISOString(),
        timeMax: dayEnd.toISOString(),
        singleEvents: true,
      });
      const yaMarcado = (data.items || []).some(
        (ev) => !ev.start.dateTime && (ev.description || '').includes(FERIADO_ATENDIDO_MARKER)
      );
      if (yaMarcado) {
        await espejarTurnosBestEffort();
        return res.status(200).json({ success: true, message: `Feriado del ${date} marcado como atendido.` });
      }
      await calendar.events.insert({
        calendarId: CALENDAR_ID,
        requestBody: {
          summary: 'Feriado atendido',
          description: FERIADO_ATENDIDO_MARKER,
          start: { date },
          end: { date: nextDayStr(date) },
        },
      });
      await espejarTurnosBestEffort();
      return res.status(200).json({ success: true, message: `Feriado del ${date} marcado como atendido.` });
    }

    // Quitar el marcador (la secretaria se equivocó, o cambió de idea).
    if (accion === 'desmarcar-feriado-atendido') {
      const dayStart = toArgDate(date, '00:00');
      const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60000);
      const { data } = await calendar.events.list({
        calendarId: CALENDAR_ID,
        timeMin: dayStart.toISOString(),
        timeMax: dayEnd.toISOString(),
        singleEvents: true,
      });
      const marcadores = (data.items || []).filter(
        (ev) => !ev.start.dateTime && (ev.description || '').includes(FERIADO_ATENDIDO_MARKER)
      );
      if (marcadores.length === 0) {
        return res.status(200).json({ success: false, message: 'Ese feriado no está marcado como atendido.' });
      }
      await Promise.all(
        marcadores.map((ev) => calendar.events.delete({ calendarId: CALENDAR_ID, eventId: ev.id }))
      );
      await espejarTurnosBestEffort();
      return res.status(200).json({ success: true, message: `Feriado del ${date} desmarcado.` });
    }

    await calendar.events.insert({
      calendarId: CALENDAR_ID,
      requestBody: {
        summary: motivo ? `No atiende - ${motivo}` : 'No atiende',
        description: BLOCK_MARKER,
        start: { date },
        end: { date: nextDayStr(date) },
      },
    });

    await espejarTurnosBestEffort();

    res.status(200).json({ success: true, message: `Día ${date} bloqueado.` });
  } catch (err) {
    console.error(err);
    await avisarFallo({ endpoint: 'api/gestion/bloqueos.js', detalle: modo === 'horario' ? 'horario' : accion, error: err });
    res.status(500).json({ success: false, message: 'Error al procesar el bloqueo.' });
  }
}

async function espejarBloqueo(id, b) {
  if (!id || process.env.AGENDA_ESPEJAR_CALENDAR === '0') return;
  try {
    const cal = getCalendarClient();
    const requestBody = { summary: b.feriado ? 'Feriado atendido' : b.motivo ? `No atiende - ${b.motivo}` : 'No atiende', description: b.feriado ? FERIADO_ATENDIDO_MARKER : BLOCK_MARKER };
    if (b.day) { requestBody.start = { date: b.date }; requestBody.end = { date: nextDayStr(b.date) }; }
    else { const start = toArgDate(b.date, b.horaInicio), end = toArgDate(b.date, b.horaFin); requestBody.start = { dateTime: start.toISOString(), timeZone: TIME_ZONE }; requestBody.end = { dateTime: end.toISOString(), timeZone: TIME_ZONE }; }
    const { data } = await cal.events.insert({ calendarId: CALENDAR_ID, requestBody });
    await escribirAgendaRpc('consultorio_agenda_guardar_bloqueo_calendar_id', { id, calendar_event_id: data.id });
  } catch (e) { console.error('No se pudo espejar bloqueo en Calendar:', e?.message || e); }
}

async function borrarEspejos(eventos) {
  if (process.env.AGENDA_ESPEJAR_CALENDAR === '0' || !eventos.length) return;
  try { const cal = getCalendarClient(); await Promise.all(eventos.filter((e) => e.calendar_event_id).map((e) => cal.events.delete({ calendarId: e.calendar_id, eventId: e.calendar_event_id }))); }
  catch (e) { console.error('No se pudieron borrar espejos de bloqueos:', e?.message || e); }
}

async function bloquearHorario(calendar, req, res) {
  const { date, horaInicio, horaFin, motivo } = req.body;
  const start = toArgDate(date, horaInicio);
  const end = toArgDate(date, horaFin);

  if (!(end > start)) {
    return res.status(200).json({
      success: false,
      message: 'La hora de fin tiene que ser posterior a la de inicio.',
    });
  }

  await calendar.events.insert({
    calendarId: CALENDAR_ID,
    requestBody: {
      summary: motivo ? `No atiende - ${motivo}` : 'No atiende',
      description: BLOCK_MARKER,
      start: { dateTime: start.toISOString(), timeZone: TIME_ZONE },
      end: { dateTime: end.toISOString(), timeZone: TIME_ZONE },
    },
  });

  await espejarTurnosBestEffort();
  res.status(200).json({
    success: true,
    message: `Bloqueado de ${horaInicio} a ${horaFin} el ${date}.`,
  });
}
