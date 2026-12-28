// Planilla "Pacientes consolidados" (ver el pedido, 2026-08-14) — fuente única de verdad
// para dos cosas que antes escaneaban Calendar/Drive por separado en cada request (poco
// confiable y lento): el autocompletado de nombre->teléfono/DNI de /gestion, y la sección
// "Pacientes en total" del panel /admin. Vive en PACIENTES_FOLDER_ID, mismo patrón de
// auto-provisión que la hoja de mapeo teléfono-ficha (ver api/gestion/pacientes.js).
//
// Una fila por persona. Criterio de identidad (SISTEMA CENTRALIZADO DE PACIENTES,
// 2026-08-25): el DNI es el identificador principal cuando está disponible; el teléfono
// normalizado (últimos 10 dígitos) queda como identificador secundario. Si una fila tiene
// fichaId, esos datos (nombre/apellido/dni) SIEMPRE ganan sobre lo que traiga un turno
// para la misma persona — la ficha es la fuente más confiable. El email es un dato
// central más (se completa desde los turnos y desde el perfil del paciente).
//
// Un paciente puede no tener teléfono ni DNI todavía (Ayelen da el turno con datos
// faltantes y se completan después — ver pedido 2026-08-25): la fila se crea igual con
// lo que haya; se identifica por lo que tenga.
//
// Se mantiene al día con escrituras puntuales (upsertPacienteConsolidado), no con un
// escaneo completo periódico — se llama desde cada lugar que crea/edita una ficha o un
// turno con nombre/teléfono/DNI (crearPaciente, escribirCampoEnSheet, crear-turno.js,
// agregar-telefono.js, agregar-dni.js, evento.js al mover con nombre nuevo). Todas esas
// llamadas son best-effort: si la planilla falla, nunca tira ni bloquea el flujo
// principal (crear el turno, guardar la ficha) — ver el catch de acá abajo.
import { getPacientesSheetsClient, getPacientesDriveClient } from './googleOAuthPacientes.js';
import { formatearDniConPuntos } from './dni.js';
import { conReintentos } from './retry.js';
import { leerFilasConsolidados } from './leerFilasConsolidados.js';
import { PACIENTES_FOLDER_ID, SHEET_NAME, normalizarTelefonoMapeo, normalizarDni } from './pacientesSheet.js';
import { guardarVinculo } from './vinculosFicha.js';
import { mismaPersonaEstricta } from './identidadTurno.js';
import { leerFichaSupabase } from './fichaDesdeSupabase.js';
import { buscarPacientesSupabase } from './busquedaSupabase.js';
import { consolidadosActivos, listarConsolidadosSupabase, upsertConsolidadoSupabase, guardarAsistenciaSupabase } from './consolidadosSupabase.js';

export const PACIENTES_CONSOLIDADOS_NAME = 'Pacientes consolidados (no tocar)';
// Columnas A..H: datos del paciente (ver el encabezado). Columnas I..M: ESTADÍSTICAS DE
// ASISTENCIA (2026-08-25) — las escribe un cálculo diario (cron 5:30 + botón manual en
// /gestion), NO los upserts normales (que solo tocan A..H y nunca pisan estas). Son:
//   I turnosPasados | J turnosAsistidos | K visitas (días con movimiento ≤ hoy)
//   L ultimaVisita (AAAA-MM-DD) | M calcActualizado (timestamp ISO del cálculo)
// Reglas (preguntas del usuario, ver decisions.md): asistió = hay movimiento válido ese
// día; el % se calcula POR TURNO (si hubo movimiento ese día, todos los turnos de ese
// día cuentan); denominador = turnos pasados (fecha anterior a hoy; los cancelados se
// borran, no cuentan); visitas = días con movimiento (incluye urgencias sin turno).
const ENCABEZADOS = ['telefono', 'nombre', 'apellido', 'dni', 'fichaId', 'origen', 'actualizado', 'email',
  'turnosPasados', 'turnosAsistidos', 'visitas', 'ultimaVisita', 'calcActualizado'];

let cacheSheetId = null;
async function getOrCreateConsolidadosSheetId() {
  if (cacheSheetId) return cacheSheetId;
  const drive = getPacientesDriveClient();
  const sheets = getPacientesSheetsClient();
  const { data } = await conReintentos(() => drive.files.list({
    q: `'${PACIENTES_FOLDER_ID}' in parents and name = '${PACIENTES_CONSOLIDADOS_NAME}' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`,
    fields: 'files(id)',
  }));
  if (data.files && data.files.length) {
    cacheSheetId = data.files[0].id;
    // Migración idempotente del encabezado (2026-08-25): la planilla existente tenía 7
    // columnas; se agrega la columna H "email" si no está (1 sola escritura, segura).
    await asegurarEncabezado(sheets, cacheSheetId);
    return cacheSheetId;
  }
  const creada = await conReintentos(() => sheets.spreadsheets.create({
    requestBody: { properties: { title: PACIENTES_CONSOLIDADOS_NAME } },
    fields: 'spreadsheetId',
  }));
  const id = creada.data.spreadsheetId;
  await conReintentos(() => sheets.spreadsheets.values.update({
    spreadsheetId: id,
    range: 'A1:M1',
    valueInputOption: 'RAW',
    requestBody: { values: [ENCABEZADOS] },
  }));
  // Recién creada vive en "Mi unidad" — se mueve a la carpeta de Pacientes para que
  // quede junto a todo lo demás (mismo criterio que getOrCreateMapeoSheetId).
  await conReintentos(() => drive.files.update({ fileId: id, addParents: PACIENTES_FOLDER_ID, fields: 'id' }));
  cacheSheetId = id;
  return id;
}

