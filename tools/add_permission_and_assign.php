<?php
// Usage: php tools/add_permission_and_assign.php <perm_code> <role_id1,role_id2,...>
require_once __DIR__ . '/../api/core/Config.php';
require_once __DIR__ . '/../api/core/Database.php';
App\Core\Config::cargar(__DIR__ . '/../api/config/config.php');

$perm = $argv[1] ?? null;
$rolesArg = $argv[2] ?? '1';
if (!$perm) {
    echo "Usage: php tools/add_permission_and_assign.php <perm_code> <role_id1,role_id2,...>\n";
    exit(1);
}

$roles = array_filter(array_map('trim', explode(',', $rolesArg)));

$existing = App\Core\Database::primero('SELECT id FROM permisos WHERE codigo = :c', ['c' => $perm]);
if ($existing) {
    $permId = $existing['id'];
    echo "Permiso ya existe id={$permId}\n";
} else {
    $permId = App\Core\Database::insertar('permisos', ['codigo' => $perm, 'descripcion' => 'Auto-creado por herramientas de debug']);
    echo "Permiso creado id={$permId}\n";
}

foreach ($roles as $r) {
    $check = App\Core\Database::primero('SELECT 1 FROM rol_permiso WHERE rol_id = :rid AND permiso_id = :pid', ['rid' => $r, 'pid' => $permId]);
    if ($check) {
        echo "Rol {$r} ya tiene permiso {$perm}\n";
        continue;
    }
    App\Core\Database::insertar('rol_permiso', ['rol_id' => $r, 'permiso_id' => $permId]);
    echo "Asignado permiso {$perm} al rol {$r}\n";
}
