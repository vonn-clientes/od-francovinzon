import { fichaVisible } from '../../lib/cuentas.js';
import { listarFotosPerfil, nombreFoto, leerFotoPerfil, mandarFoto } from '../../lib/fotoPerfil.js';
import '../../lib/guardiaSupabase.js';
import { interpretarVisita } from '../../lib/interpreteVisita.js';
import { interpretarOdontograma, limpiarCambios } from '../../lib/interpreteOdontograma.js';
import { leerFichaSupabase } from '../../lib/fichaDesdeSupabase.js';

// Límite simple de pedidos a la IA por instancia (evita loops y gasto): 40 por minuto.
const usoIA = [];
function cupoIA() { const ahora = Date.now(); while (usoIA.length && ahora - usoIA[0] > 60000) usoIA.shift(); if (usoIA.length >= 40) return false; usoIA.push(ahora); return true; }
// Un aviso por tipo de falla cada 15 minutos (no inundar mail y Telegram).
const ultimosAvisosIA = new Map();
function avisoIAUnaVez(clave) { const ahora = Date.now(); if (ahora - (ultimosAvisosIA.get(clave) || 0) < 15 * 60000) return false; ultimosAvisosIA.set(clave, ahora); return true; }
// Nombre y DNI para ocultarlos antes de mandar el texto a la IA: se toman de la ficha guardada, no del navegador.
async function pacienteParaIA(req) {
  const id = req.body?.id;
  if (id) { const f = await leerFichaSupabase(id).catch(() => null); if (f?.campos) return { nombre: f.campos.nombre || '', apellido: f.campos.apellido || '', dni: f.campos.dni || '', obraSocial: f.campos.obraSocial || '' }; }
  const p = req.body?.paciente || {};
  return { nombre: String(p.nombre || ''), apellido: String(p.apellido || ''), dni: String(p.dni || ''), obraSocial: String(p.obraSocial || '') };
}
// Módulo de Pacientes (Fase 1) — TODAS las acciones en un solo archivo a propósito,
// para no pasarnos del límite de 12 funciones serverless del plan Hobby (ver
// CLAUDE.md). Lecturas van por GET con `modo`, escrituras por POST con `accion` —
// mismo patrón que ya usan buscar.js y evento.js.
//
// Autenticación con Google Sheets/Drive: OAuth como el odontólogo (ver
// lib/googleOAuthPacientes.js), no la cuenta de servicio — el porqué está documentado
// ahí mismo. Calendar (autocompletar teléfono desde turnos) sigue usando la cuenta de
// servicio de siempre (lib/googleCalendar.js), sin cambios.
import { leerMapeosSupabase, guardarMapeoSupabase } from '../../lib/mapeosSupabase.js';
import {
  getPacientesSheetsClient, getPacientesDriveClient, buildAuthUrl, exchangeCodeForTokens,
} from '../../lib/googleOAuthPacientes.js';
import {
  getCalendarClient, CALENDAR_ID, SOBRETURNOS_CALENDAR_ID, BLOCK_MARKER, normalizarTexto, extraerTelefono,
  extraerDni, isValidGestionKey, getHorariosLibresDia, formatArgDay, formatArgTime, toArgDate,
} from '../../lib/googleCalendar.js';
import {
  PACIENTES_FOLDER_ID, FICHA_TEMPLATE_ID, BACKUP_FOLDER_NAME, SHEET_NAME,
  FORMA_PAGO_COLUMN_INDEX, CAMPO_CELDA, CAMPOS_ORDENADOS, rangoMovimientos, rangoMonedaMovimientos, rangoMonedaFila,
  rangoPrestacionesObraSocial, primeraFilaLibre, esCeldaConDatoReal,
  MOVIMIENTOS_FILA_INICIO, MOVIMIENTOS_FILA_FIN,
  nombreArchivo, parsearNombreArchivo,
  normalizarDni, CAMPOS_MAYUSCULAS, aMayusculas, aTituloCase,
  MAPEO_TELEFONO_FICHA_NAME, normalizarTelefonoMapeo,
} from '../../lib/pacientesSheet.js';
import { avisarFallo } from '../../lib/alertas.js';
// Reintentos puntuales, call site por call site — NUNCA envolver el cliente entero
// (getPacientesSheetsClient()/getPacientesDriveClient()) en un Proxy, ver el incidente
// documentado en lib/googleCalendar.js y decisions.md.
import { conReintentos } from '../../lib/retry.js';
import { isValidAdminKey } from '../../lib/adminAuth.js';
import { formatearDniConPuntos } from '../../lib/dni.js';
import { Readable } from 'node:stream';
import crypto from 'node:crypto';
import { logActividad } from '../../lib/adminConfig.js';
import { buscarPacienteConsolidadoPorTelefono, buscarPacienteConsolidadoPorDni } from '../../lib/pacientesConsolidados.js';
import { upsertPacienteConsolidado, actualizarPacienteConsolidado, listarPacientesConsolidados, moverFichaConsolidada, asignarFilaAFicha, asignarPersonaNuevaAFicha, PACIENTES_CONSOLIDADOS_NAME } from '../../lib/pacientesConsolidados.js';
// Confirmación automática de turnos por movimientos (pedido 2026-08-25, ver
// lib/confirmarTurnosPorMovimiento.js): al guardar/editar un movimiento con fecha, si ese
// paciente tiene un turno ese día, queda "Confirmado: Sí". Best-effort, nunca rompe el
// guardado (todo error se traga acá — el consultorio no puede quedar bloqueado por esto).
import { confirmarTurnosDeFichaEnFecha, fechaMovimientoAISO } from '../../lib/confirmarTurnosPorMovimiento.js';
// Estadísticas de asistencia por paciente (pedido 2026-08-25): recálculo diario (cron
// 5:30 AM) + botón manual desde /gestion. Ver lib/asistenciaPacientes.js.
import { recalcularAsistencia } from '../../lib/asistenciaPacientes.js';
import { generarPdfReceta } from '../../lib/pdfExport.js';
import { parsearReceta, camposFaltantes } from '../../lib/recetaParser.js';
import { extraerUrlFirmaElectronica } from '../../lib/recetaFirmaQr.js';
import { parsearImporteAR } from '../../lib/cuentaSaldo.js';
import { crearClienteSupabase, construirPayload, sincronizarFichas, filtrarArchivosModificados, conTimeout } from '../../lib/sincronizarSupabase.js';
import { sincronizarTurnosVentana, espejarTurnosBestEffort } from '../../lib/espejoTurnos.js';
import { copiarArchivosLote, listarArchivosDrive } from '../../lib/espejoArchivos.js';
import { verificarToken, secretoAutoficha, CAMPOS_AUTOFICHA, vistaPublica, validarCambios } from '../../lib/autoficha.js';
import { ACCIONES_SOMBRA, leerAntesSombra, registrarSombra } from '../../lib/sombraEscrituras.js';
import { construirRespuestaFicha } from '../../lib/respuestaFicha.js';
import { debeIntentarLecturaSupabase, fichaSupabaseFresca } from '../../lib/lecturasSupabase.js';
import { aplicarEnSupabase, fusionarEnSupabase, escrituraPrimariaActiva, ejecutarEscrituraPrimaria } from '../../lib/escrituraPrimaria.js';
import { buscarPacientesSupabase, listarPacientesSupabase } from '../../lib/busquedaSupabase.js';
import { crearFichaSupabase } from '../../lib/crearFichaSupabase.js';
import { cuentasPorVerificar, resolverCuenta, tokenQr } from '../../lib/cuentas.js';
import { guardarRecetaSupabase, listarRecetasSupabase, descargarRecetaSupabase, guardarTemporalReceta, leerTemporalReceta, borrarTemporalReceta } from '../../lib/recetasSupabase.js';
import { saludSupabase } from '../../lib/consolidadosSupabase.js';
import { crearRespaldoDiario } from '../../lib/respaldoSupabase.js';
import { moverVinculos } from '../../lib/vinculosFicha.js';
import { rpcConsolidados } from '../../lib/consolidadosSupabase.js';
import { esExtensionDeNombre } from '../../lib/identidadTurno.js';
import { agendaPrimariaActiva, eventosAgenda, escribirAgendaRpc } from '../../lib/agendaSupabase.js';
import { conFreno } from '../../lib/frenoClaves.js';

// drive.files.create espera un stream legible en media.body, no un Buffer crudo.
function bufferToStream(buffer) {
  return Readable.from(buffer);
}

// /admin (sección "Datos de pacientes", ver el pedido) reusa este mismo motor en vez
// de reimplementar 950 líneas — ADMIN_KEY vale como alternativa a GESTION_KEY solo
// para las operaciones de datos (no para oauth-iniciar/healthcheck, que no aplican).
function claveValida(key) {
  return isValidGestionKey(key) || isValidAdminKey(key);
}

// Apagado por defecto: conserva el acceso móvil legado hasta la activación manual.
function mobileRequiereClave() {
  return process.env.MOBILE_REQUIERE_CLAVE === '1';
}
const MODOS_MOBILE = new Set(['hoy-publico', 'buscar-publico', 'fotos', 'foto-imagen', 'recetas', 'receta-pdf', 'receta-proceso']);
const ACCIONES_MOBILE = new Set(['subir-foto', 'eliminar-foto', 'receta-procesar-pdf', 'receta-guardar']);

// Dominio público para links y QR que ve el paciente (el que muestra la cámara al escanear):
// siempre el dominio propio de VONN. Solo los previews de Vercel conservan su host para poder
// probarlos; el *.vercel.app de producción nunca se muestra.
const DOMINIO_PUBLICO = 'https://odfrancovinzon.vonn.com.ar';
function baseUrlPublica(req) {
  const host = String(req?.headers?.host || '').toLowerCase();
  if (/^od-francovinzon-[a-z0-9-]+\.vercel\.app$/.test(host) && host !== 'od-francovinzon.vercel.app') return `https://${host}`;
  return DOMINIO_PUBLICO;
}

export default conFreno(handler);
async function handler(req, res) {
  try {
    const esMobile = (req.method === 'GET' && MODOS_MOBILE.has(req.query?.modo))
      || (req.method === 'POST' && ACCIONES_MOBILE.has(req.body?.accion));
    if (mobileRequiereClave() && esMobile) {
      res.setHeader('Cache-Control', 'private, no-store');
      const key = req.headers?.['x-gestion-key'] ?? req.query?.key ?? req.body?.key;
      if (!claveValida(key)) return res.status(401).json({ error: 'unauthorized' });
    }

    // Callback de Google (siempre GET, sin `modo`, con `code` y `state`) — no lleva
    // GESTION_KEY porque viene del navegador del odontólogo después del consentimiento,
    // no de un fetch nuestro. El `state` es la propia GESTION_KEY: si no coincide, se
    // rechaza (evita que alguien dispare el intercambio de code con un state ajeno).
    if (req.method === 'GET' && req.query.code) {
      return await oauthCallback(req, res);
    }

    if (req.method === 'GET' && req.query.modo === 'oauth-iniciar') {
      if (!isValidGestionKey(req.query.key)) return res.status(401).send('unauthorized');
      return res.redirect(302, buildAuthUrl(req.query.key));
    }

    // Cron de salud diario (ver vercel.json) — sin GESTION_KEY porque no es un fetch del
    // panel: lo llama Vercel Cron solo, autenticado con CRON_SECRET (header Authorization
    // que Vercel agrega automáticamente a cada invocación de cron cuando esa variable de
    // entorno está seteada). Vive acá adentro (en vez de un archivo nuevo en api/) para no
    // pasar el límite de 12 funciones serverless del plan Hobby — mismo motivo que el resto
    // de este archivo, ver el comentario del encabezado.
    if (req.method === 'GET' && req.query.modo === 'healthcheck') {
      return await healthcheck(req, res);
    }

    // Recálculo diario automático de asistencia (cron 5:30 AM, ver vercel.json) — mismo
    // modo que el botón manual, autenticado con CRON_SECRET en vez de GESTION_KEY.
    if (req.method === 'GET' && req.query.modo === 'recalcular-asistencia-cron') {
      const secreto = process.env.CRON_SECRET;
      const auth = req.headers.authorization || '';
      if (!secreto || auth !== `Bearer ${secreto}`) {
        return res.status(401).json({ error: 'unauthorized' });
      }
      const maxFichas = parseInt(req.query.maxFichas || '0', 10) || 0;
      const offset = parseInt(req.query.offset || '0', 10) || 0;
      const r = await recalcularAsistencia({ dryRun: false, maxFichas, offset });
      let supabase;
      if (process.env.SUPABASE_SYNC_ON_WRITE === '1' && process.env.SUPABASE_WRITES_PRIMARY !== '1') {
        try {
          const resumen = await sincronizarDelta({ limite: 40 });
          let turnos;
          try { turnos = await sincronizarTurnosVentana({ diasAtras: 30, diasAdelante: 120 }); } catch { turnos = { error: 'falló sincronización de turnos' }; }
          supabase = { ...resumen, turnos };
        } catch { supabase = { error: 'falló sincronización' }; }
      }
      return res.status(200).json(supabase ? { ...r, supabase } : r);
    }

    // UTILITARIO TEMPORAL DE DIAGNÓSTICO (2026-08-25): solo lectura — reporta el estado de
    // la planilla "Pacientes consolidados" (encabezado, cantidad de filas, primeras 5) para
    // entender por qué la sección Pacientes aparece vacía. Se saca apenas se diagnostique.
    if (req.method === 'GET' && req.query.modo === 'diagnostico-consolidados') {
      return await diagnosticoConsolidados(req, res);
    }

    // Fotos y recetas móviles: clave opcional controlada arriba por MOBILE_REQUIERE_CLAVE.
    // "Mis datos" (QR del paciente): público pero con token firmado que vale 3 h y abre
    // UNA sola ficha; solo expone/escribe los datos personales de lib/autoficha.js.
    if (req.method === 'GET' && req.query.modo === 'autoficha') return await autofichaLeer(req, res);
    if (req.method === 'GET' && req.query.modo === 'datos-ficha') return await datosFichaLeer(req, res);
    if (req.method === 'POST' && req.body?.accion === 'datos-guardar') return await datosFichaGuardar(req, res);
    if (req.method === 'POST' && req.body?.accion === 'autoficha-guardar') return await autofichaGuardar(req, res);
    if (req.method === 'POST' && req.body?.accion === 'autoficha-token') return await autofichaToken(req, res);
    if (req.method === 'GET' && req.query.modo === 'buscar-publico') {
      return await buscarPublico(req, res);
    }
    if (req.method === 'GET' && req.query.modo === 'hoy-publico') {
      return await hoyPublico(req, res);
    }
    if (req.method === 'GET' && req.query.modo === 'fotos') {
      return await listarFotos(req, res);
    }
    if (req.method === 'GET' && req.query.modo === 'foto-imagen') {
      return await servirFotoImagen(req, res);
    }
    if (req.method === 'GET' && req.query.modo === 'recetas') {
      return await listarRecetas(req, res);
    }
    if (req.method === 'GET' && req.query.modo === 'receta-pdf') {
      return await servirRecetaPdf(req, res);
    }
    if (req.method === 'GET' && req.query.modo === 'receta-proceso') {
      return await obtenerRecetaProceso(req, res);
    }




    if (req.method === 'GET') {
      if (req.query.modo === 'sync-supabase') return await sincronizarSupabaseModo(req, res);
      if (req.query.modo === 'verificar-lecturas') return await verificarLecturasModo(req, res);
      if (req.query.modo === 'sync-archivos') return await sincronizarArchivosModo(req, res);
      if (req.query.modo === 'sync-config') return await sincronizarConfigModo(req, res);
      if (req.query.modo === 'sync-turnos') return await sincronizarTurnosModo(req, res);
      if (!claveValida(req.headers?.['x-gestion-key'] || req.query.key)) return res.status(401).json({ error: 'unauthorized' });
      // Foto de perfil que el paciente subió en /cuenta (lib/fotoPerfil.js).
      if (['fotos-perfil', 'foto-perfil'].includes(req.query.modo)) {
        const lista = (await listarPacientesSupabase()) || [];
        if (req.query.modo === 'foto-perfil') { const p = lista.find((x) => x.id === req.query.id); return mandarFoto(res, p && await leerFotoPerfil(p.dni)); }
        const fotos = await listarFotosPerfil(); const r = {};
        for (const p of lista) { const v = fotos.get(nombreFoto(p.dni)); if (v) r[p.id] = v; }
        return res.status(200).json(r);
      }
      // Recálculo manual de asistencia (botón "Actualizar" de /gestion Pacientes) —
      // ?dryRun=1 para contar sin escribir, tandas con maxFichas/offset. El cron diario
      // de 5:30 usa el mismo modo pero autenticado con CRON_SECRET (ver más abajo).
      if (req.query.modo === 'recalcular-asistencia') {
        const dryRun = req.query.dryRun === '1';
        const maxFichas = parseInt(req.query.maxFichas || '0', 10) || 0;
        const offset = parseInt(req.query.offset || '0', 10) || 0;
        const r = await recalcularAsistencia({ dryRun, maxFichas, offset });
        return res.status(200).json(r);
      }
      if (req.query.modo === 'listar') return await listar(req, res);
      if (req.query.modo === 'papelera') { const r = await rpcConsolidados('consultorio_papelera', { p: { accion: 'listar' } }).catch(() => null); return res.status(200).json({ success: !!r?.ok, fichas: r?.fichas || [] }); }
      if (req.query.modo === 'ficha') return await obtenerFicha(req, res);
      if (req.query.modo === 'dolar-blue') return await obtenerDolarBlue(req, res);
      if (req.query.modo === 'modified') return await obtenerModified(req, res);
      if (req.query.modo === 'telefono-turnos') return await telefonoDesdeTurnos(req, res);
      if (req.query.modo === 'telefono') return await obtenerTelefonoFicha(req, res);
      if (req.query.modo === 'mapeos') return await obtenerMapeos(req, res);
      if (req.query.modo === 'cumpleanos-hoy') return await cumpleanosHoy(req, res);
      if (req.query.modo === 'cuentas') return res.status(200).json(await cuentasPorVerificar());
      return res.status(400).json({ error: 'modo inválido' });
    }
    if (req.method === 'POST' && req.body.accion === 'resolver-cuenta') {
      if (!claveValida(req.body.key)) return res.status(401).json({ error: 'unauthorized' });
      return res.status(200).json(await resolverCuenta(req.body.id, req.body.acepta === true));
    }

    if (req.method === 'POST' && req.body.accion === 'subir-foto') {
      return await subirFoto(req, res);
    }
    if (req.method === 'POST' && req.body.accion === 'eliminar-foto') {
      return await eliminarFoto(req, res);
    }
    if (req.method === 'POST' && req.body.accion === 'receta-procesar-pdf') {
      return await procesarRecetaPdf(req, res);
    }
    if (req.method === 'POST' && req.body.accion === 'receta-guardar') {
      return await guardarReceta(req, res);
    }
    // El Atajo queda fuera del interruptor; conserva su flujo actual.
    if (req.method === 'POST' && req.body.accion === 'receta-recibir-shortcut') {
      return await recibirRecetaShortcut(req, res);
    }
    // Atajo nuevo (2026-12-27): sube la receta TAL CUAL (sin rearmarla) a Recetas de la ficha.
    if (req.method === 'POST' && req.body.accion === 'receta-subir-original') {
      return await subirRecetaOriginal(req, res);
    }
    if (req.method === 'POST') {
      return await despacharPost(req, res);
    }

    res.status(405).json({ error: 'method not allowed' });
  } catch (err) {
    console.error(err);
    await avisarFallo({
      endpoint: 'api/gestion/pacientes.js',
      detalle: req.query?.modo || req.body?.accion || '(sin modo/acción)',
      error: err,
    });
    res.status(500).json({ error: 'Error inesperado.' });
  }
}

async function despacharPost(req, res) {
  if (!claveValida(req.body.key)) return res.status(401).json({ error: 'unauthorized' });
  const { accion } = req.body;
  if (accion === 'ficha-visible') {
    const { id, pendiente } = req.body;
    if (typeof id !== 'string' || !id || id.length > 120) return res.status(400).json({ ok: false });
    return res.status(200).json({ ok: true, pendiente: await fichaVisible(id, typeof pendiente === 'boolean' ? pendiente : null) });
  }
  const mutadoras = new Set(['crear','actualizar-campo','actualizar-paciente-central','fusionar','confirmar-match','visita-guardar','movimiento-agregar','movimiento-editar','movimiento-anular','movimiento-limpiar','prestacion-agregar','prestacion-editar','prestacion-eliminar','completar-telefono-turno']);
  if (process.env.SUPABASE_SYNC_ON_WRITE !== '1' || !process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_KEY || !mutadoras.has(accion)) {
    return despacharPostOriginal(req, res);
  }
  let status = 200; let body; let capturado = false;
  const proxy = Object.create(res);
  proxy.status = (code) => { status = code; return proxy; };
  proxy.json = (value) => { body = value; capturado = true; return proxy; };
  proxy.send = (value) => { body = value; capturado = true; return proxy; };
  const clienteSombra = ACCIONES_SOMBRA.has(accion) && req.body.id && !String(req.body.id).startsWith('sb-') ? crearClienteSupabase({ url: process.env.SUPABASE_URL, serviceKey: process.env.SUPABASE_SERVICE_KEY }) : null;
  const antesSombra = clienteSombra ? await leerAntesSombra(clienteSombra, req.body.id) : null;
  try {
    await despacharPostOriginal(req, proxy);
    if (capturado && status < 400) {
      const ids = new Set();
      const b = req.body || {};
      for (const id of [b.id, b.pacienteId, b.idFicha, b.fichaId, b.idMantener]) if (id) ids.add(id);
      if (accion === 'fusionar' && b.idEliminar) ids.add(b.idEliminar);
      if (accion === 'crear' && body?.id) ids.add(body.id);
      if (accion === 'actualizar-paciente-central' && (body?.id || body?.fichaId)) ids.add(body.id || body.fichaId);
      for (const id of ids) await espejarFichaBestEffort(id);
      if (clienteSombra && antesSombra) await registrarSombra(clienteSombra, { id: req.body.id, accion, body: req.body, antes: antesSombra });
      if (ids.size === 0) {
        try { await conTimeout(sincronizarDelta({ limite: 5 }), 4000); } catch {}
      }
      if (['completar-telefono-turno','confirmar-match','visita-guardar','movimiento-agregar','movimiento-editar','movimiento-anular','movimiento-limpiar','prestacion-agregar','prestacion-editar','prestacion-eliminar'].includes(accion)) await espejarTurnosBestEffort();
    }
  } catch { /* la respuesta del handler conserva prioridad */ }
  if (!capturado) return res.status(500).json({ error: 'Error inesperado.' });
  return res.status(status)[typeof body === 'string' ? 'send' : 'json'](body);
}

