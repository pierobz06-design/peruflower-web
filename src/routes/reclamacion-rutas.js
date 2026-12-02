const { Router } = require('express');
const reclamaciones = require('../controllers/reclamacion-controlador');
const { reglasReclamacion } = require('../middlewares/validar-reclamacion');
const { limitarReclamos } = require('../middlewares/limitadores');

// HU15: Libro de Reclamaciones virtual (no exige cuenta: cualquier consumidor puede registrar su hoja).
const router = Router();

router.get('/libro-de-reclamaciones', reclamaciones.mostrarFormulario);
router.post('/libro-de-reclamaciones', limitarReclamos, reglasReclamacion, reclamaciones.registrar);
router.get('/libro-de-reclamaciones/:codigo', reclamaciones.mostrarConstancia);

module.exports = router;
