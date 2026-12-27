<?php

namespace App\Core {
    final class RespuestaUsuariosPrueba extends \RuntimeException
    {
        public function __construct(public mixed $datos) { parent::__construct(); }
    }
    final class Response
    {
        public static function creado(mixed $datos, string $mensaje = ''): void { throw new RespuestaUsuariosPrueba($datos); }
        public static function ok(mixed $datos, string $mensaje = ''): void { throw new RespuestaUsuariosPrueba($datos); }
    }
}
namespace {
    use App\Core\ApiException;
    use App\Core\Auth;
    use App\Core\Config;
    use App\Core\Request;
    use App\Core\RespuestaUsuariosPrueba;

    $raiz = dirname(__DIR__);
    spl_autoload_register(static function(string $clase) use ($raiz): void {
        $partes = explode('\\', $clase);
        if ($partes[0] !== 'App') return;
        require_once $raiz . DIRECTORY_SEPARATOR . 'api' . DIRECTORY_SEPARATOR
            . ($partes[1] === 'Core' ? 'core' : 'controllers') . DIRECTORY_SEPARATOR . $partes[2] . '.php';
    });
    function comprobar(bool $condicion, string $mensaje): void { if (!$condicion) throw new \RuntimeException($mensaje); }
    function peticion(string $metodo, string $ruta, array $cuerpo = []): mixed
    {
        static $router;
        if ($router === null) {
            $router = new \App\Core\Router();
            require dirname(__DIR__) . DIRECTORY_SEPARATOR . 'api' . DIRECTORY_SEPARATOR . 'routes.php';
        }
        $_SERVER['CONTENT_TYPE'] = ''; $_SERVER['REQUEST_METHOD'] = $metodo;
        $_SERVER['REQUEST_URI'] = $ruta; $_SERVER['SCRIPT_NAME'] = '/index.php'; $_POST = $cuerpo; $_GET = [];
        try { $router->despachar(new Request()); }
        catch (RespuestaUsuariosPrueba $respuesta) { return $respuesta->datos; }
        throw new \RuntimeException('La ruta no devolvió respuesta.');
    }
    function rechazar(callable $accion, int $codigo): void
    {
        try { $accion(); }
        catch (ApiException $error) { comprobar($error->getCode() === $codigo, $error->getMessage()); return; }
        throw new \RuntimeException('No se rechazó una petición inválida.');
    }
    $cfg = require $raiz . DIRECTORY_SEPARATOR . 'api' . DIRECTORY_SEPARATOR . 'config' . DIRECTORY_SEPARATOR . 'config.php';
    $db = $cfg['db']; $nombre = 'heldersys_test_usuarios_' . bin2hex(random_bytes(6));
    $pdo = new \PDO(sprintf('mysql:host=%s;port=%d;charset=%s', $db['host'], $db['port'], $db['charset']),
        $db['user'], $db['password'], [\PDO::ATTR_ERRMODE => \PDO::ERRMODE_EXCEPTION, \PDO::MYSQL_ATTR_MULTI_STATEMENTS => true]);
    $creada = false;
    try {
        $pdo->exec("CREATE DATABASE `$nombre` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
        $creada = true; $pdo->exec("USE `$nombre`");
        $schema = file_get_contents($raiz . DIRECTORY_SEPARATOR . 'database' . DIRECTORY_SEPARATOR . '01_schema.sql');
        $schema = preg_replace('/DROP DATABASE IF EXISTS heldersys;\s*CREATE DATABASE heldersys\s+DEFAULT CHARACTER SET utf8mb4\s+DEFAULT COLLATE utf8mb4_unicode_ci;\s*USE heldersys;/i', '', $schema, 1, $n);
        comprobar($n === 1, 'No se pudo aislar el esquema.');
        $pdo->exec($schema);
        $seed = file_get_contents($raiz . DIRECTORY_SEPARATOR . 'database' . DIRECTORY_SEPARATOR . '02_seed.sql');
        $seed = preg_replace('/^USE heldersys;\s*$/mi', '', $seed, 1, $n);
        comprobar($n === 1, 'No se pudo aislar la carga inicial.');
        $pdo->exec($seed);
        $cfg['db']['database'] = $nombre;
        (new \ReflectionProperty(Config::class, 'valores'))->setValue(null, $cfg);
        $auth = new \ReflectionProperty(Auth::class, 'usuario');
        $auth->setValue(null, ['id' => 1, 'rol' => 'administrador', 'permisos' => ['config.gestionar']]);
        $roles = peticion('GET', '/usuarios/roles');
        comprobar(count($roles) === 4, 'No se recuperaron los perfiles.');
        $clave = bin2hex(random_bytes(16));
        $creados = [];
        foreach ($roles as $rol) {
            $datos = ['usuario' => 'prueba_' . $rol['codigo'], 'nombre_completo' => 'Prueba ' . $rol['nombre'],
                'correo' => $rol['codigo'] . '@example.test', 'rol' => $rol['codigo'], 'activo' => 1, 'clave' => $clave];
            $creados[$rol['codigo']] = peticion('POST', '/usuarios', $datos);
            $id = $creados[$rol['codigo']]['id'];
            comprobar(!isset($creados[$rol['codigo']]['password_hash']), 'La respuesta expone un hash.');
            comprobar(password_verify($clave, $pdo->query("SELECT password_hash FROM usuarios WHERE id=$id")->fetchColumn()), 'La clave no se almacenó con hash.');
            $sesion = Auth::iniciarSesion($datos['usuario'], $clave, null, null);
            comprobar($sesion['usuario']['rol'] === $rol['codigo'], 'El perfil de acceso no coincide.');
        }
        $lista = peticion('GET', '/usuarios');
        comprobar(count($lista) === count($roles) + 1 && !isset($lista[0]['password_hash']), 'El listado no refleja la base o expone hashes.');
        $lector = $creados['consulta'];
        $id = $lector['id'];
        $hash = $pdo->query("SELECT password_hash FROM usuarios WHERE id=$id")->fetchColumn();
        $datos = ['usuario' => $lector['usuario'], 'nombre_completo' => 'Consulta Actualizada', 'correo' => $lector['correo'],
            'rol' => 'consulta', 'activo' => 1, 'clave' => ''];
        peticion('PUT', '/usuarios/' . $id, $datos);
        comprobar($pdo->query("SELECT password_hash FROM usuarios WHERE id=$id")->fetchColumn() === $hash, 'Una clave vacía reemplazó la contraseña.');
        comprobar((int) $pdo->query("SELECT COUNT(*) FROM sesiones WHERE usuario_id=$id")->fetchColumn() === 1, 'Editar datos cerró sesiones sin necesidad.');
        $nuevo = bin2hex(random_bytes(16));
        peticion('PUT', '/usuarios/' . $id, array_replace($datos, ['clave' => $nuevo]));
        comprobar(password_verify($nuevo, $pdo->query("SELECT password_hash FROM usuarios WHERE id=$id")->fetchColumn()), 'No se cambió la contraseña.');
        comprobar((int) $pdo->query("SELECT COUNT(*) FROM sesiones WHERE usuario_id=$id")->fetchColumn() === 0, 'No se cerraron las sesiones al cambiar la clave.');
        rechazar(fn () => peticion('POST', '/usuarios', array_replace($datos, ['clave' => $clave])), 409);
        rechazar(fn () => peticion('POST', '/usuarios', array_replace($datos, ['usuario' => 'otro', 'rol' => 'inexistente', 'clave' => $clave])), 422);
        rechazar(fn () => peticion('POST', '/usuarios', array_replace($datos, ['usuario' => 'otro', 'clave' => ['incorrecta']])), 422);
        rechazar(fn () => peticion('POST', '/usuarios', array_replace($datos, ['usuario' => 'otro', 'clave' => str_repeat('á', 40)])), 422);
        rechazar(fn () => peticion('PUT', '/usuarios/99999', $datos), 404);
        $admin = peticion('GET', '/usuarios')[0];
        rechazar(fn () => peticion('DELETE', '/usuarios/1'), 422);
        rechazar(fn () => peticion('PUT', '/usuarios/1', ['usuario' => $admin['usuario'], 'nombre_completo' => $admin['nombre_completo'],
            'correo' => $admin['correo'], 'rol' => 'consulta', 'activo' => 1]), 422);
        Auth::iniciarSesion($lector['usuario'], $nuevo, null, null);
        $antesEstado = $pdo->query("SELECT * FROM usuarios WHERE id=$id")->fetch(\PDO::FETCH_ASSOC);
        peticion('DELETE', '/usuarios/' . $id);
        comprobar((int) $pdo->query("SELECT activo FROM usuarios WHERE id=$id")->fetchColumn() === 0, 'No se desactivó el usuario.');
        comprobar((int) $pdo->query("SELECT COUNT(*) FROM usuarios WHERE id=$id")->fetchColumn() === 1, 'Se eliminó el historial.');
        comprobar((int) $pdo->query("SELECT COUNT(*) FROM sesiones WHERE usuario_id=$id")->fetchColumn() === 0, 'Desactivar no cerró las sesiones.');
        rechazar(fn () => Auth::iniciarSesion($lector['usuario'], $nuevo, null, null), 403);
        $activado = peticion('POST', '/usuarios/' . $id . '/activar', ['rol' => 'administrador', 'clave' => $clave]);
        comprobar((int) $activado['activo'] === 1 && $activado['rol'] === 'consulta', 'Activar debe cambiar solo el estado.');
        comprobar($pdo->query("SELECT * FROM usuarios WHERE id=$id")->fetch(\PDO::FETCH_ASSOC) === $antesEstado, 'Activar alteró los datos o la contraseña.');
        $sesion = Auth::iniciarSesion($lector['usuario'], $nuevo, null, null);
        comprobar($sesion['usuario']['rol'] === 'consulta', 'No se recuperó el acceso con la contraseña actual.');
        peticion('POST', '/usuarios/' . $id . '/activar');
        comprobar((int) $pdo->query("SELECT COUNT(*) FROM sesiones WHERE usuario_id=$id")->fetchColumn() === 1, 'Reintentar activar cerró una sesión válida.');
        $ultimoEstado = $pdo->query("SELECT usuario_id, datos FROM bitacora WHERE tabla='usuarios' AND registro_id=$id AND accion='actualizar' ORDER BY id DESC LIMIT 1")->fetch(\PDO::FETCH_ASSOC);
        comprobar((int) $ultimoEstado['usuario_id'] === 1 && json_decode($ultimoEstado['datos'], true)['activo'] === 1, 'No se auditó la activación por Administrador.');
        rechazar(fn () => peticion('POST', '/usuarios/99999/activar'), 404);
        rechazar(fn () => peticion('POST', '/usuarios/invalido/activar'), 422);
        $bitacora = $pdo->query("SELECT datos FROM bitacora WHERE tabla='usuarios' AND accion IN ('crear','actualizar')")->fetchAll(\PDO::FETCH_COLUMN);
        comprobar(!str_contains(implode('', $bitacora), 'password_hash') && !str_contains(implode('', $bitacora), $clave), 'La auditoría contiene contraseñas.');
        $auth->setValue(null, ['id' => $id, 'rol' => 'consulta', 'permisos' => []]);
        rechazar(fn () => peticion('GET', '/usuarios'), 403);
        rechazar(fn () => peticion('POST', '/usuarios', $datos), 403);
        rechazar(fn () => peticion('POST', '/usuarios/' . $id . '/activar'), 403);
        $auth->setValue(null, null);
        rechazar(fn () => peticion('GET', '/usuarios/roles'), 401);
        rechazar(fn () => peticion('POST', '/usuarios/' . $id . '/activar'), 401);
        echo "Perfiles, registro, login, edición, desactivación, reactivación, auditoría y permisos: correctos.\n";
    } finally { if ($creada) $pdo->exec("DROP DATABASE `$nombre`"); }
}
