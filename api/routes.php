<?php

/**
 * routes.php
 *
 * Define las rutas de la API y asocia controladores y permisos.
 * Comentarios funcionales: revisar coincidencia de URL y métodos HTTP cuando
 * ocurren 404/405; los permisos pasados como tercer parámetro son claves para
 * errores 401/403 en tiempo de ejecución.
 */

use App\Controllers\ArticulosController;
use App\Controllers\AuthController;
use App\Controllers\BusquedaController;
use App\Controllers\CatalogosController;
use App\Controllers\ClientesController;
use App\Controllers\ComprasController;
use App\Controllers\ConstanciasController;
use App\Controllers\CuentasCobrarController;
use App\Controllers\DocumentosVentaController;
use App\Controllers\OrganizacionesController;
use App\Controllers\PedidosProveedorController;
use App\Controllers\UsuariosController;
use App\Controllers\ConfiguracionController;
use App\Controllers\FinanzasController;
use App\Controllers\ReportesController;
use App\Core\Router;

/** @var Router $router */

// --- Autenticacion (publica) ---
$router->post('/auth/login',  [AuthController::class, 'login']);
$router->post('/auth/logout', [AuthController::class, 'logout']);
$router->get('/auth/perfil',  [AuthController::class, 'perfil']);
$router->post('/auth/clave',  [AuthController::class, 'cambiarClave']);

$router->get('/usuarios/roles', [UsuariosController::class, 'roles'], 'config.gestionar');
$router->get('/usuarios', [UsuariosController::class, 'listar'], 'config.gestionar');
$router->post('/usuarios', [UsuariosController::class, 'crear'], 'config.gestionar');
$router->put('/usuarios/{id}', [UsuariosController::class, 'actualizar'], 'config.gestionar');
$router->delete('/usuarios/{id}', [UsuariosController::class, 'desactivar'], 'config.gestionar');
$router->post('/usuarios/{id}/activar', [UsuariosController::class, 'activar'], 'config.gestionar');
$router->get('/configuracion/negocio', [ConfiguracionController::class, 'ver'], 'config.gestionar');
$router->post('/configuracion/negocio', [ConfiguracionController::class, 'guardar'], 'config.gestionar');
$router->get('/finanzas/cuentas', [FinanzasController::class, 'cuentas'], 'finanzas.ver');
$router->get('/finanzas/diario', [FinanzasController::class, 'diario'], 'finanzas.ver');
$router->get('/finanzas/mayor', [FinanzasController::class, 'mayor'], 'finanzas.ver');
$router->post('/finanzas/asientos', [FinanzasController::class, 'crear'], 'finanzas.gestionar');
$router->put('/finanzas/asientos/{id}', [FinanzasController::class, 'actualizar'], 'finanzas.gestionar');
$router->post('/finanzas/asientos/{id}/anular', [FinanzasController::class, 'anular'], 'finanzas.gestionar');
$router->post('/finanzas/sincronizar', [FinanzasController::class, 'sincronizar'], 'finanzas.gestionar');
$router->get('/reportes', [ReportesController::class, 'listar'], 'reportes.ver');
$router->get('/reportes/resumen', [ReportesController::class, 'resumen'], 'reportes.ver');

// --- Catalogos ---
$router->get('/catalogos',  [CatalogosController::class, 'todos']);
$router->get('/tasas',      [CatalogosController::class, 'tasas']);
$router->post('/tasas',     [CatalogosController::class, 'guardarTasas'], 'config.gestionar');

// --- Busqueda unificada (nombre, cedula o RIF) ---
$router->get('/buscar', [BusquedaController::class, 'buscar']);

// --- Clientes ---
$router->get('/clientes',                        [ClientesController::class, 'listar'],      'clientes.ver');
$router->get('/clientes/documento/{tipo}/{numero}', [ClientesController::class, 'porDocumento'], 'clientes.ver');
$router->get('/clientes/{id}',                   [ClientesController::class, 'ver'],         'clientes.ver');
$router->post('/clientes',                       [ClientesController::class, 'crear'],       'clientes.gestionar');
$router->put('/clientes/{id}',                   [ClientesController::class, 'actualizar'],  'clientes.gestionar');
$router->delete('/clientes/{id}',                [ClientesController::class, 'desactivar'],  'clientes.gestionar');

// --- Proveedores (crear desde UI) ---
$router->post('/proveedores',                    [\App\Controllers\ProveedoresController::class, 'crear'], 'proveedores.gestionar');
$router->get('/proveedores',                     [\App\Controllers\ProveedoresController::class, 'listar'], 'proveedores.ver');

