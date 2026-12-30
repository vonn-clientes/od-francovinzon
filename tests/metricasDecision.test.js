import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { metricasDecision, lugaresVacios, deudaDeFicha, deudaPorEdad, sinPrecio, ocupacionPorFranja, retencion, visitasClinicas, leerDetalle } from '../lib/metricasDecision.js';
import { calcularCuentas } from '../lib/cuentaSaldo.js';
import { aMs, DIA, MIN } from '../lib/motorTurnos.js';

const ahora = aMs('2026-12-09', '07:00'); // miércoles
const schedule = { 1: [['08:00', '10:00']], 2: [], 3: [['08:00', '10:00']], 4: [['08:00', '10:00']], 5: [['08:00', '10:00']] };
const turno = (fecha, hora, x = {}) => { const ini = aMs(fecha, hora); return { id: `${fecha}-${hora}`, inicio: new Date(ini).toISOString(), fin: new Date(ini + 30 * MIN).toISOString(), ini, tipo: 'turno', motivo: 'Consulta', paciente_nombre: 'Otra Persona', dni: '', telefono: '', cancelado: false, ...x, ...(x.fin ? {} : { fin: new Date(ini + 30 * MIN).toISOString() }) }; };
const num = (t) => ({ ...t, fin: Date.parse(t.fin) });
const mov = (fecha, tratamiento, debe = 0, haber = 0, x = {}) => ({ fecha, tratamiento, debe: `$${debe}`, haber: `$${haber}`, ...x });
const ficha = (id, nombre, apellido, dni, movimientos = []) => ({ id, nombre, apellido, dni, telefono: `54934420000${id}`, movimientos });
const ev = (tipo, cuando, detalle, actor = 'gestión (Ayelen)') => ({ tipo, cuando: new Date(cuando).toISOString(), detalle, actor });
const datos = (x = {}) => ({ turnos: [], bloqueos: [], eventos: [], cuentas: [], ...x });

test('lugares vacíos: descuenta turnos, bloqueos y horas pasadas; un día sin turnos no se cuenta', () => {
  const r = lugaresVacios({ schedule, slotMinutes: 30, ahora: aMs('2026-12-09', '08:10'), bloqueos: [{ ini: aMs('2026-12-10', '09:00'), fin: aMs('2026-12-10', '10:00') }, { ini: aMs('2026-12-11'), fin: aMs('2026-12-12') }],
    turnos: [num(turno('2026-12-09', '09:00')), num(turno('2026-12-10', '08:00')), num(turno('2026-12-10', '08:30', { tipo: 'sobreturno' }))] });
  assert.deepEqual(r.dias, [{ fecha: '2026-12-09', lugares: 3, libres: ['08:30', '09:30'] }, { fecha: '2026-12-10', lugares: 2, libres: ['08:30'] }]);
  assert.equal(r.total, 3); assert.ok(!r.sinTurnos.includes('2026-12-11')); assert.ok(r.sinTurnos.includes('2026-12-14'));
});

test('deuda: cada pago cancela lo más viejo y la suma siempre da el saldo de la ficha', () => {
  const movs = [mov('1/3/2026', 'a', 100), mov('1/11/2026', 'b', 50), mov('2/12/2026', 'pago', 0, 120), mov('5/12/2026', '[ANULADO] x', 900), mov('6/12/2026', 'c', 40, 0, { monedaDebe: 'USD' })];
  const r = deudaDeFicha(movs, '2026-12-09');
  assert.deepEqual(r.ARS.impagos.map((x) => [x.fecha, x.monto]), [['2026-11-01', 30]]); assert.equal(r.ARS.recuperado, 120); assert.equal(r.USD.impagos[0].monto, 40);
  for (const ms of [movs, [mov('1/2/2026', 'seña', 0, 80), mov('3/2/2026', 'a', 50), mov('4/2/2026', 'b', 10)], [mov('1/2/2026', 'seña', 0, 80), mov('3/2/2026', 'Saldo anterior', 200, 0, { saldoAnterior: true }), mov('', 'sin fecha', 15)]]) {
    const d = deudaDeFicha(ms, '2026-12-09'), c = calcularCuentas(ms);
    for (const m of ['ARS', 'USD']) assert.ok(Math.abs(d[m].impagos.reduce((a, x) => a + x.monto, 0) - d[m].aFavor - c[m].saldo) < 0.01);
  }
});

