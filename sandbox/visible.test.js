import test from 'node:test';
test('los módulos cargan', async () => {
  await import('./buscador.js');
  await import('./obrassociales.js');
});