async function despacharPostOriginal(req, res) {
  const a = req.body.accion;
  if (a === 'crear') return crearPaciente(req, res);
  if (a === 'actualizar-campo') return actualizarCampo(req, res);
  if (a === 'actualizar-paciente-central') return actualizarPacienteCentral(req, res);
  if (a === 'fusionar') return fusionarPacientes(req, res);
  if (a === 'ficha-eliminar' || a === 'ficha-restaurar') return papeleraFicha(req, res);
  if (a === 'completar-telefono-turno') return completarTelefonoTurno(req, res);
  if (a === 'confirmar-match') return confirmarMatch(req, res);
  if (a === 'asignar-turno-a-ficha' && req.body.virtual) {
    // Persona de un turno que aún no está en la planilla consolidada (botón "Asignar ficha" de /gestion).
    const v = req.body.virtual;
    const r = await asignarPersonaNuevaAFicha({ id: v.id, nombre: v.nombre, dni: v.dni, telefono: v.telefono, fichaId: req.body.fichaId });
    return res.status(r.ok ? 200 : 400).json({ success: r.ok, message: r.error, fila: r.fila });
  }
  if (a === 'asignar-turno-a-ficha') { const r = await asignarFilaAFicha(req.body.fila, req.body.fichaId); return res.status(r.ok ? 200 : 400).json({ success: r.ok, message: r.error, nombre: r.nombre }); }
  const handlers = { 'movimiento-agregar': movimientoAgregar, 'movimiento-editar': movimientoEditar, 'movimiento-anular': movimientoAnular, 'movimiento-limpiar': movimientoLimpiar, 'prestacion-agregar': prestacionAgregar, 'prestacion-editar': prestacionEditar, 'prestacion-eliminar': prestacionEliminar };
  if (handlers[a]) return handlers[a](req, res);
  if (ACCIONES_TRATAMIENTO.has(a)) return guardarTratamiento(req, res);
  if (a === 'odontograma-agregar' || a === 'odontograma-quitar') {
    const { id, idRegistro } = req.body;
    const texto = String(req.body.texto || '').slice(0, 500), resumen = String(req.body.resumen || '').slice(0, 300);
    const cambios = limpiarCambios(req.body.cambios);
    if (!id || !idRegistro) return res.status(400).json({ success: false, message: 'Faltan datos.' });
    if (await intentarEscrituraFicha(id, a, { idRegistro, texto, resumen, cambios }, res, (r) => ({ success: true, odontograma: r.ficha.odontograma || [] }))) return;
    return res.status(503).json({ success: false, message: 'No se pudo guardar el odontograma. Reintentá en unos segundos.' });
  }
  if (a === 'interpretar-odontograma') {
    if (!cupoIA(req)) return res.status(429).json({ success: false, motivo: 'muchos_pedidos', message: 'Demasiados pedidos seguidos. Esperá un minuto.' });
    const r = await interpretarOdontograma({ mensajes: req.body.mensajes, paciente: await pacienteParaIA(req) });
    if (r.ok) return res.status(200).json({ success: true, odontograma: r.odontograma });
    console.error('[interpretar-odontograma]', r.motivo, r.detalle || '');
    if (r.motivo !== 'sin_texto' && avisoIAUnaVez(`odontograma:${r.motivo}`)) await avisarFallo({ endpoint: 'api/gestion/pacientes.js', detalle: `interpretar-odontograma: ${r.motivo}`, error: new Error(r.detalle || r.motivo) });
    return res.status(503).json({ success: false, motivo: r.motivo, message: 'No pude entenderlo ahora. Probá de nuevo.' });
  }
  if (a === 'visita-guardar') {
    const { id, visitaId, fecha, movimientos, trabajos, proximoTurno } = req.body;
    if (!id) return res.status(400).json({ success: false, message: 'Falta la ficha.' });
    if (await intentarEscrituraFicha(id, a, { visitaId, fecha, movimientos, trabajos, proximoTurno }, res, { success: true })) return;
    // Sin Supabase no se cae a la planilla de Google: ahí no se podría evitar un duplicado.
    return res.status(503).json({ success: false, message: 'No se pudo guardar. Reintentá en unos segundos.' });
  }
  if (a === 'interpretar-visita') {
    // Solo entiende el texto y lo devuelve ordenado; no escribe en la ficha.
    if (!cupoIA(req)) return res.status(429).json({ success: false, motivo: 'muchos_pedidos', message: 'Demasiados pedidos seguidos. Esperá un minuto.' });
    const r = await interpretarVisita({ mensajes: req.body.mensajes, paciente: await pacienteParaIA(req) });
    if (r.ok) return res.status(200).json({ success: true, visita: r.visita });
    // El motivo técnico (nunca el texto de la visita) se muestra y se avisa, para poder arreglarlo.
    console.error('[interpretar-visita]', r.motivo, r.detalle || '');
    if (r.motivo !== 'sin_texto' && avisoIAUnaVez(`visita:${r.motivo}`)) await avisarFallo({ endpoint: 'api/gestion/pacientes.js', detalle: `interpretar-visita: ${r.motivo}`, error: new Error(r.detalle || r.motivo) });
    return res.status(503).json({ success: false, motivo: r.motivo, message: 'No pude entenderlo ahora. Probá de nuevo o cargalo a mano.' });
  }
  return res.status(400).json({ error: 'acción inválida' });
}

let cotizacionCache = { valor: 0, vence: 0 };
async function espejarFichaBestEffort(id) {
  if (escrituraPrimariaActiva(process.env)) return;
  if (String(id || '').startsWith('sb-') || process.env.SUPABASE_SYNC_ON_WRITE !== '1' || !process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_KEY || !id) return;
  try {
    await conTimeout((async () => {
      let cotizacionFallback = cotizacionCache.vence > Date.now() ? cotizacionCache.valor : 0;
      if (cotizacionCache.vence <= Date.now()) {
        try {
          const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date());
          const lista = await historicoDolarBlue();
          for (let i = lista.length - 1; i >= 0; i -= 1) if (lista[i].fecha <= hoy) { cotizacionFallback = Math.round(((lista[i].compra + lista[i].venta) / 2) * 100) / 100; break; }
        } catch { cotizacionFallback = 0; }
        cotizacionCache = { valor: cotizacionFallback, vence: Date.now() + 600000 };
      }
      const sheets = getPacientesSheetsClient();
      const ficha = await leerFichaSoloLectura(sheets, id);
      const cliente = crearClienteSupabase({ url: process.env.SUPABASE_URL, serviceKey: process.env.SUPABASE_SERVICE_KEY });
      await cliente.sincronizarFicha(construirPayload(id, ficha, { cotizacionFallback, driveModifiedTime: ficha.driveModifiedTime }));
    })(), 4000);
  } catch (error) {
    const mensaje = String(error?.message || 'error').replace(/\d{6,}/g, '###').slice(0, 140);
    console.error(`[supabase-sync] ${String(id).replace(/\d{6,}/g, '###')}: ${mensaje}`);
  }
}

// ---------- Chequeo de salud diario (cron de Vercel, ver vercel.json) ----------
// Prueba que las piezas clave (Calendar y Sheets/Drive) respondan, SIN crear ni
// modificar ningún dato real — solo lecturas ya usadas en producción (disponibilidad de
// hoy, listado de fichas), las mismas que ya tienen reintentos. Si algo falla incluso
// después de reintentar, dispara el mismo email de alerta que el resto del sitio.
async function healthcheck(req, res) {
  const secreto = process.env.CRON_SECRET;
  const auth = req.headers.authorization || '';
  if (!secreto || auth !== `Bearer ${secreto}`) {
    return res.status(401).json({ error: 'unauthorized' });
  }

  const resultados = {};

  if (process.env.SUPABASE_WRITES_PRIMARY === '1') {
    const asistencia = await recalcularAsistencia({ dryRun: false, soloSupabase: true });
    resultados.asistencia = asistencia.error ? 'error' : 'ok';
    const salud = await saludSupabase();
    resultados.supabase = salud ? 'ok' : 'error';
    if (salud) resultados.conteos = salud;
    try {
      const respaldo = await crearRespaldoDiario();
      resultados.respaldo = respaldo.ok ? 'ok' : 'error';
      if (!respaldo.ok) {
        await avisarFallo({ endpoint: 'healthcheck', detalle: 'Respaldo diario Supabase', error: new Error(`El respaldo no se creó (${respaldo.motivo || 'sin motivo'})`) });
      }
    } catch (error) {
      resultados.respaldo = 'error';
      await avisarFallo({ endpoint: 'healthcheck', detalle: 'Respaldo diario Supabase', error });
    }
    const huboFalloSupabase = resultados.asistencia === 'error' || resultados.supabase === 'error' || resultados.respaldo === 'error';
    return res.status(huboFalloSupabase ? 500 : 200).json({ ok: !huboFalloSupabase, ...resultados, hora: new Date().toISOString() });
  }

  try {
    // getHorariosLibresDia() ya reintenta internamente su propia llamada a Calendar
    // (ver lib/googleCalendar.js) — no hace falta envolverla de nuevo acá.
    const calendar = getCalendarClient();
    await getHorariosLibresDia(calendar, formatArgDay(new Date()));
    resultados.calendar = 'ok';
  } catch (err) {
    resultados.calendar = 'error';
    console.error('[healthcheck] calendar:', err);
    await avisarFallo({ endpoint: 'healthcheck', detalle: 'Calendar (disponibilidad de hoy)', error: err });
  }

  try {
    // listarArchivosPacientes() también reintenta internamente, mismo motivo.
    const drive = getPacientesDriveClient();
    await listarArchivosPacientes(drive);
    resultados.pacientes = 'ok';
  } catch (err) {
    resultados.pacientes = 'error';
    console.error('[healthcheck] pacientes:', err);
    await avisarFallo({ endpoint: 'healthcheck', detalle: 'Pacientes (Sheets/Drive)', error: err });
  }

  const huboFallo = Object.values(resultados).some((v) => v === 'error');
  res.status(huboFallo ? 500 : 200).json({ ok: !huboFallo, ...resultados, hora: new Date().toISOString() });
}

// ---------- OAuth (setup único, ver gestion/conectar-drive.html) ----------

async function oauthCallback(req, res) {
  if (req.query.state !== process.env.GESTION_KEY) {
    return res.status(401).send('No autorizado.');
  }
  try {
    const tokens = await exchangeCodeForTokens(req.query.code);
    if (!tokens.refresh_token) {
      return res.status(200).send(
        '<p>Google no mandó un refresh_token (probablemente ya se había autorizado antes). ' +
        'Volvé a intentarlo — la app fuerza <code>prompt=consent</code>, así que debería aparecer ' +
        'de nuevo la pantalla de permisos.</p>'
      );
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.status(200).send(`
      <div style="font-family: -apple-system, sans-serif; max-width: 640px; margin: 40px auto; padding: 0 20px;">
        <h2>Conectado correctamente</h2>
        <p>Copiá este valor y guardalo en Vercel como la variable de entorno
        <code>GOOGLE_OAUTH_REFRESH_TOKEN</code> (Production and Preview). Después de guardarlo hay
        que volver a desplegar para que tome efecto.</p>
        <textarea readonly style="width:100%; height:80px; font-family: monospace; padding: 8px;">${tokens.refresh_token}</textarea>
        <p>Una vez guardado, se puede cerrar esta pestaña.</p>
      </div>
    `);
  } catch (err) {
    console.error(err);
    res.status(500).send('No se pudo completar la conexión con Google. Revisar logs.');
  }
}

// ---------- Lectura ----------

// Lista cruda de fichas (id + nombre de archivo) desde Drive — base tanto de `listar`
// (para la UI) como del chequeo de DNI duplicado al crear una ficha nueva.
async function listarArchivosPacientes(drive) {
  const { data } = await conReintentos(() => drive.files.list({
    q: `'${PACIENTES_FOLDER_ID}' in parents and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`,
    fields: 'files(id, name)',
    pageSize: 1000,
  }));
  // Bug real encontrado en la auditoría de integridad (2026-08-14): esto NO excluía
  // las hojas propias del sistema (Mapeo teléfono-ficha, Pacientes consolidados), que
  // viven en la misma carpeta y son Sheets igual que las fichas — se colaban en el
  // listado de pacientes, en calcularDeuda/calcularFinanzasPacientes de /admin, y en
  // el escaneo de la auditoría misma (que las reportó como si fueran una ficha real).
  // "(no tocar)" es la convención ya establecida en todo el proyecto para marcar estas
  // hojas/carpetas de sistema (ver FOTOS_FOLDER_NAME, BACKUP_FOLDER_NAME,
  // MAPEO_TELEFONO_FICHA_NAME, PACIENTES_CONSOLIDADOS_NAME) — nunca se había aplicado acá.
  return (data.files || []).filter((f) => f.id !== FICHA_TEMPLATE_ID && !/^⭐/.test(f.name) && !/\(no tocar\)\s*$/.test(f.name));
}

async function listarArchivosPacientesConModifiedTime(drive) {
  const { data } = await conReintentos(() => drive.files.list({
    q: `'${PACIENTES_FOLDER_ID}' in parents and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`,
    fields: 'files(id, name, modifiedTime)', pageSize: 1000,
  }));
  return (data.files || []).filter((f) => f.id !== FICHA_TEMPLATE_ID && !/^⭐/.test(f.name) && !/\(no tocar\)\s*$/.test(f.name));
}

async function listar(req, res) {
  const supabase = await listarPacientesSupabase();
  if (supabase !== null) {
    const pacientes = supabase.map((p) => ({ id: p.id, nombre: p.nombre, apellido: p.apellido, dni: p.dni }))
      .sort((a, b) => `${a.nombre} ${a.apellido}`.localeCompare(`${b.nombre} ${b.apellido}`, 'es'));
    return res.status(200).json(pacientes);
  }
  const drive = getPacientesDriveClient();
  const archivos = await listarArchivosPacientes(drive);

  const pacientes = archivos
    .map((f) => {
      const { nombre, apellido, dni } = parsearNombreArchivo(f.name);
      return { id: f.id, nombre, apellido, dni };
    })
    .sort((a, b) => `${a.nombre} ${a.apellido}`.localeCompare(`${b.nombre} ${b.apellido}`, 'es'));

  res.status(200).json(pacientes);
}

// Buscador SIN clave para /mobilephotouploaderodfrancovinzon (ver el pedido) — a
// propósito devuelve mucho menos que `listar()`: nada de eso se expone salvo que
// alguien busque activamente por nombre/DNI, y nunca hay más de 15 resultados.
async function buscarPublico(req, res) {
  const q = normalizarTexto((req.query.q || '').trim());
  if (q.length < 2) return res.status(200).json([]);

  const supabase = await buscarPacientesSupabase(q, { limite: 500 });
  if (supabase !== null) {
    const qDigits = q.replace(/\D/g, '');
    const resultados = supabase.map((p) => ({ id: p.id, nombre: p.nombre, apellido: p.apellido, dni: p.dni }))
      .filter((p) => normalizarTexto(`${p.nombre} ${p.apellido}`).includes(q) || (qDigits && normalizarDni(p.dni).includes(qDigits)))
      .sort((a, b) => `${a.nombre} ${a.apellido}`.localeCompare(`${b.nombre} ${b.apellido}`, 'es')).slice(0, 15);
    return res.status(200).json(resultados);
  }

  const drive = getPacientesDriveClient();
  const archivos = await listarArchivosPacientes(drive);

  const resultados = archivos
    .map((f) => {
      const { nombre, apellido, dni } = parsearNombreArchivo(f.name);
      return { id: f.id, nombre, apellido, dni };
    })
    .filter((p) => {
      // Bug real (2026-08-13): con una búsqueda sin dígitos (ej. "Fa"), `qDigits` queda
      // vacío y `cualquierString.includes('')` da SIEMPRE true en JS — el OR de abajo
      // terminaba matcheando TODAS las fichas por la rama de DNI, ignorando el nombre
      // tipeado. Por eso la rama de DNI solo se evalúa si `qDigits` tiene contenido.
      const qDigits = q.replace(/\D/g, '');
      return normalizarTexto(`${p.nombre} ${p.apellido}`).includes(q) || (qDigits && normalizarDni(p.dni).includes(qDigits));
    })
    .sort((a, b) => `${a.nombre} ${a.apellido}`.localeCompare(`${b.nombre} ${b.apellido}`, 'es'))
    .slice(0, 15);

  res.status(200).json(resultados);
}

// "Pacientes de hoy" para /mobilephotouploaderodfrancovinzon (ver el pedido, 2026-08-13)
// — mismo criterio "de hoy" que /pacientes, pero simplificado a propósito: solo el
// match EXACTO nombre+apellido turno<->ficha (nivel 1/2 de /pacientes), sin la cascada
// de teléfono/similitud difusa (nivel 3/4/5) que ese panel sí hace — acá es un atajo de
// conveniencia para no tener que buscar a mano, no la fuente de verdad del matching, así
// que un paciente que no matchee exacto simplemente no aparece en la lista rápida (sigue
// pudiendo buscarse a mano arriba, sin ningún dato perdido).
async function hoyPublico(req, res) {
  try {
    const hoyStr = formatArgDay(new Date());
    const desde = toArgDate(hoyStr, '00:00');
    const hasta = new Date(desde.getTime() + 24 * 60 * 60000);
    let eventos;
    if (agendaPrimariaActiva()) {
      const filas = await eventosAgenda(desde.toISOString(), hasta.toISOString());
      if (filas === null) return res.status(503).json({ error: 'No se pudo leer la agenda en Supabase.' });
      eventos = filas.filter((e) => e.__tipo !== 'bloqueo' && e.start?.dateTime).map((e) => ({ id: e.id, summary: e.summary, description: e.description, start: e.start }));
    } else {
      const calendar = getCalendarClient();
      const [principal, sobreturnos] = await Promise.all([
      conReintentos(() => calendar.events.list({ calendarId: CALENDAR_ID, timeMin: desde.toISOString(), timeMax: hasta.toISOString(), singleEvents: true, maxResults: 200 })),
      conReintentos(() => calendar.events.list({ calendarId: SOBRETURNOS_CALENDAR_ID, timeMin: desde.toISOString(), timeMax: hasta.toISOString(), singleEvents: true, maxResults: 200 })),
      ]);
      eventos = [...(principal.data.items || []), ...(sobreturnos.data.items || [])];
    }
    eventos = eventos
      .filter((ev) => ev.start.dateTime && !(ev.description || '').includes(BLOCK_MARKER))
      .sort((a, b) => new Date(a.start.dateTime) - new Date(b.start.dateTime));

    const supabase = await listarPacientesSupabase();
    if (escrituraPrimariaActiva(process.env) && !Array.isArray(supabase)) return res.status(503).json({ error: 'No se pudieron leer pacientes en Supabase.' });
    const fichas = supabase !== null
      ? supabase.map(({ id, nombre, apellido, dni }) => ({ id, nombre, apellido, dni }))
      : (await listarArchivosPacientes(getPacientesDriveClient())).map((f) => {
        const { nombre, apellido, dni } = parsearNombreArchivo(f.name);
        return { id: f.id, nombre, apellido, dni };
      });

    const vistos = new Set();
    const resultado = [];
    eventos.forEach((ev) => {
      const nombreTurno = normalizarTexto(ev.summary || '');
      const dniTurno = normalizarDni(extraerDni(ev.description || ''));
      const ficha = fichas.find((p) => !vistos.has(p.id) && (
        normalizarTexto(`${p.nombre} ${p.apellido}`) === nombreTurno ||
        (dniTurno && normalizarDni(p.dni) === dniTurno)
      ));
      if (!ficha) return;
      vistos.add(ficha.id);
      resultado.push({ id: ficha.id, nombre: ficha.nombre, apellido: ficha.apellido, hora: formatArgTime(new Date(ev.start.dateTime)) });
    });

    res.status(200).json(resultado);
  } catch (err) {
    console.error(err);
    if (escrituraPrimariaActiva(process.env)) return res.status(503).json({ error: 'No se pudo leer la agenda o pacientes en Supabase.' });
    res.status(200).json([]);
  }
}

// Detección de duplicados por DNI (único criterio — ver decisions.md): recorre todas las
// fichas de la carpeta buscando el mismo DNI normalizado (solo dígitos). Se usa al crear
// una ficha nueva, para ofrecer "Abrir ficha" en vez de dejar crear una segunda.
async function buscarPacientePorDni(drive, dniNormalizado, excluirId) {
  if (!dniNormalizado) return null;
  const archivos = await listarArchivosPacientes(drive);
  for (const f of archivos) {
    if (excluirId && f.id === excluirId) continue;
    const { nombre, apellido, dni } = parsearNombreArchivo(f.name);
    if (normalizarDni(dni) === dniNormalizado) return { id: f.id, nombre, apellido };
  }
  return null;
}

// Algunas fichas viejas tienen la validación de casilla del checkbox "Autorizado"
// aplicada por error a una columna de texto (Tratamiento o Código) en vez de solo a la
// suya — Sheets devuelve 'FALSE'/'TRUE' (string) para esas celdas sin completar, que no
// son datos reales cargados por nadie. Se descartan acá para que no aparezcan como filas
// falsas en la tabla de prestaciones (ver tasks.md).
function celdaTextoLimpia(valor) {
  if (valor === true || valor === false || valor === 'TRUE' || valor === 'FALSE') return '';
  return valor || '';
}

// ---- Cotización del dólar blue (promedio compra/venta) para la cuenta en dólares ----
// ArgentinaDatos (sin auth), mismo origen que usa el admin. Se cachea 6 h en memoria.
let cacheDolarBlue = null; // { lista, ts }
async function historicoDolarBlue() {
  if (cacheDolarBlue && Date.now() - cacheDolarBlue.ts < 10 * 60 * 1000) return cacheDolarBlue.lista;
  const r = await fetch('https://api.argentinadatos.com/v1/cotizaciones/dolares/blue');
  if (!r.ok) throw new Error(`ArgentinaDatos respondió ${r.status}`);
  const lista = (await r.json()).filter((x) => x.fecha && x.compra > 0 && x.venta > 0).sort((a, b) => a.fecha.localeCompare(b.fecha));
  cacheDolarBlue = { lista, ts: Date.now() };
  return lista;
}
async function obtenerDolarBlue(req, res) {
  try {
    const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date());
    const fecha = /^\d{4}-\d{2}-\d{2}$/.test(req.query.fecha || '') ? req.query.fecha : hoy;
    const lista = await historicoDolarBlue();
    let item = null;
    for (let i = lista.length - 1; i >= 0; i--) { if (lista[i].fecha <= fecha) { item = lista[i]; break; } }
    if (!item) return res.status(200).json({ success: false, message: 'Sin cotización para esa fecha.' });
    res.status(200).json({ success: true, fecha: item.fecha, compra: item.compra, venta: item.venta, promedio: Math.round(((item.compra + item.venta) / 2) * 100) / 100 });
  } catch (err) {
    res.status(200).json({ success: false, message: err?.message || String(err) });
  }
}

