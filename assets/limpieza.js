// Pasa en limpio y categoriza los movimientos escritos a mano (abreviaturas del consultorio).
// Funciones puras: las usan /pacientes (texto limpio y odontograma) y /admin (estadísticas).
// El texto original nunca se toca: esto solo calcula cómo mostrarlo y contarlo.
(function (raiz) {
  'use strict';
  // \b y \w de JavaScript no entienden acentos: se reemplazan por equivalentes Unicode.
  var W = '[\\p{L}\\p{N}_]';
  var B = '(?:(?<=' + W + ')(?!' + W + ')|(?<!' + W + ')(?=' + W + '))';
  function rx(src, flags) {
    return new RegExp(src.replace(/\\b/g, B).replace(/\\w/g, W), (flags || '') + 'u');
  }
  function sa(s) { return String(s || '').normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase(); }

  var PAGO = rx('^\\s*(\\d|en efectivo|el \\d|trans\\b|trans\\.|transfir|entr?e?g|entego|entrga|entreg|transf|tranf|saldo|pago|pag[oó]|cuota|coseguro|\\{?tenia|abon|se le cobr|cobr|deposit|efectivo|dolares|u\\$s|usd)', 'i');
  var PAGO_CONCEPTO = rx('^\\s*(entr?e?g[oa]\\b|entrga|entego|saldo|\\d+\\s*cuotas?|cuotas?|pago|pag[oó]\\b|transf)');
  var PLAN = rx('^\\s*(1\\s?(ro|ero|er|°|º|\\}|\\)|-))');
  var PT = rx('(?:^|[\\s,.;])(?:p\\.?\\s?t\\.?|p\\s?turn\\w*|prox(?:imo)?\\.?\\s*(?:t\\.?|tur\\w*))(?=[\\s:,.]|$)\\s*[:,.]?\\s*', 'i');
  var REGLAS = [
    ['alineadores', 'alinead'],
    ['ortodoncia_retiro', 'retir\\w* (de )?(aparat|bracket|brack|ortod)|desarm|descement\\w* (todo|aparat)'],
    ['ortodoncia_armado', 'armad|coloc\\w* (de )?(aparat|bracket|brack|ortod)|cement\\w* (de )?bracket|instal\\w* (de )?ortod|aparatolog'],
    ['contencion', 'conten[cs]|c0nt|cont (fija|remov|sup|inf)|placa (de )?cont'],
    ['placa_descanso', 'miorrel|placa (de )?descanso|placa (para )?brux|plano (de )?mordida'],
    ['ortodoncia_control', '\\bniti\\b|\\bacero\\b|\\barco\\b|alastic|\\blig\\b|ligad|\\bbrack|cadenet|resorte|(?<!ex)traccion|doble llave|\\b0?1[46]\\s?x\\s?(1[46]|2[25])\\b|\\b0?1[468]\\b (sup|inf|titanio|niti)|activac|elastic|ortodoncia|\\bortod|ferula|\\bgomas?\\b|omega|\\btubos?\\b|\\bbandas?\\b|\\bboton|\\bbr\\b|\\bbrac\\b|atach|attach|\\b1[6-9]\\s?x\\s?2[25]\\b|\\b[oa0]1[468]\\b|\\bl\\.? ?met|ligmet|slot|streep|ortopedia|ortoped|aparato|ortoncia|intermax|torque|freno en aparato|striping|stripping|recement\\w* brack|distalar|linea media'],
    ['blanqueamiento', 'blanq'],
    ['carilla', 'carilla'],
    ['implante', 'implant'],
    ['conducto', '\\bcond\\b|conduct|lavaje|formo|\\boze\\b|\\bzoe\\b|\\btc\\b|apert|instrum|endodon|pulp|\\bobt\\w* (de )?(cond|conduct)|\\bcv\\b|desde (borde|cusp|cv)|\\d+\\s?mm'],
    ['perno', 'perno|munon|muñon'],
    ['corona', 'corona|cofia|zirc|porcelana|casquete|ceramage|incrust|metal porc|\\bporc\\b'],
    ['extraccion', 'extr|exodon|\\bsac[ao]r?\\b|\\bsaque\\b|exodoncia'],
    ['raspaje', 'rasp|\\br\\s?y\\s?a(lis\\w*)?\\b|\\bry\\b|alisad'],
    ['limpieza', 'limpieza|profilax|destartraje|desensib|desendib|tartrec|sarro|higiene|fluor|topicac'],
    ['protesis', 'protes|\\bprot\\b|enfilad|bizcoch|impres|\\bimp\\b|cubeta|rebas|esquelet|flexible|corega|\\bplaca\\b|dientes? de prueba|\\bprueba\\b|pruba|puente|\\bpte|provis|\\bprov\\b|tallad|retallad|\\bcolor\\b|\\b[abcd][1-4](\\.5)?\\b|\\b\\d[a-d] ?\\d{3}\\b|chrom|noritake|encerad|cement|hembras|reten|pegue diente|\\birm\\b|ion vitreo|recement'],
    ['restauracion', '\\brest\\b|\\brestest|r2st|restau|\\bres est|reconstr|resconstr|recontr|reconst|relleno|pulido|desgaste|flow|composite|\\bz ?250\\b|carie|\\bbase\\b|dical|ionomer|sellad|obtur|cuello|\\bcomp\\b|empaste|amalgama'],
    ['radiografia', '\\brx\\b|radiog|panoram|\\bpano\\b|seriada|escaneo'],
    ['ajuste', '\\bajuste|\\barreglo'],
    ['consulta', 'consult|cosulta|\\bcons\\b|control|revis|diagnost|presupuest|\\bpresup|evaluac|urgencia|dolor|molestia|presenta|ver en \\d|infecc|\\batb\\b|recete|antibiot|bruxismo|fractura'],
  ].map(function (r) { return [r[0], rx(r[1])]; });
  var ORTO = { ortodoncia_control: 1, ortodoncia_armado: 1, ortodoncia_retiro: 1, contencion: 1, alineadores: 1 };
  var SIN_PIEZA = { consulta: 1, limpieza: 1, raspaje: 1, radiografia: 1 };
  var REST_REAL = rx('\\brest|restau|reconstr|carie|base|flow|comp\\b');

  function tipos(t) { var s = sa(t); return REGLAS.filter(function (r) { return r[1].test(s); }).map(function (r) { return r[0]; }); }

  var LIMPIA_PIEZAS = [
    '\\b0?1[468]\\s?x\\s?(1[46]|2[25])\\b',
    '\\b(arco|niti|acero|titanio)\\s+0?1[468]\\b|\\b0?1[468]\\s+(niti|acero|titanio|sup|inf)\\b',
    '\\b[a-z]?[oa0]?1\\d\\s+(sup|inf)\\w*|\\b[a-z]{1,3}\\s?:\\s?\\d+|\\b[oa]1\\d\\b',
    '\\b\\d+\\s*(desde|hasta)\\b',
    '\\b\\d+(?:[.,]\\d+)?\\s?mm\\b|\\b(cv|d)\\s?:?\\s?\\d+|\\bdesde\\s+\\w+\\s+\\d+',
    '\\$\\s?\\d[\\d.,]*|\\b\\d{1,3}(?:\\.\\d{3})+\\b|\\b\\d{4,}\\b|\\b\\d+\\s?(mil|lucas|pesos|dolares|usd|k)\\b|\\b20\\d\\d\\b',
    '\\b\\d{1,2}/\\d{1,2}(/\\d{2,4})?\\b',
  ].map(function (p) { return rx(p, 'g'); });
  var NUM2 = rx('(?<![\\d.,/])(\\d{2})(?![\\d.,/])', 'g');
  function piezas(t) {
    var s = sa(t);
    LIMPIA_PIEZAS.forEach(function (r) { s = s.replace(r, ' '); });
    var out = []; var m;
    NUM2.lastIndex = 0;
    while ((m = NUM2.exec(s))) {
      var n = Number(m[1]);
      if (((n >= 11 && n <= 48 && n % 10 >= 1 && n % 10 <= 8) || (n >= 51 && n <= 85 && n % 10 >= 1 && n % 10 <= 5)) && out.indexOf(n) < 0) out.push(n);
    }
    return out;
  }
  var CARA = { o: 'oclusal', m: 'mesial', d: 'distal', v: 'vestibular', p: 'palatino', l: 'lingual', i: 'incisal' };
  var COMBOS = ['do', 'od', 'mo', 'om', 'dp', 'mod', 'mvp', 'vp', 'dv', 'ov', 'mvd', 'pl', 'mv', 'dm', 'omd', 'ol', 'lo', 'vo', 'po', 'op', 'mp', 'pm', 'vl'];
  var CARA_RX = rx('\\b([modvpli]{1,4})\\b', 'g');
  function caras(t) {
    var s = sa(t); var c = []; var m;
    CARA_RX.lastIndex = 0;
    while ((m = CARA_RX.exec(s))) if (COMBOS.indexOf(m[1]) >= 0) m[1].split('').forEach(function (ch) { if (c.indexOf(CARA[ch]) < 0) c.push(CARA[ch]); });
    ['oclusal', 'mesial', 'distal', 'vestibular', 'palatino', 'lingual', 'incisal'].forEach(function (k) { if (s.indexOf(k) >= 0 && c.indexOf(k) < 0) c.push(k); });
    if (s.indexOf('cuello') >= 0 || s.indexOf('cervical') >= 0) c.push('cervical');
    return c;
  }

  // Clasificación de un texto suelto (sin contexto del paciente).
  function clasificar(texto) {
    var t = String(texto || '').trim();
    if (!t) return { cat: 'vacio' };
    var hecho = t, pend = '';
    var c = PT.exec(t);
    if (c) { hecho = t.slice(0, c.index); pend = t.slice(c.index + c[0].length); }
    if (PAGO.test(t) && !tipos(hecho).length) return { cat: 'pago', concepto: [] };
    if (PAGO_CONCEPTO.test(sa(t))) return { cat: 'pago', concepto: tipos(t).filter(function (x) { return x !== 'ajuste'; }) };
    if (PLAN.test(sa(t))) return { cat: 'plan', tiposPend: tipos(t) };
    var ts = tipos(hecho); var sh = sa(hecho);
    var quitar = function (x) { ts = ts.filter(function (y) { return y !== x; }); };
    if ((ts.indexOf('ortodoncia_armado') >= 0 || ts.indexOf('ortodoncia_retiro') >= 0) && ts.indexOf('ortodoncia_control') >= 0 && !rx('niti|acero|\\barco|\\blig|alastic|\\d\\d\\s?x\\s?\\d\\d|\\b0?1[468]\\b|ferula|goma|tubo').test(sh)) quitar('ortodoncia_control');
    if (ts.indexOf('restauracion') >= 0 && ts.indexOf('conducto') >= 0 && !REST_REAL.test(sh)) quitar('restauracion');
    if (ts.indexOf('restauracion') >= 0 && ts.some(function (x) { return x.indexOf('ortodoncia') === 0; }) && !REST_REAL.test(sh)) quitar('restauracion');
    if (ts.indexOf('protesis') >= 0 && (ts.indexOf('corona') >= 0 || ts.indexOf('perno') >= 0) && !rx('protes|enfilad|bizcoch|\\bplaca\\b|puente|\\bpte').test(sh)) quitar('protesis');
    if ((ts.indexOf('contencion') >= 0 || ts.indexOf('placa_descanso') >= 0) && ts.indexOf('protesis') >= 0 && !/protes|enfilad|bizcoch/.test(sh)) quitar('protesis');
    return { cat: 'clin', hecho: hecho.trim(), tipos: ts, piezas: piezas(hecho), caras: caras(hecho), pend: pend.trim(), tiposPend: pend ? tipos(pend) : [] };
  }

  var EXP = [
    ['\\brest(au)?\\.?\\s*est(et)?\\.?\\b', 'restauración estética'], ['\\brestest\\b', 'restauración estética'], ['\\bres est\\b', 'restauración estética'], ['\\br2st\\b', 'restauración'],
    ['\\brest(au)?\\b\\.?', 'restauración'], ['\\bres(c)?onstr?\\w*|\\brecontr\\w*|\\breconst\\w*', 'reconstrucción'],
    ['\\bcond\\b\\.?', 'conducto'], ['\\btrat\\.?\\s+de\\b', 'tratamiento de'], ['\\btc\\b', 'tratamiento de conducto'], ['\\bapert\\b', 'apertura'], ['\\bobt\\b|\\b0bt\\b', 'obturación'], ['\\binstrum\\b', 'instrumentación'],
    ['\\bextr\\b\\.?', 'extracción'], ['\\bimp\\b\\.?', 'impresión'], ['\\bprov(is)?\\b\\.?', 'provisorio'], ['\\bpte\\b', 'puente'],
    ['\\br\\s?y\\s?a(lis\\w*)?\\b|\\bry a\\b|\\bry alis\\w*', 'raspaje y alisado'], ['\\brasp\\b\\.?', 'raspaje'], ['\\balis\\b\\.?', 'alisado'],
    ['\\bcont\\b\\.?|\\bc0nt\\b|contension', 'contención'], ['\\blig\\.?\\s?met\\w*|\\bl\\.? ?met\\b|\\bligmet\\b', 'ligaduras metálicas'], ['\\blig\\.? (de )?goma|\\bl\\.? goma|\\blig de g\\b', 'ligaduras de goma'], ['\\blig\\b', 'ligaduras'],
    ['\\bbr(ac|ak)?\\b|\\bbrack\\b', 'bracket'], ['\\bgomas? im\\b|\\bgomas? int ?max\\w*', 'gomas intermaxilares'], ['\\bstreep\\w*|\\bstiping\\b|\\bstriping\\b', 'stripping'],
    ['\\binf\\b\\.?', 'inferior'], ['\\bsup\\b\\.?', 'superior'], ['\\bant\\b\\.?', 'anterior'], ['\\best\\b\\.?', 'estética'], ['\\bcomp\\b\\.?', 'composite'], ['\\bmas\\b', 'más'],
    ['\\batb\\b', 'antibiótico'], ['\\bpano\\b', 'panorámica'], ['\\bcons\\b\\.?|\\bcosulta\\b', 'consulta'], ['\\bpresup\\b', 'presupuesto'], ['\\bprof\\b', 'profundicé'],
    ['\\b(\\d{2})\\s*x\\s*(\\d{2})\\b', '$1x$2'], ['\\b[oa0](1[2468])\\b', '0$1'], ['\\bnit\\b', 'niti'], ['\\bpruba\\b', 'prueba'], ['\\bbiscochado\\b', 'bizcochado'], ['\\bcoeonas\\b', 'coronas'], ['\\bortoncia\\b', 'ortodoncia'],
    ['\\bpieza n(ro|°)?\\.?\\s*', 'pieza '], ['\\bnro\\b\\.?', 'n.°'], ['\\bzircnio\\b', 'zirconio'], ['\\bdesg\\b', 'desgaste'], ['\\baj\\b', 'ajuste'], ['\\bdesendibili\\w*|\\bdesensib\\w*', 'desensibilización'],
  ].map(function (e) { return [rx(e[0], 'gi'), e[1]]; });
  var ACENTOS = { ferula: 'férula', ferulas: 'férulas', obturacion: 'obturación', restauracion: 'restauración', extraccion: 'extracción', reconstruccion: 'reconstrucción', metalicas: 'metálicas', metalica: 'metálica', conductometria: 'conductometría', tambien: 'también', protesis: 'prótesis', ortopedico: 'ortopédico', estetica: 'estética', estetico: 'estético', oclusion: 'oclusión', impresion: 'impresión', cementacion: 'cementación', anestesie: 'anestesié', coloque: 'coloqué', cambie: 'cambié', agregue: 'agregué', entregue: 'entregué', cemente: 'cementé', recemente: 'recementé', saque: 'saqué', realice: 'realicé', tome: 'tomé', indique: 'indiqué', profundice: 'profundicé', retire: 'retiré', pegue: 'pegué', mesializacion: 'mesialización', distalizacion: 'distalización', radiografia: 'radiografía', panoramica: 'panorámica', sesion: 'sesión', dias: 'días', antibiotico: 'antibiótico', oseo: 'óseo', raiz: 'raíz', encia: 'encía', vestibulo: 'vestíbulo', incrustacion: 'incrustación', alineacion: 'alineación', instrumentacion: 'instrumentación', desensibilizacion: 'desensibilización', contencion: 'contención' };
  var DINERO = rx('\\{[^}]*\\}|(?:us\\$|u\\$s|\\$)\\s?\\d[\\d.,]*|\\b\\d{1,3}(?:\\.\\d{3})+(?:,\\d+)?\\b|\\b\\d{5,}\\b\\s*(?:pesos|d[oó]lares|usd|en total|total|efect\\w*|en efectivo)?|\\b(?:debe|entreg[oó]|ya pag[oó]|pag[oó]|le cobr[eé]|cobr[eé])\\b[^,.;]*|\\b(?:en\\s+)?total\\b|\\b\\d+\\s*(?:mil|lucas|d[oó]lares)\\b', 'gi');
  var PALABRA = rx('\\b[a-záéíóúñ]+\\b', 'g');
  var ARCO = rx('^(0?1[2468]|1[6-9]x\\d\\d)\\b');
  // Texto legible sin plata: expande abreviaturas y corrige acentos frecuentes.
  function limpiar(t) {
    var s = ' ' + String(t || '').trim() + ' ';
    s = s.replace(DINERO, ' ').toLowerCase();
    EXP.forEach(function (e) { s = s.replace(e[0], e[1]); });
    s = s.replace(/\s+([,.;:])/g, '$1').replace(/([,.;])(?=\S)/g, '$1 ').replace(/\s{2,}/g, ' ').replace(/^[\s,.;:-]+|[\s,.;:-]+$/g, '');
    s = s.replace(PALABRA, function (w) { return ACENTOS[w] || w; });
    s = s.replace(ARCO, 'arco $1');
    s = s.replace(/\bmás\s*$/, '').trim();
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
  }

  function anulado(m) { return !!m.anulado || /^\[ANULADO\]/.test(m.tratamiento || ''); }
  function igual(a, b) { return sa(a).replace(/\s+/g, ' ').trim() === sa(b).replace(/\s+/g, ' ').trim(); }

  // Versión limpia de todos los movimientos de una ficha (mismo orden). "Ajuste" o "Arreglo" solos
  // se interpretan según el tratamiento que más tiene el paciente (ortodoncia o prótesis).
  function ficha(movs) {
    movs = Array.isArray(movs) ? movs : [];
    var base = movs.map(function (m) {
      if (anulado(m)) return { cat: 'anulado' };
      var r = clasificar(String(m.tratamiento || ''));
      // Cargado con el chat de IA: el texto ya está limpio y los trabajos vienen de la IA.
      if (Array.isArray(m.trabajos) && m.trabajos.length && igual(m.trabajosMotivo || '', m.tratamiento || '')) {
        r = { cat: 'clin', hecho: m.tratamiento, tipos: m.trabajos.map(function (x) { return x.tipo; }).filter(function (x, i, a) { return a.indexOf(x) === i; }), ia: m.trabajos, pend: '' };
      }
      if (m.limpio && m.limpio.de === m.tratamiento) r.manual = m.limpio;
      return r;
    });
    var dom = {};
    base.forEach(function (r) { if (r.cat === 'clin') r.tipos.forEach(function (t) { if (t !== 'ajuste') dom[t] = (dom[t] || 0) + 1; }); });
    var o = 0, p = 0;
    Object.keys(dom).forEach(function (k) { if (ORTO[k]) o += dom[k]; if (k === 'protesis' || k === 'corona' || k === 'placa_descanso') p += dom[k]; });
    return movs.map(function (m, i) {
      var r = base[i];
      if (r.manual) return r.manual;
      if (r.cat === 'anulado') return { categoria: 'anulado', motivo: '', trabajos: [], pendiente: '' };
      if (r.cat === 'vacio') return { categoria: 'vacio', motivo: '', trabajos: [], pendiente: '' };
      if (r.cat === 'pago') return { categoria: 'pago', concepto: r.concepto, motivo: limpiar(m.tratamiento) || 'Pago', trabajos: [], pendiente: '' };
      if (r.cat === 'plan') return { categoria: 'plan', motivo: '', trabajos: [], pendiente: limpiar(m.tratamiento) };
      var ts = r.tipos.slice(); var inferido = false;
      if (ts.indexOf('ajuste') >= 0) {
        ts = ts.filter(function (x) { return x !== 'ajuste'; });
        if (!ts.length) { inferido = true; ts = o > p ? ['ortodoncia_control'] : p > o ? ['protesis'] : []; }
      }
      var pendiente = String(m.proximoTurno || '') ? String(m.proximoTurno) : limpiar(r.pend);
      if (r.ia) return { categoria: ts[0] || 'otro', motivo: m.tratamiento, trabajos: r.ia, pendiente: pendiente, ia: true };
      if (!ts.length && !r.piezas.length && !/[\p{L}\p{N}]/u.test(r.hecho)) return { categoria: 'solo_pendiente', motivo: '', trabajos: [], pendiente: pendiente };
      var trabajos = ts.map(function (t) { return { tipo: t, piezas: ORTO[t] || SIN_PIEZA[t] ? [] : r.piezas, caras: t === 'restauracion' ? r.caras : [] }; });
      var out = { categoria: ts[0] || 'otro', motivo: limpiar(r.hecho), trabajos: trabajos, pendiente: pendiente };
      if (inferido) out.inferido = true;
      if (!ts.length) out.duda = true;
      return out;
    });
  }

  var NOMBRES = { consulta: 'Consulta', restauracion: 'Restauración', conducto: 'Conducto', extraccion: 'Extracción', perno: 'Perno', corona: 'Corona', protesis: 'Prótesis', implante: 'Implante', limpieza: 'Limpieza', raspaje: 'Raspaje y alisado', blanqueamiento: 'Blanqueamiento', carilla: 'Carilla', ortodoncia_armado: 'Armado de ortodoncia', ortodoncia_control: 'Control de ortodoncia', ortodoncia_retiro: 'Retiro de ortodoncia', contencion: 'Contención', alineadores: 'Alineadores', placa_descanso: 'Placa de descanso', radiografia: 'Radiografía / escaneo', otro: 'Otro', pago: 'Pago' };
  raiz.Limpieza = { clasificar: clasificar, limpiar: limpiar, ficha: ficha, piezas: piezas, tipos: tipos, NOMBRES: NOMBRES };
})(typeof window !== 'undefined' ? window : globalThis);
