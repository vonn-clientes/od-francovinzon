// Manda un aviso a Gestión24 (www.vonn.com.ar → Errores y arreglos), que a su vez le
// avisa a Fausto por Telegram (@vonn_avisos_bot). Best-effort: nunca tira y nunca tarda
// más de 4 s. Para no llenar el panel ni el Telegram, manda como mucho un aviso por
// "clave" cada 30 minutos por instancia.
const CADA_MS = 30 * 60 * 1000;
const ultimos = new Map();

export async function avisarVonn(clave, texto, pagina = 'Aviso automático') {
  const ahora = Date.now();
  if (ahora - (ultimos.get(clave) || 0) < CADA_MS) return;
  ultimos.set(clave, ahora);
  const f = globalThis.__fetchSinGuardia || globalThis.fetch;
  try {
    await f('https://www.vonn.com.ar/api/reportes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://odfrancovinzon.vonn.com.ar' },
      body: JSON.stringify({
        cliente: 'consultorio',
        descripcion: String(texto).slice(0, 1500),
        pagina,
        quien: 'Monitoreo automático del consultorio',
      }),
      signal: AbortSignal.timeout(4000),
    });
  } catch (e) {
    console.error('[avisoVonn] no se pudo avisar a Gestión24:', e?.message || e);
  }
}