// Organizaciones (consejos comunales / empresas) — usadas en constancias y configuración
$router->post('/organizaciones',                 [OrganizacionesController::class, 'crear'], 'config.gestionar');
$router->put('/organizaciones/{id}',             [OrganizacionesController::class, 'actualizar'], 'config.gestionar');
$router->get('/organizaciones',                  [OrganizacionesController::class, 'listar']);
$router->get('/organizaciones/{id}',             [OrganizacionesController::class, 'ver']);
$router->get('/organizaciones/{id}/firmantes',   [OrganizacionesController::class, 'firmantesList']);
$router->put('/organizaciones/{id}/firmantes',   [OrganizacionesController::class, 'firmantesReplace'], 'config.gestionar');
$router->get('/organizaciones/{id}/logos',       [OrganizacionesController::class, 'logosList']);
$router->put('/organizaciones/{id}/logos',       [OrganizacionesController::class, 'logosReplace'], 'config.gestionar');
// Upload logo (multipart)
$router->post('/organizaciones/{id}/upload-logo', [OrganizacionesController::class, 'uploadLogo'], 'config.gestionar');
// Debug endpoint to check relaciones entre organizaciones/personas/direcciones
$router->get('/organizaciones/{id}/debug', [OrganizacionesController::class, 'debugRelations'], 'config.gestionar');
$router->delete('/organizaciones/{id}',          [OrganizacionesController::class, 'desactivar'], 'config.gestionar');

// --- Emision de constancias ---
$router->post('/constancias', [ConstanciasController::class, 'crear'], 'constancias.emitir');
$router->get('/constancias', [ConstanciasController::class, 'listar'], 'constancias.ver');
$router->get('/constancias/{id}', [ConstanciasController::class, 'ver'], 'constancias.ver');
$router->put('/constancias/{id}', [ConstanciasController::class, 'actualizar'], 'constancias.emitir');

// --- Notas de entrega y presupuestos ---
$router->post('/documentos-venta', [DocumentosVentaController::class, 'crear'], 'ventas.crear');
$router->get('/documentos-venta', [DocumentosVentaController::class, 'listar'], 'ventas.ver');
$router->get('/documentos-venta/{id}', [DocumentosVentaController::class, 'ver'], 'ventas.ver');
$router->post('/documentos-venta/{id}/abonos', [DocumentosVentaController::class, 'abonar'], 'ventas.cobrar');

// --- Cuentas por cobrar ---
$router->get('/cuentas-por-cobrar', [CuentasCobrarController::class, 'listar'], 'cxc.ver');
$router->get('/cuentas-por-cobrar/{id}', [DocumentosVentaController::class, 'verCobro'], 'cxc.ver');
$router->post('/cuentas-por-cobrar/{id}/abonos', [DocumentosVentaController::class, 'abonar'], 'cxc.gestionar');
$router->get('/cuentas-por-cobrar/{id}/seguimientos', [CuentasCobrarController::class, 'seguimientos'], 'cxc.ver');
$router->post('/cuentas-por-cobrar/{id}/seguimientos', [CuentasCobrarController::class, 'crearSeguimiento'], 'cxc.gestionar');

// --- Inventario ---
$router->post('/pedidos-proveedor',          [PedidosProveedorController::class, 'crear'], 'inventario.gestionar');
$router->get('/pedidos-proveedor/{id}',      [PedidosProveedorController::class, 'ver'],   'inventario.ver');
$router->post('/compras',                   [ComprasController::class, 'crear'],           'inventario.gestionar');
$router->get('/articulos',                  [ArticulosController::class, 'listar'],      'inventario.ver');
$router->get('/articulos/alertas',          [ArticulosController::class, 'alertas'],     'inventario.ver');
$router->get('/articulos/{id}',             [ArticulosController::class, 'ver'],         'inventario.ver');
$router->post('/articulos',                 [ArticulosController::class, 'crear'],       'inventario.gestionar');
$router->put('/articulos/{id}',             [ArticulosController::class, 'actualizar'],  'inventario.gestionar');
$router->post('/articulos/{id}',            [ArticulosController::class, 'actualizar'],  'inventario.gestionar');
$router->post('/articulos/{id}/ajuste',     [ArticulosController::class, 'ajustarStock'],'inventario.gestionar');
$router->delete('/articulos/{id}',          [ArticulosController::class, 'desactivar'],  'inventario.gestionar');
