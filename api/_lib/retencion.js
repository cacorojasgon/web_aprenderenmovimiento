// Conservación de los registros y derechos sobre datos personales.
// - Cada constancia (cm:lic:<id>) se guarda con vencimiento de CONSERVACION_ANIOS años.
// - Las listas cm:eventos y cm:solicitudes se llenan con LPUSH: lo más antiguo queda al final.
//   purgarVencidos() recorta solo desde el final, así que lo que entre en paralelo no se ve afectado.
// - Acciones sobre los datos de un correo (panel /admin):
//     contacto   → retira solo la autorización de contacto. No toca el registro firmado: guarda la fecha del
//                  retiro aparte (cm:contacto-retirado), así el sello de la constancia sigue siendo válido.
//     anonimizar → quita nombre, correo e identificadores; la descarga sigue contando en las estadísticas.
//     suprimir   → borra las descargas y constancias de ese correo.
//   Cada acción deja una entrada en cm:solicitudes con una referencia seudónima del correo (HMAC con una
//   sal guardada en el almacenamiento), sin guardar el correo en claro.
import { createHmac, randomBytes } from 'node:crypto';
import { comando, pipeline, CLAVE_EVENTOS } from './kv.js';
import { claveLicencia } from './firma.js';
import { CONSERVACION_SEG } from './catalogo.js';

export const CLAVE_SOLICITUDES = 'cm:solicitudes';
export const CLAVE_CONTACTO_RETIRADO = 'cm:contacto-retirado';
const CLAVE_SAL = 'cm:sal';
export const ACCIONES = {
  contacto: 'Retiro de la autorización de contacto',
  anonimizar: 'Anonimización',
  suprimir: 'Supresión',
};

const caducado = (iso, ahora) => {
  const ms = Date.parse(iso);
  return !Number.isFinite(ms) || ahora - ms > CONSERVACION_SEG * 1000;
};

export function vencido(crudo, ahora = Date.now()) {
  try {
    return caducado(JSON.parse(crudo).t, ahora);
  } catch {
    return true; // una entrada ilegible no aporta información y se descarta
  }
}

async function recortarCola(clave, ahora) {
  const ultimo = await comando('LINDEX', clave, '-1');
  if (!ultimo || !vencido(ultimo, ahora)) return 0;
  const todos = (await comando('LRANGE', clave, '0', '-1')) || [];
  let n = 0;
  for (let i = todos.length - 1; i >= 0 && vencido(todos[i], ahora); i--) n++;
  if (n) await comando('LTRIM', clave, '0', String(-(n + 1)));
  return n;
}

export async function purgarVencidos(ahora = Date.now()) {
  const n = await recortarCola(CLAVE_EVENTOS, ahora);
  await recortarCola(CLAVE_SOLICITUDES, ahora);
  const retiros = await leerRetiros();
  const viejos = Object.entries(retiros).filter(([, t]) => caducado(t, ahora)).map(([k]) => k);
  if (viejos.length) await comando('HDEL', CLAVE_CONTACTO_RETIRADO, ...viejos);
  return n;
}

// ---------- Referencia seudónima del correo ----------
async function sal() {
  const actual = await comando('GET', CLAVE_SAL);
  if (actual) return actual;
  await comando('SET', CLAVE_SAL, randomBytes(32).toString('base64url'), 'NX');
  return comando('GET', CLAVE_SAL);
}
export const referenciaCon = (s, correo) => createHmac('sha256', s).update(`correo|${String(correo).trim().toLowerCase()}`).digest('hex').slice(0, 16);
export async function referencia(correo) {
  return referenciaCon(await sal(), correo);
}

// ---------- Autorización de contacto vigente ----------
export async function leerRetiros() {
  const plano = (await comando('HGETALL', CLAVE_CONTACTO_RETIRADO)) || [];
  if (!Array.isArray(plano)) return plano; // algunos clientes devuelven un objeto
  const r = {};
  for (let i = 0; i < plano.length; i += 2) r[plano[i]] = plano[i + 1];
  return r;
}