async function obtenerFicha(req, res) {
  const id = req.query.id;
  if (!id) return res.status(400).json({ error: 'Falta id.' });

  if (String(id).startsWith('sb-')) {
    const ficha = await leerFichaSupabase(id);
    if (!ficha) return res.status(503).json({ error: 'No pudimos leer la ficha en Supabase.' });
    res.setHeader('X-Fuente', 'supabase');
    return res.status(200).json({ ...ficha, id, driveModifiedTime: ficha.driveModifiedTime || null,
      movimientos: (ficha.movimientos || []).map((x) => ({ ...x, idRegistro: x.idRegistro || x.id })),
      prestacionesObraSocial: (ficha.prestacionesObraSocial || []).map((x) => ({ ...x, idRegistro: x.idRegistro || x.id })) });
  }

  const primaria = escrituraPrimariaActiva(process.env);
  const sheets = primaria ? null : getPacientesSheetsClient();
  const drive = primaria ? null : getPacientesDriveClient();

  if (debeIntentarLecturaSupabase(process.env.SUPABASE_READS, process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY) || escrituraPrimariaActiva(process.env)) {
    try {
      const respuesta = await conTimeout((async () => {
        const cliente = crearClienteSupabase({ url: process.env.SUPABASE_URL, serviceKey: process.env.SUPABASE_SERVICE_KEY });
        const fila = await cliente.leerFicha(id);
        const primaria = escrituraPrimariaActiva(process.env);
        const necesitaCompararDrive = !primaria;
        const driveMeta = necesitaCompararDrive
          ? (await conReintentos(() => drive.files.get({ fileId: id, fields: 'modifiedTime' }))).data
          : null;
        return { driveMeta, fila };
      })(), escrituraPrimariaActiva(process.env) ? 8000 : 3000);
      const guardadaTime = Date.parse(respuesta.fila?.drive_modified_time || '');
      const actualTime = Date.parse(respuesta.driveMeta?.modifiedTime || '');
      // Con Supabase primaria no hay Drive con quien comparar: si la ficha existe, se usa
      // (antes, las fichas con ficha_version 0 daban 503 porque la comparacion con Drive fallaba).
      const fichaFila = respuesta.fila?.ficha ?? respuesta.fila?.ficha_json ?? null;
      const guardada = escrituraPrimariaActiva(process.env)
        ? (fichaFila && typeof fichaFila === 'object' && !Array.isArray(fichaFila) ? fichaFila : null)
        : fichaSupabaseFresca(respuesta.fila, respuesta.driveMeta?.modifiedTime);
      if (guardada) {
        res.setHeader('X-Fuente', 'supabase');
        const fichaConIds = {
          ...guardada,
          movimientos: (guardada.movimientos || []).map((x) => ({ ...x, idRegistro: x.idRegistro || x.id })),
          prestacionesObraSocial: (guardada.prestacionesObraSocial || []).map((x) => ({ ...x, idRegistro: x.idRegistro || x.id })),
        };
        return res.status(200).json({ ...fichaConIds, driveModifiedTime: respuesta.driveMeta?.modifiedTime || guardada.driveModifiedTime || respuesta.fila?.drive_modified_time || null });
      }
      if (!primaria && Number.isFinite(guardadaTime) && Number.isFinite(actualTime) && actualTime > guardadaTime) {
        void espejarFichaBestEffort(id).catch(() => {});
      }
    } catch { /* falla cerrada a Google, igual que antes */ }
  }
  if (primaria) return res.status(503).json({ error: 'No se pudo leer la ficha en Supabase.' });
  res.setHeader('X-Fuente', 'google');

  await intentarRecuperarRespaldos(sheets, drive, id);

  const [campos, financiero, movRaw, presRaw, meta, monedaRaw] = await Promise.all([
    conReintentos(() => sheets.spreadsheets.values.get({ spreadsheetId: id, range: `${SHEET_NAME}!C5:C15` })),
    // Columna E también: "AL DÍA"/"DEBE $X" vive en una celda combinada E9:F10 — el
    // valor solo está en la celda ancla E9, F9 devuelve vacío (ver decisions.md).
    conReintentos(() => sheets.spreadsheets.values.get({ spreadsheetId: id, range: `${SHEET_NAME}!E6:F11` })),
    conReintentos(() => sheets.spreadsheets.values.get({ spreadsheetId: id, range: rangoMovimientos() })),
    conReintentos(() => sheets.spreadsheets.values.get({ spreadsheetId: id, range: rangoPrestacionesObraSocial() })),
    conReintentos(() => drive.files.get({ fileId: id, fields: 'modifiedTime, name' })),
    // Cuenta en dólares (columnas N:Q). Si falla, la ficha abre igual como siempre.
    conReintentos(() => sheets.spreadsheets.values.get({ spreadsheetId: id, range: rangoMonedaMovimientos() })).catch(() => ({ data: { values: [] } })),
  ]);
  const ficha = construirRespuestaFicha({ id, driveModifiedTime: meta.data.modifiedTime, campos: campos.data.values || [], financiero: financiero.data.values || [], movRaw: movRaw.data.values || [], presRaw: presRaw.data.values || [], monedaFilas: monedaRaw.data.values || [] });
  res.status(200).json(ficha);
}

// Devuelve false solo cuando corresponde ejecutar el camino Google existente.
async function intentarEscrituraFicha(id, accion, body, res, respuestaOk) {
  const soloSupabase = String(id || '').startsWith('sb-');
  if (soloSupabase && !escrituraPrimariaActiva(process.env)) {
    res.status(503).json({ success: false, message: 'La ficha requiere Supabase para guardarse.' });
    return true;
  }
  let decision;
  try {
    decision = await ejecutarEscrituraPrimaria({
      activa: escrituraPrimariaActiva(process.env),
      aplicar: () => aplicarEnSupabase({ id, accion, body, ahora: new Date() }),
      escribirGoogle: async () => null,
    });
  } catch { decision = { ruta: 'rechazada', resultado: { ok: false, motivo: 'ambiguo' } }; }
  if (decision.ruta === 'google' && !soloSupabase) return false;
  const resultado = decision.resultado;
  if (!resultado.ok) {
    const mensaje = resultado.motivo === 'invalido' ? resultado.mensaje
      : resultado.motivo === 'conflicto' ? 'La ficha cambió mientras se guardaba. Actualizá e intentá de nuevo.'
        : 'No pudimos confirmar el guardado en Supabase. Reintentá en unos segundos.';
    res.status(resultado.motivo === 'invalido' ? 400 : 503).json({ success: false, message: mensaje });
    return true;
  }
  try {
    const cliente = crearClienteSupabase({ url: process.env.SUPABASE_URL, serviceKey: process.env.SUPABASE_SERVICE_KEY });
    const ficha = { ...resultado.ficha, fichaJson: resultado.ficha };
    await conTimeout(cliente.sincronizarFicha(construirPayload(id, ficha, { driveModifiedTime: resultado.ficha.driveModifiedTime })), 2500);
  } catch { /* La escritura primaria ya quedó confirmada; la sincronización derivada es best-effort. */ }
  if (accion === 'visita-guardar') {
    const fechaISO = fechaMovimientoAISO(body.fecha || '');
    if (fechaISO) await confirmarTurnosDeFichaEnFecha({ fichaId: id, fechaISO }).catch(() => {});
  } else if (accion === 'movimiento-agregar' && (body.tratamiento || Number(body.debe) > 0 || Number(body.haber) > 0 || body.formaPago)) {
    const fechaISO = fechaMovimientoAISO(body.fecha || '');
    if (fechaISO) await confirmarTurnosDeFichaEnFecha({ fichaId: id, fechaISO }).catch(() => {});
  } else if (accion === 'movimiento-editar' && body.confirmarAuto) {
    const fechaISO = fechaMovimientoAISO(body.fecha || '');
    if (fechaISO) await confirmarTurnosDeFichaEnFecha({ fichaId: id, fechaISO }).catch(() => {});
  }
  const payload = typeof respuestaOk === 'function' ? respuestaOk(resultado) : respuestaOk;
  res.status(200).json(payload);
  return true;
}

// Copia espejo de solo lectura de las fichas: vive acá porque necesita los clientes
// OAuth de Sheets/Drive y evita sumar otra función serverless al límite del plan Hobby.
async function leerFichaSoloLectura(sheets, id) {
  const drive = getPacientesDriveClient();
  const { data: meta } = await conReintentos(() => drive.files.get({ fileId: id, fields: 'modifiedTime' }));
  const ranges = [
    `${SHEET_NAME}!C5:C15`,
    `${SHEET_NAME}!E6:F11`,
    rangoMovimientos(),
    rangoMonedaMovimientos(),
    rangoPrestacionesObraSocial(),
  ];
  let values;
  try {
    const { data } = await conReintentos(() => sheets.spreadsheets.values.batchGet({ spreadsheetId: id, ranges }));
    values = data.valueRanges;
  } catch (err) {
    const status = Number(err?.code ?? err?.response?.status ?? err?.status);
    const reasons = [...(err?.errors || []), ...(err?.response?.data?.error?.errors || [])]
      .map((e) => String(e?.reason || '').toLowerCase());
    const message = String(err?.message || '').toLowerCase();
    const esCuota = status === 429 || status === 403 && reasons.some((r) => ['ratelimitexceeded', 'userratelimitexceeded'].includes(r))
      || reasons.some((r) => ['ratelimitexceeded', 'userratelimitexceeded'].includes(r))
      || ['per minute per user', 'userratelimitexceeded', 'ratelimitexceeded'].some((s) => message.includes(s));
    if (esCuota) throw err;
    throw err;
  }
  const [campos, financiero, movRaw, monedaRaw, presRaw] = values.map((r) => r.values || []);
  const base = mapearFichaSoloLectura(campos, financiero, movRaw, monedaRaw);
  const fichaJson = construirRespuestaFicha({ id, driveModifiedTime: meta.modifiedTime, campos, financiero, movRaw, presRaw, monedaFilas: monedaRaw });
  return { ...base, fichaJson, driveModifiedTime: meta.modifiedTime || null };
}

async function leerFichaSoloLecturaSeparada(sheets, id) {
  const [campos, financiero, movRaw, monedaRaw] = await Promise.all([
    conReintentos(() => sheets.spreadsheets.values.get({ spreadsheetId: id, range: `${SHEET_NAME}!C5:C15` })),
    conReintentos(() => sheets.spreadsheets.values.get({ spreadsheetId: id, range: `${SHEET_NAME}!E6:F11` })),
    conReintentos(() => sheets.spreadsheets.values.get({ spreadsheetId: id, range: rangoMovimientos() })),
    conReintentos(() => sheets.spreadsheets.values.get({ spreadsheetId: id, range: rangoMonedaMovimientos() })).catch(() => ({ data: { values: [] } })),
  ]);
  return mapearFichaSoloLectura(campos.data.values || [], financiero.data.values || [], movRaw.data.values || [], monedaRaw.data.values || []);
}

function mapearFichaSoloLectura(campos, financiero, movRaw, monedaFilas) {
  const c = campos.map((r) => (r[0] != null ? String(r[0]) : ''));
  while (c.length < 11) c.push('');
  const [nombre, apellido, dni, fechaNacimiento, domicilio, localidad, obraSocial, nAfiliado, plan, telefono, planTratamiento] = c;
  const f = financiero;
  const movimientos = movRaw
    .map((row, i) => ({
      fila: 18 + i, fecha: row[0] || '', tratamiento: row[1] || '', debe: row[2] || '',
      haber: row[3] || '', saldo: row[4] || '', formaPago: row[6] || '',
      monedaDebe: (monedaFilas[i] || [])[0] || '', monedaHaber: (monedaFilas[i] || [])[1] || '',
      aplicaA: (monedaFilas[i] || [])[2] || '', cotizacion: (monedaFilas[i] || [])[3] || '',
    }))
    .filter((m) => m.fecha || m.tratamiento || m.debe || m.haber)
    .map((m) => ({ ...m, anulado: /^\[ANULADO\]/.test(m.tratamiento) }));
  return {
    campos: { nombre, apellido, dni, fechaNacimiento, domicilio, localidad, obraSocial, nAfiliado, plan, telefono, planTratamiento },
    financiero: {
      total: f[0]?.[1] || '$0,00', pagado: f[1]?.[1] || '$0,00', saldo: f[2]?.[1] || '$0,00',
      alDiaTexto: f[3]?.[0] || '', diasSinPagoTexto: f[5]?.[1] || '',
    },
    movimientos,
  };
}

// Mensaje de error apto para devolver: sin números largos (DNI/teléfonos) y acotado.
function mensajeSeguro(e) {
  return String(e?.message || e || 'error').replace(/\d{6,}/g, '###').slice(0, 140);
}

async function sincronizarSupabaseModo(req, res) {
  if (!isValidAdminKey(req.query.key)) return res.status(401).json({ error: 'unauthorized' });
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !serviceKey) return res.status(500).json({ error: 'Falta configuración de Supabase.' });

  const forzar = req.query.forzar === '1';
  if (req.query.desde === 'auto' && !forzar) {
    try {
      const limite = Math.min(40, Math.max(0, Number.parseInt(req.query.limite, 10) || 5));
      const resumen = await sincronizarDelta({ limite });
      return res.status(200).json({ ok: resumen.errores.length === 0, ...resumen });
    } catch { return res.status(500).json({ error: 'No se pudo procesar la sincronización.' }); }
  }
  const inicio = Date.now();
  const parseEntero = (valor, defecto) => {
    const n = Number.parseInt(valor, 10);
    return Number.isFinite(n) && n >= 0 ? n : defecto;
  };
  const limite = Math.min(40, parseEntero(req.query.limite, 5));
  let offset = parseEntero(req.query.offset, 0);
  const dryRun = req.query.dryRun === '1';
  try {
    let cotizacionFallback = 0;
    try {
      const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date());
      const lista = await historicoDolarBlue();
      for (let i = lista.length - 1; i >= 0; i -= 1) {
        if (lista[i].fecha <= hoy) {
          cotizacionFallback = Math.round(((lista[i].compra + lista[i].venta) / 2) * 100) / 100;
          break;
        }
      }
    } catch { cotizacionFallback = 0; }

    const desde = req.query.desde;
    const drive = getPacientesDriveClient();
    const todas = (req.query.desde || forzar ? await listarArchivosPacientesConModifiedTime(drive) : await listarArchivosPacientes(drive)).sort((a, b) => a.id.localeCompare(b.id));
    const archivos = !forzar && req.query.desde && desde ? filtrarArchivosModificados(todas, desde) : todas;
    if (req.query.desde === 'auto' && !desde && !forzar) offset = 0;
    const seleccion = archivos.slice(offset, offset + limite);
    const sheets = getPacientesSheetsClient();
    const leerFicha = (id) => leerFichaSoloLectura(sheets, id);
    const errores = [];
    const resumen = [];
    let ok_count = 0;
    let max_modified = null;
    if (dryRun) {
      for (const { id } of seleccion) {
        try {
          const ficha = await leerFicha(id);
          const { paciente, movimientos } = construirPayload(id, ficha, { cotizacionFallback, driveModifiedTime: ficha.driveModifiedTime ?? seleccion.find((f) => f.id === id)?.modifiedTime ?? null });
          const saldoHoja = parsearImporteAR(ficha.financiero?.saldo);
          resumen.push({ id, cant_movimientos: movimientos.length, saldo_ars: paciente.saldo_ars, saldo_usd: paciente.saldo_usd, saldo_hoja: saldoHoja, difiere: Math.abs((paciente.saldo_ars || 0) - saldoHoja) > 0.01 });
          ok_count += 1;
        } catch (error) {
          errores.push({ id, mensaje: mensajeSeguro(error) });
        }
      }
    } else {
      const cliente = crearClienteSupabase({ url, serviceKey });
      const driveModifiedTimes = new Map(seleccion.map((f) => [f.id, f.modifiedTime || null]));
      const resultado = await sincronizarFichas({ ids: seleccion.map((f) => f.id), leerFicha, cliente, cotizacionFallback, driveModifiedTimes });
      ok_count = resultado.ok;
      errores.push(...resultado.errores.map(({ id, mensaje }) => ({ id, mensaje: mensajeSeguro(mensaje) })));
    }
    for (const archivo of seleccion) if (archivo.modifiedTime && (!max_modified || archivo.modifiedTime > max_modified)) max_modified = archivo.modifiedTime;
    return res.status(200).json({
      ok: errores.length === 0, dryRun, total_fichas_en_drive: todas.length, offset, limite, desde: desde || null, max_modified,
      procesadas: seleccion.length, ok_count, errores, resumen, duracionMs: Date.now() - inicio, cotizacionFallback,
    });
  } catch {
    // No registrar ni devolver datos de fichas ni credenciales ante un error global.
    return res.status(500).json({ error: 'No se pudo procesar la sincronización.' });
  }
}

