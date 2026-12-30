// Reglas de los juegos, sin pantalla (así se pueden probar: tests/juegos.test.js). Cada nivel sale de su número:
// el mismo nivel da siempre el mismo armado, dos niveles distintos nunca dan el mismo, y no hay último nivel.
(() => {
  const azar = (semilla) => { let a = 2166136261; for (const c of String(semilla)) { a ^= c.charCodeAt(0); a = Math.imul(a, 16777619); } a >>>= 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const mezclar = (l, r) => { const x = [...l]; for (let i = x.length - 1; i > 0; i -= 1) { const j = Math.floor(r() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
  const sube = (n, desde, hasta, k) => hasta + (desde - hasta) * Math.exp(-(n - 1) / k); // arranca en "desde" y se acerca a "hasta": siempre un poco más difícil, nunca imposible

  // ---------- Cazá las manchas ----------
  const manchas = (n) => { const r = azar(`manchas|${n}`); return { dura: Math.round(sube(n, 20, 30, 12)) * 1000, meta: Math.round(sube(n, 8, 30, 22) + (r() - .5) * 4), cada: sube(n, 620, 320, 18), vive: sube(n, 1350, 780, 22), dientes: sube(n, .1, .26, 15), duras: n >= 3 ? sube(n - 2, .08, .28, 14) : 0, doradas: n >= 5 ? .06 : 0, dobles: n >= 8 ? sube(n - 7, .06, .2, 14) : 0 }; };

  // ---------- Ordená las pastas: pasar colores entre tubos hasta que cada uno tenga uno solo ----------
  const CABE = 4, listo = (t) => t.every((x) => !x.length || (x.length === CABE && x.every((c) => c === x[0])));
  const puede = (t, a, b) => a !== b && t[a].length > 0 && t[b].length < CABE && (!t[b].length || t[b].at(-1) === t[a].at(-1));
  function pasar(t, a, b) { const s = t.map((x) => [...x]), c = s[a].at(-1); while (s[a].at(-1) === c && s[b].length < CABE) s[b].push(s[a].pop()); return s; }
  // Búsqueda con tope: si no encuentra salida, ese armado se descarta y se prueba otro.
  function salida(t, tope = 40000) {
    const vistos = new Set(), pila = [[t, []]]; let n = 0;
    while (pila.length && n < tope) {
      const [s, h] = pila.pop(); if (listo(s)) return h; const k = s.map((x) => x.join('')).sort().join('|'); if (vistos.has(k)) continue; vistos.add(k); n += 1; const m = [];
      s.forEach((x, a) => { if (!x.length || (x.length === CABE && x.every((c) => c === x[0]))) return; const uno = x.every((c) => c === x[0]); let vacio = false; s.forEach((y, b) => { if (!puede(s, a, b)) return; if (!y.length) { if (uno || vacio) return; vacio = true; m.unshift([a, b]); } else m.push([a, b]); }); });
      for (const [a, b] of m) pila.push([pasar(s, a, b), [...h, [a, b]]]);
    }
    return null;
  }
  function pastas(n) {
    const colores = Math.min(10, 3 + Math.floor(Math.sqrt(n - 1) * .95)), tapadas = n >= 12 && n % 3 === 0;
    for (let i = 0; i < 60; i += 1) { const l = mezclar(Array.from({ length: colores * CABE }, (_, k) => k % colores), azar(`pastas|${n}|${i}`)), t = Array.from({ length: colores }, (_, k) => l.slice(k * CABE, k * CABE + CABE)); t.push([], []); if (listo(t) || t.some((x) => x.length === CABE && x.every((c) => c === x[0]))) continue; const h = salida(t); if (h) return { tubos: t, colores, tapadas, pasos: h.length }; }
    return null;
  }

  // ---------- Tríos: juntar tres o más iguales ----------
  const AN = 7, AL = 8, id = (x, y) => y * AN + x;
  const nuevo = (tipos, r) => { const b = []; for (let y = 0; y < AL; y += 1) for (let x = 0; x < AN; x += 1) { let t; do t = Math.floor(r() * tipos); while ((x > 1 && b[id(x - 1, y)].t === t && b[id(x - 2, y)].t === t) || (y > 1 && b[id(x, y - 1)].t === t && b[id(x, y - 2)].t === t)); b.push({ t }); } return hayJugada(b) ? b : nuevo(tipos, r); };
  function lineas(b) {
    const l = []; const corre = (dame, largo, otros) => { for (let o = 0; o < otros; o += 1) { let d = 0; for (let i = 1; i <= largo; i += 1) { const a = b[dame(d, o)], c = i < largo ? b[dame(i, o)] : null; if (c && a && c.t === a.t) continue; if (i - d >= 3 && a) l.push(Array.from({ length: i - d }, (_, k) => dame(d + k, o))); d = i; } } };
    corre((i, o) => id(i, o), AN, AL); corre((i, o) => id(o, i), AL, AN); return l;
  }
  const cambio = (b, i, j) => { const c = [...b]; [c[i], c[j]] = [c[j], c[i]]; return c; };
  function jugadas(b) { const l = []; for (let y = 0; y < AL; y += 1) for (let x = 0; x < AN; x += 1) for (const [p, q] of [[1, 0], [0, 1]]) { if (x + p >= AN || y + q >= AL) continue; const i = id(x, y), j = id(x + p, y + q); if (b[i].t !== b[j].t && lineas(cambio(b, i, j)).length) l.push([i, j]); } return l; }
  const hayJugada = (b) => jugadas(b).length > 0;
  // Saca las líneas, hace caer lo de arriba y completa. Con cuatro o más nace una pieza con rayo, que al salir limpia su fila y su columna.
  function limpiar(b, tipos, r, toca = []) {
    const l = lineas(b); if (!l.length) return null; const fuera = new Set(l.flat()), nacen = new Map();
    for (const x of l) if (x.length >= 4) { const donde = x.find((i) => toca.includes(i)) ?? x[1]; nacen.set(donde, b[donde].t); }
    const cola = [...fuera].filter((i) => b[i].rayo); while (cola.length) { const i = cola.pop(), x = i % AN, y = Math.floor(i / AN); for (const j of [...Array.from({ length: AN }, (_, k) => id(k, y)), ...Array.from({ length: AL }, (_, k) => id(x, k))]) if (!fuera.has(j)) { fuera.add(j); if (b[j].rayo) cola.push(j); } }
    const juntas = {}; for (const i of fuera) juntas[b[i].t] = (juntas[b[i].t] || 0) + 1;
    const c = [...b]; for (const i of fuera) c[i] = nacen.has(i) ? { t: nacen.get(i), rayo: true } : null;
    for (let x = 0; x < AN; x += 1) { const col = []; for (let y = AL - 1; y >= 0; y -= 1) if (c[id(x, y)]) col.push(c[id(x, y)]); for (let y = AL - 1, k = 0; y >= 0; y -= 1, k += 1) c[id(x, y)] = col[k] || { t: Math.floor(r() * tipos), nueva: true }; }
    return { tablero: c, fuera: [...fuera], juntas, nacen: nacen.size };
  }
  function trios(n) {
    const r = azar(`trios|${n}`), tipos = n < 4 ? 4 : n < 15 ? 5 : 6, cuales = mezclar([...Array(tipos).keys()], r).slice(0, n < 3 ? 1 : n < 10 ? 2 : 3), jugadasN = Math.round(sube(n, 16, 26, 14) + (r() - .5) * 4);
    // Por jugada salen unas 5 piezas en total: la meta pide una parte, cada vez más grande.
    const porJugada = { 4: 7.5, 5: 5.6, 6: 4.8 }[tipos], total = jugadasN * porJugada * (cuales.length / tipos) * sube(n, .62, .97, 30), metas = Object.fromEntries(cuales.map((t) => [t, Math.max(5, Math.round(total / cuales.length * (.9 + r() * .2)))]));
    return { tipos, jugadas: jugadasN, metas };
  }

  // ---------- Parejas ----------
  function parejas(n, dibujos) { const r = azar(`parejas|${n}`), p = Math.min(12, 3 + Math.floor(n / 2)), l = mezclar([...Array(dibujos).keys()], r).slice(0, p); return { cartas: mezclar([...l, ...l], r), errores: Math.max(p, Math.round(p * sube(n, 2.4, 1.45, 16))), espia: Math.round(sube(n, 2200, 900, 12)) }; }
  window.Motor = { azar, mezclar, manchas, pastas, puede, pasar, listo, salida, CABE, AN, AL, nuevo, lineas, cambio, jugadas, hayJugada, limpiar, trios, parejas };
})();
