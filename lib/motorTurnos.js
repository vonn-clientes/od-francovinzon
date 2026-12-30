// Motor de turnos online: decide QUÉ horarios se ofrecen, con las reglas que usa Ayelén.
// Todo es puro (sin red): recibe la agenda ya leída. Lo usan /turnos y Lucía, y el servidor vuelve
// a pasar por acá antes de agendar, así nadie puede sacar un horario que no cumpla las reglas.
//
// Las reglas salieron de 1.100 turnos reales (sep-dic 2026) y de los chats del consultorio:
//  - Turnos de 30 min, en punto o y media. La agenda se llena seguido, sin dejar huecos sueltos.
//  - Conducto y armado de ortodoncia no van a primera hora; extracción, conducto y armado no van
//    después de las 17. Coronas: de mañana, o el martes a la tarde.
//  - Ajuste de ortodoncia: cada 4 semanas (mínimo 3 desde el anterior).
//  - 24/12, 25/12, 31/12 y 1/1 no se atiende aunque la agenda figure libre.
//  - Un día cercano sin ningún turno dado no se ofrece (probablemente no se trabaja).
//  - Sobreturnos: a los :15 o :45, entre dos turnos dados, máximo 2 por día y 5 por semana.

export const MIN = 60000;
export const DIA = 24 * 60 * MIN;
const ARG = 3 * 60 * MIN; // Argentina es UTC-3 fijo todo el año

export const REGLAS = {
  avisoMin: 120, horizonteDias: 60, diasCercanos: 14, sobreDia: 2, sobreSemana: 5,
  adelantoSobreDias: 3, adelantoSobreDolorDias: 1, ajusteMinDias: 21, ajusteIdealDias: 28,
  cancelarHastaMin: 60, maxPendientes: 3,
};

// franja: [desde, hasta] en minutos del día para el INICIO del turno.
export const MOTIVOS = {
  consulta: { agenda: 'Consulta', texto: 'una consulta', sobre: true },
  arreglo: { agenda: 'Arreglo', texto: 'un arreglo', sobre: true },
  limpieza: { agenda: 'Limpieza', texto: 'una limpieza', sobre: true },
  control: { agenda: 'Control', texto: 'un control', sobre: true },
  dolor: { agenda: 'Dolor', texto: 'que te revise por el dolor', sobre: true, urgente: true },
  bracket: { agenda: 'Arreglo de bracket', texto: 'arreglar el bracket', sobre: true, urgente: true },
  ajuste: { agenda: 'Ajuste de ortodoncia', texto: 'el ajuste de ortodoncia', sobre: true, previa: 'ortodoncia' },
  armado: { agenda: 'Armado de ortodoncia', texto: 'el armado de ortodoncia', franja: [540, 1019], previa: 'consulta' },
  conducto: { agenda: 'Tratamiento de conducto', texto: 'un tratamiento de conducto', franja: [540, 1019], previa: 'consulta' },
  extraccion: { agenda: 'Extracción', texto: 'una extracción', franja: [480, 1019], previa: 'consulta' },
  implante: { agenda: 'Implante', texto: 'un implante', franja: [480, 1019], previa: 'consulta' },
  corona: { agenda: 'Corona', texto: 'una corona', franja: [480, 719], franjaMartes: [900, 1139], previa: 'consulta' },
};

