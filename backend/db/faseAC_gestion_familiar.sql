-- =============================================================================
-- Fase AC — Gestión familiar (cuentas de menores administradas por sus padres)
--
-- Contexto: una cuenta de Auth tiene un solo email. Si un padre ya tiene cuenta y el
-- profesional carga al hijo con ese email, el hijo se queda sin cuenta (el email es
-- de otra persona, con otro DNI). Ahora:
--   - El menor tiene su propia cuenta de Auth, "gestionada": con un email interno que
--     no recibe correo (menor-<uuid>@cuentas.medilu.invalid) y una contraseña al azar
--     que nadie conoce. Sus fichas de todas las clínicas se agrupan por
--     persona.id_auth, igual que cualquier paciente (Fase O).
--   - Uno o más responsables (madre, padre, tutor), cada uno con su cuenta y su email,
--     acceden a la cuenta del menor desde la suya (utils/familia.js).
--   - Desvinculación: un responsable pide que la cuenta pase a ser del menor, con su
--     email. Le llega un link para crear la contraseña; recién al usarlo la cuenta
--     deja de ser gestionada y los responsables pierden el acceso. Si ese email ya
--     tiene cuenta de la misma persona (mismo DNI), sus fichas se suman a esa cuenta.
--
-- Qué hace:
--   1. cuenta_gestionada: cuentas de Auth de menores administradas por responsables.
--   2. responsable_cuenta: quién administra cada cuenta gestionada.
--   3. desvinculacion_cuenta: el pedido pendiente (uno por cuenta), con el hash del
--      token del link (el token en claro solo viaja en el mail).
--   4. app_auth_id_por_email(): id de Auth de un email (supabase-js no lo ofrece).
--      Solo la ejecuta service_role.
--   5. Bitácora (hc_acceso): acciones 'vincular_responsable' y 'quitar_responsable'
--      (el profesional suma o saca a un responsable desde la ficha).
--   Todo con RLS activada SIN políticas + REVOKE a anon/authenticated: solo el
--   backend con service_role.
--
-- Verificado en producción (2026-12-01): la restricción de hc_acceso tenía exactamente
-- las 19 acciones de la lista de abajo (la nueva las conserva y suma dos) y las tablas
-- y la función no existían. Aplicada en DEV-Medilu y en producción el 2026-12-01.
--
-- Aditivo: tablas nuevas, no toca datos existentes.
-- Idempotente: se puede correr más de una vez.
-- Reversión: ver el bloque comentado al final.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Cuentas gestionadas (de menores).
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS cuenta_gestionada (
    id_auth      uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    creado_en    timestamptz NOT NULL DEFAULT now(),
    creado_por   bigint REFERENCES persona(id) ON DELETE SET NULL  -- profesional que la creó
);

-- -----------------------------------------------------------------------------
-- 2. Responsables de cada cuenta gestionada.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS responsable_cuenta (
    id_auth_menor        uuid NOT NULL REFERENCES cuenta_gestionada(id_auth) ON DELETE CASCADE,
    id_auth_responsable  uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    parentesco           text CHECK (parentesco IN ('madre', 'padre', 'tutor', 'otro')),
    agregado_por         uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    creado_en            timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (id_auth_menor, id_auth_responsable),
    CHECK (id_auth_menor <> id_auth_responsable)
);
CREATE INDEX IF NOT EXISTS idx_responsable_cuenta_responsable
    ON responsable_cuenta (id_auth_responsable);

