// Gestión familiar (Fase AC) del lado del paciente/responsable. Se monta en
// /api/familia. La lógica vive en utils/familia.js.
//
// SEGURIDAD: la identidad es SIEMPRE la real de la sesión (usuarioFamiliaReal), aunque
// esté viendo la cuenta de un menor. Cada acción sobre un menor exige que esa cuenta
// sea responsable de él (esResponsable), consultado en la base en el momento.

const familia = require('../utils/familia');

function urlBase(req) {
    return (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
}

function responderError(res, err, contexto, mensaje) {
    if (err && err.esFamilia) return res.status(err.status || 400).json({ error: err.message, code: err.code });
    console.error(`Error en familia/${contexto}:`, err);
    return res.status(500).json({ error: mensaje });
}

// El menor de la URL tiene que estar a cargo de la cuenta real.
async function exigirResponsable(req) {
    const real = familia.usuarioFamiliaReal(req);
    if (!(await familia.esResponsable(real.id, req.params.menor))) {
        throw familia.errorFamilia('No tenés acceso a esa cuenta.', 403);
    }
    return real;
}

// GET /api/familia -> menores a cargo, a quién se está viendo y si la cuenta real
// tiene ficha propia ("Yo").
exports.resumen = async (req, res) => {
    try {
        const real = familia.usuarioFamiliaReal(req);
        const actual = req.session.user.familia || null;
        return res.json({
            // La cuenta real es paciente si entró con ese perfil y tiene ficha propia.
            tengoFicha: real.role === 'paciente' && !!real.idRole,
            viendo: actual ? { authId: actual.menorAuthId, nombre: actual.nombre } : null,
            dependientes: await familia.dependientesDe(real.id),
            parentescos: familia.PARENTESCOS,
        });
    } catch (err) {
        return responderError(res, err, 'resumen', 'No se pudo cargar tu familia.');
    }
};

// POST /api/familia/actuar { menor: authId | null } -> ver la cuenta de un menor, o
// volver a la propia (null).
exports.actuar = async (req, res) => {
    try {
        const { menor } = req.body;
        if (!menor) {
            const real = familia.usuarioFamiliaReal(req);
            if (!(real.role === 'paciente' && real.idRole)) {
                return res.status(409).json({ error: 'Tu cuenta no tiene una ficha propia: elegí a quién ver.' });
            }
            familia.salirDeFamilia(req);
            return res.json({ viendo: null });
        }
        // Desde el perfil de staff se pasa primero al de paciente (/auth/select-perfil).
        const real = familia.usuarioFamiliaReal(req);
        if (real.role && real.role !== 'paciente') {
            return res.status(409).json({ error: 'Entrá con tu perfil de paciente para ver a tu familia.' });
        }
        const f = await familia.actuarComo(req, menor);
        return res.json({ viendo: { authId: f.menorAuthId, nombre: f.nombre } });
    } catch (err) {
        return responderError(res, err, 'actuar', 'No se pudo cambiar de cuenta.');
    }
};

// GET /api/familia/:menor/responsables
exports.listarResponsables = async (req, res) => {
    try {
        const real = await exigirResponsable(req);
        const lista = await familia.responsablesDe(req.params.menor);
        return res.json({
            responsables: lista.map((r) => ({
                email: r.email,
                nombre: r.nombre,
                parentesco: r.parentesco,
                soyYo: r.authId === real.id,
            })),
        });
    } catch (err) {
        return responderError(res, err, 'responsables', 'No se pudieron cargar los responsables.');
    }
};

// POST /api/familia/:menor/responsables { email, parentesco } -> suma al otro
// progenitor/tutor. Si no tiene cuenta, se le crea y le llega la contraseña temporal.
exports.agregarResponsable = async (req, res) => {
    try {
        const real = await exigirResponsable(req);
        const r = await familia.agregarResponsable({
            menorAuthId: req.params.menor,
            email: req.body.email,
            parentesco: req.body.parentesco || null,
            agregadoPor: real.id,
        });
        // La clave temporal no se le muestra a otro responsable: si el mail no salió,
        // el nuevo responsable entra con "¿Olvidaste tu contraseña?".
        const { claveTemporal, ...resultado } = r;
        return res.status(r.estado === 'ya_vinculado' ? 200 : 201).json(resultado);
    } catch (err) {
        return responderError(res, err, 'agregar-responsable', 'No se pudo sumar al responsable.');
    }
};

// DELETE /api/familia/:menor/responsables/yo -> dejar de ser responsable (nunca el
// último: alguien tiene que quedar a cargo).
exports.dejarDeSerResponsable = async (req, res) => {
    try {
        const real = await exigirResponsable(req);
        await familia.quitarResponsable({ menorAuthId: req.params.menor, responsableAuthId: real.id });
        if (req.session.user.familia && req.session.user.familia.menorAuthId === req.params.menor) {
            familia.salirDeFamilia(req);
        }
        return res.json({ ok: true });
    } catch (err) {
        return responderError(res, err, 'dejar-responsable', 'No se pudo quitar el vínculo.');
    }
};

// POST /api/familia/:menor/desvincular { email } -> manda el link al email del menor
// y avisa a los responsables. Recién al usarlo se desvincula.
exports.pedirDesvinculacion = async (req, res) => {
    try {
        const real = await exigirResponsable(req);
        const r = await familia.pedirDesvinculacion({
            menorAuthId: req.params.menor,
            email: req.body.email,
            pedidoPor: real.id,
            base: urlBase(req),
        });
        return res.json(r);
    } catch (err) {
        return responderError(res, err, 'desvincular', 'No se pudo pedir la desvinculación.');
    }
};

// DELETE /api/familia/:menor/desvincular -> cancela el pedido pendiente.
exports.cancelarDesvinculacion = async (req, res) => {
    try {
        await exigirResponsable(req);
        await familia.cancelarDesvinculacion(req.params.menor);
        return res.json({ ok: true });
    } catch (err) {
        return responderError(res, err, 'cancelar-desvincular', 'No se pudo cancelar el pedido.');
    }
};

// ---------------------------------------------------------------------------
// Públicas (sin sesión): el link que le llega al menor. El token es la única llave.
// ---------------------------------------------------------------------------
const LINK_INVALIDO = { error: 'El link no es válido o venció. Pedile a tu responsable que lo mande de nuevo.' };

// GET /api/familia/activacion?token=
exports.verActivacion = async (req, res) => {
    try {
        const r = await familia.verActivacion(req.query.token);
        if (!r) return res.status(404).json(LINK_INVALIDO);
        return res.json(r);
    } catch (err) {
        return responderError(res, err, 'ver-activacion', 'No se pudo abrir el link.');
    }
};

// POST /api/familia/activacion { token, password? }
exports.completarActivacion = async (req, res) => {
    try {
        const r = await familia.completarDesvinculacion({ token: req.body.token, password: req.body.password });
        if (!r) return res.status(404).json(LINK_INVALIDO);
        return res.json(r);
    } catch (err) {
        return responderError(res, err, 'activar', 'No se pudo activar la cuenta.');
    }
};
