// Para compartir en Instagram: tu foto con el marco del consultorio, o tu racha, tu nivel o la muela que ganaste, en tamaño de historia
// (1080 × 1920). Todo pasa en el teléfono: la foto no se sube a ningún lado.
// Una web no puede abrir la historia de Instagram sola: se comparte con el menú del teléfono, donde aparece Instagram.
window.Marco = ({ h, boton, I, toast, chico = () => false }) => {
  const W = 1080, H = 1920, NAVY = '#1E3A5F', TINTA = '#14243A', ORO = '#E9C27A', USUARIO = '@od.francovinzon', L = "Inter, -apple-system, 'Segoe UI', Roboto, sans-serif";
  const FRASES = ['Dos minutos y listo', 'Sonrisa al día', 'Tu sonrisa, en buenas manos', 'Cepillado: hecho', ''];
  const imagen = (src) => new Promise((si, no) => { const i = new Image(); i.onload = () => si(i); i.onerror = no; i.src = src; });
  let logos = null; const traerLogos = async () => (logos ||= { claro: await imagen('/assets/logo-horizontal-blanco.png'), oscuro: await imagen('/assets/logo-horizontal.png') });

  // ---------- Piezas del dibujo ----------
  const degrade = (x, y0, y1, ...c) => { const g = x.createLinearGradient(0, y0, 0, y1); c.forEach(([p, k]) => g.addColorStop(p, k)); return g; };
  const logo = (x, i, cy, ancho) => { const a = ancho * i.naturalHeight / i.naturalWidth; x.drawImage(i, (W - ancho) / 2, cy - a / 2, ancho, a); };
  // La foto cubre su lugar; `e` es lo que movió el paciente (corrimiento y zoom).
  function foto(x, f, e, [px, py, pw, ph], forma) {
    x.save(); x.beginPath(); forma(x); x.clip(); const k = Math.max(pw / f.width, ph / f.height) * e.z, w = f.width * k, a = f.height * k;
    e.x = Math.max(-(w - pw) / 2, Math.min((w - pw) / 2, e.x)); e.y = Math.max(-(a - ph) / 2, Math.min((a - ph) / 2, e.y)); x.drawImage(f, px + (pw - w) / 2 + e.x, py + (ph - a) / 2 + e.y, w, a); x.restore();
  }
  // El alambre del logo, más grueso en el medio, con su bracket.
  function alambre(x, y, cae, color, bracket, donde = .72) {
    const Y = (t) => y + cae * 4 * t * (1 - t); x.fillStyle = color; x.beginPath(); for (let i = 0; i <= 60; i += 1) { const t = i / 60; x.lineTo(t * W, Y(t) - 4 - 8 * Math.sin(Math.PI * t)); } for (let i = 60; i >= 0; i -= 1) { const t = i / 60; x.lineTo(t * W, Y(t) + 4 + 8 * Math.sin(Math.PI * t)); } x.fill();
    x.save(); x.translate(donde * W, Y(donde)); x.rotate(Math.atan((Y(donde + .01) - Y(donde - .01)) / (.02 * W))); pieza(x, bracket, 2.5); x.restore();
  }
  function pieza(x, color, k) { x.fillStyle = color; for (const [a, b, c, d] of [[-13, -19, 9, 38], [4, -19, 9, 38], [-5, -4.5, 10, 9]]) { x.beginPath(); x.roundRect(a * k, b * k, c * k, d * k, 1.6 * k); x.fill(); } }
  function texto(x, t, y, color, tope = 900, base = 88) { if (!t) return; let n = base; do { x.font = `600 ${n}px ${L}`; n -= 2; } while (x.measureText(t).width > tope && n > 40); x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle'; x.letterSpacing = '-0.04em'; x.fillText(t, W / 2, y); x.letterSpacing = '0px'; }
  const estrellas = (x) => { for (let i = 0; i < 46; i += 1) { const a = (i * 397) % W, b = (i * 613) % 1700; x.globalAlpha = .25 + (i % 5) * .13; x.fillStyle = i % 7 ? '#fff' : ORO; x.beginPath(); x.arc(a, b, 1.5 + (i % 4) * 1.1, 0, 7); x.fill(); } x.globalAlpha = 1; };
  const usuario = (x, y, color) => { x.font = `500 42px ${L}`; x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(USUARIO, W / 2, y); };

  // ---------- Los marcos. Arriba (250 px) y abajo (260 px) Instagram pone sus botones: ahí no va nada importante. ----------
  const MARCOS = [
    { n: 'Cielo', pinta(x, f, e, t, l) {
      x.fillStyle = degrade(x, 0, H, [0, '#A9D2F3'], [.55, '#D3E9FA'], [1, '#F6FAFE']); x.fillRect(0, 0, W, H); logo(x, l.oscuro, 268, 430);
      foto(x, f, e, [80, 350, 920, 1050], (c) => c.roundRect(80, 350, 920, 1050, [460, 460, 90, 90])); alambre(x, 1330, 78, NAVY, NAVY); texto(x, t, 1520, TINTA); usuario(x, t ? 1612 : 1530, '#33465F');
    } },
    { n: 'Entera', pinta(x, f, e, t, l) {
      foto(x, f, e, [0, 0, W, H], (c) => c.rect(0, 0, W, H)); x.fillStyle = degrade(x, 0, 460, [0, 'rgba(13,29,51,.62)'], [1, 'rgba(13,29,51,0)']); x.fillRect(0, 0, W, 460); x.fillStyle = degrade(x, 1120, H, [0, 'rgba(13,29,51,0)'], [.42, 'rgba(13,29,51,.78)'], [1, 'rgba(13,29,51,.95)']); x.fillRect(0, 1120, W, H - 1120);
      logo(x, l.claro, 268, 430); alambre(x, 1330, 70, '#FFFFFF', ORO); texto(x, t, 1530, '#fff'); usuario(x, t ? 1622 : 1540, '#DCE9F6');
    } },
    { n: 'Noche', pinta(x, f, e, t, l) {
      x.fillStyle = degrade(x, 0, H, [0, '#0B1B31'], [.6, '#1E3A5F'], [1, '#35608D']); x.fillRect(0, 0, W, H); estrellas(x);
      logo(x, l.claro, 268, 430); const cy = 850, r = 430; foto(x, f, e, [540 - r, cy - r, r * 2, r * 2], (c) => c.arc(540, cy, r, 0, Math.PI * 2)); x.strokeStyle = ORO; x.lineWidth = 9; x.beginPath(); x.arc(540, cy, r + 30, 0, Math.PI * 2); x.stroke();
      for (const g of [35, 72, 108, 145]) { x.save(); x.translate(540 + (r + 30) * Math.cos(g * Math.PI / 180), cy + (r + 30) * Math.sin(g * Math.PI / 180)); x.rotate((g - 90) * Math.PI / 180); pieza(x, ORO, 2.1); x.restore(); }
      texto(x, t, 1480, '#fff'); usuario(x, t ? 1575 : 1500, '#CFE0F1');
    } },
    { n: 'Postal', pinta(x, f, e, t, l) {
      x.fillStyle = '#DDEBF8'; x.fillRect(0, 0, W, H); alambre(x, 1500, 90, '#A9BDD3', NAVY, .945); x.save(); x.translate(540, 910); x.rotate(-.035); x.shadowColor = 'rgba(20,36,58,.28)'; x.shadowBlur = 60; x.shadowOffsetY = 28; x.fillStyle = '#fff'; x.beginPath(); x.roundRect(-450, -620, 900, 1240, 26); x.fill(); x.shadowColor = 'transparent';
      foto(x, f, e, [-405, -575, 810, 950], (c) => c.roundRect(-405, -575, 810, 950, 12)); x.translate(-540, 0); texto(x, t, 455, TINTA, 790, 70); usuario(x, t ? 535 : 495, '#46566D'); x.restore(); logo(x, l.oscuro, 1640, 380);
    } },
  ];

  // ---------- Los logros: sin foto. `d` es un dibujo; abajo, el número grande y qué significa. ----------
  const FONDOS = [['Cielo', [[0, '#A9D2F3'], [.55, '#D3E9FA'], [1, '#F6FAFE']], NAVY, TINTA, '#33465F'], ['Noche', [[0, '#0B1B31'], [.6, '#1E3A5F'], [1, '#35608D']], ORO, '#fff', '#CFE0F1'], ['Dorado', [[0, '#F6DDA6'], [.6, '#FBEFD6'], [1, '#FFFBF2']], NAVY, TINTA, '#4B4231']];
  const LOGROS = FONDOS.map(([n, c, linea, tinta, suave]) => ({ n, pinta(x, d, e, g, l) {
    x.fillStyle = degrade(x, 0, H, ...c); x.fillRect(0, 0, W, H); if (n === 'Noche') estrellas(x); logo(x, tinta === '#fff' ? l.claro : l.oscuro, 268, 430); x.drawImage(d, 540 - g.lado / 2, 690 - g.lado / 2, g.lado, g.lado); alambre(x, 1050, 84, linea, linea);
    texto(x, g.grande, 1320, tinta, 940, 230); texto(x, g.chico, 1478, tinta, 900, 62); usuario(x, 1580, suave);
  } }));

  // ---------- La pantalla ----------
  // `f`: la foto o el dibujo. `logro`: { grande, chico, lado }; sin logro es una foto, que además se mueve y lleva una frase.
  function abrir(f, l, logro) {
    const lista = logro ? LOGROS : MARCOS, elegida = { marco: 0, frase: 0 };
    const e = { x: 0, y: 0, z: 1 }, lienzo = h('canvas', { width: String(W), height: String(H), role: 'img', 'aria-label': 'Tu foto con el marco del consultorio' }), x = lienzo.getContext('2d'); let pide = 0;
    const pintar = () => { pide ||= requestAnimationFrame(() => { pide = 0; x.save(); x.clearRect(0, 0, W, H); lista[elegida.marco].pinta(x, f, e, logro || FRASES[elegida.frase], l); x.restore(); }); };
    const zoom = h('input', { type: 'range', min: '1', max: '3', step: '0.01', value: '1', 'aria-label': 'Acercar la foto', on: { input: (v) => { e.z = +v.target.value; pintar(); } } });
    if (!logro) mover();
    // Se mueve con un dedo y se agranda con dos.
    function mover() {
    const dedos = new Map(); let antes = 0; const lejos = () => { const [a, b] = [...dedos.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    lienzo.addEventListener('pointerdown', (p) => { lienzo.setPointerCapture(p.pointerId); dedos.set(p.pointerId, { x: p.clientX, y: p.clientY }); if (dedos.size === 2) antes = lejos(); });
    lienzo.addEventListener('pointermove', (p) => { const d = dedos.get(p.pointerId); if (!d) return; const k = W / lienzo.clientWidth; if (dedos.size === 1) { e.x += (p.clientX - d.x) * k; e.y += (p.clientY - d.y) * k; } d.x = p.clientX; d.y = p.clientY; if (dedos.size === 2) { const n = lejos(); e.z = Math.max(1, Math.min(3, e.z * n / antes)); antes = n; zoom.value = String(e.z); } pintar(); });
    for (const t of ['pointerup', 'pointercancel']) lienzo.addEventListener(t, (p) => dedos.delete(p.pointerId));
    }
    const grupo = (nombre, l2, k) => { const g = h('div', { cls: 'mf-op', role: 'group', 'aria-label': nombre }); const ver = () => g.replaceChildren(...l2.map((t, i) => boton(i === elegida[k] ? 'ya' : '', t, () => { elegida[k] = i; ver(); pintar(); }, { 'aria-pressed': String(i === elegida[k]) }))); ver(); return g; };
    const archivo = async () => new File([await new Promise((si) => lienzo.toBlob(si, 'image/jpeg', .93))], 'mi-sonrisa.jpg', { type: 'image/jpeg' });
    const guardar = async () => { const u = URL.createObjectURL(await archivo()), a = h('a', { href: u, download: 'mi-sonrisa.jpg' }); a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); toast('Imagen guardada'); };
    async function compartir(b) {
      b.disabled = true; navigator.clipboard?.writeText(USUARIO).catch(() => {});
      try { const a = await archivo(); if (navigator.canShare?.({ files: [a] })) await navigator.share({ files: [a] }); else await guardar(); } catch (err) { if (err?.name !== 'AbortError') toast('No se pudo compartir. Probá de nuevo.'); } b.disabled = false;
    }
    // Lo de un chico no se ofrece para publicar: solo se guarda. En el iPhone, guardar es "Guardar imagen" del mismo menú.
    const puede = !!navigator.canShare?.({ files: [new File([''], 'a.jpg', { type: 'image/jpeg' })] }), nene = chico();
    const dlg = h('dialog', { cls: 'mf', 'aria-labelledby': 'mf-t' }, h('header', { cls: 'jg-cab' }, boton('redondo', I('cerrar'), () => dlg.close(), { 'aria-label': 'Cerrar' }), h('h2', { id: 'mf-t' }, logro ? 'Compartir' : 'Tu foto'), h('span')),
      h('div', { cls: 'mf-foto' }, lienzo), h('div', { cls: 'mf-pie' }, !logro && h('label', { cls: 'mf-zoom' }, I('mas'), zoom), grupo(logro ? 'Fondo' : 'Marco', lista.map((m) => m.n), 'marco'), !logro && grupo('Frase', FRASES.map((t) => t || 'Sin frase'), 'frase'),
        puede && !nene ? boton('btn ancho', [I('compartir'), 'Compartir en Instagram'], (v) => compartir(v.currentTarget)) : boton('btn ancho', [I('imagen'), 'Guardar la imagen'], (v) => (puede ? compartir(v.currentTarget) : guardar())),
        h('p', { cls: 't-nota' }, nene ? 'La imagen queda en este teléfono.' : puede ? `Elegí Instagram y después Historia. Al tocar se copia ${USUARIO}: pegalo en tu historia para etiquetarnos.` : `Subila a tu historia y etiquetanos: ${USUARIO}`)));
    dlg.addEventListener('close', () => { dlg.remove(); }); document.body.append(dlg); dlg.showModal(); pintar(); document.fonts?.ready.then(pintar);
  }
  // Una foto del teléfono, a un tamaño que cualquier celular puede mover.
  async function achicar(archivo) { const u = URL.createObjectURL(archivo); try { const i = await imagen(u), k = Math.min(1, 2200 / Math.max(i.naturalWidth, i.naturalHeight)), c = h('canvas', { width: String(Math.round(i.naturalWidth * k)), height: String(Math.round(i.naturalHeight * k)) }); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return c; } finally { URL.revokeObjectURL(u); } }
  async function usar(archivo) { if (!archivo) return; try { const [c, l] = await Promise.all([achicar(archivo), traerLogos()]); abrir(c, l); } catch { toast('No pudimos abrir esa foto. Probá con otra.'); } }
  const pedir = (camara) => elegir(camara, usar);
  const elegir = (camara, con) => { const i = h('input', { type: 'file', accept: 'image/*', ...(camara ? { capture: 'user' } : {}), on: { change: () => { con(i.files[0]); i.remove(); } } }); i.hidden = true; document.querySelector('.mf-in')?.remove(); i.className = 'mf-in'; document.body.append(i); i.click(); }; // en la página, no suelto: el iPhone puede perder el aviso de que ya hay foto
  const tactil = matchMedia('(pointer: coarse)').matches;
  const tarjeta = (t = 'Tu sonrisa, en tu historia', s = 'Sacate una foto en el espejo o en el consultorio. Le ponemos el marco.') => h('section', { cls: 'mf-tarjeta' }, h('div', { cls: 'mf-mini', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')), h('h2', {}, chico() ? 'Una foto con marco' : t), h('p', {}, s), h('div', { cls: 'mf-dos' }, tactil && boton('btn', [I('camara'), 'Sacar foto'], () => pedir(true)), boton(tactil ? 'btn otra' : 'btn', tactil ? 'Elegir una' : 'Elegir una foto', () => pedir(false))));
  // Un logro: `dibujo` puede ser un canvas (la muela) o un SVG en texto (el dibujo de un juego).
  async function logro({ dibujo, grande, chico: abajo, lado = 720 }) {
    try { const d = typeof dibujo === 'string' ? await imagen(`data:image/svg+xml,${encodeURIComponent(dibujo.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="900" '))}`) : dibujo; abrir(d || (await imagen('/assets/app/icono-512.png')), await traerLogos(), { grande, chico: abajo, lado }); } catch { toast('No se pudo armar la imagen. Probá de nuevo.'); }
  }
  // Lo que usa el álbum (cuenta/album.js) para dibujar con la misma estética.
  const kit = { W, H, FONDOS, degrade, logo, foto, alambre, pieza, texto, usuario, estrellas, traerLogos, imagen, achicar, elegir, copiar: () => navigator.clipboard?.writeText(USUARIO).catch(() => {}), L, USUARIO, ORO, NAVY };
  return { tarjeta, pedir, logro, kit };
};
