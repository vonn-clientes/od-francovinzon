import test from 'node:test';
test('los módulos cargan', async () => {
  await import('./semana.js');
});
test('la semana arranca el lunes', async () => {
  const { inicioSemana } = await import('./semana.js');
  const assert = (await import('node:assert')).default;
  assert.equal(inicioSemana('2026-12-06'), '2026-11-30'); // domingo
  assert.equal(inicioSemana('2026-12-07'), '2026-12-07'); // lunes
  assert.equal(inicioSemana('2026-12-12'), '2026-12-07'); // sábado
});
