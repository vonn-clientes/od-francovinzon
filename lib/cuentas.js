// Cuenta del paciente (/cuenta): alta con foto del DNI, ingreso, familia, turnos, resumen y datos.
// Reglas de seguridad:
//  - Con el QR que muestra Ayelén en el consultorio no hace falta nada más: ella ya sabe quién es (vence en 1 hora).
//  - Desde afuera, para crear la cuenta hacen falta DOS cosas: algo que ya tiene el consultorio (el link del turno, o el
//    DNI con los últimos 4 del celular) y la foto del DNI. La foto se lee y se descarta.
//  - Nunca se muestra plata. De la ficha solo sale un resumen con frases fijas (lib/resumenPaciente.js): ni piezas ni lo que se hizo.
//  - Contraseñas con scrypt; sesión en cookie HttpOnly; todos los límites de intentos viven en la base.
//  - La cuenta se une a la ficha SOLO por DNI exacto y nunca crea fichas.
import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { cerrarEstado, abrirEstado, armarDeps, envLectura, turnosOnlineActivos, ipDe, esPrueba, puedeCambiar } from './turnosOnline.js';
import { leerAgendaRpc, escribirAgendaRpc } from './agendaSupabase.js';
import { leerFichaSupabase } from './fichaDesdeSupabase.js';
import { bocaDePaciente, proximoControl } from './bocaPaciente.js';
import { resumenPaciente, ultimaVisita, grupoEdad } from './resumenPaciente.js';
import { esExtensionDeNombre, tokensNombre, sinNotas } from './identidadTurno.js';
import { mismoNombre, dniCerca } from './reconocerPaciente.js';
import { formatearDniConPuntos } from './dni.js';
import { firmarToken, secretoAutoficha } from './autoficha.js';
import { logActividad } from './adminConfig.js';
import { avisarFallo } from './alertas.js';
import { fotoValida, guardarFotoPerfil, leerFotoPerfil, borrarFotoPerfil, listarFotosPerfil, nombreFoto, mandarFoto } from './fotoPerfil.js';
import { leerDni, imagenValida } from './lectorDni.js';
import { enviarCorreo, correoListo } from './correo.js';
import { diaDe, horaDe, aMs, DIA, REGLAS, grupoDeAgenda, MOTIVOS, estadoConsultorio, urgenciaDeTexto, elegirOpciones } from './motorTurnos.js';
import { estadoDeCuenta, normalizarCelular } from './charlaTurnos.js';
import { crearFichaSupabase } from './crearFichaSupabase.js';
import { aplicarEnSupabase } from './escrituraPrimaria.js';
import { upsertPacienteConsolidado } from './pacientesConsolidados.js';
import { buscarVinculos } from './vinculosFicha.js';
import { normalizarDni } from './pacientesSheet.js';
import { CAMPOS_AUTOFICHA, validarCambios } from './autoficha.js';
import { claves, esElReloj, mandarAvisos, mandarOpiniones, mandarAlineadores, avisoDePrueba, suscripcionValida } from './avisos.js';
import { contextoDe, limpiarMensajes, responder } from './asistentePersonal.js';
import { AVISO_GUARDIA, reemplazo } from './cuidadoLucia.js';
import { anotarUso, anotarPregunta } from './usoApp.js';
import { isValidAdminKey } from './adminAuth.js';

const derivar = promisify(scrypt);
const DIA_S = 86400, SESION_S = 90 * DIA_S;
const COOKIE = '__Host-cuenta';
const TOPE_FOTOS_MES = 400;
// Asistente personal: topes para que el gasto en la API de Claude nunca se dispare.
const TOPE_CHARLA_DIA = 30, TOPE_CHARLA_MES = 3000;
const sha = (x) => createHash('sha256').update(String(x)).digest('hex');
const soloDig = (x) => String(x || '').replace(/\D/g, '');

async function rpc(nombre, parametros) {
  const url = String(process.env.SUPABASE_URL || '').replace(/\/$/, ''), key = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) throw new Error('Supabase no configurado');
  const r = await fetch(`${url}/rest/v1/rpc/${nombre}`, { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(parametros), signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error(`${nombre}: HTTP ${r.status}`);
  return r.json();
}
const limite = (clave, max, segundos, sumar = true) => rpc('consultorio_cuenta_limite', { p_clave: sha(clave), p_max: max, p_segundos: segundos, p_sumar: sumar });
const leerCuenta = (q) => rpc('consultorio_cuenta_leer', q);

// ---------- Contraseñas y sesión ----------
export async function hashClave(clave) { const s = randomBytes(16); return `s1$${s.toString('base64')}$${(await derivar(clave, s, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 })).toString('base64')}`; }
export async function claveCorrecta(clave, hash) {
  const [v, s, h] = String(hash || '').split('$');
  // Aunque la cuenta no exista se hace el mismo trabajo, así el tiempo no delata qué mails están registrados.
  const sal = v === 's1' && s ? Buffer.from(s, 'base64') : Buffer.alloc(16, 7);
  const d = await derivar(String(clave), sal, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  const esperada = v === 's1' && h ? Buffer.from(h, 'base64') : Buffer.alloc(32);
  return v === 's1' && esperada.length === d.length && timingSafeEqual(d, esperada);
}
export function claveValida(c, email = '') {
  if (typeof c !== 'string' || c.length < 8) return 'Usá al menos 8 caracteres.';
  if (c.length > 200) return 'Esa contraseña es demasiado larga.';
  if (/^(.)\1+$/.test(c) || /^(12345678|123456789|1234567890|password|contraseña|contrasena|qwertyui)/i.test(c) || c.toLowerCase() === String(email).toLowerCase()) return 'Esa contraseña es muy fácil de adivinar. Probá con otra.';
  return '';
}
const emailLimpio = (e) => { const x = String(e || '').trim().toLowerCase(); return /^[^\s@<>"]{1,64}@[^\s@<>"]+\.[a-z]{2,}$/.test(x) && x.length <= 120 ? x : ''; };
const taparEmail = (e) => String(e).replace(/^(.)(.*)(@.*)$/, (m, a, b, c) => a + '•'.repeat(Math.min(6, Math.max(2, b.length))) + c);
function ponerSesion(res, c) {
  const t = cerrarEstado({ t: 'sesion', id: c.id, v: c.sesion_version }, Date.now(), SESION_S * 1000);
  res.setHeader('Set-Cookie', `${COOKIE}=${t}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESION_S}`);
}
const borrarSesion = (res) => res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`);
export async function cuentaDeSesion(req) {
  const m = new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`).exec(req.headers?.cookie || '');
  const s = m && abrirEstado(m[1]);
  if (!s || s.t !== 'sesion') return null;
  const c = await leerCuenta({ p_id: s.id });
  return c && c.sesion_version === s.v ? c : null;
}
// La persona elegida en el selector: la titular o alguien que agregó. Nunca otra.
export function personaDe(c, id) {
  if (!id || id === 'yo') return { id: 'yo', dni: c.dni, nombre: c.nombre, apellido: c.apellido, titular: true };
  const p = (c.personas || []).find((x) => x.id === id);
  return p ? { id: p.id, dni: p.dni, nombre: p.nombre, apellido: p.apellido, titular: false } : null;
}
const fichaDe = async (dni) => { const r = await rpc('consultorio_ficha_por_identidad', { p_dni: dni, p_telefono: '' }); return typeof r === 'string' ? r : ''; };
export async function estadoCharlaDeCuenta(req, personaId, sugerido = null) {
  const c = await cuentaDeSesion(req); const p = c && personaDe(c, personaId);
  if (!p) return null;
  return estadoDeCuenta({ nombre: `${p.nombre} ${p.apellido}`.trim(), dni: p.dni, tel: soloDig(c.telefono).slice(-10), fichaId: await fichaDe(p.dni), otro: !p.titular, verificada: !p.titular || c.verificada !== false, sugerido });
}

// ---------- Alta ----------
const edad = (nac) => Math.floor((Date.now() - Date.parse(`${nac}T12:00:00Z`)) / (365.25 * DIA_S * 1000));
const nombreCoincide = (a, b) => !b || esExtensionDeNombre(a, b) || esExtensionDeNombre(b, a) || mismoNombre(a, b, 'cuidado');
const ult4Ok = (tels, u) => u.length === 4 && tels.some((t) => soloDig(t).length >= 6 && soloDig(t).endsWith(u));
const MAL = (message, extra = {}) => ({ ok: false, message, ...extra });
const MUCHOS = MAL('Fueron muchos intentos. Por seguridad, probá mañana o escribinos por WhatsApp.', { whatsapp: true });
const token = (s, ms = 30 * 60000) => cerrarEstado(s, Date.now(), ms);

