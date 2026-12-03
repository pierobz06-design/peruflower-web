const { body } = require('express-validator');
const { reglaNombre } = require('./validacion');
const {
  limpiarNumeroTarjeta,
  cumpleLuhn,
  longitudCvv,
  vencimientoValido,
} = require('../../public/js/utils/tarjeta.js');

// HU11 - Tarjeta (pasarela simulada): número validado con Luhn, titular, vencimiento y CVV.
const reglasTarjeta = [
  body('numeroTarjeta')
    .customSanitizer(limpiarNumeroTarjeta)
    .matches(/^\d{13,19}$/)
    .withMessage('Escribe el número completo de la tarjeta.')
    .bail()
    .custom(cumpleLuhn)
    .withMessage('El número de tarjeta no es válido. Revísalo.'),
  reglaNombre('titularTarjeta', 'el nombre como aparece en la tarjeta', { minimo: 3, maximo: 60 }),
  body('vencimiento')
    .trim()
    .custom((valor) => vencimientoValido(valor))
    .withMessage('Escribe un vencimiento válido (MM/AA) que no haya pasado.'),
  body('cvv')
    .trim()
    .custom((valor, { req }) =>
      new RegExp(`^\\d{${longitudCvv(req.body.numeroTarjeta)}}$`).test(valor),
    )
    .withMessage('Escribe el código de seguridad (CVV) de tu tarjeta.'),
];

// HU11 - Yape con código de aprobación (celular + código de 6 dígitos de la app).
const reglasYape = [
  body('celularYape')
    .customSanitizer((valor) => String(valor || '').replace(/\s/g, ''))
    .matches(/^9\d{8}$/)
    .withMessage('Escribe el celular afiliado a Yape (9 dígitos, empieza con 9).'),
  body('codigoAprobacion')
    .customSanitizer((valor) => String(valor || '').replace(/\s/g, ''))
    .matches(/^\d{6}$/)
    .withMessage('Escribe el código de aprobación de 6 dígitos que muestra tu app de Yape.'),
];

module.exports = { reglasTarjeta, reglasYape };
