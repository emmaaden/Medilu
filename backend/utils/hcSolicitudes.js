// Fase AE (etapa 3): pedidos de copia de la historia clínica.
//
// El paciente (o su responsable) pide la copia de su HC en una clínica. Ley 26.529,
// art. 14: se le debe entregar dentro de las 48 horas y no se puede negar ni recortar.
//   - Al pedirla: aviso (campana + mail) a los profesionales que la atendieron en esa
//     clínica y a los admins; si no hay ninguno, a todos los profesionales.
//   - Faltando 24 h y 6 h: recordatorio a los mismos.
//   - Al vencer: el sistema entrega solo la copia completa (estado 'entregada_auto').
// La entrega deja un hc_compartido 'copia_completa' con id_solicitud (utils/hcCompartir).
//
// Todo con service_role salvo la lectura de la HC al entregar desde el panel, que usa
// el cliente del profesional (RLS de su clínica). Las notificaciones y los mails nunca
// rompen la operación principal.

const { supabase } = require('../config/supabaseClient');
const { notificar, notificarPaciente } = require('./notificaciones');
const { isMailerConfigured, sendMail } = require('./mailer');
const { enviarAlPaciente, nombreClinica } = require('./cuentaPaciente');
const { layoutMail, parrafo, boton, nota, esc } = require('./emailLayout');
const { SECCIONES, armarSnapshot } = require('./hcCompartir');

const PLAZO_HORAS = 48;
const HORA_MS = 60 * 60 * 1000;
const URL_BANDEJA = '/dashboard/pedidos-hc';
const TZ = 'America/Argentina/Buenos_Aires';

function baseUrl() {
    return (process.env.APP_URL || '').replace(/\/+$/, '');
}

function fmtVence(iso) {
    const d = new Date(iso);
    const dia = d.toLocaleDateString('es-AR', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' });
    const hora = d.toLocaleTimeString('es-AR', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });
    return `${dia} a las ${hora} h`;
}

function nombreDe(p) {
    return [p && p.nombre, p && p.apellido].filter(Boolean).join(' ');
}

// Mails internos de cuentas de menores (Fase AC): no reciben correo.
function emailUtil(email) {
    return email && !/\.invalid$/i.test(email) ? email : null;
}

// ---------------------------------------------------------------------------
// Destinatarios: profesionales que atendieron al paciente en esa clínica (con
// membresía activa) + admins. Si no queda nadie, todos los profesionales activos.
// Devuelve [{ id, email }] (persona del staff).
// ---------------------------------------------------------------------------
async function destinatarios(clinicaId, idPaciente) {
    const [miembros, registros] = await Promise.all([
        supabase
            .from('membresia')
            .select('id_persona, rol, persona:id_persona ( email )')
            .eq('clinica_id', clinicaId)
            .eq('activo', true)
            .in('rol', ['admin', 'profesional']),
        supabase
            .from('registro_clinico')
            .select('profesional:id_profesional ( id_persona )')
            .eq('id_paciente', idPaciente)
            .not('id_profesional', 'is', null),
    ]);
    if (miembros.error) throw miembros.error;
    if (registros.error) throw registros.error;

    const atendieron = new Set((registros.data || []).map((r) => r.profesional && r.profesional.id_persona).filter(Boolean));
    const activos = miembros.data || [];
    let elegidos = activos.filter((m) => m.rol === 'admin' || atendieron.has(m.id_persona));
    if (elegidos.length === 0) elegidos = activos;

    const porId = new Map();
    for (const m of elegidos) porId.set(m.id_persona, { id: m.id_persona, email: m.persona && m.persona.email });
    return [...porId.values()];
}

async function avisarStaff({ clinicaId, idPaciente, tipo, titulo, cuerpo, mail }) {
    try {
        const personas = await destinatarios(clinicaId, idPaciente);
        await Promise.all(personas.map((p) => notificar({ clinicaId, idPersona: p.id, tipo, titulo, cuerpo, url: URL_BANDEJA })));
        if (mail && isMailerConfigured()) {
            const url = baseUrl();
            for (const p of personas) {
                const to = emailUtil(p.email);
                if (!to) continue;
                sendMail({
                    to,
                    subject: titulo,
                    text: `${cuerpo}${url ? `\n\n${url}${URL_BANDEJA}` : ''}\n\nMedilu.`,
                    html: layoutMail({
                        titulo,
                        resumen: cuerpo,
                        cuerpo: [parrafo(esc(cuerpo)), url ? boton(`${url}${URL_BANDEJA}`, 'Ver los pedidos') : ''].join('\n'),
                    }),
                }).catch((e) => console.error('[hc-solicitud] mail al staff:', e.message || e));
            }
        }
    } catch (err) {
        console.error(`[hc-solicitud] no se pudo avisar "${tipo}":`, err.message || err);
    }
}

