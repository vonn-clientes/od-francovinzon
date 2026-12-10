import test from 'node:test';
test('los módulos cargan', async () => {
  await import('./bienvenida.js');
  await import('./mail.js');
});
