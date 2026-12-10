import test from 'node:test';
import assert from 'node:assert';
test('los módulos cargan', async () => {
  await import('./turnos.js');
  await import('./espera.js');
});
test('ordena 9 antes que 10 en agenda y espera', async () => {
  const { ordenarTurnos } = await import('./turnos.js');
  const { ordenarEspera } = await import('./espera.js');
  const l = [{ hora: '10:00' }, { hora: '9:00' }, { hora: '9:30' }];
  assert.deepEqual(ordenarTurnos(l).map(x => x.hora), ['9:00', '9:30', '10:00']);
  assert.deepEqual(ordenarEspera(l).map(x => x.hora), ['9:00', '9:30', '10:00']);
});
test('horas faltantes o inválidas quedan al final y las válidas en orden', async () => {
  const { ordenarTurnos } = await import('./turnos.js');
  const { ordenarEspera } = await import('./espera.js');
  const l = [{ hora: null }, { hora: '10:00' }, { hora: '9.30' }, { hora: '09:00' }, { hora: '' }, { hora: '9:15' }, { hora: '9:00 hs' }];
  for (const f of [ordenarTurnos, ordenarEspera]) {
    const r = f(l).map(x => x.hora);
    assert.deepEqual(r.slice(0, 3), ['09:00', '9:15', '10:00']);
    assert.equal(r.length, 7);
  }
});