const p2 = (n) => String(n).padStart(2, '0');
export const local = (ms) => new Date(ms - ARG); // leer con getUTC*
export const diaDe = (ms) => local(ms).toISOString().slice(0, 10);
export const horaDe = (ms) => local(ms).toISOString().slice(11, 16);
export const aMs = (fecha, hhmm = '00:00') => Date.parse(`${fecha}T${hhmm}:00-03:00`);
const minDe = (ms) => { const d = local(ms); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
const semanaDe = (ms) => { const d = local(ms); const dow = (d.getUTCDay() + 6) % 7; return diaDe(ms - dow * DIA); };
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export function textoFecha(ms, ahora) {
  const d = local(ms); const dif = Math.round((aMs(diaDe(ms)) - aMs(diaDe(ahora))) / DIA);
  const base = `${DIAS[d.getUTCDay()]} ${d.getUTCDate()} de ${MESES[d.getUTCMonth()]}`;
  return dif === 0 ? `hoy ${base}` : dif === 1 ? `mañana ${base}` : base;
}
export const textoTurno = (ms, ahora) => `${textoFecha(ms, ahora)} a las ${horaDe(ms)}`;

const quitarTildes = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export const limpio = (s) => quitarTildes(s).replace(/[^a-z0-9ñ:/\s]/g, ' ').replace(/\s+/g, ' ').trim();

// Grupo de un motivo ya escrito en la agenda (Ayelén lo escribe a mano, con errores de tipeo).
export function grupoDeAgenda(motivo) {
  const m = limpio(motivo);
  if (!m) return null;
  if (/arm+ad/.test(m) && !/desarm/.test(m)) return 'armado';
  if (/desarm|contenc/.test(m)) return 'desarme';
  if (/bracket|braket/.test(m) && /arreg|despeg|rot/.test(m)) return 'bracket';
  if (/^aj|aj?us|ort[oa]?d|orto/.test(m)) return /consulta/.test(m) ? 'consulta' : 'ajuste';
  if (/conducto|^tc\b/.test(m)) return 'conducto';
  if (/extrac/.test(m)) return 'extraccion';
  if (/implant/.test(m)) return 'implante';
  if (/corona|perno|protes/.test(m)) return 'corona';
  if (/limp/.test(m)) return 'limpieza';
  if (/dolor|urgen/.test(m)) return 'dolor';
  if (/arreg|restaur/.test(m)) return 'arreglo';
  if (/cons/.test(m)) return 'consulta';
  if (/contr/.test(m)) return 'control';
  return null;
}

// Lo que escribe el paciente → motivo. null si no se entiende (ahí pregunta o ayuda la IA).
export function motivoDeTexto(texto) {
  const m = limpio(texto);
  if (!m) return null;
  if (/(bracket|braket|breket|alambre|arquito|tubo)/.test(m) && /(despeg|sali|rot|romp|pinch|lastim|molest|suelt|solt|cay)/.test(m)) return 'bracket';
  if (/\bmuelas? (de|del) juicio|cordal/.test(m)) return 'consulta';
  if (/(ajust|regul|apret).*(ortod|bracket|braket|breket|alinead)|\bajuste\b|control (de|del) (ortod|bracket|braket)/.test(m)) return 'ajuste';
  if (/(poner|ponerme|ponerse|colocar|colocarme|empezar|arrancar|armar|armado|armarme|hacerme|quiero|info|precio|sale|cuesta).*(ortod|bracket|braket|breket|alineador|invisalign)/.test(m)) return /armad|armar/.test(m) ? 'armado' : 'consulta';
  if (/conducto|endodoncia/.test(m)) return 'conducto';
  if (/(sacar|sacarme|saquen|extraer|extrac|quitar).*(diente|muela|pieza|raiz)|extraccion/.test(m)) return 'extraccion';
  if (/implante/.test(m)) return 'implante';
  if (/corona|\bperno/.test(m)) return 'corona';
  const sinDolor = /\b(no|sin|ni) (me |tengo |siento )?(duel|dolor)/.test(m);
  if (!sinDolor && /duel|dolor|doli|me late|puntada|hinch|inflam|golpe|sangr/.test(m)) return 'dolor';
  if (/limpieza|sarro|limpiar/.test(m)) return 'limpieza';
  if (/arregl|carie|emplom|empast|tapad|se me (rompio|partio|salio|cayo|quebro)|agujer|restaur|reconstru|pasta que/.test(m)) return 'arreglo';
  if (/ortodon|bracket|braket|breket/.test(m)) return 'ajuste';
  if (/control|revis|chequeo/.test(m)) return 'control';
  if (/consulta|blanque|carilla|protesis|placa|escaneo|primera vez|presupuesto|que me (vea|mire)|encia/.test(m)) return 'consulta';
  return null;
}

// Señales de urgencia. 'guardia' = no puede respirar o tragar. Las frases están probadas en tests/urgencias.test.js.
// Un síntoma negado ("no tengo fiebre", "ya no me duele") se borra, pero no anula los otros que cuente.
const SINTOMA = '(?:duel|dolor|dolio|hinch|inflam|sangr|fiebre|urgen|golpe|accidente|pus\\b|flemon|(?:dificultad|problemas?) (?:para|al) (?:respirar|tragar)|cuesta (?:respirar|tragar)|falta (?:el )?aire)[a-z]*';
const NEGADO = new RegExp(`\\b(?:no|sin|nunca|tampoco|ni) (?:(?:me|se|le|lo|la|es|una?|hay|hubo|tan|muy|nada|de|tengo|tiene|tuve|tuvo|siento|esta|estoy|ningun|ninguna|el|mucho|mucha) ){0,4}${SINTOMA}(?: (?:ni|o) (?:(?:me|se|le|tengo|una?|el|la) ){0,3}${SINTOMA})*`, 'g');
const YA_PASO = /\b(?:se (?:me |le )?(?:fue|paso)|(?:me |le )?(?:bajo|desaparecio)) (?:el |la |un poco la )?(?:dolor|fiebre|hinchazon|inflamacion)\b/g;
export function urgenciaDeTexto(texto) {
  const m = String(texto || '').split(/[.,;!?¿¡\n]|\bpero\b|\baunque\b/i).map((x) => limpio(x).replace(NEGADO, ' ').replace(YA_PASO, ' ')).join(' ').replace(/\s+/g, ' ').trim();
  if (/(no puedo|no puede|cuesta|dificult|dificil|falta|problemas?).{0,18}(respir|tragar|\baire\b(?! acond))/.test(m)) return 'guardia';
  if (/\bno (?:me |esta |estoy |puede |puedo )?respir|respir[a-z]* (?:muy |re )?(?:mal|cortado|entrecortado)|(?:cierra|cerro|cerrando|cerrada).{0,12}garganta|garganta.{0,12}(?:cierra|cerro|cerrando|cerrada)|hinch.{0,14}(?:garganta|lengua)|(?:garganta|lengua).{0,14}hinch|perdi[o]? el conocimiento|inconsciente/.test(m)) return 'guardia';
  if (/\b(?:me|se|le|estoy|esta) (?:estoy |esta )?(?:ahog(?:o|a|ando)|asfixi)/.test(m) && !/pasta|molde|impresion|cubeta/.test(m)) return 'guardia';
  if (/hinch|inflamad[oa]|(cara|cachete|mejilla|cuello).{0,12}inflad|no (?:se |me |le )*(?:para|deja|frena|corta).{0,12}sangr|sangr.{0,20}(?:sin parar|a chorros|hace (?:\d+|una|dos|tres|varias) horas?)|hace (?:\d+|una|dos|tres|varias) horas?.{0,15}sangr|sangra(ndo)? mucho|mucha sangre|fiebre|golpe|accidente|se (me )?(salio|cayo) (el |un )?diente entero|\burgen/.test(m)) return 'urgencia';
  if (/\b(3[89]|4[01])( \d)? (grados|de (temperatura|fiebre))|temperatura (de )?(3[89]|4[01])\b|\bpus\b|flemon|\bno (puedo|puede) (abrir|cerrar) la boca/.test(m)) return 'urgencia';
  if (/(diente|muela).{0,25}\b(por|en|de|con) (una |la )?(caida|choque|pelea)|\b(me cai|se cayo|choque|pelea)\b.{0,30}(diente|muela|boca)/.test(m)) return 'urgencia';
  if (/(dolor|duele|doliendo).{0,25}(fuerte|insoport|terrible|mucho|muchisimo|horrible|no aguanto|no doy mas)|(no aguanto|insoportable|mucho|muchisimo|fuerte|terrible).{0,20}(dolor|duele)|no (pude|puedo) dormir/.test(m)) return 'urgencia';
  return null;
}

// Lo que la persona NO puede ("el martes no puedo", "trabajo a la mañana") se separa de lo que pide.
const NIEGA = /\b(no (puedo|podria|quiero|llego|voy a poder|tengo tiempo|me (sirve|queda|viene|conviene|da))(?! (masticar|comer|dormir|morder|abrir|cerrar|tragar|respirar))|mejor no|imposible|ocupad[oa]|trabajo|curso|viajo|excepto|salvo|menos (el|la|los|las|a la)|es (muy|re|demasiado) (temprano|tarde)|(lunes|martes|miercoles|jueves|viernes|manana|tarde|hoy) no)\b/;
const SALE_DE_TRABAJAR = /(despues|salgo|saliendo|fuera) (del?|el) (mi )?trabajo/;
function separarNegado(texto) {
  const partes = String(texto || '').split(/[,;?!]|\.(?!\d)/).flatMap((x) => limpio(x)
    .split(/\bpero\b|\b(?<!\bno )(?=(?:tenes|tendras|hay|habra|prefiero|quiero|quisiera|busco|mejor(?! no))\b)|\by (?!.*\bno\b)(?=.*\b(?:si|puedo|me sirve|me queda)\b)/));
  const no = partes.filter((x) => NIEGA.test(x) && !SALE_DE_TRABAJAR.test(x));
  return { m: partes.filter((x) => !no.includes(x)).join(' ').replace(/\s+/g, ' ').trim(), no: no.join(' ') };
}
const DE_MANANA = /(a|por|de|en) la manana|manana temprano|temprano/g;
const DE_TARDE = /tarde|siesta|despues de(l)? (mediodia|trabajo|laburo)|salgo de trabajar/;
const diasDe = (m) => DIAS.flatMap((d, i) => (new RegExp(`\\b${quitarTildes(d)}s?\\b`).test(m) ? [i] : []));
const horaDicha = (r) => { if (!r) return 0; let h = Number(r[1]); if (h < 8) h += 12; return h * 60 + Number(r[2] || 0); };
// Fechas nombradas ("el 5", "15/1", "3 de febrero") → el próximo día con ese número, en ms.
function fechasDe(m, ahora) {
  const hoy = aMs(diaDe(ahora)), d = local(ahora);
  const re = new RegExp(`\\b(\\d{1,2})\\/(\\d{1,2})\\b|\\b(\\d{1,2}) de (${MESES.join('|')})\\b|\\b(?:el|al|del|dia) (\\d{1,2})\\b(?!\\s*(?:hs|horas|:|y media|de la (?:manana|tarde)))`, 'g');
  return [...m.matchAll(re)].flatMap((x) => {
    const dia = Number(x[1] || x[3] || x[5]), fijo = x[2] ? Number(x[2]) - 1 : x[4] ? MESES.indexOf(x[4]) : -1;
    // Si ese día ya pasó (o el mes no lo tiene), se busca el siguiente que sí.
    for (let k = 0; k < 13; k++) {
      const mes = fijo >= 0 ? fijo : d.getUTCMonth() + k, u = new Date(Date.UTC(d.getUTCFullYear() + (fijo >= 0 ? k : 0), mes, dia));
      if (u.getUTCDate() === dia && u.getUTCMonth() === mes % 12 && u.getTime() + ARG >= hoy) return [u.getTime() + ARG];
    }
    return [];
  });
}

// Preferencias escritas: "a la tarde", "un martes", "después del 10", "la semana que viene".
export function preferenciasDeTexto(texto, ahora) {
  const { m, no } = separarNegado(texto); const p = {};
  const sinManiana = m.replace(DE_MANANA, ' _am_ ');
  if (/_am_/.test(sinManiana)) p.franja = 'mañana';
  if (DE_TARDE.test(m) && !/mas tarde/.test(m)) p.franja = 'tarde';
  if (/\bmediodia\b/.test(m) && !p.franja) p.franja = 'tarde';
  const dias = diasDe(m); if (dias.length) p.dias = dias;
  const hoy = aMs(diaDe(ahora));
  const dow = (local(ahora).getUTCDay() + 6) % 7, lunes = hoy + (7 - dow) * DIA;
  if (/semana (que viene|proxima|siguiente)|proxima semana/.test(m)) p.desde = lunes;
  else if (/mes que viene|proximo mes/.test(m)) { const d = local(ahora); p.desde = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) + ARG; }
  else if (new RegExp(`\\b(?:para|en|a) (?:principios de |mediados de |fines de |fin de )?(${MESES.join('|')})\\b`).test(m) && !/\d/.test(m)) {
    const d = local(ahora); const mes = MESES.findIndex((x) => new RegExp(`\\b${x}\\b`).test(m));
    p.desde = Math.max(hoy, Date.UTC(d.getUTCFullYear() + (mes < d.getUTCMonth() ? 1 : 0), mes, /mediados/.test(m) ? 12 : /fin(es)? de/.test(m) ? 22 : 1) + ARG);
  }
  else if (/\bhoy\b/.test(m)) { p.desde = hoy; p.hasta = hoy + DIA; }
  else if (/pasado manana/.test(m)) { p.desde = hoy + 2 * DIA; p.hasta = hoy + 3 * DIA; }
  else if (/\bmanana\b/.test(sinManiana)) { p.desde = hoy + DIA; p.hasta = hoy + 2 * DIA; }
  else if (/esta semana/.test(m)) { p.desde = hoy; p.hasta = lunes; }
  const [f, f2] = fechasDe(m, ahora);
  if (f) {
    delete p.desde; delete p.hasta;
    if (/antes del/.test(m)) p.hasta = f;
    else if (/hasta el/.test(m)) p.hasta = f + DIA;
    else if (/semana del/.test(m)) { p.desde = Math.max(hoy, f - ((local(f).getUTCDay() + 6) % 7) * DIA); p.hasta = f + (7 - ((local(f).getUTCDay() + 6) % 7)) * DIA; }
    else { p.desde = f; if (!/despues del|desde el|a partir/.test(m)) p.hasta = (f2 > f ? f2 : f) + DIA; }
  }
  const h = horaDicha(m.match(/(?:despues de|a partir de|desde) las? (\d{1,2})(?::(\d{2}))?/)); if (h) p.minDesde = h;
  const a = horaDicha(m.match(/antes de las? (\d{1,2})(?::(\d{2}))?/)); if (a) p.minHasta = a;
  if (/mas adelante|mas lejos|otro dia|otra fecha/.test(m)) p.masAdelante = true;
  if (no) noPuede(p, no, ahora, hoy, lunes);
  return p;
}
// "No puedo a la mañana" es a la tarde; "no puedo antes de las 10" es desde las 10; "hoy no puedo" saca ese día.
function noPuede(p, no, ahora, hoy, lunes) {
  const sinM = no.replace(DE_MANANA, ' _am_ '), am = /_am_/.test(sinM), pm = DE_TARDE.test(no) && !/mas tarde/.test(no);
  const dias = diasDe(no), fechas = fechasDe(no, ahora);
  // "Los lunes a la mañana no puedo": se saca el día entero, así nunca se ofrece lo que dijo que no.
  if (dias.length && !fechas.length) p.diasNo = dias;
  else if (am !== pm && !p.franja && !fechas.length) p.franja = am ? 'tarde' : 'mañana';
  if (/semana (que viene|proxima|siguiente)|proxima semana/.test(no)) p.desde = Math.max(p.desde || 0, lunes + 7 * DIA);
  else if (/esta semana/.test(no)) p.desde = Math.max(p.desde || 0, lunes);
  else if (fechas.length && /antes del|hasta el/.test(no)) p.desde = Math.max(p.desde || 0, fechas[0] + (/hasta el/.test(no) ? DIA : 0));
  else {
    const fuera = [...fechas]; if (/\bhoy\b/.test(no)) fuera.push(hoy);
    if (/pasado manana/.test(no)) fuera.push(hoy + 2 * DIA); else if (/\bmanana\b/.test(sinM)) fuera.push(hoy + DIA);
    if (fuera.length) p.fechasNo = fuera.map(diaDe);
  }
  const de = horaDicha(no.match(/(?:antes de|hasta) las? (\d{1,2})(?::(\d{2}))?/)); if (de) p.minDesde = Math.max(p.minDesde || 0, de);
  const a = horaDicha(no.match(/(?:despues de|a partir de|desde) las? (\d{1,2})(?::(\d{2}))?/)); if (a) p.minHasta = a;
}