// ---------- "Mis datos" (autoficha por QR) ----------
const AUTOFICHA_ORDEN = ['nombre', 'apellido', 'dni', 'fechaNacimiento', 'domicilio', 'localidad', 'obraSocial', 'nAfiliado', 'plan', 'telefono'];
// Guarda un dato en la ficha: en Supabase (donde viven todas); Sheets solo si Supabase no la tiene.
// Las fichas viejas se escribían en Sheets y, si ya se habían editado en Supabase, el cambio se perdía.
async function guardarCampoFicha(id, campo, valor) {
  const soloSb = String(id).startsWith('sb-');
  if (soloSb || escrituraPrimariaActiva(process.env)) {
    const r = await aplicarEnSupabase({ id, accion: 'actualizar-campo', body: { campo, valor }, ahora: new Date() });
    if (r.ok || soloSb || r.motivo !== 'sin_snapshot') return r;
  }
  await escribirCampoEnSheet(id, campo, valor);
  return { ok: true };
}
async function leerCamposAutoficha(fichaId) {
  if (String(fichaId).startsWith('sb-') || escrituraPrimariaActiva(process.env)) {
    const ficha = await leerFichaSupabase(fichaId);
    if (!ficha && String(fichaId).startsWith('sb-')) throw new Error('Ficha Supabase no disponible');
    if (ficha) return Object.fromEntries(AUTOFICHA_ORDEN.map((k) => [k, ficha.campos?.[k] || '']));
  }
  const sheets = getPacientesSheetsClient();
  const { data } = await conReintentos(() => sheets.spreadsheets.values.get({ spreadsheetId: fichaId, range: `${SHEET_NAME}!C5:C15` }));
  const c = (data.values || []).map((r) => (r[0] != null ? String(r[0]) : ''));
  while (c.length < 11) c.push('');
  const [nombre, apellido, dni, fechaNacimiento, domicilio, localidad, obraSocial, nAfiliado, plan, telefono] = c;
  return { nombre, apellido, dni, fechaNacimiento, domicilio, localidad, obraSocial, nAfiliado, plan, telefono };
}
function verificarTokenAutoficha(token) {
  return verificarToken(token, { secreto: secretoAutoficha(process.env.GESTION_KEY) });
}
function respuestaTokenMalo(res, v) {
  return res.status(v.motivo === 'expirado' ? 410 : 401).json({ ok: false, motivo: v.motivo });
}
async function autofichaLeer(req, res) {
  res.setHeader('Cache-Control', 'no-store, private');
  const v = verificarTokenAutoficha(String(req.query.t || ''));
  if (!v.ok) return respuestaTokenMalo(res, v);
  try {
    const actuales = vistaPublica({ campos: await leerCamposAutoficha(v.fichaId) });
    const campos = CAMPOS_AUTOFICHA.map((c) => {
      const valor = actuales[c.clave] ?? '';
      return { clave: c.clave, etiqueta: c.etiqueta, tipo: c.tipo, autocomplete: c.autocomplete, valor, bloqueado: !!c.soloLecturaConValor && String(valor).trim() !== '' };
    });
    const nombre = String(actuales.nombre || '').trim();
    return res.status(200).json({ ok: true, campos, ...(nombre ? { saludo: `Hola, ${nombre}` } : {}) });
  } catch (error) {
    console.error('[autoficha] lectura falló');
    return res.status(500).json({ ok: false, error: 'No se pudieron cargar tus datos. Probá de nuevo en un momento.' });
  }
}
async function autofichaGuardar(req, res) {
  res.setHeader('Cache-Control', 'no-store, private');
  const v = verificarTokenAutoficha(String(req.body?.t || ''));
  if (!v.ok) return respuestaTokenMalo(res, v);
  try {
    const actuales = await leerCamposAutoficha(v.fichaId);
    const { cambios, errores } = validarCambios(req.body?.cambios, actuales);
    // Que el teléfono o el DNI nuevos no pertenezcan a OTRA ficha (evita pisar identidades).
    for (const { campo, valor } of cambios) {
      if (campo !== 'telefono' && campo !== 'dni') continue;
      const otra = campo === 'telefono'
        ? await buscarPacienteConsolidadoPorTelefono(valor, { cache: true }).catch(() => null)
        : await buscarPacienteConsolidadoPorDni(valor, { cache: true }).catch(() => null);
      if (otra && otra.fichaId && otra.fichaId !== v.fichaId) errores[campo] = 'Ese dato ya figura en otra ficha. Avisale a la secretaria.';
    }
    if (Object.keys(errores).length) return res.status(400).json({ ok: false, errores });
    if (!cambios.length) return res.status(200).json({ ok: true, guardados: [] });
    for (const { campo, valor } of cambios) if (!(await guardarCampoFicha(v.fichaId, campo, valor)).ok) return res.status(503).json({ ok: false, error: 'No se pudieron guardar los datos.' });
    await espejarFichaBestEffort(v.fichaId);
    logActividad({ tipo: 'autoficha', detalle: `Paciente completó sus datos (${cambios.map((c) => c.campo).join(', ')})`, actor: 'paciente-qr' }).catch(() => {});
    return res.status(200).json({ ok: true, guardados: cambios.map((c) => c.campo) });
  } catch (error) {
    console.error('[autoficha] guardado falló');
    return res.status(500).json({ ok: false, error: 'No se pudieron guardar los datos.' });
  }
}
// Editor de datos personales para la secretaria (/datosqr y /gestion): mismos campos que
// "Mis datos", pero con GESTION_KEY y TODOS editables (también nombre, apellido y DNI).
function fichaIdValido(id) { return /^sb-[A-Za-z0-9_-]{1,77}$/.test(String(id || '')) || /^[A-Za-z0-9_-]{20,80}$/.test(String(id || '')); }
async function datosFichaLeer(req, res) {
  if (!claveValida(req.query.key)) return res.status(401).json({ error: 'unauthorized' });
  const fichaId = String(req.query.fichaId || '');
  if (!fichaIdValido(fichaId)) return res.status(400).json({ error: 'Ficha inválida.' });
  try {
    const actuales = vistaPublica({ campos: await leerCamposAutoficha(fichaId) });
    const campos = CAMPOS_AUTOFICHA.map((c) => ({ clave: c.clave, etiqueta: c.etiqueta, tipo: c.tipo, autocomplete: c.autocomplete, valor: actuales[c.clave] ?? '', bloqueado: false }));
    res.setHeader('Cache-Control', 'no-store, private');
    return res.status(200).json({ ok: true, campos });
  } catch { return res.status(500).json({ ok: false, error: 'No se pudieron cargar los datos.' }); }
}
async function datosFichaGuardar(req, res) {
  if (!claveValida(req.body?.key)) return res.status(401).json({ error: 'unauthorized' });
  const fichaId = String(req.body?.fichaId || '');
  if (!fichaIdValido(fichaId)) return res.status(400).json({ error: 'Ficha inválida.' });
  try {
    const actuales = await leerCamposAutoficha(fichaId);
    const { cambios, errores } = validarCambios(req.body?.cambios, actuales, { permitirBloqueados: true });
    for (const { campo, valor } of cambios) {
      if (campo !== 'telefono' && campo !== 'dni') continue;
      const otra = campo === 'telefono'
        ? await buscarPacienteConsolidadoPorTelefono(valor, { cache: true }).catch(() => null)
        : await buscarPacienteConsolidadoPorDni(valor, { cache: true }).catch(() => null);
      if (otra && otra.fichaId && otra.fichaId !== fichaId) errores[campo] = 'Ese dato ya figura en otra ficha.';
    }
    if (Object.keys(errores).length) return res.status(400).json({ ok: false, errores });
    if (!cambios.length) return res.status(200).json({ ok: true, guardados: [] });
    for (const { campo, valor } of cambios) if (!(await guardarCampoFicha(fichaId, campo, valor)).ok) return res.status(503).json({ ok: false, error: 'No se pudieron guardar los datos.' });
    await espejarFichaBestEffort(fichaId);
    logActividad({ tipo: 'datos-ficha', detalle: `Secretaria editó datos (${cambios.map((c) => c.campo).join(', ')})`, actor: 'gestion' }).catch(() => {});
    return res.status(200).json({ ok: true, guardados: cambios.map((c) => c.campo) });
  } catch { return res.status(500).json({ ok: false, error: 'No se pudieron guardar los datos.' }); }
}
// QR que Ayelén le muestra al paciente: lo lleva a crear su cuenta, sin foto del DNI (lib/cuentas.js).
async function autofichaToken(req, res) {
  if (!claveValida(req.body?.key)) return res.status(401).json({ error: 'unauthorized' });
  const fichaId = String(req.body?.fichaId || '');
  if (!fichaIdValido(fichaId)) return res.status(400).json({ error: 'Ficha inválida.' });
  try {
    if (fichaId.startsWith('sb-')) {
      if (!await leerFichaSupabase(fichaId)) return res.status(404).json({ error: 'Ficha no encontrada.' });
      const base = baseUrlPublica(req);
      res.setHeader('Cache-Control', 'no-store, private');
      return res.status(200).json({ url: `${base}/cuenta/#qr=${tokenQr(fichaId)}` });
    }
    const drive = getPacientesDriveClient();
    const { data } = await conReintentos(() => drive.files.get({ fileId: fichaId, fields: 'id,parents,trashed' }));
    if (data.trashed || !(data.parents || []).includes(PACIENTES_FOLDER_ID)) return res.status(404).json({ error: 'Ficha no encontrada.' });
    const base = baseUrlPublica(req);
    res.setHeader('Cache-Control', 'no-store, private');
    return res.status(200).json({ url: `${base}/cuenta/#qr=${tokenQr(fichaId)}` });
  } catch (error) {
    return res.status(500).json({ error: 'No se pudo generar el QR.' });
  }
}

async function sincronizarArchivosModo(req, res) {
  if (!isValidAdminKey(req.query.key)) return res.status(401).json({ error: 'unauthorized' });
  try {
    const drive = getPacientesDriveClient();
    const tipo = req.query.tipo === 'foto' || req.query.tipo === 'receta' ? req.query.tipo : null;
    const limite = Math.min(100, Math.max(1, parseInt(req.query.limite || '15', 10) || 15));
    const carpetas = [];
    if (!tipo || tipo === 'foto') carpetas.push({ id: await getOrCreateFotosFolderId(drive), tipo: 'foto' });
    if (!tipo || tipo === 'receta') carpetas.push({ id: await getOrCreateRecetasFolderId(drive), tipo: 'receta' });
    const ficheros = [];
    for (const carpeta of carpetas) {
      const archivos = await listarArchivosDrive(drive, carpeta.id);
      ficheros.push(...archivos.map((f) => ({ ...f, tipo: carpeta.tipo })));
    }
    if (req.query.dryRun === '1') {
      return res.status(200).json({ dryRun: true, archivos: ficheros.length, bytes: ficheros.reduce((n, f) => n + (Number(f.size) || 0), 0), fotos: ficheros.filter((f) => f.tipo === 'foto').length, recetas: ficheros.filter((f) => f.tipo === 'receta').length });
    }
    return res.status(200).json(await copiarArchivosLote({ drive, ficheros, supabaseUrl: process.env.SUPABASE_URL, serviceKey: process.env.SUPABASE_SERVICE_KEY, limite }));
  } catch (error) {
    return res.status(500).json({ error: String(error?.message || 'error').slice(0, 140) });
  }
}

async function sincronizarConfigModo(req, res) {
  if (!isValidAdminKey(req.query.key)) return res.status(401).json({ error: 'unauthorized' });
  try {
    const { leerTodoParaEspejo } = await import('../../lib/adminConfig.js');
    const { espejarLote } = await import('../../lib/espejoConfig.js');
    const todo = await leerTodoParaEspejo();
    if (req.query.dryRun === '1') return res.status(200).json({ dryRun: true, configs: todo.configs.length, actividad: todo.actividad.length, alertas: todo.alertas.length });
    return res.status(200).json(await espejarLote(todo));
  } catch (error) {
    return res.status(500).json({ error: String(error?.message || 'error').slice(0, 140) });
  }
}

async function sincronizarTurnosModo(req, res) {
  if (!isValidAdminKey(req.query.key)) return res.status(401).json({ error: 'unauthorized' });
  const parseDias = (valor, defecto) => {
    const n = Number.parseInt(valor, 10);
    return Number.isFinite(n) && n >= 0 ? Math.min(n, 730) : defecto;
  };
  const resultado = await sincronizarTurnosVentana({
    diasAtras: parseDias(req.query.dias_atras, 30),
    diasAdelante: parseDias(req.query.dias_adelante, 120),
    dryRun: req.query.dryRun === '1',
  });
  return res.status(resultado.error ? 500 : 200).json(resultado);
}

async function verificarLecturasModo(req, res) {
  if (!isValidAdminKey(req.query.key)) return res.status(401).json({ error: 'unauthorized' });
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !serviceKey) return res.status(500).json({ error: 'Falta configuración de Supabase.' });
  const parse = (v, d) => { const n = Number.parseInt(v, 10); return Number.isFinite(n) && n >= 0 ? n : d; };
  const limite = Math.min(40, parse(req.query.limite, 10));
  const offset = parse(req.query.offset, 0);
  const drive = getPacientesDriveClient();
  const archivos = (await listarArchivosPacientes(drive)).sort((a, b) => a.id.localeCompare(b.id));
  const seleccion = archivos.slice(offset, offset + limite);
  const sheets = getPacientesSheetsClient();
  const cliente = crearClienteSupabase({ url, serviceKey });
  const distintas = [], sin_ficha_json = [], errores = [];
  let comparadas = 0, iguales = 0;
  for (const { id } of seleccion) {
    try {
      const google = (await leerFichaSoloLectura(sheets, id)).fichaJson;
      const guardada = await cliente.leerFicha(id);
      const fichaJson = guardada?.ficha;
      if (fichaJson == null) { sin_ficha_json.push(id); continue; }
      const normalizar = (f) => { const { driveModifiedTime, ...resto } = f || {}; return resto; };
      const canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v);
      const a = canon(normalizar(google)), b = canon(normalizar(fichaJson));
      comparadas += 1;
      if (JSON.stringify(a) === JSON.stringify(b)) iguales += 1;
      else {
        const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])];
        distintas.push({ id, campos_distintos: keys.filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])) });
      }
    } catch { errores.push({ id, error: 'No se pudo comparar la ficha.' }); }
  }
  return res.status(200).json({ ok: errores.length === 0 && distintas.length === 0 && sin_ficha_json.length === 0, total: archivos.length, comparadas, iguales, distintas, sin_ficha_json, errores });
}

async function sincronizarDelta({ limite = 5 } = {}) {
  const drive = getPacientesDriveClient();
  const archivos = await listarArchivosPacientesConModifiedTime(drive);
  const cliente = crearClienteSupabase({ url: process.env.SUPABASE_URL, serviceKey: process.env.SUPABASE_SERVICE_KEY });
  const estado = await cliente.estadoSync();
  const pendientes = archivos.filter((archivo) => {
    if (!estado.has(archivo.id)) return true;
    const guardado = estado.get(archivo.id);
    if (guardado == null) return true;
    const driveTime = Date.parse(archivo.modifiedTime || '');
    const savedTime = Date.parse(guardado);
    return Number.isFinite(driveTime) && (!Number.isFinite(savedTime) || driveTime > savedTime);
  }).sort((a, b) => (Date.parse(a.modifiedTime || '') || 0) - (Date.parse(b.modifiedTime || '') || 0));
  const seleccion = pendientes.slice(0, Math.max(0, limite));
  let cotizacionFallback = 0;
  try {
    const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date());
    const lista = await historicoDolarBlue();
    for (let i = lista.length - 1; i >= 0; i -= 1) if (lista[i].fecha <= hoy) { cotizacionFallback = Math.round(((lista[i].compra + lista[i].venta) / 2) * 100) / 100; break; }
  } catch {}
  const sheets = getPacientesSheetsClient();
  const errores = [];
  let ok_count = 0;
  for (let i = 0; i < seleccion.length; i += 1) {
    const archivo = seleccion[i];
    try {
      const ficha = await leerFichaSoloLectura(sheets, archivo.id);
      await cliente.sincronizarFicha(construirPayload(archivo.id, ficha, { cotizacionFallback, driveModifiedTime: ficha.driveModifiedTime || archivo.modifiedTime || null }));
      ok_count += 1;
    } catch (error) { errores.push({ id: archivo.id, mensaje: mensajeSeguro(error) }); }
  }
  return { pendientes: pendientes.length, procesadas: seleccion.length, ok_count, errores };
}

// Fetch liviano de un solo campo (una sola celda, C14 = teléfono dentro del rango
// C5:C15 que usa obtenerFicha) — usado por el cruce de fichas de nivel 3 en
// pacientes/index.html (mismo teléfono + nombre parecido), que solo necesita comparar
// un teléfono para un puñado de candidatos por turno, no la ficha completa.
async function obtenerTelefonoFicha(req, res) {
  const id = req.query.id;
  if (!id) return res.status(400).json({ error: 'Falta id.' });
  if (String(id).startsWith('sb-')) {
    const ficha = await leerFichaSupabase(id);
    if (!ficha) return res.status(503).json({ error: 'Ficha no disponible.' });
    return res.status(200).json({ telefono: String(ficha.campos?.telefono || '') });
  }
  if (escrituraPrimariaActiva(process.env)) {
    const ficha = await leerFichaSupabase(id);
    if (!ficha) return res.status(503).json({ error: 'No se pudo leer el teléfono en Supabase.' });
    return res.status(200).json({ telefono: String(ficha.campos?.telefono || '') });
  }
  const sheets = getPacientesSheetsClient();
  const { data } = await conReintentos(() => sheets.spreadsheets.values.get({ spreadsheetId: id, range: `${SHEET_NAME}!C14` }));
  const telefono = data.values?.[0]?.[0] || '';
  res.status(200).json({ telefono: String(telefono) });
}

async function obtenerModified(req, res) {
  const id = req.query.id;
  if (!id) return res.status(400).json({ error: 'Falta id.' });
  if (String(id).startsWith('sb-')) return res.status(200).json({ modifiedTime: null });
  const drive = getPacientesDriveClient();
  const { data } = await conReintentos(() => drive.files.get({ fileId: id, fields: 'modifiedTime' }));
  res.status(200).json({ modifiedTime: data.modifiedTime });
}

// Autocompletado de teléfono al crear un paciente (ver decisions.md / tasks del pedido):
// coincidencia EXACTA de nombre+apellido en cualquiera de los dos calendarios, cualquier
// fecha. Única coincidencia -> teléfono. Ninguna o varias -> null (nunca se adivina).
async function telefonoDesdeTurnos(req, res) {
  const nombre = (req.query.nombre || '').trim();
  const apellido = (req.query.apellido || '').trim();
  if (!nombre || !apellido) return res.status(200).json({ telefono: null, multiple: false });

  const calendar = getCalendarClient();
  const q = `${nombre} ${apellido}`;

  const [principal, sobreturnos] = await Promise.all([
    conReintentos(() => calendar.events.list({ calendarId: CALENDAR_ID, q, maxResults: 2500, singleEvents: true })),
    conReintentos(() => calendar.events.list({ calendarId: SOBRETURNOS_CALENDAR_ID, q, maxResults: 2500, singleEvents: true })),
  ]);

  const objetivo = normalizarTexto(q);
  const telefonos = new Set();
  [...(principal.data.items || []), ...(sobreturnos.data.items || [])].forEach((ev) => {
    if (normalizarTexto(ev.summary || '') !== objetivo) return;
    const tel = extraerTelefono(ev.description);
    if (tel) telefonos.add(tel);
  });

  if (telefonos.size === 1) {
    return res.status(200).json({ telefono: [...telefonos][0], multiple: false });
  }
  res.status(200).json({ telefono: null, multiple: telefonos.size > 1 });
}

// Autocompletado cruzado ficha → turno (dirección opuesta a telefonoDesdeTurnos): un
// turno de hoy sin teléfono, cuya ficha coincidente sí tiene uno, se completa solo (sin
// popup, ver decisions.md — el frontend ya hizo el match exacto de nombre+apellido antes
// de llamar acá). El teléfono viene tal cual está escrito en la ficha (texto libre, no
// necesariamente E.164) — a diferencia de agregar-telefono.js de /gestion, acá no se pasa
// por telefonoParaWhatsApp() porque el dato no viene del selector de país. Re-chequea que
// el evento siga sin teléfono antes de escribir (defensivo: puede haber pasado tiempo
// entre que el cliente armó la lista de "hoy" y esta llamada).
async function completarTelefonoTurno(req, res) {
  const { eventId, calendarId, telefono } = req.body;
  if (!eventId || !calendarId || !telefono) {
    return res.status(400).json({ success: false, message: 'Faltan datos.' });
  }
  try {
    if (agendaPrimariaActiva()) {
      const resultado = await escribirAgendaRpc('consultorio_agenda_actualizar_contacto', { id: eventId, telefono });
      if (!resultado?.ok) return res.status(503).json({ success: false, message: resultado?.error || 'No se pudo actualizar el teléfono en Supabase.' });
      return res.status(200).json({ success: true, telefono });
    }
    const calendar = getCalendarClient();
    const { data: ev } = await conReintentos(() => calendar.events.get({ calendarId, eventId }));
    if (extraerTelefono(ev.description)) {
      return res.status(200).json({ success: true, sinCambios: true }); // ya tiene, no se pisa
    }
    const limpia = (ev.description || '').replace(/\s+$/, '');
    const nuevaDescripcion = limpia ? `${limpia}\nTeléfono: ${telefono}` : `Teléfono: ${telefono}`;
    await conReintentos(() => calendar.events.patch({ calendarId, eventId, requestBody: { description: nuevaDescripcion } }));
    await espejarTurnosBestEffort();
    res.status(200).json({ success: true, telefono });
  } catch (err) {
    console.error(err);
    await avisarFallo({ endpoint: 'api/gestion/pacientes.js', detalle: 'completar-telefono-turno', error: err });
    res.status(500).json({ success: false, message: 'No se pudo completar el teléfono del turno.' });
  }
}

// ---------- Mapeo teléfono↔ficha ("¿Es este paciente?", ver decisions.md) ----------
// Hoja chica y propia (no una ficha), se crea sola la primera vez que hace falta —
// mismo patrón que getOrCreateBackupFolderId más abajo. Nunca se toca a mano.
async function getOrCreateMapeoSheetId(sheets, drive) {
  const { data } = await conReintentos(() => drive.files.list({
    q: `'${PACIENTES_FOLDER_ID}' in parents and name = '${MAPEO_TELEFONO_FICHA_NAME}' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`,
    fields: 'files(id)',
  }));
  if (data.files && data.files.length) return data.files[0].id;

  const creada = await conReintentos(() => sheets.spreadsheets.create({
    requestBody: { properties: { title: MAPEO_TELEFONO_FICHA_NAME } },
    fields: 'spreadsheetId',
  }));
  const id = creada.data.spreadsheetId;
  await conReintentos(() => sheets.spreadsheets.values.update({
    spreadsheetId: id,
    range: 'A1:D1',
    valueInputOption: 'RAW',
    requestBody: { values: [['telefono', 'dni', 'decision', 'fecha']] },
  }));
  // Recién creada, la hoja vive en "Mi unidad" — se mueve a la carpeta de Pacientes para
  // que quede junto a todo lo demás (mismo criterio que getOrCreateBackupFolderId).
  await conReintentos(() => drive.files.update({ fileId: id, addParents: PACIENTES_FOLDER_ID, fields: 'id' }));
  return id;
}

async function leerMapeos(sheets, mapeoId) {
  const { data } = await conReintentos(() => sheets.spreadsheets.values.get({ spreadsheetId: mapeoId, range: 'A2:D' }));
  return (data.values || [])
    .filter((r) => r[0])
    .map((r) => ({ telefono: r[0] || '', dni: r[1] || '', decision: r[2] || '', fecha: r[3] || '' }));
}

// Upsert por (teléfono, dni): si ya hay una fila para ese par, actualiza decisión/fecha
// en vez de duplicar (por si Ayelen cambia de opinión sobre el mismo par más adelante).
async function guardarMapeo(sheets, mapeoId, { telefono, dni, decision }) {
  const { data } = await conReintentos(() => sheets.spreadsheets.values.get({ spreadsheetId: mapeoId, range: 'A2:D' }));
  const filas = data.values || [];
  const idx = filas.findIndex((r) => r[0] === telefono && r[1] === dni);
  const fecha = new Date().toISOString();
  if (idx === -1) {
    await conReintentos(() => sheets.spreadsheets.values.append({
      spreadsheetId: mapeoId,
      range: 'A:D',
      valueInputOption: 'RAW',
      insertDataOption: 'INSERT_ROWS',
      requestBody: { values: [[telefono, dni, decision, fecha]] },
    }));
  } else {
    const filaSheet = idx + 2; // +1 por el encabezado, +1 porque Sheets es 1-index
    await conReintentos(() => sheets.spreadsheets.values.update({
      spreadsheetId: mapeoId,
      range: `C${filaSheet}:D${filaSheet}`,
      valueInputOption: 'RAW',
      requestBody: { values: [[decision, fecha]] },
    }));
  }
}

async function leerMapeosDesdeGoogle() {
  const sheets = getPacientesSheetsClient();
  const drive = getPacientesDriveClient();
  const mapeoId = await getOrCreateMapeoSheetId(sheets, drive);
  return leerMapeos(sheets, mapeoId);
}

