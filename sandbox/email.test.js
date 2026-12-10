import test from 'node:test';
import assert from 'node:assert/strict';
import { emailValido } from './validar.js';
import { puedeEnviarMail, mailParaEnviar } from './recordatorio-mail.js';

test('mails mal escritos no son válidos', () => {
  for (const m of ['juan@gmail', 'juan@', '@gmail.com', 'juan gmail.com', 'juan@gmail.', '', null, undefined]) {
    assert.equal(emailValido(m), false, String(m));
    assert.equal(puedeEnviarMail(m), false, String(m));
  }
});
test('mails bien escritos son válidos', () => {
  for (const m of ['juan@gmail.com', ' ana.perez@mail.com.ar ']) {
    assert.equal(emailValido(m), true, m);
    assert.equal(puedeEnviarMail(m), true, m);
  }
});
test('avisa sin la dirección cuando el mail es inválido y usa el mail sin espacios', () => {
  const avisos = [];
  assert.equal(puedeEnviarMail('juan@gmail', (m) => avisos.push(m)), false);
  assert.equal(avisos.length, 1);
  assert.ok(!avisos[0].includes('juan@gmail'));
  assert.equal(mailParaEnviar(' ana@mail.com ', (m) => avisos.push(m)), 'ana@mail.com');
  assert.equal(avisos.length, 1);
});
