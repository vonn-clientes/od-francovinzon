// Íconos de línea de las pantallas del paciente: misma grilla (24), mismo trazo (1.75), puntas redondas.
(() => {
  const P = {
    inicio: '<path d="M4 10.5 12 4l8 6.500V19a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 19z"/><path d="M9.500 20.500V14h5v6.500"/>',
    diente: '<path d="M8 3.500c-2.800 0-4.500 2.100-4.500 4.900 0 2.300 1 3.600 1.500 5.600.5 2.300.7 6.500 2.700 6.500 2.100 0 1.500-5.500 4.300-5.500s2.200 5.500 4.300 5.500c2 0 2.200-4.200 2.700-6.500.5-2 1.500-3.300 1.500-5.600 0-2.800-1.700-4.900-4.500-4.900-1.700 0-2.500 1-4 1s-2.300-1-4-1z"/>',
    calendario: '<rect x="3.500" y="5" width="17" height="15.500" rx="3"/><path d="M3.500 10h17M8 3v4M16 3v4"/>',
    persona: '<circle cx="12" cy="8" r="4"/><path d="M4.500 20.500c.6-3.900 3.600-6 7.500-6s6.900 2.100 7.500 6"/>',
    mas: '<path d="M12 5v14M5 12h14"/>', cerrar: '<path d="m6 6 12 12M18 6 6 18"/>', atras: '<path d="m14.500 5-7 7 7 7"/>', chevron: '<path d="m9 5 7 7-7 7"/>', listo: '<path d="m5 12.500 4.500 4.500L19 7.500"/>',
    camara: '<path d="M4 8h3l1.700-2.500h6.600L17 8h3a1 1 0 0 1 1 1v9.500a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.500" r="3.600"/>',
    receta: '<path d="M6 3.500h8.500L19 8v12.500H6z"/><path d="M14 3.500V8.500h5M9 13h7M9 16.500h5"/>',
    ojo: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/>', ojono: '<path d="M9.800 5.800A9.500 9.500 0 0 1 12 5.500c6 0 9.500 6.500 9.500 6.500a16 16 0 0 1-2.700 3.400M6.300 7.300A15.500 15.500 0 0 0 2.500 12S6 18.500 12 18.500a9.300 9.300 0 0 0 4.500-1.200M9.900 9.900a3 3 0 0 0 4.200 4.200M4 4l16 16"/>',
    candado: '<rect x="5" y="10.500" width="14" height="10" rx="2.500"/><path d="M8 10.500V8a4 4 0 0 1 8 0v2.500"/>',
    correo: '<rect x="3" y="5.500" width="18" height="13.500" rx="2.500"/><path d="m4 7.500 8 6 8-6"/>', salir: '<path d="M14 4H6.500A1.500 1.500 0 0 0 5 5.500v13A1.500 1.500 0 0 0 6.500 20H14M10 12h10.500M17 8.500l3.500 3.500-3.500 3.500"/>', basura: '<path d="M4.500 6.500h15M9.500 6V4h5v2M6.500 6.500l.8 13h9.400l.8-13"/>',
    campana: '<path d="M6 9.5a6 6 0 0 1 12 0c0 5.2 2 6.7 2 6.7H4s2-1.5 2-6.7Z"/><path d="M10 19.6a2.3 2.3 0 0 0 4 0"/>',
    lugar: '<path d="M12 21c4.500-4.700 6.800-8.200 6.800-11.200a6.800 6.800 0 0 0-13.600 0C5.200 12.800 7.500 16.300 12 21z"/><circle cx="12" cy="9.800" r="2.500"/>', reloj: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>',
    compartir: '<path d="M12 15V3.500M8 7l4-3.500L16 7"/><path d="M7 11H6a1.500 1.500 0 0 0-1.500 1.500V19A1.500 1.500 0 0 0 6 20.500h12a1.500 1.500 0 0 0 1.500-1.500v-6.500A1.500 1.500 0 0 0 18 11h-1"/>', imagen: '<rect x="3.500" y="4.500" width="17" height="15" rx="3"/><circle cx="9" cy="10" r="1.700"/><path d="m4.500 17 4.700-4 3.300 2.700 3.500-3.200 4 3.500"/>',
    editar: '<path d="M4.500 19.500 5.500 15 16 4.500l3.500 3.500L9 18.500z"/>', familia: '<circle cx="9" cy="8" r="3.500"/><path d="M2.500 19.500c.5-3.400 3-5.300 6.500-5.300s6 1.900 6.500 5.300M16 5a3.300 3.300 0 0 1 0 6.200M18 14.600c2 .7 3.200 2.400 3.500 4.900"/>', mensaje: '<path d="M4 6.500A2.500 2.500 0 0 1 6.500 4h11A2.500 2.500 0 0 1 20 6.500v7a2.500 2.500 0 0 1-2.500 2.500H11l-4.500 4v-4A2.500 2.500 0 0 1 4 13.500z"/>', alerta: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500v5.500M12 16.300v.1"/>', enviar: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  };
  window.Icono = (n, cls = '') => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.75'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('width', '24'); s.setAttribute('height', '24'); if (cls) s.setAttribute('class', cls); s.innerHTML = P[n] || ''; return s; };
  // En HTML estático: <i data-icono="diente"></i>
  const pintar = () => document.querySelectorAll('[data-icono]').forEach((e) => { if (!e.firstChild) e.append(window.Icono(e.dataset.icono)); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', pintar); else pintar();
})();
