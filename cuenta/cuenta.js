// Cuenta del paciente. Todo lo que se muestra viene de /api/cuenta (lib/cuentas.js), que decide qué se puede ver.
(() => {
  const $ = (id) => document.getElementById(id);
  const app = $('app'), dlg = $('dlg'), nav = $('nav'), I = window.Icono;
  const WA = 'https://wa.me/5403442457764', MAPA = 'https://maps.app.goo.gl/JcMe2oVg2H4TuPKJ9';
  const ancha = matchMedia('(min-width: 900px)'), tactil = matchMedia('(pointer: coarse)').matches;
  const afuera = { target: '_blank', rel: 'noopener' };

  // Crea elementos sin innerHTML: los nombres y textos nunca se interpretan como HTML.
  function h(tag, props = {}, ...hijos) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k === 'on') Object.entries(v).forEach(([a, f]) => e.addEventListener(a, f)); else if (k in e && k !== 'list' && typeof v !== 'string') e[k] = v; else e.setAttribute(k === 'cls' ? 'class' : k, v === true ? '' : v); }
    hijos.flat(Infinity).forEach((x) => { if (x != null && x !== false) e.append(x); }); return e;
  }
  const boton = (cls, txt, click, extra = {}) => h('button', { type: 'button', cls, on: { click }, ...extra }, txt);
  async function pedir(accion, datos = {}) {
    try {
      const r = await fetch('/api/cuenta', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion, ...datos }) });
      if (r.status === 413) return { ok: false, message: 'La foto es muy pesada. Probá con otra.' };
      return await r.json();
    } catch { return { ok: false, message: 'No hay conexión. Probá de nuevo.' }; }
  }
  // Igual que pedir, pero si la sesión venció vuelve a la entrada y devuelve null.
  async function pedirAdentro(accion, datos) {
    const r = await pedir(accion, datos);
    if (r.sesion !== false) return r;
    cerrar(); limpiar(); entrar(aviso({ message: 'Tu sesión se cerró. Entrá de nuevo.' })); return null;
  }
  const aviso = (r, ok) => h('div', { cls: `mensaje${ok ? ' ok' : ''}`, role: 'alert' }, I(ok ? 'listo' : 'alerta'), h('div', {}, r.message || 'Algo falló. Probá de nuevo.', r.whatsapp ? [' ', h('a', { href: WA, ...afuera }, 'Escribir por WhatsApp')] : null));
  function toast(t) { const x = h('div', { cls: 'toast' }, I('listo'), t); $('avisos').replaceChildren(x); setTimeout(() => x.remove(), 2800); }

  // ---------- Formularios ----------
  let nCampo = 0;
  function campo(label, props, ayuda) {
    const id = `c${nCampo += 1}`, clave = props.type === 'password', cuatro = props.name === 'ult4';
    const inp = h('input', { id, 'aria-describedby': ayuda && `${id}a`, autocapitalize: 'none', spellcheck: 'false', ...props });
    const ver = clave && boton('', 'Mostrar', () => { const v = inp.type === 'password'; inp.type = v ? 'text' : 'password'; ver.textContent = v ? 'Ocultar' : 'Mostrar'; ver.setAttribute('aria-label', `${v ? 'Ocultar' : 'Mostrar'} contraseña`); inp.focus(); }, { 'aria-label': 'Mostrar contraseña' });
    return h('div', { cls: `campo${cuatro ? ' cuatro' : ''}` }, h('label', { cls: 'rotulo', for: id }, label), clave ? h('div', { cls: 'con-boton' }, inp, ver) : inp, ayuda && h('small', { id: `${id}a` }, ayuda));
  }
  const cCorreo = () => campo('Correo', { name: 'email', type: 'email', autocomplete: 'email', inputmode: 'email' });
  const cClave = (label, name, nueva) => campo(label, { name, type: 'password', autocomplete: nueva ? 'new-password' : 'current-password' }, nueva && 'Al menos 8 caracteres.');
  const cUlt4 = () => campo('Últimos 4 números del celular', { name: 'ult4', inputmode: 'numeric', maxlength: '4', autocomplete: 'off' });
  // Aviso arriba y botón que se bloquea mientras espera.
  function formulario(campos, texto, enviar, cls = '') {
    const zona = h('div'), b = h('button', { cls: `btn ancho ${cls}`, type: 'submit' }, texto);
    const f = h('form', { novalidate: true, on: { submit: async (e) => {
      e.preventDefault(); if (b.disabled) return; b.disabled = true; b.textContent = 'Un momento…'; zona.replaceChildren(); [...f.elements].forEach((x) => x.removeAttribute('aria-invalid'));
      const r = await enviar(Object.fromEntries(new FormData(f)));
      b.disabled = false; b.textContent = texto;
      if (r) { zona.replaceChildren(aviso(r, r.ok)); const c = r.campo && f.elements[r.campo]; if (c) { c.setAttribute('aria-invalid', 'true'); c.focus(); } }
    } } }, zona, campos, b);
    return f;
  }

  // ---------- Pantallas de afuera ----------
  function puerta({ titulo, bajada, paso, volver }, ...x) {
    document.body.classList.add('afuera'); nav.replaceChildren(); $('avisos').replaceChildren(); document.title = `${titulo} | Od. Franco Vinzón`;
    const t = h('h1', { cls: 't-grande', tabindex: '-1' }, titulo);
    app.replaceChildren(h('div', { cls: 'puerta entra' },
      volver ? h('div', { cls: 'paso' }, boton('redondo', I('atras'), volver, { 'aria-label': 'Volver' }), paso && h('div', { cls: 'tramos', 'aria-hidden': 'true' }, [1, 2, 3].map((n) => h('i', { cls: n < paso ? 'ya' : n === paso ? 'ahora' : '' }))), paso && h('span', { cls: 't-sec' }, `Paso ${paso} de 3`))
        : h('a', { cls: 'marca-arriba', href: '/', 'aria-label': 'Ir al sitio del consultorio' }, h('img', { src: '/assets/logo-horizontal.png', alt: 'Franco Vinzón Odontólogo', width: 138, height: 40 })),
      t, bajada && h('p', { cls: 'bajada' }, bajada), ...x));
    scrollTo(0, 0); t.focus({ preventScroll: true });
    // El botón atrás del teléfono, desde cualquier paso, vuelve a la entrada en vez de salir de la página.
    if (volver && !history.state?.puerta) history.pushState({ puerta: true }, '', location.pathname);
  }
  const volverAEntrar = () => { if (history.state?.puerta) history.back(); else entrar(); };

  function entrar(msg) {
    if (location.hash) history.replaceState(null, '', location.pathname);
    puerta({ titulo: 'Entrá a tu cuenta', bajada: 'Tus turnos, tu boca y tus recetas.' }, msg,
      formulario([cCorreo(), cClave('Contraseña', 'clave')], 'Entrar', async (d) => { const r = await pedir('ingresar', d); if (!r.ok) return r; await inicio(); return null; }),
      h('div', { cls: 'pie-puerta' }, boton('enlace', 'Olvidé mi contraseña', olvide)), h('div', { cls: 'separa' }),
      boton('btn suave ancho', 'Crear mi cuenta', () => porDni()));
  }
  function olvide() {
    puerta({ titulo: 'Recuperá tu cuenta', bajada: 'Te mandamos un link para crear una contraseña nueva.', volver: volverAEntrar }, formulario([cCorreo()], 'Mandar el link', (d) => pedir('recuperar', d)));
  }
  function claveNueva(t) {
    puerta({ titulo: 'Creá una contraseña nueva', bajada: 'Se van a cerrar las sesiones abiertas en otros teléfonos.' },
      formulario([cClave('Contraseña nueva', 'clave', true)], 'Guardar y entrar', async (d) => { const r = await pedir('nueva-clave', { t, clave: d.clave }); if (!r.ok) return r; await inicio(); return null; }),
      h('div', { cls: 'pie-puerta' }, boton('enlace', 'Pedir otro link', olvide)));
  }

  // ---------- Crear cuenta ----------
  function crear(codigo) {
    const lista = h('div', { cls: 'grupo con-icono' });
    const ir = async (para) => {
      const bs = [...lista.children]; bs.forEach((b) => { b.disabled = true; });
      const r = await pedir('identificar', { codigo, para });
      if (r.ok) pasoFoto(r.token, para === 'otro' ? r.quien : null, () => crear(codigo)); else porDni(aviso(r));
    };
    const op = (icono, t, s, para) => boton('fila', [h('span', { cls: 'ico' }, I(icono)), h('span', { cls: 'cuerpo-fila' }, h('b', {}, t), s && h('span', { cls: 't-sec' }, s)), I('chevron', 'chev')], () => ir(para));
    lista.append(op('persona', 'Para mí', null, 'yo'), op('familia', 'Para mi hijo o alguien a cargo', 'La cuenta queda a tu nombre y después lo sumás.', 'otro'));
    puerta({ titulo: '¿Para quién es el turno?', bajada: 'Creá tu cuenta para verlo, cambiarlo o cancelarlo.', paso: 1, volver: volverAEntrar }, lista, h('div', { cls: 'pie-puerta' }, boton('enlace', 'Ya tengo cuenta', volverAEntrar)));
  }
  function porDni(msg) {
    puerta({ titulo: 'Creá tu cuenta', bajada: 'Con estos datos te buscamos en el consultorio.', paso: 1, volver: volverAEntrar }, msg,
      formulario([campo('DNI', { name: 'dni', inputmode: 'numeric', autocomplete: 'off', maxlength: '11' }), cUlt4()], 'Seguir', async (d) => { const r = await pedir('identificar', d); if (!r.ok) return r; pasoFoto(r.token, null, () => porDni()); return null; }),
      h('div', { cls: 'pie-puerta' }, boton('enlace', 'Ya tengo cuenta', volverAEntrar)));
  }

  // La foto del DNI se achica en el teléfono antes de mandarla y no se guarda en ningún lado.
  const abrirImagen = (archivo) => new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = mal; i.src = URL.createObjectURL(archivo); });
  async function achicar(archivo) {
    const img = await abrirImagen(archivo);
    try {
      const k = Math.min(1, 1700 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = h('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.86);
    } finally { URL.revokeObjectURL(img.src); }
  }
  // Botón que abre la cámara (capture) o las fotos.
  function botonArchivo(cls, icono, texto, capture, usar) {
    const inp = h('input', { type: 'file', accept: 'image/*', 'aria-label': texto }); if (capture) inp.setAttribute('capture', capture);
    inp.addEventListener('change', () => { const a = inp.files[0]; inp.value = ''; if (a) usar(a); });
    return h('label', { cls: `${cls} archivo` }, I(icono), texto, inp);
  }
  function silueta() {
    const s = I('persona', 'silueta'); s.setAttribute('viewBox', '0 0 158 100'); s.setAttribute('stroke-width', '1.6');
    s.innerHTML = '<rect x="13" y="24" width="38" height="50" rx="5"/><circle cx="32" cy="43" r="8"/><path d="M18 70c1.500-9 7-13 14-13s12.500 4 14 13M64 28h50M64 42h76M64 56h62M64 70h34"/>'; return s; // dibujo fijo
  }
  function cajaDni(mandar) {
    const zona = h('div'), leyenda = h('span', { cls: 'leyenda', role: 'status', hidden: true }, 'Leyendo los datos…');
    const guia = h('div', { cls: 'guia' }, h('i'), h('i'), h('i'), h('i'), silueta()), visor = h('div', { cls: 'visor' }, guia, h('span', { cls: 'rayo' }), leyenda);
    const usar = async (a) => {
      zona.replaceChildren(); let d;
      try { d = await achicar(a); } catch { zona.replaceChildren(aviso({ message: 'Esa foto no se pudo abrir. Probá sacando otra.' })); return; }
      const v = h('img', { src: d, alt: '' }); visor.prepend(v); visor.classList.add('leyendo'); leyenda.hidden = false; botones.forEach((b) => { b.classList.add('quieto'); b.lastChild.disabled = true; });
      const r = await mandar(d.split(',')[1]);
      visor.classList.remove('leyendo'); leyenda.hidden = true; v.remove(); botones.forEach((b) => { b.classList.remove('quieto'); b.lastChild.disabled = false; });
      if (r) { zona.replaceChildren(aviso(r)); zona.scrollIntoView({ block: 'nearest' }); }
    };
    const botones = tactil ? [botonArchivo('btn ancho', 'camara', 'Sacar la foto', 'environment', usar), botonArchivo('btn plano ancho', 'imagen', 'Elegir una que ya tengo', null, usar)] : [botonArchivo('btn ancho', 'imagen', 'Elegir la foto', null, usar)];
    visor.addEventListener('click', () => { if (!visor.classList.contains('leyendo')) botones[0].lastChild.click(); });
    return h('div', {}, zona, visor, h('div', {}, botones), h('p', { cls: 't-nota reserva' }, I('candado'), 'Leemos los datos y la foto no se guarda.'));
  }
  function pasoFoto(token, hijo, atras) {
    const sigue = (r) => {
      if (r.pide === 'ult4') return pasoUlt4(r.token, sigue), null;
      if (r.existe) { entrar(aviso({ message: `Ya tenés una cuenta con ${r.email}. Entrá con ese correo.` }, true)); return null; }
      if (r.reiniciar) { porDni(aviso(r)); return null; }
      if (!r.ok) return r;
      pasoCorreo(r, hijo); return null;
    };
    puerta({ titulo: hijo ? 'Ahora, tu DNI' : 'Tu DNI', bajada: hijo ? `El tuyo, no el de ${hijo}. El frente, sin reflejos.` : 'El frente, con buena luz y sin reflejos.', paso: 2, volver: atras }, cajaDni(async (imagen) => sigue(await pedir('foto', { token, imagen }))));
  }
  function pasoUlt4(token, sigue) {
    puerta({ titulo: 'Confirmá tu celular', bajada: 'Ya sos paciente. Usá el número que tiene el consultorio.', paso: 2, volver: volverAEntrar }, formulario([cUlt4()], 'Seguir', async (d) => sigue(await pedir('foto-ult4', { token, ult4: d.ult4 }))));
  }
  function pasoCorreo(r, hijo) {
    puerta({ titulo: `Hola, ${r.nombre}`, bajada: 'Elegí con qué vas a entrar.', paso: 3, volver: volverAEntrar }, formulario([cCorreo(), cClave('Contraseña', 'clave', true)], 'Crear mi cuenta', async (d) => {
      const x = await pedir('crear', { ...d, token: r.token });
      if (x.ok) { await inicio(); if (hijo) agregar(hijo); return null; }
      if (x.existe) { entrar(aviso(x, true)); return null; } if (x.reiniciar) { porDni(aviso(x)); return null; }
      return x;
    }));
  }

  // ---------- Adentro ----------
  let yo = null, sel = 'yo', datos = null, vista = 'inicio', leche = null, pieza = null; const guardados = new Map();
  const VISTAS = [['inicio', 'Inicio', 'inicio'], ['boca', 'Mi boca', 'diente'], ['turnos', 'Turnos', 'calendario'], ['cuenta', 'Cuenta', 'persona']];
  const vistaDeUrl = () => VISTAS.find(([v]) => `#${v}` === location.hash)?.[0] || 'inicio';
  const fecha = (iso, op) => new Intl.DateTimeFormat('es-AR', { timeZone: 'UTC', ...op }).format(new Date(`${iso}T12:00:00Z`)).replace(',', '');
  const mes = (iso) => fecha(iso, { month: 'short' }).replace('.', '').slice(0, 3);
  const larga = (iso) => fecha(iso, { weekday: 'long', day: 'numeric', month: 'long' }), corta = (iso) => `${Number(iso.slice(8))} ${mes(iso)}`, conAnio = (iso) => `${corta(iso)} ${iso.slice(0, 4)}`;
  const hoy = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date());
  const falta = (iso) => { const n = Math.round((Date.parse(iso) - Date.parse(hoy())) / 864e5); return n <= 0 ? 'Hoy' : n === 1 ? 'Mañana' : `En ${n} días`; };
  const porAnio = (l) => { const m = new Map(); l.forEach((x) => { const a = x.fecha.slice(0, 4); m.set(a, [...(m.get(a) || []), x]); }); return [...m]; };
  const persona = (id = sel) => yo.personas.find((p) => p.id === id) || yo.personas[0], esYo = () => sel === 'yo';
  // Marca sin datos: solo sirve para mostrar el esqueleto de adentro (y no la entrada) mientras carga.
  const recordar = (v) => { try { if (v) localStorage.setItem('cuenta-abierta', '1'); else localStorage.removeItem('cuenta-abierta'); } catch { /* sin almacenamiento */ } };
  const limpiar = () => { guardados.clear(); yo = null; datos = null; sel = 'yo'; vista = 'inicio'; pieza = null; leche = null; recordar(false); };

  async function inicio() {
    const r = await pedir('yo');
    if (r.pausada) return puerta({ titulo: 'Todavía no está disponible', bajada: 'Muy pronto vas a poder manejar tus turnos desde acá.' }, h('a', { cls: 'btn ancho', href: WA }, 'Escribir por WhatsApp'));
    if (!r.ok) { if (r.sesion === false) recordar(false); return entrar(r.sesion === false ? null : aviso(r)); }
    yo = r; recordar(true); document.body.classList.remove('afuera'); if (history.state?.puerta) history.replaceState(null, '', location.pathname);
    vista = vistaDeUrl(); armarNav(); if (!yo.personas.some((p) => p.id === sel)) sel = 'yo';
    await cargar();
  }
  function armarNav() {
    nav.replaceChildren(h('a', { cls: 'logo', href: '/', 'aria-label': 'Ir al sitio del consultorio' }, h('img', { src: '/assets/logo-horizontal.png', alt: 'Franco Vinzón Odontólogo' })),
      ...VISTAS.map(([v, t, i]) => boton('', [I(i), h('span', {}, t)], () => irA(v), { 'data-v': v })), h('a', { cls: 'ayuda', href: WA, ...afuera }, I('mensaje'), 'Escribir al consultorio'));
  }
  function irA(v) {
    if (v === vista) { scrollTo({ top: 0, behavior: 'smooth' }); return; }
    history.pushState(null, '', v === 'inicio' ? location.pathname : `#${v}`); vista = v; pieza = null; dibujar(true);
  }
  addEventListener('popstate', () => {
    if (dlg.open) cerrar();
    if (yo) { vista = vistaDeUrl(); pieza = null; dibujar(true); } else if (!history.state?.puerta) entrar();
  });
  ancha.addEventListener('change', () => { if (yo && vista === 'boca') dibujar(); });

  async function cargar(fresca) {
    const id = sel; if (fresca) guardados.delete(id);
    pieza = null; leche = null; datos = guardados.get(id) || null; dibujar(true); if (datos) return;
    const r = await pedirAdentro('persona', { id }); if (!r || !yo || sel !== id) return;
    datos = r; if (r.ok) guardados.set(id, r); if (vista !== 'cuenta') dibujar();
  }
  // nueva: cambió la pantalla (sube al principio, anima y lleva el foco al título).
  function dibujar(nueva) {
    nav.querySelectorAll('button').forEach((b) => { if (b.dataset.v === vista) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    const n = persona().nombre, titulo = { inicio: `Hola, ${yo.nombre}`, boca: esYo() ? 'Mi boca' : `La boca de ${n}`, turnos: esYo() ? 'Mis turnos' : `Turnos de ${n}`, cuenta: 'Cuenta' }[vista];
    const t = h('h1', { cls: 't-grande', tabindex: '-1' }, titulo); document.title = `${vista === 'inicio' ? 'Mi cuenta' : titulo} | Od. Franco Vinzón`;
    const cab = h('header', { cls: 'cabeza' }, t, vista === 'inicio' && boton('avatar saludo-av', cara(yo.personas[0]), () => irA('cuenta'), { 'aria-label': 'Ir a mi cuenta', style: '--av: 48px' }), vista !== 'cuenta' && yo.personas.length > 1 && gente());
    const cuerpo = vista === 'cuenta' ? verCuenta() : !datos ? esqueleto(vista) : !datos.ok ? h('div', {}, aviso(datos), boton('btn suave', 'Probar de nuevo', () => cargar(true))) : { inicio: verInicio, boca: verBoca, turnos: verTurnos }[vista]();
    const caja = h('div', { cls: 'entra' }, cuerpo), foco = document.activeElement?.dataset?.persona;
    app.replaceChildren(cab, caja); caja.querySelectorAll('.dibujo').forEach(encuadrar);
    if (nueva) { scrollTo(0, 0); (foco ? app.querySelector(`[data-persona="${foco}"]`) : t)?.focus({ preventScroll: true }); }
    app.querySelector('.gente [aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  // Avatar: la foto si hay; si no carga, quedan las iniciales.
  function cara(p) {
    const ini = p.completo.split(/\s+/).filter(Boolean); const l = [h('span', { 'aria-hidden': 'true' }, ((ini[0]?.[0] || '') + (ini.length > 1 ? ini[ini.length - 1][0] : '')).toUpperCase())];
    if (p.foto) l.push(h('img', { src: `/api/cuenta?foto=${encodeURIComponent(p.id)}&v=${encodeURIComponent(p.foto)}`, alt: '', on: { error: (e) => e.target.remove() } }));
    return l;
  }
  const avatar = (p, px) => h('span', { cls: 'avatar', style: `--av: ${px}px` }, cara(p));
  function gente() {
    return h('div', { cls: 'gente', role: 'group', 'aria-label': 'Elegir persona' }, yo.personas.map((p) => boton('', [avatar(p, 34), h('span', { cls: 'una' }, p.id === 'yo' ? 'Yo' : p.nombre)], () => { if (sel !== p.id) { sel = p.id; cargar(); } }, { 'aria-pressed': String(p.id === sel), 'data-persona': p.id })),
      boton('mas', I('mas'), () => agregar(), { 'aria-label': 'Agregar a alguien' }));
  }
  function esqueleto(v) {
    const filas = (n) => h('div', { cls: 'grupo fantasma' }, Array.from({ length: n }, () => h('div', { cls: 'fila' }, h('div', { cls: 'hueso d' }), h('div', { cls: 'cuerpo-fila' }, h('div', { cls: 'hueso l' }), h('div', { cls: 'hueso l' })))));
    const x = v === 'inicio' ? h('div', { cls: 'doble' }, h('div', { cls: 'pila' }, h('div', { cls: 'hueso pas' }), h('div', { cls: 'hueso bot' })), h('div', {}, h('div', { cls: 'hueso tit' }), filas(3)))
      : v === 'boca' ? h('div', { cls: 'tarjeta boca' }, dibujo({ dientes: {}, uniones: [], orto: {} }, false, 'dibujo late'))
        : h('div', { cls: 'doble' }, h('div', {}, h('div', { cls: 'hueso tit' }), filas(2)), h('div', {}, h('div', { cls: 'hueso tit' }), filas(3)));
    return h('div', { role: 'status', 'aria-label': 'Cargando' }, x);
  }

  // ---------- Turnos ----------
  const cambiar = (t) => `/turno/?eventId=${encodeURIComponent(t.id)}&cuenta=1`;
  const botonSacar = (texto, cls = '') => (datos.online ? boton(`btn ancho ${cls}`, [I('calendario'), texto], () => { location.href = `/turnos/?cuenta=1&p=${encodeURIComponent(sel)}`; }) : h('a', { cls: `btn ancho ${cls}`, href: WA, ...afuera }, I('mensaje'), 'Pedir turno por WhatsApp'));
  const ficha = (iso) => h('span', { cls: 'dia', 'aria-hidden': 'true' }, h('b', {}, String(Number(iso.slice(8)))), h('small', {}, mes(iso)));
  const accionesTurno = (t) => h('div', { cls: 'acciones' }, boton('btn', 'Guardar', () => { cerrar(); window.GuardarTurno.abrir(t); }), t.puedeCambiar ? h('a', { cls: 'btn suave', href: cambiar(t) }, 'Cambiar o cancelar') : h('a', { cls: 'btn suave', href: WA, ...afuera }, 'Avisar un cambio'));
  const detalle = (t) => [h('div', { cls: 'dato' }, I('diente'), h('span', { cls: 'resto' }, t.motivo), t.confirmado && h('span', { cls: 'pastilla ok' }, 'Confirmado')), h('div', { cls: 'dato' }, I('lugar'), h('span', { cls: 'resto' }, 'Ameghino 410'), h('a', { href: MAPA, ...afuera }, 'Cómo llegar')),
    t.tipo === 'sobreturno' && h('div', { cls: 'mensaje nota' }, I('reloj'), 'Es un sobreturno: puede que esperes un rato.')];
  function pase(t) {
    return h('article', { cls: 'tarjeta pase' }, h('div', { cls: 'cuando' }, h('div', { cls: 'alto' }, h('h2', { style: 'font: inherit', cls: 'una' }, esYo() ? 'Tu próximo turno' : `Próximo turno de ${persona().nombre}`), h('b', {}, falta(t.fecha))),
      h('div', { cls: 'linea' }, h('div', { cls: 'hoja-dia', 'aria-hidden': 'true' }, h('b', {}, String(Number(t.fecha.slice(8)))), h('small', {}, mes(t.fecha))), h('div', { cls: 'texto num' }, h('span', { cls: 'mayus', 'aria-hidden': 'true' }, fecha(t.fecha, { weekday: 'long' })), h('span', { cls: 'oculto' }, `${larga(t.fecha)} a las`), h('strong', {}, t.hora)))),
    h('div', { cls: 'que' }, detalle(t), accionesTurno(t)));
  }
  const filasTurnos = (l) => h('div', { cls: 'grupo con-dia' }, l.map((t) => boton('fila', [ficha(t.fecha), h('span', { cls: 'cuerpo-fila' }, h('b', { cls: 'mayus', style: 'display:block' }, `${fecha(t.fecha, { weekday: 'long' })}, ${t.hora}`), h('span', { cls: 't-sec' }, t.motivo, t.tipo === 'sobreturno' && ' · Sobreturno')), h('span', { cls: 'oculto' }, larga(t.fecha)), I('chevron', 'chev')], () => hoja(`${larga(t.fecha)[0].toUpperCase()}${larga(t.fecha).slice(1)}`, `A las ${t.hora}${esYo() ? '' : `, para ${persona().nombre}`}`, detalle(t), accionesTurno(t)))));
  const filaLink = (icono, t, s, href) => h('a', { cls: 'fila', href, ...afuera }, I(icono), h('span', { cls: 'cuerpo-fila' }, h('b', {}, t), s && h('span', { cls: 't-sec' }, s)), I('chevron', 'chev'));
  const linkReceta = (r) => filaLink('receta', r.nombre, conAnio(String(r.fecha).slice(0, 10)), `/api/cuenta?persona=${encodeURIComponent(sel)}&receta=${encodeURIComponent(r.id)}`);

  function sinTurno() {
    const c = datos.control, n = persona().nombre;
    const titulo = c?.vencido ? `${esYo() ? 'Te toca' : `A ${n} le toca`} ${c.motivo === 'ajuste' ? 'un ajuste de ortodoncia' : 'un control'}` : 'No hay turnos pendientes';
    const texto = !c ? (esYo() ? 'Cuando saques uno, lo vas a ver acá.' : `Cuando saques uno para ${n}, lo vas a ver acá.`) : c.vencido ? 'Ya pasó el tiempo recomendado desde la última visita.' : `El próximo ${c.texto} es a partir del ${fecha(c.desde, { day: 'numeric', month: 'long' })}.`;
    return h('div', { cls: 'tarjeta vacio' }, c?.vencido ? h('span', { cls: 'pastilla aviso' }, I('reloj'), 'Control pendiente') : I('calendario'), h('h2', { cls: 't-titulo' }, titulo), h('p', {}, texto), botonSacar('Sacar un turno'));
  }
  function verInicio() {
    const [t, ...resto] = datos.proximos, hist = datos.boca?.historia || [], rec = datos.recetas[0], sola = yo.personas.length === 1, p0 = yo.personas[0];
    const ultimos = hist.slice(0, 3).map((d) => h('li', { cls: 'fila' }, h('div', { cls: 'cuerpo-fila' }, h('b', {}, d.trabajos.map((x) => x.nombre).join(', ')), d.trabajos.some((x) => x.piezas.length) && h('span', { cls: 't-sec' }, dondeEsta(d.trabajos.flatMap((x) => x.piezas)))), h('time', { cls: 'der', datetime: d.fecha }, corta(d.fecha))));
    const utiles = [rec && linkReceta(rec), esYo() && !p0.foto && boton('fila', [I('camara'), h('span', { cls: 'cuerpo-fila' }, h('b', {}, 'Poné tu foto')), I('chevron', 'chev')], () => hojaFoto(p0)), sola && boton('fila', [I('familia'), h('span', { cls: 'cuerpo-fila' }, h('b', {}, 'Agregá a un hijo'), h('span', { cls: 't-sec' }, 'Manejá sus turnos desde tu cuenta.')), I('chevron', 'chev')], () => agregar()), !ancha.matches && filaLink('mensaje', 'Escribir al consultorio', null, WA)].filter(Boolean);
    return h('div', { cls: 'doble' }, h('div', { cls: 'pila' }, t ? pase(t) : sinTurno(), resto.length > 0 && filasTurnos(resto), t && botonSacar('Sacar otro turno', 'suave')),
      h('div', {}, ultimos.length > 0 && h('section', { cls: 'bloque' }, h('h2', { cls: 't-titulo' }, 'Lo último que hicimos'), h('ul', { cls: 'grupo' }, ultimos, h('li', {}, boton('fila marca', [h('span', { cls: 'cuerpo-fila' }, 'Ver toda la boca'), I('chevron', 'chev')], () => irA('boca'))))), utiles.length > 0 && h('div', { cls: 'bloque' }, h('div', { cls: 'grupo con-linea' }, utiles))));
  }
  let todos = false;
  function verTurnos() {
    const { proximos: p, anteriores: a, recetas: r } = datos; const corto = !todos && a.length > 8;
    const ant = porAnio(corto ? a.slice(0, 6) : a).map(([anio, l]) => [h('h3', {}, anio), h('ul', { cls: 'grupo' }, l.map((t) => h('li', { cls: 'fila' }, h('span', { cls: 'cuerpo-fila' }, t.motivo), h('span', { cls: 'der num' }, `${corta(t.fecha)}, ${t.hora}`))))]);
    return h('div', { cls: 'doble' }, h('section', { cls: 'pila' }, p.length ? [h('h2', { cls: 't-titulo', style: 'margin-left:4px' }, 'Próximos'), filasTurnos(p), botonSacar('Sacar otro turno')] : sinTurno()),
      h('div', {}, r.length > 0 && h('section', { cls: 'bloque' }, h('h2', { cls: 't-titulo' }, 'Recetas'), h('div', { cls: 'grupo con-linea' }, r.map(linkReceta))),
        h('section', { cls: 'bloque' }, h('h2', { cls: 't-titulo' }, 'Anteriores'), a.length ? ant : h('p', { cls: 't-sec', style: 'margin-left:4px' }, 'Todavía no hay visitas.'), corto && boton('btn plano ancho', `Ver los ${a.length}`, () => { todos = true; const y = scrollY; dibujar(); scrollTo(0, y); }))));
  }

  // ---------- Mi boca ----------
  // "36" no le dice nada a un paciente: se traduce a qué diente es y dónde está.
  function nombrePieza(p) {
    const c = Math.floor(p / 10), n = p % 10, deLeche = c > 4, q = deLeche ? c - 4 : c;
    const tipo = deLeche ? (n >= 4 ? 'Muela de leche' : n === 3 ? 'Colmillo de leche' : 'Diente de leche') : ['', 'Diente de adelante', 'Diente de adelante', 'Colmillo', 'Premolar', 'Premolar', 'Primera muela', 'Segunda muela', 'Muela de juicio'][n];
    return { tipo, lugar: `${q <= 2 ? 'arriba' : 'abajo'}, ${q === 1 || q === 4 ? 'derecha' : 'izquierda'}` };
  }
  const dondeEsta = (ps) => { const l = [...new Set(ps.map((p) => { const x = nombrePieza(p); return `${x.tipo} de ${x.lugar}`; }))]; return l.slice(0, 3).join(' · ') + (l.length > 3 ? ` y ${l.length - 3} más` : ''); };
  const MARCA = { restauracion: 'Arreglo', base: 'Arreglo', sellador: 'Sellador', conducto: 'Tratamiento de conducto', perno: 'Perno', extraccion: 'Extracción', corona: 'Corona', provisorio: 'Provisorio', puente: 'Puente', carilla: 'Carilla', implante: 'Implante', incrustacion: 'Incrustación', bracket: 'Ortodoncia', tubo: 'Ortodoncia', boton: 'Ortodoncia', attachment: 'Alineadores', banda: 'Ortodoncia', stripping: 'Desgaste entre dientes', contencion: 'Contención' };
  const PENDIENTE = { ...MARCA, caries: 'Caries', resto: 'Resto de raíz', infeccion: 'Infección', sensibilidad: 'Sensibilidad', fractura: 'Fractura', movilidad: 'Diente flojo', apertura: 'Terminar el conducto' };
  function hechoEn(p) {
    const { estado: est, historia } = datos.boca, e = est.dientes[p] || { hecho: {}, pendiente: {}, carasPend: {} }, un = est.uniones.filter((u) => u.piezas.includes(p));
    const hecho = historia.flatMap((d) => d.trabajos.filter((t) => t.piezas.includes(p)).map((t) => ({ nombre: t.nombre, fecha: d.fecha })));
    const suma = (nombre) => { if (nombre && !hecho.some((x) => x.nombre === nombre || (nombre === 'Puente' && x.nombre === 'Prótesis'))) hecho.push({ nombre }); };
    Object.keys(e.hecho).forEach((k) => suma(MARCA[k])); un.filter((u) => !u.pendiente).forEach((u) => suma(MARCA[u.tipo]));
    const falta = [...new Set([...Object.keys(e.pendiente), ...Object.values(e.carasPend || {}), ...un.filter((u) => u.pendiente).map((u) => u.tipo)].map((k) => PENDIENTE[k]).filter(Boolean))];
    return { hecho, falta };
  }
  function dibujo(est, deLeche, cls = 'dibujo') {
    const d = h('div', { cls, 'data-leche': deLeche ? '1' : null });
    d.innerHTML = window.Odontograma.svg(est, { leche: deLeche, orto: true, disposicion: ancha.matches ? 'lado' : 'columna', colores: { hecho: '#1E3A5F', pendiente: '#C1443A', ausente: '#8793A5', orto: '#3F7CBF' } }); // svg propio, armado solo con números y marcas fijas
    const s = d.firstChild; s.setAttribute('role', 'group'); s.setAttribute('aria-label', 'Dibujo de la boca');
    s.querySelectorAll('.og-arc-n').forEach((x) => { x.textContent = x.textContent === 'Superior' ? 'Arriba' : 'Abajo'; });
    s.querySelectorAll('[tabindex]').forEach((g) => { ['tabindex', 'role', 'aria-label'].forEach((a) => g.removeAttribute(a)); g.setAttribute('aria-hidden', 'true'); });
    return d;
  }
  // Sin los números de afuera sobra margen: se recorta el dibujo a lo que se ve.
  function encuadrar(d) { const s = d.querySelector('svg'), b = s.getBBox(); if (b.width) s.setAttribute('viewBox', `${b.x - 14} ${b.y - 14} ${b.width + 28} ${b.height + 28}`); }
  function verBoca() {
    if (!datos.boca) return h('div', { cls: 'tarjeta vacio' }, I('diente'), h('h2', { cls: 't-titulo' }, 'Todavía no hay nada para mostrar'), h('p', {}, 'Después de la primera visita vas a ver acá lo que se hizo.'), !datos.proximos.length && botonSacar('Sacar un turno'));
    const O = window.Odontograma, est = datos.boca.estado, hayL = O.tieneLeche(est), dos = hayL && O.tienePermanentes(est), ver = hayL && (leche ?? !dos), hist = datos.boca.historia;
    const dib = dibujo(est, ver), lado = h('div', { cls: 'lado-boca' }); let pista = null, conAlgo = 0, hayFalta = false;
    const elegir = (p, foco) => {
      pieza = pieza === p ? null : p; dib.querySelectorAll('.toca').forEach((g) => { const si = Number(g.dataset.pieza) === pieza; g.classList.toggle('sel', si); g.setAttribute('aria-pressed', String(si)); });
      lado.replaceChildren(...(pieza ? [tarjetaPieza(pieza, () => { const g = dib.querySelector('.sel'); elegir(pieza); g?.focus(); })] : pista ? [pista] : []));
      if (foco && pieza && !ancha.matches) { const g = dib.querySelector('.sel').getBoundingClientRect(), tope = lado.firstChild.getBoundingClientRect().top - 16; if (g.bottom > tope) scrollBy({ top: g.bottom - tope, behavior: 'smooth' }); }
    };
    dib.querySelectorAll('.og-diente').forEach((g) => {
      const p = Number(g.dataset.pieza), x = hechoEn(p); if (!x.hecho.length && !x.falta.length) return; conAlgo += 1; hayFalta ||= x.falta.length > 0;
      const n = nombrePieza(p), c = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); c.setAttribute('r', ancha.matches ? '30' : '23'); c.setAttribute('class', 'toque'); g.append(c); g.classList.add('toca');
      Object.entries({ tabindex: '0', role: 'button', 'aria-pressed': 'false', 'aria-label': `${n.tipo} de ${n.lugar}: ${[...x.hecho.map((y) => y.nombre), ...x.falta.map((y) => `falta ${y}`)].join(', ')}` }).forEach(([a, v]) => g.setAttribute(a, v)); g.removeAttribute('aria-hidden');
      g.addEventListener('click', () => elegir(p, true)); g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); elegir(p, true); } });
    });
    const orto = est.orto.sup || est.orto.inf, clave = (color, t) => h('span', {}, h('i', { style: `--c: ${color}` }), t);
    const caja = h('section', { cls: 'tarjeta boca' }, h('div', {}, dos && h('div', { cls: 'seg', role: 'group', 'aria-label': 'Qué dientes ver' }, [[false, 'Definitivos'], [true, 'De leche']].map(([v, t]) => boton('', t, () => { leche = v; pieza = null; const y = scrollY; dibujar(); scrollTo(0, y); }, { 'aria-pressed': String(ver === v) }))), !ancha.matches && h('div', { cls: 'lados t-nota', 'aria-hidden': 'true' }, h('span', {}, 'Derecha'), h('span', {}, 'Izquierda')), dib,
      h('div', { cls: 'clave' }, conAlgo > 0 && clave('#1E3A5F', 'Hecho'), datos.boca.verPendiente && hayFalta && clave('#C1443A', 'Falta hacer'), orto && !ver && clave('#3F7CBF', 'Ortodoncia')), conAlgo > 0 && !ancha.matches && h('p', { cls: 't-nota', style: 'text-align:center;margin-top:8px' }, 'Tocá un diente marcado para ver qué se le hizo.')));
    const linea = h('div', { cls: 'anios' }, porAnio(hist).map(([anio, l]) => h('div', {}, h('h3', {}, anio), h('ol', { cls: 'tarjeta linea-t' }, l.map((d) => h('li', {}, h('time', { datetime: d.fecha }, corta(d.fecha)), h('div', {}, d.trabajos.map((t) => [h('b', {}, t.nombre), t.piezas.length > 0 && h('span', { cls: 't-sec' }, dondeEsta(t.piezas))]))))))));
    const historia = h('section', { cls: 'bloque' }, h('h2', { cls: 't-titulo' }, 'Lo que hicimos'), hist.length ? linea : h('p', { cls: 't-sec', style: 'margin-left:4px' }, 'Todavía no hay visitas cargadas.'), hist.length > 0 && h('p', { cls: 't-nota', style: 'margin:14px 4px 0' }, 'Es un resumen. Ante cualquier duda, consultala con Franco.'));
    if (ancha.matches && conAlgo) { pista = h('div', { cls: 'pista' }, I('diente'), h('p', {}, 'Tocá un diente marcado para ver qué se le hizo.')); lado.append(pista); caja.classList.add('con-lado'); caja.append(lado); }
    if (ancha.matches) return h('div', {}, caja, h('div', { style: 'height:36px' }), historia);
    return h('div', {}, caja, h('div', { style: 'height:32px' }), historia, lado);
  }
  function tarjetaPieza(p, cerrarla) {
    const n = nombrePieza(p), { hecho, falta: f } = hechoEn(p);
    return h('div', { cls: 'tarjeta pieza fija', role: 'status' }, h('div', { cls: 'tit' }, h('div', {}, h('h2', { cls: 't-fila' }, n.tipo), h('p', { cls: 't-sec mayus' }, n.lugar)), boton('redondo', I('cerrar'), cerrarla, { 'aria-label': 'Cerrar' })),
      h('ul', {}, hecho.map((x) => h('li', {}, h('span', {}, x.nombre), x.fecha && h('time', { cls: 't-sec', datetime: x.fecha }, conAnio(x.fecha)))), f.map((x) => h('li', {}, h('span', {}, x), h('span', { cls: 'pastilla', style: 'background:var(--error-suave);color:var(--error)' }, 'Falta hacer')))));
  }

  // ---------- Cuenta ----------
  async function verDatos(p, b) {
    b.disabled = true; const r = await pedirAdentro('datos', { id: p.id }); b.disabled = false; if (!r) return;
    if (r.ok) location.href = r.link + '&cuenta=1'; else cartel('Datos personales', p.id !== 'yo' && /primera visita/.test(r.message) ? `Los datos de ${p.nombre} se cargan en su primera visita.` : r.message);
  }
  const filaAccion = (icono, t, click, cls = '') => boton(`fila ${cls}`, [I(icono), h('span', { cls: 'cuerpo-fila' }, t), !cls && I('chevron', 'chev')], click);
  function verCuenta() {
    const p0 = yo.personas[0], otros = yo.personas.slice(1);
    return h('div', { cls: 'cuenta-g' },
      h('section', { cls: 'perfil' }, boton('retoque', [avatar(p0, 116), h('em', {}, I('camara'))], () => hojaFoto(p0), { 'aria-label': p0.foto ? 'Cambiar mi foto' : 'Poner mi foto' }), h('h2', { cls: 't-titulo' }, p0.completo), h('p', { cls: 't-sec' }, yo.email)),
      h('div', {}, h('section', { cls: 'bloque' }, h('div', { cls: 'grupo con-linea' }, filaAccion('persona', 'Datos personales', (e) => verDatos(p0, e.currentTarget)), filaAccion('candado', 'Cambiar contraseña', cambiarClave))),
        h('section', { cls: 'bloque' }, h('h2', { cls: 't-titulo' }, 'Personas a cargo'), h('div', { cls: 'grupo con-av' }, otros.map((p) => boton('fila', [avatar(p, 44), h('span', { cls: 'cuerpo-fila una', style: 'font-weight:600' }, p.completo), I('chevron', 'chev')], () => hojaPersona(p))), boton('fila marca', [h('span', { cls: 'avatar' }, I('mas')), h('span', { cls: 'cuerpo-fila' }, otros.length ? 'Agregar a alguien' : 'Agregar a un hijo')], () => agregar()))),
        h('section', { cls: 'bloque' }, h('div', { cls: 'grupo con-linea' }, filaAccion('salir', 'Cerrar sesión', salir, 'sesion'), filaAccion('basura', 'Eliminar mi cuenta', borrar, 'rojo')))));
  }

  // ---------- Hojas ----------
  const cerrar = () => { if (dlg.open) dlg.close(); };
  dlg.addEventListener('click', (e) => { if (e.target !== dlg) return; const r = dlg.getBoundingClientRect(); if (e.clientY < r.top || e.clientX < r.left || e.clientX > r.right || e.clientY > r.bottom) cerrar(); });
  function hoja(titulo, bajada, ...x) {
    dlg.replaceChildren(h('div', { cls: 'cab-hoja' }, h('h2', { cls: 't-titulo', id: 'dlg-t', tabindex: '-1' }, titulo), boton('redondo', I('cerrar'), cerrar, { 'aria-label': 'Cerrar' })), ...[bajada && h('p', { cls: 'bajada' }, bajada), ...x].flat(Infinity).filter(Boolean));
    if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; $('dlg-t').focus({ preventScroll: true }); $('dlg-t').style.outline = 'none';
  }
  const cartel = (t, x) => hoja(t, x, boton('btn ancho', 'Entendido', cerrar));
  const refrescar = async () => { const x = await pedirAdentro('yo'); if (x?.ok) yo = x; return x?.ok; };

  function agregar(nombre) {
    const sigue = async (r) => {
      if (!r) return null;
      if (r.ok) { if (await refrescar()) { cerrar(); sel = yo.personas[yo.personas.length - 1].id; if (vista !== 'inicio') irA('inicio'); cargar(); toast(`${r.nombre || 'Listo, ya'} está en tu cuenta`); } return null; }
      if (r.pide !== 'ult4') return r;
      hoja(`${r.nombre} ya es paciente`, 'Confirmá el celular que tiene en el consultorio.', formulario([cUlt4()], 'Agregar', async (d) => sigue(await pedirAdentro('agregar-persona', { token: r.token, ult4: d.ult4 })))); return null;
    };
    hoja(nombre ? `Ahora sumá a ${nombre}` : 'Agregar a alguien', 'El frente de su DNI. Después vas a poder sacarle turnos y ver su boca.', cajaDni(async (imagen) => sigue(await pedirAdentro('agregar-persona', { imagen }))));
  }
  function hojaPersona(p) {
    hoja(p.completo, null, h('div', { cls: 'centro', style: 'margin:10px 0 20px' }, avatar(p, 96)), h('div', { cls: 'grupo con-linea' }, filaAccion('camara', p.foto ? 'Cambiar foto' : 'Poner foto', () => hojaFoto(p)), filaAccion('persona', 'Datos personales', (e) => verDatos(p, e.currentTarget)), filaAccion('basura', 'Quitar de mi cuenta', () => quitar(p), 'rojo')));
  }
  function quitar(p) {
    const zona = h('div');
    hoja(`¿Quitar a ${p.nombre}?`, 'Sus turnos no se cancelan. Solo dejás de verlos desde tu cuenta.', zona, boton('btn peligro ancho', 'Quitar', async (e) => {
      const b = e.currentTarget; b.disabled = true; const r = await pedirAdentro('quitar-persona', { id: p.id }); if (!r) return; b.disabled = false;
      if (!r.ok) { zona.replaceChildren(aviso(r)); return; } guardados.delete(p.id); await refrescar(); cerrar(); if (sel === p.id) { sel = 'yo'; cargar(); } else dibujar(); toast(`Quitamos a ${p.nombre}`);
    }), boton('btn plano ancho', 'Cancelar', cerrar));
  }
  function cambiarClave() {
    hoja('Cambiar contraseña', null, h('div', { style: 'height:12px' }), formulario([cClave('Contraseña actual', 'actual'), cClave('Contraseña nueva', 'clave', true)], 'Guardar', async (d) => { const r = await pedirAdentro('cambiar-clave', d); if (!r?.ok) return r; cerrar(); toast('Contraseña cambiada'); return null; }));
  }
  function borrar() {
    hoja('¿Eliminar tu cuenta?', 'Se borran tu acceso y tu foto. Tus turnos y tu historia siguen en el consultorio.', formulario([cClave('Tu contraseña', 'clave')], 'Eliminar mi cuenta', async (d) => { const r = await pedirAdentro('eliminar', d); if (!r?.ok) return r; cerrar(); limpiar(); entrar(aviso({ message: 'Tu cuenta se eliminó.' }, true)); return null; }, 'peligro'), boton('btn plano ancho', 'Cancelar', cerrar));
  }
  async function salir() { const r = await pedir('salir'); if (!r.ok) { cartel('No se pudo cerrar la sesión', r.message); return; } limpiar(); entrar(); }

  // ---------- Foto de perfil ----------
  function hojaFoto(p, error) {
    const mio = p.id === 'yo', usar = (a) => recortar(p, a), zona = h('div', {}, error && aviso(error));
    const quita = async (e) => { const b = e.currentTarget; b.disabled = true; const r = await pedirAdentro('foto-perfil', { id: p.id, imagen: null }); if (!r) return; b.disabled = false; if (r.ok) { ponerFoto(p, ''); toast('Foto quitada'); } else zona.replaceChildren(aviso(r)); };
    hoja(mio ? 'Tu foto' : `Foto de ${p.nombre}`, `También la ve el consultorio en ${mio ? 'tu' : 'su'} ficha.`, zona, h('div', { cls: 'centro', style: 'margin:4px 0 24px' }, avatar(p, 148)),
      tactil ? [botonArchivo('btn ancho', 'camara', 'Sacar una foto', mio ? 'user' : 'environment', usar), h('div', { style: 'height:10px' }), botonArchivo('btn suave ancho', 'imagen', 'Elegir de mis fotos', null, usar)] : botonArchivo('btn ancho', 'imagen', 'Elegir una foto', null, usar),
      p.foto && boton('btn plano ancho', 'Quitar la foto', quita, { style: 'color:var(--error)' }));
  }
  function ponerFoto(p, version) { const q = yo.personas.find((x) => x.id === p.id); if (q) q.foto = version; cerrar(); const y = scrollY; dibujar(); scrollTo(0, y); }
  async function recortar(p, archivo) {
    let img; try { img = await abrirImagen(archivo); if (!img.naturalWidth) throw new Error('vacía'); } catch { hojaFoto(p, { message: 'Esa foto no se pudo abrir. Probá con otra.' }); return; }
    // La foto se mueve y se agranda debajo de un círculo fijo. El navegador ya aplica la orientación de la cámara.
    const W = img.naturalWidth, H = img.naturalHeight, MAX = 4; let z = 1, x = 0, y = 0, D = 0; const dedos = new Map();
    const marco = h('div', { cls: 'recorte', tabindex: '0', role: 'group', 'aria-label': 'Encuadre de la foto. Movela con las flechas.' }, img), zona = h('div');
    const rango = h('input', { type: 'range', min: '1', max: String(MAX), step: '0.01', value: '1', 'aria-label': 'Acercar la foto' });
    const escala = () => (D / Math.min(W, H)) * z, tope = (v, lado) => { const m = Math.max(0, (lado * escala() - D) / 2); return Math.min(m, Math.max(-m, v)); };
    const poner = () => { x = tope(x, W); y = tope(y, H); img.style.transform = `translate(${x}px, ${y}px) scale(${escala()}) translate(-50%, -50%)`; rango.value = String(z); };
    const zoom = (n) => { n = Math.min(MAX, Math.max(1, n)); x *= n / z; y *= n / z; z = n; poner(); };
    const medir = () => { const antes = D; D = marco.clientWidth; if (antes) { x *= D / antes; y *= D / antes; } marco.style.setProperty('--d', `${D}px`); poner(); };
    marco.addEventListener('pointerdown', (e) => { marco.setPointerCapture(e.pointerId); dedos.set(e.pointerId, [e.clientX, e.clientY]); });
    marco.addEventListener('pointermove', (e) => {
      const a = dedos.get(e.pointerId); if (!a) return; const b = [e.clientX, e.clientY], otro = [...dedos].find(([id]) => id !== e.pointerId)?.[1]; dedos.set(e.pointerId, b);
      const n = dedos.size; x += (b[0] - a[0]) / n; y += (b[1] - a[1]) / n;
      if (otro) { const d = (q) => Math.hypot(q[0] - otro[0], q[1] - otro[1]) || 1; zoom(z * (d(b) / d(a))); } else poner();
    });
    ['pointerup', 'pointercancel'].forEach((ev) => marco.addEventListener(ev, (e) => dedos.delete(e.pointerId)));
    marco.addEventListener('wheel', (e) => { e.preventDefault(); zoom(z * Math.exp(-e.deltaY / 400)); }, { passive: false });
    marco.addEventListener('keydown', (e) => { const m = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[e.key]; if (m) { e.preventDefault(); x += m[0]; y += m[1]; poner(); } else if (e.key === '+' || e.key === '-') zoom(z + (e.key === '+' ? 0.2 : -0.2)); });
    rango.addEventListener('input', () => zoom(Number(rango.value)));
    const exportar = () => {
      const c = h('canvas'), k = escala(), lado = D / k; c.width = 512; c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 512); g.imageSmoothingQuality = 'high';
      g.drawImage(img, W / 2 - x / k - lado / 2, H / 2 - y / k - lado / 2, lado, lado, 0, 0, 512, 512);
      let b = ''; for (const q of [0.85, 0.7, 0.5]) { b = c.toDataURL('image/jpeg', q).split(',')[1]; if (b.length <= 700000) break; } return b;
    };
    const guardar = boton('btn ancho', 'Guardar', async () => {
      guardar.disabled = true; guardar.textContent = 'Guardando…'; zona.replaceChildren(); const r = await pedirAdentro('foto-perfil', { id: p.id, imagen: exportar() }); if (!r) return;
      if (r.ok) { ponerFoto(p, r.foto); toast('Foto guardada'); return; } guardar.disabled = false; guardar.textContent = 'Guardar'; zona.replaceChildren(aviso(r));
    });
    hoja('Encuadrá la foto', null, h('div', { style: 'height:8px' }), zona, marco, h('div', { cls: 'zoom' }, I('persona'), rango, I('persona')), guardar, boton('btn plano ancho', 'Elegir otra', () => hojaFoto(p)));
    const ro = new ResizeObserver(() => { if (marco.isConnected && dlg.open) medir(); else { ro.disconnect(); URL.revokeObjectURL(img.src); } }); ro.observe(marco); medir();
  }

  // ---------- Arranque ----------
  const hash = new URLSearchParams(location.hash.slice(1)), clave = hash.get('clave'), codigo = hash.get('c');
  if (clave || codigo) history.replaceState(null, '', location.pathname); // el link de un solo uso no queda en la barra ni en el historial
  let abierta = false; try { abierta = localStorage.getItem('cuenta-abierta') === '1'; } catch { /* sin almacenamiento */ }
  if (abierta && !clave) { document.body.classList.remove('afuera'); vista = vistaDeUrl(); armarNav(); nav.inert = true; nav.querySelector(`[data-v=${vista}]`).setAttribute('aria-current', 'page'); app.append(h('div', { cls: 'cabeza' }, h('div', { cls: 'hueso cab' })), esqueleto(vista === 'cuenta' ? 'turnos' : vista)); app.querySelectorAll('.dibujo').forEach(encuadrar); }
  const listo = () => { nav.inert = false; };
  if (clave) claveNueva(clave);
  else if (codigo) pedir('yo').then((r) => (r.ok || r.pausada ? inicio() : crear(codigo))).finally(listo);
  else inicio().finally(listo);
})();
