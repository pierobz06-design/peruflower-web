// Reglas del pedido (HU07, HU08)
const HORARIOS_ENTREGA = [
  'Mañana (9:00 a 13:00)',
  'Tarde (13:00 a 17:00)',
  'Noche (17:00 a 20:00)',
];

const CANTIDAD_MAXIMA_POR_PRODUCTO = 20;
const PRODUCTOS_MAXIMOS_EN_CARRITO = 30;
const DIAS_MAXIMOS_ANTICIPACION = 60;
// Con este stock o menos, la página del producto avisa "¡Quedan N!" (HU12).
const STOCK_POCAS_UNIDADES = 3;

module.exports = {
  HORARIOS_ENTREGA,
  CANTIDAD_MAXIMA_POR_PRODUCTO,
  PRODUCTOS_MAXIMOS_EN_CARRITO,
  DIAS_MAXIMOS_ANTICIPACION,
  STOCK_POCAS_UNIDADES,
};
