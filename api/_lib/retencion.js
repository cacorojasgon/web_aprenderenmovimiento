// Conservación y supresión de los registros con datos personales.
// - Cada constancia (cm:lic:<id>) se guarda con vencimiento de CONSERVACION_ANIOS años.
// - El registro de eventos (cm:eventos) se llena con LPUSH: lo más antiguo queda al final de la lista.
//   purgarVencidos() recorta solo desde el final, así que las descargas que entren en paralelo (al
//   inicio de la lista) no se ven afectadas.
// - suprimirCorreo() atiende una solicitud de supresión: borra los eventos y constancias de un correo.
import { comando, pipeline, CLAVE_EVENTOS } from './kv.js';
import { claveLicencia } from './firma.js';
import { CONSERVACION_SEG } from './catalogo.js';

export function vencido(crudo, ahora = Date.now()) {
  try {
    const ms = Date.parse(JSON.parse(crudo).t);
    return !Number.isFinite(ms) || ahora - ms > CONSERVACION_SEG * 1000;
  } catch {
    return true; // una entrada ilegible no aporta información y se descarta
  }
}

export async function purgarVencidos(ahora = Date.now()) {
  const ultimo = await comando('LINDEX', CLAVE_EVENTOS, '-1');
  if (!ultimo || !vencido(ultimo, ahora)) return 0;
  const todos = (await comando('LRANGE', CLAVE_EVENTOS, '0', '-1')) || [];
  let n = 0;
  for (let i = todos.length - 1; i >= 0 && vencido(todos[i], ahora); i--) n++;
  if (n) await comando('LTRIM', CLAVE_EVENTOS, '0', String(-(n + 1)));
  return n;
}

export async function suprimirCorreo(correo) {
  const buscado = String(correo).trim().toLowerCase();
  const todos = (await comando('LRANGE', CLAVE_EVENTOS, '0', '-1')) || [];
  const crudos = new Set(), ids = new Set();
  for (const c of todos) {
    try {
      const e = JSON.parse(c);
      if (typeof e.m === 'string' && e.m.toLowerCase() === buscado) { crudos.add(c); if (e.id) ids.add(e.id); }
    } catch { /* entrada ilegible: no se puede asociar a un correo */ }
  }
  if (!crudos.size) return { eventos: 0, constancias: 0 };
  const comandos = [...crudos].map((c) => ['LREM', CLAVE_EVENTOS, '0', c]);
  if (ids.size) comandos.push(['DEL', ...[...ids].map(claveLicencia)]);
  const res = await pipeline(comandos);
  const eventos = res.slice(0, crudos.size).reduce((s, x) => s + (+x || 0), 0);
  return { eventos, constancias: ids.size ? +res.at(-1) || 0 : 0 };
}
