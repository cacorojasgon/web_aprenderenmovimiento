# Cognición en Movimiento · COGNI-move

Sitio web del programa **Cognición en Movimiento (COGNI-move)**, Universidad Andrés Bello.

## Estructura

```
├── src/
│   ├── index.html        # Fuente del sitio (un solo archivo, con imágenes embebidas)
│   ├── favicon.svg       # Ícono fuente; el build genera .ico, PNG y manifest
│   └── admin/            # Panel interno /admin (registro de descargas, tablas y Excel)
├── api/
│   ├── contacto.js       # Formulario de contacto → correo (Resend)
│   ├── descarga.js       # Única vía de descarga: valida licencia + nombre + correo, firma, registra y entrega el archivo
│   ├── licencia.js       # PDF de la licencia firmada para quien la firmó (token de 24 h)
│   ├── licencia-correo.js # Envía esa copia firmada al correo indicado al firmar
│   ├── registro.js       # Eventos complementarios de la licencia (copia sin firmar guardada)
│   ├── admin/            # login, logout, datos del panel y licencias firmadas (PDF)
│   └── _lib/             # catálogo, firma y PDF de la licencia, validación, sesión, rate limit
│       └── licencias/    # Texto canónico de cada versión de la licencia (lo genera el build; no editar)
├── recursos/             # Archivos descargables (no se publican; solo los entrega /api/descarga)
├── scripts/
│   ├── build.mjs         # src/ → public/ (optimiza imágenes, separa JS, genera favicons)
│   ├── dev.mjs           # Servidor local que imita Vercel
│   └── hash-password.mjs # Genera ADMIN_PASS_HASH y SESSION_SECRET
├── tests/                # node --test
└── vercel.json           # Build, cabeceras de seguridad y CSP
```

`public/` se genera en cada build y no se versiona.

## Editar el sitio

Toda edición parte de **`src/index.html`** (no de una copia offline anterior). Se puede seguir trabajando
como archivo único con imágenes en base64: el build las extrae, deduplica y optimiza.

Reglas para que el build no falle:

- Sin manejadores inline (`onclick="..."`): usar `data-*` y `addEventListener`. La CSP no permite JS inline.
- Todo material descargable pasa por la ventana de licencia: botón con `data-licencia` y `data-recurso`, archivo
  en `recursos/` y entrada en `RECURSOS` de `api/_lib/catalogo.js`. El build se detiene si encuentra un enlace
  directo a un archivo (PDF, Word, Excel, etc.) o un recurso sin archivo. Si una versión offline trae el archivo
  embebido (`<div hidden><a id="…" href="data:…">`), el build local actualiza `recursos/`: hay que incluirlo en el commit.
- Si cambia el texto de la licencia, subir la versión en `VERSIONES_LICENCIA` (catálogo) y en `VERSION` de `src/index.html`.
  El texto de cada versión queda congelado en `api/_lib/licencias/v<versión>.js` (con su huella SHA-256) y es el
  que se imprime en las copias firmadas: el build se detiene si el texto cambia sin subir la versión. Al publicar una
  versión nueva, el build local crea su archivo y hay que incluirlo en el commit; nunca borrar versiones anteriores.
- Opciones nuevas de motivo o país del formulario también van en el catálogo (el build valida que coincidan).

### Idiomas

El sitio se escribe en español. El botón de idioma (arriba a la derecha) traduce la página en el navegador con
`src/i18n/<idioma>.json`: la clave es el texto en español (con los espacios normalizados) y el valor, su traducción.
Hoy existe `en.json` (inglés de EE. UU.). El diccionario se descarga solo al elegir el idioma; la elección se
recuerda en el navegador y también se puede abrir el sitio con `?lang=en`.

- Al agregar o cambiar un texto en `src/index.html`, agregar su traducción en `src/i18n/en.json`. Si falta, el texto
  se muestra en español, el build lo avisa y `npm test` falla.
- No se traducen el texto de la licencia (`<article data-lic-texto>`, es el que se firma; en inglés se muestra un
  aviso de que el texto vinculante está en español) ni los elementos con `translate="no"`.
- Las opciones del formulario se envían siempre en español y los correos, PDF firmados y el panel `/admin` siguen en
  español.
- Para otro idioma: crear `src/i18n/<código>.json` y sumarlo a `DICCIONARIOS` y `NOMBRES` en el script del selector
  y al menú `#idioma-menu` de `src/index.html`.

## Auditorías

Las revisiones de seguridad, UX/UI y accesibilidad, con sus hallazgos, correcciones y riesgos aceptados, se
registran en [`docs/auditorias.md`](docs/auditorias.md). Agregar una entrada fechada en cada nueva auditoría.

## Build y pruebas locales

Requiere Node 22.

```bash
npm ci
```

```bash
npm run build
```

```bash
npm test
```

Servidor local con almacenamiento y correo simulados (no necesita credenciales; los correos se
muestran en consola y en `/__correos`):

```bash
DEV_MOCK=1 npm run dev
```

Para probar `/admin` en local, crear `.env.local` (ignorado por git) con `ADMIN_USER`, `ADMIN_PASS_HASH`
y `SESSION_SECRET` generados con `npm run hash-password`.

El build es reproducible: misma entrada → mismos archivos y mismos nombres con hash.

## Variables de entorno en Vercel

El repositorio es público: **ninguna credencial va en el código**. Se configuran en
Vercel → Project → Settings → Environment Variables (Production).

