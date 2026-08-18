<?php
require_once __DIR__ . '/../api/core/Config.php';
require_once __DIR__ . '/../api/core/Database.php';
App\Core\Config::cargar(__DIR__ . '/../api/config/config.php');

$permCode = $argv[1] ?? 'proveedores.ver';
echo "Buscando permiso: $permCode\n";

$perm = App\Core\Database::primero('SELECT id,codigo,descripcion FROM permisos WHERE codigo = :c', ['c' => $permCode]);
if (!$perm) {
    echo "Permiso no encontrado: $permCode\n";
    exit(0);
}
echo "Permiso id={$perm['id']} codigo={$perm['codigo']} desc=" . ($perm['descripcion'] ?? '') . "\n\n";

$roles = App\Core\Database::consultar('SELECT r.id, r.nombre FROM roles r JOIN rol_permiso rp ON rp.rol_id = r.id WHERE rp.permiso_id = :pid', ['pid' => $perm['id']]);
if (empty($roles)) {
    echo "Ningun rol tiene este permiso.\n";
    exit(0);
}

echo "Roles con este permiso:\n";
foreach ($roles as $r) {
    echo " - [{$r['id']}] {$r['nombre']}\n";
}

echo "\nUsuarios en roles con permiso:\n";
$roleIds = array_column($roles, 'id');
$placeholders = implode(',', array_fill(0, count($roleIds), '?'));
$sql = "SELECT u.id,u.usuario,u.nombre_completo,u.rol_id FROM usuarios u WHERE u.rol_id IN ($placeholders)";
$rows = App\Core\Database::consultar($sql, $roleIds);
if (empty($rows)) {
    echo "  (ningun usuario encontrado)\n";
} else {
    foreach ($rows as $u) {
        echo " - [{$u['id']}] {$u['usuario']} ({$u['nombre_completo']}) rol_id={$u['rol_id']}\n";
    }
}

echo "\nSi tu usuario no aparece, necesitas asignarle uno de los roles listados o insertar el permiso en el rol actual.\n";
