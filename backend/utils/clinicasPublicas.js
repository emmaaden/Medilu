// Clínicas que se muestran al público: activas, con slug, con la suscripción vigente y
// con los turnos online prendidos. Las usan el selector de clínica de la reserva, el
// sitemap y las etiquetas SEO de /turnos?clinica=<slug>.

const { supabase } = require('../config/supabaseClient');
const { clinicasSinTurnosOnline } = require('./turnosOnline');

// [ { id, slug, nombre, direccion, descripcion } ] ordenadas por nombre.
async function clinicasPublicas() {
    const { data, error } = await supabase
        .from('clinica')
        .select('id, nombre, slug, direccion, descripcion')
        .eq('activa', true)
        .not('slug', 'is', null)
        .order('nombre', { ascending: true });
    if (error) throw error;
    const sinServicio = await clinicasSinTurnosOnline();
    return (data || []).filter((c) => !sinServicio.has(c.id));
}

module.exports = { clinicasPublicas };
