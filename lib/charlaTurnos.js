// La conversación para sacar turno, paso a paso. Un solo motor con dos caras:
//  - voz 'guia': la página /turnos (chat guiado con botones).
//  - voz 'lucia': Lucía, que conversa libre y habla como se habla en la recepción.
// No usa red: recibe `deps` (agenda, pacientes, crear turno, interpretar). El estado va y vuelve
// cifrado (lib/turnosOnline.js), así el navegador no puede leerlo ni cambiarlo.
import {
  REGLAS, MOTIVOS, DIA, MIN, limpio, motivoDeTexto, urgenciaDeTexto, preferenciasDeTexto, elegirOpciones, sigueValido,
  resumirHistoria, faltaPrevia, desdePorMotivo, minimoPorMotivo, textoTurno, textoFecha, horaDe, diaDe, estadoConsultorio, pidioDiaCerrado, local, aMs,
} from './motorTurnos.js';
import { tokensNombre, esExtensionDeNombre, sinNotas } from './identidadTurno.js';
import { mismoNombre } from './reconocerPaciente.js';
import { formatearDniConPuntos } from './dni.js';

const digitos = (s) => String(s || '').replace(/\D/g, '');
// Como escribe la gente de verdad: "sisi", "siii", "yess", "sip", "ajá", "nono", "nah".
const SI = /^((s+i+)+p?|s|se+p|y+e+s+|yep|aja+|afirmativo|dale+|ok(is|ey|ay)?|okk+|bueno+|perfect[oa]|correcto|exact[oa](mente)?|clar[oa]|obvi[oa]|segur[oa]|ya|tal cual|soy (yo|esa|ese|el|ella)|asi es|eso( es)?|es[ae] (soy|misma?)|genial|de una|joya|esta(n)? (todo )?(bien|ok|perfecto)|todo (bien|ok|perfecto|correcto)|por (favor|supuesto)|de acuerdo|confirmo)\b/;
const NO = /^((n+o+)+p?|nah?|nop+|para nada|todavia( no)?|aun no|negativo|nunca|ninguna?)\b/;
export const esSi = (t) => SI.test(limpio(t)) || /^\s*(👍|👌|✅|🙌|💯)/u.test(String(t));
export const esNo = (t) => NO.test(limpio(t)) || /^\s*(👎|❌)/u.test(String(t));

