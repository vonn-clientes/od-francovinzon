// Correos mal escritos: "ana@gmial.com" → "¿Quisiste escribir ana@gmail.com?". Se ofrece, nunca se cambia solo.
// Alcanza con cargarlo: mira todos los campos de correo de la página al salir de ellos.
(() => {
  const BUENOS = ['gmail.com', 'hotmail.com', 'hotmail.com.ar', 'outlook.com', 'outlook.com.ar', 'yahoo.com', 'yahoo.com.ar', 'icloud.com', 'live.com', 'live.com.ar', 'fibertel.com.ar', 'arnet.com.ar', 'speedy.com.ar', 'ciudad.com.ar'];
  const TAMBIEN = ['hotmail.es', 'yahoo.es', 'outlook.es', 'ymail.com', 'mail.com', 'gmx.com', 'msn.com', 'me.com', 'mac.com', 'aol.com', 'proton.me', 'protonmail.com', 'hotmail.co', 'uade.edu.ar'];
  function distancia(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) { d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); }
    return d[a.length][b.length];
  }
  function sugerir(correo) {
    const crudo = String(correo || '').trim().toLowerCase(); if (crudo.length < 6) return '';
    let x = crudo.replace(/\s+/g, '').replace(/,/g, '.').replace(/\.{2,}/g, '.').replace(/@{2,}/g, '@').replace(/\.+$/, '').replace(/\.@/, '@');
    // Se olvidó la arroba: "anagmail.com".
    if (!x.includes('@')) { const d = BUENOS.find((b) => x.endsWith(b) && x.length > b.length + 1); if (!d) return ''; x = `${x.slice(0, -d.length).replace(/[.]$/, '')}@${d}`; }
    let [quien, dom, mas] = x.split('@'); if (!quien || !dom || mas !== undefined) return '';
    if (!dom.includes('.') && BUENOS.includes(`${dom}.com`)) { dom += '.com'; x = `${quien}@${dom}`; }
    if (![...BUENOS, ...TAMBIEN].includes(dom)) {
      let mejor = '', n = 3;
      for (const b of BUENOS) { const k = distancia(dom, b); if (k < n) { n = k; mejor = b; } }
      // Dos letras de diferencia solo si empieza igual: un dominio propio parecido no se toca.
      if (mejor && (n === 1 || (n === 2 && dom[0] === mejor[0]))) x = `${quien}@${mejor}`;
      else { const t = dom.replace(/\.(con|cmo|ocm|vom|xom|comm|cim|coom|como)$/, '.com').replace(/\.com\.(a|r|ra|at|ae|arg)$/, '.com.ar'); if (t !== dom) x = `${quien}@${t}`; }
    }
    return x !== crudo && /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(x) ? x : '';
  }
  window.Correo = { sugerir };

  const sacar = (i) => { if (i.sugerencia) { i.sugerencia.remove(); i.sugerencia = null; } };
  function mirar(i) {
    sacar(i); const s = sugerir(i.value); if (!s) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'correo-sugerido'; b.setAttribute('role', 'status');
    b.style.cssText = 'display:block;width:100%;min-height:44px;padding:8px 14px;border:0;border-top:1px solid #E2E7EE;background:#FBF1DD;color:#6A460E;font:inherit;font-size:14px;line-height:1.35;text-align:left;cursor:pointer;overflow-wrap:anywhere';
    const n = document.createElement('b'); n.textContent = s; b.append('¿Quisiste escribir ', n, '? Tocá para corregirlo.');
    b.onclick = () => { i.value = s; sacar(i); i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); };
    (i.closest('.fc') || i).after(b); i.sugerencia = b;
  }
  const es = (e) => e.target instanceof HTMLInputElement && (e.target.type === 'email' || e.target.name === 'email');
  document.addEventListener('focusout', (e) => { if (es(e)) mirar(e.target); });
  document.addEventListener('input', (e) => { if (es(e)) sacar(e.target); });
})();
