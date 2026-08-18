-- =====================================================================
-- HELDERSYS - Datos de prueba (migracion de los mock de js/script.js)
-- Ejecutar despues de 01_schema.sql y 02_seed.sql
-- Sirve para inspeccionar todas las tablas en phpMyAdmin.
-- Para limpiar: ejecutar database/99_limpiar_prueba.sql
-- =====================================================================
USE heldersys;
SET @usuario = (SELECT id FROM usuarios WHERE usuario = 'Admin');
SET @hoy = NOW();

-- ---------------------------------------------------------------------
-- PERSONAS (identidad unica) -> CLIENTES
-- ---------------------------------------------------------------------
INSERT INTO personas (tipo_documento, numero_documento, nombre, telefono, correo, direccion, estado_civil) VALUES
('V','12345678','Juan Perez','+58 412-1234567','juan@ejemplo.com','El Cruce, Calle 1, Casa S/N','casado'),
('E','87654321','Maria Gonzalez','+58 414-7654321','maria@ejemplo.com','Maracaibo, Calle 2, Casa 3','soltero'),
('J','29876543','Empresa ABC, C.A.','+58 212-5555555','contacto@empresaabc.com','Caracas, Av. Libertador, Edif. ABC, Piso 5',NULL),
-- Con tildes y ñ para comprobar que la búsqueda los ignora (utf8mb4_unicode_ci).
('V','18456789','María Rodríguez Núñez','0414-9998877',NULL,'San Cristóbal, Barrio Obrero','soltero');

INSERT INTO clientes (persona_id, limite_credito, dias_credito, nivel_precio_id)
SELECT id, 0, 0, (SELECT id FROM niveles_precio WHERE codigo='detal')
FROM personas WHERE numero_documento IN ('12345678','87654321','18456789');

INSERT INTO clientes (persona_id, limite_credito, dias_credito, nivel_precio_id, notas)
SELECT id, 500.00, 30, (SELECT id FROM niveles_precio WHERE codigo='mayor'), 'Cliente corporativo a credito'
FROM personas WHERE numero_documento = '29876543';

-- ---------------------------------------------------------------------
-- PERSONAS -> PROVEEDORES
-- ---------------------------------------------------------------------
INSERT INTO personas (tipo_documento, numero_documento, nombre, telefono, direccion) VALUES
('J','12345678-1','Distribuidora ABC','0414-0000001','Centro'),
('J','12345678-2','Importadora XYZ','0414-0000002','Zona Industrial'),
('J','12345678-3','Papeleria Mayorista','0414-0000003','Av. Principal'),
('J','30111222','Servicios Rapidos C.A.','0414-0000004','Av. Bolivar');

INSERT INTO proveedores (persona_id, contacto)
SELECT id, nombre FROM personas WHERE numero_documento IN ('12345678-1','12345678-2','12345678-3','30111222');

-- ---------------------------------------------------------------------
-- ARTICULOS (departamento P = Papeleria)
-- ---------------------------------------------------------------------
SET @depto_p = (SELECT id FROM departamentos WHERE letra='P');
SET @und  = (SELECT id FROM unidades_medida WHERE codigo='UND');
SET @serv = (SELECT id FROM unidades_medida WHERE codigo='SERV');
SET @prov_papeleria = (SELECT pr.id FROM proveedores pr JOIN personas p ON p.id=pr.persona_id WHERE p.numero_documento='12345678-3');
SET @prov_servicios = (SELECT pr.id FROM proveedores pr JOIN personas p ON p.id=pr.persona_id WHERE p.numero_documento='30111222');

INSERT INTO articulos
  (tipo, codigo, departamento_id, nombre, descripcion, unidad_id, exento, tasa_iva_compra, tasa_iva_venta,
   costo_promedio, stock_actual, stock_critico, proveedor_id, maneja_stock) VALUES