// ---------- Agenda ----------
// agenda: { turnos:[{ini,fin,tipo}], bloqueos:[{ini,fin}] } en ms.
export function prepararAgenda({ turnos = [], bloqueos = [], schedule, slotMinutes = 30, sobreMinutes = 15, feriados = [] }) {
  const porDia = new Map(); const sobreSemana = new Map();
  for (const t of turnos) {
    const d = diaDe(t.ini); if (!porDia.has(d)) porDia.set(d, { turnos: [], sobre: [] });
    if (t.tipo === 'sobreturno') { porDia.get(d).sobre.push(t); const s = semanaDe(t.ini); sobreSemana.set(s, (sobreSemana.get(s) || 0) + 1); }
    else porDia.get(d).turnos.push(t);
  }
  return { porDia, sobreSemana, bloqueos, schedule, slot: slotMinutes * MIN, sobre: sobreMinutes * MIN, feriados: new Set(feriados) };
}
const pisa = (l, a, b) => l.some((x) => x.ini < b && x.fin > a);

// Días en que el consultorio no abre nunca, aunque la agenda figure libre.
const CERRADOS = ['12-24', '12-25', '12-31', '01-01'];
// ¿Pidió puntualmente un día en que no se atiende (31/12, 1/1, un sábado)?
export function pidioDiaCerrado(p, schedule) {
  const uno = p.desde && p.hasta && p.hasta - p.desde <= DIA;
  if (uno) return CERRADOS.includes(diaDe(p.desde).slice(5)) || !(schedule[local(p.desde).getUTCDay()] || []).length;
  return Boolean(p.dias?.length) && p.dias.every((d) => !(schedule[d] || []).length);
}

