// Fase AE: el profesional le comparte al paciente parte de su historia clínica (un
// resumen con las secciones elegidas) o la copia completa. Ver utils/hcCompartir.js
// y db/faseAE_acceso_hc.sql.
//
// SEGURIDAD: la ficha se busca con el cliente del profesional (RLS por JWT: solo su
// clínica) y con el DNI del body; quién comparte y en qué clínica salen SIEMPRE de la
// sesión. hc_compartido solo la escribe service_role (REVOKE a authenticated).
// Las rutas pasan por requireRole('profesional') (routes/pacienteRoutes.js).

const { supabase } = require('../config/supabaseClient');
const { getUserSupabase } = require('../middleware/userSupabase');
const { registrarAcceso, nombreActor } = require('../utils/bitacora');
const { nombreClinica } = require('../utils/cuentaPaciente');
const { SECCIONES, contarSecciones, armarSnapshot } = require('../utils/hcCompartir');

const ERR_SESION = { error: 'Tu sesión expiró. Iniciá sesión de nuevo.' };

// Ficha del paciente (persona + paciente) en la clínica de la sesión, por DNI.
async function fichaPorDni(db, dni, clinicaId) {
    const { data, error } = await db
        .from('persona')
        .select('id, id_auth, nombre, apellido, dni, sexo, fecha_nacimiento, paciente(id, obra_social, nro_afiliado, plan)')
        .eq('dni', dni)
        .eq('clinica_id', clinicaId)
        .maybeSingle();
    if (error) throw error;
    const paciente = data && data.paciente && data.paciente[0];
    if (!paciente) return null;
    return { persona: data, paciente };
}

function serializarCompartido(c) {
    return {
        id: c.id,
        tipo: c.tipo,
        secciones: c.secciones || [],
        profesional: c.profesional_nombre || '',
        creadoEn: c.creado_en,
        visto: !!c.visto_en,
        automatico: !c.compartido_por,
    };
}

// ---------------------------------------------------------------------------
// POST /pacient/compartir-hc/opciones { dni }
//   -> { secciones: { registros: n, ... }, tieneCuenta, modo, compartidos: [...] }
// Qué secciones tienen datos (el diálogo muestra solo esas) y lo ya compartido.
// ---------------------------------------------------------------------------
exports.opciones = async (req, res) => {
    try {
        const clinicaId = req.session.user.clinicaId;
        if (!clinicaId) return res.status(400).json({ error: 'Tu usuario no tiene una clínica asignada.' });
        const db = await getUserSupabase(req);
        if (!db) return res.status(401).json(ERR_SESION);

        const ficha = await fichaPorDni(db, req.body.dni, clinicaId);
        if (!ficha) return res.status(404).json({ error: 'Paciente no encontrado.' });

        const [secciones, clinica, previos] = await Promise.all([
            contarSecciones(db, ficha.paciente.id),
            supabase.from('clinica').select('acceso_hc_paciente').eq('id', clinicaId).maybeSingle(),
            supabase
                .from('hc_compartido')
                .select('id, tipo, secciones, profesional_nombre, compartido_por, creado_en, visto_en')
                .eq('id_paciente', ficha.paciente.id)
                .eq('clinica_id', clinicaId)
                .order('creado_en', { ascending: false })
                .limit(10),
        ]);
        if (clinica.error) throw clinica.error;
        if (previos.error) throw previos.error;

        return res.json({
            secciones,
            tieneCuenta: !!ficha.persona.id_auth,
            modo: (clinica.data && clinica.data.acceso_hc_paciente) || 'automatico',
            compartidos: (previos.data || []).map(serializarCompartido),
        });
    } catch (err) {
        console.error('Error en compartir-hc/opciones:', err);
        return res.status(500).json({ error: 'No se pudieron cargar las opciones para compartir.' });
    }
};

// ---------------------------------------------------------------------------
// POST /pacient/compartir-hc
//   { dni, tipo: 'resumen'|'copia_completa', secciones?, desde?, hasta?, resumen? }
// La copia completa lleva todas las secciones y todos los registros (sin rango):
// lo que mande el cliente en `secciones`/`desde`/`hasta` se ignora.
// ---------------------------------------------------------------------------
exports.compartir = async (req, res) => {
    try {
        const u = req.session.user;
        const clinicaId = u.clinicaId;
        if (!clinicaId) return res.status(400).json({ error: 'Tu usuario no tiene una clínica asignada.' });
        const db = await getUserSupabase(req);
        if (!db) return res.status(401).json(ERR_SESION);

        const { dni, tipo } = req.body;
        const completa = tipo === 'copia_completa';
        const secciones = completa ? SECCIONES : [...new Set(req.body.secciones || [])];
        const resumen = (req.body.resumen || '').trim() || null;
        const desde = completa ? null : req.body.desde || null;
        const hasta = completa ? null : req.body.hasta || null;
        if (!completa && secciones.length === 0 && !resumen) {
            return res.status(400).json({ error: 'Elegí al menos una sección o escribí un resumen.' });
        }
        if (desde && hasta && desde > hasta) {
            return res.status(400).json({ error: 'La fecha "desde" es posterior a la fecha "hasta".' });
        }

        const ficha = await fichaPorDni(db, dni, clinicaId);
        if (!ficha) return res.status(404).json({ error: 'Paciente no encontrado.' });

        const [profesional, clinica] = await Promise.all([nombreActor(req), nombreClinica(clinicaId)]);
        const snapshot = await armarSnapshot(db, {
            persona: ficha.persona,
            paciente: ficha.paciente,
            clinica,
            profesional,
            secciones,
            desde,
            hasta,
            resumen,
        });

        const { data, error } = await supabase
            .from('hc_compartido')
            .insert({
                clinica_id: clinicaId,
                id_paciente: ficha.paciente.id,
                id_profesional: u.idRole || null,
                profesional_nombre: profesional || null,
                compartido_por: u.personaId || null,
                tipo,
                secciones,
                resumen_texto: resumen,
                snapshot,
            })
            .select('id, tipo, secciones, profesional_nombre, compartido_por, creado_en, visto_en')
            .single();
        if (error) throw error;

        await registrarAcceso(req, {
            accion: 'compartir_hc',
            idPaciente: ficha.paciente.id,
            paciente: { nombre: [ficha.persona.nombre, ficha.persona.apellido].filter(Boolean).join(' '), dni: ficha.persona.dni },
            detalle: { tipo, secciones, registros: (snapshot.registros || []).length, desde, hasta },
        });

        return res.status(201).json({ compartido: serializarCompartido(data) });
    } catch (err) {
        console.error('Error en compartir-hc:', err);
        return res.status(500).json({ error: 'No se pudo compartir la historia clínica.' });
    }
};
