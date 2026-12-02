/**
 * Libro de Reclamaciones (HU15):
 * - Al registrar una hoja se fija el plazo de respuesta (15 días hábiles) y se envía una copia
 *   al correo del consumidor, como exige el reglamento.
 * - Al responder desde el panel, la respuesta también se envía por correo.
 */
const {
  crearReclamacion,
  obtenerReclamacion,
  responderReclamacion,
} = require('../models/reclamacion-modelo');
const { enviarEnSegundoPlano } = require('./correo-servicio');
const { fechaHoyLima, sumarDiasHabiles } = require('../utils/fechas');
const { crearErrorVisible } = require('../utils/errores');

const DIAS_HABILES_RESPUESTA = 15;

async function registrarReclamacion(formulario, clienteId) {
  const hoy = fechaHoyLima();
  const codigo = await crearReclamacion({
    ...formulario,
    clienteId,
    anio: hoy.slice(0, 4),
    fechaLimite: sumarDiasHabiles(hoy, DIAS_HABILES_RESPUESTA),
  });
  const reclamacion = await obtenerReclamacion(codigo);
  enviarEnSegundoPlano({
    para: reclamacion.email,
    asunto: `Copia de tu ${reclamacion.tipo.toLowerCase()} ${reclamacion.codigo} - Libro de Reclamaciones`,
    plantilla: 'reclamacion-registrada',
    datos: { reclamacion },
  });
  return reclamacion;
}

async function responder(reclamacion, respuesta, administradorId) {
  if (!(await responderReclamacion(reclamacion.id, respuesta, administradorId))) {
    throw crearErrorVisible('Esta hoja ya fue respondida.', 409);
  }
  const actualizada = await obtenerReclamacion(reclamacion.codigo);
  enviarEnSegundoPlano({
    para: actualizada.email,
    asunto: `Respuesta a tu ${actualizada.tipo.toLowerCase()} ${actualizada.codigo}`,
    plantilla: 'reclamacion-respondida',
    datos: { reclamacion: actualizada },
  });
  return actualizada;
}

module.exports = { registrarReclamacion, responder, DIAS_HABILES_RESPUESTA };
