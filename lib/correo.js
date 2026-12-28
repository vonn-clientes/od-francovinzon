// Mails al paciente por Resend (dominio vonn.com.ar ya verificado). La clave vive solo en Vercel.
const DE = 'Consultorio Franco Vinzón <consultorio@vonn.com.ar>';
const RESPONDER = 'odontologofrancovinzon@gmail.com';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function correoListo(env = process.env) { return Boolean(env.RESEND_API_KEY); }

export async function enviarCorreo({ para, asunto, titulo, texto, boton, link, pie = '' }, { env = process.env, fetchImpl = fetch } = {}) {
  if (!correoListo(env)) throw new Error('Falta RESEND_API_KEY');
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#FAF9F6;font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:#22344D"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px"><table role="presentation" width="100%" style="max-width:480px;background:#fff;border-radius:20px" cellpadding="0" cellspacing="0"><tr><td style="padding:32px 28px">
<p style="margin:0 0 20px;font-size:14px;color:#5C687B">Consultorio Od. Franco Vinzón</p>
<h1 style="margin:0 0 12px;font-family:Georgia,serif;font-size:26px;line-height:1.2;color:#1E3A5F">${esc(titulo)}</h1>
<p style="margin:0 0 24px;font-size:16px;line-height:1.5">${esc(texto)}</p>
<a href="${esc(link)}" style="display:inline-block;background:#1E3A5F;color:#fff;text-decoration:none;font-weight:600;font-size:16px;padding:14px 26px;border-radius:999px">${esc(boton)}</a>
<p style="margin:24px 0 0;font-size:14px;line-height:1.5;color:#5C687B">${esc(pie)}</p></td></tr></table></td></tr></table></body></html>`;
  const r = await fetchImpl('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: DE, to: [para], reply_to: RESPONDER, subject: asunto, html, text: `${titulo}\n\n${texto}\n\n${link}\n\n${pie}` }), signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error(`Resend HTTP ${r.status}`);
}
