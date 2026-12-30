import '../../lib/guardiaSupabase.js';
import {
  getCalendarClient, TIME_ZONE, toArgDate, eventBounds, isValidGestionKey, escribirConfirmado,
  escribirConfirmacionSolicitada, asegurarCodigoCorto, formatArgDay, formatArgTime, extraerTelefono, extraerDni,
  generarCodigoCorto,
} from '../../lib/googleCalendar.js';
import { avisarFallo } from '../../lib/alertas.js';
import { espejarTurnosBestEffort } from '../../lib/espejoTurnos.js';
import { aTituloCase } from '../../lib/pacientesSheet.js';
import { logActividad } from '../../lib/adminConfig.js';
import { upsertPacienteConsolidado } from '../../lib/pacientesConsolidados.js';
// Confirmación automática por movimientos (2026-08-25): si al MOVER un turno a un día
// que ya tiene movimiento en la ficha de ese paciente, queda confirmado (Q13). Best-effort.
import { confirmarTurnoPuntualSiMovimiento } from '../../lib/confirmarTurnosPorMovimiento.js';
import { agendaPrimariaActiva, escribirAgendaRpc, leerAgendaRpc } from '../../lib/agendaSupabase.js';
import { conFreno } from '../../lib/frenoClaves.js';

const cuandoEra = (inicio) => `${formatArgDay(new Date(inicio))} ${formatArgTime(new Date(inicio))}hs`;

