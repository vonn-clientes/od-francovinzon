// Dos juegos cortos para la sala de espera. No piden datos ni conexión: el récord queda en el teléfono.
window.Juegos = ({ h, boton, I, hoja, cerrar, leerRecord, ponerRecord }) => {
  const SITIO = 'https://odfrancovinzon.vonn.com.ar/cuenta/';
  const compartir = (t) => navigator.share && boton('btn suave ancho', 'Desafiar a alguien', () => navigator.share({ text: `${t}\n${SITIO}` }).catch(() => {}));
  const V = true, M = false;
  const FRASES = [
    ['Si las encías sangran, hay que dejar de cepillarlas.', M, 'Al revés: seguí cepillando, suave, y pedí un control.'], ['Las cerdas duras limpian mejor.', M, 'La placa es blanda: sale con cerdas suaves y paciencia.'], ['El flúor de la pasta protege de las caries.', V, 'Está probado en decenas de estudios.'],
    ['El limón o el carbón blanquean sin dañar.', M, 'Gastan el esmalte, y eso no vuelve.'], ['El jugo natural también tiene azúcar.', V, 'Mejor la fruta entera, y el jugo de vez en cuando.'], ['Los dientes de leche no importan: total, se caen.', M, 'Guardan el lugar de los definitivos. También se cuidan.'],
    ['La lengua también se limpia.', V, 'De atrás hacia adelante, suave. Ayuda mucho al buen aliento.'], ['Si no duele, no hace falta un control.', M, 'Muchos problemas empiezan sin avisar.'], ['El cepillo se cambia cada tres meses.', V, 'O antes, si las cerdas están abiertas.'],
    ['Las pastillas de menta curan el mal aliento.', M, 'Lo tapan un rato. Y si tienen azúcar, peor.'], ['El sarro sale si cepillás fuerte.', M, 'Cuando la placa se endurece, solo sale en el consultorio.'], ['Alrededor de un implante la encía se puede inflamar.', V, 'No se caria, pero la encía de alrededor sí necesita cuidado.'],
    ['Las coronas se blanquean igual que los dientes.', M, 'El blanqueamiento actúa solo sobre dientes naturales.'], ['El cepillado de la noche es el más importante.', V, 'De noche hay menos saliva para defender los dientes.'], ['El hilo va sí o sí antes del cepillo.', M, 'Da igual el orden, mientras lo hagas bien.'],
    ['El mate amargo les cae mejor a tus dientes que el dulce.', V, 'Lo que complica es el azúcar en cada cebada.'], ['Cerca de los 6 años sale una muela definitiva sin que se caiga ninguna.', V, 'Sale bien atrás y casi nadie la ve llegar.'], ['Apretar los dientes suele ir de la mano del estrés.', V, 'Una rutina tranquila antes de dormir ayuda.'],
    ['En familia se puede compartir el cepillo.', M, 'Cada uno con el suyo, siempre.'], ['El irrigador reemplaza al cepillo.', M, 'Ayuda, pero el cepillo y el interdental siguen igual.'], ['Los dientes de arriba y de abajo tienen que tocarse todo el día.', M, 'En reposo van separados, con los labios juntos.'], ['Un chicle sin azúcar después de comer reemplaza el cepillado.', M, 'Ayuda a hacer más saliva, pero no reemplaza al cepillo.'],
  ];
  function mito() {
    const l = [...FRASES].sort(() => Math.random() - .5).slice(0, 7); let i = 0, bien = 0;
    const barra = () => h('div', { cls: 'tq-barra', 'aria-hidden': 'true' }, l.map((_, n) => h('i', { cls: n <= i ? 'ya' : '' })));
    const ver = () => {
      if (i === l.length) {
        const r = leerRecord('mito'), nuevo = bien > r; if (nuevo) ponerRecord('mito', bien);
        hoja(bien === 7 ? '¡Perfecto!' : bien > 4 ? 'Muy bien' : 'Hoy aprendiste algo', null, h('p', { cls: 'jg-punt' }, h('b', { cls: 'num' }, `${bien}`), ` de ${l.length}`), h('p', { cls: 'bajada centrada' }, nuevo && r ? 'Es tu mejor marca.' : bien === 7 ? 'Sabés más que muchos.' : 'Cada vuelta trae frases distintas.'), boton('btn ancho', 'Otra vuelta', mito), compartir(`Hice ${bien} de 7 en "¿Verdad o mito?". ¿Me ganás?`), boton('btn plano ancho', 'Cerrar', cerrar)); return;
      }
      const [t, v, por] = l[i];
      const contesta = (x) => { const ok = x === v; if (ok) bien += 1; navigator.vibrate?.(ok ? 15 : [30, 40, 30]); hoja(ok ? '¡Bien!' : 'Casi', null, barra(), h('div', { cls: `jg-frase ${ok ? 'si' : 'no'}` }, h('small', {}, v ? 'Es verdad' : 'Es un mito'), h('p', {}, t), h('span', {}, por)), boton('btn ancho', i === l.length - 1 ? 'Ver cómo te fue' : 'Seguir', () => { i += 1; ver(); })); };
      hoja('¿Verdad o mito?', null, barra(), h('div', { cls: 'jg-frase' }, h('p', {}, t)), h('div', { cls: 'jg-dos' }, boton('btn suave', 'Mito', () => contesta(M)), boton('btn', 'Verdad', () => contesta(V))));
    };
    ver();
  }
  // Cazá las manchas: 20 segundos. Las manchas aparecen y se escapan; tocar un diente resta.
  const MANCHA = (c) => `<svg viewBox="0 0 60 60" aria-hidden="true"><path fill="${c}" d="M30 5c9 0 11 6 17 9s9 9 7 17 1 12-6 17-11 6-18 6-13-1-18-6-6-9-7-17 1-13 7-17 9-9 18-9z"/><circle cx="22" cy="27" r="5" fill="#fff"/><circle cx="38" cy="27" r="5" fill="#fff"/><circle cx="23" cy="28" r="2.300" fill="#14243A"/><circle cx="37" cy="28" r="2.300" fill="#14243A"/><path d="M23 40c4-4 10-4 14 0" fill="none" stroke="#14243A" stroke-width="2.500" stroke-linecap="round"/></svg>`;
  const DIENTE = '<svg viewBox="0 0 60 60" aria-hidden="true"><path fill="#fff" stroke="#BFD3E8" stroke-width="2" d="M20 8c-8 0-13 6-13 14 0 7 3 10 4 16 2 7 2 16 7 16 6 0 4-15 12-15s6 15 12 15c5 0 5-9 7-16 1-6 4-9 4-16 0-8-5-14-13-14-5 0-6 3-10 3s-5-3-10-3z"/></svg>';
  function cazar() {
    const DURA = 20000, campo = h('div', { cls: 'cz-campo' }), marca = h('b', { cls: 'num' }, '0'), reloj = h('i'), tope = h('div', { cls: 'cz-tope' }, h('span', {}, marca, ' manchas'), h('span', { cls: 'cz-barra' }, reloj));
    const dlg = document.getElementById('dlg'); let n = 0, ini = 0, sigue = 0, vivo = false;
    const punto = (e, t, cls) => { const r = campo.getBoundingClientRect(), x = h('span', { cls: `cz-mas ${cls}`, style: `left:${e.clientX - r.left}px;top:${e.clientY - r.top}px`, 'aria-hidden': 'true' }, t); campo.append(x); setTimeout(() => x.remove(), 600); };
    function sale() {
      if (!vivo) return; const t = performance.now() - ini; if (t >= DURA) { fin(); return; }
      const diente = Math.random() < .2, lado = 58 + Math.random() * 16, b = h('button', { type: 'button', cls: 'cz-b', 'aria-label': diente ? 'Diente' : 'Mancha', style: `left:${Math.random() * (campo.clientWidth - lado)}px;top:${Math.random() * (campo.clientHeight - lado)}px;width:${lado}px;height:${lado}px` });
      b.innerHTML = diente ? DIENTE : MANCHA(['#B9CF6A', '#E0B14C', '#9CC48A'][Math.floor(Math.random() * 3)]); const dura = Math.max(620, 1250 - t / 30);
      b.addEventListener('pointerdown', (e) => { if (b.dataset.ya) return; b.dataset.ya = '1'; if (diente) { n = Math.max(0, n - 2); punto(e, '−2', 'mal'); navigator.vibrate?.([30, 40, 30]); } else { n += 1; punto(e, '+1', ''); navigator.vibrate?.(10); } marca.textContent = String(n); b.classList.add('pum'); setTimeout(() => b.remove(), 180); });
      campo.append(b); setTimeout(() => { if (!b.dataset.ya) { b.classList.add('seva'); setTimeout(() => b.remove(), 160); } }, dura); sigue = setTimeout(sale, Math.max(210, 520 - t / 60));
    }
    function parar() { vivo = false; clearTimeout(sigue); }
    function fin() { parar(); const r = leerRecord('manchas'), nuevo = n > r; if (nuevo) ponerRecord('manchas', n); hoja(nuevo ? '¡Récord nuevo!' : 'Se acabó el tiempo', null, h('p', { cls: 'jg-punt' }, h('b', { cls: 'num' }, String(n)), n === 1 ? ' mancha' : ' manchas'), h('p', { cls: 'bajada centrada' }, nuevo ? 'Quedó impecable.' : `Tu récord es ${r}.`), boton('btn ancho', 'Jugar de nuevo', cazar), compartir(`Limpié ${n} manchas en 20 segundos. ¿Me ganás?`), boton('btn plano ancho', 'Cerrar', cerrar)); }
    hoja('Cazá las manchas', 'Tocá las manchas antes de que se escapen. ¡A los dientes, no!', tope, campo, boton('btn ancho cz-ya', 'Empezar', (e) => { e.currentTarget.hidden = true; vivo = true; ini = performance.now(); reloj.style.animation = `cz-baja ${DURA}ms linear forwards`; sale(); }));
    dlg.addEventListener('close', parar, { once: true });
  }
  const fila = (icono, t, s, f) => boton('juego', [h('span', { cls: 'jg-i' }, icono), h('b', {}, t), h('span', {}, s)], f);
  return () => { const m = h('span', { cls: 'jg-m' }); m.innerHTML = MANCHA('#B9CF6A'); return h('section', { cls: 'bloque' }, h('h2', { cls: 't-titulo' }, 'Jugá un minuto'), h('div', { cls: 'juegos' }, fila(m, 'Cazá las manchas', leerRecord('manchas') ? `Tu récord: ${leerRecord('manchas')}` : '20 segundos', cazar), fila(I('idea'), '¿Verdad o mito?', leerRecord('mito') ? `Tu mejor marca: ${leerRecord('mito')} de 7` : '7 frases', mito))); };
};