// Mail al paciente con la copia lista (si tiene un email que recibe correo).
function avisarPaciente({ email, nombre, clinica, automatica }) {
    const to = emailUtil(email);
    if (!to || !isMailerConfigured()) return;
    const url = baseUrl();
    const hola = nombre ? `Hola ${nombre},` : 'Hola,';
    const de = clinica || 'Tu centro de salud';
    const texto = automatica
        ? `Se cumplió el plazo de 48 horas y la copia de tu historia clínica de ${de} ya está en tu cuenta.`
        : `${de} te entregó la copia de tu historia clínica. Ya está en tu cuenta.`;
    enviarAlPaciente({
        to,
        subject: 'Tu copia de la historia clínica está lista',
        text: `${hola}\n\n${texto}${url ? `\n\n${url}/mi-historia` : ''}\n\nMedilu.`,
        html: layoutMail({
            titulo: 'Tu copia de la historia clínica está lista',
            resumen: texto,
            cuerpo: [
                parrafo(esc(hola)),
                parrafo(esc(texto)),
                url ? boton(`${url}/mi-historia`, 'Ver mi historia clínica') : '',
                nota('La copia tiene la fecha en que se entregó. Si después te atienden de nuevo, podés pedir otra.'),
            ].join('\n'),
        }),
    }).catch((e) => console.error('[hc-solicitud] mail al paciente:', e.message || e));
}

function serializar(s) {
    return {
        id: s.id,
        clinicaId: s.clinica_id,
        estado: s.estado,
        creadoEn: s.creado_en,
        venceEn: s.vence_en,
        entregadaEn: s.entregada_en,
        solicitante: s.solicitante_nombre || '',
    };
}

// ---------------------------------------------------------------------------
// Crear un pedido. `ficha` = { persona, paciente, clinicaId, clinica } (fichasDeSesion).
// Si ya hay uno pendiente para esa ficha, devuelve ese ({ existente: true }).
// ---------------------------------------------------------------------------
async function crearSolicitud({ ficha, solicitadoPor, solicitanteNombre }) {
    const idPaciente = ficha.paciente.id;
    const { data: pendiente, error: errPend } = await supabase
        .from('hc_solicitud')
        .select('*')
        .eq('id_paciente', idPaciente)
        .eq('estado', 'pendiente')
        .maybeSingle();
    if (errPend) throw errPend;
    if (pendiente) return { solicitud: serializar(pendiente), existente: true };

    const venceEn = new Date(Date.now() + PLAZO_HORAS * HORA_MS).toISOString();
    const { data, error } = await supabase
        .from('hc_solicitud')
        .insert({
            clinica_id: ficha.clinicaId,
            id_paciente: idPaciente,
            solicitado_por: solicitadoPor || null,
            solicitante_nombre: solicitanteNombre || nombreDe(ficha.persona) || null,
            vence_en: venceEn,
        })
        .select('*')
        .single();
    if (error) {
        // Carrera: otro pedido entró recién (índice único de pendientes).
        if (error.code === '23505') return crearSolicitud({ ficha, solicitadoPor, solicitanteNombre });
        throw error;
    }

    const paciente = nombreDe(ficha.persona) || 'Un paciente';
    avisarStaff({
        clinicaId: ficha.clinicaId,
        idPaciente,
        tipo: 'hc_solicitud',
        titulo: 'Pedido de copia de historia clínica',
        cuerpo: `${paciente} pidió una copia de su historia clínica. Hay que entregarla antes del ${fmtVence(venceEn)}.`,
        mail: true,
    });
    return { solicitud: serializar(data), existente: false };
}

// ---------------------------------------------------------------------------
// Entregar un pedido pendiente: arma la copia completa y la deja compartida.
//   db: cliente para leer la HC (el del profesional, o service_role si es automática).
//   actor: { personaId, idProfesional, nombre } o null (entrega automática).
// Devuelve el hc_compartido creado, o null si el pedido ya no estaba pendiente.
// ---------------------------------------------------------------------------
async function entregarSolicitud({ db, solicitud, actor = null, notaTexto = null }) {
    const { data: pac, error: errPac } = await db
        .from('paciente')
        .select('id, obra_social, nro_afiliado, plan, persona:id_persona ( id, nombre, apellido, dni, sexo, fecha_nacimiento, email )')
        .eq('id', solicitud.id_paciente)
        .maybeSingle();
    if (errPac) throw errPac;
    if (!pac || !pac.persona) {
        const e = new Error('No se encontró la ficha del paciente.');
        e.status = 404;
        throw e;
    }

    const clinica = await nombreClinica(solicitud.clinica_id);
    const snapshot = await armarSnapshot(db, {
        persona: pac.persona,
        paciente: pac,
        clinica,
        profesional: actor ? actor.nombre : null,
        secciones: SECCIONES,
        resumen: notaTexto,
    });

    const { data: compartido, error: errIns } = await supabase
        .from('hc_compartido')
        .insert({
            clinica_id: solicitud.clinica_id,
            id_paciente: solicitud.id_paciente,
            id_profesional: actor ? actor.idProfesional || null : null,
            profesional_nombre: actor ? actor.nombre || null : null,
            compartido_por: actor ? actor.personaId || null : null,
            tipo: 'copia_completa',
            secciones: SECCIONES,
            resumen_texto: notaTexto || null,
            snapshot,
            id_solicitud: solicitud.id,
        })
        .select('id, tipo, secciones, creado_en')
        .single();
    if (errIns) throw errIns;

    // Solo si sigue pendiente: si dos personas entregan a la vez, gana la primera.
    const { data: marcada, error: errUpd } = await supabase
        .from('hc_solicitud')
        .update({
            estado: actor ? 'entregada' : 'entregada_auto',
            entregada_en: new Date().toISOString(),
            entregada_por: actor ? actor.personaId || null : null,
        })
        .eq('id', solicitud.id)
        .eq('estado', 'pendiente')
        .select('id');
    if (errUpd) throw errUpd;
    if (!marcada || marcada.length === 0) {
        await supabase.from('hc_compartido').delete().eq('id', compartido.id);
        return null;
    }

    avisarPaciente({ email: pac.persona.email, nombre: pac.persona.nombre, clinica, automatica: !actor });
    // Fase AH: también en la campana del paciente.
    notificarPaciente({
        idPaciente: solicitud.id_paciente,
        clinicaId: solicitud.clinica_id,
        tipo: 'hc_compartida',
        titulo: 'Tu copia de la historia clínica está lista',
        cuerpo: `${clinica || 'La clínica'} te entregó la copia de tu historia clínica que pediste.`,
        url: '/mi-historia',
        datos: { idCompartido: compartido.id },
    });
    return { compartido, paciente: { nombre: nombreDe(pac.persona), dni: pac.persona.dni } };
}