// Paciente conocido: está en la base, tiene un turno con celular confiable o hay una ficha con ese DNI.
async function conocido(dni) {
  const p = await (await armarDeps()).paciente(dni);
  if (p && (p.enBase || p.telefonos.length)) return p;
  return (await fichaDe(dni)) ? { nombre: '', telefonos: [] } : null;
}
const suCelular = (p, tel) => p.telefonos.some((t) => soloDig(t).length >= 6 && soloDig(t).slice(-6) === soloDig(tel).slice(-6));

async function turnoDeCodigo(codigo) {
  if (!/^[A-Za-z0-9]{4,12}$/.test(String(codigo || ''))) return null;
  const f = await leerAgendaRpc('consultorio_agenda_por_codigo', { p_codigo: String(codigo) }, { timeoutMs: 4000, env: envLectura() });
  const t = Array.isArray(f) ? f[0] : null;
  return t && soloDig(t.dni).length >= 7 && normalizarDni(t.dni) ? t : null; // un DNI de relleno no es de nadie
}

async function identificar(req, b) {
  if (!(await limite(`identificar|${ipDe(req)}`, 20, 3600))) return MUCHOS;
  if (b.codigo) {
    const t = await turnoDeCodigo(b.codigo);
    if (!t) return MAL('No encontramos ese turno. Podés entrar con tu DNI.', { sinTurno: true });
    const base = { t: 'alta', dni: soloDig(t.dni), nombre: t.paciente_nombre || '', tel: soloDig(t.telefono), turno: t.id };
    const quien = String(t.paciente_nombre || '').split(' ')[0];
    // El turno puede ser de un hijo: en ese caso la cuenta es del adulto y después suma al chico.
    if (b.para === 'otro') return { ok: true, token: token({ ...base, tutor: true }), quien };
    return { ok: true, token: token(base), quien };
  }
  // Cualquiera puede empezar: el DNI sale de la foto.
  if (b.libre) return { ok: true, token: token({ t: 'alta', libre: true, ip: sha(ipDe(req)).slice(0, 16) }) };
  const dni = soloDig(b.dni), u = soloDig(b.ult4);
  if (!/^\d{7,8}$/.test(dni) || u.length !== 4) return MAL('Revisá el DNI y los últimos 4 números del celular.');
  if (!(await limite(`ult4|${dni}`, 5, DIA_S))) return MUCHOS;
  const p = await (await armarDeps()).paciente(dni);
  if (!p || !ult4Ok(p.telefonos, u)) return MAL(`No encontramos el DNI ${formatearDniConPuntos(dni)} con un celular terminado en ${u}. Fijate que no haya un número mal, probá con otro celular que hayas usado o entrá desde el link de tu turno.`, { whatsapp: true });
  return { ok: true, token: token({ t: 'alta', dni, nombre: p.nombre, tel: soloDig(p.telefonos.find((t) => ult4Ok([t], u))) }) };
}

const ERRORES_FOTO = {
  borrosa: 'No se llega a leer. Buscá buena luz, sin reflejos, y que el DNI ocupe toda la foto.',
  no_es_dni: 'Eso no parece el frente de un DNI argentino. Probá de nuevo.',
  servicio: 'No pudimos leer la foto en este momento. Probá de nuevo en un rato.',
};
async function leerFotoDni(req, imagen, quien) {
  if (!imagenValida(imagen)) return { error: MAL('Esa foto no se pudo abrir. Probá sacando otra.') };
  if (!(await limite(`foto|${quien}`, 5, DIA_S)) || !(await limite(`foto-ip|${ipDe(req)}`, 12, DIA_S))) return { error: MUCHOS };
  if (!(await limite('fotos-mes', TOPE_FOTOS_MES, 30 * DIA_S))) {
    await avisarFallo({ endpoint: 'cuentas', detalle: 'tope mensual de fotos de DNI', error: new Error('Se llegó al tope mensual') });
    return { error: MAL(ERRORES_FOTO.servicio, { whatsapp: true }) };
  }
  const l = await leerDni(imagen);
  return l.ok ? { l } : { error: MAL(ERRORES_FOTO[l.motivo] || ERRORES_FOTO.servicio) };
}

async function pasoFinal(l, tel, extra = {}) {
  if (edad(l.nacimiento) < 13) return MAL('Para menores de 13, la cuenta la crea la mamá, el papá o quien lo cuida, y ahí agrega al chico.', { menor: true });
  const c = await leerCuenta({ p_dni: l.dni });
  if (c) return { ok: true, existe: true, email: taparEmail(c.email) };
  return { ok: true, nombre: l.nombre.split(' ')[0], pideTel: Boolean(extra.pideTel), token: token({ t: 'crear', dni: l.dni, nombre: l.nombre, apellido: l.apellido, nacimiento: l.nacimiento, tel, ...extra }) };
}

// Si el DNI mal escrito es de una ficha, el error está ahí y lo revisa el consultorio. Si no, se corrige en el turno.
async function corregirDniDelTurno(s, l) {
  const quien = `${l.nombre} ${l.apellido}`;
  if (await fichaDe(s.dni)) { await logActividad({ tipo: 'revisar_dni', detalle: `${quien}: el DNI de la ficha (${formatearDniConPuntos(s.dni)}) no es el del documento (${formatearDniConPuntos(l.dni)})`, actor: 'paciente (/cuenta)' }); return; }
  const f = await leerAgendaRpc('consultorio_agenda_por_id', { p_id: s.turno }, { timeoutMs: 4000 }); const t = Array.isArray(f) ? f[0] : f;
  if (!t || soloDig(t.dni) !== s.dni) return;
  await escribirAgendaRpc('consultorio_agenda_actualizar_contacto', { id: t.id, dni: l.dni, description_original: String(t.description_original || '').replace(/^DNI:.*$/m, `DNI: ${formatearDniConPuntos(l.dni)}`) });
  await logActividad({ tipo: 'dni_corregido', detalle: `${quien}: DNI del turno corregido con la foto del documento`, actor: 'paciente (/cuenta)' });
}

async function foto(req, b) {
  const s = abrirEstado(b.token);
  if (!s || s.t !== 'alta') return MAL('Pasó mucho tiempo. Empecemos de nuevo.', { reiniciar: true });
  const { l, error } = await leerFotoDni(req, b.imagen, s.libre ? `libre|${s.ip}` : s.tutor ? `tutor|${s.dni}` : s.dni);
  if (error) return error;
  if (s.libre) {
    if (await leerCuenta({ p_dni: l.dni })) return pasoFinal(l, '');
    // Si ya es paciente, prueba que el celular es suyo; si no puede, entra igual pero sin ver su historia.
    if (await conocido(l.dni)) return { ok: false, pide: 'ult4', libre: true, token: token({ t: 'tutor4', l, libre: true }) };
    return pasoFinal(l, '', { pideTel: true });
  }
  if (s.tutor) {
    if (l.dni === s.dni) return MAL('Ese es el DNI del paciente. Necesitamos el tuyo, que vas a manejar la cuenta.');
    const p = await conocido(l.dni);
    // Si ese adulto ya es paciente, también tiene que probar que el celular es suyo.
    if (p && !suCelular(p, s.tel)) return { ok: false, pide: 'ult4', token: token({ t: 'tutor4', l, tel: s.tel, codigo: true }) };
    return pasoFinal(l, s.tel);
  }
  // El turno web lo pudo sacar cualquiera con ese DNI: si ya es paciente y el celular no es el suyo, lo tiene que probar.
  const revisarCelular = async (corregir) => { const p = await conocido(l.dni); return p && !suCelular(p, s.tel) ? { ok: false, pide: 'ult4', libre: true, token: token({ t: 'tutor4', l, libre: true, corregir }) } : null; };
  // Al sacar el turno se equivocó en un número del DNI: el documento manda, si el nombre es el mismo.
  if (s.turno && l.dni !== s.dni && dniCerca(l.dni, s.dni) && mismoNombre(`${l.nombre} ${l.apellido}`, s.nombre, 'estricto')) {
    const falta = await revisarCelular({ dni: s.dni, turno: s.turno }); if (falta) return falta;
    await corregirDniDelTurno(s, l).catch((e) => console.error('corregir DNI del turno:', e?.message || e));
    return pasoFinal(l, s.tel);
  }
  if (l.dni !== s.dni || !nombreCoincide(`${l.nombre} ${l.apellido}`, s.nombre)) return MAL('Los datos del DNI no coinciden con los del turno o la ficha. Fijate que sea el tuyo.', { whatsapp: true });
  return (s.turno && await revisarCelular()) || pasoFinal(l, s.tel);
}
async function tutor4(req, b) {
  const s = abrirEstado(b.token);
  if (!s || s.t !== 'tutor4') return MAL('Pasó mucho tiempo. Empecemos de nuevo.', { reiniciar: true });
  if (!(await limite(`ult4|${s.l.dni}`, 5, DIA_S))) return MUCHOS;
  const p = await (await armarDeps()).paciente(s.l.dni); const u = soloDig(b.ult4);
  if (!p || !ult4Ok(p.telefonos, u)) return MAL('Esos números no coinciden con el celular que tenemos tuyo.', { whatsapp: true });
  if (s.corregir) await corregirDniDelTurno(s.corregir, s.l).catch((e) => console.error('corregir DNI del turno:', e?.message || e));
  return pasoFinal(s.l, soloDig(p.telefonos.find((t) => ult4Ok([t], u))));
}

