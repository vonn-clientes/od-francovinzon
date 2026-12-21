import test from 'node:test';
import assert from 'node:assert/strict';
import { aplicarAccion } from '../lib/fichaMotor.js';
import { interpretarVisita, piezaValida, sinIdentidad, validar } from '../lib/interpreteVisita.js';

const completa = { listo: true, pregunta: '', motivo: 'Restauración estética en pieza 36', trabajos: [{ tipo: 'restauracion', piezas: [36], caras: ['oclusal'], detalle: '' }], costo: 80000, monedaCosto: 'ARS', pago: 50000, monedaPago: 'ARS', formaPago: 'Efectivo', proximoTurno: '' };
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
test('una visita completa queda lista', () => {
  assert.deepEqual({ ...validar(completa) }, { ...completa });
});
test('aunque el modelo diga listo, si falta un dato se vuelve a preguntar', () => {
  assert.match(validar({ ...completa, costo: null }).pregunta, /Cuánto/);
  assert.match(validar({ ...completa, pago: null }).pregunta, /Pagó/);
  assert.match(validar({ ...completa, formaPago: '' }).pregunta, /Cómo pagó/);
  assert.match(validar({ ...completa, trabajos: [{ ...completa.trabajos[0], piezas: [59] }] }).pregunta, /59 no existe/);
  assert.equal(validar({ ...completa, pago: 0, formaPago: '' }).listo, true);
  assert.equal(validar({ ...completa, costo: -5 }).listo, false);
});
test('llama a la API sin datos del paciente y reintenta si falla', async () => {
  const cuerpos = []; let n = 0;
  const r = await interpretarVisita({
    mensajes: [{ rol: 'usuario', texto: 'Juana rest est en 36' }, { rol: 'asistente', texto: '¿Cuánto sale?' }, { rol: 'usuario', texto: '80 mil, dejó 50 ef' }],
    paciente: { nombre: 'Juana' }, env: { ANTHROPIC_API_KEY: 'k' },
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
  assert.equal((await interpretarVisita({ mensajes, env: { ANTHROPIC_API_KEY: 'k' }, fetchImpl: async () => responde({}, { stop_reason: 'max_tokens' }) })).motivo, 'incompleto');
});
test('guardar la visita: conserva el texto, los trabajos y no duplica al reintentar', () => {
  const f = { id: 'f', campos: {}, financiero: {}, movimientos: [], prestacionesObraSocial: [] }, ahora = '2026-12-21T13:00:00Z';
  const b = { idNuevo: 'a'.repeat(32), fecha: '21/12/2026', tratamiento: 'Restauración estética en pieza 36', debe: 80000, haber: 50000, formaPago: 'Efectivo', trabajos: [{ tipo: 'restauracion', piezas: [36, 99], caras: ['oclusal'], detalle: '' }], proximoTurno: 'Limpieza' };
  const una = aplicarAccion(f, 'movimiento-agregar', b, { ahora }).ficha, dos = aplicarAccion(una, 'movimiento-agregar', b, { ahora }).ficha;
  assert.equal(dos.movimientos.length, 1);
  const m = dos.movimientos[0];
  assert.equal(m.tratamiento, 'Restauración estética en pieza 36');
  assert.deepEqual(m.trabajos[0].piezas, [36]);
  assert.equal(m.proximoTurno, 'Limpieza');
  assert.equal(dos.financiero.saldo, '$30.000,00');
  const e = aplicarAccion(dos, 'movimiento-editar', { idRegistro: m.id, fecha: m.fecha, tratamiento: 'otro texto', debe: 1, haber: 0 }, { ahora }).ficha.movimientos[0];
  assert.equal(e.trabajos.length, 1);
});
