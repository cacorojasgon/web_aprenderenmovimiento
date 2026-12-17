// POST /api/licencia-correo — envía la copia firmada (licencia v1.0 o constancia v2.0, PDF adjunto) al correo con que se firmó.
// El destinatario sale del registro, nunca de la solicitud; el contenido es fijo salvo el nombre.
import { json, ipCliente, validarOrigen, leerJson } from './_lib/http.js';
import { kvConfigurado, limitar } from './_lib/kv.js';
import { tokenValido, codigoVerificacion } from './_lib/firma.js';
import { leerLicencia, pdfDe, nombreArchivo } from './_lib/licencia-firmada.js';
import { fechaChile } from './_lib/licencia-pdf.js';
import { RECURSOS, LICENCIA_CC } from './_lib/catalogo.js';

const NO_ENVIADO = 'No pudimos enviar el correo en este momento. Descarga el PDF desde esta ventana o inténtalo más tarde.';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function armarCorreoLicencia(reg) {
  const recurso = RECURSOS.find((r) => r.id === reg.r)?.nombre || reg.r;
  if (reg.v !== '1.0') return armarCorreoConstancia(reg, recurso);
  const lineas = [
    `Hola, ${reg.n}:`,
    `Adjuntamos tu copia de la Licencia de uso del material del programa Cognición en Movimiento (versión ${reg.v}), firmada electrónicamente el ${fechaChile(reg.t)} (hora de Chile) al descargar «${recurso}».`,
    `Código de verificación: ${codigoVerificacion(reg.f)}. ID de aceptación: ${reg.id}.`,
    reg.sg
      ? 'Recibes este correo porque lo solicitaste desde el sitio web del programa. Tus datos se usan para el registro interno de la aceptación de la licencia y, porque lo autorizaste, para que el equipo de investigación te contacte con fines de seguimiento del impacto del programa. Puedes retirar esa autorización en cualquier momento a través del formulario de contacto del sitio.'
      : 'Recibes este correo porque lo solicitaste desde el sitio web del programa. Tus datos se usan solo con fines de registro interno de la aceptación de la licencia.',
    'Programa Cognición en Movimiento (COGNI-move) · Facultad de Ciencias de la Rehabilitación · Universidad Andrés Bello',
  ];
  return {
    asunto: `Tu licencia firmada · Cognición en Movimiento (v${reg.v})`,
    text: lineas.join('\n\n'),
    html: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#14213D">${lineas.map((l, i) => `<p style="margin:0 0 12px${i >= 3 ? ';font-size:13px;color:#5A6683' : ''}">${esc(l)}</p>`).join('')}</div>`,
  };
}

function armarCorreoConstancia(reg, recurso) {
  const lineas = [
    `Hola, ${reg.n}:`,
    `Adjuntamos tu copia de la constancia electrónica de descarga (versión ${reg.v}) del programa Cognición en Movimiento, firmada el ${fechaChile(reg.t)} (hora de Chile) al descargar «${recurso}».`,
    `El material se distribuye bajo la licencia ${LICENCIA_CC.nombre} (${LICENCIA_CC.corto}): ${LICENCIA_CC.resumenEs}`,
    `Código de verificación: ${codigoVerificacion(reg.f)}. Identificador: ${reg.id}.`,
    reg.sg
      ? 'Recibes este correo porque lo solicitaste desde el sitio web del programa. Tu nombre y correo se usan para dejar constancia de la descarga y, porque lo autorizaste, para invitarte a responder encuestas voluntarias sobre el impacto del material. Puedes retirar tus autorizaciones conforme a la política de privacidad de la Universidad Andrés Bello, sin afectar los derechos que otorga la licencia CC.'
      : 'Recibes este correo porque lo solicitaste desde el sitio web del programa. Tu nombre y correo se usan solo para dejar constancia de la descarga. Puedes retirar tu autorización conforme a la política de privacidad de la Universidad Andrés Bello, sin afectar los derechos que otorga la licencia CC.',
    'Programa Cognición en Movimiento (COGNI-move) · Facultad de Ciencias de la Rehabilitación · Universidad Andrés Bello',
  ];
  return {
    asunto: `Tu constancia de descarga · Cognición en Movimiento (v${reg.v})`,
    text: lineas.join('\n\n'),
    html: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#14213D">${lineas.map((l, i) => `<p style="margin:0 0 12px${i >= 4 ? ';font-size:13px;color:#5A6683' : ''}">${esc(l)}</p>`).join('')}</div>`,
  };
}

export async function POST(request) {
  if (!validarOrigen(request)) return json(403, { error: 'Solicitud no permitida.' });
  const { datos, error } = await leerJson(request);
  if (error) return error;
  if (!tokenValido(datos.id, datos.token)) return json(403, { error: 'El enlace de tu copia firmada venció. Vuelve a descargar el material para obtener una nueva.' });
  if (!kvConfigurado() || !process.env.RESEND_API_KEY) return json(503, { error: NO_ENVIADO });

  let reg, pdf;
  try {
    if (!(await limitar('licencia-correo', ipCliente(request), 10, 3600))) return json(429, { error: 'Demasiadas solicitudes. Espera un rato antes de volver a intentarlo.' });
    if (!(await limitar('licencia-correo-id', datos.id, 3, 86400))) return json(429, { error: 'Ya enviamos esta copia firmada varias veces hoy. Revisa tu bandeja de entrada y la carpeta de spam.' });
    reg = await leerLicencia(datos.id);
    if (!reg) return json(404, { error: 'No encontramos esta copia firmada.' });
    pdf = await pdfDe(reg);
  } catch (e) {
    console.error('licencia-correo: no se pudo preparar', e?.message);
    return json(503, { error: NO_ENVIADO });
  }

  const { asunto, text, html } = armarCorreoLicencia(reg);
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.CONTACT_FROM || 'Cognición en Movimiento <onboarding@resend.dev>',
        to: [reg.m],
        subject: asunto,
        text,
        html,
        attachments: [{ filename: nombreArchivo(reg), content: Buffer.from(pdf).toString('base64') }],
      }),
    });
    if (!r.ok) {
      console.error('licencia-correo: Resend respondió', r.status);
      return json(502, { error: NO_ENVIADO });
    }
  } catch {
    console.error('licencia-correo: no se pudo conectar con Resend');
    return json(502, { error: NO_ENVIADO });
  }
  return json(200, { ok: true, mensaje: `Te enviamos la copia firmada a ${reg.m}. Si no la ves en unos minutos, revisa la carpeta de spam.` });
}
