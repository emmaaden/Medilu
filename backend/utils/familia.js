// Gestión familiar (Fase AC): cuentas de menores administradas por sus responsables.
//
// Una cuenta de Auth tiene un solo email. El menor tiene su propia cuenta,
// "gestionada": email interno que no recibe correo y contraseña al azar que nadie
// conoce. Sus fichas (una por clínica) se agrupan por persona.id_auth como las de
// cualquier paciente (utils/fichasPaciente). Sus responsables (madre, padre, tutor)
// entran con SU cuenta y eligen "ver como" el menor (actuarComo): la sesión pasa a
// apuntar a la cuenta del menor y la identidad real queda en req.session.familiaReal.
// En cada request se revisa que el vínculo siga vigente (familiaVigente).
//
// Desvinculación: un responsable pide que la cuenta pase a ser del menor con su email.
// Le llega un link a ese email; recién cuando lo usa (crea la contraseña) la cuenta
// deja de ser gestionada y los responsables pierden el acceso. Si el email ya tiene
// cuenta de la misma persona (mismo DNI), las fichas se suman a esa cuenta.
//
// Usa el cliente service_role. Las tablas solo las ve service_role
// (db/faseAC_gestion_familiar.sql).

const crypto = require('crypto');
const { supabase } = require('../config/supabaseClient');
const { isMailerConfigured } = require('./mailer');
const { layoutMail, parrafo, fuerte, boton, datos, aviso, nota, esc } = require('./emailLayout');
const { fichasPaciente } = require('./fichasPaciente');
const { enviarAlPaciente, enSegundoPlano, nombreClinica } = require('./cuentaPaciente');
const { vistaActiva } = require('./vista');

const DOMINIO_GESTIONADA = 'cuentas.medilu.invalid';
const PARENTESCOS = ['madre', 'padre', 'tutor', 'otro'];
const DIAS_VIGENCIA_DESVINCULACION = 7;

// Sin caracteres ambiguos, como la contraseña temporal de utils/cuentaPaciente.
const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
function generarContrasena(longitud = 10) {
    let out = '';
    for (let i = 0; i < longitud; i++) out += ALFABETO[crypto.randomInt(ALFABETO.length)];
    return out;
}

function errorFamilia(mensaje, status = 400, code) {
    const e = new Error(mensaje);
    e.status = status;
    e.code = code;
    e.esFamilia = true;
    return e;
}

function baseUrl() {
    return (process.env.APP_URL || '').replace(/\/+$/, '');
}

function normalizarEmail(email) {
    return String(email || '').trim().toLowerCase();
}

function esEmailGestionado(email) {
    return normalizarEmail(email).endsWith(`@${DOMINIO_GESTIONADA}`);
}

