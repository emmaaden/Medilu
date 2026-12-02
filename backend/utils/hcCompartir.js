// Fase AE: lo que el profesional le comparte al paciente de su historia clínica.
//
// Un compartido (tabla hc_compartido) es un resumen con las secciones elegidas o la
// copia completa. Su `snapshot` congela el contenido al momento de compartir: el
// paciente ve una copia fechada que no cambia si después se edita la HC.
//
// Las lecturas se hacen con el cliente que recibe cada función: el del profesional
// (RLS por JWT, ve solo su clínica) al compartir desde el panel, o service_role para
// la entrega automática de una solicitud vencida (Fase AE, etapa 3).

const { serializarDiente } = require('./odontograma');
const { serializarCodificacion, SELECT_CODIFICACION } = require('./codificacion');
const { datosPediatricos } = require('../controllers/pediatriaController');
const { ymdAR } = require('./fechaAR');

// Mismo orden que la restricción de hc_compartido (db/faseAE_acceso_hc.sql).
const SECCIONES = ['registros', 'diagnosticos', 'practicas', 'odontograma',
    'crecimiento', 'vacunas', 'desarrollo', 'perinatal'];
const SECCIONES_REGISTRO = ['registros', 'diagnosticos', 'practicas', 'odontograma'];

const VERSION_SNAPSHOT = 1;

function nombreCompleto(p) {
    return [p && p.nombre, p && p.apellido].filter(Boolean).join(' ');
}

function perinatalConDatos(p) {
    if (!p) return false;
    return Object.entries(p).some(([k, v]) => k !== 'actualizadoEn' && v !== null && v !== '' && v !== undefined);
}

// Registros de la ficha (más viejo primero), con codificación y odontograma.
async function leerRegistros(db, idPaciente) {
    const { data, error } = await db
        .from('registro_clinico')
        .select(`id, fecha, profesional_nombre, area, sintomas, diagnostico, tratamiento, origen,
            registro_diente(numero, condicion, cara, estado, notas), ${SELECT_CODIFICACION}`)
        .eq('id_paciente', idPaciente)
        .order('fecha', { ascending: true });
    if (error) throw error;
    return data || [];
}

// desde/hasta son días de Argentina: una consulta del 31/12 a las 22 h es del 31/12.
function enRango(fechaIso, desde, hasta) {
    if (!desde && !hasta) return true;
    const dia = fechaIso ? ymdAR(fechaIso) : '';
    if (desde && dia < desde) return false;
    if (hasta && dia > hasta) return false;
    return true;
}

// Cuántos datos hay en cada sección (el diálogo muestra solo las que tienen algo).
async function contarSecciones(db, idPaciente) {
    const [registros, ped] = await Promise.all([
        leerRegistros(db, idPaciente),
        datosPediatricos(db, [idPaciente]),
    ]);
    const conCodif = registros.map((r) => serializarCodificacion(r));
    return {
        registros: registros.filter((r) => r.sintomas || r.diagnostico || r.tratamiento).length,
        diagnosticos: conCodif.filter((c) => c.diagnosticos.length).length,
        practicas: conCodif.filter((c) => c.practicas.length).length,
        odontograma: registros.filter((r) => (r.registro_diente || []).length).length,
        crecimiento: ped.mediciones.length,
        vacunas: ped.vacunas.length,
        desarrollo: ped.hitos.length,
        perinatal: perinatalConDatos(ped.perinatal) ? 1 : 0,
    };
}

// Arma el snapshot con las secciones pedidas.
//   persona/paciente: filas de la ficha (datos personales del encabezado).
//   desde/hasta: 'YYYY-MM-DD' opcionales, solo para los registros (no en la copia completa).
async function armarSnapshot(db, { persona, paciente, clinica, profesional, secciones, desde = null, hasta = null, resumen = null }) {
    const quiere = new Set(secciones);
    const snap = {
        version: VERSION_SNAPSHOT,
        generadoEn: new Date().toISOString(),
        clinica: clinica || null,
        profesional: profesional || null,
        paciente: {
            fullName: nombreCompleto(persona),
            dni: persona.dni || '',
            fechaNacimiento: persona.fecha_nacimiento || '',
            sexo: persona.sexo || '',
            obraSocial: paciente.obra_social || '',
            nroAfiliado: paciente.nro_afiliado || '',
            plan: paciente.plan || '',
        },
        secciones: SECCIONES.filter((s) => quiere.has(s)),
        rango: desde || hasta ? { desde, hasta } : null,
        resumen: resumen || null,
    };

    if (SECCIONES_REGISTRO.some((s) => quiere.has(s))) {
        const registros = (await leerRegistros(db, paciente.id)).filter((r) => enRango(r.fecha, desde, hasta));
        snap.registros = registros
            .map((r) => {
                const codif = serializarCodificacion(r);
                const item = {
                    fecha: r.fecha,
                    profesional: r.profesional_nombre || '',
                    area: r.area || '',
                    importado: !!r.origen,
                };
                let tiene = false;
                if (quiere.has('registros') && (r.sintomas || r.diagnostico || r.tratamiento)) {
                    Object.assign(item, {
                        sintomas: r.sintomas || '',
                        diagnostico: r.diagnostico || '',
                        tratamiento: r.tratamiento || '',
                    });
                    tiene = true;
                }
                if (quiere.has('diagnosticos') && codif.diagnosticos.length) {
                    item.diagnosticos = codif.diagnosticos;
                    tiene = true;
                }
                if (quiere.has('practicas') && codif.practicas.length) {
                    // El número de autorización de la obra social no le sirve al paciente.
                    item.practicas = codif.practicas.map(({ codigo, descripcion, pieza, cantidad }) =>
                        ({ codigo, descripcion, pieza, cantidad }));
                    tiene = true;
                }
                if (quiere.has('odontograma') && (r.registro_diente || []).length) {
                    item.dientes = r.registro_diente.map(serializarDiente);
                    tiene = true;
                }
                return tiene ? item : null;
            })
            .filter(Boolean);
    }

    if (['crecimiento', 'vacunas', 'desarrollo', 'perinatal'].some((s) => quiere.has(s))) {
        const ped = await datosPediatricos(db, [paciente.id]);
        snap.pediatria = { catalogo: ped.catalogo };
        if (quiere.has('crecimiento')) snap.pediatria.mediciones = ped.mediciones;
        if (quiere.has('vacunas')) snap.pediatria.vacunas = ped.vacunas;
        if (quiere.has('desarrollo')) snap.pediatria.hitos = ped.hitos;
        if (quiere.has('perinatal')) snap.pediatria.perinatal = ped.perinatal;
    }

    return snap;
}

module.exports = { SECCIONES, contarSecciones, armarSnapshot };
