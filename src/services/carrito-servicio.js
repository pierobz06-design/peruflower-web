/**
 * Carrito de compras (HU07). Se guarda en la sesión del servidor (tabla "sessions"),
 * por eso se mantiene al recargar la página. Solo guarda id de producto y cantidad:
 * los precios y el stock siempre se leen de la base de datos. No se puede pedir más de lo que
 * hay en stock (HU12); el descuento real ocurre al registrar el pedido.
 */
const { listarParaCarrito } = require('../models/producto-modelo');
const { formatearPrecio } = require('../utils/formato');
const { crearErrorVisible } = require('../utils/errores');
const { CANTIDAD_MAXIMA_POR_PRODUCTO, PRODUCTOS_MAXIMOS_EN_CARRITO } = require('../config/pedido');

function leerCarrito(sesion) {
  if (!sesion.carrito || typeof sesion.carrito !== 'object') {
    sesion.carrito = {};
  }
  return sesion.carrito;
}

function limitarCantidad(cantidad) {
  return Math.min(Math.max(Math.trunc(cantidad), 1), CANTIDAD_MAXIMA_POR_PRODUCTO);
}

function contarUnidades(sesion) {
  return Object.values(sesion.carrito || {}).reduce((total, cantidad) => total + cantidad, 0);
}

/** Mensaje cuando se pide más de lo que hay. "enCarrito" son las unidades que ya estaban en el carrito. */
function mensajeSinStock(producto, enCarrito = 0) {
  const quedan = `De "${producto.nombre}" solo ${producto.stock === 1 ? 'queda 1 unidad' : `quedan ${producto.stock} unidades`}`;
  return enCarrito > 0 ? `${quedan} y ya tienes ${enCarrito} en tu carrito.` : `${quedan}.`;
}

async function buscarProductoVendible(productoId) {
  const [producto] = await listarParaCarrito([productoId]);
  if (!producto) {
    throw crearErrorVisible('Este arreglo ya no está disponible en el catálogo.', 404);
  }
  if (!producto.disponible) {
    throw crearErrorVisible('Este arreglo está agotado por ahora.');
  }
  return producto;
}

async function agregarAlCarrito(sesion, productoId, cantidad) {
  const producto = await buscarProductoVendible(productoId);
  const carrito = leerCarrito(sesion);
  if (!carrito[productoId] && Object.keys(carrito).length >= PRODUCTOS_MAXIMOS_EN_CARRITO) {
    throw crearErrorVisible('Tu carrito ya tiene el máximo de productos distintos permitidos.');
  }
  const enCarrito = carrito[productoId] || 0;
  if (enCarrito + cantidad > producto.stock) {
    throw crearErrorVisible(mensajeSinStock(producto, enCarrito), 409);
  }
  carrito[productoId] = limitarCantidad(enCarrito + cantidad);
  return producto;
}

async function actualizarCantidad(sesion, productoId, cantidad) {
  const carrito = leerCarrito(sesion);
  if (!carrito[productoId]) {
    throw crearErrorVisible('Ese producto ya no está en tu carrito.', 404);
  }
  // Bajar la cantidad siempre se permite; subirla solo si hay stock.
  if (cantidad > carrito[productoId]) {
    const producto = await buscarProductoVendible(productoId);
    if (cantidad > producto.stock) {
      throw crearErrorVisible(mensajeSinStock(producto), 409);
    }
  }
  carrito[productoId] = limitarCantidad(cantidad);
}

/** Aviso que se muestra en el producto del carrito si no se puede pedir tal como está. */
function avisoDeStock(producto, cantidad) {
  if (!producto.disponible) {
    return 'Se agotó. Quítalo para continuar.';
  }
  if (cantidad > producto.stock) {
    return `Solo ${producto.stock === 1 ? 'queda 1' : `quedan ${producto.stock}`}. Baja la cantidad para continuar.`;
  }
  return '';
}

function quitarDelCarrito(sesion, productoId) {
  delete leerCarrito(sesion)[productoId];
}

function vaciarCarrito(sesion) {
  sesion.carrito = {};
}

const redondear = (monto) => Math.round(monto * 100) / 100;

/**
 * Arma el detalle del carrito con precios y stock actuales. Quita productos que fueron ocultados
 * y marca los que se agotaron o ya no alcanzan para la cantidad elegida.
 */
async function obtenerResumenCarrito(sesion) {
  const carrito = leerCarrito(sesion);
  const ids = Object.keys(carrito).map(Number);
  const productos = await listarParaCarrito(ids);
  const porId = new Map(productos.map((producto) => [producto.id, producto]));

  for (const id of ids) {
    if (!porId.has(id)) {
      delete carrito[id];
    }
  }

  const items = ids
    .filter((id) => porId.has(id))
    .map((id) => {
      const producto = porId.get(id);
      const cantidad = carrito[id];
      const subtotal = redondear(producto.precioFinal * cantidad);
      const aviso = avisoDeStock(producto, cantidad);
      return {
        productoId: producto.id,
        nombre: producto.nombre,
        slug: producto.slug,
        miniatura: producto.miniatura,
        disponible: producto.disponible,
        aviso,
        cantidadMaxima: Math.max(
          Math.min(producto.stock, CANTIDAD_MAXIMA_POR_PRODUCTO),
          Math.min(cantidad, CANTIDAD_MAXIMA_POR_PRODUCTO),
        ),
        precio: producto.precioFinal,
        precioTexto: producto.precioTexto,
        cantidad,
        subtotal,
        subtotalTexto: formatearPrecio(subtotal),
      };
    });

  const subtotal = redondear(
    items.filter((item) => item.disponible).reduce((total, item) => total + item.subtotal, 0),
  );
  return {
    items,
    cantidadTotal: items.reduce((total, item) => total + item.cantidad, 0),
    subtotal,
    subtotalTexto: formatearPrecio(subtotal),
    hayNoDisponibles: items.some((item) => item.aviso !== ''),
  };
}

module.exports = {
  agregarAlCarrito,
  actualizarCantidad,
  quitarDelCarrito,
  vaciarCarrito,
  contarUnidades,
  obtenerResumenCarrito,
  redondear,
};
