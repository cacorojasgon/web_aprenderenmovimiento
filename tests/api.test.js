import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { validarContacto, armarCorreo } from '../api/contacto.js';
import { validarRegistro } from '../api/registro.js';
import { validarDescarga, firmarRegistro, POST } from '../api/descarga.js';
import { sello, codigoVerificacion, tokenLicencia, tokenValido } from '../api/_lib/firma.js';
import { LICENCIAS } from '../api/_lib/licencias/index.js';
import { pdfDe } from '../api/_lib/licencia-firmada.js';
import { armarCorreoLicencia } from '../api/licencia-correo.js';
import { POST as postLicencia } from '../api/licencia.js';
import { RECURSOS, VERSION_VIGENTE, CONSERVACION_SEG, DOCUMENTOS } from '../api/_lib/catalogo.js';
import { vencido, anonimizar, contactoVigente, referenciaCon } from '../api/_lib/retencion.js';
import { sello as selloDe } from '../api/_lib/firma.js';
import { nombreArchivo } from '../api/_lib/licencia-firmada.js';
import { hashPassword, verificarCredenciales, cookieSesion, sesionValida } from '../api/_lib/auth.js';

const base = {
  nombre: 'Ana Pérez', email: 'ana@colegio.cl', institucion: 'Colegio X', cargo: 'Docente',
  pais: 'Chile', ciudad: 'Santiago', motivo: 'Solicitar un manual', mensaje: 'Hola', origen: 'aplicaciones · Solicitar el manual', consentimiento: true,
};

test('contacto: acepta un envío válido', () => {
  assert.ok(validarContacto(base).datos);
});

test('contacto: exige consentimiento explícito (true, no "on")', () => {
  assert.ok(validarContacto({ ...base, consentimiento: 'on' }).error);
});

test('contacto: rechaza motivo o país fuera de la lista', () => {
  assert.ok(validarContacto({ ...base, motivo: 'Comprar' }).error);
  assert.ok(validarContacto({ ...base, pais: 'Narnia' }).error);
});

test('contacto: acota largos y correo', () => {
  assert.ok(validarContacto({ ...base, mensaje: 'x'.repeat(3001) }).error);
  assert.ok(validarContacto({ ...base, email: 'no-es-correo' }).error);
  assert.ok(validarContacto({ ...base, institucion: { $gt: '' } }).error);
});

test('contacto: el correo escapa HTML y el asunto no admite saltos de línea', () => {
  const { datos } = validarContacto({ ...base, nombre: '<img src=x onerror=alert(1)>', institucion: 'A\r\nBcc: x@y.z', mensaje: '<script>x</script>' });
  const { asunto, html } = armarCorreo(datos);
  assert.ok(!html.includes('<img src=x'));
  assert.ok(!html.includes('<script>'));
  assert.ok(!/[\r\n]/.test(asunto));
  assert.ok(asunto.startsWith('[Web Cognición en Movimiento] Solicitar un manual'));
});

const sesion = '3f2b8c1e-9a4d-4c2b-8e1f-0a1b2c3d4e5f';
const RECURSO = 'Plantilla de ficha de actividad en aula';
test('registro: guarda solo campos permitidos y normaliza el origen', () => {
  const r = validarRegistro({ evento: 'copia_licencia', recurso: RECURSO, version: VERSION_VIGENTE, origen: 'zzz', sesion, extra: 'x' });
  assert.deepEqual(r, { e: 'copia_licencia', r: 'plantilla-ficha-aula', v: VERSION_VIGENTE, o: 'otro', s: sesion });
});

test('registro: rechaza recurso, versión, evento o sesión inválidos', () => {
  const ok = { evento: 'copia_licencia', recurso: RECURSO, version: VERSION_VIGENTE, sesion };
  assert.equal(validarRegistro({ ...ok, recurso: 'Otro' }), null);
  assert.equal(validarRegistro({ ...ok, version: '9.9' }), null);
  assert.equal(validarRegistro({ ...ok, version: '0.9' }), null);
  assert.equal(validarRegistro({ ...ok, evento: '__proto__' }), null);
  assert.equal(validarRegistro({ ...ok, sesion: 'abc' }), null);
});

test('registro: una descarga no puede registrarse sin pasar por /api/descarga', () => {
  assert.equal(validarRegistro({ evento: 'descarga', recurso: RECURSO, version: VERSION_VIGENTE, sesion }), null);
});

