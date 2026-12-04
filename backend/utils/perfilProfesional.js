// Fase AF: perfil público del profesional (lo que ve el paciente al sacar turno).

// URL pública de la foto del profesional, o null si no subió una. La foto vive en el
// bucket público 'avatars' como avatars/<id_auth>.png; `fotoActualizada` dice si existe
// y su marca de tiempo va como ?v= para que el navegador no muestre la anterior.
function fotoUrl(idAuth, fotoActualizada) {
    if (!idAuth || !fotoActualizada) return null;
    const base = String(process.env.SUPABASE_URL || '').replace(/\/+$/, '');
    const v = new Date(fotoActualizada).getTime() || 0;
    return `${base}/storage/v1/object/public/avatars/avatars/${idAuth}.png?v=${v}`;
}

// Perfil para mostrar. Con el perfil oculto (perfil_publico = false) solo quedan el
// nombre y las especialidades: sin foto, sin matrícula y sin "Sobre mí".
function armarPerfil({ id, nombre, apellido, especialidades, matricula, descripcion, perfilPublico, idAuth, fotoActualizada }) {
    const visible = perfilPublico !== false;
    const sobreMi = String(descripcion || '').trim();
    return {
        id,
        nombre: [nombre, apellido].filter(Boolean).join(' ') || 'Profesional',
        especialidades: [...new Set(especialidades || [])].sort((a, b) => a.localeCompare(b, 'es')),
        foto: visible ? fotoUrl(idAuth, fotoActualizada) : null,
        matricula: visible ? (String(matricula || '').trim() || null) : null,
        sobreMi: visible ? (sobreMi || null) : null,
        perfilPublico: visible,
    };
}

module.exports = { fotoUrl, armarPerfil };