// Es paciente pero no tiene el celular que figura: la cuenta queda para que la apruebe el consultorio.
async function sinVerificar(req, b) {
  const s = abrirEstado(b.token);
  if (!s || s.t !== 'tutor4' || !s.libre) return MAL('Pasó mucho tiempo. Empecemos de nuevo.', { reiniciar: true });
  return pasoFinal(s.l, '', { pideTel: true, verificada: false });
}

async function crear(req, res, b) {
  const s = abrirEstado(b.token);
  if (!s || s.t !== 'crear') return MAL('Pasó mucho tiempo. Empecemos de nuevo.', { reiniciar: true });
  const email = emailLimpio(b.email); if (!email) return MAL('Revisá el correo, parece incompleto.', { campo: 'email' });
  const mala = claveValida(b.clave, email); if (mala) return MAL(mala, { campo: 'clave' });
  const tel = s.pideTel ? normalizarCelular(b.telefono) : s.tel;
  if (!tel) return MAL('Revisá el celular: característica y número, sin 0 ni 15. Por ejemplo 3442 123456.', { campo: 'telefono' });
  if (!(await limite(`crear|${ipDe(req)}`, 10, DIA_S))) return MUCHOS;
  const r = await rpc('consultorio_cuenta_crear', { p: { email, clave_hash: await hashClave(b.clave), dni: s.dni, nombre: s.nombre, apellido: s.apellido, fecha_nacimiento: s.nacimiento, telefono: s.pideTel ? `549${tel}` : tel, verificada: s.verificada !== false } });
  if (!r.ok) return r.error === 'email' ? MAL('Ese correo ya tiene una cuenta. Usá otro o ingresá con ese.', { campo: 'email' }) : MAL('Ya tenés una cuenta. Ingresá con tu correo.', { existe: true });
  ponerSesion(res, { id: r.id, sesion_version: 1 });
  logActividad({ tipo: 'cuenta_creada', detalle: `${s.nombre} ${s.apellido}${s.verificada === false ? ' — falta verificar que sea la persona de la ficha' : ''}`, actor: 'paciente (/cuenta)' }).catch(() => {});
  // Si sacó el turno antes de crear la cuenta, la ficha se arma ahora.
  if (s.verificada !== false) await fichaSiTieneTurno(r.id).catch((e) => console.error('ficha automática:', e?.message || e));
  return { ok: true };
}

// ---------- Cuenta con el QR del consultorio ----------
// El QR lo genera Ayelén con la persona enfrente (clave de gestión). Es otro tipo de token que el de "Mis datos",
// que también le llega a quien saca turno por la web: con ese no se puede crear una cuenta.
const TTL_QR = 3600 * 1000;
export const tokenQr = (fichaId, ahora = Date.now()) => cerrarEstado({ t: 'qr', f: String(fichaId), n: randomBytes(9).toString('base64url') }, ahora, TTL_QR);
// Sirve una sola vez: quien le sacó una foto a la pantalla no puede sumarse después la historia de esa persona.
const qrLibre = (p, usar = false) => limite(`qr-usado|${p.n}`, 1, TTL_QR / 1000, usar);
const gastarQr = (p) => qrLibre(p, true).catch((e) => avisarFallo({ endpoint: 'cuentas', detalle: 'QR: no se pudo marcar como usado', error: e }).catch(() => {}));
const QR_VENCIDO = MAL('Este código venció. Pedile a Ayelén que te lo muestre de nuevo.', { vencido: true });
const QR_USADO = MAL('Este código ya se usó. Pedile a Ayelén que te muestre uno nuevo.', { vencido: true });
const QR_DUDA = MAL('Avisale a Ayelén: hay que revisar el DNI de tu ficha.');
async function fichaDeQr(t) {
  const s = abrirEstado(t); if (!s || s.t !== 'qr') return null;
  const p = await cuentaDeFicha(s.f); return p && { ...p, ficha: s.f, n: s.n || s.f };
}
const esMenor = (p) => !!p.fecha_nacimiento && edad(p.fecha_nacimiento) < 13;
async function verQr(req, b) {
  if (!(await limite(`qr|${ipDe(req)}`, 120, 3600))) return MUCHOS;
  const p = await fichaDeQr(b.qr); if (!p) return QR_VENCIDO;
  const [c, ya] = await Promise.all([cuentaDeSesion(req), p.dni ? leerCuenta({ p_dni: p.dni }) : null]);
  const suya = !!c && !!p.dni && (c.dni === p.dni || (c.personas || []).some((x) => x.dni === p.dni));
  if (!(suya && c.verificada !== false) && !(await qrLibre(p))) return QR_USADO;
  return { ok: true, nombre: p.nombre.split(' ')[0], menor: esMenor(p), pideDni: !p.dni, pideTel: !normalizarCelular(p.telefono), sesion: !!c, suya, existe: ya ? taparEmail(ya.email) : '' };
}
// El DNI une la cuenta con la ficha. Si a la ficha le falta, lo escribe el paciente y queda guardado.
async function dniDeQr(p, escrito, nueva) {
  if (p.dni) return (await fichaDe(p.dni)) === p.ficha ? { dni: p.dni } : { error: QR_DUDA };
  const dni = normalizarDni(escrito); if (!/^\d{7,8}$/.test(dni || '')) return { error: MAL('Revisá el DNI: son 7 u 8 números.', { campo: 'dni' }) };
  if ((await fichaDe(dni)) || (nueva && await leerCuenta({ p_dni: dni }))) return { error: MAL('Ese DNI ya figura en el consultorio. Revisalo o avisale a Ayelén.', { campo: 'dni' }) };
  return { dni, falta: true };
}
async function guardarDniDeQr(p, dni, tel) {
  if (!(await aplicarEnSupabase({ id: p.ficha, accion: 'actualizar-campo', body: { campo: 'dni', valor: formatearDniConPuntos(dni) } })).ok) throw new Error('no se pudo guardar el DNI en la ficha');
  await upsertPacienteConsolidado({ telefono: tel, nombre: p.nombre, apellido: p.apellido, dni, fichaId: p.ficha, origen: 'ficha' }).catch(() => {});
}
async function crearConQr(req, res, b) {
  const p = await fichaDeQr(b.qr); if (!p) return QR_VENCIDO; if (!(await qrLibre(p))) return QR_USADO;
  if (esMenor(p)) return MAL('Para menores de 13, la cuenta la crea la mamá, el papá o quien lo cuida.', { menor: true });
  const email = emailLimpio(b.email); if (!email) return MAL('Revisá el correo, parece incompleto.', { campo: 'email' });
  const mala = claveValida(b.clave, email); if (mala) return MAL(mala, { campo: 'clave' });
  const tel = normalizarCelular(p.telefono) || normalizarCelular(b.telefono);
  if (!tel) return MAL('Revisá el celular: característica y número, sin 0 ni 15. Por ejemplo 3442 123456.', { campo: 'telefono' });
  // En el consultorio varios comparten el mismo wifi: el tope es más alto y además va por ficha.
  if (!(await limite(`crear-qr|${ipDe(req)}`, 60, DIA_S)) || !(await limite(`crear-qr-ficha|${p.ficha}`, 12, DIA_S))) return MUCHOS;
  const d = await dniDeQr(p, b.dni, true); if (d.error) return d.error;
  if (esPrueba()) return MAL('Es una prueba: la cuenta no se crea.');
  const r = await rpc('consultorio_cuenta_crear', { p: { email, clave_hash: await hashClave(b.clave), dni: d.dni, nombre: p.nombre, apellido: p.apellido, fecha_nacimiento: p.fecha_nacimiento || '', telefono: `549${tel}`, verificada: true } });
  if (!r.ok) return r.error === 'email' ? MAL('Ese correo ya tiene una cuenta. Usá otro o ingresá con ese.', { campo: 'email' }) : MAL('Ya tenés una cuenta. Ingresá con tu correo o tu DNI.', { existe: true });
  await gastarQr(p);
  if (d.falta) await guardarDniDeQr(p, d.dni, tel).catch((e) => avisarFallo({ endpoint: 'cuentas', detalle: 'QR: la cuenta se creó pero el DNI no quedó en la ficha', error: e }).catch(() => {}));
  ponerSesion(res, { id: r.id, sesion_version: 1 });
  logActividad({ tipo: 'cuenta_creada', detalle: `${p.nombre} ${p.apellido} — con el QR del consultorio`, actor: 'paciente (/cuenta)' }).catch(() => {});
  return { ok: true };
}
// Con la cuenta abierta: suma a la persona del QR (un hijo, por ejemplo) o confirma que la cuenta es suya.
async function sumarConQr(c, b) {
  const p = await fichaDeQr(b.qr); if (!p) return QR_VENCIDO;
  const nombre = p.nombre.split(' ')[0], suya = p.dni && (p.dni === c.dni ? c.verificada !== false : (c.personas || []).some((x) => x.dni === p.dni));
  if (!suya && !(await qrLibre(p))) return QR_USADO;
  const d = await dniDeQr(p, b.dni); if (d.error) return p.dni ? d.error : { ...d.error, pideDni: true, nombre };
  if (esPrueba()) return MAL('Es una prueba: no se guarda.');
  if (d.dni === c.dni) { if (c.verificada === false) { await resolverCuenta(c.id, true); await gastarQr(p); } return { ok: true, nombre }; }
  if ((c.personas || []).some((x) => x.dni === d.dni)) return { ok: true, nombre };
  const r = await rpc('consultorio_cuenta_persona', { p: { accion: 'agregar', cuenta_id: c.id, dni: d.dni, nombre: p.nombre, apellido: p.apellido, fecha_nacimiento: p.fecha_nacimiento || '' } });
  if (!r.ok) return MAL('Llegaste al máximo de personas en una cuenta.');
  await gastarQr(p);
  if (d.falta) await guardarDniDeQr(p, d.dni, p.telefono).catch((e) => avisarFallo({ endpoint: 'cuentas', detalle: 'QR: se sumó a la persona pero el DNI no quedó en la ficha', error: e }).catch(() => {}));
  logActividad({ tipo: 'cuenta_familiar', detalle: `${c.nombre} ${c.apellido} agregó a ${p.nombre} ${p.apellido} con el QR del consultorio`, actor: 'paciente (/cuenta)' }).catch(() => {});
  return { ok: true, nombre };
}

