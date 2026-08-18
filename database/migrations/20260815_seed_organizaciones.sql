-- Seed: insertar 3 consejos comunales y 3 empresas con representantes, firmantes, direcciones y logos
START TRANSACTION;

-- CONSEJO 1
INSERT INTO personas (tipo_documento, numero_documento, nombre, telefono, correo, direccion) VALUES
('C','10000001-1','Consejo Comunal Buenavista','0414-5551111','buenavista@consejo.local','Av. Principal #10');
SET @p1 = LAST_INSERT_ID();
INSERT INTO personas (tipo_documento, numero_documento, nombre, telefono, correo, direccion) VALUES
('V','10000001','Juan Pérez','0414-1234567','juan.perez@example.com','Calle Los Olivos #5');
SET @rep1 = LAST_INSERT_ID();
INSERT INTO organizaciones (persona_id, tipo, parroquia, municipio, estado, representante, representante_persona_id, observaciones, activo) VALUES
(@p1,'consejo_comunal','Parroquia Buenavista','Municipio Central','Estado Miranda','Juan Pérez',@rep1,'Consejo activo desde 2005',1);
SET @org1 = LAST_INSERT_ID();
INSERT INTO direcciones (persona_id, organizacion_id, calle, parroquia, municipio, estado, activo, creado_en) VALUES
(@p1,@org1,'Av. Principal #10','Parroquia Buenavista','Municipio Central','Estado Miranda',1,NOW());
INSERT INTO organizacion_firmantes (organizacion_id, persona_id, cargo, telefono, orden) VALUES
(@org1,@rep1,'Presidente','0414-1234567',1);
INSERT INTO organizacion_logos (organizacion_id, tipo, ruta) VALUES
(@org1,'logo1', CONCAT('/heldersys/uploads/organizaciones/', @org1, '/buenavista_logo1.png'));

-- CONSEJO 2
INSERT INTO personas (tipo_documento, numero_documento, nombre, telefono, correo, direccion) VALUES
('C','10000002-2','Consejo Comunal La Esperanza','0414-5552222','laesperanza@consejo.local','Calle Comercio #22');
SET @p2 = LAST_INSERT_ID();
INSERT INTO personas (tipo_documento, numero_documento, nombre, telefono, correo, direccion) VALUES
('V','10000002','María Gómez','0414-2233445','maria.gomez@example.com','Av. Las Flores #12');
SET @rep2 = LAST_INSERT_ID();
INSERT INTO organizaciones (persona_id, tipo, parroquia, municipio, estado, representante, representante_persona_id, observaciones, activo) VALUES
(@p2,'consejo_comunal','Parroquia La Esperanza','Municipio Norte','Estado Carabobo','María Gómez',@rep2,'Consejo con proyectos comunitarios',1);
SET @org2 = LAST_INSERT_ID();
INSERT INTO direcciones (persona_id, organizacion_id, calle, parroquia, municipio, estado, activo, creado_en) VALUES
(@p2,@org2,'Calle Comercio #22','Parroquia La Esperanza','Municipio Norte','Estado Carabobo',1,NOW());
INSERT INTO organizacion_firmantes (organizacion_id, persona_id, cargo, telefono, orden) VALUES
(@org2,@rep2,'Coordinadora','0414-2233445',1);
INSERT INTO organizacion_logos (organizacion_id, tipo, ruta) VALUES
(@org2,'logo1', CONCAT('/heldersys/uploads/organizaciones/', @org2, '/esperanza_logo1.png'));

-- CONSEJO 3
INSERT INTO personas (tipo_documento, numero_documento, nombre, telefono, correo, direccion) VALUES
('C','10000003-3','Consejo Comunal San Martín','0414-5553333','sanmartin@consejo.local','Plaza Central #3');
SET @p3 = LAST_INSERT_ID();
INSERT INTO personas (tipo_documento, numero_documento, nombre, telefono, correo, direccion) VALUES
('V','10000003','Luis Fernández','0414-3344556','luis.fernandez@example.com','Calle 8 #45');
SET @rep3 = LAST_INSERT_ID();
INSERT INTO organizaciones (persona_id, tipo, parroquia, municipio, estado, representante, representante_persona_id, observaciones, activo) VALUES
(@p3,'consejo_comunal','Parroquia San Martín','Municipio Sur','Estado Zulia','Luis Fernández',@rep3,'Consejo con iniciativa agrícola',1);
SET @org3 = LAST_INSERT_ID();
INSERT INTO direcciones (persona_id, organizacion_id, calle, parroquia, municipio, estado, activo, creado_en) VALUES
(@p3,@org3,'Plaza Central #3','Parroquia San Martín','Municipio Sur','Estado Zulia',1,NOW());
INSERT INTO organizacion_firmantes (organizacion_id, persona_id, cargo, telefono, orden) VALUES
(@org3,@rep3,'Secretario','0414-3344556',1);
INSERT INTO organizacion_logos (organizacion_id, tipo, ruta) VALUES
(@org3,'logo1', CONCAT('/heldersys/uploads/organizaciones/', @org3, '/sanmartin_logo1.png'));

