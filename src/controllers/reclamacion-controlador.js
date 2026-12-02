const { obtenerClientePorId } = require('../models/cliente-modelo');
const { obtenerReclamacion } = require('../models/reclamacion-modelo');
const {
  registrarReclamacion,
  DIAS_HABILES_RESPUESTA,
} = require('../services/reclamacion-servicio');
const { obtenerErrores } = require('../middlewares/validacion');
const { TIPOS_DOCUMENTO } = require('../middlewares/validar-reclamacion');
const { fechaHoyLima, formatearFechaLarga } = require('../utils/fechas');

// Hojas que la persona registró en esta sesión: solo esas puede volver a ver (constancia).
const MAXIMO_EN_SESION = 10;

async function renderizarFormulario(req, res, { valores, errores = {}, estado = 200 }) {
  res.status(estado).render('pages/libro-reclamaciones', {
    titulo: 'Libro de Reclamaciones | Perú Flowers',
    descripcion: 'Libro de Reclamaciones virtual de Perú Flowers.',
    estilos: ['legal', 'reclamaciones'],
    scripts: ['formularios', 'reclamaciones'],
    valores,
    errores,
    tiposDocumento: TIPOS_DOCUMENTO,
    fechaHoyTexto: formatearFechaLarga(fechaHoyLima()),
    diasRespuesta: DIAS_HABILES_RESPUESTA,
  });
}

// HU15: con sesión iniciada, los datos del cliente se completan solos.
async function mostrarFormulario(req, res) {
  const valores = { tipo: 'Reclamo', tipoDocumento: 'DNI', tipoBien: 'Producto' };
  const cliente = req.session.clienteId ? await obtenerClientePorId(req.session.clienteId) : null;
  if (cliente) {
    Object.assign(valores, {
      nombres: cliente.nombres,
      apellidos: cliente.apellidos,
      email: cliente.email,
      telefono: cliente.telefono,
    });
  }
  if (/^PF-\d{6}$/.test(String(req.query.pedido || ''))) {
    valores.pedidoCodigo = req.query.pedido;
  }
  return renderizarFormulario(req, res, { valores });
}

async function registrar(req, res) {
  const errores = obtenerErrores(req);
  if (errores) {
    return renderizarFormulario(req, res, { valores: req.body, errores, estado: 422 });
  }
  const reclamacion = await registrarReclamacion(req.body, req.session.clienteId);
  req.session.reclamaciones = [reclamacion.codigo, ...(req.session.reclamaciones || [])].slice(
    0,
    MAXIMO_EN_SESION,
  );
  res.redirect(`/libro-de-reclamaciones/${reclamacion.codigo}`);
}

async function mostrarConstancia(req, res, next) {
  const codigo = String(req.params.codigo || '');
  if (!/^RC-\d{4}-\d{6}$/.test(codigo) || !(req.session.reclamaciones || []).includes(codigo)) {
    return next();
  }
  const reclamacion = await obtenerReclamacion(codigo);
  if (!reclamacion) {
    return next();
  }
  res.render('pages/reclamacion-constancia', {
    titulo: `Hoja ${codigo} | Perú Flowers`,
    descripcion: 'Constancia de tu hoja de reclamación.',
    estilos: ['legal', 'reclamaciones'],
    reclamacion,
  });
}

module.exports = { mostrarFormulario, registrar, mostrarConstancia };
