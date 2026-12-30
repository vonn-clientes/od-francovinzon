// Motor puro para mutar fichas con la estructura devuelta por obtenerFicha.
import { randomUUID, createHash } from 'node:crypto';
import { limpiarTrabajos } from './interpreteVisita.js';
import { limpiarCambios } from './interpreteOdontograma.js';

export const CAMPOS = new Set(['nombre','apellido','dni','fechaNacimiento','domicilio','localidad','obraSocial','nAfiliado','plan','telefono','planTratamiento']);
const MAYUSCULAS = new Set(['nombre','apellido','domicilio','localidad','obraSocial','plan','planTratamiento']);
const copia = (x) => structuredClone(x ?? {});
const texto = (x) => String(x ?? '').trim();
const titulo = (x) => String(x ?? '').toLowerCase().replace(/(^|[^\p{L}])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
const formatearDni = (x) => { const crudo=String(x??'').trim(); if(!crudo||crudo==='-'||/[^\d.\s]/.test(crudo)) return crudo; const d=crudo.replace(/\D/g,''); return d ? d.replace(/\B(?=(\d{3})+(?!\d))/g,'.') : crudo; };
const mayusculas = (x) => x == null ? x : String(x).toUpperCase();
export function parsearImporteAR(valor) {
  let t = String(valor == null ? '' : valor).replace(/[^\d.,-]/g, '');
  if (!t) return 0;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  const n = parseFloat(t); return Number.isFinite(n) ? n : 0;
}
const numero = (v) => Number(v) > 0 ? Number(v) : 0;
function fechaHoy(ahora) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone:'America/Argentina/Buenos_Aires', year:'numeric', month:'2-digit', day:'2-digit' });
  return f.format(new Date(ahora));
}
function fechaISO(s) {
  const t = texto(s), m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
  if (m) return `${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;
  return /^\d{4}-\d\d-\d\d/.test(t) ? t.slice(0,10) : t;
}
function money(n) { const redondeado=Math.round((n + Math.sign(n)*Number.EPSILON)*100)/100; return (redondeado<0?'-':'') + '$' + new Intl.NumberFormat('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2}).format(Math.abs(redondeado)); }
const fechaMovimiento = (m) => {
  const d = fechaISO(m.fecha);
  return /^\d{4}-\d\d-\d\d$/.test(d) ? d : null;
};
const formatoEnteroAR = (n) => { const entero=Math.round(n); return new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 }).format(Object.is(entero,-0)?0:entero); };
export function recalcularDerivados(ficha, { ahora = new Date() } = {}) {
  const f = copia(ficha), movimientos = f.movimientos || [], activos = movimientos.filter(m => !m.anulado && !/^\[ANULADO\]/.test(m.tratamiento));
  let saldoAcumulado = 0;
  for (const m of movimientos) {
    const anulado = m.anulado || /^\[ANULADO\]/.test(m.tratamiento || '');
    saldoAcumulado += anulado ? 0 : parsearImporteAR(m.debe) - parsearImporteAR(m.haber);
    m.saldo = money(saldoAcumulado);
  }
  let total=0,pagado=0,ultimoPago=null,ultimoMovimiento=null;
  for (const m of activos) {
    total += parsearImporteAR(m.debe);
    const haber = parsearImporteAR(m.haber);
    pagado += haber;
    const d = fechaMovimiento(m);
    if (d && (!ultimoMovimiento || d > ultimoMovimiento)) ultimoMovimiento=d;
    if (d && haber > 0 && (!ultimoPago || d > ultimoPago)) ultimoPago=d;
  }
  const saldo=total-pagado, alDia=Math.abs(saldo)<0.005, aFavor=saldo<=-0.005;
  const origen=ultimoPago||ultimoMovimiento;
  const dias=origen ? Math.max(0, Math.floor((Date.parse(fechaHoy(ahora)+'T00:00:00Z')-Date.parse(origen+'T00:00:00Z'))/86400000)) : '';
  f.financiero={...(f.financiero||{}),total:money(total),pagado:money(pagado),saldo:money(saldo),alDiaTexto:alDia?'✅ AL DÍA':aFavor?`🟢 A FAVOR $${formatoEnteroAR(-saldo)}`:`🔴 DEBE $${formatoEnteroAR(saldo)}`,diasSinPagoTexto:alDia?'':dias === ''?'':String(dias)};
  return f;
}
export function asegurarIds(ficha) {
  const f=copia(ficha);
  for (const k of ['movimientos','prestacionesObraSocial']) f[k]=(f[k]||[]).map((x,i)=>({...x,id:x.id||createHash('sha256').update(`${f.id||''}|${k}|${JSON.stringify(x)}|${i}`).digest('hex').slice(0,32)}));
  return f;
}
// Fusión determinista de snapshots: conserva los datos del destino y completa solo
// campos vacíos; los historiales del origen se anexan con IDs preservados.
export function fusionarFichas(destino, origen, camposElegidos = {}, { ahora = new Date() } = {}) {
  const d = asegurarIds(destino), o = asegurarIds(origen);
  d.campos = { ...(d.campos || {}) };
  for (const [campo, valor] of Object.entries(o.campos || {})) {
    if (d.campos[campo] == null || String(d.campos[campo]).trim() === '') d.campos[campo] = valor;
  }
  for (const [campo, valor] of Object.entries(camposElegidos || {})) {
    if (CAMPOS.has(campo) && valor != null) d.campos[campo] = valor;
  }
  for (const k of ['movimientos', 'prestacionesObraSocial']) {
    const existentes = new Set((d[k] || []).map(x => x.id));
    const lista = [...(d[k] || [])];
    // El origen trae sus propias filas: se renumeran para no pisar las del destino.
    for (const x of (o[k] || [])) {
      if (existentes.has(x.id)) continue;
      lista.push({ ...x, fila: siguienteFila(lista) });
    }
    d[k] = lista;
  }
  // Tratamientos: se conservan los de las dos fichas (cada uno tiene su propio id).
  if (o.odontograma?.length) {
    const idsOg = new Set((d.odontograma || []).map((x) => x.id));
    d.odontograma = [...(d.odontograma || []), ...o.odontograma.filter((x) => !idsOg.has(x.id))].slice(-400);
  }
  if (o.tratamientos?.length) {
    const ids = new Set((d.tratamientos || []).map((x) => x.id));
    d.tratamientos = [...(d.tratamientos || []), ...o.tratamientos.filter((x) => !ids.has(x.id))];
  }
  return recalcularDerivados(d, { ahora });
}
// Número de fila propio (ya no depende de Google Sheets): sigue siendo la clave que usa el front y la tabla movimientos (fila_origen).
function siguienteFila(xs) { return Math.max(17, ...xs.map(x => Number(x.fila) || 0)) + 1; }
function encontrar(items, body) { return items.findIndex(x => body.idRegistro ? x.id===body.idRegistro : Number(x.fila)===Number(body.fila)); }
// Localidad escrita a mano -> la forma correcta del desplegable (assets/combo-localidad.js; si se
// agrega una opción allá, agregarla acá). "C Del U", "Cdel U", "C de Lu", "Concepcion del uruguay" =
// Concepción del Uruguay; "Gchu" = Gualeguaychú; se ignora tilde, mayúsculas y "Entre Ríos". Lo que
// no coincide (otra localidad) no se toca.
const LOCALIDADES_OK = ['Concepción del Uruguay', 'Gualeguaychú', 'San José', 'Caseros', 'Urdinarrain', 'San Justo', 'Colón', 'Basavilbaso', 'Villa Elisa', 'Pronunciamiento'];
const claveLocalidad = (v) => String(v ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '');
const POR_CLAVE = new Map(LOCALIDADES_OK.map((l) => [claveLocalidad(l), l]));
POR_CLAVE.set('gchu', 'Gualeguaychú');
POR_CLAVE.set('gualeguaychu', 'Gualeguaychú');
export function localidadCanonica(valor) {
  const k = claveLocalidad(valor).replace(/(entrerios|er)$/, '');
  if (/^c(onc(epcion)?)?(d(el?)?)?u(ruguay|y)?$/.test(k) || k === 'concepcion') return 'Concepción del Uruguay';
  return POR_CLAVE.get(k) || valor;
}
const comparable = (s) => texto(s).normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
const mismoTexto = (a, b) => texto(a) !== '' && comparable(a) === comparable(b);
// Trabajos por pieza de un movimiento (para odontograma y estadísticas). Si está anulado o alguien
// cambió el motivo a mano, ya no valen: describían otra cosa.
export function trabajosVigentes(m) {
  if (!m || m.anulado || !Array.isArray(m.trabajos) || !mismoTexto(m.trabajosMotivo, m.tratamiento)) return [];
  return m.trabajos;
}
// Visita contada en el chat: uno o más movimientos (uno por cada forma de pago) que se guardan juntos.
// visitaId hace que reintentar un guardado dudoso reemplace lo anterior en vez de duplicarlo.
const COBERTURAS = new Set(['obra_social', 'a_completar']);
function guardarVisita(xs, b, ahoraVisita = new Date()) {
  if (!/^[a-f0-9]{32}$/.test(b.visitaId || '')) throw Error('Visita inválida.');
  const fm = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(texto(b.fecha));
  const fIso = fm ? `${fm[3]}-${fm[2].padStart(2, '0')}-${fm[1].padStart(2, '0')}` : '';
  if (!fm || Number.isNaN(Date.parse(`${fIso}T12:00:00Z`)) || new Date(`${fIso}T12:00:00Z`).toISOString().slice(0, 10) !== fIso || fIso < '2000-01-01') throw Error('Revisá la fecha.');
  if (fIso > fechaHoy(ahoraVisita)) throw Error('La fecha no puede ser futura.');
  const nuevos = Array.isArray(b.movimientos) ? b.movimientos : [];
  if (!nuevos.length || nuevos.length > 6 || nuevos.some((n) => !n || typeof n !== 'object' || !texto(n.tratamiento))) throw Error('Falta el motivo.');
  for (const n of nuevos) for (const k of ['debe', 'haber']) { const v = parsearImporteAR(n[k]); if (!(v >= 0) || v > 1e9) throw Error('Revisá los montos.'); }
  const previos = xs.filter((m) => m.visitaId === b.visitaId);
  if (previos.some((m) => m.anulado)) throw Error('Esta visita ya se había guardado y después se anuló. Volvé a la lista, abrí la ficha y cargala de nuevo.');
  const lista = xs.filter((m) => m.visitaId !== b.visitaId);
  nuevos.forEach((n, i) => {
    const x = { id: previos[i]?.id || randomUUID(), fila: previos[i]?.fila || siguienteFila([...xs, ...lista]), visitaId: b.visitaId,
      fecha: b.fecha, tratamiento: texto(n.tratamiento).slice(0, 300), debe: money(parsearImporteAR(n.debe)), haber: money(parsearImporteAR(n.haber)), formaPago: String(n.formaPago || '').slice(0, 40).toUpperCase() };
    for (const k of ['monedaDebe', 'monedaHaber', 'aplicaA']) if (n[k] !== undefined) x[k] = ['ARS', 'USD'].includes(n[k]) ? n[k] : '';
    if (n.cotizacion !== undefined) x.cotizacion = numero(n.cotizacion) || '';
    // Por qué quedó en $0: lo cubre la obra social, o falta que la secretaria cargue el valor.
    if (i === 0 && COBERTURAS.has(n.cobertura)) x.cobertura = n.cobertura;
    // Deuda de una ficha de papel que recién ahora se anota: suma al saldo, no es trabajo de ese día.
    if (n.saldoAnterior === true) x.saldoAnterior = true;
    if (i === 0) { x.trabajos = limpiarTrabajos(b.trabajos); x.trabajosMotivo = x.tratamiento; x.proximoTurno = texto(b.proximoTurno).slice(0, 300); }
    lista.push(x);
  });
  return lista;
}
// Fecha de tratamiento "aaaa-mm-dd" real y que no sea futura.
function fechaTratamiento(valor, nombre, ahora) {
  const t = texto(valor), d = new Date(`${t}T00:00:00Z`);
  if (!/^\d{4}-\d\d-\d\d$/.test(t) || !Number.isFinite(d.getTime()) || d.toISOString().slice(0, 10) !== t || t < '1900-01-01') throw Error(`Revisá la fecha de ${nombre}.`);
  if (t > fechaHoy(ahora)) throw Error(`La fecha de ${nombre} no puede ser futura.`);
  return t;
}
// Tratamientos con inicio y fin: { id, nombre, inicio, fin }. fin vacío = en curso.
// Viven solo en la ficha de Supabase (la planilla de Google no tiene dónde guardarlos).
function aplicarTratamiento(lista, accion, b, ahora) {
  const xs = lista || [];
  let i = xs.findIndex((x) => x.id === b.idRegistro);
  if (accion === 'tratamiento-agregar') {
    // El id lo manda la pantalla: si se reintenta un guardado dudoso no se duplica.
    if (i >= 0) return { lista: xs, id: xs[i].id, antes: copia(xs[i]), despues: copia(xs[i]) };
    xs.push({ id: /^[\w-]{8,64}$/.test(b.idRegistro || '') ? b.idRegistro : randomUUID(), nombre: '', inicio: '', fin: '' });
    i = xs.length - 1;
  } else if (i < 0) throw Error('Tratamiento no encontrado.');
  const x = xs[i], antes = accion === 'tratamiento-agregar' ? null : copia(x);
  if (accion === 'tratamiento-eliminar') { xs.splice(i, 1); return { lista: xs, id: x.id, antes, despues: null }; }
  if (accion === 'tratamiento-agregar' || accion === 'tratamiento-editar') {
    const nombre = titulo(texto(b.nombre)).slice(0, 120);
    if (!nombre) throw Error('Escribí el nombre del tratamiento.');
    x.nombre = nombre;
    x.inicio = fechaTratamiento(b.inicio, 'inicio', ahora);
    if (accion === 'tratamiento-editar' && x.fin && b.fin !== undefined) x.fin = fechaTratamiento(b.fin, 'finalización', ahora);
  } else if (accion === 'tratamiento-finalizar') x.fin = fechaTratamiento(b.fin, 'finalización', ahora);
  else if (accion === 'tratamiento-reabrir') x.fin = '';
  else throw Error('Acción inválida.');
  if (x.fin && x.fin < x.inicio) throw Error('La finalización no puede ser anterior al inicio.');
  return { lista: xs, id: x.id, antes, despues: copia(x) };
}
export function aplicarAccion(ficha, accion, body={}, { ahora = new Date() } = {}) {
  let f=asegurarIds(ficha), cambios=[]; const b=body;
  const cambio=(tipo,id,antes,despues)=>cambios.push({tipo,id,antes,despues});
  if (accion==='actualizar-campo') {
    if (!CAMPOS.has(b.campo)) throw Error('Campo inválido.');
    let v=b.campo==='dni' ? formatearDni(b.valor) : MAYUSCULAS.has(b.campo)?titulo(b.valor):b.valor??'';
    if (b.campo==='localidad') v=localidadCanonica(v);
    const antes=f.campos?.[b.campo]; f.campos={...(f.campos||{}),[b.campo]:v}; cambio(accion,b.campo,antes,v);
  } else if (accion==='visita-guardar') {
    f.movimientos=guardarVisita(f.movimientos||[],b,ahora); cambio(accion,b.visitaId,null,f.movimientos.filter(m=>m.visitaId===b.visitaId));
  } else if (accion.startsWith('movimiento-')) {
    const xs=f.movimientos||[]; let i;
    if(accion==='movimiento-agregar') { if(!texto(b.fecha)) throw Error('Falta fecha.');
      // idNuevo lo manda la pantalla: si se cortó la respuesta y se reintenta, no se duplica.
      const idNuevo=/^[\w-]{16,64}$/.test(b.idNuevo||'')?b.idNuevo:''; i=idNuevo?xs.findIndex(m=>m.id===idNuevo):-1;
      if(i<0){ xs.push({id:idNuevo||randomUUID(),fila:siguienteFila(xs)}); i=xs.length-1; } }
    else { i=encontrar(xs,b); if(i<0) throw Error('Movimiento no encontrado.'); }
    const x=xs[i], antes=copia(x);
    if(accion==='movimiento-agregar'||accion==='movimiento-editar') {
      for(const k of ['debe','haber']) if(parsearImporteAR(b[k])<0&&parsearImporteAR(x[k])>=0) throw Error('El monto no puede ser negativo.');
      if(fechaISO(b.fecha)!==fechaISO(x.fecha)&&/^\d{4}-\d\d-\d\d$/.test(fechaISO(b.fecha))&&fechaISO(b.fecha)>fechaHoy(ahora)) throw Error('La fecha no puede ser futura.');
    }
    if(accion==='movimiento-limpiar') { xs.splice(i,1); cambio(accion,x.id,antes,null); }
    else if(accion==='movimiento-anular') { if(!/^\[ANULADO\]/.test(x.tratamiento||'')) { x.tratamiento=`[ANULADO] ${x.tratamiento||''} (era: Debe ${money(parsearImporteAR(x.debe))} / Haber ${money(parsearImporteAR(x.haber))})`; x.debe=money(0); x.haber=money(0); x.anulado=true; } cambio(accion,x.id,antes,copia(x)); }
    else { if(x.saldoAnterior&&!mismoTexto(x.tratamiento,b.tratamiento)) delete x.saldoAnterior; Object.assign(x,{fecha:b.fecha??'',tratamiento:mismoTexto(x.tratamiento,b.tratamiento)?x.tratamiento:titulo(b.tratamiento)||'',debe:money(parsearImporteAR(b.debe)),haber:money(parsearImporteAR(b.haber)),formaPago:String(b.formaPago||'').toUpperCase()}); for(const k of ['monedaDebe','monedaHaber','aplicaA']) if(b[k]!==undefined)x[k]=['ARS','USD'].includes(b[k])?b[k]:''; if(b.cotizacion!==undefined)x.cotizacion=numero(b.cotizacion)||''; if(COBERTURAS.has(b.cobertura))x.cobertura=b.cobertura; if(x.cobertura&&(x.debe!==antes?.debe||x.haber!==antes?.haber)&&(parsearImporteAR(x.debe)>0||parsearImporteAR(x.haber)>0))delete x.cobertura; if(b.proximoTurno!==undefined)x.proximoTurno=texto(b.proximoTurno).slice(0,300); cambio(accion,x.id,antes,copia(x)); }
    f.movimientos=xs;
  } else if (accion.startsWith('prestacion-')) {
    const xs=f.prestacionesObraSocial||[]; let i;
    if(accion==='prestacion-agregar'){if(!texto(b.fecha))throw Error('Falta fecha.');xs.push({id:randomUUID(),fila:siguienteFila(xs)});i=xs.length-1;} else {i=encontrar(xs,b);if(i<0)throw Error('Prestación no encontrada.');}
    const x=xs[i], antes=copia(x);
    if(accion==='prestacion-eliminar')xs.splice(i,1); else Object.assign(x,{fecha:b.fecha??'',tratamiento:mayusculas(b.tratamiento)||'',codigo:mayusculas(b.codigo)||'',autorizado:b.autorizado===true||b.autorizado==='TRUE'});
    cambio(accion,x.id,antes,accion==='prestacion-eliminar'?null:copia(x)); f.prestacionesObraSocial=xs;
  } else if (accion === 'odontograma-agregar') {
    // Corrección o dato viejo del odontograma (no es un movimiento, no lleva plata).
    if (!/^[0-9a-f]{32}$/.test(String(b.idRegistro || ''))) throw Error('Falta el identificador de la corrección.');
    const cambiosOg = limpiarCambios(b.cambios);
    if (!cambiosOg.length) throw Error('No hay cambios válidos para el odontograma.');
    const xs = Array.isArray(f.odontograma) ? f.odontograma : [];
    if (xs.some((x) => x.id === b.idRegistro)) { cambio(accion, b.idRegistro, null, null); }
    else {
      if (xs.length >= 400) throw Error('Hay demasiadas correcciones en este odontograma.');
      const x = { id: b.idRegistro, fecha: fechaHoy(ahora), texto: texto(b.texto).slice(0, 500), resumen: texto(b.resumen).slice(0, 300), cambios: cambiosOg };
      xs.push(x); f.odontograma = xs; cambio(accion, x.id, null, copia(x));
    }
  } else if (accion === 'odontograma-quitar') {
    const xs = Array.isArray(f.odontograma) ? f.odontograma : [];
    const i = xs.findIndex((x) => x.id === b.idRegistro);
    // Si ya no está (por ejemplo, un reintento) se toma como hecho.
    if (i >= 0) { const antes = copia(xs[i]); xs.splice(i, 1); f.odontograma = xs; cambio(accion, antes.id, antes, null); }
  } else if (accion.startsWith('tratamiento-')) {
    const r=aplicarTratamiento(f.tratamientos,accion,b,ahora); f.tratamientos=r.lista; cambio(accion,r.id,r.antes,r.despues);
  } else throw Error('Acción inválida.');
  return {ficha:recalcularDerivados(f,{ahora}),cambios};
}
