// Cuenta del paciente. Todo lo que se muestra viene de /api/cuenta (lib/cuentas.js), que decide qué se puede ver.
(() => {
  const $ = (id) => document.getElementById(id);
  const app = $('app'), dlg = $('dlg'), nav = $('nav'), I = window.Icono;
  const WA = 'https://wa.me/5403442457764', MAPA = 'https://maps.app.goo.gl/JcMe2oVg2H4TuPKJ9';
  const ancha = matchMedia('(min-width: 900px)'), tactil = matchMedia('(pointer: coarse)').matches;
  const afuera = { target: '_blank', rel: 'noopener' };
  // Desde /admin se mira la app de cualquier paciente (?ver=ficha). Es solo lectura: lo controla el servidor.
  const VER = new URLSearchParams(location.search).get('ver') || ''; let claveVer = '';
  try { if (VER) claveVer = sessionStorage.getItem('adminKey') || ''; } catch { /* sin almacenamiento */ }
  const RUTA = location.pathname + (VER ? `?ver=${encodeURIComponent(VER)}` : ''), soloMira = 'Estás mirando la app de un paciente: acá no se cambia nada.';

  // Crea elementos sin innerHTML: los nombres y textos nunca se interpretan como HTML.
  function h(tag, props = {}, ...hijos) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k === 'on') Object.entries(v).forEach(([a, f]) => e.addEventListener(a, f)); else if (k in e && k !== 'list' && typeof v !== 'string') e[k] = v; else e.setAttribute(k === 'cls' ? 'class' : k, v === true ? '' : v); }
    hijos.flat(Infinity).forEach((x) => { if (x != null && x !== false) e.append(x); }); return e;
  }
  const boton = (cls, txt, click, extra = {}) => h('button', { type: 'button', cls, on: { click }, ...extra }, txt);
  async function pedir(accion, datos = {}) {
    try {
      const r = await fetch('/api/cuenta', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(VER ? { 'X-Ver-Ficha': VER, 'X-Prueba-Key': claveVer } : {}) }, body: JSON.stringify({ accion, ...(accion === 'yo' ? { app: window.Instalar.enApp() } : {}), ...datos }) });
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
  function toast(t) { const x = h('div', { cls: 'toast' }, t); $('avisos').replaceChildren(x); setTimeout(() => x.remove(), 2800); }

  // ---------- Formularios ----------
  let nCampo = 0;
  function campo(label, props) {
    const id = `c${nCampo += 1}`, inp = h('input', { id, autocapitalize: 'none', spellcheck: 'false', ...props });
    const ver = props.type === 'password' && boton('ojito', I('ojo'), () => { const v = inp.type === 'password'; inp.type = v ? 'text' : 'password'; ver.replaceChildren(I(v ? 'ojono' : 'ojo')); ver.setAttribute('aria-label', `${v ? 'Ocultar' : 'Mostrar'} contraseña`); inp.focus(); }, { 'aria-label': 'Mostrar contraseña' });
    return h('div', { cls: 'fc' }, h('label', { for: id }, label), inp, ver);
  }
  const cCorreo = () => campo('Correo', { name: 'email', type: 'email', autocomplete: 'email', inputmode: 'email' });
  const cEntrar = () => campo('Correo o DNI', { name: 'email', type: 'text', autocomplete: 'username', inputmode: 'email' });
  // Un correo que parece mal escrito se pregunta una vez; si insiste, vale.
  let avisado = '';
  const correoDudoso = (e) => { const s = window.Correo?.sugerir(e); if (!s || avisado === e) return null; avisado = e; return { ok: false, campo: 'email', message: `Fijate el correo: ¿no será ${s}? Si está bien como lo escribiste, tocá de nuevo el botón.` }; };
  const cClave = (label, name, nueva) => campo(label, { name, type: 'password', autocomplete: nueva ? 'new-password' : 'current-password', placeholder: nueva && '8 o más caracteres' });
  // Contraseña nueva: se escribe dos veces, cada una con su ojito.
  const cClaveNueva = (label = 'Contraseña') => [cClave(label, 'clave', true), campo('Repetila', { name: 'clave2', type: 'password', autocomplete: 'new-password', placeholder: 'La misma otra vez' })];
  const cUlt4 = () => campo('Celular', { name: 'ult4', inputmode: 'numeric', maxlength: '4', autocomplete: 'off', placeholder: 'Últimos 4 números', 'aria-label': 'Celular, últimos 4 números' });
  // Aviso arriba y botón que se bloquea mientras espera.
  function formulario(campos, texto, enviar, cls = '') {
    const zona = h('div'), b = h('button', { cls: `btn ancho ${cls}`, type: 'submit' }, texto);
    const f = h('form', { novalidate: true, on: { submit: async (e) => {
      e.preventDefault(); if (b.disabled) return; b.disabled = true; b.textContent = 'Un momento…'; zona.replaceChildren(); [...f.elements].forEach((x) => x.removeAttribute('aria-invalid'));
      const d = Object.fromEntries(new FormData(f)), distintas = 'clave2' in d && d.clave !== d.clave2; delete d.clave2;
      const r = distintas ? { ok: false, campo: 'clave2', message: 'Las dos contraseñas no son iguales. Tocá el ojito para verlas.' } : await enviar(d);
      b.disabled = false; b.textContent = texto;
      if (r) { zona.replaceChildren(aviso(r, r.ok)); const c = r.campo && f.elements[r.campo]; if (c) { c.setAttribute('aria-invalid', 'true'); c.focus(); } }
    } } }, zona, h('div', { cls: 'grupo' }, campos), b);
    return f;
  }

  // ---------- Pantallas de afuera ----------
  function puerta({ titulo, bajada, paso, volver }, ...x) {
    document.body.classList.add('afuera'); nav.replaceChildren(); $('avisos').replaceChildren(); document.title = `${titulo} | Od. Franco Vinzón`;
    const t = h('h1', { cls: 't-grande', tabindex: '-1' }, titulo);
    app.replaceChildren(h('div', { cls: 'puerta entra' },
      volver ? h('div', { cls: 'paso' }, boton('redondo', I('atras'), volver, { 'aria-label': 'Volver' }), paso && h('div', { cls: 'tramos', 'aria-hidden': 'true' }, [1, 2, 3].map((n) => h('i', { cls: n < paso ? 'ya' : n === paso ? 'ahora' : '' }))), paso && h('span', { cls: 'oculto' }, `Paso ${paso} de 3`))
        : h('div', { cls: 'arriba' }, !window.Instalar.enApp() && h('a', { cls: 'al-inicio', href: '/', 'aria-label': 'Volver a la página principal' }, I('atras')), h('a', { cls: 'marca-arriba', href: '/', 'aria-label': 'Ir al sitio del consultorio' }, h('img', { src: '/assets/logo-horizontal.png', alt: 'Franco Vinzón Odontólogo', width: 114, height: 33 }))),
      t, bajada && h('p', { cls: 'bajada' }, bajada), ...x));
    scrollTo(0, 0); t.focus({ preventScroll: true });
    // El botón atrás del teléfono, desde cualquier paso, vuelve a la entrada en vez de salir de la página.
    if (volver && !history.state?.puerta) history.pushState({ puerta: true }, '', RUTA);
  }
  const volverAEntrar = () => { if (history.state?.puerta) history.back(); else entrar(); };

  function entrar(msg) {
    if (location.hash) history.replaceState(null, '', RUTA);
    puerta({ titulo: 'Entrá a tu cuenta' }, msg,
      formulario([cEntrar(), cClave('Contraseña', 'clave')], 'Entrar', async (d) => { if (!d.email.trim()) return { ok: false, campo: 'email', message: 'Escribí tu correo o tu DNI.' }; if (!d.clave) return { ok: false, campo: 'clave', message: 'Escribí tu contraseña.' }; const r = await pedir('ingresar', d); if (!r.ok) return r; creada = true; await inicio(); return null; }),
      h('div', { cls: 'pie-puerta' }, boton('enlace', 'Crear mi cuenta', () => porDni()), boton('enlace gris', 'Olvidé mi contraseña', olvide)));
  }
  // Sin conexión no se pide la contraseña: la sesión sigue abierta y alcanza con reintentar.
  function sinConexion(r, otra) {
    puerta({ titulo: 'No pudimos abrir tu cuenta' }, aviso(r), boton('btn ancho', 'Probar de nuevo', async (e) => { const b = e.currentTarget; b.disabled = true; b.textContent = 'Un momento…'; await otra(); }));
  }
  function olvide() {
    puerta({ titulo: 'Recuperá tu cuenta', bajada: 'Te mandamos a tu correo un link para crear una contraseña nueva.', volver: volverAEntrar }, formulario([cEntrar()], 'Mandar el link', (d) => pedir('recuperar', d)), h('div', { cls: 'pie-puerta' }, h('a', { cls: 'enlace', href: WA, ...afuera }, 'No me llega el correo')));
  }
  function claveNueva(t) {
    puerta({ titulo: 'Contraseña nueva', bajada: 'Se cierran las sesiones abiertas en otros teléfonos.' },
      formulario(cClaveNueva(), 'Guardar y entrar', async (d) => { const r = await pedir('nueva-clave', { t, clave: d.clave }); if (!r.ok) return r; await inicio(); return null; }),
      h('div', { cls: 'pie-puerta' }, boton('enlace', 'Pedir otro link', olvide)));
  }

  // ---------- Crear cuenta ----------
  function crear(codigo) {
    const lista = h('div', { cls: 'grupo' });
    const ir = async (para) => {
      const bs = [...lista.children]; bs.forEach((b) => { b.disabled = true; });
      const r = await pedir('identificar', { codigo, para });
      if (r.ok) pasoFoto(r.token, para === 'otro' ? r.quien : null, () => crear(codigo)); else porDni(aviso(r));
    };
    const op = (t, s, para) => boton('fila', [h('span', { cls: 'cuerpo-fila' }, h('b', {}, t), s && h('span', { cls: 't-sec' }, s)), I('chevron', 'chev')], () => ir(para));
    lista.append(op('Para mí', null, 'yo'), op('Para alguien a mi cargo', 'La cuenta queda a tu nombre.', 'otro'));
    puerta({ titulo: '¿Para quién es el turno?', paso: 1, volver: volverAEntrar }, lista, h('div', { cls: 'pie-puerta' }, boton('enlace', 'Ya tengo cuenta', volverAEntrar)));
  }
  function porDni(msg) {
    // Cualquiera puede crear su cuenta: alcanza con la foto del DNI.
    puerta({ titulo: 'Creá tu cuenta', bajada: 'Empezá con una foto del frente de tu DNI, sin reflejos.', paso: 1, volver: volverAEntrar }, msg,
      cajaDni(async (imagen) => { const t = await pedir('identificar', { libre: true }); if (!t.ok) return t; return trasFoto(await pedir('foto', { token: t.token, imagen })); }));
  }

  // ---------- Con el QR que muestra Ayelén en el consultorio: sin foto del DNI ----------
  // `pendiente`: la persona del QR que se suma apenas el adulto entra o crea su cuenta. Sobrevive si el celular recarga la página.
  const pendiente = (v) => { try { if (v === undefined) return sessionStorage.getItem('qr-sumar') || ''; if (v) sessionStorage.setItem('qr-sumar', v); else sessionStorage.removeItem('qr-sumar'); } catch { /* sin almacenamiento */ } return ''; };
  const cDni = () => campo('DNI', { name: 'dni', inputmode: 'numeric', maxlength: '10', autocomplete: 'off', placeholder: 'Sin puntos' });
  const cCelular = () => campo('Celular', { name: 'telefono', type: 'tel', inputmode: 'tel', autocomplete: 'tel-national', placeholder: '3442 123456' });
  async function conQr(qr) {
    const r = await pedir('qr', { qr }); if (!r.ok) { if (r.vencido || r.whatsapp) entrar(aviso(r)); else { history.replaceState(null, '', `${RUTA}#qr=${encodeURIComponent(qr)}`); sinConexion(r, () => conQr(qr)); } return; } // con mala señal el código no se pierde, ni al recargar
    if (location.hash) history.replaceState(null, '', RUTA);
    const sumar = async () => { pendiente(qr); await inicio(); };
    if (r.suya) { await sumar(); return; }
    if (r.sesion) {
      puerta({ titulo: `¿Sumamos a ${r.nombre} a tu cuenta?`, bajada: 'Vas a poder ver y manejar sus turnos desde tu celular.' }, boton('btn ancho', `Sumar a ${r.nombre}`, (e) => { e.currentTarget.disabled = true; sumar(); }),
        h('div', { cls: 'pie-puerta' }, !r.menor && !r.existe && boton('enlace', `Crear la cuenta de ${r.nombre}`, async () => { await pedir('salir'); limpiar(); altaQr(qr, r); }), boton('enlace gris', 'Ahora no', () => inicio())));
      return;
    }
    // Si la cuenta esperaba que confirmaran quién es, al entrar queda confirmada: el QR se lo mostraron en persona.
    if (r.existe) { pendiente(qr); entrar(aviso({ message: `Ya tenés una cuenta con ${r.existe}. Entrá con ese correo o con tu DNI.` }, true)); } else if (r.menor) tutorQr(qr, r); else altaQr(qr, r);
  }
  function altaQr(qr, r) {
    puerta({ titulo: `Hola, ${r.nombre}`, bajada: 'Poné tu correo, elegí una contraseña y listo.' }, formulario([r.pideDni && cDni(), r.pideTel && cCelular(), cCorreo(), ...cClaveNueva()].filter(Boolean), 'Crear mi cuenta', async (d) => {
      const duda = correoDudoso(d.email); if (duda) return duda;
      const x = await pedir('qr-crear', { ...d, qr });
      if (x.ok) { creada = true; bienvenida(r.nombre, () => inicio()); return null; }
      if (x.existe || x.vencido) { entrar(aviso(x, !!x.existe)); return null; } if (x.menor) { tutorQr(qr, r); return null; }
      return x;
    }), h('div', { cls: 'pie-puerta' }, boton('enlace', `${r.nombre} está a mi cargo`, () => tutorQr(qr, r))));
  }
  function tutorQr(qr, r) {
    pendiente(qr);
    puerta({ titulo: `Sumemos a ${r.nombre}`, bajada: `Entrá a tu cuenta o creala, y ${r.nombre} queda con vos.` }, boton('btn ancho', 'Ya tengo cuenta', () => entrar()), boton('btn suave ancho', 'Crear mi cuenta', () => porDni(), { style: 'margin-top:10px' }));
  }
  // Suma a la persona del QR antes de mostrar la cuenta. Si a su ficha le falta el DNI, lo pide.
  async function sumarPendiente(dni) {
    const x = await pedir('qr-sumar', { qr: pendiente(), dni });
    if (x.pideDni) {
      if (dni) return x;
      puerta({ titulo: `Falta el DNI de ${x.nombre}`, bajada: 'Es para guardarlo en su ficha.' }, formulario([cDni()], 'Seguir', async (d) => { const y = await sumarPendiente(d.dni || '0'); if (y?.pideDni) return y; await inicio(); return null; }), h('div', { cls: 'pie-puerta' }, boton('enlace gris', 'Más tarde', () => { pendiente(''); inicio(); })));
      return { espera: true };
    }
    if (x.message !== 'No hay conexión. Probá de nuevo.') pendiente('');
    return x;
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
    return h('label', { cls: `${cls} archivo` }, icono && I(icono), texto, inp);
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
    const botones = tactil ? [botonArchivo('btn ancho', 'camara', 'Sacar la foto', 'environment', usar), botonArchivo('btn plano ancho', null, 'Elegir una que ya tengo', null, usar)] : [botonArchivo('btn ancho', 'imagen', 'Elegir la foto', null, usar)];
    visor.addEventListener('click', () => { if (!visor.classList.contains('leyendo')) botones[0].lastChild.click(); });
    return h('div', {}, zona, visor, h('div', {}, botones), h('p', { cls: 't-nota reserva' }, 'La foto no se guarda.'));
  }
  function trasFoto(r, hijo) {
    if (r.pide === 'ult4') { pasoUlt4(r.token, (x) => trasFoto(x, hijo), r.libre); return null; }
    if (r.existe) { entrar(aviso({ message: `Ya tenés una cuenta con ${r.email}. Entrá con ese correo o con tu DNI.` }, true)); return null; }
    if (r.reiniciar) { porDni(aviso(r)); return null; }
    if (!r.ok) return r;
    pasoCorreo(r, hijo); return null;
  }
  function pasoFoto(token, hijo, atras) {
    const sigue = (r) => trasFoto(r, hijo);
    puerta({ titulo: hijo ? 'Ahora, tu DNI' : 'Tu DNI', bajada: hijo ? `El tuyo, no el de ${hijo}. El frente, sin reflejos.` : 'El frente, sin reflejos.', paso: 2, volver: atras }, cajaDni(async (imagen) => sigue(await pedir('foto', { token, imagen }))));
  }
  function pasoUlt4(token, sigue, libre) {
    const nada = libre && boton('enlace', 'No tengo ese número', async () => { nada.disabled = true; const r = await pedir('sin-verificar', { token }); nada.disabled = false; const e = sigue(r); if (e) toast(e.message); });
    puerta({ titulo: 'Confirmá tu celular', bajada: libre ? 'Ya sos paciente. Es para mostrarte tu historia solo a vos.' : 'El que tiene el consultorio.', paso: 2, volver: volverAEntrar }, formulario([cUlt4()], 'Seguir', async (d) => sigue(await pedir('foto-ult4', { token, ult4: d.ult4 }))), libre && h('div', { cls: 'pie-puerta' }, nada));
  }
  function pasoCorreo(r, hijo) {
    puerta({ titulo: `Hola, ${r.nombre}`, paso: 3, volver: volverAEntrar }, formulario([r.pideTel && campo('Celular', { name: 'telefono', type: 'tel', inputmode: 'tel', autocomplete: 'tel-national', placeholder: '3442 123456' }), cCorreo(), ...cClaveNueva()].filter(Boolean), 'Crear mi cuenta', async (d) => {
      const duda = correoDudoso(d.email); if (duda) return duda;
      const x = await pedir('crear', { ...d, token: r.token });
      if (x.ok) { creada = true; bienvenida(r.nombre, async () => { if (hijo && window.Instalar.hace_falta()) { sumarHijo(hijo); return; } await inicio(); if (hijo && yo) agregar(hijo); }); return null; }
      if (x.existe) { entrar(aviso(x, true)); return null; } if (x.reiniciar) { porDni(aviso(x)); return null; }
      return x;
    }));
  }

  // En el celular todavía falta instalar la app: el hijo del turno se suma antes, si no queda sin vincular.
  function sumarHijo(n) {
    const sigue = (r) => {
      if (r.ok) { inicio(); return null; } if (r.pide !== 'ult4') return r;
      puerta({ titulo: `${r.nombre} ya es paciente`, bajada: 'Confirmá el celular que tiene en el consultorio.' }, formulario([cUlt4()], 'Agregar', async (d) => sigue(await pedir('agregar-persona', { token: r.token, ult4: d.ult4 }))), h('div', { cls: 'pie-puerta' }, boton('enlace gris', 'Más tarde', () => inicio()))); return null;
    };
    puerta({ titulo: `Ahora sumá a ${n}`, bajada: 'Sacale una foto al frente de su DNI.' }, cajaDni(async (imagen) => sigue(await pedir('agregar-persona', { imagen }))), h('div', { cls: 'pie-puerta' }, boton('enlace gris', 'Más tarde', () => inicio())));
  }

  // ---------- Bienvenida: una vez, al crear la cuenta ----------
  function bienvenida(nombre, seguir) {
    const P = [
      [null, `¡Listo, ${nombre}! Te damos la bienvenida a Mi Consultorio`, 'Desde ahora tenés todo lo de tu boca en un solo lugar.'],
      ['calendario', 'Tus turnos, sin llamar', 'Sacá, cambiá o confirmá tu turno a la hora que quieras.'],
      ['diente', 'Tu boca, explicada', 'Mirá qué se te hizo, en qué diente y cuándo te toca volver.'],
      ['familia', 'También para tu familia', 'Sumá a tus hijos o a quien tengas a cargo, y llevá los turnos de todos juntos.'],
    ];
    let i = 0;
    const fin = (b) => { b.disabled = true; seguir(); };
    const ver = () => {
      const [ic, t, d] = P[i], ultimo = i === P.length - 1, titulo = h('h1', { cls: 't-grande', tabindex: '-1' }, t);
      document.body.classList.add('afuera'); nav.replaceChildren(); $('avisos').replaceChildren(); document.title = 'Bienvenida | Od. Franco Vinzón';
      app.replaceChildren(h('div', { cls: 'puerta bienvenida entra' },
        h('div', { cls: 'bv-cuerpo' }, ic ? h('span', { cls: 'bv-ico' }, I(ic)) : h('img', { cls: 'bv-ico', src: '/assets/app/icono-192.png', alt: '', width: 88, height: 88 }), titulo, h('p', { cls: 'bajada' }, d)),
        h('div', { cls: 'bv-puntos', 'aria-hidden': 'true' }, P.map((_, n) => h('i', { cls: n === i ? 'ahora' : '' }))), h('span', { cls: 'oculto' }, `${i + 1} de ${P.length}`),
        boton('btn ancho', ultimo ? 'Empezar' : 'Seguir', (e) => { if (ultimo) fin(e.currentTarget); else { i += 1; ver(); } }), !ultimo && boton('enlace gris', 'Saltar', (e) => fin(e.currentTarget))));
      scrollTo(0, 0); titulo.focus({ preventScroll: true });
    };
    ver();
  }

  // ---------- Adentro ----------
  let yo = null, sel = 'yo', datos = null, vista = 'inicio', leche = null, pieza = null, familia = null, leido = 0, creada = false; const guardados = new Map(); // creada: ya hay sesión, aunque todavía se vea la bienvenida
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
  const recordar = (v) => { if (VER) return; try { if (v) localStorage.setItem('cuenta-abierta', '1'); else localStorage.removeItem('cuenta-abierta'); } catch { /* sin almacenamiento */ } };
  const limpiar = () => { guardados.clear(); familia = null; creada = false; marcaAvisos(false); yo = null; datos = null; sel = 'yo'; vista = 'inicio'; pieza = null; leche = null; recordar(false); };

  async function inicio() {
    let r = await pedir('yo');
    if (r.pausada) return puerta({ titulo: 'Todavía no está disponible', bajada: 'Muy pronto vas a poder manejar tus turnos desde acá.' }, h('a', { cls: 'btn ancho', href: WA }, 'Escribir por WhatsApp'));
    if (!r.ok) { if (r.sesion !== false) return sinConexion(r, inicio); recordar(false); return entrar(); }
    let sumado = null;
    if (!VER && pendiente()) { sumado = await sumarPendiente(); if (sumado.espera) return; if (sumado.ok) { const y = await pedir('yo'); if (y.ok) r = y; } }
    // En el celular la cuenta se usa como aplicación: desde el navegador se explica cómo agregarla y no se muestra nada más.
    if (!VER && window.Instalar.hace_falta()) { yo = null; puerta({ titulo: `Hola, ${r.nombre}` }); $('app').inert = true; window.Instalar.abrir(async () => { const x = await pedir('salir'); if (!x.ok) return x.message; window.Instalar.cerrar(); $('app').inert = false; limpiar(); entrar(); }, r.email); return; }
    yo = r; recordar(true); document.body.classList.remove('afuera'); if (history.state?.puerta) history.replaceState(null, '', RUTA);
    renovarAvisos(); vista = vistaDeUrl(); armarNav(); if (!yo.personas.some((p) => p.id === sel)) sel = 'yo';
    const quiereTurno = location.hash === '#sacar'; if (quiereTurno) history.replaceState(null, '', RUTA);
    if (pideAvisos()) cartelAvisos(); else await cargar();
    if (sumado) { if (!sumado.ok) toast(sumado.message); else if (yo?.personas.length > 1 && sumado.nombre !== yo.nombre) toast(`${sumado.nombre} está en tu cuenta`); }
    if (quiereTurno && yo && datos?.ok && datos.online) sacar();
  }
  function armarNav() {
    nav.replaceChildren(h('a', { cls: 'logo', href: '/', 'aria-label': 'Ir al sitio del consultorio' }, h('img', { src: '/assets/logo-horizontal.png', alt: 'Franco Vinzón Odontólogo' })),
      ...VISTAS.map(([v, t, i]) => boton('', [I(i), h('span', {}, t)], () => irA(v), { 'data-v': v })), h('a', { cls: 'ayuda', href: WA, ...afuera }, I('mensaje'), 'Escribir al consultorio'));
  }
  function irA(v) {
    if (v === vista) { scrollTo({ top: 0, behavior: 'smooth' }); return; }
    history.pushState(null, '', v === 'inicio' ? RUTA : `#${v}`); vista = v; pieza = null; dibujar(true);
  }
  addEventListener('popstate', () => {
    if (dlg.open) cerrar();
    if (yo) { document.body.classList.remove('afuera'); vista = vistaDeUrl(); pieza = null; if (datos) dibujar(true); else cargar(); } else if (!history.state?.puerta) { if (creada) inicio(); else entrar(); }
  });
  ancha.addEventListener('change', () => { if (yo && vista === 'boca') dibujar(); });

  async function cargar(fresca) {
    const id = sel; if (fresca) guardados.delete(id);
    pieza = null; leche = null; datos = guardados.get(id) || null; dibujar(true); if (datos) return;
    const [r] = await Promise.all([pedirAdentro('persona', { id }), leerFamilia()]); if (!r || !yo || sel !== id) return;
    leido = Date.now(); datos = r; if (r.ok) guardados.set(id, r); if (vista !== 'cuenta') dibujar();
  }
  // El próximo turno de cada uno, para que el de un hijo se vea sin tener que elegirlo. Si falla, Inicio se ve igual.
  async function leerFamilia() { if (familia || VER || yo.personas.length < 2) return; const r = await pedir('familia'); if (r.ok) familia = r.turnos; }
  // La app queda abierta días en el celular: al volver se leen los turnos otra vez, sin mover la pantalla. Sin conexión queda lo que había.
  async function alVolver(ya) {
    if (document.hidden || !yo || !datos || dlg.open || document.querySelector('dialog[open]') || document.body.classList.contains('afuera') || (!ya && Date.now() - leido < 60000)) return;
    const id = sel; leido = Date.now(); const antes = familia; familia = null; const [r] = await Promise.all([pedirAdentro('persona', { id }), leerFamilia()]); if (!yo) return; familia ||= antes;
    if (!r?.ok) { leido = 0; return; } guardados.clear(); guardados.set(id, r); if (sel !== id) return;
    datos = r; if (vista === 'cuenta' || dlg.open || document.querySelector('dialog[open]')) return; const y = scrollY; dibujar(); scrollTo(0, y);
  }
  document.addEventListener('visibilitychange', () => alVolver());
  addEventListener('pageshow', (e) => { if (e.persisted) alVolver(true); }); // volvió con "atrás" después de cambiar o cancelar
  // nueva: cambió la pantalla (sube al principio, anima y lleva el foco al título).
  function dibujar(nueva) {
    nav.querySelectorAll('button').forEach((b) => { if (b.dataset.v === vista) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    nav.style.setProperty('--i', String(Math.max(0, VISTAS.findIndex(([v]) => v === vista))));
    const n = persona().nombre, titulo = { inicio: `Hola, ${yo.nombre}`, boca: esYo() ? 'Mi boca' : `La boca de ${n}`, turnos: esYo() ? 'Mis turnos' : `Turnos de ${n}`, cuenta: 'Cuenta' }[vista];
    const t = h('h1', { cls: 't-grande', tabindex: '-1' }, titulo); document.title = `${vista === 'inicio' ? 'Mi cuenta' : titulo} | Od. Franco Vinzón`;
    const cab = h('header', { cls: 'cabeza' }, vista === 'inicio' && h('div', { cls: 'marca-app' }, h('img', { src: '/assets/app/marca.webp', alt: '', width: 32, height: 21 }), h('span', {}, 'Mi Consultorio'), boton('yo', avatar(yo.personas[0], 32), () => irA('cuenta'), { 'aria-label': 'Ir a mi cuenta' })), t, vista !== 'cuenta' && yo.personas.length > 1 && gente());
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
    return h('div', { cls: 'gente', role: 'group', 'aria-label': 'Elegir persona' }, yo.personas.map((p) => boton('', [avatar(p, 28), h('span', { cls: 'una' }, p.id === 'yo' ? 'Yo' : p.nombre)], () => { if (sel !== p.id) { sel = p.id; cargar(); } }, { 'aria-pressed': String(p.id === sel), 'data-persona': p.id })),
      boton('mas', I('mas'), () => agregar(), { 'aria-label': 'Agregar a alguien' }));
  }
  function esqueleto(v) {
    const filas = (n) => h('div', { cls: 'grupo fantasma' }, Array.from({ length: n }, () => h('div', { cls: 'fila' }, h('div', { cls: 'cuerpo-fila' }, h('div', { cls: 'hueso l' }), h('div', { cls: 'hueso l' })))));
    const x = v === 'inicio' ? h('div', { cls: 'doble' }, h('div', { cls: 'hueso pas' }), h('div', {}, h('div', { cls: 'hueso tit' }), filas(3)))
      : v === 'boca' ? h('div', { cls: 'tarjeta boca' }, dibujo({ dientes: {}, uniones: [], orto: {} }, false, 'dibujo late'))
        : h('div', { cls: 'doble' }, h('div', {}, h('div', { cls: 'hueso tit' }), filas(2)), h('div', {}, h('div', { cls: 'hueso tit' }), filas(3)));
    return h('div', { role: 'status', 'aria-label': 'Cargando' }, x);
  }

  // ---------- Turnos ----------
  if (VER) addEventListener('click', (e) => { if (e.target.closest?.('a[href^="/turno/"]')) { e.preventDefault(); toast(soloMira); } }, true);
  const cambiar = (t) => `/turno/?eventId=${encodeURIComponent(t.id)}&cuenta=1`;
  // Con fecha, /turnos busca lugar cerca de ese día. `ya`: el motivo también está decidido.
  const linkTurno = (id, d, m, ya) => `/turnos/?cuenta=1&p=${encodeURIComponent(id)}${VER ? `&prueba=1&ver=${encodeURIComponent(VER)}` : ''}${d ? `&d=${d}${m ? `&m=${m}` : ''}${ya && m ? '&ya=1' : ''}` : ''}`;
  // La fecha del control de ESA persona viaja con el link. Si sus datos no están cargados, se piden.
  async function sacarPara(id) {
    let d = id === sel ? datos : guardados.get(id); if (!d?.ok) d = await pedirAdentro('persona', { id }); if (!d) return; if (d.ok) guardados.set(id, d);
    const s = d.control && d.sugerido; location.href = linkTurno(id, s && !s.abre && s.desde, s?.motivo);
  }
  // Con más de una persona en la cuenta, primero se elige para quién es.
  function sacar() {
    if (yo.personas.length < 2) { sacarPara('yo'); return; }
    hoja('¿Para quién es el turno?', null, h('div', { cls: 'grupo con-av' }, yo.personas.map((p) => boton('fila', [avatar(p, 40), h('span', { cls: 'cuerpo-fila' }, h('b', { cls: 'una' }, p.completo), p.id === 'yo' && h('span', { cls: 't-sec' }, 'Vos')), I('chevron', 'chev')], (e) => { dlg.querySelectorAll('.con-av button').forEach((b) => { b.disabled = true; }); e.currentTarget.setAttribute('aria-busy', 'true'); sacarPara(p.id); })), filaAccion('Agregar a otra persona', () => agregar(), 'marca')));
  }
  const botonSacar = () => (datos.online ? boton('btn ancho', 'Sacar un turno', sacar) : h('a', { cls: 'btn ancho', href: WA, ...afuera }, 'Pedir turno por WhatsApp'));
  const filaSacar = () => (datos.online ? boton('fila marca', 'Sacar otro turno', sacar) : h('a', { cls: 'fila marca', href: WA, ...afuera }, 'Pedir otro turno por WhatsApp'));
  const Larga = (iso) => larga(iso)[0].toUpperCase() + larga(iso).slice(1);
  // Lo mismo en la tarjeta de Inicio y en la hoja de cualquier otro turno.
  const cuerpoTurno = (t, titulo) => [h('div', { cls: 'cuando' }, h('div', { cls: 'linea' }, titulo && h('h2', {}, titulo), h('strong', { cls: 'num' }, t.hora)),
    h('div', { cls: 'linea chica' }, h('p', { cls: 't-sec' }, `${t.motivo} · ${falta(t.fecha).toLowerCase()}`), t.confirmado && h('span', { cls: 'confirmado' }, I('listo'), 'Confirmado')), t.tipo === 'sobreturno' && h('p', { cls: 'nota-aviso' }, 'Es un sobreturno: puede que esperes un rato.')),
  h('div', { cls: 'lugar' }, h('span', {}, 'Ameghino 410'), h('a', { cls: 'enlace', href: MAPA, ...afuera }, 'Cómo llegar')),
  !t.confirmado && h('div', { cls: 'voy' }, boton('btn ancho', 'Confirmar que voy', (e) => confirmar(t, e.currentTarget))),
  h('div', { cls: 'acciones' }, boton('btn', 'Guardar', () => { cerrar(); window.GuardarTurno.abrir(t); }), t.puedeCambiar ? h('a', { cls: 'btn plano', href: cambiar(t) }, 'Cambiar o cancelar') : h('a', { cls: 'btn plano', href: WA, ...afuera }, 'Avisar un cambio'))];
  // Avisa que va: en /gestion el turno pasa a "Confirmado".
  async function confirmar(t, b) {
    if (VER) { toast(soloMira); return; }
    b.disabled = true; b.textContent = 'Un momento…'; let r = null;
    try { for (const id of t.ids || [t.id]) { r = await (await fetch('/api/reservar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion: 'confirmar', eventId: id }) })).json(); if (!r?.success) break; } } catch { /* sin conexión */ }
    if (!r?.success) { b.disabled = false; b.textContent = 'Confirmar que voy'; toast('No se pudo confirmar. Probá de nuevo.'); return; }
    t.confirmado = true; cerrar(); const y = scrollY; dibujar(); scrollTo(0, y); toast('Listo, le avisamos al consultorio');
  }
  const pase = (t) => h('article', { cls: 'tarjeta pase', 'aria-label': 'Próximo turno' }, cuerpoTurno(t, Larga(t.fecha)));
  const filaTurno = (t) => boton('fila', [h('span', { cls: 'cuerpo-fila' }, h('b', {}, Larga(t.fecha)), h('span', { cls: 't-sec' }, t.motivo, t.tipo === 'sobreturno' && ' · Sobreturno', t.confirmado ? ' · Confirmado' : ' · Sin confirmar')), h('span', { cls: 'der num' }, t.hora), I('chevron', 'chev')], () => hoja(Larga(t.fecha), null, h('div', { cls: 'en-hoja' }, cuerpoTurno(t))));
  const filaLink = (t, s, href) => h('a', { cls: 'fila', href, ...afuera }, h('span', { cls: 'cuerpo-fila' }, t), s && h('span', { cls: 'der' }, s), I('chevron', 'chev'));

  function sinTurno() {
    // Sin verificar no se sabe si tiene turnos: no se le dice que no tiene.
    if (datos.porVerificar) return h('div', { cls: 'tarjeta vacio' }, h('h2', { cls: 't-titulo' }, vista === 'turnos' ? 'Falta confirmar que sos vos' : '¿Necesitás un turno?'), h('p', { cls: 't-sec' }, vista === 'turnos' ? 'Cuando el consultorio lo confirme, vas a ver acá tus turnos.' : 'Si ya habías sacado uno, no hace falta que saques otro.'), botonSacar());
    const c = datos.control, n = persona().nombre;
    const titulo = c?.vencido ? `${esYo() ? 'Te toca' : `A ${n} le toca`} ${{ ajuste: 'un ajuste de ortodoncia', seguir: esYo() ? 'seguir con tu tratamiento' : 'seguir con el tratamiento' }[c.motivo] || 'un control'}` : 'Sin turnos';
    const texto = !c ? '' : c.vencido ? 'Ya pasó el tiempo recomendado.' : `${c.motivo === 'seguir' ? 'Para seguir con el tratamiento, volvé' : `Próximo ${c.texto}`} desde el ${fecha(c.desde, { day: 'numeric', month: 'long' })}.`;
    return h('div', { cls: 'tarjeta vacio' }, h('h2', { cls: 't-titulo' }, titulo), texto && h('p', { cls: c.vencido ? 'nota-aviso' : 't-sec' }, texto), botonSacar());
  }
  // Una visita: qué se hizo, dónde y cuándo.
  const visita = (d) => h('li', { cls: 'fila' }, h('div', { cls: 'cuerpo-fila' }, d.trabajos.map((x) => [h('b', { style: 'display:block' }, nombreTrabajo(x)), x.piezas.length > 0 && h('span', { cls: 't-sec' }, dondeEsta(x.piezas))])), h('time', { cls: 'der', datetime: d.fecha }, corta(d.fecha)));
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  function filaConsultorio() {
    const c = datos.consultorio; if (!c) return null;
    const estado = () => h('span', { cls: `estado${c.abierto ? ' abierto' : ''}` }, h('i'), c.abierto ? `Abierto hasta las ${c.hasta}` : 'Cerrado ahora');
    const nd = new Date(`${hoy()}T12:00:00Z`).getUTCDay(), quien = c.abierto ? ['Escribir al consultorio', WA] : ['Tengo una urgencia', 'https://wa.me/543442403556?text=Hola!%20Tengo%20una%20urgencia%20dental'];
    const ver = () => hoja('El consultorio', null, h('p', { cls: 'bajada' }, estado()),
      h('dl', { cls: 'grupo horas' }, [1, 2, 3, 4, 5, 6].filter((d) => (c.horarios[d] || []).length).map((d) => [h('dt', { cls: d === nd ? 'hoy' : '' }, DIAS[d][0].toUpperCase() + DIAS[d].slice(1)), h('dd', { cls: `num${d === nd ? ' hoy' : ''}` }, c.horarios[d].map(([a, b]) => `${a} a ${b}`).join(' y '))])),
      h('div', { cls: 'grupo', style: 'margin-top:12px' }, filaLink('Cómo llegar', 'Ameghino 410', MAPA), filaLink(quien[0], null, quien[1])));
    return boton('fila', [h('span', { cls: 'cuerpo-fila' }, 'El consultorio'), h('span', { cls: 'der' }, estado()), I('chevron', 'chev')], ver);
  }
  // Lo que falta para tener todo en regla: verificación de identidad o datos por completar.
  function tarjetaPendiente() {
    if (datos.porVerificar) return h('section', { cls: 'tarjeta pendiente' }, h('h2', { cls: 't-titulo' }, 'Falta confirmar que sos vos'), h('p', { cls: 't-sec' }, 'Cuando el consultorio lo confirme, vas a ver acá tus turnos y tu historia.'), h('a', { cls: 'btn suave ancho', href: `${WA}?text=${encodeURIComponent('Hola! Creé mi cuenta en Mi Consultorio y necesito que confirmen que soy yo.')}`, ...afuera }, 'Avisar al consultorio'));
    if (!datos.faltan) return null;
    // Con uno o dos datos alcanza un renglón: la tarjeta grande queda para cuando falta casi todo.
    const CUAL = { fechaNacimiento: 'la fecha de nacimiento', telefono: 'el celular', domicilio: 'el domicilio', localidad: 'la localidad', obraSocial: 'la obra social' }, cual = (datos.faltaCual || []).map((k) => CUAL[k]).filter(Boolean);
    if (cual.length && cual.length < 3) return h('div', { cls: 'grupo' }, boton('fila', [h('span', { cls: 'cuerpo-fila' }, h('b', {}, esYo() ? 'Completá tus datos' : `Completá los datos de ${persona().nombre}`), h('span', { cls: 't-sec' }, `${cual.length > 1 ? 'Faltan' : 'Falta'} ${cual.join(' y ')}`)), I('chevron', 'chev')], (e) => verDatos(persona(), e.currentTarget)));
    return h('section', { cls: 'tarjeta pendiente' }, h('h2', { cls: 't-titulo' }, esYo() ? 'Completá tus datos' : `Completá los datos de ${persona().nombre}`), h('p', { cls: 't-sec' }, datos.faltan === 1 ? 'Falta un dato. Así no los tenés que dar en el consultorio.' : `Faltan ${datos.faltan}. Así no los tenés que dar en el consultorio.`), boton('btn suave ancho', 'Completar', (e) => verDatos(persona(), e.currentTarget)));
  }
  // ---------- Recordatorios al celular ----------
  const puedeAvisar = () => !VER && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const noAhora = () => { try { return Number(localStorage.getItem('avisos-despues') || 0) > Date.now(); } catch { return false; } };
  const deBase64 = (t) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (x) => x.charCodeAt(0));
  // El permiso solo no alcanza: queda anotado si este celular llegó a registrarse para recibirlos.
  const marcaAvisos = (v) => { try { if (v) localStorage.setItem('avisos-si', '1'); else localStorage.removeItem('avisos-si'); } catch { /* sin almacenamiento */ } };
  const avisosOn = () => { try { return Notification.permission === 'granted' && localStorage.getItem('avisos-si') === '1'; } catch { return false; } };
  async function suscribir() {
    const reg = await navigator.serviceWorker.register('/cuenta/sw.js', { scope: '/cuenta/' }); await navigator.serviceWorker.ready;
    const k = await pedirAdentro('avisos-clave'); if (!k?.ok) throw new Error('clave');
    const s = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: deBase64(k.clave) }));
    const r = await pedirAdentro('avisos-sumar', { suscripcion: s.toJSON() }); if (!r?.ok) throw new Error('sumar'); marcaAvisos(true);
  }
  async function activarAvisos(b, cartelPropio) {
    b.disabled = true; if (!b.closest('.fila')) b.textContent = 'Un momento…'; const p = await Notification.requestPermission().catch(() => 'default');
    if (p !== 'granted') { b.disabled = false; if (!cartelPropio) dibujar(); if (p === 'denied') cartel('Los recordatorios están bloqueados', 'Prendelos desde los ajustes de tu celular, en Notificaciones, Mi Consultorio.'); return; }
    try { await Promise.race([suscribir(), new Promise((_, no) => setTimeout(no, 10000))]); toast('Listo, te avisamos antes de cada turno'); } catch { toast('No se pudieron activar. Probá de nuevo desde Cuenta.'); } if (!cartelPropio) dibujar();
  }
  function hojaAvisos() {
    hoja('Recordatorios activados', 'Te avisamos el día antes de cada turno. Para apagarlos, entrá a los ajustes de tu celular, Notificaciones, Mi Consultorio.', boton('btn ancho', 'Mandarme una de prueba', async (e) => {
      const b = e.currentTarget; b.disabled = true; b.textContent = 'Enviando…'; let r = null;
      try { await Promise.race([suscribir(), new Promise((_, no) => setTimeout(no, 10000))]); const s = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); r = await pedirAdentro('avisos-probar', { suscripcion: s.toJSON() }); if (!r) return; } catch { /* sin suscripción */ }
      cerrar(); toast(r?.ok ? 'Enviada: te llega en unos segundos' : r?.message || 'No se pudo enviar. Probá de nuevo.');
    }), boton('btn plano ancho', 'Cerrar', cerrar));
  }
  // Si ya dio permiso, se renueva en silencio al abrir: los celulares cambian su dirección de avisos cada tanto.
  const renovarAvisos = async () => {
    if (!puedeAvisar() || Notification.permission !== 'granted') return; const antes = avisosOn();
    try { await suscribir(); } catch { const s = await navigator.serviceWorker.getRegistration('/cuenta/').then((r) => r?.pushManager.getSubscription()).catch(() => null); if (!s) marcaAvisos(false); }
    if (yo && vista === 'cuenta' && !dlg.open && antes !== avisosOn()) { const y = scrollY; dibujar(); scrollTo(0, y); }
  };
  // Antes de que el celular pregunte, se explica por qué conviene. Con "Ahora no" vuelve a aparecer a la semana.
  const CARTEL = 'avisos-cartel';
  const pideAvisos = () => { try { return window.Instalar.enApp() && puedeAvisar() && Notification.permission === 'default' && Number(localStorage.getItem(CARTEL) || 0) < Date.now(); } catch { return false; } };
  function cartelAvisos() {
    const titulo = h('h1', { cls: 't-grande', tabindex: '-1' }, 'Activá las notificaciones'), sigue = () => { document.body.classList.remove('afuera'); cargar(); };
    document.body.classList.add('afuera'); document.title = 'Notificaciones | Od. Franco Vinzón';
    app.replaceChildren(h('div', { cls: 'puerta bienvenida entra' },
      h('div', { cls: 'bv-cuerpo' }, h('span', { cls: 'bv-ico' }, I('campana')), titulo, h('p', { cls: 'bajada' }, 'Es importante: así te avisamos el día antes de tu turno y lo confirmás o cambiás con un toque.'), h('p', { cls: 't-nota', style: 'margin-top:14px' }, 'Ahora tu celular te va a preguntar. Tocá Permitir.')),
      boton('btn ancho', 'Activar notificaciones', async (e) => { const b = e.currentTarget; await activarAvisos(b, true); sigue(); }),
      boton('enlace gris', 'Ahora no', () => { try { localStorage.setItem(CARTEL, String(Date.now() + 7 * 864e5)); } catch { /* sin almacenamiento */ } sigue(); })));
    scrollTo(0, 0); titulo.focus({ preventScroll: true });
  }
  function tarjetaAvisos() {
    if (!puedeAvisar() || Notification.permission !== 'default' || noAhora()) return null;
    return h('section', { cls: 'tarjeta pendiente' }, h('h2', { cls: 't-titulo' }, 'Te recordamos tus turnos'), h('p', { cls: 't-sec' }, 'Un aviso el día antes, para confirmar o cambiar la fecha.'),
      h('div', { cls: 'dos-b' }, boton('btn suave', 'Activar', (e) => activarAvisos(e.currentTarget)), boton('btn plano', 'Ahora no', () => { try { localStorage.setItem('avisos-despues', String(Date.now() + 14 * 864e5)); } catch { /* sin almacenamiento */ } dibujar(); })));
  }

  // ---------- Lucía, con tu historia ----------
  const charlas = new Map();
  function abrirLucia() {
    const p = persona(), l = charlas.get(p.id) || []; charlas.set(p.id, l);
    const lista = h('div', { cls: 'lu-lista', 'aria-live': 'polite' }), inp = h('input', { type: 'text', name: 'pregunta', maxlength: '600', autocomplete: 'off', placeholder: 'Escribile a Lucía', 'aria-label': 'Tu pregunta', enterkeyhint: 'send' }), env = h('button', { type: 'submit', cls: 'lu-enviar', 'aria-label': 'Enviar', disabled: true }, I('enviar'));
    const abajo = () => { lista.scrollTop = lista.scrollHeight; };
    const BOTON = { turno: ['Sacar un turno', linkTurno(p.id)], urgencia: ['Escribir por la urgencia', 'https://wa.me/543442403556?text=Hola!%20Tengo%20una%20urgencia%20dental'], consultorio: ['Escribirle a Ayelén', WA] };
    const globo = (m) => { const x = h('div', { cls: `lu-m ${m.role === 'user' ? 'mio' : ''}` }, h('p', {}, m.content)); const b = m.boton === 'turno' && m.fecha ? [`Ver turnos desde el ${fecha(m.fecha, { day: 'numeric', month: 'long' })}`, linkTurno(p.id, m.fecha, m.motivo, true)] : BOTON[m.boton]; if (b) x.append(h('a', { cls: `btn ${m.boton === 'urgencia' ? 'peligro' : 'suave'}`, href: b[1], ...(b[1].startsWith('/') ? {} : afuera) }, b[0])); return x; };
    const ideas = () => { const n = esYo() ? '' : ` ${p.nombre}`; return h('div', { cls: 'lu-ideas' }, [esYo() ? '¿Cuándo me toca volver?' : `¿Cuándo le toca volver a${n}?`, '¿Qué se hizo la última vez?', 'Me molesta una muela'].map((t) => boton('', t, () => mandar(t)))); };
    const pintar = () => { lista.replaceChildren(h('div', { cls: 'lu-m' }, h('p', {}, `Hola ${yo.nombre}, soy Lucía. ${esYo() ? 'Conozco tu historia en el consultorio' : `Conozco la historia de ${p.nombre}`}: preguntame lo que quieras.`)), ...l.map(globo), ...(l.length ? [] : [ideas()])); abajo(); };
    let ocupada = false;
    async function mandar(t) {
      t = t.trim(); if (!t || ocupada) return; ocupada = true; env.disabled = true; inp.value = ''; l.push({ role: 'user', content: t }); pintar();
      const espera = h('div', { cls: 'lu-m espera', 'aria-label': 'Lucía está escribiendo' }, h('i'), h('i'), h('i')); lista.append(espera); abajo();
      const r = await pedirAdentro('asistente', { id: p.id, mensajes: l.map(({ role, content }) => ({ role, content })) }); ocupada = false; espera.remove(); if (!r) return;
      if (r.ok) l.push({ role: 'assistant', content: r.texto, boton: r.boton, fecha: r.fecha, motivo: r.motivo }); else { l.pop(); inp.value = t; }
      pintar(); if (!r.ok) { lista.append(globo({ content: r.message, boton: r.boton || (r.whatsapp && 'consultorio') })); abajo(); } env.disabled = !inp.value.trim();
    }
    inp.addEventListener('input', () => { env.disabled = ocupada || !inp.value.trim(); });
    hoja('Lucía', null, h('div', { cls: 'lu' }, lista, h('form', { cls: 'lu-pie', on: { submit: (e) => { e.preventDefault(); mandar(inp.value); } } }, inp, env), h('p', { cls: 't-nota lu-nota' }, 'Es una inteligencia artificial y puede equivocarse. No reemplaza una consulta.')));
    dlg.classList.add('con-lucia'); dlg.addEventListener('close', () => dlg.classList.remove('con-lucia'), { once: true }); pintar();
    new ResizeObserver(abajo).observe(lista);
  }
  const filaLucia = () => boton('fila lucia', [h('img', { src: '/assets/lucia.jpg', alt: '', width: 40, height: 40 }), h('span', { cls: 'cuerpo-fila' }, h('b', {}, 'Preguntale a Lucía'), h('span', { cls: 't-sec' }, datos.porVerificar || !datos.boca ? 'Dudas, dolores o tu próximo turno' : esYo() ? 'Conoce tu historia en el consultorio' : `Conoce la historia de ${persona().nombre}`)), I('chevron', 'chev')], abrirLucia);
  function tarjetaOrto() {
    const o = datos.boca?.ortodoncia; if (!o) return null;
    const meses = o.desde ? Math.max(0, Math.round((Date.parse(hoy()) - Date.parse(o.desde)) / 2629800000)) : 0, dato = (k, v) => h('div', {}, h('dt', {}, k), h('dd', { cls: 'num' }, v));
    const prox = datos.proximos.find((t) => /ortodoncia|bracket/i.test(t.motivo))?.fecha || (datos.control?.motivo === 'ajuste' && !datos.control.vencido ? datos.control.desde : '');
    return h('section', { cls: 'tarjeta orto' }, h('h2', { cls: 't-titulo' }, esYo() ? 'Tu ortodoncia' : `La ortodoncia de ${persona().nombre}`),
      h('dl', {}, meses > 0 && dato('Con brackets', meses === 1 ? '1 mes' : `${meses} meses`), o.desde && dato('Ajustes', String(o.ajustes)), dato('Último ajuste', corta(o.ultimo)), prox && dato('Próximo', corta(prox))));
  }
  // Los próximos turnos del resto de la cuenta: tocar uno lleva a esa persona.
  function turnosFamilia() {
    const l = (familia || []).filter((t) => t.id !== sel && yo.personas.some((p) => p.id === t.id)); if (!l.length) return null;
    return h('div', { cls: 'grupo con-av' }, l.map((t) => { const p = persona(t.id), f = falta(t.fecha); return boton('fila', [avatar(p, 30), h('span', { cls: 'cuerpo-fila' }, h('b', { cls: 'una' }, t.id === 'yo' ? 'Tu turno' : `Turno de ${p.nombre}`), h('span', { cls: 't-sec' }, /^En/.test(f) ? Larga(t.fecha) : f)), h('span', { cls: 'der num' }, t.hora), I('chevron', 'chev')], () => { sel = t.id; cargar(); }); }));
  }
  function verInicio() {
    const [t, ...resto] = datos.proximos, hist = datos.boca?.historia || [], sola = yo.personas.length === 1;
    return h('div', { cls: 'doble' }, h('div', { cls: 'pila' }, datos.porVerificar && tarjetaPendiente(), !t && turnosFamilia(), t ? pase(t) : sinTurno(), t && turnosFamilia(), !datos.porVerificar && tarjetaPendiente(), t && h('div', { cls: 'grupo' }, resto.map(filaTurno), filaSacar()), h('div', { cls: 'grupo' }, filaLucia()), tarjetaAvisos(), tarjetaOrto(), datos.consultorio && h('div', { cls: 'grupo' }, filaConsultorio())),
      (hist.length > 0 || sola) && h('div', { cls: 'pila' }, hist.length > 0 && h('section', {}, h('div', { cls: 'con-link' }, h('h2', { cls: 't-titulo' }, 'Lo último que hicimos'), boton('enlace', 'Ver todo', () => irA('boca'), { 'aria-label': 'Ver todo lo que hicimos' })), h('ul', { cls: 'grupo' }, hist.slice(0, 3).map(visita))),
        sola && h('div', { cls: 'grupo' }, boton('fila marca', 'Agregar a un hijo u otra persona', () => agregar()))));
  }
  let todos = false;
  function verTurnos() {
    const { proximos: p, anteriores: a } = datos; const corto = !todos && a.length > 8;
    const ant = porAnio(corto ? a.slice(0, 6) : a).map(([anio, l]) => [h('h3', { cls: 'sub' }, anio), h('ul', { cls: 'grupo' }, l.map((t) => h('li', { cls: 'fila' }, h('span', { cls: 'cuerpo-fila' }, t.motivo), h('span', { cls: 'der num' }, `${corta(t.fecha)}, ${t.hora}`))))]);
    return h('div', { cls: 'doble' }, h('section', {}, p.length ? [h('h2', { cls: 't-titulo', style: 'margin:0 4px 8px' }, 'Próximos'), h('div', { cls: 'grupo' }, p.map(filaTurno), filaSacar())] : sinTurno()),
      a.length > 0 && h('div', {},
        h('section', { cls: 'bloque' }, h('h2', { cls: 't-titulo' }, 'Anteriores'), ant, corto && boton('btn plano ancho', `Ver los ${a.length}`, () => { todos = true; const y = scrollY; dibujar(); scrollTo(0, y); }))));
  }

  // ---------- Mi boca ----------
  // "36" solo no le dice nada a un paciente: se dice qué diente es, dónde está y el número de pieza.
  function nombrePieza(p) {
    const c = Math.floor(p / 10), n = p % 10, deLeche = c > 4, q = deLeche ? c - 4 : c;
    const tipo = deLeche ? (n >= 4 ? 'Muela de leche' : n === 3 ? 'Colmillo de leche' : 'Diente de leche') : ['', 'Diente de adelante', 'Diente de adelante', 'Colmillo', 'Premolar', 'Premolar', 'Primera muela', 'Segunda muela', 'Muela de juicio'][n];
    return { tipo, lugar: `${q <= 2 ? 'arriba' : 'abajo'}, ${q === 1 || q === 4 ? 'derecha' : 'izquierda'}` };
  }
  const dondeEsta = (ps) => {
    const g = new Map(); [...new Set(ps)].forEach((p) => { const x = nombrePieza(p), k = `${x.tipo} de ${x.lugar}`; g.set(k, [...(g.get(k) || []), p]); });
    const l = [...g].map(([k, n]) => `${k} (${n.length > 1 ? `${n.slice(0, -1).join(', ')} y ${n[n.length - 1]}` : n[0]})`); return l.slice(0, 3).join(' · ') + (l.length > 3 ? ` y ${l.length - 3} más` : '');
  };
  const MARCA = { restauracion: 'Arreglo', base: 'Arreglo', sellador: 'Sellador', conducto: 'Tratamiento de conducto', perno: 'Perno', extraccion: 'Extracción', corona: 'Corona', provisorio: 'Provisorio', puente: 'Puente fijo', carilla: 'Carilla', implante: 'Implante', incrustacion: 'Incrustación', bracket: 'Ortodoncia', tubo: 'Ortodoncia', boton: 'Ortodoncia', attachment: 'Alineadores', banda: 'Ortodoncia', stripping: 'Desgaste entre dientes', contencion: 'Contención' };
  const PENDIENTE = { ...MARCA, caries: 'Caries', resto: 'Resto de raíz', infeccion: 'Infección', sensibilidad: 'Sensibilidad', fractura: 'Fractura', movilidad: 'Diente flojo', apertura: 'Terminar el conducto' };
  // El historial llama "Prótesis" a un puente; si esas piezas están unidas en el dibujo, se nombra igual que ahí.
  const nombreTrabajo = (t) => (t.nombre === 'Prótesis' && t.piezas.length && datos.boca.estado.uniones.some((u) => u.tipo === 'puente' && !u.pendiente && t.piezas.every((p) => u.piezas.includes(p))) ? MARCA.puente : t.nombre);
  function hechoEn(p) {
    const { estado: est, historia } = datos.boca, e = est.dientes[p] || { hecho: {}, pendiente: {}, carasPend: {} }, un = est.uniones.filter((u) => u.piezas.includes(p));
    const hecho = historia.flatMap((d) => d.trabajos.filter((t) => t.piezas.includes(p)).map((t) => ({ nombre: nombreTrabajo(t), fecha: d.fecha })));
    const suma = (nombre) => { if (nombre && !hecho.some((x) => x.nombre === nombre)) hecho.push({ nombre }); };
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
    if (!datos.boca) return h('div', { cls: 'tarjeta vacio' }, h('h2', { cls: 't-titulo' }, 'Sin visitas todavía'), h('p', { cls: 't-sec' }, 'Acá vas a ver lo que se haga en cada una.'), !datos.proximos.length && botonSacar());
    const O = window.Odontograma, est = datos.boca.estado, hayL = O.tieneLeche(est), dos = hayL && O.tienePermanentes(est), ver = hayL && (leche ?? !dos), hist = datos.boca.historia;
    const dib = dibujo(est, ver), lado = h('div', { cls: 'lado-boca' }); let pista = null, conAlgo = 0, hayFalta = false;
    const elegir = (p, foco) => {
      pieza = pieza === p ? null : p; dib.querySelectorAll('.toca').forEach((g) => { const si = Number(g.dataset.pieza) === pieza; g.classList.toggle('sel', si); g.setAttribute('aria-pressed', String(si)); });
      lado.replaceChildren(...(pieza ? [tarjetaPieza(pieza, () => { const g = dib.querySelector('.sel'); elegir(pieza); g?.focus(); })] : pista ? [pista] : []));
      if (foco && pieza && !ancha.matches) { const g = dib.querySelector('.sel').getBoundingClientRect(), tope = lado.firstChild.getBoundingClientRect().top - 16; if (g.bottom > tope) scrollBy({ top: g.bottom - tope, behavior: 'smooth' }); }
    };
    dib.querySelectorAll('.og-diente').forEach((g) => {
      const p = Number(g.dataset.pieza), x = hechoEn(p); if (!x.hecho.length && !x.falta.length) return; conAlgo += 1; hayFalta ||= x.falta.length > 0;
      const n = nombrePieza(p), c = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); c.setAttribute('r', ancha.matches ? '30' : '25'); c.setAttribute('class', 'toque'); g.append(c); g.classList.add('toca');
      Object.entries({ tabindex: '0', role: 'button', 'aria-pressed': 'false', 'aria-label': `${n.tipo} de ${n.lugar}, pieza ${p}: ${[...x.hecho.map((y) => y.nombre), ...x.falta.map((y) => `falta ${y}`)].join(', ')}` }).forEach(([a, v]) => g.setAttribute(a, v)); g.removeAttribute('aria-hidden');
      g.addEventListener('click', () => elegir(p, true)); g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); elegir(p, true); } });
    });
    const orto = est.orto.sup || est.orto.inf, clave = (color, t) => h('span', {}, h('i', { style: `--c: ${color}` }), t);
    const caja = h('section', { cls: 'tarjeta boca' }, h('div', {}, dos && h('div', { cls: 'seg', role: 'group', 'aria-label': 'Qué dientes ver' }, [[false, 'Definitivos'], [true, 'De leche']].map(([v, t]) => boton('', t, () => { leche = v; pieza = null; const y = scrollY; dibujar(); scrollTo(0, y); }, { 'aria-pressed': String(ver === v) }))), !ancha.matches && h('div', { cls: 'lados t-nota', 'aria-hidden': 'true' }, h('span', {}, 'Derecha'), h('span', {}, 'Izquierda')), dib,
      h('div', { cls: 'clave' }, conAlgo > 0 && clave('#1E3A5F', 'Hecho'), datos.boca.verPendiente && hayFalta && clave('#C1443A', 'Falta hacer'), orto && !ver && clave('#3F7CBF', 'Ortodoncia')), conAlgo > 0 && !ancha.matches && h('p', { cls: 't-nota guia-t' }, 'Tocá un diente marcado para ver qué se hizo.')));
    const historia = hist.length > 0 && h('section', { style: 'margin-top:24px' }, h('h2', { cls: 't-titulo', style: 'margin:0 4px 6px' }, 'Lo que hicimos'), h('div', { cls: 'anios' }, porAnio(hist).map(([anio, l]) => h('div', {}, h('h3', { cls: 'sub' }, anio), h('ul', { cls: 'grupo' }, l.map(visita))))), h('p', { cls: 't-nota', style: 'margin:10px 4px 0' }, 'Es un resumen. Si tenés dudas, consultá con Franco.'));
    if (ancha.matches && conAlgo) { pista = h('p', { cls: 'pista' }, 'Tocá un diente marcado para ver qué se hizo.'); lado.append(pista); caja.classList.add('con-lado'); caja.append(lado); }
    if (!hist.length && !conAlgo) caja.append(h('p', { cls: 't-sec', style: 'text-align:center' }, 'Todavía no hay trabajos anotados. Acá vas a ver lo que se haga en cada visita.'));
    if (pieza) { const p = pieza; pieza = null; elegir(p); } // al girar el teléfono o achicar la ventana sigue elegida la misma
    if (pista) return h('div', {}, caja, historia);
    return h('div', {}, caja, historia, lado);
  }
  function tarjetaPieza(p, cerrarla) {
    const n = nombrePieza(p), { hecho, falta: f } = hechoEn(p);
    return h('div', { cls: 'tarjeta pieza fija', role: 'status' }, h('div', { cls: 'tit' }, h('div', {}, h('h2', { cls: 't-fila' }, `${n.tipo} (${p})`), h('p', { cls: 't-sec mayus' }, n.lugar)), boton('redondo', I('cerrar'), cerrarla, { 'aria-label': 'Cerrar' })),
      h('ul', {}, hecho.map((x) => h('li', {}, h('span', {}, x.nombre), x.fecha && h('time', { cls: 't-sec', datetime: x.fecha }, conAnio(x.fecha)))), f.map((x) => h('li', {}, h('span', {}, x), h('span', { cls: 'falta' }, 'Falta hacer')))));
  }

  // ---------- Cuenta ----------
  async function verDatos(p, b) {
    b.disabled = true; const r = await pedirAdentro('datos', { id: p.id }); b.disabled = false; if (!r) return;
    if (r.ok) location.href = r.link + '&cuenta=1'; else cartel('Datos personales', r.message);
  }
  const filaAccion = (t, click, cls = '') => boton(`fila ${cls}`, [h('span', { cls: 'cuerpo-fila' }, t), !cls && I('chevron', 'chev')], click);
  function verCuenta() {
    const p0 = yo.personas[0], otros = yo.personas.slice(1);
    return h('div', { cls: 'cuenta-g' },
      h('section', { cls: 'bloque perfil' }, h('div', { cls: 'grupo' }, boton('fila', [avatar(p0, 76), h('span', { cls: 'cuerpo-fila' }, h('span', { cls: 't-titulo', style: 'display:block' }, p0.completo), h('span', { cls: 't-sec' }, yo.email), h('span', { cls: 'cambia' }, p0.foto ? 'Cambiar foto' : 'Poner foto'))], () => hojaFoto(p0)))),
      h('section', { cls: 'bloque' }, h('h2', { cls: 'sub' }, 'Otras personas en tu cuenta'), h('div', { cls: `grupo${otros.length ? ' con-av' : ''}` }, otros.map((p) => boton('fila', [avatar(p, 30), h('span', { cls: 'cuerpo-fila una' }, p.completo), I('chevron', 'chev')], () => hojaPersona(p))), filaAccion(otros.length ? 'Agregar a otra persona' : 'Agregar a un hijo u otra persona', () => agregar(), 'marca'))),
      h('section', { cls: 'bloque' }, h('h2', { cls: 'sub' }, 'Tus datos'), h('div', { cls: 'grupo' }, filaAccion('Datos personales', (e) => verDatos(p0, e.currentTarget)), puedeAvisar() && filaAccion(avisosOn() ? 'Recordatorios activados' : 'Activar recordatorios', (e) => (avisosOn() ? hojaAvisos() : activarAvisos(e.currentTarget))))),
      h('section', { cls: 'bloque' }, h('h2', { cls: 'sub' }, 'Ingreso'), h('div', { cls: 'grupo' }, filaAccion('Cambiar correo', cambiarCorreo), filaAccion('Cambiar contraseña', cambiarClave))),
      !ancha.matches && h('section', { cls: 'bloque' }, h('h2', { cls: 'sub' }, 'Ayuda'), h('div', { cls: 'grupo' }, filaLink('Escribir al consultorio', null, WA), !window.Instalar.enApp() && h('a', { cls: 'fila', href: '/' }, h('span', { cls: 'cuerpo-fila' }, 'Ir a la página principal'), I('chevron', 'chev')))),
      h('section', { cls: 'bloque' }, h('div', { cls: 'grupo' }, filaAccion('Cerrar sesión', salir, 'sesion'), filaAccion('Eliminar mi cuenta', borrar, 'rojo'))));
  }

  // ---------- Hojas ----------
  const cerrar = () => { if (dlg.open) dlg.close(); };
  dlg.addEventListener('click', (e) => { if (e.target !== dlg) return; const r = dlg.getBoundingClientRect(); if (e.clientY < r.top || e.clientX < r.left || e.clientX > r.right || e.clientY > r.bottom) cerrar(); });
  function hoja(titulo, bajada, ...x) {
    dlg.replaceChildren(h('div', { cls: 'cab-hoja' }, h('h2', { cls: 't-titulo', id: 'dlg-t', tabindex: '-1' }, titulo), boton('redondo', I('cerrar'), cerrar, { 'aria-label': 'Cerrar' })), ...[bajada && h('p', { cls: 'bajada' }, bajada), ...x].flat(Infinity).filter(Boolean));
    if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; $('dlg-t').focus({ preventScroll: true }); $('dlg-t').style.outline = 'none';
  }
  const cartel = (t, x) => hoja(t, x, boton('btn ancho', 'Entendido', cerrar));
  const refrescar = async () => { const x = await pedirAdentro('yo'); if (x?.ok) { yo = x; familia = null; } return x?.ok; };

  function agregar(nombre) {
    const sigue = async (r) => {
      if (!r) return null;
      if (r.ok) { if (await refrescar()) { cerrar(); sel = yo.personas[yo.personas.length - 1].id; if (vista !== 'inicio') irA('inicio'); cargar(); toast(`${r.nombre || 'Listo, ya'} está en tu cuenta`); } return null; }
      if (r.pide !== 'ult4') return r;
      hoja(`${r.nombre} ya es paciente`, 'Confirmá el celular que tiene en el consultorio.', formulario([cUlt4()], 'Agregar', async (d) => sigue(await pedirAdentro('agregar-persona', { token: r.token, ult4: d.ult4 })))); return null;
    };
    hoja(nombre ? `Ahora sumá a ${nombre}` : 'Agregar a un hijo u otra persona', 'Sacale una foto al frente de su DNI. Si es mayor de edad, ya tiene que ser paciente.', cajaDni(async (imagen) => sigue(await pedirAdentro('agregar-persona', { imagen }))));
  }
  function hojaPersona(p) {
    hoja(p.completo, null, h('div', { cls: 'centro' }, avatar(p, 76)), h('div', { cls: 'grupo' }, filaAccion(p.foto ? 'Cambiar foto' : 'Poner foto', () => hojaFoto(p)), filaAccion('Datos personales', (e) => verDatos(p, e.currentTarget)), filaAccion('Quitar de mi cuenta', () => quitar(p), 'rojo')));
  }
  function quitar(p) {
    const zona = h('div');
    hoja(`¿Quitar a ${p.nombre}?`, 'Sus turnos no se cancelan.', zona, boton('btn peligro ancho', 'Quitar', async (e) => {
      const b = e.currentTarget; b.disabled = true; const r = await pedirAdentro('quitar-persona', { id: p.id }); if (!r) return; b.disabled = false;
      if (!r.ok) { zona.replaceChildren(aviso(r)); return; } guardados.delete(p.id); await refrescar(); cerrar(); if (sel === p.id) { sel = 'yo'; cargar(); } else dibujar(); toast(`Quitamos a ${p.nombre}`);
    }), boton('btn plano ancho', 'Cancelar', cerrar));
  }
  function cambiarClave() {
    hoja('Cambiar contraseña', null, formulario([cClave('Actual', 'actual'), ...cClaveNueva('Nueva')], 'Guardar', async (d) => { const r = await pedirAdentro('cambiar-clave', d); if (!r?.ok) return r; cerrar(); toast('Contraseña cambiada'); return null; }));
  }
  function cambiarCorreo() {
    hoja('Cambiar correo', `Ahora es ${yo.email}`, formulario([cCorreo(), cClave('Contraseña', 'clave')], 'Guardar', async (d) => { const duda = correoDudoso(d.email); if (duda) return duda; const r = await pedirAdentro('cambiar-correo', d); if (!r?.ok) return r; yo.email = r.email; cerrar(); dibujar(); toast('Correo cambiado'); return null; }));
  }
  function borrar() {
    hoja('¿Eliminar tu cuenta?', 'Se borran tu acceso y tu foto. Tus turnos y tu historia siguen en el consultorio.', formulario([cClave('Contraseña', 'clave')], 'Eliminar mi cuenta', async (d) => { const r = await pedirAdentro('eliminar', d); if (!r?.ok) return r; cerrar(); limpiar(); entrar(aviso({ message: 'Tu cuenta se eliminó.' }, true)); return null; }, 'peligro'), boton('btn plano ancho', 'Cancelar', cerrar));
  }
  async function salir() {
    if (VER) { toast(soloMira); return; }
    // Al cerrar sesión, este celular deja de recibir los avisos de la cuenta.
    try { const s = await (await navigator.serviceWorker?.getRegistration('/cuenta/'))?.pushManager?.getSubscription(); if (s) { await pedir('avisos-sacar', { endpoint: s.endpoint }); await s.unsubscribe(); } } catch { /* sin avisos */ }
    const r = await pedir('salir', { todo: true }); if (!r.ok) { cartel('No se pudo cerrar la sesión', r.message); return; } limpiar(); entrar(); }

  // ---------- Foto de perfil ----------
  function hojaFoto(p, error) {
    const mio = p.id === 'yo', usar = (a) => recortar(p, a), zona = h('div', {}, error && aviso(error));
    const quita = async (e) => { const b = e.currentTarget; b.disabled = true; const r = await pedirAdentro('foto-perfil', { id: p.id, imagen: null }); if (!r) return; b.disabled = false; if (r.ok) { ponerFoto(p, ''); toast('Foto quitada'); } else zona.replaceChildren(aviso(r)); };
    hoja(mio ? 'Tu foto' : `Foto de ${p.nombre}`, `También la ve el consultorio en ${mio ? 'tu' : 'su'} ficha.`, zona, h('div', { cls: 'centro' }, avatar(p, 104)),
      tactil ? [botonArchivo('btn ancho', 'camara', 'Sacar una foto', mio ? 'user' : 'environment', usar), botonArchivo('btn plano ancho', null, 'Elegir de mis fotos', null, usar)] : botonArchivo('btn ancho', 'imagen', 'Elegir una foto', null, usar),
      p.foto && boton('btn plano ancho', 'Quitar la foto', quita, { style: 'color:var(--error)' }));
  }
  function ponerFoto(p, version) { const q = yo.personas.find((x) => x.id === p.id); if (q) q.foto = version; cerrar(); const y = scrollY; dibujar(); scrollTo(0, y); }
  async function recortar(p, archivo) {
    let img; try { img = await abrirImagen(archivo); if (!img.naturalWidth) throw new Error('vacía'); } catch { hojaFoto(p, { message: 'Esa foto no se pudo abrir. Probá con otra.' }); return; }
    // La foto se mueve y se agranda debajo de un círculo fijo. El navegador ya aplica la orientación de la cámara.
    const W = img.naturalWidth, H = img.naturalHeight, MAX = 4; let z = 1, x = 0, y = 0, D = 0; const dedos = new Map();
    const marco = h('div', { cls: 'recorte', tabindex: '0', role: 'group', 'aria-label': 'Encuadre de la foto. Movela con las flechas.' }, img), zona = h('div');
    const rango = h('input', { type: 'range', min: '1', max: String(MAX), step: '0.01', value: '1', 'aria-label': 'Acercar la foto', cls: 'zoom' });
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
    hoja('Encuadrá la foto', null, zona, marco, rango, guardar, boton('btn plano ancho', 'Elegir otra', () => hojaFoto(p)));
    const ro = new ResizeObserver(() => { if (marco.isConnected && dlg.open) medir(); else { ro.disconnect(); URL.revokeObjectURL(img.src); } }); ro.observe(marco); medir();
  }

  // ---------- Arranque ----------
  const hash = new URLSearchParams(location.hash.slice(1)), clave = hash.get('clave'), codigo = hash.get('c'), qr = hash.get('qr'), alta = location.hash === '#crear'; // desde "Crear mi cuenta" de la página principal
  if (clave || codigo || qr || alta) history.replaceState(null, '', RUTA); // el link de un solo uso no queda en la barra ni en el historial
  let abierta = false; try { abierta = localStorage.getItem('cuenta-abierta') === '1'; } catch { /* sin almacenamiento */ }
  if (abierta && !clave && !qr) { document.body.classList.remove('afuera'); vista = vistaDeUrl(); armarNav(); nav.inert = true; nav.querySelector(`[data-v=${vista}]`).setAttribute('aria-current', 'page'); nav.style.setProperty('--i', String(VISTAS.findIndex(([v]) => v === vista))); app.append(h('div', { cls: 'cabeza' }, h('div', { cls: 'hueso cab' })), esqueleto(vista === 'cuenta' ? 'turnos' : vista)); app.querySelectorAll('.dibujo').forEach(encuadrar); }
  const listo = () => { nav.inert = false; };
  if (clave) claveNueva(clave);
  else if (qr) conQr(qr).finally(listo);
  else if (codigo) pedir('yo').then((r) => (r.ok || r.pausada ? inicio() : crear(codigo))).finally(listo);
  else if (alta) pedir('yo').then((r) => (r.ok || r.pausada ? inicio() : porDni())).finally(listo);
  else inicio().finally(listo);
})();