test('deuda: la de papel va aparte, y pagar lo de hoy el mismo día no es recuperar', () => {
  const r = deudaPorEdad([ficha(1, 'Ana', 'Uno', '30111222', [mov('8/12/2026', 'Saldo anterior', 200, 0, { saldoAnterior: true }), mov('8/12/2026', 'Arreglo 26', 50, 50)]), ficha(2, 'Eva', 'Dos', '30111223', [mov('8/12/2026', 'Arreglo 26', 70, 70)])], '2026-12-09');
  assert.equal(r.ARS.papel, 150); assert.equal(r.ARS.hasta30, 50); assert.equal(r.recuperado.ARS, 50); assert.equal(r.lista.length, 1); assert.equal(r.lista[0].papel, true);
});

test('sin precio: solo lo marcado para completar y todavía en cero', () => {
  const r = sinPrecio([ficha(1, 'Ana', 'Uno', '', [mov('1/12/2026', 'Arreglo', 0, 0, { cobertura: 'a_completar' }), mov('1/12/2026', 'Ya cargado', 10, 0, { cobertura: 'a_completar' }), mov('1/12/2026', 'OS', 0, 0, { cobertura: 'obra_social' }), mov('1/12/2026', '[ANULADO] x', 0, 0, { cobertura: 'a_completar' })])], '2026-12-09');
  assert.equal(r.total, 1); assert.equal(r.lista[0].dias, 8);
});

test('una visita es algo hecho: ni un pago ni la deuda de papel', () => {
  assert.deepEqual(visitasClinicas(ficha(1, 'a', 'b', '', [mov('1/12/2026', 'Entrega de dinero', 0, 50), mov('2/12/2026', 'Saldo anterior', 50, 0, { saldoAnterior: true }), mov('3/12/2026', 'Conducto 36'), mov('1/1/2027', 'Conducto 36')]), '2026-12-09').map((v) => v.fecha), ['2026-12-03']);
});

test('se fueron sin próximo turno: cuenta el turno por DNI y no molesta si hay uno a su nombre sin ficha', () => {
  const m = () => [mov('1/12/2026', 'ajuste de ortodoncia')];
  const fichas = [ficha(1, 'Ana', 'Uno', '30111221', m()), ficha(2, 'Eva', 'Dos', '30111222', m()), ficha(3, 'Leo', 'Tres', '30111223', m())];
  const r = metricasDecision({ fichas, schedule, ahora, datos: datos({ turnos: [turno('2026-12-16', '08:00', { dni: '30.111.221' }), turno('2026-12-16', '08:30', { paciente_nombre: 'Dos Eva' }), turno('2026-12-16', '09:00', { dni: '30111223', cancelado: true })] }) }).sinProximo;
  assert.deepEqual([r.total, r.con, r.lista.map((x) => x.nombre)], [3, 2, ['Leo Tres']]);
});

test('cancelaciones: tardías, rellenadas, cambios del mismo día, sobreturnos e id pelado', () => {
  const d1 = aMs('2026-12-03', '08:00'), h = 3600e3;
  const r = metricasDecision({ schedule, ahora, datos: datos({
    turnos: [turno('2026-12-03', '08:00', { paciente_nombre: 'Rellena Hueco' }), turno('2026-12-03', '09:30', { paciente_nombre: 'Cambia Hora' }), turno('2026-12-04', '08:00', { id: 'uuid-1', paciente_nombre: 'Id Pelado', cancelado: true }), turno('2026-12-04', '08:30', { paciente_nombre: 'Era Sobre', tipo: 'sobreturno', cancelado: true })],
    eventos: [ev('turno_cancelado', d1 - 2 * h, 'Tarde Uno — 2026-12-03 08:00hs'), ev('turno_cancelado', d1 - 2 * h, 'Cambia Hora — 2026-12-03 08:30hs'), ev('turno_cancelado', d1, 'uuid-1'), ev('turno_cancelado', d1, 'uuid-perdido'),
      ev('turno_cancelado', d1 + 20 * h, 'Era Sobre — 2026-12-04 08:30hs'), ev('turno_cancelado', d1 - 72 * h, 'Con Tiempo — 2026-12-03 09:00hs'), ev('turno_cancelado', d1 + 5 * h, 'Ya Paso — 2026-12-03 09:00hs')] }) }).cancelaciones;
  assert.deepEqual([r.total, r.tardias, r.rellenadas, r.sinDato], [3, 1, 1, 1]);
  assert.deepEqual(r.lista.map((x) => x.nombre).sort(), ['Con Tiempo', 'Era Sobre', 'Id Pelado', 'Tarde Uno']);
});