function diaCerrado(ag, fecha, ahora) {
  const md = fecha.slice(5);
  if (CERRADOS.includes(md)) return true;
  const dados = ag.porDia.get(fecha)?.turnos.length || 0;
  if (!dados && ag.feriados.has(fecha)) return true;
  return !dados && aMs(fecha) - aMs(diaDe(ahora)) < REGLAS.diasCercanos * DIA;
}

function enFranja(def, dow, min) {
  if (!def.franja) return true;
  if (dow === 2 && def.franjaMartes && min >= def.franjaMartes[0] && min <= def.franjaMartes[1]) return true;
  return min >= def.franja[0] && min <= def.franja[1];
}

function cumplePrefs(p, ini) {
  const d = local(ini).getUTCDay(), m = minDe(ini);
  if (p.franja === 'mañana' && m >= 720) return false;
  if (p.franja === 'tarde' && m < 720) return false;
  if (p.dias?.length && !p.dias.includes(d)) return false;
  if (p.diasNo?.includes(d)) return false;
  if (p.fechasNo?.includes(diaDe(ini))) return false;
  if (p.desde && ini < p.desde) return false;
  if (p.hasta && ini >= p.hasta) return false;
  if (p.minDesde && m < p.minDesde) return false;
  if (p.minHasta && m >= p.minHasta) return false;
  return true;
}