('servicio','SP001',@depto_p,'Impresion B/N','Servicio de impresion blanco y negro. Laser calidad media.',@serv,0,16,16, 0.0000,   0,  0,@prov_servicios,0),
('producto','P001', @depto_p,'Boligrafo Azul','Boligrafo tinta azul, punta fina. Importado.',        @und, 0,16,16, 0.3000,  20, 30,@prov_papeleria,1),
('producto','P002', @depto_p,'Lapiz HB','Lapiz grafito HB, madera natural. Ideal para escolares.',   @und, 0,16,16, 0.2000,  85, 20,@prov_papeleria,1),
('producto','P003', @depto_p,'Resma de Papel Carta','Resma de 500 hojas tamano carta, papel blanco 75g.',@und,0,16,16,3.9000, 40, 10,@prov_papeleria,1),
('servicio','SP002',@depto_p,'Escaneo de Documentos','Servicio de escaneo digital por pagina. Entrega inmediata.',@serv,0,16,16,0.0000,0,0,@prov_servicios,0);

-- Precios por nivel
INSERT INTO articulo_precios (articulo_id, nivel_precio_id, precio, vigente_desde)
SELECT a.id, n.id, p.precio, @hoy
FROM (
  SELECT 'SP001' AS codigo,'detal' AS nivel, 0.10 AS precio UNION ALL
  SELECT 'SP001','mayor',0.08        UNION ALL SELECT 'SP001','mayor_mayor',0.07 UNION ALL
  SELECT 'P001','detal',0.50         UNION ALL SELECT 'P001','mayor',0.45        UNION ALL SELECT 'P001','mayor_mayor',0.40 UNION ALL
  SELECT 'P002','detal',0.35         UNION ALL SELECT 'P002','mayor',0.30        UNION ALL SELECT 'P002','mayor_mayor',0.25 UNION ALL
  SELECT 'P003','detal',5.00         UNION ALL SELECT 'P003','mayor',4.80        UNION ALL SELECT 'P003','mayor_mayor',4.50 UNION ALL
  SELECT 'SP002','detal',0.20        UNION ALL SELECT 'SP002','mayor',0.18       UNION ALL SELECT 'SP002','mayor_mayor',0.15
) p
JOIN articulos a ON a.codigo = p.codigo
JOIN niveles_precio n ON n.codigo = p.nivel;

-- Codigos de barra
INSERT INTO articulo_codigos_barra (articulo_id, codigo)
SELECT a.id, b.barras FROM (
  SELECT 'SP001' AS codigo,'000000000001' AS barras UNION ALL
  SELECT 'P001','1234567890123'  UNION ALL
  SELECT 'P002','9876543210987'  UNION ALL
  SELECT 'P003','1122334455667'  UNION ALL
  SELECT 'SP002','000000000002'
) b JOIN articulos a ON a.codigo = b.codigo;

-- Kardex: existencia inicial
INSERT INTO movimientos_inventario (articulo_id, fecha, tipo, origen, cantidad, costo_unitario, saldo_resultante, usuario_id, observacion)
SELECT a.id, DATE_SUB(@hoy, INTERVAL 30 DAY), 'entrada', 'inicial', a.stock_actual, a.costo_promedio, a.stock_actual, @usuario, 'Carga inicial de inventario'
FROM articulos a WHERE a.maneja_stock = 1;

-- ---------------------------------------------------------------------
-- COMPRA A PROVEEDOR (entra stock de boligrafos)
-- ---------------------------------------------------------------------
SET @moneda_usd = (SELECT id FROM monedas WHERE codigo='USD');

INSERT INTO compras (proveedor_id, numero_factura, numero_control, fecha, moneda_id, tasa_cambio,
                     subtotal, monto_exento, monto_iva, total, estado, usuario_id, observaciones)
VALUES (@prov_papeleria, '00012345', '01-00012345', DATE_SUB(CURDATE(), INTERVAL 5 DAY), @moneda_usd, 1,
        30.00, 0.00, 4.80, 34.80, 'registrada', @usuario, 'Reposicion de boligrafos');
SET @compra = LAST_INSERT_ID();

