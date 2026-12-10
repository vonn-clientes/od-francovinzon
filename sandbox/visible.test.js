import test from 'node:test';
test('los módulos cargan', async () => {
  await import('./validar.js');
  await import('./recordatorio-mail.js');
});

test('mails mal escritos se rechazan', async () => {
  const assert = (await import('node:assert')).default;
  const { emailValido } = await import('./validar.js');
  const { puedeEnviarMail } = await import('./recordatorio-mail.js');
  for (const f of [emailValido, puedeEnviarMail]) {
    assert.equal(f('juan@gmail'), false);
    assert.equal(f('@gmail.com'), false);
    assert.equal(f('juan@'), false);
    assert.equal(f(''), false);
    assert.equal(f('juan@ejemplo.com'), true);
  }
});

test('mail viejo inválido no bloquea el guardado y el recordatorio avisa', async () => {
  const assert = (await import('node:assert')).default;
  const { mailGuardable } = await import('./validar.js');
  const { avisoRecordatorio } = await import('./recordatorio-mail.js');
  assert.equal(mailGuardable('juan@gmail', 'juan@gmail'), true);
  assert.equal(mailGuardable('juan@gmail', 'juan@ejemplo.com'), false);
  assert.equal(mailGuardable('ana@ejemplo.com', 'juan@gmail'), true);
  const w = console.warn; console.warn = () => {};
  const a = avisoRecordatorio('P-1', 'juan@gmail');
  console.warn = w;
  assert.match(a, /P-1/);
  assert.ok(!a.includes('juan@gmail'));
  assert.equal(avisoRecordatorio('P-1', 'juan@ejemplo.com'), null);
});
