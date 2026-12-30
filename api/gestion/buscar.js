import '../../lib/guardiaSupabase.js';
import {
  getCalendarClient, CALENDAR_ID, SOBRETURNOS_CALENDAR_ID, BLOCK_MARKER, FERIADO_ATENDIDO_MARKER,
  eventBounds, extraerTelefono, extraerTelefonoVerificado, extraerDni, extraerMotivo, extraerEmail, normalizarTexto, normalizarTelefonoWhatsApp,
  isValidGestionKey, toArgDate, formatArgDay,
} from '../../lib/googleCalendar.js';
import { buscarPacienteConsolidadoPorNombre, buscarPacienteConsolidadoPorDni, buscarPacienteConsolidadoPorTelefono, listarPacientesConsolidados } from '../../lib/pacientesConsolidados.js';
import { normalizarDni, normalizarTelefonoMapeo, rangoPrestacionesObraSocial, PACIENTES_FOLDER_ID, FICHA_TEMPLATE_ID, SHEET_NAME, parsearNombreArchivo } from '../../lib/pacientesSheet.js';
import { getPacientesSheetsClient, getPacientesDriveClient } from '../../lib/googleOAuthPacientes.js';
import { esFeriado } from '../../lib/feriados.js';
import { conReintentos } from '../../lib/retry.js';
import { buscarPacientesSupabase, listarPacientesSupabase } from '../../lib/busquedaSupabase.js';
import { leerFichaSupabase } from '../../lib/fichaDesdeSupabase.js';
import { leerAgendaRpc, eventosAgenda } from '../../lib/agendaSupabase.js';
import { palabrasNombre } from '../../lib/identidadTurno.js';
import { buscarVinculos } from '../../lib/vinculosFicha.js';
import { conFreno } from '../../lib/frenoClaves.js';

const MESES_RANGO = 6;
const TTL_DNI_FICHA_TAREAS = 2 * 60 * 1000;
const cacheDniFichaTareas = new Map();

function claveNombreTarea(nombre) {
  return normalizarTexto(nombre).replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean).sort().join(' ');
}

async function leerDniFichaTarea(sheets, fichaId) {
  if (String(fichaId).startsWith('sb-')) return (await leerFichaSupabase(fichaId))?.campos?.dni || '';
  const previo = cacheDniFichaTareas.get(fichaId);
  if (previo && Date.now() - previo.ts < TTL_DNI_FICHA_TAREAS) return previo.dni;
  const { data } = await conReintentos(() => sheets.spreadsheets.values.get({
    spreadsheetId: fichaId, range: `${SHEET_NAME}!C7`,
  }));
  const dni = data.values?.[0]?.[0] || '';
  cacheDniFichaTareas.set(fichaId, { dni, ts: Date.now() });
  return dni;
}

// Cada palabra tiene que estar, en cualquier orden ("Perez Juana"). Los números se comparan sin puntos ni
// espacios contra el DNI y el teléfono, y un celular entero se busca también sin 0 ni 15.
export function buscadorDeTurnos(q) {
  const soloDig = (s) => String(s || '').replace(/\D/g, '');
  const palabras = normalizarTexto(q).split(' ').filter(Boolean);
  const celular = /^[\d\s().+-]+$/.test(q) && soloDig(q).length >= 10 ? (normalizarTelefonoWhatsApp(q) || '').slice(-10) : '';
  return (ev) => {
    const desc = ev.description || '';
    const texto = normalizarTexto([ev.summary, extraerMotivo(desc), extraerEmail(desc), /^Contó: (.+)$/m.exec(desc)?.[1]].filter(Boolean).join(' '));
    const dni = soloDig(extraerDni(desc) || ev.__dni), tel = soloDig(extraerTelefono(desc) || ev.__telefono);
    if (celular && tel.endsWith(celular)) return true;
    return palabras.every((p) => texto.includes(p) || (/^[\d().+-]+$/.test(p) && soloDig(p) && (dni.includes(soloDig(p)) || tel.includes(soloDig(p)))));
  };
}

