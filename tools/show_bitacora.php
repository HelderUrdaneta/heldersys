<?php
require __DIR__ . '/../api/core/Config.php';
require __DIR__ . '/../api/core/Database.php';

use App\Core\Config;
use App\Core\Database;

Config::cargar(__DIR__ . '/../api/config/config.php');

$id = $argv[1] ?? null;
if ($id === null) { echo "Uso: php show_bitacora.php <registro_id> [tabla]\n"; exit(1); }
$tabla = $argv[2] ?? 'organizaciones';
$id = (int)$id;
$rows = Database::consultar('SELECT id, usuario_id, tabla, registro_id, accion, datos, creado_en FROM bitacora WHERE tabla = :tabla AND registro_id = :id ORDER BY creado_en DESC LIMIT 20', ['tabla'=>$tabla, 'id'=>$id]);
if (empty($rows)) { echo "No hay entradas de bitacora para $tabla id=$id\n"; exit(0); }
foreach ($rows as $r) {
    echo sprintf("%s | id=%d | user=%s | accion=%s | datos=%s\n", $r['creado_en'], $r['id'], $r['usuario_id'], $r['accion'], $r['datos']);
}
