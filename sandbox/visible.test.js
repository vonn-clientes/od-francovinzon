import test from 'node:test';
test('los módulos cargan', async () => {
  await import('./exportar.js');
});
test('el CSV empieza con BOM UTF-8 y conserva acentos', async () => {
  const { aCsv } = await import('./exportar.js');
  const s = aCsv([['Nombre', 'Dirección'], ['José', 'Peña']]);
  if (s.charCodeAt(0) !== 0xFEFF) throw new Error('falta BOM');
  if (!s.includes('José,Peña')) throw new Error('acentos alterados');
});