// Búsqueda del sidebar (por defecto), autocompletado de teléfono (?modo=telefono),
// autocompletado de pacientes en vivo (?modo=pacientes) y la lista de tareas
// inteligente del sidebar (?modo=tareas) comparten ruta para no pasarnos del
// límite de funciones serverless del plan gratuito.
export default conFreno(handler);
async function handler(req, res) {
  if (!isValidGestionKey(req.query.key)) {
    return res.status(401).json({ error: 'unauthorized' });
  }

  if (req.query.modo === 'telefono') {
    return buscarTelefono(req, res);
  }
  if (req.query.modo === 'pacientes') {
    return buscarPacientes(req, res);
  }
  if (req.query.modo === 'tareas') {
    return tareas(req, res);
  }
  if (req.query.modo === 'proximo-bloqueo') {
    return proximoBloqueo(req, res);
  }
  // Feriado de un día puntual (badge en la agenda de /gestion, feature 2026-08-24).
  if (req.query.modo === 'feriados') {
    return feriadoDelDia(req, res);
  }
  // Listado central de pacientes (Fase 2, sistema centralizado 2026-08-25).
  if (req.query.modo === 'pacientes-central') {
    return pacientesCentral(req, res);
  }
  // Perfil central de un paciente (Fase 3): datos de la planilla + turnos + ficha.
  if (req.query.modo === 'perfil-paciente') {
    return perfilPaciente(req, res);
  }

  try {
    const q = (req.query.q || '').trim();
    if (!q) return res.status(200).json([]);

    const now = new Date();
    const timeMin = new Date(now);
    timeMin.setMonth(timeMin.getMonth() - MESES_RANGO);
    const timeMax = new Date(now);
    timeMax.setMonth(timeMax.getMonth() + MESES_RANGO);

    if (process.env.SUPABASE_AGENDA_PRIMARY === '1') {
      const desdeUtc = new Date(now); desdeUtc.setUTCMonth(desdeUtc.getUTCMonth() - MESES_RANGO);
      const hastaUtc = new Date(now); hastaUtc.setUTCMonth(hastaUtc.getUTCMonth() + MESES_RANGO);
      const eventos = await eventosAgenda(desdeUtc.toISOString(), hastaUtc.toISOString());
      if (eventos !== null) {
        const coincide = buscadorDeTurnos(q);
        const items = eventos.filter((ev) => ev.__tipo !== 'bloqueo' && coincide(ev))
          .map((ev) => ({ id: ev.id, calendarId: ev.calendarId || '', start: eventBounds(ev).start.toISOString(), end: eventBounds(ev).end.toISOString(), title: ev.summary || '',
            description: ev.description || '', tipo: ev.__tipo, allDay: false }));
        items.sort((a, b) => new Date(a.start) - new Date(b.start));
        return res.status(200).json(items);
      }
    }

    const calendar = getCalendarClient();

    const [principal, sobreturnos] = await Promise.all([
      calendar.events.list({
        calendarId: CALENDAR_ID,
        q,
        timeMin: timeMin.toISOString(),
        timeMax: timeMax.toISOString(),
        singleEvents: true,
        maxResults: 2500,
      }),
      calendar.events.list({
        calendarId: SOBRETURNOS_CALENDAR_ID,
        q,
        timeMin: timeMin.toISOString(),
        timeMax: timeMax.toISOString(),
        singleEvents: true,
        maxResults: 2500,
      }),
    ]);

    const items = [];

    (principal.data.items || []).forEach((ev) => {
      const { start, end } = eventBounds(ev);
      const allDay = !ev.start.dateTime;
      const isBloqueo = allDay || (ev.description || '').includes(BLOCK_MARKER);
      items.push({
        id: ev.id,
        calendarId: CALENDAR_ID,
        start: start.toISOString(),
        end: end.toISOString(),
        title: ev.summary || '',
        description: ev.description || '',
        tipo: isBloqueo ? 'bloqueo' : 'turno',
        allDay,
      });
    });

    (sobreturnos.data.items || []).forEach((ev) => {
      const { start, end } = eventBounds(ev);
      items.push({
        id: ev.id,
        calendarId: SOBRETURNOS_CALENDAR_ID,
        start: start.toISOString(),
        end: end.toISOString(),
        title: ev.summary || '',
        description: ev.description || '',
        tipo: 'sobreturno',
        allDay: !ev.start.dateTime,
      });
    });

    items.sort((a, b) => new Date(a.start) - new Date(b.start));

    res.status(200).json(items);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'No se pudo buscar.' });
  }
}

// Autocompletado de teléfono+DNI de /gestion (ver el pedido, 2026-08-14) — antes
// escaneaba turnos de Calendar por substring de nombre, lo cual fallaba cuando el
// nombre del turno no coincidía exacto con el de la ficha o cuando el paciente no tenía
// ningún turno reciente con teléfono cargado. Ahora resuelve contra la planilla
// "Pacientes consolidados" (lib/pacientesConsolidados.js), fuente única armada con
// fichas + historial de turnos ya sincronizados de antemano — una sola lectura, sin
// volver a escanear Calendar en cada tipeo.
async function buscarTelefono(req, res) {
  try {
    const nombre = (req.query.nombre || '').trim();
    if (nombre.length < 2) return res.status(200).json({ telefono: null, dni: null });

    const supabase = await buscarPacientesSupabase(nombre, { limite: 20 });
    const exactos = (supabase || []).filter((p) => normalizarTexto(`${p.nombre} ${p.apellido}`) === normalizarTexto(nombre));
    // Dos pacientes con el mismo nombre: no se propone ninguno (la lista desplegable los distingue por DNI).
    if (exactos.length > 1) return res.status(200).json({ telefono: null, dni: null });
    const match = exactos[0]
      || await buscarPacienteConsolidadoPorNombre(nombre, { cache: true });
    if (!match) return res.status(200).json({ telefono: null, dni: null });

    // Nunca "verificado" acá (esa marca es específica de intl-tel-input en /gestion/
    // /turnos) — se pasa el teléfono tal cual, dejando que la librería lo interprete
    // con Argentina como país por default, mismo criterio que un número legado.
    // Devolver también el DNI aunque falte teléfono: una ficha ya vinculada puede
    // completar solo el dato ausente en el alta de un turno.
    res.status(200).json({ telefono: match.telefono || null, telefonoVerificado: false, dni: match.dni || null, nombre: `${match.nombre || ''} ${match.apellido || ''}`.trim() });
  } catch (err) {
    console.error(err);
    res.status(500).json({ telefono: null, dni: null });
  }
}

const PACIENTES_LIMITE = 8;

