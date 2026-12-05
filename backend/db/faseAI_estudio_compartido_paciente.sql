-- =============================================================================
-- Medilu — Fase AI: el profesional decide si el paciente ve el estudio
-- -----------------------------------------------------------------------------
-- En la Fase AG todo estudio que cargaba un profesional lo veía el paciente. Ahora
-- es opcional: al cargarlo se elige si se comparte con el paciente, y después se
-- puede compartir o dejar de compartir.
--
--   compartido_paciente  true  -> el paciente lo ve en "Mis estudios" (como hasta ahora).
--                        false -> queda solo para la clínica que lo cargó.
--   Los que sube el propio paciente quedan siempre en true (no se usa).
--
-- Si el paciente deja de verlo, tampoco puede descargarlo ni compartirlo con otros
-- profesionales: app_estudio_es_mio() también lo exige. Al dejar de compartir, el
-- backend borra lo que el paciente había compartido de ese estudio.
--
-- Aplicada en DEV-Medilu el 2026-12-05. Falta aplicarla en producción (después de
-- faseAG y faseAH).
--
-- Idempotente. Reversión al final (comentada).
-- =============================================================================

BEGIN;

ALTER TABLE public.estudio ADD COLUMN IF NOT EXISTS compartido_paciente boolean NOT NULL DEFAULT true;

-- La clínica lo cambia por UPDATE (la política de UPDATE ya la limita a la clínica
-- que lo cargó, o al paciente en los suyos).
GRANT UPDATE (compartido_paciente) ON public.estudio TO authenticated;

-- "Es mío" = de una de mis fichas y visible para mí. Lo usan las políticas de
-- estudio_compartido (compartir / revocar / ver con quién lo compartí).
CREATE OR REPLACE FUNCTION public.app_estudio_es_mio(p_id_estudio bigint)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM estudio e
        WHERE e.id = p_id_estudio
          AND public.app_es_mi_paciente(e.id_paciente)
          AND (e.clinica_id IS NULL OR e.compartido_paciente)
    );
$$;

-- Lectura: el paciente ve los suyos y los que la clínica le compartió.
DROP POLICY IF EXISTS estudio_select ON public.estudio;
CREATE POLICY estudio_select ON public.estudio
    FOR SELECT TO authenticated
    USING (
        (
            public.app_es_mi_paciente(id_paciente)
            AND (clinica_id IS NULL OR compartido_paciente)
        )
        OR public.app_estudio_compartido_conmigo(id)
        OR (
            clinica_id IS NOT NULL
            AND clinica_id = (SELECT public.app_current_clinica_id())
            AND (SELECT public.app_puede_escribir_hc())
        )
    );

COMMIT;

-- -----------------------------------------------------------------------------
-- Verificación:
--   SELECT compartido_paciente, count(*) FROM public.estudio GROUP BY 1;
--
-- Reversión (vuelve a la Fase AG: el paciente ve todo lo que le cargan):
--   BEGIN;
--   DROP POLICY IF EXISTS estudio_select ON public.estudio;
--   CREATE POLICY estudio_select ON public.estudio FOR SELECT TO authenticated USING (
--     public.app_es_mi_paciente(id_paciente)
--     OR public.app_estudio_compartido_conmigo(id)
--     OR (clinica_id IS NOT NULL AND clinica_id = (SELECT public.app_current_clinica_id())
--         AND (SELECT public.app_puede_escribir_hc())));
--   CREATE OR REPLACE FUNCTION public.app_estudio_es_mio(p_id_estudio bigint)
--   RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
--     SELECT EXISTS (SELECT 1 FROM estudio e
--       WHERE e.id = p_id_estudio AND public.app_es_mi_paciente(e.id_paciente)); $f$;
--   REVOKE UPDATE (compartido_paciente) ON public.estudio FROM authenticated;
--   ALTER TABLE public.estudio DROP COLUMN IF EXISTS compartido_paciente;
--   COMMIT;
-- -----------------------------------------------------------------------------