INSERT INTO compra_detalles (compra_id, articulo_id, cantidad, costo_unitario, exento, tasa_iva, monto_iva, subtotal, total)
VALUES (@compra, (SELECT id FROM articulos WHERE codigo='P001'), 100, 0.3000, 0, 16.00, 4.80, 30.00, 34.80);

INSERT INTO movimientos_inventario (articulo_id, fecha, tipo, origen, documento_id, cantidad, costo_unitario, saldo_resultante, usuario_id, observacion)
VALUES ((SELECT id FROM articulos WHERE codigo='P001'), DATE_SUB(@hoy, INTERVAL 5 DAY), 'entrada', 'compra', @compra, 100, 0.3000, 120, @usuario, 'Compra 00012345');

UPDATE articulos SET stock_actual = 120 WHERE codigo = 'P001';

-- ---------------------------------------------------------------------
-- VENTAS
-- ---------------------------------------------------------------------
SET @tipo_factura = (SELECT id FROM tipos_documento WHERE codigo='factura');
SET @tipo_nota    = (SELECT id FROM tipos_documento WHERE codigo='nota_entrega');
SET @caja_est = (SELECT id FROM cajas WHERE codigo='EST');
SET @caja_adm = (SELECT id FROM cajas WHERE codigo='ADM');
SET @nivel_detal = (SELECT id FROM niveles_precio WHERE codigo='detal');
SET @nivel_mayor = (SELECT id FROM niveles_precio WHERE codigo='mayor');
SET @cli_juan   = (SELECT c.id FROM clientes c JOIN personas p ON p.id=c.persona_id WHERE p.numero_documento='12345678');
SET @cli_maria  = (SELECT c.id FROM clientes c JOIN personas p ON p.id=c.persona_id WHERE p.numero_documento='87654321');
SET @cli_abc    = (SELECT c.id FROM clientes c JOIN personas p ON p.id=c.persona_id WHERE p.numero_documento='29876543');

-- (A) Factura de contado, pagada. Correlativo real: 003985
INSERT INTO documentos_venta (tipo_documento_id, numero, cliente_id, fecha, caja_id, usuario_id, nivel_precio_id,
                              condicion_pago, moneda_id, tasa_cambio, subtotal, monto_exento, descuento, monto_iva, total, estado)
VALUES (@tipo_factura, '003985', @cli_juan, DATE_SUB(@hoy, INTERVAL 2 DAY), @caja_est, @usuario, @nivel_detal,
        'contado', @moneda_usd, 40.000000, 15.00, 0.00, 0.00, 2.40, 17.40, 'pagado');
SET @fac1 = LAST_INSERT_ID();

INSERT INTO documento_venta_detalles (documento_id, articulo_id, descripcion, cantidad, precio_unitario, exento, tasa_iva, monto_iva, subtotal, total) VALUES
(@fac1, (SELECT id FROM articulos WHERE codigo='P001'), 'Boligrafo Azul',        10, 0.5000, 0, 16.00, 0.80,  5.00,  5.80),
(@fac1, (SELECT id FROM articulos WHERE codigo='P003'), 'Resma de Papel Carta',   2, 5.0000, 0, 16.00, 1.60, 10.00, 11.60);

INSERT INTO pagos (documento_id, forma_pago_id, moneda_id, monto, tasa_cambio, monto_base, referencia, fecha, caja_id, usuario_id)
VALUES (@fac1, (SELECT id FROM formas_pago WHERE codigo='efectivo'), @moneda_usd, 17.40, 1, 17.40, NULL, DATE_SUB(@hoy, INTERVAL 2 DAY), @caja_est, @usuario);

-- (B) Factura a credito, pendiente de cobro. Correlativo: 003986
INSERT INTO documentos_venta (tipo_documento_id, numero, cliente_id, fecha, caja_id, usuario_id, nivel_precio_id,
                              condicion_pago, moneda_id, tasa_cambio, subtotal, monto_exento, descuento, monto_iva, total, estado, observaciones)
VALUES (@tipo_factura, '003986', @cli_abc, DATE_SUB(@hoy, INTERVAL 1 DAY), @caja_adm, @usuario, @nivel_mayor,
        'credito', @moneda_usd, 40.000000, 30.00, 0.00, 0.00, 4.80, 34.80, 'emitido', 'Credito a 30 dias');
