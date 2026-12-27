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

export function estadisticasTratamientos(fichas, hoy) {
  const mesActual = hoy.slice(0, 7);
  const meses = Array.from({ length: 12 }, (_, i) => restarMeses(mesActual, 11 - i));
  const desde12 = `${meses[0]}-01`;
  const porTipo = {}; const porGrupoMes = {}; const piezas = {}; const cobrado = {};
  const pacientesMes = {}; const ortoActivos = new Set(); const pendientes = [];
  let total = 0, categorizados = 0, dudas = 0;

  for (const f of fichas || []) {
    const movs = Array.isArray(f.movimientos) ? f.movimientos : [];
    const limpios = L.ficha(movs);
    let ultima = null;
    movs.forEach((m, i) => {
      const l = limpios[i]; const fecha = iso(m.fecha);
      if (!l || ['anulado', 'vacio', 'pago'].includes(l.categoria) || !fecha || fecha > hoy) return;
      if (l.categoria === 'plan' || l.categoria === 'solo_pendiente') { if (!ultima || fecha >= ultima.fecha) ultima = { fecha, pendiente: l.pendiente }; return; }
      total += 1;
      if (l.duda) dudas += 1; else categorizados += 1;
      if (!ultima || fecha >= ultima.fecha) ultima = { fecha, pendiente: l.pendiente || '', motivo: l.motivo };
      const tipos = [...new Set(l.trabajos.map((t) => t.tipo))];
      for (const t of tipos) {
        porTipo[t] = porTipo[t] || { veces: 0, pacientes: new Set(), ultimos12: 0 };
        porTipo[t].veces += 1; porTipo[t].pacientes.add(f.id);
        if (fecha >= desde12) porTipo[t].ultimos12 += 1;
      }
      const grupos = [...new Set(tipos.map(grupoDe))];
      const ym = fecha.slice(0, 7);
      if (meses.includes(ym)) {
        for (const g of grupos) { porGrupoMes[g] = porGrupoMes[g] || {}; porGrupoMes[g][ym] = (porGrupoMes[g][ym] || 0) + 1; }
        pacientesMes[ym] = pacientesMes[ym] || new Set(); pacientesMes[ym].add(f.id);
      }
      for (const t of l.trabajos) if (!GRUPOS.ortodoncia.includes(t.tipo)) for (const p of t.piezas || []) piezas[p] = (piezas[p] || 0) + 1;
      if (tipos.some((t) => GRUPOS.ortodoncia.includes(t)) && dias(fecha, hoy) <= 90) ortoActivos.add(f.id);
      // Lo que se cobró (columna Debe) por grupo, separado por moneda: no se mezclan pesos y dólares.
      const debe = monto(m.debe);
      if (debe > 0 && fecha >= desde12) {
        const g = grupoDe(l.categoria); const mon = m.monedaDebe === 'USD' ? 'USD' : 'ARS';
        cobrado[g] = cobrado[g] || { ARS: 0, USD: 0 }; cobrado[g][mon] += debe;
      }
    });
    if (ultima && ultima.pendiente && dias(ultima.fecha, hoy) >= 45) {
      pendientes.push({ id: f.id, paciente: f.archivo || '', ultimaVisita: ultima.fecha, diasSinVenir: dias(ultima.fecha, hoy), pendiente: ultima.pendiente });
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
    pendientes: pendientes.sort((a, b) => a.diasSinVenir - b.diasSinVenir).slice(0, 100),
  };
}
