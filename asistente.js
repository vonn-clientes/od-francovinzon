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
  const btn = el('button', 'asis-btn');
  btn.type = 'button';
  btn.setAttribute('aria-haspopup', 'dialog');
  btn.setAttribute('aria-label', 'Hablar con ' + NOMBRE + ', asistente virtual del consultorio');
  const btxt = el('span', 'asis-txt'); btxt.append(el('b', '', NOMBRE), el('small', '', 'En línea · asistente virtual'));
  btn.append(avatar(), btxt);

  const panel = el('div', 'asis-panel');
  panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Chat con ' + NOMBRE + ', asistente virtual del consultorio');
  const head = el('div', 'asis-head');
  const tit = el('div'); const estado = el('small', '', 'En línea · asistente virtual con IA'); tit.append(el('strong', '', NOMBRE), estado);
  const cerrar = el('button', 'asis-close', '×'); cerrar.type = 'button'; cerrar.setAttribute('aria-label', 'Cerrar el asistente');
  head.append(avatar(), tit, cerrar);
  const body = el('div', 'asis-body'); body.setAttribute('aria-live', 'polite');
  const nota = el('div', 'asis-note', 'Asistente virtual: no reemplaza una consulta.');
  const foot = el('form', 'asis-foot');
  const input = el('input', 'asis-input'); input.type = 'text'; input.maxLength = 500; input.placeholder = 'Escribile a ' + NOMBRE + '…'; input.setAttribute('aria-label', 'Tu consulta'); input.autocomplete = 'off';
  const enviar = el('button', 'asis-send'); enviar.type = 'submit'; enviar.setAttribute('aria-label', 'Enviar');
  enviar.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"/><path d="M5.5 11.5 12 5l6.5 6.5"/></svg>';
  foot.append(input, enviar);
  const wa = el('a', 'asis-wa', 'Prefiero hablar por WhatsApp'); wa.href = WA; wa.target = '_blank'; wa.rel = 'noopener';
  panel.append(head, body, nota, foot);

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
    a.href = urg ? URG : WA; a.target = '_blank'; a.rel = 'noopener';
    return a;
  }
  const bajar = () => { body.scrollTop = body.scrollHeight; };
  function burbuja(rol, texto, boton) {
    let urg = boton === 'urg', quiere = Boolean(boton);
    if (rol !== 'user') {
      if (/\[\[URGENCIAS\]\]/i.test(texto)) { urg = true; quiere = true; }
      if (/\[\[WHATSAPP\]\]/i.test(texto)) quiere = true;
      texto = texto.replace(/\[\[[A-Z]+\]\]/gi, '').replace(/https?:\/\/wa\.me\/\S*/gi, '').replace(/[ \t]+\n/g, '\n').trim();
    }
    const m = el('div', 'asis-msg ' + (rol === 'user' ? 'asis-user' : 'asis-bot')); render(m, texto);
    if (rol !== 'user' && quiere) m.append(el('br'), botonWA(urg));
    const hh = new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Argentina/Buenos_Aires' });
    m.append(el('span', 'asis-t', hh));
    // Cola de la burbuja solo en la última de cada tramo del mismo lado (como Mensajes)
    const lado = rol === 'user' ? 'asis-user' : 'asis-bot';
    m.classList.add('asis-cola');
    const previo = body.lastElementChild;
    if (previo && previo.classList.contains(lado)) previo.classList.remove('asis-cola');
    if (!body.querySelector('.asis-dia')) body.insertBefore(el('div', 'asis-dia', 'Hoy ' + hh), body.firstChild);
    body.append(m); bajar(); return m;
  }

  // Turno agendado: botón para guardarlo (calendario o compartir) y para completar los datos.
  function turnoListo(m, t) {
    const b = el('button', 'asis-accion', 'Guardar mi turno'); b.type = 'button';
    b.onclick = () => { if (window.GuardarTurno) window.GuardarTurno.abrir(t); };
    m.append(el('br'), b);
    if (t.codigo) { const c = el('a', 'asis-accion asis-accion-2', 'Crear mi cuenta'); c.href = '/cuenta/#c=' + t.codigo; m.append(c); }
    if (t.datos) { const a = el('a', 'asis-accion asis-accion-2', 'Revisar mis datos'); a.href = t.datos; a.target = '_blank'; a.rel = 'noopener'; m.append(a); }
    bajar();
    setTimeout(() => { if (window.GuardarTurno) window.GuardarTurno.abrir({ ...t, ultimoPaso: true }); }, 1400);
    try { if (typeof gtag === 'function') gtag('event', 'turno_online', { origen: 'lucia' }); } catch (e) {}
  }

  function sugerencias() {
    const box = el('div', 'asis-chips');
    ['Quiero sacar un turno', '¿Qué horarios tienen?', '¿Atienden mi obra social?', 'Tengo dolor de muela', '¿Qué tratamientos hacen?'].forEach((t) => {
      const c = el('button', 'asis-chip', t); c.type = 'button'; c.onclick = () => { box.remove(); preguntar(t); }; box.append(c);
    });
    body.append(box); bajar();
  }

  async function preguntar(texto) {
    if (ocupado) return; texto = texto.trim(); if (!texto) return;
    ocupado = true; enviar.disabled = true;
    burbuja('user', texto); historial.push({ role: 'user', content: texto });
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
        const m = burbuja('bot', d.reply);
        if (d.turno) turnoListo(m, d.turno);
      }
      else if (r.status === 429) burbuja('bot', 'Estás escribiendo muy rápido. Probá de nuevo en unos minutos o escribinos por WhatsApp.', 'wa');
      else burbuja('bot', 'Ahora no pude responderte. Escribinos por WhatsApp y te contestamos a la brevedad.', 'wa');
    } catch (e) {
      typing.remove(); burbuja('bot', 'Ahora no pude responderte. Escribinos por WhatsApp y te contestamos a la brevedad.', 'wa');
    }
    estado.textContent = 'En línea · asistente virtual con IA'; ocupado = false; enviar.disabled = false; input.focus();
  }

  async function saludar() {
    let online = false;
    try { online = (await (await fetch('/api/disponibilidad?modo=estado', { headers: cab({}) })).json()).pausada === false; } catch (e) {}
    if (body.childElementCount) return;
    if (kPrueba) burbuja('bot', 'MODO PRUEBA: los turnos que saques acá no quedan en la agenda.');
    burbuja('bot', online
      ? '¡Hola! Soy Lucía, la asistente virtual del consultorio del Dr. Franco Vinzón. Te puedo sacar un turno o contestarte lo que necesites. ¿En qué te ayudo?'
      : '¡Hola! Soy Lucía, la asistente virtual del consultorio del Dr. Franco Vinzón. Te cuento sobre horarios, tratamientos y obras sociales. Los turnos los coordina Ayelén por WhatsApp. ¿En qué te ayudo?');
    if (online && !window.GuardarTurno) { const g = document.createElement('script'); g.src = '/assets/guardar-turno.js'; document.head.append(g); }
  }
  function abrir() {
    panel.classList.add('open'); btn.style.display = 'none'; if (!solo) fondo.classList.add('open');
    if (window.matchMedia('(max-width: 640px)').matches && !solo) document.body.classList.add('asis-bloqueado');
    if (!body.childElementCount) { saludar(); }
    setTimeout(() => { if (!solo) input.focus(); ajustarTeclado(); }, 50);
    try { window.va && window.va('event', { name: 'asistente_abierto' }); } catch (e) {}
  }
  // iPhone: al abrir el teclado el navegador no achica la página y el encabezado se "va" para arriba.
  // Se ajusta el panel a la parte realmente visible para que Lucía quede siempre arriba.
  const vv = window.visualViewport;
  function ajustarTeclado() {
    if (!vv || !panel.classList.contains('open') || !window.matchMedia('(max-width: 640px)').matches) return;
    const m = solo ? 0 : 10; // en el sitio es un pop-up con margen; en /lucia ocupa toda la pantalla
    panel.style.height = (vv.height - 2 * m) + 'px';
    panel.style.top = (vv.offsetTop + m) + 'px';
    window.scrollTo(0, 0);
    bajar();
  }
  if (vv) { vv.addEventListener('resize', ajustarTeclado); vv.addEventListener('scroll', ajustarTeclado); }
  function cerrarPanel() {
    panel.style.height = ''; panel.style.top = ''; panel.classList.remove('open'); fondo.classList.remove('open'); document.body.classList.remove('asis-bloqueado'); btn.style.display = ''; btn.focus(); }
  btn.onclick = abrir; cerrar.onclick = cerrarPanel;
  panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrarPanel(); });
  foot.onsubmit = (e) => { e.preventDefault(); const t = input.value; input.value = ''; preguntar(t); };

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
