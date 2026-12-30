import '../../lib/guardiaSupabase.js';
import {
  getCalendarClient, CALENDAR_ID, SOBRETURNOS_CALENDAR_ID, CLINIC_ADDRESS, TIME_ZONE,
  toArgDate, eventBounds, isValidGestionKey, telefonoParaWhatsApp,
  generarCodigoCorto, extraerCodigoCorto,
} from '../../lib/googleCalendar.js';
import { avisarFallo } from '../../lib/alertas.js';
import { formatearDniConPuntos } from '../../lib/dni.js';
import { conReintentos } from '../../lib/retry.js';
import { aTituloCase } from '../../lib/pacientesSheet.js';
import { obtenerHorariosConfig, logActividad } from '../../lib/adminConfig.js';
import { upsertPacienteConsolidado } from '../../lib/pacientesConsolidados.js';
// Confirmación automática por movimientos (2026-08-25): si este paciente ya tiene un
// movimiento en la ficha con la fecha del turno (turno creado DESPUÉS del movimiento),
// el turno nuevo queda confirmado. Best-effort, nunca bloquea el alta.
import { confirmarTurnoPuntualSiMovimiento } from '../../lib/confirmarTurnosPorMovimiento.js';
import { espejarTurnosBestEffort } from '../../lib/espejoTurnos.js';
import { agendaPrimariaActiva, escribirAgendaRpc } from '../../lib/agendaSupabase.js';
import { conFreno } from '../../lib/frenoClaves.js';

