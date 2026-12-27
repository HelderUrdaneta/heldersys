<?php

namespace App\Core {
    final class RespuestaPrueba extends \RuntimeException
    {
        public function __construct(public mixed $datos) { parent::__construct(); }
    }

    final class Response
    {
        public static function creado(mixed $datos, string $mensaje = ''): void { throw new RespuestaPrueba($datos); }
        public static function ok(mixed $datos, string $mensaje = ''): void { throw new RespuestaPrueba($datos); }
        public static function paginado(array $items, int $total, int $pagina, int $porPagina): void
        {
            throw new RespuestaPrueba(['datos' => $items, 'total' => $total]);
        }
    }
}

namespace {
    use App\Controllers\DocumentosVentaController;
    use App\Core\ApiException;
    use App\Core\Auth;
    use App\Core\Config;
    use App\Core\Request;
    use App\Core\RespuestaPrueba;

    $raiz = dirname(__DIR__);
    spl_autoload_register(static function (string $clase) use ($raiz): void {
        if (!str_starts_with($clase, 'App\\')) return;
        $partes = explode('\\', $clase);
        $carpeta = $partes[1] === 'Core' ? 'core' : 'controllers';
        require_once $raiz . DIRECTORY_SEPARATOR . 'api' . DIRECTORY_SEPARATOR . $carpeta . DIRECTORY_SEPARATOR . $partes[2] . '.php';
    });

    function comprobar(bool $condicion, string $mensaje): void
    {
        if (!$condicion) throw new \RuntimeException($mensaje);
    }

    function llamar(string $metodo, array $cuerpo = [], ?int $id = null, array $query = []): mixed
    {
        $_SERVER['CONTENT_TYPE'] = '';
        $_POST = $cuerpo;
        $_GET = $query;
        $request = new Request();
        if ($id !== null) $request->definirParametros(['id' => (string) $id]);
        try {
            (new DocumentosVentaController())->$metodo($request);
        } catch (RespuestaPrueba $respuesta) {
            return $respuesta->datos;
        }
        throw new \RuntimeException('La petición no devolvió respuesta.');
    }

    function rechazar(callable $accion, int $codigo): void
    {
        try {
            $accion();
        } catch (ApiException $error) {
            comprobar($error->getCode() === $codigo, 'Código de error inesperado.');
            return;
        }
        throw new \RuntimeException('La operación inválida no fue rechazada.');
    }

    function cobros(string $metodo, string $ruta, array $cuerpo = [], array $query = []): mixed
    {
        static $router = null;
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
        try {
            $router->despachar(new Request());
        } catch (RespuestaPrueba $respuesta) {
            return $respuesta->datos;
        }
        throw new \RuntimeException('La ruta de cobros no devolvió respuesta.');
    }

