<?php
require __DIR__ . '/../api/core/Config.php';
require __DIR__ . '/../api/core/Database.php';
use App\Core\Config;
use App\Core\Database;
Config::cargar(__DIR__ . '/../api/config/config.php');
$tabla = $argv[1] ?? null;
if (!$tabla) { echo "Uso: php describe_table.php <tabla>\n"; exit(1); }
$cols = Database::consultar('SHOW COLUMNS FROM ' . $tabla);
foreach ($cols as $c) {
    echo $c['Field'] . '\t' . $c['Type'] . '\t' . $c['Null'] . '\t' . $c['Key'] . '\t' . $c['Default'] . '\t' . $c['Extra'] . "\n";
}
