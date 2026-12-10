import test from 'node:test';
test('los módulos cargan', async () => {
  await import('./precios.js');
});
test('la consulta cuesta 18000', async () => {
  const { PRECIO_CONSULTA } = await import('./precios.js');
  if (PRECIO_CONSULTA !== 18000) throw new Error('precio de consulta desactualizado');
});
