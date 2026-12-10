import test from 'node:test';
import assert from 'node:assert';
import { telefonoFicha } from './telefono.js';
test('formato 9999 99-9999', () => {
  assert.equal(telefonoFicha('1155551234'), '1155 55-1234');
  assert.equal(telefonoFicha('1155-551234'), '1155 55-1234');
  assert.equal(telefonoFicha('123'), '123');
});