async function obtenerMapeos(req, res) {
  // Con Supabase primario los mapeos viven en la configuración (se copian de Google una sola vez).
  if (escrituraPrimariaActiva(process.env)) return res.status(200).json(await leerMapeosSupabase({ leerGoogle: leerMapeosDesdeGoogle }));
  const mapeos = await leerMapeosDesdeGoogle();
  res.status(200).json(mapeos);
}

// ---------- Cumpleaños de hoy (/pacientes y /gestion, ver el pedido) ----------
// Mismo patrón que calcularDeuda() en admin.js: recorrer TODAS las fichas es la
// operación más lenta del panel, así que se lee solo C8 (fechaNacimiento, una celda
// por ficha) en lotes de 25 en paralelo, y se cachea en memoria del proceso 10 minutos
// (el cumpleaños de alguien no cambia en el medio de una sesión de trabajo).
// fechaNacimiento se guarda como texto "D/M/AAAA" (ver pacientes/index.html,
// fn-dia/fn-mes/fn-anio) — acá solo importan día y mes.
let cacheCumple = null; // { valor, ts }
const TTL_CUMPLE_MS = 600000;
async function calcularCumpleanosHoy(forzar) {
  if (!forzar && cacheCumple && Date.now() - cacheCumple.ts < TTL_CUMPLE_MS) return cacheCumple.valor;

  const [, hoyMesStr, hoyDiaStr] = formatArgDay(new Date()).split('-');
  const hoyMes = parseInt(hoyMesStr, 10);
  const hoyDia = parseInt(hoyDiaStr, 10);

  const resultado = [];
  if (escrituraPrimariaActiva(process.env)) {
    const filas = await listarPacientesSupabase();
    if (!Array.isArray(filas)) throw new Error('No se pudieron leer pacientes en Supabase.');
    for (const p of filas) {
      const f = p.ficha_json?.campos?.fechaNacimiento || '';
      const partes = String(f).split(/[/-]/);
      if (partes.length >= 2 && Number(partes[0]) === hoyDia && Number(partes[1]) === hoyMes) resultado.push({ nombre: p.nombre, apellido: p.apellido, fechaNacimiento: f, id: p.id });
    }
    cacheCumple = { valor: resultado, ts: Date.now() };
    return resultado;
  }
  try {
    const drive = getPacientesDriveClient();
    const sheets = getPacientesSheetsClient();
    const archivos = await listarArchivosPacientes(drive);

    const LOTE = 25;
    for (let i = 0; i < archivos.length; i += LOTE) {
      const lote = aProcesar.slice(i, i + LOTE);
      const resultados = await Promise.all(lote.map(async (f) => {
        try {
          const { data } = await conReintentos(() => sheets.spreadsheets.values.get({ spreadsheetId: f.id, range: `${SHEET_NAME}!C8` }));
          const fechaNac = String(data.values?.[0]?.[0] || '');
          const [diaStr, mesStr] = fechaNac.split('/');
          const dia = parseInt(diaStr, 10);
          const mes = parseInt(mesStr, 10);
          if (dia !== hoyDia || mes !== hoyMes) return null;
          const { nombre, apellido, dni } = parsearNombreArchivo(f.name);
          return { id: f.id, nombre, apellido, dni };
        } catch (err) {
          console.warn(`[pacientes.js] no se pudo leer fechaNacimiento de ${f.name}:`, err?.message || err);
          return null;
        }
      }));
      resultados.forEach((r) => { if (r) resultado.push(r); });
    }
  } catch (err) {
    console.warn('[pacientes.js] no se pudo calcular cumpleaños de hoy:', err?.message || err);
  }

  cacheCumple = { valor: resultado, ts: Date.now() };
  return resultado;
}

async function cumpleanosHoy(req, res) {
  try {
    const lista = await calcularCumpleanosHoy(!!req.query.forzar);
    res.status(200).json(lista);
  } catch (err) {
    if (escrituraPrimariaActiva(process.env)) return res.status(503).json({ error: 'No se pudieron leer cumpleaños en Supabase.' });
    throw err;
  }
}

// "Más completo" = más palabras: y a igualdad de palabras, más caracteres. Sin lógica
// más sofisticada que esa, a propósito (ver el pedido).
function completitudNombre(nombreCompleto) {
  const palabras = (nombreCompleto || '').trim().split(/\s+/).filter(Boolean);
  return { palabras: palabras.length, longitud: (nombreCompleto || '').trim().length };
}
function esMasCompleto(a, b) {
  const ca = completitudNombre(a);
  const cb = completitudNombre(b);
  if (ca.palabras !== cb.palabras) return ca.palabras > cb.palabras;
  return ca.longitud > cb.longitud;
}

// Acción de "¿Es este paciente?" — Sí/No. Guarda la decisión de forma permanente (por
// teléfono+DNI, así no se vuelve a preguntar lo mismo) y, si es "Sí", corrige el nombre
// del lado que esté incompleto (ficha o turno) con el más completo de los dos. Se llama
// tanto al tocar el botón como, en silencio, cada vez que el mapeo ya guardado resuelve
// un match automático (ver pacientes/index.html) — es idempotente, no rompe nada
// repetirla con los mismos datos.
async function confirmarMatch(req, res) {
  const { eventId, calendarId, telefono, fichaId, dni, decision, turnoTitulo } = req.body;
  if (!fichaId || (decision !== 'si' && decision !== 'no')) {
    return res.status(400).json({ success: false, message: 'Datos incompletos.' });
  }

  try {
    const telNorm = normalizarTelefonoMapeo(telefono);
    const dniNorm = normalizarDni(dni);

    let mapeoGuardado = false;
    if (telNorm && dniNorm) {
      if (escrituraPrimariaActiva(process.env)) {
        await guardarMapeoSupabase({ telefono: telNorm, dni: dniNorm, decision }, { leerGoogle: leerMapeosDesdeGoogle });
      } else {
        const sheetsMapeo = getPacientesSheetsClient();
        const driveMapeo = getPacientesDriveClient();
        const mapeoId = await getOrCreateMapeoSheetId(sheetsMapeo, driveMapeo);
        await guardarMapeo(sheetsMapeo, mapeoId, { telefono: telNorm, dni: dniNorm, decision });
      }
      mapeoGuardado = true;
    }

    if (decision === 'si' && turnoTitulo) {
      const { nombre: nombreFicha = '', apellido: apellidoFicha = '' } = await leerCamposAutoficha(fichaId);
      const nombreCompletoFicha = `${nombreFicha} ${apellidoFicha}`.trim();
      const turno = (turnoTitulo || '').trim();

      if (turno && esMasCompleto(turno, nombreCompletoFicha) && esExtensionDeNombre(nombreCompletoFicha, turno)) {
        const partes = turno.split(/\s+/);
        const nuevoNombre = partes.shift() || '';
        const nuevoApellido = partes.join(' ');
        const n = await guardarCampoFicha(fichaId, 'nombre', nuevoNombre), a = n.ok ? await guardarCampoFicha(fichaId, 'apellido', nuevoApellido) : n;
        if (!a.ok) return res.status(503).json({ success: false, message: 'No se pudo actualizar la ficha.' });
      } else if (nombreCompletoFicha && esMasCompleto(nombreCompletoFicha, turno) && esExtensionDeNombre(turno, nombreCompletoFicha) && eventId && calendarId) {
        const calendar = getCalendarClient();
        await conReintentos(() => calendar.events.patch({
          calendarId, eventId, requestBody: { summary: nombreCompletoFicha },
        }));
        await espejarTurnosBestEffort();
      }
    }

    res.status(200).json({ success: true, mapeoGuardado });
  } catch (err) {
    console.error(err);
    await avisarFallo({ endpoint: 'api/gestion/pacientes.js', detalle: 'confirmar-match', error: err });
    res.status(500).json({ success: false, message: 'No se pudo guardar la confirmación.' });
  }
}

// ---------- Escritura ----------

async function crearPaciente(req, res) {
  const { nombre, apellido, campos = {} } = req.body;
  if (!nombre || !nombre.trim() || !apellido || !apellido.trim()) {
    return res.status(400).json({ success: false, message: 'Nombre y apellido son obligatorios.' });
  }
  // Una ficha con el nombre solo no sirve para nada: no se puede ubicar a la persona ni unir con sus turnos.
  if (!normalizarDni(campos.dni) && String(campos.telefono || '').replace(/\D/g, '').length < 6) {
    return res.status(400).json({ success: false, message: 'Cargá al menos el DNI o el teléfono. Una ficha sin datos no se guarda.' });
  }
  const resultado = await crearPacienteInterno({ nombre, apellido, campos });
  res.status(200).json(resultado);
}

// Lógica de creación, separada de crearPaciente (arriba) para que la pueda llamar
// también el flujo de recetas (ver más abajo): si una receta llega de un paciente que
// no tiene ficha todavía, se crea una automáticamente con lo que se pudo leer del PDF
// (ver el pedido, 2026-08-20) reusando este mismo camino, sin duplicar la lógica de
// copiar la plantilla / detectar duplicados por DNI / cargar los campos iniciales.
async function crearPacienteInterno({ nombre, apellido, campos = {} }) {
  if (escrituraPrimariaActiva(process.env)) {
    const creada = await crearFichaSupabase({ nombre, apellido, campos });
    if (creada?.ok) {
      // El email no vive en la ficha sino en el registro central de pacientes (igual que en el
      // camino Google): se guarda ahi junto con telefono/DNI. Best-effort, nunca rompe la creacion.
      await upsertPacienteConsolidado({
        telefono: campos.telefono, nombre: aTituloCase(nombre), apellido: aTituloCase(apellido), dni: campos.dni,
        fichaId: creada.id, origen: 'ficha', email: String(campos.email || '').trim(),
      }).catch(() => {});
      return { success: true, id: creada.id, nombre: aTituloCase(nombre), apellido: aTituloCase(apellido) };
    }
    if (creada?.motivo === 'dni_duplicado') {
      const fichaExistente = await leerFichaSupabase(creada.id).catch(() => null);
      return { success: false, duplicado: true, id: creada.id,
        nombre: fichaExistente?.campos?.nombre || aTituloCase(nombre),
        apellido: fichaExistente?.campos?.apellido || aTituloCase(apellido),
        message: 'Ya existe una ficha con este DNI.' };
    }
    if (creada?.motivo !== 'sin_snapshot') {
      return { success: false, message: creada?.motivo === 'sin_nombre' ? 'Nombre y apellido son obligatorios.' : 'No se pudo crear la ficha.' };
    }
  }
  const drive = getPacientesDriveClient();
  const sheets = getPacientesSheetsClient();

  // Detección de duplicados por DNI (ver decisions.md): nunca se crea una segunda ficha
  // con el mismo DNI — se ofrece abrir la existente en su lugar. Red de seguridad
  // server-side además del chequeo que ya hace el cliente contra la lista en memoria.
  const dniNormalizado = normalizarDni(campos.dni);
  if (dniNormalizado) {
    const existente = await buscarPacientePorDni(drive, dniNormalizado);
    if (existente) {
      return {
        success: false,
        duplicado: true,
        id: existente.id,
        nombre: existente.nombre,
        apellido: existente.apellido,
        message: 'Ya existe una ficha con este DNI.',
      };
    }
  }

  // El nombre de archivo usa la misma versión en Title Case que va a quedar en las
  // celdas C5/C6 — si no, la lista de /pacientes (que parsea el nombre del archivo)
  // mostraría algo distinto de lo que muestra la ficha abierta (celdas del Sheet).
  const nombreFinal = nombreArchivo({ nombre: aTituloCase(nombre), apellido: aTituloCase(apellido), dni: campos.dni });
  const copia = await conReintentos(() => drive.files.copy({
    fileId: FICHA_TEMPLATE_ID,
    requestBody: { name: nombreFinal, parents: [PACIENTES_FOLDER_ID] },
  }));
  let id = copia.data.id;

  // Idempotencia ante reintentos (mismo criterio que crearTurno en lib/googleCalendar.js):
  // si drive.files.copy() tira un error transitorio pero en realidad SÍ llegó a copiar el
  // archivo del lado del servidor, conReintentos() reintenta y termina copiando DOS veces.
  // Se detecta acá (buscando de nuevo por DNI, excluyendo la copia recién creada) y se
  // descarta la duplicada, quedándose con la primera que haya quedado registrada.
  if (dniNormalizado) {
    const otraExistente = await buscarPacientePorDni(drive, dniNormalizado, id);
    if (otraExistente) {
      await conReintentos(() => drive.files.update({ fileId: id, requestBody: { trashed: true } }));
      id = otraExistente.id;
      return { success: true, id, nombre: otraExistente.nombre, apellido: otraExistente.apellido };
    }
  }

  const datos = { ...campos, nombre, apellido };
  const campoACelda = (campo) => ({
    range: `${SHEET_NAME}!${CAMPO_CELDA[campo]}`,
    values: [[CAMPOS_MAYUSCULAS.has(campo) ? aTituloCase(datos[campo]) : datos[campo]]],
  });
  const tieneValor = (campo) => datos[campo] != null && String(datos[campo]).trim() !== '';
  // RAW para teléfono/nº de afiliado (ver escribirCampoEnSheet, mismo motivo: no perder
  // un 0 inicial), USER_ENTERED para el resto (fechas y DNI necesitan parseo real).
  const filasCrudas = CAMPOS_ORDENADOS.filter((c) => CAMPOS_TEXTO_CRUDO.has(c) && tieneValor(c)).map(campoACelda);
  const filasParseadas = CAMPOS_ORDENADOS.filter((c) => !CAMPOS_TEXTO_CRUDO.has(c) && tieneValor(c)).map(campoACelda);

  if (filasCrudas.length) {
    await conReintentos(() => sheets.spreadsheets.values.batchUpdate({
      spreadsheetId: id,
      requestBody: { valueInputOption: 'RAW', data: filasCrudas },
    }));
  }
  if (filasParseadas.length) {
    await conReintentos(() => sheets.spreadsheets.values.batchUpdate({
      spreadsheetId: id,
      requestBody: { valueInputOption: 'USER_ENTERED', data: filasParseadas },
    }));
  }

  // Best-effort, ver lib/pacientesConsolidados.js (nunca tira) — se espera (await) antes
  // de responder porque una función serverless puede congelarse apenas se manda la
  // respuesta, así que un "fire and forget" acá se arriesgaría a cortarse a la mitad.
  await upsertPacienteConsolidado({
    telefono: datos.telefono, nombre, apellido, dni: datos.dni, fichaId: id, origen: 'ficha',
    email: String(campos.email || '').trim(),
  });

  return { success: true, id, nombre, apellido };
}

async function actualizarCampo(req, res) {
  const { id, campo, valor } = req.body;
  if (!id || !campo || !CAMPO_CELDA[campo]) {
    return res.status(400).json({ success: false, message: 'Campo inválido.' });
  }

  if (await intentarEscrituraFicha(id, 'actualizar-campo', { campo, valor }, res, { success: true })) return;

  try {
    await escribirCampoEnSheet(id, campo, valor);
    res.status(200).json({ success: true });
  } catch (err) {
    console.error(err);
    await respaldarCambioFallido(id, 'actualizar-campo', { campo, valor });
    await avisarFallo({ endpoint: 'api/gestion/pacientes.js', detalle: `actualizar-campo (${campo}), respaldado`, error: err });
    res.status(200).json({ success: true, pendiente: true });
  }
}

// RAW para teléfono, nº de afiliado y fecha de nacimiento: con USER_ENTERED, Sheets los
// interpretaría y convertiría — se comería un 0 inicial (ej. un fijo con característica
// "011") o convertiría la fecha a serial de fecha (la celda C8 tiene formato de fecha en
// la plantilla), y al releerla devolvería un formato variable tipo "7/7/2026" sin pad,
// que el select de mes del frontend no podía rellenar (bug "el mes de nacimiento
// aparece borrado", reportado el 2026-08-24 — ver pacientes/index.html, renderFicha).
// No hay ninguna fórmula que dependa de que estas celdas sean numéricas/fecha, así que
// se guardan tal cual se tipearon.
const CAMPOS_TEXTO_CRUDO = new Set(['telefono', 'nAfiliado', 'fechaNacimiento']);

async function escribirCampoEnSheet(id, campo, valor) {
  const sheets = getPacientesSheetsClient();
  const valorFinal = campo === 'dni' ? formatearDniConPuntos(valor) : (CAMPOS_MAYUSCULAS.has(campo) ? aTituloCase(valor) : valor);
  await conReintentos(() => sheets.spreadsheets.values.update({
    spreadsheetId: id,
    range: `${SHEET_NAME}!${CAMPO_CELDA[campo]}`,
    valueInputOption: CAMPOS_TEXTO_CRUDO.has(campo) ? 'RAW' : 'USER_ENTERED',
    requestBody: { values: [[valorFinal ?? '']] },
  }));

  if (campo === 'nombre' || campo === 'apellido' || campo === 'dni' || campo === 'telefono') {
    // C14 (teléfono) se lee siempre acá, aunque no haya cambiado, porque
    // upsertPacienteConsolidado() necesita la identidad completa de la fila (no solo el
    // campo que se acaba de tocar) para no pisar los otros con vacío por accidente.
    const { data } = await conReintentos(() => sheets.spreadsheets.values.get({ spreadsheetId: id, range: `${SHEET_NAME}!C5:C7` }));
    const [nombre = '', apellido = '', dni = ''] = (data.values || []).map((r) => r[0] || '');
    let telefono = valorFinal;
    if (campo !== 'telefono') {
      const { data: dataTel } = await conReintentos(() => sheets.spreadsheets.values.get({ spreadsheetId: id, range: `${SHEET_NAME}!C14` }));
      telefono = dataTel.values?.[0]?.[0] || '';
    }
    if (campo === 'nombre' || campo === 'apellido' || campo === 'dni') {
      const drive = getPacientesDriveClient();
      await conReintentos(() => drive.files.update({ fileId: id, requestBody: { name: nombreArchivo({ nombre, apellido, dni }) } }));
    }
    await upsertPacienteConsolidado({ telefono, nombre, apellido, dni, fichaId: id, origen: 'ficha' });
  }
}

// Traba de seguridad (ver el pedido, 2026-08-20 — endurecimiento tras el incidente
// de ese día): justo antes de escribir un movimiento/prestación NUEVO en una fila,
// confirma que esa fila realmente está vacía en las 4 columnas relevantes — releída
// fresca del Sheet (no reusa la lectura que sirvió para calcular primeraFilaLibre), para
// acortar al máximo la ventana entre "decidir dónde escribir" y "escribir de verdad". Si
// la fila tiene datos, tira un error claro en vez de dejar que se pise en silencio.
// Pensada como red de seguridad genérica ante CUALQUIER futuro bug de lógica parecido a
// éste — no asume que la única causa posible sea primeraFilaLibre(). Quien llama a esto
// NO debe reintentar ciegamente contra la misma fila: repetiría el mismo pisado.
//
// 2026-08-24: "vacía" ahora se decide con esCeldaConDatoReal() (mismo criterio que
// primeraFilaLibre en lib/pacientesSheet.js), para que la contaminación 'FALSE'/'TRUE'
// string de la validación de casilla mal aplicada no se interprete como datos cargados
// (bug "La fila 2001 ya tiene datos cargados"). Además valida que la fila esté DENTRO
// del rango permitido (18..2000) — una fila fuera de rango nunca es una fila válida para
// escribir, sin importar lo que contenga.
async function confirmarFilaLibre(sheets, id, fila, esPrestacion) {
  if (!Number.isInteger(fila) || fila < MOVIMIENTOS_FILA_INICIO || fila > MOVIMIENTOS_FILA_FIN) {
    throw new Error('No hay filas libres dentro del rango de la ficha. Avisale a Fausto para revisar la ficha.');
  }
  const rango = esPrestacion ? `${SHEET_NAME}!J${fila}:M${fila}` : `${SHEET_NAME}!B${fila}:E${fila}`;
  const { data } = await conReintentos(() => sheets.spreadsheets.values.get({ spreadsheetId: id, range: rango }));
  const [col1, col2, col3, col4] = (data.values && data.values[0]) || [];
  const vacia = !esCeldaConDatoReal(col1) && !esCeldaConDatoReal(col2) && !esCeldaConDatoReal(col3) && !esCeldaConDatoReal(col4);
  if (!vacia) {
    throw new Error(`La fila ${fila} tiene datos cargados y no se puede sobrescribir. Avisale a Fausto para revisar la ficha.`);
  }
}

