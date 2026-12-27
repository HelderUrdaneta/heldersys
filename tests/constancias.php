<?php

namespace App\Core {
    final class RespuestaConstanciaPrueba extends \RuntimeException
    {
        public function __construct(public mixed $datos) { parent::__construct(); }
    }
    final class Response
    {
        public static function creado(mixed $datos, string $mensaje = ''): void { throw new RespuestaConstanciaPrueba($datos); }
        public static function ok(mixed $datos, string $mensaje = ''): void { throw new RespuestaConstanciaPrueba($datos); }
        public static function paginado(array $items, int $total, int $pagina, int $porPagina): void
        {
            throw new RespuestaConstanciaPrueba(['datos' => $items, 'total' => $total, 'pagina' => $pagina]);
        }
    }
}

namespace {
    use App\Core\ApiException;
    use App\Core\Auth;
    use App\Core\Config;
    use App\Core\Request;
    use App\Core\RespuestaConstanciaPrueba;

    $raiz = dirname(__DIR__);
    spl_autoload_register(static function (string $clase) use ($raiz): void {
        if (!str_starts_with($clase, 'App\\')) return;
        $partes = explode('\\', $clase);
        require_once $raiz . DIRECTORY_SEPARATOR . 'api' . DIRECTORY_SEPARATOR
            . ($partes[1] === 'Core' ? 'core' : 'controllers') . DIRECTORY_SEPARATOR . $partes[2] . '.php';
    });
    function comprobar(bool $condicion, string $mensaje): void
    {
        if (!$condicion) throw new \RuntimeException($mensaje);
    }
    function peticion(string $metodo, string $ruta, array $cuerpo = [], array $query = []): mixed
    {
        static $router;
        if ($router === null) {
            $router = new \App\Core\Router();
            require dirname(__DIR__) . DIRECTORY_SEPARATOR . 'api' . DIRECTORY_SEPARATOR . 'routes.php';
        }
        $_SERVER['CONTENT_TYPE'] = '';
        $_SERVER['REQUEST_METHOD'] = $metodo;
        $_SERVER['REQUEST_URI'] = $ruta;
        $_SERVER['SCRIPT_NAME'] = '/index.php';
        $_POST = $cuerpo;
        $_GET = $query;
        try { $router->despachar(new Request()); }
        catch (RespuestaConstanciaPrueba $respuesta) { return $respuesta->datos; }
        throw new \RuntimeException('La ruta no devolvió respuesta.');
    }
    function rechazar(callable $accion, int $codigo): void
    {
        try { $accion(); }
        catch (ApiException $error) {
            comprobar($error->getCode() === $codigo, 'Código inesperado: ' . $error->getMessage());
            return;
        }
        throw new \RuntimeException('No se rechazó una petición inválida.');
    }
    function permisos(?array $permisos): void
    {
        (new \ReflectionProperty(Auth::class, 'usuario'))->setValue(null,
            $permisos === null ? null : ['id' => 1, 'permisos' => $permisos]);
    }

