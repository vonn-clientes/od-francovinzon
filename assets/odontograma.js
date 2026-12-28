// Odontograma (sistema FDI), vista oclusal: arcada superior arriba e inferior abajo, como la boca
// abierta. Se arma solo con los movimientos pasados en limpio (assets/limpieza.js): nada se carga a mano.
// COLORES: hecho y pendiente. Se confirman con el odontólogo; cambiar acá alcanza.
(function (raiz) {
  'use strict';
  // Identidad del consultorio: azul marino de la marca = hecho, rojo = pendiente (convención más usada en Argentina), dorado = ortodoncia.
  var COLORES = { hecho: '#1E3A5F', pendiente: '#C1443A', ausente: '#8A8578', orto: '#B8862F' };
  var CARAS = ['oclusal', 'mesial', 'distal', 'vestibular', 'palatino'];
  var ANCHO = { 1: 0.86, 2: 0.74, 3: 0.84, 4: 0.86, 5: 0.86, 6: 1.12, 7: 1.06, 8: 0.98 };
  var ANCHO_LECHE = { 1: 0.8, 2: 0.72, 3: 0.8, 4: 0.95, 5: 1.05 };

  // Qué se puede marcar (lista acordada). grupo: cara | diente | problema | orto | une.
  var MARCAS = [
    ['restauracion', 'Restauración / arreglo', 'cara', /\brest(?!o)|restau|reconstr|relleno|composite|\bflow\b|z ?250|empaste|amalgama|ionomer/],
    ['caries', 'Caries a tratar', 'cara', /carie/],
    ['base', 'Base cavitaria', 'icono', /\bbase\b|dical/],
    ['sellador', 'Sellador', 'icono', /sellad/],
    ['conducto', 'Conducto terminado', 'diente', /obtur\w* (de )?(cond|conduct)|\bobt\b|0bt|cond\w* obtur|trat\w* de cond|tratamiento de conducto|\btc\b|\bconductos?\b/],
    ['apertura', 'Conducto iniciado / apertura', 'diente', /apert|instrum|lavaje|formo|\boze\b|biopulp|necropulp/],
    ['perno', 'Perno', 'diente', /perno|munon/],
    ['extraccion', 'Extracción / pieza ausente', 'diente', /extr|exodon|\bsaque\b|\bsacar\b/],
    ['corona', 'Corona', 'diente', /corona|cofia|zirc|ceramage|porcelana|metal porc|casquete/],
    ['provisorio', 'Provisorio', 'diente', /provis|\bprov\b/],
    ['puente', 'Puente fijo', 'une', /puente|\bpte\b/],
    ['carilla', 'Carilla', 'diente', /carilla/],
    ['implante', 'Implante', 'diente', /implant/],
    ['incrustacion', 'Incrustación', 'diente', /incrust/],
    ['resto', 'Resto radicular', 'diente', /resto radic/],
    ['infeccion', 'Infección / fístula / absceso', 'problema', /infecc|fistul|absces|\batb\b|antibiot/],
    ['sensibilidad', 'Sensibilidad', 'problema', /sensib/],
    ['fractura', 'Fractura', 'problema', /fractur/],
    ['movilidad', 'Movilidad', 'problema', /movilidad/],
    ['bracket', 'Bracket', 'orto', /\bbr\b|\bbrac|brack|bracket/],
    ['tubo', 'Tubo en molares', 'orto', /\btubos?\b/],
    ['boton', 'Botón', 'orto', /\bboton/],
    ['attachment', 'Attachment de alineadores', 'orto', /atach|attach/],
    ['banda', 'Banda', 'orto', /\bbandas?\b/],
    ['stripping', 'Stripping / desgaste entre dientes', 'orto', /strip|streep|desgaste proximal/],
    ['contencion', 'Contención fija', 'une', /cont\w* fija|contencion fija/],
  ];
  var INFO = {}; MARCAS.forEach(function (m) { INFO[m[0]] = { nombre: m[1], grupo: m[2] }; });
  var PRIORIDAD = ['extraccion', 'implante', 'corona', 'provisorio', 'perno', 'conducto', 'apertura', 'incrustacion', 'resto', 'carilla', 'caries', 'base', 'sellador', 'infeccion', 'fractura', 'sensibilidad', 'movilidad', 'bracket', 'tubo', 'attachment', 'boton', 'banda', 'stripping'];

  function sa(s) { return String(s || '').normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase(); }
  function cara(c) { return c === 'lingual' ? 'palatino' : c === 'incisal' ? 'oclusal' : c === 'cervical' ? 'vestibular' : c; }
  function iso(f) { var m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(f || '').trim()); return m ? m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') : ''; }
  function tramos(t) { return String(t || '').split(/,|;|\.\s|\s-\s|\sy\s|\bluego\b|\bdespu[eé]s\b|\sm[aá]s\s/i); }
  function marcasDe(texto) {
    var s = sa(texto); var ms = MARCAS.filter(function (m) { return m[3].test(s); }).map(function (m) { return m[0]; });
    // "apertura de conducto" es un conducto empezado, no terminado; "sin caries" no es caries.
    if (ms.indexOf('apertura') >= 0 && !/obtur|\bobt\b|0bt|termin/.test(s)) ms = ms.filter(function (k) { return k !== 'conducto'; });
    if (/sin carie/.test(s)) ms = ms.filter(function (k) { return k !== 'caries'; });
    return ms;
  }
  var SUP = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28];
  var INF = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38];
  var SUP_L = [55, 54, 53, 52, 51, 61, 62, 63, 64, 65];
  var INF_L = [85, 84, 83, 82, 81, 71, 72, 73, 74, 75];
  function esSuperior(p) { return SUP.indexOf(p) >= 0 || SUP_L.indexOf(p) >= 0; }
  // Piezas entre dos de la misma arcada ("puente 23 a 25"), en el orden del arco.
  function entre(a, b) {
    var arcos = [SUP, INF, SUP_L, INF_L];
    for (var k = 0; k < arcos.length; k += 1) { var i = arcos[k].indexOf(a), j = arcos[k].indexOf(b); if (i >= 0 && j >= 0) return arcos[k].slice(Math.min(i, j), Math.max(i, j) + 1); }
    return [a, b];
  }

  // Estado de cada pieza a partir de la historia. Lo pendiente sale de la última visita con próximo turno.
  function estados(movs, correcciones) {
    movs = Array.isArray(movs) ? movs : [];
    var L = raiz.Limpieza; var limpios = L.ficha(movs); var dientes = {}; var uniones = []; var orto = { sup: false, inf: false, alin: false };
    function d(p) { return (dientes[p] = dientes[p] || { pieza: p, hecho: {}, pendiente: {}, caras: {}, carasPend: {}, historia: [] }); }
    var orden = movs.map(function (m, i) { return { m: m, l: limpios[i], f: iso(m.fecha), i: i }; })
      .filter(function (x) { return x.l && x.l.categoria && ['anulado', 'vacio', 'pago'].indexOf(x.l.categoria) < 0; })
      .sort(function (a, b) { return a.f < b.f ? -1 : a.f > b.f ? 1 : a.i - b.i; });
    function aplicar(texto, x, pendiente, carasIA) {
      var previo = [];
      tramos(texto).forEach(function (tr) {
        var ms = marcasDe(tr); var ps = L.piezas(tr); var cs = L.caras(tr).map(cara);
        if (!ms.length) ms = previo; else previo = ms;
        if (!ps.length) return;
        ms.forEach(function (k) {
          var info = INFO[k];
          if (info.grupo === 'une') {
            if (ps.length >= 2) uniones.push({ tipo: k, piezas: entre(ps[0], ps[ps.length - 1]), pendiente: pendiente });
            else ps.forEach(function (p) { (pendiente ? d(p).pendiente : d(p).hecho)[k] = true; });
            ps.forEach(function (p) { if (!pendiente && d(p).historia.indexOf(x.i) < 0) d(p).historia.push(x.i); });
            return;
          }
          ps.forEach(function (p) {
            var e = d(p);
            if (!pendiente && e.historia.indexOf(x.i) < 0) e.historia.push(x.i);
            if (info.grupo === 'cara') {
              var lista = (carasIA && carasIA[p] && carasIA[p].length ? carasIA[p] : cs); if (!lista.length) lista = ['oclusal'];
              lista.forEach(function (c) {
                if (pendiente) { if (!e.caras[c] || k === 'caries') e.carasPend[c] = k === 'caries' ? 'caries' : 'restauracion'; }
                else { e.caras[c] = k === 'caries' ? 'caries' : (e.caras[c] && e.caras[c] !== 'caries' ? e.caras[c] : k); delete e.carasPend[c]; }
              });
            }
            if (pendiente) { if (!e.hecho[k] || k === 'caries' || k === 'extraccion') e.pendiente[k] = true; }
            else {
              e.hecho[k] = x.f || true; delete e.pendiente[k];
              if (k === 'restauracion') { delete e.hecho.caries; delete e.pendiente.caries; }
              if (k === 'conducto') { delete e.hecho.apertura; delete e.pendiente.apertura; }
              if (k === 'implante') delete e.hecho.extraccion;
            }
          });
        });
      });
    }
    var ultima = null;
    orden.forEach(function (x) {
      var l = x.l;
      var s = sa(l.motivo || '');
      var tiposL = (l.trabajos || []).map(function (t) { return t.tipo; });
      // Ortodoncia por arcada: armado y desarme / retiro (solo lo hecho, no lo pendiente).
      if (/armad|coloc\w* (de )?(los )?(brack|aparat)/.test(s) || tiposL.indexOf('ortodoncia_armado') >= 0) { if (/sup/.test(s) || !/inf/.test(s)) orto.sup = true; if (/inf/.test(s) || !/sup/.test(s)) orto.inf = true; }
      if (/desarm|retir\w* (de )?(la |el |los )?(aparat|ortod|todo)/.test(s) || tiposL.indexOf('ortodoncia_retiro') >= 0) { if (/sup/.test(s) || !/inf/.test(s)) orto.sup = false; if (/inf/.test(s) || !/sup/.test(s)) orto.inf = false; }
      if (/alinead/.test(s)) orto.alin = true;
      if (l.ia && Array.isArray(l.trabajos)) {
        // Cargado con IA: piezas y caras exactas por trabajo.
        l.trabajos.forEach(function (t) {
          var k = { restauracion: 'restauracion', conducto: 'conducto', extraccion: 'extraccion', perno: 'perno', corona: 'corona', implante: 'implante', carilla: 'carilla' }[t.tipo];
          if (!k || !(t.piezas || []).length) return;
          var carasIA = {}; t.piezas.forEach(function (p) { carasIA[p] = (t.caras || []).map(cara); });
          aplicar(INFO[k].nombre.split(' ')[0] + ' ' + t.piezas.join(' '), x, false, carasIA);
        });
      } else if (l.motivo) aplicar(l.motivo, x, false);
      if (l.pendiente) ultima = x;
    });
    if (ultima) aplicar(ultima.l.pendiente, ultima, true);
    // Correcciones a mano (texto o voz): se aplican al final y mandan sobre lo calculado.
    (Array.isArray(correcciones) ? correcciones : []).forEach(function (cr) {
      var uni = {};
      (cr.cambios || []).forEach(function (c) {
        var p = Number(c.pieza); if (!(p >= 11 && p <= 85 && p % 10 >= 1 && p % 10 <= 8)) return; var e = d(p); var k = c.marca;
        if (k === 'sano') { e.hecho = {}; e.pendiente = {}; e.caras = {}; e.carasPend = {}; uniones = uniones.filter(function (u) { return u.piezas.indexOf(p) < 0; }); return; }
        if (!INFO[k]) return;
        if (INFO[k].grupo === 'une') {
          if (c.estado === 'quitar') { uniones = uniones.filter(function (u) { return !(u.tipo === k && u.piezas.indexOf(p) >= 0); }); return; }
          if (c.estado === 'hecho') uniones = uniones.filter(function (u) { return !(u.tipo === k && u.pendiente && u.piezas.indexOf(p) >= 0); });
          var cl = k + c.estado; (uni[cl] = uni[cl] || { tipo: k, pendiente: c.estado === 'pendiente', ps: [] }).ps.push(p); return;
        }
        var cs = (c.caras && c.caras.length ? c.caras : ['oclusal']).map(cara);
        if (c.estado === 'quitar') {
          delete e.hecho[k]; delete e.pendiente[k];
          if (INFO[k].grupo === 'cara') Object.keys(e.caras).concat(Object.keys(e.carasPend)).forEach(function (f) {
            if (c.caras && c.caras.length && cs.indexOf(f) < 0) return;
            if (k === 'caries' ? e.caras[f] === 'caries' : e.caras[f] !== 'caries') delete e.caras[f];
            if (k === 'caries' ? e.carasPend[f] === 'caries' : e.carasPend[f] !== 'caries') delete e.carasPend[f];
          });
          return;
        }
        if (c.estado === 'hecho') {
          e.hecho[k] = cr.fecha || true; delete e.pendiente[k];
          if (k === 'implante') delete e.hecho.extraccion;
          if (k === 'conducto') delete e.hecho.apertura;
          if (INFO[k].grupo === 'cara') cs.forEach(function (f) { e.caras[f] = k === 'caries' ? 'caries' : k; delete e.carasPend[f]; });
        } else {
          e.pendiente[k] = true;
          if (INFO[k].grupo === 'cara') cs.forEach(function (f) { e.carasPend[f] = k === 'caries' ? 'caries' : 'restauracion'; });
        }
        e.corregido = true;
      });
      Object.keys(uni).forEach(function (cl) { var u = uni[cl]; if (u.ps.length >= 2) uniones.push({ tipo: u.tipo, piezas: entre(u.ps[0], u.ps[u.ps.length - 1]), pendiente: u.pendiente }); else u.ps.forEach(function (p) { (u.pendiente ? d(p).pendiente : d(p).hecho)[u.tipo] = true; }); });
    });
    return { dientes: dientes, uniones: uniones, orto: orto };
  }

  // ---- Dibujo ----
  function forma(n, w, h, leche) {
    var x = -w / 2, y = -h / 2;
    if (n >= 6 || (leche && n >= 4)) {
      var r = w * 0.26;
      return 'M' + (x + r) + ',' + y + ' Q0,' + (y - h * 0.06) + ' ' + (x + w - r) + ',' + y + ' Q' + (x + w) + ',' + y + ' ' + (x + w) + ',' + (y + r) + ' Q' + (x + w + w * 0.05) + ',0 ' + (x + w) + ',' + (y + h - r) + ' Q' + (x + w) + ',' + (y + h) + ' ' + (x + w - r) + ',' + (y + h) + ' Q0,' + (y + h + h * 0.05) + ' ' + (x + r) + ',' + (y + h) + ' Q' + x + ',' + (y + h) + ' ' + x + ',' + (y + h - r) + ' Q' + (x - w * 0.05) + ',0 ' + x + ',' + (y + r) + ' Q' + x + ',' + y + ' ' + (x + r) + ',' + y + ' Z';
    }
    if (n >= 4) return 'M0,' + y + ' C' + (w * 0.58) + ',' + y + ' ' + (w * 0.52) + ',' + (-y) + ' 0,' + (-y) + ' C' + (-w * 0.52) + ',' + (-y) + ' ' + (-w * 0.58) + ',' + y + ' 0,' + y + ' Z';
    if (n === 3) return 'M0,' + (y - h * 0.04) + ' C' + (w * 0.66) + ',' + (y + h * 0.1) + ' ' + (w * 0.52) + ',' + (-y) + ' 0,' + (-y) + ' C' + (-w * 0.52) + ',' + (-y) + ' ' + (-w * 0.66) + ',' + (y + h * 0.1) + ' 0,' + (y - h * 0.04) + ' Z';
    return 'M' + (x + w * 0.04) + ',' + (y + h * 0.22) + ' Q0,' + (y - h * 0.1) + ' ' + (x + w * 0.96) + ',' + (y + h * 0.22) + ' Q' + (x + w * 0.9) + ',' + (y + h * 0.98) + ' 0,' + (-y) + ' Q' + (x + w * 0.1) + ',' + (y + h * 0.98) + ' ' + (x + w * 0.04) + ',' + (y + h * 0.22) + ' Z';
  }
  function surcos(n, w, h, leche) {
    if (n >= 6 || (leche && n >= 4)) return 'M' + (-w * 0.26) + ',' + (-h * 0.04) + ' Q0,' + (h * 0.1) + ' ' + (w * 0.26) + ',' + (-h * 0.04) + ' M0,' + (h * 0.04) + ' L0,' + (-h * 0.3) + ' M0,' + (h * 0.04) + ' L' + (-w * 0.1) + ',' + (h * 0.3) + ' M' + (-w * 0.26) + ',' + (-h * 0.04) + ' L' + (-w * 0.34) + ',' + (-h * 0.28) + ' M' + (w * 0.26) + ',' + (-h * 0.04) + ' L' + (w * 0.34) + ',' + (h * 0.26);
    if (n >= 4) return 'M0,' + (-h * 0.28) + ' Q' + (-w * 0.12) + ',0 0,' + (h * 0.28);
    return '';
  }
  var ARCHIVO_DIENTE = { 1: 'incisivo-central', 2: 'incisivo-lateral', 3: 'canino', 4: 'premolar-1', 5: 'premolar-2', 6: 'molar-1', 7: 'molar-2', 8: 'molar-3' };
  var ARCHIVO_LECHE = { 1: 'leche-incisivo', 2: 'leche-incisivo', 3: 'leche-canino', 4: 'leche-molar-1', 5: 'leche-molar-2' };
  // Dibujo del diseño (viewBox 100, vestibular abajo, mesial a la izquierda) llevado al tamaño del diente.
  // Si mesial va a la derecha se espeja. Devuelve null si no están los gráficos (queda el dibujo simple).
  function grafico(n, w, h, leche, mesialDerecha) {
    var G = raiz.OdontogramaGraficos; var d = G && G.dientes[(leche ? ARCHIVO_LECHE : ARCHIVO_DIENTE)[n]];
    if (!d) return null;
    var sx = (w * 1.08) / 100, sy = (h * 1.08) / 100;
    var tr = 'translate(' + (mesialDerecha ? (w * 0.54) : (-w * 0.54)).toFixed(2) + ',' + (-h * 0.54).toFixed(2) + ') scale(' + (mesialDerecha ? -sx : sx).toFixed(4) + ',' + sy.toFixed(4) + ')';
    return { tr: tr, c: d.c, s: d.s };
  }
  // Caras en coordenadas del diente: +y = vestibular (afuera), mesial hacia la línea media.
  function zonas(w, h, mesialDerecha) {
    var a = w / 2, b = h / 2, ia = a * 0.42, ib = b * 0.42, A = a * 1.4, Bv = b * 1.4;
    var der = 'M' + A + ',' + (-Bv) + ' L' + A + ',' + Bv + ' L' + ia + ',' + ib + ' L' + ia + ',' + (-ib) + ' Z';
    var izq = 'M' + (-A) + ',' + (-Bv) + ' L' + (-A) + ',' + Bv + ' L' + (-ia) + ',' + ib + ' L' + (-ia) + ',' + (-ib) + ' Z';
    return {
      oclusal: 'M' + (-ia) + ',' + (-ib) + ' H' + ia + ' V' + ib + ' H' + (-ia) + ' Z',
      vestibular: 'M' + (-A) + ',' + Bv + ' L' + A + ',' + Bv + ' L' + ia + ',' + ib + ' L' + (-ia) + ',' + ib + ' Z',
      palatino: 'M' + (-A) + ',' + (-Bv) + ' L' + A + ',' + (-Bv) + ' L' + ia + ',' + (-ib) + ' L' + (-ia) + ',' + (-ib) + ' Z',
      mesial: mesialDerecha ? der : izq, distal: mesialDerecha ? izq : der,
    };
  }
  // Íconos 24x24 de trazo. Se reemplazan por los SVG definitivos cuando lleguen.
  var ICONOS = {
    restauracion: '<rect x="6" y="6" width="12" height="12" rx="2.5"/>',
    caries: '<circle cx="12" cy="12" r="7"/><path d="M7.5 15.5l8-8M9 18l9-9M6 13l7-7"/>',
    base: '<path d="M12 5l8 4-8 4-8-4z"/><path d="M4 13l8 4 8-4"/>',
    sellador: '<path d="M12 20v-8M12 12c0-4-4-5-5-8M12 12c0-4 4-5 5-8"/>',
    conducto: '<path d="M7 4h10M8 4c0 6-2 10-2 16M16 4c0 6 2 10 2 16M12 4v9"/>',
    apertura: '<path d="M8 4c0 6-2 10-2 16M16 4c0 6 2 10 2 16M10 9l2-3 2 3"/>',
    perno: '<path d="M6 5h12l-2 4H8z"/><path d="M10 9h4l-1 11h-2z"/>',
    extraccion: '<path d="M6 6l12 12M18 6L6 18"/>',
    corona: '<path d="M4 17l1.5-10 4 4L12 6l2.5 5 4-4L20 17z"/><path d="M4 20h16"/>',
    provisorio: '<rect x="5" y="5" width="14" height="14" rx="3"/><path d="M9 9h6M12 9v7"/>',
    puente: '<path d="M4 18V11a8 6 0 0 1 16 0v7"/><path d="M9 18v-5a3 3 0 0 1 6 0v5"/>',
    carilla: '<path d="M8 4c-3 3-3 13 0 16"/><path d="M8 4c6 0 9 3 9 8s-3 8-9 8"/>',
    implante: '<path d="M8 4h8M9 8h6M9.5 12h5M10 16h4M12 4v17"/>',
    incrustacion: '<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/><path d="M9 12l2 2 4-4"/>',
    resto: '<path d="M5 5l3 15 4-9 4 9 3-15"/>',
    infeccion: '<path d="M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11z"/><path d="M12 11v6M9 14h6"/>',
    sensibilidad: '<path d="M13 3L6 14h6l-1 7 7-11h-6z"/>',
    fractura: '<path d="M6 4l5 6-4 3 6 7M18 6l-4 4 4 3"/>',
    movilidad: '<path d="M4 12h16M7 9l-3 3 3 3M17 9l3 3-3 3"/>',
    bracket: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M6 12h12M10 6v12M14 6v12"/>',
    tubo: '<rect x="4" y="9" width="16" height="6" rx="2"/><path d="M8 9v6"/>',
    boton: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3"/>',
    attachment: '<path d="M12 4l8 8-8 8-8-8z"/>',
    banda: '<ellipse cx="12" cy="9" rx="8" ry="4"/><path d="M4 9v6c0 2 4 4 8 4s8-2 8-4V9"/>',
    stripping: '<path d="M12 4v16M4 12h4M6 10l2 2-2 2M20 12h-4M18 10l-2 2 2 2"/>',
    contencion: '<path d="M4 8c3 8 13 8 16 0"/><path d="M8 13v3M12 14v3M16 13v3"/>',
  };
  var NOMBRE_ARCHIVO = { resto: 'resto-radicular' };
  function icono(k, color, tam, discontinuo) {
    var t = tam || 14; var G = raiz.OdontogramaGraficos;
    var dib = (G && G.iconos[NOMBRE_ARCHIVO[k] || k]) || ICONOS[k] || '';
    return '<g transform="translate(' + (-t / 2) + ',' + (-t / 2) + ') scale(' + (t / 24) + ')" fill="none" stroke="' + color + '" color="' + color + '" stroke-width="' + (discontinuo ? 2 : 2.3) + '" stroke-linecap="round" stroke-linejoin="round">' + dib + '</g>';
  }

  function arcada(orden, superior, cx, cy, rx, ry, leche, E) {
    E = E || 1;
    var anchos = orden.map(function (p) { return (leche ? ANCHO_LECHE : ANCHO)[p % 10]; });
    var total = anchos.reduce(function (a, b) { return a + b; }, 0); var acum = 0; var max = leche ? 1.45 : 1.6;
    return orden.map(function (p, i) {
      var t = (acum + anchos[i] / 2) / total; acum += anchos[i];
      var th = -max + t * 2 * max; var n = p % 10;
      var x = cx + rx * Math.sin(th);
      var y = superior ? cy - ry * Math.cos(th) : cy + ry * Math.cos(th);
      var ang = superior ? th * 180 / Math.PI + 180 : -th * 180 / Math.PI;
      var grande = leche ? n >= 4 : n >= 6;
      return { pieza: p, x: x, y: y, ang: ang, th: th, w: anchos[i] * 30 * E, h: (grande ? 31 : n >= 4 ? 27 : n === 3 ? 28 : 24) * E };
    });
  }

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // op: { leche: bool, orto: bool (capa de ortodoncia), seleccion: pieza, colores }
  function svg(est, op) {
    op = op || {}; est = est || { dientes: {}, uniones: [], orto: {} };
    var col = op.colores || COLORES; var leche = !!op.leche; var verOrto = op.orto !== false;
    // Dos disposiciones: 'columna' (superior arriba, inferior abajo) para la ficha, 'lado' (una al lado de la otra) para la vista ampliada.
    var lado = op.disposicion === 'lado';
    var P = 'og' + (op.sufijo || (lado ? 'm' : ''));
    var W = lado ? 830 : 330, H = lado ? 500 : (leche ? 600 : 668), partes = [], numeros = [], posicion = {};
    var E = lado ? (leche ? 1.75 : 1.45) : (leche ? 1.4 : 1.16);
    var defs = '<defs><radialGradient id="' + P + '-esmalte" cx="36%" cy="30%" r="85%"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#fbfaf7"/><stop offset=".85" stop-color="#ebe6dc"/><stop offset="1" stop-color="#d9d1c2"/></radialGradient>' + '<filter id="' + P + '-suave"><feGaussianBlur stdDeviation=".55"/></filter>'
      + '<filter id="' + P + '-sombra" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="1.6" stdDeviation="1.4" flood-color="#5d5240" flood-opacity=".28"/></filter>'
      + '<pattern id="' + P + '-rayado" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4" height="4" fill="#fff"/><path d="M0 0V4" stroke="' + col.pendiente + '" stroke-width="2"/></pattern>'
      + '<pattern id="' + P + '-rayado-h" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4" height="4" fill="#fff"/><path d="M0 0V4" stroke="' + col.hecho + '" stroke-width="2"/></pattern></defs>';
    var arcos = lado
      ? (leche ? [[SUP_L, true, 210, 410, 120, 300], [INF_L, false, 620, 90, 120, 300]] : [[SUP, true, 210, 420, 136, 330], [INF, false, 620, 80, 136, 330]])
      : (leche ? [[SUP_L, true, W / 2, 290, 86, 200], [INF_L, false, W / 2, 360, 86, 200]] : [[SUP, true, W / 2, 300, 110, 245], [INF, false, W / 2, 362, 110, 245]]);
    // Ortodoncia inferida: aparato puesto en una arcada => brackets de 15 a 25 (35 a 45) y tubos en los 6.
    var ortoAuto = {};
    if (verOrto && !leche) {
      if (est.orto.sup) { [15, 14, 13, 12, 11, 21, 22, 23, 24, 25].forEach(function (p) { ortoAuto[p] = 'bracket'; }); ortoAuto[16] = ortoAuto[26] = 'tubo'; }
      if (est.orto.inf) { [45, 44, 43, 42, 41, 31, 32, 33, 34, 35].forEach(function (p) { ortoAuto[p] = 'bracket'; }); ortoAuto[36] = ortoAuto[46] = 'tubo'; }
    }
    arcos.forEach(function (a) {
      var pos = arcada(a[0], a[1], a[2], a[3], a[4], a[5], leche, E);
      partes.push('<path d="' + pos.map(function (q, i) { return (i ? 'L' : 'M') + q.x.toFixed(1) + ',' + q.y.toFixed(1); }).join(' ') + '" fill="none" stroke="#efeadf" stroke-width="' + (46 * E).toFixed(0) + '" stroke-linecap="round" stroke-linejoin="round"/>');
      pos.forEach(function (q) {
        posicion[q.pieza] = q;
        var e = est.dientes[q.pieza] || { hecho: {}, pendiente: {}, caras: {}, carasPend: {}, historia: [] };
        var n = q.pieza % 10; var hay = function (k) { return e.hecho[k] ? 'h' : e.pendiente[k] ? 'p' : ''; };
        var ausente = e.hecho.extraccion && !e.hecho.implante;
        var cuadrante = Math.floor(q.pieza / 10);
        // Mesial: hacia la línea media. En el eje rotado del diente queda a la derecha (+x) en los cuadrantes 2, 6 (superior izquierdo) y 4, 8 (inferior derecho).
        var mesialDerecha = [2, 6, 4, 8].indexOf(cuadrante) >= 0;
        var sel = op.seleccion === q.pieza;
        var g = ['<g class="og-diente' + (e.historia.length ? ' con-datos' : '') + (sel ? ' sel' : '') + '" data-pieza="' + q.pieza + '" transform="translate(' + q.x.toFixed(1) + ',' + q.y.toFixed(1) + ')" tabindex="0" role="button" aria-label="Pieza ' + q.pieza + '">'];
        if (sel) g.push('<circle r="' + (q.w * 0.78).toFixed(1) + '" fill="none" stroke="#1f3a5f" stroke-width="1.6" stroke-dasharray="2 2"/>');
        g.push('<g transform="rotate(' + q.ang.toFixed(1) + ')">');
        var gr = grafico(n, q.w, q.h, leche, mesialDerecha);
        var f = forma(n, q.w, q.h, leche); var id = P + '-c' + q.pieza;
        // Contorno: el del diseño si está; si no, la forma simple.
        var contorno = function (attrs) { return gr ? '<path transform="' + gr.tr + '" d="' + gr.c + '" vector-effect="non-scaling-stroke" ' + attrs + '/>' : '<path d="' + f + '" ' + attrs + '/>'; };
        if (ausente) {
          g.push(contorno('fill="#f6f3ec" stroke="' + col.ausente + '" stroke-width="1.5" stroke-dasharray="3.5 2.5"'));
        } else {
          g.push('<clipPath id="' + id + '">' + contorno('') + '</clipPath>');
          g.push(contorno('fill="url(#' + P + '-esmalte)" stroke="#c9c2b2" stroke-width="1" filter="url(#' + P + '-sombra)"'));
          var z = zonas(q.w, q.h, mesialDerecha);
          CARAS.forEach(function (c) {
            if (e.caras[c]) g.push('<path d="' + z[c] + '" fill="' + (e.caras[c] === 'caries' ? 'url(#' + P + '-rayado-h)' : col.hecho) + '" opacity="' + (e.caras[c] === 'caries' ? 1 : 0.9) + '" clip-path="url(#' + id + ')"/>');
            else if (e.carasPend[c]) g.push('<path d="' + z[c] + '" fill="' + (e.carasPend[c] === 'caries' ? 'url(#' + P + '-rayado)' : col.pendiente) + '" opacity="' + (e.carasPend[c] === 'caries' ? 1 : 0.3) + '" clip-path="url(#' + id + ')"/>');
          });
          if (gr) { if (gr.s) g.push('<path transform="' + gr.tr + '" d="' + gr.s + '" vector-effect="non-scaling-stroke" stroke="#b9ae99" stroke-width="' + (1.5 * E).toFixed(2) + '" fill="none" stroke-linecap="round" opacity=".55" filter="url(#' + P + '-suave)"/>'); }
          else { var s = surcos(n, q.w, q.h, leche); if (s) g.push('<path d="' + s + '" stroke="#cfc8b9" stroke-width="1" fill="none" stroke-linecap="round"/>'); }
          var marcaH = Object.keys(e.hecho).length || Object.keys(e.caras).length, marcaP = Object.keys(e.pendiente).length || Object.keys(e.carasPend).length;
          if ((marcaH || marcaP) && !hay('corona')) g.push(contorno('fill="none" stroke="' + (marcaP ? col.pendiente : col.hecho) + '" stroke-width="1.5"' + (marcaP && !marcaH ? ' stroke-dasharray="3 2"' : '') + ' opacity=".85"'));
          if (hay('corona')) g.push(contorno('fill="none" stroke="' + (hay('corona') === 'h' ? col.hecho : col.pendiente) + '" stroke-width="2.4"' + (hay('corona') === 'p' ? ' stroke-dasharray="3 2"' : '')));
        }
        g.push('</g>');
        // Ícono principal, sin rotar para que se lea.
        var k = null, estado = '';
        for (var i = 0; i < PRIORIDAD.length; i += 1) {
          var m = PRIORIDAD[i];
          if (INFO[m].grupo === 'orto' && !verOrto) continue;
          if (m === 'caries') { if (hay(m) && !Object.keys(e.caras).length && !Object.keys(e.carasPend).length) { k = m; estado = hay(m); break; } continue; }
          var hh = hay(m); if (hh) { k = m; estado = hh; break; }
        }
        if (!k && ortoAuto[q.pieza] && !ausente && !Object.keys(e.caras).length && !Object.keys(e.carasPend).length) { k = ortoAuto[q.pieza]; estado = 'o'; }
        if (k && !(ausente && k === 'extraccion' && !e.pendiente.extraccion && false)) {
          var c = estado === 'h' ? col.hecho : estado === 'p' ? col.pendiente : col.orto;
          var t = (q.w > 26 * E ? 16 : 13) * Math.min(E, 1.5);
          if (estado === 'o') t *= 0.85;
          else g.push('<rect x="' + (-t / 2 - 3) + '" y="' + (-t / 2 - 3) + '" width="' + (t + 6) + '" height="' + (t + 6) + '" rx="5" fill="#fff" stroke="' + c + '" stroke-width="1.3"' + (estado === 'p' ? ' stroke-dasharray="2.5 2"' : '') + '/>');
          g.push(icono(k, c, t, estado === 'p'));
        }
        g.push('</g>');
        partes.push(g.join(''));
        // Número afuera del arco, con pastilla de color si hay algo.
        var dx = Math.sin(q.th), dy = a[1] ? -Math.cos(q.th) : Math.cos(q.th);
        var d0 = q.h * 0.62, d1 = q.h * 0.62 + 6 * E, dl = q.h * 0.62 + 17 * E;
        numeros.push('<line x1="' + (q.x + dx * d0).toFixed(1) + '" y1="' + (q.y + dy * d0).toFixed(1) + '" x2="' + (q.x + dx * d1).toFixed(1) + '" y2="' + (q.y + dy * d1).toFixed(1) + '" class="og-guia"/>');
        var lx = q.x + dx * dl, ly = q.y + dy * dl;
        var hecho = Object.keys(e.hecho).length || Object.keys(e.caras).length; var pend = Object.keys(e.pendiente).length || Object.keys(e.carasPend).length;
        var clase = pend ? 'pend' : hecho ? 'hecho' : '';
        numeros.push((clase ? '<circle cx="' + lx.toFixed(1) + '" cy="' + ly.toFixed(1) + '" r="' + (10.5 * Math.min(E, 1.4)).toFixed(1) + '" class="og-pastilla ' + clase + '"/>' : '') + '<text x="' + lx.toFixed(1) + '" y="' + (ly + 3.8 * Math.min(E, 1.4)).toFixed(1) + '" text-anchor="middle" class="og-num ' + clase + '" style="font-size:' + (10.5 * Math.min(E, 1.4)).toFixed(1) + 'px">' + q.pieza + '</text>');
      });
    });
    // Puentes y contenciones: línea que une las piezas.
    var etiquetas = { sup: [], inf: [] };
    (est.uniones || []).forEach(function (u) {
      if (u.tipo === 'contencion' && !verOrto) return;
      var ps = u.piezas.filter(function (p) { return posicion[p]; }); if (ps.length < 2) return;
      var c = u.pendiente ? col.pendiente : u.tipo === 'contencion' ? col.orto : col.hecho;
      partes.push('<polyline points="' + ps.map(function (p) { return posicion[p].x.toFixed(1) + ',' + posicion[p].y.toFixed(1); }).join(' ') + '" fill="none" stroke="' + c + '" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" opacity=".9"' + (u.pendiente ? ' stroke-dasharray="4 3"' : '') + '/>');
      [ps[0], ps[ps.length - 1]].forEach(function (p) { partes.push('<circle cx="' + posicion[p].x.toFixed(1) + '" cy="' + posicion[p].y.toFixed(1) + '" r="3.4" fill="' + c + '"/>'); });
      etiquetas[esSuperior(ps[0]) ? 'sup' : 'inf'].push({ txt: INFO[u.tipo].nombre + (u.pendiente ? ' (pendiente)' : ''), de: ps[0] + ' a ' + ps[ps.length - 1], c: c });
    });
    var tit = function (x, y, nombre, lista) {
      var fs = lado ? 30 : 20;
      partes.push('<text x="' + x + '" y="' + y + '" text-anchor="middle" class="og-arc" style="font-size:' + (lado ? 12 : 9) + 'px">ARCADA</text><text x="' + x + '" y="' + (y + fs + 2) + '" text-anchor="middle" class="og-arc-n" style="font-size:' + fs + 'px">' + nombre + '</text>');
      partes.push('<text x="' + (x - 8) + '" y="' + (y + fs + 24) + '" text-anchor="end" class="og-lado">← Derecha</text><line x1="' + x + '" y1="' + (y + fs + 14) + '" x2="' + x + '" y2="' + (y + fs + 28) + '" stroke="#c9c2b2"/><text x="' + (x + 8) + '" y="' + (y + fs + 24) + '" text-anchor="start" class="og-lado">Izquierda →</text>');
      lista.slice(0, 2).forEach(function (t, i) { var yy = y + fs + 50 + i * 30; partes.push('<text x="' + x + '" y="' + yy + '" text-anchor="middle" class="og-union" fill="' + t.c + '">' + esc(t.txt) + '</text><text x="' + x + '" y="' + (yy + 14) + '" text-anchor="middle" class="og-union-de">' + esc(t.de) + '</text>'); });
    };
    if (lado) { tit(arcos[0][2], arcos[0][3] - arcos[0][5] * 0.42, 'Superior', etiquetas.sup); tit(arcos[1][2], arcos[1][3] + arcos[1][5] * 0.28, 'Inferior', etiquetas.inf); }
    else { tit(W / 2, arcos[0][3] - arcos[0][5] * 0.5, 'Superior', etiquetas.sup); tit(W / 2, arcos[1][3] + arcos[1][5] * 0.22, 'Inferior', etiquetas.inf); }
    return '<svg class="og-svg" viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Odontograma">' + defs + partes.join('') + numeros.join('') + '</svg>';
  }

  // Lo que tiene este paciente, para la leyenda (solo lo presente).
  function presentes(est, op) {
    var hecho = {}, pend = {}; var verOrto = !op || op.orto !== false;
    Object.keys(est.dientes).forEach(function (p) {
      var e = est.dientes[p];
      Object.keys(e.hecho).forEach(function (k) { (hecho[k] = hecho[k] || []).push(Number(p)); });
      Object.keys(e.pendiente).forEach(function (k) { (pend[k] = pend[k] || []).push(Number(p)); });
    });
    (est.uniones || []).forEach(function (u) { var o = u.pendiente ? pend : hecho; (o[u.tipo] = o[u.tipo] || []).push(u.piezas[0] + '–' + u.piezas[u.piezas.length - 1]); });
    var out = [];
    // Aparato de ortodoncia puesto (brackets dibujados en dorado aunque no se nombre cada pieza).
    if (verOrto && est.orto && (est.orto.sup || est.orto.inf)) out.push({ tipo: 'bracket', nombre: 'Ortodoncia (aparato puesto)', estado: 'orto', piezas: [est.orto.sup && est.orto.inf ? 'ambas arcadas' : est.orto.sup ? 'arcada superior' : 'arcada inferior'] });
    MARCAS.forEach(function (m) {
      if ((INFO[m[0]].grupo === 'orto' || m[0] === 'contencion') && !verOrto) return;
      if (hecho[m[0]]) out.push({ tipo: m[0], nombre: m[1], estado: 'hecho', piezas: hecho[m[0]] });
      if (pend[m[0]]) out.push({ tipo: m[0], nombre: m[1], estado: 'pendiente', piezas: pend[m[0]] });
    });
    return out;
  }
  function tieneLeche(est) { return Object.keys(est.dientes).some(function (p) { return Number(p) > 50; }); }
  function tienePermanentes(est) { return Object.keys(est.dientes).some(function (p) { return Number(p) < 50; }); }

  raiz.Odontograma = { estados: estados, svg: svg, presentes: presentes, icono: icono, tieneLeche: tieneLeche, tienePermanentes: tienePermanentes, MARCAS: MARCAS, COLORES: COLORES, esc: esc };
})(typeof window !== 'undefined' ? window : globalThis);
