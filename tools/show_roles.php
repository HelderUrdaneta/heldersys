<?php
require_once __DIR__ . '/../api/core/Config.php';
require_once __DIR__ . '/../api/core/Database.php';
App\Core\Config::cargar(__DIR__ . '/../api/config/config.php');
$rows = App\Core\Database::consultar('SELECT id,nombre,codigo FROM roles');
foreach ($rows as $r) {
    echo "{$r['id']}\t{$r['nombre']}\t{$r['codigo']}\n";
}
