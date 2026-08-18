<?php
require __DIR__ . '/../api/core/Config.php';
require __DIR__ . '/../api/core/Database.php';
use App\Core\Config;
use App\Core\Database;
Config::cargar(__DIR__ . '/../api/config/config.php');
$id = 10;
Database::actualizar('organizaciones', ['parroquia'=>'PARRO_TEST_DIRECT','municipio'=>'MUN_DIRECT'], 'id = :id', ['id'=>$id]);
$row = Database::primero('SELECT * FROM organizaciones WHERE id = :id', ['id'=>$id]);
echo json_encode($row, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
