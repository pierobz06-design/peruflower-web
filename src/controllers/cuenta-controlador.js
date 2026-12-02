const { buscarClientePorEmail, crearCliente } = require('../models/cliente-modelo');
const { listarPedidosDeCliente } = require('../models/pedido-modelo');
const { NOMBRES_METODO } = require('../utils/formato-pedido');
const { formatearPrecio } = require('../utils/formato');
const { formatearFechaLarga } = require('../utils/fechas');
const { obtenerErrores } = require('../middlewares/validacion');
const { regenerarSesion, guardarSesion } = require('../middlewares/sesion');
const { rutaSegura } = require('../utils/redireccion');
const { cifrarClave, claveCorrecta } = require('../utils/claves');

function renderizarFormulario(
  res,
  vista,
  { valores = {}, errores = {}, volver = '/', estado = 200 },
) {
  const esRegistro = vista === 'registro';
  res.status(estado).render(`pages/${vista}`, {
    titulo: `${esRegistro ? 'Crear cuenta' : 'Iniciar sesión'} | Perú Flowers`,
    descripcion: 'Accede a tu cuenta de Perú Flowers para hacer tu pedido.',
    estilos: ['cuenta'],
    scripts: ['formularios'],
    valores,
    errores,
    volver,
  });
}

async function iniciarSesionCliente(req, cliente, mensaje) {
  await regenerarSesion(req);
  req.session.clienteId = cliente.id;
  req.session.clienteNombre = cliente.nombres.split(' ')[0];
  req.session.aviso = { tipo: 'exito', texto: mensaje };
  await guardarSesion(req);
}

function mostrarRegistro(req, res) {
  renderizarFormulario(res, 'registro', { volver: rutaSegura(req.query.volver) });
}

async function registrar(req, res) {
  const volver = rutaSegura(req.body.volver);
  const valores = { ...req.body, password: '', confirmarPassword: '' };
  const errores = obtenerErrores(req);
  if (errores) {
    return renderizarFormulario(res, 'registro', { valores, errores, volver, estado: 422 });
  }

  const { nombres, apellidos, email, telefono, password } = req.body;
  if (await buscarClientePorEmail(email)) {
    return renderizarFormulario(res, 'registro', {
      valores,
      errores: { email: 'Ya existe una cuenta con este correo. Inicia sesión.' },
      volver,
      estado: 409,
    });
  }

  const passwordHash = await cifrarClave(password);
  const id = await crearCliente({
    nombres,
    apellidos,
    email,
    telefono,
    passwordHash,
    aceptaPromociones: req.body.aceptaPromociones === 'si',
  });
  await iniciarSesionCliente(
    req,
    { id, nombres },
    `¡Te damos la bienvenida, ${nombres.split(' ')[0]}! Tu cuenta fue creada.`,
  );
  res.redirect(volver);
}

function mostrarIngreso(req, res) {
  renderizarFormulario(res, 'ingresar', { volver: rutaSegura(req.query.volver) });
}

async function ingresar(req, res) {
  const volver = rutaSegura(req.body.volver);
  const valores = { email: req.body.email };
  const errores = obtenerErrores(req);
  if (errores) {
    return renderizarFormulario(res, 'ingresar', { valores, errores, volver, estado: 422 });
  }

  const cliente = await buscarClientePorEmail(req.body.email);
  const passwordValida = await claveCorrecta(req.body.password, cliente?.password_hash);
  if (!passwordValida) {
    return renderizarFormulario(res, 'ingresar', {
      valores,
      errores: { general: 'Correo o contraseña incorrectos.' },
      volver,
      estado: 401,
    });
  }

  await iniciarSesionCliente(req, cliente, `¡Hola de nuevo, ${cliente.nombres.split(' ')[0]}!`);
  res.redirect(volver);
}

async function salir(req, res) {
  await regenerarSesion(req);
  req.session.aviso = { tipo: 'info', texto: 'Cerraste sesión. ¡Te esperamos pronto!' };
  await guardarSesion(req);
  res.redirect('/');
}

/** Un pedido sin método de pago todavía se puede pagar; los demás se ven en su confirmación. */
function enlaceDePedido(pedido) {
  return pedido.estado === 'Pendiente' && !pedido.metodo_pago
    ? `/pedido/${pedido.codigo}/pago`
    : `/pedido/${pedido.codigo}/confirmacion`;
}

// HU13: historial de compras del cliente con sesión iniciada.
async function mostrarMisPedidos(req, res) {
  const pedidos = await listarPedidosDeCliente(req.session.clienteId);
  res.render('pages/mis-pedidos', {
    titulo: 'Mis pedidos | Perú Flowers',
    descripcion: 'Historial de tus compras en Perú Flowers.',
    estilos: ['pedido', 'mis-pedidos'],
    pedidos: pedidos.map((pedido) => ({
      ...pedido,
      enlace: enlaceDePedido(pedido),
      porPagar: pedido.estado === 'Pendiente' && !pedido.metodo_pago,
      totalTexto: formatearPrecio(pedido.total),
      fechaPedidoTexto: formatearFechaLarga(pedido.created_at),
      fechaEntregaTexto: formatearFechaLarga(pedido.fecha_entrega),
      metodoPagoTexto: NOMBRES_METODO[pedido.metodo_pago] || 'Sin elegir',
      productos: pedido.productos.map((linea) => ({
        ...linea,
        miniatura: linea.imagen.replace('/img/productos/', '/img/productos/miniaturas/'),
      })),
    })),
    totalGastado: formatearPrecio(
      pedidos
        .filter((pedido) => pedido.estado === 'Pagado' || pedido.estado === 'Entregado')
        .reduce((total, pedido) => total + Number(pedido.total), 0),
    ),
  });
}

module.exports = { mostrarRegistro, registrar, mostrarIngreso, ingresar, salir, mostrarMisPedidos };
