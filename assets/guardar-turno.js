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
    const W = 1080, H = 1350, X = 70, A = W - X * 2, M = 64, c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'), p = partes(t), sobre = t.tipo === 'sobreturno', link = linkDe(t).replace(/^https?:\/\//, '');
    // Escribe achicando la letra hasta que entre en el ancho.
    const txt = (s, x, y, peso, px, color, max, centro) => {
      do { g.font = `${peso} ${px}px ${LETRA}`; px -= 2; } while (px > 22 && g.measureText(s).width > max);
      g.fillStyle = color; g.textAlign = centro ? 'center' : 'left'; g.fillText(s, x, y);
    };
    const caja = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
    g.fillStyle = '#F3F5F8'; g.fillRect(0, 0, W, H);
    if (logo.naturalWidth) { const an = 430, al = an * logo.naturalHeight / logo.naturalWidth; g.drawImage(logo, (W - an) / 2, 52, an, al); }
    const Y = 226, CORTE = 742, FIN = 1154;
    g.save(); g.shadowColor = 'rgba(20,36,58,.16)'; g.shadowBlur = 60; g.shadowOffsetY = 20; g.fillStyle = '#FFFFFF'; caja(X, Y, A, FIN - Y, 56); g.fill(); g.restore();
    g.fillStyle = '#1E3A5F'; caja(X, Y, A, CORTE - Y, [56, 56, 0, 0]); g.fill();
    txt(p.largo, X + M, Y + 112, 600, 58, '#FFFFFF', A - M * 2);
    if ('letterSpacing' in g) g.letterSpacing = '-10px';
    txt(p.hora, X + M - 10, Y + 338, 700, 236, '#FFFFFF', A - M * 2);
    if ('letterSpacing' in g) g.letterSpacing = '0px';
    txt(sobre ? 'Sobreturno: puede que esperes un rato' : 'Od. Franco Vinzón', X + M, Y + 440, 500, 40, sobre ? '#F3D9A4' : '#C6D3E3', A - M * 2);
    g.save(); caja(X, Y, A, FIN - Y, 56); g.clip(); g.fillStyle = '#EEF1F5'; [X, X + A].forEach((x) => { g.beginPath(); g.arc(x, CORTE, 26, 0, 7); g.fill(); }); g.restore();
    g.strokeStyle = '#D3DAE4'; g.lineWidth = 4; g.lineCap = 'round'; g.setLineDash([2, 16]); g.beginPath(); g.moveTo(X + 52, CORTE + 2); g.lineTo(X + A - 52, CORTE + 2); g.stroke(); g.setLineDash([]);
    const datos = [t.nombre && ['Paciente', t.nombre], t.motivo && ['Motivo', t.motivo], ['Dónde', 'Ameghino 410, Concepción del Uruguay']].filter(Boolean);
    const alto = (FIN - CORTE) / datos.length;
    datos.forEach(([k, v], i) => { const y = CORTE + alto * (i + .5) + 14; txt(k, X + M, y, 400, 36, '#56637A', 180); txt(v, X + M + 190, y, 600, 40, '#14243A', A - M * 2 - 190); if (i) { g.fillStyle = '#E2E7EE'; g.fillRect(X + M, CORTE + alto * i, A - M * 2, 2); } });
    if (link) { txt('Para cambiarlo o cancelarlo', W / 2, 1232, 400, 36, '#56637A', A, true); txt(link, W / 2, 1288, 600, 42, '#1E3A5F', A, true); }
    else txt('Si no podés venir, avisá con tiempo', W / 2, 1262, 400, 38, '#56637A', A, true);
    return new Promise((ok) => c.toBlob(ok, 'image/png'));
  }

  // ---------- Piezas compartidas ----------
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const TRAZOS = {
    calendario: 'M6.5 5h11a3 3 0 0 1 3 3v9.500a3 3 0 0 1-3 3h-11a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3zM3.500 10h17M8 3v4M16 3v4', imagen: 'M6.500 4.500h11a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3h-11a3 3 0 0 1-3-3v-9a3 3 0 0 1 3-3zM9 8.300a1.700 1.700 0 1 1 0 3.400 1.700 1.700 0 0 1 0-3.400M4.500 17l4.700-4 3.300 2.700 3.500-3.200 4 3.500',
    compartir: 'M12 15V3.500M8 7l4-3.500L16 7M7 11H6a1.500 1.500 0 0 0-1.500 1.500V19A1.500 1.500 0 0 0 6 20.500h12a1.500 1.500 0 0 0 1.500-1.500v-6.500A1.500 1.500 0 0 0 18 11h-1',
    link: 'M10 14a4 4 0 0 0 5.700 0l3.100-3.100a4 4 0 0 0-5.700-5.700L12 6.300M14 10a4 4 0 0 0-5.700 0l-3.100 3.100a4 4 0 0 0 5.700 5.700L12 17.700', chevron: 'm9 5 7 7-7 7', listo: 'm5 12.500 4.500 4.500L19 7.500',
  };
  function icono(n, cls) {
    const S = 'http://www.w3.org/2000/svg', s = document.createElementNS(S, 'svg'), d = document.createElementNS(S, 'path');
    for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: 22, height: 22, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.75, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) s.setAttribute(k, v);
    if (cls) s.setAttribute('class', cls); d.setAttribute('d', TRAZOS[n]); s.append(d); return s;
  }

  const CSS_PIEZAS = `
  .gt-ticket{position:relative;border-radius:24px;background:#fff;box-shadow:0 1px 2px rgba(20,36,58,.05),0 14px 40px rgba(20,36,58,.12);font-family:${LETRA};color:#14243A;overflow:hidden;text-align:left}
  .gt-arriba{padding:20px 22px 22px;background:#1E3A5F;color:#fff}
  .gt-linea{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:28px}
  .gt-dia{font-size:18px;font-weight:600;line-height:1.25;letter-spacing:-.015em}
  .gt-hora{margin-top:6px;font-size:68px;font-weight:700;line-height:1;letter-spacing:-.045em;font-variant-numeric:tabular-nums}
  .gt-aviso{margin-top:10px;font-size:15px;line-height:1.35;color:#F3D9A4}
  .gt-pill{flex:none;display:inline-flex;align-items:center;gap:3px;min-height:28px;padding:0 10px;border-radius:99px;background:rgba(255,255,255,.16);color:#fff;font-size:13px;font-weight:600}
  .gt-pill svg{width:15px;height:15px;stroke-width:2.4}
  .gt-pill.oro{background:#F3D9A4;color:#4A330A}
  .gt-corte{position:relative;height:0;margin:0 20px}.gt-corte i{position:absolute;inset:4px 0 auto;border-top:2px dotted #C3CDDA}
  .gt-corte::before,.gt-corte::after{content:'';position:absolute;top:-10px;width:20px;height:20px;border-radius:50%;background:var(--fondo,#F3F5F8)}
  .gt-corte::before{left:-30px}.gt-corte::after{right:-30px}
  .gt-datos{margin:0;padding:12px 22px 10px}
  .gt-datos div{display:grid;grid-template-columns:82px 1fr;gap:10px;padding:10px 0}
  .gt-datos div+div{border-top:1px solid #E2E7EE}
  .gt-datos dt{font-size:15px;line-height:1.4;color:#56637A}
  .gt-datos dd{margin:0;font-size:16px;line-height:1.35;font-weight:600;overflow-wrap:anywhere}
  .gt-ticket.apagado .gt-arriba{background:#E2E7EE;color:#56637A}
  .gt-ticket.apagado .gt-pill{background:#fff;color:#56637A}
  .gt-ticket.apagado.cancelado .gt-hora{text-decoration:line-through;text-decoration-thickness:4px}
  .gt-turno{display:flex;align-items:center;gap:16px;width:100%;min-height:84px;padding:10px 16px 10px 10px;border:0;border-radius:22px;background:#fff;box-shadow:0 1px 2px rgba(20,36,58,.04),0 6px 20px rgba(20,36,58,.05);font-family:${LETRA};color:#14243A;text-align:left;cursor:pointer;transition:transform .18s cubic-bezier(.32,.72,0,1),box-shadow .18s,opacity .2s}
  .gt-ficha{display:grid;align-content:center;justify-items:center;flex:none;width:64px;height:68px;border-radius:15px;background:#E6EDF6;color:#1E3A5F;line-height:1}
  .gt-ficha b{font-size:29px;font-weight:700;letter-spacing:-.035em}.gt-ficha small{margin-top:4px;font-size:13px;font-weight:600}
  .gt-info{flex:1;min-width:0;display:grid;gap:3px}
  .gt-info b{font-size:27px;line-height:1.05;font-weight:700;letter-spacing:-.03em;font-variant-numeric:tabular-nums}
  .gt-info span{font-size:15px;line-height:1.35;color:#56637A}
  .gt-turno .gt-ch{flex:none;width:18px;height:18px;color:#A5AFBD}
  .gt-turno.sobre{background:#FBF1DD;padding-top:13px;padding-bottom:13px}.gt-turno.sobre .gt-ficha{background:#F3DFB4;color:#5E420C}.gt-turno.sobre .gt-info span{color:#7A5512}.gt-turno.sobre .gt-ch{color:#B08A45}
  .gt-turno:active{transform:scale(.98)}
  .gt-turno.elegido{box-shadow:0 0 0 2.5px #1E3A5F}
  .gt-turno.elegido .gt-ch{color:#1E3A5F}
  .gt-turno:focus-visible{outline:3px solid rgba(30,58,95,.45);outline-offset:3px}
  @media (hover:hover){.gt-turno:hover{box-shadow:0 0 0 1.5px #A9BAD0,0 8px 24px rgba(20,36,58,.08)}.gt-turno.elegido:hover{box-shadow:0 0 0 2.5px #1E3A5F}}
  @media (max-width:340px){.gt-hora{font-size:56px}}
  @media (prefers-reduced-motion:reduce){.gt-turno{transition:none}}`;
  const estilos = () => { if (!document.getElementById('gt-css')) { const s = el('style', '', CSS_PIEZAS); s.id = 'gt-css'; document.head.append(s); } };

  // Ticket del turno. estado: '' | 'confirmado' | 'cancelado' | 'pasado'
  function ticket(t, estado = '') {
    estilos();
    const p = partes(t), sobre = t.tipo === 'sobreturno', apagado = estado === 'cancelado' || estado === 'pasado';
    const c = el('section', `gt-ticket${apagado ? ' apagado ' + estado : ''}`); c.setAttribute('aria-label', 'Tu turno');
    const a = el('div', 'gt-arriba'), l = el('div', 'gt-linea'); l.append(el('div', 'gt-dia', p.largo));
    if (estado) { const s = el('span', 'gt-pill', Mayus(estado === 'pasado' ? 'Ya pasó' : estado)); if (estado === 'confirmado') s.prepend(icono('listo')); l.append(s); }
    else if (sobre) l.append(el('span', 'gt-pill oro', 'Sobreturno')); else if (p.rel) l.append(el('span', 'gt-pill', p.rel));
    a.append(l, el('div', 'gt-hora', p.hora));
    if (sobre && !apagado) a.append(el('div', 'gt-aviso', `${estado ? 'Es un sobreturno: p' : 'P'}uede que tengas que esperar un rato.`));
    const d = el('dl', 'gt-datos');
    [['Paciente', t.nombre], ['Motivo', t.motivo], ['Dónde', 'Ameghino 410, Concepción del Uruguay']].forEach(([k, v]) => { if (!v) return; const x = el('div'); x.append(el('dt', '', k), el('dd', '', v)); d.append(x); });
    const k = el('div', 'gt-corte'); k.append(el('i')); c.append(a, k, d); return c;
  }

  // Horario para elegir: día grande, hora protagonista.
  function opcion(o) {
    estilos();
    const p = partes(o), sobre = o.tipo === 'sobreturno', b = el('button', 'gt-turno' + (sobre ? ' sobre' : '')); b.type = 'button';
    const h = el('span', 'gt-ficha'); h.append(el('b', '', p.num), el('small', '', p.mes));
    const i = el('span', 'gt-info'); i.append(el('b', '', p.hora), el('span', '', p.rel ? `${p.rel}, ${p.semana}` : `${Mayus(p.semana)} a la ${Number(p.hora.slice(0, 2)) < 12 ? 'mañana' : 'tarde'}`));
    if (sobre) { const n = el('span', '', ': es antes, pero puede que esperes un rato'); n.prepend(el('strong', '', 'Sobreturno')); i.append(n); }
    b.append(h, i, icono('chevron', 'gt-ch')); b.setAttribute('aria-label', `${cuando(o)}${sobre ? '. Sobreturno: es antes, pero puede que esperes un rato' : ''}`);
    return b;
  }

  // ---------- Hoja para guardar ----------
  const CSS_HOJA = `
  :host{all:initial}
  *,*::before,*::after{box-sizing:border-box;margin:0;padding:0;-webkit-tap-highlight-color:transparent}
  dialog{position:fixed;inset:auto 0 0;margin:0 auto;width:min(480px,100%);max-width:none;max-height:94dvh;overflow:auto;overscroll-behavior:contain;border:0;border-radius:28px 28px 0 0;padding:26px 20px calc(14px + env(safe-area-inset-bottom));background:#F3F5F8;color:#14243A;font:400 17px/1.41 ${LETRA};letter-spacing:-.012em;-webkit-font-smoothing:antialiased;box-shadow:0 10px 40px rgba(20,36,58,.18);transition:transform .22s cubic-bezier(.32,.72,0,1),opacity .2s}
  dialog::backdrop{background:rgba(15,26,42,.46);transition:opacity .2s}
  dialog[open]{animation:sube .42s cubic-bezier(.32,.72,0,1)}dialog[open]::backdrop{animation:ap .3s}
  dialog.sale{transform:translateY(100%)}dialog.sale::backdrop{opacity:0}
  @keyframes sube{from{transform:translateY(100%)}}@keyframes ap{from{opacity:0}}
  @media (min-width:720px){dialog{inset:0;margin:auto;height:fit-content;border-radius:28px;padding:30px 28px 16px}dialog.sale{transform:scale(.97);opacity:0}@keyframes sube{from{transform:scale(.96);opacity:0}}}
  h2{font-size:26px;font-weight:700;line-height:1.15;letter-spacing:-.024em;text-wrap:balance;outline:none}
  p{margin-top:8px;font-size:16px;line-height:1.42;color:#56637A}
  .turno{display:flex;align-items:center;gap:14px;margin:18px 0 16px}
  .ficha{display:grid;align-content:center;justify-items:center;flex:none;width:58px;height:62px;border-radius:15px;background:#1E3A5F;color:#fff;line-height:1}
  .ficha b{font-size:26px;font-weight:700;letter-spacing:-.03em}.ficha small{margin-top:4px;font-size:13px;font-weight:600}
  .turno strong{display:block;font-size:26px;font-weight:700;line-height:1.1;letter-spacing:-.03em;font-variant-numeric:tabular-nums}
  .turno span span{display:block;margin-top:2px;font-size:15px;color:#56637A}
  button,a{font:inherit;letter-spacing:inherit;color:inherit;text-decoration:none;border:0;background:none;cursor:pointer}
  :focus-visible{outline:3px solid rgba(30,58,95,.45);outline-offset:2px}
  h2:focus-visible{outline:none}
  .btn{display:flex;align-items:center;justify-content:center;gap:9px;width:100%;min-height:56px;padding:8px 20px;border-radius:999px;background:#1E3A5F;color:#fff;font-weight:600;text-align:center;transition:transform .18s cubic-bezier(.32,.72,0,1),background-color .18s}
  .btn:active{transform:scale(.98);background:#152B48}
  .btn.suave{margin-top:10px;background:#E1E9F3;color:#1E3A5F}
  .grupo{margin-top:14px;border-radius:20px;background:#fff;box-shadow:0 1px 2px rgba(20,36,58,.04),0 6px 20px rgba(20,36,58,.05);overflow:hidden}
  .fila{position:relative;display:flex;align-items:center;gap:14px;width:100%;min-height:58px;padding:9px 16px;text-align:left}
  .fila+.fila::before{content:'';position:absolute;top:0;right:0;left:52px;height:1px;background:#E2E7EE}
  .fila>svg:first-child{flex:none;color:#1E3A5F}.fila>span{flex:1;min-width:0;font-weight:500}
  .fila small{display:block;font-size:14px;font-weight:400;line-height:1.35;color:#56637A;letter-spacing:0;overflow-wrap:anywhere}
  .fila .ch{flex:none;width:17px;height:17px;color:#A5AFBD}.fila:active{background:#EBEFF4}
  .no{display:block;width:100%;min-height:48px;margin-top:8px;color:#56637A;font-size:16px;font-weight:500}
  .bien{text-align:center;padding:14px 0 4px}.bien .turno{justify-content:center;text-align:left}
  .tilde{display:grid;place-items:center;width:76px;height:76px;margin:0 auto 18px;border-radius:50%;background:#1C6B3C;color:#fff;animation:salta .5s cubic-bezier(.32,.72,0,1)}
  .tilde svg{width:40px;height:40px;stroke-width:2.4}.tilde path{stroke-dasharray:24;animation:traza .4s .18s both cubic-bezier(.32,.72,0,1)}
  @keyframes salta{from{transform:scale(.6);opacity:0}}@keyframes traza{from{stroke-dashoffset:24}to{stroke-dashoffset:0}}
  .paso{animation:entra .3s cubic-bezier(.32,.72,0,1)}@keyframes entra{from{opacity:0;transform:translateY(8px)}}
  @media (hover:hover){.btn:hover{background:#152B48}.btn.suave:hover{background:#D3DFED}.fila:hover{background:#F8FAFC}.no:hover{color:#14243A}}
  @media (max-width:374px){.btn{padding:8px 12px;font-size:16px;gap:7px}}
  @media (max-height:700px){dialog{padding-top:20px}h2{font-size:23px}.turno{margin:12px 0}.btn{min-height:52px}.fila{min-height:54px}.no{margin-top:4px}}
  @media (prefers-reduced-motion:reduce){*,::backdrop{animation:none!important;transition:none!important}dialog{animation:none!important;transition:none!important}}`;

  function abrir(t) {
    const antes = document.activeElement, host = el('div'), raiz = host.attachShadow({ mode: 'open' }), d = el('dialog');
    raiz.append(el('style', '', CSS_HOJA), d); d.setAttribute('aria-labelledby', 'gt-t');
    const p = partes(t), foto = imagen(t).catch(() => null);
    let cerrando = false;
    const quitar = () => { host.remove(); if (antes && antes.isConnected && antes.focus) antes.focus({ preventScroll: true }); };
    const cerrar = () => { if (cerrando) return; cerrando = true; d.classList.add('sale'); setTimeout(() => { if (d.open && d.close) d.close(); quitar(); }, 210); };
    const resumen = () => {
      const r = el('div', 'turno'), h = el('span', 'ficha'), x = el('span'); h.append(el('b', '', p.num), el('small', '', p.mes));
      x.append(el('strong', '', p.hora), el('span', '', p.largo)); r.append(h, x); return r;
    };
    const boton = (cls, txt, alTocar) => { const b = el('button', cls, txt); b.type = 'button'; b.onclick = alTocar; return b; };
    const mostrar = (...x) => { const v = el('div', 'paso'); v.append(...x); d.replaceChildren(v); d.scrollTop = 0; const h = v.querySelector('h2'); h.id = 'gt-t'; h.tabIndex = -1; h.focus({ preventScroll: true }); };

    function listo(detalle) {
      marcarGuardado(t);
      const v = el('div', 'bien'), c = el('div', 'tilde'); c.append(icono('listo'));
      v.append(c, el('h2', '', 'Turno guardado'), el('p', '', detalle), resumen(), boton('btn', 'Listo', cerrar), boton('no', 'Guardarlo también en otro lado', opciones));
      mostrar(v);
    }
    // El calendario se abre afuera y no avisa si se guardó: se le pregunta a la persona.
    const preguntar = () => mostrar(el('h2', '', '¿Quedó en tu calendario?'), el('p', '', 'Fijate que hayas tocado Guardar o Agregar.'), resumen(),
      boton('btn', 'Sí, ya quedó', () => listo('Lo tenés en tu calendario, con el link por si necesitás cambiarlo o cancelarlo.')), boton('btn suave', 'No, probar de otra forma', opciones));

    function opciones() {
      const deApple = esIphone ? 'Calendario del iPhone' : esIpad ? 'Calendario del iPad' : 'Calendario de Apple';
      const destinos = { apple: ['Agregar al calendario ' + (esIphone ? 'del iPhone' : esIpad ? 'del iPad' : 'de Apple'), deApple, apple(t)], google: ['Agregar a Google Calendar', 'Google Calendar', google(t)] };
      const calendario = (k, principal) => {
        const [largo, corto, url] = destinos[k], a = el('a', 'gt-op ' + (principal ? 'btn' : 'fila')); a.href = url;
        if (k === 'google') { a.target = '_blank'; a.rel = 'noopener'; }
        if (principal) a.append(icono('calendario'), el('span', '', largo)); else a.append(icono('calendario'), el('span', '', corto), icono('chevron', 'ch'));
        a.onclick = () => setTimeout(preguntar, 500); return a;
      };
      const fila = (ic, txt, chico, alTocar) => { const b = boton('gt-op fila', null, alTocar), s = el('span', '', txt), q = el('small', '', chico); s.append(q); b.append(icono(ic), s, icono('chevron', 'ch')); b.nota = q; return b; };
      const im = fila('imagen', 'Guardar como imagen', esCelu ? 'Queda en tus fotos' : 'Se descarga en la compu', async () => {
        const b = await foto; if (!b) { im.nota.textContent = 'No se pudo armar la imagen. Probá con otra opción.'; return; }
        const archivo = new File([b], 'mi-turno.png', { type: 'image/png' });
        if (esCelu && navigator.canShare && navigator.canShare({ files: [archivo] })) { try { await navigator.share({ files: [archivo] }); listo('Tenés la imagen con el día, la hora y el link del turno.'); } catch (e) { if (e && e.name !== 'AbortError') im.nota.textContent = 'No se pudo guardar. Probá con otra opción.'; } return; }
        const l = el('a'); l.href = URL.createObjectURL(b); l.download = 'mi-turno.png'; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 5000);
        listo('La imagen quedó en tus descargas.');
      });
      const puede = Boolean(navigator.share), url = linkDe(t);
      const co = fila(puede ? 'compartir' : 'link', puede ? 'Compartir' : url ? 'Copiar el link' : 'Copiar los datos', puede ? 'Mandátelo por WhatsApp o mail' : 'Para mandártelo por WhatsApp o mail', async () => {
        const texto = `${titulo(t)}: ${cuando(t)}, en Ameghino 410.`;
        try {
          if (puede) { await navigator.share({ title: 'Mi turno', text: texto, ...(url ? { url } : {}) }); listo('Lo tenés en el mensaje que mandaste, con el link del turno.'); return; }
          await navigator.clipboard.writeText([texto, url].filter(Boolean).join('\n'));
          co.nota.textContent = 'Copiado. Pegalo en un mensaje para no perderlo.'; co.lastChild.replaceWith(icono('listo', 'ch'));
        } catch (e) { if (e && e.name !== 'AbortError') co.nota.textContent = url || texto; }
      });
      const g = el('div', 'grupo'), [uno, dos] = esApple ? ['apple', 'google'] : ['google', 'apple'];
      g.append(...(esApple ? [calendario(dos), im, co] : [im, co, calendario(dos)]));
      mostrar(el('h2', '', t.cambio ? 'Guardá el nuevo horario' : t.ultimoPaso ? 'Último paso: guardá tu turno' : 'Guardá tu turno'),
        el('p', '', t.cambio ? 'Si tenías el anterior en el calendario, borralo.' : 'Así no se te pasa y tenés a mano el link para cambiarlo o cancelarlo.'),
        resumen(), calendario(uno, true), g, boton('no', t.ultimoPaso || t.cambio ? 'Ahora no' : 'Cerrar', cerrar));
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