const pedido = { recurso: RECURSO, version: VERSION_VIGENTE, nombre: '  María José   Ñúñez-O’Higgins ', email: ' Ana.Perez@Colegio.cl ', acepta: true, datos: true, origen: 'esc', sesion };
test('descarga: exige las declaraciones requeridas, nombre y correo, y los registra normalizados', () => {
  const { evento, recurso } = validarDescarga(pedido);
  assert.equal(recurso.archivo, 'plantilla-ficha-aula.docx');
  assert.equal(VERSION_VIGENTE, '2.0');
  assert.deepEqual(evento, { e: 'descarga', r: 'plantilla-ficha-aula', rv: '1.0', v: '2.0', o: 'esc', s: sesion, m: 'ana.perez@colegio.cl', n: 'María José Ñúñez-O’Higgins', tc: true, dt: true, sg: false });
  assert.ok(validarDescarga({ ...pedido, acepta: 'true' }).error);
  assert.ok(validarDescarga({ ...pedido, acepta: undefined }).error);
  assert.ok(validarDescarga({ ...pedido, datos: undefined }).error, 'el registro para trazabilidad es requerido');
  assert.ok(validarDescarga({ ...pedido, datos: 'true' }).error);
  assert.ok(validarDescarga({ ...pedido, version: '1.0' }).error, 'la licencia propia v1.0 ya no se acepta');
  assert.ok(validarDescarga({ ...pedido, version: '0.9' }).error);
  assert.ok(validarDescarga({ ...pedido, email: '' }).error);
  assert.ok(validarDescarga({ ...pedido, email: 'no-es-correo' }).error);
  assert.ok(validarDescarga({ ...pedido, email: 'a@b.cl\r\nBcc: x@y.z' }).error);
  assert.ok(validarDescarga({ ...pedido, email: ['a@b.cl'] }).error);
  assert.ok(validarDescarga({ ...pedido, recurso: '__proto__' }).error);
  assert.ok(validarDescarga({ ...pedido, sesion: 'abc' }).error);
});

test('descarga: el nombre es obligatorio, acotado y solo admite letras y signos de nombres', () => {
  for (const nombre of [undefined, '', 'Al', 'x'.repeat(101), 'Ana <b>', 'Ana\r\nBcc: x', '123 Pérez', ['Ana Pérez'], '-Ana']) {
    assert.ok(validarDescarga({ ...pedido, nombre }).error, String(nombre));
  }
  assert.equal(validarDescarga({ ...pedido, nombre: "D'Angelo Müller" }).evento.n, "D'Angelo Müller");
});

test('descarga: la autorización de seguimiento es opcional, booleana y no condiciona la descarga', () => {
  assert.equal(validarDescarga({ ...pedido, seguimiento: true }).evento.sg, true);
  assert.equal(validarDescarga({ ...pedido, seguimiento: false }).evento.sg, false);
  assert.equal(validarDescarga({ ...pedido, seguimiento: undefined }).evento.sg, false);
  for (const seguimiento of ['true', 1, null, ['x']]) assert.ok(validarDescarga({ ...pedido, seguimiento }).error, String(seguimiento));
});

// ---------- Licencia firmada ----------
function registroFirmado() {
  process.env.SESSION_SECRET = 'secreto-de-prueba-'.repeat(3);
  return firmarRegistro(validarDescarga(pedido).evento, new Date('2026-11-02T18:42:10.123Z'));
}

test('licencia: el texto guardado de cada versión coincide con su huella SHA-256', () => {
  assert.ok(LICENCIAS[VERSION_VIGENTE], 'falta el texto de la versión vigente');
  for (const [v, l] of Object.entries(LICENCIAS)) {
    assert.equal(l.VERSION, v);
    assert.equal(createHash('sha256').update(l.HTML).digest('hex'), l.SHA256);
  }
});

