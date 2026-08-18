-- Migración: Normalizar RIF/numero_documento y añadir 'C' al enum tipo_documento
-- Fecha: 2026-08-15
-- IMPORTANTE: Se crea una copia de seguridad de la tabla `personas` antes de modificar.

-- 1) Crear copia de seguridad
DROP TABLE IF EXISTS personas_backup_20260815;
CREATE TABLE personas_backup_20260815 AS SELECT * FROM personas;

-- 2) Añadir 'C' al enum tipo_documento (si no existe ya)
ALTER TABLE personas
  MODIFY tipo_documento ENUM('V','E','P','J','G','C') NOT NULL;

-- 3) Normalizar numero_documento: conservar dígitos y guiones, eliminar otros caracteres y convertir a mayúsculas
-- NOTE: REQUIERE MySQL/MariaDB con REGEXP_REPLACE (MySQL 8+ / MariaDB 10.0+). Si tu versión no soporta REGEXP_REPLACE, usaré REPLACE para eliminar espacios y puntos.

-- Intentamos con REGEXP_REPLACE primero
UPDATE personas
SET numero_documento = REGEXP_REPLACE(UPPER(numero_documento), '[^0-9-]', '')
WHERE numero_documento IS NOT NULL;

-- Si tu servidor no soporta REGEXP_REPLACE, puedes ejecutar las siguientes alternativas:
-- UPDATE personas SET numero_documento = UPPER(REPLACE(REPLACE(REPLACE(numero_documento, ' ', ''), '.', ''), '\\', '')) WHERE numero_documento IS NOT NULL;

-- 4) (Opcional) Normalizar nombres y quitar espacios extras
UPDATE personas
SET nombre = TRIM(REPLACE(REPLACE(nombre, '\\t', ' '), '\\n', ' '));

-- 5) Comprobar resultados: mostrar algunas filas
SELECT id, tipo_documento, numero_documento, nombre FROM personas LIMIT 50;

-- Fin de migración