    $cfg = require $raiz . DIRECTORY_SEPARATOR . 'api' . DIRECTORY_SEPARATOR . 'config' . DIRECTORY_SEPARATOR . 'config.php';
    $db = $cfg['db'];
    $nombre = 'heldersys_test_' . bin2hex(random_bytes(6));
    $conexion = new \PDO(
        sprintf('mysql:host=%s;port=%d;charset=%s', $db['host'], $db['port'], $db['charset']),
        $db['user'], $db['password'],
        [\PDO::ATTR_ERRMODE => \PDO::ERRMODE_EXCEPTION, \PDO::MYSQL_ATTR_MULTI_STATEMENTS => true]
    );
    $creada = false;
    try {
        $conexion->exec("CREATE DATABASE `$nombre` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
        $creada = true;
        $conexion->exec("USE `$nombre`");
        $schema = file_get_contents($raiz . DIRECTORY_SEPARATOR . 'database' . DIRECTORY_SEPARATOR . '01_schema.sql');
        $schema = preg_replace('/DROP DATABASE IF EXISTS heldersys;\s*CREATE DATABASE heldersys\s+DEFAULT CHARACTER SET utf8mb4\s+DEFAULT COLLATE utf8mb4_unicode_ci;\s*USE heldersys;/i', '', $schema, 1, $reemplazos);
        comprobar($reemplazos === 1, 'No se pudo aislar el esquema de prueba.');
        foreach ([
            "  numero_control     VARCHAR(30) NULL,\r\n",
            "  tasa_ves           DECIMAL(18,6) NULL,\r\n",
            "  tasa_ves_vigente_desde DATETIME NULL,\r\n",
            "  tasa_ves_vigente_desde DATETIME(6) NULL,\r\n",
            "  solicitud_id   CHAR(36) NULL,\r\n",
            "  solicitud_hash CHAR(64) NULL,\r\n",
            "  UNIQUE KEY uq_pago_solicitud (solicitud_id),\r\n",
        ] as $linea) {
            $schema = str_replace($linea, '', $schema);
            $schema = str_replace(str_replace("\r\n", "\n", $linea), '', $schema);
        }
        $conexion->exec($schema);
        $seed = file_get_contents($raiz . DIRECTORY_SEPARATOR . 'database' . DIRECTORY_SEPARATOR . '02_seed.sql');
        $seed = preg_replace('/^USE heldersys;\s*$/mi', '', $seed, 1, $reemplazos);
        comprobar($reemplazos === 1, 'No se pudo aislar la carga de prueba.');
        $conexion->exec($seed);
        $migracion = file_get_contents($raiz . DIRECTORY_SEPARATOR . 'database' . DIRECTORY_SEPARATOR . 'migrations' . DIRECTORY_SEPARATOR . '20261226_facturas_credito.sql');
        $conexion->exec($migracion);
        $conexion->exec($migracion);
        $indice = $conexion->query("SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pagos' AND INDEX_NAME = 'uq_pago_solicitud' AND NON_UNIQUE = 0")->fetchColumn();
        comprobar((int) $indice === 1, 'No se actualizó el índice de pagos existente.');
        $migracionSeguimientos = file_get_contents($raiz . DIRECTORY_SEPARATOR . 'database' . DIRECTORY_SEPARATOR . 'migrations' . DIRECTORY_SEPARATOR . '20261226_seguimientos_cobro.sql');
        $conexion->exec('ALTER TABLE seguimientos_cobro DROP INDEX uq_seguimiento_solicitud, DROP COLUMN IF EXISTS solicitud_id, DROP COLUMN IF EXISTS solicitud_hash');
        $conexion->exec($migracionSeguimientos);
        $conexion->exec($migracionSeguimientos);
        $conexion->exec('DROP TABLE seguimientos_cobro, pagos, cuentas_por_cobrar');
        $conexion->exec($migracion);
        $conexion->exec($migracion);
        $conexion->exec($migracionSeguimientos);
        $conexion->exec($migracionSeguimientos);
        $indice = $conexion->query("SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'seguimientos_cobro' AND INDEX_NAME = 'uq_seguimiento_solicitud' AND NON_UNIQUE = 0")->fetchColumn();
        comprobar((int) $indice === 1, 'No se creó el índice de reintentos de seguimiento.');
        $indice = $conexion->query("SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pagos' AND INDEX_NAME = 'uq_pago_solicitud' AND NON_UNIQUE = 0")->fetchColumn();
        comprobar((int) $indice === 1, 'No se creó el índice de pagos.');
        $conexion->exec("CREATE TABLE direcciones (id INT AUTO_INCREMENT PRIMARY KEY, persona_id INT, calle VARCHAR(255), activo TINYINT NOT NULL DEFAULT 1, creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
            INSERT INTO personas (tipo_documento, numero_documento, nombre) VALUES ('V','11111111','Cliente prueba');
            INSERT INTO clientes (persona_id) VALUES (LAST_INSERT_ID());
            INSERT INTO articulos (codigo, departamento_id, nombre, costo_promedio, stock_actual)
            VALUES ('TEST1', (SELECT id FROM departamentos ORDER BY id LIMIT 1), 'Producto prueba', 1, 10)");

        $cfg['db']['database'] = $nombre;
        (new \ReflectionProperty(Config::class, 'valores'))->setValue(null, $cfg);
        (new \ReflectionProperty(Auth::class, 'usuario'))->setValue(null, [
            'id' => 1, 'nombre_completo' => 'Administrador', 'permisos' => ['ventas.crear', 'ventas.ver', 'ventas.cobrar', 'cxc.ver', 'cxc.gestionar'],
        ]);
        date_default_timezone_set('America/Caracas');
        $factura = [
            'solicitud_id' => '11111111-1111-4111-8111-111111111111', 'tipo' => 'factura',
            'condicion_pago' => 'credito', 'cliente_id' => 1, 'caja_id' => 1,
            'fecha' => '2026-12-26', 'fecha_vencimiento' => '2027-01-26', 'numero_control' => 'CTRL-001',
            'productos' => [['articulo_id' => 1, 'cantidad' => 2, 'precio_unitario' => 10, 'iva' => 16]],
        ];
        $primera = llamar('crear', $factura);
        comprobar($primera['numero'] === '003985' && $primera['estado_cobro'] === 'pendiente', 'No se emitió la factura pendiente.');
        comprobar((float) $primera['total'] === 23.2 && (float) $primera['saldo'] === 23.2, 'Total o saldo incorrecto.');
        comprobar((float) $primera['tasa_ves'] === 40.0 && $primera['numero_control'] === 'CTRL-001', 'No se conservaron los datos de impresión.');
        $id = (int) $primera['id'];
        $repetida = llamar('crear', $factura);
        comprobar((int) $repetida['id'] === $id, 'El reintento emitió otra factura.');
        comprobar((float) $conexion->query('SELECT stock_actual FROM articulos WHERE id = 1')->fetchColumn() === 8.0, 'El inventario se descontó más de una vez.');
        $listado = llamar('listar', [], null, ['tipo' => 'factura']);
        comprobar($listado['total'] === 1 && $listado['datos'][0]['estado_cobro'] === 'pendiente', 'La factura no aparece en la consulta.');

        (new \ReflectionProperty(Auth::class, 'usuario'))->setValue(null, [
            'id' => 1, 'permisos' => ['cxc.ver'],
        ]);
        comprobar(cobros('GET', "/cuentas-por-cobrar/$id")['numero'] === '003985', 'El detalle requiere permisos de ventas indebidamente.');
        $seguimiento = [
            'solicitud_id' => '77777777-7777-4777-8777-777777777777', 'fecha' => '2026-12-26',
            'observacion' => 'Llamada registrada <prueba>', 'nuevo_plazo' => '2027-02-26',
        ];
        rechazar(fn () => cobros('POST', "/cuentas-por-cobrar/$id/seguimientos", $seguimiento), 403);
        rechazar(fn () => cobros('POST', "/cuentas-por-cobrar/$id/abonos", []), 403);
        (new \ReflectionProperty(Auth::class, 'usuario'))->setValue(null, ['id' => 1, 'permisos' => []]);
        rechazar(fn () => cobros('GET', '/cuentas-por-cobrar'), 403);
        (new \ReflectionProperty(Auth::class, 'usuario'))->setValue(null, [
            'id' => 1, 'nombre_completo' => 'Administrador', 'permisos' => ['cxc.ver', 'cxc.gestionar'],
        ]);
        $historial = cobros('POST', "/cuentas-por-cobrar/$id/seguimientos", $seguimiento);
        comprobar(count($historial) === 1 && $historial[0]['observacion'] === $seguimiento['observacion'], 'No se guardó el seguimiento.');
        $conexion->exec($migracionSeguimientos);
        comprobar(count(cobros('POST', "/cuentas-por-cobrar/$id/seguimientos", $seguimiento)) === 1, 'El reintento duplicó el seguimiento.');
        comprobar(cobros('GET', "/cuentas-por-cobrar/$id")['fecha_vencimiento'] === '2027-01-26', 'La promesa cambió el vencimiento original.');
        $alterado = $seguimiento;
        $alterado['observacion'] = 'Otro contenido';
        rechazar(fn () => cobros('POST', "/cuentas-por-cobrar/$id/seguimientos", $alterado), 409);
        foreach ([
            ['fecha' => '2026-02-30'], ['fecha' => '2026-12-25'],
            ['observacion' => '   '], ['observacion' => ['no es texto']],
            ['nuevo_plazo' => '2026-12-25'],
        ] as $cambio) {
            rechazar(fn () => cobros('POST', "/cuentas-por-cobrar/$id/seguimientos", array_replace($seguimiento, [
                'solicitud_id' => '99999999-9999-4999-8999-999999999999',
            ], $cambio)), 422);
        }
        rechazar(fn () => cobros('GET', '/cuentas-por-cobrar/999/seguimientos'), 404);
        $cxc = cobros('GET', '/cuentas-por-cobrar', [], ['desde' => '2026-12-26', 'hasta' => '2026-12-26', 'q' => '003985', 'por_pagina' => '1']);
        comprobar($cxc['total'] === 1 && (int) $cxc['datos'][0]['id'] === $id && $cxc['datos'][0]['ultimo_seguimiento'] !== null, 'Filtros o último seguimiento incorrectos.');
        foreach ([['estado' => 'invalido'], ['desde' => '2026-02-30'], ['desde' => '2027-01-01', 'hasta' => '2026-01-01'], ['q' => ['array']], ['pagina' => '0']] as $query) {
            rechazar(fn () => cobros('GET', '/cuentas-por-cobrar', [], $query), 422);
        }

        $abono = ['solicitud_id' => '22222222-2222-4222-8222-222222222222', 'forma_pago_id' => 1, 'monto' => 10];
        $parcial = cobros('POST', "/cuentas-por-cobrar/$id/abonos", $abono);
        comprobar($parcial['estado_cobro'] === 'parcial' && (float) $parcial['saldo'] === 13.2, 'Saldo parcial incorrecto.');
        $repetido = llamar('abonar', $abono, $id);
        comprobar((float) $repetido['saldo'] === 13.2 && count($repetido['pagos']) === 1, 'El reintento duplicó el abono.');
        $conflicto = $abono;
        $conflicto['monto'] = 1;
        rechazar(fn () => llamar('abonar', $conflicto, $id), 409);
        $sinReferencia = ['solicitud_id' => '66666666-6666-4666-8666-666666666666', 'forma_pago_id' => 5, 'monto' => 1];
        rechazar(fn () => llamar('abonar', $sinReferencia, $id), 422);
        $excesivo = $abono;
        $excesivo['solicitud_id'] = '33333333-3333-4333-8333-333333333333';
        $excesivo['monto'] = 14;
        rechazar(fn () => llamar('abonar', $excesivo, $id), 422);
        $final = $excesivo;
        $final['monto'] = 13.2;
        $pagada = cobros('POST', "/cuentas-por-cobrar/$id/abonos", $final);
        comprobar($pagada['estado_cobro'] === 'pagada' && $pagada['estado'] === 'pagado' && (float) $pagada['saldo'] === 0.0, 'La factura no quedó pagada.');
        comprobar(count($pagada['pagos']) === 2, 'Historial de pagos incorrecto.');
        comprobar(cobros('GET', '/cuentas-por-cobrar', [], ['estado' => 'pagada'])['total'] === 1, 'La factura pagada no aparece en cobros.');
        comprobar(count(cobros('GET', "/cuentas-por-cobrar/$id/seguimientos")) === 1, 'Se perdió el historial al pagar.');
        $nuevo = $seguimiento;
        $nuevo['solicitud_id'] = '88888888-8888-4888-8888-888888888888';
        rechazar(fn () => cobros('POST', "/cuentas-por-cobrar/$id/seguimientos", $nuevo), 409);
        comprobar(count(cobros('POST', "/cuentas-por-cobrar/$id/seguimientos", $seguimiento)) === 1, 'El reintento de seguimiento no funciona después del pago.');
        rechazar(fn () => llamar('abonar', ['solicitud_id' => '44444444-4444-4444-8444-444444444444', 'forma_pago_id' => 1, 'monto' => 1], $id), 409);

        $segunda = $factura;
        $segunda['solicitud_id'] = '55555555-5555-4555-8555-555555555555';
        $segunda['numero_control'] = 'CTRL-002';
        $sinStock = $segunda;
        $sinStock['productos'][0]['cantidad'] = 100;
        rechazar(fn () => llamar('crear', $sinStock), 409);
        $segundaEmitida = llamar('crear', $segunda);
        comprobar($segundaEmitida['numero'] === '003986', 'El correlativo no continuó.');
        $conexion->exec('UPDATE cuentas_por_cobrar SET fecha_vencimiento = DATE_SUB(CURDATE(), INTERVAL 1 DAY) WHERE documento_id = ' . (int) $segundaEmitida['id']);
        $vencidas = cobros('GET', '/cuentas-por-cobrar', [], ['estado' => 'vencida']);
        comprobar($vencidas['total'] === 1 && $vencidas['datos'][0]['numero'] === '003986', 'No se identificó la factura vencida.');
        $paginaDos = cobros('GET', '/cuentas-por-cobrar', [], ['pagina' => '2', 'por_pagina' => '1']);
        comprobar($paginaDos['total'] === 2 && count($paginaDos['datos']) === 1 && (int) $paginaDos['datos'][0]['id'] === $id, 'La paginación perdió o duplicó facturas.');
        $invalida = $factura;
        $invalida['fecha_vencimiento'] = '2026-01-01';
        rechazar(fn () => llamar('crear', $invalida), 422);
        echo "Pruebas de facturas, abonos, cobros, permisos y seguimientos: correctas.\n";
    } finally {
        if ($creada) $conexion->exec("DROP DATABASE `$nombre`");
    }
}
