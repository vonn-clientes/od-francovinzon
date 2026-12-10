import test from 'node:test';
import assert from 'node:assert/strict';
test('los módulos cargan', async () => {
  await import('./asistencia.js');
});

test('asistencia: sin turnos da null (sin datos), no 0 ni NaN', async () => {
  const { asistencia } = await import('./asistencia.js');
  assert.equal(asistencia(0, 0), null);
  assert.equal(asistencia(3, 4), 75);
  assert.equal(asistencia(0, 4), 0);
});

test('asistencia: vino > total avisa y se topa en 100', async () => {
  const { asistencia } = await import('./asistencia.js');
  const orig = console.warn;
  let avisos = 0;
  console.warn = () => { avisos++; };
  try { assert.equal(asistencia(5, 4), 100); } finally { console.warn = orig; }
  assert.equal(avisos, 1);
});
