-- =============================================================================
-- Medilu — Fase AG: el profesional carga estudios al paciente
-- -----------------------------------------------------------------------------
-- Hasta ahora `estudio` era solo el "Drive médico" del paciente (Fase I): lo subía
-- él y lo compartía. Ahora un profesional (admin | profesional de la clínica activa)
-- también puede cargarle un estudio a un paciente de su clínica, y el paciente lo ve
-- en "Mis estudios" como cualquier otro.
--
-- Modelo: misma tabla, con quién lo cargó.
--   * clinica_id / id_profesional NULL  -> lo subió el paciente (como hasta ahora).
--   * clinica_id / id_profesional       -> lo cargó ese profesional en esa clínica.
--   * profesional_nombre / clinica_nombre: snapshots para la vista del paciente (la
--     RLS de persona/clinica no le deja leer esos datos por-JWT).
--   * El archivo sigue en `<id_paciente>/...` del bucket 'estudios' (pathPropio del
--     backend no cambia).
--
-- Permisos:
--   * Paciente dueño: ve todos sus estudios y los puede compartir; edita y borra solo
--     los que subió él. Los que cargó la clínica son parte de su atención: los
--     gestiona la clínica.
--   * Profesional / admin de la clínica activa: carga estudios a pacientes de esa
--     clínica, y ve / edita / borra los que cargó la clínica.
--   * Lo compartido (estudio_compartido) no cambia.
--
-- Aplicada en DEV-Medilu el 2026-12-05. Falta aplicarla en producción.
--
-- Idempotente. Reversión al final (comentada).
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Columnas nuevas.
-- -----------------------------------------------------------------------------
ALTER TABLE public.estudio ADD COLUMN IF NOT EXISTS clinica_id uuid
    REFERENCES public.clinica(id) ON DELETE SET NULL;
ALTER TABLE public.estudio ADD COLUMN IF NOT EXISTS id_profesional bigint
    REFERENCES public.profesional(id) ON DELETE SET NULL;
ALTER TABLE public.estudio ADD COLUMN IF NOT EXISTS profesional_nombre text;
ALTER TABLE public.estudio ADD COLUMN IF NOT EXISTS clinica_nombre text;

CREATE INDEX IF NOT EXISTS idx_estudio_clinica ON public.estudio (clinica_id)
    WHERE clinica_id IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 2. Helper: ¿el paciente tiene su ficha en la clínica activa?
--    SECURITY DEFINER: lee paciente/persona salteando su RLS (sin recursión).
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.app_paciente_de_mi_clinica(p_id_paciente bigint)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM paciente pa
        JOIN persona pe ON pe.id = pa.id_persona
        WHERE pa.id = p_id_paciente
          AND pe.clinica_id = public.app_current_clinica_id()
    );
$$;

REVOKE ALL ON FUNCTION public.app_paciente_de_mi_clinica(bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.app_paciente_de_mi_clinica(bigint) TO authenticated;

-- -----------------------------------------------------------------------------
-- 3. Políticas de estudio.
-- -----------------------------------------------------------------------------
-- Lectura: dueño, profesional al que se lo compartieron, o profesional/admin de la
-- clínica que lo cargó.
DROP POLICY IF EXISTS estudio_select ON public.estudio;
CREATE POLICY estudio_select ON public.estudio
    FOR SELECT TO authenticated
    USING (
        public.app_es_mi_paciente(id_paciente)
        OR public.app_estudio_compartido_conmigo(id)
        OR (
            clinica_id IS NOT NULL
            AND clinica_id = (SELECT public.app_current_clinica_id())
            AND (SELECT public.app_puede_escribir_hc())
        )
    );

-- Alta: el paciente (sin clínica ni profesional), o el profesional de la clínica
-- activa a un paciente de esa clínica, firmado con su propio id.
DROP POLICY IF EXISTS estudio_insert ON public.estudio;
CREATE POLICY estudio_insert ON public.estudio
    FOR INSERT TO authenticated
    WITH CHECK (
        (
            clinica_id IS NULL AND id_profesional IS NULL
            AND public.app_es_mi_paciente(id_paciente)
        )
        OR (
            public.app_puede_escribir_hc()
            AND clinica_id = public.app_current_clinica_id()
            AND id_profesional = public.app_current_profesional_id()
            AND public.app_paciente_de_mi_clinica(id_paciente)
        )
    );

-- Edición y borrado: el paciente los que subió él; la clínica los que cargó ella.
DROP POLICY IF EXISTS estudio_update ON public.estudio;
CREATE POLICY estudio_update ON public.estudio
    FOR UPDATE TO authenticated
    USING (
        (clinica_id IS NULL AND public.app_es_mi_paciente(id_paciente))
        OR (public.app_puede_escribir_hc() AND clinica_id = public.app_current_clinica_id())
    )
    WITH CHECK (
        (clinica_id IS NULL AND public.app_es_mi_paciente(id_paciente))
        OR (public.app_puede_escribir_hc() AND clinica_id = public.app_current_clinica_id())
    );

DROP POLICY IF EXISTS estudio_delete ON public.estudio;
CREATE POLICY estudio_delete ON public.estudio
    FOR DELETE TO authenticated
    USING (
        (clinica_id IS NULL AND public.app_es_mi_paciente(id_paciente))
        OR (public.app_puede_escribir_hc() AND clinica_id = public.app_current_clinica_id())
    );

-- Los GRANT no cambian (Fase R): UPDATE solo de titulo, descripcion, categoria y
-- fecha_estudio, así que nadie puede reasignar clínica, profesional ni archivo.

COMMIT;

-- -----------------------------------------------------------------------------
-- Verificación:
--   SELECT policyname, cmd FROM pg_policies WHERE tablename = 'estudio';
--   SELECT column_name FROM information_schema.columns
--   WHERE table_name = 'estudio' AND column_name IN
--     ('clinica_id', 'id_profesional', 'profesional_nombre', 'clinica_nombre');
--
-- Reversión (borrar antes los estudios cargados por profesionales y sus archivos):
--   BEGIN;
--   DROP POLICY IF EXISTS estudio_select ON public.estudio;
--   CREATE POLICY estudio_select ON public.estudio FOR SELECT TO authenticated
--     USING (public.app_es_mi_paciente(id_paciente) OR public.app_estudio_compartido_conmigo(id));
--   DROP POLICY IF EXISTS estudio_insert ON public.estudio;
--   CREATE POLICY estudio_insert ON public.estudio FOR INSERT TO authenticated
--     WITH CHECK (public.app_es_mi_paciente(id_paciente));
--   DROP POLICY IF EXISTS estudio_update ON public.estudio;
--   CREATE POLICY estudio_update ON public.estudio FOR UPDATE TO authenticated
--     USING (public.app_es_mi_paciente(id_paciente)) WITH CHECK (public.app_es_mi_paciente(id_paciente));
--   DROP POLICY IF EXISTS estudio_delete ON public.estudio;
--   CREATE POLICY estudio_delete ON public.estudio FOR DELETE TO authenticated
--     USING (public.app_es_mi_paciente(id_paciente));
--   DROP FUNCTION IF EXISTS public.app_paciente_de_mi_clinica(bigint);
--   ALTER TABLE public.estudio DROP COLUMN IF EXISTS clinica_nombre,
--     DROP COLUMN IF EXISTS profesional_nombre, DROP COLUMN IF EXISTS id_profesional,
--     DROP COLUMN IF EXISTS clinica_id;
--   COMMIT;
-- -----------------------------------------------------------------------------