// Asegura que la primera fila tenga el encabezado completo (hasta M1, con las columnas
// de estadísticas de asistencia). Idempotente: si la última columna esperada ya está,
// no escribe nada.
async function asegurarEncabezado(sheets, sheetId) {
  try {
    const { data } = await conReintentos(() => sheets.spreadsheets.values.get({ spreadsheetId: sheetId, range: 'A1:M1' }));
    const fila = (data.values && data.values[0]) || [];
    const completo = ENCABEZADOS.every((nombre, i) => String(fila[i] || '').trim() === nombre);
    if (completo) return;
    await conReintentos(() => sheets.spreadsheets.values.update({
      spreadsheetId: sheetId,
      range: 'A1:M1',
      valueInputOption: 'RAW',
      requestBody: { values: [ENCABEZADOS] },
    }));
  } catch (err) {
    console.warn('[pacientesConsolidados] no se pudo asegurar el encabezado:', err?.message || err);
  }
}

// Por defecto lee SIEMPRE de Google (las funciones que escriben dependen de `fila` exacta).
// Solo las lecturas puras piden { cache: true }: copia en Supabase, válida únicamente si la
// planilla no cambió desde que se guardó (se compara contra modifiedTime de Drive).
export async function leerFilas(sheets, sheetId, { cache = false } = {}) {
  const usarCache = cache && process.env.SUPABASE_READS === '1' && process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY;
  if (!usarCache) return leerFilasConsolidados(sheets, sheetId, { env: {} });
  return leerFilasConsolidados(sheets, sheetId, { drive: getPacientesDriveClient() });
}

