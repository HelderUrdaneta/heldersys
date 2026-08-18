-- Migración: Añadir campos y tablas para organizaciones (representante, observaciones, firmantes, logos)
-- Fecha: 2026-08-15

-- 1) Backup organizaciones
DROP TABLE IF EXISTS organizaciones_backup_20260815;
CREATE TABLE organizaciones_backup_20260815 AS SELECT * FROM organizaciones;

-- 2) Añadir columnas representante y observaciones a organizaciones
ALTER TABLE organizaciones
  ADD COLUMN representante VARCHAR(150) NULL,
  ADD COLUMN observaciones TEXT NULL;

-- 3) Crear tabla organizacion_firmantes
CREATE TABLE IF NOT EXISTS organizacion_firmantes (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  organizacion_id INT UNSIGNED NOT NULL,
  persona_id INT UNSIGNED NULL,
  cargo VARCHAR(150) NULL,
  telefono VARCHAR(30) NULL,
  orden TINYINT UNSIGNED NOT NULL DEFAULT 1,
  creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_of_organizacion FOREIGN KEY (organizacion_id) REFERENCES organizaciones(id) ON DELETE CASCADE,
  CONSTRAINT fk_of_persona FOREIGN KEY (persona_id) REFERENCES personas(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 4) Crear tabla organizacion_logos
CREATE TABLE IF NOT EXISTS organizacion_logos (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  organizacion_id INT UNSIGNED NOT NULL,
  tipo ENUM('logo1','logo2','fondo') NOT NULL DEFAULT 'logo1',
  ruta VARCHAR(255) NOT NULL,
  creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_ol_organizacion FOREIGN KEY (organizacion_id) REFERENCES organizaciones(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 5) Mostrar esquema básico
SELECT 'organizaciones updated' as info;
SELECT * FROM organizaciones LIMIT 1;
SELECT * FROM organizacion_firmantes LIMIT 1;
SELECT * FROM organizacion_logos LIMIT 1;
