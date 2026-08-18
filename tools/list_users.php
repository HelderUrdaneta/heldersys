<?php
require __DIR__ . '/../api/core/Config.php';
require __DIR__ . '/../api/core/Database.php';
use App\Core\Config;
use App\Core\Database;
Config::cargar(__DIR__ . '/../api/config/config.php');
$rows = Database::consultar('SELECT id, usuario FROM usuarios LIMIT 10');
echo json_encode($rows, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