function normalizarNombreConsolidado(str) {
  return (str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

// La función de la base busca sola por DNI, ficha o (sin DNI) SOLO teléfono, y pisa lo que encuentra: el
// alta de un chico con el celular del padre se llevaba la fila del padre. Por eso la fila se elige acá.
const conDni = (f) => !!normalizarDni(f.dni);
async function escribirFilaSupabase({ id, ...f }) {
  if (id) return upsertConsolidadoSupabase({ id: String(id), ...f });
  const filas = (await listarConsolidadosSupabase()) || [], dni = normalizarDni(f.dni), ficha = (x) => x.ficha_id ?? x.fichaId ?? '';
  const propias = f.fichaId ? filas.filter((x) => ficha(x) === f.fichaId) : [];
  const delDni = dni ? filas.filter((x) => normalizarDni(x.dni) === dni) : [];
  const libres = filas.filter((x) => !ficha(x) && !(dni && conDni(x)) && mismaPersonaEstricta(f, x));
  const fila = propias.find((x) => dni && normalizarDni(x.dni) === dni) || propias.find((x) => !dni || !conDni(x))
    || (f.fichaId ? delDni.find((x) => !ficha(x)) : delDni[0]) || (libres.length === 1 ? libres[0] : null);
  if (fila) return upsertConsolidadoSupabase({ id: String(fila.id), ...f });
  if (dni && !delDni.length && !propias.length) return upsertConsolidadoSupabase(f);
  const op = { fetchImpl: (u, o) => fetch(u, { ...o, signal: AbortSignal.timeout(3000) }), limite: 20 };
  // Ese DNI figura en la fila de otra ficha: si aquella ficha ya no lo tiene, la fila quedó vieja y se corrige.
  for (const x of f.fichaId ? delDni.filter((y) => ficha(y) !== f.fichaId) : []) {
    const real = (await leerFichaSupabase(ficha(x), op))?.campos;
    // Si aquella ficha se borró, tampoco lo tiene: entre las fichas vivas, ese DNI es solo de esta.
    const vivas = real && normalizarDni(real.dni) !== dni ? null : ((await buscarPacientesSupabase(dni, op)) || []).filter((p) => normalizarDni(p.dni) === dni);
    if (vivas && !(vivas.length === 1 && vivas[0].id === f.fichaId)) continue;
    await upsertConsolidadoSupabase({ id: String(x.id), dni: !vivas && normalizarDni(real.dni) ? formatearDniConPuntos(real.dni) : '-' });
  }
  // Fila nueva sin que la base la confunda con otra: primero solo el nombre, después (por id) el resto.
  const r = await upsertConsolidadoSupabase({ ...f, dni: '', telefono: '', fichaId: propias.length ? '' : f.fichaId });
  return r.ok && r.fila?.id ? upsertConsolidadoSupabase({ id: String(r.fila.id), ...f }) : r;
}

// La ficha cambió nombre, DNI o teléfono: su fila del registro (con la que se reconocen los turnos) cambia igual.
// La base no deja vaciar un dato, así que lo borrado se guarda como "-" y se lee vacío.
export async function sincronizarFichaConsolidada(fichaId, antes = {}, ahora = {}) {
  if (!consolidadosActivos() || !fichaId) return;
  try {
    const propias = ((await listarConsolidadosSupabase()) || []).filter((x) => (x.ficha_id ?? x.fichaId) === fichaId);
    const da = normalizarDni(antes.dni), dn = normalizarDni(ahora.dni), dato = (c) => String(ahora[c] || '').trim() || (String(antes[c] || '').trim() ? '-' : '');
    const fila = propias.find((x) => dn && normalizarDni(x.dni) === dn) || propias.find((x) => da && normalizarDni(x.dni) === da) || propias.find((x) => !conDni(x));
    const f = { nombre: ahora.nombre || '', apellido: ahora.apellido || '', telefono: dato('telefono'), dni: dn ? formatearDniConPuntos(ahora.dni) : da ? '-' : '', fichaId, origen: 'ficha' };
    await escribirFilaSupabase({ ...f, id: fila?.id });
  } catch (err) { console.warn('[pacientesConsolidados] sincronizar ficha:', err?.message || err); }
}

// Al fusionar, las filas de la ficha que se va pasan a la que queda (si no, sus turnos apuntan a una ficha borrada).
export async function moverFichaConsolidada(de, a) {
  if (!consolidadosActivos()) return true;
  const filas = await listarConsolidadosSupabase(); if (!filas) return false;
  let ok = true;
  for (const f of filas.filter((x) => (x.ficha_id ?? x.fichaId) === de)) ok = (await upsertConsolidadoSupabase({ id: String(f.id), fichaId: a })).ok === true && ok;
  return ok;
}

// Best-effort a propósito: nunca tira. Identidad: si viene DNI, se busca primero por DNI
// (identificador principal del paciente); si no, por teléfono normalizado (secundario).
// Si no hay ni DNI ni teléfono no hay con qué matchear y la fila no se escribe.
export async function upsertPacienteConsolidado({ telefono, nombre, apellido, dni: dniCrudo, fichaId, origen, email, id }) {
  const dni = formatearDniConPuntos(dniCrudo);
  const telNorm = normalizarTelefonoMapeo(telefono);
  const dniNorm = normalizarDni(dni);
  if (!telNorm && !dniNorm) return;

  if (consolidadosActivos()) {
    // Un resultado incierto nunca se repite en Sheets.
    try { await escribirFilaSupabase({ id, telefono: telefono || '', nombre: nombre || '', apellido: apellido || '', dni: dniNorm ? dni : '', fichaId: fichaId || '', origen: origen || 'turno', email: email || '' }); }
    catch (err) { console.warn('[pacientesConsolidados] upsert Supabase:', err?.message || err); }
    return;
  }


  try {
    const sheetId = await getOrCreateConsolidadosSheetId();
    const sheets = getPacientesSheetsClient();
    const filas = await leerFilas(sheets, sheetId);
    const ahora = new Date().toISOString();

    const porDni = dniNorm ? filas.find((f) => f.dni && normalizarDni(f.dni) === dniNorm) : null;
    const porTelefono = telNorm ? filas.find((f) => f.telefono && normalizarTelefonoMapeo(f.telefono) === telNorm) : null;

    // Si hay una fila para el DNI y OTRA distinta para el teléfono (datos que antes
    // estaban separados), se unifican en la fila del DNI y se borra la del teléfono —
    // mismo paciente con dos registros. Nunca se pierde la ficha (se preserva la que
    // tenga fichaId; si las dos tienen, gana la del DNI y la otra ficha queda intacta
    // en Drive, solo se desvincula de la planilla).
    if (porDni && porTelefono && porDni.fila !== porTelefono.fila) {
      const fusion = porDni;
      const fichaDeLaOtra = porTelefono.fichaId;
      const nombreFinal = fusion.nombre || porTelefono.nombre;
      const apellidoFinal = fusion.apellido || porTelefono.apellido;
      const emailFinal = fusion.email || porTelefono.email;
      const fichaIdFinal = fusion.fichaId || porTelefono.fichaId;
      const telefonoFinal = fusion.telefono || porTelefono.telefono || telefono;
      await conReintentos(() => sheets.spreadsheets.values.update({
        spreadsheetId: sheetId,
        range: `A${fusion.fila}:H${fusion.fila}`,
        valueInputOption: 'RAW',
        requestBody: { values: [[telefonoFinal, nombreFinal, apellidoFinal, fusion.dni || dni, fichaIdFinal, fichaIdFinal ? 'ficha' : (fusion.origen || 'turno'), ahora, emailFinal]] },
      }));
      await conReintentos(() => sheets.spreadsheets.values.clear({ spreadsheetId: sheetId, range: `A${porTelefono.fila}:H${porTelefono.fila}` }));
      if (fichaDeLaOtra && !fusion.fichaId) {
        // la ficha de la fila absorbida se re-vincula a la fila ganadora
      }
      return;
    }

    const existente = porDni || porTelefono;

    if (!existente) {
      await conReintentos(() => sheets.spreadsheets.values.append({
        spreadsheetId: sheetId,
        range: 'A:H',
        valueInputOption: 'RAW',
        insertDataOption: 'INSERT_ROWS',
        requestBody: { values: [[telefono || '', nombre || '', apellido || '', dni || '', fichaId || '', origen || 'turno', ahora, email || '']] },
      }));
      return;
    }

    // Si la fila existente ya tiene ficha y esta llamada no trae una (viene de un turno),
    // la ficha gana — solo se completan huecos, nunca se pisa un dato real de la ficha.
    const esFichaGanadora = existente.fichaId && !fichaId;
    const nombreFinal = esFichaGanadora ? (existente.nombre || nombre) : (nombre || existente.nombre);
    const apellidoFinal = esFichaGanadora ? (existente.apellido || apellido) : (apellido || existente.apellido);
    const dniFinal = esFichaGanadora ? (existente.dni || dni) : (dni || existente.dni);
    const fichaIdFinal = fichaId || existente.fichaId;
    const telefonoFinal = esFichaGanadora ? (existente.telefono || telefono) : (telefono || existente.telefono);
    const emailFinal = email || existente.email;

    await conReintentos(() => sheets.spreadsheets.values.update({
      spreadsheetId: sheetId,
      range: `A${existente.fila}:H${existente.fila}`,
      valueInputOption: 'RAW',
      requestBody: { values: [[telefonoFinal, nombreFinal, apellidoFinal, dniFinal, fichaIdFinal, fichaIdFinal ? 'ficha' : (existente.origen || 'turno'), ahora, emailFinal]] },
    }));
  } catch (err) {
    console.warn('[pacientesConsolidados] no se pudo sincronizar la planilla consolidada:', err?.message || err);
  }
}

// Búsqueda por DNI (identificador principal) — para el buscador de pacientes de /gestion
// y para el perfil central. Coincidencia exacta por dígitos.
export async function buscarPacienteConsolidadoPorDni(dni, { cache = false } = {}) {
  const dniNorm = normalizarDni(dni);
  if (!dniNorm) return null;
  if (consolidadosActivos()) return (await listarPacientesConsolidados({ cache }))?.find((f) => f.dni && normalizarDni(f.dni) === dniNorm) || null;
  const sheetId = await getOrCreateConsolidadosSheetId();
  const sheets = getPacientesSheetsClient();
  const filas = await leerFilas(sheets, sheetId, { cache });
  return filas.find((f) => f.dni && normalizarDni(f.dni) === dniNorm) || null;
}

// Autocompletado de /gestion (ver el pedido) — sustituye el escaneo de turnos por
// nombre en Calendar, que fallaba cuando el nombre del turno no coincidía exacto con el
// de la ficha o cuando el paciente no tenía ningún turno reciente con teléfono cargado.
// Coincidencia por substring, igual que antes; ante varios candidatos, gana el que tiene
// ficha y, a igualdad, el más recientemente actualizado.
export async function buscarPacienteConsolidadoPorNombre(nombreBuscado, { cache = false } = {}) {
  if (consolidadosActivos()) {
    const norm = normalizarNombreConsolidado(nombreBuscado);
    return (await listarPacientesConsolidados({ cache })).filter((f) => normalizarNombreConsolidado(`${f.nombre} ${f.apellido}`).includes(norm)).sort((a, b) => Number(!!b.fichaId) - Number(!!a.fichaId) || new Date(b.actualizado || 0) - new Date(a.actualizado || 0))[0] || null;
  }
  const sheetId = await getOrCreateConsolidadosSheetId();
  const sheets = getPacientesSheetsClient();
  const filas = await leerFilas(sheets, sheetId, { cache });
  const normalizado = normalizarNombreConsolidado(nombreBuscado);
  if (!normalizado) return null;

  const candidatos = filas.filter((f) => normalizarNombreConsolidado(`${f.nombre} ${f.apellido}`).includes(normalizado));
  candidatos.sort((a, b) => {
    const porFicha = (b.fichaId ? 1 : 0) - (a.fichaId ? 1 : 0);
    if (porFicha !== 0) return porFicha;
    return new Date(b.actualizado || 0) - new Date(a.actualizado || 0);
  });
  return candidatos[0] || null;
}

// Base de "Pacientes en total" del dashboard de /admin — ver el pedido.
export async function listarPacientesConsolidados({ cache = false, fallbackGoogle = true } = {}) {
  if (consolidadosActivos()) {
    const filas = await listarConsolidadosSupabase();
    if (filas !== null) return filas.map((f, i) => ({ ...f, dni: f.dni === '-' ? '' : f.dni, telefono: f.telefono === '-' ? '' : f.telefono, fila: i + 1, fichaId: f.fichaId ?? f.ficha_id ?? '', actualizado: f.actualizado ?? '', turnosPasados: Number(f.turnosPasados ?? f.turnos_pasados ?? 0), turnosAsistidos: Number(f.turnosAsistidos ?? f.turnos_asistidos ?? 0), ultimaVisita: f.ultimaVisita ?? f.ultima_visita ?? '', calcActualizado: f.calcActualizado ?? f.calc_actualizado ?? '' }));
    // Read fallback is safe for normal callers when the primary is unavailable.
    if (!fallbackGoogle) return null;
  }
  const sheetId = await getOrCreateConsolidadosSheetId();
  const sheets = getPacientesSheetsClient();
  return leerFilas(sheets, sheetId, { cache });
}

// (La función reemplazarTodasLasFilas() — solo para el backfill inicial — se eliminó
// definitivamente el 2026-08-24 junto con el backfill, una vez confirmado que la
// planilla "Pacientes consolidados" ya está poblada por los upserts normales. El
// historial de este archivo guarda la función por si algún día hace falta.)

// Edición de datos centrales del paciente (Fase 3, sistema centralizado 2026-08-25).
// Encuentra la fila por la identidad actual (DNI preferente, después teléfono) y la
// reescribe con los campos nuevos — incluido el cambio de DNI/teléfono (la identidad
// futura queda con el valor nuevo, los próximos upserts la encuentran). Campos
// soportados: nombre, apellido, dni, telefono, email. Best-effort (nunca tira).
export async function actualizarPacienteConsolidado({ id, dni, telefono, campos }) {
  const { nombre, apellido, dni: dniNuevo, telefono: telefonoNuevo, email } = campos || {};
  const dniNorm = normalizarDni(dni);
  const telNorm = normalizarTelefonoMapeo(telefono);
  if (!dniNorm && !telNorm) return;

  if (consolidadosActivos()) {
    const filas = await listarPacientesConsolidados({ fallbackGoogle: false });
    // Con id, esa fila y ninguna otra: el celular puede ser el del padre.
    const existente = id ? filas.find((f) => f.id === id) : dniNorm ? filas.find((f) => normalizarDni(f.dni) === dniNorm) : filas.find((f) => normalizarTelefonoMapeo(f.telefono) === telNorm);
    if (!existente) return;
    await upsertConsolidadoSupabase({ id: String(existente.id), telefono: telefonoNuevo != null ? telefonoNuevo : existente.telefono, nombre: nombre != null ? nombre : existente.nombre, apellido: apellido != null ? apellido : existente.apellido, dni: dniNuevo != null ? dniNuevo : existente.dni, email: email != null ? email : existente.email, fichaId: existente.fichaId, origen: existente.origen || 'turno' });
    return;
  }

  try {
    const sheetId = await getOrCreateConsolidadosSheetId();
    const sheets = getPacientesSheetsClient();
    const filas = await leerFilas(sheets, sheetId);
    const existente = dniNorm
      ? filas.find((f) => f.dni && normalizarDni(f.dni) === dniNorm)
      : filas.find((f) => f.telefono && normalizarTelefonoMapeo(f.telefono) === telNorm);
    const ahora = new Date().toISOString();

    const nuevaFila = {
      telefono: telefonoNuevo != null ? telefonoNuevo : (existente ? existente.telefono : telefono || ''),
      nombre: nombre != null ? nombre : (existente ? existente.nombre : ''),
      apellido: apellido != null ? apellido : (existente ? existente.apellido : ''),
      dni: dniNuevo != null ? dniNuevo : (existente ? existente.dni : dni || ''),
      email: email != null ? email : (existente ? existente.email : ''),
      fichaId: existente ? existente.fichaId : '',
      origen: existente ? (existente.fichaId ? 'ficha' : existente.origen) : 'turno',
    };

    const values = [[nuevaFila.telefono, nuevaFila.nombre, nuevaFila.apellido, nuevaFila.dni, nuevaFila.fichaId, nuevaFila.origen, ahora, nuevaFila.email]];
    if (existente) {
      await conReintentos(() => sheets.spreadsheets.values.update({
        spreadsheetId: sheetId, range: `A${existente.fila}:H${existente.fila}`,
        valueInputOption: 'RAW', requestBody: { values },
      }));
    } else {
      await conReintentos(() => sheets.spreadsheets.values.append({
        spreadsheetId: sheetId, range: 'A:H', valueInputOption: 'RAW',
        insertDataOption: 'INSERT_ROWS', requestBody: { values },
      }));
    }
  } catch (err) {
    console.warn('[pacientesConsolidados] no se pudo actualizar el paciente central:', err?.message || err);
  }
}

// Búsqueda por teléfono normalizado (identificador secundario, para pacientes sin DNI).
export async function buscarPacienteConsolidadoPorTelefono(telefono, { cache = false } = {}) {
  const telNorm = normalizarTelefonoMapeo(telefono);
  if (!telNorm) return null;
  if (consolidadosActivos()) return (await listarPacientesConsolidados({ cache })).find((f) => f.telefono && normalizarTelefonoMapeo(f.telefono) === telNorm) || null;
  const sheetId = await getOrCreateConsolidadosSheetId();
  const sheets = getPacientesSheetsClient();
  const filas = await leerFilas(sheets, sheetId, { cache });
  return filas.find((f) => f.telefono && normalizarTelefonoMapeo(f.telefono) === telNorm) || null;
}

// Escribe las estadísticas de asistencia en una fila (columnas I..M). La usa el cálculo
// diario/manual (lib/asistenciaPacientes.js). Nunca toca A..H. Best-effort.
export async function guardarAsistenciaEnFila({ fila, fichaId = '', id = '', turnosPasados, turnosAsistidos, visitas, ultimaVisita }) {
  if (consolidadosActivos()) {
    try { await guardarAsistenciaSupabase({ fichaId, id, turnosPasados: turnosPasados || 0, turnosAsistidos: turnosAsistidos || 0, visitas: visitas || 0, ultimaVisita: ultimaVisita || '' }); }
    catch (err) { console.warn('[pacientesConsolidados] asistencia Supabase:', err?.message || err); }
    return;
  }
  try {
    const sheetId = await getOrCreateConsolidadosSheetId();
    const sheets = getPacientesSheetsClient();
    await conReintentos(() => sheets.spreadsheets.values.update({
      spreadsheetId: sheetId,
      range: `I${fila}:M${fila}`,
      valueInputOption: 'RAW',
      requestBody: {
        values: [[
          turnosPasados || 0, turnosAsistidos || 0, visitas || 0,
          ultimaVisita || '', new Date().toISOString(),
        ]],
      },
    }));
  } catch (err) {
    console.warn('[pacientesConsolidados] no se pudo guardar asistencia:', err?.message || err);
  }
}

// ---------- Asignación de personas "solo turno" a una ficha ----------
function claveNombre(f) {
  return normalizarNombreConsolidado(`${f.nombre} ${f.apellido}`).split(' ').filter(Boolean).sort().join(' ');
}

function distanciaEdicion(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let anterior = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const actual = [i];
    for (let j = 1; j <= b.length; j++) {
      actual[j] = Math.min(actual[j - 1] + 1, anterior[j] + 1, anterior[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    anterior = actual;
  }
  return anterior[b.length];
}

// Candidatas para revisar manualmente. DNI exacto identifica mejor; nombres exactos o
// muy parecidos ayudan cuando falta el DNI. Nunca sugiere una ficha con DNI distinto.
export function candidatasParaFicha(persona, filas, max = 5) {
  const nombrePersona = claveNombre(persona);
  const dniPersona = normalizarDni(persona.dni);
  const porFicha = new Map();
  for (const f of filas) {
    if (!f.fichaId || f.fichaId === persona.fichaId) continue;
    const nombreFicha = claveNombre(f);
    const dniFicha = normalizarDni(f.dni);
    const dniCoincide = !!dniPersona && dniPersona === dniFicha;
    const dniDistinto = !!dniPersona && !!dniFicha && !dniCoincide;
    const distancia = nombrePersona && nombreFicha ? distanciaEdicion(nombrePersona, nombreFicha) : Infinity;
    const similitud = distancia === Infinity ? 0 : 1 - distancia / Math.max(nombrePersona.length, nombreFicha.length, 1);
    if (dniDistinto && similitud !== 1) continue;
    if (!dniCoincide && similitud < 0.78) continue;
    const puntaje = dniDistinto ? 60 : (dniCoincide ? 100 + similitud : (similitud === 1 ? 90 : Math.round(similitud * 80)));
    const actual = porFicha.get(f.fichaId);
    if (!actual || puntaje > actual.puntaje) porFicha.set(f.fichaId, {
      id: f.fichaId,
      nombre: `${f.nombre} ${f.apellido}`.trim(),
      dni: f.dni || '',
      puntaje,
      motivo: dniCoincide ? 'DNI coincidente' : (dniDistinto ? 'Nombre exacto · DNI distinto' : (similitud === 1 ? 'Nombre exacto' : 'Nombre parecido')),
    });
  }
  return [...porFicha.values()].sort((a, b) => b.puntaje - a.puntaje || a.nombre.localeCompare(b.nombre, 'es')).slice(0, max);
}

// fila de la persona -> fichaId, solo cuando el nombre (sin importar orden, tildes ni
// mayúsculas) coincide con UNA sola ficha. Homónimos (2 fichas iguales) no se sugieren.
export function sugerenciasPorNombre(filas) {
  const res = new Map();
  for (const f of filas) {
    if (f.fichaId) continue;
    const candidatas = candidatasParaFicha(f, filas);
    // Un DNI exacto es una clave más fiable que el nombre y permite recuperar
    // diferencias de escritura entre Calendar y la ficha. Si hay dos fichas con
    // ese mismo DNI, el empate deja la asignación para revisión manual.
    if (candidatas.length && candidatas[0].motivo === 'DNI coincidente'
      && candidatas.filter((c) => c.motivo === 'DNI coincidente').length === 1) {
      res.set(f.fila, candidatas[0].id);
      continue;
    }
    // Sin DNI común, solo se asigna nombre exacto cuando tampoco contradice dos
    // DNIs presentes. Nombres parecidos y conflictos quedan como sugerencias.
    if (candidatas.length && candidatas[0].motivo === 'Nombre exacto'
      && candidatas.filter((c) => c.puntaje === candidatas[0].puntaje).length === 1) {
      res.set(f.fila, candidatas[0].id);
    }
  }
  return res;
}

function validarAsignacion(filas, fila, fichaId) {
  const persona = filas.find((f) => f.fila === Number(fila));
  if (!persona || persona.fichaId) return { error: 'Esa persona ya no está sin ficha. Recargá la lista.' };
  if (!persona.telefono && !persona.dni) return { error: 'Sin teléfono ni DNI no se puede vincular.' };
  const dni = normalizarDni(persona.dni);
  if (dni && filas.some((f) => f.fila !== persona.fila && f.fichaId && f.fichaId !== fichaId && normalizarDni(f.dni) === dni)) {
    return { error: 'El DNI de esta persona ya pertenece a otra ficha.' };
  }
  return { persona };
}

async function aplicarAsignacion(persona, fichaId) {
  await upsertPacienteConsolidado({
    telefono: persona.telefono, nombre: persona.nombre, apellido: persona.apellido,
    dni: persona.dni, fichaId, origen: 'ficha', email: persona.email,
    // id (Supabase): escribe EXACTAMENTE la fila elegida en /admin. Sin esto, una persona sin DNI
    // terminaba actualizando la fila propia de la ficha y seguía apareciendo "sin ficha".
    id: persona.id,
  });
}

// La ficha puede no estar (todavía) en la planilla consolidada aunque exista en Drive:
// se verifica leyendo la ficha misma y, si falta en la planilla, se la agrega. Una ficha
// puede quedar vinculada a muchos turnos/personas: no hay límite.
async function asegurarFichaEnPlanilla(filas, fichaId) {
  if (String(fichaId || '').startsWith('sb-')) return true;
  if (filas.some((f) => f.fichaId === fichaId)) return true;
  try {
    const sheets = getPacientesSheetsClient();
    const { data } = await conReintentos(() => sheets.spreadsheets.values.batchGet({
      spreadsheetId: fichaId, ranges: [`${SHEET_NAME}!C5:C7`, `${SHEET_NAME}!C14`],
    }));
    const [nombre = '', apellido = '', dni = ''] = (data.valueRanges?.[0]?.values || []).map((r) => r[0] || '');
    const telefono = data.valueRanges?.[1]?.values?.[0]?.[0] || '';
    await upsertPacienteConsolidado({ telefono, nombre, apellido, dni, fichaId, origen: 'ficha' });
    return true;
  } catch (err) {
    console.warn('[pacientesConsolidados] no se pudo leer la ficha para asignar:', err?.message || err);
    return false;
  }
}

export async function asignarFilaAFicha(fila, fichaId) {
  const filas = await listarPacientesConsolidados();
  const v = validarAsignacion(filas, fila, fichaId);
  if (v.error) return { ok: false, error: v.error };
  if (!(await asegurarFichaEnPlanilla(filas, fichaId))) return { ok: false, error: 'No se pudo leer esa ficha. Probá de nuevo en un momento.' };
  await aplicarAsignacion(v.persona, fichaId);
  // Verificación: antes decía "OK" aunque la fila elegida no se hubiera actualizado.
  if (v.persona.id) {
    const despues = await listarPacientesConsolidados();
    const fila = despues.find((f) => String(f.id) === String(v.persona.id));
    if (fila && fila.fichaId !== fichaId) return { ok: false, error: 'No se pudo guardar la asignación. Avisale a Fausto.' };
  }
  return { ok: true, nombre: `${v.persona.nombre} ${v.persona.apellido}`.trim() };
}

// Asigna hasta `max` coincidencias exactas por nombre; devuelve cuántas quedan.
export async function asignarCoincidenciasExactas(max = 25) {
  const filas = await listarPacientesConsolidados();
  const sug = [...sugerenciasPorNombre(filas)];
  let asignadas = 0, omitidas = 0;
  for (const [fila, fichaId] of sug.slice(0, max)) {
    const v = validarAsignacion(filas, fila, fichaId);
    if (v.error) { omitidas++; continue; }
    await aplicarAsignacion(v.persona, fichaId);
    asignadas++;
  }
  return { asignadas, omitidas, restantes: Math.max(0, sug.length - max) };
}

// Deshace una asignación hecha a mano: la fila de la persona vuelve a "solo turno".
// Solo se permite si la ficha conserva otra fila propia (nunca se toca la fila de la ficha).
export async function desasignarFila(fila) {
  const filas = await listarPacientesConsolidados();
  const p = filas.find((f) => f.fila === Number(fila));
  if (!p || !p.fichaId) return { ok: false, error: 'Esa persona no tiene una ficha asignada.' };
  if (!filas.some((f) => f.fila !== p.fila && f.fichaId === p.fichaId)) {
    return { ok: false, error: 'Esa fila es la propia de la ficha: no se puede desvincular desde acá.' };
  }
  if (consolidadosActivos()) {
    const r = await upsertConsolidadoSupabase({ id: String(p.id), telefono: p.telefono, nombre: p.nombre, apellido: p.apellido, dni: p.dni, email: p.email, fichaId: '', desasignar: true, origen: 'turno' });
    if (!r.ok || r.fila?.ficha_id) return { ok: false, error: 'No se pudo cancelar la asignación. Avisale a Fausto.' };
    return { ok: true, nombre: `${p.nombre} ${p.apellido}`.trim() };
  }
  const sheetId = await getOrCreateConsolidadosSheetId();
  const sheets = getPacientesSheetsClient();
  await conReintentos(() => sheets.spreadsheets.values.update({
    spreadsheetId: sheetId,
    range: `A${p.fila}:H${p.fila}`,
    valueInputOption: 'RAW',
    requestBody: { values: [[p.telefono, p.nombre, p.apellido, p.dni, '', 'turno', new Date().toISOString(), p.email]] },
  }));
  return { ok: true, nombre: `${p.nombre} ${p.apellido}`.trim() };
}

// Asigna una ficha a una persona que viene de un turno y todavía no tiene fila en la
// planilla (o la tiene sin ficha). Identidad: el DNI manda; el teléfono solo si no hay DNI.
// Un teléfono que ya es de otra persona (otro DNI, p. ej. un familiar) no se usa, para no
// fusionar filas ni pisar el DNI de la otra. Devuelve { ok, fila } o { ok:false, error }.
export async function asignarPersonaNuevaAFicha({ id, nombre, dni, telefono, fichaId }) {
  const dniN = normalizarDni(dni);
  const telN = normalizarTelefonoMapeo(telefono);
  if (!fichaId) return { ok: false, error: 'Falta la ficha.' };
  if (!id && !dniN && !telN) return { ok: false, error: 'Sin teléfono ni DNI no se puede vincular.' };
  const previas = await listarPacientesConsolidados();
  if (dniN && previas.some((f) => f.fichaId && f.fichaId !== fichaId && normalizarDni(f.dni) === dniN)) {
    return { ok: false, error: 'El DNI de esta persona ya pertenece a otra ficha.' };
  }
  if (consolidadosActivos()) {
    // La asignación se guarda como vínculo propio y permanente. En el registro de la ficha solo se
    // completa el DNI si faltaba: nunca se le pisa el nombre ni el teléfono con los del turno.
    if (!(await guardarVinculo({ id, dni, nombre, telefono }, fichaId))) return { ok: false, error: 'No se pudo guardar la asignación. Probá de nuevo.' };
    const propia = previas.find((f) => f.fichaId === fichaId);
    if (propia && dniN && !normalizarDni(propia.dni)) await upsertPacienteConsolidado({ id: propia.id, dni, fichaId, origen: 'ficha' });
    return { ok: true, fila: propia?.fila || 0 };
  }
  const telOcupado = dniN && telN && previas.some((f) => normalizarTelefonoMapeo(f.telefono) === telN && normalizarDni(f.dni) !== dniN);
  await upsertPacienteConsolidado({ telefono: telOcupado ? '' : telefono, nombre, apellido: '', dni, fichaId, origen: 'ficha' });
  const despues = await listarPacientesConsolidados();
  const fila = dniN ? despues.find((f) => normalizarDni(f.dni) === dniN) : despues.find((f) => telN && normalizarTelefonoMapeo(f.telefono) === telN);
  if (!fila || fila.fichaId !== fichaId) return { ok: false, error: 'No se pudo confirmar la asignación. Probá de nuevo.' };
  return { ok: true, fila: fila.fila };
}
