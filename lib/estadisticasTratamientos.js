// Estadísticas de lo que se hace en el consultorio, a partir de los movimientos pasados en limpio
// (assets/limpieza.js). Función pura: recibe las fichas ya leídas y la fecha de hoy (AAAA-MM-DD).
import '../assets/limpieza.js';

const L = globalThis.Limpieza;
const GRUPOS = {
  ortodoncia: ['ortodoncia_control', 'ortodoncia_armado', 'ortodoncia_retiro', 'contencion', 'alineadores'],
  restauraciones: ['restauracion', 'carilla', 'blanqueamiento'],
  endodoncia: ['conducto', 'perno'],
  protesis: ['corona', 'protesis', 'implante', 'placa_descanso'],
  cirugia: ['extraccion'],
  prevencion: ['limpieza', 'raspaje'],
  consultas: ['consulta', 'radiografia'],
};
const NOMBRE_GRUPO = { ortodoncia: 'Ortodoncia', restauraciones: 'Restauraciones y estética', endodoncia: 'Conductos y pernos', protesis: 'Prótesis, coronas e implantes', cirugia: 'Extracciones', prevencion: 'Limpieza y raspaje', consultas: 'Consultas y radiografías', otros: 'Otros' };
const grupoDe = (tipo) => Object.keys(GRUPOS).find((g) => GRUPOS[g].includes(tipo)) || 'otros';

function monto(texto) {
  const s = String(texto || '').replace(/[^\d,.-]/g, '');
  return parseFloat(s.replace(/\./g, '').replace(',', '.')) || 0;
}
function iso(f) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(f || '').trim());
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return /^\d{4}-\d{2}-\d{2}/.test(String(f || '')) ? String(f).slice(0, 10) : '';
}
function restarMeses(ym, n) {
  let [y, m] = ym.split('-').map(Number);
  m -= n;
  while (m <= 0) { m += 12; y -= 1; }
  return `${y}-${String(m).padStart(2, '0')}`;
}
const dias = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);

const mediana = (xs) => { if (!xs.length) return 0; const a = [...xs].sort((x, y) => x - y); const m = Math.floor(a.length / 2); return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
const cuantil = (xs, q) => { if (!xs.length) return 0; const a = [...xs].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.max(0, Math.round(q * (a.length - 1))))]; };
const DIAS_SEMANA = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
// ¿Se cerró el conducto? Un arreglo en otra pieza no cuenta. Si alguno de los dos no dice la pieza, se da por cerrado.
const CIERRAN_CONDUCTO = ['perno', 'corona', 'protesis', 'restauracion', 'extraccion'];
function conductoCerrado(visitas) {
  const cierres = visitas.flatMap((x) => x.trabajos).filter((t) => CIERRAN_CONDUCTO.includes(t.tipo));
  const piezas = visitas[0].trabajos.filter((t) => t.tipo === 'conducto').flatMap((t) => t.piezas || []);
  if (!piezas.length) return cierres.length > 0;
  return piezas.every((p) => cierres.some((t) => !t.piezas?.length || t.piezas.includes(p)));
}
const nombrePaciente = (f) => String(f.archivo || '').split(' - ')[0];

