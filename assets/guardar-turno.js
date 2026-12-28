// Turno del paciente: hoja para guardarlo (calendario, imagen, link), ticket y ficha de horario.
// Lo usan /turnos, /turno, /cuenta y Lucía. t = { ini, fin, tipo, codigo, nombre?, motivo?, prueba?, ultimoPaso?, cambio? }
// La hoja vive en un shadow DOM: se ve igual en cualquier página. Al guardar avisa con el evento 'turno-guardado'.
(() => {
  if (window.GuardarTurno) return;
  const LETRA = "-apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
  const DIR = 'Ameghino 410, Concepción del Uruguay, Entre Ríos';
  const TZ = 'America/Argentina/Buenos_Aires';
  const UA = navigator.userAgent;
  const esIphone = /iPhone|iPod/.test(UA), esIpad = /iPad/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);
  const esApple = esIphone || esIpad || /Macintosh/.test(UA), esCelu = esIphone || esIpad || /Android/.test(UA);

  // ---------- Fechas y textos ----------
  const fmt = (ms, o) => new Intl.DateTimeFormat('es-AR', { timeZone: TZ, ...o }).format(new Date(ms)).replace(',', '');
  const horaDe = (t) => fmt(t.ini, { hour: '2-digit', minute: '2-digit', hour12: false });
  const cuando = (t) => `${fmt(t.ini, { weekday: 'long', day: 'numeric', month: 'long' })} a las ${horaDe(t)} hs`;
  const titulo = (t) => `${t.tipo === 'sobreturno' ? 'Sobreturno' : 'Turno'} con el Od. Franco Vinzón`;
  const Mayus = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  function partes(t) {
    const clave = (ms) => fmt(ms, { year: 'numeric', month: '2-digit', day: '2-digit' });
    const k = clave(t.ini), ahora = Date.now();
    return {
      largo: Mayus(fmt(t.ini, { weekday: 'long', day: 'numeric', month: 'long' })), semana: fmt(t.ini, { weekday: 'long' }),
      num: fmt(t.ini, { day: 'numeric' }), mes: fmt(t.ini, { month: 'short' }).replace('.', '').slice(0, 3), hora: horaDe(t),
      rel: k === clave(ahora) ? 'Hoy' : k === clave(ahora + 864e5) ? 'Mañana' : '',
    };
  }

  // ---------- Destinos ----------
  const f = (ms) => new Date(ms).toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const base = /vercel\.app$/.test(location.hostname) && !/-git-|-[a-z0-9]{9}-/.test(location.hostname) ? 'https://odfrancovinzon.vonn.com.ar' : location.origin;
  const linkDe = (t) => (t.codigo ? `${base}/t/${t.codigo}` : '');
  function google(t) {
    const l = linkDe(t);
    return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: titulo(t), dates: `${f(t.ini)}/${f(t.fin)}`, details: l ? `Para confirmar, cambiar o cancelar el turno entrá acá:\n${l}` : 'Turno en el consultorio.', location: DIR });
  }
  function icsLocal(t) {
    const x = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Franco Vinzon Odontologo//Turnos//ES', 'BEGIN:VEVENT', `UID:turno-${f(t.ini)}@odfrancovinzon`, `DTSTAMP:${f(Date.now())}`, `DTSTART:${f(t.ini)}`, `DTEND:${f(t.fin)}`, `SUMMARY:${titulo(t)}`, 'LOCATION:Ameghino 410\\, Concepción del Uruguay', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Turno', 'TRIGGER:-P1D', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    return URL.createObjectURL(new Blob([x], { type: 'text/calendar;charset=utf-8' }));
  }
  const apple = (t) => (t.codigo ? `/api/reservar?codigo=${encodeURIComponent(t.codigo)}&ics=1` : icsLocal(t));

  // ---------- Recordar que ya se guardó (solo la hora del turno, nunca el código) ----------
  const clave = (t) => `turno-guardado-${t.ini}`;
  const guardado = (t) => { try { return localStorage.getItem(clave(t)) === '1'; } catch (e) { return false; } };
  function marcarGuardado(t) {
    try { localStorage.setItem(clave(t), '1'); } catch (e) { /* modo privado */ }
    window.dispatchEvent(new CustomEvent('turno-guardado', { detail: { ini: t.ini } }));
  }

  // ---------- Imagen: el mismo ticket, listo para las fotos del teléfono ----------
  async function imagen(t) {
    const logo = new Image(); logo.src = '/assets/logo-horizontal.png';
    await Promise.all([logo.decode().catch(() => {}), ...['600 40px Inter', '700 40px Inter'].map((x) => document.fonts.load(x).catch(() => {}))]);
    const p = partes(t), sobre = t.tipo === 'sobreturno', link = linkDe(t).replace(/^https?:\/\//, '');
    const datos = [t.nombre && ['Paciente', t.nombre], t.motivo && ['Motivo', t.motivo], ['Dónde', 'Ameghino 410, Concepción del Uruguay']].filter(Boolean);
    const W = 1080, X = 80, A = W - X * 2, M = 52, Y = 210, CORTE = Y + (sobre ? 324 : 264), FILA = 104, FIN = CORTE + FILA * datos.length + 12, H = FIN + 200;
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    // Escribe achicando la letra hasta que entre en el ancho.
    const txt = (s, x, y, peso, px, color, max, centro) => {
      do { g.font = `${peso} ${px}px ${LETRA}`; px -= 2; } while (px > 22 && g.measureText(s).width > max);
      g.fillStyle = color; g.textAlign = centro ? 'center' : 'left'; g.fillText(s, x, y);
    };
    const caja = (y, h, r) => { g.beginPath(); g.roundRect(X, y, A, h, r); g.fill(); };
    g.fillStyle = '#F3F5F8'; g.fillRect(0, 0, W, H);
    if (logo.naturalWidth) { const an = 330, al = an * logo.naturalHeight / logo.naturalWidth; g.drawImage(logo, (W - an) / 2, 62, an, al); }
    g.fillStyle = '#FFFFFF'; caja(Y, FIN - Y, 44); g.fillStyle = '#1E3A5F'; caja(Y, CORTE - Y, [44, 44, 0, 0]);
    txt(p.largo, X + M, Y + 86, 500, 44, '#D3DFEE', A - M * 2);
    txt(p.hora, X + M - 4, Y + 206, 700, 116, '#FFFFFF', A - M * 2);
    if (sobre) txt('Sobreturno, puede haber espera', X + M, Y + 274, 400, 36, '#F3D9A4', A - M * 2);
    datos.forEach(([k, v], i) => { const y = CORTE + 6 + FILA * i; txt(k, X + M, y + 64, 400, 34, '#56637A', 180); txt(v, X + M + 180, y + 64, 500, 36, '#14243A', A - M * 2 - 180); if (i) { g.fillStyle = '#E2E7EE'; g.fillRect(X + M, y, A - M, 2); } });
    if (link) { txt('Para cambiarlo o cancelarlo', W / 2, FIN + 82, 400, 32, '#56637A', A, true); txt(link, W / 2, FIN + 132, 600, 36, '#1E3A5F', A, true); }
    else txt('Si no podés venir, avisá con tiempo', W / 2, FIN + 108, 400, 34, '#56637A', A, true);
    return new Promise((ok) => c.toBlob(ok, 'image/png'));
  }

  // ---------- Piezas compartidas ----------
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const TRAZOS = { chevron: 'm9 5 7 7-7 7', listo: 'm5 12.500 4.500 4.500L19 7.500' };
  function icono(n, cls) {
    const S = 'http://www.w3.org/2000/svg', s = document.createElementNS(S, 'svg'), d = document.createElementNS(S, 'path');
    for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: 22, height: 22, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.75, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) s.setAttribute(k, v);
    if (cls) s.setAttribute('class', cls); d.setAttribute('d', TRAZOS[n]); s.append(d); return s;
  }

  const CSS_PIEZAS = `
  .gt-ticket{border-radius:16px;background:#fff;box-shadow:0 0 0 .5px rgba(20,36,58,.07);font-family:${LETRA};color:#14243A;overflow:hidden;text-align:left}
  .gt-arriba{padding:13px 16px 14px;background:#1E3A5F;color:#fff}
  .gt-linea{display:flex;align-items:baseline;justify-content:space-between;gap:12px}
  .gt-dia{font-size:15px;font-weight:500;line-height:1.35;letter-spacing:-.008em;color:#D3DFEE}
  .gt-hora{margin-top:1px;font-size:34px;font-weight:700;line-height:1.12;letter-spacing:-.03em;font-variant-numeric:tabular-nums}
  .gt-aviso{margin-top:3px;font-size:13px;line-height:1.35;color:#F3D9A4}
  .gt-estado{flex:none;display:inline-flex;align-items:center;gap:4px;font-size:13px;font-weight:500;color:#D3DFEE}
  .gt-estado svg{align-self:center;width:14px;height:14px;stroke-width:2.4}
  .gt-datos{margin:0;padding:2px 16px}
  .gt-datos div{display:grid;grid-template-columns:72px 1fr;gap:8px;margin-right:-16px;padding:9px 16px 9px 0}
  .gt-datos div+div{border-top:1px solid #E2E7EE}
  .gt-datos dt{font-size:14px;line-height:1.45;color:#56637A}
  .gt-datos dd{margin:0;font-size:15px;line-height:1.35;font-weight:500;overflow-wrap:anywhere}
  .gt-ticket.apagado .gt-arriba{background:#E2E7EE;color:#56637A}
  .gt-ticket.apagado :is(.gt-dia,.gt-estado){color:#56637A}
  .gt-ticket.cancelado .gt-hora{text-decoration:line-through;text-decoration-thickness:2px}
  .gt-lista{border-radius:16px;background:#fff;box-shadow:0 0 0 .5px rgba(20,36,58,.07);overflow:hidden}
  .gt-turno{position:relative;display:flex;align-items:center;gap:10px;width:100%;min-height:56px;padding:8px 14px 8px 16px;border:0;background:none;font-family:${LETRA};color:#14243A;text-align:left;cursor:pointer}
  .gt-turno+.gt-turno::before{content:'';position:absolute;top:0;right:0;left:16px;height:1px;background:#E2E7EE}
  .gt-info{flex:1;min-width:0;font-size:16px;line-height:1.3;letter-spacing:-.011em}
  .gt-info small{display:block;margin-top:1px;font-size:13px;letter-spacing:0;color:#7A5512;white-space:nowrap}
  .gt-turno b{flex:none;font-size:17px;line-height:1.22;font-weight:600;letter-spacing:-.014em;font-variant-numeric:tabular-nums}
  .gt-turno .gt-ch{flex:none;width:16px;height:16px;color:#B3BCC8}
  .gt-turno:active{background:#EBEFF4}
  .gt-turno:focus-visible{outline:3px solid rgba(30,58,95,.45);outline-offset:-3px;border-radius:16px}
  @media (hover:hover){.gt-turno:hover{background:#F8FAFC}}`;
  const estilos = () => { if (!document.getElementById('gt-css')) { const s = el('style', '', CSS_PIEZAS); s.id = 'gt-css'; document.head.append(s); } };

  // Ticket del turno. estado: '' | 'confirmado' | 'cancelado' | 'pasado'
  function ticket(t, estado = '') {
    estilos();
    const p = partes(t), sobre = t.tipo === 'sobreturno', apagado = estado === 'cancelado' || estado === 'pasado';
    const c = el('section', `gt-ticket${apagado ? ' apagado ' + estado : ''}`); c.setAttribute('aria-label', 'Tu turno');
    const a = el('div', 'gt-arriba'), l = el('div', 'gt-linea'); l.append(el('div', 'gt-dia', p.largo));
    if (estado) { const s = el('span', 'gt-estado', estado === 'pasado' ? 'Ya pasó' : Mayus(estado)); if (estado === 'confirmado') s.prepend(icono('listo')); l.append(s); }
    else if (p.rel) l.append(el('span', 'gt-estado', p.rel));
    a.append(l, el('div', 'gt-hora', p.hora));
    if (sobre && !apagado) a.append(el('div', 'gt-aviso', 'Sobreturno, puede haber espera'));
    const d = el('dl', 'gt-datos');
    [['Paciente', t.nombre], ['Motivo', t.motivo], ['Dónde', 'Ameghino 410']].forEach(([k, v]) => { if (!v) return; const x = el('div'); x.append(el('dt', '', k), el('dd', '', v)); d.append(x); });
    c.append(a, d); return c;
  }

  // Horario para elegir: una fila de la lista (.gt-lista), con el día a la izquierda y la hora a la derecha.
  function opcion(o, marca = 'chevron') {
    estilos();
    const p = partes(o), sobre = o.tipo === 'sobreturno', b = el('button', 'gt-turno' + (sobre ? ' sobre' : '')); b.type = 'button';
    const i = el('span', 'gt-info', p.rel ? `${p.rel}, ${p.largo.toLowerCase()}` : p.largo);
    if (sobre) i.append(el('small', '', 'Sobreturno, puede haber espera'));
    b.append(i, el('b', '', p.hora), icono(marca, 'gt-ch')); b.setAttribute('aria-label', `${cuando(o)}${sobre ? '. Sobreturno: es antes, pero puede que esperes un rato' : ''}`);
    return b;
  }

  // ---------- Hoja para guardar ----------
  const CSS_HOJA = `
  :host{all:initial}
  *,*::before,*::after{box-sizing:border-box;margin:0;padding:0;-webkit-tap-highlight-color:transparent}
  dialog{position:fixed;inset:auto 0 0;margin:0 auto;width:min(480px,100%);max-width:none;max-height:94dvh;overflow:auto;overscroll-behavior:contain;border:0;border-radius:20px 20px 0 0;padding:20px 16px calc(6px + env(safe-area-inset-bottom));background:#F3F5F8;color:#14243A;font:400 16px/1.4 ${LETRA};letter-spacing:-.011em;-webkit-font-smoothing:antialiased;box-shadow:0 10px 40px rgba(20,36,58,.18);transition:transform .22s cubic-bezier(.32,.72,0,1),opacity .2s}
  dialog::backdrop{background:rgba(15,26,42,.42);transition:opacity .2s}
  dialog[open]{animation:sube .42s cubic-bezier(.32,.72,0,1)}dialog[open]::backdrop{animation:ap .3s}
  dialog.sale{transform:translateY(100%)}dialog.sale::backdrop{opacity:0}
  @keyframes sube{from{transform:translateY(100%)}}@keyframes ap{from{opacity:0}}
  @media (min-width:720px){dialog{inset:0;margin:auto;width:380px;height:fit-content;border-radius:20px;padding:24px 20px 10px}dialog.sale{transform:scale(.97);opacity:0}@keyframes sube{from{transform:scale(.96);opacity:0}}}
  h2{font-size:17px;font-weight:600;line-height:1.25;letter-spacing:-.014em;text-align:center;text-wrap:balance}h2:focus,h2:focus-visible{outline:none}
  p{margin:3px 0 16px;font-size:14px;line-height:1.4;letter-spacing:-.006em;text-align:center;color:#56637A}
  button,a{font:inherit;letter-spacing:inherit;color:inherit;text-decoration:none;border:0;background:none;cursor:pointer}
  :focus-visible{outline:3px solid rgba(30,58,95,.45);outline-offset:2px}
  .btn{display:flex;align-items:center;justify-content:center;width:100%;min-height:46px;padding:6px 14px;border-radius:12px;background:#1E3A5F;color:#fff;font-weight:600;text-align:center;transition:transform .18s cubic-bezier(.32,.72,0,1),background-color .18s}
  .btn:active{transform:scale(.98);background:#152B48}
  .grupo{margin-top:12px;border-radius:16px;background:#fff;box-shadow:0 0 0 .5px rgba(20,36,58,.07);overflow:hidden}
  .fila{position:relative;display:flex;align-items:center;width:100%;min-height:48px;padding:8px 16px;text-align:left;overflow-wrap:anywhere}
  .fila+.fila::before{content:'';position:absolute;top:0;right:0;left:16px;height:1px;background:#E2E7EE}
  .fila:active{background:#EBEFF4}.fila.ok{color:#1C6B3C}
  .no{display:block;width:100%;min-height:44px;margin-top:4px;color:#1E3A5F}
  .tilde{display:block;width:34px;height:34px;margin:2px auto 8px;color:#1C6B3C;stroke-width:2}
  .tilde path{stroke-dasharray:24;animation:traza .4s .1s both cubic-bezier(.32,.72,0,1)}@keyframes traza{from{stroke-dashoffset:24}to{stroke-dashoffset:0}}
  .paso{animation:entra .3s cubic-bezier(.32,.72,0,1)}@keyframes entra{from{opacity:0;transform:translateY(8px)}}
  @media (hover:hover){.btn:hover{background:#152B48}.fila:hover{background:#F8FAFC}}
  @media (prefers-reduced-motion:reduce){*,::backdrop{animation:none!important;transition:none!important}dialog{animation:none!important;transition:none!important}}`;

  function abrir(t) {
    const antes = document.activeElement, host = el('div'), raiz = host.attachShadow({ mode: 'open' }), d = el('dialog');
    raiz.append(el('style', '', CSS_HOJA), d); d.setAttribute('aria-labelledby', 'gt-t');
    const p = partes(t), foto = imagen(t).catch(() => null);
    let cerrando = false;
    const quitar = () => { host.remove(); if (antes && antes.isConnected && antes.focus) antes.focus({ preventScroll: true }); };
    const cerrar = () => { if (cerrando) return; cerrando = true; d.classList.add('sale'); setTimeout(() => { if (d.open && d.close) d.close(); quitar(); window.dispatchEvent(new Event('turno-hoja-cerrada')); }, 210); };
    const resumen = () => el('p', '', `${p.largo}, ${p.hora} hs`);
    const boton = (cls, txt, alTocar) => { const b = el('button', cls, txt); b.type = 'button'; b.onclick = alTocar; return b; };
    const mostrar = (...x) => { const v = el('div', 'paso'); v.append(...x); d.replaceChildren(v); d.scrollTop = 0; const h = v.querySelector('h2'); h.id = 'gt-t'; h.tabIndex = -1; h.focus({ preventScroll: true }); };

    function listo(detalle) {
      marcarGuardado(t);
      mostrar(icono('listo', 'tilde'), el('h2', '', 'Turno guardado'), el('p', '', detalle), boton('btn', 'Listo', cerrar));
    }
    // El calendario se abre afuera y no avisa si se guardó: se le pregunta a la persona.
    const preguntar = () => mostrar(el('h2', '', '¿Quedó en tu calendario?'), resumen(),
      boton('btn', 'Sí, ya quedó', () => listo('Lo tenés en tu calendario.')), boton('no', 'No, probar de otra forma', opciones));

    function opciones() {
      const cual = esIphone ? 'del iPhone' : esIpad ? 'del iPad' : 'de Apple';
      const destinos = { apple: ['Agregar al calendario ' + cual, 'Calendario ' + cual, apple(t)], google: ['Agregar a Google Calendar', 'Google Calendar', google(t)] };
      const calendario = (k, principal) => {
        const [largo, corto, url] = destinos[k], a = el('a', 'gt-op ' + (principal ? 'btn' : 'fila'), principal ? largo : corto); a.href = url;
        if (k === 'google') { a.target = '_blank'; a.rel = 'noopener'; }
        a.onclick = () => setTimeout(preguntar, 500); return a;
      };
      const im = boton('gt-op fila', 'Guardar como imagen', async () => {
        const b = await foto; if (!b) { im.textContent = 'No se pudo armar la imagen'; return; }
        const archivo = new File([b], 'mi-turno.png', { type: 'image/png' });
        if (esCelu && navigator.canShare && navigator.canShare({ files: [archivo] })) { try { await navigator.share({ files: [archivo] }); listo('Tenés la imagen con el día, la hora y el link.'); } catch (e) { if (e && e.name !== 'AbortError') im.textContent = 'No se pudo guardar la imagen'; } return; }
        const l = el('a'); l.href = URL.createObjectURL(b); l.download = 'mi-turno.png'; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 5000);
        listo('La imagen quedó en tus descargas.');
      });
      const puede = Boolean(navigator.share), url = linkDe(t);
      const co = boton('gt-op fila', puede ? 'Compartir' : url ? 'Copiar el link' : 'Copiar los datos', async () => {
        const texto = `${titulo(t)}: ${cuando(t)}, en Ameghino 410.`;
        try {
          if (puede) { await navigator.share({ title: 'Mi turno', text: texto, ...(url ? { url } : {}) }); listo('Lo tenés en el mensaje que mandaste.'); return; }
          await navigator.clipboard.writeText([texto, url].filter(Boolean).join('\n')); co.textContent = 'Copiado, pegalo en un mensaje'; co.classList.add('ok');
        } catch (e) { if (e && e.name !== 'AbortError') co.textContent = url || texto; }
      });
      const g = el('div', 'grupo'), [uno, dos] = esApple ? ['apple', 'google'] : ['google', 'apple'];
      g.append(...(esApple ? [calendario(dos), im, co] : [im, co, calendario(dos)]));
      mostrar(el('h2', '', t.cambio ? 'Guardá el nuevo horario' : t.ultimoPaso ? 'Último paso: guardá tu turno' : 'Guardá tu turno'),
        t.cambio ? el('p', '', 'Si guardaste el anterior en el calendario, borralo.') : resumen(), calendario(uno, true), g, boton('no', t.ultimoPaso || t.cambio ? 'Ahora no' : 'Cerrar', cerrar));
    }

    d.addEventListener('cancel', (e) => { e.preventDefault(); cerrar(); });
    host.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); cerrar(); } });
    // En el último paso un toque afuera no la cierra: se sale con "Ahora no".
    d.addEventListener('click', (e) => { if (e.target !== d || t.ultimoPaso) return; const r = d.getBoundingClientRect(); if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) cerrar(); });
    document.body.append(host); if (d.showModal) d.showModal(); else { d.setAttribute('open', ''); d.style.zIndex = 9999; }
    opciones();
  }
  window.GuardarTurno = { abrir, cuando, titulo, partes, ticket, opcion, guardado };
})();