// Todos los horarios que cumplen las reglas, por día.
export function horariosValidos(ag, { motivo, ahora, prefs = {}, desdeRegla = 0 }) {
  const def = MOTIVOS[motivo] || MOTIVOS.consulta;
  const minimo = ahora + REGLAS.avisoMin * MIN;
  const normales = [], sobres = [];
  for (let i = 0; i <= REGLAS.horizonteDias; i++) {
    const fecha = diaDe(aMs(diaDe(ahora)) + i * DIA + ARG);
    const dow = local(aMs(fecha)).getUTCDay();
    const rangos = ag.schedule[dow] || [];
    if (!rangos.length || diaCerrado(ag, fecha, ahora)) continue;
    const hoy = ag.porDia.get(fecha) || { turnos: [], sobre: [] };
    let libresDia = 0; const sobreDia = [];
    for (const [a, b] of rangos) {
      const ini0 = aMs(fecha, a), fin0 = aMs(fecha, b);
      for (let s = ini0; s + ag.slot <= fin0; s += ag.slot) {
        const e = s + ag.slot;
        const ocupado = pisa(hoy.turnos, s, e);
        if (pisa(ag.bloqueos, s, e)) continue;
        if (!ocupado) {
          if (s >= ahora) libresDia++;
          if (s < minimo || s < desdeRegla || !enFranja(def, dow, minDe(s)) || !cumplePrefs(prefs, s)) continue;
          // Pegado a otro turno (o al principio del horario): no deja huecos sueltos.
          const pegado = s === ini0 || pisa(hoy.turnos, s - ag.slot, s) || pisa(hoy.turnos, e, e + ag.slot);
          normales.push({ ini: s, fin: e, tipo: 'turno', pegado, fecha });
        } else if (def.sobre) {
          const m = s + ag.sobre; // :15 o :45
          const sigue = e >= fin0 || pisa(hoy.turnos, e, e + ag.slot);
          if (sigue && m >= minimo && m >= desdeRegla && !pisa(hoy.sobre, s, e) && !pisa(ag.bloqueos, m, m + ag.sobre) && cumplePrefs(prefs, m)) sobreDia.push({ ini: m, fin: m + ag.sobre, tipo: 'sobreturno', fecha });
        }
      }
    }
    // Sobreturno solo en un día completo y dentro de los topes que usa Ayelén.
    if (!libresDia && hoy.sobre.length < REGLAS.sobreDia && (ag.sobreSemana.get(semanaDe(aMs(fecha))) || 0) < REGLAS.sobreSemana) sobres.push(...sobreDia);
  }
  return { normales, sobres };
}

