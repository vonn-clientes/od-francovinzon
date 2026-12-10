import test from 'node:test';
import assert from 'node:assert';
test('los módulos cargan', async () => {
  await import('./telefono.js');
});
test('mostrarTelefono da formato 9999 99-9999', async () => {
  const { mostrarTelefono } = await import('./telefono.js');
  assert.equal(mostrarTelefono('1155551234'), '1155 55-1234');
  assert.equal(mostrarTelefono('1155-55 1234'), '1155 55-1234');
  assert.equal(mostrarTelefono('12345'), '12345');
});
test('formatearTelefono sigue devolviendo solo dígitos', async () => {
  const { formatearTelefono } = await import('./telefono.js');
  assert.equal(formatearTelefono('1155 55-1234'), '1155551234');
});