// Mover y cancelar un turno/sobreturno comparten ruta (distinguidos por "accion")
// para no pasarnos del límite de funciones serverless del plan gratuito de Vercel.
export default conFreno(handler);
async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, message: 'Método no permitido.' });
  }

  const { key, eventId, calendarId, accion } = req.body;

  if (!isValidGestionKey(key)) {
    return res.status(401).json({ success: false, message: 'No autorizado.' });
  }

  try {
    if (agendaPrimariaActiva()) {
      if (accion === 'cancelar') {
        // A la vez se lee quién era y cuándo, para que la actividad se entienda (si falla, no frena la cancelación).
        const [r, leido] = await Promise.all([escribirAgendaRpc('consultorio_agenda_cancelar', { id: eventId }), leerAgendaRpc('consultorio_agenda_por_id', { p_id: eventId }, { timeoutMs: 2200 })]);
        const cancelado = Array.isArray(leido) ? leido[0] : leido;
        if (!r.ok) return res.status(200).json({ success: false, message: 'No se encontró el turno.' });
        if (r.calendar_event_id && process.env.AGENDA_ESPEJAR_CALENDAR !== '0') {
          try { await getCalendarClient().events.delete({ calendarId: r.calendar_id, eventId: r.calendar_event_id }); } catch (e) { console.error('Calendar espejo:', e?.message || e); }
        }
        await logActividad({ tipo: 'turno_cancelado', detalle: cancelado?.inicio ? `${cancelado.paciente_nombre || 'paciente'} — ${cuandoEra(cancelado.inicio)}` : eventId, actor: 'gestión (Ayelen)' });
        return res.status(200).json({ success: true, message: 'Turno cancelado.' });
      }
      if (accion === 'confirmar') {
        const r = await escribirAgendaRpc('consultorio_agenda_confirmar', { id: eventId, confirmado: !!req.body.confirmado });
        if (!r.ok) return res.status(200).json({ success: false, message: 'No se encontró el turno.' });
        // Los turnos viejos traen "Confirmado: Sí" escrito en la descripción: sin cambiarlo, al recargar volvía a verse confirmado.
        const desc = r.turno?.description_original || '';
        if (!req.body.confirmado && /Confirmado:\s*S[ií]/i.test(desc)) await escribirAgendaRpc('consultorio_agenda_actualizar_contacto', { id: eventId, description_original: escribirConfirmado(desc, false) });
        await espejarGestion(r.turno, { confirmado: !!req.body.confirmado });
        return res.status(200).json({ success: true, message: req.body.confirmado ? 'Turno marcado como confirmado.' : 'Turno marcado como sin confirmar.', confirmado: !!req.body.confirmado });
      }
      if (accion === 'marcar-confirmacion-solicitada') {
        const r = await escribirAgendaRpc('consultorio_agenda_confirmacion_solicitada', { id: eventId });
        const actualizado = await leerAgendaRpc('consultorio_agenda_por_id', { p_id: eventId }, { timeoutMs: 2200 });
        await espejarGestion(Array.isArray(actualizado) ? actualizado[0] : actualizado, { confirmacionSolicitada: true });
        return res.status(200).json(r.ok ? { success: true } : { success: false });
      }
      if (accion === 'asegurar-codigo-corto') {
        const data = await leerAgendaRpc('consultorio_agenda_por_id', { p_id: eventId }, { timeoutMs: 2200 });
        const row = Array.isArray(data) ? data[0] : data;
        if (row?.codigo_corto) return res.status(200).json({ success: true, codigoCorto: row.codigo_corto });
        if (row) {
          const codigoCorto = generarCodigoCorto();
          const actualizado = await escribirAgendaRpc('consultorio_agenda_asegurar_codigo', { id: eventId, codigo_corto: codigoCorto });
          await espejarGestion(actualizado.turno, { codigoCorto });
          return res.status(200).json({ success: true, codigoCorto: actualizado.codigo_corto || codigoCorto });
        }
        return res.status(500).json({ success: false, message: 'No se pudo consultar el turno.' });
      }
      const { nuevaFecha, nuevaHora, motivo, nombre, apellido } = req.body;
      const actual = await leerAgendaRpc('consultorio_agenda_por_id', { p_id: eventId }, { timeoutMs: 2200 });
      const row = Array.isArray(actual) ? actual[0] : actual;
      if (actual !== null) {
        if (!row) return res.status(200).json({ success: false, message: 'No se encontró el turno.' });
        const duracion = new Date(row.fin).getTime() - new Date(row.inicio).getTime();
        const inicio = toArgDate(nuevaFecha, nuevaHora);
        const r = await escribirAgendaRpc('consultorio_agenda_editar', { id: eventId, inicio: inicio.toISOString(), fin: new Date(inicio.getTime() + duracion).toISOString(), mantener_tipo: true,
          paciente_nombre: nombre ? `${aTituloCase(nombre.trim())} ${aTituloCase((apellido || '').trim())}`.trim() : row.paciente_nombre, motivo: motivo || row.motivo });
        if (!r.ok) return res.status(200).json({ success: false, message: 'Ese horario ya está ocupado.' });
        // La pantalla muestra el motivo desde la descripción: sin esto el cambio quedaba guardado pero no se veía.
        const desc = r.turno?.description_original || '';
        if (motivo && motivo !== 'Sin motivo especificado' && !desc.includes(`Motivo: ${motivo}\n`) && !desc.endsWith(`Motivo: ${motivo}`)) {
          const linea = `Motivo: ${String(motivo).replace(/\s+/g, ' ').trim()}`;
          await escribirAgendaRpc('consultorio_agenda_actualizar_contacto', { id: eventId, description_original: /Motivo:[^\n]*/i.test(desc) ? desc.replace(/Motivo:[^\n]*/i, () => linea) : `${desc.trimEnd()}\n${linea}`.trim() })
            .catch((e) => console.error('No se pudo actualizar el motivo visible:', e?.message || e));
        }
        if (inicio.getTime() !== new Date(row.inicio).getTime()) await logActividad({ tipo: 'turno_reprogramado', detalle: `${r.turno?.paciente_nombre || row.paciente_nombre || 'paciente'} — del ${cuandoEra(row.inicio)} pasó a ${nuevaFecha} ${nuevaHora}hs`, actor: 'gestión (Ayelen)' });
        await espejarGestion(r.turno, { inicio: inicio.toISOString(), fin: new Date(inicio.getTime() + duracion).toISOString(), motivo: motivo || '' });
        return res.status(200).json({ success: true, message: `Movido al ${nuevaFecha} a las ${nuevaHora} hs.` });
      }
      return res.status(500).json({ success: false, message: 'No se pudo consultar el turno.' });
    }
    const calendar = getCalendarClient();

    if (accion === 'cancelar') {
      // Se busca el evento ANTES de borrarlo únicamente para que el registro de
      // actividad diga algo legible ("Juan Pérez — 15/8 10:00hs") en vez del eventId
      // pelado — si esta lectura falla por lo que sea, no bloquea la cancelación real.
      let detalleLegible = eventId;
      try {
        const { data: original } = await calendar.events.get({ calendarId, eventId });
        const { start } = eventBounds(original);
        detalleLegible = `${original.summary || 'paciente'} — ${formatArgDay(start)} ${formatArgTime(start)}hs`;
      } catch { /* eventId pelado como último recurso, ver arriba */ }

      await calendar.events.delete({ calendarId, eventId });
      await logActividad({ tipo: 'turno_cancelado', detalle: detalleLegible, actor: 'gestión (Ayelen)' });
      await espejarTurnosBestEffort();
      return res.status(200).json({ success: true, message: 'Turno cancelado.' });
    }

    // Genera el link corto /t/CODIGO al vuelo para turnos viejos que todavía no lo
    // tienen (creados antes de este cambio) — la usa gestion/index.html justo antes de
    // mandar el WhatsApp o armar el QR del ticket, no hay ninguna migración masiva.
    // Idempotente: si el turno ya tiene código, no escribe nada, solo lo devuelve.
    if (accion === 'asegurar-codigo-corto') {
      const { data: original } = await calendar.events.get({ calendarId, eventId });
      const codigoCorto = await asegurarCodigoCorto(calendar, calendarId, eventId, original.description || '');
      await espejarTurnosBestEffort();
      return res.status(200).json({ success: true, codigoCorto });
    }

    // Toggle manual del indicador verde/rojo de la agenda (Ayelen marca "Confirmado" al
    // enterarse por teléfono/WhatsApp, o lo destilda si se equivocó) — mismo campo que
    // escribe el paciente al tocar "Confirmo el turno" en /turno (ver api/reservar.js).
    if (accion === 'confirmar') {
      const { confirmado } = req.body;
      const { data: original } = await calendar.events.get({ calendarId, eventId });
      const nuevaDescripcion = escribirConfirmado(original.description || '', !!confirmado);
      await calendar.events.patch({ calendarId, eventId, requestBody: { description: nuevaDescripcion } });
      const { start: fechaConfirmado } = eventBounds(original);
      await logActividad({
        tipo: confirmado ? 'turno_confirmado' : 'turno_desconfirmado',
        detalle: `${original.summary || 'paciente'} — ${formatArgDay(fechaConfirmado)} ${formatArgTime(fechaConfirmado)}hs`,
        actor: 'gestión (Ayelen)',
      });
      await espejarTurnosBestEffort();
      return res.status(200).json({
        success: true,
        message: confirmado ? 'Turno marcado como confirmado.' : 'Turno marcado como sin confirmar.',
        confirmado: !!confirmado,
      });
    }

    // Marca que Ayelen mandó el "Pedido de confirmación" por WhatsApp (ver el pedido,
    // 2026-08-14) — sin importar cuánto falte para el turno, habilita el botón "Confirmo
    // el turno" en /turno (ver VENTANA_CONFIRMAR_MS en turno/index.html y accion=obtener
    // en api/reservar.js). Idempotente: mandarlo dos veces no rompe nada.
    if (accion === 'marcar-confirmacion-solicitada') {
      const { data: original } = await calendar.events.get({ calendarId, eventId });
      const nuevaDescripcion = escribirConfirmacionSolicitada(original.description || '');
      await calendar.events.patch({ calendarId, eventId, requestBody: { description: nuevaDescripcion } });
      await espejarTurnosBestEffort();
      return res.status(200).json({ success: true });
    }

    const { nuevaFecha, nuevaHora, motivo, nombre, apellido } = req.body;

    const { data: original } = await calendar.events.get({ calendarId, eventId });
    const { start: origStart, end: origEnd } = eventBounds(original);
    const durationMs = origEnd.getTime() - origStart.getTime();

    const newStart = toArgDate(nuevaFecha, nuevaHora);
    const newEnd = new Date(newStart.getTime() + durationMs);

    const { data: existing } = await calendar.events.list({
      calendarId,
      timeMin: newStart.toISOString(),
      timeMax: newEnd.toISOString(),
      singleEvents: true,
    });

    const overlapping = (existing.items || []).some((ev) => {
      if (ev.id === eventId) return false;
      const { start: evStart, end: evEnd } = eventBounds(ev);
      return newStart < evEnd && newEnd > evStart;
    });

    if (overlapping) {
      return res.status(200).json({ success: false, message: 'Ese horario ya está ocupado.' });
    }

    const requestBody = {
      start: { dateTime: newStart.toISOString(), timeZone: TIME_ZONE },
      end: { dateTime: newEnd.toISOString(), timeZone: TIME_ZONE },
    };
    // Título del evento: solo "Nombre Apellido" (ver decisions.md) — permite
    // corregir un nombre mal tipeado desde el mismo flujo de mover/editar.
    if (nombre && nombre.trim()) {
      requestBody.summary = `${aTituloCase(nombre.trim())} ${aTituloCase((apellido || '').trim())}`.trim();
    }
    if (motivo && motivo.trim()) {
      const desc = original.description || '';
      requestBody.description = /Motivo:\s*[^\n]*/i.test(desc)
        ? desc.replace(/Motivo:\s*[^\n]*/i, `Motivo: ${motivo.trim()}`)
        : `${desc.replace(/\s+$/, '')}\nMotivo: ${motivo.trim()}`;
    }

    await calendar.events.patch({ calendarId, eventId, requestBody });
    await logActividad({
      tipo: 'turno_reprogramado',
      detalle: `${requestBody.summary || original.summary || 'paciente'} — pasó a ${nuevaFecha} ${nuevaHora}hs`,
      actor: 'gestión (Ayelen)',
    });

    // Confirmación automática si el día de destino ya tiene movimiento en la ficha.
    const descOriginal = original.description || '';
    if (nuevaFecha) {
      const nombreFinal = requestBody.summary || original.summary || '';
      const partesNombre = nombreFinal.split(/\s+/);
      const nombreSync = partesNombre.shift() || '';
      const apellidoSync = partesNombre.join(' ');
      await confirmarTurnoPuntualSiMovimiento({
        eventId, calendarId,
        nombre: nombreSync, apellido: apellidoSync,
        dni: extraerDni(descOriginal), telefono: extraerTelefono(descOriginal),
        fechaISO: nuevaFecha,
      }).catch(() => {});
    }

    // Best-effort, ver lib/pacientesConsolidados.js — solo si el nombre cambió de verdad
    // (requestBody.summary solo se setea en ese caso, ver arriba).
    if (requestBody.summary) {
      const desc = original.description || '';
      const partesNombre = requestBody.summary.split(/\s+/);
      const nombreSync = partesNombre.shift() || '';
      const apellidoSync = partesNombre.join(' ');
      await upsertPacienteConsolidado({ telefono: extraerTelefono(desc), nombre: nombreSync, apellido: apellidoSync, dni: extraerDni(desc), origen: 'turno' });
    }

    await espejarTurnosBestEffort();

    res.status(200).json({ success: true, message: `Movido al ${nuevaFecha} a las ${nuevaHora} hs.` });
  } catch (err) {
    console.error(err);
    await avisarFallo({ endpoint: 'api/gestion/evento.js', detalle: accion, error: err });
    res.status(500).json({ success: false, message: 'Error al procesar el turno.' });
  }
}