// Mejor horario de cada día: el primero que no deja un hueco suelto.
function mejorPorDia(lista) {
  const dias = new Map();
  for (const h of lista) { const v = dias.get(h.fecha); if (!v || (!v.pegado && h.pegado)) dias.set(h.fecha, h); }
  return [...dias.values()];
}

// Las 3 opciones: sobreturno antes (si adelanta), el primer turno, y otra alternativa distinta.
export function elegirOpciones(ag, { motivo, ahora, prefs = {}, desdeRegla = 0, vistas = [], cantidad = 3, sinSobre = false }) {
  const { normales, sobres } = horariosValidos(ag, { motivo, ahora, prefs, desdeRegla });
  const yaVista = new Set(vistas);
  const libres = normales.filter((h) => !yaVista.has(h.ini));
  const def = MOTIVOS[motivo] || MOTIVOS.consulta;
  const out = [];
  const dias = mejorPorDia(libres);
  const primero = dias[0];
  const sobre = sinSobre ? null : sobres.find((h) => !yaVista.has(h.ini));
  if (sobre) {
    const minAdelanto = (def.urgente ? REGLAS.adelantoSobreDolorDias : REGLAS.adelantoSobreDias) * DIA;
    if (!primero || aMs(primero.fecha) - aMs(sobre.fecha) >= minAdelanto) out.push(sobre);
  }
  if (primero) out.push(primero);
  const esTarde = (h) => minDe(h.ini) >= 720;
  const resto = dias.slice(1);
  if (primero && out.length < cantidad) {
    // Otra franja del día (mañana/tarde) para que haya de dónde elegir, sin irse más de 10 días.
    const distinta = [...libres].filter((h) => h.fecha !== primero.fecha && h.pegado && esTarde(h) !== esTarde(primero) && h.ini - primero.ini < 10 * DIA)[0];
    if (distinta) out.push(distinta);
  }
  for (const h of resto) { if (out.length >= cantidad) break; if (!out.some((o) => o.fecha === h.fecha)) out.push(h); }
  for (const h of libres) { if (out.length >= cantidad) break; if (!out.some((o) => o.ini === h.ini)) out.push(h); }
  return out.sort((a, b) => a.ini - b.ini).map(({ ini, fin, tipo }) => ({ ini, fin, tipo }));
}

