// Fase AB: centro de notificaciones del panel. Cada usuario ve SOLO las suyas en la
// clínica activa: la persona y la clínica salen siempre de la sesión, nunca del body.
// Fase AH: el paciente ve las suyas (para='paciente') de TODAS sus fichas.
// Ver utils/notificaciones.js (quién las crea) y db/faseAB / faseAH.

const { supabase } = require('../config/supabaseClient');
const { fichasDeSesion } = require('../utils/fichasPaciente');

const LIMITE = 30;

// A quién se le muestran: { personas: [ids], clinicaId | null, para } o null si nada.
async function destino(req) {
    const u = req.session.user;
    if (u.role === 'paciente') {
        const personas = (await fichasDeSesion(u)).map((f) => f.persona.id);
        return personas.length ? { personas, clinicaId: null, para: 'paciente' } : null;
    }
    if (!u.personaId || !u.clinicaId) return null;
    return { personas: [u.personaId], clinicaId: u.clinicaId, para: 'staff' };
}

// Aplica el destino a una consulta de notificacion.
function filtrar(q, d) {
    q = q.in('id_persona', d.personas).eq('para', d.para);
    return d.clinicaId ? q.eq('clinica_id', d.clinicaId) : q;
}

async function contarNoLeidas(d) {
    const { count, error } = await filtrar(
        supabase.from('notificacion').select('id', { count: 'exact', head: true }),
        d
    ).is('leida_en', null);
    if (error) throw error;
    return count || 0;
}

// GET /notificaciones            -> { notificaciones: [...], noLeidas }
// GET /notificaciones?conteo=1   -> { noLeidas }  (lo que consulta la campana cada tanto)
exports.listar = async (req, res) => {
    try {
        const d = await destino(req);
        if (!d) return res.json({ notificaciones: [], noLeidas: 0 });

        if (req.query.conteo) return res.json({ noLeidas: await contarNoLeidas(d) });

        const [lista, noLeidas] = await Promise.all([
            filtrar(
                supabase.from('notificacion').select('id, tipo, titulo, cuerpo, url, datos, creado_en, leida_en'),
                d
            )
                .order('creado_en', { ascending: false })
                .limit(LIMITE),
            contarNoLeidas(d),
        ]);
        if (lista.error) throw lista.error;

        return res.json({
            notificaciones: (lista.data || []).map((n) => ({
                id: n.id,
                tipo: n.tipo,
                titulo: n.titulo,
                cuerpo: n.cuerpo || '',
                url: n.url || null,
                datos: n.datos || null,
                creadoEn: n.creado_en,
                leida: !!n.leida_en,
            })),
            noLeidas,
        });
    } catch (err) {
        console.error('Error listando notificaciones:', err);
        return res.status(500).json({ error: 'No se pudieron cargar las notificaciones.' });
    }
};

// POST /notificaciones/leer  { ids?: number[] }  -> sin ids, marca todas.
exports.marcarLeidas = async (req, res) => {
    try {
        const d = await destino(req);
        if (!d) return res.json({ noLeidas: 0 });
        // "Ver como paciente" (plataforma) mira sin marcar nada como leído.
        if (req.session.user.vista) return res.json({ noLeidas: await contarNoLeidas(d) });

        let q = filtrar(
            supabase.from('notificacion').update({ leida_en: new Date().toISOString() }),
            d
        ).is('leida_en', null);
        if (Array.isArray(req.body.ids) && req.body.ids.length) q = q.in('id', req.body.ids.map(Number));
        const { error } = await q;
        if (error) throw error;

        return res.json({ noLeidas: await contarNoLeidas(d) });
    } catch (err) {
        console.error('Error marcando notificaciones:', err);
        return res.status(500).json({ error: 'No se pudieron marcar las notificaciones.' });
    }
};
