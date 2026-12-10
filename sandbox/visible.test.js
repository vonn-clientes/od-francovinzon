import test from 'node:test';
import assert from 'node:assert';
test('los módulos cargan', async () => {
  await import('./turnos.js');
  await import('./espera.js');
});
test('ordena 9:00 antes que 10:00', async () => {
  const { ordenarTurnos } = await import('./turnos.js');
  const { ordenarEspera } = await import('./espera.js');
  const l = [{ hora: '10:00' }, { hora: '9:00' }, { hora: '9:30' }];
  assert.deepEqual(ordenarTurnos(l).map(x => x.hora), ['9:00', '9:30', '10:00']);
  assert.deepEqual(ordenarEspera(l).map(x => x.hora), ['9:00', '9:30', '10:00']);
});