// ---------- Fusión manual de fichas duplicadas (por DNI, ver decisions.md) ----------
// El sistema NUNCA decide solo cuál ficha mantener ni cómo resolver un dato
// contradictorio entre las dos — todo eso ya viene resuelto por la secretaria desde el
// frontend (comparación campo a campo, "cuál ficha mantener", conflictos resueltos a
// mano). Esta función solo ejecuta la consolidación ya decidida: escribe los campos
// finales en la ficha que se mantiene, migra TODOS los movimientos y prestaciones de la
// ficha que se va a la que queda, y manda la ficha vieja a la papelera de Drive (no se
// borra para siempre — se puede recuperar a mano desde Drive si hace falta).
// Borrar = mandar a la papelera (supabase/papelera_fichas.sql). Nunca se destruye una historia clínica.
async function papeleraFicha(req, res) {
  const { id, accion } = req.body, borrar = accion === 'ficha-eliminar';
  if (typeof id !== 'string' || !id || id.length > 120) return res.status(400).json({ success: false, message: 'Falta la ficha.' });
  const r = await rpcConsolidados('consultorio_papelera', { p: { accion: borrar ? 'eliminar' : 'restaurar', ficha: id } }).catch(() => null);
  if (!r?.ok) {
    const message = r?.motivo === 'dni_duplicado' ? 'Ya hay otra ficha con ese DNI. Primero revisá cuál es la correcta.' : r?.motivo === 'sin_ficha' ? 'Esa ficha ya no existe.' : 'No se pudo guardar. Probá de nuevo en unos segundos.';
    return res.status(r?.motivo ? 409 : 503).json({ success: false, message });
  }
  const f = await leerFichaSupabase(id).catch(() => null);
  logActividad({ tipo: borrar ? 'ficha_eliminada' : 'ficha_recuperada', detalle: `${f?.campos?.nombre || ''} ${f?.campos?.apellido || ''}`.trim() || 'Ficha sin nombre', actor: 'gestion' }).catch(() => {});
  return res.status(200).json({ success: true });
}
async function fusionarPacientes(req, res) {
  const { idMantener, idEliminar, campos } = req.body;
  if (!idMantener || !idEliminar || idMantener === idEliminar) {
    return res.status(400).json({ success: false, message: 'Fichas inválidas para fusionar.' });
  }
  if (escrituraPrimariaActiva(process.env)) {
    let resultado;
    try {
      const decision = await ejecutarEscrituraPrimaria({
        activa: true,
        aplicar: () => fusionarEnSupabase({ destino: idMantener, origen: idEliminar, campos }),
        escribirGoogle: async () => null,
      });
      resultado = decision.resultado;
      if (decision.ruta === 'supabase' && resultado?.ok) {
        // La fusión ya está hecha: si esto falla, los turnos de la ficha vieja quedan sin ficha y hay que saberlo.
        const pasos = [() => moverVinculos(idEliminar, idMantener), () => moverFichaConsolidada(idEliminar, idMantener)];
        for (const paso of pasos) if (!(await paso()) && !(await paso())) await avisarFallo({ endpoint: 'api/gestion/pacientes.js', detalle: 'fusionar: turnos de la ficha vieja', error: new Error(`No se pudieron pasar de ${idEliminar} a ${idMantener}`) }).catch(() => {});
      }
      if (decision.ruta === 'supabase' && resultado?.ok) return res.status(200).json({ success: true, id: idMantener, version: resultado.version });
      if (decision.ruta !== 'google') return res.status(503).json({ success: false, message: 'No pudimos confirmar la fusión en Supabase. Reintentá luego.' });
    } catch {
      return res.status(503).json({ success: false, message: 'No pudimos confirmar la fusión en Supabase. Reintentá luego.' });
    }
  }
  if (String(idMantener).startsWith('sb-') || String(idEliminar).startsWith('sb-')) {
    return res.status(503).json({ success: false, message: 'Supabase no está disponible para fusionar estas fichas.' });
  }

  const sheets = getPacientesSheetsClient();
  const drive = getPacientesDriveClient();

  // 1. Campos finales (ya resueltos a mano) en la ficha que se mantiene.
  if (campos) {
    for (const campo of CAMPOS_ORDENADOS) {
      if (campos[campo] != null) {
        await escribirCampoEnSheet(idMantener, campo, campos[campo]);
      }
    }
  }

  // 2. Migrar movimientos de la ficha que se va, al final de los que ya tiene la que queda.
  const { data: movData } = await conReintentos(() => sheets.spreadsheets.values.get({ spreadsheetId: idEliminar, range: rangoMovimientos() }));
  const { data: monData } = await conReintentos(() => sheets.spreadsheets.values.get({ spreadsheetId: idEliminar, range: rangoMonedaMovimientos() })).catch(() => ({ data: { values: [] } }));
  const monedasOrigen = monData.values || [];
  const movimientos = (movData.values || [])
    .map((row, i) => Object.assign(row, { moneda: monedasOrigen[i] || [] }))
    .filter((row) => row[0] || row[1] || row[2] || row[3]);
  if (movimientos.length) {
    const { data: destinoMov } = await conReintentos(() => sheets.spreadsheets.values.get({ spreadsheetId: idMantener, range: rangoMovimientos() }));
    let fila = primeraFilaLibre(destinoMov.values || []);
    for (const row of movimientos) {
      const [fecha, tratamiento, debe, haber, , , formaPago] = row;
      await confirmarFilaLibre(sheets, idMantener, fila, false);
      await escribirMovimientoEnFila(idMantener, fila, {
        fecha, tratamiento, debe, haber, formaPago,
        monedaDebe: row.moneda[0] || '', monedaHaber: row.moneda[1] || '', aplicaA: row.moneda[2] || '', cotizacion: row.moneda[3] || '',
      });
      fila += 1;
    }
  }

  // 3. Migrar prestaciones de obra social, mismo criterio.
  const { data: presData } = await conReintentos(() => sheets.spreadsheets.values.get({ spreadsheetId: idEliminar, range: rangoPrestacionesObraSocial() }));
  const prestaciones = (presData.values || []).filter((row) => row[0] || row[1] || row[2]);
  if (prestaciones.length) {
    const { data: destinoPres } = await conReintentos(() => sheets.spreadsheets.values.get({ spreadsheetId: idMantener, range: rangoPrestacionesObraSocial() }));
    let filaP = primeraFilaLibre(destinoPres.values || []);
    for (const row of prestaciones) {
      const [fecha, tratamiento, codigo, autorizado] = row;
      await confirmarFilaLibre(sheets, idMantener, filaP, true);
      await escribirPrestacionEnFila(idMantener, filaP, { fecha, tratamiento, codigo, autorizado: autorizado === true || autorizado === 'TRUE' });
      filaP += 1;
    }
  }

  // 4. La ficha duplicada va a la papelera (reversible desde Drive), nunca borrado permanente.
  await conReintentos(() => drive.files.update({ fileId: idEliminar, requestBody: { trashed: true } }));

  res.status(200).json({ success: true, id: idMantener });
}

// ---------- Tratamientos con inicio y fin (2026-12-21) ----------
// Se guardan en `tratamientos` dentro de la ficha de Supabase; la planilla de Google no
// tiene columnas para esto, así que sin Supabase primaria se avisa en vez de perder el dato.
const ACCIONES_TRATAMIENTO = new Set(['tratamiento-agregar', 'tratamiento-editar', 'tratamiento-finalizar', 'tratamiento-reabrir', 'tratamiento-eliminar']);
async function guardarTratamiento(req, res) {
  const { accion, id, idRegistro, nombre, inicio, fin } = req.body;
  if (!id || !idRegistro) return res.status(400).json({ success: false, message: 'Faltan datos del tratamiento.' });
  if (await intentarEscrituraFicha(id, accion, { idRegistro, nombre, inicio, fin }, res, (r) => ({ success: true, tratamientos: r.ficha.tratamientos || [] }))) return;
  return res.status(503).json({ success: false, message: 'No se pudo guardar el tratamiento. Reintentá en unos segundos.' });
}

async function movimientoAgregar(req, res) {
  const { id, fecha, tratamiento, debe, haber, formaPago, monedaDebe, monedaHaber, aplicaA, cotizacion } = req.body;
  const moneda = { monedaDebe, monedaHaber, aplicaA, cotizacion };
  const proximo = req.body.proximoTurno !== undefined ? { proximoTurno: req.body.proximoTurno } : {};
  // Fecha obligatoria para movimientos NUEVOS (ver el pedido, 2026-08-20) — elimina la
  // posibilidad de que exista una fila con datos reales pero sin fecha, que fue
  // justamente el patrón que causó el incidente del 2026-08-20. No aplica a editar
  // (movimientoEditar) ni a los movimientos viejos ya cargados sin fecha, que quedan
  // protegidos por el fix de primeraFilaLibre() sin necesitar migración.
  if (!id || !fecha || !String(fecha).trim()) return res.status(400).json({ success: false, message: 'Falta fecha.' });

  if (await intentarEscrituraFicha(id, 'movimiento-agregar', { fecha, tratamiento, debe, haber, formaPago, ...moneda, ...proximo, ...(req.body.idNuevo ? { idNuevo: String(req.body.idNuevo) } : {}) }, res, (r) => ({ success: true, idRegistro: r.cambios?.[0]?.id }))) return;

  const sheets = getPacientesSheetsClient();
  let fila;
  try {
    const { data } = await conReintentos(() => sheets.spreadsheets.values.get({ spreadsheetId: id, range: rangoMovimientos() }));
    fila = primeraFilaLibre(data.values || []);
    await confirmarFilaLibre(sheets, id, fila, false);
  } catch (err) {
    console.error(err);
    await avisarFallo({ endpoint: 'api/gestion/pacientes.js', detalle: 'movimiento-agregar: traba de seguridad', error: err });
    return res.status(200).json({ success: false, message: err.message });
  }

  try {
    await escribirMovimientoEnFila(id, fila, { fecha, tratamiento, debe, haber, formaPago, ...moneda });
    // Confirmación automática (best-effort): solo cuando hay una fecha y contenido real
    // (un movimiento nuevo es "el paciente vino ese día" — ver decisions.md 2026-08-25).
    const fechaISO = fechaMovimientoAISO(fecha || '');
    if (fechaISO && (tratamiento || Number(debe) > 0 || Number(haber) > 0 || formaPago)) {
      await confirmarTurnosDeFichaEnFecha({ fichaId: id, fechaISO }).catch(() => {});
    }
    res.status(200).json({ success: true, fila });
  } catch (err) {
    console.error(err);
    await respaldarCambioFallido(id, 'movimiento-agregar', { fecha, tratamiento, debe, haber, formaPago, ...moneda });
    await avisarFallo({ endpoint: 'api/gestion/pacientes.js', detalle: 'movimiento-agregar, respaldado', error: err });
    // fila incluida igual que en el caso feliz: el autosave (2026-08-25) la necesita
    // para seguir EDITANDO esa misma fila en la próxima tecla — si no, cada keystroke
    // encolaba un movimiento-agregar nuevo y la recuperación duplicaba la fila.
    res.status(200).json({ success: true, pendiente: true, fila });
  }
}

async function movimientoEditar(req, res) {
  const { id, fila, fecha, tratamiento, debe, haber, formaPago, confirmarAuto, monedaDebe, monedaHaber, aplicaA, cotizacion } = req.body;
  const moneda = { monedaDebe, monedaHaber, aplicaA, cotizacion };
  if (!id || (!fila && !req.body.idRegistro)) return res.status(400).json({ success: false, message: 'Falta fila.' });
  const body = { fila, idRegistro: req.body.idRegistro, fecha, tratamiento, debe, haber, formaPago, monedaDebe, monedaHaber, aplicaA, cotizacion, confirmarAuto, ...(req.body.cobertura ? { cobertura: req.body.cobertura } : {}), ...(req.body.proximoTurno !== undefined ? { proximoTurno: req.body.proximoTurno } : {}) };
  if (await intentarEscrituraFicha(id, 'movimiento-editar', body, res, { success: true })) return;

  try {
    await escribirMovimientoEnFila(id, fila, { fecha, tratamiento, debe, haber, formaPago, ...moneda });
    // Confirmación automática solo cuando el front avisa que la FECHA cambió en esta
    // edición (confirmarAuto: true) — cubre "editar un movimiento y moverlo a otro día".
    if (confirmarAuto) {
      const fechaISO = fechaMovimientoAISO(fecha || '');
      if (fechaISO) {
        await confirmarTurnosDeFichaEnFecha({ fichaId: id, fechaISO }).catch(() => {});
      }
    }
    res.status(200).json({ success: true });
  } catch (err) {
    console.error(err);
    await respaldarCambioFallido(id, 'movimiento-editar', { fila, fecha, tratamiento, debe, haber, formaPago, ...moneda });
    await avisarFallo({ endpoint: 'api/gestion/pacientes.js', detalle: 'movimiento-editar, respaldado', error: err });
    res.status(200).json({ success: true, pendiente: true });
  }
}

// Moneda de una fila (cuenta en dólares): solo 'USD' / 'ARS' son válidos, lo demás queda vacío.
const monedaValida = (v) => (v === 'USD' || v === 'ARS' ? v : '');
async function escribirMonedaEnFila(id, fila, { monedaDebe, monedaHaber, aplicaA, cotizacion }) {
  // undefined en los cuatro = el front no maneja dólares para esta ficha: no se toca nada.
  if ([monedaDebe, monedaHaber, aplicaA, cotizacion].every((v) => v === undefined)) return;
  const cot = Number(cotizacion);
  const sheets = getPacientesSheetsClient();
  await conReintentos(() => sheets.spreadsheets.values.update({
    spreadsheetId: id,
    range: rangoMonedaFila(fila),
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: [[monedaValida(monedaDebe), monedaValida(monedaHaber), monedaValida(aplicaA), cot > 0 ? cot : '']] },
  }));
}

async function escribirMovimientoEnFila(id, fila, { fecha, tratamiento, debe, haber, formaPago, monedaDebe, monedaHaber, aplicaA, cotizacion }) {
  const sheets = getPacientesSheetsClient();
  await asegurarColumnaFormaPago(id);
  await conReintentos(() => sheets.spreadsheets.values.update({
    spreadsheetId: id,
    range: `${SHEET_NAME}!B${fila}:E${fila}`,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: [[fecha, aTituloCase(tratamiento) || '', debe || 0, haber || 0]] },
  }));
  await conReintentos(() => sheets.spreadsheets.values.update({
    spreadsheetId: id,
    range: `${SHEET_NAME}!H${fila}`,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: [[aMayusculas(formaPago) || '']] },
  }));
  await escribirMonedaEnFila(id, fila, { monedaDebe, monedaHaber, aplicaA, cotizacion });
}

// Lógica compartida de anulación: relee la fila y, si todavía no está anulada, la marca
// "[ANULADO] ..." (conservando los montos originales en el texto) y pone Debe/Haber en 0
// para que deje de afectar el saldo (las fórmulas de Saldo se recalculan solas, ver
// pacientesSheet.js). Devuelve true si anuló, false si ya estaba anulada (no toca nada).
// La usan movimientoAnular (handler, con respaldo de emergencia) y movimientoAnularInterno
// (recuperación de respaldos, el llamador maneja el error) — refactor 2026-08-24 para no
// duplicar el cuerpo en los dos.
async function anularMovimientoEnSheet(sheets, id, fila) {
  const { data } = await conReintentos(() => sheets.spreadsheets.values.get({
    spreadsheetId: id, range: `${SHEET_NAME}!B${fila}:E${fila}`,
  }));
  const [fecha = '', tratamiento = '', debe = 0, haber = 0] = (data.values && data.values[0]) || [];
  if (/^\[ANULADO\]/.test(tratamiento)) return false; // ya estaba anulado, no hace nada
  // Google devuelve los montos ya con "$" (ej. "$45.677,83"): no duplicar el signo.
  const conSigno = (v) => { const t = String(v ?? '').trim(); return !t || t === '0' ? '$0,00' : t.startsWith('$') ? t : `$${t}`; };
  const nuevoTexto = `[ANULADO] ${tratamiento} (era: Debe ${conSigno(debe)} / Haber ${conSigno(haber)})`;
  await conReintentos(() => sheets.spreadsheets.values.update({
    spreadsheetId: id,
    range: `${SHEET_NAME}!B${fila}:E${fila}`,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: [[fecha, nuevoTexto, 0, 0]] },
  }));
  return true;
}

// Nunca se borra un movimiento físicamente: se marca "[ANULADO]" en el texto (con los
// montos originales, para no perder el dato) y se ponen Debe/Haber en 0 para que deje de
// afectar el saldo (las fórmulas de Saldo sí se recalculan solas, ver pacientesSheet.js).
async function movimientoAnular(req, res) {
  const { id, fila } = req.body;
  if (!id || (!fila && !req.body.idRegistro)) return res.status(400).json({ success: false, message: 'Falta fila.' });
  if (await intentarEscrituraFicha(id, 'movimiento-anular', { fila, idRegistro: req.body.idRegistro }, res, { success: true })) return;

  try {
    const sheets = getPacientesSheetsClient();
    await anularMovimientoEnSheet(sheets, id, fila);
    res.status(200).json({ success: true });
  } catch (err) {
    console.error(err);
    await respaldarCambioFallido(id, 'movimiento-anular', { fila });
    await avisarFallo({ endpoint: 'api/gestion/pacientes.js', detalle: 'movimiento-anular, respaldado', error: err });
    res.status(200).json({ success: true, pendiente: true });
  }
}

// EXCEPCIÓN a la regla "nunca se borra un movimiento físicamente": la usa SOLO el
// autosave de /pacientes (autosave tipo Google Sheets, pedido 2026-08-25) cuando el
// odontólogo crea un movimiento nuevo, el autosave ya escribió la fila, y después
// borra TODO el contenido con la tecla de retroceso — quedaría una fila vacía de
// basura que no se puede anular ni mostrar. Como esa fila fue creada por el propio
// autosave en esta misma sesión (el frontend conoce su número), se limpia de verdad:
// se escriben celdas vacías en B:E (fecha/tratamiento/debe/haber) y en H (forma de
// pago) y la fila vuelve a quedar "libre" para el próximo movimiento. NUNCA se usa
// para filas preexistentes: editarlas y dejarlas vacías restaura el contenido original
// en el frontend (ver abrirFormMov/autosaveMovAhora), no llega nunca acá.
async function movimientoLimpiar(req, res) {
  const { id, fila } = req.body;
  if (!id || (!fila && !req.body.idRegistro)) return res.status(400).json({ success: false, message: 'Falta fila.' });
  if (await intentarEscrituraFicha(id, 'movimiento-limpiar', { fila, idRegistro: req.body.idRegistro }, res, { success: true })) return;

  try {
    const sheets = getPacientesSheetsClient();
    await conReintentos(() => sheets.spreadsheets.values.update({
      spreadsheetId: id,
      range: `${SHEET_NAME}!B${fila}:E${fila}`,
      valueInputOption: 'USER_ENTERED',
      requestBody: { values: [['', '', '', '']] },
    }));
    await conReintentos(() => sheets.spreadsheets.values.update({
      spreadsheetId: id,
      range: `${SHEET_NAME}!H${fila}`,
      valueInputOption: 'USER_ENTERED',
      requestBody: { values: [['']] },
    }));
    await escribirMonedaEnFila(id, fila, { monedaDebe: '', monedaHaber: '', aplicaA: '', cotizacion: '' });
    res.status(200).json({ success: true });
  } catch (err) {
    console.error(err);
    await respaldarCambioFallido(id, 'movimiento-limpiar', { fila });
    await avisarFallo({ endpoint: 'api/gestion/pacientes.js', detalle: 'movimiento-limpiar, respaldado', error: err });
    res.status(200).json({ success: true, pendiente: true });
  }
}

// ---------- Estado de prestaciones a obra social ----------
// Tabla aparte (columnas J-M, misma fila de arranque que movimientos) — Obra
// social/Nº de afiliado/Plan viven en C11/C12/C13 (CAMPO_CELDA, vía actualizar-campo),
// L14/L15/L16 son solo fórmulas espejo dentro del propio Sheet, nunca se les escribe acá.
// Sin lógica de saldo — a diferencia de movimientos, "eliminar" borra de verdad la fila
// (no hace falta "anular": no hay ningún total que dependa de estos datos).

async function prestacionAgregar(req, res) {
  const { id, fecha, tratamiento, codigo, autorizado } = req.body;
  if (!id || !fecha || !String(fecha).trim()) return res.status(400).json({ success: false, message: 'Falta fecha.' });

  if (await intentarEscrituraFicha(id, 'prestacion-agregar', { fecha, tratamiento, codigo, autorizado }, res, (r) => ({ success: true, idRegistro: r.cambios?.[0]?.id }))) return;

  const sheets = getPacientesSheetsClient();
  let fila;
  try {
    const { data } = await conReintentos(() => sheets.spreadsheets.values.get({ spreadsheetId: id, range: rangoPrestacionesObraSocial() }));
    fila = primeraFilaLibre(data.values || []);
    await confirmarFilaLibre(sheets, id, fila, true);
  } catch (err) {
    console.error(err);
    await avisarFallo({ endpoint: 'api/gestion/pacientes.js', detalle: 'prestacion-agregar: traba de seguridad', error: err });
    return res.status(200).json({ success: false, message: err.message });
  }

  try {
    await escribirPrestacionEnFila(id, fila, { fecha, tratamiento, codigo, autorizado });
    res.status(200).json({ success: true, fila });
  } catch (err) {
    console.error(err);
    await respaldarCambioFallido(id, 'prestacion-agregar', { fecha, tratamiento, codigo, autorizado });
    await avisarFallo({ endpoint: 'api/gestion/pacientes.js', detalle: 'prestacion-agregar, respaldado', error: err });
    // fila incluida igual que en el caso feliz — mismo motivo que en movimiento-agregar
    // (el autosave sigue editando ESA fila, no encola agregar de nuevo).
    res.status(200).json({ success: true, pendiente: true, fila });
  }
}

async function prestacionEditar(req, res) {
  const { id, fila, fecha, tratamiento, codigo, autorizado } = req.body;
  if (!id || (!fila && !req.body.idRegistro)) return res.status(400).json({ success: false, message: 'Falta fila.' });
  if (await intentarEscrituraFicha(id, 'prestacion-editar', { fila, idRegistro: req.body.idRegistro, fecha, tratamiento, codigo, autorizado }, res, { success: true })) return;

  try {
    await escribirPrestacionEnFila(id, fila, { fecha, tratamiento, codigo, autorizado });
    res.status(200).json({ success: true });
  } catch (err) {
    console.error(err);
    await respaldarCambioFallido(id, 'prestacion-editar', { fila, fecha, tratamiento, codigo, autorizado });
    await avisarFallo({ endpoint: 'api/gestion/pacientes.js', detalle: 'prestacion-editar, respaldado', error: err });
    res.status(200).json({ success: true, pendiente: true });
  }
}

async function prestacionEliminar(req, res) {
  const { id, fila } = req.body;
  if (!id || (!fila && !req.body.idRegistro)) return res.status(400).json({ success: false, message: 'Falta fila.' });
  if (await intentarEscrituraFicha(id, 'prestacion-eliminar', { fila, idRegistro: req.body.idRegistro }, res, { success: true })) return;

  try {
    await escribirPrestacionEnFila(id, fila, { fecha: '', tratamiento: '', codigo: '', autorizado: false });
    res.status(200).json({ success: true });
  } catch (err) {
    console.error(err);
    await respaldarCambioFallido(id, 'prestacion-eliminar', { fila });
    await avisarFallo({ endpoint: 'api/gestion/pacientes.js', detalle: 'prestacion-eliminar, respaldado', error: err });
    res.status(200).json({ success: true, pendiente: true });
  }
}