// ---------- Ingreso y contraseña ----------
const dniEscrito = (x) => (/^[\d.\s]{7,11}$/.test(String(x || '').trim()) ? soloDig(x) : '');
async function ingresar(req, res, b) {
  // También se entra con el DNI: sirve si al crear la cuenta escribió mal el correo o no se lo acuerda.
  const dni = dniEscrito(b.email), email = dni || emailLimpio(b.email);
  if (!(await limite(`ingreso-ip|${ipDe(req)}`, 40, 900)) || !(await limite(`ingreso|${email}`, 8, 900))) return MAL('Fueron muchos intentos. Esperá 15 minutos o recuperá tu contraseña.');
  const c = dni ? await leerCuenta({ p_dni: dni }) : email ? await leerCuenta({ p_email: email }) : null;
  // El mismo freno para la cuenta, entre con el correo o con el DNI.
  if (c && !(await limite(`ingreso-cuenta|${c.id}`, 10, 900))) return MAL('Fueron muchos intentos. Esperá 15 minutos o recuperá tu contraseña.');
  if (!(await claveCorrecta(String(b.clave || '').slice(0, 200), c?.clave_hash))) return MAL(dni ? 'El DNI o la contraseña no coinciden.' : 'El correo o la contraseña no coinciden. También podés entrar con tu DNI.');
  ponerSesion(res, c); await rpc('consultorio_cuenta_cambiar', { p: { accion: 'ingreso', id: c.id } });
  return { ok: true };
}
const SIN_CORREO = 'El correo no salió. Probá de nuevo en unos minutos. Si te acordás la contraseña, también podés entrar con tu DNI.';
// Con el correo o con el DNI, y siempre con la misma respuesta: no dice si hay una cuenta, ni siquiera si el correo no salió
// (en ese caso avisa la alerta) o por lo que tarda.
async function recuperar(req, b) { const [r] = await Promise.all([mandarLink(req, b), new Promise((ok) => setTimeout(ok, 1500))]); return r; }
async function mandarLink(req, b) {
  const igual = { ok: true, message: 'Si tenés una cuenta, te mandamos un link a tu correo para crear una contraseña nueva. Fijate también en correo no deseado.' };
  const dni = dniEscrito(b.email), dato = dni || emailLimpio(b.email); if (!dato) return MAL('Revisá el correo o el DNI, parece incompleto.', { campo: 'email' });
  if (!correoListo()) { await avisarFallo({ endpoint: 'api/cuenta', detalle: 'recuperar contraseña: falta RESEND_API_KEY', error: new Error('Falta RESEND_API_KEY') }).catch(() => {}); return MAL(SIN_CORREO); }
  if (!(await limite(`recuperar-ip|${ipDe(req)}`, 10, 3600)) || !(await limite(`recuperar|${dato}`, 3, 3600))) return igual;
  const c = await leerCuenta(dni ? { p_dni: dni } : { p_email: dato }); if (!c || !(await limite(`recuperar-cuenta|${c.id}`, 3, 3600))) return igual;
  const t = randomBytes(32).toString('base64url');
  await rpc('consultorio_cuenta_token', { p: { accion: 'crear', cuenta_id: c.id, hash: sha(t) } });
  // El dominio sale de una lista fija: nunca del pedido, para que nadie pueda mandar un link a otra web.
  const base = esPrueba() && /^od-francovinzon-[a-z0-9-]+\.vercel\.app$/.test(req.headers.host || '') ? `https://${req.headers.host}` : 'https://odfrancovinzon.vonn.com.ar';
  try { await enviarCorreo({ para: c.email, asunto: 'Creá una contraseña nueva', titulo: `Hola, ${c.nombre.split(' ')[0]}`, texto: 'Tocá el botón para crear una contraseña nueva. El link sirve por una hora y se usa una sola vez.', boton: 'Crear contraseña nueva', link: `${base}/cuenta/#clave=${t}`, pie: 'Si no lo pediste vos, no hagas nada: tu contraseña sigue siendo la misma.' }); }
  catch (e) { await avisarFallo({ endpoint: 'api/cuenta', detalle: 'recuperar contraseña: no salió el correo', error: e }).catch(() => {}); }
  return igual;
}
async function nuevaClave(req, res, b) {
  const mala = claveValida(b.clave); if (mala) return MAL(mala, { campo: 'clave' });
  if (!(await limite(`nueva|${ipDe(req)}`, 15, 3600))) return MUCHOS;
  const r = await rpc('consultorio_cuenta_token', { p: { accion: 'usar', hash: sha(b.t || ''), clave_hash: await hashClave(b.clave) } });
  if (!r.ok) return MAL('Ese link ya se usó o venció. Pedí uno nuevo.', { vencido: true });
  const c = await leerCuenta({ p_id: r.id }); ponerSesion(res, c);
  return { ok: true };
}

// ---------- Familia ----------
async function agregarPersona(req, c, b) {
  let l;
  if (b.token) {
    const s = abrirEstado(b.token);
    if (!s || s.t !== 'persona4' || s.cuenta !== c.id) return MAL('Pasó mucho tiempo. Sacá la foto de nuevo.', { reiniciar: true });
    if (!(await limite(`ult4|${s.l.dni}`, 5, DIA_S))) return MUCHOS;
    const p = await (await armarDeps()).paciente(s.l.dni);
    if (!p || !ult4Ok(p.telefonos, soloDig(b.ult4))) return MAL('Esos números no coinciden con el celular de la ficha.', { whatsapp: true });
    l = s.l;
  } else {
    const r = await leerFotoDni(req, b.imagen, `cuenta|${c.id}`); if (r.error) return r.error;
    l = r.l;
    if (l.dni === c.dni) return MAL('Ese es tu propio DNI. Sacá la foto del de la persona que querés agregar.');
    if ((c.personas || []).some((x) => x.dni === l.dni)) return MAL(`${l.nombre.split(' ')[0]} ya está en tu cuenta.`);
    const p = await conocido(l.dni);
    const mismoCel = p && suCelular(p, c.telefono);
    // Paciente conocido con otro celular, o adulto que nunca vino: hace falta algo más que la foto.
    if (p && !mismoCel) return { ok: false, pide: 'ult4', nombre: l.nombre.split(' ')[0], token: token({ t: 'persona4', cuenta: c.id, l }) };
    if (!p && edad(l.nacimiento) >= 18) return MAL('Es mayor de edad y todavía no es paciente: que cree su propia cuenta cuando saque su turno.');
  }
  const r = await rpc('consultorio_cuenta_persona', { p: { accion: 'agregar', cuenta_id: c.id, dni: l.dni, nombre: l.nombre, apellido: l.apellido, fecha_nacimiento: l.nacimiento } });
  if (!r.ok) return MAL('Llegaste al máximo de personas en una cuenta.');
  logActividad({ tipo: 'cuenta_familiar', detalle: `${c.nombre} ${c.apellido} agregó a ${l.nombre} ${l.apellido}`, actor: 'paciente (/cuenta)' }).catch(() => {});
  await fichaSiTieneTurno(c.id, l.dni).catch((e) => console.error('ficha automática:', e?.message || e));
  return { ok: true, nombre: l.nombre.split(' ')[0] };
}

