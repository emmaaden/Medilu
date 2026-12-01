// Gestión familiar (Fase AC). Se monta en /api/familia.
//   - /activacion: público (sin sesión), el link que le llega al menor.
//   - el resto: cuenta con sesión; cada acción sobre un menor exige ser su responsable
//     (lo valida el controller contra la base).

const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const familiaController = require('../controllers/familiaController');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const schemas = require('../validators/schemas');

// Estricto: cada intento prueba un token.
const activacionLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false });
// Sumar responsables y pedir desvinculaciones manda mails: se limita.
const mailLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 10,
    message: { error: 'Hiciste demasiados pedidos. Probá de nuevo en una hora.' },
});

router.get('/activacion', activacionLimiter, validate(schemas.familia.verActivacion, 'query'), familiaController.verActivacion);
router.post('/activacion', activacionLimiter, validate(schemas.familia.activar), familiaController.completarActivacion);

router.use(requireAuth);
router.get('/', familiaController.resumen);
router.post('/actuar', validate(schemas.familia.actuar), familiaController.actuar);
router.get('/:menor/responsables', validate(schemas.familia.menor, 'params'), familiaController.listarResponsables);
router.post('/:menor/responsables', mailLimiter, validate(schemas.familia.menor, 'params'), validate(schemas.familia.responsable), familiaController.agregarResponsable);
router.delete('/:menor/responsables/yo', validate(schemas.familia.menor, 'params'), familiaController.dejarDeSerResponsable);
router.post('/:menor/desvincular', mailLimiter, validate(schemas.familia.menor, 'params'), validate(schemas.familia.desvincular), familiaController.pedirDesvinculacion);
router.delete('/:menor/desvincular', validate(schemas.familia.menor, 'params'), familiaController.cancelarDesvinculacion);

module.exports = router;
