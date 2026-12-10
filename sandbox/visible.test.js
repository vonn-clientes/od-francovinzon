import test from 'node:test';
test('los módulos cargan', async () => {
  await import('./turnos.js');
  await import('./espera.js');
});
