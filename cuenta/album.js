// El álbum de la sonrisa: una foto cada tanto, con lo que el paciente fue notando. Y al final, un collage o un video.
// PRIVACIDAD: las fotos y las notas quedan SOLO en este teléfono (IndexedDB), separadas por persona. No se suben.
// Siguen ahí al cerrar sesión (perder un año de fotos sería peor); otra cuenta no las ve. Se borran al eliminar la cuenta.
window.Album = ({ h, boton, I, toast, chico = () => false, clave, kit }) => {
  const { W, H, FONDOS, degrade, logo, foto, alambre, pieza, texto, usuario, estrellas, traerLogos, imagen, achicar, elegir, copiar, L, ORO, NAVY } = kit;
  const FW = 1080, FH = 1350, MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'], ANIMOS = ['Me encanta', 'Va muy bien', 'De a poco', 'Todavía no me convence'];
  const hoy = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date());
  const lindo = (f) => { const [a, m, d] = f.split('-').map(Number); return `${d} de ${MESES[m - 1]} de ${a}`; }, corto = (f) => { const [a, m] = f.split('-').map(Number), t = MESES[m - 1]; return `${t[0].toUpperCase()}${t.slice(1)} ${a}`; }, dias = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  const cuanto = (a, b) => { const n = dias(a, b), m = Math.round(n / 30.4); return n < 45 ? `${n} ${n === 1 ? 'día' : 'días'}` : m < 24 ? `${m} meses` : `${Math.floor(m / 12)} años`; };

  // ---------- Guardado ----------
  let base = null; const db = () => (base ||= new Promise((si, no) => { const r = indexedDB.open('album-sonrisa', 1); r.onupgradeneeded = () => r.result.createObjectStore('fotos', { keyPath: 'id', autoIncrement: true }).createIndex('k', 'k'); r.onsuccess = () => si(r.result); r.onerror = () => { base = null; no(r.error); }; }));
  const pide = async (modo, f) => { const d = await db(); return new Promise((si, no) => { const t = d.transaction('fotos', modo), r = f(t.objectStore('fotos')); t.oncomplete = () => si(r?.result); t.onerror = t.onabort = () => no(t.error); }); };
  const listar = async () => (await pide('readonly', (s) => s.index('k').getAll(clave()))).sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id - b.id);
  const guardar = (x) => pide('readwrite', (s) => s.put(x)), sacar = (id) => pide('readwrite', (s) => s.delete(id)), borrarTodo = () => pide('readwrite', (s) => s.clear()).catch(() => {});
  // Las direcciones de las imágenes que están en pantalla: se sueltan al cerrar.
  let urls = []; const urlDe = (x) => { const u = URL.createObjectURL(new Blob([x.img], { type: 'image/jpeg' })); urls.push(u); return u; }, soltar = () => { urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; };

  // ---------- La tarjeta en Cuidarme ----------
  function tarjeta(tratamiento) {
    const minis = h('div', { cls: 'al-minis', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')), t = h('h2', {}, 'El álbum de tu sonrisa'), p = h('p', {}, tratamiento ? 'Una foto por mes, desde hoy hasta el último día del tratamiento.' : 'Una foto cada tanto, y mirá cómo cambia.'), b = boton('btn', 'Empezar mi álbum', () => abrir()), caja = h('section', { cls: 'al-tarjeta' }, minis, t, p, b);
    listar().then((l) => {
      if (!l.length) return; const u = l.at(-1), n = dias(u.fecha, hoy()); p.textContent = n >= 28 ? `Pasó ${n < 60 ? 'un mes' : cuanto(u.fecha, hoy())} de la última. ¿Sumás la de hoy?` : l.length === 1 ? 'Ya tenés la primera. La próxima, en un mes.' : `${l.length} fotos en ${cuanto(l[0].fecha, u.fecha)}.`; b.textContent = 'Abrir mi álbum';
      minis.replaceChildren(...l.slice(-3).map((x) => { const i = h('img', { src: URL.createObjectURL(new Blob([x.img], { type: 'image/jpeg' })), alt: '' }); i.addEventListener('load', () => URL.revokeObjectURL(i.src), { once: true }); return i; }));
    }).catch(() => { caja.hidden = true; }); return caja; // sin lugar donde guardar (navegación privada vieja): no se ofrece
  }

  // ---------- La pantalla ----------
  let dlg = null;
  function marco(titulo, volver, ...x) {
    if (!dlg) { dlg = h('dialog', { cls: 'al', 'aria-labelledby': 'al-t' }); dlg.addEventListener('cancel', (e) => { if (dlg.volver) { e.preventDefault(); dlg.volver(); } }); dlg.addEventListener('close', () => { dlg.remove(); dlg = null; soltar(); document.dispatchEvent(new Event('album-cerrado')); }); document.body.append(dlg); dlg.showModal(); }
    dlg.volver = volver; dlg.replaceChildren(h('header', { cls: 'jg-cab' }, boton('redondo', I(volver ? 'atras' : 'cerrar'), () => (volver ? volver() : dlg.close()), { 'aria-label': volver ? 'Volver' : 'Cerrar' }), h('h2', { id: 'al-t', tabindex: '-1' }, titulo), h('span')), h('div', { cls: 'al-cuerpo' }, x)); dlg.scrollTop = 0; dlg.querySelector('h2').focus({ preventScroll: true });
  }
  async function abrir() {
    let l; try { l = await listar(); } catch { toast('No se pudo abrir el álbum en este teléfono.'); return; } soltar();
    if (!l.length) { marco('Tu álbum', null, h('div', { cls: 'al-vacio' }, h('div', { cls: 'al-pila', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')), h('h3', {}, 'La primera foto es la que más vas a mirar'), h('p', {}, 'Sonreí de frente, con buena luz. En un mes sacás otra igual, y así hasta el final.')), ...sumar('Sacar la primera foto'), h('p', { cls: 't-nota' }, 'Las fotos quedan solo en este teléfono. Nadie más las ve.')); return; }
    const p = l[0], u = l.at(-1);
    marco('Tu álbum', null, l.length > 1 && comparar(p, u), l.length > 1 && h('div', { cls: 'al-dos' }, boton('btn', [I('imagen'), 'Collage'], () => collage(l)), puedeVideo() && boton('btn', [I('jugar'), 'Video'], () => video(l))), ...sumar('Sumar una foto', l.length > 1),
      h('ol', { cls: 'al-lista' }, [...l].reverse().map((x, i) => h('li', {}, boton('al-foto', [h('img', { src: urlDe(x), alt: `Tu foto del ${lindo(x.fecha)}`, loading: 'lazy' })], () => editar(x)), h('div', { cls: 'al-dice' }, h('b', {}, lindo(x.fecha)), h('span', {}, l.length - 1 - i === 0 ? 'El comienzo' : `A ${cuanto(p.fecha, x.fecha)} del comienzo`), x.animo && h('em', {}, x.animo), x.nota && h('p', {}, x.nota), boton('enlace', x.nota ? 'Editar' : 'Escribir qué notás', () => editar(x)))))),
      h('div', { cls: 'al-copia' }, h('p', { cls: 't-nota' }, 'El álbum vive solo en este teléfono. Si lo cambiás o borrás la app, se pierde: guardá una copia cada tanto.'), boton('btn suave ancho', 'Guardar una copia de mis fotos', () => copia(l))));
  }
  const tactil = matchMedia('(pointer: coarse)').matches, trae = (camara) => elegir(camara, async (f) => { if (!f) return; try { ajustar(await achicar(f), camara ? hoy() : fechaDe(f)); } catch { toast('No pudimos abrir esa foto. Probá con otra.'); } });
  const fechaDe = (f) => { const d = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date(f.lastModified || Date.now())); return d > hoy() ? hoy() : d; };
  const sumar = (t, suave) => [h('div', { cls: 'al-dos' }, tactil && boton(`btn${suave ? ' suave' : ''}`, [I('camara'), t], () => trae(true)), boton(tactil ? 'btn suave' : `btn${suave ? ' suave' : ''}`, tactil ? 'Elegir una' : t, () => trae(false)))];
  // Antes y ahora, con una barra que se corre.
  function comparar(a, b) {
    const enc = h('img', { src: urlDe(b), alt: `Ahora: ${lindo(b.fecha)}`, draggable: 'false' }), r = h('input', { type: 'range', min: '0', max: '100', value: '50', 'aria-label': 'Comparar la primera foto con la última' }), caja = h('div', { cls: 'al-comp', style: '--c:50%' }, h('img', { src: urlDe(a), alt: `Antes: ${lindo(a.fecha)}`, draggable: 'false' }), enc, h('i', { 'aria-hidden': 'true' }), h('span', {}, corto(a.fecha)), h('span', {}, corto(b.fecha)), r); r.addEventListener('input', () => caja.style.setProperty('--c', `${r.value}%`)); return caja;
  }

  // ---------- Sumar una foto: se acomoda sobre la anterior, para que todas queden iguales ----------
  async function ajustar(c, fecha) {
    const l = await listar(), ant = l.at(-1), previa = ant && await imagen(urlDe(ant)), e = { x: 0, y: 0, z: 1 }, lz = h('canvas', { width: String(FW), height: String(FH), role: 'img', 'aria-label': 'La foto que vas a sumar' }), x = lz.getContext('2d'); let fantasma = !!previa, espera = 0;
    const pintar = () => { espera ||= requestAnimationFrame(() => { espera = 0; dibujar(); if (fantasma) { x.globalAlpha = .38; x.drawImage(previa, 0, 0, FW, FH); x.globalAlpha = 1; } }); }, dibujar = () => foto(x, c, e, [0, 0, FW, FH], (q) => q.rect(0, 0, FW, FH));
    const zoom = h('input', { type: 'range', min: '1', max: '4', step: '0.01', value: '1', 'aria-label': 'Acercar la foto', on: { input: () => { e.z = +zoom.value; pintar(); } } }), dedos = new Map(); let antes = 0; const lejos = () => { const [a, b] = [...dedos.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    lz.addEventListener('pointerdown', (p) => { lz.setPointerCapture(p.pointerId); dedos.set(p.pointerId, { x: p.clientX, y: p.clientY }); if (dedos.size === 2) antes = lejos(); });
    lz.addEventListener('pointermove', (p) => { const d = dedos.get(p.pointerId); if (!d) return; const k = FW / lz.clientWidth; if (dedos.size === 1) { e.x += (p.clientX - d.x) * k; e.y += (p.clientY - d.y) * k; } d.x = p.clientX; d.y = p.clientY; if (dedos.size === 2) { const n = lejos(); e.z = Math.max(1, Math.min(4, e.z * n / antes)); antes = n; zoom.value = String(e.z); } pintar(); });
    for (const t of ['pointerup', 'pointercancel']) lz.addEventListener(t, (p) => dedos.delete(p.pointerId));
    const ver = previa && boton('al-fant', 'Ver la anterior encima', () => { fantasma = !fantasma; ver.setAttribute('aria-pressed', String(fantasma)); pintar(); }, { 'aria-pressed': 'true' }), datos = campos({ fecha, nota: '', animo: '' });
    marco('Nueva foto', abrir, h('p', { cls: 'al-guia' }, previa ? 'Movela hasta que tu sonrisa coincida con la anterior.' : 'Movela y acercala hasta que tu sonrisa quede en el centro.'), h('div', { cls: 'al-lienzo' }, lz), h('label', { cls: 'mf-zoom' }, I('mas'), zoom), ver, datos.nodo, boton('btn ancho', 'Guardar en mi álbum', async (v) => {
      const b = v.currentTarget; b.disabled = true; dibujar();
      try { const blob = await new Promise((si) => lz.toBlob(si, 'image/jpeg', .9)); await guardar({ k: clave(), img: await blob.arrayBuffer(), ...datos.leer() }); navigator.storage?.persist?.().catch(() => {}); await abrir(); toast('Guardada en tu álbum'); } catch (err) { b.disabled = false; toast(err?.name === 'QuotaExceededError' ? 'No queda lugar en el teléfono.' : 'No se pudo guardar. Probá de nuevo.'); }
    })); pintar();
  }
  function campos(x) {
    let animo = x.animo; const f = h('input', { type: 'date', max: hoy(), value: x.fecha }), n = h('textarea', { rows: '3', maxlength: '400', placeholder: '¿Qué cambió? ¿Qué te gusta más?' }), g = h('div', { cls: 'mf-op', role: 'group', 'aria-label': 'Cómo la ves' }); n.value = x.nota;
    const ver = () => g.replaceChildren(...ANIMOS.map((t) => boton(t === animo ? 'ya' : '', t, () => { animo = animo === t ? '' : t; ver(); }, { 'aria-pressed': String(t === animo) }))); ver();
    return { nodo: h('div', { cls: 'al-campos' }, h('p', { cls: 'al-et' }, 'Cómo la ves'), g, h('label', { cls: 'al-et' }, 'Qué notás', n), h('label', { cls: 'al-et' }, 'Fecha', f)), leer: () => ({ fecha: f.value && f.value <= hoy() ? f.value : x.fecha, nota: n.value.trim(), animo }) };
  }
  function editar(x) {
    const d = campos(x); let seguro = false;
    marco(lindo(x.fecha), abrir, h('div', { cls: 'al-lienzo' }, h('img', { src: urlDe(x), alt: `Tu foto del ${lindo(x.fecha)}` })), d.nodo, boton('btn ancho', 'Guardar', async () => { try { await guardar({ ...x, ...d.leer() }); await abrir(); toast('Guardado'); } catch { toast('No se pudo guardar. Probá de nuevo.'); } }), boton('btn plano ancho peligro', 'Borrar esta foto', async (v) => { if (!seguro) { seguro = true; v.currentTarget.textContent = 'Tocá otra vez para borrarla'; return; } await sacar(x.id); await abrir(); toast('Foto borrada'); }));
  }
  async function mandar(archivos, instagram) {
    if (instagram) copiar();
    try { if (navigator.canShare?.({ files: archivos })) await navigator.share({ files: archivos }); else { for (const a of archivos) { const u = URL.createObjectURL(a), z = h('a', { href: u, download: a.name }); z.click(); setTimeout(() => URL.revokeObjectURL(u), 8000); await new Promise((r) => setTimeout(r, 250)); } toast(archivos.length > 1 ? 'Fotos guardadas' : 'Guardado'); } } catch (e) { if (e?.name !== 'AbortError') toast('No se pudo. Probá de nuevo.'); }
  }
  const copia = (l) => mandar(l.map((x, i) => new File([x.img], `mi-sonrisa-${x.fecha}-${i + 1}.jpg`, { type: 'image/jpeg' })));
  const nota = () => (chico() || !navigator.canShare ? '' : `Elegí Instagram y después Historia. Al tocar se copia ${kit.USUARIO}: pegalo para etiquetarnos.`);

  // ---------- Plantillas ----------
  // Si hay más fotos que lugares, se reparten parejas: siempre están la primera y la última.
  const repartir = (l, n) => (l.length <= n ? l : Array.from({ length: n }, (_, i) => l[Math.round(i * (l.length - 1) / (n - 1))]));
  const cubrir = (x, i, a, b, w, z, r) => foto(x, i, { x: 0, y: 0, z: 1 }, [a, b, w, z], (q) => q.roundRect(a, b, w, z, r));
  const rotulo = (x, t, a, b, tam, color, alinea = 'center') => { x.font = `600 ${tam}px ${L}`; x.fillStyle = color; x.textAlign = alinea; x.textBaseline = 'middle'; x.fillText(t, a, b); };
  const fondo = (x, f, l) => { const [n, c, , tinta] = f; x.fillStyle = degrade(x, 0, H, ...c); x.fillRect(0, 0, W, H); if (n === 'Noche') estrellas(x); logo(x, tinta === '#fff' ? l.claro : l.oscuro, 262, 400); };
  const PLANTILLAS = [
    { n: 'Antes y ahora', cabe: 2, pinta(x, f, l, s) { fondo(x, f, l); s.forEach((q, i) => { const y = 350 + i * 610; cubrir(x, q.i, 90, y, 900, 580, 44); x.fillStyle = 'rgba(255,255,255,.94)'; const t = i ? 'Ahora' : 'Antes'; x.font = `600 42px ${L}`; const w = x.measureText(t).width + 56; x.beginPath(); x.roundRect(118, y + 480, w, 72, 24); x.fill(); rotulo(x, t, 118 + w / 2, y + 517, 42, '#14243A'); }); texto(x, cuanto(s[0].fecha, s.at(-1).fecha), 1608, f[3], 820, 62); usuario(x, 1680, f[4]); } },
    { n: 'Tira', cabe: 4, pinta(x, f, l, s) { fondo(x, f, l); const n = s.length, alto = Math.min(400, (1250 - (n - 1) * 18 - 60) / n), total = n * alto + (n - 1) * 18 + 60, y0 = 340 + (1270 - total) / 2; x.save(); x.shadowColor = 'rgba(20,36,58,.3)'; x.shadowBlur = 50; x.shadowOffsetY = 22; x.fillStyle = '#fff'; x.beginPath(); x.roundRect(205, y0, 670, total, 22); x.fill(); x.restore(); s.forEach((q, i) => { const y = y0 + 30 + i * (alto + 18); cubrir(x, q.i, 235, y, 610, alto, 12); x.save(); x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = 14; rotulo(x, corto(q.fecha), 262, y + alto - 38, 32, '#fff', 'left'); x.restore(); }); usuario(x, 1680, f[4]); } },
    { n: 'Mosaico', cabe: 9, pinta(x, f, l, s) { fondo(x, f, l); const n = s.length, col = n < 5 ? 2 : 3, filas = Math.ceil(n / col), sep = 18, w = (920 - (col - 1) * sep) / col, z = Math.min(w * 1.25, (1160 - (filas - 1) * sep) / filas), y0 = 350 + (1160 - filas * z - (filas - 1) * sep) / 2; s.forEach((q, i) => { const fila = Math.floor(i / col), en = Math.min(col, n - fila * col), a = 80 + (920 - en * w - (en - 1) * sep) / 2 + (i % col) * (w + sep); cubrir(x, q.i, a, y0 + fila * (z + sep), w, z, 26); }); texto(x, `${corto(s[0].fecha)} a ${corto(s.at(-1).fecha).toLowerCase()}`, 1590, f[3], 900, 56); usuario(x, 1672, f[4]); } },
    { n: 'Camino', cabe: 5, pinta(x, f, l, s) { fondo(x, f, l); const n = s.length, r = n > 4 ? 142 : n > 3 ? 168 : 200, y0 = 370 + r, paso = n > 1 ? (1590 - r - y0) / (n - 1) : 0, P = s.map((_, i) => [i % 2 ? 770 : 310, y0 + i * paso]); x.strokeStyle = f[2]; x.lineWidth = 15; x.lineCap = 'round'; x.beginPath(); x.moveTo(...P[0]); for (let i = 1; i < n; i += 1) { const [a, b] = P[i - 1], [c, d] = P[i]; x.bezierCurveTo(a, b + paso * .62, c, d - paso * .62, c, d); } x.stroke(); s.forEach((q, i) => { const [a, b] = P[i]; x.fillStyle = f[2]; x.beginPath(); x.arc(a, b, r + 11, 0, 7); x.fill(); foto(x, q.i, { x: 0, y: 0, z: 1 }, [a - r, b - r, r * 2, r * 2], (z) => z.arc(a, b, r, 0, Math.PI * 2)); const der = !(i % 2), t = corto(q.fecha).split(' '); rotulo(x, t[0], der ? a + r + 48 : a - r - 48, b - 24, 48, f[3], der ? 'left' : 'right'); rotulo(x, t[1], der ? a + r + 48 : a - r - 48, b + 30, 38, f[4], der ? 'left' : 'right'); }); usuario(x, 1690, f[4]); } },
  ];
  const cargarFotos = (l) => Promise.all(l.map(async (x) => ({ fecha: x.fecha, i: await imagen(urlDe(x)) })));
  async function collage(l) {
    const [fs, logos] = await Promise.all([cargarFotos(repartir(l, 9)), traerLogos()]), sel = { p: 0, f: 0 }, lz = h('canvas', { width: String(W), height: String(H), role: 'img', 'aria-label': 'Tu collage' }), x = lz.getContext('2d');
    const pintar = () => { x.clearRect(0, 0, W, H); const p = PLANTILLAS[sel.p]; p.pinta(x, FONDOS[sel.f], logos, repartir(fs, p.cabe)); };
    const grupo = (nombre, l2, k) => { const g = h('div', { cls: 'mf-op', role: 'group', 'aria-label': nombre }), ver = () => g.replaceChildren(...l2.map((t, i) => boton(i === sel[k] ? 'ya' : '', t, () => { sel[k] = i; ver(); pintar(); }, { 'aria-pressed': String(i === sel[k]) }))); ver(); return g; };
    marco('Tu collage', abrir); dlg.querySelector('.al-cuerpo').replaceWith(h('div', { cls: 'mf-foto' }, lz), h('div', { cls: 'mf-pie' }, grupo('Plantilla', PLANTILLAS.map((p) => p.n), 'p'), grupo('Fondo', FONDOS.map((f) => f[0]), 'f'), boton('btn ancho', chico() || !navigator.canShare ? [I('imagen'), 'Guardar la imagen'] : [I('compartir'), 'Compartir en Instagram'], async () => mandar([new File([await new Promise((si) => lz.toBlob(si, 'image/jpeg', .93))], 'mi-evolucion.jpg', { type: 'image/jpeg' })], !chico())), nota() && h('p', { cls: 't-nota' }, nota())));
    pintar(); document.fonts?.ready.then(pintar);
  }

  // ---------- El video: se filma el lienzo en el teléfono, así que tarda lo que dura ----------
  const FORMATO = () => ['video/mp4;codecs=avc1.42E01F', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((t) => window.MediaRecorder?.isTypeSupported?.(t)), puedeVideo = () => !!FORMATO() && !!HTMLCanvasElement.prototype.captureStream;
  async function video(l) {
    const [fs, logos] = await Promise.all([cargarFotos(repartir(l, 24)), traerLogos()]), f = FONDOS[1], CADA = fs.length > 10 ? 900 : 1300, CIERRE = 2400, TOTAL = fs.length * CADA + CIERRE, lz = h('canvas', { width: '720', height: '1280', role: 'img', 'aria-label': 'Tu video' }), x = lz.getContext('2d'), barra = h('i'), estado = h('p', { cls: 't-nota', role: 'status' }, 'Armando tu video. No cierres esta pantalla.');
    const cuadro = (t) => {
      x.setTransform(720 / W, 0, 0, 1280 / H, 0, 0); fondo(x, f, logos); const n = Math.min(fs.length - 1, Math.floor(t / CADA)), va = t - n * CADA, k = n ? Math.min(1, va / 380) : 1, zoom = 1 + .035 * Math.min(1, va / CADA), pone = (q, a, z) => { x.globalAlpha = a; foto(x, q.i, { x: 0, y: 0, z }, [90, 350, 900, 1125], (c) => c.roundRect(90, 350, 900, 1125, 60)); x.globalAlpha = 1; };
      if (n) pone(fs[n - 1], 1, 1.035); pone(fs[n], k, zoom); alambre(x, 1440, 54, f[2], ORO, .06 + .88 * Math.min(1, t / (fs.length * CADA))); texto(x, corto(fs[n].fecha), 1580, '#fff', 900, 72);
      const fin = Math.min(1, Math.max(0, (t - fs.length * CADA) / 500)); if (fin) { x.globalAlpha = fin; fondo(x, f, logos); cubrir(x, fs[0].i, 90, 420, 435, 640, 40); cubrir(x, fs.at(-1).i, 555, 420, 435, 640, 40); alambre(x, 1040, 70, ORO, ORO); texto(x, cuanto(l[0].fecha, l.at(-1).fecha), 1270, '#fff', 900, 150); texto(x, 'de mi nueva sonrisa', 1385, '#CFE0F1', 900, 58); usuario(x, 1500, '#CFE0F1'); x.globalAlpha = 1; }
    };
    let vivo = true; const salir = () => { vivo = false; abrir(); }; marco('Tu video', salir); const pie = h('div', { cls: 'mf-pie' }, h('div', { cls: 'al-barra' }, barra), estado), caja = h('div', { cls: 'mf-foto' }, lz); dlg.querySelector('.al-cuerpo').replaceWith(caja, pie); dlg.addEventListener('close', () => { vivo = false; }, { once: true });
    await document.fonts?.ready; cuadro(0); const tipo = FORMATO(), partes = [], g = new MediaRecorder(lz.captureStream(30), { mimeType: tipo, videoBitsPerSecond: 5e6 }); g.ondataavailable = (e) => { if (e.data.size) partes.push(e.data); };
    g.onstop = () => {
      if (!vivo) return; const mp4 = tipo.includes('mp4'), a = new File(partes, mp4 ? 'mi-evolucion.mp4' : 'mi-evolucion.webm', { type: mp4 ? 'video/mp4' : 'video/webm' }), u = URL.createObjectURL(a); urls.push(u); const v = h('video', { src: u, playsinline: '', muted: '', loop: '', autoplay: '', controls: '' }); v.muted = true; caja.replaceChildren(v);
      const ig = mp4 && !chico() && !!navigator.canShare?.({ files: [a] }); pie.replaceChildren(boton('btn ancho', ig ? [I('compartir'), 'Compartir en Instagram'] : [I('imagen'), 'Guardar el video'], () => mandar([a], ig)), boton('btn plano ancho', 'Volver al álbum', salir), ig ? h('p', { cls: 't-nota' }, nota()) : null);
    };
    g.onerror = () => { vivo = false; toast('No se pudo armar el video en este teléfono. Probá con el collage.'); abrir(); }; g.start(500); const t0 = performance.now();
    (function sigue() { if (!vivo) { if (g.state !== 'inactive') g.stop(); return; } const t = performance.now() - t0; cuadro(Math.min(t, TOTAL)); barra.style.width = `${Math.min(100, t / TOTAL * 100)}%`; if (t < TOTAL) requestAnimationFrame(sigue); else g.stop(); })();
  }
  return { tarjeta, abrir, borrarTodo };
};
