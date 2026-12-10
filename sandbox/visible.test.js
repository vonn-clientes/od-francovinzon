import test from 'node:test';
test('los módulos cargan', async () => {
  await import('./contacto.js');
});

test('el Instagram apunta al perfil correcto', async () => {
  const { INSTAGRAM } = await import('./contacto.js');
  const assert = (await import('node:assert')).strict;
  assert.equal(INSTAGRAM, 'https://www.instagram.com/od.francovinzon/');
});