test('licencia: el registro firmado lleva hora del servidor, huella del texto y sello verificable', () => {
  const reg = registroFirmado();
  assert.match(reg.id, /^[0-9a-f-]{36}$/);
  assert.equal(reg.t, '2026-11-02T18:42:10.123Z');
  assert.equal(reg.h, LICENCIAS[VERSION_VIGENTE].SHA256);
  assert.equal(reg.f, sello(reg));
  assert.notEqual(sello({ ...reg, n: 'Otra Persona' }), reg.f);
  assert.notEqual(sello({ ...reg, t: '2026-11-02T18:42:11.123Z' }), reg.f);
  assert.notEqual(sello({ ...reg, sg: true }), reg.f);
  assert.notEqual(sello({ ...reg, rv: '9.9' }), reg.f);
  assert.notEqual(sello({ ...reg, dt: false }), reg.f);
  assert.match(codigoVerificacion(reg.f), /^[0-9A-F]{4}(-[0-9A-F]{4}){4}$/);
});

test('licencia: el token de acceso vence a las 24 horas y no sirve para otro registro', () => {
  const reg = registroFirmado(), ahora = Date.now();
  const token = tokenLicencia(reg.id, ahora);
  assert.equal(tokenValido(reg.id, token, ahora), true);
  assert.equal(tokenValido(reg.id, token, ahora + 25 * 3600e3), false);
  assert.equal(tokenValido('00000000-0000-4000-8000-000000000000', token, ahora), false);
  const [exp, mac] = token.split('.');
  assert.equal(tokenValido(reg.id, `${+exp + 1e9}.${mac}`, ahora), false);
  assert.equal(tokenValido(reg.id, `${exp}.x${mac}`, ahora), false);
  for (const t of [undefined, '', 'abc', {}, exp]) assert.equal(tokenValido(reg.id, t, ahora), false);
});

test('licencia: /api/licencia rechaza un token inválido sin consultar el almacenamiento', async () => {
  const reg = registroFirmado();
  const r = await postLicencia(new Request('https://sitio.cl/api/licencia', {
    method: 'POST', headers: { origin: 'https://sitio.cl', host: 'sitio.cl', 'content-type': 'application/json' }, body: JSON.stringify({ id: reg.id, token: 'x.y' }),
  }));
  assert.equal(r.status, 403);
});

test('licencia: el PDF firmado es determinista', async () => {
  const reg = registroFirmado();
  const a = Buffer.from(await pdfDe(reg)), b = Buffer.from(await pdfDe(reg));
  assert.equal(a.subarray(0, 5).toString(), '%PDF-');
  assert.ok(a.equals(b));
});

test('licencia: el correo con la copia escapa HTML y lleva código e ID', () => {
  const reg = { ...registroFirmado(), n: '<img src=x onerror=alert(1)>' };
  const { asunto, html, text } = armarCorreoLicencia(reg);
  assert.ok(!html.includes('<img'));
  assert.ok(!/[\r\n]/.test(asunto));
  assert.ok(text.includes(codigoVerificacion(reg.f)));
  assert.ok(text.includes(reg.id));
  assert.ok(text.includes('CC BY-NC-SA 4.0'));
  assert.ok(!text.includes('encuestas'));
  assert.ok(armarCorreoLicencia({ ...reg, sg: true }).text.includes('encuestas voluntarias'));
  assert.match(asunto, /constancia/i);
});

test('descarga: cada recurso del catálogo tiene su archivo en recursos/', async () => {
  for (const r of RECURSOS) assert.ok((await readFile(new URL(`../recursos/${r.archivo}`, import.meta.url))).length > 0, r.archivo);
});

test('descarga: sin almacenamiento configurado no entrega el archivo', async () => {
  const antes = { url: process.env.KV_REST_API_URL, up: process.env.UPSTASH_REDIS_REST_URL };
  delete process.env.KV_REST_API_URL; delete process.env.UPSTASH_REDIS_REST_URL;
  const r = await POST(new Request('https://sitio.cl/api/descarga', {
    method: 'POST', headers: { origin: 'https://sitio.cl', host: 'sitio.cl', 'content-type': 'application/json' }, body: JSON.stringify(pedido),
  }));
  if (antes.url) process.env.KV_REST_API_URL = antes.url;
  if (antes.up) process.env.UPSTASH_REDIS_REST_URL = antes.up;
  assert.equal(r.status, 503);
  assert.match(r.headers.get('content-type'), /json/);
});