export default conFreno(handler);
async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, message: 'Método no permitido.' });
  }

  const { key, date, time, nombre, apellido, telefono, dni, email, motivo, sobreturno, esNuevo } = req.body;

  if (!isValidGestionKey(key)) {
    return res.status(401).json({ success: false, message: 'No autorizado.' });
  }

  // Teléfono OPCIONAL (pedido 2026-08-25, sistema centralizado de pacientes): Ayelen puede
  // cargar el turno aunque falte el teléfono (o el DNI o el email) — los datos se
  // completan después desde el perfil del paciente o con la tarea "Agregar teléfono" del
  // sidebar. Solo si se TIPEA un teléfono, tiene que ser válido (no se aceptan errores).
  let telNormalizado = null;
  if (telefono && String(telefono).trim()) {
    telNormalizado = telefonoParaWhatsApp(telefono);
    if (!telNormalizado) {
      return res.status(200).json({ success: false, message: 'Ese teléfono no parece válido. Revisalo e intentá de nuevo.' });
    }
  }

  try {
    const { slotMinutes, sobreturnoMinutes } = await obtenerHorariosConfig();
    const calendarId = sobreturno ? SOBRETURNOS_CALENDAR_ID : CALENDAR_ID;
    const duration = sobreturno ? sobreturnoMinutes : slotMinutes;

    const start = toArgDate(date, time);
    const end = new Date(start.getTime() + duration * 60000);

    if (agendaPrimariaActiva()) {
      const title = `${aTituloCase(nombre)} ${aTituloCase(apellido) || ''}`.trim();
      const codigoCorto = generarCodigoCorto();
      const description = `Teléfono: ${telNormalizado || '-'}\n${telNormalizado ? 'Teléfono verificado: Sí\n' : ''}DNI: ${formatearDniConPuntos(dni) || '-'}\nEmail: ${email || '-'}\nMotivo: ${motivo || '-'}\nPaciente nuevo: ${esNuevo ? 'Sí' : 'No'}\nCódigo corto: ${codigoCorto}\nCargado manualmente desde el panel de gestión.`;
      const r = await escribirAgendaRpc('consultorio_agenda_crear_turno', { inicio: start.toISOString(), fin: end.toISOString(), tipo: sobreturno ? 'sobreturno' : 'turno', paciente_nombre: title,
        dni: String(dni || '').replace(/\D/g, ''), telefono: telNormalizado, email: email || '', motivo: motivo || '', paciente_nuevo: !!esNuevo, telefono_verificado: !!telNormalizado,
        confirmado: false, confirmacion_solicitada: false, codigo_corto: codigoCorto, ubicacion: 'Ameghino 410, E3260 Concepción del Uruguay, Entre Ríos, Argentina',
        description_original: description, calendar_id: calendarId });
      if (!r.ok) return res.status(200).json({ success: false, message: 'Ese horario ya está ocupado en ese calendario.' });
      await logActividad({ tipo: sobreturno ? 'sobreturno_creado' : 'turno_creado', detalle: `${title} — ${date} ${time}`, actor: 'gestión (Ayelen)' });
      if (!r.repetido) await espejarNuevo(r.id, { title, description, start, end, calendarId });
      return res.status(200).json({ success: true, message: `${sobreturno ? 'Sobreturno' : 'Turno'} cargado para el ${date} a las ${time} hs.`, eventId: r.id, calendarId, codigoCorto });
    }

    const calendar = getCalendarClient();
    const title = `${aTituloCase(nombre)} ${aTituloCase(apellido) || ''}`.trim();

    const { data: existing } = await conReintentos(() => calendar.events.list({
      calendarId,
      timeMin: start.toISOString(),
      timeMax: end.toISOString(),
      singleEvents: true,
    }));

    // Idempotencia ante reintentos — mismo criterio que crearTurno() en
    // lib/googleCalendar.js: si ya existe un evento del mismo paciente superpuesto acá,
    // no duplicar ni mostrar "ocupado", devolver éxito con ese evento ya existente.
    const propio = (existing.items || []).find((ev) => {
      const { start: evStart, end: evEnd } = eventBounds(ev);
      return start < evEnd && end > evStart && (ev.summary || '').trim() === title;
    });
    if (propio) {
      return res.status(200).json({
        success: true,
        message: `${sobreturno ? 'Sobreturno' : 'Turno'} cargado para el ${date} a las ${time} hs.`,
        eventId: propio.id,
        calendarId,
        codigoCorto: extraerCodigoCorto(propio.description),
      });
    }

    const stillFree = !(existing.items || []).some((ev) => {
      const { start: evStart, end: evEnd } = eventBounds(ev);
      return start < evEnd && end > evStart;
    });

    if (!stillFree) {
      return res.status(200).json({
        success: false,
        message: 'Ese horario ya está ocupado en ese calendario.',
      });
    }

    const codigoCorto = generarCodigoCorto();
    const description =
      `Teléfono: ${telNormalizado || '-'}\n` +
      (telNormalizado ? 'Teléfono verificado: Sí\n' : '') +
      `DNI: ${formatearDniConPuntos(dni) || '-'}\n` +
      `Email: ${email || '-'}\n` +
      `Motivo: ${motivo}\n` +
      `Paciente nuevo: ${esNuevo ? 'Sí' : 'No'}\n` +
      `Código corto: ${codigoCorto}\n` +
      'Cargado manualmente desde el panel de gestión.';

    const { data: created } = await conReintentos(() => calendar.events.insert({
      calendarId,
      requestBody: {
        summary: title,
        location: CLINIC_ADDRESS,
        description,
        start: { dateTime: start.toISOString(), timeZone: TIME_ZONE },
        end: { dateTime: end.toISOString(), timeZone: TIME_ZONE },
      },
    }));

    await logActividad({
      tipo: sobreturno ? 'sobreturno_creado' : 'turno_creado',
      detalle: `${title} — ${date} ${time}`,
      actor: 'gestión (Ayelen)',
    });

    // Best-effort, ver lib/pacientesConsolidados.js — registro central de pacientes: el
    // DNI es el identificador principal; si ya hay ficha con este DNI/teléfono esos datos
    // ganan solos (no hace falta chequearlo acá), y no bloquea la respuesta si la
    // planilla falla. Un turno sin teléfono ni DNI crea igual la fila con nombre (se
    // completa después).
    await upsertPacienteConsolidado({ telefono: telNormalizado || '', nombre: aTituloCase(nombre), apellido: aTituloCase(apellido), dni, email, origen: 'turno' });

    // Confirmación automática: si el paciente ya tiene movimiento con esa fecha en su
    // ficha, el turno recién creado queda confirmado (Q13 — el orden no importa).
    if (date) {
      await confirmarTurnoPuntualSiMovimiento({
        eventId: created.id, calendarId,
        nombre: aTituloCase(nombre), apellido: aTituloCase(apellido || ''),
        dni: dni || '', telefono: telNormalizado || '',
        fechaISO: date,
      }).catch(() => {});
    }
    await espejarTurnosBestEffort();
    res.status(200).json({
      success: true,
      message: `${sobreturno ? 'Sobreturno' : 'Turno'} cargado para el ${date} a las ${time} hs.`,
      eventId: created.id,
      calendarId,
      codigoCorto,
    });
  } catch (err) {
    console.error(err);
    await avisarFallo({ endpoint: 'api/gestion/crear-turno.js', detalle: sobreturno ? 'sobreturno' : 'turno', error: err });
    res.status(500).json({ success: false, message: 'Error al cargar el turno.' });
  }
}

async function espejarNuevo(id, t) {
  if (process.env.AGENDA_ESPEJAR_CALENDAR === '0') return;
  try {
    const cal = getCalendarClient();
    const requestBody = { id: String(id).replace(/-/g, ''), summary: t.title, description: t.description,
      location: 'Ameghino 410, E3260 Concepción del Uruguay, Entre Ríos, Argentina', start: { dateTime: t.start.toISOString(), timeZone: TIME_ZONE }, end: { dateTime: t.end.toISOString(), timeZone: TIME_ZONE } };
    let data;
    try { ({ data } = await cal.events.insert({ calendarId: t.calendarId, requestBody })); }
    catch (e) { if (e?.code !== 409 && e?.response?.status !== 409) throw e; ({ data } = await cal.events.get({ calendarId: t.calendarId, eventId: requestBody.id })); }
    await escribirAgendaRpc('consultorio_agenda_guardar_calendar_id', { id, calendar_event_id: data.id });
  } catch (e) { console.error('No se pudo espejar turno en Calendar:', e?.message || e); }
}