export function sigueValido(ag, { motivo, ahora, desdeRegla = 0 }, elegido) {
  const { normales, sobres } = horariosValidos(ag, { motivo, ahora, desdeRegla });
  return (elegido.tipo === 'sobreturno' ? sobres : normales).some((h) => h.ini === elegido.ini && h.fin === elegido.fin);
}

// ---------- Historia del paciente ----------
// turnos: [{ini, motivo, id, tipo, codigo}] del mismo DNI.
export function resumirHistoria(turnos, ahora) {
  const pasados = turnos.filter((t) => t.ini < ahora).sort((a, b) => b.ini - a.ini);
  const futuros = turnos.filter((t) => t.ini >= ahora).sort((a, b) => a.ini - b.ini);
  const grupos = pasados.map((t) => ({ g: grupoDeAgenda(t.motivo), ini: t.ini }));
  const reciente = (g, dias) => grupos.some((x) => (Array.isArray(g) ? g : [g]).includes(x.g) && ahora - x.ini < dias * DIA);
  const ultimoAjuste = Math.max(0, ...turnos.filter((t) => ['ajuste', 'armado'].includes(grupoDeAgenda(t.motivo))).map((t) => t.ini));
  return {
    ultimo: grupos.find((x) => x.g)?.g || null, vino: pasados.length > 0,
    ortodoncia: reciente(['ajuste', 'armado', 'bracket'], 365), ultimoAjuste,
    consulta: reciente(['consulta', 'control', 'dolor'], 365), grupos: [...new Set(grupos.filter((x) => ahora - x.ini < 365 * DIA).map((x) => x.g).filter(Boolean))],
    futuros,
  };
}