SET @fac2 = LAST_INSERT_ID();

INSERT INTO documento_venta_detalles (documento_id, articulo_id, descripcion, cantidad, precio_unitario, exento, tasa_iva, monto_iva, subtotal, total) VALUES
(@fac2, (SELECT id FROM articulos WHERE codigo='P002'), 'Lapiz HB',             20, 0.3000, 0, 16.00, 0.96,  6.00,  6.96),
(@fac2, (SELECT id FROM articulos WHERE codigo='P003'), 'Resma de Papel Carta',  5, 4.8000, 0, 16.00, 3.84, 24.00, 27.84);

INSERT INTO cuentas_por_cobrar (documento_id, cliente_id, monto_original, saldo, fecha_emision, fecha_vencimiento, estado)
VALUES (@fac2, @cli_abc, 34.80, 34.80, DATE_SUB(CURDATE(), INTERVAL 1 DAY), DATE_ADD(CURDATE(), INTERVAL 29 DAY), 'pendiente');

INSERT INTO seguimientos_cobro (cuenta_id, fecha, observacion, nuevo_plazo, usuario_id)
VALUES (LAST_INSERT_ID(), @hoy, 'Se contacto al cliente, confirma pago para fin de mes.', DATE_ADD(CURDATE(), INTERVAL 29 DAY), @usuario);

-- (C) Nota de entrega (solo servicios, no afecta stock). Correlativo: NE-000001
INSERT INTO documentos_venta (tipo_documento_id, numero, cliente_id, fecha, caja_id, usuario_id, nivel_precio_id,
                              condicion_pago, moneda_id, tasa_cambio, subtotal, monto_exento, descuento, monto_iva, total, estado)
VALUES (@tipo_nota, 'NE-000001', @cli_maria, @hoy, @caja_est, @usuario, @nivel_detal,
        'contado', @moneda_usd, 40.000000, 5.00, 0.00, 0.00, 0.80, 5.80, 'emitido');
SET @nota = LAST_INSERT_ID();

INSERT INTO documento_venta_detalles (documento_id, articulo_id, descripcion, cantidad, precio_unitario, exento, tasa_iva, monto_iva, subtotal, total)
VALUES (@nota, (SELECT id FROM articulos WHERE codigo='SP001'), 'Impresion B/N', 50, 0.1000, 0, 16.00, 0.80, 5.00, 5.80);

-- Kardex de las salidas por venta
INSERT INTO movimientos_inventario (articulo_id, fecha, tipo, origen, documento_id, cantidad, costo_unitario, saldo_resultante, usuario_id, observacion) VALUES
((SELECT id FROM articulos WHERE codigo='P001'), DATE_SUB(@hoy, INTERVAL 2 DAY), 'salida','venta',@fac1, 10, 0.3000, 110, @usuario, 'Factura 003985'),
((SELECT id FROM articulos WHERE codigo='P003'), DATE_SUB(@hoy, INTERVAL 2 DAY), 'salida','venta',@fac1,  2, 3.9000,  38, @usuario, 'Factura 003985'),
((SELECT id FROM articulos WHERE codigo='P002'), DATE_SUB(@hoy, INTERVAL 1 DAY), 'salida','venta',@fac2, 20, 0.2000,  65, @usuario, 'Factura 003986'),
((SELECT id FROM articulos WHERE codigo='P003'), DATE_SUB(@hoy, INTERVAL 1 DAY), 'salida','venta',@fac2,  5, 3.9000,  33, @usuario, 'Factura 003986');

UPDATE articulos SET stock_actual = 110 WHERE codigo='P001';
UPDATE articulos SET stock_actual =  65 WHERE codigo='P002';
UPDATE articulos SET stock_actual =  33 WHERE codigo='P003';

