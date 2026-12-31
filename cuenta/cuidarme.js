// Lo que hace que la app sirva entre visita y visita: el consejo del día, el plan de cuidado, el cepillado de la semana,
// el cepillo nuevo, las preguntas para Franco y las lecturas.
// PRIVACIDAD: las respuestas del paciente quedan SOLO en su teléfono (localStorage). No van al servidor, ni a la ficha, ni a Lucía.
// Los textos salen de /cuenta/consejos.json, que solo trae lo que ya se puede publicar (lo que falta aprobar no está ahí).
window.Cuidarme = ({ h, boton, I, hoja, cerrar, toast, redibujar, lucia, sacar, soloMira, pedir, avisa }) => {
  const DIA = 864e5, SITIO = 'https://odfrancovinzon.vonn.com.ar/cuenta/';
  const hoy = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date());
  const mas = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * DIA).toISOString().slice(0, 10), entre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DIA);
  let bib = null, pidiendo = null;
  async function leer() { if (bib) return bib; pidiendo ||= fetch('/cuenta/consejos.json').then((r) => (r.ok ? r.json() : null)).catch(() => null).finally(() => { pidiendo = null; }); bib = await pidiendo; return bib; }

  // ---------- Quién es y qué guardó ----------
  const PRE = 'cuidarme:'; let clave = '', E = {}, P = { id: 'yo', nombre: '' }, D = {};
  const semilla = (t) => { let x = 2166136261; for (const c of t) { x ^= c.charCodeAt(0); x = Math.imul(x, 16777619); } return x >>> 0; };
  function usar(email, persona, datos) {
    P = persona; D = datos || {}; const k = PRE + semilla(`${email}|${persona.id}`).toString(36); if (k === clave) return; clave = k; E = {};
    try { if (!soloMira) E = JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch { E = {}; }
    vestir();
  }
  const guardar = () => { if (soloMira) return; try { localStorage.setItem(clave, JSON.stringify(E)); } catch { /* sin almacenamiento: dura mientras esté abierta */ } };
  // Al cerrar sesión o eliminar la cuenta no queda nada en el teléfono.
  const borrarTodo = () => { try { Object.keys(localStorage).filter((k) => k.startsWith(PRE)).forEach((k) => localStorage.removeItem(k)); } catch { /* sin almacenamiento */ } clave = ''; E = {}; };
  const yo = () => P.id === 'yo', vos = (a, b) => (yo() ? a : b), chico = () => ['peque', 'chico'].includes(D.grupo), menor = () => chico() || D.grupo === 'joven', R = () => E.r || {};

  // ---------- Qué consejos le tocan ----------
  function perfil() {
    const r = R(), t = new Set(r.tengo || []);
    if (chico()) { t.add('ninos'); } else if (D.grupo === 'joven') t.add('adolescentes'); else if (D.grupo === 'mayor') t.add('adultos_mayores');
    const m = D.resumen?.momento; if (m === 'ortodoncia' || m === 'alineadores') t.add(m);
    if (r.sangra > 0) t.add('encias'); if (r.sensible > 0) t.add('sensibilidad'); if (r.aprieta > 0) t.add('bruxismo'); if (r.toma === 'mate') t.add('mate'); if (r.toma === 'dulce') t.add('caries'); if (r.fuma > 0) t.add('fumador');
    return t;
  }
  // Los generales que también valen para un chico: el resto habla de pastas, enjuagues o hábitos de grandes.
  const PARA_CHICOS = new Set(['c006', 'c013', 'c020', 'c024']);
  const vale = (i, t) => !(i.no || []).some((x) => t.has(x)) && (chico() ? i.p.includes('ninos') || PARA_CHICOS.has(i.i) : i.p.includes('todos') || i.p.some((x) => t.has(x)));
  const mezclar = (l, s) => l.map((x) => [semilla(`${s}|${x.i}`), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  // Uno propio y uno general, sin repetir hasta dar toda la vuelta. El mismo día, siempre el mismo.
  function delDia(salto = 0) {
    if (!bib) return null; const t = perfil(), l = mezclar(bib.c.filter((i) => vale(i, t)), clave), propios = l.filter((i) => i.p.some((x) => t.has(x))), otros = l.filter((i) => !propios.includes(i));
    const n = entre('2026-01-01', hoy()) + salto; if (!l.length) return null; if (!propios.length || !otros.length) return l[n % l.length];
    return n % 2 ? otros[((n - 1) / 2) % otros.length] : propios[(n / 2) % propios.length];
  }
  let salto = 0, saltoDia = '';
  function tarjetaConsejo() {
    if (saltoDia !== hoy()) { saltoDia = hoy(); salto = 0; }
    // Recién operado no hay consejos generales: pueden contradecir lo que indicó Franco.
    const cuidado = D.resumen?.momento === 'reciente', i = cuidado ? { t: 'Estos días, con calma', x: D.resumen.consejo } : delDia(salto);
    if (!i) { if (!bib) leer().then((b) => b && redibujar()); return null; }
    return h('section', { cls: 'consejo-dia' }, h('h2', {}, cuidado ? 'Para estos días' : salto ? 'Otro consejo' : vos('El consejo de hoy, para vos', `El consejo de hoy, para ${P.nombre}`)), h('p', { cls: 'cd-t' }, i.t), h('p', { cls: 'cd-x' }, i.x),
      h('div', { cls: 'cd-b' }, boton('', [I('mensaje'), 'Preguntarle a Lucía'], () => lucia(cuidado ? '¿Qué cuidados tengo que tener estos días?' : `Contame más sobre esto: ${i.t}`)), !cuidado && boton('', [I('otra'), 'Otro'], () => { salto += 1; redibujar(); }), !cuidado && navigator.share && boton('', [I('compartir'), 'Compartir'], () => navigator.share({ text: `${i.t}. ${i.x}\n\nDe Mi Consultorio, la app del Od. Franco Vinzón: ${SITIO}` }).catch(() => {}))));
  }

  // ---------- Cepillado ----------
  const LETRA = ['D', 'L', 'M', 'M', 'J', 'V', 'S'], LARGO = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'], QUE = ['sin cepillados', 'mañana', 'noche', 'mañana y noche'];
  let recien = 0;
  function semana() {
    const c = E.cep || {}, f = hoy();
    return h('ul', { cls: 'semana' }, Array.from({ length: 7 }, (_, n) => {
      const d = mas(f, n - 6), v = c[d] || 0, dia = new Date(`${d}T12:00:00Z`).getUTCDay(), li = h('li', { cls: n === 6 ? 'hoy' : '' }), clase = (b) => (v & b ? (n === 6 && recien === b ? 'si recien' : 'si') : '');
      li.innerHTML = `<svg viewBox="0 0 34 38" role="img" aria-label="${n === 6 ? 'hoy' : LARGO[dia]}: ${QUE[v]}"><path pathLength="1" class="${clase(1)}" d="M6 16C6 1 28 1 28 16"/><path pathLength="1" class="${clase(2)}" d="M6 23C6 38 28 38 28 23"/></svg>`; li.append(h('span', { 'aria-hidden': 'true' }, n === 6 ? 'Hoy' : LETRA[dia])); return li;
    }));
  }
  // Racha: días seguidos con al menos un cepillado guiado. Perdona un día por semana y lo ganado no se pierde nunca.
  function racha() {
    const c = E.cep || {}; let n = 0, falto = -9; for (let i = c[hoy()] ? 0 : 1; i < 400; i += 1) { if (c[mas(hoy(), -i)]) n += 1; else { if (i - falto < 7 || !n) break; falto = i; } } return n;
  }
  const PREMIOS = [['perla', 'Perla', 0], ['menta', 'Menta', 3], ['rosa', 'Rosa', 7], ['oro', 'Oro', 14], ['galaxia', 'Galaxia', 30]], mejor = () => Math.max(E.mejor || 0, racha());
  const vestir = () => window.Esmalte.vestir((E.piel === 'rubi' && E.inv) || PREMIOS.some(([k, , d]) => k === E.piel && d <= mejor()) ? E.piel : 'perla');
  let premio = null;
  function anotar(noche) {
    const c = E.cep || {}, f = hoy(), b = noche ? 2 : 1, antes = mejor(); c[f] = (c[f] || 0) | b; const desde = mas(f, -400); E.cep = Object.fromEntries(Object.entries(c).filter(([k]) => k >= desde)); recien = b;
    E.mejor = Math.max(antes, racha()); premio = PREMIOS.find(([, , d]) => d > antes && d <= E.mejor) || null; if (premio) E.piel = premio[0]; guardar();
  }
  const cepillar = () => window.Esmalte.cepillar({ primera: !E.cep, chico: chico(), nombre: yo() ? '' : P.nombre, alTerminar: anotar, alCerrar: (fin) => {
    vestir(); redibujar(); if (fin) document.querySelector('.cepillo')?.scrollIntoView({ block: 'center' }); setTimeout(() => { recien = 0; }, 1500);
    if (premio) { const [, t, d] = premio; premio = null; const x = h('div', { cls: 'pr-pieza' }); hoja(`¡Ganaste la muela ${t}!`, `Por ${d} días de racha. Ya es la tuya: la ves en Inicio y cuando te cepillás.`, x, boton('btn ancho', [I('compartir'), 'Compartirla'], () => compartirMuela(t, d)), boton('btn plano ancho', 'Ver la colección', coleccion)); window.Esmalte.mostrar(x, true); document.getElementById('dlg').addEventListener('close', () => redibujar(), { once: true }); }
  } });
  function coleccion() {
    const m = mejor(), x = h('div', { cls: 'pr-pieza' }), l = h('div', { cls: `pieles${E.inv || puedeInvitar() ? ' seis' : ''}` });
    // La Rubí no es por racha: es el agradecimiento por recomendar el consultorio. Se muestra a los adultos, o si ya la tiene.
    const pintar = () => l.replaceChildren(...[...PREMIOS, ...(E.inv || puedeInvitar() ? [['rubi', 'Rubí', E.inv ? 0 : 1e9]] : [])].map(([k, t, d]) => { const ok = d <= m, b = boton(`piel p-${k}`, [h('i', {}, !ok && I('candado')), h('b', {}, t), h('span', {}, ok ? (E.piel || 'perla') === k ? 'En uso' : 'Tuya' : k === 'rubi' ? 'Por invitar' : `${d} días`)], () => { E.piel = k; guardar(); vestir(); pintar(); }, { 'aria-pressed': String(ok && (E.piel || 'perla') === k) }); b.disabled = !ok; return b; }));
    hoja('Tu colección', 'Cada racha de cepillados te da una muela nueva. Si un día no podés, no pasa nada: perdona uno por semana, y lo que ganaste es tuyo.', x, l); pintar(); window.Esmalte.mostrar(x, true); document.getElementById('dlg').addEventListener('close', () => redibujar(), { once: true });
  }
  // ---------- Gracias por recomendarnos: un link propio. El nombre de quien vino llega solo si esa persona lo aceptó. ----------
  const puedeInvitar = () => yo() && !chico() && !soloMira;
  function invitados(n, nombres = []) { if (!puedeInvitar() || !(n > (E.inv || 0))) return false; E.inv = n; E.invN = nombres.slice(0, n - (E.invV || 0)); guardar(); return true; }
  const quienVino = () => { const l = (E.invN || []).filter(Boolean).slice(0, 3); return !l.length ? 'Alguien vino' : l.length === 1 ? `${l[0]} vino` : `${l.slice(0, -1).join(', ')} y ${l.at(-1)} vinieron`; };
  function tarjetaGracias() {
    if (!puedeInvitar() || !(E.inv > (E.invV || 0))) return null;
    return h('section', { cls: 'gracias' }, h('h2', {}, 'Gracias por recomendarnos'), h('p', {}, `${quienVino()} al consultorio por tu recomendación. ${E.invV ? 'Nos pone muy contentos.' : 'Te ganaste la muela Rubí.'}`), boton('btn ancho', E.invV ? 'Qué bueno' : 'Ver mi muela', () => { const primera = !E.invV; E.invV = E.inv; if (primera) E.piel = 'rubi'; guardar(); vestir(); if (primera) coleccion(); else redibujar(); }));
  }
  function invitar() {
    const x = h('div', { cls: 'pr-pieza' }), b = boton('btn ancho', 'Un momento…', async () => {
      const texto = 'Te recomiendo a mi odontólogo, Franco Vinzón. Podés sacar el turno online acá:';
      if (navigator.share) { try { await navigator.share({ text: texto, url }); } catch (e) { if (e?.name !== 'AbortError') toast('No se pudo. Probá de nuevo.'); } } else { try { await navigator.clipboard.writeText(`${texto} ${url}`); toast('Invitación copiada'); } catch { toast(url); } }
    }); let url = ''; b.disabled = true;
    hoja('Recomendá el consultorio', E.inv ? 'Mandá tu link a quien quieras. ¡Gracias!' : 'Mandá tu link a alguien que no nos conozca. Cuando venga, la muela Rubí es tuya.', x, b, h('p', { cls: 't-nota' }, 'Te decimos quién vino si esa persona quiere.'));
    window.Esmalte.vestir('rubi'); window.Esmalte.mostrar(x, true); document.getElementById('dlg').addEventListener('close', () => { vestir(); redibujar(); }, { once: true });
    pedir('invitar', {}).then((r) => { if (!r?.codigo) { b.textContent = 'Ahora no se puede. Probá más tarde'; return; } url = `${location.origin}/turnos/?i=${r.codigo}`; b.disabled = false; b.replaceChildren(I('compartir'), navigator.share ? 'Mandar la invitación' : 'Copiar la invitación'); });
  }
  const filaInvitar = () => (puedeInvitar() ? boton('fila marca', 'Recomendar el consultorio', invitar) : null);
  // ---------- Compartir en Instagram: la racha, la muela ganada, el nivel de un juego o una foto con marco ----------
  const marco = window.Marco({ h, boton, I, toast, chico });
  const album = window.Album({ h, boton, I, toast, chico, clave: () => clave, kit: marco.kit });
  const alineadores = window.Alineadores({ h, boton, I, hoja, cerrar, toast, redibujar: () => redibujar(), sacar, soloMira, estado: () => E, guardar, datos: () => D, quien: () => P, hoy, pedir, avisa });
  document.addEventListener?.('album-cerrado', () => redibujar());
  const compartirRacha = () => { const r = racha(); marco.logro({ dibujo: window.Esmalte.imagen(), grande: `${r} días`, chico: 'cepillándome sin parar' }); };
  const compartirMuela = (t, d) => marco.logro({ dibujo: window.Esmalte.imagen(), grande: `Muela ${t}`, chico: `por ${d} días de racha` });
  function tarjetaCepillo() {
    const noche = window.Esmalte.esNoche(), hecho = ((E.cep || {})[hoy()] || 0) & (noche ? 2 : 1), r = racha(), sig = PREMIOS.find(([, , d]) => d > mejor());
    const sub = hecho ? (noche ? 'Que descanses.' : 'Nos vemos a la noche.') : chico() ? 'La muela tiene manchas. Se van a medida que se cepilla.' : 'Dientes y lengua, paso a paso. Mirá cómo va quedando brillante.';
    const meta = sig && (r ? `${sig[2] - r === 1 ? 'Mañana' : `En ${sig[2] - r} días`} ganás la muela ${sig[1]}` : `Con 3 días de racha ganás la muela ${sig[1]}`);
    return h('section', { cls: 'cepillo' }, h('div', { cls: 'cp-cab' }, h('h2', {}, hecho ? 'Listo por ahora' : noche ? 'El cepillado de la noche' : 'El cepillado de la mañana'), r > 0 && h('span', { cls: 'racha', 'aria-label': `Racha de ${r} ${r === 1 ? 'día' : 'días'}` }, h('b', { cls: 'num' }, String(r)), 'racha')), h('p', {}, sub), semana(),
      boton('cp-meta', [h('span', {}, meta || 'Ya tenés toda la colección'), h('span', { cls: 'cp-bolas', 'aria-hidden': 'true' }, PREMIOS.map(([k, , d]) => h('i', { cls: `p-${k}${d <= mejor() ? '' : ' no'}` })))], coleccion, { 'aria-label': `${meta || 'Colección completa'}. Ver la colección` }), boton(`btn ancho${hecho ? ' otra' : ''}`, hecho ? 'Hacerlo otra vez' : yo() ? 'Empezar' : `Empezar con ${P.nombre}`, cepillar), r > 1 && boton('cp-comp', [I('compartir'), 'Compartir mi racha'], compartirRacha));
  }

  // ---------- El plan: seis preguntas de un toque ----------
  function preguntas() {
    const n = P.nombre, q = [
      ['sangra', vos('¿Te sangran las encías al cepillarte?', `¿A ${n} le sangran las encías al cepillarse?`), [['Nunca', 0], ['A veces', 1], ['Seguido', 2]]],
      ['sensible', vos('¿Te molesta lo frío o lo dulce?', `¿A ${n} le molesta lo frío o lo dulce?`), [['No', 0], ['A veces', 1], ['Seguido', 2]]],
      ['aprieta', vos('¿Apretás los dientes o te levantás con la mandíbula cansada?', `¿${n} aprieta o hace ruido con los dientes de noche?`), [['No, o no sé', 0], ['A veces', 1], ['Seguido', 2]]],
      ['entre', vos('¿Pasás hilo o cepillito entre los dientes?', `¿${n} usa hilo o cepillito entre los dientes?`), [['Todos los días', 2], ['A veces', 1], ['Nunca', 0]]],
      ['toma', vos('¿Qué tomás más durante el día?', `¿Qué toma más ${n} durante el día?`), chico() ? [['Agua', 'agua'], ['Jugo o gaseosa', 'dulce'], ['Leche o chocolatada', 'leche']] : [['Mate, té o café', 'mate'], ['Agua', 'agua'], ['Gaseosa o jugo', 'dulce']]],
    ];
    if (D.grupo === 'peque') q.splice(2, 2);
    if (!menor()) q.push(['fuma', vos('¿Fumás?', `¿${n} fuma?`), [['No', 0], ['Sí', 1]]]);
    return q;
  }
  const TENGO = () => [['protesis', 'Prótesis'], ['implante', 'Implante'], ['alineadores', 'Alineadores'], ['corona', 'Corona o puente'], ['placa', 'Placa de descanso'], ['mal_aliento', 'Mal aliento'], ['boca_seca', 'Boca seca'], ['deporte', vos('Hago deporte', 'Hace deporte')], ['diabetes', 'Diabetes'], ['embarazo', 'Embarazo']].filter(([k]) => (chico() ? ['deporte'] : D.grupo === 'joven' ? ['alineadores', 'placa', 'mal_aliento', 'deporte', 'corona', 'diabetes'] : ['protesis', 'implante', 'alineadores', 'corona', 'placa', 'mal_aliento', 'boca_seca', 'deporte', 'diabetes', 'embarazo']).includes(k));
  function test() {
    const q = preguntas(), r = {}, total = q.length + 1; let i = 0;
    const ver = () => {
      const barra = h('div', { cls: 'tq-barra', role: 'img', 'aria-label': `Pregunta ${i + 1} de ${total}` }, Array.from({ length: total }, (_, n) => h('i', { cls: n <= i ? 'ya' : '' }))), atras = i > 0 && boton('enlace gris', 'Volver', () => { i -= 1; ver(); });
      if (i < q.length) { const [k, t, ops] = q[i]; hoja(t, null, barra, h('div', { cls: 'tq' }, ops.map(([x, v]) => boton(r[k] === v ? 'ya' : '', x, () => { r[k] = v; i += 1; ver(); }))), atras); return; }
      const m = new Set(), b = boton('btn ancho', 'Ver mi plan', () => { r.tengo = [...m]; E.r = r; E.test = hoy(); guardar(); salto = 0; cerrar(); redibujar(true); toast('Tu plan está listo'); });
      hoja(vos('¿Algo de esto va con vos?', `¿Algo de esto va con ${P.nombre}?`), 'Marcá lo que quieras. Si no, seguí.', barra, h('div', { cls: 'tq-varios' }, TENGO().map(([k, t]) => { const c = boton('', t, () => { if (m.has(k)) m.delete(k); else m.add(k); c.setAttribute('aria-pressed', String(m.has(k))); }, { 'aria-pressed': 'false' }); return c; })), b, atras, h('p', { cls: 't-nota tq-nota' }, 'Tus respuestas quedan solo en este teléfono.'));
    };
    ver();
  }
  // El plan sale de las respuestas, con reglas fijas. No diagnostica: ordena los cuidados y dice qué contarle a Franco.
  function productos() {
    const r = R(), t = perfil(), l = []; const pone = (...x) => x.forEach((k) => { if (!l.includes(k)) l.push(k); });
    if (chico()) pone('p02'); else {
      pone('p01'); if (r.sangra > 0) pone('p10'); if (r.sensible > 0) pone('p09'); if (!l.includes('p10') && !l.includes('p09')) pone('p07');
      pone(['ortodoncia', 'corona', 'implante', 'adultos_mayores'].some((k) => t.has(k)) ? 'p04' : 'p05');
    }
    if (!chico() && (r.fuma > 0 || r.toma === 'mate')) pone('p16');
    if (t.has('ortodoncia')) pone('p12', 'p06'); if (['protesis', 'placa', 'alineadores'].some((k) => t.has(k))) pone('p13'); if (t.has('deporte')) pone('p14'); if (t.has('mal_aliento')) pone('p15');
    return l.map((k) => bib?.p.find((x) => x.i === k)).filter(Boolean).slice(0, 6);
  }
  function pasos() {
    const r = R(), t = perfil(), interd = ['ortodoncia', 'corona', 'implante', 'adultos_mayores'].some((k) => t.has(k));
    const dia = [chico() ? 'Cepillado de 2 minutos, con un adulto que repase' : 'Cepillado de 2 minutos, suave, y la lengua'], noche = [];
    if (r.toma === 'mate') dia.push('Un trago de agua al terminar el mate'); if (r.toma === 'dulce') dia.push('Lo dulce, junto con la comida y no de a ratos'); if (t.has('ortodoncia')) dia.push('Después de comer, cepillo o un buen buche de agua'); if (t.has('alineadores')) dia.push('Alineadores puestos, salvo para comer y cepillarte');
    if (D.grupo !== 'peque') noche.push(interd ? 'Cepillito interdental, una pasada' : 'Hilo entre los dientes, una pasada'); noche.push(chico() ? 'Cepillado de 2 minutos y nada más que agua después' : 'Cepillado de 2 minutos y la lengua: el más importante del día'); if (t.has('placa')) noche.push('Placa limpia y puesta'); if (r.aprieta > 0) noche.push('Soltá la mandíbula: labios juntos, dientes separados');
    return [['A la mañana', dia], ['A la noche', noche]];
  }
  // La recomendación se guarda como imagen, para tenerla a mano en la farmacia. Con foto propia del producto si está cargada; si no, un pomo genérico.
  const POMO = '<svg viewBox="0 0 120 60" aria-hidden="true"><path d="M6 12h6v36H6zM12 14l74 6v20l-74 6z" fill="#BFDDF5"/><path d="M30 24h42v12H30z" fill="#fff" opacity=".8"/><path d="M86 22h8v16h-8z" fill="#A9BDD3"/><path d="M94 19h18v22H94z" rx="3" fill="#1E3A5F"/></svg>';
  const fotoDe = (s) => (s.foto ? `/cuenta/productos/${s.foto_de || s.i}.png` : '');
  async function guardarImagen(s, p, b) {
    b.disabled = true;
    try {
      const W = 1080, H = 1350, c = h('canvas', { width: W, height: H }), x = c.getContext('2d'), L = "-apple-system, 'Inter', 'Segoe UI', Roboto, sans-serif", g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#CFE6F9'); g.addColorStop(.6, '#F6F9FC'); x.fillStyle = g; x.fillRect(0, 0, W, H);
      const img = new Image(); img.src = fotoDe(s) || `data:image/svg+xml,${encodeURIComponent(POMO.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="480" '))}`; await img.decode();
      const k = Math.min(820 / img.naturalWidth, 460 / img.naturalHeight), w = img.naturalWidth * k, a = img.naturalHeight * k; x.drawImage(img, (W - w) / 2, 170 + (460 - a) / 2, w, a);
      const parr = (t, y, f, col, alto, max = 900) => { x.font = f; x.fillStyle = col; let l = ''; for (const q of t.split(' ')) { if (x.measureText(`${l} ${q}`).width > max && l) { x.fillText(l, 90, y); y += alto; l = q; } else l = l ? `${l} ${q}` : q; } x.fillText(l, 90, y); return y + alto; };
      x.textBaseline = 'top'; let y = parr(s.d, 690, `500 36px ${L}`, '#4D5C72', 46); y = parr(s.n, y + 4, `700 72px ${L}`, '#14243A', 80); if (s.t) y = parr(s.t, y, `500 38px ${L}`, '#4D5C72', 50); parr(`Buscá en el envase: ${p.b.slice(0, 2).join(' y ')}.`, y + 26, `400 36px ${L}`, '#33465F', 50);
      parr('Es solo una recomendación. El consultorio no tiene acuerdo con la marca.', 1186, `400 28px ${L}`, '#56637A', 38); x.font = `600 30px ${L}`; x.fillStyle = '#1E3A5F'; x.fillText('Od. Franco Vinzón · Mi Consultorio', 90, 1270);
      const f = new File([await new Promise((ok) => c.toBlob(ok, 'image/png'))], `${s.i}.png`, { type: 'image/png' });
      if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f] }); else { const u = URL.createObjectURL(f), l = h('a', { href: u, download: f.name }); l.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); toast('Imagen guardada'); }
    } catch (e) { if (e?.name !== 'AbortError') toast('No se pudo guardar. Probá de nuevo.'); }
    b.disabled = false;
  }
  function pastas(p) {
    const l = (bib.s || []).filter((s) => s.c === p.i); if (!l.length) return null;
    return [h('h3', { cls: 'sub' }, 'Cuáles podés buscar'), h('div', { cls: 'pastas' }, l.map((s) => { const f = h('span', { cls: 'pa-f' }); if (fotoDe(s)) f.append(h('img', { src: fotoDe(s), alt: '', loading: 'lazy' })); else f.innerHTML = POMO; return h('div', { cls: 'pasta' }, f, h('div', { cls: 'pa-p' }, h('span', { cls: 'cuerpo-fila' }, h('b', {}, s.n), h('span', { cls: 't-sec' }, [s.d, s.t].filter(Boolean).join(' · '))), boton('pa-g', [I('imagen'), 'Guardar'], (e) => guardarImagen(s, p, e.currentTarget), { 'aria-label': `Guardar la imagen de ${s.n}` }))); })), h('p', { cls: 't-nota pr-n' }, 'Es solo una recomendación: el consultorio no las vende ni tiene acuerdo con las marcas. Si dudás, preguntale a Franco.')];
  }
  function verProducto(p) {
    hoja(p.t, p.x, pastas(p), h('h3', { cls: 'sub' }, 'Qué mirar en el envase'), h('ul', { cls: 'grupo pr-l' }, p.b.map((x) => h('li', {}, I('listo'), h('span', {}, x[0].toUpperCase() + x.slice(1))))), p.e && h('p', { cls: 'pr-e' }, h('b', {}, 'Mejor evitar: '), p.e), p.m.length > 0 && h('p', { cls: 'pr-e' }, h('b', {}, 'Por ejemplo: '), `${p.m.join(', ')}.`), p.m.length > 0 && h('p', { cls: 't-nota pr-n' }, 'Son ejemplos, no publicidad: el consultorio no tiene acuerdo con ninguna marca. Si dudás, preguntale a Franco.'), boton('btn suave ancho', 'Preguntarle a Lucía', () => { cerrar(); lucia(`¿Me conviene usar esto? ${p.t}`); }));
  }
  function plan() {
    if (!E.r) return h('section', { cls: 'plan-vacio' }, h('span', { cls: 'pv-i' }, I('idea')), h('h2', {}, vos('Armá tu plan', `Armá el plan de ${P.nombre}`)), h('p', {}, vos('Seis preguntas de un toque. Te decimos qué cepillo y qué pasta van con vos, y tus consejos cambian según lo que contestes.', 'Unas preguntas de un toque. Te decimos qué cepillo le va, y los consejos cambian según lo que contestes.')), boton('btn ancho', 'Empezar', test), h('small', {}, 'Las respuestas quedan solo en tu teléfono.'));
    const r = R(), contar = [r.sangra > 1 && vos('las encías te sangran seguido', 'las encías le sangran seguido'), r.sensible > 1 && 'el frío o lo dulce molesta seguido', r.aprieta > 1 && vos('te levantás con la mandíbula cansada', 'aprieta los dientes de noche')].filter(Boolean);
    return h('section', { cls: 'bloque' }, h('div', { cls: 'tit-accion' }, h('h2', { cls: 't-titulo' }, vos('Tu plan', `El plan de ${P.nombre}`)), boton('enlace', 'Cambiar', opciones)),
      h('div', { cls: 'grupo rutina' }, pasos().map(([t, l], n) => h('div', {}, h('h3', {}, t), h('ul', {}, l.map((x) => h('li', {}, x)))))),
      contar.length > 0 && h('div', { cls: 'contale' }, h('p', {}, h('b', {}, 'Para que lo vea Franco: '), `${contar.join(' y ')}. No esperes a que duela.`), boton('enlace', 'Sacar un turno', sacar)),
      h('h3', { cls: 'sub' }, vos('Lo que va con vos', `Lo que va con ${P.nombre}`)), h('div', { cls: 'grupo' }, productos().map((p) => boton('fila', [h('span', { cls: 'cuerpo-fila' }, h('b', {}, p.t), h('span', { cls: 't-sec dos-l' }, p.x)), I('chevron', 'chev')], () => verProducto(p)))));
  }
  const opciones = () => hoja('Tu plan', 'Tus respuestas están solo en este teléfono. No las ve nadie más, tampoco el consultorio.', boton('btn ancho', 'Contestar de nuevo', test), boton('btn plano ancho', 'Borrar mis respuestas', () => { delete E.r; delete E.test; guardar(); cerrar(); redibujar(); toast('Respuestas borradas'); }, { style: 'color:var(--error)' }));

  // ---------- Cepillo nuevo: tres meses ----------
  function filaCepillo() {
    const van = E.cepillo ? entre(E.cepillo, hoy()) : null, quedan = van === null ? null : 90 - van;
    const abrir = () => hoja(van === null ? '¿Cuándo empezaste a usar tu cepillo?' : 'Tu cepillo', van === null ? 'Conviene cambiarlo cada tres meses. Te llevamos la cuenta.' : 'Conviene cambiarlo cada tres meses, o antes si las cerdas están abiertas.', h('div', { cls: 'tq' }, [['Hoy', 0], ['Hace un mes', 30], ['Hace dos meses', 60], ['Hace más, o no me acuerdo', 90]].slice(0, van === null ? 4 : 1).map(([t, n]) => boton('', van === null ? t : 'Lo cambié hoy', () => { E.cepillo = mas(hoy(), -n); guardar(); cerrar(); redibujar(); }))));
    return boton('fila cep-f', [h('span', { cls: 'cf-i' }, I('cepillo')), h('span', { cls: 'cuerpo-fila' }, h('b', {}, 'Cepillo nuevo'), h('span', { cls: 't-sec' }, van === null ? 'Te avisamos acá cuándo cambiarlo' : quedan <= 0 ? 'Es buen momento para cambiarlo' : `Quedan ${quedan} ${quedan === 1 ? 'día' : 'días'}`), van !== null && h('span', { cls: 'cf-b', 'aria-hidden': 'true' }, h('i', { style: `width:${Math.max(3, Math.min(100, van / 0.9))}%` }))), I('chevron', 'chev')], abrir);
  }
  // ---------- Preguntas para Franco ----------
  function verPreguntas() {
    const l = E.preg ||= [], lista = h('ul', { cls: 'grupo preg-l' }), inp = h('input', { type: 'text', maxlength: '160', autocomplete: 'off', placeholder: 'Escribí tu pregunta', 'aria-label': 'Tu pregunta para Franco', enterkeyhint: 'done' });
    const pintar = () => { lista.hidden = !l.length; lista.replaceChildren(...l.map((t, n) => h('li', {}, h('span', {}, t), boton('redondo', I('cerrar'), () => { l.splice(n, 1); guardar(); pintar(); }, { 'aria-label': `Borrar: ${t}` })))); };
    hoja('Preguntas para Franco', 'Anotalas cuando te acuerdes y mostráselas en la visita. Quedan solo en este teléfono: no se envían.', lista, h('form', { cls: 'lu-pie', on: { submit: (e) => { e.preventDefault(); const t = inp.value.trim(); if (!t || l.length >= 12) return; l.push(t); inp.value = ''; guardar(); pintar(); } } }, inp, h('button', { type: 'submit', cls: 'lu-enviar', 'aria-label': 'Anotar' }, I('mas')))); pintar();
    document.getElementById('dlg').addEventListener('close', () => redibujar(), { once: true });
  }
  const cuantas = () => (E.preg || []).length;
  const filaPreguntas = () => boton('fila', [h('span', { cls: 'cf-i' }, I('editar')), h('span', { cls: 'cuerpo-fila' }, h('b', {}, 'Preguntas para Franco'), h('span', { cls: 't-sec' }, cuantas() ? `Anotaste ${cuantas()}` : 'Eso que siempre te olvidás de preguntar')), I('chevron', 'chev')], verPreguntas);
  // Un día antes o el mismo día, las preguntas aparecen arriba, al lado del turno.
  const avisoPreguntas = (faltan) => (cuantas() && faltan <= 1 ? h('div', { cls: 'grupo' }, filaPreguntas()) : null);

  // ---------- Lecturas ----------
  function lecturas() {
    if (!bib) return null; const t = perfil(), l = bib.l.filter((i) => vale(i, t)), otras = bib.l.filter((i) => !l.includes(i) && !chico()), propias = [...l.filter((i) => i.p.some((x) => t.has(x))), ...l.filter((i) => !i.p.some((x) => t.has(x)))];
    const leidas = E.leidas || [], abrir = (i) => { E.leidas = [...new Set([...leidas, i.i])]; guardar(); hoja(i.t, null, h('div', { cls: 'lectura' }, i.x.split(/\n+/).map((x) => h('p', {}, x))), h('p', { cls: 't-nota' }, 'Fuente: ', i.f[1] ? h('a', { href: i.f[1], target: '_blank', rel: 'noopener' }, i.f[0]) : i.f[0]), boton('btn suave ancho', 'Preguntarle a Lucía', () => { cerrar(); lucia(`Leí "${i.t}" y tengo una duda`, true); }, { style: 'margin-top:16px' })); };
    const una = (i) => boton('fila', [h('span', { cls: 'cuerpo-fila' }, h('b', {}, i.t), h('span', { cls: 't-sec' }, leidas.includes(i.i) ? 'Leída' : '1 minuto')), I('chevron', 'chev')], () => abrir(i));
    const todas = () => hoja('Todas las lecturas', null, h('div', { cls: 'grupo' }, [...propias, ...otras].map(una)));
    return h('section', { cls: 'bloque' }, h('div', { cls: 'tit-accion' }, h('h2', { cls: 't-titulo' }, 'Para leer en un minuto'), propias.length + otras.length > 3 && boton('enlace', 'Ver todas', todas)), h('div', { cls: 'grupo' }, propias.slice(0, 3).map(una)));
  }
  const juegos = window.Juegos({ h, boton, I, redibujar, chico, compartir: marco.logro, leerRecord: (k) => (E.rec || {})[k] || 0, ponerRecord: (k, v) => { E.rec = { ...E.rec, [k]: v }; guardar(); } });
  function vista() {
    if (!bib) { leer().then((b) => b && redibujar()); }
    // Sin plan, primero se invita a armarlo; con el plan hecho, adelante va lo de todos los días.
    const cosas = h('div', { cls: 'grupo' }, filaCepillo(), filaPreguntas());
    return h('div', { cls: 'doble cuidar' }, h('div', { cls: 'pila' }, !E.r && plan(), tarjetaCepillo(), juegos()), h('div', { cls: 'pila' }, E.r && plan(), !soloMira && album.tarjeta(['ortodoncia', 'alineadores'].some((k) => perfil().has(k))), marco.tarjeta(), cosas, lecturas()));
  }
  const tarjetaAlineadores = () => (perfil().has('alineadores') ? alineadores.tarjeta() : null);
  return { invitados, tarjetaGracias, filaInvitar, tarjetaAlineadores, usar, borrarTodo, borrarAlbum: album.borrarTodo, leer, tarjetaConsejo, tarjetaCepillo, avisoPreguntas, tarjetaFoto: marco.tarjeta, vista, conPlan: () => !!E.r, test };
};
