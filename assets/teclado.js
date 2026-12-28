// Teclado del celular en las pantallas del paciente. El iPhone no achica la página al abrirlo: la empuja hacia
// arriba y se lleva el encabezado. Acá se mide cuánto tapa y se deja en --teclado, para que las hojas suban
// justo eso, con la misma curva que el resto. /turnos y Lucía, que ocupan toda la pantalla, lo manejan aparte.
(() => {
  const vv = window.visualViewport, raiz = document.documentElement; if (!vv) return;
  let pedido = 0;
  const medir = () => { pedido = 0; const t = vv.scale === 1 ? Math.max(0, Math.round(innerHeight - vv.height)) : 0; const abierto = t > 80; raiz.style.setProperty('--teclado', abierto ? t + 'px' : '0px'); raiz.classList.toggle('con-teclado', abierto); };
  const pedir = () => { if (!pedido) pedido = requestAnimationFrame(medir); };
  vv.addEventListener('resize', pedir);
})();
