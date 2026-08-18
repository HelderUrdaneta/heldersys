<?php
require __DIR__ . '/../api/core/Config.php';
require __DIR__ . '/../api/core/Database.php';
use App\Core\Config;
use App\Core\Database;
Config::cargar(__DIR__ . '/../api/config/config.php');
$id = $argv[1] ?? null;
if ($id === null) { echo "Uso: php show_organizacion.php <id>\n"; exit(1); }
$id = (int)$id;
$row = Database::primero('SELECT * FROM organizaciones WHERE id = :id', ['id'=>$id]);
if (!$row) { echo "No encontrada\n"; exit(0); }
echo json_encode($row, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
