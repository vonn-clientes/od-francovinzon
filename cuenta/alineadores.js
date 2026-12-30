// "Mis alineadores", en Inicio: por cuál va, el turno del próximo cambio y el reloj de cuando se los saca para comer.
// Los alineadores se cambian SIEMPRE en el consultorio, uno por turno: acá nunca se le dice al paciente que pase al siguiente.
// El número y el tiempo afuera quedan solo en su teléfono. Al servidor va únicamente a qué hora avisarle, y se borra al avisar.
window.Alineadores = ({ h, boton, I, hoja, cerrar, toast, redibujar, sacar, soloMira, estado, guardar, datos, quien, hoy, pedir, avisa }) => {
  const MIN = 6e4, ESPERA = 45, TOPE = 120; // afuera, hasta 2 horas por día: 22 puestos
  const A = () => estado().al || {}, pone = (x) => { estado().al = { ...A(), ...x }; guardar(); }, yo = () => quien().id === 'yo', vos = (a, b) => (yo() ? a : b);
  const dura = (m) => { const n = Math.max(0, Math.round(m)), hs = Math.floor(n / 60), r = n % 60; return !hs ? `${n} min` : `${hs} h${r ? ` ${r} min` : ''}`; };
  const linda = (f) => new Intl.DateTimeFormat('es-AR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(`${f}T12:00:00Z`)).replace(',', '');
  const afueraHoy = () => (A().f || {})[hoy()] || 0, // La última vez que vino: por la agenda o por lo anotado en su ficha (`hace`, en días).
    ultima = () => { const d = datos(), v = d.hace > 0 ? new Date(Date.parse(`${hoy()}T12:00:00Z`) - d.hace * 864e5).toISOString().slice(0, 10) : ''; return [d.anteriores?.[0]?.fecha || '', v].sort().at(-1); };

  function numeros() {
    const v = { n: A().n || 1, t: A().t || 0 }, paso = (k, min, max, txt) => { const b = h('b', { cls: 'num', 'aria-live': 'polite' }), ver = () => { b.textContent = v[k] ? String(v[k]) : 'No sé'; }, mueve = (d) => { v[k] = Math.max(min, Math.min(max, k === 't' && !v.t && d > 0 ? Math.max(v.n, 12) : v[k] + d)); if (k === 't' && v.t && v.t < v.n) v.t = d < 0 ? 0 : v.n; if (k === 'n' && v.t && v.n > v.t) v.n = v.t; ver(); }; ver(); return h('div', { cls: 'aln-paso' }, h('span', {}, txt), boton('', '−', () => mueve(-1), { 'aria-label': `Restar: ${txt}` }), b, boton('', '+', () => mueve(1), { 'aria-label': `Sumar: ${txt}` })); };
    hoja(vos('¿Por qué alineador vas?', `¿Por qué alineador va ${quien().nombre}?`), 'Si no sabés cuántos son en total, dejalo así.', paso('n', 1, 99, vos('Tengo puesto el', 'Tiene puesto el')), paso('t', 0, 99, 'Son en total'), boton('btn ancho', 'Guardar', () => { pone({ n: v.n, t: v.t, v: A().v ?? ultima() }); cerrar(); redibujar(); }));
  }
  function alSacar() {
    const cuando = Date.now() + ESPERA * MIN, hora = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Argentina/Buenos_Aires', hour: '2-digit' }).format(new Date(cuando)));
    pone({ s: Date.now() }); redibujar(); if (soloMira) return;
    if (!avisa() || (hora >= 0 && hora < 7)) { toast('Guardalos en su estuche'); return; } // de madrugada no se manda nada
    pedir('alineador', { id: quien().id, minutos: ESPERA }).then((r) => toast(r?.ok ? `Si se pasa la hora, te lo recordamos` : 'Guardalos en su estuche'));
  }
  function alPoner() {
    const m = (Date.now() - (A().s || Date.now())) / MIN, suma = (n) => { const f = A().f || {}, dias = Object.keys(f).sort().slice(-6); pone({ s: 0, f: { ...Object.fromEntries(dias.map((d) => [d, f[d]])), [hoy()]: Math.round((f[hoy()] || 0) + n) } }); redibujar(); };
    if (!soloMira) pedir('alineador', { id: quien().id, minutos: 0 });
    if (m <= 180) { suma(m); toast(afueraHoy() > TOPE ? 'Puestos. Por hoy, mejor dejarlos puestos' : 'Listo, puestos'); return; }
    // Seguro se olvidó de tocar el botón: no se inventa el tiempo.
    hoja('¿Cuánto estuvieron afuera?', 'Quedó marcado hace un rato largo.', h('div', { cls: 'tq' }, [['Menos de una hora', 40], ['Entre una y dos horas', 90], ['Más de dos horas', 150]].map(([t, n]) => boton('', t, () => { cerrar(); suma(n); }))));
  }
  function reloj() {
    const s = A().s, b = h('b', { cls: 'num' }), t = h('span'), caja = h('div', { cls: 'aln-reloj', role: 'timer' }, b, t); let id = 0;
    const ver = () => { if (id && !caja.isConnected) { clearInterval(id); return; } const m = (Date.now() - s) / MIN; b.textContent = dura(m); t.textContent = m >= ESPERA ? 'afuera. Cepillate y volvé a ponértelos' : 'afuera'; if (!yo() && m >= ESPERA) t.textContent = 'afuera. Un cepillado y a ponérselos'; caja.classList.toggle('largo', m >= ESPERA); }; ver(); id = setInterval(ver, 15000); return caja;
  }
  function tarjeta() {
    const a = A(), D = datos(), t = D.proximos?.[0], u = ultima(), h2 = h('h2', {}, vos('Mis alineadores', `Los alineadores de ${quien().nombre}`));
    if (!a.n) return h('section', { cls: 'aln' }, h2, h('p', {}, 'Por cuál vas, cuándo es el próximo cambio y un reloj para cuando te los sacás.'.replace('vas', vos('vas', 'va')).replace('te los sacás', vos('te los sacás', 'se los saca'))), boton('btn ancho', 'Empezar', numeros));
    const pregunta = u && u > (a.v || '') && (!a.t || a.n < a.t), fin = a.t && a.n >= a.t, cambio = t && /alinead|ortodon|ajuste/i.test(t.motivo || ''), hoyF = afueraHoy();
    return h('section', { cls: 'aln' }, h('div', { cls: 'aln-cab' }, h2, boton('enlace', 'Corregir', numeros)),
      h('p', { cls: 'aln-n' }, h('b', { cls: 'num' }, String(a.n)), a.t ? h('span', {}, `de ${a.t}`) : null), a.t > 0 && a.t <= 60 && h('div', { cls: 'aln-tira', role: 'img', 'aria-label': `Alineador ${a.n} de ${a.t}` }, Array.from({ length: a.t }, (_, i) => h('i', { cls: i < a.n - 1 ? 'ya' : i === a.n - 1 ? 'va' : '' }))),
      pregunta && h('div', { cls: 'aln-preg' }, h('p', {}, `${vos('¿Te pusieron', '¿Le pusieron')} el siguiente en la visita del ${linda(u)}?`), h('div', {}, boton('btn', 'Sí', () => { pone({ n: a.n + 1, v: u, s: 0 }); redibujar(); toast(a.t && a.n + 1 >= a.t ? '¡Es el último!' : `Ahora ${vos('vas', 'va')} por el ${a.n + 1}`); }), boton('btn suave', 'Todavía no', () => { pone({ v: u }); redibujar(); }))),
      h('div', { cls: 'aln-cambio' }, h('span', {}, t ? (cambio && !fin ? 'Próximo cambio' : 'Próximo turno') : fin ? vos('Vas por el último', 'Va por el último') : 'Próximo cambio'), h('b', {}, t ? `${linda(t.fecha)}, ${t.hora}` : fin ? 'Falta el turno para ver cómo quedó' : 'Falta sacar el turno'), !t && boton('btn suave', 'Sacar el turno', sacar)),
      a.s ? reloj() : null, a.s ? boton('btn ancho', vos('Ya me los puse', 'Ya se los puso'), alPoner) : boton('btn ancho', vos('Me los saqué para comer', 'Se los sacó para comer'), alSacar),
      hoyF > 0 && !a.s && h('p', { cls: 't-nota' }, hoyF <= TOPE ? `Hoy estuvieron ${dura(hoyF)} afuera. Vas bien: el tope es de 2 horas por día.`.replace('Vas bien', vos('Vas bien', 'Va bien')) : `Hoy estuvieron ${dura(hoyF)} afuera. Lo ideal es hasta 2 horas por día.`));
  }
  return { tarjeta };
};