async function buscarPacientes(req, res) {
  try {
    const q = (req.query.q || '').trim();
    if (q.length < 3) return res.status(200).json([]);

    const supabase = await buscarPacientesSupabase(q, { limite: PACIENTES_LIMITE });
    if (supabase?.length) return res.status(200).json(supabase.map((p) => ({ nombre: `${p.nombre} ${p.apellido}`.trim(), telefono: p.telefono || '', telefonoVerificado: false, dni: p.dni || '' })));

    const now = new Date();
    const timeMin = new Date(now);
    timeMin.setFullYear(timeMin.getFullYear() - 2);
    const timeMax = new Date(now);
    timeMax.setMonth(timeMax.getMonth() + 3);

    const calendar = getCalendarClient();

    const [principal, sobreturnos] = await Promise.all([
      calendar.events.list({
        calendarId: CALENDAR_ID,
        timeMin: timeMin.toISOString(),
        timeMax: timeMax.toISOString(),
        singleEvents: true,
        maxResults: 2500,
      }),
      calendar.events.list({
        calendarId: SOBRETURNOS_CALENDAR_ID,
        timeMin: timeMin.toISOString(),
        timeMax: timeMax.toISOString(),
        singleEvents: true,
        maxResults: 2500,
      }),
    ]);

    const qNorm = normalizarTexto(q);
    const todos = [...(principal.data.items || []), ...(sobreturnos.data.items || [])];

    // Agrupa por nombre normalizado: guarda el nombre más reciente para mostrar
    // y, por separado, el teléfono del evento más reciente que tenga uno cargado
    // (puede no ser el mismo evento si el paciente cambió de número).
    const grupos = new Map();

    todos.forEach((ev) => {
      const titulo = (ev.summary || '').trim();
      if (!titulo) return;
      const tituloNorm = normalizarTexto(titulo);
      if (!tituloNorm.includes(qNorm)) return;

      const start = eventBounds(ev).start;
      const telefono = extraerTelefono(ev.description);
      const g = grupos.get(tituloNorm) || { nombre: titulo, nombreStart: start, telefono: '', telefonoVerificado: false, telStart: null };

      if (start > g.nombreStart) {
        g.nombre = titulo;
        g.nombreStart = start;
      }
      const dniEv = extraerDni(ev.description);
      if (dniEv && (!g.dni || start > g.dniStart)) {
        g.dni = dniEv;
        g.dniStart = start;
      }
      if (telefono && (!g.telStart || start > g.telStart)) {
        g.telefono = telefono;
        g.telefonoVerificado = extraerTelefonoVerificado(ev.description);
        g.telStart = start;
      }

      grupos.set(tituloNorm, g);
    });

    const resultados = [...grupos.values()]
      .sort((a, b) => b.nombreStart - a.nombreStart)
      .slice(0, PACIENTES_LIMITE)
      .map(({ nombre, telefono, telefonoVerificado, dni }) => ({ nombre, telefono: telefono || '', telefonoVerificado, dni: dni || '' }));

    res.status(200).json(resultados);
  } catch (err) {
    console.error(err);
    res.status(200).json([]);
  }
}

const RANGO_SIN_TELEFONO_DIAS = 14;
// Los bloqueos se pueden cargar con mucha anticipación (ej. cerrar por
// vacaciones/fiestas con meses de anticipo) — 14 días se quedaba corto y la tarea
// "Reorganizar turnos" no aparecía para un bloqueo+turno más lejano en el tiempo,
// aunque el cruce en sí estuviera bien calculado (bug real: no se llegaba a pedir
// esos eventos a la Calendar API). Mismo horizonte que ya usa proximo-bloqueo.js.
const RANGO_REORGANIZAR_DIAS = 120;

// Badge de feriado del día en la agenda de /gestion: GET ?modo=feriados&date=YYYY-MM-DD.
// Devuelve { feriado: { fecha, tipo, nombre } | null, atendido: bool (marcador de
// "se atiende"), bloqueado: bool (bloqueo de día completo) }. Fallback seguro: si la
// API de feriados no responde, feriado = null (nunca rompe el panel).
async function feriadoDelDia(req, res) {
  try {
    const dateStr = req.query.date;
    const feriado = await esFeriado(dateStr);
    if (process.env.SUPABASE_AGENDA_PRIMARY === '1') {
      let atendidoS = false;
      let bloqueadoS = false;
      if (feriado) {
        const ini = toArgDate(dateStr, '00:00');
        const fin = new Date(ini.getTime() + 24 * 60 * 60000);
        const evs = await eventosAgenda(ini.toISOString(), fin.toISOString());
        (evs || []).forEach((ev) => {
          if (ev.__tipo === 'feriado_atendido') atendidoS = true;
          else if (ev.__tipo === 'bloqueo') bloqueadoS = true;
        });
      }
      return res.status(200).json({ feriado, atendido: atendidoS, bloqueado: bloqueadoS });
    }
    const calendar = getCalendarClient();
    let atendido = false;
    let bloqueado = false;
    if (feriado) {
      const dayStart = toArgDate(dateStr, '00:00');
      const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60000);
      const { data } = await conReintentos(() => calendar.events.list({
        calendarId: CALENDAR_ID,
        timeMin: dayStart.toISOString(),
        timeMax: dayEnd.toISOString(),
        singleEvents: true,
      }));
      (data.items || []).forEach((ev) => {
        if (!ev.start.dateTime) {
          const desc = ev.description || '';
          if (desc.includes(FERIADO_ATENDIDO_MARKER)) atendido = true;
          else if (desc.includes(BLOCK_MARKER)) bloqueado = true;
        }
      });
    }
    res.status(200).json({ feriado, atendido, bloqueado });
  } catch (err) {
    console.error(err);
    res.status(200).json({ feriado: null, atendido: false, bloqueado: false });
  }
}