-- ---------------------------------------------------------------------
-- CONSTANCIA COMUNAL
-- ---------------------------------------------------------------------
INSERT INTO personas (tipo_documento, numero_documento, nombre, telefono, direccion) VALUES
('J','40123456','Consejo Comunal El Cruce','0276-3331122','El Cruce, Sector Centro'),
('V','9876543','Pedro Ramirez','0414-5551122','El Cruce, Calle 3'),
('V','11223344','Ana Rodriguez','0414-5553344','El Cruce, Calle 4');

INSERT INTO organizaciones (persona_id, tipo, parroquia, municipio, estado)
SELECT id, 'consejo_comunal', 'La Concordia', 'San Cristobal', 'Tachira'
FROM personas WHERE numero_documento = '40123456';

INSERT INTO constancias (numero_referencia, tipo_constancia_id, solicitante_id, organizacion_id, fecha_emision, contenido, estado, usuario_id)
VALUES ('CC-00001',
        (SELECT id FROM tipos_constancia WHERE codigo='residencia'),
        (SELECT id FROM personas WHERE numero_documento='12345678'),
        (SELECT o.id FROM organizaciones o JOIN personas p ON p.id=o.persona_id WHERE p.numero_documento='40123456'),
        @hoy,
        'Quienes suscriben hacen constar que el ciudadano Juan Perez, titular de la cedula V-12345678, reside en El Cruce, Calle 1, Casa S/N.',
        'emitida', @usuario);
SET @constancia = LAST_INSERT_ID();

INSERT INTO constancia_participantes (constancia_id, persona_id, rol, cargo, telefono, orden) VALUES
(@constancia, (SELECT id FROM personas WHERE numero_documento='9876543'),  'firmante', 'Vocero Principal', '0414-5551122', 1),
(@constancia, (SELECT id FROM personas WHERE numero_documento='11223344'), 'firmante', 'Vocera de Finanzas','0414-5553344', 2);

-- ---------------------------------------------------------------------
-- FINANZAS: asiento de la venta de contado
-- ---------------------------------------------------------------------
INSERT INTO asientos (fecha, tipo, descripcion, origen, documento_id, usuario_id)
VALUES (DATE_SUB(CURDATE(), INTERVAL 2 DAY), 'ingreso', 'Venta de contado factura 003985', 'venta', @fac1, @usuario);
SET @asiento = LAST_INSERT_ID();

INSERT INTO asiento_detalles (asiento_id, cuenta_id, debe, haber) VALUES
(@asiento, (SELECT id FROM cuentas_contables WHERE codigo='1.1.01'), 17.40,  0.00),
(@asiento, (SELECT id FROM cuentas_contables WHERE codigo='4.1.01'),  0.00, 15.00),
(@asiento, (SELECT id FROM cuentas_contables WHERE codigo='2.1.02'),  0.00,  2.40);

-- ---------------------------------------------------------------------
-- TAREAS
-- ---------------------------------------------------------------------
INSERT INTO tareas (nombre, descripcion, fecha_limite, estado, asignado_a, creado_por) VALUES
('Cobrar factura 003986','Contactar a Empresa ABC para el cobro del credito.', DATE_ADD(CURDATE(), INTERVAL 29 DAY), 'pendiente', @usuario, @usuario),
('Reponer boligrafos','El stock quedo cerca del nivel critico.', DATE_ADD(CURDATE(), INTERVAL 7 DAY), 'en_progreso', @usuario, @usuario);

-- ---------------------------------------------------------------------
-- CORRELATIVOS: dejarlos alineados con lo insertado
-- ---------------------------------------------------------------------
UPDATE correlativos SET ultimo_numero = 3986 WHERE ambito='documento_venta' AND clave='factura';
UPDATE correlativos SET ultimo_numero = 1    WHERE ambito='documento_venta' AND clave='nota_entrega';
UPDATE correlativos SET ultimo_numero = 1    WHERE ambito='constancia'      AND clave='comunal';
UPDATE correlativos SET ultimo_numero = 3    WHERE ambito='articulo'        AND clave='P';
UPDATE correlativos SET ultimo_numero = 2    WHERE ambito='articulo'        AND clave='SP';
