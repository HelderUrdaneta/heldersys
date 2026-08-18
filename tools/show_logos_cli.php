<?php
require __DIR__ . '/../api/core/Config.php';
require __DIR__ . '/../api/core/Database.php';

use App\Core\Config;
use App\Core\Database;

Config::cargar(__DIR__ . '/../api/config/config.php');

$id = $argv[1] ?? null;
if ($id === null) {
    echo "Uso: php show_logos_cli.php <organizacion_id>\n";
    exit(1);
}
$id = (int) $id;
$rows = Database::consultar('SELECT id, tipo, ruta FROM organizacion_logos WHERE organizacion_id = :id', ['id' => $id]);
if (empty($rows)) {
    echo "No se encontraron logos para la organización $id\n";
    exit(0);
}
foreach ($rows as $r) {
    echo sprintf("%d\t%s\t%s\n", $r['id'], $r['tipo'], $r['ruta']);
}