test('ocupación: un sobreturno encima de un turno no cuenta dos veces y pide 6 fechas', () => {
  const ts = []; for (let i = 1; i <= 6; i++) { const f = new Date(ahora - i * 7 * DIA).toISOString().slice(0, 10); ts.push(num(turno(f, '08:00')), num(turno(f, '08:00', { tipo: 'sobreturno' }))); }
  const c = ocupacionPorFranja({ turnos: ts, bloqueos: [], schedule, ahora }).celdas;
  assert.deepEqual(c, [{ dia: 3, franja: 0, fechas: 6, porcentaje: 25 }]);
  assert.equal(ocupacionPorFranja({ turnos: ts.slice(2), bloqueos: [], schedule, ahora }).celdas[0].porcentaje, null);
});

test('online: separa abierto, fuera de hora y día cerrado; no mezcla lo que da el consultorio', () => {
  const e = (f, h, actor) => ev('turno_creado', aMs(f, h), 'Ana Uno — 2026-12-20 09:00 — paciente nuevo', actor);
  const r = metricasDecision({ schedule, ahora, datos: datos({ eventos: [e('2026-12-03', '09:00', 'paciente (/turnos)'), e('2026-12-03', '22:00', 'paciente (Lucía)'), e('2026-12-06', '09:00', 'paciente (Mi Consultorio)'), e('2026-12-01', '09:00')] }) }).online;
  assert.deepEqual([r.total, r.abierto, r.fueraDeHora, r.cerrado, r.diasConsultorio], [3, 1, 1, 1, 19]);
});

test('app: cuenta familiares, y las pruebas del dueño quedan afuera de todo', () => {
  const m = () => [mov('1/12/2026', 'Conducto 36')], fichas = [ficha(1, 'Ana', 'Uno', '30.111.221', m()), ficha(2, 'Eva', 'Dos', '30111222', m()), ficha(3, 'Leo', 'Tres', '30111223', m()), ficha(4, 'Prueba', 'Mia', '30111224', m())];
  const d = datos({ cuentas: [{ dni: '30111221', nombre: 'Ana', apellido: 'Uno', verificada: true, visto: '2026-12-08', personas: [{ dni: '30111222' }] }, { dni: '30111224', nombre: 'Prueba', apellido: 'Mia' }],
    turnos: [turno('2026-12-16', '08:00', { dni: '30111223' })], eventos: [ev('turno_creado', ahora - DIA, 'Prueba Mia — 2026-12-20 09:00', 'paciente (/turnos)'), ev('turno_cancelado', ahora - DIA, 'Mia Prueba — 2026-12-20 09:00hs')] });
  const r = metricasDecision({ fichas, schedule, ahora, datos: d, excluir: [' 30.111.224', ''] });
  assert.deepEqual([r.app.atendidos, r.app.con, r.app.usan], [3, 2, 2]); assert.deepEqual(r.app.lista.map((x) => [x.nombre, x.fecha, x.hora]), [['Leo Tres', '2026-12-16', '08:00']]);
  assert.equal(r.online.total, 0); assert.equal(r.cancelaciones.total, 0); assert.ok(!JSON.stringify(r).includes('30111'), 'el DNI no viaja a la pantalla');
});

test('vuelven: solo un mes en el que todos ya tuvieron 8 meses, sin ortodoncia', () => {
  const v = (id, ...fs) => ({ f: ficha(id, `N${id}`, 'X', ''), vs: fs.map((fecha) => ({ fecha, orto: id === 9 })) });
  const r = retencion([v(1, '2026-03-05', '2026-08-01'), v(2, '2026-03-05', '2026-03-10'), v(3, '2026-01-02', '2026-03-05', '2026-12-08'), v(9, '2026-03-05')], '2026-12-09');
  assert.deepEqual([r.mes, r.total, r.volvieron, r.grupos.primera.total, r.lista.map((x) => x.ficha)], ['2026-03', 3, 1, 2, [2]]);
});

test('sin la función de la base salen solo las métricas de las fichas', () => {
  const r = metricasDecision({ fichas: [], ahora }); assert.ok(r.deuda && r.sinPrecio && r.retencion); assert.equal(r.vacios, undefined);
  assert.equal(leerDetalle('123e4567'), null);
});

test('la función SQL es solo del servidor y no devuelve mails', async () => {
  const s = await readFile(new URL('../supabase/metricas_decision.sql', import.meta.url), 'utf8');
  assert.match(s, /security definer set search_path to ''/); assert.match(s, /revoke all on function .* from public, anon, authenticated;/); assert.match(s, /grant execute on function .* to service_role;/); assert.doesNotMatch(s, /email/i);
});