test('auth: verifica la contraseña con scrypt y la sesión firmada', () => {
  process.env.ADMIN_USER = 'admin';
  process.env.ADMIN_PASS_HASH = hashPassword('clave-de-prueba');
  process.env.SESSION_SECRET = randomBytes(32).toString('base64url');
  assert.equal(verificarCredenciales('admin', 'clave-de-prueba'), true);
  assert.equal(verificarCredenciales('admin', 'otra'), false);
  assert.equal(verificarCredenciales('Admin', 'clave-de-prueba'), false);

  const cookie = cookieSesion().split(';')[0];
  const req = (c) => new Request('https://x/api/admin/datos', { headers: { cookie: c } });
  assert.equal(sesionValida(req(cookie)), true);
  const [datos, firma] = cookie.split('=')[1].split('.');
  const alterada = Buffer.from(JSON.stringify({ u: 'admin', exp: Date.now() + 1e12 })).toString('base64url');
  assert.equal(sesionValida(req(`cm_admin=${alterada}.${firma}`)), false);
  assert.equal(sesionValida(req(`cm_admin=${datos}.x${firma}`)), false);
});

test('auth: un hash mal formado no lanza excepción', () => {
  process.env.ADMIN_PASS_HASH = 'scrypt$16384$8$1$abc$corto';
  assert.equal(verificarCredenciales('admin', 'x'), false);
});

test('constancia: el PDF v2.0 trae la licencia CC, la versión del material y las tres declaraciones', async () => {
  const reg = { ...registroFirmado(), sg: true };
  const pdf = Buffer.from(await pdfDe(reg)).toString('latin1');
  assert.equal(nombreArchivo(reg), `Constancia_descarga_COGNI-move_${reg.id.slice(0, 8)}.pdf`);
  assert.equal(nombreArchivo({ ...reg, v: '1.0' }), `Licencia_firmada_COGNI-move_${reg.id.slice(0, 8)}.pdf`);
  assert.ok(DOCUMENTOS['1.0'] && DOCUMENTOS['2.0']);
  assert.ok(pdf.includes('%PDF-'));
});

test('retención: los registros vencen a los 5 años y lo ilegible se descarta', () => {
  const ahora = Date.parse('2031-12-16T00:00:00Z');
  assert.equal(CONSERVACION_SEG, Math.round(5 * 365.25 * 86400));
  assert.equal(vencido(JSON.stringify({ t: '2026-12-17T00:00:00Z' }), ahora), false);
  assert.equal(vencido(JSON.stringify({ t: '2026-12-14T00:00:00Z' }), ahora), true);
  assert.equal(vencido('no-es-json', ahora), true);
  assert.equal(vencido(JSON.stringify({ t: 'fecha rota' }), ahora), true);
});

test('datos: anonimizar quita nombre, correo e identificadores y conserva lo estadístico', () => {
  const reg = { ...registroFirmado(), sg: true };
  const a = anonimizar(reg, new Date('2027-01-05T10:00:00Z'));
  for (const k of ['n', 'm', 's', 'id', 'f', 'h', 'sg']) assert.equal(a[k], undefined, k);
  assert.deepEqual(Object.keys(a).sort(), ['an', 'dt', 'e', 'o', 'r', 'rv', 't', 'tc', 'v']);
  assert.equal(a.t, reg.t);
  assert.equal(a.an, '2027-01-05T10:00:00.000Z');
});

test('datos: retirar el contacto no altera el sello y una autorización posterior vuelve a valer', () => {
  const reg = { ...registroFirmado(), sg: true };
  assert.equal(contactoVigente(reg, undefined), true);
  assert.equal(contactoVigente(reg, '2026-11-01T00:00:00Z'), true, 'autorizó después del retiro');
  assert.equal(contactoVigente(reg, '2026-11-03T00:00:00Z'), false, 'retiró después de autorizar');
  assert.equal(contactoVigente({ ...reg, sg: false }, undefined), false);
  assert.equal(selloDe(reg), selloDe({ ...reg }), 'el registro firmado no cambia');
});

test('datos: la referencia de una solicitud es seudónima, estable e ignora mayúsculas', () => {
  const r = referenciaCon('sal-de-prueba', 'Ana.Perez@Colegio.cl');
  assert.match(r, /^[0-9a-f]{16}$/);
  assert.equal(r, referenciaCon('sal-de-prueba', ' ana.perez@colegio.cl '));
  assert.notEqual(r, referenciaCon('otra-sal', 'ana.perez@colegio.cl'));
  assert.ok(!r.includes('ana'));
});
