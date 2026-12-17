import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const vercel = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8'));
const cabeceras = Object.fromEntries(vercel.headers.find((h) => h.source === '/(.*)').headers.map((h) => [h.key.toLowerCase(), h.value]));

test('config: cabeceras de seguridad en todo el sitio', () => {
  assert.match(cabeceras['content-security-policy'], /frame-ancestors 'none'/);
  assert.match(cabeceras['content-security-policy'], /object-src 'none'/);
  assert.match(cabeceras['content-security-policy'], /connect-src 'self'/);
  assert.doesNotMatch(cabeceras['content-security-policy'], /unsafe-eval/);
  assert.equal(cabeceras['x-frame-options'], 'DENY');
  assert.equal(cabeceras['x-content-type-options'], 'nosniff');
  assert.equal(cabeceras['cross-origin-opener-policy'], 'same-origin');
  assert.match(cabeceras['strict-transport-security'], /max-age=\d{8}/);
});

test('config: www redirige de forma permanente al dominio principal', () => {
  const r = (vercel.redirects || []).find((x) => x.has?.some((h) => h.type === 'host' && h.value === 'www.cognicionenmovimiento.cl'));
  assert.ok(r, 'falta la redirección de www');
  assert.equal(r.permanent, true);
  assert.equal(r.destination, 'https://cognicionenmovimiento.cl/$1');
});

test('panel: las tablas desplazables se pueden recorrer con el teclado', async () => {
  const html = await readFile(new URL('../src/admin/index.html', import.meta.url), 'utf8');
  const tablas = html.match(/<div [^>]*class="tabla-wrap[^"]*"[^>]*>/g) || [];
  assert.ok(tablas.length >= 4);
  for (const t of tablas) assert.match(t, /tabindex="0"/, t);
});

test('sitio: los títulos de las tarjetas de licencia usan colores con contraste AA sobre su fondo', async () => {
  const html = await readFile(new URL('../src/index.html', import.meta.url), 'utf8');
  const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
  const contraste = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const colores = [...html.matchAll(/class="lic-card" style="--c:(#[0-9A-Fa-f]{6})"/g)].map((m) => m[1]);
  assert.ok(colores.length >= 2);
  for (const c of colores) assert.ok(contraste(c, '#F2F5FC') >= 4.5, `${c}: ${contraste(c, '#F2F5FC').toFixed(2)}:1`);
});
