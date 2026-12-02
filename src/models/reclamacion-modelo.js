/**
 * Libro de Reclamaciones virtual (HU15): registro de reclamos y quejas, consulta y respuesta
 * desde el panel. El número visible (RC-2026-000001) se genera a partir del id autoincremental.
 */
const { pool } = require('../config/database');

const COLUMNAS = `r.id, r.codigo, r.tipo, r.cliente_id, r.consumidor_nombres, r.consumidor_apellidos,
  r.tipo_documento, r.numero_documento, r.domicilio, r.telefono, r.email, r.es_menor,
  r.apoderado_nombre, r.tipo_bien, r.pedido_codigo, r.monto_reclamado, r.descripcion_bien,
  r.detalle, r.pedido_consumidor, r.fecha_limite, r.estado, r.respuesta, r.fecha_respuesta,
  r.created_at, a.nombre AS respondido_por`;

async function crearReclamacion(datos) {
  const conexion = await pool.getConnection();
  try {
    await conexion.beginTransaction();
    const [resultado] = await conexion.execute(
      `INSERT INTO reclamaciones
         (tipo, cliente_id, consumidor_nombres, consumidor_apellidos, tipo_documento,
          numero_documento, domicilio, telefono, email, es_menor, apoderado_nombre, tipo_bien,
          pedido_codigo, monto_reclamado, descripcion_bien, detalle, pedido_consumidor, fecha_limite)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        datos.tipo,
        datos.clienteId || null,
        datos.nombres,
        datos.apellidos,
        datos.tipoDocumento,
        datos.numeroDocumento,
        datos.domicilio,
        datos.telefono,
        datos.email,
        datos.esMenor ? 1 : 0,
        datos.esMenor ? datos.apoderadoNombre : null,
        datos.tipoBien,
        datos.pedidoCodigo || null,
        datos.montoReclamado ?? null,
        datos.descripcionBien,
        datos.detalle,
        datos.pedidoConsumidor,
        datos.fechaLimite,
      ],
    );
    const id = resultado.insertId;
    const codigo = `RC-${datos.anio}-${String(id).padStart(6, '0')}`;
    await conexion.execute('UPDATE reclamaciones SET codigo = ? WHERE id = ?', [codigo, id]);
    await conexion.commit();
    return codigo;
  } catch (error) {
    await conexion.rollback();
    throw error;
  } finally {
    conexion.release();
  }
}

async function obtenerReclamacion(codigo) {
  const [filas] = await pool.execute(
    `SELECT ${COLUMNAS}
     FROM reclamaciones r
     LEFT JOIN administradores a ON a.id = r.administrador_id
     WHERE r.codigo = ?`,
    [codigo],
  );
  return filas[0] || null;
}

/** Lista para el panel. "vencidas" son las pendientes cuyo plazo ya pasó. */
async function listarReclamaciones({ estado, buscar, hoy }) {
  const condiciones = [];
  const parametros = [];
  if (estado === 'vencidas') {
    condiciones.push("r.estado = 'Pendiente' AND r.fecha_limite < ?");
    parametros.push(hoy);
  } else if (estado) {
    condiciones.push('r.estado = ?');
    parametros.push(estado);
  }
  if (buscar) {
    condiciones.push(
      "(r.codigo LIKE ? OR CONCAT(r.consumidor_nombres, ' ', r.consumidor_apellidos) LIKE ? OR r.email LIKE ? OR r.numero_documento LIKE ? OR r.pedido_codigo LIKE ?)",
    );
    parametros.push(...Array(5).fill(`%${buscar}%`));
  }
  const donde = condiciones.length > 0 ? `WHERE ${condiciones.join(' AND ')}` : '';
  const [filas] = await pool.execute(
    `SELECT ${COLUMNAS}
     FROM reclamaciones r
     LEFT JOIN administradores a ON a.id = r.administrador_id
     ${donde}
     ORDER BY r.estado = 'Pendiente' DESC, r.fecha_limite, r.id DESC
     LIMIT 200`,
    parametros,
  );
  return filas;
}

async function contarReclamaciones(hoy) {
  const [[fila]] = await pool.execute(
    `SELECT SUM(estado = 'Pendiente') AS pendientes,
            SUM(estado = 'Pendiente' AND fecha_limite < ?) AS vencidas
     FROM reclamaciones`,
    [hoy],
  );
  return { pendientes: Number(fila.pendientes) || 0, vencidas: Number(fila.vencidas) || 0 };
}

/** Guarda la respuesta del proveedor. Solo se responde una vez (si ya estaba respondida, no cambia). */
async function responderReclamacion(id, respuesta, administradorId) {
  const [resultado] = await pool.execute(
    `UPDATE reclamaciones
     SET respuesta = ?, fecha_respuesta = NOW(), administrador_id = ?, estado = 'Respondido'
     WHERE id = ? AND estado = 'Pendiente'`,
    [respuesta, administradorId, id],
  );
  return resultado.affectedRows === 1;
}

module.exports = {
  crearReclamacion,
  obtenerReclamacion,
  listarReclamaciones,
  contarReclamaciones,
  responderReclamacion,
};