async function escribirPrestacionEnFila(id, fila, { fecha, tratamiento, codigo, autorizado }) {
  const sheets = getPacientesSheetsClient();
  await conReintentos(() => sheets.spreadsheets.values.update({
    spreadsheetId: id,
    range: `${SHEET_NAME}!J${fila}:M${fila}`,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: [[fecha || '', aMayusculas(tratamiento) || '', aMayusculas(codigo) || '', !!autorizado]] },
  }));
}

async function asegurarColumnaFormaPago(id) {
  const sheets = getPacientesSheetsClient();
  const { data } = await conReintentos(() => sheets.spreadsheets.values.get({ spreadsheetId: id, range: `${SHEET_NAME}!H17` }));
  if ((data.values || [[]])[0]?.[0] === 'Forma de pago') return;

  const meta = await conReintentos(() => sheets.spreadsheets.get({ spreadsheetId: id, fields: 'sheets.properties' }));
  const sheetId = meta.data.sheets[0].properties.sheetId;

  await conReintentos(() => sheets.spreadsheets.batchUpdate({
    spreadsheetId: id,
    requestBody: {
      requests: [
        {
          updateDimensionProperties: {
            range: { sheetId, dimension: 'COLUMNS', startIndex: FORMA_PAGO_COLUMN_INDEX, endIndex: FORMA_PAGO_COLUMN_INDEX + 1 },
            properties: { hiddenByUser: false },
            fields: 'hiddenByUser',
          },
        },
      ],
    },
  }));
  await conReintentos(() => sheets.spreadsheets.values.update({
    spreadsheetId: id,
    range: `${SHEET_NAME}!H17`,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: [['Forma de pago']] },
  }));
}

// ---------- Fotos de pacientes (/mobilephotouploaderodfrancovinzon) ----------
// Carpeta propia (no la del paciente — las fichas son un Sheet, no un lugar donde
// meter binarios) con un archivo por foto: nombre "{pacienteId}__{timestamp}.jpg",
// la descripción de la foto va en el campo `description` nativo de Drive (no hace
// falta una hoja de metadata aparte). Se auto-crea la primera vez, mismo patrón que
// getOrCreateBackupFolderId de acá abajo.
const FOTOS_FOLDER_NAME = 'Fotos de pacientes (no tocar)';
const FOTO_MAX_BYTES = 4 * 1024 * 1024; // margen bajo el límite real de Vercel (4.5MB), ver decisions.md