-- EMPRESA 1
INSERT INTO personas (tipo_documento, numero_documento, nombre, telefono, correo, direccion) VALUES
('J','20000001-1','Comercial Los Andes C.A.','0251-5554444','contacto@losandes.com','Av. Comercio #101');
SET @p4 = LAST_INSERT_ID();
INSERT INTO personas (tipo_documento, numero_documento, nombre, telefono, correo, direccion) VALUES
('V','20000001','Carlos Ruiz','0414-4455667','c.ruiz@losandes.com','Urb. Los Robles #7');
SET @rep4 = LAST_INSERT_ID();
INSERT INTO organizaciones (persona_id, tipo, parroquia, municipio, estado, representante, representante_persona_id, observaciones, activo) VALUES
(@p4,'empresa','Parroquia Industrial','Municipio Oeste','Estado Lara','Carlos Ruiz',@rep4,'Distribuidora mayorista',1);
SET @org4 = LAST_INSERT_ID();
INSERT INTO direcciones (persona_id, organizacion_id, calle, parroquia, municipio, estado, activo, creado_en) VALUES
(@p4,@org4,'Av. Comercio #101','Parroquia Industrial','Municipio Oeste','Estado Lara',1,NOW());
INSERT INTO organizacion_firmantes (organizacion_id, persona_id, cargo, telefono, orden) VALUES
(@org4,@rep4,'Gerente General','0414-4455667',1);
INSERT INTO organizacion_logos (organizacion_id, tipo, ruta) VALUES
(@org4,'logo1', CONCAT('/heldersys/uploads/organizaciones/', @org4, '/losandes_logo1.png'));

-- EMPRESA 2
INSERT INTO personas (tipo_documento, numero_documento, nombre, telefono, correo, direccion) VALUES
('J','20000002-2','Tecnologías Aurora C.A.','0254-5553333','info@aurora-tech.com','Calle Tecnología #50');
SET @p5 = LAST_INSERT_ID();
INSERT INTO personas (tipo_documento, numero_documento, nombre, telefono, correo, direccion) VALUES
('V','20000002','Ana Morales','0414-5566778','ana.morales@aurora-tech.com','Av. Innovación #12');
SET @rep5 = LAST_INSERT_ID();
INSERT INTO organizaciones (persona_id, tipo, parroquia, municipio, estado, representante, representante_persona_id, observaciones, activo) VALUES
(@p5,'empresa','Parroquia Tecnológica','Municipio Centro','Estado Carabobo','Ana Morales',@rep5,'Servicios de TI y consultoría',1);
SET @org5 = LAST_INSERT_ID();
INSERT INTO direcciones (persona_id, organizacion_id, calle, parroquia, municipio, estado, activo, creado_en) VALUES
(@p5,@org5,'Calle Tecnología #50','Parroquia Tecnológica','Municipio Centro','Estado Carabobo',1,NOW());
INSERT INTO organizacion_firmantes (organizacion_id, persona_id, cargo, telefono, orden) VALUES
(@org5,@rep5,'Directora Ejecutiva','0414-5566778',1);
INSERT INTO organizacion_logos (organizacion_id, tipo, ruta) VALUES
(@org5,'logo1', CONCAT('/heldersys/uploads/organizaciones/', @org5, '/aurora_logo1.png'));

-- EMPRESA 3
INSERT INTO personas (tipo_documento, numero_documento, nombre, telefono, correo, direccion) VALUES
('J','20000003-3','Alimentos del Valle C.A.','0255-6662222','ventas@alimentosvalle.com','Av. Agro #7');
SET @p6 = LAST_INSERT_ID();
INSERT INTO personas (tipo_documento, numero_documento, nombre, telefono, correo, direccion) VALUES
('V','20000003','Diego Castillo','0414-6677889','diego.castillo@alimentosvalle.com','Camino Real #33');
SET @rep6 = LAST_INSERT_ID();
INSERT INTO organizaciones (persona_id, tipo, parroquia, municipio, estado, representante, representante_persona_id, observaciones, activo) VALUES
(@p6,'empresa','Parroquia Agro','Municipio Campo','Estado Portuguesa','Diego Castillo',@rep6,'Procesadora de alimentos',1);
SET @org6 = LAST_INSERT_ID();
INSERT INTO direcciones (persona_id, organizacion_id, calle, parroquia, municipio, estado, activo, creado_en) VALUES
(@p6,@org6,'Av. Agro #7','Parroquia Agro','Municipio Campo','Estado Portuguesa',1,NOW());
INSERT INTO organizacion_firmantes (organizacion_id, persona_id, cargo, telefono, orden) VALUES
(@org6,@rep6,'Director','0414-6677889',1);
INSERT INTO organizacion_logos (organizacion_id, tipo, ruta) VALUES
(@org6,'logo1', CONCAT('/heldersys/uploads/organizaciones/', @org6, '/valle_logo1.png'));

COMMIT;

-- Nota: algunos servidores MySQL no permiten la concatenación con '||'; si causa error, reemplace las rutas manualmente a partir del id generado o actualice tras la inserción.