// Alimenta la "lista de tareas inteligente" del sidebar de /gestion. Tres categorías,
// todas de datos reales, cada una con su propia ventana (sinDni comparte la ventana
// corta de sinTelefono — mismo criterio: no tiene sentido recordar un dato faltante de
// un turno lejano todavía, ver el pedido, 2026-08-13):
// - reorganizar: cada bloqueo (día completo, bloqueo-dia.js, O rango horario puntual,
//   bloquear-horario.js — ambos solo en CALENDAR_ID) que TODAVÍA tiene algún turno o
//   sobreturno superpuesto en su rango — hay que reubicarlos. Una tarea POR BLOQUEO,
//   no por día: si un mismo día tiene dos bloqueos con turnos (ej. dos horarios
//   puntuales distintos), son dos tareas separadas. El solapamiento se calcula con los
//   límites reales del bloqueo (eventBounds ya da 00:00→00:00 del día siguiente para
//   uno de día completo, así que la misma comparación sirve para los dos casos).
//   Ventana: hoy + 120 días (RANGO_REORGANIZAR_DIAS).
// - sinTelefono: turnos/sobreturnos sin ninguna línea de teléfono cargada. Ventana
//   más corta a propósito (hoy + 14 días, RANGO_SIN_TELEFONO_DIAS) — no tiene sentido
//   recordar "agregar teléfono" de un turno lejano todavía.
// No incluye teléfonos con formato inválido: ese caso ya no genera tarea, solo el
// badge visual de la fila (ver decisions.md).
async function tareas(req, res) {
  try {
    const desde = toArgDate(formatArgDay(new Date()), '00:00');
    const limiteSinTelefono = new Date(desde.getTime() + RANGO_SIN_TELEFONO_DIAS * 24 * 60 * 60000);
    const hasta = new Date(desde.getTime() + RANGO_REORGANIZAR_DIAS * 24 * 60 * 60000);

    let principalItems, sobreItems;
    if (process.env.SUPABASE_AGENDA_PRIMARY === '1') {
      const eventos = await eventosAgenda(desde.toISOString(), hasta.toISOString());
      if (eventos === null) return res.status(503).json({ error: 'No se pudo leer la agenda en Supabase.' });
      principalItems = eventos.filter((e) => e.__tipo !== 'sobreturno' && e.__tipo !== 'bloqueo').map((e) => ({ id: e.id, summary: e.summary, description: e.description, start: e.start, end: e.end, __tipo: e.__tipo }));
      sobreItems = eventos.filter((e) => e.__tipo === 'sobreturno').map((e) => ({ id: e.id, summary: e.summary, description: e.description, start: e.start, end: e.end }));
      eventos.filter((e) => e.__tipo === 'bloqueo').forEach((e) => principalItems.push({ id: e.id, summary: e.summary, description: `${e.description || ''}${BLOCK_MARKER}`, start: e.start, end: e.end }));
    } else {
      const calendar = getCalendarClient();
      const [principal, sobreturnos] = await Promise.all([
      calendar.events.list({
        calendarId: CALENDAR_ID,
        timeMin: desde.toISOString(),
        timeMax: hasta.toISOString(),
        singleEvents: true,
        maxResults: 2500,
      }),
      calendar.events.list({
        calendarId: SOBRETURNOS_CALENDAR_ID,
        timeMin: desde.toISOString(),
        timeMax: hasta.toISOString(),
        singleEvents: true,
        maxResults: 2500,
      }),
      ]);
      principalItems = principal.data.items || [];
      sobreItems = sobreturnos.data.items || [];
    }

    const todos = [
      ...principalItems.map((ev) => ({ ev, calendarId: CALENDAR_ID })),
      ...sobreItems.map((ev) => ({ ev, calendarId: SOBRETURNOS_CALENDAR_ID })),
    ];

    // Cruza cada turno con el índice central antes de generar recordatorios. Hasta
    // ahora se miraba solo la descripción del evento: si el DNI/teléfono ya estaba
    // en la ficha, igual aparecía “Agregar DNI/teléfono”. DNI exacto tiene prioridad;
    // el nombre solo se usa si identifica una única ficha.
    let pacientes = [];
    try { pacientes = await listarPacientesConsolidados({ cache: true }); } catch (err) {
      console.warn('[buscar.js] no se pudo cruzar tareas con fichas:', err?.message || err);
    }
    if (process.env.SUPABASE_WRITES_PRIMARY === '1' && !pacientes.length) return res.status(503).json({ error: 'No se pudieron leer pacientes desde Supabase.' });
    const porDniFicha = new Map();
    const porTelefonoFicha = new Map();
    const porNombreFicha = new Map();
    const fichasIndexadas = new Map(pacientes.filter((x) => x.fichaId).map((p) => [p.fichaId, p]));
    // La hoja central se actualiza best-effort cuando alguien carga/edita datos. Si
    // alguna ficha quedó fuera de sincronía, Drive todavía permite cruzarla por su
    // nombre y DNI del archivo, sin leer cientos de spreadsheets.
    try {
      if (process.env.SUPABASE_WRITES_PRIMARY === '1') throw new Error('Drive deshabilitado con WRITES_PRIMARY');
      const drive = getPacientesDriveClient();
      let pageToken;
      do {
        const { data } = await conReintentos(() => drive.files.list({
          q: `'${PACIENTES_FOLDER_ID}' in parents and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`,
          fields: 'files(id, name), nextPageToken', pageSize: 250, pageToken,
        }));
        for (const archivo of data.files || []) {
          if (archivo.id === FICHA_TEMPLATE_ID || /^⭐/.test(archivo.name) || /\(no tocar\)\s*$/.test(archivo.name)) continue;
          const datos = parsearNombreArchivo(archivo.name);
          const actual = fichasIndexadas.get(archivo.id) || {};
          fichasIndexadas.set(archivo.id, {
            ...actual, fichaId: archivo.id,
            nombre: actual.nombre || datos.nombreCompleto || datos.nombre,
            apellido: actual.apellido || (datos.nombreCompleto ? '' : datos.apellido),
            dni: actual.dni || datos.dni,
          });
        }
        pageToken = data.nextPageToken;
      } while (pageToken);
    } catch (err) {
      console.warn('[buscar.js] no se pudo completar el cruce desde Drive:', err?.message || err);
    }
    for (const p of fichasIndexadas.values()) {
      const dni = normalizarDni(p.dni);
      if (dni) {
        if (!porDniFicha.has(dni)) porDniFicha.set(dni, new Map());
        porDniFicha.get(dni).set(p.fichaId, p);
      }
      const telefono = normalizarTelefonoMapeo(p.telefono);
      if (telefono) {
        if (!porTelefonoFicha.has(telefono)) porTelefonoFicha.set(telefono, new Map());
        porTelefonoFicha.get(telefono).set(p.fichaId, p);
      }
      const nombre = claveNombreTarea(`${p.nombre} ${p.apellido}`);
      if (nombre) {
        if (!porNombreFicha.has(nombre)) porNombreFicha.set(nombre, new Map());
        porNombreFicha.get(nombre).set(p.fichaId, p);
      }
    }
    const fichaPorTurno = (ev) => {
      const dni = normalizarDni(extraerDni(ev.description));
      const porDni = dni ? porDniFicha.get(dni) : null;
      if (porDni?.size === 1) return [...porDni.values()][0];
      if (porDni?.size > 1) return null; // DNI duplicado: no adivinar.
      const telefono = normalizarTelefonoMapeo(extraerTelefono(ev.description));
      const porTelefono = telefono ? porTelefonoFicha.get(telefono) : null;
      if (porTelefono?.size === 1) return [...porTelefono.values()][0];
      if (porTelefono?.size > 1) return null; // Teléfono compartido: no adivinar.
      const nombre = normalizarTexto(ev.summary || '');
      const porNombre = porNombreFicha.get(claveNombreTarea(nombre));
      return porNombre?.size === 1 ? [...porNombre.values()][0] : null;
    };

    // En fichas históricas el DNI puede estar en C7 aunque falte tanto en la planilla
    // consolidada como en el nombre del archivo. Consultar solo las coincidencias
    // únicas de turnos que generarían la tarea evita un barrido de las ~360 fichas.
    const sheets = process.env.SUPABASE_WRITES_PRIMARY === '1' ? null : getPacientesSheetsClient();
    const idsDniConsultados = new Set();
    for (const { ev } of todos) {
      const { start } = eventBounds(ev);
      if (start >= limiteSinTelefono || extraerDni(ev.description)) continue;
      const ficha = fichaPorTurno(ev);
      if (!ficha) continue;
      if (!ficha.fichaId || ficha.dni || idsDniConsultados.has(ficha.fichaId) || !sheets) continue;
      idsDniConsultados.add(ficha.fichaId);
      try {
        ficha.dni = await leerDniFichaTarea(sheets, ficha.fichaId);
      } catch (err) {
        console.warn('[buscar.js] no se pudo leer DNI de ficha candidata para tarea:', err?.message || err);
      }
    }

    const sinTelefono = [];
    const sinDni = [];
    const bloqueos = [];
    const turnos = [];
    const feriadosAtendidos = new Set(); // fechas con marcador FERIADO_ATENDIDO (se atiende)

    todos.forEach(({ ev, calendarId }) => {
      const allDay = !ev.start.dateTime;
      const { start, end } = eventBounds(ev);
      // Con la agenda en Supabase el marcador viene como __tipo, sin el texto en la descripción:
      // sin este chequeo un feriado que SÍ se atiende aparecía como "Reorganizar turnos" (7/12/2026).
      const esMarcadorFeriado = ev.__tipo === 'feriado_atendido' || (allDay && (ev.description || '').includes(FERIADO_ATENDIDO_MARKER));
      if (esMarcadorFeriado) {
        feriadosAtendidos.add(formatArgDay(start));
        return;
      }
      const esBloqueo = allDay || (ev.description || '').includes(BLOCK_MARKER);

      if (esBloqueo) {
        // Los bloqueos (día completo u horario puntual) solo se crean en CALENDAR_ID
        // — ver bloqueo-dia.js / bloquear-horario.js / architecture.md.
        if (calendarId === CALENDAR_ID) {
          bloqueos.push({ start, end, fecha: formatArgDay(start) });
        }
        return;
      }

      turnos.push({ start, end });

      // "Agregar teléfono"/"Agregar DNI" solo para turnos dentro de la ventana corta —
      // el turno en sí ya se agregó a `turnos` arriba con la ventana larga, para que el
      // cruce con bloqueos lejanos funcione igual. El DNI no es obligatorio al crear un
      // turno (ver el pedido) — por eso, si falta, queda como recordatorio acá en vez de
      // bloquear la carga.
      if (start < limiteSinTelefono) {
        const ficha = fichaPorTurno(ev);
        const telefono = extraerTelefono(ev.description);
        if (!telefono && !ficha?.telefono) {
          sinTelefono.push({
            id: ev.id,
            calendarId,
            title: ev.summary || '',
            start: start.toISOString(),
          });
        }
        if (!normalizarDni(extraerDni(ev.description)) && !normalizarDni(ficha?.dni)) {
          sinDni.push({
            id: ev.id,
            calendarId,
            title: ev.summary || '',
            start: start.toISOString(),
          });
        }
      }
    });

    const reorganizar = bloqueos
      .map((b) => ({
        fecha: b.fecha,
        cantidadTurnos: turnos.filter((t) => t.start < b.end && t.end > b.start).length,
      }))
      .filter((b) => b.cantidadTurnos > 0)
      .sort((a, b) => a.fecha.localeCompare(b.fecha));

    // "¿Se atiende este día?" (feature 2026-08-24): feriados en la ventana corta (14
    // días) que todavía no se decidieron — sin bloqueo ese día (ya se decidió "no") y
    // sin marcador de atendido (ya se decidió "sí"). Una tarea por feriado, para que la
    // secretaria responda con un toque (Sí = marcador, No = bloqueo de día completo).
    const bloqueosPorFecha = new Set(bloqueos.map((b) => b.fecha));
    const feriados = [];
    for (let i = 0; i < RANGO_SIN_TELEFONO_DIAS; i++) {
      const dia = new Date(desde.getTime() + i * 24 * 60 * 60000);
      const fechaStr = formatArgDay(dia);
      if (bloqueosPorFecha.has(fechaStr) || feriadosAtendidos.has(fechaStr)) continue;
      const feriado = await esFeriado(fechaStr);
      if (feriado) {
        feriados.push({ fecha: fechaStr, nombre: feriado.nombre, tipo: feriado.tipo });
      }
    }

    sinTelefono.sort((a, b) => new Date(a.start) - new Date(b.start));
    sinDni.sort((a, b) => new Date(a.start) - new Date(b.start));

    res.status(200).json({ sinTelefono, sinDni, reorganizar, feriados });
  } catch (err) {
    console.error(err);
    res.status(200).json({ sinTelefono: [], sinDni: [], reorganizar: [], feriados: [] });
  }
}

