import test from 'node:test';
test('los módulos cargan', async () => {
  await import('./validar.js');
  await import('./recordatorio-mail.js');
});
