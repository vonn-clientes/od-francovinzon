import test from 'node:test';
test('los módulos cargan', async () => {
  await import('./auth.js');
});
test('la secretaria entra a la agenda y no a caja', async () => {
  const { puedeEntrar } = await import('./auth.js');
  const assert = (await import('node:assert')).default;
  assert.equal(puedeEntrar('secretaria', 'agenda'), true);
  assert.equal(puedeEntrar('secretaria', 'caja'), false);
  assert.equal(puedeEntrar('admin', 'caja'), true);
  assert.equal(puedeEntrar('paciente', 'agenda'), false);
  assert.equal(puedeEntrar('secretaria', 'pacientes'), true);
  assert.equal(puedeEntrar('otro', 'agenda'), false);
  assert.equal(puedeEntrar('', 'agenda'), false);
  assert.equal(puedeEntrar(undefined, 'agenda'), false);
});
