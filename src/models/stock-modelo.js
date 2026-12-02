/**
 * Control de stock (HU12). Todo cambio de stock queda registrado en movimientos_stock (kardex).
 * Las funciones que reciben "conexion" se ejecutan dentro de la transacción de quien las llama
 * (por ejemplo, al guardar un pedido), así el stock y el pedido se guardan juntos o no se guardan.
 */
const { pool } = require('../config/database');
const { crearErrorVisible } = require('../utils/errores');

const TIPOS_MANUALES = ['Entrada', 'Merma', 'Ajuste'];

/** Bloquea las filas de los productos hasta terminar la transacción (evita vender dos veces lo mismo). */
async function bloquearProductos(conexion, ids) {
  const ordenados = [...new Set(ids)].sort((a, b) => a - b);
  const marcadores = ordenados.map(() => '?').join(', ');
  const [filas] = await conexion.execute(
    `SELECT id, nombre, stock FROM productos WHERE id IN (${marcadores}) ORDER BY id FOR UPDATE`,
    ordenados,
  );
  return new Map(filas.map((fila) => [fila.id, fila]));
}

async function moverStock(conexion, producto, movimiento) {
  const stockResultante = producto.stock + movimiento.cantidad;
  await conexion.execute('UPDATE productos SET stock = ? WHERE id = ?', [
    stockResultante,
    producto.id,
  ]);
  await conexion.execute(
    `INSERT INTO movimientos_stock
       (producto_id, tipo, cantidad, stock_resultante, motivo, pedido_id, administrador_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      producto.id,
      movimiento.tipo,
      movimiento.cantidad,
      stockResultante,
      movimiento.motivo || null,
      movimiento.pedidoId || null,
      movimiento.administradorId || null,
    ],
  );
  producto.stock = stockResultante;
  return stockResultante;
}

/**
 * Descuenta el stock de las líneas de un pedido. Si algún producto no alcanza,
 * lanza un error visible y la transacción completa se deshace.
 */
async function descontarStockPedido(conexion, pedido, lineas) {
  const productos = await bloquearProductos(
    conexion,
    lineas.map((linea) => linea.productoId),
  );
  for (const linea of lineas) {
    const producto = productos.get(linea.productoId);
    if (!producto || producto.stock < linea.cantidad) {
      const quedan = producto ? producto.stock : 0;
      throw crearErrorVisible(
        quedan === 0
          ? `"${linea.nombre}" se acaba de agotar. Quítalo de tu carrito para continuar.`
          : `De "${linea.nombre}" solo quedan ${quedan}. Ajusta la cantidad en tu carrito.`,
        409,
      );
    }
  }
  for (const linea of lineas) {
    await moverStock(conexion, productos.get(linea.productoId), {
      tipo: 'Venta',
      cantidad: -linea.cantidad,
      motivo: `Pedido ${pedido.codigo}`,
      pedidoId: pedido.id,
    });
  }
}

/**
 * Devuelve al stock lo que se descontó por un pedido (al cancelarlo). Se basa en las ventas
 * registradas en el kardex, así un pedido anterior al control de stock no devuelve nada.
 */
async function devolverStockPedido(conexion, pedido, administradorId) {
  const [lineas] = await conexion.execute(
    `SELECT producto_id, -SUM(cantidad) AS cantidad
     FROM movimientos_stock
     WHERE pedido_id = ? AND tipo IN ('Venta', 'Devolución')
     GROUP BY producto_id
     HAVING cantidad > 0`,
    [pedido.id],
  );
  if (lineas.length === 0) {
    return;
  }
  const productos = await bloquearProductos(
    conexion,
    lineas.map((linea) => linea.producto_id),
  );
  for (const linea of lineas) {
    await moverStock(conexion, productos.get(linea.producto_id), {
      tipo: 'Devolución',
      cantidad: linea.cantidad,
      motivo: `Pedido ${pedido.codigo} cancelado`,
      pedidoId: pedido.id,
      administradorId,
    });
  }
}

/**
 * Movimiento registrado a mano desde el panel:
 * - Entrada: llegaron o se armaron más unidades (suma).
 * - Merma: unidades que se malograron o se perdieron (resta).
 * - Ajuste: se contó el stock real y se corrige al número indicado.
 */
async function registrarMovimientoManual(productoId, { tipo, cantidad, motivo, administradorId }) {
  const conexion = await pool.getConnection();
  try {
    await conexion.beginTransaction();
    const producto = (await bloquearProductos(conexion, [productoId])).get(productoId);
    if (!producto) {
      throw crearErrorVisible('El producto ya no existe.', 404);
    }
    const cambio =
      tipo === 'Entrada' ? cantidad : tipo === 'Merma' ? -cantidad : cantidad - producto.stock;
    if (tipo === 'Merma' && cantidad > producto.stock) {
      throw Object.assign(
        crearErrorVisible(`No puedes restar ${cantidad}: el stock actual es ${producto.stock}.`),
        { campo: 'cantidad' },
      );
    }
    if (cambio === 0) {
      throw Object.assign(
        crearErrorVisible(`El stock ya es ${producto.stock}; no hay nada que ajustar.`),
        { campo: 'cantidad' },
      );
    }
    const stock = await moverStock(conexion, producto, {
      tipo,
      cantidad: cambio,
      motivo,
      administradorId,
    });
    await conexion.commit();
    return { cambio, stock };
  } catch (error) {
    await conexion.rollback();
    throw error;
  } finally {
    conexion.release();
  }
}

/** Stock inicial de un producto nuevo (dentro de la transacción que lo crea). */
async function registrarStockInicial(conexion, productoId, cantidad, administradorId) {
  if (cantidad <= 0) {
    return;
  }
  await conexion.execute(
    `INSERT INTO movimientos_stock
       (producto_id, tipo, cantidad, stock_resultante, motivo, administrador_id)
     VALUES (?, 'Entrada', ?, ?, 'Stock inicial', ?)`,
    [productoId, cantidad, cantidad, administradorId || null],
  );
}

/** Historial (kardex) de un producto, del más reciente al más antiguo. */
async function listarMovimientos(productoId, limite = 50) {
  const [filas] = await pool.execute(
    `SELECT m.tipo, m.cantidad, m.stock_resultante, m.motivo, m.created_at,
            p.codigo AS pedido_codigo, a.nombre AS administrador
     FROM movimientos_stock m
     LEFT JOIN pedidos p ON p.id = m.pedido_id
     LEFT JOIN administradores a ON a.id = m.administrador_id
     WHERE m.producto_id = ?
     ORDER BY m.created_at DESC, m.id DESC
     LIMIT ?`,
    [productoId, String(limite)],
  );
  return filas;
}

module.exports = {
  TIPOS_MANUALES,
  descontarStockPedido,
  devolverStockPedido,
  registrarMovimientoManual,
  registrarStockInicial,
  listarMovimientos,
};
