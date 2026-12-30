// Lo único de la ficha que ve el paciente (y Lucía): un resumen corto con frases fijas, sin IA.
// Nunca lleva piezas, listas, nombres de trabajos, diagnósticos ni la fecha de lo que se hizo.
// `momento` dice en qué está la persona (para elegir qué le ofrece Lucía y qué consejo va hoy), nunca qué se le hizo.
import '../assets/limpieza.js';

const DIA = 864e5, dias = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DIA);
const fechaLarga = (f, hoy) => new Intl.DateTimeFormat('es-AR', { timeZone: 'UTC', day: 'numeric', month: 'long', ...(dias(hoy, f) > 300 ? { year: 'numeric' } : {}) }).format(new Date(`${f}T12:00:00Z`));
const iso = (f) => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(f || '').trim()); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : ''; };
// Del más delicado al más simple: si en una visita hubo varias cosas, vale el consejo de la primera que coincide.
const CLASES = [['cirugia', /Extracción|Implante/], ['limpieza', /Limpieza/], ['protesis', /Corona|Prótesis|Provisorio|Impresiones|Perno|Carilla/], ['arreglo', /Arreglo|conducto/], ['placa', /Placa|Contención/], ['blanqueo', /Blanqueamiento/]];
const CONSEJO = {
  ortodoncia: 'Cepillá bien alrededor de los brackets después de cada comida y evitá lo muy duro o pegajoso. Si algo se despega o pincha, avisanos.',
  seguir: 'Si algo se sale o molesta antes de la próxima visita, escribinos.',
  cirugia: 'Seguí las indicaciones que te dio Franco. Si el dolor, la hinchazón o el sangrado aumentan, escribinos enseguida.',
  limpieza: 'Para que dure, cepillado dos veces por día y algo entre los dientes a la noche: hilo o cepillito.',
  arreglo: 'Si al morder lo sentís alto o molesta después de unos días, avisanos: suele ser un ajuste rápido.',
  protesis: 'Limpiá bien el borde con la encía todos los días. Si se mueve o molesta, avisanos.',
  placa: 'Lavala con agua fría y guardala en su cajita. Traela cuando vengas.',
  blanqueo: 'Los primeros días, menos café, mate, té y vino tinto ayuda a cuidar el resultado.',
  general: 'Cepillado dos veces por día y algo entre los dientes a la noche: hilo o cepillito.',
};
// Cuántos días sirve cada consejo. Después va el general.
const VIGENCIA = { cirugia: 14, arreglo: 30, protesis: 60, blanqueo: 14, limpieza: 120, placa: 180 };

// La última visita anotada, aunque la abreviatura no se entienda ("limp", "ext 36"): la fecha vale igual.
export function ultimaVisita(ficha, hoy) {
  const movs = Array.isArray(ficha?.movimientos) ? ficha.movimientos : [];
  return globalThis.Limpieza.ficha(movs).map((l, i) => (l && !['anulado', 'vacio', 'pago', 'plan', 'solo_pendiente'].includes(l.categoria) ? iso(movs[i]?.fecha) : '')).filter((f) => f && f <= hoy).sort().at(-1) || '';
}

