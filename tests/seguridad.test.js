import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
Object.assign(process.env, { SUPABASE_URL: 'http://base.test', SUPABASE_SERVICE_KEY: 'x', GESTION_KEY: 'clave-de-prueba', ADMIN_KEY: 'admin-de-prueba' });
const { cerrarEstado, abrirEstado } = await import('../lib/turnosOnline.js');
const { firmarToken, verificarToken, secretoAutoficha, validarCambios } = await import('../lib/autoficha.js');
const { conFreno } = await import('../lib/frenoClaves.js');

const conFetch = async (f, hacer) => { const antes = globalThis.fetch; globalThis.fetch = f; try { return await hacer(); } finally { globalThis.fetch = antes; } };
const pedir = async (h, ip, key) => { let c = 200; await h({ headers: { 'x-forwarded-for': ip }, query: { key }, body: {} }, { status(x) { c = x; return this; }, json() { return this; } }); return c; };
const panel = conFreno(async (req, res) => (['clave-de-prueba', 'admin-de-prueba'].includes(req.query.key) ? res.status(200) : res.status(401)).json({}));

test('SESION_SECRETO: sin la variable (o corta) todo sigue igual; al cargarla se firma con ella', () => {
  const viejo = cerrarEstado({ t: 'sesion' });
  process.env.SESION_SECRETO = 'corta'; assert.equal(abrirEstado(viejo)?.t, 'sesion');
  process.env.SESION_SECRETO = 'x'.repeat(40);
  assert.equal(abrirEstado(viejo), null);
  const nuevo = cerrarEstado({ t: 'sesion' }), link = firmarToken({ fichaId: 'f', secreto: secretoAutoficha('una') });
  assert.equal(verificarToken(link, { secreto: secretoAutoficha('otra') }).ok, true); // cambiar la clave del panel ya no los rompe
  delete process.env.SESION_SECRETO; assert.equal(abrirEstado(nuevo), null);
});
test('freno de claves: corta a quien prueba muchas y nunca al consultorio', async () => {
  let n = 0; const base = async () => new Response(JSON.stringify(++n <= 30));
  await conFetch(base, async () => {
    for (let i = 0; i < 50; i++) assert.equal(await pedir(panel, '1.1.1.1', 'vieja'), 401);
    assert.equal(n, 1); // la misma clave equivocada cuenta una vez
    assert.equal(await pedir(panel, '1.1.1.1', 'clave-de-prueba'), 200);
    for (let i = 0; i < 60; i++) await pedir(panel, '1.1.1.1', `otra${i}`);
    assert.equal(await pedir(panel, '1.1.1.1', 'clave-de-prueba'), 200); // esa conexión ya entró bien
    n = 0; for (let i = 0; i < 31; i++) await pedir(panel, '2.2.2.2', `mala${i}`);
    assert.equal(await pedir(panel, '2.2.2.2', 'clave-de-prueba'), 401);
    assert.equal(await pedir(panel, '3.3.3.3', 'clave-de-prueba'), 200);
  });
  await conFetch(async () => { throw new Error('caída'); }, async () => {
    for (let i = 0; i < 40; i++) await pedir(panel, '4.4.4.4', `mala${i}`);
    assert.equal(await pedir(panel, '4.4.4.4', 'admin-de-prueba'), 200);
  });
});
test('datos que escribe el paciente: sin < > ni comillas; el consultorio y lo ya guardado no se tocan', () => {
  for (const v of ['Calle <b>1', 'Calle 1" x="y', 'a>b']) assert.ok(validarCambios({ domicilio: v }).errores.domicilio, v);
  assert.equal(validarCambios({ domicilio: "D'Angelo 12, 3º B" }).cambios.length, 1);
  assert.deepEqual(validarCambios({ domicilio: 'Quinta "La Paz"' }, { domicilio: 'Quinta "La Paz"' }), { cambios: [], errores: {} });
  assert.equal(validarCambios({ domicilio: 'Quinta "La Paz"' }, {}, { permitirBloqueados: true }).cambios.length, 1);
});
test('los paneles escapan también las comillas y "Ver la app" se sigue pudiendo mostrar en /admin', () => {
  for (const p of ['gestion', 'pacientes', 'admin']) assert.match(readFileSync(new URL(`../${p}/index.html`, import.meta.url), 'utf8'), /innerHTML\.replace\(\/"\/g, '&quot;'\)/);
  const { headers } = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url)));
  assert.deepEqual([...new Set(headers.flatMap((h) => h.headers).filter((h) => h.key === 'X-Frame-Options').map((h) => h.value))], ['SAMEORIGIN']);
});