// ¿Hace falta preguntar si ya tuvo la consulta? null = puede sacar directo.
export function faltaPrevia(motivo, h) {
  const tipo = MOTIVOS[motivo]?.previa;
  if (!tipo) return null;
  if (tipo === 'ortodoncia') return h?.ortodoncia ? null : 'ortodoncia';
  return h?.consulta || h?.grupos?.includes(motivo) ? null : 'consulta';
}

export function desdePorMotivo(motivo, h) {
  if (motivo === 'ajuste' && h?.ultimoAjuste) return aMs(diaDe(h.ultimoAjuste)) + REGLAS.ajusteIdealDias * DIA;
  return 0;
}
export const minimoPorMotivo = (motivo, h) => (motivo === 'ajuste' && h?.ultimoAjuste ? aMs(diaDe(h.ultimoAjuste)) + REGLAS.ajusteMinDias * DIA : 0);

// ---------- Horario de atención ----------
export function estadoConsultorio(schedule, ag, ahora) {
  const fecha = diaDe(ahora); const min = minDe(ahora);
  const cerradoTodo = ag ? diaCerrado(ag, fecha, ahora) || ag.bloqueos.some((b) => b.ini <= ahora && b.fin > ahora) : CERRADOS.includes(fecha.slice(5));
  const m = (h) => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
  const t = cerradoTodo ? null : (schedule[local(ahora).getUTCDay()] || []).find(([a, b]) => min >= m(a) && min < m(b));
  return { abierto: Boolean(t), hasta: t?.[1] || null };
}
export { diaCerrado }; // lo usa el horario de Lucía
