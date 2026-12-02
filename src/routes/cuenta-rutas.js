const { Router } = require('express');
const cuenta = require('../controllers/cuenta-controlador');
const { reglasRegistro, reglasIngreso } = require('../middlewares/validar-cliente');
const { soloInvitados, requiereCliente } = require('../middlewares/autenticacion');
const { limitarAcceso } = require('../middlewares/limitadores');

const router = Router();

router.get('/registro', soloInvitados, cuenta.mostrarRegistro);
router.post('/registro', soloInvitados, limitarAcceso, reglasRegistro, cuenta.registrar);
router.get('/ingresar', soloInvitados, cuenta.mostrarIngreso);
router.post('/ingresar', soloInvitados, limitarAcceso, reglasIngreso, cuenta.ingresar);
router.post('/salir', cuenta.salir);

// HU13: historial de compras
router.get('/mis-pedidos', requiereCliente, cuenta.mostrarMisPedidos);

module.exports = router;
