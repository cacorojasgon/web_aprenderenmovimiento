# Bitácora de auditorías

Registro fechado de las revisiones de seguridad, UX/UI y accesibilidad del sitio cognicionenmovimiento.cl, el
panel `/admin` y las funciones de `/api`. Cada entrada indica qué se revisó, qué se encontró, qué se corrigió y qué
queda abierto. Las más recientes van primero.

Severidad: **Alta** (exposición de datos o acceso indebido probable), **Media** (defecto real con impacto acotado),
**Baja** (endurecimiento o mejora menor).

---

## 2026-12-17 · Auditoría de seguridad, UX/UI y accesibilidad

**Alcance:** sitio público (escritorio y móvil, español e inglés), ventana de descarga en sus dos pasos, panel
`/admin` (acceso, resumen y tablas) y las 11 funciones de `/api`. Se revisó la rama `master-yietfz`, que incluye la
migración a CC BY-NC-SA 4.0 y la constancia de descarga v2.0 (pull request #6).

**Método:**
- Lectura del código de cada borde de entrada: validación de campos, límites de frecuencia, protección contra
  solicitudes de otros sitios, sesión del panel, mensajes de error, registros del servidor y escape de HTML.
- Búsqueda de credenciales en el repositorio y en su historial.
- Cabeceras de seguridad comprobadas en producción.
- Accesibilidad con axe-core 4.10.2 (WCAG 2.0/2.1 A y AA y buenas prácticas) en 7 vistas.
- Navegador automatizado (Playwright) contra un servidor local con almacenamiento simulado: desborde horizontal en
  móvil, foco con teclado y tamaño de los controles.

### Hallazgos

| # | Severidad | Hallazgo | Estado |
|---|---|---|---|
| 1 | Alta | Contraseña del panel corta y adivinable, definida al crearlo. El panel muestra nombres y correos y permite anonimizar o borrar registros. La mitiga el límite de 5 intentos por IP cada 15 minutos. | **Abierto. Riesgo aceptado** por el responsable del sitio el 2026-12-17 (ver «Riesgos aceptados»). |
| 2 | Media | `www.cognicionenmovimiento.cl` respondía la página completa en vez de redirigir al dominio principal: contenido duplicado para buscadores. | Corregido: redirección permanente en `vercel.json`. |
| 3 | Media | `/api/registro` (evento «copia de los términos guardada») solo tenía límite por IP; desde muchas conexiones se podía inflar el registro. | Corregido: tope global de 600 eventos cada 10 minutos. |
| 4 | Media | El título «Con estas condiciones» de la ventana de descarga tenía contraste 4,2:1 (WCAG AA exige 4,5:1). | Corregido: color `#B04A17`, contraste 5,0:1. |
| 5 | Media | Las tablas desplazables del panel no se podían recorrer con el teclado. | Corregido: `tabindex="0"`, `role="region"` y un nombre propio para cada una. |
| 6 | Baja | Faltaba la cabecera `Cross-Origin-Opener-Policy`. | Corregido: `same-origin`. |
| 7 | Baja | Un mensaje de límite de envíos aún decía «esta licencia». | Corregido, también en inglés. |
| 8 | Baja | Cerrar sesión borra la cookie del navegador, pero una cookie copiada sigue valiendo hasta su vencimiento (8 horas). | Aceptado: se resuelve solo con sesiones guardadas en el servidor. |
| 9 | Baja | 50 intentos de acceso fallidos en 15 minutos, desde cualquier origen, bloquean el panel para todos durante ese lapso. | Aceptado: es el costo de frenar ataques distribuidos. |

### Revisado sin hallazgos

- **Cabeceras en producción:** política de seguridad de contenido sin `unsafe-eval`, con `frame-ancestors 'none'` y
  `object-src 'none'`, más `X-Frame-Options`, `nosniff`, HSTS con preload, `Referrer-Policy` y `Permissions-Policy`.
  El panel agrega `noindex` y `no-referrer`.
- **Funciones de `/api`:** todas rechazan solicitudes de otros sitios y cuerpos de más de 16 KB, validan cada campo
  con listas cerradas o largos máximos y responden errores redactados para el usuario, sin detalles internos.
- **Sesión del panel:** contraseña con scrypt, cookie firmada `HttpOnly`, `Secure` y `SameSite=Strict`, y
  comparaciones en tiempo constante.
- **Datos personales:** ningún registro del servidor (`console.*`) incluye nombres ni correos. Las IP se guardan
  solo como HMAC y vencen con la ventana del límite.
- **Credenciales:** no hay claves en el repositorio ni en su historial.
- **Contenido dinámico:** el sitio y el panel insertan texto con `textContent`; no hay `innerHTML` con datos
  externos. El JSON-LD escapa `<`.
- **Formularios:** los `maxlength` coinciden con los límites del servidor. Si algo falla, los valores no se pierden,
  y los botones se bloquean mientras se envía.
- **Navegación con teclado:** el foco pasa bien entre los pasos de la ventana de descarga y vuelve al botón de
  descarga al cerrarla.
- **Móvil (390 px):** sin desborde horizontal en el sitio ni en el panel.

### Evidencia

- `npm test`: 40/40. Se agregó `tests/config.test.js` (cabeceras, redirección de www, tablas del panel y contraste
  de las tarjetas de licencia).
- axe-core después de los cambios: 0 violaciones en el sitio (escritorio y móvil), los dos pasos de la ventana de
  descarga y el panel (acceso, resumen y tablas).
- Commits `59bcdac` (seguridad) y `594afa5` (accesibilidad).

### Riesgos aceptados

| Fecha | Riesgo | Decisión | Revisar cuando |
|---|---|---|---|
| 2026-12-17 | Contraseña débil del panel (hallazgo 1). | Se mantiene por ahora. | Antes de dar acceso al panel a otras personas, si el registro crece en volumen, o en la próxima auditoría. Para cambiarla: `npm.cmd run hash-password`, reemplazar `ADMIN_PASS_HASH` en Vercel y redesplegar. |

---

## 2026-10-28 · Auditoría inicial de seguridad y UX/UI

Primera revisión del sitio, antes de habilitar el formulario de contacto, el registro de descargas y el panel.
Commits `45eeb02` y `d0aef43`.

- **Seguridad:** cabeceras de seguridad (CSP, HSTS, `X-Frame-Options`, `nosniff`, `Referrer-Policy`,
  `Permissions-Policy`). Se reemplazaron 7 `onclick` en línea, que la CSP bloqueaba en producción, por manejadores
  con `data-*`. Se agregó integridad SRI (sha384) a jsPDF cargado desde cdnjs.
- **Accesibilidad y UX:** el botón «Contacto» del menú pasó a contraste AA. Se agregaron el enlace «Saltar al
  contenido» y la región `<main>`, y se quitaron roles de pestañas inválidos. Los títulos ya no quedan tapados por
  el encabezado fijo al navegar por anclas, y en móvil el menú indica que hay más opciones.
- **Rendimiento:** imágenes optimizadas (de 1,25 MB a 117 KB) con carga diferida.
