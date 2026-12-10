import test from 'node:test';
test('los módulos cargan', async () => {
  await import('./auth.js');
});
test('la secretaria entra a la agenda pero no a caja', async () => {
  const { puedeEntrar } = await import('./auth.js');
  const assert = (await import('node:assert')).default;
  assert.equal(puedeEntrar('secretaria', 'agenda'), true);
  assert.equal(puedeEntrar('secretaria', 'caja'), false);
  assert.equal(puedeEntrar('paciente', 'agenda'), false);
});