// Próximo día bloqueado por completo a partir de hoy — resumen del sidebar.
// (Fusionado desde proximo-bloqueo.js, mismo horizonte que RANGO_REORGANIZAR_DIAS.)
async function proximoBloqueo(req, res) {
  try {
    if (process.env.SUPABASE_AGENDA_PRIMARY === '1') {
      const now = new Date();
      const timeMax = new Date(now.getTime() + RANGO_REORGANIZAR_DIAS * 24 * 60 * 60000);
      const data = await leerAgendaRpc('consultorio_agenda_proximo_bloqueo', { p_desde: now.toISOString(), p_hasta: timeMax.toISOString() }, { timeoutMs: 2200 });
      if (data !== null) {
        const row = Array.isArray(data) ? data[0] : data;
        return res.status(200).json({ date: row?.date || row?.fecha || null });
      }
    }
    const calendar = getCalendarClient();
    const now = new Date();
    const timeMax = new Date(now.getTime() + RANGO_REORGANIZAR_DIAS * 24 * 60 * 60000);

    const { data } = await calendar.events.list({
      calendarId: CALENDAR_ID,
      q: BLOCK_MARKER,
      timeMin: now.toISOString(),
      timeMax: timeMax.toISOString(),
      singleEvents: true,
      orderBy: 'startTime',
      maxResults: 50,
    });

    const bloqueoDia = (data.items || []).find(
      (ev) => !ev.start.dateTime && (ev.description || '').includes(BLOCK_MARKER)
    );

    res.status(200).json({ date: bloqueoDia ? bloqueoDia.start.date : null });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'No se pudo consultar.' });
  }
}