// conTurno: ids de fichas con un turno por venir. No van en las listas de "a quién llamar".
export function estadisticasTratamientos(fichas, hoy, conTurno = new Set()) {
  const mesActual = hoy.slice(0, 7);
  const meses = Array.from({ length: 12 }, (_, i) => restarMeses(mesActual, 11 - i));
  const desde12 = `${meses[0]}-01`;
  const porTipo = {}; const porGrupoMes = {}; const piezas = {}; const cobrado = {};
  const pacientesMes = {}; const ortoActivos = new Set(); const pendientes = [];
  let total = 0, categorizados = 0, dudas = 0;
  // Insights (ver más abajo): por paciente, sus visitas clínicas ordenadas.
  const precios = {}; const visitasDia = Array(7).fill(0); const cobradoDia = Array(7).fill(0);
  // El mes pasado hasta el mismo día que hoy: un mes a medio andar no se compara con uno entero.
  const mesAnterior = meses[10], topeAnterior = `${mesAnterior}-${hoy.slice(8, 10)}`;
  const aEstaAltura = { pacientes: new Set(), cobrado: 0, hecho: 0, delTrabajo: 0 };
  const delTrabajoMes = {}; // lo cobrado sin contar pagos de deuda de la ficha de papel
  const facturadoMes = {}; const cobradoMes = {}; const controlesMes = {}; const armadosMes = {};
  const orto = []; const conductosAbiertos = []; const pendValor = []; const planHecho = { total: 0, hechos: 0, dias: [] };
  const visitasPorPaciente = []; const cobradoPorPaciente = []; const noVolvieron = [];
  let cargosMismoDia = 0, cargosTotal = 0;

  for (const f of fichas || []) {
    const movs = Array.isArray(f.movimientos) ? f.movimientos : [];
    const limpios = L.ficha(movs);
    let ultima = null;
    const visitas = []; // { fecha, tipos:Set, pend, l }
    let cobradoPac = 0;
    const porDia = {}; // fecha -> { debe, haber }
    movs.forEach((m, i) => {
      const l0 = limpios[i]; const f0 = iso(m.fecha);
      if (!l0 || l0.categoria === 'anulado' || !f0 || f0 > hoy) return;
      // La deuda de una ficha de papel no es facturación del mes en que se anotó.
      const de = m.monedaDebe === 'USD' || m.saldoAnterior ? 0 : monto(m.debe), ha = m.monedaHaber === 'USD' ? 0 : monto(m.haber);
      porDia[f0] = porDia[f0] || { debe: 0, haber: 0, viejo: 0, pagoViejo: 0 }; porDia[f0].debe += de; porDia[f0].haber += ha;
      if (m.saldoAnterior && m.monedaDebe !== 'USD') { porDia[f0].viejo += monto(m.debe); porDia[f0].pagoViejo += ha; }
      cobradoPac += ha;
      const ym0 = f0.slice(0, 7);
      if (de > 0) facturadoMes[ym0] = (facturadoMes[ym0] || 0) + de;
      if (ha > 0) { cobradoMes[ym0] = (cobradoMes[ym0] || 0) + ha; cobradoDia[new Date(`${f0}T12:00:00Z`).getUTCDay()] += ha; }
      const tiposFila = [...new Set((l0.trabajos || []).map((t) => t.tipo))];
      if (['pago', 'vacio', 'plan', 'solo_pendiente'].includes(l0.categoria) && !tiposFila.length) {
        if (l0.pendiente) visitas.push({ fecha: f0, tipos: new Set(), pend: l0.pendiente, soloPend: true });
        return;
      }
      if (tiposFila.length === 1 && de >= 5000) (precios[tiposFila[0]] = precios[tiposFila[0]] || []).push({ v: de, ym: ym0 });
      const v = visitas.find((x) => x.fecha === f0 && !x.soloPend);
      if (v) { tiposFila.forEach((t) => v.tipos.add(t)); v.trabajos.push(...(l0.trabajos || [])); if (l0.pendiente) v.pend = l0.pendiente; }
      else visitas.push({ fecha: f0, tipos: new Set(tiposFila), trabajos: [...(l0.trabajos || [])], pend: l0.pendiente || '' });
    });
    for (const [f0, x] of Object.entries(porDia)) {
      // Lo que ese día pagó de más sobre lo hecho cancela primero la deuda de papel cargada ese mismo día.
      const sobra = Math.max(0, x.haber - x.pagoViejo - x.debe);
      const delTrabajo = x.haber - x.pagoViejo - Math.min(sobra, Math.max(0, x.viejo - x.pagoViejo));
      const ym = f0.slice(0, 7); delTrabajoMes[ym] = (delTrabajoMes[ym] || 0) + delTrabajo;
      if (ym === mesAnterior && f0 <= topeAnterior) { aEstaAltura.cobrado += x.haber; aEstaAltura.hecho += x.debe; aEstaAltura.delTrabajo += delTrabajo; }
      if (x.debe > 0) { cargosTotal += 1; if (delTrabajo >= x.debe) cargosMismoDia += 1; }
    }
    visitas.sort((a, b) => a.fecha.localeCompare(b.fecha));
    const clin = visitas.filter((x) => !x.soloPend);
    clin.forEach((x) => { visitasDia[new Date(`${x.fecha}T12:00:00Z`).getUTCDay()] += 1; const ym = x.fecha.slice(0, 7);
      if (x.tipos.has('ortodoncia_control')) controlesMes[ym] = (controlesMes[ym] || 0) + 1;
      if (x.tipos.has('ortodoncia_armado')) armadosMes[ym] = (armadosMes[ym] || 0) + 1; });
    if (clin.length) {
      visitasPorPaciente.push(clin.length); cobradoPorPaciente.push(cobradoPac);
      const esOrto = clin.some((x) => [...x.tipos].some((t) => GRUPOS.ortodoncia.includes(t)));
      const ultimaV = clin[clin.length - 1].fecha;
      if (esOrto) {
        const terminado = clin.some((x) => x.tipos.has('ortodoncia_retiro') || x.tipos.has('contencion'));
        const ultOrto = [...clin].reverse().find((x) => [...x.tipos].some((t) => GRUPOS.ortodoncia.includes(t))).fecha;
        const sin = dias(ultOrto, hoy);
        orto.push({ id: f.id, paciente: nombrePaciente(f), estado: terminado ? 'terminado' : sin <= 60 || conTurno.has(f.id) ? 'activo' : 'riesgo', diasSinControl: sin, ultimo: ultOrto });
      } else if (clin.length === 1 && dias(ultimaV, hoy) > 60 && !conTurno.has(f.id)) noVolvieron.push({ id: f.id, paciente: nombrePaciente(f), ultimaVisita: ultimaV });
      // Conducto sin terminar: el último conducto hace 30+ días y después nada que lo cierre.
      const iC = clin.map((x) => x.tipos.has('conducto')).lastIndexOf(true);
      if (iC >= 0 && dias(clin[iC].fecha, hoy) >= 30 && !conTurno.has(f.id) && !conductoCerrado(clin.slice(iC))) {
        conductosAbiertos.push({ id: f.id, paciente: nombrePaciente(f), fecha: clin[iC].fecha, dias: dias(clin[iC].fecha, hoy) });
      }
      // Plan -> hecho: lo que quedó pendiente (hace 45+ días) ¿se hizo en los 90 días siguientes?
      visitas.forEach((x, k) => {
        if (!x.pend || dias(x.fecha, hoy) < 45) return;
        const tp = L.tipos(x.pend).filter((t) => !['consulta', 'ajuste'].includes(t));
        if (!tp.length) return;
        planHecho.total += 1;
        const hecho = visitas.slice(k + 1).find((y) => dias(x.fecha, y.fecha) <= 90 && tp.some((t) => y.tipos.has(t)));
        if (hecho) { planHecho.hechos += 1; planHecho.dias.push(dias(x.fecha, hecho.fecha)); }
      });
      const ult = visitas[visitas.length - 1];
      if (ult && ult.pend) pendValor.push({ tipos: L.tipos(ult.pend).filter((t) => t !== 'ajuste') });
    }
    movs.forEach((m, i) => {
      const l = limpios[i]; const fecha = iso(m.fecha);
      if (!l || l.categoria === 'anulado' || !fecha || fecha > hoy) return;
      const debe = monto(m.debe);
      // Lo cargado como costo (Debe), también en filas de pago o sin trabajo ("Entrega x ortodoncia $1.300.000").
      if (debe > 0 && !m.saldoAnterior && fecha >= desde12) {
        const base = l.categoria === 'pago' ? ((l.concepto || [])[0] || 'otro') : l.categoria;
        const g = grupoDe(base); const mon = m.monedaDebe === 'USD' ? 'USD' : 'ARS';
        cobrado[g] = cobrado[g] || { ARS: 0, USD: 0 }; cobrado[g][mon] += debe;
      }
      if (['vacio', 'pago'].includes(l.categoria)) return;
      if (l.categoria === 'plan' || l.categoria === 'solo_pendiente') { if (!ultima || fecha >= ultima.fecha) ultima = { fecha, pendiente: l.pendiente }; return; }
      total += 1;
      if (l.duda) dudas += 1; else categorizados += 1;
      if (!ultima || fecha >= ultima.fecha) ultima = { fecha, pendiente: l.pendiente || '', motivo: l.motivo };
      const trabajos = Array.isArray(l.trabajos) ? l.trabajos : [];
      const tipos = [...new Set(trabajos.map((t) => t.tipo))];
      for (const t of tipos) {
        porTipo[t] = porTipo[t] || { veces: 0, pacientes: new Set(), ultimos12: 0 };
        porTipo[t].veces += 1; porTipo[t].pacientes.add(f.id);
        if (fecha >= desde12) porTipo[t].ultimos12 += 1;
      }
      const grupos = [...new Set(tipos.map(grupoDe))];
      const ym = fecha.slice(0, 7);
      if (ym === mesAnterior && fecha <= topeAnterior) aEstaAltura.pacientes.add(f.id);
      if (meses.includes(ym)) {
        for (const g of grupos) { porGrupoMes[g] = porGrupoMes[g] || {}; porGrupoMes[g][ym] = (porGrupoMes[g][ym] || 0) + 1; }
        pacientesMes[ym] = pacientesMes[ym] || new Set(); pacientesMes[ym].add(f.id);
      }
      const piezasFila = new Set();
      for (const t of trabajos) if (!GRUPOS.ortodoncia.includes(t.tipo)) for (const p of t.piezas || []) piezasFila.add(p);
      for (const p of piezasFila) piezas[p] = (piezas[p] || 0) + 1;
      if (tipos.some((t) => GRUPOS.ortodoncia.includes(t)) && dias(fecha, hoy) <= 90) ortoActivos.add(f.id);
    });
    if (ultima && ultima.pendiente && dias(ultima.fecha, hoy) >= 45 && !conTurno.has(f.id)) {
      pendientes.push({ id: f.id, paciente: String(f.archivo || '').split(' - ')[0], ultimaVisita: ultima.fecha, diasSinVenir: dias(ultima.fecha, hoy), pendiente: ultima.pendiente });
    }
  }
  const tipos = Object.entries(porTipo).map(([tipo, v]) => ({ tipo, nombre: L.NOMBRES[tipo] || tipo, grupo: grupoDe(tipo), veces: v.veces, pacientes: v.pacientes.size, ultimos12: v.ultimos12 }))
    .sort((a, b) => b.veces - a.veces);
  return {
    generado: hoy, meses,
    calidad: { movimientos: total, categorizados, dudas },
    tipos,
    grupos: Object.keys(NOMBRE_GRUPO).map((g) => ({ grupo: g, nombre: NOMBRE_GRUPO[g], porMes: meses.map((ym) => porGrupoMes[g]?.[ym] || 0) })).filter((g) => g.porMes.some(Boolean)),
    pacientesPorMes: meses.map((ym) => pacientesMes[ym]?.size || 0),
    piezas: Object.entries(piezas).map(([p, n]) => ({ pieza: Number(p), veces: n })).sort((a, b) => b.veces - a.veces).slice(0, 12),
    cobradoPorGrupo: Object.entries(cobrado).map(([g, v]) => ({ grupo: g, nombre: NOMBRE_GRUPO[g], ARS: Math.round(v.ARS), USD: Math.round(v.USD) })).sort((a, b) => b.ARS - a.ARS),
    ortodonciaActivos: ortoActivos.size,
    pendientes: pendientes.sort((a, b) => a.diasSinVenir - b.diasSinVenir).slice(0, 100), pendientesTotal: pendientes.length,
    mesAnteriorHastaHoy: { pacientes: aEstaAltura.pacientes.size, cobrado: Math.round(aEstaAltura.cobrado), porcentaje: aEstaAltura.hecho ? Math.round((aEstaAltura.delTrabajo / aEstaAltura.hecho) * 100) : null },
    ...insights(),
  };
  function insights() {
    const precioTipo = Object.entries(precios).filter(([, xs]) => xs.length >= 3).map(([tipo, xs]) => {
      const vals = xs.map((x) => x.v); const recientes = xs.filter((x) => x.ym >= meses[meses.length - 2]).map((x) => x.v);
      return { tipo, nombre: L.NOMBRES[tipo] || tipo, casos: xs.length, mediana: Math.round(mediana(vals)), p25: Math.round(cuantil(vals, 0.25)), p75: Math.round(cuantil(vals, 0.75)), reciente: recientes.length >= 4 ? Math.round(mediana(recientes)) : null };
    }).sort((a, b) => b.casos - a.casos);
    const precioDe = Object.fromEntries(precioTipo.map((p) => [p.tipo, p.reciente || p.mediana]));
    const ortoActivos = orto.filter((o) => o.estado === 'activo').length;
    const cobrados = [...cobradoPorPaciente].sort((a, b) => b - a); const totalCobrado = cobrados.reduce((a, b) => a + b, 0);
    const top10 = cobrados.slice(0, Math.max(1, Math.round(cobrados.length * 0.1))).reduce((a, b) => a + b, 0);
    const pendTipos = {}; let pendPesos = 0;
    pendValor.forEach((p) => p.tipos.forEach((t) => { pendTipos[t] = (pendTipos[t] || 0) + 1; pendPesos += precioDe[t] || 0; }));
    return {
      ortodoncia: {
        activos: ortoActivos, enRiesgo: orto.filter((o) => o.estado === 'riesgo').length, terminados: orto.filter((o) => o.estado === 'terminado').length,
        riesgo: orto.filter((o) => o.estado === 'riesgo').sort((a, b) => a.diasSinControl - b.diasSinControl).slice(0, 60),
        controlesPorMes: meses.map((ym) => controlesMes[ym] || 0), armadosPorMes: meses.map((ym) => armadosMes[ym] || 0),
        ingresoMensualEstimado: Math.round(ortoActivos * (precioDe.ortodoncia_control || 0)), precioControl: precioDe.ortodoncia_control || 0,
      },
      precios: precioTipo,
      conductosAbiertos: conductosAbiertos.sort((a, b) => a.dias - b.dias).slice(0, 60), conductosAbiertosTotal: conductosAbiertos.length,
      pendientesValor: { pacientes: pendValor.filter((p) => p.tipos.length).length, pesos: Math.round(pendPesos), porTipo: Object.entries(pendTipos).map(([t, n]) => ({ tipo: t, nombre: L.NOMBRES[t] || t, veces: n })).sort((a, b) => b.veces - a.veces) },
      planHecho: { total: planHecho.total, hechos: planHecho.hechos, porcentaje: planHecho.total ? Math.round((planHecho.hechos / planHecho.total) * 100) : null, diasMediana: Math.round(mediana(planHecho.dias)) },
      pagos: { mismoDia: cargosTotal ? Math.round((cargosMismoDia / cargosTotal) * 100) : null, facturadoPorMes: meses.map((ym) => Math.round(facturadoMes[ym] || 0)), cobradoPorMes: meses.map((ym) => Math.round(cobradoMes[ym] || 0)),
        porcentajePorMes: meses.map((ym) => (facturadoMes[ym] ? Math.round(((delTrabajoMes[ym] || 0) / facturadoMes[ym]) * 100) : null)) },
      semana: [1, 2, 3, 4, 5, 6].map((d) => ({ dia: DIAS_SEMANA[d], visitas: visitasDia[d], cobrado: Math.round(cobradoDia[d]) })),
      frecuencia: {
        promedio: visitasPorPaciente.length ? Math.round((visitasPorPaciente.reduce((a, b) => a + b, 0) / visitasPorPaciente.length) * 10) / 10 : 0,
        grupos: [['1 visita', (n) => n === 1], ['2 a 3', (n) => n >= 2 && n <= 3], ['4 a 6', (n) => n >= 4 && n <= 6], ['7 o más', (n) => n >= 7]].map(([nombre, ok]) => ({ nombre, pacientes: visitasPorPaciente.filter(ok).length })),
        top10Porcentaje: totalCobrado ? Math.round((top10 / totalCobrado) * 100) : null,
        noVolvieron: noVolvieron.length, noVolvieronLista: noVolvieron.sort((a, b) => b.ultimaVisita.localeCompare(a.ultimaVisita)).slice(0, 60),
      },
    };
  }
}
