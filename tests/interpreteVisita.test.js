import test from 'node:test';
import assert from 'node:assert/strict';
import { aplicarAccion, trabajosVigentes } from '../lib/fichaMotor.js';
import { interpretarVisita, piezaValida, sinIdentidad, validar } from '../lib/interpreteVisita.js';

const completa = { listo: true, pregunta: '', motivo: 'Restauración estética en pieza 36', trabajos: [{ tipo: 'restauracion', piezas: [36], caras: ['oclusal'], detalle: '' }], costo: 80000, monedaCosto: 'ARS', pagoRespondido: true, pagos: [{ monto: 50000, moneda: 'ARS', forma: 'Efectivo' }], proximoTurno: '' };
const responde = (obj, extra = {}) => ({ ok: true, json: async () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(obj) }], ...extra }) });

test('piezas FDI: adultos y de leche', () => {
  for (const n of [11, 18, 48, 55, 85]) assert.equal(piezaValida(n), true);
  for (const n of [10, 19, 49, 56, 91, 160, 0]) assert.equal(piezaValida(n), false);
});
test('el nombre y el DNI del paciente no salen del sistema', () => {
  const t = sinIdentidad('A Juana Pérez DNI 11.222.333 le hice rest en 36, 80000', { nombre: 'Juana', apellido: 'Pérez', dni: '11222333' });
  assert.doesNotMatch(t, /juana|pérez|222/i);
  assert.match(t, /rest en 36, 80000/);
});
test('tapa el nombre sin importar tildes y no rompe palabras del oficio', () => {
  const p = { nombre: 'Fausto', apellido: 'Corona', dni: '11222333' };
  assert.equal(sinIdentidad('corona en 36, tr fausto 40', p), 'corona en 36, tr fausto 40');
  assert.doesNotMatch(sinIdentidad('Fausto Corona rest en 36', p), /fausto|corona/i);
  assert.doesNotMatch(sinIdentidad('PEREZ dni 11-222-333', { apellido: 'Pérez', dni: '11222333' }), /perez|222/i);
  assert.equal(sinIdentidad('tel 3442 123456 o 1112223334', p), 'tel [teléfono] o [teléfono]');
  assert.equal(sinIdentidad('80000 y 1.770.000', p), '80000 y 1.770.000');
});
test('una visita completa queda lista', () => {
  const { pagoRespondido, ...esperada } = completa;
  assert.deepEqual(validar(completa), esperada);
});
test('si falta un dato o el modelo duda, se vuelve a preguntar', () => {
  assert.match(validar({ ...completa, costo: null }).pregunta, /Cuánto/);
  assert.match(validar({ ...completa, pagos: [], pagoRespondido: false }).pregunta, /Pagó/);
  assert.match(validar({ ...completa, pagos: [{ monto: 5, moneda: 'ARS', forma: 'Sin dato' }] }).pregunta, /Cómo pagó/);
  assert.match(validar({ ...completa, trabajos: [{ ...completa.trabajos[0], piezas: [59] }] }).pregunta, /59 no existe/);
  assert.equal(validar({ ...completa, pregunta: '¿36 o 46?' }).listo, false);
  assert.equal(validar({ ...completa, pagos: [] }).listo, true);
  assert.equal(validar({ ...completa, costo: 0, pagos: [] }).listo, true);
  assert.equal(validar({ ...completa, costo: -5 }).listo, false);
});
test('llama a la API sin datos del paciente y reintenta si falla', async () => {
  const cuerpos = []; let n = 0;
  const r = await interpretarVisita({
    mensajes: [{ rol: 'usuario', texto: 'Juana rest est en 36' }, { rol: 'asistente', texto: '¿Cuánto sale?' }, { rol: 'usuario', texto: '80 mil, dejó 50 ef' }],
    pausa: 0, paciente: { nombre: 'Juana' }, env: { ANTHROPIC_API_KEY: 'k' },
    fetchImpl: async (u, i) => { cuerpos.push(JSON.parse(i.body)); n += 1; return n === 1 ? { ok: false, status: 529 } : responde(completa); },
  });
  assert.equal(r.visita.listo, true);
  assert.equal(cuerpos.length, 2);
  assert.doesNotMatch(JSON.stringify(cuerpos), /Juana/);
  assert.deepEqual(cuerpos[0].messages.map((m) => m.role), ['user', 'assistant', 'user']);
});
test('sin clave, clave rechazada o respuesta cortada: avisa sin romper', async () => {
  const mensajes = [{ rol: 'usuario', texto: 'x' }];
  assert.equal((await interpretarVisita({ mensajes, env: {} })).motivo, 'sin_clave');
  let n = 0;
  assert.equal((await interpretarVisita({ mensajes, env: { ANTHROPIC_API_KEY: 'k' }, fetchImpl: async () => { n += 1; return { ok: false, status: 401 }; } })).motivo, 'http_401');
  assert.equal(n, 1);
  assert.equal((await interpretarVisita({ mensajes, pausa: 0, env: { ANTHROPIC_API_KEY: 'k' }, fetchImpl: async () => responde({}, { stop_reason: 'max_tokens' }) })).motivo, 'incompleto');
});
const ahora = '2026-12-21T13:00:00Z';
const vacia = () => ({ id: 'f', campos: {}, financiero: {}, movimientos: [], prestacionesObraSocial: [] });
const visita = (x = {}) => ({ visitaId: 'a'.repeat(32), fecha: '21/12/2026', trabajos: [{ tipo: 'restauracion', piezas: [36, 99], caras: ['oclusal'], detalle: '' }], proximoTurno: 'Limpieza', movimientos: [{ tratamiento: 'Restauración estética en pieza 36', debe: 80000, haber: 50000, formaPago: 'Efectivo' }], ...x });
const guardar = (f, b) => aplicarAccion(f, 'visita-guardar', b, { ahora }).ficha;
test('guardar una visita: texto, trabajos, saldo, y reintentar no duplica', () => {
  const f = guardar(guardar(vacia(), visita()), visita());
  assert.equal(f.movimientos.length, 1);
  assert.equal(f.movimientos[0].tratamiento, 'Restauración estética en pieza 36');
  assert.deepEqual(trabajosVigentes(f.movimientos[0])[0].piezas, [36]);
  assert.equal(f.financiero.saldo, '$30.000,00');
});
test('dos formas de pago son dos movimientos; corregir después de un guardado dudoso reemplaza', () => {
  const dos = guardar(vacia(), visita({ movimientos: [{ tratamiento: 'Conducto en 26', debe: 80000, haber: 50000, formaPago: 'Efectivo' }, { tratamiento: 'Entrega de dinero', debe: 0, haber: 30000, formaPago: 'Transferencia (Aye)' }] }));
  assert.equal(dos.movimientos.length, 2);
  assert.notEqual(dos.movimientos[0].fila, dos.movimientos[1].fila);
  assert.equal(dos.financiero.saldo, '$0,00');
  const corregida = guardar(dos, visita({ movimientos: [{ tratamiento: 'Conducto en 27', debe: 100000, haber: 0 }] }));
  assert.equal(corregida.movimientos.length, 1);
  assert.equal(corregida.movimientos[0].id, dos.movimientos[0].id);
  assert.equal(corregida.financiero.saldo, '$100.000,00');
});
test('si la visita se anuló, reintentar avisa en vez de decir que guardó', () => {
  const f = guardar(vacia(), visita());
  const anulada = aplicarAccion(f, 'movimiento-anular', { idRegistro: f.movimientos[0].id }, { ahora }).ficha;
  assert.throws(() => guardar(anulada, visita()), /anuló/);
  assert.deepEqual(trabajosVigentes(anulada.movimientos[0]), []);
});
test('editar solo la plata conserva los trabajos; cambiar el motivo a mano los descarta', () => {
  const m = guardar(vacia(), visita()).movimientos[0], editar = (tratamiento) => aplicarAccion({ ...vacia(), movimientos: [m] }, 'movimiento-editar', { idRegistro: m.id, fecha: m.fecha, tratamiento, debe: 1, haber: 0 }, { ahora }).ficha.movimientos[0];
  assert.equal(editar(m.tratamiento).tratamiento, m.tratamiento);
  assert.equal(trabajosVigentes(editar(m.tratamiento)).length, 1);
  assert.equal(trabajosVigentes(editar('Extracción de 46')).length, 0);
});
