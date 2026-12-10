import test from 'node:test';
import assert from 'node:assert/strict';
test('los módulos cargan', async () => {
  await import('./semana.js');
});
test('la semana arranca el lunes', async () => {
  const { inicioSemana } = await import('./semana.js');
  assert.equal(inicioSemana('2026-12-10'), '2026-12-07'); // jueves
  assert.equal(inicioSemana('2026-12-13'), '2026-12-07'); // domingo
  assert.equal(inicioSemana('2026-12-07'), '2026-12-07'); // lunes
  assert.equal(inicioSemana('2026-12-12'), '2026-12-07'); // sábado
});
