const express = require('express');
const router = express.Router();
const pacienteController = require('../controllers/pacienteController');
const linkDatosController = require('../controllers/linkDatosController');
const hcCompartidoController = require('../controllers/hcCompartidoController');
const { requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const schemas = require('../validators/schemas');

// La historia clínica es exclusiva de profesionales autenticados.
// La identidad del profesional se toma de la sesión (ver pacienteController).
router.use(requireRole('profesional'));

router.post('/regis-pacient', validate(schemas.pacient.regis), pacienteController.regisPacient);
router.post('/save-data-pacient', validate(schemas.pacient.saveData), pacienteController.saveDataPacient);
router.post('/get-data-pacient', validate(schemas.pacient.getData), pacienteController.getDataPacient);
// Alta: ¿el DNI ya es paciente de la clínica? / cuenta de acceso del paciente.
router.post('/existe-pacient', validate(schemas.pacient.getData), pacienteController.existePaciente);
router.post('/enviar-acceso', validate(schemas.pacient.enviarAcceso), pacienteController.enviarAcceso);
// Fase V: código para que el paciente cargado sin email vincule su historia.
router.post('/codigo-vinculacion', validate(schemas.pacient.codigoVinculacion), pacienteController.codigoVinculacion);
// Ficha para la obra social: datos del profesional que la emite.
router.get('/emisor', pacienteController.getEmisor);
// Fase K: cobertura del paciente (obra social del catálogo + afiliado + plan).
router.put('/cobertura', validate(schemas.pacient.cobertura), pacienteController.actualizarCobertura);
// Fase Y: corregir datos personales y listar los pacientes de la clínica (paginado).
router.put('/datos', validate(schemas.pacient.editarDatos), pacienteController.editarDatos);
// Fase AA: link para que el paciente cargue sus datos (nuevo o de una ficha existente).
router.post('/link-datos', validate(schemas.linkDatos.crear), linkDatosController.crearLink);
// Fase AC: responsables de un menor (madre, padre, tutor).
router.post('/responsables', validate(schemas.pacient.responsables), pacienteController.listarResponsables);
router.post('/responsables/agregar', validate(schemas.pacient.agregarResponsable), pacienteController.agregarResponsable);
router.post('/responsables/quitar', validate(schemas.pacient.quitarResponsable), pacienteController.quitarResponsable);
router.get('/lista', validate(schemas.pacient.lista, 'query'), pacienteController.listaPacientes);
// Fase AE: compartir la HC con el paciente (resumen por secciones o copia completa).
router.post('/compartir-hc/opciones', validate(schemas.pacient.compartirOpciones), hcCompartidoController.opciones);
router.post('/compartir-hc', validate(schemas.pacient.compartirHc), hcCompartidoController.compartir);
// Fase AE (etapa 3): pedidos de copia del paciente (bandeja y entrega).
router.get('/hc-solicitudes', hcCompartidoController.listarSolicitudes);
router.post('/hc-solicitudes/:id/entregar', validate(schemas.pacient.entregarSolicitud), hcCompartidoController.entregarSolicitud);

module.exports = router;