// Una autorización de contacto vale si se dio en esa descarga y no se retiró después.
// Si la persona vuelve a autorizar en una descarga posterior al retiro, esa nueva autorización vale.
export function contactoVigente(evento, retiradoEn) {
  if (evento.sg !== true) return false;
  return !retiradoEn || evento.t > retiradoEn;
}

// Agrega a cada descarga su estado de contacto vigente (sin modificar el registro firmado).
export async function conContactoVigente(eventos) {
  const retiros = await leerRetiros();
  if (!Object.keys(retiros).length) return eventos;
  const s = await sal();
  const refs = new Map();
  return eventos.map((e) => {
    if (e.e !== 'descarga' || e.sg !== true || !e.m) return e;
    if (!refs.has(e.m)) refs.set(e.m, referenciaCon(s, e.m));
    const retirado = retiros[refs.get(e.m)];
    return retirado && !contactoVigente(e, retirado) ? { ...e, sg: false, sgRetirado: retirado } : e;
  });
}

// ---------- Anonimización ----------
// Conserva solo lo necesario para las estadísticas: fecha, tipo, recurso y versiones, origen y declaraciones.
export function anonimizar(evento, ahora = new Date()) {
  const { t, e, r, rv, v, o, tc, dt } = evento;
  return Object.fromEntries(Object.entries({ t, e, r, rv, v, o, tc, dt, an: ahora.toISOString() }).filter(([, x]) => x !== undefined));
}

// ---------- Acciones ----------
async function eventosDe(correo) {
  const buscado = String(correo).trim().toLowerCase();
  const todos = (await comando('LRANGE', CLAVE_EVENTOS, '0', '-1')) || [];
  const propios = [];
  for (const c of todos) {
    try {
      const e = JSON.parse(c);
      if (typeof e.m === 'string' && e.m.toLowerCase() === buscado) propios.push({ crudo: c, e });
    } catch { /* entrada ilegible: no se puede asociar a un correo */ }
  }
  return propios;
}

export async function aplicarAccion(accion, correo, ahora = new Date()) {
  if (!ACCIONES[accion]) throw new Error('acción desconocida');
  const ref = await referencia(correo);
  const propios = await eventosDe(correo);
  const ids = [...new Set(propios.map((x) => x.e.id).filter(Boolean))];
  let eventos = 0, constancias = 0;

  if (accion === 'contacto') {
    eventos = propios.filter((x) => x.e.sg === true).length;
    await comando('HSET', CLAVE_CONTACTO_RETIRADO, ref, ahora.toISOString());
  } else if (propios.length) {
    const comandos = [];
    for (const { crudo, e } of propios) {
      // LINSERT + LREM por valor: conserva el orden cronológico aunque entren descargas en paralelo.
      if (accion === 'anonimizar') comandos.push(['LINSERT', CLAVE_EVENTOS, 'BEFORE', crudo, JSON.stringify(anonimizar(e, ahora))]);
      comandos.push(['LREM', CLAVE_EVENTOS, '1', crudo]);
    }
    if (ids.length) comandos.push(['DEL', ...ids.map(claveLicencia)]);
    comandos.push(['HDEL', CLAVE_CONTACTO_RETIRADO, ref]);
    const res = await pipeline(comandos);
    eventos = propios.length;
    constancias = ids.length ? +res[res.length - 2] || 0 : 0;
  } else {
    await comando('HDEL', CLAVE_CONTACTO_RETIRADO, ref);
  }

  const solicitud = { t: ahora.toISOString(), accion, ref, eventos, constancias };
  await comando('LPUSH', CLAVE_SOLICITUDES, JSON.stringify(solicitud));
  return solicitud;
}

export async function leerSolicitudes() {
  const crudos = (await comando('LRANGE', CLAVE_SOLICITUDES, '0', '-1')) || [];
  return crudos.flatMap((c) => { try { return [JSON.parse(c)]; } catch { return []; } });
}