async function espejarGestion(turno, cambios) {
  if (process.env.AGENDA_ESPEJAR_CALENDAR === '0' || !turno?.calendar_event_id) return;
  try {
    const cal = getCalendarClient();
    const id = turno.calendar_id || 'odontologofrancovinzon@gmail.com';
    const { data: original } = await cal.events.get({ calendarId: id, eventId: turno.calendar_event_id });
    const requestBody = {};
    if (cambios.inicio) { requestBody.start = { dateTime: cambios.inicio, timeZone: TIME_ZONE }; requestBody.end = { dateTime: cambios.fin, timeZone: TIME_ZONE }; }
    if (cambios.confirmado !== undefined) requestBody.description = escribirConfirmado(original.description || '', cambios.confirmado);
    if (cambios.confirmacionSolicitada) requestBody.description = escribirConfirmacionSolicitada(original.description || '');
    if (cambios.codigoCorto) requestBody.description = `${(original.description || '').replace(/\s+$/, '')}\nCódigo corto: ${cambios.codigoCorto}`;
    if (cambios.motivo) requestBody.description = /Motivo:\s*[^\n]*/i.test(original.description || '')
      ? (original.description || '').replace(/Motivo:\s*[^\n]*/i, `Motivo: ${cambios.motivo}`)
      : `${(original.description || '').replace(/\s+$/, '')}\nMotivo: ${cambios.motivo}`;
    if (turno.paciente_nombre) requestBody.summary = turno.paciente_nombre;
    if (Object.keys(requestBody).length) await cal.events.patch({ calendarId: id, eventId: turno.calendar_event_id, requestBody });
  } catch (e) { console.error('No se pudo espejar cambio de agenda:', e?.message || e); }
}

