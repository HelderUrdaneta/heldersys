<?php

declare(strict_types=1);

use App\Core\ApiException;
use App\Core\Auth;
use App\Core\Config;
use App\Core\Request;
use App\Core\Response;
use App\Core\Router;

// Autoload PSR-4 minimo (App\ -> api/)
spl_autoload_register(static function (string $clase): void {
    if (!str_starts_with($clase, 'App\\')) {
        return;
    }

    $relativa = str_replace('\\', '/', substr($clase, 4));
    $mapa = ['Core' => 'core', 'Controllers' => 'controllers'];
    [$carpeta, $archivo] = array_pad(explode('/', $relativa, 2), 2, null);

    if ($archivo === null || !isset($mapa[$carpeta])) {
        return;
    }

    $ruta = __DIR__ . '/' . $mapa[$carpeta] . '/' . $archivo . '.php';
    if (is_file($ruta)) {
        require_once $ruta;
    }
});

Config::cargar(__DIR__ . '/config/config.php');
date_default_timezone_set((string) Config::get('app.zona_horaria', 'UTC'));

// CORS restringido a origenes conocidos.
$origen = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origen !== '' && in_array($origen, (array) Config::get('app.cors_origenes', []), true)) {
    header('Access-Control-Allow-Origin: ' . $origen);
    header('Access-Control-Allow-Credentials: true');
}
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');
header('X-Content-Type-Options: nosniff');

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

$request = new Request();

try {
    Auth::autenticar($request);

    $router = new Router();
    require __DIR__ . '/routes.php';
    $router->despachar($request);
} catch (ApiException $e) {
    Response::error($e->getMessage(), $e->getCode() ?: 400, $e->errores());
} catch (Throwable $e) {
    error_log((string) $e);
    $debug = (bool) Config::get('app.debug', false);
    Response::error($debug ? $e->getMessage() : 'Error interno del servidor.', 500);
}
