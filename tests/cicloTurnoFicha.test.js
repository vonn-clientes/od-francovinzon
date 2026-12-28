// Ciclo de vida turno ↔ ficha ↔ registro central contra una base simulada con las mismas reglas que las
// funciones reales (consultorio_consolidados_upsert, consultorio_vinculos_*, agenda y fichas).
import test from 'node:test';
import assert from 'node:assert/strict';
Object.assign(process.env, { SUPABASE_URL: 'https://x.test', SUPABASE_SERVICE_KEY: 'k', SUPABASE_READS: '1', SUPABASE_WRITES_PRIMARY: '1', SUPABASE_AGENDA_PRIMARY: '1', GESTION_KEY: 'gk', ADMIN_KEY: 'ak', AGENDA_ESPEJAR_CALENDAR: '0' });
const dig = (x) => String(x || '').replace(/\D/g, '');
let B; // { filas, fichas, vinculos, turnos }
let caidas = new Set();
const viva = (id) => B.fichas[id] && !B.fichas[id].eliminada;
const rpc = {
  consultorio_consolidados_listar: () => structuredClone(B.filas),
  consultorio_consolidados_upsert: ({ p_fila: p }) => {
    const d = dig(p.dni), t = dig(p.telefono), fid = p.fichaId || '';
    let v = p.id && B.filas.find((f) => f.id === p.id);
    if (!v) { const c = B.filas.filter((f) => (d && dig(f.dni) === d) || (fid && f.ficha_id === fid) || (!d && t.length >= 8 && dig(f.telefono).slice(-10) === t.slice(-10)));
      v = c.sort((a, b) => (dig(b.dni) === d && !!d) - (dig(a.dni) === d && !!d) || (b.ficha_id === fid) - (a.ficha_id === fid))[0]; }
    if (v) { for (const k of ['telefono', 'nombre', 'apellido', 'dni', 'email']) if (p[k]) v[k] = p[k]; if (fid) v.ficha_id = fid; }
    else { v = { id: `c${++B.n}`, telefono: p.telefono || '', nombre: p.nombre || '', apellido: p.apellido || '', dni: p.dni || '', ficha_id: fid, email: p.email || '' }; B.filas.push(v); }
    return { ok: true, fila: { ...v } };
  },
  consultorio_vinculos_guardar: ({ p_claves, p_ficha }) => { if (!viva(p_ficha)) return { ok: false }; p_claves.forEach((c) => { B.vinculos[c] = p_ficha; }); return { ok: true }; },
  consultorio_vinculos_buscar: ({ p_claves }) => Object.fromEntries(p_claves.filter((c) => viva(B.vinculos[c])).map((c) => [c, B.vinculos[c]])),
  consultorio_vinculos_mover: ({ p_de, p_a }) => { for (const c in B.vinculos) if (B.vinculos[c] === p_de) B.vinculos[c] = p_a; return { ok: true }; },
  consultorio_agenda_listar: () => ({ turnos: B.turnos.filter((t) => t.estado !== 'cancelado'), bloqueos: [] }),
  consultorio_admin_turnos: () => ({ turnos: B.pasados || [] }),
  consultorio_agenda_por_id: ({ p_id }) => B.turnos.filter((t) => t.id === p_id),
  consultorio_agenda_actualizar_contacto: ({ p }) => { const t = B.turnos.find((x) => x.id === p.id); for (const k of ['dni', 'telefono', 'description_original']) if (k in p) t[k] = p[k]; return { ok: true, turno: t }; },
  consultorio_agenda_confirmar: ({ p }) => { const t = B.turnos.find((x) => x.id === p.id); t.confirmado = true; return { ok: true, turno: t }; },
  consultorio_crear_ficha: ({ p_ficha }) => { const d = dig(p_ficha.campos.dni), ya = d && Object.entries(B.fichas).find(([, f]) => !f.eliminada && dig(f.campos.dni) === d); if (ya) return { ok: false, motivo: 'dni_duplicado', id: ya[0] }; const id = `sb-${++B.n}`; B.fichas[id] = p_ficha; return { ok: true, id }; },
  consultorio_leer_ficha: ({ p_id }) => (B.fichas[p_id] ? { ficha: structuredClone(B.fichas[p_id]), ficha_version: 1 } : null),
  consultorio_aplicar_ficha: ({ p_id, p_ficha }) => { B.fichas[p_id] = p_ficha; return { ok: true, version: 2 }; },
  consultorio_fusionar_fichas: ({ p_destino, p_origen, p_ficha }) => { B.fichas[p_destino] = p_ficha; B.fichas[p_origen].eliminada = true; return { ok: true, version: 2 }; },
  consultorio_buscar_pacientes: () => Object.entries(B.fichas).filter(([, f]) => !f.eliminada).map(([id, f]) => ({ ficha_sheet_id: id, ...f.campos })),
  consultorio_consolidados_asistencia: ({ p_fila }) => { B.asistencia[p_fila.fichaId] = p_fila; return { ok: true }; },
};
globalThis.fetch = async (u, o) => { const n = String(u).split('/').pop(); if (caidas.has(n)) throw new Error('caída'); return new Response(JSON.stringify(rpc[n] ? rpc[n](JSON.parse(o.body)) : null), { status: 200 }); };
const ficha = (nombre, apellido, dni = '', telefono = '') => ({ campos: { nombre, apellido, dni, telefono }, financiero: {}, movimientos: [], prestacionesObraSocial: [] });
const turno = (id, paciente_nombre, dni = '', telefono = '') => ({ id, inicio: '2030-01-07T12:00:00Z', fin: '2030-01-07T12:30:00Z', tipo: 'turno', estado: 'pendiente', paciente_nombre, dni, telefono, description_original: `Teléfono: ${telefono || '-'}\nDNI: ${dni || '-'}` });
const base = (fichas, turnos = [], filas) => { caidas = new Set(); B = { n: 100, vinculos: {}, asistencia: {}, turnos, fichas, filas: filas || Object.entries(fichas).map(([id, f], i) => ({ id: `c${i}`, ...f.campos, email: '', ficha_id: id })) }; };
const { default: turnosDia } = await import('../api/gestion/turnos-dia.js');
const { default: agregarDni } = await import('../api/gestion/agregar-dni.js');
const { default: buscar } = await import('../api/gestion/buscar.js');
const P = await import('../lib/pacientesConsolidados.js');
const { crearFichaSupabase } = await import('../lib/crearFichaSupabase.js');
const { aplicarEnSupabase, fusionarEnSupabase } = await import('../lib/escrituraPrimaria.js');
const { moverVinculos } = await import('../lib/vinculosFicha.js');
const { confirmarTurnosDeFichaEnFecha } = await import('../lib/confirmarTurnosPorMovimiento.js');
const llamar = async (h, req) => { const r = { status(c) { this.c = c; return this; }, json(b) { this.b = b; return this; }, setHeader() {} }; await h({ headers: {}, query: {}, body: {}, ...req }, r); return r.b; };
const enGestion = async () => Object.fromEntries((await llamar(turnosDia, { method: 'GET', query: { key: 'gk', date: '2030-01-07' } })).map((t) => [t.id, t.fichaId]));
const cambiar = (id, campo, valor) => aplicarEnSupabase({ id, accion: 'actualizar-campo', body: { campo, valor } });
const alta = async (nombre, apellido, dni, telefono) => { const r = await crearFichaSupabase({ nombre, apellido, campos: { dni, telefono } }); if (r.ok) await P.upsertPacienteConsolidado({ nombre, apellido, dni, telefono, fichaId: r.id, origen: 'ficha' }); return r; };
const TEL = '+5493442111222';