async function getOrCreateFotosFolderId(drive) {
  const { data } = await conReintentos(() => drive.files.list({
    q: `'${PACIENTES_FOLDER_ID}' in parents and name = '${FOTOS_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
    fields: 'files(id)',
  }));
  if (data.files && data.files.length) return data.files[0].id;
  const creada = await conReintentos(() => drive.files.create({
    requestBody: { name: FOTOS_FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder', parents: [PACIENTES_FOLDER_ID] },
    fields: 'id',
  }));
  return creada.data.id;
}

async function listarFotos(req, res) {
  const pacienteId = req.query.id;
  if (!pacienteId) return res.status(400).json({ error: 'Falta id.' });
  try {
    const drive = getPacientesDriveClient();
    const folderId = await getOrCreateFotosFolderId(drive);
    const { data } = await conReintentos(() => drive.files.list({
      q: `'${folderId}' in parents and name contains '${pacienteId}__' and trashed = false`,
      fields: 'files(id, name, description, createdTime)',
      orderBy: 'createdTime desc',
    }));
    const fotos = (data.files || [])
      .filter((f) => f.name.startsWith(`${pacienteId}__`)) // "contains" de Drive es difuso, confirmar el prefijo exacto
      .map((f) => ({ id: f.id, descripcion: f.description || '', fecha: f.createdTime }));
    res.status(200).json(fotos);
  } catch (err) {
    console.error(err);
    res.status(200).json([]); // nunca romper la vista de fotos por un error de Drive
  }
}

async function servirFotoImagen(req, res) {
  const fotoId = req.query.fotoId;
  if (!fotoId) return res.status(400).send('Falta fotoId.');
  try {
    const drive = getPacientesDriveClient();
    const { data } = await conReintentos(() => drive.files.get(
      { fileId: fotoId, alt: 'media' },
      { responseType: 'arraybuffer' }
    ));
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', mobileRequiereClave() ? 'private, no-store' : 'private, max-age=86400');
    res.status(200).send(Buffer.from(data));
  } catch (err) {
    console.error(err);
    res.status(404).send('No se pudo cargar la foto.');
  }
}

// `fotoBase64` es un data URL completo ("data:image/jpeg;base64,...") armado del lado
// del cliente después de comprimir la imagen en un <canvas> — nunca se sube el
// archivo original de la cámara tal cual (varios MB, pasaría el límite de 4.5MB de
// Vercel para el body de una función serverless, ver CLAUDE.md/decisions.md).
async function subirFoto(req, res) {
  const { pacienteId, fotoBase64, descripcion } = req.body;
  if (!pacienteId || !fotoBase64) {
    return res.status(400).json({ success: false, message: 'Faltan datos.' });
  }
  try {
    const base64Data = String(fotoBase64).replace(/^data:image\/\w+;base64,/, '');
    const buffer = Buffer.from(base64Data, 'base64');
    if (buffer.length > FOTO_MAX_BYTES) {
      return res.status(200).json({ success: false, message: 'La foto es demasiado pesada. Probá de nuevo (se comprime sola, puede ser un problema puntual).' });
    }

    const drive = getPacientesDriveClient();
    const folderId = await getOrCreateFotosFolderId(drive);
    const nombre = `${pacienteId}__${Date.now()}.jpg`;
    const creada = await conReintentos(() => drive.files.create({
      requestBody: {
        name: nombre,
        parents: [folderId],
        description: (descripcion || '').slice(0, 500),
      },
      media: { mimeType: 'image/jpeg', body: bufferToStream(buffer) },
      fields: 'id',
    }));
    res.status(200).json({ success: true, id: creada.data.id });
  } catch (err) {
    console.error(err);
    await avisarFallo({ endpoint: 'api/gestion/pacientes.js', detalle: 'subir-foto', error: err });
    res.status(200).json({ success: false, message: 'No se pudo subir la foto. Probá de nuevo.' });
  }
}

// Borrar una foto: el control opcional de clave se aplica en el handler.
// No hay papelera propia: son fotos de trabajo, no fichas.
async function eliminarFoto(req, res) {
  const { fotoId, pacienteId } = req.body;
  if (!fotoId) return res.status(400).json({ success: false, message: 'Falta fotoId.' });
  try {
    const drive = getPacientesDriveClient();
    // Solo se borran fotos de esa ficha: nunca otro archivo del Drive. (Una pestaña abierta de antes no manda la ficha.)
    const [carpeta, { data: foto }] = await Promise.all([getOrCreateFotosFolderId(drive), conReintentos(() => drive.files.get({ fileId: fotoId, fields: 'id,name,parents' }))]);
    if (!(foto.parents || []).includes(carpeta) || (pacienteId && !String(foto.name || '').startsWith(`${pacienteId}__`))) return res.status(200).json({ success: false, message: 'Esa foto no es de esta ficha.' });
    await conReintentos(() => drive.files.delete({ fileId: fotoId }));
    res.status(200).json({ success: true });
  } catch (err) {
    console.error(err);
    await avisarFallo({ endpoint: 'api/gestion/pacientes.js', detalle: 'eliminar-foto', error: err });
    res.status(200).json({ success: false, message: 'No se pudo borrar la foto. Probá de nuevo.' });
  }
}

// ---------- Backup de emergencia (Sheets caído) ----------
// No bloquea al usuario: si escribir en el Sheet falla, el cambio se guarda como JSON en
// una carpeta aparte dentro de "Pacientes" y se reintenta solo la próxima vez que se abre
// esa misma ficha (intentarRecuperarRespaldos, arriba en obtenerFicha). No hay cron en
// este proyecto (sitio estático + serverless, ver CLAUDE.md) — el reintento "oportunista"
// en el próximo acceso es la forma de lograr esto sin sumar infraestructura nueva.
async function getOrCreateBackupFolderId(drive) {
  const { data } = await conReintentos(() => drive.files.list({
    q: `'${PACIENTES_FOLDER_ID}' in parents and name = '${BACKUP_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
    fields: 'files(id)',
  }));
  if (data.files && data.files.length) return data.files[0].id;
  const creada = await conReintentos(() => drive.files.create({
    requestBody: { name: BACKUP_FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder', parents: [PACIENTES_FOLDER_ID] },
    fields: 'id',
  }));
  return creada.data.id;
}

async function respaldarCambioFallido(pacienteId, accion, payload) {
  try {
    const drive = getPacientesDriveClient();
    const folderId = await getOrCreateBackupFolderId(drive);
    const nombre = `${pacienteId}__${Date.now()}.json`;
    await conReintentos(() => drive.files.create({
      requestBody: { name: nombre, parents: [folderId] },
      media: { mimeType: 'application/json', body: JSON.stringify({ pacienteId, accion, payload, creado: new Date().toISOString() }) },
    }));
  } catch (err) {
    // Si hasta el respaldo falla (Drive también caído), no hay más nada que hacer del
    // lado del servidor — el error ya se logueó en el catch de quien llamó a esta función.
    console.error('No se pudo guardar el respaldo de emergencia', err);
  }
}

async function intentarRecuperarRespaldos(sheets, drive, pacienteId) {
  let folderId;
  try {
    const { data } = await conReintentos(() => drive.files.list({
      q: `'${PACIENTES_FOLDER_ID}' in parents and name = '${BACKUP_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
      fields: 'files(id)',
    }));
    if (!data.files || !data.files.length) return; // no hay carpeta de respaldo todavía, nada pendiente
    folderId = data.files[0].id;
  } catch {
    return;
  }

  const { data: pendientes } = await conReintentos(() => drive.files.list({
    q: `'${folderId}' in parents and name contains '${pacienteId}__' and trashed = false`,
    fields: 'files(id, name)',
    orderBy: 'name',
  }));
  if (!pendientes.files || !pendientes.files.length) return;

  for (const archivo of pendientes.files) {
    try {
      const contenido = await conReintentos(() => drive.files.get({ fileId: archivo.id, alt: 'media' }));
      const { accion, payload } = contenido.data;
      if (accion === 'actualizar-campo') {
        await escribirCampoEnSheet(pacienteId, payload.campo, payload.valor);
      } else if (accion === 'movimiento-agregar') {
        const { data: mov } = await conReintentos(() => sheets.spreadsheets.values.get({ spreadsheetId: pacienteId, range: rangoMovimientos() }));
        const fila = primeraFilaLibre(mov.values || []);
        await confirmarFilaLibre(sheets, pacienteId, fila, false);
        await escribirMovimientoEnFila(pacienteId, fila, payload);
      } else if (accion === 'movimiento-editar') {
        await escribirMovimientoEnFila(pacienteId, payload.fila, payload);
      } else if (accion === 'movimiento-anular') {
        await movimientoAnularInterno(pacienteId, payload.fila);
      } else if (accion === 'movimiento-limpiar') {
        // Limpiado de una fila creada por el autosave y vaciada (ver movimientoLimpiar):
        // escribe celdas vacías en B:E y H para que la fila vuelva a quedar libre.
        await conReintentos(() => sheets.spreadsheets.values.update({
          spreadsheetId: pacienteId,
          range: `${SHEET_NAME}!B${payload.fila}:E${payload.fila}`,
          valueInputOption: 'USER_ENTERED',
          requestBody: { values: [['', '', '', '']] },
        }));
        await conReintentos(() => sheets.spreadsheets.values.update({
          spreadsheetId: pacienteId,
          range: `${SHEET_NAME}!H${payload.fila}`,
          valueInputOption: 'USER_ENTERED',
          requestBody: { values: [['']] },
        }));
        await escribirMonedaEnFila(pacienteId, payload.fila, { monedaDebe: '', monedaHaber: '', aplicaA: '', cotizacion: '' });
      } else if (accion === 'prestacion-agregar') {
        const { data: pres } = await conReintentos(() => sheets.spreadsheets.values.get({ spreadsheetId: pacienteId, range: rangoPrestacionesObraSocial() }));
        const fila = primeraFilaLibre(pres.values || []);
        await confirmarFilaLibre(sheets, pacienteId, fila, true);
        await escribirPrestacionEnFila(pacienteId, fila, payload);
      } else if (accion === 'prestacion-editar') {
        await escribirPrestacionEnFila(pacienteId, payload.fila, payload);
      } else if (accion === 'prestacion-eliminar') {
        await escribirPrestacionEnFila(pacienteId, payload.fila, { fecha: '', tratamiento: '', codigo: '', autorizado: false });
      }
      await conReintentos(() => drive.files.delete({ fileId: archivo.id }));
    } catch (err) {
      console.error('No se pudo recuperar un respaldo pendiente, se reintenta en el próximo acceso', err);
      // Si la traba de seguridad (confirmarFilaLibre) es la que frenó esto, reintentar
      // en el próximo acceso va a fallar exactamente igual para siempre — vale la pena
      // que Fausto se entere en vez de que quede reintentando en silencio.
      await avisarFallo({ endpoint: 'api/gestion/pacientes.js', detalle: `intentarRecuperarRespaldos: ${archivo.name}`, error: err });
    }
  }
}

async function movimientoAnularInterno(id, fila) {
  const sheets = getPacientesSheetsClient();
  await anularMovimientoEnSheet(sheets, id, fila);
}

// ---------- Recetas (capa de presentación sobre una receta ya emitida en MisRX/RCTA,
// ver decisions.md) ----------
// pdf-parse (texto estándar de un PDF) se probó primero y no sirvió: el PDF de MisRX no
// tiene una capa de texto extraíble (confirmado en producción, 2026-08-20 — pdf-parse
// encontraba las 2 páginas pero devolvía ~0 texto real). El OCR nativo de Drive sí
// funciona muy bien acá: subir el PDF convirtiéndolo a Google Doc (mimeType
// application/vnd.google-apps.document + ocrLanguage) hace que Drive le corra OCR solo
// — reusa el mismo cliente OAuth ya autorizado para todo /pacientes, sin sumar una
// librería de OCR pesada a la función serverless. El Google Doc temporal se borra
// apenas se exporta el texto, no queda rastro en Drive.
const RECETA_MAX_BYTES = 4 * 1024 * 1024; // mismo margen que las fotos, ver decisions.md
const RECETAS_FOLDER_NAME = 'Recetas de pacientes (no tocar)';

function tokensNombre(s) {
  return normalizarTexto(s || '').split(/\s+/).filter(Boolean);
}

// Regla del pedido: "si hay una coincidencia clara, asociarla sola; si hay más de una
// posible coincidencia o ninguna, preguntarle a Franco cuál es". El DNI extraído del PDF
// es el criterio más confiable (mismo criterio que usa el resto del proyecto para
// detectar duplicados, ver normalizarDni en pacientesSheet.js) así que se prueba primero
// y gana solo si matchea una única ficha; el nombre es el respaldo cuando no hay DNI
// legible o no matcheó ninguna ficha por DNI.
async function buscarCoincidenciasPaciente(drive, { paciente, dni }) {
  const archivos = await listarArchivosPacientes(drive);
  const candidatos = archivos.map((f) => {
    const { nombre, apellido, dni: dniFicha } = parsearNombreArchivo(f.name);
    return { id: f.id, nombre, apellido, dni: dniFicha };
  });

  const dniNorm = dni ? normalizarDni(dni) : '';
  if (dniNorm) {
    const porDni = candidatos.filter((p) => normalizarDni(p.dni) === dniNorm);
    if (porDni.length === 1) return { automatico: porDni[0], candidatos: [] };
  }

  const tokensReceta = tokensNombre(paciente);
  if (tokensReceta.length) {
    const porNombre = candidatos.filter((p) => {
      const tokensFicha = tokensNombre(`${p.nombre} ${p.apellido}`);
      return tokensReceta.every((t) => tokensFicha.includes(t)) || tokensFicha.every((t) => tokensReceta.includes(t));
    });
    if (porNombre.length === 1) return { automatico: porNombre[0], candidatos: [] };
    if (porNombre.length > 1) return { automatico: null, candidatos: porNombre.slice(0, 10) };
  }

  return { automatico: null, candidatos: [] };
}

// Solo procesa: OCR + parseo + intento de match de paciente. NO guarda nada todavía —
// eso pasa en guardarReceta, después de que Franco confirmó/corrigió los campos en la
// vista previa (ver el pedido: supervisión humana obligatoria, nunca guardar directo).
// Decodifica y valida el PDF entrante — compartido por el flujo de /pacientes
// (procesarRecetaPdf) y el del Atajo de iOS (recibirRecetaShortcut).
function decodificarPdfBase64(pdfBase64) {
  const buffer = Buffer.from(String(pdfBase64).replace(/^data:application\/pdf;base64,/, ''), 'base64');
  if (!buffer.length) throw new Error('El archivo no es un PDF válido.');
  if (buffer.length > RECETA_MAX_BYTES) throw new Error('El PDF es demasiado pesado.');
  return buffer;
}

// OCR (Drive) + parseo + intento de match de paciente — el núcleo común de
// procesarRecetaPdf (llamado desde /pacientes, con la ficha ya abierta) y
// recibirRecetaShortcut (llamado desde el Atajo de iOS, sin ficha de contexto).
async function ocrYParsearReceta(drive, buffer) {
  let docId;
  try {
    const creado = await conReintentos(() => drive.files.create({
      requestBody: { name: `__receta-ocr-temp-${Date.now()}`, mimeType: 'application/vnd.google-apps.document' },
      media: { mimeType: 'application/pdf', body: bufferToStream(buffer) },
      ocrLanguage: 'es',
      fields: 'id',
    }));
    docId = creado.data.id;
    // El OCR de texto (arriba) y la lectura del QR de firma electrónica (acá) leen el
    // mismo PDF por caminos separados — el OCR nunca "ve" el QR como texto (es una
    // imagen), así que ese link solo se puede sacar renderizando la página y
    // decodificando el QR directo del buffer original, ver lib/recetaFirmaQr.js.
    const [exportado, firmaElectronicaUrl] = await Promise.all([
      conReintentos(() => drive.files.export({ fileId: docId, mimeType: 'text/plain' }, { responseType: 'text' })),
      extraerUrlFirmaElectronica(buffer),
    ]);

    const receta = { ...parsearReceta(exportado.data), firmaElectronicaUrl };
    const { automatico, candidatos } = await buscarCoincidenciasPaciente(drive, { paciente: receta.paciente, dni: receta.dni });

    return { receta, camposFaltantes: camposFaltantes(receta), matchAutomatico: automatico, candidatos, texto: String(exportado.data || '') };
  } finally {
    if (docId) { try { await drive.files.delete({ fileId: docId }); } catch { /* limpieza best-effort */ } }
  }
}

async function procesarRecetaPdf(req, res) {
  const { pdfBase64 } = req.body;
  if (!pdfBase64) return res.status(400).json({ success: false, message: 'Falta el PDF.' });

  let buffer;
  try {
    buffer = decodificarPdfBase64(pdfBase64);
  } catch (err) {
    return res.status(200).json({ success: false, message: err.message });
  }

  try {
    const drive = getPacientesDriveClient();
    const resultado = await ocrYParsearReceta(drive, buffer);
    res.status(200).json({ success: true, ...resultado });
  } catch (err) {
    console.error(err);
    await avisarFallo({ endpoint: 'api/gestion/pacientes.js', detalle: 'receta-procesar-pdf', error: err });
    res.status(200).json({ success: false, message: 'No se pudo leer el PDF. Probá de nuevo.' });
  }
}

async function getOrCreateRecetasFolderId(drive) {
  const { data } = await conReintentos(() => drive.files.list({
    q: `'${PACIENTES_FOLDER_ID}' in parents and name = '${RECETAS_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
    fields: 'files(id)',
  }));
  if (data.files && data.files.length) return data.files[0].id;
  const creada = await conReintentos(() => drive.files.create({
    requestBody: { name: RECETAS_FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder', parents: [PACIENTES_FOLDER_ID] },
    fields: 'id',
  }));
  return creada.data.id;
}

async function listarRecetas(req, res) {
  const pacienteId = req.query.id;
  if (!pacienteId) return res.status(400).json({ error: 'Falta id.' });
  try {
    if (escrituraPrimariaActiva(process.env)) {
      const resultado = await listarRecetasSupabase({ fichaId: pacienteId });
      if (resultado.disponible) return res.status(200).json(resultado.recetas);
    }
    const drive = getPacientesDriveClient();
    const folderId = await getOrCreateRecetasFolderId(drive);
    const { data } = await conReintentos(() => drive.files.list({
      q: `'${folderId}' in parents and name contains '${pacienteId}__' and trashed = false`,
      fields: 'files(id, name, description, createdTime)',
      orderBy: 'createdTime desc',
    }));
    const recetas = (data.files || [])
      .filter((f) => f.name.startsWith(`${pacienteId}__`)) // "contains" de Drive es difuso, confirmar el prefijo exacto
      .map((f) => ({ id: f.id, descripcion: f.description || '', fecha: f.createdTime }));
    res.status(200).json(recetas);
  } catch (err) {
    console.error(err);
    res.status(200).json([]); // nunca romper la vista de recetas por un error de Drive
  }
}

async function servirRecetaPdf(req, res) {
  const recetaId = req.query.recetaId;
  if (!recetaId) return res.status(400).send('Falta recetaId.');
  try {
    if (escrituraPrimariaActiva(process.env)) {
      const resultado = await descargarRecetaSupabase({ id: recetaId });
      if (resultado.disponible && resultado.buffer) {
        res.setHeader('Content-Type', resultado.mimeType);
        res.setHeader('Cache-Control', 'private, no-store');
        return res.status(200).send(resultado.buffer);
      }
      if (resultado.disponible) return res.status(404).send('No se pudo cargar la receta.');
    }
    const drive = getPacientesDriveClient();
    const { data } = await conReintentos(() => drive.files.get(
      { fileId: recetaId, alt: 'media' },
      { responseType: 'arraybuffer' }
    ));
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Cache-Control', mobileRequiereClave() ? 'private, no-store' : 'private, max-age=86400');
    res.status(200).send(Buffer.from(data));
  } catch (err) {
    console.error(err);
    res.status(404).send('No se pudo cargar la receta.');
  }
}

// Genera el PDF final con la marca del consultorio y lo guarda en el historial de la
// ficha — recién acá queda "confirmada" la receta (después de que Franco la revisó en
// la vista previa). `receta` viene con los campos ya editados/confirmados del lado del
// cliente, no necesariamente igual a lo que devolvió procesarRecetaPdf.
//
// `pacienteId` viene seteado cuando se llama desde una ficha ya abierta (/pacientes).
// `crearNuevo` viene en su lugar cuando se llama desde el flujo del Atajo de iOS y no se
// encontró ninguna ficha parecida (ver el pedido, 2026-08-20): se crea una ficha nueva
// con lo que se pudo leer del PDF (nombre/apellido/dni) antes de guardar la receta ahí.
// `codigoProceso`, si viene, borra el borrador temporal de Drive una vez guardado.
async function guardarReceta(req, res) {
  const { pacienteId: pacienteIdBody, crearNuevo, receta, codigoProceso } = req.body;
  if ((!pacienteIdBody && !crearNuevo) || !receta) return res.status(400).json({ success: false, message: 'Faltan datos.' });
  try {
    const sheets = getPacientesSheetsClient();
    const drive = getPacientesDriveClient();

    let pacienteId = pacienteIdBody;
    let fichaCreada = null;
    if (!pacienteId && crearNuevo) {
      const resultadoCreacion = await crearPacienteInterno({
        nombre: crearNuevo.nombre || '',
        apellido: crearNuevo.apellido || '',
        campos: { dni: crearNuevo.dni || '' },
      });
      if (!resultadoCreacion.success && !resultadoCreacion.duplicado) {
        return res.status(200).json({ success: false, message: resultadoCreacion.message || 'No se pudo crear la ficha del paciente.' });
      }
      pacienteId = resultadoCreacion.id;
      fichaCreada = { nombre: resultadoCreacion.nombre, apellido: resultadoCreacion.apellido, yaExistia: !!resultadoCreacion.duplicado };
    }

    const { data } = await conReintentos(() => sheets.spreadsheets.values.get({ spreadsheetId: pacienteId, range: `${SHEET_NAME}!C5:C15` }));
    const c = (data.values || []).map((r) => (r[0] != null ? String(r[0]) : ''));
    while (c.length < 4) c.push('');
    const [nombre, apellido, dni, fechaNacimiento] = c;

    const pdfBuffer = await generarPdfReceta({ paciente: { nombre, apellido, dni, fechaNacimiento }, receta });

    const descripcion = [receta.fechaReceta, (receta.medicamentos || []).map((m) => m.descripcion).filter(Boolean).join('; ')]
      .filter(Boolean).join(' — ').slice(0, 500);
    if (escrituraPrimariaActiva(process.env)) {
      const resultado = await guardarRecetaSupabase({ fichaId: pacienteId, nombre: `${pacienteId}__${Date.now()}.pdf`, buffer: pdfBuffer, metadata: { descripcion, fecha_receta: receta.fechaReceta || null } });
      if (resultado.ruta === 'supabase') {
        if (codigoProceso) await borrarRecetaProceso(drive, codigoProceso);
        return res.status(200).json({ success: true, id: resultado.id, pacienteId, fichaCreada });
      }
      if (resultado.ruta === 'incierta') return res.status(200).json({ success: false, message: 'No se pudo confirmar el guardado. Revisá el historial antes de reintentar.' });
    }
    const folderId = await getOrCreateRecetasFolderId(drive);
    const creada = await conReintentos(() => drive.files.create({
      requestBody: {
        name: `${pacienteId}__${Date.now()}.pdf`,
        parents: [folderId],
        description: descripcion,
      },
      media: { mimeType: 'application/pdf', body: bufferToStream(pdfBuffer) },
      fields: 'id',
    }));

    if (codigoProceso) await borrarRecetaProceso(drive, codigoProceso);

    res.status(200).json({ success: true, id: creada.data.id, pacienteId, fichaCreada });
  } catch (err) {
    console.error(err);
    await avisarFallo({ endpoint: 'api/gestion/pacientes.js', detalle: 'receta-guardar', error: err });
    res.status(200).json({ success: false, message: 'No se pudo guardar la receta. Probá de nuevo.' });
  }
}

// ---------- Recetas "en proceso" (borradores para el Atajo de iOS, ver el pedido,
// 2026-08-20) ----------
// iOS/Safari no soporta Web Share Target (confirmado por el usuario — limitación real
// de Apple, no hay forma de que nuestra app aparezca en el menú de Compartir nativo).
// En su lugar, un Atajo de iOS manda el PDF acá por POST y recibe una URL de vuelta —
// como esa URL la abre Safari en una pestaña nueva sin ningún estado compartido con
// esta función serverless, el resultado del OCR/parseo se guarda unos minutos en Drive
// (mismo criterio "carpeta (no tocar)" que el resto del proyecto) para que esa página
// lo pueda leer por su cuenta. Se borra apenas se guarda la receta final, y cualquier
// borrador de más de 48hs que haya quedado huérfano (Franco no llegó a confirmarlo) se
// limpia solo, oportunista, la próxima vez que se crea uno nuevo — mismo patrón que la
// carpeta de respaldos de emergencia (ver getOrCreateBackupFolderId).
const RECETAS_PROCESO_FOLDER_NAME = 'Recetas en proceso (no tocar)';
const RECETA_PROCESO_TTL_MS = 48 * 60 * 60 * 1000;

async function getOrCreateRecetasProcesoFolderId(drive) {
  const { data } = await conReintentos(() => drive.files.list({
    q: `'${PACIENTES_FOLDER_ID}' in parents and name = '${RECETAS_PROCESO_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
    fields: 'files(id)',
  }));
  if (data.files && data.files.length) return data.files[0].id;
  const creada = await conReintentos(() => drive.files.create({
    requestBody: { name: RECETAS_PROCESO_FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder', parents: [PACIENTES_FOLDER_ID] },
    fields: 'id',
  }));
  return creada.data.id;
}

async function limpiarRecetasProcesoVencidas(drive, folderId) {
  try {
    const { data } = await conReintentos(() => drive.files.list({
      q: `'${folderId}' in parents and trashed = false`,
      fields: 'files(id, createdTime)',
    }));
    const vencidos = (data.files || []).filter((f) => Date.now() - new Date(f.createdTime).getTime() > RECETA_PROCESO_TTL_MS);
    await Promise.allSettled(vencidos.map((f) => drive.files.delete({ fileId: f.id })));
  } catch {
    // limpieza best-effort, nunca debe romper el flujo principal
  }
}

async function borrarRecetaProceso(drive, codigo) {
  if (escrituraPrimariaActiva(process.env)) {
    const borrado = await borrarTemporalReceta({ codigo });
    if (borrado.disponible) return;
  }
  try {
    const folderId = await getOrCreateRecetasProcesoFolderId(drive);
    const { data } = await conReintentos(() => drive.files.list({
      q: `'${folderId}' in parents and name = '${codigo}.json' and trashed = false`,
      fields: 'files(id)',
    }));
    if (data.files && data.files.length) await drive.files.delete({ fileId: data.files[0].id });
  } catch {
    // limpieza best-effort
  }
}

// ---------- Atajo "Guardar receta" (2026-12-27) ----------
// Recibe el PDF que emitió la plataforma de recetas (Receto, MisRx…) y lo guarda TAL CUAL
// en Recetas de la ficha: no se reescribe nada, así la receta sigue siendo exactamente la
// emitida y registrada. El paciente se encuentra por DNI (o nombre, si hay uno solo).
// A diferencia del Atajo viejo, escribe directo en una ficha, por eso exige la clave.
export function dniDesdeTextoReceta(texto) {
  const t = String(texto || '');
  const m = /\b(?:D\.?\s?N\.?\s?I\.?|Documento|Doc\.?)\s*(?:N[°ºo.]*\s*)?[:\-]?\s*(\d{1,2}[.\s]?\d{3}[.\s]?\d{3})\b/i.exec(t);
  return m ? m[1].replace(/\D/g, '') : '';
}
async function subirRecetaOriginal(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  const key = req.headers?.['x-gestion-key'] ?? req.body?.key;
  if (!claveValida(key)) return res.status(401).json({ success: false, mensaje: 'Clave incorrecta. Revisá la clave del Atajo.' });
  let buffer;
  try { buffer = decodificarPdfBase64(req.body.pdfBase64 || ''); } catch (err) { return res.status(200).json({ success: false, mensaje: err.message || 'Falta el PDF.' }); }
  try {
    const drive = getPacientesDriveClient();
    const { receta, texto } = await ocrYParsearReceta(drive, buffer);
    const dni = normalizarDni(receta.dni || '') || dniDesdeTextoReceta(texto);
    const lista = (await listarPacientesSupabase()) || [];
    let candidatos = dni ? lista.filter((p) => normalizarDni(p.dni) === dni) : [];
    if (!candidatos.length && receta.paciente) {
      const tr = tokensNombre(receta.paciente);
      candidatos = tr.length ? lista.filter((p) => { const tf = tokensNombre(`${p.nombre} ${p.apellido}`); return tr.every((t) => tf.includes(t)); }) : [];
    }
    if (candidatos.length !== 1) {
      const quien = dni ? `DNI ${dni}` : (receta.paciente || 'el paciente');
      return res.status(200).json({ success: false, mensaje: candidatos.length ? `Hay ${candidatos.length} fichas que coinciden con ${quien}. Subila desde la ficha.` : `No encontré la ficha de ${quien}. Revisá que el DNI esté cargado en la ficha.` });
    }
    const p = candidatos[0];
    const nombre = `${p.id}__${Date.now()}.pdf`;
    const descripcion = ['Original', receta.fechaReceta, (receta.medicamentos || []).map((m) => m.descripcion).filter(Boolean).join('; ')].filter(Boolean).join(' — ').slice(0, 500);
    let guardada = false;
    if (escrituraPrimariaActiva(process.env)) {
      const r = await guardarRecetaSupabase({ fichaId: p.id, nombre, buffer, metadata: { descripcion, fecha_receta: receta.fechaReceta || null } });
      if (r.ruta === 'incierta') return res.status(200).json({ success: false, mensaje: 'No se pudo confirmar el guardado. Mirá Recetas en la ficha antes de reintentar.' });
      guardada = r.ruta === 'supabase';
    }
    if (!guardada) {
      const folderId = await getOrCreateRecetasFolderId(drive);
      await conReintentos(() => drive.files.create({ requestBody: { name: nombre, parents: [folderId], description: descripcion }, media: { mimeType: 'application/pdf', body: bufferToStream(buffer) }, fields: 'id' }));
    }
    const paciente = `${p.nombre} ${p.apellido}`.trim();
    return res.status(200).json({ success: true, paciente, mensaje: `Guardada en Recetas de ${paciente}.` });
  } catch (err) {
    console.error(err);
    await avisarFallo({ endpoint: 'api/gestion/pacientes.js', detalle: 'receta-subir-original', error: err });
    return res.status(200).json({ success: false, mensaje: 'No se pudo guardar la receta. Probá de nuevo.' });
  }
}

// Endpoint que llama el Atajo de iOS: recibe el PDF, hace el mismo OCR+parseo+match que
// procesarRecetaPdf, y en vez de devolver el resultado directo (no hay a quién
// devolvérselo dentro de la app — el Atajo solo puede abrir una URL) lo guarda como
// borrador y devuelve la URL de la vista previa para que el Atajo la abra en Safari.
async function recibirRecetaShortcut(req, res) {
  const { pdfBase64 } = req.body;
  if (!pdfBase64) return res.status(400).json({ success: false, message: 'Falta el PDF.' });

  let buffer;
  try {
    buffer = decodificarPdfBase64(pdfBase64);
  } catch (err) {
    return res.status(200).json({ success: false, message: err.message });
  }

  try {
    const drive = getPacientesDriveClient();
    const resultado = await ocrYParsearReceta(drive, buffer);

    const codigo = crypto.randomBytes(5).toString('hex');
    let temporal = { disponible: false };
    if (escrituraPrimariaActiva(process.env)) temporal = await guardarTemporalReceta({ codigo, contenido: resultado });
    if (temporal.incierto) return res.status(200).json({ success: false, message: 'No se pudo confirmar el borrador. Probá abrir el enlace antes de reenviar el PDF.' });
    if (!temporal.disponible) {
      const folderId = await getOrCreateRecetasProcesoFolderId(drive);
      limpiarRecetasProcesoVencidas(drive, folderId); // limpieza oportunista
      await conReintentos(() => drive.files.create({ requestBody: { name: `${codigo}.json`, parents: [folderId] }, media: { mimeType: 'application/json', body: bufferToStream(Buffer.from(JSON.stringify(resultado))) }, fields: 'id' }));
    }

    res.status(200).json({ success: true, url: `${baseUrlPublica(req)}/mobilephotouploaderodfrancovinzon/receta/?codigo=${codigo}` });
  } catch (err) {
    console.error(err);
    await avisarFallo({ endpoint: 'api/gestion/pacientes.js', detalle: 'receta-recibir-shortcut', error: err });
    res.status(200).json({ success: false, message: 'No se pudo leer el PDF. Probá de nuevo.' });
  }
}

async function obtenerRecetaProceso(req, res) {
  const codigo = req.query.codigo;
  if (!codigo || !/^[a-f0-9]{10}$/.test(codigo)) return res.status(400).json({ error: 'Código inválido.' });
  try {
    if (escrituraPrimariaActiva(process.env)) {
      const temporal = await leerTemporalReceta({ codigo });
      if (temporal.disponible) {
        if (!temporal.contenido) return res.status(404).json({ error: 'No se encontró esa receta (puede que ya haya sido guardada, o que hayan pasado más de 48hs).' });
        return res.status(200).json({ success: true, codigo, ...temporal.contenido });
      }
    }
    const drive = getPacientesDriveClient();
    const folderId = await getOrCreateRecetasProcesoFolderId(drive);
    const { data } = await conReintentos(() => drive.files.list({
      q: `'${folderId}' in parents and name = '${codigo}.json' and trashed = false`,
      fields: 'files(id)',
    }));
    if (!data.files || !data.files.length) return res.status(404).json({ error: 'No se encontró esa receta (puede que ya haya sido guardada, o que hayan pasado más de 48hs).' });
    const exportado = await conReintentos(() => drive.files.get({ fileId: data.files[0].id, alt: 'media' }, { responseType: 'text' }));
    const contenido = typeof exportado.data === 'string' ? JSON.parse(exportado.data) : exportado.data;
    res.status(200).json({ success: true, codigo, ...contenido });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'No se pudo cargar la receta.' });
  }
}


// ---------- SISTEMA CENTRALIZADO DE PACIENTES: editar datos centrales (2026-08-25) ----------
// POST accion='actualizar-paciente-central' { key, dni?, telefono?, campo, valor }.
// 1) Actualiza la planilla consolidada (registro central, identificador DNI).
// 2) Si el paciente tiene ficha, sincroniza el campo en la ficha (para los campos que la
//    ficha guarda: nombre/apellido/dni/telefono — el email aún no tiene celda en la ficha).
// 3) Si cambió teléfono/email, actualiza SOLO los turnos FUTUROS del paciente en Calendar
//    (pocos por paciente; nunca los históricos — sincronización cuidada, Fase 5).
const CAMPOS_PACIENTE_CENTRAL = ['nombre', 'apellido', 'dni', 'telefono', 'email'];
async function actualizarPacienteCentral(req, res) {
  const { key, dni, telefono, campo, valor, fichaId } = req.body;
  if (!claveValida(key)) return res.status(401).json({ success: false, message: 'No autorizado.' });
  if (!CAMPOS_PACIENTE_CENTRAL.includes(campo)) {
    return res.status(400).json({ success: false, message: 'Campo inválido.' });
  }
  try {
    const filas = await listarPacientesConsolidados();
    const paciente = dni
      ? filas.find((f) => f.dni && normalizarDni(f.dni) === normalizarDni(dni))
      : (() => { const l = filas.filter((f) => f.telefono && normalizarTelefonoMapeo(f.telefono) === normalizarTelefonoMapeo(telefono) && (!fichaId || f.fichaId === fichaId)), s = l.filter((f) => !normalizarDni(f.dni)), u = s.length ? s : l; return u.length === 1 ? u[0] : null; })(); // celular de varios: no se adivina
    if (!paciente) return res.status(200).json({ success: false, message: 'Paciente no encontrado.' });

    // 1. Registro central (con ficha, lo corrige el paso 2 al guardarla: si la ficha lo rechaza, no cambia nada).
    if (!paciente.fichaId || campo === 'email') await actualizarPacienteConsolidado({ id: paciente.id, dni: paciente.dni, telefono: paciente.telefono, campos: { [campo]: valor } });

    // 2. Ficha (si existe) — el autosave de la ficha también sincroniza la planilla, no
    // se pisa nada: la ficha es la fuente de verdad para sus propios campos.
    if (paciente.fichaId && ['nombre', 'apellido', 'dni', 'telefono'].includes(campo)) {
      if (!(await guardarCampoFicha(paciente.fichaId, campo, valor)).ok) return res.status(503).json({ success: false, message: 'No se pudo actualizar la ficha.' });
    }

    // 3. Turnos futuros del paciente (teléfono/email).
    if (['telefono', 'email'].includes(campo) && String(valor || '').trim()) {
      await sincronizarTurnosFuturosPaciente(paciente, campo, valor);
    }

    res.status(200).json({ success: true, message: 'Datos del paciente actualizados.' });
  } catch (err) {
    console.error(err);
    res.status(200).json({ success: false, message: 'No se pudieron actualizar los datos.' });
  }
}

// Busca los turnos FUTUROS del paciente (por DNI exacto en la description, o por título
// si el evento no tiene DNI) y reemplaza la línea del campo en su description. Lotes
// chicos con pausa (cuota de escritura de Calendar). Nunca toca turnos pasados.
async function sincronizarTurnosFuturosPaciente(paciente, campo, valor) {
  try {
    const calendar = getCalendarClient();
    const ahora = new Date();
    const desde = ahora;
    const hasta = new Date(ahora.getTime() + 120 * 24 * 60 * 60000); // 120 días
    const dniNorm = normalizarDni(paciente.dni);
    const nombreCompleto = `${paciente.nombre} ${paciente.apellido}`.trim();
    const etiqueta = campo === 'telefono' ? 'Teléfono' : 'Email';
    const valorFinal = campo === 'telefono' ? telefonoParaWhatsApp(valor) || valor : valor;

    const eventos = [];
    for (const calendarId of [CALENDAR_ID, SOBRETURNOS_CALENDAR_ID]) {
      let pageToken;
      do {
        const { data } = await conReintentos(() => calendar.events.list({
          calendarId, timeMin: desde.toISOString(), timeMax: hasta.toISOString(),
          singleEvents: true, maxResults: 2500, pageToken,
        }));
        eventos.push(...(data.items || []).map((ev) => ({ ev, calendarId })));
        pageToken = data.nextPageToken;
      } while (pageToken);
    }

    const pendientes = eventos.filter(({ ev }) => {
      const evDni = normalizarDni(extraerDni(ev.description));
      if (evDni && dniNorm) return evDni === dniNorm;
      return !evDni && (ev.summary || '').trim() === nombreCompleto;
    });

    const LOTE = 4;
    for (let i = 0; i < pendientes.length; i += LOTE) {
      const lote = pendientes.slice(i, i + LOTE);
      await Promise.all(lote.map(async ({ ev, calendarId }) => {
        const desc = ev.description || '';
        const nueva = /Tel[eé]fono:\s*[^\n]*/.test(desc) || /Email:\s*[^\n]*/.test(desc)
          ? desc.replace(new RegExp(`${etiqueta}:\\s*[^\\n]*`, 'i'), `${etiqueta}: ${valorFinal}`)
          : `${desc.replace(/\s+$/, '')}\n${etiqueta}: ${valorFinal}`;
        await conReintentos(() => calendar.events.patch({ calendarId, eventId: ev.id, requestBody: { description: nueva } }));
        await espejarTurnosBestEffort();
      }));
      if (lote.length === LOTE) await new Promise((r) => setTimeout(r, 400));
    }
  } catch (err) {
    console.warn('[pacientes.js] no se pudieron sincronizar los turnos futuros:', err?.message || err);
  }
}

// UTILITARIO TEMPORAL DE DIAGNÓSTICO (2026-08-25) — SOLO LECTURA, no escribe nada.
async function diagnosticoConsolidados(req, res) {
  const secreto = process.env.CRON_SECRET;
  const auth = req.headers.authorization || '';
  if (!secreto || auth !== `Bearer ${secreto}`) {
    return res.status(401).json({ error: 'unauthorized' });
  }
  try {
    const drive = getPacientesDriveClient();
    const sheets = getPacientesSheetsClient();
    const { data: archivo } = await conReintentos(() => drive.files.list({
      q: `'${PACIENTES_FOLDER_ID}' in parents and name = '${PACIENTES_CONSOLIDADOS_NAME}' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`,
      fields: 'files(id, name)',
    }));
    if (!archivo.files || !archivo.files.length) {
      return res.status(200).json({ planillaExiste: false });
    }
    const id = archivo.files[0].id;
    const { data } = await conReintentos(() => sheets.spreadsheets.values.get({ spreadsheetId: id, range: 'A2:M2000' }));
    const filas = data.values || [];
    const conDatos = filas.filter((r) => r[0] || r[1] || r[2] || r[3]);
    const { data: enc } = await conReintentos(() => sheets.spreadsheets.values.get({ spreadsheetId: id, range: 'A1:M1' }));
    res.status(200).json({
      planillaExiste: true, planillaId: id,
      encabezado: enc.values?.[0] || [],
      filasTotalesEnRango: filas.length,
      filasConDatos: conDatos.length,
      primerasFilas: conDatos.slice(0, 5),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err?.message || String(err) });
  }
}

