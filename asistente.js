// Google Ads: etiqueta + conversión "Clic en WhatsApp" (cualquier link a WhatsApp de la página).
try {
  if (typeof gtag === 'function' && !window.__adsWa) {
    window.__adsWa = true;
    gtag('config', 'AW-18330946395');
    document.addEventListener('click', function (e) {
      var a = e.target && e.target.closest && e.target.closest('a[href*="wa.me"], a[href*="api.whatsapp.com"]');
      if (!a) return;
      gtag('event', 'conversion', { send_to: 'AW-18330946395/CpmCCMWkiK8dENuW8KRE', transport_type: 'beacon' });
    }, true);
  }
} catch (err) {}
// Asistente virtual del consultorio: ventana de chat que habla con /api/asistente.
(() => {
  if (window.__asistente) return; window.__asistente = true;
  const WA = 'https://wa.me/5403442457764?text=Hola!%20Quiero%20sacar%20un%20turno';
  const URG = 'https://wa.me/543442403556?text=Hola!%20Tengo%20una%20urgencia%20dental';
  const historial = [];
  let ocupado = false, estadoTurno = '';
  // Modo prueba (?prueba=1, con la sesión del panel abierta en esta pestaña): los turnos no se guardan.
  let kPrueba = '';
  try { if (new URLSearchParams(location.search).get('prueba')) kPrueba = sessionStorage.getItem('gestionKey') || sessionStorage.getItem('adminKey') || ''; } catch (e) {}
  const cab = (x) => ({ ...x, ...(kPrueba ? { 'X-Prueba-Key': kPrueba } : {}) });


  const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt) e.textContent = txt; return e; };

  const NOMBRE = 'Lucía';
  const solo = document.body.classList.contains('asis-solo'); // página /lucia (la del QR)
  const DIENTE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.5 3.5c-2.2 0-4 1.8-4 4.3 0 2 .8 3.4 1.3 5.2.5 1.9.4 4.5 1.4 6.5.5 1 1.6 1.2 2.1.2.6-1.2.6-3.1 1.7-3.1s1.1 1.9 1.7 3.1c.5 1 1.6.8 2.1-.2 1-2 .9-4.6 1.4-6.5.5-1.800 1.300-3.200 1.300-5.200 0-2.500-1.800-4.300-4-4.300-1.600 0-2.200.8-3 .8s-1.400-.8-3-.8z" transform="translate(1.300 0)"/></svg>';
  function avatar() {
    const a = el('span', 'asis-avatar'); a.setAttribute('aria-hidden', 'true');
    const img = new Image(); img.alt = ''; img.src = '/assets/lucia.jpg';
    img.onload = () => { a.textContent = ''; a.append(img, el('i', 'asis-on')); };
    a.innerHTML = DIENTE; a.append(el('i', 'asis-on'));
    return a;
  }
  const trazo = (d, g = 2) => { const x = el('span'); x.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + g + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; return x.firstChild; };
  const chevron = () => trazo('<path d="m9 5 7 7-7 7"/>');
  const tactil = () => window.matchMedia('(pointer: coarse)').matches; // en el teléfono no se abre el teclado solo
  const btn = el('button', 'asis-btn');
  btn.type = 'button';
  btn.setAttribute('aria-haspopup', 'dialog');
  btn.setAttribute('aria-label', 'Hablar con ' + NOMBRE + ', asistente virtual del consultorio');
  const btxt = el('span', 'asis-txt'); btxt.append(el('b', '', NOMBRE), el('small', '', 'Asistente virtual'));
  btn.append(avatar(), btxt);

  const panel = el('div', 'asis-panel');
  panel.tabIndex = -1; if (!solo) { panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true'); } else panel.setAttribute('role', 'region'); panel.setAttribute('aria-label', 'Chat con ' + NOMBRE + ', asistente virtual del consultorio');
  const head = el('div', 'asis-head');
  const tit = el('div'); const estado = el('small', '', 'Asistente virtual con IA'); tit.append(el('strong', '', NOMBRE), estado);
  const cerrar = el('button', 'asis-close'); cerrar.type = 'button'; cerrar.setAttribute('aria-label', 'Cerrar el asistente');
  cerrar.append(trazo('<path d="m6 6 12 12M18 6 6 18"/>', 2.4));
  head.append(avatar(), tit, cerrar);
  const body = el('div', 'asis-body'); body.setAttribute('role', 'log'); body.setAttribute('aria-live', 'polite');
  const nota = el('div', 'asis-note', 'No reemplaza una consulta.');
  const foot = el('form', 'asis-foot');
  const input = el('input', 'asis-input'); input.type = 'text'; input.maxLength = 500; input.placeholder = 'Escribile a ' + NOMBRE + '…'; input.setAttribute('aria-label', 'Tu consulta'); input.autocomplete = 'off';
  const enviar = el('button', 'asis-send'); enviar.type = 'submit'; enviar.setAttribute('aria-label', 'Enviar');
  enviar.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"/><path d="M5.5 11.5 12 5l6.5 6.5"/></svg>';
  foot.append(input, enviar);
  panel.append(head, body, foot, nota);

  // Texto seguro: escapa todo y convierte solo links http(s) en <a>.
  function render(contenedor, texto) {
    const re = /(https?:\/\/[^\s<>()]+[^\s<>().,;:!?])/g;
    let ult = 0, m;
    while ((m = re.exec(texto))) {
      if (m.index > ult) contenedor.append(document.createTextNode(texto.slice(ult, m.index)));
      const a = el('a'); a.href = m[0]; a.textContent = m[0].replace(/^https?:\/\//, '').replace(/\?.*$/, '');
      if (!m[0].startsWith(location.origin)) { a.target = '_blank'; a.rel = 'noopener'; }
      contenedor.append(a); ult = m.index + m[0].length;
    }
    if (ult < texto.length) contenedor.append(document.createTextNode(texto.slice(ult)));
  }
  function botonWA(urg) {
    const a = el('a', 'asis-wabtn', urg ? 'Urgencias por WhatsApp' : 'Escribinos por WhatsApp');
    a.prepend(trazo('<path d="M12 3.8a8.200 8.200 0 0 0-7 12.400L3.900 20.100l4-1A8.200 8.200 0 1 0 12 3.800z"/><path d="M9.300 8.600c-.6 2.700 2.800 6.300 5.700 6l.9-1.600-2-1.100-.9.8c-.9-.4-1.700-1.300-2.100-2.200l.8-.8-.9-2z" fill="currentColor" stroke="none"/>', 1.8));
    a.href = urg ? URG : WA; a.target = '_blank'; a.rel = 'noopener';
    return a;
  }
  const quieto = window.matchMedia('(prefers-reduced-motion: reduce)');
  const bajar = (suave = true) => { body.scrollTo({ top: body.scrollHeight, behavior: suave && !quieto.matches && panel.classList.contains('open') ? 'smooth' : 'auto' }); };
  function burbuja(rol, texto, boton) {
    let urg = boton === 'urg', quiere = Boolean(boton);
    if (rol !== 'user') {
      if (/\[\[URGENCIAS\]\]/i.test(texto)) { urg = true; quiere = true; }
      if (/\[\[WHATSAPP\]\]/i.test(texto)) quiere = true;
      texto = texto.replace(/\[\[[A-Z]+\]\]/gi, '').replace(/https?:\/\/wa\.me\/\S*/gi, '').replace(/[ \t]+\n/g, '\n').trim();
    }
    const m = el('div', 'asis-msg ' + (rol === 'user' ? 'asis-user' : 'asis-bot')); render(m, texto);
    if (rol !== 'user' && quiere) { m.append(el('br')); m.append(botonWA(urg)); }
    const hh = new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Argentina/Buenos_Aires' });
    m.append(el('span', 'asis-t', hh));
    // Cola de la burbuja solo en la última de cada tramo del mismo lado (como Mensajes)
    const lado = rol === 'user' ? 'asis-user' : 'asis-bot';
    m.classList.add('asis-cola');
    const previo = body.lastElementChild;
    if (previo && previo.classList.contains(lado)) previo.classList.remove('asis-cola');
    body.append(m); bajar(); return m;
  }

  // Los horarios que ofrece Lucía ("• martes 5 de enero a las 10:30hs") se muestran como botones.
  // Tocar uno es lo mismo que contestar "el primero", "el segundo"…
  const ES_TURNO = /^• (.+) a las (\d{1,2}:\d{2}) ?hs(?: \((.+)\))?$/;
  const ORDEN = ['El primero', 'El segundo', 'El tercero'];
  function responder(texto) {
    const l = texto.split('\n'), ops = l.map((x) => x.trim().match(ES_TURNO)), i = ops.findIndex(Boolean), n = ops.filter(Boolean).length;
    if (i < 0 || n > ORDEN.length || !ops.slice(i, i + n).every(Boolean)) return burbuja('bot', texto);
    const antes = l.slice(0, i).join('\n').trim(), despues = l.slice(i + n).join('\n').trim();
    if (antes) burbuja('bot', antes);
    const lista = el('div', 'asis-lista asis-turnos'); lista.setAttribute('role', 'group'); lista.setAttribute('aria-label', 'Horarios para elegir');
    ops.slice(i, i + n).forEach((o, k) => {
      const b = el('button', 'asis-op'), t = el('span', '', o[1].replace(/^(hoy|mañana) /, '$1, ')); b.type = 'button';
      if (o[3]) t.append(el('small', '', o[3][0].toUpperCase() + o[3].slice(1)));
      b.append(el('span', 'asis-hora', o[2]), t, chevron());
      b.onclick = () => { if (ocupado) return; b.classList.add('asis-elegida'); b.lastChild.replaceWith(trazo('<path d="m5 12.500 4.500 4.500L19 7.500"/>', 2.4)); preguntar(ORDEN[k], t.firstChild.textContent.replace(/^./, (x) => x.toUpperCase()) + ', ' + o[2]); };
      lista.append(b);
    });
    body.append(lista); bajar();
    return despues ? burbuja('bot', despues) : lista;
  }
  // Al seguir la charla, los horarios viejos quedan a la vista pero ya no se tocan.
  const cerrarOpciones = () => body.querySelectorAll('.asis-chips, .asis-turnos').forEach((x) => { if (x.classList.contains('asis-chips')) { x.remove(); return; } x.classList.add('asis-pasada'); x.querySelectorAll('button').forEach((b) => { b.disabled = true; }); });

  // Turno agendado: ticket con botón para guardarlo (calendario o compartir) y para completar los datos.
  function turnoListo(t) {
    const caja = el('div', 'asis-ticket'), arriba = el('div', 'asis-tk'), dia = el('div', 'asis-tk-dia'), txt = el('div', 'asis-tk-txt'), pie = el('div', 'asis-tk-pie');
    const f = (o) => new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', ...o }).format(new Date(t.ini)).replace('.', '');
    dia.append(el('b', '', f({ day: 'numeric' })), el('small', '', f({ month: 'short' }).slice(0, 3)));
    txt.append(el('b', '', f({ weekday: 'long' }) + ', ' + t.hora), el('span', '', [t.nombre, t.motivo].filter(Boolean).join(' · ')));
    arriba.append(dia, txt); caja.append(arriba);
    if (t.tipo === 'sobreturno') caja.append(el('p', 'asis-tk-aviso', 'Es un sobreturno, puede que esperes un ratito.'));
    const b = el('button', 'asis-accion', 'Guardar mi turno'); b.type = 'button';
    b.onclick = () => { if (window.GuardarTurno) window.GuardarTurno.abrir(t); };
    pie.append(b);
    if (t.datos) { const a = el('a', 'asis-accion asis-accion-2', 'Revisar mis datos'); a.href = t.datos; a.target = '_blank'; a.rel = 'noopener'; pie.append(a); }
    // Sin ventana que se abra sola: se le pide en el mismo ticket.
    const falta = el('p', 'asis-tk-aviso asis-falta', 'Falta guardarlo: agregalo al calendario o guardalo como imagen.'); caja.append(falta, pie); body.append(caja);
    window.addEventListener('turno-guardado', () => { falta.remove(); b.textContent = 'Turno guardado ✓'; }, { once: true });
    if (t.codigo) {
      const k = el('div', 'asis-ticket asis-cuenta'), c = el('a', 'asis-accion', 'Crear mi cuenta'); c.href = '/cuenta/#c=' + t.codigo;
      k.append(el('b', '', 'Creá tu cuenta'), el('p', '', 'Mirá y cambiá tus turnos, seguí tus tratamientos y sumá a tus hijos.'), c); body.append(k);
      window.addEventListener('turno-hoja-cerrada', () => k.scrollIntoView({ block: 'end', behavior: 'smooth' }), { once: true });
    }
    bajar();
    try { if (typeof gtag === 'function') gtag('event', 'turno_online', { origen: 'lucia' }); } catch (e) {}
  }

  function sugerencias() {
    const box = el('div', 'asis-chips'); box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Preguntas para empezar');
    [['Sacar un turno', 'Quiero sacar un turno'], ['Obras sociales', '¿Atienden mi obra social?'], ['Horarios', '¿Qué horarios tienen?']].forEach(([corto, t]) => {
      const c = el('button', 'asis-chip', corto); c.type = 'button'; c.onclick = () => preguntar(t); box.append(c);
    });
    body.append(box); bajar();
  }

  // visible: lo que se lee en la burbuja, cuando se tocó un botón en vez de escribir.
  async function preguntar(texto, visible) {
    if (ocupado) return; texto = texto.trim(); if (!texto) return;
    ocupado = true; enviar.disabled = true; cerrarOpciones();
    burbuja('user', visible || texto); historial.push({ role: 'user', content: texto });
    estado.textContent = 'escribiendo…'; const typing = el('div', 'asis-typing'); typing.append(el('i'), el('i'), el('i')); body.append(typing); bajar();
    try {
      const r = await fetch('/api/asistente', { method: 'POST', headers: cab({ 'Content-Type': 'application/json' }), body: JSON.stringify({ messages: historial.slice(-10), estado: estadoTurno }) });
      const d = await r.json().catch(() => ({}));
      typing.remove();
      if (r.ok && d.reply) {
        if (typeof d.estado === 'string') estadoTurno = d.estado;
        // Los datos personales se marcan para que nunca viajen a la IA en los próximos mensajes.
        if (d.privadoUsuario) historial[historial.length - 1].privado = true;
        historial.push({ role: 'assistant', content: d.reply, privado: d.privado === true });
        // El día, la hora y el nombre ya están en el ticket: esa línea no se repite.
        if (d.turno) { burbuja('bot', d.reply.split('\n').filter((x) => !x.startsWith(d.turno.texto + 'hs')).join('\n')); turnoListo(d.turno); }
        else responder(d.reply);
      }
      else if (r.status === 429) burbuja('bot', 'Estás escribiendo muy rápido. Probá de nuevo en unos minutos o escribinos por WhatsApp.', 'wa');
      else burbuja('bot', 'Ahora no pude responderte. Escribinos por WhatsApp y te contestamos a la brevedad.', 'wa');
    } catch (e) {
      typing.remove(); burbuja('bot', 'Ahora no pude responderte. Escribinos por WhatsApp y te contestamos a la brevedad.', 'wa');
    }
    estado.textContent = 'Asistente virtual con IA'; ocupado = false; enviar.disabled = false; if (!tactil()) input.focus({ preventScroll: true });
  }

  async function saludar() {
    let online = false;
    try { online = (await (await fetch('/api/disponibilidad?modo=estado', { headers: cab({}) })).json()).pausada === false; } catch (e) {}
    if (body.childElementCount) return;
    if (kPrueba) burbuja('bot', 'MODO PRUEBA: los turnos que saques acá no quedan en la agenda.');
    burbuja('bot', online
      ? '¡Hola! Soy Lucía. Te puedo sacar un turno o contestarte lo que necesites.'
      : '¡Hola! Soy Lucía. Te cuento sobre horarios, tratamientos y obras sociales. Los turnos los coordina Ayelén por WhatsApp.');
    sugerencias();
    if (online && !window.GuardarTurno) { const g = document.createElement('script'); g.src = '/assets/guardar-turno.js'; document.head.append(g); }
  }
  function abrir() {
    panel.classList.add('open'); btn.style.display = 'none'; if (!solo) fondo.classList.add('open');
    if (window.matchMedia('(max-width: 640px)').matches && !solo) document.body.classList.add('asis-bloqueado');
    if (!body.childElementCount) { saludar(); }
    setTimeout(() => { if (!solo) (tactil() ? panel : input).focus({ preventScroll: true }); ajustarTeclado(); }, 50);
    try { window.va && window.va('event', { name: 'asistente_abierto' }); } catch (e) {}
  }
  // iPhone: al abrir el teclado el navegador no achica la página y el encabezado se "va" para arriba.
  // Se ajusta el panel a la parte realmente visible para que Lucía quede siempre arriba.
  const vv = window.visualViewport;
  function ajustarTeclado() {
    if (!vv || !panel.classList.contains('open') || !window.matchMedia('(max-width: 640px)').matches) return;
    const m = solo ? 0 : 10; // en el sitio es una hoja que deja ver un filo de la página; en /lucia ocupa toda la pantalla
    // El panel acompaña al teclado con la misma curva; el encabezado queda siempre arriba.
    if (window.scrollY || vv.offsetTop) window.scrollTo(0, 0);
    const alto = (vv.height - m) + 'px';
    panel.style.top = (vv.offsetTop + m) + 'px';
    if (panel.style.height === alto) return;
    if (!panel.style.height) { panel.style.height = panel.offsetHeight + 'px'; void panel.offsetHeight; }
    panel.style.height = alto;
    const t0 = performance.now(); const seguir = () => { bajar(false); if (performance.now() - t0 < 340) requestAnimationFrame(seguir); }; seguir();
  }
  if (vv) { let pedido = 0; const pedir = () => { if (!pedido) pedido = requestAnimationFrame(() => { pedido = 0; ajustarTeclado(); }); }; vv.addEventListener('resize', pedir); vv.addEventListener('scroll', pedir); }
  function cerrarPanel() {
    if (solo) return;
    panel.style.height = ''; panel.style.top = ''; panel.classList.remove('open'); fondo.classList.remove('open'); document.body.classList.remove('asis-bloqueado'); btn.style.display = ''; btn.focus(); }
  btn.onclick = abrir; cerrar.onclick = cerrarPanel;
  panel.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') cerrarPanel();
    if (e.key !== 'Tab' || solo) return;
    const l = [...panel.querySelectorAll('a[href], button:not(:disabled), input')], a = document.activeElement;
    if (e.shiftKey && (a === l[0] || a === panel)) { e.preventDefault(); l[l.length - 1].focus(); } else if (!e.shiftKey && a === l[l.length - 1]) { e.preventDefault(); l[0].focus(); }
  });
  foot.onsubmit = (e) => { e.preventDefault(); if (ocupado) return; const t = input.value; input.value = ''; preguntar(t); };

  const fondo = el('div', 'asis-fondo'); fondo.onclick = () => cerrarPanel();
  document.body.append(fondo, btn, panel);
  if (solo) {
    const volver = el('a', 'asis-volver', 'Ir al sitio'); volver.href = '/';
    head.insertBefore(volver, cerrar);
    abrir();
  }
  // Link directo: cualquier página con ?lucia=1 abre el chat de Lucía apenas carga.
  try { if (new URLSearchParams(location.search).get('lucia') === '1') abrir(); } catch (e) {}
})();