// ---------- FASE 2/3 — SISTEMA CENTRALIZADO DE PACIENTES (2026-08-25) ----------

// Listado central de pacientes: GET ?modo=pacientes-central&q=. Todas las fuentes
// (fichas + turnos + creados desde gestión) unificadas en la planilla consolidada.
// Filtra por nombre/apellido/DNI/teléfono/email (substring normalizado). Sin q devuelve
// la lista completa (hasta 2000). Si algo falla, fallback seguro a lista vacía.
async function pacientesCentral(req, res) {
  try {
    const q = String(req.query.q || '').trim().toLowerCase();
    // El listado completo (sin búsqueda) sigue leyendo el consolidado: trae asistencia y email que Supabase aún no tiene.
    const supabase = q ? await buscarPacientesSupabase(q, { limite: 500 }) : null;
    if (supabase?.length) {
      return res.status(200).json(supabase.map((f) => ({ nombre: f.nombre, apellido: f.apellido, dni: f.dni, telefono: f.telefono,
        email: '', conFicha: !!f.id, fichaId: f.id || '', origen: 'supabase', actualizado: '', turnosPasados: 0, turnosAsistidos: 0, visitas: 0, ultimaVisita: '', calcActualizado: '' })));
    }
    let filas = await listarPacientesConsolidados({ cache: true });
    if (q) {
      const qNorm = normalizarTexto(q);
      const qDni = q.replace(/\D/g, '');
      filas = filas.filter((f) =>
        normalizarTexto(`${f.nombre} ${f.apellido}`).includes(qNorm) ||
        (qDni && normalizarDni(f.dni).includes(qDni)) ||
        normalizarTexto(f.telefono).includes(qNorm) ||
        String(f.email || '').toLowerCase().includes(q)
      );
    }
    // Lista completa: sin q se devuelven todos (la sección Pacientes de /gestion la
    // muestra entera con su contador arriba, pedido 2026-08-25). Con q, los matches.
    let resultado = filas.slice(0, q ? 500 : 2000).map((f) => ({
      nombre: f.nombre, apellido: f.apellido, dni: f.dni, telefono: f.telefono,
      email: f.email, conFicha: !!f.fichaId, fichaId: f.fichaId || '', origen: f.origen,
      actualizado: f.actualizado,
      // Estadísticas de asistencia (columnas I..M, las calcula el cron de 5:30 o el
      // botón "Actualizar" de /gestion — ver lib/asistenciaPacientes.js, 2026-08-25).
      turnosPasados: f.turnosPasados || 0,
      turnosAsistidos: f.turnosAsistidos || 0,
      visitas: f.visitas || 0,
      ultimaVisita: f.ultimaVisita || '',
      calcActualizado: f.calcActualizado || '',
    }));

    // PLAN B (lección 2026-08-25): si la planilla consolidada no trae resultados (está
    // vacía/incompleta o la búsqueda no matchea), caer a la búsqueda en Calendar para que
    // el buscador NUNCA quede vacío — la sección Pacientes no puede romperse por la
    // planilla. Se marca el origen para que la UI lo muestre igual.
    if (resultado.length === 0 && q) {
      try {
        const desdeC = new Date();
        desdeC.setFullYear(desdeC.getFullYear() - 2);
        const hastaC = new Date();
        hastaC.setMonth(hastaC.getMonth() + 3);
        const calendar = getCalendarClient();
        const [p, s] = await Promise.all([
          conReintentos(() => calendar.events.list({ calendarId: CALENDAR_ID, timeMin: desdeC.toISOString(), timeMax: hastaC.toISOString(), singleEvents: true, maxResults: 2500 })),
          conReintentos(() => calendar.events.list({ calendarId: SOBRETURNOS_CALENDAR_ID, timeMin: desdeC.toISOString(), timeMax: hastaC.toISOString(), singleEvents: true, maxResults: 2500 })),
        ]);
        const qNorm = normalizarTexto(q);
        const vistos = new Map();
        [...(p.data.items || []), ...(s.data.items || [])].forEach((ev) => {
          if ((ev.description || '').includes(BLOCK_MARKER)) return;
          const titulo = (ev.summary || '').trim();
          if (!titulo || !normalizarTexto(titulo).includes(qNorm)) return;
          const key = normalizarTexto(titulo) + '|' + normalizarDni(extraerDni(ev.description));
          if (!vistos.has(key)) {
            const partes = titulo.split(' ');
            vistos.set(key, {
              nombre: partes.shift() || '', apellido: partes.join(' '), dni: extraerDni(ev.description),
              telefono: extraerTelefono(ev.description), email: '', conFicha: false, fichaId: '', origen: 'turno', actualizado: '',
            });
          }
        });
        if (vistos.size) resultado = [...vistos.values()].slice(0, 100);
      } catch (err) {
        console.warn('[buscar.js] fallback a Calendar falló:', err?.message || err);
      }
    }

    res.status(200).json(resultado);
  } catch (err) {
    console.error(err);
    res.status(200).json([]);
  }
}

