// En el celular, la cuenta se usa solo como aplicación ("Mi Consultorio", en la pantalla de inicio).
// Si el paciente entra desde el navegador, este cartel le explica cómo agregarla según su teléfono y no se puede cerrar.
// En la compu la cuenta sigue abriendo en el navegador. Sacar turnos nunca pasa por acá.
(() => {
  const ua = navigator.userAgent, WA = 'https://wa.me/5403442457764?text=Hola!%20No%20puedo%20agregar%20la%20aplicaci%C3%B3n%20del%20consultorio';
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), android = /Android/.test(ua);
  const enApp = () => navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)').matches;
  // Navegador de adentro de otra aplicación (Instagram, Facebook…): desde ahí no se puede agregar.
  const adentro = /Instagram|FBAN|FBAV|FB_IAB|Line\/|TikTok|musical_ly|Snapchat|GSA\//.test(ua) || (android && /; wv\)/.test(ua)) || (ios && !/Safari\//.test(ua));
  const otroIos = /CriOS|EdgiOS|FxiOS|OPiOS|OPT\//.test(ua), version = Number((/Version\/(\d+)/.exec(ua) || [])[1] || 0);

  let pedido = null, instalada = false, dlg = null;
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); pedido = e; if (dlg?.open) pintar(); });
  addEventListener('appinstalled', () => { instalada = true; pedido = null; if (dlg?.open) pintar(); });

  const el = (t, c, ...x) => { const e = document.createElement(t); if (c) e.className = c; e.append(...x.filter(Boolean)); return e; };
  const dib = (d) => { const s = window.Icono('mas'); s.innerHTML = d; return s; };
  const COMPARTIR = () => window.Icono('compartir'), MAS = () => dib('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.500v7M8.500 12h7"/>'), LISTO = () => window.Icono('listo');
  const RAYAS = () => dib('<path d="M5 7.500h14M5 12h14M5 16.500h9"/>'), TRES = () => dib('<path d="M6 12h.01M12 12h.01M18 12h.01" stroke-width="3"/>'), VERT = () => dib('<path d="M12 6v.01M12 12v.01M12 18v.01" stroke-width="3"/>');
  const paso = (icono, texto, nota) => { const t = el('div', 'ap-t', el('span')); t.firstChild.innerHTML = texto; if (nota) t.append(el('small', '', nota)); return el('li', '', el('span', 'ap-i', icono), t); };

  function pasosIos() {
    const agregar = [paso(MAS(), 'Tocá <b>Agregar a Inicio</b>', 'Si no aparece, tocá primero “Ver más” o deslizá hacia abajo.'), paso(LISTO(), 'Tocá <b>Agregar</b>, arriba a la derecha', version >= 26 ? 'Dejá prendido “Abrir como app web”.' : '')];
    if (otroIos) return [paso(COMPARTIR(), 'Tocá <b>Compartir</b>, al lado de la dirección', 'Si no lo ves, está en el menú de los tres puntos.'), ...agregar];
    if (version >= 27) return [paso(RAYAS(), 'Tocá las <b>tres rayitas</b>, a la izquierda de la dirección', 'Si no ves la barra completa, tocá la dirección.'), paso(COMPARTIR(), 'Tocá <b>Compartir</b>'), ...agregar];
    if (version === 26) return [paso(TRES(), 'Tocá los <b>tres puntos</b>, a la derecha de la dirección', '¿Ya ves el ícono de compartir? Tocalo directo.'), paso(COMPARTIR(), 'Tocá <b>Compartir</b>'), ...agregar];
    return [paso(COMPARTIR(), 'Tocá <b>Compartir</b>, en la barra de Safari'), ...agregar];
  }
  function pasosAndroid() {
    if (/SamsungBrowser/.test(ua)) return [paso(RAYAS(), 'Tocá el <b>menú</b>, abajo a la derecha'), paso(MAS(), 'Tocá <b>Agregar página a</b> y elegí <b>Pantalla de inicio</b>'), paso(LISTO(), 'Tocá <b>Agregar</b>')];
    if (/Firefox/.test(ua)) return [paso(VERT(), 'Tocá el <b>menú</b> de los tres puntos'), paso(MAS(), 'Tocá <b>Agregar a la pantalla de inicio</b>', 'También puede decir “Instalar”.'), paso(LISTO(), 'Confirmá con <b>Agregar</b>')];
    return [paso(VERT(), 'Tocá los <b>tres puntos</b>, arriba a la derecha'), paso(MAS(), 'Tocá <b>Agregar a la pantalla principal</b>', 'También puede decir “Instalar app”.'), paso(LISTO(), 'Tocá <b>Instalar</b>')];
  }
  async function copiar(b) {
    const url = location.origin + '/cuenta/'; let ok = false;
    try { await navigator.clipboard.writeText(url); ok = true; } catch { const i = el('input'); i.value = url; i.readOnly = true; dlg.append(i); i.select(); try { ok = document.execCommand('copy'); } catch { /* sin permiso */ } i.remove(); }
    b.textContent = ok ? 'Link copiado' : url.replace(/^https?:\/\//, '');
  }
  function pintar() {
    const icono = el('img', 'ap-icono'); icono.src = '/assets/app/icono-192.png'; icono.alt = ''; icono.width = icono.height = 64;
    const cab = (t, b) => { const h = el('h2', 't-titulo', t); h.id = 'ap-t'; h.tabIndex = -1; return el('div', 'ap-cab', icono, h, el('p', 't-sec', b)); };
    const btn = (t, f) => { const b = el('button', 'btn ancho', t); b.type = 'button'; b.onclick = () => f(b); return b; };
    const ol = (l) => el('ol', 'grupo ap-pasos', ...l), cuerpo = [];
    if (instalada) cuerpo.push(cab('Ya está en tu pantalla de inicio', 'Cerrá el navegador y abrí Mi Consultorio desde su ícono.'));
    else if (adentro) {
      cuerpo.push(cab(`Abrí esta página en ${ios ? 'Safari' : 'Chrome'}`, 'Desde esta aplicación no se puede agregar Mi Consultorio a tu pantalla de inicio.'));
      if (android) cuerpo.push(btn('Abrir en Chrome', () => { location.href = `intent://${location.host}/cuenta/#Intent;scheme=https;package=com.android.chrome;end`; }));
      else cuerpo.push(ol([paso(TRES(), 'Tocá el <b>menú</b> de los tres puntos'), paso(COMPARTIR(), 'Tocá <b>Abrir en el navegador</b>', 'O copiá el link y pegalo en Safari.')]), btn('Copiar el link', copiar));
    } else {
      cuerpo.push(cab('Agregá Mi Consultorio a tu pantalla de inicio', 'En el celular, tu cuenta se usa como una aplicación.'));
      if (pedido) cuerpo.push(btn('Agregar a mi celular', async (b) => { const p = pedido; pedido = null; b.disabled = true; p.prompt(); const r = await p.userChoice.catch(() => null); if (r?.outcome === 'accepted') instalada = true; pintar(); }));
      else cuerpo.push(ol(ios ? pasosIos() : pasosAndroid()));
      cuerpo.push(el('p', 't-nota ap-nota', ios ? `Después abrila desde el ícono nuevo. Si ya la tenías, abrila desde ahí. La primera vez entrás con tu contraseña y ${correo ? `el correo ${correo}` : 'tu correo'}, o con tu DNI.` : '¿Ya la agregaste? Abrila desde el ícono en tu pantalla de inicio.'));
    }
    const a = el('a', 'enlace', 'Necesito ayuda'); a.href = WA; a.target = '_blank'; a.rel = 'noopener';
    const s = el('button', 'enlace gris', 'Cerrar sesión'); s.type = 'button'; s.onclick = async () => { s.disabled = true; const m = await alSalir(); s.disabled = false; if (m) { dlg.querySelector('.ap-falla')?.remove(); const f = el('p', 't-nota ap-nota ap-falla', m); f.setAttribute('role', 'alert'); dlg.append(f); } };
    cuerpo.push(el('div', 'ap-pie', a, s)); dlg.replaceChildren(...cuerpo); dlg.querySelector('#ap-t').focus({ preventScroll: true });
  }
  let alSalir = () => {}, correo = '';
  window.Instalar = {
    enApp,
    hace_falta: () => (ios || android) && !enApp(),
    abrir(salir, email = '') {
      alSalir = salir; correo = email;
      if (!dlg) {
        dlg = el('dialog', 'hoja ap'); dlg.setAttribute('aria-labelledby', 'ap-t'); document.body.append(dlg);
        dlg.addEventListener('cancel', (e) => e.preventDefault()); // ni con el botón atrás ni con Escape
        dlg.addEventListener('close', () => { if (dlg.dataset.libre !== '1') { dlg.showModal(); } });
      }
      dlg.dataset.libre = ''; pintar(); if (!dlg.open) dlg.showModal();
    },
    cerrar() { if (dlg?.open) { dlg.dataset.libre = '1'; dlg.close(); } },
  };
})();
