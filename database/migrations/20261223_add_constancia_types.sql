INSERT INTO tipos_constancia (codigo, nombre, categoria, max_firmantes) VALUES
('constancia_comercial','Constancia Comercial','comercial',2),
('constancia_personal','Constancia Personal','personal',1),
('buena_conducta','Constancia de Buena Conducta','personal',1),
('constancia_trabajo_personal','Constancia de Trabajo Personal','personal',1)
ON DUPLICATE KEY UPDATE
  nombre = VALUES(nombre),
  categoria = VALUES(categoria),
  max_firmantes = VALUES(max_firmantes),
  activo = 1;
