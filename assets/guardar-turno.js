// Cartel "Guardar mi turno": calendario de iPhone, Google Calendar o compartir el link.
// Lo usan /turnos, /turno y Lucía. t = { ini, fin, tipo, codigo, texto?, prueba? }
(() => {
  if (window.GuardarTurno) return;
  const css = `
  .gt-fondo{position:fixed;inset:0;z-index:2147483000;background:rgba(20,35,60,.45);display:flex;align-items:flex-end;justify-content:center;opacity:0;transition:opacity .18s ease}
  .gt-fondo.on{opacity:1}
  .gt-hoja{width:min(460px,100%);background:#fff;border-radius:24px 24px 0 0;padding:22px 20px calc(20px + env(safe-area-inset-bottom));transform:translateY(24px);transition:transform .22s cubic-bezier(.2,.8,.2,1);font-family:Inter,-apple-system,'Segoe UI',Roboto,sans-serif;color:#22344d}
  .gt-fondo.on .gt-hoja{transform:none}
  @media (min-width:641px){.gt-fondo{align-items:center}.gt-hoja{border-radius:24px}}
  .gt-hoja h2{font:600 1.35rem/1.2 Fraunces,Georgia,serif;color:#1E3A5F;margin:0 0 6px}
  .gt-hoja p{margin:0 0 16px;font-size:.95rem;line-height:1.45;color:#56637a}
  .gt-op{display:flex;align-items:center;width:100%;min-height:54px;padding:0 18px;margin:0 0 10px;border:1.5px solid #d9dfe8;border-radius:16px;background:#fff;color:#1E3A5F;font:600 1rem/1.2 inherit;font-family:inherit;text-align:left;text-decoration:none;cursor:pointer;box-sizing:border-box}
  .gt-op:hover{border-color:#1E3A5F}
  .gt-op.p{background:#1E3A5F;border-color:#1E3A5F;color:#fff}
  .gt-op:focus-visible,.gt-x:focus-visible{outline:3px solid #D4A24C;outline-offset:2px}
  .gt-x{display:block;width:100%;min-height:44px;border:0;background:none;color:#56637a;font:600 .95rem inherit;font-family:inherit;cursor:pointer}
  @media (prefers-reduced-motion:reduce){.gt-fondo,.gt-hoja{transition:none}}`;
  const DIR = 'Ameghino 410, Concepción del Uruguay, Entre Ríos';
  const f = (ms) => new Date(ms).toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const base = /vercel\.app$/.test(location.hostname) && !/-git-|-[a-z0-9]{9}-/.test(location.hostname) ? 'https://odfrancovinzon.vonn.com.ar' : location.origin;
  const linkDe = (t) => (t.codigo ? `${base}/t/${t.codigo}` : '');
  const titulo = (t) => `${t.tipo === 'sobreturno' ? 'Sobreturno' : 'Turno'} con el Od. Franco Vinzón`;
  const cuando = (t) => new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(t.ini)).replace(',', '') + ' a las ' + new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(t.ini)) + ' hs';
  function google(t) {
    const l = linkDe(t);
    return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: titulo(t), dates: `${f(t.ini)}/${f(t.fin)}`, details: l ? `Para confirmar, cambiar o cancelar el turno entrá acá:\n${l}` : 'Turno en el consultorio.', location: DIR });
  }
  function icsLocal(t) {
    const x = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Franco Vinzon Odontologo//Turnos//ES', 'BEGIN:VEVENT', `UID:turno-${f(t.ini)}@odfrancovinzon`, `DTSTAMP:${f(Date.now())}`, `DTSTART:${f(t.ini)}`, `DTEND:${f(t.fin)}`, `SUMMARY:${titulo(t)}`, 'LOCATION:Ameghino 410\\, Concepción del Uruguay', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Turno', 'TRIGGER:-P1D', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    return URL.createObjectURL(new Blob([x], { type: 'text/calendar;charset=utf-8' }));
  }
  const apple = (t) => (t.codigo ? `/api/reservar?codigo=${encodeURIComponent(t.codigo)}&ics=1` : icsLocal(t));
  // Imagen con el turno, para guardarla en las fotos del teléfono.
  async function imagen(t) {
    try { await Promise.all(['600 60px Fraunces', '700 60px Inter'].map((x) => document.fonts.load(x))); } catch (e) { /* usa la letra del sistema */ }
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const g = c.getContext('2d');
    g.fillStyle = '#1E3A5F'; g.fillRect(0, 0, 1080, 1350);
    const txt = (x, y, letra, color, max = 900) => { g.font = letra; g.fillStyle = color; let l = ''; for (const w of x.split(' ')) { if (g.measureText(l + w).width > max && l) { g.fillText(l.trim(), 90, y); y += parseInt(letra.match(/(\d+)px/)[1], 10) * 1.15; l = ''; } l += w + ' '; } g.fillText(l.trim(), 90, y); return y; };
    const [dia, hora] = cuando(t).split(' a las ');
    let y = txt(t.tipo === 'sobreturno' ? 'Tu sobreturno' : 'Tu turno', 170, '500 44px Inter, sans-serif', '#D5DEEA');
    y = txt(dia[0].toUpperCase() + dia.slice(1), y + 120, '600 92px Fraunces, Georgia, serif', '#FFFFFF');
    y = txt(hora, y + 190, '700 170px Inter, sans-serif', '#F0CB86');
    if (t.nombre) y = txt(t.nombre, y + 110, '600 48px Inter, sans-serif', '#FFFFFF');
    y = txt('Od. Franco Vinzón', y + 90, '500 42px Inter, sans-serif', '#D5DEEA'); y = txt('Ameghino 410, Concepción del Uruguay', y + 58, '400 42px Inter, sans-serif', '#D5DEEA');
    if (linkDe(t)) { txt('Para cambiarlo o cancelarlo, entrá a:', 1190, '400 36px Inter, sans-serif', '#D5DEEA'); txt(linkDe(t).replace(/^https?:\/\//, ''), 1245, '600 40px Inter, sans-serif', '#F0CB86'); }
    return new Promise((ok) => c.toBlob(ok, 'image/png'));
  }
  function abrir(t) {
    if (!document.getElementById('gt-css')) { const s = document.createElement('style'); s.id = 'gt-css'; s.textContent = css; document.head.append(s); }
    const antes = document.activeElement;
    const fondo = document.createElement('div'); fondo.className = 'gt-fondo';
    const h = document.createElement('div'); h.className = 'gt-hoja'; h.setAttribute('role', 'dialog'); h.setAttribute('aria-modal', 'true'); h.setAttribute('aria-label', 'Guardar mi turno');
    const h2 = document.createElement('h2'); h2.textContent = t.ultimoPaso ? 'Último paso: guardá tu turno' : 'Guardá tu turno';
    const p = document.createElement('p'); p.textContent = 'En el calendario, el teléfono te avisa el día anterior y queda el link para cambiarlo o cancelarlo.';
    const cerrar = () => { fondo.classList.remove('on'); setTimeout(() => fondo.remove(), 180); antes && antes.focus && antes.focus(); };
    const op = (txt, href, cls) => { const a = document.createElement(href ? 'a' : 'button'); a.className = 'gt-op' + (cls || ''); a.textContent = txt; if (href) a.href = href; else a.type = 'button'; return a; };
    const esApple = /iPhone|iPad|Macintosh/.test(navigator.userAgent);
    const a = op('Calendario de Apple (iPhone)', apple(t), esApple ? ' p' : '');
    const g = op('Google Calendar (Android)', google(t), esApple ? '' : ' p'); g.target = '_blank'; g.rel = 'noopener';
    const c = op('Compartir o guardar el link');
    c.onclick = async () => {
      const texto = `${titulo(t)}: ${cuando(t)}, en Ameghino 410.`; const url = linkDe(t);
      try {
        if (navigator.share) { await navigator.share({ title: 'Mi turno', text: texto, ...(url ? { url } : {}) }); return; }
        await navigator.clipboard.writeText([texto, url].filter(Boolean).join('\n')); c.textContent = 'Copiado, pegalo donde quieras';
      } catch (e) { if (e && e.name !== 'AbortError') c.textContent = url || texto; }
    };
    const i = op('Guardar como imagen');
    i.onclick = async () => {
      const b = await imagen(t); if (!b) return; const archivo = new File([b], 'mi-turno.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [archivo] }) && /iPhone|iPad|Android/.test(navigator.userAgent)) { try { await navigator.share({ files: [archivo] }); } catch (e) { /* cerró el menú */ } return; }
      const l = document.createElement('a'); l.href = URL.createObjectURL(b); l.download = 'mi-turno.png'; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 5000);
    };
    const x = document.createElement('button'); x.type = 'button'; x.className = 'gt-x'; x.textContent = 'Cerrar'; x.onclick = cerrar;
    h.append(h2, p, ...(esApple ? [a, g] : [g, a]), i, c, x); fondo.append(h);
    fondo.onclick = (e) => { if (e.target === fondo) cerrar(); };
    fondo.onkeydown = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); cerrar(); }
      if (e.key === 'Tab') { const l = [...h.querySelectorAll('a,button')]; const i = l.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); l[l.length - 1].focus(); } else if (!e.shiftKey && i === l.length - 1) { e.preventDefault(); l[0].focus(); } }
    };
    document.body.append(fondo); requestAnimationFrame(() => fondo.classList.add('on')); h.querySelector('.gt-op').focus({ preventScroll: true });
  }
  window.GuardarTurno = { abrir, cuando, titulo };
})();
