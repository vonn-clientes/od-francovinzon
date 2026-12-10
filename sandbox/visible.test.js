import test from 'node:test';
test('los módulos cargan', async () => {
  await import('./paginas.js');
});
