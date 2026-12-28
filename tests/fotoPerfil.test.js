import test from 'node:test';
import assert from 'node:assert/strict';
import { nombreFoto, fotoValida } from '../lib/fotoPerfil.js';
test('el nombre del archivo es fijo por DNI y no lo muestra', () => {
  assert.equal(nombreFoto('30.111.222'), nombreFoto('30111222')); assert.ok(!nombreFoto('30111222').includes('30111222'));
  assert.notEqual(nombreFoto('30111222'), nombreFoto('30111223')); assert.equal(nombreFoto(''), ''); assert.equal(nombreFoto('../x'), '');
});
test('solo acepta JPEG de tamaño razonable', () => {
  const j = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(900)]).toString('base64');
  assert.ok(fotoValida(j)); assert.equal(fotoValida(Buffer.alloc(900).toString('base64')), null); assert.equal(fotoValida('<svg onload=x>'), null); assert.equal(fotoValida(j.repeat(700)), null);
});
