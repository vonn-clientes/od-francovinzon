// Cuenta del paciente. Todo lo que se muestra viene de /api/cuenta (lib/cuentas.js), que decide qué se puede ver.
(() => {
  const $ = (id) => document.getElementById(id);
  const app = $('app'), dlg = $('dlg'), nav = $('nav');
  const WA = 'https://wa.me/5403442457764';
  // Crea elementos sin innerHTML: los nombres y textos nunca se interpretan como HTML.
  function h(tag, props = {}, ...hijos) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k === 'on') Object.entries(v).forEach(([a, f]) => e.addEventListener(a, f)); else if (k in e && k !== 'list' && typeof v !== 'string') e[k] = v; else e.setAttribute(k === 'cls' ? 'class' : k, v === true ? '' : v); }
    hijos.flat(Infinity).forEach((x) => { if (x != null && x !== false) e.append(x); }); return e;
  }
  const pintar = (...x) => { app.replaceChildren(...x.flat(Infinity).filter(Boolean)); window.scrollTo(0, 0); };
  async function pedir(accion, datos = {}) {
    try {
      const r = await fetch('/api/cuenta', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion, ...datos }) });
      if (r.status === 413) return { ok: false, message: 'La foto es muy pesada. Probá con otra.' };
      return await r.json();
    } catch { return { ok: false, message: 'No hay conexión. Probá de nuevo.' }; }
  }
  const aviso = (r, ok) => h('div', { cls: `aviso${ok ? ' ok' : ''}`, role: 'alert' }, r.message || 'Algo falló. Probá de nuevo.', r.whatsapp ? [' ', h('a', { href: WA, target: '_blank', rel: 'noopener' }, 'Escribir por WhatsApp')] : null);
  const campo = (label, props, ayuda) => h('label', { cls: `campo${props.corto ? ' corto' : ''}` }, h('span', {}, label), h('input', { ...props, corto: null }), ayuda && h('small', {}, ayuda));

  // Formulario con aviso y botón que se bloquea mientras espera.
  function formulario(campos, boton, enviar) {
    const zona = h('div'); const b = h('button', { cls: 'btn ancho', type: 'submit' }, boton);
    const f = h('form', { novalidate: true, on: { submit: async (e) => {
      e.preventDefault(); if (b.disabled) return; b.disabled = true; const antes = b.textContent; b.textContent = 'Un momento…'; zona.replaceChildren();
      const r = await enviar(Object.fromEntries(new FormData(f)));
      b.disabled = false; b.textContent = antes;
      if (r) { zona.replaceChildren(aviso(r, r.ok)); if (r.campo && f.elements[r.campo]) f.elements[r.campo].focus(); }
    } } }, zona, campos, b);
    return f;
  }
  const puerta = (titulo, bajada, ...x) => { nav.hidden = true; $('salir').hidden = true; pintar(h('div', { cls: 'puerta' }, h('h1', {}, titulo), bajada && h('p', { cls: 'bajada' }, bajada), ...x)); };

  // ---------- Entrar ----------
  function entrar(msg) {
    puerta('Tu consultorio', 'Tus turnos, tu boca y tus datos, en un solo lugar.', msg,
      formulario([campo('Correo', { name: 'email', type: 'email', autocomplete: 'email', inputmode: 'email' }), campo('Contraseña', { name: 'clave', type: 'password', autocomplete: 'current-password' })], 'Entrar', async (d) => { const r = await pedir('ingresar', d); if (r.ok) { inicio(); return null; } return r; }),
      h('button', { cls: 'txt', on: { click: olvide } }, 'Olvidé mi contraseña'),
      h('div', { style: 'border-top:1px solid var(--line);margin:18px 0 22px' }),
      h('button', { cls: 'btn linea ancho', on: { click: () => crear() } }, 'Crear mi cuenta'));
  }
  function olvide() {
    puerta('Recuperá tu cuenta', 'Te mandamos un link a tu correo para crear una contraseña nueva.',
      formulario([campo('Correo', { name: 'email', type: 'email', autocomplete: 'email', inputmode: 'email' })], 'Mandar el link', (d) => pedir('recuperar', d)),
      h('button', { cls: 'txt', on: { click: () => entrar() } }, 'Volver'));
  }
  function claveNueva(t) {
    puerta('Creá una contraseña nueva', 'Al guardarla se cierran las sesiones abiertas en otros teléfonos.',
      formulario([campo('Contraseña nueva', { name: 'clave', type: 'password', autocomplete: 'new-password' }, 'Al menos 8 caracteres.')], 'Guardar y entrar', async (d) => { const r = await pedir('nueva-clave', { t, clave: d.clave }); if (r.ok) { inicio(); return null; } return r; }),
      h('button', { cls: 'txt', on: { click: olvide } }, 'Pedir otro link'));
  }

  // ---------- Crear cuenta ----------
  function crear(codigo) {
    if (codigo) {
      const ir = async (para, b) => { b.disabled = true; const r = await pedir('identificar', { codigo, para }); if (r.ok) pasoFoto(r.token, para === 'otro' ? 'El frente de tu DNI, el de la persona adulta que va a manejar la cuenta.' : null, para === 'otro' ? r.quien : null); else porDni(aviso(r)); };
      puerta('Creá tu cuenta', 'Para ver, cambiar o cancelar tus turnos cuando quieras.', h('p', { style: 'font-weight:600;margin-bottom:10px' }, '¿Para quién es el turno que sacaste?'),
        h('div', { cls: 'opciones' }, h('button', { cls: 'opcion', on: { click: (e) => ir('yo', e.currentTarget) } }, 'Para mí'), h('button', { cls: 'opcion', on: { click: (e) => ir('otro', e.currentTarget) } }, 'Para mi hijo o alguien a cargo', h('small', {}, 'La cuenta queda a tu nombre y después lo agregás.'))),
        h('button', { cls: 'txt', on: { click: () => entrar() } }, 'Ya tengo cuenta'));
      return;
    }
    porDni();
  }
  function porDni(msg) {
    puerta('Creá tu cuenta', 'Primero, dos datos para encontrarte.', msg,
      formulario([campo('DNI', { name: 'dni', inputmode: 'numeric', autocomplete: 'off', maxlength: '11' }), campo('Últimos 4 del celular', { name: 'ult4', inputmode: 'numeric', autocomplete: 'off', maxlength: '4', corto: true })], 'Seguir', async (d) => { const r = await pedir('identificar', d); if (r.ok) { pasoFoto(r.token); return null; } return r; }),
      h('button', { cls: 'txt', on: { click: () => entrar() } }, 'Ya tengo cuenta'));
  }

  // La foto se achica en el teléfono antes de mandarla y no se guarda en ningún lado.
  async function achicar(archivo) {
    const url = URL.createObjectURL(archivo);
    try {
      const img = await new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = mal; i.src = url; });
      const k = Math.min(1, 1700 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.86);
    } finally { URL.revokeObjectURL(url); }
  }
  function cajaDni(mandar, nota = 'Leemos los datos para confirmar que sos vos. La foto no se guarda.') {
    const zona = h('div'); const inp = h('input', { type: 'file', accept: 'image/*', 'aria-label': 'Sacar foto del frente del DNI' });
    const icono = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); icono.setAttribute('viewBox', '0 0 24 24'); icono.setAttribute('width', '34'); icono.setAttribute('height', '34'); icono.innerHTML = '<g fill="none" stroke="#1E3A5F" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l1.6-2.5h6.800L17 8h3v11H4z"/><circle cx="12" cy="13.2" r="3.4"/></g>';
    const caja = h('label', { cls: 'dni' }, h('div', {}, icono, h('b', {}, 'Sacale una foto al frente'), 'con buena luz y sin reflejos'), inp);
    inp.addEventListener('change', async () => {
      const a = inp.files[0]; if (!a) return; zona.replaceChildren(); let d;
      try { d = await achicar(a); } catch { zona.replaceChildren(aviso({ message: 'Esa foto no se pudo abrir. Probá sacando otra.' })); return; }
      const v = h('img', { src: d, alt: '' }); caja.append(v); caja.classList.add('leyendo'); inp.disabled = true;
      const r = await mandar(d.split(',')[1]);
      caja.classList.remove('leyendo'); v.remove(); inp.disabled = false; inp.value = '';
      if (r) zona.replaceChildren(aviso(r));
    });
    return h('div', {}, zona, caja, h('p', { cls: 'privado' }, nota));
  }
  function pasoFoto(token, texto, hijo) {
    const sigue = (r) => {
      if (r.pide === 'ult4') return pasoUlt4(r.token, sigue), null;
      if (r.existe) { entrar(aviso({ message: `Ya tenés una cuenta con ${r.email}. Entrá con ese correo.` }, true)); return null; }
      if (r.reiniciar) { porDni(aviso(r)); return null; }
      if (!r.ok) return r;
      pasoCorreo(r, hijo); return null;
    };
    puerta('Ahora, tu DNI', texto || 'El frente, donde está tu foto.', cajaDni(async (imagen) => sigue(await pedir('foto', { token, imagen }))), h('button', { cls: 'txt', on: { click: () => entrar() } }, 'Volver'));
  }
  function pasoUlt4(token, sigue) {
    puerta('Una confirmación más', 'Ya sos paciente. Decinos los últimos 4 números del celular que tiene el consultorio.',
      formulario([campo('Últimos 4 del celular', { name: 'ult4', inputmode: 'numeric', maxlength: '4', autocomplete: 'off', corto: true })], 'Seguir', async (d) => sigue(await pedir('foto-ult4', { token, ult4: d.ult4 }))));
  }
  function pasoCorreo(r, hijo) {
    puerta(`Listo, ${r.nombre}`, 'Elegí con qué correo y contraseña vas a entrar.',
      formulario([campo('Correo', { name: 'email', type: 'email', autocomplete: 'email', inputmode: 'email' }), campo('Contraseña', { name: 'clave', type: 'password', autocomplete: 'new-password' }, 'Al menos 8 caracteres.')], 'Crear mi cuenta', async (d) => {
        const x = await pedir('crear', { ...d, token: r.token });
        if (x.ok) { await inicio(); if (hijo) agregar(hijo); return null; }
        if (x.existe) { entrar(aviso(x, true)); return null; } if (x.reiniciar) { porDni(aviso(x)); return null; }
        return x;
      }));
  }

  // ---------- Adentro ----------
  let yo = null, sel = 'yo', datos = null, vista = 'inicio'; const guardados = new Map();
  const VISTAS = [['inicio', 'Inicio'], ['boca', 'Mi boca'], ['turnos', 'Turnos'], ['cuenta', 'Cuenta']];
  const fecha = (iso, op) => new Intl.DateTimeFormat('es-AR', { timeZone: 'UTC', ...op }).format(new Date(`${iso}T12:00:00Z`)).replace(',', '');
  const larga = (iso) => fecha(iso, { weekday: 'long', day: 'numeric', month: 'long' }); const corta = (iso) => fecha(iso, { day: 'numeric', month: 'short', year: 'numeric' }).replace(/ de /g, ' ');

  async function inicio() {
    const r = await pedir('yo');
    if (r.pausada) return puerta('Todavía no está disponible', 'Muy pronto vas a poder manejar tus turnos desde acá.', h('a', { cls: 'btn', href: WA }, 'Escribir por WhatsApp'));
    if (!r.ok) return r.sesion === false ? entrar() : entrar(aviso(r));
    yo = r; $('salir').hidden = false; nav.hidden = false;
    nav.replaceChildren(...VISTAS.map(([v, t]) => h('button', { type: 'button', 'data-v': v, on: { click: () => { vista = v; dibujar(); } } }, t)));
    if (!yo.personas.some((p) => p.id === sel)) sel = 'yo';
    await cargar();
  }
  async function cargar(fresca) {
    const id = sel;
    if (fresca) guardados.delete(id);
    datos = guardados.get(id) || null; dibujar(); if (datos) return;
    const r = await pedir('persona', { id }); if (r.sesion === false) return entrar(aviso(r));
    if (sel !== id) return;
    datos = r; if (r.ok) guardados.set(id, r); dibujar();
  }
  const esYo = () => sel === 'yo'; const persona = () => yo.personas.find((p) => p.id === sel);
  const irASacar = () => { location.href = `/turnos/?cuenta=1&p=${encodeURIComponent(sel)}`; };
  const botonSacar = (t = 'Sacar un turno') => (datos.online ? h('button', { cls: 'btn oro sacar', on: { click: irASacar } }, t) : h('a', { cls: 'btn oro sacar', href: WA, target: '_blank', rel: 'noopener' }, 'Pedir turno por WhatsApp'));

  function dibujar() {
    nav.querySelectorAll('button').forEach((b) => { if (b.dataset.v === vista) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    const cab = h('div', { cls: 'saludo' }, h('h1', {}, vista === 'inicio' ? `Hola, ${yo.nombre}` : vista === 'boca' ? (esYo() ? 'Mi boca' : `La boca de ${persona().nombre}`) : vista === 'turnos' ? 'Turnos' : 'Mi cuenta'), vista !== 'cuenta' && gente());
    if (vista === 'cuenta') return pintar(cab, verCuenta());
    if (!datos) return pintar(cab, h('div', { cls: 'carga', role: 'status', 'aria-label': 'Cargando' }));
    if (!datos.ok) return pintar(cab, aviso(datos), h('button', { cls: 'btn linea', on: { click: () => cargar(true) } }, 'Probar de nuevo'));
    pintar(cab, { inicio: verInicio, boca: verBoca, turnos: verTurnos }[vista]());
  }
  function gente() {
    return h('div', { cls: 'gente', role: 'group', 'aria-label': 'Elegir persona' }, yo.personas.map((p) => h('button', { type: 'button', 'aria-pressed': String(p.id === sel), on: { click: () => { if (sel !== p.id) { sel = p.id; cargar(); } } } }, h('i', { 'aria-hidden': 'true' }, p.nombre[0]), p.id === 'yo' ? 'Yo' : p.nombre)),
      h('button', { cls: 'mas', type: 'button', on: { click: () => agregar() } }, yo.personas.length > 1 ? 'Agregar' : 'Agregar a un hijo'));
  }
  const cambiar = (t) => `/turno/?eventId=${encodeURIComponent(t.id)}&cuenta=1`;
  function tarjeta(t) {
    return h('div', { cls: 'proximo' }, h('p', {}, esYo() ? 'Tu próximo turno' : `Próximo turno de ${persona().nombre}`), h('div', { cls: 'dia' }, larga(t.fecha)), h('div', { cls: 'hora' }, t.hora), h('p', {}, `${t.motivo} · Ameghino 410`), t.tipo === 'sobreturno' && h('p', {}, 'Es un sobreturno: puede que esperes un rato.'),
      h('div', { cls: 'acciones' }, h('button', { cls: 'btn oro', type: 'button', on: { click: () => window.GuardarTurno.abrir(t) } }, 'Guardar'), t.puedeCambiar ? h('a', { cls: 'btn linea', href: cambiar(t) }, 'Cambiar o cancelar') : h('a', { cls: 'btn linea', href: WA, target: '_blank', rel: 'noopener' }, 'Avisar por WhatsApp')));
  }
  const fila = (t, link) => h('div', { cls: 'otro' }, h('div', {}, h('b', {}, `${larga(t.fecha)}, ${t.hora}`), h('span', {}, t.motivo)), link && t.puedeCambiar && h('a', { href: cambiar(t) }, 'Cambiar'));
  function verInicio() {
    const [t, ...resto] = datos.proximos, c = datos.control, quien = esYo() ? 'Te toca' : `A ${persona().nombre} le toca`;
    const izq = h('section', {}, t ? tarjeta(t) : h('div', { cls: 'vacio' }, h('h3', {}, c?.vencido ? `${quien} un ${c.texto}` : 'No hay turnos pendientes'), h('p', {}, c ? (c.vencido ? 'Ya pasó el tiempo recomendado desde la última visita.' : `El próximo ${c.texto} sería a partir del ${corta(c.desde)}.`) : 'Cuando saques uno, lo vas a ver acá.')), resto.map((x) => fila(x, true)), botonSacar(t ? 'Sacar otro turno' : undefined));
    const h0 = datos.boca?.historia || [];
    const der = h0.length ? h('section', {}, h('h2', {}, 'Lo último que hicimos'), hechos(h0.slice(0, 3)), h('button', { cls: 'txt', on: { click: () => { vista = 'boca'; dibujar(); } } }, 'Ver toda la boca')) : null;
    return h('div', { cls: `cuerpo${der ? ' dos' : ''}` }, izq, der);
  }
  const hechos = (l) => h('ul', { cls: 'hechos' }, l.map((d) => h('li', {}, h('time', { datetime: d.fecha }, corta(d.fecha)), h('div', {}, d.trabajos.map((t) => [h('b', {}, t.nombre), t.piezas.length ? h('span', {}, dondeEsta(t.piezas)) : null])))));
  // "36" no le dice nada a un paciente: se traduce a dónde está.
  function dondeEsta(ps) {
    const uno = (p) => { const c = Math.floor(p / 10), n = p % 10, leche = c > 4; const q = leche ? c - 4 : c; const tipo = leche ? (n >= 4 ? 'muela de leche' : n === 3 ? 'colmillo de leche' : 'diente de leche') : n === 8 ? 'muela de juicio' : n >= 6 ? 'muela' : n >= 4 ? 'premolar' : n === 3 ? 'colmillo' : 'diente de adelante'; return `${tipo} de ${q <= 2 ? 'arriba' : 'abajo'}, ${q === 1 || q === 4 ? 'derecha' : 'izquierda'}`; };
    return [...new Set(ps.map(uno))].slice(0, 4).join(' · ');
  }
  let leche = null;
  function verBoca() {
    if (!datos.boca) return h('div', { cls: 'vacio' }, h('h3', {}, 'Todavía no hay nada para mostrar'), h('p', {}, 'Después de la primera visita vas a ver acá lo que se hizo.'));
    const O = window.Odontograma, est = datos.boca.estado, hayL = O.tieneLeche(est), hayP = O.tienePermanentes(est);
    const ver = hayL && (leche ?? !hayP); const orto = est.orto.sup || est.orto.inf;
    const caja = h('div', { cls: 'boca' }); const dib = h('div'); dib.innerHTML = O.svg(est, { leche: ver, orto: true }); // svg propio, armado solo con números y marcas fijas
    dib.querySelectorAll('[tabindex]').forEach((x) => x.removeAttribute('tabindex'));
    caja.append(dib, h('div', { cls: 'clave' }, h('span', {}, h('i'), 'Ya está hecho'), datos.boca.verPendiente && h('span', { cls: 'p' }, h('i'), 'Falta hacer'), orto && h('span', {}, h('i', { style: 'background:#B8862F' }), 'Ortodoncia')));
    if (hayL && hayP) caja.append(h('button', { cls: 'txt', on: { click: () => { leche = !ver; dibujar(); } } }, ver ? 'Ver dientes definitivos' : 'Ver dientes de leche'));
    return h('div', { cls: 'cuerpo dos' }, h('section', {}, caja), h('section', {}, h('h2', {}, 'Lo que hicimos'), datos.boca.historia.length ? hechos(datos.boca.historia) : h('p', {}, 'Todavía no hay visitas cargadas.'), h('p', { cls: 'privado', style: 'margin-top:16px' }, 'Es un resumen para vos. Cualquier duda, consultala con Franco.')));
  }
  function verTurnos() {
    const { proximos: p, anteriores: a, recetas: r } = datos;
    return h('div', { cls: 'cuerpo dos' }, h('section', {}, h('h2', {}, 'Próximos'), p.length ? [tarjeta(p[0]), p.slice(1).map((x) => fila(x, true))] : h('p', {}, 'No hay turnos pendientes.'), botonSacar(p.length ? 'Sacar otro turno' : undefined)),
      h('div', {}, r.length ? h('section', { style: 'margin-bottom:36px' }, h('h2', {}, 'Recetas'), r.map((x) => h('a', { cls: 'fila', target: '_blank', rel: 'noopener', href: `/api/cuenta?persona=${encodeURIComponent(sel)}&receta=${encodeURIComponent(x.id)}` }, `${x.nombre}, ${corta(String(x.fecha).slice(0, 10))}`))) : null, h('section', {}, h('h2', {}, 'Anteriores'), a.length ? a.map((x) => fila(x)) : h('p', {}, 'Todavía no hay turnos anteriores.'))));
  }
  function verCuenta() {
    const datosDe = async (p, b) => { b.disabled = true; const r = await pedir('datos', { id: p.id }); b.disabled = false; if (r.ok) location.href = r.link; else cartel('Mis datos', r.message); };
    return h('div', { cls: 'cuerpo dos' },
      h('section', {}, h('h2', {}, 'Datos personales'), yo.personas.map((p) => h('button', { cls: 'fila', type: 'button', on: { click: (e) => datosDe(p, e.currentTarget) } }, p.completo)), h('p', { cls: 'privado', style: 'margin-top:12px' }, 'Domicilio, teléfono, obra social y más.'), h('button', { cls: 'btn linea', type: 'button', on: { click: () => agregar() } }, 'Agregar a un hijo')),
      h('section', {}, h('h2', {}, 'Acceso'), h('p', { style: 'color:var(--muted);margin-bottom:6px' }, yo.email), h('button', { cls: 'fila', on: { click: cambiarClave } }, 'Cambiar contraseña'), yo.personas.length > 1 && h('button', { cls: 'fila', on: { click: quitar } }, 'Quitar a alguien de mi cuenta'), h('button', { cls: 'fila', on: { click: salir } }, 'Cerrar sesión'), h('button', { cls: 'fila rojo', on: { click: borrar } }, 'Eliminar mi cuenta')));
  }

  // ---------- Ventanas ----------
  const cerrar = () => dlg.close(); const abrir = (...x) => { dlg.replaceChildren(...x.flat().filter(Boolean)); if (!dlg.open) dlg.showModal(); };
  dlg.addEventListener('click', (e) => { if (e.target === dlg) cerrar(); });
  const cartel = (t, x) => abrir(h('h2', {}, t), h('p', { cls: 'bajada' }, x), h('button', { cls: 'btn ancho', on: { click: cerrar } }, 'Entendido'));
  function agregar(nombre) {
    const listo = async (r) => { cerrar(); guardados.clear(); const x = await pedir('yo'); if (x.ok) { yo = x; sel = x.personas[x.personas.length - 1].id; vista = 'inicio'; cargar(); } };
    const sigue = (r) => {
      if (r.ok) { listo(r); return null; }
      if (r.pide !== 'ult4') return r;
      abrir(h('h2', {}, `${r.nombre} ya es paciente`), h('p', { cls: 'bajada' }, 'Decinos los últimos 4 números del celular que tiene cargado en el consultorio.'), formulario([campo('Últimos 4 del celular', { name: 'ult4', inputmode: 'numeric', maxlength: '4', autocomplete: 'off', corto: true })], 'Agregar', async (d) => sigue(await pedir('agregar-persona', { token: r.token, ult4: d.ult4 }))), h('button', { cls: 'txt', on: { click: cerrar } }, 'Cancelar'));
      return null;
    };
    abrir(h('h2', {}, nombre ? `Ahora agregá a ${nombre}` : 'Agregá a un hijo'), h('p', { cls: 'bajada' }, 'Sacale una foto al frente de su DNI. Vas a poder sacarle turnos y ver su boca.'), cajaDni(async (imagen) => sigue(await pedir('agregar-persona', { imagen })), 'Leemos los datos y la foto no se guarda.'), h('button', { cls: 'txt', on: { click: cerrar } }, 'Ahora no'));
  }
  function quitar() {
    abrir(h('h2', {}, '¿A quién querés quitar?'), h('p', { cls: 'bajada' }, 'Sus turnos no se cancelan. Solo dejás de verlos desde tu cuenta.'), h('div', { cls: 'opciones' }, yo.personas.slice(1).map((p) => h('button', { cls: 'opcion', on: { click: async () => { await pedir('quitar-persona', { id: p.id }); cerrar(); sel = 'yo'; inicio(); } } }, p.completo))), h('button', { cls: 'txt', on: { click: cerrar } }, 'Cancelar'));
  }
  function cambiarClave() {
    abrir(h('h2', {}, 'Cambiar contraseña'), formulario([campo('Contraseña actual', { name: 'actual', type: 'password', autocomplete: 'current-password' }), campo('Contraseña nueva', { name: 'clave', type: 'password', autocomplete: 'new-password' }, 'Al menos 8 caracteres.')], 'Guardar', async (d) => { const r = await pedir('cambiar-clave', d); if (r.ok) { cartel('Listo', 'Ya podés entrar con la contraseña nueva.'); return null; } return r; }), h('button', { cls: 'txt', on: { click: cerrar } }, 'Cancelar'));
  }
  function borrar() {
    abrir(h('h2', {}, '¿Eliminar tu cuenta?'), h('p', { cls: 'bajada' }, 'Se borra el acceso. Tus turnos y tu historia siguen en el consultorio.'), formulario([campo('Tu contraseña', { name: 'clave', type: 'password', autocomplete: 'current-password' })], 'Eliminar mi cuenta', async (d) => { const r = await pedir('eliminar', d); if (r.ok) { cerrar(); entrar(aviso({ message: 'Tu cuenta se eliminó.' }, true)); return null; } return r; }), h('button', { cls: 'txt', on: { click: cerrar } }, 'No, dejarla'));
  }
  async function salir() { await pedir('salir'); guardados.clear(); yo = null; datos = null; sel = 'yo'; vista = 'inicio'; entrar(); }
  $('salir').addEventListener('click', salir);

  // ---------- Arranque ----------
  const hash = new URLSearchParams(location.hash.slice(1)); const clave = hash.get('clave'), codigo = hash.get('c');
  if (clave || codigo) history.replaceState(null, '', location.pathname); // el link de un solo uso no queda en la barra ni en el historial
  if (clave) claveNueva(clave);
  else if (codigo) pedir('yo').then((r) => (r.ok || r.pausada ? inicio() : crear(codigo)));
  else inicio();
})();