// `propio`: el consejo es por algo de la última visita (el general ya lo da el consejo del día).
export const resumenPaciente = (...a) => { const r = armar(...a); return { ...r, propio: r.consejo !== CONSEJO.general }; };
function armar(boca, { control = null, proximo = '', visita = '', anteriores = [], hoy, titular = true }) {
  const vos = (a, b) => (titular ? a : b), hist = boca?.historia || [], ultima = [hist[0]?.fecha, visita, anteriores[0]?.fecha].filter(Boolean).sort().at(-1) || '';
  // Sin historia no se dice "no nos conocemos": puede tener la ficha en papel.
  if (!ultima) return { titulo: vos('Acá vas a ver cuándo te toca volver', 'Acá vas a ver cuándo le toca volver'), texto: 'Después de la próxima visita lo vas a encontrar en este lugar.', consejo: CONSEJO.general, momento: 'nuevo', vacio: true };
  // Con turno dado no se habla de fechas: el turno ya está arriba en la pantalla.
  const desde = (que) => (proximo || !control ? '' : control.vencido ? `Ya es momento de ${que}.` : `${vos('Te', 'Le')} toca ${que} desde el ${fechaLarga(control.desde, hoy)}.`);
  // El consejo sale de lo último anotado solo si es la última visita de verdad y todavía sirve.
  const nombres = hist[0]?.fecha === ultima ? hist[0].trabajos.map((t) => t.nombre).join(' ') : '', clase = (CLASES.find(([, r]) => r.test(nombres)) || [''])[0], hace = dias(ultima, hoy);
  const consejo = CONSEJO[hace <= (VIGENCIA[clase] || 0) ? clase : 'general'], seguimos = vos('Seguimos cuidando tu sonrisa', 'Seguimos cuidando su sonrisa');
  // Después de una extracción o un implante el próximo paso lo marca Franco: no se dice "control en 6 meses".
  // Vale aunque después haya venido por otra cosa o quedara una visita sin anotar.
  const operado = hist.find((d) => dias(d.fecha, hoy) <= VIGENCIA.cirugia && d.trabajos.some((t) => /Extracción|Implante/.test(t.nombre))), reciente = Boolean(operado);
  if (reciente || (hist[0]?.trabajos.some((t) => t.nombre === 'Implante') && dias(hist[0].fecha, hoy) <= 180)) {
    const anotada = control?.motivo === 'seguir';
    return { momento: reciente ? 'reciente' : 'normal', titulo: reciente ? 'A cuidarse estos días' : seguimos, texto: proximo ? '' : (anotada ? desde('volver') : `La próxima visita la indica Franco. Si no ${vos('tenés', 'tienen')} claro cuándo es, escribinos.`), consejo: reciente ? vos(CONSEJO.cirugia, CONSEJO.cirugia.replace('te dio', 'les dio')) : CONSEJO.general, ...(proximo || anotada ? {} : { sinFecha: true }) };
  }
  // Una ortodoncia sin visitas hace más de 5 meses no se da por en marcha.
  if (hace <= 150 && (control?.motivo === 'ajuste' || boca?.enCurso)) {
    const alin = boca?.estado?.orto?.alin && !boca.estado.orto.sup && !boca.estado.orto.inf;
    return { momento: alin ? 'alineadores' : 'ortodoncia', titulo: vos('Tu ortodoncia sigue en marcha', 'Su ortodoncia sigue en marcha'), texto: desde('un ajuste'), consejo: alin ? CONSEJO.general : CONSEJO.ortodoncia };
  }
  if (control?.motivo === 'seguir' || (!control && boca?.abierto && hist[0]?.fecha === ultima && hace <= 180)) return { momento: 'seguir', titulo: vos('Tenés un tratamiento por terminar', 'Tiene un tratamiento por terminar'), texto: `${desde('volver')} Es importante completarlo, aunque no moleste.`.trim(), consejo: CONSEJO.seguir };
  // Acá nunca se dice "está todo bien": solo cuándo volver.
  return { momento: control?.vencido && !proximo ? 'volver' : 'normal', titulo: hace > 365 ? 'Hace tiempo que no nos vemos' : seguimos, texto: desde('un control'), consejo };
}

// La edad viaja como grupo, no como número: alcanza para elegir consejos y para no preguntarle a un menor si fuma.
export function grupoEdad(nacimiento, ahora = Date.now()) {
  const t = Date.parse(`${nacimiento || ''}T12:00:00Z`); if (Number.isNaN(t)) return '';
  const a = Math.floor((ahora - t) / (365.25 * DIA)); return a < 0 || a > 120 ? '' : a < 6 ? 'peque' : a < 13 ? 'chico' : a < 18 ? 'joven' : a < 65 ? 'adulto' : 'mayor';
}
