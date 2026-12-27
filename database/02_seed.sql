-- =====================================================================
-- HELDERSYS - Datos iniciales (catalogos y usuario administrador)
-- Ejecutar despues de 01_schema.sql
-- =====================================================================
USE heldersys;

-- ---------- Negocio ----------
INSERT INTO negocio (id, rif, nombre, representante, direccion, telefono, correo)
VALUES (1, 'J-000000000', 'Helder''s', 'Representante Legal', 'Direccion del negocio', '0000-0000000', 'contacto@helders.com');

-- ---------- Monedas ----------
INSERT INTO monedas (codigo, nombre, simbolo, es_base, activa) VALUES
('USD', 'Dolar estadounidense', '$',   1, 1),
('VES', 'Bolivar',              'Bs.', 0, 1),
('COP', 'Peso colombiano',      'COP$',0, 1);

INSERT INTO tasas_cambio (moneda_id, tasa, vigente_desde) VALUES
((SELECT id FROM monedas WHERE codigo='USD'),    1.000000, NOW()),
((SELECT id FROM monedas WHERE codigo='VES'),   40.000000, NOW()),
((SELECT id FROM monedas WHERE codigo='COP'), 4000.000000, NOW());

-- ---------- Roles ----------
INSERT INTO roles (codigo, nombre, descripcion) VALUES
('administrador', 'Administrador', 'Acceso total al sistema'),
('vendedor',      'Vendedor',      'Ventas, clientes y constancias'),
('cajero',        'Cajero',        'Cobros y cierre de caja'),
('consulta',      'Consulta',      'Solo lectura');

-- ---------- Permisos ----------
INSERT INTO permisos (codigo, modulo, descripcion) VALUES
('inventario.ver','inventario','Ver inventario'),
('inventario.gestionar','inventario','Crear/editar articulos, compras y pedidos'),
('ventas.ver','ventas','Consultar documentos de venta'),
('ventas.crear','ventas','Crear notas, presupuestos y facturas'),
('ventas.cobrar','ventas','Procesar pagos y asignar correlativo'),
('ventas.anular','ventas','Anular documentos'),
('clientes.ver','clientes','Ver clientes'),
('clientes.gestionar','clientes','Crear y editar clientes'),
('constancias.ver','constancias','Ver constancias'),
('constancias.emitir','constancias','Emitir constancias'),
('cxc.ver','cobros','Ver cuentas por cobrar'),
('cxc.gestionar','cobros','Registrar seguimientos y abonos'),
('finanzas.ver','finanzas','Ver libro mayor'),
('finanzas.gestionar','finanzas','Registrar asientos'),
('reportes.ver','reportes','Ver reportes'),
('config.gestionar','configuracion','Datos del negocio, usuarios, monedas'),
('tareas.ver','tareas','Ver tareas'),
('tareas.gestionar','tareas','Crear y asignar tareas');

-- Administrador: todos los permisos
INSERT INTO rol_permiso (rol_id, permiso_id)
SELECT (SELECT id FROM roles WHERE codigo='administrador'), id FROM permisos;

-- Vendedor
INSERT INTO rol_permiso (rol_id, permiso_id)
SELECT (SELECT id FROM roles WHERE codigo='vendedor'), id FROM permisos
WHERE codigo IN ('ventas.ver','ventas.crear','clientes.ver','clientes.gestionar',
                 'constancias.ver','constancias.emitir','tareas.ver');

-- Cajero
INSERT INTO rol_permiso (rol_id, permiso_id)
SELECT (SELECT id FROM roles WHERE codigo='cajero'), id FROM permisos
WHERE codigo IN ('ventas.ver','ventas.crear','ventas.cobrar','clientes.ver','tareas.ver');

-- Consulta
INSERT INTO rol_permiso (rol_id, permiso_id)
SELECT (SELECT id FROM roles WHERE codigo='consulta'), id FROM permisos
WHERE codigo LIKE '%.ver';

-- ---------- Usuario administrador ----------
-- Contrasena inicial: Admin123  (CAMBIAR EN EL PRIMER INGRESO)
INSERT INTO usuarios (usuario, nombre_completo, correo, password_hash, rol_id, activo)
VALUES ('Admin', 'Administrador del Sistema', 'admin@helders.com',
        '$2y$10$UUHht1x1wqPg8HdVXbZ3z.wgCjuLlRdcCNySHCeoUnwbRaTBNNvOW',
        (SELECT id FROM roles WHERE codigo='administrador'), 1);

-- ---------- Departamentos ----------
INSERT INTO departamentos (letra, nombre) VALUES
('P','Papeleria'), ('D','Deportes'), ('J','Jugueteria'), ('M','Maquillaje'),
('E','Electronica'), ('R','Ropa'), ('C','Confiteria'), ('O','Otros');

