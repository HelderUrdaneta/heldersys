-- Género opcional para adaptar la redacción de constancias según la persona.
ALTER TABLE personas
  ADD COLUMN genero ENUM('femenino','masculino') NULL AFTER estado_civil;

CREATE OR REPLACE VIEW v_clientes AS
SELECT c.id, c.persona_id, p.tipo_documento, p.numero_documento,
       CONCAT(p.tipo_documento, '-', p.numero_documento) AS documento,
       p.nombre, p.telefono, p.correo, p.direccion, p.estado_civil, p.genero,
       c.limite_credito, c.dias_credito, c.nivel_precio_id, c.notas, c.activo
FROM clientes c
JOIN personas p ON p.id = c.persona_id;
