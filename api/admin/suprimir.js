// POST /api/admin/suprimir — atiende una solicitud de supresión de datos personales: borra del registro
// todas las descargas y constancias firmadas asociadas a un correo. Solo con sesión válida y desde el panel.
import { json, validarOrigen, leerJson, texto, EMAIL_RE } from '../_lib/http.js';
import { kvConfigurado } from '../_lib/kv.js';
import { sesionValida } from '../_lib/auth.js';
import { suprimirCorreo } from '../_lib/retencion.js';

export async function POST(request) {
  if (!validarOrigen(request)) return json(403, { error: 'Solicitud no permitida.' });
  if (!sesionValida(request)) return json(401, { error: 'Sesión expirada. Vuelve a ingresar.' });
  const { datos, error } = await leerJson(request);
  if (error) return error;
  const correo = texto(datos.correo, { min: 6, max: 254 });
  if (!correo || !EMAIL_RE.test(correo)) return json(400, { error: 'Ingresa un correo electrónico válido.' });
  if (datos.confirmar !== correo) return json(400, { error: 'Confirma el correo exacto que quieres suprimir.' });
  if (!kvConfigurado()) return json(503, { error: 'El almacenamiento no está configurado.' });
  try {
    const r = await suprimirCorreo(correo);
    console.log(`admin/suprimir: ${r.eventos} eventos y ${r.constancias} constancias eliminadas`);
    return json(200, { ok: true, ...r });
  } catch {
    return json(503, { error: 'No se pudo completar la supresión. Inténtalo nuevamente.' });
  }
}
