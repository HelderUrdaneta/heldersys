-- =====================================================================
-- HELDERSYS - Elimina los datos de prueba de 03_datos_prueba.sql
-- No toca los catalogos ni el usuario Admin (02_seed.sql).
-- =====================================================================
USE heldersys;

SET FOREIGN_KEY_CHECKS = 0;
TRUNCATE TABLE asiento_detalles;
TRUNCATE TABLE asientos;
TRUNCATE TABLE constancia_participantes;
TRUNCATE TABLE constancias;
TRUNCATE TABLE organizaciones;
TRUNCATE TABLE seguimientos_cobro;
TRUNCATE TABLE cuentas_por_cobrar;
TRUNCATE TABLE pagos;
TRUNCATE TABLE documento_venta_detalles;
TRUNCATE TABLE documentos_venta;
TRUNCATE TABLE pedido_detalles;
TRUNCATE TABLE pedidos_proveedor;
TRUNCATE TABLE compra_detalles;
TRUNCATE TABLE compras;
TRUNCATE TABLE movimientos_inventario;
TRUNCATE TABLE articulo_precios;
TRUNCATE TABLE articulo_codigos_barra;
TRUNCATE TABLE articulos;
TRUNCATE TABLE tareas;
TRUNCATE TABLE clientes;
TRUNCATE TABLE proveedores;
TRUNCATE TABLE personas;
TRUNCATE TABLE bitacora;
TRUNCATE TABLE sesiones;
SET FOREIGN_KEY_CHECKS = 1;

UPDATE correlativos SET ultimo_numero = 3984 WHERE ambito='documento_venta' AND clave='factura';
UPDATE correlativos SET ultimo_numero = 0    WHERE NOT (ambito='documento_venta' AND clave='factura');
