// Muestra los recordatorios de turno y lleva a la app al tocarlos. No guarda páginas ni datos.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data.json(); } catch { /* sin datos */ }
  e.waitUntil(self.registration.showNotification(d.titulo || 'Mi Consultorio', {
    body: d.texto || 'Tenés un recordatorio de tu turno.', icon: '/assets/app/icono-192.png', badge: '/assets/app/insignia-96.png', lang: 'es-AR', tag: d.abrir ? (d.abrir === 'opinar' ? 'opinion' : d.abrir) : `turno-${d.turno || ''}`, renotify: true, data: { turno: d.turno || '', abrir: d.abrir || '' },
    actions: d.abrir === 'opinar' ? [{ action: 'opinar', title: 'Opinar en Google' }] : d.confirmar ? [{ action: 'confirmar', title: 'Voy a ir' }, { action: 'cambiar', title: 'Cambiar' }] : [],
  }));
});
self.addEventListener('notificationclick', (e) => {
  if (e.action === 'opinar') { e.notification.close(); e.waitUntil(self.clients.openWindow('https://g.page/r/CWW9lPq0PlprEBM/review')); return; }
  e.notification.close(); const turno = e.notification.data?.turno;
  // Lleva al turno del aviso, que puede ser de un hijo. El de prueba abre la app.
  const a = turno && turno !== 'prueba' ? `/turno/?eventId=${encodeURIComponent(turno)}&cuenta=1` : e.notification.data?.abrir === 'opinar' ? '/cuenta/#opinar' : '/cuenta/';
  // En Android se puede confirmar sin abrir la app; en iPhone el toque la abre con los dos botones a mano.
  if (e.action === 'confirmar' && turno) {
    e.waitUntil(fetch('/api/reservar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion: 'confirmar', eventId: turno }) }).then((r) => r.json()).catch(() => ({}))
      .then((r) => self.registration.showNotification(r.success ? '¡Listo, te esperamos!' : 'No se pudo confirmar', { body: r.success ? 'Ya le avisamos al consultorio.' : 'Abrí la app y probá de nuevo.', icon: '/assets/app/icono-192.png', tag: `turno-${turno}` })));
    return;
  }
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((l) => { const c = !/Android/.test(self.navigator.userAgent) && l.find((x) => new URL(x.url).pathname.startsWith('/cuenta')); /* en Android puede ser la pestaña del navegador con el cartel de instalar: abrir de nuevo lleva a la app */ return c ? c.navigate(a).then((x) => (x || c).focus()).catch(() => c.focus()) : self.clients.openWindow(a); }));
});
