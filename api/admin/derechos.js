// POST /api/admin/derechos — atiende una solicitud sobre datos personales de un correo, solo con sesión válida
// y desde el panel: retirar la autorización de contacto, anonimizar o suprimir sus registros.
// Cada acción queda en el registro de solicitudes con una referencia seudónima del correo.
import { json, validarOrigen, leerJson, texto, EMAIL_RE } from '../_lib/http.js';
import { kvConfigurado } from '../_lib/kv.js';
import { sesionValida } from '../_lib/auth.js';
import { aplicarAccion, ACCIONES } from '../_lib/retencion.js';

export async function POST(request) {
  if (!validarOrigen(request)) return json(403, { error: 'Solicitud no permitida.' });
  if (!sesionValida(request)) return json(401, { error: 'Sesión expirada. Vuelve a ingresar.' });
  const { datos, error } = await leerJson(request);
  if (error) return error;
  if (!Object.hasOwn(ACCIONES, datos.accion)) return json(400, { error: 'Elige una acción válida.' });
  const correo = texto(datos.correo, { min: 6, max: 254 });
  if (!correo || !EMAIL_RE.test(correo)) return json(400, { error: 'Ingresa un correo electrónico válido.' });
  if (typeof datos.confirmar !== 'string' || datos.confirmar.trim().toLowerCase() !== correo.toLowerCase()) {
    return json(400, { error: 'Confirma el correo exacto.' });
  }
  if (!kvConfigurado()) return json(503, { error: 'El almacenamiento no está configurado.' });
  try {
    const r = await aplicarAccion(datos.accion, correo);
    console.log(`admin/derechos: ${r.accion} · ref ${r.ref} · ${r.eventos} eventos · ${r.constancias} constancias`);
    return json(200, { ok: true, ...r });
  } catch {
    return json(503, { error: 'No se pudo completar la acción. Inténtalo nuevamente.' });
  }
}