// ---------- Datos y ficha automática ----------
const aFecha = (iso) => (/^\d{4}-\d{2}-\d{2}/.test(String(iso || '')) ? String(iso).slice(0, 10).split('-').reverse().join('/') : '');
const nacimientoDe = (c, id) => (id === 'yo' ? c.fecha_nacimiento : (c.personas || []).find((x) => x.id === id)?.fecha_nacimiento);
// Lo que ya se sabe por el DNI y la cuenta, más lo que completó.
const datosDe = (c, p) => ({ nombre: p.nombre, apellido: p.apellido, dni: formatearDniConPuntos(p.dni), fechaNacimiento: aFecha(nacimientoDe(c, p.id)), telefono: soloDig(c.telefono).slice(-10), ...Object.fromEntries(Object.entries(c.datos?.[p.id] || {}).filter(([, v]) => v)) });
const PRINCIPALES = ['fechaNacimiento', 'telefono', 'domicilio', 'localidad', 'obraSocial'];

/** Crea la ficha de una persona con cuenta que todavía no tiene. Si hay alguien parecido, no duplica: lo resuelve el consultorio. */
export async function asegurarFicha(c, p) {
  if (esPrueba() || (p.titular && c.verificada === false)) return '';
  const ya = await fichaDe(p.dni); if (ya) return ya;
  const d = datosDe(c, p), quien = `${p.nombre} ${p.apellido}`.trim();
  const otro = await (await armarDeps()).buscarConocido({ nombre: quien, dni: p.dni, tel: d.telefono });
  if (otro?.fichaId) { await logActividad({ tipo: 'ficha_dudosa', detalle: `${quien}: no se creó la ficha porque se parece a la de ${otro.nombre}`, actor: 'cuenta de paciente' }); return ''; }
  // El consultorio ya asignó a mano ese DNI a una ficha (que lo tiene mal o vacío): no se crea otra.
  if ((await buscarVinculos([{ dni: p.dni }]))({ dni: p.dni })) { await logActividad({ tipo: 'ficha_dudosa', detalle: `${quien}: no se creó la ficha porque sus turnos ya están asignados a otra. Revisá el DNI de esa ficha`, actor: 'cuenta de paciente' }); return ''; }
  const { nombre, apellido, ...campos } = d;
  const r = await crearFichaSupabase({ nombre, apellido, campos });
  if (r?.motivo === 'dni_duplicado') return r.id || '';
  if (!r?.ok) throw new Error(`no se pudo crear (${r?.motivo || 'sin respuesta'})`);
  await upsertPacienteConsolidado({ telefono: d.telefono, nombre, apellido, dni: p.dni, fichaId: r.id, origen: 'ficha', email: p.titular ? c.email : '' }).catch(() => {});
  await logActividad({ tipo: 'ficha_automatica', detalle: `${quien}: ficha creada al sacar turno con su cuenta`, actor: 'cuenta de paciente' });
  return r.id;
}
async function fichaSiTieneTurno(cuentaId, dni = '') {
  const c = await leerCuenta({ p_id: cuentaId }), p = c && personaDe(c, dni ? (c.personas || []).find((x) => x.dni === dni)?.id || '-' : 'yo'); if (!p) return;
  const filas = await leerAgendaRpc('consultorio_agenda_buscar_por_dni', { p_dni: p.dni }, { timeoutMs: 4000, env: envLectura() });
  if (Array.isArray(filas) && filas.some((t) => Date.parse(t.fin) > Date.now())) await asegurarFicha(c, p);
}
export async function fichaTrasTurno(req, personaId) { const c = await cuentaDeSesion(req), p = c && personaDe(c, personaId); return p ? asegurarFicha(c, p) : ''; }

// Mismo formato que "Mis datos" con ficha, para usar la misma pantalla.
function leerDatosSinFicha(c, p) {
  const d = datosDe(c, p);
  return { ok: true, campos: CAMPOS_AUTOFICHA.map((x) => ({ clave: x.clave, etiqueta: x.etiqueta, tipo: x.tipo, autocomplete: x.autocomplete, valor: d[x.clave] || '', bloqueado: !!x.soloLecturaConValor })) };
}
async function guardarDatosSinFicha(c, p, cambios) {
  const r = validarCambios(cambios, datosDe(c, p)); if (Object.keys(r.errores).length) return { ok: false, errores: r.errores };
  const datos = Object.fromEntries(r.cambios.map((x) => [x.campo, x.valor]));
  if (r.cambios.length && !(await rpc('consultorio_cuenta_extra', { p: { accion: 'datos', id: c.id, persona: p.id, datos } })).ok) return MAL('No se pudieron guardar los datos.');
  return { ok: true, guardados: Object.keys(datos) };
}

// Lo que completó antes de tener ficha: si la ficha la creó el consultorio, se suma solo donde está vacía
// y una única vez: si después el consultorio borra un dato, no vuelve a aparecer.
async function pasarDatos(c, p, fichaId, campos) {
  const r = { ...campos }, pasados = {}; if (esPrueba()) return r;
  for (const [campo, valor] of Object.entries(c.datos?.[p.id] || {})) {
    if (!valor) continue;
    if (!String(r[campo] || '').trim() && !['nombre', 'apellido', 'dni'].includes(campo)) {
      if (!(await aplicarEnSupabase({ id: fichaId, accion: 'actualizar-campo', body: { campo, valor } })).ok) continue;
      r[campo] = valor;
    }
    pasados[campo] = '';
  }
  if (Object.keys(pasados).length) await rpc('consultorio_cuenta_extra', { p: { accion: 'datos', id: c.id, persona: p.id, datos: pasados } }).catch((e) => console.error('datos pasados a la ficha:', e?.message || e));
  return r;
}

// Para /gestion: cuentas que esperan que alguien confirme quién es.
export const cuentasPorVerificar = async () => { const r = await rpc('consultorio_cuenta_extra', { p: { accion: 'listar' } }); return Array.isArray(r) ? r : []; };
export async function resolverCuenta(id, acepta) {
  if (!/^[0-9a-f-]{36}$/i.test(String(id))) return { ok: false };
  const c = await leerCuenta({ p_id: id }), r = await rpc('consultorio_cuenta_extra', { p: { accion: acepta ? 'verificar' : 'rechazar', id } });
  if (r.ok) logActividad({ tipo: acepta ? 'cuenta_verificada' : 'cuenta_rechazada', detalle: `${c?.nombre || ''} ${c?.apellido || ''}`.trim(), actor: 'gestion' }).catch(() => {});
  return r;
}

