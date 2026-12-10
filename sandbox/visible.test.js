import test from 'node:test';
import assert from 'node:assert';
test('los módulos cargan', async () => {
  await import('./asistencia.js');
});

test('asistencia: sin turnos da 0 y nunca pasa de 100', async () => {
  const { asistencia } = await import('./asistencia.js');
  assert.equal(asistencia(0, 0), 0);
  assert.equal(asistencia(3, 0), 0);
  assert.equal(asistencia(5, 4), 100);
  assert.equal(asistencia(1, 2), 50);
  assert.equal(asistencia(4, 4), 100);
});
