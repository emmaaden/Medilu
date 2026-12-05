-- ===========================================================================
-- Medilu — Fase AF: perfil público del profesional
-- ---------------------------------------------------------------------------
-- Ejecutar UNA vez en el SQL Editor de Supabase. Es IDEMPOTENTE.
--
-- Al sacar turno, el paciente ve el perfil del profesional: foto, especialidades,
-- matrícula, "Sobre mí" (profesional.descripcion) y las clínicas donde atiende.
--
-- * perfil_publico: el profesional puede ocultar su perfil desde su Configuración.
--   Oculto, en la reserva aparece solo con nombre y especialidad (sin foto, sin
--   matrícula y sin "Sobre mí") y se le puede seguir sacando turno.
-- * foto_actualizada: cuándo subió su foto (NULL = no tiene). La foto vive en el
--   bucket público 'avatars' (avatars/<id_auth>.png); esta columna dice si existe
--   sin consultar el storage y sirve para invalidar la caché del navegador (?v=).
--
-- El profesional los cambia con su JWT: la RLS de `profesional` le permite actualizar
-- su propia fila, pero desde faseP_endurecer_rls.sql el UPDATE es POR COLUMNA, así que
-- hay que sumar estas dos al GRANT (sin él, PostgREST responde "permission denied").
--
-- Aplicada en DEV-Medilu y en producción el 2026-12-04.
--
-- ROLLBACK:
--   ALTER TABLE profesional DROP COLUMN IF EXISTS perfil_publico;
--   ALTER TABLE profesional DROP COLUMN IF EXISTS foto_actualizada;
-- ===========================================================================

ALTER TABLE profesional
    ADD COLUMN IF NOT EXISTS perfil_publico boolean NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS foto_actualizada timestamptz;

GRANT UPDATE (perfil_publico, foto_actualizada) ON public.profesional TO authenticated;

-- Los que ya habían subido foto.
UPDATE profesional p
SET foto_actualizada = coalesce(o.updated_at, o.created_at, now())
FROM persona pe
JOIN storage.objects o
  ON o.bucket_id = 'avatars'
 AND o.name = 'avatars/' || pe.id_auth::text || '.png'
WHERE pe.id = p.id_persona
  AND p.foto_actualizada IS NULL;
