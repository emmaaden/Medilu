-- =============================================================================
-- Medilu — Fase AH: notificaciones para el paciente
-- -----------------------------------------------------------------------------
-- La campana (Fase AB) era solo del panel del staff. Ahora el paciente también
-- tiene la suya, con lo que la clínica hizo sin que él estuviera mirando:
--   estudio_nuevo            le cargaron un estudio (Fase AG)
--   certificado_nuevo        le emitieron o subieron un certificado
--   hc_compartida            le compartieron / entregaron una copia de la HC
--   turno_confirmado         la clínica le reservó un turno
--   turno_cancelado_clinica  la clínica le canceló un turno
--   turno_reprogramado       la clínica le cambió el horario de un turno
--
-- Misma tabla `notificacion`, con una columna `para` ('staff' | 'paciente'):
--   * Staff: igual que antes, filtra por su persona y la clínica activa, y para='staff'.
--   * Paciente: filtra por las personas de TODAS sus fichas (Fase O) y para='paciente';
--     `clinica_id` es la clínica que generó el aviso.
-- Sin `para` una persona que es staff y paciente en la misma clínica vería los avisos
-- de un lado en la campana del otro.
--
-- Sigue sin políticas (solo service_role, Fase AB).
--
-- Orden de despliegue: aplicar ANTES del backend nuevo (el backend filtra por `para`).
-- Aplicada en DEV-Medilu y en producción el 2026-12-05.
--
-- Idempotente. Reversión al final (comentada).
-- =============================================================================

BEGIN;

ALTER TABLE public.notificacion ADD COLUMN IF NOT EXISTS para text NOT NULL DEFAULT 'staff';

ALTER TABLE public.notificacion DROP CONSTRAINT IF EXISTS notificacion_para_check;
ALTER TABLE public.notificacion ADD CONSTRAINT notificacion_para_check
    CHECK (para IN ('staff', 'paciente'));

ALTER TABLE public.notificacion DROP CONSTRAINT IF EXISTS notificacion_tipo_check;
ALTER TABLE public.notificacion ADD CONSTRAINT notificacion_tipo_check
    CHECK (tipo IN (
        -- staff (Fase AB / AE)
        'turno_nuevo', 'turno_cancelado', 'datos_paciente',
        'hc_solicitud', 'hc_solicitud_por_vencer', 'hc_entregada_auto',
        -- paciente (Fase AH)
        'estudio_nuevo', 'certificado_nuevo', 'hc_compartida',
        'turno_confirmado', 'turno_cancelado_clinica', 'turno_reprogramado'
    ));

-- La campana del paciente busca por persona (sin clínica).
CREATE INDEX IF NOT EXISTS idx_notificacion_paciente
    ON public.notificacion (id_persona, creado_en DESC) WHERE para = 'paciente';

COMMIT;

-- -----------------------------------------------------------------------------
-- Verificación:
--   SELECT pg_get_constraintdef(oid) FROM pg_constraint
--   WHERE conrelid = 'public.notificacion'::regclass AND conname LIKE 'notificacion_%_check';
--
-- Reversión (borra los avisos de pacientes):
--   BEGIN;
--   DELETE FROM public.notificacion WHERE para = 'paciente';
--   DROP INDEX IF EXISTS public.idx_notificacion_paciente;
--   ALTER TABLE public.notificacion DROP CONSTRAINT IF EXISTS notificacion_tipo_check;
--   ALTER TABLE public.notificacion ADD CONSTRAINT notificacion_tipo_check CHECK (tipo IN (
--     'turno_nuevo', 'turno_cancelado', 'datos_paciente',
--     'hc_solicitud', 'hc_solicitud_por_vencer', 'hc_entregada_auto'));
--   ALTER TABLE public.notificacion DROP CONSTRAINT IF EXISTS notificacion_para_check;
--   ALTER TABLE public.notificacion DROP COLUMN IF EXISTS para;
--   COMMIT;
-- -----------------------------------------------------------------------------