| Variable | Uso |
|---|---|
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Upstash Redis (Vercel → Storage / Marketplace → Upstash). Se crean solas al conectar la base al proyecto. |
| `RESEND_API_KEY` | Envío de correos del formulario (resend.com). |
| `CONTACT_TO` | Destinatario del formulario (por ahora `christian.campos@unab.cl`). Admite varios separados por coma. |
| `CONTACT_FROM` | Remitente de los correos, p. ej. `Cognición en Movimiento <contacto@cognicionenmovimiento.cl>` con el dominio verificado en Resend. **Necesario** para enviar la licencia firmada a quienes descargan (sin dominio verificado, Resend solo entrega al dueño de la cuenta). |
| `ADMIN_USER` | Usuario del panel `/admin`. |
| `ADMIN_PASS_HASH` | Hash scrypt de la contraseña (`npm run hash-password`). Nunca la contraseña en claro. |
| `SESSION_SECRET` | Secreto aleatorio (≥ 32 caracteres) para firmar la sesión, sellar las licencias firmadas y anonimizar IPs del rate limit. |

Sin estas variables el sitio sigue cargando, pero el formulario responde que el envío no está disponible,
las descargas no se entregan (no se pueden registrar) y `/admin` permanece cerrado.

Cambiar la contraseña del panel: `npm run hash-password`, reemplazar `ADMIN_PASS_HASH` en Vercel y
redeploy. Cambiar `SESSION_SECRET` cierra todas las sesiones abiertas y vence los enlaces de 24 h a las licencias
firmadas; las licencias ya emitidas conservan su sello y siguen disponibles en el panel.

## Licencia de los materiales

Desde la versión 2.0 los materiales se distribuyen bajo **Creative Commons Atribución-NoComercial-CompartirIgual 4.0
Internacional (CC BY-NC-SA 4.0)**, según la minuta de la DPI (23-11-2026) con visto bueno de la DPO. La licencia
rige el uso; el sitio solo exige una **constancia electrónica de descarga** (términos y condiciones v2.0) para la
descarga directa desde este sitio. Quien recibe el material de terceros no necesita registrarse.

- Cada material lleva su versión en `RECURSOS` (`api/_lib/catalogo.js`) y el aviso CC dentro del archivo
  (pie de página y bloque final de la plantilla Word).
- La insignia (`src/img/cc-by-nc-sa.svg`, también en la plantilla Word) es la oficial de Creative Commons, tomada del
  paquete `@creativecommons/cc-assets`; se usa según la política de marcas de CC para indicar la licencia aplicada.
- Los usos comerciales se solicitan con el motivo «Solicitar autorización de uso comercial» del formulario.

## Qué se registra

Para descargar, la persona indica nombre y correo y marca dos declaraciones requeridas: (1) conocimiento de la
licencia CC y aceptación de los términos, y (2) autorización del registro para trazabilidad. Una tercera, opcional,
autoriza el contacto para encuestas de impacto. Cada descarga guarda: fecha y hora del servidor, recurso y su
versión, versión de la constancia, nombre, correo, las tres declaraciones, sección de origen y un identificador
técnico de sesión aleatorio. Si el registro no está disponible, el archivo no se entrega. Las copias sin firmar de
los términos se registran sin datos personales. No se guardan IP.

**Conservación: 5 años** (`CONSERVACION_ANIOS`). Cada constancia (`cm:lic:<id>`) se guarda con vencimiento y los
eventos vencidos se eliminan del registro al descargar o al abrir el panel.

**Derechos sobre datos personales:** en `/admin` → Tablas → «Derechos sobre datos personales» se ingresa el
correo dos veces y se elige una acción:

- **Retirar solo la autorización de contacto.** Conserva las descargas. El retiro se guarda aparte
  (`cm:contacto-retirado`), sin modificar las constancias firmadas, por lo que su sello sigue siendo válido. Si la
  persona vuelve a descargar y autoriza el contacto, esa nueva autorización vale.
- **Anonimizar.** Quita nombre, correo e identificadores, y borra las constancias. Las descargas siguen contando en
  las estadísticas.
- **Suprimir todo.** Borra las descargas y las constancias, que dejan de contar en las estadísticas.

Cada acción queda en **Solicitudes atendidas** (`cm:solicitudes`, también en el Excel) con la fecha, la acción, la
cantidad de registros y una **referencia seudónima** del correo: un HMAC con una sal propia guardada en Upstash
(`cm:sal`), sin el correo en claro. Esa referencia se entrega a la persona como número de su solicitud. Las
solicitudes y los retiros de contacto también se conservan 5 años. Los correos ya enviados por Resend, los PDF en
poder de la persona y los Excel ya exportados no se modifican.

## Constancia firmada

La descarga funciona como firma electrónica simple (Ley N° 19.799): la persona indica su nombre y correo, marca
las declaraciones y presiona «Registrar mi descarga». El servidor guarda la constancia (`cm:lic:<id>` en Upstash,
además del registro de eventos) con la fecha y hora del servidor, la huella SHA-256 del texto aceptado y un sello
HMAC; los primeros 20 caracteres del sello son el **código de verificación** que aparece en el PDF. Las firmas de
la licencia propia v1.0 se conservan y siguen emitiendo su PDF original.

- Quien firma descarga el PDF o se lo envía por correo durante 24 horas (máx. 3 envíos por constancia y día).
- En `/admin` → Tablas → Registro de descargas, el botón **PDF** de cada fila regenera la copia firmada
  (mismo contenido que la entregada); el Excel incluye nombre, versión del material, identificador y código.
- Para verificar una copia presentada: buscar su identificador en el panel y comparar el código de verificación.
