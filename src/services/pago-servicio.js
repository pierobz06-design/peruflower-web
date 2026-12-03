/**
 * Pagos del pedido (HU11):
 * 1. Tarjeta: pasarela simulada; si se aprueba, el pedido pasa a "Pagado" (solo se guardan los últimos 4 dígitos).
 * 2. Yape con código de aprobación: pasarela simulada; si se aprueba, el pedido pasa a "Pagado".
 * 3. WhatsApp: el pedido queda "Pendiente" y se arma el mensaje para la recepcionista.
 * En los tres casos se envía al cliente el correo de confirmación del pedido (HU14).
 */
const { registrarPago, obtenerPedidoDeCliente } = require('../models/pedido-modelo');
const { formatearPedido } = require('../utils/formato-pedido');
const { enviarEnSegundoPlano } = require('./correo-servicio');
const { procesarPagoTarjeta, procesarPagoYape } = require('./pasarela-simulada');
const { crearEnlaceWhatsapp, mensajePedido } = require('../utils/whatsapp');
const { crearErrorVisible } = require('../utils/errores');
const negocio = require('../config/negocio');

function exigirPendiente(pedido) {
  if (pedido.estado !== 'Pendiente') {
    throw crearErrorVisible(`El pedido ${pedido.codigo} ya figura como ${pedido.estado}.`, 409);
  }
}

/** HU14: correo con el detalle del pedido, ya con el método de pago elegido. */
async function enviarConfirmacion(codigo, clienteId) {
  const pedido = formatearPedido(await obtenerPedidoDeCliente(codigo, clienteId));
  const enlaceWhatsapp = crearEnlaceWhatsapp(
    negocio.whatsappNumero,
    pedido.metodo_pago === 'whatsapp'
      ? mensajePedido(pedido)
      : `Hola, les escribo por mi pedido ${pedido.codigo}.`,
  );
  enviarEnSegundoPlano({
    para: pedido.cliente_email,
    asunto: `Tu pedido ${pedido.codigo} en Perú Flowers`,
    plantilla: 'pedido-confirmado',
    datos: { pedido, enlaceWhatsapp },
  });
}

async function guardarPago(pedido, datosPago) {
  const actualizado = await registrarPago(pedido.id, datosPago);
  if (!actualizado) {
    throw crearErrorVisible(`El pedido ${pedido.codigo} ya no se puede modificar.`, 409);
  }
  await enviarConfirmacion(pedido.codigo, pedido.cliente_id);
}

async function pagarConTarjeta(pedido, { numeroTarjeta }) {
  exigirPendiente(pedido);
  const resultado = await procesarPagoTarjeta({ numeroTarjeta, monto: pedido.total });
  if (resultado.aprobado) {
    await guardarPago(pedido, {
      metodo: 'tarjeta',
      ultimos4: resultado.ultimos4,
      estado: 'Pagado',
    });
  }
  return resultado;
}

async function pagarConYape(pedido, { celularYape, codigoAprobacion }) {
  exigirPendiente(pedido);
  const resultado = await procesarPagoYape({
    celular: celularYape,
    codigoAprobacion,
    monto: pedido.total,
  });
  if (resultado.aprobado) {
    await guardarPago(pedido, {
      metodo: 'yape',
      codigoOperacion: resultado.codigoOperacion,
      estado: 'Pagado',
    });
  }
  return resultado;
}

async function continuarPorWhatsapp(pedido) {
  exigirPendiente(pedido);
  await guardarPago(pedido, { metodo: 'whatsapp', estado: 'Pendiente' });
  return crearEnlaceWhatsapp(negocio.whatsappNumero, mensajePedido(pedido));
}

module.exports = { pagarConTarjeta, pagarConYape, continuarPorWhatsapp };