// ---------------------------------------------------------------------------
// Control de vencimientos (cada hora, ver index.js): recordatorios a las 24 h y 6 h
// y entrega automática al vencer. Devuelve { recordatorios, entregadas, errores }.
// ---------------------------------------------------------------------------
async function controlVencimientos() {
    const { data, error } = await supabase
        .from('hc_solicitud')
        .select('*, paciente:id_paciente ( persona:id_persona ( nombre, apellido ) )')
        .eq('estado', 'pendiente')
        .order('vence_en', { ascending: true });
    if (error) throw error;

    const res = { recordatorios: 0, entregadas: 0, errores: 0 };
    const ahora = Date.now();
    for (const s of data || []) {
        const persona = s.paciente && s.paciente.persona;
        const paciente = nombreDe(persona) || 'un paciente';
        const restan = (new Date(s.vence_en).getTime() - ahora) / HORA_MS;
        try {
            if (restan <= 0) {
                const r = await entregarSolicitud({ db: supabase, solicitud: s });
                if (r) {
                    res.entregadas++;
                    await supabase.from('hc_acceso').insert({
                        clinica_id: s.clinica_id,
                        actor_nombre: 'Medilu (entrega automática)',
                        actor_rol: 'sistema',
                        accion: 'entregar_hc',
                        id_paciente: s.id_paciente,
                        paciente_nombre: r.paciente.nombre,
                        paciente_dni: r.paciente.dni,
                        detalle: { automatica: true, solicitud: s.id },
                    });
                    avisarStaff({
                        clinicaId: s.clinica_id,
                        idPaciente: s.id_paciente,
                        tipo: 'hc_entregada_auto',
                        titulo: 'Copia de HC entregada automáticamente',
                        cuerpo: `Se cumplieron las 48 h del pedido de ${paciente} y Medilu le entregó la copia completa de su historia clínica.`,
                        mail: false,
                    });
                }
            } else if (restan <= 6 && !s.aviso_6h_en) {
                const marca = new Date().toISOString();
                await supabase.from('hc_solicitud').update({ aviso_6h_en: marca, aviso_24h_en: s.aviso_24h_en || marca }).eq('id', s.id);
                res.recordatorios++;
                avisarStaff({
                    clinicaId: s.clinica_id,
                    idPaciente: s.id_paciente,
                    tipo: 'hc_solicitud_por_vencer',
                    titulo: 'Faltan menos de 6 h para entregar una HC',
                    cuerpo: `El pedido de copia de ${paciente} vence el ${fmtVence(s.vence_en)}. Si no se entrega, Medilu la entrega sola.`,
                    mail: true,
                });
            } else if (restan <= 24 && !s.aviso_24h_en) {
                await supabase.from('hc_solicitud').update({ aviso_24h_en: new Date().toISOString() }).eq('id', s.id);
                res.recordatorios++;
                avisarStaff({
                    clinicaId: s.clinica_id,
                    idPaciente: s.id_paciente,
                    tipo: 'hc_solicitud_por_vencer',
                    titulo: 'Falta 1 día para entregar una HC',
                    cuerpo: `El pedido de copia de ${paciente} vence el ${fmtVence(s.vence_en)}.`,
                    mail: true,
                });
            }
        } catch (err) {
            res.errores++;
            console.error(`[hc-solicitud] control del pedido ${s.id}:`, err.message || err);
        }
    }
    return res;
}

module.exports = { PLAZO_HORAS, crearSolicitud, entregarSolicitud, controlVencimientos, serializar };
