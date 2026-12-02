const { body } = require('express-validator');
const { reglaNombre, limpiarTelefono, limpiarTexto } = require('./validacion');

const TIPOS = ['Reclamo', 'Queja'];
const TIPOS_DOCUMENTO = ['DNI', 'CE', 'Pasaporte'];
const TIPOS_BIEN = ['Producto', 'Servicio'];
const ESTADOS = ['Pendiente', 'Respondido'];

const PATRONES_DOCUMENTO = {
  DNI: { patron: /^\d{8}$/, mensaje: 'El DNI tiene 8 dígitos.' },
  CE: {
    patron: /^[A-Z0-9]{9,12}$/,
    mensaje: 'El carné de extranjería tiene entre 9 y 12 caracteres.',
  },
  Pasaporte: { patron: /^[A-Z0-9]{6,12}$/, mensaje: 'El pasaporte tiene entre 6 y 12 caracteres.' },
};

function textoLibre(campo, { minimo, maximo, mensaje }) {
  return body(campo)
    .customSanitizer(limpiarTexto)
    .trim()
    .isLength({ min: minimo, max: maximo })
    .withMessage(mensaje);
}

// HU15: Hoja de Reclamación virtual
const reglasReclamacion = [
  body('tipo').isIn(TIPOS).withMessage('Indica si es un reclamo o una queja.'),
  reglaNombre('nombres', 'tus nombres'),
  reglaNombre('apellidos', 'tus apellidos'),
  body('tipoDocumento').isIn(TIPOS_DOCUMENTO).withMessage('Elige el tipo de documento.'),
  body('numeroDocumento')
    .trim()
    .toUpperCase()
    .custom((valor, { req }) => {
      const regla = PATRONES_DOCUMENTO[req.body.tipoDocumento];
      if (!regla) {
        throw new Error('Elige el tipo de documento.');
      }
      if (!regla.patron.test(valor)) {
        throw new Error(regla.mensaje);
      }
      return true;
    }),
  textoLibre('domicilio', {
    minimo: 5,
    maximo: 200,
    mensaje: 'Escribe tu domicilio (entre 5 y 200 caracteres).',
  }),
  body('telefono')
    .customSanitizer(limpiarTelefono)
    .matches(/^\d{7,9}$/)
    .withMessage('Escribe un teléfono de 7 a 9 dígitos.'),
  body('email')
    .trim()
    .toLowerCase()
    .isLength({ max: 160 })
    .withMessage('El correo es demasiado largo.')
    .bail()
    .isEmail()
    .withMessage('Escribe un correo válido: ahí te enviaremos la copia y la respuesta.'),
  body('esMenor').customSanitizer((valor) => valor === 'si'),
  body('apoderadoNombre')
    .if((valor, { req }) => req.body.esMenor === true)
    .customSanitizer(limpiarTexto)
    .trim()
    .isLength({ min: 5, max: 160 })
    .withMessage(
      'Si eres menor de edad, escribe el nombre completo de tu padre, madre o apoderado.',
    ),
  body('tipoBien').isIn(TIPOS_BIEN).withMessage('Indica si se trata de un producto o un servicio.'),
  body('pedidoCodigo')
    .optional({ values: 'falsy' })
    .trim()
    .toUpperCase()
    .matches(/^PF-\d{6}$/)
    .withMessage('El número de pedido tiene el formato PF-000001. Déjalo vacío si no lo tienes.'),
  body('montoReclamado')
    .optional({ values: 'falsy' })
    .trim()
    .matches(/^\d{1,6}(\.\d{1,2})?$/)
    .withMessage('Escribe un monto válido, por ejemplo 150 o 150.50, o déjalo vacío.')
    .bail()
    .toFloat(),
  textoLibre('descripcionBien', {
    minimo: 5,
    maximo: 500,
    mensaje: 'Describe el producto o servicio (entre 5 y 500 caracteres).',
  }),
  textoLibre('detalle', {
    minimo: 20,
    maximo: 2000,
    mensaje: 'Cuéntanos qué pasó (entre 20 y 2000 caracteres).',
  }),
  textoLibre('pedidoConsumidor', {
    minimo: 5,
    maximo: 1000,
    mensaje: 'Indica qué solicitas (entre 5 y 1000 caracteres).',
  }),
  body('declaracion')
    .equals('si')
    .withMessage('Confirma que la información es verdadera para registrar tu hoja.'),
  body('aceptaPrivacidad')
    .equals('si')
    .withMessage('Debes aceptar el tratamiento de tus datos para atender tu reclamo.'),
];

const reglasRespuestaReclamacion = [
  body('respuesta')
    .customSanitizer(limpiarTexto)
    .trim()
    .isLength({ min: 20, max: 3000 })
    .withMessage('Escribe la respuesta y las acciones adoptadas (entre 20 y 3000 caracteres).'),
];

module.exports = {
  reglasReclamacion,
  reglasRespuestaReclamacion,
  TIPOS,
  TIPOS_DOCUMENTO,
  TIPOS_BIEN,
  ESTADOS,
};
