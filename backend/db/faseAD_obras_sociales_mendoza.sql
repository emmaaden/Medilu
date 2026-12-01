-- =============================================================================
-- Fase AD — Obras sociales de Mendoza en el catálogo global
--
-- Se suman al catálogo global (clinica_id NULL) las coberturas que usan los
-- pacientes de Mendoza y no estaban: OSEP, DAMSU, Andes Salud y Mutual Luz y Fuerza.
-- Así el alta, la edición y el import de HC las emparejan (por nombre o sigla) en
-- vez de dejarlas como texto libre.
--
-- Backfill: los pacientes que ya tenían esa cobertura como texto (sin id_obra_social)
-- quedan vinculados al catálogo. Acepta también los nombres con que las exporta
-- rcta ("DAMSU - San Juan", "MUTUAL LUZ Y FUERZA (MUTUALYF)").
--
-- Idempotente: se puede correr más de una vez. Correr en DEV primero y después en prod.
--
-- Aplicada en DEV-Medilu y en producción el 2026-12-01. En prod no había pacientes
-- con estas coberturas como texto (el backfill no tocó filas); el catálogo global
-- quedó en 30 obras sociales activas.
-- =============================================================================

BEGIN;

INSERT INTO obra_social (clinica_id, nombre, sigla)
SELECT NULL, v.nombre, v.sigla
FROM (VALUES
    ('OSEP Mendoza', 'OSEP'),
    ('DAMSU', NULL),
    ('Andes Salud', NULL),
    ('Mutual Luz y Fuerza', 'MUTUALYF')
) AS v(nombre, sigla)
WHERE NOT EXISTS (
    SELECT 1 FROM obra_social os WHERE os.clinica_id IS NULL AND lower(os.nombre) = lower(v.nombre)
);

-- Backfill: texto → catálogo. Solo pacientes sin obra social del catálogo.
WITH alias(texto, nombre) AS (VALUES
    ('osep mendoza', 'OSEP Mendoza'),
    ('osep', 'OSEP Mendoza'),
    ('damsu', 'DAMSU'),
    ('damsu - san juan', 'DAMSU'),
    ('andes salud', 'Andes Salud'),
    ('mutual luz y fuerza', 'Mutual Luz y Fuerza'),
    ('mutualyf', 'Mutual Luz y Fuerza'),
    ('mutual luz y fuerza (mutualyf)', 'Mutual Luz y Fuerza')
)
UPDATE paciente pa
SET id_obra_social = os.id, obra_social = os.nombre
FROM alias a
JOIN obra_social os ON os.clinica_id IS NULL AND os.nombre = a.nombre
WHERE pa.id_obra_social IS NULL
  AND lower(trim(pa.obra_social)) = a.texto;

COMMIT;
