// Fichas que pueden ser la misma persona aunque haya un dato mal escrito. Para /gestion: propone, decide una persona.
(() => {
  const limpiar = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z\s]/g, ' ').split(/\s+/).filter((x) => x.length > 1 && !['de', 'del', 'la', 'las', 'los'].includes(x));
  const suena = (t) => t.replace(/h/g, '').replace(/v/g, 'b').replace(/z/g, 's').replace(/c(?=[ei])/g, 's').replace(/qu|k/g, 'c').replace(/^[jy]/, 'y').replace(/ll/g, 'y').replace(/(.)\1/g, '$1');
  const dig = (x) => String(x || '').replace(/\D/g, '');
  function distancia(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) { d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); }
    return d[a.length][b.length];
  }
  const palabra = (a, b) => { const x = suena(a), y = suena(b); return x === y || (Math.min(x.length, y.length) >= 5 && distancia(x, y) <= 1); };
  function mismoNombre(a, b) {
    const x = [...new Set(limpiar(a))], y = [...new Set(limpiar(b))]; const [c, l] = x.length <= y.length ? [x, y] : [y, x]; if (c.length < 2) return false;
    return c.every((t) => { const i = l.findIndex((u) => palabra(t, u)); if (i < 0) return false; l.splice(i, 1); return true; });
  }
  const dniCerca = (a, b) => a !== b && a.length >= 7 && b.length >= 7 && distancia(a, b) <= 1;
  // → [{ ficha, por, puntos }] de más a menos probable.
  function buscar({ nombre, dni, telefono }, fichas) {
    const d = dig(dni), t = dig(telefono).slice(-6);
    return fichas.map((f) => {
      const fd = dig(f.dni), n = mismoNombre(nombre, `${f.nombre} ${f.apellido || ''}`), tel = t.length === 6 && dig(f.telefono).slice(-6) === t, igual = d.length >= 7 && fd === d, cerca = dniCerca(fd, d);
      const puntos = igual ? 6 : n && cerca ? 5 : n && tel ? 4 : n ? 3 : cerca && tel ? 2 : 0;
      const por = igual ? 'Mismo DNI' : [n && 'Mismo nombre', cerca && 'DNI con un número distinto', tel && 'mismo celular'].filter(Boolean).join(', ');
      return { ficha: f, por, puntos };
    }).filter((x) => x.puntos).sort((a, b) => b.puntos - a.puntos).slice(0, 5);
  }
  window.Parecidos = { buscar, distancia, mismoNombre };
})();
