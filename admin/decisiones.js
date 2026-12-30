// Métricas para decidir, en /admin. Llena #metricas-nuevas (lo de todos los días) y #metricas-mas (el resto).
// Usa las funciones de admin/index.html: apiGet, escapeHtmlAdmin, linkWhatsapp, fmtArs. Los cálculos están en lib/metricasDecision.js.
(() => {
  const NUEVAS = document.getElementById('metricas-nuevas'), MAS = document.getElementById('metricas-mas');
  if (!NUEVAS && !MAS) return;
  const e = (x) => escapeHtmlAdmin(String(x ?? '')), num = (n) => Number(n || 0).toLocaleString('es-AR');
  const cant = (n, uno, varios) => `${num(n)} ${n === 1 ? uno : varios}`;
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const dia = (f) => { const d = new Date(`${f}T12:00:00`); return `${DIAS[d.getDay()]} ${d.getDate()}`; };
  const corta = (f) => (f ? f.split('-').reverse().join('/') : 'sin fecha');
  const plata = (ars, usd) => [ars > 0 || !(usd > 0) ? fmtArs(ars) : '', usd > 0 ? `US$ ${num(usd)}` : ''].filter(Boolean).join(' y ');
  const SACAR = 'Podés sacar turno acá: https://odfrancovinzon.vonn.com.ar/turnos o responder este mensaje y te lo damos nosotros.';
  const TEXTO = {
    lugar: `Tenemos lugar estos días y ya te toca volver. ${SACAR}`,
    seguir: `Quedó tu tratamiento para seguir y todavía no tenés el próximo turno. ${SACAR}`,
    orto: `Todavía no tenés turno para el próximo ajuste de ortodoncia. ${SACAR}`,
    cancelo: `Vimos que cancelaste tu turno. ¿Querés que busquemos otro? ${SACAR}`,
    volver: `Hace un tiempo que no te vemos. ¿Querés agendar un control? ${SACAR}`,
    app: 'Ya podés ver tus turnos y recibir recordatorios desde tu cuenta de Mi Consultorio: https://odfrancovinzon.vonn.com.ar/cuenta',
  };
  // Se abre WhatsApp con el mensaje escrito: lo lee y lo manda una persona.
  const escribir = (p, t) => (p.telefono ? `<a class="btn btn-outline md-b" target="_blank" rel="noopener" href="https://wa.me/${encodeURIComponent(p.telefono)}?text=${encodeURIComponent(`Hola ${String(p.nombre).split(' ')[0]}! Te escribimos del consultorio del Od. Franco Vinzón. ${TEXTO[t]}`)}">Escribirle</a>` : '');
  const verFicha = (p) => (p.ficha ? `<a class="btn btn-outline md-b" target="_blank" rel="noopener" href="/pacientes?id=${encodeURIComponent(p.ficha)}">Ficha</a>` : '');
  const fila = (p, dato, botones) => `<li><span class="md-q"><strong>${e(p.nombre)}</strong><small>${dato}</small></span><span class="md-bs">${botones}</span></li>`;
  function nombres(titulo, filas, todos = filas.length) {
    if (!filas.length) return '';
    const resto = filas.slice(5);
    return `<h3 class="mini-tit">${e(titulo)}</h3><ul class="md-l">${filas.slice(0, 5).join('')}</ul>${resto.length ? `<details class="more"><summary>Ver ${resto.length} más${todos > filas.length ? ` (son ${num(todos)} en total)` : ''}</summary><ul class="md-l">${resto.join('')}</ul></details>` : ''}`;
  }
  const tarjeta = ({ id, titulo, numero, frase, hacer, cuerpo = '', nota = '' }) => `<div class="card md-c" id="md-${id}"><h2>${e(titulo)}</h2><div class="md-cab"><span class="md-n">${numero}</span><p>${frase}</p></div>${hacer ? `<p class="md-h"><strong>Qué hacer:</strong> ${hacer}</p>` : ''}${cuerpo}${nota ? `<p class="hint md-nota">${nota}</p>` : ''}</div>`;
  // Con total (4º dato) la barra es la parte de ese total; sin él, se compara con la más larga.
  const barras = (filas) => { const mx = Math.max(1, ...filas.map((f) => f[1])); return `<ul class="hbars">${filas.map(([l, v, t, de]) => `<li><span>${e(l)}</span><span class="track"><span class="fill" style="width:${Math.round((v / (de || mx)) * 100)}%"></span></span><span class="v">${e(t ?? num(v))}</span></li>`).join('')}</ul>`; };
  const POCOS = 'Todavía hay pocos datos: tomalo como una idea, no como un número firme.';

  const T = {
    vacios(v) {
      const con = v.dias.filter((d) => d.libres.length), peor = [...con].sort((a, b) => b.libres.length - a.libres.length)[0];
      return tarjeta({ id: 'vacios', titulo: 'Lugares vacíos', numero: num(v.total),
        frase: v.total ? `${v.total === 1 ? 'lugar libre' : 'lugares libres'} en los próximos 14 días. El día con más lugar es el ${dia(peor.fecha)}, con ${peor.libres.length}.` : 'No quedan lugares libres en los días con turnos de las próximas dos semanas.',
        hacer: v.total && v.llamar.length ? 'ofrecerlos a quienes ya les toca volver y no tienen turno.' : '',
        cuerpo: (con.length ? `<ul class="md-l">${con.map((d) => `<li><span class="md-q"><strong>${dia(d.fecha)}</strong><small>${d.libres.slice(0, 6).join(', ')}${d.libres.length > 6 ? ` y ${d.libres.length - 6} más` : ''}</small></span><span class="v">${d.libres.length} de ${d.lugares}</span></li>`).join('')}</ul>` : '')
          + (v.total ? nombres('A quién ofrecérselos', v.llamar.map((p) => fila({ nombre: p.paciente }, e(`${p.que}, desde el ${corta(p.desde)}`), escribir({ nombre: p.nombre, telefono: p.telefono }, 'lugar')))) : ''),
        nota: v.sinTurnos.length ? `Sin ningún turno dado: ${v.sinTurnos.map(dia).join(', ')}. No se cuentan porque puede que no se trabaje.` : '' });
    },
    sinProximo(s) {
      const faltan = s.total - s.con, g = s.grupos;
      return tarjeta({ id: 'proximo', titulo: 'Se fueron sin el próximo turno', numero: num(faltan),
        frase: s.total ? `de ${cant(s.total, 'paciente atendido', 'pacientes atendidos')} este último mes con algo para seguir no ${faltan === 1 ? 'tiene' : 'tienen'} turno. Ya tienen: ${s.con}.` : 'En el último mes no hay atendidos con un tratamiento para seguir.',
        hacer: faltan ? 'escribirles ahora, y dar el próximo turno antes de que se vayan.' : '',
        cuerpo: (s.total ? barras([['Ortodoncia', g.orto.con, `${g.orto.con} de ${g.orto.total}`, g.orto.total], ['Tratamiento abierto', g.seguir.con, `${g.seguir.con} de ${g.seguir.total}`, g.seguir.total]].filter((_, i) => [g.orto, g.seguir][i].total)) : '')
          + nombres('Sin turno todavía', s.lista.map((p) => fila(p, `${p.grupo === 'orto' ? 'Ortodoncia' : 'Tratamiento para seguir'}, vino el ${corta(p.fecha)}`, escribir(p, p.grupo) + verFicha(p)))),
        nota: g.control.total ? `Otros ${g.control.total} solo necesitan un control más adelante. Se cuentan las visitas anotadas en la ficha.` : 'Se cuentan las visitas anotadas en la ficha.' });
    },
    deuda(d) {
      const viejaA = d.ARS.hasta180 + d.ARS.mas180, viejaU = d.USD.hasta180 + d.USD.mas180, usd = Object.values(d.USD).some((x) => x > 0), rec = d.recuperado;
      const tramos = [['Hasta 1 mes', 'hasta30'], ['1 a 3 meses', 'hasta90'], ['3 a 6 meses', 'hasta180'], ['Más de 6 meses', 'mas180'], ['De la ficha de papel', 'papel'], ['Sin fecha', 'sinFecha']].filter(([, k]) => d.ARS[k] > 0 || d.USD[k] > 0);
      return tarjeta({ id: 'deuda', titulo: 'Deuda por antigüedad', numero: plata(viejaA, viejaU),
        frase: `se deben hace más de 3 meses. Este mes se ${rec.ARS > 0 || rec.USD > 0 ? `recuperaron ${plata(rec.ARS, rec.USD)} de deuda vieja` : 'recuperó $0 de deuda vieja'}.`,
        hacer: d.lista.length ? 'empezar por los primeros de la lista: son los que más deben de lo viejo.' : '',
        cuerpo: barras(tramos.map(([l, k]) => [l, d.ARS[k], plata(d.ARS[k], d.USD[k])]))
          + nombres('A quién reclamar primero', d.lista.map((p) => fila(p, `${plata(p.ars, p.usd)}, ${p.desde ? `desde el ${corta(p.desde)}` : 'de la ficha de papel'}`, linkWhatsapp(p.telefono, p.nombre, 'deuda') + verFicha(p))), d.personas),
        nota: `Cada pago cancela primero lo más viejo.${usd ? ' Los dólares van aparte: las barras miden solo pesos.' : ''}${d.sinCotizacion ? ` Hay ${cant(d.sinCotizacion, 'pago', 'pagos')} en otra moneda sin cotización que no se ${d.sinCotizacion === 1 ? 'pudo' : 'pudieron'} descontar.` : ''}` });
    },
    sinPrecio(s) {
      return tarjeta({ id: 'precio', titulo: 'Trabajos sin precio', numero: num(s.total),
        frase: s.total ? `${s.total === 1 ? 'trabajo hecho espera' : 'trabajos hechos esperan'} que alguien cargue el valor.${s.lista[0].dias == null ? '' : ` El más viejo es de hace ${cant(s.lista[0].dias, 'día', 'días')}.`}` : 'Ningún trabajo quedó marcado para completar el precio.',
        hacer: s.total ? 'abrir la ficha y tocar "Cargarlo". Hasta entonces no figura en la deuda.' : '',
        cuerpo: nombres('Para completar', s.lista.map((p) => fila(p, `${e(p.trabajo)}, ${corta(p.fecha)}`, verFicha(p))), s.total) });
    },
    cancelaciones(c) {
      return tarjeta({ id: 'cancelaciones', titulo: 'Cancelaciones de último momento', numero: num(c.tardias),
        frase: c.tardias ? `${c.tardias === 1 ? 'turno se canceló' : 'turnos se cancelaron'} con menos de un día de aviso desde el ${corta(c.desde)}. ${c.rellenadas === 1 ? 'Se volvió a ocupar 1 lugar' : `Se volvieron a ocupar ${c.rellenadas} lugares`}.` : `Nadie canceló con menos de un día de aviso desde el ${corta(c.desde)}.`,
        hacer: c.lista.length ? 'ofrecerles otro turno a los que cancelaron y no sacaron uno nuevo.' : '',
        cuerpo: nombres('Cancelaron y no tienen otro turno', c.lista.map((p) => fila(p, `Tenía turno el ${corta(p.fecha)}`, escribir(p, 'cancelo') + verFicha(p)))),
        nota: `${cant(c.total, 'cancelación', 'cancelaciones')} en total, sin contar cambios de hora en el mismo día.${c.sinDato ? ` ${c.sinDato} no se ${c.sinDato === 1 ? 'pudo' : 'pudieron'} leer.` : ''}${c.tardias && c.pocos ? ` ${POCOS}` : ''}` });
    },
    ocupacion(o) {
      const firmes = o.celdas.filter((c) => c.porcentaje != null), orden = [...firmes].sort((a, b) => a.porcentaje - b.porcentaje), min = orden[0], max = orden.at(-1);
      const donde = (c) => `${DIAS[c.dia]}, ${o.franjas[c.franja].toLowerCase()}`, dias = [...new Set(o.celdas.map((c) => c.dia))], fr = o.franjas.map((_, i) => i).filter((i) => o.celdas.some((c) => c.franja === i));
      const celda = (d, f) => { const c = o.celdas.find((x) => x.dia === d && x.franja === f); return !c ? '<td class="md-x"></td>' : c.porcentaje == null ? '<td class="md-x">pocos datos</td>' : `<td class="md-x" style="background:rgba(30,58,95,${(c.porcentaje / 100 * 0.85).toFixed(2)});color:${c.porcentaje > 55 ? '#fff' : 'var(--navy)'}">${c.porcentaje}%</td>`; };
      return tarjeta({ id: 'ocupacion', titulo: 'Qué días y horas se llenan', numero: min ? `${min.porcentaje}%` : '—',
        frase: min ? `es la ocupación del momento más flojo: ${donde(min)}. El más lleno es ${donde(max)}, con ${max.porcentaje}%.` : 'Todavía no hay suficientes semanas para comparar.',
        hacer: min && min !== max ? 'ofrecer primero el horario flojo, y pensar en abrir más lugar donde siempre está lleno.' : '',
        cuerpo: o.celdas.length ? `<div class="table-wrap"><table class="md-g"><thead><tr><th>Día</th>${fr.map((f) => `<th>${e(o.franjas[f])}</th>`).join('')}</tr></thead><tbody>${dias.map((d) => `<tr><td>${DIAS[d]}</td>${fr.map((f) => celda(d, f)).join('')}</tr>`).join('')}</tbody></table></div>` : '',
        nota: 'Últimas 8 semanas, con el horario que está cargado hoy. No cuenta los días cerrados ni los que no tuvieron turnos.' });
    },
    online(o) {
      const fuera = o.fueraDeHora + o.cerrado;
      return tarjeta({ id: 'online', titulo: 'Turnos pedidos con el consultorio cerrado', numero: num(fuera),
        frase: o.total ? `de ${cant(o.total, 'turno online', 'turnos online')} de los últimos 90 días se ${fuera === 1 ? 'pidió' : 'pidieron'} cuando nadie atendía.` : 'Todavía no hay turnos pedidos online en los últimos 90 días.',
        hacer: o.total ? 'si es una parte importante, conviene mostrar más la agenda online (Instagram, WhatsApp, recepción).' : '',
        cuerpo: o.total ? barras([['Consultorio abierto', o.abierto], ['Ese día, fuera de hora', o.fueraDeHora], ['Día cerrado', o.cerrado]]) : '',
        nota: `${o.diasOnline == null ? '' : `Online piden para dentro de ${cant(o.diasOnline, 'día', 'días')}, en general. `}${o.diasConsultorio == null ? '' : `Los que da el consultorio son para dentro de ${cant(o.diasConsultorio, 'día', 'días')}. `}${o.total && o.pocos ? POCOS : ''}` });
    },
    app(a) {
      return tarjeta({ id: 'app', titulo: 'Atendidos que ya tienen la app', numero: num(a.con),
        frase: a.atendidos ? `de ${cant(a.atendidos, 'paciente atendido', 'pacientes atendidos')} en el último mes ${a.con === 1 ? 'tiene' : 'tienen'} cuenta en Mi Consultorio. La ${a.usan === 1 ? 'usó' : 'usaron'} ${a.usan} este mes.` : 'En el último mes no hay atendidos con DNI en la ficha.',
        hacer: a.lista.length ? 'mostrarles el QR en recepción cuando vengan. Estos son los próximos.' : '',
        cuerpo: nombres('Vienen pronto y no la tienen', a.lista.map((p) => fila(p, `Turno el ${dia(p.fecha)} a las ${p.hora}`, escribir(p, 'app')))),
        nota: `${a.sinDni ? `${a.sinDni} sin DNI en la ficha no se ${a.sinDni === 1 ? 'cuenta' : 'cuentan'}. ` : ''}${a.sinVerificar ? `${a.sinVerificar} con la cuenta sin verificar. ` : ''}Un familiar agregado cuenta como que la tiene.` });
    },
    retencion(r) {
      const mes = new Date(`${r.mes}-15T12:00:00`).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' }), g = r.grupos;
      return tarjeta({ id: 'retencion', titulo: 'Cuántos vuelven', numero: r.total ? num(r.volvieron) : '—',
        frase: r.total ? `de ${cant(r.total, 'paciente que vino', 'pacientes que vinieron')} en ${mes} ${r.volvieron === 1 ? 'volvió' : 'volvieron'} dentro de los 8 meses.` : `No hay visitas anotadas en ${mes} para comparar.`,
        hacer: r.lista.length ? 'invitar a un control a los que no volvieron nunca más.' : '',
        cuerpo: (r.total ? barras([['Primera visita anotada', g.primera.volvieron, `${g.primera.volvieron} de ${g.primera.total}`, g.primera.total], ['Ya habían venido', g.conocidos.volvieron, `${g.conocidos.volvieron} de ${g.conocidos.total}`, g.conocidos.total]]) : '') + nombres('No volvieron', r.lista.map((p) => fila(p, `Última visita: ${corta(p.fecha)}`, escribir(p, 'volver') + verFicha(p)))),
        nota: `Sin ortodoncia.${r.total && r.pocos ? ` ${POCOS}` : ''}` });
    },
  };
  // Una tarjeta que falle no se lleva puestas a las demás.
  const armar = (r, claves) => claves.filter((k) => r[k]).map((k) => { try { return T[k](r[k]); } catch (err) { console.error('métrica', k, err); return ''; } }).join('');

  const css = document.createElement('style');
  css.textContent = `#metricas-nuevas, #metricas-mas { grid-column: 1 / -1; min-width: 0; }
  .md-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px; align-items: start; } .md-grid > * { margin: 0; min-width: 0; } .md-grid > .md-todo { grid-column: 1 / -1; }
  .md-cab { display: flex; align-items: baseline; gap: 12px; flex-wrap: wrap; margin: 8px 0; } .md-cab p { flex: 1 1 190px; font-size: 14px; line-height: 1.45; margin: 0; } .md-n { font-size: 30px; font-weight: 700; line-height: 1.1; color: var(--navy); }
  .md-h { background: var(--cream); border-left: 3px solid var(--gold); border-radius: 0 10px 10px 0; padding: 9px 12px; font-size: 13px; margin: 8px 0; } .md-nota { margin: 12px 0 0; }
  .md-l { list-style: none; margin: 0; padding: 0; } .md-l li { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 0; border-bottom: 1px solid var(--line); font-size: 13px; } .md-l li:last-child { border-bottom: 0; }
  .md-q { min-width: 0; overflow-wrap: anywhere; } .md-q strong { display: block; color: var(--navy); } .md-q strong::first-letter { text-transform: uppercase; } .md-q small { color: var(--muted); font-size: 12px; } .md-l .v { font-weight: 700; color: var(--navy); white-space: nowrap; }
  .md-bs { display: flex; gap: 6px; flex-shrink: 0; } .md-bs .btn { padding: 6px 11px !important; font-size: 12px; text-decoration: none; white-space: nowrap; } .md-g td { text-transform: capitalize; } .md-g .md-x { text-align: center; text-transform: none; border: 2px solid #fff; border-radius: 8px; font-weight: 600; }
  @media (max-width: 979px) { .md-grid { grid-template-columns: minmax(0, 1fr); } }
  @media (max-width: 480px) { .md-bs { flex-direction: column; text-align: center; } }`;
  document.head.appendChild(css);

  let pedido = 0;
  const poner = (el, html) => { if (el) { el.classList.add('md-grid'); el.innerHTML = html; } };
  const aviso = (t) => `<p class="hint md-todo" role="status">${t} <button class="btn btn-outline md-otra" style="padding:5px 12px;font-size:11.5px;">Actualizar</button></p>`;
  async function cargar(forzar) {
    const mio = ++pedido; poner(NUEVAS || MAS, '<p class="hint md-todo" role="status">Calculando…</p>');
    let r = null; try { r = await apiGet('decisiones', forzar ? { forzar: 1 } : {}); } catch { /* se avisa abajo */ }
    if (mio !== pedido) return;
    if (!r?.ok) { poner(NUEVAS || MAS, aviso('No se pudieron calcular estas métricas.')); if (NUEVAS) poner(MAS, ''); }
    else { poner(NUEVAS, aviso(r.activa ? 'Qué está pasando y qué conviene hacer.' : 'Faltan las métricas de la agenda: todavía no están activadas o la base no respondió.') + armar(r, ['vacios', 'sinProximo', 'deuda', 'sinPrecio'])); poner(MAS, armar(r, ['cancelaciones', 'ocupacion', 'online', 'app', 'retencion'])); }
    document.querySelectorAll('.md-otra').forEach((b) => b.addEventListener('click', () => cargar(true)));
  }
  const app = document.getElementById('app'), abierto = () => !app.classList.contains('hidden');
  let visto = abierto(); if (visto) cargar();
  new MutationObserver(() => { const a = abierto(); if (a && !visto) cargar(); visto = a; }).observe(app, { attributes: true, attributeFilter: ['class'] });
})();