// Perfil central: GET ?modo=perfil-paciente&dni= (o &identidad= con teléfono normalizado).
// Devuelve los datos centrales + la lista de turnos del paciente (pasados y futuros,
// ambos calendarios, ±1 año) + si tiene ficha. Solo lectura — la edición va por
// api/gestion/pacientes.js (accion 'actualizar-paciente-central').
async function perfilPaciente(req, res) {
  try {
    // Un DNI de relleno (22222222) no identifica: se busca por teléfono.
    const dni = normalizarDni(req.query.dni) ? String(req.query.dni).trim() : '';
    const telefono = String(req.query.telefono || '').trim();
    const coincidencias = dni || telefono ? await buscarPacientesSupabase(dni || telefono, { limite: 20 }) : null;
    // Sin DNI, el teléfono puede ser el de toda la familia: manda la ficha elegida y, si no la hay, el nombre. Con duda, nadie.
    const { ficha = '', nombre = '' } = req.query;
    const mismoTel = dni ? [] : (coincidencias || []).filter((p) => String(p.telefono || '').replace(/\D/g, '').slice(-10) === telefono.replace(/\D/g, '').slice(-10));
    const elegidos = ficha ? mismoTel.filter((p) => p.id === ficha) : nombre ? mismoTel.filter((p) => palabrasNombre(p.nombre, p.apellido) === palabrasNombre(nombre)) : mismoTel;
    const sinDni = elegidos.filter((p) => !normalizarDni(p.dni)), unicos = sinDni.length ? sinDni : elegidos;
    const pacienteSupabase = dni ? coincidencias?.find((p) => normalizarDni(p.dni) === normalizarDni(dni)) : (unicos.length === 1 ? unicos[0] : null);
    const paciente = (pacienteSupabase && { nombre: pacienteSupabase.nombre, apellido: pacienteSupabase.apellido, dni: pacienteSupabase.dni,
      telefono: pacienteSupabase.telefono, fichaId: pacienteSupabase.id, origen: 'supabase', ficha_json: pacienteSupabase.ficha_json })
      || ((process.env.SUPABASE_WRITES_PRIMARY !== '1') && (dni ? await buscarPacienteConsolidadoPorDni(dni, { cache: true }) : (telefono ? await buscarPacienteConsolidadoPorTelefono(telefono, { cache: true }) : null)));
    if (!paciente) {
      return res.status(200).json({ encontrado: false });
    }
    const ahora = new Date();
    const desde = new Date(ahora.getTime() - 365 * 24 * 60 * 60000);
    const hasta = new Date(ahora.getTime() + 365 * 24 * 60 * 60000);

    const turnos = [];
    const dniNorm = normalizarDni(dni || paciente.dni);
    if (process.env.SUPABASE_AGENDA_PRIMARY === '1') {
      const eventos = await eventosAgenda(desde.toISOString(), hasta.toISOString());
      if (eventos === null) return res.status(503).json({ error: 'No se pudo leer la agenda en Supabase.' });
      // Los asignados a mano a esta ficha también son turnos suyos (y los asignados a otra, no).
      const personaDe = (ev) => ({ id: ev.id, dni: extraerDni(ev.description) || ev.__dni, nombre: ev.summary, telefono: extraerTelefono(ev.description) || ev.__telefono });
      const reales = eventos.filter((ev) => ev.__tipo === 'turno' || ev.__tipo === 'sobreturno');
      const vinculo = await buscarVinculos(reales.map(personaDe));
      reales.forEach((ev) => {
        const x = personaDe(ev), delTurno = vinculo.delTurno(x), dePersona = vinculo(x);
        const evDni = normalizarDni(x.dni);
        const matcheaDni = evDni && evDni === dniNorm;
        const matcheaNombre = !evDni && !dePersona && (ev.summary || '').trim() === `${paciente.nombre} ${paciente.apellido}`.trim();
        if (delTurno ? delTurno !== paciente.fichaId : !matcheaDni && !(dePersona && dePersona === paciente.fichaId) && !matcheaNombre) return;
        const inicio = ev.start?.dateTime;
        const fin = ev.end?.dateTime;
        if (!inicio || !fin) return;
        turnos.push({ eventId: ev.id, calendarId: '', title: ev.summary || '', start: new Date(inicio).toISOString(), end: new Date(fin).toISOString(), tipo: ev.__tipo || 'turno', confirmado: /Confirmado:\s*S[ií]/i.test(ev.description || ''), telefono: extraerTelefono(ev.description) });
      });
    } else {
    const calendar = getCalendarClient();
    for (const calendarId of [CALENDAR_ID, SOBRETURNOS_CALENDAR_ID]) {
      let pageToken;
      do {
        const { data } = await conReintentos(() => calendar.events.list({
          calendarId,
          timeMin: desde.toISOString(),
          timeMax: hasta.toISOString(),
          singleEvents: true,
          maxResults: 2500,
          pageToken,
        }));
        for (const ev of data.items || []) {
          if ((ev.description || '').includes(BLOCK_MARKER)) continue;
          // matchear por DNI exacto cuando el evento lo tiene; si no, por título igual
          const evDni = normalizarDni(extraerDni(ev.description));
          const matcheaDni = evDni && evDni === dniNorm;
          const matcheaNombre = !evDni && (ev.summary || '').trim() === `${paciente.nombre} ${paciente.apellido}`.trim();
          if (!matcheaDni && !matcheaNombre) continue;
          const { start, end } = eventBounds(ev);
          turnos.push({
            eventId: ev.id, calendarId, title: ev.summary || '',
            start: start.toISOString(), end: end.toISOString(),
            tipo: !ev.start.dateTime ? 'bloqueo' : (calendarId === SOBRETURNOS_CALENDAR_ID ? 'sobreturno' : 'turno'),
            confirmado: /Confirmado:\s*S[ií]/i.test(ev.description || ''),
            telefono: extraerTelefono(ev.description),
          });
        }
        pageToken = data.nextPageToken;
      } while (pageToken);
    }
    }
    turnos.sort((a, b) => new Date(a.start) - new Date(b.start));

    // Prestaciones de obra social: viven en la ficha (tabla J:M). Si el paciente tiene
    // ficha, se devuelven las últimas 8 con su estado — el perfil central las muestra sin
    // salir de /gestion (Fase 3 completa).
    let prestaciones = [];
    if (paciente.ficha_json && Array.isArray(paciente.ficha_json.prestacionesObraSocial)) {
      prestaciones = paciente.ficha_json.prestacionesObraSocial.slice(-8).reverse();
    }
    if (paciente.fichaId && !String(paciente.fichaId).startsWith('sb-') && !paciente.ficha_json && process.env.SUPABASE_WRITES_PRIMARY !== '1') {
      try {
        const sheets = getPacientesSheetsClient();
        const { data: pres } = await conReintentos(() => sheets.spreadsheets.values.get({ spreadsheetId: paciente.fichaId, range: rangoPrestacionesObraSocial() }));
        const limpiar = (v) => (v === true || v === false || v === 'TRUE' || v === 'FALSE') ? '' : (v || '');
        prestaciones = (pres.data.values || [])
          .map((row) => ({ fecha: row[0] || '', tratamiento: limpiar(row[1]), codigo: limpiar(row[2]), autorizado: row[3] === true || row[3] === 'TRUE' }))
          .filter((p) => p.fecha || p.tratamiento || p.codigo)
          .slice(-8)
          .reverse();
      } catch (err) {
        console.warn('[buscar.js] no se pudieron leer las prestaciones del perfil:', err?.message || err);
      }
    }

    res.status(200).json({
      encontrado: true,
      paciente: {
        nombre: paciente.nombre, apellido: paciente.apellido, dni: paciente.dni,
        telefono: paciente.telefono, email: paciente.email,
        conFicha: !!paciente.fichaId, fichaId: paciente.fichaId || '', origen: paciente.origen,
      },
      turnos,
      prestaciones,
    });
  } catch (err) {
    console.error(err);
    res.status(200).json({ encontrado: false });
  }
}

