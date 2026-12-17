// Catálogo único del sitio. Lo usan las funciones (listas permitidas) y scripts/build.mjs,
// que falla si el HTML menciona un recurso, motivo o país que no esté aquí.

// Los archivos viven en recursos/ (fuera de public/): solo /api/descarga los entrega,
// después de validar las declaraciones y registrar la constancia de descarga.
export const RECURSOS = [
  {
    id: 'plantilla-ficha-aula',
    nombre: 'Plantilla de ficha de actividad en aula',
    formato: 'Word (.docx)',
    version: '1.0', // versión del material: se registra en cada constancia
    etapas: ['Primera infancia', 'Etapa escolar'],
    archivo: 'plantilla-ficha-aula.docx',
    descarga: 'Plantilla_ficha_de_actividad_Cognicion_en_Movimiento.docx',
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    // id del <a> oculto con el archivo embebido en src/index.html, si se vuelve a pegar una versión offline
    ancla: 'archivo-plantilla-ficha',
  },
];

// Versión vigente al final; las anteriores se mantienen para leer el registro histórico (y emitir sus copias firmadas).
// 1.0: licencia de usuario final propia de la UNAB. 2.0: términos y condiciones de descarga (constancia
// electrónica) con el material bajo licencia Creative Commons CC BY-NC-SA 4.0.
export const VERSIONES_LICENCIA = ['1.0', '2.0'];
export const VERSION_VIGENTE = VERSIONES_LICENCIA.at(-1);

// Cómo se rotula cada versión en el PDF, el correo y el panel.
export const DOCUMENTOS = {
  '1.0': {
    nombre: 'Licencia de uso del material',
    rotulo: 'Licencia de usuario final · Copia firmada',
    cajaTitulo: 'Constancia de aceptación y firma electrónica',
    nota: 'Firmada electrónicamente en el sitio web del programa al indicar nombre y correo, marcar la casilla de aceptación y presionar "Firmar y descargar", conforme a la Ley N° 19.799. La Universidad conserva un registro de igual contenido; el código de verificación permite comprobar la autenticidad de esta copia ante la Universidad.',
    archivo: 'Licencia_firmada_COGNI-move',
  },
  '2.0': {
    nombre: 'Constancia electrónica de descarga',
    rotulo: 'Constancia electrónica de descarga',
    cajaTitulo: 'Datos de la constancia y declaraciones',
    nota: 'Suscrita electrónicamente en el sitio web del programa al indicar nombre y correo, marcar las declaraciones y presionar "Registrar mi descarga", conforme a la Ley N° 19.799. La constancia acredita solo los antecedentes registrados: no constituye una licencia adicional ni condiciona los derechos que CC BY-NC-SA 4.0 reconoce a quienes reciban el material. La Universidad conserva un registro de igual contenido; el código de verificación permite comprobar la autenticidad de esta copia.',
    archivo: 'Constancia_descarga_COGNI-move',
  },
};

// Licencia pública de los materiales desde la versión 2.0.
export const LICENCIA_CC = {
  corto: 'CC BY-NC-SA 4.0',
  nombre: 'Creative Commons Atribución-NoComercial-CompartirIgual 4.0 Internacional',
  url: 'https://creativecommons.org/licenses/by-nc-sa/4.0/',
  resumenEs: 'https://creativecommons.org/licenses/by-nc-sa/4.0/deed.es',
  resumenEn: 'https://creativecommons.org/licenses/by-nc-sa/4.0/deed.en',
  textoLegal: 'https://creativecommons.org/licenses/by-nc-sa/4.0/legalcode.es',
};

// Conservación de los registros con datos personales (validada por la DPO): 5 años desde la descarga.
export const CONSERVACION_ANIOS = 5;
export const CONSERVACION_SEG = Math.round(CONSERVACION_ANIOS * 365.25 * 86400);

export const EVENTOS = {
  descarga: 'Descarga con constancia firmada',
  copia_licencia: 'Copia de los términos guardada',
};

export const ORIGENES = {
  inf: 'Aplicaciones · Primera infancia',
  esc: 'Aplicaciones · Etapa escolar',
  adu: 'Aplicaciones · Adultez',
  otro: 'Otra sección',
};

export const MOTIVOS = [
  'Solicitar información general',
  'Implementar la estrategia en aula',
  'Implementar el programa deportivo Sport+EF',
  'Evaluación y formación cognitivo-motora en adultez',
  'Solicitar un manual',
  'Solicitar una jornada o formación',
  'Proponer el modelo en mi escuela',
  'Investigación, tesis o colaboración',
  'Solicitar autorización de uso comercial',
  'Ejercer derechos sobre mis datos personales',
  'Otro',
];

export const PAISES = [
  'Chile', 'Argentina', 'Bolivia', 'Brasil', 'Colombia', 'Ecuador', 'España',
  'México', 'Perú', 'Uruguay', 'Estados Unidos', 'Otro',
];
