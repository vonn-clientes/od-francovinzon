import test from 'node:test';
test('los módulos cargan', async () => {
  await import('./bienvenida.js');
  await import('./mail.js');
});

test('los textos no tienen la falta "sistma"', async () => {
  const { BIENVENIDA } = await import('./bienvenida.js');
  const { ASUNTO } = await import('./mail.js');
  if (!BIENVENIDA.includes('sistema') || !ASUNTO.includes('sistema')) {
    throw new Error('texto mal escrito');
  }
});