    $cfg = require $raiz . DIRECTORY_SEPARATOR . 'api' . DIRECTORY_SEPARATOR . 'config' . DIRECTORY_SEPARATOR . 'config.php';
    $db = $cfg['db'];
    $nombre = 'heldersys_test_constancias_' . bin2hex(random_bytes(6));
    $pdo = new \PDO(sprintf('mysql:host=%s;port=%d;charset=%s', $db['host'], $db['port'], $db['charset']),
        $db['user'], $db['password'], [\PDO::ATTR_ERRMODE => \PDO::ERRMODE_EXCEPTION, \PDO::MYSQL_ATTR_MULTI_STATEMENTS => true]);
    $creada = false;
    try {
        $pdo->exec("CREATE DATABASE `$nombre` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
        $creada = true;
        $pdo->exec("USE `$nombre`");
        $schema = file_get_contents($raiz . DIRECTORY_SEPARATOR . 'database' . DIRECTORY_SEPARATOR . '01_schema.sql');
        $schema = preg_replace('/DROP DATABASE IF EXISTS heldersys;\s*CREATE DATABASE heldersys\s+DEFAULT CHARACTER SET utf8mb4\s+DEFAULT COLLATE utf8mb4_unicode_ci;\s*USE heldersys;/i', '', $schema, 1, $n);
        comprobar($n === 1, 'No se pudo aislar el esquema.');
        $schema = preg_replace('/^\s+(datos_formulario|version|actualizada_en)\s+.*\R/m', '', $schema);
        $pdo->exec($schema);
        $seed = file_get_contents($raiz . DIRECTORY_SEPARATOR . 'database' . DIRECTORY_SEPARATOR . '02_seed.sql');
        $seed = preg_replace('/^USE heldersys;\s*$/mi', '', $seed, 1, $n);
        comprobar($n === 1, 'No se pudo aislar la carga inicial.');
        $pdo->exec($seed);
        foreach (['20260815_add_organizacion_details.sql', '20260815_add_representante_persona.sql'] as $archivo) {
            $pdo->exec(file_get_contents($raiz . DIRECTORY_SEPARATOR . 'database' . DIRECTORY_SEPARATOR . 'migrations' . DIRECTORY_SEPARATOR . $archivo));
        }
        $pdo->exec("CREATE TABLE direcciones (id INT AUTO_INCREMENT PRIMARY KEY, persona_id INT, organizacion_id INT,
            calle VARCHAR(255), parroquia VARCHAR(120), municipio VARCHAR(120), estado VARCHAR(120),
            activo TINYINT NOT NULL DEFAULT 1, creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
            INSERT INTO personas (tipo_documento,numero_documento,nombre,direccion) VALUES
                ('V','11111111','Persona actual','Sector Uno'),('V','22222222','Emisor prueba','Sector Dos'),
                ('J','33333333','Consejo actual','Casigua El Cubo'),('J','44444444','Empresa prueba','Sector Tres');
            INSERT INTO organizaciones (persona_id,tipo,parroquia,municipio,estado) VALUES
                (3,'consejo_comunal','Jesús María Semprum','Jesús María Semprum','Zulia'),
                (4,'empresa','Jesús María Semprum','Jesús María Semprum','Zulia');
            INSERT INTO constancias (numero_referencia,tipo_constancia_id,solicitante_id,organizacion_id,fecha_emision,contenido,usuario_id)
                VALUES ('ANTIGUA-001',(SELECT id FROM tipos_constancia WHERE codigo='residencia'),1,1,'2026-10-01 09:30:00','Contenido original de una carta anterior al registro de campos.',1)");
        $cfg['db']['database'] = $nombre;
        (new \ReflectionProperty(Config::class, 'valores'))->setValue(null, $cfg);
        permisos(['constancias.ver', 'constancias.emitir']);
        date_default_timezone_set('America/Caracas');
        $migracion = file_get_contents($raiz . DIRECTORY_SEPARATOR . 'database' . DIRECTORY_SEPARATOR . 'migrations' . DIRECTORY_SEPARATOR . '20261226_consulta_constancias.sql');
        $pdo->exec($migracion);
        $pdo->exec($migracion);
        $antigua = peticion('GET', '/constancias/1');
        comprobar($antigua['datos_formulario']['campos'] === null && $antigua['version'] === 1, 'La carta antigua no se conservó.');
        comprobar($antigua['contenido'] === 'Contenido original de una carta anterior al registro de campos.', 'Se cambió el texto histórico.');
        $persona = ['id' => 1, 'nombre' => 'Persona al emitir', 'documento' => 'V-11111111', 'genero' => '', 'estadoCivil' => '', 'direccion' => 'Sector Uno'];
        $emisor = ['id' => 2, 'nombre' => 'Emisor prueba', 'documento' => 'V-22222222'];
        $organizacion = ['id' => 1, 'nombre' => 'Consejo al emitir', 'documento' => 'J-33333333', 'direccion' => 'Casigua El Cubo',
            'parroquia' => 'Jesús María Semprum', 'municipio' => 'Jesús María Semprum', 'estado' => 'Zulia',
            'firmantes' => [['nombre' => 'Vocero original', 'documento' => 'V-22222222', 'cargo' => 'Vocero', 'telefono' => '0000-0000000']],
            'logos' => [['tipo' => 'fondo', 'ruta' => '/heldersys/uploads/prueba.png']]];
        $payload = ['categoria' => 'comunal', 'tipo_codigo' => 'residencia', 'solicitante_id' => 1, 'organizacion_id' => 1,
            'contenido' => 'Contenido generado con datos de prueba para consultar la carta.',
            'datos_formulario' => ['persona' => $persona, 'emisor' => null, 'organizacion' => $organizacion, 'campos' => ['direccion' => 'Sector Uno']]];
        $nueva = peticion('POST', '/constancias', $payload);
        $id = $nueva['id'];
        $detalle = peticion('GET', '/constancias/' . $id);
        comprobar($detalle['datos_formulario']['persona']['nombre'] === 'Persona al emitir', 'No se conservó la identidad de impresión.');
        comprobar($detalle['datos_formulario']['organizacion']['firmantes'][0]['nombre'] === 'Vocero original', 'No se conservaron los firmantes.');
        $pdo->exec("UPDATE personas SET nombre='Nombre modificado' WHERE id=1");
        $lista = peticion('GET', '/constancias', [], ['texto' => 'Persona al emitir']);
        comprobar($lista['total'] === 1 && $lista['datos'][0]['id'] === $id, 'No se busca el nombre guardado.');
        comprobar(peticion('GET', '/constancias', [], ['desde' => '2026-10-01', 'hasta' => '2026-10-01'])['total'] === 1, 'Fechas inclusivas incorrectas.');
        $contador = $pdo->query("SELECT ultimo_numero FROM correlativos WHERE ambito='constancia' AND clave='comunal'")->fetchColumn();
        $editada = peticion('PUT', '/constancias/' . $id, $payload + ['version' => 1]);
        comprobar($editada['version'] === 2 && $editada['numero_referencia'] === $nueva['numero_referencia']
            && $editada['fecha_emision'] === $nueva['fecha_emision'], 'Editar alteró la identidad de la carta.');
        comprobar($pdo->query("SELECT ultimo_numero FROM correlativos WHERE ambito='constancia' AND clave='comunal'")->fetchColumn() === $contador, 'Editar consumió un correlativo.');
        comprobar((int) $pdo->query("SELECT COUNT(*) FROM bitacora WHERE tabla='constancias' AND registro_id=$id AND accion='actualizar'")->fetchColumn() === 1, 'Falta auditoría.');
        rechazar(fn () => peticion('PUT', '/constancias/' . $id, $payload + ['version' => 1]), 409);
        rechazar(fn () => peticion('PUT', '/constancias/' . $id, array_replace($payload, ['version' => 2, 'tipo_codigo' => 'solteria'])), 422);
        rechazar(fn () => peticion('GET', '/constancias', [], ['desde' => '2026-02-30']), 422);
        rechazar(fn () => peticion('GET', '/constancias', [], ['desde' => '2026-12-26', 'hasta' => '2026-10-01']), 422);
        rechazar(fn () => peticion('GET', '/constancias', [], ['categoria' => ['comunal']]), 422);
        rechazar(fn () => peticion('GET', '/constancias', [], ['pagina' => 'abc']), 422);
        rechazar(fn () => peticion('GET', '/constancias/999999'), 404);
        rechazar(fn () => peticion('GET', '/constancias/no-valido'), 422);
        $invalido = $payload;
        $invalido['datos_formulario']['persona']['id'] = 2;
        rechazar(fn () => peticion('POST', '/constancias', $invalido), 422);
        $invalido = $payload;
        $invalido['datos_formulario']['campos']['direccion'] = ['incorrecto'];
        rechazar(fn () => peticion('POST', '/constancias', $invalido), 422);
        $legacy = array_replace($payload, ['contenido' => 'Texto corregido de la carta antigua conservando su referencia.',
            'datos_formulario' => $antigua['datos_formulario'], 'version' => 1]);
        $legacy = peticion('PUT', '/constancias/1', $legacy);
        comprobar($legacy['numero_referencia'] === 'ANTIGUA-001' && $legacy['fecha_emision'] === '2026-10-01 09:30:00'
            && $legacy['datos_formulario']['campos'] === null, 'Falló la edición de una carta antigua.');
        $comercial = array_replace($payload, ['categoria' => 'comercial', 'tipo_codigo' => 'constancia_trabajo', 'organizacion_id' => 2]);
        $comercial['datos_formulario']['organizacion'] = ['id' => 2, 'nombre' => 'Empresa prueba', 'documento' => 'J-44444444'];
        peticion('POST', '/constancias', $comercial);
        $personal = array_replace($payload, ['categoria' => 'personal', 'tipo_codigo' => 'constancia_personal',
            'solicitante_id' => 2, 'referente_id' => 1, 'organizacion_id' => null]);
        $personal['datos_formulario']['organizacion'] = null;
        $personal['datos_formulario']['emisor'] = $emisor;
        $personal = peticion('POST', '/constancias', $personal);
        comprobar(peticion('GET', '/constancias/' . $personal['id'])['datos_formulario']['emisor']['id'] === 2, 'Se confundieron emisor y receptor.');
        comprobar(peticion('GET', '/constancias', [], ['categoria' => 'personal'])['total'] === 1, 'Filtro personal incorrecto.');
        comprobar(peticion('GET', '/constancias', [], ['tipo_codigo' => 'constancia_trabajo'])['total'] === 1, 'Filtro de tipo incorrecto.');
        $pagina = peticion('GET', '/constancias', [], ['pagina' => '2', 'por_pagina' => '2']);
        comprobar($pagina['total'] === 4 && count($pagina['datos']) === 2, 'Paginación incorrecta.');
        $pdo->exec("UPDATE constancias SET estado='anulada' WHERE id=$id");
        rechazar(fn () => peticion('PUT', '/constancias/' . $id, $payload + ['version' => 2]), 409);
        comprobar(peticion('GET', '/constancias', [], ['estado' => 'anulada'])['total'] === 1, 'Filtro de anuladas incorrecto.');
        permisos(['constancias.ver']);
        rechazar(fn () => peticion('PUT', '/constancias/1', $legacy), 403);
        permisos(['constancias.emitir']);
        rechazar(fn () => peticion('GET', '/constancias'), 403);
        rechazar(fn () => peticion('PUT', '/constancias/1', $legacy), 403);
        permisos(null);
        rechazar(fn () => peticion('GET', '/constancias'), 401);
        echo "Consulta, snapshots, edición, referencias, fechas, legado y permisos: correctos.\n";
    } finally {
        if ($creada) $pdo->exec("DROP DATABASE `$nombre`");
    }
}
