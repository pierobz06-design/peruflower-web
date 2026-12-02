const { listarReclamaciones, obtenerReclamacion } = require('../models/reclamacion-modelo');
const { responder } = require('../services/reclamacion-servicio');
const { obtenerErrores } = require('../middlewares/validacion');
const { fechaHoyLima } = require('../utils/fechas');

const FILTROS = ['Pendiente', 'Respondido', 'vencidas'];

// HU15: hojas del Libro de Reclamaciones, primero las pendientes con el plazo más cercano.
async function listar(req, res) {
  const estado = FILTROS.includes(req.query.estado) ? req.query.estado : '';
  const buscar = String(req.query.buscar || '')
    .trim()
    .slice(0, 60);
  const hoy = fechaHoyLima();
  res.render('admin/reclamaciones', {
    titulo: 'Libro de Reclamaciones | Panel Perú Flowers',
    seccion: 'reclamaciones',
    reclamaciones: await listarReclamaciones({ estado, buscar, hoy }),
    estado,
    buscar,
    hoy,
  });
}

async function cargarReclamacion(req, res, next) {
  const codigo = String(req.params.codigo || '');
  const reclamacion = /^RC-\d{4}-\d{6}$/.test(codigo) ? await obtenerReclamacion(codigo) : null;
  if (!reclamacion) {
    return next('route');
  }
  req.reclamacion = reclamacion;
  next();
}

function mostrarDetalle(req, res, { valores = {}, errores = {}, estado = 200 } = {}) {
  res.status(estado).render('admin/reclamacion-detalle', {
    titulo: `Hoja ${req.reclamacion.codigo} | Panel Perú Flowers`,
    seccion: 'reclamaciones',
    estilos: ['reclamaciones'],
    reclamacion: req.reclamacion,
    vencida:
      req.reclamacion.estado === 'Pendiente' && req.reclamacion.fecha_limite < fechaHoyLima(),
    valores,
    errores,
  });
}

async function registrarRespuesta(req, res) {
  const errores = obtenerErrores(req);
  if (errores) {
    return mostrarDetalle(req, res, { valores: req.body, errores, estado: 422 });
  }
  try {
    const reclamacion = await responder(req.reclamacion, req.body.respuesta, req.session.adminId);
    req.session.aviso = {
      tipo: 'exito',
      texto: `Respuesta guardada y enviada a ${reclamacion.email}.`,
    };
  } catch (error) {
    if (!error.expose) {
      throw error;
    }
    req.session.aviso = { tipo: 'error', texto: error.message };
  }
  res.redirect(`/admin/reclamaciones/${req.reclamacion.codigo}`);
}

module.exports = {
  listar,
  cargarReclamacion,
  mostrarDetalle: (req, res) => mostrarDetalle(req, res),
  registrarRespuesta,
};
