import test from 'node:test';
test('los módulos cargan', async () => {
  await import('./contacto.js');
});
