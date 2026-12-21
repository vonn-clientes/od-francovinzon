/* Tiempo de los tratamientos de la ficha (/pacientes). Funciones puras, sin DOM: fechas "aaaa-mm-dd".
   "Hoy" lo pasa quien llama, siempre en hora Argentina (todayStr() en pacientes/index.html). */
(function (raiz) {
  function partes(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    return m ? { a: +m[1], m: +m[2], d: +m[3] } : null;
  }
  function plural(n, uno, varios) { return n + ' ' + (n === 1 ? uno : varios); }

  // Tiempo entre dos fechas en palabras: días hasta el mes, después meses, después años y meses.
  // null si falta una fecha o el fin es anterior al inicio.
  function duracion(desde, hasta) {
    var i = partes(desde), f = partes(hasta);
    if (!i || !f) return null;
    var dias = Math.round((Date.UTC(f.a, f.m - 1, f.d) - Date.UTC(i.a, i.m - 1, i.d)) / 86400000);
    if (dias < 0) return null;
    var meses = (f.a - i.a) * 12 + (f.m - i.m);
    // El mes se cumple el mismo día; si ese día no existe (31 en febrero), el último del mes.
    var ultimoDia = new Date(Date.UTC(f.a, f.m, 0)).getUTCDate();
    if (f.d < Math.min(i.d, ultimoDia)) meses -= 1;
    if (meses < 1) return plural(dias, 'día', 'días');
    var anios = Math.floor(meses / 12), resto = meses % 12;
    if (!anios) return plural(meses, 'mes', 'meses');
    return plural(anios, 'año', 'años') + (resto ? ' y ' + plural(resto, 'mes', 'meses') : '');
  }
  function haceCuanto(inicio, hoy) {
    if (inicio === hoy) return 'desde hoy';
    var d = duracion(inicio, hoy);
    return d ? 'hace ' + d : '';
  }
  function fechaCorta(iso) {
    var p = partes(iso);
    return p ? String(p.d).padStart(2, '0') + '/' + String(p.m).padStart(2, '0') + '/' + p.a : '';
  }
  // En curso: el más antiguo primero. Finalizados: el último en terminar primero.
  function separar(lista) {
    var t = Array.isArray(lista) ? lista : [];
    return {
      activos: t.filter(function (x) { return !x.fin; }).sort(function (a, b) { return String(a.inicio).localeCompare(String(b.inicio)); }),
      finalizados: t.filter(function (x) { return x.fin; }).sort(function (a, b) { return String(b.fin).localeCompare(String(a.fin)); }),
    };
  }
  raiz.Tratamientos = { duracion: duracion, haceCuanto: haceCuanto, fechaCorta: fechaCorta, separar: separar };
})(typeof window !== 'undefined' ? window : globalThis);
