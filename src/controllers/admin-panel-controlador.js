const { contarPedidosPorEstado, listarPedidosAdmin } = require('../models/pedido-admin-modelo');
const { contarProductos } = require('../models/producto-admin-modelo');
const { contarReclamaciones } = require('../models/reclamacion-modelo');
const { fechaHoyLima } = require('../utils/fechas');
const { formatearPrecio } = require('../utils/formato');

async function mostrarResumen(req, res) {
  const [pedidos, productos, reclamaciones, ultimos] = await Promise.all([
    contarPedidosPorEstado(),
    contarProductos(),
    contarReclamaciones(fechaHoyLima()),
    listarPedidosAdmin({ tipoFecha: 'pedido' }, 1),
  ]);
  res.render('admin/resumen', {
    titulo: 'Resumen | Panel Perú Flowers',
    seccion: 'resumen',
    pedidos,
    productos,
    reclamaciones,
    montoCobradoTexto: formatearPrecio(pedidos.montoCobrado),
    ultimosPedidos: ultimos.pedidos.slice(0, 6),
  });
}

module.exports = { mostrarResumen };
