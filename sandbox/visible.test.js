import test from 'node:test';
test('los módulos cargan', async () => {
  await import('./cobros.js');
  await import('./sena.js');
});
