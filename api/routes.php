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
use App\Controllers\OrganizacionesController;
use App\Core\Router;

/** @var Router $router */

// --- Autenticacion (publica) ---
$router->post('/auth/login',  [AuthController::class, 'login']);
$router->post('/auth/logout', [AuthController::class, 'logout']);
$router->get('/auth/perfil',  [AuthController::class, 'perfil']);
$router->post('/auth/clave',  [AuthController::class, 'cambiarClave']);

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

// --- Inventario ---
$router->get('/articulos',                  [ArticulosController::class, 'listar'],      'inventario.ver');
$router->get('/articulos/alertas',          [ArticulosController::class, 'alertas'],     'inventario.ver');
$router->get('/articulos/{id}',             [ArticulosController::class, 'ver'],         'inventario.ver');
$router->post('/articulos',                 [ArticulosController::class, 'crear'],       'inventario.gestionar');
$router->put('/articulos/{id}',             [ArticulosController::class, 'actualizar'],  'inventario.gestionar');
$router->post('/articulos/{id}/ajuste',     [ArticulosController::class, 'ajustarStock'],'inventario.gestionar');
$router->delete('/articulos/{id}',          [ArticulosController::class, 'desactivar'],  'inventario.gestionar');