export function mismoTelefono(a, b) {
  const x = digitos(a), y = digitos(b);
  return x.length >= 6 && y.length >= 6 && x.slice(-6) === y.slice(-6);
}
// Para releerlo en voz alta: "3442 12-3456", "343 412-3456", "11 2345-6789".
const DE_TRES = /^(2(20|21|23|30|36|37|49|60|61|63|64|66|80|91|92|94|97|98|99)|3(36|41|42|43|45|48|51|53|58|62|64|70|76|79|80|81|83|85|87|88))/;
export const telParaLeer = (t) => (/^11/.test(t) ? t.replace(/^(\d{2})(\d{4})(\d{4})$/, '$1 $2-$3') : DE_TRES.test(t) ? t.replace(/^(\d{3})(\d{3})(\d{4})$/, '$1 $2-$3') : t.replace(/^(\d{4})(\d{2})(\d{4})$/, '$1 $2-$3'));
// El celular guardado, si está completo: corrige la característica mal escrita cuando el resto coincide.
const telCompleto = (t) => { const d = digitos(t).replace(/^549/, ''); return d.length === 10 && /^(11|2|3)/.test(d) ? d : ''; };
// Como lo escribe la gente (0, 15, +54 9, solo el número local) → 10 dígitos, o '' si no es un celular.
export function normalizarCelular(t) {
  let d = digitos(t).replace(/^0+/, '');
  if (d.startsWith('549')) d = d.slice(3); else if (d.startsWith('54') && d.length >= 12) d = d.slice(2);
  d = d.replace(/^(\d{2,4})15(\d{6,8})$/, (m, a, b) => (a.length + b.length === 10 ? a + b : m));
  if (d.length === 6 || (d.length === 8 && d.startsWith('15'))) d = `3442${d.slice(-6)}`; // número local de Concepción
  return d.length === 10 && /^(11|2|3)/.test(d) ? d : '';
}
const limpiarNombre = (x) => titulo(String(x || '').replace(/^\s*(soy|me llamo|mi nombre es|se llama|es|mi apellido es)\s+/i, '').replace(/[^\p{L}\s'.-]/gu, ' ').replace(/\s+/g, ' ')).slice(0, 60);
const titulo = (s) => String(s || '').trim().toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());

// Lo único que puede acompañar a un día u hora para tomarlo como elección. Con cualquier otra palabra
// ("el miércoles trabajo", "a las 9 no llego", "cuánto sale el lunes") no se elige nada.
const PARA_ELEGIR = new Set(`a al el la las lo los de del dia dias en para por con que y e un una es este esta ese esa eso me mi yo hs h hora horas media punto opcion turno turnito sobreturno horario
  1 2 3 uno dos tres primero primera primer segundo segunda tercero tercera tercer ultimo ultima si sii dale ok oki okey bueno buenisimo perfecto genial listo joya claro barbaro excelente entonces hola
  sirve queda quedo bien va viene vendria gustaria gusta prefiero quiero quisiera elijo elegi tomo agenda agendame agendamelo agendalo reserva reservame reservalo anota anotame anotalo dame pasame poneme puedo puede ser seria
  favor porfa porfavor porfis gracias muchas tarde manana lunes martes miercoles jueves viernes enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre`.split(/\s+/));
const soloElige = (t) => limpio(t).split(' ').every((x) => !x || PARA_ELEGIR.has(x) || /^\d{1,2}(:\d{2})?(hs|h)?$/.test(x));

// "el segundo", "la del martes", "a las 10", "el sobreturno" → índice de la opción, o -1.
export function eleccionDeTexto(texto, opciones) {
  const crudo = String(texto || ''); const m = limpio(texto);
  if (!opciones?.length || !m) return -1;
  if (/\?/.test(crudo) || /\b(tenes|tendras|habra|hay|otro|otra|otros|ninguno|ninguna|no puedo|no me|mejor)\b/.test(m) || esNo(texto)) return -1;
  if (!soloElige(texto)) return -1;
  const orden = [/\b(1|uno|primer[oa]?|1ra|1ro)\b/, /\b(2|dos|segund[oa]|2da|2do)\b/, /\b(3|tres|tercer[oa]?|3ra|3ro|ultim[oa])\b/];
  if (/^(el |la |opcion |numero |la opcion |el numero )*(1|2|3|uno|dos|tres|primer[oa]?|segund[oa]|tercer[oa]?|ultim[oa])( (opcion|turno|esta bien|me sirve|porfa|por favor|dale|gracias))*$/.test(m)) {
    // "el 2" es el día 2 si se ofreció ese día, no la segunda opción.
    const nro = m.match(/^el (\d)\b/), delDia = nro ? opciones.flatMap((o, k) => (local(o.ini).getUTCDate() === Number(nro[1]) ? [k] : [])) : [];
    if (delDia.length) return delDia.length === 1 ? delDia[0] : -1;
    const i = /ultim/.test(m) ? opciones.length - 1 : orden.findIndex((r) => r.test(m));
    return i < opciones.length ? i : -1;
  }
  let c = opciones.map((o, i) => ({ ...o, i }));
  let pista = false;
  const filtrar = (f) => { const n = c.filter(f); pista = true; c = n; };
  const dias = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
  const dow = dias.findIndex((d) => new RegExp(`\\b${d}\\b`).test(m));
  if (dow >= 0) filtrar((o) => local(o.ini).getUTCDay() === dow);
  const h = m.match(/\b(?:a )?las? (\d{1,2})(?::(\d{2})| y media)?/) || m.match(/\b(\d{1,2}):(\d{2})\b/) || m.match(/\b(\d{1,2}) ?(?:de la (?:tarde|manana)|hs)\b/);
  if (h) { const mm = / y media/.test(h[0]) ? '30' : h[2]; filtrar((o) => { const [hh, x] = horaDe(o.ini).split(':'); const n = Number(h[1]); return (Number(hh) === n || Number(hh) === n + 12) && (!mm || x === mm); }); }
  const dia = m.match(/\b(?:el|del|dia|(?:lunes|martes|miercoles|jueves|viernes)) (\d{1,2})\b/);
  if (dia) filtrar((o) => local(o.ini).getUTCDate() === Number(dia[1]));
  if (/sobreturno/.test(m)) filtrar((o) => o.tipo === 'sobreturno');
  // "El lunes a la tarde" no es el lunes a las 9; "mañana" sola es una fecha y no una franja.
  if (pista && /\btarde\b/.test(m)) c = c.filter((o) => horaDe(o.ini) >= '12:00');
  if (pista && /\bla manana\b/.test(m)) c = c.filter((o) => horaDe(o.ini) < '12:00');
  if (/\bmanana\b/.test(m.replace(/\bla manana\b/g, ''))) return -1;
  if (pista) return c.length === 1 ? c[0].i : -1;
  if (opciones.length === 1 && (esSi(texto) || /\b(ese|esa|me sirve|me queda bien|agendame|agendalo)\b/.test(m))) return 0;
  return -1;
}

const NUEVO = () => ({ v: 1, paso: 'inicio', nuevo: false, otro: false, revisar: [], prefs: {}, vistas: [] });
// Desde la cuenta del paciente ya se sabe quién es: no se piden DNI, celular ni nombre.
export const estadoDeCuenta = ({ nombre, dni, tel, fichaId = '', otro = false, verificada = true, sugerido = null }) => ({ ...NUEVO(), paso: 'cuenta', cuenta: true, sugerido, ...(sugerido?.elegido ? { motivo: sugerido.motivo } : {}), nombre, dni, tel, fichaId: verificada ? fichaId : '', otro, nivel: verificada ? 'tel' : 'declarado', revisar: verificada ? [] : ['cuenta'] });
const FRASES = {
  guia: {
    hola: ['¡Hola! Sacá tu turno acá, son dos minutos.', '¿Para quién es?'],
    dni: (s) => (s.otro ? 'Pasame el DNI de la persona que se va a atender.' : 'Decime tu DNI.'),
    dniMal: 'Ese DNI no parece completo. Son 7 u 8 números.',
    tel: (s) => (s.otro ? '¿A qué celular te escribimos si pasa algo con el turno?' : '¿Y tu celular?'),
    telMal: 'Revisá el celular: poné la característica y el número, sin 0 ni 15. Por ejemplo 3442 123456.',
    sos: (s, n) => (s.otro ? `¿El turno es para ${n}?` : `¿Sos ${n}?`),
    nombre: (s) => (s.otro ? '¿Cómo se llama?' : '¿Cómo te llamás?'),
    nombreMal: 'Necesito nombre y apellido, por favor.',
    dniOk: (s) => `Una última cosa: ¿está bien ${s.otro ? 'el' : 'tu'} DNI? Me pasaste ${formatearDniConPuntos(s.dni)}.`,
    telOk: () => `Es para avisarte si pasa algo con el turno. ¿Está bien este celular?`,
    datosOk: () => 'Antes de seguir, revisá que no haya ningún número mal. ¿Están bien estos datos?',
    corregir: () => '¿Qué dato corregimos?',
    motivo: (s, n) => `${n ? `Listo, ${n}. ` : ''}¿Qué necesit${s.otro ? 'a' : 'ás'}? Tocá una opción o contame con tus palabras.`,
    motivoOtra: 'Contame un poquito más, así te busco el turno justo.',
    previa: (s) => (s.pregunta === 'ortodoncia' ? '¿Ya tenés la ortodoncia puesta en este consultorio?' : `Para ${MOTIVOS[s.motivo].texto}, primero Franco te tiene que ver en una consulta. ¿Ya la tuviste?`),
    aConsulta: 'Entonces empezamos por una consulta, así Franco te revisa y te dice cómo seguir.',
    opciones: 'Estos son los turnos que te puedo dar. Tocá el que prefieras:',
    masOpciones: 'Mirá, también tengo estos:',
    prefNo: 'Con eso no me queda ninguno, pero te puedo dar estos:',
    cerca: (f) => `Te busqué lugar a partir del ${f}.`,
    ajuste: (f) => `El ajuste se hace cada 4 semanas, así que te busqué a partir del ${f}.`,
    noEntendi: 'No te entendí bien. Tocá uno de los horarios, o decime qué día o a qué hora te queda mejor.',
    confirmar: (t) => `¿Te agendo el ${t}?`,
    cual: 'Dale. ¿Cuál preferís?',
    noSeAtiende: 'Ese día no se atiende. Te puedo dar estos:',
    ocupado: 'Uy, justo se ocupó ese horario. Tengo estos:',
    listo: '¡Listo, ya tenés tu turno!',
    sinTurnos: 'No me quedan turnos para ofrecerte por acá. Escribile a Ayelén y te busca un lugar.',
    tope: 'Ya hay varios turnos pendientes con ese DNI. Para sumar otro, coordinalo con Ayelén.',
    error: 'No pude consultar la agenda en este momento. Escribile a Ayelén por WhatsApp y te da el turno.',
  },
  lucia: {
    dni: (s) => (s.otro ? 'Dale. Decime el DNI de la persona que se atiende, así lo agendo' : 'Dale. Decime tu DNI así te agendo'),
    dniMal: 'Me parece que falta algún número del DNI. Me lo pasás de nuevo?',
    tel: () => 'Perfecto. Y un celular para avisarte cualquier cosa?',
    telMal: 'Me lo pasás con la característica? Por ejemplo 3442 123456',
    sos: (s, n) => (s.otro ? `Es para ${n}?` : `Sos ${n}?`),
    nombre: (s) => (s.otro ? 'Me decís el nombre? El apellido te lo pido después' : 'Me decís tu nombre? El apellido te lo pido después'),
    apellido: () => 'Y el apellido?',
    nombreMal: 'Perdón, no te entendí. Me lo escribís de nuevo?',
    dniOk: (s) => `Me confirmás que el DNI es ${formatearDniConPuntos(s.dni)}?`,
    telOk: (s) => `Te anoto el ${telParaLeer(s.tel)} para avisarte cualquier cosa. Está bien?`,
    datosOk: (s) => `Te leo los datos así no nos equivocamos:\n${s.apellido ? `Nombre ${s.pila}\nApellido ${s.apellido}` : s.nombre}\nDNI ${formatearDniConPuntos(s.dni)}\nCelular ${telParaLeer(s.tel)}\n\nEstá todo bien?`,
    corregir: () => 'Dale, qué corrijo? El DNI, el celular o el nombre?',
    motivo: () => 'Dale! Contame qué necesitás así te busco un turno',
    motivoOtra: 'Contame un poquito más, es para una consulta, un arreglo, un ajuste de ortodoncia?',
    previa: (s) => (s.pregunta === 'ortodoncia' ? 'La ortodoncia la tenés puesta acá, con Franco?' : 'Para eso primero te tiene que ver Franco en una consulta. Ya la tuviste?'),
    aConsulta: 'Dale, entonces te agendo primero una consulta así te ve Franco',
    opciones: 'Mirá, tengo turno para:', masOpciones: 'También tengo:',
    prefNo: 'Con eso no me queda nada, pero te puedo dar:',
    cerca: (f) => `Te busco a partir del ${f}.`,
    ajuste: (f) => `Los ajustes son cada 4 semanas, te busco a partir del ${f}.`,
    noEntendi: 'Cuál te queda mejor? Si no te sirve ninguno decime qué día podés',
    confirmar: (t) => `Te agendo el ${t}?`,
    cual: 'Dale, te paso de nuevo los que tengo:',
    noSeAtiende: 'Ese día no se atiende, pero te puedo dar:',
    ocupado: 'Uy, justo se ocupó ese turno. Tengo:',
    listo: 'Perfecto, ya te agendé!',
    sinTurnos: 'Por acá no me quedan turnos. Escribile a Ayelén y te busca un lugar',
    tope: 'Ya tenés varios turnos agendados. Para sumar otro escribile a Ayelén',
    error: 'No puedo ver la agenda en este momento. Escribile a Ayelén y te da el turno',
  },
};
const CHIPS = { ajuste: 'Ajuste de ortodoncia', consulta: 'Consulta', arreglo: 'Arreglo', limpieza: 'Limpieza', control: 'Control', dolor: 'Me duele algo', bracket: 'Se me despegó un bracket', extraccion: 'Extracción', conducto: 'Conducto', implante: 'Implante', corona: 'Corona', armado: 'Ponerme ortodoncia' };

export async function charlar({ estado, valor = '', texto = '', nombre = '', apellido = '', voz = 'guia', deps }) {
  const F = FRASES[voz]; const ahora = deps.ahora;
  const s = estado && estado.v === 1 ? structuredClone(estado) : NUEVO();
  const r = { mensajes: [], botones: [], pide: null, enlaces: [], opciones: null, turno: null };
  const di = (...m) => r.mensajes.push(...m.filter(Boolean));
  const fin = () => { r.estado = s; return r; };
  const T = String(texto || '').slice(0, 400);

  const preguntarDni = () => { s.paso = 'dni'; di(F.dni(s)); r.pide = 'dni'; r.privado = true; };
  const preguntarTel = () => { s.paso = 'tel'; di(F.tel(s)); r.pide = 'tel'; };
  const preguntarNombre = () => { s.paso = 'nombre'; di(F.nombre(s)); r.pide = 'nombre'; };
  const aWhatsApp = (frase) => { s.paso = 'fin'; di(frase); r.enlaces.push('whatsapp'); return fin(); };

  const avisarUrgencia = async (u) => {
    if (!u || s.urgAvisada) return;
    s.urgAvisada = true; const desde = r.mensajes.length;
    if (u === 'guardia') { di('Si te cuesta respirar o tragar, andá ya a una guardia médica.'); }
    const { abierto } = estadoConsultorio(deps.schedule, await deps.agenda().catch(() => null), ahora);
    if (abierto) { di(voz === 'lucia' ? 'Escribile ahora a Ayelén así te ven lo antes posible.' : 'Si es urgente, escribile ahora a Ayelén: están atendiendo y te ven lo antes posible.'); r.enlaces.push('whatsapp'); }
    else { di(voz === 'lucia' ? 'Ahora el consultorio está cerrado, escribile directamente a Fran.' : 'Si es urgente, ahora el consultorio está cerrado: escribile directamente a Franco.'); r.enlaces.push('urgencias'); }
    r.urgencia = r.mensajes.slice(desde);
  };

  // Decide qué falta y avanza hasta la próxima pregunta.
  async function seguir() {
    if (!s.motivo) {
      if (voz === 'guia' && !s.listoId) { preguntarDni(); return fin(); }
      return pedirMotivo();
    }
    // Lucía ofrece el horario directo, como Ayelén, salvo que haga falta mirar la historia.
    const necesita = Boolean(MOTIVOS[s.motivo].previa);
    if (!s.listoId && (voz === 'guia' || necesita || s.elegido)) { preguntarDni(); return fin(); }
    if (s.listoId && s.hist.futuros >= REGLAS.maxPendientes) return aWhatsApp(F.tope);
    const falta = s.listoId && !s.previaOk ? faltaPrevia(s.motivo, s.hist) : null;
    if (falta) {
      if (s.nuevo && !s.hist.vino) return convertirEnConsulta();
      s.paso = 'previa'; s.pregunta = falta; di(F.previa(s));
      r.botones = [{ v: 'si', t: falta === 'ortodoncia' ? 'Sí, acá' : 'Sí, ya la tuve' }, { v: 'no', t: 'Todavía no' }];
      return fin();
    }
    if (s.elegido) return agendar();
    return ofrecer(F.opciones);
  }

  function pedirMotivo() {
    s.paso = 'motivo';
    di(F.motivo(s, voz === 'guia' && !s.otro ? (s.nombre || '').split(' ')[0] : ''));
    const h = s.hist || {}; const lista = [];
    if (h.ortodoncia) lista.push('ajuste', 'bracket');
    lista.push('consulta', 'arreglo', 'limpieza', 'dolor');
    if (h.vino) lista.push('control');
    if (!h.ortodoncia && !s.nuevo) lista.push('ajuste');
    lista.push('extraccion', 'conducto', 'armado', 'implante', 'corona');
    if (voz === 'guia') r.botones = lista.map((v) => ({ v, t: CHIPS[v] }));
    r.pide = 'motivo';
    return fin();
  }

  function convertirEnConsulta() {
    s.detalle = [MOTIVOS[s.motivo].agenda, s.detalle].filter(Boolean).join(' · ');
    s.motivo = 'consulta'; s.elegido = null; di(F.aConsulta);
    return seguir();
  }

  async function ofrecer(frase) {
    const ag = await deps.agenda();
    const ideal = desdePorMotivo(s.motivo, s.hist);
    const min = minimoPorMotivo(s.motivo, s.hist);
    const conPrefs = Object.keys(s.prefs).length > 0;
    // Si pide una fecha puntual, alcanza con el mínimo; si no, se respeta el intervalo ideal.
    // Viene con una fecha (la que le dijo Lucía o la del control): se busca desde ese día, salvo que pida otra o sea urgente.
    const g = s.sugerido, pidio = s.prefs.desde || s.prefs.hasta;
    const cerca = g && !pidio && !MOTIVOS[s.motivo].urgente && (!g.motivo || g.motivo === s.motivo) ? Math.max(aMs(g.desde), min) : 0;
    const desde = cerca > ahora ? cerca : pidio ? min : ideal;
    if (cerca > ahora && !s.avisoAjuste) { s.avisoAjuste = true; di(F.cerca(textoFecha(cerca, ahora))); }
    if (ideal > ahora && !s.avisoAjuste) { s.avisoAjuste = true; di(F.ajuste(textoFecha(desde || ideal, ahora))); }
    const base = { motivo: s.motivo, ahora, desdeRegla: desde };
    let ops = elegirOpciones(ag, { ...base, prefs: s.prefs, vistas: s.vistas });
    // Desde esa fecha no queda nada: se olvida y se ofrece lo que haya.
    if (!ops.length && cerca > ahora) { s.sugerido = null; base.desdeRegla = ideal; ops = elegirOpciones(ag, { ...base, prefs: s.prefs, vistas: s.vistas }); if (ops.length) frase = F.prefNo; }
    if (!ops.length && conPrefs) {
      const { hasta, ...sinTope } = s.prefs;
      ops = hasta ? elegirOpciones(ag, { ...base, prefs: { ...sinTope, dias: undefined }, vistas: s.vistas }) : [];
      if (!ops.length) ops = elegirOpciones(ag, { ...base, vistas: s.vistas });
      if (ops.length) frase = F.prefNo;
      // 31/12, 1/1 o un sábado: se dice por qué, en vez de "no me queda ninguno".
      if (ops.length && pidioDiaCerrado(s.prefs, deps.schedule)) { frase = F.noSeAtiende; s.prefs = {}; }
    }
    if (!ops.length && s.vistas.length) { s.vistas = []; s.prefs = {}; ops = elegirOpciones(ag, base); }
    if (!ops.length) return aWhatsApp(F.sinTurnos);
    s.opciones = ops; s.vistas = [...new Set([...s.vistas, ...ops.map((o) => o.ini)])].slice(-30);
    return mostrar(frase);
  }
  function mostrar(frase) {
    const ops = s.opciones;
    s.paso = 'opciones'; r.opciones = ops; r.pide = 'opcion';
    if (voz === 'lucia') {
      const l = ops.map((o) => `• ${textoTurno(o.ini, ahora)}hs${o.tipo === 'sobreturno' ? ' (sobreturno, puede que esperes un ratito)' : ''}`);
      di(`${frase}\n\n${l.join('\n')}\n\n${ops.length > 1 ? 'Cuál te queda mejor?' : 'Te sirve?'}`);
    } else {
      di(frase);
      r.botones = [{ v: 'manana', t: 'Más a la mañana' }, { v: 'tarde', t: 'Más a la tarde' }, { v: 'otros', t: 'Otros días' }];
    }
    return fin();
  }

  // Si eligió escribiendo, se confirma antes: un "sí" o el botón. Tocar el horario no pregunta nada.
  function confirmar(o) {
    s.paso = 'confirmar'; s.porConfirmar = o; di(F.confirmar(textoTurno(o.ini, ahora).replace(/^(hoy|mañana) /, '')));
    r.pide = 'opcion'; r.botones = [{ v: 'si', t: 'Sí, agendalo' }, { v: 'no', t: 'No, ver los horarios' }];
    return fin();
  }

  async function agendar() {
    const ag = await deps.agenda({ fresca: true });
    const min = minimoPorMotivo(s.motivo, s.hist);
    // Si se cortó la conexión después de guardar, el reintento encuentra ocupado SU propio turno: es el mismo, no otro.
    const valido = sigueValido(ag, { motivo: s.motivo, ahora, desdeRegla: min }, s.elegido);
    const suyos = await deps.turnosDe(s.dni);
    const propio = valido ? null : suyos.find((t) => t.ini === s.elegido.ini && t.nombre && tokensNombre(t.nombre) === tokensNombre(s.nombre));
    if (!valido && !propio) {
      s.elegido = null;
      if (min > ahora && !s.avisoAjuste) return ofrecer(F.opciones);
      return ofrecer(F.ocupado);
    }
    // El tope se vuelve a contar acá: el estado puede ser de antes de sacar otros. Con el DNI en duda, solo los de su nombre.
    const enDuda = s.revisar.some((x) => x === 'dni' || x === 'cuenta');
    if (!propio && suyos.filter((t) => t.ini >= ahora && (!enDuda || tokensNombre(t.nombre || '') === tokensNombre(s.nombre))).length >= REGLAS.maxPendientes) return aWhatsApp(F.tope);
    const c = propio ? { ok: true, codigo: propio.codigo } : await deps.crear({
      ini: s.elegido.ini, fin: s.elegido.fin, tipo: s.elegido.tipo, motivo: MOTIVOS[s.motivo].agenda, detalle: s.detalle || '',
      nombre: s.nombre, pila: s.apellido ? s.pila : '', apellido: s.apellido || '', dni: s.dni, dniEscrito: s.dniEscrito || '', tel: s.tel, nuevo: s.nuevo && !s.fichaId, revisar: s.revisar, parecidoA: s.parecidoA || '', voz, cuenta: Boolean(s.cuenta),
    });
    if (!c.ok) {
      if (c.ocupado) { s.elegido = null; return ofrecer(F.ocupado); }
      return aWhatsApp(F.error);
    }
    s.paso = 'listo';
    const e = s.elegido;
    r.turno = { ini: e.ini, fin: e.fin, tipo: e.tipo, fecha: diaDe(e.ini), hora: horaDe(e.ini), texto: textoTurno(e.ini, ahora), motivo: MOTIVOS[s.motivo].agenda, nombre: s.nombre, codigo: c.codigo, prueba: !!c.prueba, datos: c.datos || '', ...(s.otro ? { otro: true } : {}) };
    di(voz === 'lucia' ? `${F.listo}\n${textoTurno(e.ini, ahora)}hs, ${s.nombre}.${e.tipo === 'sobreturno' ? ' Es un sobreturno, así que puede que esperes un ratito.' : ''}\nEstamos en Ameghino 410. Nos vemos!!!` : F.listo);
    return fin();
  }

  // Relectura: solo cuando no hay con qué comparar o el celular no es el que se conoce. Nunca se dice cuál se esperaba.
  const FILA = { nombre: (s1) => ['Nombre', s1.apellido ? s1.pila : s1.nombre], apellido: (s1) => ['Apellido', s1.apellido], dni: (s1) => ['DNI', formatearDniConPuntos(s1.dni)], tel: (s1) => ['Celular', telParaLeer(s1.tel)] };
  function releer(paso) {
    s.paso = paso; di(F[paso](s)); r.privado = true;
    r.datos = (paso === 'telOk' ? ['tel'] : ['nombre', ...(s.apellido ? ['apellido'] : []), 'dni', 'tel']).map((c) => { const [k, v] = FILA[c](s); return { c, k, v }; });
    r.botones = [{ v: 'si', t: paso === 'telOk' ? 'Sí, está bien' : 'Sí, está todo bien' }, { v: paso === 'telOk' ? 'tel' : 'no', t: 'Corregir' }];
    return fin();
  }
  const huella = () => `${s.dni}|${s.tel}|${s.nombre}`;
  // Qué dato quiere cambiar, con sus palabras o escribiendo directamente el número nuevo.
  function corregir(v) {
    const m = limpio(T), n = digitos(T);
    const que = v === 'apellido' ? 'nombre' : ['dni', 'tel', 'nombre'].includes(v) ? v : n.length >= 7 && n.length <= 8 ? 'dni' : n.length >= 10 ? 'tel' : /\b(dni|documento)\b/.test(m) ? 'dni' : /\b(cel\w*|tel\w*|numero)\b/.test(m) ? 'tel' : /\b(nombre|apellido)\b/.test(m) ? 'nombre' : '';
    if (que && !v && n.length >= 7) { s.paso = que; return 'seguir'; }
    if (que === 'dni') preguntarDni(); else if (que === 'tel') preguntarTel(); else if (que === 'nombre') { s.nombre = ''; s.pila = ''; s.apellido = ''; preguntarNombre(); }
    else { s.paso = 'corregir'; di(F.corregir(s)); r.botones = [{ v: 'dni', t: 'El DNI' }, { v: 'tel', t: 'El celular' }, { v: 'nombre', t: 'El nombre' }]; }
    return fin();
  }

  async function identificar() {
    const p = await deps.paciente(s.dni);
    if (!s.nombre && p && p.nombre && p.telefonos.some((t) => mismoTelefono(t, s.tel))) {
      s.paso = 'sos'; s.candidato = { nombre: p.nombre, fichaId: p.fichaId || '', tel: telCompleto(p.telefonos.find((t) => mismoTelefono(t, s.tel))) };
      di(F.sos(s, sinNotas(p.nombre))); r.botones = [{ v: 'si', t: 'Sí' }, { v: 'no', t: 'No' }]; r.privado = true;
      return fin();
    }
    if (!s.nombre) { preguntarNombre(); return fin(); }
    const igual = p && p.nombre && (esExtensionDeNombre(s.nombre, p.nombre) || esExtensionDeNombre(p.nombre, s.nombre) || mismoNombre(s.nombre, p.nombre, 'cuidado'));
    if (igual) {
      const suyo = p.telefonos.find((t) => mismoTelefono(t, s.tel));
      // El DNI y el nombre coinciden pero el celular no: puede ser nuevo o estar mal escrito.
      if (!suyo && s.telConfirmado !== s.tel) return releer('telOk');
      if (suyo) s.tel = telCompleto(suyo) || s.tel; else s.revisar.push('cel');
      s.fichaId = p.fichaId || ''; s.nivel = suyo ? 'tel' : 'nombre'; return identificado();
    }
    // El nombre es de otra ficha, o el DNI es de otra persona: se pide revisar, sin decir por qué.
    // Con ese DNI no hay nadie: se busca por todos los medios (lib/reconocerPaciente.js) antes de darlo por nuevo.
    const conocido = await deps.buscarConocido({ nombre: s.nombre, dni: s.dni, tel: s.tel });
    if (conocido?.seguro && !p?.nombre) { s.fichaId = conocido.fichaId; s.nivel = 'nombre'; return identificado(); }
    const chocan = Boolean(p?.nombre) || Boolean(conocido);
    if (chocan && s.dniConfirmado !== s.dni) {
      s.paso = 'dniOk'; di(F.dniOk(s)); r.privado = true;
      r.botones = [{ v: 'si', t: 'Sí, está bien' }, { v: 'no', t: 'Corregirlo' }];
      return fin();
    }
    if (chocan && !conocido?.tel && s.telConfirmado !== s.tel) return releer('telOk');
    // Mismo nombre, mismo celular y un solo número de diferencia: es la persona de la ficha, que se equivocó.
    if (conocido?.casi) { s.dniEscrito = s.dni; s.dni = conocido.dni; s.fichaId = conocido.fichaId; s.revisar.push('dniFicha'); s.nivel = 'nombre'; return identificado(); }
    if (!chocan && s.datosConfirmados !== huella()) return releer('datosOk');
    if (chocan) { s.revisar.push('dni'); s.parecidoA = conocido?.nombre || p?.nombre || ''; }
    else s.nuevo = true; // nadie coincide por DNI, nombre ni celular
    s.nivel = 'declarado'; s.fichaId = '';
    return identificado();
  }

  // Si escribió todo junto en uno de los dos, el apellido no se repite.
  async function llamarse(n, a) {
    const fin2 = (x, y) => tokensNombre(x).split(' ').length > tokensNombre(y).split(' ').length && limpio(x).endsWith(` ${limpio(y)}`);
    if (fin2(n, a)) n = n.slice(0, n.length - a.length).trim();
    else if (limpio(a).startsWith(`${limpio(n)} `)) a = a.slice(n.length).trim();
    s.pila = n.slice(0, 40); s.apellido = a.slice(0, 40); s.nombre = `${s.pila} ${s.apellido}`;
    return identificar();
  }

  async function identificado() {
    s.listoId = true; s.candidato = null;
    const turnos = await deps.turnosDe(s.dni);
    const h = resumirHistoria(turnos, ahora);
    // Con el DNI en duda no se usa la historia: podría ser de otra persona.
    const vale = s.nivel !== 'declarado' || !s.revisar.some((x) => x === 'dni' || x === 'cuenta');
    s.hist = vale ? { vino: h.vino, ortodoncia: h.ortodoncia, ultimoAjuste: h.ultimoAjuste, consulta: h.consulta, grupos: h.grupos, futuros: h.futuros.length } : { futuros: 0, grupos: [] };
    if (s.nivel === 'tel' && h.futuros.length && !s.avisoFuturos) {
      s.avisoFuturos = true;
      const f = h.futuros[0];
      s.paso = 'yaTiene'; r.privado = true;
      const cual = `${textoTurno(f.ini, ahora)}hs`;
      di(voz === 'lucia' ? `Mirá que ya ${s.otro ? 'tiene' : 'tenés'} un turno el ${cual}. Te agendo otro igual?` : `Ya ${s.otro ? 'tiene' : 'tenés'} un turno el ${cual}. ¿Qué querés hacer?`);
      r.botones = [{ v: 'otro', t: 'Sacar otro turno' }];
      if (f.codigo && voz === 'guia') r.botones.push({ v: `link:/t/${f.codigo}`, t: 'Cambiar o cancelar ese' });
      return fin();
    }
    return seguir();
  }

  async function tomarMotivo(m, u) {
    s.motivo = m; s.previaOk = false; s.prefs = { ...s.prefs, ...preferenciasDeTexto(T, ahora) };
    if (T && !CHIPS[valor]) s.detalle = T.replace(/\s+/g, ' ').slice(0, 140);
    await avisarUrgencia(u);
    return seguir();
  }

  // Escribió directamente el dato corregido: se toma con las mismas reglas que si se lo hubieran preguntado.
  const otraVuelta = async () => { const x = await charlar({ estado: s, texto: digitos(T), voz, deps }); return x; };

  // ---------- Pasos ----------
  try {
    // Una señal grave se avisa en cualquier paso, y no se toma como si fuera el DNI o el nombre.
    const u0 = urgenciaDeTexto(T), DATO = { dni: 'dni', tel: 'tel', nombre: 'nombre', apellido: 'apellido' }[s.paso];
    if (u0 && (u0 === 'guardia' || (DATO && digitos(T).length < 6))) {
      s.urgAvisada = false; await avisarUrgencia(u0);
      if (DATO && digitos(T).length < 6) { di(F[DATO](s)); r.pide = DATO; r.privado = DATO === 'dni'; return fin(); }
    }
    switch (s.paso) {
      case 'inicio': {
        if (voz === 'lucia') {
          s.otro = /\bmi (hij|nen|mama|papa|marido|esposa|mujer|herman|abuel|novi|sobrin|niet)|para (el|ella|otra persona)\b/.test(limpio(T));
          const m = MOTIVOS[valor] ? valor : motivoDeTexto(T);
          if (m) return await tomarMotivo(m, urgenciaDeTexto(T));
          s.prefs = preferenciasDeTexto(T, ahora);
          return await seguir();
        }
        if (valor === 'mi' || valor === 'otro') { s.otro = valor === 'otro'; preguntarDni(); return fin(); }
        di(...F.hola);
        r.botones = [{ v: 'mi', t: 'Para mí' }, { v: 'otro', t: 'Para otra persona' }];
        return fin();
      }
      case 'cuenta': return await identificado();
      case 'dni': {
        const d = digitos(valor || T);
        if (d.length < 7 || d.length > 8 || /^(\d)\1+$/.test(d)) { di(F.dniMal); r.pide = 'dni'; r.privado = true; return fin(); }
        s.dni = d;
        if (s.tel) return await identificar();
        preguntarTel(); return fin();
      }
      case 'tel': {
        const d = normalizarCelular(valor || T);
        if (!d) { di(F.telMal); r.pide = 'tel'; return fin(); }
        s.tel = d;
        return await identificar();
      }
      case 'sos': {
        const v = valor || (esSi(T) ? 'si' : esNo(T) ? 'no' : '');
        if (v === 'si') { s.nombre = s.candidato.nombre; s.fichaId = s.candidato.fichaId; s.tel = s.candidato.tel || s.tel; s.nivel = 'tel'; return await identificado(); }
        if (v === 'no') { s.candidato = null; preguntarDni(); return fin(); }
        di(F.sos(s, sinNotas(s.candidato.nombre))); r.botones = [{ v: 'si', t: 'Sí' }, { v: 'no', t: 'No' }]; r.privado = true; return fin();
      }
      case 'nombre': {
        // La web lo pide en dos casilleros; Lucía, en dos mensajes. Así llegan separados a la ficha.
        const n = limpiarNombre(nombre || valor || T), a = limpiarNombre(apellido);
        if (voz === 'lucia') {
          if (n.replace(/[^\p{L}]/gu, '').length < 2) { di(F.nombreMal); r.pide = 'nombre'; return fin(); }
          s.pila = n; s.paso = 'apellido'; di(F.apellido()); r.pide = 'apellido'; return fin();
        }
        if (a) {
          if (n.length < 2 || a.length < 2) { di(F.nombreMal); r.pide = 'nombre'; return fin(); }
          return await llamarse(n, a);
        }
        if (n.split(' ').filter((x) => x.length > 1).length < 2) { di(F.nombreMal); r.pide = 'nombre'; return fin(); }
        s.nombre = n; return await identificar();
      }
      case 'apellido': {
        const a = limpiarNombre(valor || T);
        if (a.replace(/[^\p{L}]/gu, '').length < 2) { di(F.nombreMal); r.pide = 'apellido'; return fin(); }
        return await llamarse(s.pila, a);
      }
      case 'dniOk': {
        const v = valor || (esSi(T) ? 'si' : esNo(T) ? 'no' : digitos(T).length >= 7 ? 'num' : '');
        if (v === 'si') { s.dniConfirmado = s.dni; return await identificar(); }
        if (v === 'num') { s.paso = 'dni'; return await otraVuelta(); }
        if (v === 'no') { preguntarDni(); return fin(); }
        di(F.dniOk(s)); r.botones = [{ v: 'si', t: 'Sí, está bien' }, { v: 'no', t: 'Corregirlo' }]; r.privado = true; return fin();
      }
      case 'telOk': case 'datosOk': {
        const v = valor || (esSi(T) ? 'si' : '');
        if (v === 'si') { if (s.paso === 'telOk') s.telConfirmado = s.tel; else { s.datosConfirmados = huella(); s.telConfirmado = s.tel; s.dniConfirmado = s.dni; } return await identificar(); }
        if (s.paso === 'telOk' && !v && (esNo(T) || digitos(T).length >= 6)) { if (digitos(T).length < 6) { preguntarTel(); return fin(); } s.paso = 'tel'; return await otraVuelta(); }
        const c = corregir(v === 'no' ? '' : v); return c === 'seguir' ? await otraVuelta() : c;
      }
      case 'corregir': { const c = corregir(valor); return c === 'seguir' ? await otraVuelta() : c; }
      case 'yaTiene': {
        if (valor === 'otro' || esSi(T)) return await seguir();
        if (esNo(T)) { s.paso = 'fin'; di('Dale, te esperamos entonces!'); return fin(); }
        const m = motivoDeTexto(T);
        if (m && !s.motivo) return await tomarMotivo(m, urgenciaDeTexto(T));
        return await seguir();
      }
      case 'motivo': {
        const u = urgenciaDeTexto(T);
        let m = MOTIVOS[valor] ? valor : motivoDeTexto(T);
        if (!m && T) m = await deps.interpretar(T).catch(() => null);
        if (!MOTIVOS[m]) {
          if (T && s.repregunto) m = 'consulta';
          else { s.repregunto = true; await avisarUrgencia(u); di(F.motivoOtra); r.pide = 'motivo'; return fin(); }
        }
        return await tomarMotivo(m, u);
      }
      case 'previa': {
        const v = valor || (esSi(T) || /\bya (la |lo )?(tuve|fui|hice|hable|me vio|me atendio|consulte)/.test(limpio(T)) ? 'si' : esNo(T) ? 'no' : '');
        if (v === 'si') { s.previaOk = true; s.revisar.push(s.pregunta === 'ortodoncia' ? 'ortodoncia' : 'consulta'); return await seguir(); }
        if (v === 'no') return await convertirEnConsulta();
        di(F.previa(s)); r.botones = [{ v: 'si', t: 'Sí' }, { v: 'no', t: 'Todavía no' }]; return fin();
      }
      case 'confirmar': {
        const o = s.porConfirmar, i = eleccionDeTexto(T, s.opciones); s.porConfirmar = null; s.paso = 'opciones';
        const nombra = /\d|\b(lunes|martes|miercoles|jueves|viernes|primer\w*|segund\w*|tercer\w*|ultim\w*)\b/.test(limpio(T));
        if (valor === 'si' || (!valor && (nombra ? s.opciones[i]?.ini === o.ini : esSi(T) && soloElige(T)))) { s.elegido = o; return await seguir(); }
        if (valor === 'no' || NO.test(limpio(T)) && limpio(T).split(' ').length === 1) return mostrar(F.cual);
        return await charlar({ estado: s, valor, texto: T, voz, deps }); // cambió de idea: otro horario u otra preferencia
      }
      case 'opciones': {
        const porIni = (s.opciones || []).findIndex((o) => String(o.ini) === valor);
        const i = porIni >= 0 ? porIni : valor ? -1 : eleccionDeTexto(T, s.opciones);
        // Los botones de Lucía mandan "El primero"; todo lo demás que se escribe, se confirma.
        const toco = voz === 'lucia' ? /^el (primero|segundo|tercero)$/i.test(T.trim()) : porIni >= 0;
        if (i >= 0) { if (!toco) return confirmar(s.opciones[i]); s.elegido = s.opciones[i]; return await seguir(); }
        await avisarUrgencia(urgenciaDeTexto(T));
        if (valor === 'manana' || valor === 'tarde') { s.prefs = { franja: valor === 'tarde' ? 'tarde' : 'mañana' }; s.vistas = []; return await ofrecer(F.masOpciones); }
        if (valor === 'otros') { return await ofrecer(F.masOpciones); }
        const p = /\bcuanto (sale|cuesta|cobra\w*|es|esta|vale)\b/.test(limpio(T)) ? {} : preferenciasDeTexto(T, ahora);
        if (p.masAdelante) { delete p.masAdelante; p.desde = Math.max(...s.opciones.map((o) => o.ini)) + DIA; }
        if (Object.keys(p).length) { s.prefs = p; s.vistas = []; return await ofrecer(F.opciones); }
        if (esNo(T) || /\b(otro|otra|otros|ningun|no puedo|no me)/.test(limpio(T))) return await ofrecer(F.masOpciones);
        r.noEntendi = true; di(F.noEntendi); r.opciones = s.opciones; r.pide = 'opcion'; return fin();
      }
      default: return await charlar({ estado: null, valor, texto, voz, deps });
    }
  } catch (e) {
    deps.fallo?.(e);
    s.paso = 'fin'; r.botones = []; r.opciones = null; r.pide = null; r.mensajes = [...(r.urgencia || []), F.error]; r.enlaces = r.enlaces.includes('urgencias') ? ['urgencias', 'whatsapp'] : ['whatsapp'];
    return fin();
  }
}
export const avisoMs = REGLAS.avisoMin * MIN;
