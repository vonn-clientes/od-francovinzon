// Los juegos: cinco, por niveles y sin último nivel (las reglas están en motor-juegos.js). No piden datos: el avance queda en el teléfono.
window.Juegos = ({ h, boton, I, leerRecord, ponerRecord, chico = () => false, redibujar = () => {} }) => {
  const M = window.Motor, SITIO = 'https://odfrancovinzon.vonn.com.ar/cuenta/', espera = (ms) => new Promise((r) => setTimeout(r, ms)), vibra = (x) => navigator.vibrate?.(x);
  const nivel = (k) => leerRecord(`niv_${k}`) || 1, estrellas = (k) => leerRecord(`est_${k}`) || 0, vuelta = (k) => leerRecord(`int_${k}`) || 0;
  const s = (d, v = 60) => `<svg viewBox="0 0 ${v} ${v}" aria-hidden="true">${d}</svg>`, pinta = (cls, svg) => { const x = h('span', { cls }); x.innerHTML = svg; return x; };
  const MANCHA = (c, casco) => s(`<path fill="${c}" d="M30 5c9 0 11 6 17 9s9 9 7 17 1 12-6 17-11 6-18 6-13-1-18-6-6-9-7-17 1-13 7-17 9-9 18-9z"/>${casco ? '<path d="M10 24C12 11 20 5 30 5s18 6 20 19c-12-5-28-5-40 0z" fill="#51657F"/><path d="M30 5v15" stroke="#8FA3BC" stroke-width="3"/>' : ''}<circle cx="22" cy="29" r="5" fill="#fff"/><circle cx="38" cy="29" r="5" fill="#fff"/><circle cx="23" cy="30" r="2.300" fill="#14243A"/><circle cx="37" cy="30" r="2.300" fill="#14243A"/><path d="M23 42c4-4 10-4 14 0" fill="none" stroke="#14243A" stroke-width="2.500" stroke-linecap="round"/>`);
  const MUELA = 'M20 8c-8 0-13 6-13 14 0 7 3 10 4 16 2 7 2 16 7 16 6 0 4-15 12-15s6 15 12 15c5 0 5-9 7-16 1-6 4-9 4-16 0-8-5-14-13-14-5 0-6 3-10 3s-5-3-10-3z';
  // Los dibujos: cada uno con su forma y su color, para que nadie dependa solo del color.
  const D = [
    ['muela', `<path fill="#fff" stroke="#8FB4DA" stroke-width="3" d="${MUELA}"/><path d="M17 17c-3 2-4 5-3 9" fill="none" stroke="#CFE2F4" stroke-width="4" stroke-linecap="round"/>`],
    ['pasta', '<path fill="#D9485F" d="M17 14h26l5 38H12z"/><path fill="#fff" d="M16 25h28l1.500 11h-31z"/><rect x="23" y="5" width="14" height="9" rx="2.500" fill="#8E2437"/>'],
    ['gota', '<path fill="#2F8FE0" d="M30 5c9 12 17 20 17 31a17 17 0 0 1-34 0C13 25 21 17 30 5z"/><path d="M21 37c0 5 3 8 7 9" fill="none" stroke="#BFE0FA" stroke-width="4" stroke-linecap="round"/>'],
    ['manzana', '<path fill="#5BB04A" d="M30 18c5-5 21-5 21 13 0 13-9 23-15 23-3 0-3-2-6-2s-3 2-6 2C18 54 9 44 9 31c0-18 16-18 21-13z"/><path d="M30 18c0-6 2-10 6-13" fill="none" stroke="#6B4A2B" stroke-width="4" stroke-linecap="round"/><path d="M17 28c-1 4 0 8 2 11" fill="none" stroke="#C4EAB5" stroke-width="4" stroke-linecap="round"/>'],
    ['estrella', '<path fill="#F2B632" stroke="#C98A12" stroke-width="2.500" stroke-linejoin="round" d="M30 6l7.300 15.200 16.700 2.200-12.200 11.500 3 16.600L30 43.500 15.200 51.500l3-16.600L6 23.400l16.700-2.200z"/>'],
    ['luna', '<path fill="#7A5BC7" d="M40 50A23 23 0 1 1 32 7c-9 9-9 31 8 43z"/><circle cx="46" cy="16" r="4" fill="#C7B4F2"/><circle cx="51" cy="29" r="2.500" fill="#C7B4F2"/>'],
    ['cepillo', '<rect x="6" y="33" width="48" height="10" rx="5" fill="#1E3A5F"/><path d="M12 32V17M19 32V17M26 32V17M33 32V17" stroke="#6FB1E8" stroke-width="5" stroke-linecap="round"/>'],
    ['queso', '<path fill="#F4C64B" d="M6 38L40 13c9 2 14 10 14 25v12H6z"/><path fill="#DDA625" d="M6 38h48v4H6z"/><circle cx="20" cy="46" r="3.500" fill="#DDA625"/><circle cx="38" cy="28" r="4" fill="#DDA625"/>'],
    ['sol', '<circle cx="30" cy="30" r="12" fill="#F28C38"/><path d="M30 5v7M30 48v7M5 30h7M48 30h7M12 12l5 5M43 43l5 5M48 12l-5 5M17 43l-5 5" stroke="#F28C38" stroke-width="5" stroke-linecap="round"/>'],
    ['hilo', '<rect x="10" y="16" width="34" height="34" rx="9" fill="#46B7A8"/><circle cx="27" cy="33" r="9" fill="#fff"/><path d="M44 24c8 0 9-8 5-15" fill="none" stroke="#2A7F74" stroke-width="3.500" stroke-linecap="round"/>'],
    ['corazón', '<path fill="#EC6E93" d="M30 52C12 40 6 31 6 21c0-12 17-16 24-4 7-12 24-8 24 4 0 10-6 19-24 31z"/>'],
    ['espejo', '<circle cx="23" cy="22" r="16" fill="#51657F"/><circle cx="23" cy="22" r="11" fill="#D6EAFB"/><path d="M34 34l17 18" stroke="#51657F" stroke-width="6" stroke-linecap="round"/>'],
    ['frutilla', '<path fill="#E4433F" d="M30 54C16 46 9 34 11 23c2-9 36-9 38 0 2 11-5 23-19 31z"/><path fill="#4E9A3E" d="M30 19c-9 3-14-1-16-6 7-1 11-1 14 2l2-9 2 9c3-3 7-3 14-2-2 5-7 9-16 6z"/><path d="M22 28v2M30 33v2M38 28v2M26 42v2M34 42v2" stroke="#FFD9A8" stroke-width="3" stroke-linecap="round"/>'],
    ['reloj', '<circle cx="30" cy="31" r="22" fill="#1E3A5F"/><circle cx="30" cy="31" r="16" fill="#fff"/><path d="M30 21v10l7 5" fill="none" stroke="#1E3A5F" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>'],
  ];
  const dibujo = (i, cls = 'jd') => pinta(cls, s(D[i][1])), ESTRELLA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.500l2.900 6.100 6.700.900-4.900 4.600 1.200 6.600L12 17.500l-5.900 3.200 1.200-6.600L2.400 9.500l6.700-.900z"/></svg>';

  // ---------- El marco: una pantalla entera, el camino de niveles y el final ----------
  const JUEGOS = {
    manchas: { t: 'Cazá las manchas', s: 'Tocalas antes de que se escapen', i: () => pinta('jd', MANCHA('#B9CF6A')) }, trios: { t: 'Tríos', s: 'Juntá tres iguales', i: () => dibujo(4) }, pastas: { t: 'Ordená las pastas', s: 'Un color en cada tubo', i: () => dibujo(1) },
    parejas: { t: 'Parejas', s: 'Encontrá los dos iguales', i: () => dibujo(10) }, mito: { t: '¿Verdad o mito?', s: 'Siete frases por nivel', i: () => pinta('jd jd-mito', '<svg viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="24" fill="#1E3A5F"/><path d="M23 24c0-9 14-9 14 0 0 6-7 6-7 12" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/><circle cx="30" cy="44" r="3.200" fill="#fff"/></svg>') },
  };
  let dlg = null, vivo = 0; // vivo: cada pantalla tiene su número; lo que quedó de la anterior se corta solo
  function abrir() { if (dlg) return; dlg = h('dialog', { cls: 'jg', 'aria-labelledby': 'jg-t' }); dlg.addEventListener('close', () => { vivo += 1; dlg.remove(); dlg = null; redibujar(); }); document.body.append(dlg); dlg.showModal(); }
  function pantalla(k, cab, ...x) { abrir(); vivo += 1; dlg.dataset.j = k; dlg.replaceChildren(h('header', { cls: 'jg-cab' }, boton('redondo', I('cerrar'), () => dlg.close(), { 'aria-label': 'Salir del juego' }), h('h2', { id: 'jg-t' }, JUEGOS[k].t), h('span', { cls: 'num' }, cab)), h('div', { cls: 'jg-cuerpo' }, ...x)); dlg.scrollTop = 0; return vivo; }
  // El camino es el alambre del logo: cada nivel es un bracket.
  function camino(n) { const d = Math.max(1, n - 2); return h('ol', { cls: 'jg-camino', 'aria-label': `Estás en el nivel ${n}` }, Array.from({ length: 5 }, (_, i) => d + i).map((x) => h('li', { cls: x < n ? 'ya' : x === n ? 'este' : '' }, h('span', { cls: 'num' }, String(x))))); }
  const REGLA = {
    manchas: (n) => { const c = M.manchas(n); return [`Limpiá ${c.meta} manchas en ${c.dura / 1000} segundos. A los dientes, no.`, n === 3 && 'Nuevas: las de casco necesitan dos toques.', n === 5 && 'Nueva: la dorada vale por tres.', n === 8 && 'Nuevas: algunas se parten en dos.']; },
    trios: (n) => { const c = M.trios(n); return [`Tenés ${c.jugadas} movimientos.`, n === 1 && 'Deslizá un dibujo para cambiarlo con el de al lado. Con tres iguales en fila, salen.', n === 2 && 'Si juntás cuatro, aparece uno con rayo que limpia toda la fila y la columna.', n === 4 && 'Ahora hay cinco dibujos.', n === 15 && 'Ahora hay seis dibujos.']; },
    pastas: (n) => { const c = M.pastas(n); return [`${c.colores} colores para ordenar.`, n === 1 && 'Tocá un tubo y después otro para pasar el color de arriba. Solo entra sobre el mismo color o en un tubo vacío.', c.tapadas && 'En este nivel solo se ve el color de arriba.']; },
    parejas: (n) => { const c = M.parejas(n, D.length); return [`${c.cartas.length / 2} parejas. Podés equivocarte ${c.errores} veces.`, n === 1 && 'Al empezar se ven un momento. Después, a la memoria.']; },
    mito: () => ['Siete frases nuevas. ¿Son verdad o son un mito?'],
  };
  function portada(k) { const n = nivel(k); pantalla(k, '', h('div', { cls: 'jg-porta' }, h('div', { cls: 'jg-dibujo' }, JUEGOS[k].i()), h('p', { cls: 'jg-nivel' }, 'Nivel ', h('b', { cls: 'num' }, String(n))), camino(n), REGLA[k](n).filter(Boolean).map((t, i) => h('p', { cls: i ? 'jg-nuevo' : 'jg-regla' }, t))), boton('btn ancho', 'Jugar', () => ARRANCA[k](n))); }
  function fin(k, n, e, detalle) {
    vibra(e ? [15, 60, 25] : 40);
    if (e) { ponerRecord(`niv_${k}`, n + 1); ponerRecord(`est_${k}`, estrellas(k) + e); ponerRecord(`int_${k}`, 0); } else ponerRecord(`int_${k}`, vuelta(k) + 1);
    pantalla(k, `Nivel ${n}`, h('div', { cls: `jg-fin ${e ? 'gano' : ''}` }, e ? h('div', { cls: 'jg-est', role: 'img', 'aria-label': `${e} de 3 estrellas` }, [1, 2, 3].map((x) => pinta(x <= e ? 'si' : '', ESTRELLA))) : h('div', { cls: 'jg-dibujo' }, JUEGOS[k].i()), h('p', { cls: 'jg-nivel' }, e ? ['¡Nivel ', h('b', { cls: 'num' }, String(n)), ' listo!'] : 'Estuviste cerca'), h('p', { cls: 'jg-regla' }, detalle), e ? camino(n + 1) : null),
      boton('btn ancho', e ? `Ir al nivel ${n + 1}` : 'Probar de nuevo', () => (e && !REGLA[k](n + 1).filter(Boolean)[1] ? ARRANCA[k](n + 1) : portada(k))),
      e && navigator.share && boton('btn suave ancho', 'Desafiar a alguien', () => navigator.share({ text: `Pasé el nivel ${n} de "${JUEGOS[k].t}". ¿Me alcanzás?\n${SITIO}` }).catch(() => {})), boton('btn plano ancho', 'Otros juegos', menu));
    dlg.querySelector('.jg-cuerpo > .btn')?.focus({ preventScroll: true });
  }
  const tarjeta = (k) => boton(`juego j-${k}`, [h('span', { cls: 'jg-i' }, JUEGOS[k].i()), h('b', {}, JUEGOS[k].t), h('span', {}, estrellas(k) ? ['Nivel ', h('i', { cls: 'num' }, String(nivel(k))), pinta('jg-e', ESTRELLA), h('i', { cls: 'num' }, String(estrellas(k)))] : JUEGOS[k].s)], () => portada(k));
  function menu() { abrir(); vivo += 1; dlg.dataset.j = 'menu'; dlg.replaceChildren(h('header', { cls: 'jg-cab' }, boton('redondo', I('cerrar'), () => dlg.close(), { 'aria-label': 'Cerrar' }), h('h2', { id: 'jg-t' }, 'Juegos'), h('span')), h('div', { cls: 'jg-cuerpo' }, h('div', { cls: 'juegos' }, Object.keys(JUEGOS).map(tarjeta)))); }

  // ---------- Cazá las manchas ----------
  function manchas(n) {
    const c = M.manchas(n), marca = h('b', { cls: 'num' }, '0'), reloj = h('i', { style: `animation:cz-baja ${c.dura}ms linear forwards` }), campo = h('div', { cls: 'cz-campo' });
    const yo = pantalla('manchas', `Nivel ${n}`, h('div', { cls: 'cz-tope' }, h('span', {}, marca, ` de ${c.meta}`), h('span', { cls: 'cz-barra' }, reloj)), campo); let p = 0; const ini = performance.now();
    const punto = (x, y, t, cls) => { const m = h('span', { cls: `cz-mas ${cls}`, style: `left:${x}px;top:${y}px`, 'aria-hidden': 'true' }, t); campo.append(m); setTimeout(() => m.remove(), 600); };
    const suma = (v) => { p = Math.max(0, p + v); marca.textContent = String(p); marca.classList.toggle('llego', p >= c.meta); };
    function poner(tipo, x, y, lado) {
      const b = h('button', { type: 'button', cls: `cz-b ${tipo}`, 'aria-label': tipo === 'diente' ? 'Diente' : 'Mancha', style: `left:${x}px;top:${y}px;width:${lado}px;height:${lado}px` }), dibujar = () => { b.innerHTML = tipo === 'diente' ? s(D[0][1]) : MANCHA(tipo === 'dorada' ? '#F2B632' : tipo === 'doble' ? '#C58BD6' : ['#B9CF6A', '#E0B14C', '#9CC48A'][Math.floor(Math.random() * 3)], tipo === 'dura' && !b.dataset.un); };
      dibujar();
      b.addEventListener('pointerdown', (e) => {
        if (b.dataset.ya || yo !== vivo) return; const r = campo.getBoundingClientRect(), ex = e.clientX - r.left, ey = e.clientY - r.top;
        if (tipo === 'dura' && !b.dataset.un) { b.dataset.un = '1'; dibujar(); vibra(8); return; } b.dataset.ya = '1';
        if (tipo === 'diente') { suma(-2); punto(ex, ey, '−2', 'mal'); vibra([30, 40, 30]); } else { const v = tipo === 'dorada' ? 3 : 1; suma(v); punto(ex, ey, `+${v}`, ''); vibra(10); }
        if (tipo === 'doble') [-1, 1].forEach((d) => poner('chica', Math.max(0, Math.min(campo.clientWidth - 46, x + d * 34)), y + 6, 46));
        b.classList.add('pum'); setTimeout(() => b.remove(), 180);
      });
      campo.append(b); setTimeout(() => { if (!b.dataset.ya) { b.classList.add('seva'); setTimeout(() => b.remove(), 160); } }, c.vive * (tipo === 'dura' ? 1.4 : 1));
    }
    (function sale() {
      if (yo !== vivo) return; if (performance.now() - ini >= c.dura) { fin('manchas', n, p < c.meta ? 0 : p >= c.meta * 1.4 ? 3 : p >= c.meta * 1.2 ? 2 : 1, p < c.meta ? `Limpiaste ${p} de ${c.meta}.` : `Limpiaste ${p} manchas.`); return; }
      const z = Math.random(), lado = 60 + Math.random() * 14, corte = [c.dientes, c.duras, c.doradas, c.dobles].reduce((l, v) => [...l, (l.at(-1) || 0) + v], []), i = corte.findIndex((v) => z < v), tipo = ['diente', 'dura', 'dorada', 'doble'][i] || 'comun';
      poner(tipo, Math.random() * (campo.clientWidth - lado), Math.random() * (campo.clientHeight - lado), lado); setTimeout(sale, c.cada * (.8 + Math.random() * .4));
    })();
  }

  // ---------- Tríos ----------
  function trios(n) {
    const c = M.trios(n), r = M.azar(`tablero|${n}|${vuelta('trios')}`), quedan = { ...c.metas }, cajas = {}, mov = h('b', { cls: 'num' }, String(c.jugadas));
    const metas = h('div', { cls: 'tr-metas' }, Object.keys(c.metas).map((t) => { cajas[t] = h('b', { cls: 'num' }, String(c.metas[t])); return h('span', { 'aria-label': D[t][0] }, dibujo(t), cajas[t]); }), h('span', { cls: 'tr-mov' }, mov, h('small', {}, 'movimientos')));
    const campo = h('div', { cls: 'tr-campo', style: `aspect-ratio:${M.AN}/${M.AL}` }), yo = pantalla('trios', `Nivel ${n}`, metas, campo); let b = M.nuevo(c.tipos, r), faltan = c.jugadas, ocupado = false, elegida = -1, pista = 0; const el = new Map();
    const lugar = (x, i, sube = 0) => { x.style.transform = `translate(${(i % M.AN) * 100}%,${(Math.floor(i / M.AN) - sube) * 100}%)`; x.dataset.i = i; };
    function acomodar(entran) { b.forEach((p, i) => { let x = el.get(p); if (!x) { x = h('button', { type: 'button', cls: `tr-p ${p.rayo ? 'rayo' : ''}`, 'aria-label': D[p.t][0] + (p.rayo ? ' con rayo' : '') }, dibujo(p.t)); el.set(p, x); if (entran && !p.rayo) { x.style.transition = 'none'; lugar(x, i, M.AL); campo.append(x); x.getBoundingClientRect(); x.style.transition = ''; } else campo.append(x); } lugar(x, i); }); for (const [p, x] of el) if (!b.includes(p)) { el.delete(p); x.remove(); } }
    const avisar = () => { clearTimeout(pista); pista = setTimeout(() => { if (yo !== vivo || ocupado) return; const j = M.jugadas(b)[0]; if (j) j.forEach((i) => { const x = el.get(b[i]); x.classList.add('pista'); setTimeout(() => x.classList.remove('pista'), 1500); }); avisar(); }, 7000); };
    const elegir = (i) => { if (elegida >= 0) el.get(b[elegida])?.classList.remove('elegida'); elegida = i; if (i >= 0) el.get(b[i])?.classList.add('elegida'); };
    async function mover(i, j) {
      if (ocupado || yo !== vivo) return; ocupado = true; elegir(-1); b = M.cambio(b, i, j); acomodar(); await espera(170);
      if (!M.lineas(b).length) { b = M.cambio(b, i, j); acomodar(); vibra([20, 30, 20]); await espera(170); ocupado = false; return; }
      faltan -= 1; mov.textContent = String(faltan); mov.classList.toggle('poco', faltan <= 3); let combo = 0, x;
      while (yo === vivo && (x = M.limpiar(b, c.tipos, r, [i, j]))) {
        combo += 1; vibra(combo > 1 ? [12, 30, 18] : 12); for (const k of x.fuera) el.get(b[k])?.classList.add('pum');
        for (const t in x.juntas) if (quedan[t] > 0) { quedan[t] = Math.max(0, quedan[t] - x.juntas[t]); cajas[t].textContent = quedan[t] || '✓'; cajas[t].parentNode.classList.toggle('ya', !quedan[t]); }
        if (combo > 1) { const m = h('span', { cls: 'tr-combo', 'aria-hidden': 'true' }, combo > 3 ? '¡Increíble!' : combo > 2 ? '¡Genial!' : '¡Combo!'); campo.append(m); setTimeout(() => m.remove(), 800); }
        await espera(190); b = x.tablero; acomodar(true); await espera(290);
      }
      if (yo !== vivo) return; const gano = Object.values(quedan).every((v) => !v);
      if (gano || !faltan) { clearTimeout(pista); await espera(350); if (yo === vivo) fin('trios', n, !gano ? 0 : faltan >= c.jugadas * .25 ? 3 : faltan >= c.jugadas * .1 ? 2 : 1, gano ? (faltan ? faltan === 1 ? 'Te sobró un movimiento.' : `Te sobraron ${faltan} movimientos.` : 'Con el último movimiento.') : 'Se acabaron los movimientos.'); return; }
      if (!M.hayJugada(b)) { campo.classList.add('mezcla'); await espera(260); b = M.nuevo(c.tipos, r); acomodar(true); campo.classList.remove('mezcla'); await espera(300); }
      ocupado = false; avisar();
    }
    let desde = null; const vecinas = (i, j) => Math.abs((i % M.AN) - (j % M.AN)) + Math.abs(Math.floor(i / M.AN) - Math.floor(j / M.AN)) === 1;
    campo.addEventListener('pointerdown', (e) => { const x = e.target.closest('.tr-p'); if (!x || ocupado) return; desde = { i: +x.dataset.i, x: e.clientX, y: e.clientY }; avisar(); });
    campo.addEventListener('pointermove', (e) => { if (!desde) return; const dx = e.clientX - desde.x, dy = e.clientY - desde.y; if (Math.max(Math.abs(dx), Math.abs(dy)) < 16) return; const i = desde.i, x = i % M.AN, y = Math.floor(i / M.AN); desde = null; const nx = x + (Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : 0), ny = y + (Math.abs(dx) > Math.abs(dy) ? 0 : Math.sign(dy)); if (nx >= 0 && ny >= 0 && nx < M.AN && ny < M.AL) mover(i, ny * M.AN + nx); });
    // También con toques: uno y después el de al lado (y así anda con teclado).
    campo.addEventListener('click', (e) => { const x = e.target.closest('.tr-p'); if (!x || ocupado || (!desde && e.detail)) return; desde = null; const i = +x.dataset.i; if (elegida >= 0 && vecinas(elegida, i)) mover(elegida, i); else elegir(elegida === i ? -1 : i); });
    acomodar(true); avisar();
  }

  // ---------- Ordená las pastas ----------
  const COLOR = ['#D9485F', '#2F8FE0', '#5BB04A', '#F2B632', '#7A5BC7', '#46B7A8', '#F28C38', '#EC8FB0', '#7C8DA3', '#8A5A3B'], SENA = ['●', '▲', '■', '★', '◆', '✚', '☾', '♥', '▬', '✖'];
  function pastas(n) {
    const c = M.pastas(n), hist = []; let t = c.tubos, de = -1, atras = 0, extra = false; const caja = h('div', { cls: 'pt-caja' }), volver = boton('btn suave', 'Deshacer', () => { if (!hist.length) return; t = hist.pop(); atras += 1; de = -1; ver(); }), sumar = boton('btn suave', 'Un tubo más', () => { extra = true; t = [...t, []]; hist.length = 0; sumar.disabled = true; de = -1; ver(); });
    const yo = pantalla('pastas', `Nivel ${n}`, caja, h('div', { cls: 'jg-dos pt-pie' }, volver, sumar), boton('btn plano ancho', 'Empezar de nuevo', () => pastas(n)));
    const lleno = (x) => x.length === M.CABE && x.every((z) => z === x[0]);
    function ver(cae = -1, desde = 0) {
      volver.disabled = !hist.length; caja.dataset.n = t.length > 9 ? 'muchos' : '';
      caja.replaceChildren(...t.map((x, i) => boton(`pt ${i === de ? 'alto' : ''} ${lleno(x) ? 'lleno' : ''}`, [h('span', { cls: 'pt-tapa' }), h('span', { cls: 'pt-t' }, x.map((z, k) => { const tapado = c.tapadas && k < x.length - 1 && !lleno(x) && x.slice(k).some((q) => q !== z); return h('i', { cls: i === cae && k >= desde ? 'cae' : '', style: `--c:${tapado ? '#B8C5D4' : COLOR[z]}` }, tapado ? '?' : SENA[z]); }))], () => tocar(i), { 'aria-label': `Tubo ${i + 1}: ${x.length ? `${x.length} de 4` : 'vacío'}` })));
    }
    function tocar(i) {
      if (yo !== vivo) return; if (de < 0) { if (t[i].length && !lleno(t[i])) { de = i; vibra(8); ver(); } return; } if (de === i) { de = -1; ver(); return; }
      if (!M.puede(t, de, i)) { if (t[i].length && !lleno(t[i])) { de = i; ver(); } else { de = -1; ver(); } vibra([20, 30, 20]); return; }
      const antes = t[i].length; hist.push(t); t = M.pasar(t, de, i); de = -1; vibra(lleno(t[i]) ? [15, 40, 25] : 10); ver(i, antes);
      if (M.listo(t)) setTimeout(() => { if (yo === vivo) fin('pastas', n, extra ? 1 : atras > 3 ? 2 : 3, extra ? 'Sin el tubo extra son más estrellas.' : 'Cada color en su tubo.'); }, 650);
    }
    ver();
  }

  // ---------- Parejas ----------
  function parejas(n) {
    const c = M.parejas(n, D.length), l = M.mezclar(c.cartas, M.azar(`cartas|${n}|${vuelta('parejas')}`)), quedan = h('b', { cls: 'num' }, String(c.errores)); let abiertas = [], mal = 0, bien = 0, cerrado = true;
    const cartas = l.map((d, i) => boton('pj', [h('span', { cls: 'pj-d' }), h('span', { cls: 'pj-f' }, dibujo(d))], () => dar(i), { 'aria-label': `Carta ${i + 1}` })), yo = pantalla('parejas', `Nivel ${n}`, h('p', { cls: 'pj-tope' }, 'Te quedan ', quedan, ' errores'), h('div', { cls: 'pj-caja', 'data-n': l.length > 16 ? 'muchas' : l.length > 12 ? 'varias' : '' }, cartas));
    const da = (i, v) => { cartas[i].classList.toggle('vista', v); cartas[i].setAttribute('aria-label', v ? D[l[i]][0] : `Carta ${i + 1}`); };
    l.forEach((_, i) => da(i, true)); setTimeout(() => { if (yo === vivo) { l.forEach((_, i) => da(i, false)); cerrado = false; } }, c.espia);
    async function dar(i) {
      if (cerrado || abiertas.includes(i) || cartas[i].classList.contains('hecha') || yo !== vivo) return; da(i, true); abiertas.push(i); vibra(8); if (abiertas.length < 2) return; const [a, b] = abiertas; abiertas = []; cerrado = true;
      if (l[a] === l[b]) { bien += 1; await espera(260); cartas[a].classList.add('hecha'); cartas[b].classList.add('hecha'); vibra([10, 40, 20]); cerrado = false; if (bien === l.length / 2) { await espera(600); if (yo === vivo) fin('parejas', n, mal <= c.errores * .4 ? 3 : mal <= c.errores * .7 ? 2 : 1, mal ? `Con ${mal} ${mal === 1 ? 'error' : 'errores'}.` : 'Sin un solo error.'); } return; }
      mal += 1; quedan.textContent = String(c.errores - mal); await espera(720); if (yo !== vivo) return; da(a, false); da(b, false); cerrado = false; if (mal > c.errores - 1) fin('parejas', n, 0, `Encontraste ${bien} de ${l.length / 2}.`);
    }
  }

  // ---------- ¿Verdad o mito? Las frases salen de los consejos ya publicados; ninguna vuelve hasta haberlas visto todas. ----------
  let frases = null;
  async function mito(n) {
    if (!frases) { frases = await fetch('/cuenta/frases.json').then((r) => (r.ok ? r.json() : null)).catch(() => null); if (!frases) { pantalla('mito', '', h('p', { cls: 'jg-regla' }, 'No pudimos traer las frases. Probá de nuevo con conexión.'), boton('btn ancho', 'Volver', menu)); return; } }
    if (!dlg) return; let vistas = new Set(leerRecord('mito_v') || []); const sirven = frases.map((f, i) => i).filter((i) => !(chico() && frases[i][3])); let hay = sirven.filter((i) => !vistas.has(i)); const otraVez = hay.length < 7; if (otraVez) { vistas = new Set(); hay = sirven; }
    const l = M.mezclar(hay, Math.random).slice(0, 7); let i = 0, bien = 0; const barra = () => h('div', { cls: 'tq-barra', 'aria-hidden': 'true' }, l.map((_, x) => h('i', { cls: x <= i ? 'ya' : '' })));
    const ver = () => {
      if (i === l.length) { fin('mito', n, bien === 7 ? 3 : bien > 4 ? 2 : 1, `Acertaste ${bien} de 7.${bien === 7 ? ' Sabés más que muchos.' : ''}`); return; }
      const [t, v, por] = frases[l[i]], caja = h('div', { cls: 'jg-frase' }, h('p', {}, t)), pie = h('div', { cls: 'jg-dos' }), contesta = (x) => { const ok = x === !!v; if (ok) bien += 1; vibra(ok ? 15 : [30, 40, 30]); vistas.add(l[i]); ponerRecord('mito_v', [...vistas]); caja.className = `jg-frase ${ok ? 'si' : 'no'}`; caja.replaceChildren(h('small', {}, `${ok ? '¡Bien!' : 'Casi.'} ${v ? 'Es verdad' : 'Es un mito'}`), h('p', {}, t), h('span', {}, por)); pie.replaceWith(boton('btn ancho', i === l.length - 1 ? 'Ver cómo te fue' : 'Seguir', () => { i += 1; ver(); })); };
      pie.append(boton('btn suave', 'Mito', () => contesta(false)), boton('btn', 'Verdad', () => contesta(true))); pantalla('mito', `Nivel ${n}`, barra(), otraVez && !i && h('p', { cls: 'jg-nuevo' }, 'Ya viste todas las frases. Vuelven, mezcladas.'), caja, pie);
    };
    ver();
  }
  const ARRANCA = { manchas, trios, pastas, parejas, mito };
  return () => { const t = Object.keys(JUEGOS).reduce((a, k) => a + estrellas(k), 0); return h('section', { cls: 'bloque' }, h('div', { cls: 'tit-accion' }, h('h2', { cls: 't-titulo' }, 'Jugá un rato'), t > 0 && h('span', { cls: 'jg-total', 'aria-label': `${t} estrellas` }, pinta('jg-e', ESTRELLA), h('b', { cls: 'num' }, String(t)))), h('div', { cls: 'juegos' }, Object.keys(JUEGOS).map(tarjeta))); };
};
