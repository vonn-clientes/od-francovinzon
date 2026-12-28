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
  // "Para el próximo turno": qué se hizo la última vez y qué quedó pendiente. Sin plata: se sacan
  // los montos que a veces se anotaban dentro del texto. Los pagos solos no cuentan como visita.
  var SOLO_PAGO = /^\s*(entreg|transf|tranf|saldo|pago|pagó|cuota|coseguro|\{?tenia)/i;
  var PROXIMO = /(?:^|[\s,.;])(?:p\.?\s?t\.?|p\s?turn\w*|prox(?:imo)?\.?\s*(?:t\.?|tur\w*))(?=[\s:,.]|$)\s*[:,.]?\s*/i;
  function sinPlata(t) {
    return String(t || '').replace(/(?<![\d.,/])(\d{4,8})(?![\d.,/])/g, function (m) { if (m.length % 2) return m; var ps = m.match(/\d\d/g); return ps.every(function (x) { var n = Number(x); return (n >= 11 && n <= 48 && n % 10 >= 1 && n % 10 <= 8) || (n >= 51 && n <= 85 && n % 10 >= 1 && n % 10 <= 5); }) ? ps.join('-') : m; }).replace(/\{[^}]*\}/g, ' ')
      .replace(/(?:us\$|u\$s|\$)\s?\d[\d.,]*|\b\d{1,3}(?:\.\d{3})+(?:,\d+)?\b|\b\d{5,}\b(?:\s*(?:pesos|dolares|dólares|usd|en total|total|efect\w*))?/gi, ' ')
      .replace(/\b(?:en\s+)?total\b/gi, ' ')
      .replace(/\b(?:debe|entreg\w*|pag\w*|saldo|costo|presupuesto|cobr\w*)\b[^,.;]*/gi, ' ')
      .replace(/\s+([,.;])/g, '$1').replace(/[\s,.;:-]+$/g, '').replace(/^[\s,.;:-]+/, '').replace(/\s{2,}/g, ' ').trim();
  }
  function fechaIso(f) {
    var m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(f || '').trim());
    return m ? m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') : '';
  }
  function primeraMayus(t) { return t ? t.charAt(0).toUpperCase() + t.slice(1) : t; }
  function ultimaVisita(movs, hoy) {
    var ult = null;
    (Array.isArray(movs) ? movs : []).forEach(function (m) {
      var iso = fechaIso(m.fecha), texto = String(m.tratamiento || '').replace(/^\[ANULADO\]\s*/, '');
      if (m.anulado || /^\[ANULADO\]/.test(m.tratamiento || '') || !iso || iso > hoy || !texto.trim() || SOLO_PAGO.test(texto)) return;
      if (!ult || iso > ult.iso || (iso === ult.iso && (m.fila || 0) > (ult.m.fila || 0))) ult = { iso: iso, m: m, texto: texto };
    });
    if (!ult) return null;
    var hecho = ult.texto, pendiente = String(ult.m.proximoTurno || '');
    var corte = PROXIMO.exec(hecho);
    if (corte) { if (!pendiente) pendiente = hecho.slice(corte.index + corte[0].length); hecho = hecho.slice(0, corte.index); }
    hecho = primeraMayus(sinPlata(hecho)); pendiente = primeraMayus(sinPlata(pendiente));
    if (!hecho && !pendiente) return null;
    return { fecha: ult.iso, hace: haceCuanto(ult.iso, hoy), hecho: hecho, pendiente: pendiente, mov: ult.m };
  }
  raiz.Tratamientos = { duracion: duracion, haceCuanto: haceCuanto, fechaCorta: fechaCorta, separar: separar, ultimaVisita: ultimaVisita, sinPlata: sinPlata };
})(typeof window !== 'undefined' ? window : globalThis);