-- ---------- Unidades ----------
INSERT INTO unidades_medida (codigo, nombre) VALUES
('UND','Unidad'), ('CAJA','Caja'), ('RESMA','Resma'), ('PAQ','Paquete'),
('KG','Kilogramo'), ('LT','Litro'), ('MT','Metro'), ('SERV','Servicio');

-- ---------- Niveles de precio ----------
INSERT INTO niveles_precio (codigo, nombre, orden) VALUES
('detal','Detal',1), ('mayor','Mayor',2), ('mayor_mayor','Mayor-Mayor',3);

-- ---------- Cajas ----------
INSERT INTO cajas (codigo, nombre) VALUES
('EST','Estacion de Trabajo'), ('ADM','Caja Administrativa');

-- ---------- Tipos de documento ----------
INSERT INTO tipos_documento (codigo, nombre, afecta_stock, numeracion_al_pagar) VALUES
('factura','Factura',1,1),
('nota_entrega','Nota de Entrega',1,0),
('presupuesto','Presupuesto',0,0);

-- ---------- Formas de pago ----------
INSERT INTO formas_pago (codigo, nombre, requiere_referencia) VALUES
('efectivo','Efectivo',0),
('debito','Tarjeta de Debito',1),
('credito','Tarjeta de Credito',1),
('pago_movil','Pago Movil',1),
('transferencia','Transferencia Bancaria',1);

-- ---------- Correlativos ----------
-- Factura arranca en 003984 para que la proxima sea 003985.
INSERT INTO correlativos (ambito, clave, prefijo, longitud, ultimo_numero) VALUES
('documento_venta','factura','',6,3984),
('documento_venta','nota_entrega','NE-',6,0),
('documento_venta','presupuesto','PR-',6,0),
('constancia','comunal','CC-',5,0),
('constancia','comercial','CM-',5,0),
('constancia','personal','CP-',5,0),
('pedido_proveedor','pedido','PD-',6,0);

-- Correlativo de codigo de articulo: uno por departamento (producto y servicio).
INSERT INTO correlativos (ambito, clave, prefijo, longitud, ultimo_numero)
SELECT 'articulo', letra, letra, 3, 0 FROM departamentos;
INSERT INTO correlativos (ambito, clave, prefijo, longitud, ultimo_numero)
SELECT 'articulo', CONCAT('S', letra), CONCAT('S', letra), 3, 0 FROM departamentos;

-- ---------- Tipos de constancia ----------
INSERT INTO tipos_constancia (codigo, nombre, categoria, max_firmantes) VALUES
('residencia','Constancia de Residencia','comunal',5),
('solteria','Constancia de Solteria','comunal',5),
('concubinato','Constancia de Concubinato','comunal',5),
('aval_propiedad','Aval de Propiedad','comunal',5),
('libre','Constancia Libre','comunal',5),
('constancia_comercial','Constancia Comercial','comercial',2),
('referencia_comercial','Referencia Comercial','comercial',2),
('constancia_trabajo','Constancia de Trabajo','comercial',2),
('constancia_personal','Constancia Personal','personal',1),
('buena_conducta','Constancia de Buena Conducta','personal',1),
('constancia_trabajo_personal','Constancia de Trabajo Personal','personal',1),
('referencia_personal','Referencia Personal','personal',1);

-- ---------- Cuentas contables base ----------
INSERT INTO cuentas_contables (codigo, nombre, tipo) VALUES
('1.1.01','Caja','activo'),
('1.1.02','Banco','activo'),
('1.1.03','Cuentas por Cobrar','activo'),
('1.1.04','Inventario','activo'),
('1.1.05','IVA crédito fiscal','activo'),
('2.1.01','Cuentas por Pagar','pasivo'),
('2.1.02','IVA por Pagar','pasivo'),
('3.1.01','Capital','patrimonio'),
('4.1.01','Ingresos por Ventas','ingreso'),
('4.1.02','Ingresos por Servicios','ingreso'),
('5.1.01','Costo de Ventas','egreso'),
('5.2.01','Gastos Operativos','egreso');

-- ---------- Parametros ----------
INSERT INTO parametros (clave, valor, descripcion, tipo_dato) VALUES
 ('contabilidad_automatica','1','Contabilizar ventas, compras y cobros en USD','booleano'),
('iva_general','16.00','Alicuota general de IVA (%)','decimal'),
('constancia_pie','Realizado en Helder''s','Pie de pagina de constancias','texto'),
('constancia_qr_url','','URL base codificada en el QR de constancias','texto'),
('sesion_duracion_min','480','Duracion de sesion en minutos','entero'),
('stock_alerta_activa','1','Mostrar alertas de inventario critico','booleano');