// ---------- Lo que se ve adentro ----------
// Usuario de Instagram: vive con la cuenta (datos.app), aparte de los datos de cada persona. No pasa a la ficha ni se ve en los paneles.
export const usuarioInstagram = (v) => { const t = String(v || '').trim().replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, '').replace(/[/?#].*$/, '').replace(/^@+/, '').trim().toLowerCase(); return !t ? '' : /^[a-z0-9._]{1,30}$/.test(t) && !/^\.|\.$|\.\./.test(t) ? t : null; };
const publico = (c) => ({ nombre: c.nombre.split(' ')[0], email: c.email, instagram: c.datos?.app?.instagram || '', personas: [{ id: 'yo', nombre: c.nombre.split(' ')[0], completo: `${c.nombre} ${c.apellido}`.trim() }, ...(c.personas || []).map((p) => ({ id: p.id, nombre: p.nombre.split(' ')[0], completo: `${p.nombre} ${p.apellido}`.trim() }))] });
// La agenda se escribe a mano y con abreviaturas: el paciente ve el motivo en palabras claras. Vacío no se inventa.
const LINDOS = [[/protes|puente|tallad|impre|rebase/, 'Prótesis'], [/perno|\bpno/, 'Perno'], [/placa/, 'Placa de descanso'], [/sella/, 'Selladores'], [/desarm/, 'Retiro de ortodoncia'], [/contenc|cotenc|\bcont (inf|sup)/, 'Contención'], [/^extr/, 'Extracción'], [/escane|fotos/, 'Escaneo'], [/brack|brak/, 'Arreglo de bracket']];
const motivoLindo = (m) => { const t = String(m || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); if (!t.trim()) return 'Turno';
  const otro = LINDOS.find(([r]) => r.test(t)); if (otro) return otro[1]; if (!grupoDeAgenda(m) && /arr?[eg]|areg|repar|romp|muela|carie|mancha/.test(t)) return 'Arreglo'; const g = grupoDeAgenda(m); return g === 'dolor' ? 'Consulta' : MOTIVOS[g]?.agenda || 'Consulta'; };

// Turnos que dio el consultorio sin cargar el DNI (o con uno de relleno): mismo celular y nombre completo exacto.
// Y los que el consultorio asignó a mano a su ficha, aunque el turno tenga el DNI mal.
const agendaProxima = () => { const hoy = Date.now(); return leerAgendaRpc('consultorio_agenda_listar', { p_desde: new Date(hoy).toISOString(), p_hasta: new Date(hoy + 120 * DIA_S * 1000).toISOString() }, { timeoutMs: 5000, env: envLectura() }); };
async function turnosSinDni(c, p, ficha, agenda = agendaProxima()) {
  const cel = soloDig(c.telefono).slice(-10), r = await agenda;
  const turnos = r?.turnos || [], asignado = await buscarVinculos(turnos.map((t) => ({ id: t.id }))), fichaId = await ficha;
  return turnos.filter((t) => {
    if (soloDig(t.dni) === p.dni) return false; // ya viene por DNI
    const a = asignado({ id: t.id }); if (a) return a === fichaId;
    return (soloDig(t.dni).length < 7 || !normalizarDni(t.dni)) && cel.length === 10 && soloDig(t.telefono).slice(-10) === cel && tokensNombre(t.paciente_nombre || '') === tokensNombre(`${p.nombre} ${p.apellido}`);
  });
}

// Dos turnos pegados son una sola visita larga. Se confirma entera, y para cambiarla se avisa al consultorio:
// cambiar solo una mitad dejaría la otra suelta.
export function juntarSeguidos(l) {
  const r = [];
  for (const t of l) {
    const a = r.at(-1);
    if (a && a.fin === t.ini && a.tipo === t.tipo) Object.assign(a, { fin: t.fin, ids: [...(a.ids || [a.id]), t.id], confirmado: a.confirmado && t.confirmado, puedeCambiar: false, motivo: a.motivo === 'Turno' ? t.motivo : a.motivo });
    else r.push({ ...t });
  }
  return r;
}

// Siempre hay una fecha para ofrecer: la del control o ajuste que toca y, si ya pasó o no hay historia, lo antes posible.
// "libre" es el primer lugar real desde esa fecha; "abre", el día en que se va a poder sacar si todavía falta mucho.
export function fechaSugerida(control, ag, ahora) {
  const motivo = control?.motivo || 'consulta', desde = control && !control.vencido ? control.desde : diaDe(ahora);
  const ini = Math.max(ahora, aMs(desde)), abre = ini - ahora > REGLAS.horizonteDias * DIA ? diaDe(ini - REGLAS.horizonteDias * DIA) : '';
  const libre = ag && !abre ? elegirOpciones(ag, { motivo, ahora, prefs: { desde: ini }, sinSobre: true })[0]?.ini : 0;
  return { motivo, texto: control?.texto || 'consulta', desde, libre: libre ? diaDe(libre) : '', abre };
}

// Los turnos de una persona, con las mismas reglas en toda la app.
async function turnosDe(c, p, fichaP, agenda) {
  const espera = p.titular && c.verificada === false;
  const [todas0, sinDni, ficha0] = await Promise.all([p.dni ? leerAgendaRpc('consultorio_agenda_buscar_por_dni', { p_dni: p.dni }, { timeoutMs: 5000, env: envLectura() }) : [], espera ? [] : turnosSinDni(c, p, fichaP, agenda).catch(() => []), fichaP]);
  if (!Array.isArray(todas0)) throw new Error('No se pudieron leer los turnos');
  // Un turno asignado a mano a otra ficha es de otra persona, aunque le hayan escrito este DNI.
  const deOtra = todas0.length ? await buscarVinculos(todas0.map((t) => ({ id: t.id }))) : () => '', todas = todas0.filter((t) => { const a = deOtra({ id: t.id }); return !a || !ficha0 || a === ficha0; });
  // Sin verificar: solo los turnos con el celular de la cuenta, y nada de la ficha.
  const cel = soloDig(c.telefono).slice(-10);
  return espera ? todas.filter((t) => cel.length === 10 && soloDig(t.telefono).slice(-10) === cel) : [...todas, ...sinDni];
}
// Para Inicio: el próximo turno de cada persona de la cuenta. Si el de alguien no se puede leer, van los demás.
async function turnosDeFamilia(c) {
  const ahora = Date.now(), agenda = agendaProxima(); agenda.catch(() => {});
  const l = await Promise.all(['yo', ...(c.personas || []).map((x) => x.id)].map(async (id) => {
    const p = personaDe(c, id), filas = await turnosDe(c, p, fichaDe(p.dni), agenda).catch(() => []);
    const ini = Math.min(...filas.filter((t) => Date.parse(t.fin) > ahora).map((t) => Date.parse(t.inicio)));
    return Number.isFinite(ini) ? { id, ini, fecha: diaDe(ini), hora: horaDe(ini) } : null;
  }));
  return { ok: true, turnos: l.filter(Boolean).sort((a, b) => a.ini - b.ini) };
}

export const esPrimeraVisita = ({ proximos = [], anteriores = [], visita = '', historia = [] }) => proximos[0]?.nuevo === true && !anteriores.length && !visita && !historia?.length;
async function verPersona(c, id, { ficha: fija = '' } = {}) {
  const p = personaDe(c, id); if (!p) return MAL('No encontramos a esa persona.');
  const espera = p.titular && c.verificada === false;
  const fichaP = fija ? Promise.resolve(fija) : fichaDe(p.dni);
  const [filas, ficha0, online] = await Promise.all([turnosDe(c, p, fichaP), fichaP, turnosOnlineActivos()]), fichaId = espera ? '' : ficha0;
  const ahora = Date.now();
  const ver = (t) => { const i = Date.parse(t.inicio); return { id: t.id, ini: i, fin: Date.parse(t.fin), fecha: diaDe(i), hora: horaDe(i), motivo: motivoLindo(t.motivo), tipo: t.tipo || 'turno', nuevo: t.paciente_nuevo === true, codigo: t.codigo_corto || '', confirmado: !!t.confirmado, puedeCambiar: online && puedeCambiar(t.inicio) }; };
  const proximos = juntarSeguidos(filas.filter((t) => Date.parse(t.fin) > ahora).map(ver).sort((a, b) => a.ini - b.ini));
  const anteriores = juntarSeguidos(filas.filter((t) => Date.parse(t.fin) <= ahora).map(ver).sort((a, b) => a.ini - b.ini)).reverse().slice(0, 40).map(({ id: _i, ids: _s, codigo: _c, puedeCambiar: _p, ...x }) => x);
  let boca = null, visita = '', datosP = datosDe(c, p);
  if (fichaId) {
    const ficha = await leerFichaSupabase(fichaId, { env: envLectura() });
    if (ficha) { boca = bocaDePaciente(ficha); visita = ultimaVisita(ficha, diaDe(ahora)); datosP = await pasarDatos(c, p, fichaId, ficha.campos || {}); }
  }
  // Primera visita: el turno se dio como paciente nuevo y no hay ni un turno pasado ni nada anotado en una ficha.
  const primera = esPrimeraVisita({ proximos, anteriores, visita, historia: boca?.historia });
  // Horarios de atención y si está abierto ahora (tiene en cuenta feriados y bloqueos). Si falla, la app abre igual.
  // Una visita que no se entendió cuenta como que vino ese día: si no, le diría que vuelva antes de tiempo.
  const vinos = visita && visita > (boca?.historia[0]?.fecha || '') && visita > (anteriores[0]?.fecha || '') ? [{ fecha: visita, motivo: '' }, ...anteriores] : anteriores;
  let control = espera ? null : proximoControl(boca?.historia || [], boca?.estado.orto || {}, { hoy: diaDe(ahora), tieneTurno: proximos.length > 0, enCurso: boca?.enCurso, abierto: boca?.abierto, turnos: vinos });
  const { sinFecha = false, ...resumen } = espera ? {} : resumenPaciente(boca, { control, proximo: proximos[0]?.fecha, visita, anteriores, hoy: diaDe(ahora), titular: p.titular });
  if (sinFecha) control = null; // recién operado: la fecha la da Franco, no la regla de los 6 meses
  let sugerido = proximos.length ? null : fechaSugerida(control, null, ahora);
  const consultorio = await (async () => { const d = await armarDeps(ahora), ag = await d.agenda(); if (sugerido) sugerido = fechaSugerida(control, ag, ahora); return { ...estadoConsultorio(d.schedule, ag, ahora), horarios: d.schedule }; })().catch(() => null);
  const sinCargar = PRINCIPALES.filter((k) => !String(datosP[k] || '').trim());
  // Las recetas no se le muestran al paciente (decisión del consultorio). Va vacío por las pantallas viejas en caché.
  return { ok: true, persona: { id: p.id, nombre: p.nombre.split(' ')[0], titular: p.titular }, online, primera, proximos: proximos.map(({ nuevo: _n, ...x }) => x), anteriores: anteriores.map(({ motivo: _m, nuevo: _n, ...x }) => x), boca: null, resumen: espera ? null : resumen, grupo: grupoEdad(nacimientoDe(c, p.id), ahora), hace: visita ? Math.round((Date.parse(diaDe(ahora)) - Date.parse(visita)) / 864e5) : null, consultorio, recetas: [], conFicha: !!fichaId, porVerificar: espera, faltan: espera ? 0 : sinCargar.length, faltaCual: espera ? [] : sinCargar,
    control, sugerido: sinFecha ? null : sugerido };
}

// ---------- Ver la app de un paciente (desde /admin) ----------
// Arma la misma respuesta que vería ese paciente, sin su cuenta ni su contraseña. Es solo lectura: corre siempre
// en modo prueba y cualquier acción que no sea mirar o preguntarle a Lucía se rechaza.
export async function cuentaDeFicha(fichaId) {
  const f = await leerFichaSupabase(fichaId, { env: envLectura() }); if (!f) return null;
  const k = f.campos || {}, dni = normalizarDni(k.dni), nac = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(k.fechaNacimiento || '').trim());
  return { id: 'ver', email: 'su correo', dni, nombre: sinNotas(k.nombre) || 'Paciente', apellido: sinNotas(k.apellido), telefono: soloDig(k.telefono), fecha_nacimiento: nac ? `${nac[3]}-${nac[2].padStart(2, '0')}-${nac[1].padStart(2, '0')}` : null, verificada: true, personas: [], datos: {} };
}
// Sacar un turno mirando la app de otro: siempre en modo prueba, el turno no se guarda.
export async function estadoDeFicha(fichaId, sugerido) {
  const c = esPrueba() && await cuentaDeFicha(fichaId);
  return c ? estadoDeCuenta({ nombre: `${c.nombre} ${c.apellido}`.trim(), dni: c.dni, tel: c.telefono.slice(-10), fichaId, sugerido }) : null;
}
// Si no puede respirar o tragar, no se le pregunta a la IA: a la guardia, siempre.
const A_LA_GUARDIA = { ok: true, texto: `${AVISO_GUARDIA} Y avisale a Franco.`, boton: 'urgencia' };
// Remedios con dosis, precios, turnos que no dio o una respuesta rota: va una frase fija.
const revisada = (r) => { const f = reemplazo(r.texto, { cuenta: true }); return f ? { texto: f, boton: 'consultorio' } : r; };
export async function verComo(fichaId, b) {
  if (!esPrueba()) return MAL('No autorizado');
  const c = await cuentaDeFicha(fichaId); if (!c) return MAL('No encontramos esa ficha.');
  if (b.accion === 'yo') return { ok: true, ...publico(c), sinDni: !c.dni };
  if (b.accion === 'persona') return verPersona(c, 'yo', { ficha: fichaId });
  if (b.accion === 'asistente') {
    const mensajes = limpiarMensajes(b.mensajes); if (!mensajes.length) return MAL('Escribí tu pregunta.');
    if (urgenciaDeTexto(mensajes.at(-1).content) === 'guardia') return A_LA_GUARDIA;
    if (!(await limite('charla-ver', 100, DIA_S))) return MAL('Por hoy llegamos al límite de pruebas con Lucía.');
    const x = await verPersona(c, 'yo', { ficha: fichaId }), r = await responder({ contexto: contextoDe(x, { titular: true }), mensajes, sugerido: x.online ? x.sugerido : null }).catch((e) => { console.error('asistente (ver):', e?.message || e); return null; });
    return r?.texto ? { ok: true, ...revisada(r), ...(urgenciaDeTexto(mensajes.at(-1).content) ? { boton: 'urgencia' } : {}) } : MAL('Lucía no pudo contestar. Probá de nuevo.');
  }
  return MAL('Estás mirando la app de un paciente: acá no se guarda ni se cambia nada.');
}

export async function manejarCuenta(req, res) {
  res.setHeader('Cache-Control', 'no-store, private'); res.setHeader('X-Robots-Tag', 'noindex');
  try {
    if (req.method === 'GET') {
      const c = await cuentaDeSesion(req);
      if (!c) return res.status(401).json(MAL('Ingresá de nuevo.', { sesion: false }));
      if (req.query.foto) { const p = personaDe(c, req.query.foto); return mandarFoto(res, p && !(p.titular && c.verificada === false) && await leerFotoPerfil(p.dni)); }
      return res.status(404).json(MAL('No encontrado'));
    }
    if (req.method !== 'POST') return res.status(405).json(MAL('Método no permitido'));
    // El reloj de la base pide mandar los recordatorios que tocan.
    if (req.query.avisos) { if (esPrueba() || !(await esElReloj(req, rpc))) return res.status(401).json(MAL('No autorizado')); const r = await mandarAvisos(rpc); const opiniones = await mandarOpiniones(rpc).catch((e) => { console.error('opiniones:', e?.message || e); return 0; }); const alineadores = await mandarAlineadores(rpc).catch((e) => { console.error('alineadores:', e?.message || e); return 0; }); return res.status(200).json({ ok: true, ...r, opiniones, alineadores }); }
    const cab = req.headers.origin;
    if (cab) { let h = ''; try { h = new URL(cab).host; } catch { /* inválido */ } if (h !== req.headers.host) return res.status(403).json(MAL('Origen no permitido')); }
    const b = req.body && typeof req.body === 'object' ? req.body : {};
    if (req.headers['x-ver-ficha']) {
      if (!esPrueba() || !isValidAdminKey(req.headers['x-prueba-key'])) return res.status(401).json(MAL('Entrá de nuevo al panel de administración.'));
      if (b.accion === 'yo') logActividad({ tipo: 'app_vista', detalle: `Ficha ${String(req.headers['x-ver-ficha']).slice(0, 60)}`, actor: 'admin' }).catch(() => {});
      return res.status(200).json(await verComo(String(req.headers['x-ver-ficha']).slice(0, 80), b));
    }
    const abiertas = { identificar: () => identificar(req, b), foto: () => foto(req, b), 'foto-ult4': () => tutor4(req, b), 'sin-verificar': () => sinVerificar(req, b), crear: () => crear(req, res, b), qr: () => verQr(req, b), 'qr-crear': () => crearConQr(req, res, b), ingresar: () => ingresar(req, res, b), recuperar: () => recuperar(req, b), 'nueva-clave': () => nuevaClave(req, res, b), salir: async () => {
      // El botón "Cerrar sesión" la cierra de verdad, también para una copia de la cookie. Los pasos internos solo la sacan de este navegador.
      const c = b.todo === true ? await cuentaDeSesion(req).catch(() => null) : null;
      if (c) await rpc('consultorio_cuenta_cambiar', { p: { accion: 'cerrar-sesiones', id: c.id } }).catch((e) => console.error('cerrar sesiones:', e?.message || e));
      borrarSesion(res); return { ok: true };
    } };
    if (Object.hasOwn(abiertas, b.accion)) return res.status(200).json(await abiertas[b.accion]());
    const c = await cuentaDeSesion(req);
    if (!c) return res.status(200).json(MAL('Ingresá para ver tu cuenta.', { sesion: false }));
    const propias = {
      yo: async () => {
        // La foto es un extra: si el almacenamiento falla, la cuenta abre igual con las iniciales.
        const fotos = await listarFotosPerfil().catch(() => new Map()); const r = publico(c);
        r.personas.forEach((x) => { x.foto = x.id === 'yo' && c.verificada === false ? '' : fotos.get(nombreFoto(personaDe(c, x.id).dni)) || ''; });
        return { ok: true, ...r };
      },
      'foto-perfil': async () => {
        const p = personaDe(c, b.id); if (!p) return MAL('No encontramos a esa persona.');
        if (p.titular && c.verificada === false) return MAL('Vas a poder poner tu foto cuando el consultorio confirme que sos vos.');
        if (!(await limite(`perfil|${c.id}`, 20, DIA_S))) return MAL('Cambiaste la foto muchas veces hoy. Probá mañana.');
        if (b.imagen === null) { await borrarFotoPerfil(p.dni); return { ok: true, foto: '' }; }
        const f = fotoValida(b.imagen); if (!f) return MAL('Esa foto no se pudo usar. Probá con otra.');
        await guardarFotoPerfil(p.dni, f); return { ok: true, foto: String(Date.now()) };
      },
      persona: () => verPersona(c, b.id),
      familia: () => turnosDeFamilia(c),
      'agregar-persona': () => agregarPersona(req, c, b),
      'qr-sumar': () => sumarConQr(c, b),
      'quitar-persona': () => rpc('consultorio_cuenta_persona', { p: { accion: 'quitar', cuenta_id: c.id, id: String(b.id) } }),
      datos: async () => {
        const p = personaDe(c, b.id); if (!p) return MAL('No encontramos a esa persona.');
        if (p.titular && c.verificada === false) return MAL('Vas a poder ver y completar tus datos cuando el consultorio confirme que sos vos.');
        const fichaId = await fichaDe(p.dni);
        return fichaId ? { ok: true, link: `/mis-datos/?t=${firmarToken({ fichaId, ttlMs: 3600 * 1000, secreto: secretoAutoficha(process.env.GESTION_KEY) })}` } : { ok: true, link: `/mis-datos/?persona=${encodeURIComponent(p.id)}` };
      },
      'datos-leer': async () => { const p = personaDe(c, b.id); return p && !(p.titular && c.verificada === false) && !(await fichaDe(p.dni)) ? leerDatosSinFicha(c, p) : MAL('Entrá de nuevo desde tu cuenta.', { motivo: 'expirado' }); },
      'datos-guardar': async () => {
        const p = personaDe(c, b.id); if (!p || (p.titular && c.verificada === false) || (await fichaDe(p.dni))) return MAL('Entrá de nuevo desde tu cuenta.', { motivo: 'expirado' });
        if (!(await limite(`datos|${c.id}`, 40, DIA_S))) return MUCHOS;
        return guardarDatosSinFicha(c, p, b.cambios);
      },
      'avisos-clave': async () => ({ ok: true, clave: (await claves(rpc)).publica }),
      'avisos-sumar': async () => {
        const s = suscripcionValida(b.suscripcion); if (!s) return MAL('Este navegador no permite recordatorios.');
        if (!(await limite(`avisos|${c.id}`, 40, DIA_S))) return MUCHOS;
        return rpc('consultorio_avisos', { p: { accion: 'sumar', cuenta: c.id, ...s } });
      },
      'avisos-probar': async () => {
        const s = suscripcionValida(b.suscripcion); if (!s) return MAL('Este navegador no permite recordatorios.');
        if (!(await limite(`avisos-probar|${c.id}`, 6, DIA_S))) return MUCHOS;
        return avisoDePrueba(rpc, s);
      },
      'avisos-sacar': () => rpc('consultorio_avisos', { p: { accion: 'sacar', cuenta: c.id, endpoint: String(b.endpoint || '').slice(0, 600) } }),
      // Si opinó en Google, no se le pide por 6 meses. Si la base falla, alcanza con lo que recuerda su teléfono.
      instagram: async () => {
        const u = usuarioInstagram(b.instagram); if (u === null) return MAL('Ese usuario no parece de Instagram. Revisá que esté bien escrito.', { campo: 'instagram' });
        const r = await rpc('consultorio_cuenta_extra', { p: { accion: 'datos', id: c.id, persona: 'app', datos: { instagram: u } } }); return r?.ok ? { ok: true, instagram: u } : MAL('No se pudo guardar. Probá de nuevo.');
      },
      // Se sacó los alineadores (minutos hasta avisarle) o ya se los puso (0). Sin la función en la base, la app sigue con su reloj.
      alineador: async () => { const p = personaDe(c, b.id); if (!p) return MAL('Elegí de quién.'); const m = Number(b.minutos) || 0; if (m && !(await limite(`alineador|${c.id}`, 40, DIA_S))) return MUCHOS; return rpc('consultorio_alineador', { p: m ? { accion: 'poner', cuenta: c.id, persona: p.id, minutos: Math.min(180, Math.max(10, Math.round(m))) } : { accion: 'sacar', cuenta: c.id, persona: p.id } }).catch(() => MAL('')); },
      // Su link para recomendar el consultorio y cuántos vinieron por él (con nombre, solo quien lo aceptó).
      invitar: () => (c.verificada === false ? MAL('') : rpc('consultorio_invitar', { p: { accion: 'codigo', cuenta: c.id } }).catch(() => MAL(''))),
      opino: () => rpc('consultorio_opiniones', { p: { accion: 'opino', cuenta: c.id, si: b.si !== false } }).catch(() => ({ ok: true })),
      asistente: async () => {
        const mensajes = limpiarMensajes(b.mensajes), p = personaDe(c, b.id); if (!mensajes.length || !p) return MAL('Escribí tu pregunta.');
        // Dolor fuerte, fiebre, hinchazón: el botón de urgencia sale siempre, aunque la IA falle o se llegue al tope.
        const u = urgenciaDeTexto(mensajes.at(-1).content), no = (t) => (u ? MAL(`Si es urgente, escribile ahora a Franco.`, { boton: 'urgencia' }) : MAL(t, { whatsapp: true }));
        if (u === 'guardia') return A_LA_GUARDIA;
        if (!(await limite(`charla|${c.id}`, TOPE_CHARLA_DIA, DIA_S))) return no('Por hoy llegamos al límite de preguntas. Escribile al consultorio o seguimos mañana.');
        if (!(await limite('charla-mes', TOPE_CHARLA_MES, 30 * DIA_S))) { await avisarFallo({ endpoint: 'cuentas', detalle: 'tope mensual del asistente', error: new Error('Se llegó al tope mensual') }); return no('Ahora no puedo contestarte. Escribile al consultorio.'); }
        const [r] = await Promise.all([verPersona(c, p.id).then((x) => responder({ contexto: contextoDe(x, { titular: p.titular }), mensajes, sugerido: x.online ? x.sugerido : null })).catch(async (e) => { console.error('asistente personal:', e?.message || e); await avisarFallo({ endpoint: 'cuentas', detalle: 'asistente', error: e }).catch(() => {}); return null; }), anotarPregunta('cuenta', mensajes.at(-1).content)]);
        return r?.texto ? { ok: true, ...revisada(r), ...(u ? { boton: 'urgencia' } : {}) } : no('Ahora no puedo contestarte. Escribile al consultorio.');
      },
      'cambiar-clave': async () => {
        if (!(await limite(`cambiar|${c.id}`, 8, 900))) return MUCHOS;
        if (!(await claveCorrecta(String(b.actual || ''), c.clave_hash))) return MAL('La contraseña actual no coincide.', { campo: 'actual' });
        const mala = claveValida(b.clave, c.email); if (mala) return MAL(mala, { campo: 'clave' });
        await rpc('consultorio_cuenta_cambiar', { p: { accion: 'clave', id: c.id, clave_hash: await hashClave(b.clave) } });
        ponerSesion(res, { id: c.id, sesion_version: c.sesion_version + 1 }); return { ok: true };
      },
      'cambiar-correo': async () => {
        const email = emailLimpio(b.email); if (!email) return MAL('Revisá el correo, parece incompleto.', { campo: 'email' });
        if (!(await limite(`cambiar|${c.id}`, 8, 900))) return MUCHOS;
        if (!(await claveCorrecta(String(b.clave || ''), c.clave_hash))) return MAL('La contraseña no coincide.', { campo: 'clave' });
        const r = await rpc('consultorio_cuenta_cambiar', { p: { accion: 'email', id: c.id, email } });
        if (!r.ok) return MAL('Ese correo ya tiene una cuenta. Usá otro.', { campo: 'email' });
        // Pedir un link nuevo anula los anteriores: uno mandado al correo viejo deja de servir. Este no se le manda a nadie.
        await rpc('consultorio_cuenta_token', { p: { accion: 'crear', cuenta_id: c.id, hash: sha(randomBytes(32).toString('base64url')) } }).catch((e) => avisarFallo({ endpoint: 'cuentas', detalle: 'cambiar correo: no se anularon los links viejos', error: e }).catch(() => {}));
        // Se confirma leyendo: así nunca decimos que cambió si no cambió.
        return (await leerCuenta({ p_id: c.id }))?.email === email ? { ok: true, email } : MAL('No se pudo cambiar el correo. Probá de nuevo en un rato.');
      },
      eliminar: async () => {
        if (!(await limite(`eliminar|${c.id}`, 8, 900))) return MUCHOS;
        if (!(await claveCorrecta(String(b.clave || ''), c.clave_hash))) return MAL('La contraseña no coincide.', { campo: 'clave' });
        await rpc('consultorio_cuenta_cambiar', { p: { accion: 'eliminar', id: c.id } }); await Promise.all([...(c.verificada === false ? [] : [c.dni]), ...(c.personas || []).map((x) => x.dni)].map((d) => borrarFotoPerfil(d).catch(() => {}))); borrarSesion(res); return { ok: true };
      },
    };
    if (!Object.hasOwn(propias, b.accion)) return res.status(400).json(MAL('Acción desconocida'));
    // Abrir la app cuenta como un uso del día (para /admin). Va en paralelo: no suma espera.
    const [r] = await Promise.all([propias[b.accion](), ['yo', 'persona'].includes(b.accion) && anotarUso(c.id, b.accion === 'yo' && b.app === true)]);
    return res.status(200).json(r);
  } catch (e) {
    console.error('cuentas:', e?.message || e);
    await avisarFallo({ endpoint: 'cuentas', detalle: String(req.body?.accion || 'foto').slice(0, 30), error: e }).catch(() => {});
    return res.status(500).json(MAL('Algo falló de nuestro lado. Probá de nuevo en un momento.'));
  }
}
