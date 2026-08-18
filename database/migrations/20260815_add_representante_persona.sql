-- Añadir columna representante_persona_id a organizaciones para referenciar persona como representante legal
ALTER TABLE organizaciones
  ADD COLUMN representante_persona_id INT NULL AFTER representante;

-- Crear índice por si se consulta frecuentemente
CREATE INDEX idx_organizaciones_representante_persona_id ON organizaciones(representante_persona_id);

-- Nota: ejecutar con mysql.exe contra la BD de heldersys
-- c:\xampp\mysql\bin\mysql.exe -u root heldersys -e "source C:/xampp/htdocs/heldersys/database/migrations/20260815_add_representante_persona.sql"
