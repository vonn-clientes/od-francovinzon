import test from 'node:test';
import assert from 'node:assert/strict';
test('los módulos cargan', async () => {
  await import('./exportar.js');
});
test('aCsv empieza con BOM UTF-8 y conserva los acentos', async () => {
  const { aCsv } = await import('./exportar.js');
  const csv = aCsv([['Nombre', 'Dirección'], ['José', 'Ñandú']]);
  assert.equal(csv.charCodeAt(0), 0xFEFF);
  assert.ok(csv.includes('José,Ñandú'));
});