function hashToken(token) {
    return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function nombreCompleto(p) {
    return p ? [p.nombre, p.apellido].filter(Boolean).join(' ') : '';
}

// ---------------------------------------------------------------------------
// Consultas
// ---------------------------------------------------------------------------

async function authIdPorEmail(email) {
    const mail = normalizarEmail(email);
    if (!mail) return null;
    const { data, error } = await supabase.rpc('app_auth_id_por_email', { p_email: mail });
    if (error) throw error;
    return data || null;
}

async function emailDeAuth(authId) {
    const { data } = await supabase.auth.admin.getUserById(authId);
    return (data && data.user && data.user.email) || null;
}

async function esCuentaGestionada(authId) {
    if (!authId) return false;
    const { data, error } = await supabase
        .from('cuenta_gestionada')
        .select('id_auth')
        .eq('id_auth', authId)
        .maybeSingle();
    if (error) throw error;
    return !!data;
}

async function esResponsable(responsableAuthId, menorAuthId) {
    if (!responsableAuthId || !menorAuthId) return false;
    const { data, error } = await supabase
        .from('responsable_cuenta')
        .select('id_auth_menor')
        .eq('id_auth_menor', menorAuthId)
        .eq('id_auth_responsable', responsableAuthId)
        .maybeSingle();
    if (error) throw error;
    return !!data;
}

// Nombre de una cuenta para mostrar: el de su primera persona (o null).
async function nombreDeCuenta(authId) {
    const { data } = await supabase
        .from('persona')
        .select('nombre, apellido')
        .eq('id_auth', authId)
        .order('id', { ascending: true })
        .limit(1);
    return (data && data[0] && nombreCompleto(data[0])) || null;
}

// Menores que administra la cuenta: [{ authId, nombre, dni, fechaNacimiento,
// parentesco, desvinculacion: { email, venceEn } | null }]
async function dependientesDe(responsableAuthId) {
    if (!responsableAuthId) return [];
    const { data, error } = await supabase
        .from('responsable_cuenta')
        .select('id_auth_menor, parentesco, creado_en')
        .eq('id_auth_responsable', responsableAuthId)
        .order('creado_en', { ascending: true });
    if (error) throw error;
    if (!data || data.length === 0) return [];

    const ids = data.map((r) => r.id_auth_menor);
    const { data: pendientes, error: pErr } = await supabase
        .from('desvinculacion_cuenta')
        .select('id_auth_menor, email, vence_en')
        .in('id_auth_menor', ids);
    if (pErr) throw pErr;
    const pendienteDe = new Map((pendientes || []).map((p) => [p.id_auth_menor, p]));

    const out = [];
    for (const r of data) {
        const fichas = await fichasPaciente(r.id_auth_menor);
        const p = fichas[0] && fichas[0].persona;
        const pend = pendienteDe.get(r.id_auth_menor);
        out.push({
            authId: r.id_auth_menor,
            nombre: nombreCompleto(p) || 'Sin nombre',
            dni: (p && p.dni) || '',
            fechaNacimiento: (p && p.fecha_nacimiento) || '',
            clinicas: [...new Set(fichas.map((f) => f.clinica).filter(Boolean))],
            parentesco: r.parentesco || null,
            desvinculacion: pend && new Date(pend.vence_en) > new Date()
                ? { email: pend.email, venceEn: pend.vence_en }
                : null,
        });
    }
    return out;
}

// Responsables de una cuenta gestionada: [{ authId, email, nombre, parentesco }]
async function responsablesDe(menorAuthId) {
    const { data, error } = await supabase
        .from('responsable_cuenta')
        .select('id_auth_responsable, parentesco, creado_en')
        .eq('id_auth_menor', menorAuthId)
        .order('creado_en', { ascending: true });
    if (error) throw error;
    const out = [];
    for (const r of data || []) {
        out.push({
            authId: r.id_auth_responsable,
            email: await emailDeAuth(r.id_auth_responsable),
            nombre: await nombreDeCuenta(r.id_auth_responsable),
            parentesco: r.parentesco || null,
        });
    }
    return out;
}

async function nombreDelMenor(menorAuthId) {
    const fichas = await fichasPaciente(menorAuthId);
    return nombreCompleto(fichas[0] && fichas[0].persona) || 'tu hijo/a';
}

// ---------------------------------------------------------------------------
// Mails
// ---------------------------------------------------------------------------

function mailResponsableNuevo({ email, clave, nombreMenor, clinica }) {
    const url = baseUrl();
    const login = url ? `${url}/login` : '';
    const de = clinica ? ` en ${clinica}` : '';
    return enviarAlPaciente({
        to: email,
        subject: 'Tu cuenta de Medilu para la familia',
        text: [
            'Hola,',
            '',
            `Te sumaron como responsable de ${nombreMenor}${de}. Con esta cuenta podés ver su historia clínica, sus estudios y sus turnos.`,
            '',
            `Email: ${email}`,
            `Contraseña temporal: ${clave}`,
            login ? `Ingresá en: ${login}` : '',
            '',
            'Por seguridad, cambiá la contraseña después de entrar ("Mis datos" > "Cambiar contraseña").',
            '',
            'Si no reconocés a esta persona, ignorá este email y avisale al centro de salud.',
            '',
            'Medilu.',
        ].join('\n'),
        html: layoutMail({
            titulo: 'Ya podés ver la historia de tu familia',
            resumen: `Te sumaron como responsable de ${nombreMenor}.`,
            cuerpo: [
                parrafo(`Hola, te sumaron como responsable de ${fuerte(nombreMenor)}${clinica ? ` en ${fuerte(clinica)}` : ''}. Con tu cuenta podés ver su historia clínica, sus estudios y sus turnos.`),
                datos([
                    { etiqueta: 'Email', valor: email },
                    { etiqueta: 'Contraseña temporal', valor: clave, mono: true },
                ]),
                login ? boton(login, 'Ingresar a Medilu') : '',
                aviso('Después de entrar, cambiá tu contraseña', `En ${fuerte('Mis datos')} > ${fuerte('Cambiar contraseña')}.`),
                nota('Si no reconocés a esta persona, ignorá este email y avisale al centro de salud.'),
            ].join('\n'),
        }),
    });
}

function mailResponsableVinculado({ email, nombreMenor, clinica }) {
    const url = baseUrl();
    const login = url ? `${url}/login` : '';
    return enviarAlPaciente({
        to: email,
        subject: `Ahora gestionás la cuenta de ${nombreMenor} en Medilu`,
        text: `Hola,\n\nTe sumaron como responsable de ${nombreMenor}${clinica ? ` en ${clinica}` : ''}. Entrá a Medilu con tu email y tu contraseña de siempre y elegí "Mi familia" para ver su historia clínica, sus estudios y sus turnos.${login ? `\n\n${login}` : ''}\n\nSi no reconocés a esta persona, avisale al centro de salud.\n\nMedilu.`,
        html: layoutMail({
            titulo: 'Sumaste a alguien a tu familia',
            resumen: `Ahora gestionás la cuenta de ${nombreMenor}.`,
            cuerpo: [
                parrafo(`Hola, te sumaron como responsable de ${fuerte(nombreMenor)}${clinica ? ` en ${fuerte(clinica)}` : ''}.`),
                parrafo(`Entrá con tu email y tu contraseña de siempre y elegí ${fuerte('Mi familia')} para ver su historia clínica, sus estudios y sus turnos.`),
                login ? boton(login, 'Ir a Medilu') : '',
                nota('Si no reconocés a esta persona, avisale al centro de salud.'),
            ].join('\n'),
        }),
    });
}

function mailActivarCuenta({ email, token, nombreMenor, tipo, base }) {
    const url = (base || baseUrl()).replace(/\/+$/, '');
    const link = `${url}/activar-cuenta?token=${encodeURIComponent(token)}`;
    const accion = tipo === 'unir' ? 'sumar tu historia clínica a tu cuenta' : 'crear tu contraseña';
    return enviarAlPaciente({
        to: email,
        subject: 'Tu cuenta de Medilu ya puede ser tuya',
        text: [
            `Hola ${nombreMenor},`,
            '',
            'Uno de tus responsables pidió que tu cuenta de Medilu deje de estar a cargo de ellos y pase a ser tuya, con este email.',
            '',
            `Para ${accion}, entrá en este link (vence en ${DIAS_VIGENCIA_DESVINCULACION} días):`,
            link,
            '',
            'Hasta que lo uses, tus responsables siguen teniendo acceso. Cuando lo uses, solo vos vas a poder entrar.',
            '',
            'Si no esperabas este email, ignoralo.',
            '',
            'Medilu.',
        ].join('\n'),
        html: layoutMail({
            titulo: 'Tu cuenta ya puede ser tuya',
            resumen: 'Se pidió que tu cuenta de Medilu pase a estar a tu nombre.',
            cuerpo: [
                parrafo(`Hola ${esc(nombreMenor)}, uno de tus responsables pidió que tu cuenta de Medilu deje de estar a cargo de ellos y pase a ser tuya, con este email.`),
                boton(link, tipo === 'unir' ? 'Sumar a mi cuenta' : 'Crear mi contraseña'),
                aviso(
                    `El link vence en ${DIAS_VIGENCIA_DESVINCULACION} días`,
                    'Hasta que lo uses, tus responsables siguen teniendo acceso. Cuando lo uses, solo vos vas a poder entrar.'
                ),
                nota('Si no esperabas este email, ignoralo.'),
            ].join('\n'),
        }),
    });
}

function mailAvisoDesvinculacion({ email, nombreMenor, emailNuevo, completada }) {
    const asunto = completada
        ? `La cuenta de ${nombreMenor} ya no está a tu cargo`
        : `Se pidió desvincular la cuenta de ${nombreMenor}`;
    const cuerpoTexto = completada
        ? `${nombreMenor} activó su cuenta con su propio email. Desde ahora entra solo/a y vos ya no ves su historia clínica, sus estudios ni sus turnos.`
        : `Se pidió que la cuenta de ${nombreMenor} deje de estar a cargo de sus responsables y pase a ${emailNuevo}. Le mandamos un link a ese email; cuando lo use, vas a dejar de tener acceso. Si no fuiste vos ni el otro responsable, cancelalo desde "Mi familia".`;
    return enviarAlPaciente({
        to: email,
        subject: asunto,
        text: `Hola,\n\n${cuerpoTexto}\n\nMedilu.`,
        html: layoutMail({
            titulo: completada ? 'Desvinculación completada' : 'Pedido de desvinculación',
            resumen: asunto,
            cuerpo: [
                parrafo(`Hola, ${esc(cuerpoTexto)}`),
                !completada && baseUrl() ? boton(`${baseUrl()}/mi-familia`, 'Ir a Mi familia') : '',
            ].join('\n'),
        }),
    });
}

// Avisa a todos los responsables (en segundo plano).
function avisarResponsables(responsables, datosMail) {
    for (const r of responsables) {
        if (!r.email || esEmailGestionado(r.email)) continue;
        enSegundoPlano(() => mailAvisoDesvinculacion({ ...datosMail, email: r.email }), 'el aviso de desvinculación');
    }
}

// ---------------------------------------------------------------------------
// Alta: cuenta gestionada y responsables
// ---------------------------------------------------------------------------

// Crea la cuenta gestionada del menor y le ata la ficha. Devuelve el id de Auth.
async function crearCuentaGestionada({ personaId, creadoPor = null, clinicaId = null }) {
    const { data, error } = await supabase.auth.admin.createUser({
        email: `menor-${crypto.randomUUID()}@${DOMINIO_GESTIONADA}`,
        password: crypto.randomBytes(32).toString('base64url'), // nadie la conoce
        email_confirm: true,
        user_metadata: { origen: 'cuenta_gestionada', clinica_id: clinicaId },
    });
    if (error) throw error;
    const authId = data.user.id;
    const deshacer = () => supabase.auth.admin.deleteUser(authId).catch(() => {});

    const { error: cgErr } = await supabase
        .from('cuenta_gestionada')
        .insert({ id_auth: authId, creado_por: creadoPor });
    if (cgErr) {
        await deshacer();
        throw cgErr;
    }

    const { data: upd, error: updErr } = await supabase
        .from('persona')
        .update({ id_auth: authId })
        .eq('id', personaId)
        .is('id_auth', null)
        .select('id');
    if (updErr || !upd || upd.length === 0) {
        await deshacer(); // la fila de cuenta_gestionada cae en cascada
        if (updErr) throw updErr;
        throw errorFamilia('La ficha ya tiene una cuenta.', 409);
    }
    return authId;
}

// Suma un responsable (por email) a la cuenta gestionada. Si el email no tiene
// cuenta, se le crea una con contraseña temporal. Nunca deja a un menor como
// responsable de otro, ni a una cuenta como responsable de sí misma.
//   { estado: 'creada' | 'vinculado' | 'ya_vinculado', email, mailEnCurso?, mailEnviado?, claveTemporal? }
async function agregarResponsable({
    menorAuthId, email, parentesco = null, agregadoPor = null, clinicaId = null, esperarMail = false,
}) {
    const mail = normalizarEmail(email);
    if (!mail) throw errorFamilia('Ingresá el email del responsable.');
    if (esEmailGestionado(mail)) throw errorFamilia('Ese email no es válido.');
    if (parentesco && !PARENTESCOS.includes(parentesco)) throw errorFamilia('Parentesco inválido.');
    if (!(await esCuentaGestionada(menorAuthId))) {
        throw errorFamilia('Esta cuenta no es de un menor a cargo de responsables.', 409);
    }

    let authId = await authIdPorEmail(mail);
    let clave = null;
    if (authId === menorAuthId) throw errorFamilia('El responsable no puede ser el propio paciente.');
    if (authId && (await esCuentaGestionada(authId))) {
        throw errorFamilia('Ese email es de otra cuenta a cargo de responsables.', 409);
    }

    if (!authId) {
        clave = generarContrasena();
        const { data, error } = await supabase.auth.admin.createUser({
            email: mail,
            password: clave,
            email_confirm: true,
            user_metadata: { origen: 'responsable_familiar', clinica_id: clinicaId },
        });
        if (error) throw error;
        authId = data.user.id;
    }

    const { data: ins, error: insErr } = await supabase
        .from('responsable_cuenta')
        .upsert(
            { id_auth_menor: menorAuthId, id_auth_responsable: authId, parentesco, agregado_por: agregadoPor },
            { onConflict: 'id_auth_menor,id_auth_responsable', ignoreDuplicates: true }
        )
        .select('id_auth_menor');
    if (insErr) {
        if (clave) await supabase.auth.admin.deleteUser(authId).catch(() => {});
        throw insErr;
    }
    if (!ins || ins.length === 0) return { estado: 'ya_vinculado', email: mail };

    const estado = clave ? 'creada' : 'vinculado';
    const enviar = async () => {
        const nombreMenor = await nombreDelMenor(menorAuthId);
        const clinica = await nombreClinica(clinicaId);
        return clave
            ? mailResponsableNuevo({ email: mail, clave, nombreMenor, clinica })
            : mailResponsableVinculado({ email: mail, nombreMenor, clinica });
    };

    if (!esperarMail && isMailerConfigured()) {
        enSegundoPlano(enviar, 'el mail al responsable');
        return { estado, email: mail, mailEnCurso: true };
    }
    let mailEnviado = false;
    try {
        mailEnviado = await enviar();
    } catch (e) {
        console.error('Familia: no se pudo enviar el mail al responsable:', e.message || e);
    }
    // La clave solo vuelve si el mail no salió (para que quien lo cargó se la dé).
    return clave && !mailEnviado
        ? { estado, email: mail, mailEnviado, claveTemporal: clave }
        : { estado, email: mail, mailEnviado };
}

// Ficha recién cargada de un menor: si alguna ficha con el mismo DNI ya es de una
// cuenta gestionada que tiene a alguno de estos responsables, es el mismo menor (en
// otra clínica): se ata a esa cuenta. Si no, se crea una cuenta gestionada nueva.
// Después se suman los responsables. Devuelve
//   { estado: 'gestionada', reutilizada, responsables: [resultado de agregarResponsable | { email, estado: 'error', error }] }
async function vincularMenor({ personaId, dni, responsables, creadoPor = null, agregadoPor = null, clinicaId = null }) {
    const emails = [...new Set((responsables || []).map((r) => normalizarEmail(r.email)).filter(Boolean))];
    if (emails.length === 0) throw errorFamilia('Cargá el email de al menos un responsable.');

    let menorAuthId = await cuentaGestionadaPorDni({ dni, personaId, emails });
    const reutilizada = !!menorAuthId;
    if (menorAuthId) {
        const { data: upd, error } = await supabase
            .from('persona')
            .update({ id_auth: menorAuthId })
            .eq('id', personaId)
            .is('id_auth', null)
            .select('id');
        if (error) throw error;
        if (!upd || upd.length === 0) throw errorFamilia('La ficha ya tiene una cuenta.', 409);
    } else {
        menorAuthId = await crearCuentaGestionada({ personaId, creadoPor, clinicaId });
    }

    const resultados = [];
    for (const r of responsables) {
        const email = normalizarEmail(r.email);
        if (!email || resultados.some((x) => x.email === email)) continue;
        try {
            resultados.push(await agregarResponsable({
                menorAuthId, email, parentesco: r.parentesco || null, agregadoPor, clinicaId,
            }));
        } catch (e) {
            if (!e.esFamilia) console.error('Familia: error sumando responsable:', e.message || e);
            resultados.push({ email, estado: 'error', error: e.esFamilia ? e.message : 'No se pudo sumar.' });
        }
    }
    return { estado: 'gestionada', reutilizada, menorAuthId, responsables: resultados };
}

async function cuentaGestionadaPorDni({ dni, personaId, emails }) {
    if (!dni) return null;
    const { data: mismas, error } = await supabase
        .from('persona')
        .select('id_auth')
        .eq('dni', dni)
        .neq('id', personaId)
        .not('id_auth', 'is', null);
    if (error) throw error;
    const candidatas = [...new Set((mismas || []).map((p) => p.id_auth))];
    if (candidatas.length === 0) return null;

    const idsResp = (await Promise.all(emails.map(authIdPorEmail))).filter(Boolean);
    if (idsResp.length === 0) return null;
    const { data: vinc, error: vErr } = await supabase
        .from('responsable_cuenta')
        .select('id_auth_menor')
        .in('id_auth_menor', candidatas)
        .in('id_auth_responsable', idsResp)
        .limit(1);
    if (vErr) throw vErr;
    return (vinc && vinc[0] && vinc[0].id_auth_menor) || null;
}

// Saca a un responsable. Nunca deja a la cuenta sin ninguno: primero hay que sumar
// a otro (si no, nadie podría verla ni pedir la desvinculación).
async function quitarResponsable({ menorAuthId, responsableAuthId }) {
    const actuales = await responsablesDe(menorAuthId);
    if (!actuales.some((r) => r.authId === responsableAuthId)) {
        throw errorFamilia('Esa persona no es responsable de esta cuenta.', 404);
    }
    if (actuales.length <= 1) {
        throw errorFamilia('Es el único responsable: primero sumá a otro.', 409, 'UNICO_RESPONSABLE');
    }
    const { error } = await supabase
        .from('responsable_cuenta')
        .delete()
        .eq('id_auth_menor', menorAuthId)
        .eq('id_auth_responsable', responsableAuthId);
    if (error) throw error;
}

// ---------------------------------------------------------------------------
// Desvinculación
// ---------------------------------------------------------------------------

// Valida el email nuevo y dice qué pasaría: { tipo: 'nueva' } o { tipo: 'unir', destino }.
async function planDesvinculacion(menorAuthId, email) {
    const existente = await authIdPorEmail(email);
    if (!existente) return { tipo: 'nueva' };
    if (existente === menorAuthId) throw errorFamilia('Ese email ya es el de la cuenta.');

    const responsables = await responsablesDe(menorAuthId);
    if (responsables.some((r) => r.authId === existente)) {
        throw errorFamilia('Ese email es de uno de los responsables. Usá un email propio del menor.');
    }
    if (await esCuentaGestionada(existente)) throw errorFamilia('Ese email no se puede usar.');

    // Solo si es la misma persona: alguna ficha de esa cuenta con el mismo DNI.
    const [delMenor, delDestino] = await Promise.all([
        supabase.from('persona').select('dni, clinica_id').eq('id_auth', menorAuthId),
        supabase.from('persona').select('dni, clinica_id').eq('id_auth', existente),
    ]);
    if (delMenor.error) throw delMenor.error;
    if (delDestino.error) throw delDestino.error;
    const dnis = new Set((delMenor.data || []).map((p) => String(p.dni || '').replace(/\D/g, '')).filter(Boolean));
    const mismaPersona = (delDestino.data || []).some((p) => dnis.has(String(p.dni || '').replace(/\D/g, '')));
    if (!mismaPersona) {
        throw errorFamilia('Ese email ya tiene una cuenta de Medilu de otra persona.', 409, 'EMAIL_DE_OTRA_PERSONA');
    }
    // Una cuenta tiene una ficha por clínica: si las dos tienen ficha en la misma
    // clínica, no se pueden juntar solas.
    const clinicasDestino = new Set((delDestino.data || []).map((p) => p.clinica_id ?? 'sin_clinica'));
    if ((delMenor.data || []).some((p) => clinicasDestino.has(p.clinica_id ?? 'sin_clinica'))) {
        throw errorFamilia(
            'Esa cuenta ya tiene una ficha en el mismo centro de salud. Escribinos a soporte para unirlas.',
            409,
            'FICHAS_EN_CONFLICTO'
        );
    }
    return { tipo: 'unir', destino: existente };
}

// Un responsable pide la desvinculación. Reemplaza un pedido anterior (el link viejo
// deja de valer). El mail al menor se espera: si no sale, se avisa.
// `base`: URL pública de la app para armar el link (urlBase del request).
async function pedirDesvinculacion({ menorAuthId, email, pedidoPor, base }) {
    const mail = normalizarEmail(email);
    if (!mail || esEmailGestionado(mail)) throw errorFamilia('Ingresá un email válido.');
    if (!(await esCuentaGestionada(menorAuthId))) throw errorFamilia('Esta cuenta ya no está a cargo de responsables.', 409);

    const plan = await planDesvinculacion(menorAuthId, mail);
    const token = crypto.randomBytes(32).toString('base64url');
    const venceEn = new Date(Date.now() + DIAS_VIGENCIA_DESVINCULACION * 24 * 60 * 60 * 1000).toISOString();

    const { error } = await supabase.from('desvinculacion_cuenta').upsert({
        id_auth_menor: menorAuthId,
        email: mail,
        tipo: plan.tipo,
        id_auth_destino: plan.destino || null,
        token_hash: hashToken(token),
        pedido_por: pedidoPor,
        creado_en: new Date().toISOString(),
        vence_en: venceEn,
    }, { onConflict: 'id_auth_menor' });
    if (error) throw error;

    const nombreMenor = await nombreDelMenor(menorAuthId);
    let mailEnviado = false;
    try {
        mailEnviado = await mailActivarCuenta({ email: mail, token, nombreMenor, tipo: plan.tipo, base });
    } catch (e) {
        console.error('Familia: no se pudo enviar el link de activación:', e.message || e);
    }
    avisarResponsables(await responsablesDe(menorAuthId), { nombreMenor, emailNuevo: mail, completada: false });
    return { email: mail, tipo: plan.tipo, venceEn, mailEnviado };
}

async function cancelarDesvinculacion(menorAuthId) {
    const { error } = await supabase.from('desvinculacion_cuenta').delete().eq('id_auth_menor', menorAuthId);
    if (error) throw error;
}

async function pedidoPorToken(token) {
    if (!token || String(token).length < 20) return null;
    const { data, error } = await supabase
        .from('desvinculacion_cuenta')
        .select('id_auth_menor, email, tipo, id_auth_destino, vence_en')
        .eq('token_hash', hashToken(token))
        .maybeSingle();
    if (error) throw error;
    if (!data || new Date(data.vence_en) <= new Date()) return null;
    return data;
}

// Lo que muestra la página del link (sin datos de salud).
async function verActivacion(token) {
    const p = await pedidoPorToken(token);
    if (!p) return null;
    const fichas = await fichasPaciente(p.id_auth_menor);
    const persona = fichas[0] && fichas[0].persona;
    return { nombre: (persona && persona.nombre) || '', email: p.email, tipo: p.tipo };
}

// El menor usa el link. 'nueva': la cuenta pasa a su email y su contraseña.
// 'unir': sus fichas se mueven a su cuenta existente (entra con la contraseña de
// siempre). En los dos casos la cuenta deja de ser gestionada y se avisa a los
// responsables. Devuelve { tipo, email } o null si el link no vale.
async function completarDesvinculacion({ token, password }) {
    const p = await pedidoPorToken(token);
    if (!p) return null;
    const menorAuthId = p.id_auth_menor;
    const responsables = await responsablesDe(menorAuthId);
    const nombreMenor = await nombreDelMenor(menorAuthId);

    // Se vuelve a validar: pudo cambiar algo desde el pedido (p. ej. se registró
    // alguien con ese email).
    const plan = await planDesvinculacion(menorAuthId, p.email);
    if (plan.tipo !== p.tipo || (plan.destino || null) !== (p.id_auth_destino || null)) {
        throw errorFamilia('El pedido ya no es válido. Pedile a tu responsable que lo haga de nuevo.', 409);
    }

    if (p.tipo === 'nueva') {
        if (!password || String(password).length < 8) {
            throw errorFamilia('La contraseña debe tener al menos 8 caracteres.');
        }
        const { error } = await supabase.auth.admin.updateUserById(menorAuthId, {
            email: p.email,
            password,
            email_confirm: true,
            user_metadata: { origen: 'cuenta_gestionada_activada' },
        });
        if (error) {
            if (error.code === 'weak_password') throw errorFamilia('Elegí una contraseña más segura.');
            if (error.code === 'email_exists') throw errorFamilia('Ese email ya tiene una cuenta.', 409);
            throw error;
        }
        // Ya no es gestionada: caen en cascada los responsables y el pedido.
        const { error: delErr } = await supabase.from('cuenta_gestionada').delete().eq('id_auth', menorAuthId);
        if (delErr) throw delErr;
        await supabase.from('persona').update({ email: p.email }).eq('id_auth', menorAuthId);
    } else {
        const { error: movErr } = await supabase
            .from('persona')
            .update({ id_auth: p.id_auth_destino })
            .eq('id_auth', menorAuthId);
        if (movErr) {
            if (movErr.code === '23505') {
                throw errorFamilia('Esa cuenta ya tiene una ficha en el mismo centro de salud. Escribinos a soporte para unirlas.', 409);
            }
            throw movErr;
        }
        const { error: delErr } = await supabase.from('cuenta_gestionada').delete().eq('id_auth', menorAuthId);
        if (delErr) throw delErr;
        // La cuenta vieja queda sin fichas: se borra (si algo la referencia, queda inerte).
        const { error: delUserErr } = await supabase.auth.admin.deleteUser(menorAuthId);
        if (delUserErr) console.error('Familia: no se pudo borrar la cuenta gestionada vacía:', delUserErr.message);
    }

    avisarResponsables(responsables, { nombreMenor, emailNuevo: p.email, completada: true });
    return { tipo: p.tipo, email: p.email };
}

// ---------------------------------------------------------------------------
// Sesión: el responsable "entra" a la cuenta del menor
// ---------------------------------------------------------------------------

function familiaActiva(req) {
    return !!(req.session && req.session.familiaReal);
}

// Identidad real (con o sin la cuenta de un menor elegida).
function usuarioFamiliaReal(req) {
    return req.session && (req.session.familiaReal || req.session.user);
}

function salirDeFamilia(req) {
    if (!familiaActiva(req)) return;
    req.session.user = req.session.familiaReal;
    delete req.session.familiaReal;
}

// La sesión pasa a la cuenta del menor (todo lo del paciente se arma con sus fichas).
// `id` es el del menor; la identidad real (bitácora, contraseña, salir) queda en
// req.session.familiaReal.
async function actuarComo(req, menorAuthId) {
    if (vistaActiva(req)) throw errorFamilia('Salí de "Ver como" primero.', 409);
    const real = usuarioFamiliaReal(req);
    if (!real || !(await esResponsable(real.id, menorAuthId))) {
        throw errorFamilia('No tenés acceso a esa cuenta.', 403);
    }
    const fichas = await fichasPaciente(menorAuthId);
    if (fichas.length === 0) throw errorFamilia('Esa cuenta todavía no tiene fichas.', 409);
    const principal = fichas[0];
    const nombreReal = (await nombreDeCuenta(real.id)) || real.email;

    req.session.familiaReal = real;
    req.session.user = {
        ...real,
        id: menorAuthId,
        idRole: principal.paciente.id,
        personaId: principal.persona.id,
        role: 'paciente',
        clinicaId: principal.clinicaId,
        rol: null,
        esAdmin: false,
        alcanceObraSocial: null,
        alcanceIdObraSocial: null,
        // Bitácora: quien mira es el responsable, no el menor.
        nombreBitacora: `${nombreReal} (responsable)`,
        familia: { menorAuthId, nombre: nombreCompleto(principal.persona) },
    };
    return req.session.user.familia;
}

// Middleware: con la cuenta de un menor elegida, revisa en cada request que el
// vínculo siga vigente (desvinculación completada, responsable quitado). Si no, vuelve
// a la cuenta real; si la real no tiene perfil propio, pasa a otro menor a cargo o
// queda sin rol (el cliente lo manda al login).
async function familiaVigente(req, res, next) {
    if (!familiaActiva(req)) return next();
    const real = req.session.familiaReal;
    const menor = req.session.user && req.session.user.familia && req.session.user.familia.menorAuthId;
    try {
        if (menor && (await esResponsable(real.id, menor))) return next();
        salirDeFamilia(req);
        if (!req.session.user.role) {
            const otros = await dependientesDe(real.id);
            if (otros.length > 0) await actuarComo(req, otros[0].authId).catch(() => {});
        }
        return next();
    } catch (err) {
        console.error('[familia] no se pudo verificar el vínculo:', err.message);
        return res.status(503).json({ error: 'No se pudo verificar tu sesión. Probá de nuevo en un momento.' });
    }
}

module.exports = {
    PARENTESCOS,
    errorFamilia,
    esEmailGestionado,
    esCuentaGestionada,
    esResponsable,
    dependientesDe,
    responsablesDe,
    crearCuentaGestionada,
    agregarResponsable,
    vincularMenor,
    quitarResponsable,
    pedirDesvinculacion,
    cancelarDesvinculacion,
    verActivacion,
    completarDesvinculacion,
    familiaActiva,
    usuarioFamiliaReal,
    salirDeFamilia,
    actuarComo,
    familiaVigente,
};
