/**
 * Cambios de estructura para bases creadas con una versión anterior de schema.sql.
 * schema.sql solo crea las tablas que faltan; aquí se agregan las columnas nuevas a las tablas
 * que ya existían, sin perder datos. Cada paso revisa antes si ya se aplicó.
 */
const STOCK_INICIAL = 10;

async function existeColumna(conexion, tabla, columna) {
  const [filas] = await conexion.execute(
    `SELECT 1 FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [tabla, columna],
  );
  return filas.length > 0;
}

/**
 * Control de stock: agrega stock y stock_minimo, y convierte "disponible" en una columna
 * calculada (stock > 0). Los productos que estaban disponibles empiezan con STOCK_INICIAL unidades.
 */
async function agregarStock(conexion) {
  if (await existeColumna(conexion, 'productos', 'stock')) {
    return false;
  }
  await conexion.query(
    `ALTER TABLE productos
       ADD COLUMN stock SMALLINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Unidades listas para vender' AFTER imagen,
       ADD COLUMN stock_minimo SMALLINT UNSIGNED NOT NULL DEFAULT 3 COMMENT 'Con este stock o menos el panel avisa' AFTER stock`,
  );
  await conexion.execute('UPDATE productos SET stock = IF(disponible = 1, ?, 0)', [STOCK_INICIAL]);
  await conexion.query(
    `INSERT INTO movimientos_stock (producto_id, tipo, cantidad, stock_resultante, motivo)
     SELECT id, 'Entrada', stock, stock, 'Stock inicial' FROM productos WHERE stock > 0`,
  );
  await conexion.query(
    `ALTER TABLE productos
       DROP INDEX idx_productos_catalogo,
       DROP COLUMN disponible`,
  );
  await conexion.query(
    `ALTER TABLE productos
       ADD COLUMN disponible TINYINT(1) AS (stock > 0) STORED COMMENT '1 = hay stock (se calcula solo)' AFTER stock_minimo,
       ADD KEY idx_productos_catalogo (visible, disponible, precio)`,
  );
  return true;
}

/** Estado "Cancelado": al cancelar un pedido se devuelve su stock. */
async function agregarEstadoCancelado(conexion) {
  const [[columna]] = await conexion.execute(
    `SELECT COLUMN_TYPE FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pedidos' AND COLUMN_NAME = 'estado'`,
  );
  if (columna.COLUMN_TYPE.includes("'Cancelado'")) {
    return false;
  }
  await conexion.query(
    `ALTER TABLE pedidos
       MODIFY estado ENUM('Pendiente', 'Pagado', 'Entregado', 'Cancelado') NOT NULL DEFAULT 'Pendiente'`,
  );
  return true;
}

async function aplicarMigraciones(conexion) {
  const aplicadas = [];
  if (await agregarStock(conexion)) {
    aplicadas.push(`columnas de stock (stock inicial ${STOCK_INICIAL} por producto disponible)`);
  }
  if (await agregarEstadoCancelado(conexion)) {
    aplicadas.push('estado "Cancelado" en pedidos');
  }
  return aplicadas;
}

module.exports = { aplicarMigraciones, STOCK_INICIAL };
