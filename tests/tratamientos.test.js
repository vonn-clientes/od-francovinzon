import test from 'node:test';
import assert from 'node:assert/strict';
import { aplicarAccion, fusionarFichas } from '../lib/fichaMotor.js';
import '../assets/tratamientos.js';

const ahora = '2026-12-21T13:00:00Z';
const base = () => ({ id: 'f', campos: {}, financiero: {}, movimientos: [{ id: 'm1', fila: 18, fecha: '1/12/2026', debe: '$100,00', haber: '$0,00' }], prestacionesObraSocial: [] });
const aplicar = (f, accion, body) => aplicarAccion(f, `tratamiento-${accion}`, body, { ahora }).ficha;

test('varios tratamientos a la vez: agregar, finalizar uno y agregar otro', () => {
  let f = aplicar(base(), 'agregar', { idRegistro: 'aaaaaaaa', nombre: 'ortodoncia', inicio: '2026-04-21' });
  f = aplicar(f, 'agregar', { idRegistro: 'bbbbbbbb', nombre: 'Implante', inicio: '2026-12-01' });
  f = aplicar(f, 'finalizar', { idRegistro: 'aaaaaaaa', fin: '2026-12-20' });
  f = aplicar(f, 'agregar', { idRegistro: 'cccccccc', nombre: 'Blanqueamiento', inicio: '2026-12-21' });
  assert.deepEqual(f.tratamientos[0], { id: 'aaaaaaaa', nombre: 'Ortodoncia', inicio: '2026-04-21', fin: '2026-12-20' });
  const s = globalThis.Tratamientos.separar(f.tratamientos);
  assert.deepEqual(s.activos.map((x) => x.nombre), ['Implante', 'Blanqueamiento']);
  assert.deepEqual(s.finalizados.map((x) => x.nombre), ['Ortodoncia']);
  assert.equal(f.financiero.saldo, '$100,00');
});
test('reintentar el mismo guardado no duplica', () => {
  const b = { idRegistro: 'aaaaaaaa', nombre: 'Ortodoncia', inicio: '2026-04-21' };
  assert.equal(aplicar(aplicar(base(), 'agregar', b), 'agregar', b).tratamientos.length, 1);
});
test('editar, reabrir y eliminar', () => {
  let f = aplicar(base(), 'agregar', { idRegistro: 'aaaaaaaa', nombre: 'Ortodoncia', inicio: '2026-04-21' });
  f = aplicar(f, 'finalizar', { idRegistro: 'aaaaaaaa', fin: '2026-12-20' });
  f = aplicar(f, 'editar', { idRegistro: 'aaaaaaaa', nombre: 'Brackets', inicio: '2026-05-01', fin: '2026-12-10' });
  assert.equal(f.tratamientos[0].fin, '2026-12-10');
  f = aplicar(f, 'reabrir', { idRegistro: 'aaaaaaaa' });
  assert.equal(f.tratamientos[0].fin, '');
  assert.equal(aplicar(f, 'eliminar', { idRegistro: 'aaaaaaaa' }).tratamientos.length, 0);
});
test('valida nombre y fechas', () => {
  const alta = (x) => () => aplicar(base(), 'agregar', { idRegistro: 'aaaaaaaa', nombre: 'Ortodoncia', inicio: '2026-12-01', ...x });
  assert.throws(alta({ nombre: ' ' }), /nombre/);
  assert.throws(alta({ inicio: '' }), /Revisá/);
  assert.throws(alta({ inicio: '2026-02-30' }), /Revisá/);
  assert.throws(alta({ inicio: '2026-12-22' }), /futura/);
  assert.throws(() => aplicar(alta({})(), 'finalizar', { idRegistro: 'aaaaaaaa', fin: '2026-11-30' }), /anterior/);
  assert.throws(() => aplicar(base(), 'finalizar', { idRegistro: 'zzz', fin: '2026-12-01' }), /no encontrado/);
});
test('otras acciones no pierden los tratamientos y fusionar conserva los de ambas fichas', () => {
  const a = aplicar(base(), 'agregar', { idRegistro: 'aaaaaaaa', nombre: 'Ortodoncia', inicio: '2026-04-21' });
  const b = aplicar({ ...base(), id: 'g' }, 'agregar', { idRegistro: 'bbbbbbbb', nombre: 'Implante', inicio: '2026-05-21' });
  assert.equal(aplicarAccion(a, 'movimiento-agregar', { fecha: '21/12/2026', debe: 5 }, { ahora }).ficha.tratamientos.length, 1);
  assert.deepEqual(fusionarFichas(a, b, {}, { ahora }).tratamientos.map((x) => x.id), ['aaaaaaaa', 'bbbbbbbb']);
  assert.equal('tratamientos' in fusionarFichas(base(), base(), {}, { ahora }), false);
});
test('duración en palabras', () => {
  const { duracion, haceCuanto } = globalThis.Tratamientos;
  assert.equal(duracion('2026-12-20', '2026-12-21'), '1 día');
  assert.equal(duracion('2026-11-22', '2026-12-21'), '29 días');
  assert.equal(duracion('2026-11-21', '2026-12-21'), '1 mes');
  assert.equal(duracion('2026-01-31', '2026-02-28'), '1 mes');
  assert.equal(duracion('2025-12-21', '2026-12-21'), '1 año');
  assert.equal(duracion('2024-10-05', '2026-12-21'), '2 años y 2 meses');
  assert.equal(duracion('2026-12-22', '2026-12-21'), null);
  assert.equal(haceCuanto('2026-12-21', '2026-12-21'), 'desde hoy');
  assert.equal(haceCuanto('2026-04-21', '2026-12-21'), 'hace 8 meses');
});
test('para este turno: última visita y lo pendiente, sin plata', () => {
  const { ultimaVisita } = globalThis.Tratamientos;
  const movs = [
    { fecha: '1/11/2026', fila: 18, tratamiento: 'Extracción de 48' },
    { fecha: '10/12/2026', fila: 19, tratamiento: 'tallado p perno 300000 total p.t cementar perno en 15' },
    { fecha: '15/12/2026', fila: 20, tratamiento: 'Entrega de dinero' },
    { fecha: '20/12/2026', fila: 21, tratamiento: 'Rest 36', anulado: true },
  ];
  const u = ultimaVisita(movs, '2026-12-21');
  assert.equal(u.fecha, '2026-12-10');
  assert.equal(u.hecho, 'Tallado p perno');
  assert.equal(u.pendiente, 'Cementar perno en 15');
  assert.equal(u.hace, 'hace 11 días');
  const v = ultimaVisita([{ fecha: '20/12/2026', tratamiento: 'Restauración estética en pieza 36', proximoTurno: 'Raspaje y alisado inferior' }], '2026-12-21');
  assert.deepEqual([v.hecho, v.pendiente], ['Restauración estética en pieza 36', 'Raspaje y alisado inferior']);
  assert.equal(ultimaVisita([{ fecha: '1/12/2026', tratamiento: 'Entrego' }], '2026-12-21'), null);
  const w = ultimaVisita([{ fecha: '1/12/2026', tratamiento: '16x22 niti sup, debe 100 dolares { el costo es 100000 }' }], '2026-12-21');
  assert.equal(w.hecho, '16x22 niti sup');
});
