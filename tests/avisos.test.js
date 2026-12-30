import test from 'node:test';
import assert from 'node:assert/strict';
import { createECDH, randomBytes } from 'node:crypto';
const { queAvisar, textoAviso, mandarAvisos, suscripcionValida } = await import('../lib/avisos.js');
const { contextoDe, limpiarMensajes, responder } = await import('../lib/asistentePersonal.js');
const { generateRequestDetails, generateVAPIDKeys } = await import('web-push');
const a = (h) => Date.parse(`2026-12-28T${h}:00-03:00`);
const celular = () => { const e = createECDH('prime256v1'); e.generateKeys(); return { endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: e.getPublicKey().toString('base64url'), auth: randomBytes(16).toString('base64url') } }; };

test('recordatorios: nunca de noche; víspera desde las 10 y media hora antes', () => {
  assert.deepEqual(queAvisar(a('06:30')), []); assert.deepEqual(queAvisar(a('22:05')), []);
  assert.deepEqual(queAvisar(a('07:30')).map((x) => x.tipo), ['hoy']);
  const [v, h] = queAvisar(a('10:05')); assert.equal(v.tipo, 'vispera'); assert.equal(new Date(v.desde).toISOString(), '2026-12-29T03:00:00.000Z'); assert.equal(v.hasta - v.desde, 864e5);
  assert.equal(h.desde, a('10:30')); assert.equal(h.hasta, a('10:50'));
});
test('texto del aviso: pide confirmar o cambiar y no dice el tratamiento', () => {
  const t = { inicio: '2026-12-29T13:00:00Z', titular: true, nombre: 'Juana', confirmado: false, motivo: 'Conducto' };
  const x = textoAviso(t, 'vispera'); assert.equal(x.titulo, 'Mañana a las 10:00'); assert.match(x.texto, /confirmar o cambiar/); assert.ok(!/conducto/i.test(JSON.stringify(x)));
  assert.match(textoAviso({ ...t, titular: false, nombre: 'Tomas Perez' }, 'vispera').texto, /^Tomas tiene turno/); assert.match(textoAviso({ ...t, confirmado: true }, 'vispera').texto, /Ya está confirmado/);
});
test('envía cifrado, borra celulares vencidos y no se corta si uno falla', async () => {
  const s = celular(), k = generateVAPIDKeys(), llamadas = [];
  const rpc = async (n, { p }) => { llamadas.push(p); if (p.accion === 'config') return { publica: k.publicKey, privada: k.privateKey, reloj: 'x' }; if (p.accion === 'tomar') return p.tipo === 'vispera' ? [{ turno: 't1', inicio: '2026-12-29T13:00:00Z', titular: true, nombre: 'Juana', celulares: [s, { ...s, endpoint: 'https://fcm.googleapis.com/viejo' }, { ...s, endpoint: 'https://fcm.googleapis.com/roto' }] }] : []; return { ok: true }; };
  const enviar = async (sub, datos, op) => { const d = await generateRequestDetails(sub, datos, op); assert.ok(!String(d.body).includes('Mañana')); if (sub.endpoint.includes('viejo')) throw Object.assign(new Error('x'), { statusCode: 410 }); if (sub.endpoint.includes('roto')) throw new Error('red'); };
  assert.deepEqual(await mandarAvisos(rpc, a('10:05'), enviar), { avisos: 1, enviados: 1, vencidos: 1, fallas: 1 });
  assert.ok(llamadas.some((p) => p.accion === 'sacar' && p.endpoint.includes('viejo')));
});
test('suscripción: solo servicios de avisos conocidos', () => {
  const s = celular(); assert.ok(suscripcionValida(s)); assert.equal(suscripcionValida({ ...s, endpoint: 'https://interno.local/x' }), null); assert.equal(suscripcionValida({ ...s, endpoint: 'https://push.apple.com.malo.com/x' }), null); assert.equal(suscripcionValida(null), null);
});
test('Lucía personal: recibe solo el resumen, sin trabajos, piezas, DNI, contacto ni plata', async () => {
  const boca = { historia: [{ fecha: '2026-03-20', trabajos: [{ nombre: 'Tratamiento de conducto', piezas: [36] }] }] }, control = { motivo: 'control', texto: 'control', desde: '2027-06-27', vencido: false };
  const r = { persona: { nombre: 'Juana' }, proximos: [{ fecha: '2027-01-05', hora: '10:00', motivo: 'Limpieza', tipo: 'turno', confirmado: false, id: 'ID-1', codigo: 'ABC' }], control, boca, resumen: { titulo: 'Seguimos cuidando tu sonrisa', texto: 'Tu próximo turno es el 5 de enero.', consejo: 'Cepillado.' }, consultorio: { abierto: false, horarios: { 1: [['08:00', '15:00']] } } };
  const c = contextoDe(r, { titular: true, ahora: a('12:00') }); assert.match(c, /Seguimos cuidando tu sonrisa/); assert.match(c, /05\/01\/2027 a las 10:00/); assert.ok(!/conducto|\b36\b|20\/03|27\/06|ID-1|ABC|\$|saldo|DNI/i.test(c));
  assert.match(contextoDe({ ...r, resumen: null, control: null, porVerificar: true }, { titular: true }), /no sabés cómo viene/);
  assert.deepEqual(limpiarMensajes([{ role: 'assistant', content: 'x' }, { role: 'system', content: 'hola' }]), [{ role: 'user', content: 'hola' }]); assert.deepEqual(limpiarMensajes([{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }]), []);
  const x = await responder({ contexto: c, mensajes: [{ role: 'user', content: 'hola' }], env: { ANTHROPIC_API_KEY: 'k' }, fetchImpl: async () => new Response(JSON.stringify({ content: [{ type: 'text', text: 'Te conviene **venir**. [[TURNO]]' }] })) }); assert.deepEqual(x, { texto: 'Te conviene venir.', boton: 'turno' });
});
test('aviso de prueba y turnos pegados: una sola notificación', async () => {
  const { avisoDePrueba } = await import('../lib/avisos.js'); const s = suscripcionValida(celular()), k = generateVAPIDKeys(), conf = { publica: k.publicKey, privada: k.privateKey, reloj: 'x' }; let salio = null;
  const rpc = async (n, { p }) => (p.accion === 'config' ? conf : p.accion === 'tomar' && p.tipo === 'vispera' ? [{ turno: 'b', inicio: '2026-12-29T15:30:00Z', nombre: 'Ana', titular: true, celulares: [celular()] }, { turno: 'a', inicio: '2026-12-29T15:00:00Z', nombre: 'Ana', titular: true, celulares: [celular()] }, { turno: 'c', inicio: '2026-12-29T18:00:00Z', nombre: 'Ana', titular: true, celulares: [celular()] }] : []);
  assert.deepEqual(await avisoDePrueba(rpc, s, async (sub, d, op) => { await generateRequestDetails(sub, d, op); salio = JSON.parse(d); }), { ok: true }); assert.match(salio.titulo, /funcionan/);
  assert.equal((await avisoDePrueba(rpc, s, async () => { throw Object.assign(new Error('x'), { statusCode: 410 }); })).ok, false);
  const horas = []; await mandarAvisos(rpc, a('10:05'), async (sub, d) => { horas.push(JSON.parse(d).titulo); });
  assert.ok(horas.filter((h) => /12:00/.test(h)).length <= 1); assert.ok(!horas.some((h) => /12:30/.test(h)));
});
test('media hora antes: amable, con la hora y sin el tratamiento; la opinión, solo de 11 a 14 y nunca repetida', async () => {
  const t = { inicio: '2026-12-29T13:00:00Z', titular: true, nombre: 'Juana', motivo: 'Conducto' }, x = textoAviso(t, 'hoy'); assert.match(x.titulo, /media hora/); assert.match(x.texto, /10:00.*cepillada.*esperamos/); assert.ok(!/conducto|sucio|olvid/i.test(JSON.stringify(x)));
  assert.match(textoAviso({ ...t, titular: false, nombre: 'Tomas Perez' }, 'hoy').titulo, /turno de Tomas$/);
  const { mandarOpiniones } = await import('../lib/avisos.js'), k = generateVAPIDKeys(), pedidos = [], salen = [];
  const rpc = async (n, { p }) => { pedidos.push([n, p]); return n === 'consultorio_avisos' ? { publica: k.publicKey, privada: k.privateKey, reloj: 'x' } : [{ nombre: 'Juana', titular: true, celulares: [celular()] }]; };
  assert.equal(await mandarOpiniones(rpc, a('10:05'), async () => {}), 0); assert.equal(pedidos.length, 0);
  assert.equal(await mandarOpiniones(rpc, a('11:05'), async (s, d) => { salen.push(JSON.parse(d)); }), 1); assert.equal(pedidos[0][1].desde, '2026-12-27T03:00:00.000Z'); assert.equal(salen[0].abrir, 'opinar'); assert.match(salen[0].texto, /Google/);
});