test('DNI de relleno: se reconoce por nombre + celular, nunca por el número compartido', async () => {
  base({ F1: ficha('Ana', 'Paz', '30111222', TEL), F2: ficha('Luis', 'Sosa', '22222222', '3442999888') },
    [turno('a', 'Ana Paz', '22.222.222', TEL), turno('b', 'Otro Paciente', '22.222.222', '3442555444'), turno('c', 'Luis Sosa', '11111111', '3442999888')]);
  assert.deepEqual(await enGestion(), { a: 'F1', b: undefined, c: 'F2' });
});
test('ficha de un chico sin DNI (o con relleno) y el celular del padre: no se lleva la fila del padre', async () => {
  for (const dni of ['', '22222222']) {
    base({ PADRE: ficha('Jorge', 'Paz', '20111222', TEL) }, [turno('p', 'Jorge Paz', '20111222', TEL), turno('h', 'Mateo Paz', '', TEL)]);
    const r = await alta('Mateo', 'Paz', dni, TEL);
    assert.equal(B.filas.find((f) => f.id === 'c0').ficha_id, 'PADRE'); assert.equal(B.filas.find((f) => f.id === 'c0').nombre, 'Jorge');
    assert.deepEqual(await enGestion(), { p: 'PADRE', h: r.id }); assert.equal(B.filas.length, 2);
  }
});
test('dos pacientes con DNI de relleno: el segundo tiene su ficha, no "ya existe"', async () => {
  base({}); const a = await alta('Ana', 'Paz', '22.222.222', '3442111111'), b = await alta('Luis', 'Sosa', '22.222.222', '3442222222');
  assert.equal(a.ok && b.ok, true); assert.notEqual(a.id, b.id); assert.equal(B.filas.length, 2);
});
test('corregir el DNI, el nombre o el celular en la ficha corrige con qué se reconocen los turnos', async () => {
  base({ F1: ficha('Ana', 'Paz', '30111222', TEL) }, [turno('bien', 'Ana Paz', '30111223', TEL), turno('viejo', 'Otra', '30111222', '3442000111')]);
  await cambiar('F1', 'dni', '30.111.223');
  assert.deepEqual(await enGestion(), { bien: 'F1', viejo: undefined });
  await cambiar('F1', 'dni', ''); assert.equal((await enGestion()).bien, undefined);
  assert.equal((await P.listarPacientesConsolidados())[0].dni, '');
  B.turnos = [turno('n', 'Ana Paz', '', '3442777666')]; await cambiar('F1', 'telefono', '3442777666'); assert.equal((await enGestion()).n, 'F1');
});
test('una fila vieja con el DNI de otra persona se corrige cuando esa persona tiene su ficha', async () => {
  base({ F1: ficha('Ana', 'Paz', '30111222', TEL) }, [turno('x', 'Luis Sosa', '40111222', '3442999888')], [{ id: 'c0', nombre: 'Ana', apellido: 'Paz', dni: '40111222', telefono: TEL, ficha_id: 'F1' }]);
  const r = await alta('Luis', 'Sosa', '40111222', '3442999888');
  assert.equal((await enGestion()).x, r.id); assert.equal(dig(B.filas[0].dni), '30111222'); assert.equal(B.filas[0].ficha_id, 'F1');
});
test('una fila que apunta a una ficha borrada no deja sin ficha a quien tiene ese DNI', async () => {
  base({}, [turno('x', 'Luis Sosa', '40111222')], [{ id: 'c0', nombre: 'Luis', apellido: 'Sosa', dni: '40111222', telefono: '', ficha_id: 'BORRADA' }]);
  const r = await alta('Luis', 'Sosa', '40111222', '3442999888'); assert.equal((await enGestion()).x, r.id);
});
test('perfil de /gestion: editar al hijo sin DNI no toca la fila del padre; un DNI ajeno rechazado no cambia el registro', async () => {
  const { default: pacientes } = await import('../api/gestion/pacientes.js');
  const editar = (b) => llamar(pacientes, { method: 'POST', body: { key: 'gk', accion: 'actualizar-paciente-central', ...b } });
  base({ PADRE: ficha('Jorge', 'Paz', '20111222', TEL), HIJO: ficha('Mateo', 'Paz', '', TEL) }, [turno('p', 'Jorge Paz', '20111222', TEL), turno('h', 'Mateo Paz', '55111222', TEL)]);
  assert.equal((await editar({ telefono: TEL, campo: 'dni', valor: '55111222' })).success, true); assert.deepEqual(await enGestion(), { p: 'PADRE', h: 'HIJO' });
  caidas.add('consultorio_aplicar_ficha'); assert.equal((await editar({ dni: '55111222', campo: 'dni', valor: '20111222' })).success, false); assert.deepEqual(await enGestion(), { p: 'PADRE', h: 'HIJO' });
});
test('asignar a mano: queda para ese turno aunque cambie el DNI; el DNI exacto de otra ficha gana en los demás', async () => {
  base({ F1: ficha('Ana', 'Paz', '30111222', TEL) }, [turno('t1', 'Ana Paz', '40111222', '3442000000'), turno('t2', 'Luis Sosa', '40111222', '3442999888')]);
  assert.equal((await P.asignarPersonaNuevaAFicha({ id: 't1', nombre: 'Ana Paz', dni: '40111222', telefono: '3442000000', fichaId: 'F1' })).ok, true);
  const r = await alta('Luis', 'Sosa', '40111222', '3442999888');
  assert.deepEqual(await enGestion(), { t1: 'F1', t2: r.id });
  await llamar(agregarDni, { method: 'POST', body: { key: 'gk', eventId: 't1', dni: '50111222' } });
  assert.equal((await enGestion()).t1, 'F1');
});
test('padre e hijo con igual nombre y celular, sin DNI: no se adivina, y lo asignado vale para ese turno', async () => {
  base({ PADRE: ficha('Juan', 'Paz', '20111222', TEL), HIJO: ficha('Juan', 'Paz', '50111222', TEL) }, [turno('a', 'Juan Paz', '', TEL), turno('b', 'Juan Paz', '', TEL), turno('c', 'Pedro Paz', '', TEL)]);
  assert.deepEqual(await enGestion(), { a: undefined, b: undefined, c: undefined });
  await P.asignarPersonaNuevaAFicha({ id: 'a', nombre: 'Juan Paz', telefono: TEL, fichaId: 'HIJO' });
  assert.deepEqual(await enGestion(), { a: 'HIJO', b: undefined, c: undefined });
});
test('fusionar: los turnos por DNI y los asignados a mano pasan a la ficha que queda', async () => {
  base({ F1: ficha('Ana', 'Paz', '30111222', TEL), F2: ficha('Ana', 'Pas', '30111223', '3442000111') }, [turno('d', 'Ana Pas', '30111223'), turno('m', 'Anita')]);
  B.vinculos['t:m'] = 'F2';
  await fusionarEnSupabase({ destino: 'F1', origen: 'F2' });
  assert.equal(await moverVinculos('F2', 'F1'), true); assert.equal(await P.moverFichaConsolidada('F2', 'F1'), true);
  assert.deepEqual(await enGestion(), { d: 'F1', m: 'F1' });
  caidas.add('consultorio_vinculos_mover'); assert.equal(await moverVinculos('F2', 'F1'), false);
});
test('admin: un DNI de relleno no sugiere ni bloquea', () => {
  const filas = [{ fila: 1, fichaId: 'F1', nombre: 'Ana', apellido: 'Paz', dni: '22222222' }, { fila: 2, fichaId: '', nombre: 'Luis', apellido: 'Sosa', dni: '22222222', telefono: TEL }];
  assert.deepEqual(P.candidatasParaFicha(filas[1], filas), []); assert.equal(P.sugerenciasPorNombre(filas).size, 0);
});
test('confirmación por movimiento y perfil siguen lo asignado a mano', async () => {
  base({ F1: ficha('Ana', 'Paz', '30111222', TEL), 'sb-9': ficha('Luis', 'Sosa', '40111222', '3442999888') }, [turno('t', 'Anita', '40111222')]);
  B.vinculos['t:t'] = 'F1'; B.fichas.F1.movimientos = B.fichas['sb-9'].movimientos = [{ fecha: '07/01/2030', tratamiento: 'Arreglo' }];
  rpc.consultorio_leer_movimientos = null;
  assert.equal((await confirmarTurnosDeFichaEnFecha({ fichaId: 'sb-9', fechaISO: '2030-01-07' })).confirmados, 0);
  const perfil = (dni) => llamar(buscar, { method: 'GET', query: { key: 'gk', modo: 'perfil-paciente', dni } });
  assert.equal((await perfil('30111222')).turnos.length, 1); assert.equal((await perfil('40111222')).turnos.length, 0);
});
test('perfil con DNI de relleno y celular compartido no abre la ficha del padre', async () => {
  base({ PADRE: ficha('Jorge', 'Paz', '20111222', TEL), HIJO: ficha('Mateo', 'Paz', '', TEL) });
  assert.equal((await llamar(buscar, { method: 'GET', query: { key: 'gk', modo: 'perfil-paciente', dni: '22222222', telefono: TEL } })).paciente.fichaId, 'HIJO');
});
test('asistencia: cuenta el turno asignado a mano y las personas unidas a la ficha', async () => {
  base({ F1: ficha('Ana', 'Paz', '30111222', TEL) }); B.filas.push({ id: 'c9', nombre: 'Anita', apellido: '', dni: '30111229', telefono: '', ficha_id: 'F1' });
  B.fichas.F1.movimientos = [{ fecha: '05/01/2026', tratamiento: 'Arreglo' }]; B.vinculos['t:m'] = 'F1';
  B.pasados = [['x', '30111222'], ['y', '30111229'], ['m', '99111222'], ['z', '22222222']].map(([id, dni]) => ({ id, dni, inicio: '2026-01-05T12:00:00Z', paciente_nombre: `P ${id}` }));
  const { recalcularAsistencia } = await import('../lib/asistenciaPacientes.js'); await recalcularAsistencia({ soloSupabase: true });
  assert.equal(B.asistencia.F1.turnosPasados, 3); assert.equal(B.asistencia.F1.turnosAsistidos, 3);
});
test('turno online: un DNI de relleno no trae el historial ni la identidad de nadie', async () => {
  const { armarDeps } = await import('../lib/turnosOnline.js'); base({ F1: ficha('Ana', 'Paz', '22222222', TEL) });
  rpc.consultorio_agenda_buscar_por_dni = () => { throw new Error('no debe consultar'); };
  const d = await armarDeps(); assert.equal(await d.paciente('22222222'), null); assert.deepEqual(await d.turnosDe('22222222'), []);
});
test('app: ve el turno con DNI de relleno y el asignado a mano; no ve el que es de otra ficha', async () => {
  const { manejarCuenta } = await import('../lib/cuentas.js'); const { cerrarEstado } = await import('../lib/turnosOnline.js');
  base({ F1: ficha('Ana', 'Paz', '30111222', TEL), F2: ficha('Luis', 'Sosa', '40111222') }, [turno('dni', 'Ana Paz', '30111222'), turno('relleno', 'Ana Paz', '22222222', TEL), turno('hermano', 'Teo Paz', '22222222', TEL), turno('mano', 'Anita', '30111333'), turno('ajeno', 'Luis Sosa', '30111222')]);
  B.vinculos = { 't:mano': 'F1', 't:ajeno': 'F2' }; const inicio = new Date(Date.now() + 864e5).toISOString(), fin = new Date(Date.now() + 866e5).toISOString(); B.turnos.forEach((t) => Object.assign(t, { inicio, fin }));
  const c = { id: 'u1', sesion_version: 1, dni: '30111222', nombre: 'Ana', apellido: 'Paz', telefono: '3442111222', verificada: true, personas: [], datos: {} };
  rpc.consultorio_cuenta_leer = () => c; rpc.consultorio_ficha_visible = () => false; rpc.consultorio_ficha_por_identidad = () => 'F1'; rpc.consultorio_agenda_buscar_por_dni = ({ p_dni }) => B.turnos.filter((t) => t.dni === p_dni);
  const r = await llamar(manejarCuenta, { method: 'POST', headers: { cookie: `__Host-cuenta=${cerrarEstado({ t: 'sesion', id: 'u1', v: 1 })}` }, body: { accion: 'persona', id: 'yo' } });
  assert.deepEqual(r.proximos.map((t) => t.id).sort(), ['dni', 'mano', 'relleno']);
  // Su turno está asignado a mano a una ficha que todavía no tiene el DNI: lo tiene que seguir viendo.
  rpc.consultorio_ficha_por_identidad = () => ''; B.vinculos = { 't:dni': 'F1' };
  const s = await llamar(manejarCuenta, { method: 'POST', headers: { cookie: `__Host-cuenta=${cerrarEstado({ t: 'sesion', id: 'u1', v: 1 })}` }, body: { accion: 'persona', id: 'yo' } });
  assert.ok(s.proximos.some((t) => t.id === 'dni'));
});
test('ficha automática: si el consultorio ya asignó ese DNI a una ficha, no crea otra', async () => {
  const { asegurarFicha } = await import('../lib/cuentas.js'); base({ F1: ficha('Anita', '', '', '') }); B.vinculos['d:30111222'] = 'F1'; rpc.consultorio_ficha_por_identidad = () => null;
  const p = { id: 'yo', titular: true, dni: '30111222', nombre: 'Ana', apellido: 'Paz' };
  assert.equal(await asegurarFicha({ telefono: '3442111222', verificada: true, email: '', datos: {} }, p), ''); assert.equal(Object.keys(B.fichas).length, 1);
  B.vinculos = {}; assert.match(await asegurarFicha({ telefono: '3442111222', verificada: true, email: '', datos: {} }, p), /^sb-/);
});