-- -----------------------------------------------------------------------------
-- 3. Pedido de desvinculación pendiente (uno por cuenta).
--    tipo 'nueva': el email no tiene cuenta; la gestionada pasa a usar ese email.
--    tipo 'unir':  el email ya es de la misma persona (id_auth_destino); las fichas
--                  se mueven a esa cuenta.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS desvinculacion_cuenta (
    id_auth_menor    uuid PRIMARY KEY REFERENCES cuenta_gestionada(id_auth) ON DELETE CASCADE,
    email            text NOT NULL,
    tipo             text NOT NULL CHECK (tipo IN ('nueva', 'unir')),
    id_auth_destino  uuid REFERENCES auth.users(id) ON DELETE CASCADE,
    token_hash       text NOT NULL UNIQUE,
    pedido_por       uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    creado_en        timestamptz NOT NULL DEFAULT now(),
    vence_en         timestamptz NOT NULL,
    CHECK ((tipo = 'unir') = (id_auth_destino IS NOT NULL))
);

ALTER TABLE cuenta_gestionada ENABLE ROW LEVEL SECURITY;
ALTER TABLE responsable_cuenta ENABLE ROW LEVEL SECURITY;
ALTER TABLE desvinculacion_cuenta ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON cuenta_gestionada FROM PUBLIC, anon, authenticated;
REVOKE ALL PRIVILEGES ON responsable_cuenta FROM PUBLIC, anon, authenticated;
REVOKE ALL PRIVILEGES ON desvinculacion_cuenta FROM PUBLIC, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 4. id de Auth de un email (sin distinguir mayúsculas). Solo service_role.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.app_auth_id_por_email(p_email text)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT u.id FROM auth.users u
    WHERE lower(u.email) = lower(trim(p_email))
    LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.app_auth_id_por_email(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.app_auth_id_por_email(text) TO service_role;

-- -----------------------------------------------------------------------------
-- 5. Bitácora: acciones nuevas. Misma lista que la vigente + las dos nuevas.
-- -----------------------------------------------------------------------------
ALTER TABLE hc_acceso DROP CONSTRAINT IF EXISTS hc_acceso_accion_check;
ALTER TABLE hc_acceso ADD CONSTRAINT hc_acceso_accion_check CHECK (accion IN (
    'ver_hc', 'crear_registro', 'registrar_paciente',
    'exportar_hc', 'importar_hc',
    'ver_registro_auditoria', 'revisar', 'responder',
    'solicitar_autorizacion', 'ver_autorizacion', 'resolver_autorizacion',
    'ver_adjunto_autorizacion', 'editar_cobertura',
    'codigo_vinculacion', 'vincular_historia', 'editar_datos_paciente',
    'cargar_pediatria', 'link_datos', 'datos_por_link',
    'vincular_responsable', 'quitar_responsable'));

COMMIT;

-- =============================================================================
-- REVERSIÓN (correr a mano si hiciera falta). Las cuentas gestionadas quedan como
-- cuentas de Auth sin dueño conocido (nadie sabe su contraseña): sus fichas siguen
-- en persona.id_auth. La restricción vieja falla si ya hay filas con las acciones
-- nuevas en la bitácora (append-only): en ese caso dejarla como está.
-- -----------------------------------------------------------------------------
-- BEGIN;
-- DROP TABLE IF EXISTS desvinculacion_cuenta;
-- DROP TABLE IF EXISTS responsable_cuenta;
-- DROP TABLE IF EXISTS cuenta_gestionada;
-- DROP FUNCTION IF EXISTS public.app_auth_id_por_email(text);
-- ALTER TABLE hc_acceso DROP CONSTRAINT IF EXISTS hc_acceso_accion_check;
-- ALTER TABLE hc_acceso ADD CONSTRAINT hc_acceso_accion_check CHECK (accion IN (
--     'ver_hc', 'crear_registro', 'registrar_paciente',
--     'exportar_hc', 'importar_hc',
--     'ver_registro_auditoria', 'revisar', 'responder',
--     'solicitar_autorizacion', 'ver_autorizacion', 'resolver_autorizacion',
--     'ver_adjunto_autorizacion', 'editar_cobertura',
--     'codigo_vinculacion', 'vincular_historia', 'editar_datos_paciente',
--     'cargar_pediatria', 'link_datos', 'datos_por_link'));
-- COMMIT;
-- =============================================================================
