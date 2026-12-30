import test from 'node:test';
import assert from 'node:assert/strict';
import { estadisticasTratamientos } from '../lib/estadisticasTratamientos.js';
import { lugaresDelMes } from '../lib/ocupacion.js';
import { diasSinPagar } from '../lib/cuentaSaldo.js';
import { ordenarMovimientosConSaldo, generarPdfFicha } from '../lib/pdfExport.js';
import { analizarPeriodo } from '../lib/campanasAnalisis.js';

const hoy = '2026-12-30';
const mov = (fecha, tratamiento, debe = '', haber = '', x = {}) => ({ fecha, tratamiento, debe, haber, ...x });
const est = (movimientos, conTurno) => estadisticasTratamientos([{ id: 'a', archivo: 'A', movimientos }], hoy, conTurno);

test('bloquear un día saca solo los lugares que ese día se atendían', () => {
  const base = { anio: 2027, mes: 1, slotMinutes: 30, schedule: { 3: [['08:00', '15:00']], 2: [['08:00', '12:00'], ['15:00', '19:00']] } };
  const total = lugaresDelMes(base);
  const con = (inicio, fin) => total - lugaresDelMes({ ...base, bloqueos: [{ inicio, fin }] });
  assert.equal(con('2027-01-13T00:00:00-03:00', '2027-01-14T00:00:00-03:00'), 14);
  assert.equal(con('2027-01-12T11:00:00-03:00', '2027-01-12T16:00:00-03:00'), 4); // el corte del mediodía no cuenta
  assert.equal(con('2027-01-17T00:00:00-03:00', '2027-01-18T00:00:00-03:00'), 0); // domingo
});

test('"a quién llamar" no incluye a quien ya tiene turno', () => {
  const m = [mov('01/10/2026', 'Conducto 36')];
  assert.equal(est(m).conductosAbiertosTotal, 1);
  assert.equal(est(m, new Set(['a'])).conductosAbiertosTotal, 0);
  const orto = [mov('01/06/2026', 'Ajuste de ortodoncia, arco 16')];
  assert.equal(est(orto).ortodoncia.enRiesgo, 1);
  assert.equal(est(orto, new Set(['a'])).ortodoncia.enRiesgo, 0);
});

test('un conducto se cierra solo con un trabajo en esa pieza', () => {
  const abierto = (otro) => est([mov('01/10/2026', 'Conducto 36'), mov('20/10/2026', otro)]).conductosAbiertosTotal;
  assert.equal(abierto('Restauración 14'), 1);
  assert.equal(abierto('Restauración 36'), 0);
  assert.equal(abierto('Restauración'), 0);
});

test('pagar la deuda de papel no infla lo cobrado de los trabajos del mes', () => {
  const p = (movs) => est(movs).pagos;
  const solo = p([mov('10/12/2026', 'Consulta', '$20.000,00', '$10.000,00'), mov('15/12/2026', 'Pago de saldo anterior', '$110.000,00', '$110.000,00', { saldoAnterior: true })]);
  assert.equal(solo.porcentajePorMes.at(-1), 50);
  assert.equal(solo.cobradoPorMes.at(-1), 120000, 'la plata entró igual');
  // Visita con trabajo y deuda vieja: el pago va todo en la fila del trabajo.
  const junto = p([mov('15/12/2026', 'Consulta', '$20.000,00', '$70.000,00'), mov('15/12/2026', 'Saldo anterior', '$50.000,00', '', { saldoAnterior: true })]);
  assert.equal(junto.porcentajePorMes.at(-1), 100);
});

test('el mes pasado se compara hasta el mismo día', () => {
  const e = estadisticasTratamientos([{ id: 'a', movimientos: [mov('05/11/2026', 'Consulta', '$10.000,00', '$10.000,00'), mov('25/11/2026', 'Consulta', '$10.000,00', '$10.000,00')] }], '2026-12-10');
  assert.deepEqual(e.mesAnteriorHastaHoy, { pacientes: 1, cobrado: 10000, porcentaje: 100 });
});

test('días sin pagar: se cuentan hasta hoy, desde el último pago', () => {
  assert.equal(diasSinPagar([mov('01/12/2026', 'x', '$100,00', '$50,00'), mov('20/12/2026', 'y', '$100,00')], hoy), 29);
  assert.equal(diasSinPagar([mov('20/12/2026', 'y', '$100,00'), mov('25/12/2026', 'z', '', '$10,00', { anulado: true })], hoy), 10);
  assert.equal(diasSinPagar([], hoy), null);
});

test('PDF: pesos y dólares no se suman', async () => {
  const movs = [mov('01/12/2026', 'Implante', '$800,00', '$300,00', { monedaDebe: 'USD', monedaHaber: 'USD' }), mov('02/12/2026', 'Consulta', '$20.000,00', '')];
  const r = ordenarMovimientosConSaldo(movs);
  assert.equal(r[0].debe, 'US$ 800,00');
  assert.equal(r[1].saldo, '$20.000,00 · US$ 500,00');
  assert.equal(ordenarMovimientosConSaldo([mov('02/12/2026', 'Consulta', '$20.000,00', '$25.000,00')])[0].saldo, 'A favor $5.000,00');
  const pdf = await generarPdfFicha({ campos: { nombre: 'A' }, financiero: { total: '$1', pagado: '$1', saldo: '$1' }, movimientos: movs, mostrarFormaPago: true });
  assert.ok(pdf.length > 500);
});

test('campañas: un paciente viejo que volvió durante la campaña es recurrente', () => {
  const en = (f) => Date.parse(`${f}T12:00:00-03:00`);
  const registros = [{ dni: '30111222', telefono: '5493442000000', nombre: 'Ana Paz', motivo: '', creado: en('2026-12-05'), inicio: en('2026-12-10') }];
  const con = (primeraVisita) => analizarPeriodo({ registros, padron: [{ dni: '30111222', nombre: 'Ana Paz', ficha: true, primeraVisita, ultimaVisita: en('2026-12-10') }], desde: '2026-12-01', hasta: '2026-12-30' });
  assert.equal(con(en('2025-03-01')).recurrentes, 1);
  assert.equal(con(en('2026-12-10')).conFichaSinFechaClara, 1, 'sin visita anterior cargada sigue en duda');
});
