<?php

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Auth;
use App\Core\Correlativo;
use App\Core\Database;
use App\Core\Contabilidad;
use App\Core\Inventario;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;

final class DocumentosVentaController
{
    public function listar(Request $request): void
    {
        $consulta = [];
        foreach (['tipo', 'desde', 'hasta'] as $campo) {
            $valor = $request->query($campo);
            if ($valor !== null && !is_string($valor)) {
                throw new ApiException('Los filtros de consulta no son válidos.', 422);
            }
            $consulta[$campo] = $valor;
        }
        $filtros = Validator::validar($consulta, [
            'tipo' => 'opcional|texto|en:factura,nota_entrega,presupuesto',
            'desde' => 'opcional|texto|min:10|max:10',
            'hasta' => 'opcional|texto|min:10|max:10',
        ]);

        $condiciones = ["td.codigo IN ('factura', 'nota_entrega', 'presupuesto')", "dv.estado <> 'borrador'"];
        $parametros = [];
        foreach (['desde', 'hasta'] as $campo) {
            if ($filtros[$campo] === null) {
                continue;
            }
            $fecha = \DateTimeImmutable::createFromFormat('!Y-m-d', $filtros[$campo]);
            if (!$fecha || $fecha->format('Y-m-d') !== $filtros[$campo]) {
                throw new ApiException('La fecha ' . $campo . ' no es válida.', 422);
            }
            $parametros[$campo] = $fecha->format('Y-m-d');
        }
        if (isset($parametros['desde'], $parametros['hasta']) && $parametros['desde'] > $parametros['hasta']) {
            throw new ApiException('La fecha Desde no puede ser posterior a Hasta.', 422);
        }
        if (isset($parametros['desde'])) {
            $condiciones[] = 'dv.fecha >= :desde';
            $parametros['desde'] .= ' 00:00:00';
        }
        if (isset($parametros['hasta'])) {
            $condiciones[] = 'dv.fecha < :hasta';
            $parametros['hasta'] = (new \DateTimeImmutable($parametros['hasta']))->modify('+1 day')->format('Y-m-d 00:00:00');
        }
        if ($filtros['tipo'] !== null) {
            $condiciones[] = 'td.codigo = :tipo';
            $parametros['tipo'] = $filtros['tipo'];
        }

        $where = implode(' AND ', $condiciones);
        $total = (int) (Database::primero(
            "SELECT COUNT(*) AS n FROM documentos_venta dv
             JOIN tipos_documento td ON td.id = dv.tipo_documento_id WHERE $where",
            $parametros
        )['n'] ?? 0);
        $pagina = max(1, (int) $request->query('pagina', 1));
        $porPagina = min(100, max(1, (int) $request->query('por_pagina', 20)));
        $stmt = Database::conexion()->prepare(
            "SELECT dv.id, td.codigo AS tipo, dv.numero,
                    COALESCE(dv.cliente_nombre, p.nombre) AS cliente_nombre,
                    COALESCE(dv.usuario_nombre, u.nombre_completo) AS usuario_nombre,
                    dv.fecha, dv.total, dv.estado, dv.condicion_pago, cxc.saldo,
                    cxc.estado AS estado_cobro, cxc.fecha_vencimiento, m.codigo AS moneda
             FROM documentos_venta dv
             JOIN tipos_documento td ON td.id = dv.tipo_documento_id
             JOIN clientes cl ON cl.id = dv.cliente_id
             JOIN personas p ON p.id = cl.persona_id
             JOIN usuarios u ON u.id = dv.usuario_id
             JOIN monedas m ON m.id = dv.moneda_id
             LEFT JOIN cuentas_por_cobrar cxc ON cxc.documento_id = dv.id
             WHERE $where
             ORDER BY dv.fecha DESC, dv.id DESC
             LIMIT :limite OFFSET :salto"
        );
        foreach ($parametros as $clave => $valor) {
            $stmt->bindValue(':' . $clave, $valor);
        }
        $stmt->bindValue(':limite', $porPagina, \PDO::PARAM_INT);
        $stmt->bindValue(':salto', ($pagina - 1) * $porPagina, \PDO::PARAM_INT);
        $stmt->execute();

        Response::paginado($stmt->fetchAll(), $total, $pagina, $porPagina);
    }

    public function crear(Request $request): void
    {
        $cuerpo = $request->cuerpo();
        foreach (['solicitud_id', 'tipo', 'fecha', 'condicion_pago', 'observaciones', 'fecha_vencimiento', 'numero_control'] as $campo) {
            if (isset($cuerpo[$campo]) && !is_string($cuerpo[$campo])) {
                throw new ApiException('Los datos del documento no son válidos.', 422);
            }
        }
        $datos = Validator::validar($cuerpo, [
            'solicitud_id' => 'requerido|texto|min:36|max:36',
            'tipo' => 'requerido|texto|en:factura,nota_entrega,presupuesto',
            'cliente_id' => 'requerido|entero|min:1',
            'fecha' => 'requerido|texto|min:10|max:10',
            'caja_id' => 'requerido|entero|min:1',
            'condicion_pago' => 'requerido|texto|en:contado,credito',
            'observaciones' => 'opcional|texto|max:2000',
            'fecha_vencimiento' => 'opcional|texto|min:10|max:10',
            'numero_control' => 'opcional|texto|min:1|max:30',
        ]);
        if (!preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i', $datos['solicitud_id'])) {
            throw new ApiException('El identificador de la solicitud no es válido.', 422);
        }
        $fecha = \DateTimeImmutable::createFromFormat('!Y-m-d', $datos['fecha']);
        if (!$fecha || $fecha->format('Y-m-d') !== $datos['fecha']) {
            throw new ApiException('La fecha no es válida.', 422);
        }
        if ($datos['tipo'] === 'factura') {
            if ($datos['condicion_pago'] !== 'credito') {
                throw new ApiException('La emisión de facturas de contado aún no está disponible.', 422);
            }
            if ($datos['numero_control'] === null || $datos['fecha_vencimiento'] === null) {
                throw new ApiException('Indique el número de control y la fecha de vencimiento.', 422);
            }
            $vencimiento = \DateTimeImmutable::createFromFormat('!Y-m-d', $datos['fecha_vencimiento']);
            if (!$vencimiento || $vencimiento->format('Y-m-d') !== $datos['fecha_vencimiento'] || $vencimiento < $fecha) {
                throw new ApiException('La fecha de vencimiento debe ser válida y no anterior a la emisión.', 422);
            }
        }
        if (!isset($cuerpo['productos']) || !is_array($cuerpo['productos'])
            || $cuerpo['productos'] === [] || count($cuerpo['productos']) > 500) {
            throw new ApiException('Agregue entre 1 y 500 productos.', 422);
        }
        $productos = [];
        $subtotal = $iva = $exento = 0;
        foreach (array_values($cuerpo['productos']) as $indice => $producto) {
            if (!is_array($producto) || (isset($producto['nombre']) && !is_string($producto['nombre']))) {
                throw new ApiException('El producto ' . ($indice + 1) . ' no es válido.', 422);
            }
            $item = Validator::validar($producto, [
                'articulo_id' => 'opcional|entero|min:1',
                'nombre' => 'opcional|texto|min:1|max:150',
                'cantidad' => 'requerido|entero|min:1|max:10000000',
                'precio_unitario' => 'requerido|decimal|min:0.0001|max:100000000',
                'iva' => 'requerido|decimal|min:0|max:100',
            ]);
            if ($item['articulo_id'] === null && in_array($datos['tipo'], ['nota_entrega', 'factura'], true)) {
                throw new ApiException('Seleccione un artículo registrado para cada producto del documento.', 422);
            }
            if ($item['articulo_id'] === null && $item['nombre'] === null) {
                throw new ApiException('Indique el nombre del producto ' . ($indice + 1) . '.', 422);
            }
            if (round($item['precio_unitario'], 4) != $item['precio_unitario'] || round($item['iva'], 2) != $item['iva']) {
                throw new ApiException('El precio admite cuatro decimales y el IVA dos.', 422);
            }
            $item['subtotal'] = (int) round($item['cantidad'] * round($item['precio_unitario'] * 10000) / 100);
            $item['monto_iva'] = (int) round($item['subtotal'] * round($item['iva'] * 100) / 10000);
            $subtotal += $item['subtotal'];
            $iva += $item['monto_iva'];
            $exento += $item['iva'] == 0 ? $item['subtotal'] : 0;
            $productos[] = $item;
        }
        if ($subtotal + $iva > 99999999999999) {
            throw new ApiException('El total excede el límite permitido.', 422);
        }
        if ($datos['tipo'] === 'factura' && $subtotal + $iva <= 0) {
            throw new ApiException('El total de la factura debe ser mayor que cero.', 422);
        }
        $hash = hash('sha256', json_encode($cuerpo, JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION | JSON_THROW_ON_ERROR));
        $documento = Database::transaccion(function () use ($datos, $productos, $subtotal, $iva, $exento, $hash): array {
            $correlativo = Database::primero(
                'SELECT id FROM correlativos WHERE ambito = :ambito AND clave = :clave FOR UPDATE',
                ['ambito' => 'documento_venta', 'clave' => $datos['tipo']]
            );
            if ($correlativo === null) {
                throw new ApiException('No está configurado el correlativo del documento.', 422);
            }
            $previo = Database::primero(
                'SELECT id, usuario_id, solicitud_hash FROM documentos_venta WHERE solicitud_id = :solicitud',
                ['solicitud' => $datos['solicitud_id']]
            );
            if ($previo !== null) {
                if ((int) $previo['usuario_id'] !== Auth::id() || $previo['solicitud_hash'] !== $hash) {
                    throw new ApiException('El identificador ya corresponde a otra solicitud.', 409);
                }
                return $this->obtener((int) $previo['id']);
            }
            $cliente = Database::primero(
                "SELECT c.id, p.nombre, CONCAT(p.tipo_documento, '-', p.numero_documento) AS documento,
                        p.telefono, COALESCE((SELECT d.calle FROM direcciones d WHERE d.persona_id = p.id AND d.activo = 1 ORDER BY d.creado_en DESC LIMIT 1), p.direccion) AS direccion
                 FROM clientes c JOIN personas p ON p.id = c.persona_id
                 WHERE c.id = :id AND c.activo = 1 AND p.activo = 1",
                ['id' => $datos['cliente_id']]
            );
            if ($cliente === null) {
                throw new ApiException('Seleccione un cliente activo.', 422);
            }
            $caja = Database::primero('SELECT id FROM cajas WHERE id = :id AND activa = 1', ['id' => $datos['caja_id']]);
            $tipo = Database::primero('SELECT id FROM tipos_documento WHERE codigo = :codigo', ['codigo' => $datos['tipo']]);
            $nivel = Database::primero("SELECT id FROM niveles_precio WHERE codigo = 'detal'");
            $moneda = Database::primero("SELECT id FROM monedas WHERE codigo = 'USD' AND es_base = 1 AND activa = 1");
            if (!$caja || !$tipo || !$nivel || !$moneda) {
                throw new ApiException('La caja o los catálogos de venta no están configurados.', 422);
            }
            $tasaVes = null;
            if ($datos['tipo'] === 'factura') {
                $tasaVes = Database::primero("SELECT tasa, vigente_desde FROM v_tasas_vigentes WHERE codigo = 'VES'");
                if (!$tasaVes || (float) $tasaVes['tasa'] <= 0) {
                    throw new ApiException('Configure la tasa USD/Bs antes de emitir la factura.', 422);
                }
            }
            $ids = array_values(array_unique(array_filter(array_column($productos, 'articulo_id'))));
            sort($ids, SORT_NUMERIC);
            $articulos = [];
            foreach ($ids as $id) {
                $articulo = Database::primero(
                    'SELECT id, nombre, codigo, maneja_stock, costo_promedio FROM articulos WHERE id = :id AND activo = 1 FOR UPDATE',
                    ['id' => $id]
                );
                if ($articulo === null) {
                    throw new ApiException('Uno de los artículos seleccionados ya no está disponible.', 422);
                }
                $articulos[$id] = $articulo;
            }
            $numero = Correlativo::siguiente('documento_venta', $datos['tipo']);
            $documentoId = Database::insertar('documentos_venta', [
                'tipo_documento_id' => $tipo['id'], 'numero' => $numero, 'cliente_id' => $cliente['id'],
                'fecha' => $datos['fecha'] . ' ' . date('H:i:s'), 'caja_id' => $caja['id'],
                'usuario_id' => Auth::id(), 'nivel_precio_id' => $nivel['id'], 'condicion_pago' => $datos['condicion_pago'],
                'moneda_id' => $moneda['id'], 'tasa_cambio' => 1, 'subtotal' => $subtotal / 100,
                'monto_exento' => $exento / 100, 'monto_iva' => $iva / 100, 'total' => ($subtotal + $iva) / 100,
                'estado' => 'emitido', 'observaciones' => $datos['observaciones'],
                'solicitud_id' => $datos['solicitud_id'], 'solicitud_hash' => $hash,
                'cliente_nombre' => $cliente['nombre'], 'cliente_documento' => $cliente['documento'],
                'cliente_direccion' => $cliente['direccion'], 'cliente_telefono' => $cliente['telefono'],
                'usuario_nombre' => Auth::usuario()['nombre_completo'],
                'numero_control' => $datos['tipo'] === 'factura' ? $datos['numero_control'] : null,
                'tasa_ves' => $tasaVes['tasa'] ?? null,
                'tasa_ves_vigente_desde' => $tasaVes['vigente_desde'] ?? null,
            ]);
            if ($datos['tipo'] === 'factura') {
                Database::insertar('cuentas_por_cobrar', [
                    'documento_id' => $documentoId, 'cliente_id' => $cliente['id'],
                    'monto_original' => ($subtotal + $iva) / 100, 'saldo' => ($subtotal + $iva) / 100,
                    'fecha_emision' => $datos['fecha'], 'fecha_vencimiento' => $datos['fecha_vencimiento'],
                    'estado' => 'pendiente',
                ]);
            }
            foreach ($productos as $item) {
                $articulo = $item['articulo_id'] !== null ? $articulos[$item['articulo_id']] : null;
                Database::insertar('documento_venta_detalles', [
                    'documento_id' => $documentoId, 'articulo_id' => $item['articulo_id'],
                    'codigo' => $articulo['codigo'] ?? null, 'descripcion' => $articulo['nombre'] ?? $item['nombre'],
                    'cantidad' => $item['cantidad'], 'precio_unitario' => $item['precio_unitario'],
                    'exento' => $item['iva'] == 0 ? 1 : 0, 'tasa_iva' => $item['iva'],
                    'monto_iva' => $item['monto_iva'] / 100, 'subtotal' => $item['subtotal'] / 100,
                    'total' => ($item['subtotal'] + $item['monto_iva']) / 100,
                ]);
                if (in_array($datos['tipo'], ['nota_entrega', 'factura'], true) && $articulo !== null && (int) $articulo['maneja_stock'] === 1) {
                    Inventario::registrarMovimiento((int) $articulo['id'], 'salida', 'venta', $item['cantidad'], (float) $articulo['costo_promedio'], null, $documentoId);
                }
            }
            Database::insertar('bitacora', [
                'usuario_id' => Auth::id(), 'tabla' => 'documentos_venta', 'registro_id' => $documentoId,
                'accion' => 'crear', 'datos' => json_encode(['tipo' => $datos['tipo'], 'numero' => $numero], JSON_UNESCAPED_UNICODE),
            ]);
            if ($datos['tipo'] === 'factura') Contabilidad::venta($documentoId);
            return $this->obtener($documentoId);
        });
        Response::creado($documento, 'Documento emitido.');
    }

    public function ver(Request $request): void
    {
        Response::ok($this->obtener((int) $request->parametro('id')));
    }

    public function verCobro(Request $request): void
    {
        $documento = $this->obtener((int) $request->parametro('id'));
        if ($documento['tipo'] !== 'factura' || $documento['condicion_pago'] !== 'credito' || $documento['saldo'] === null) {
            throw new ApiException('Factura a crédito no encontrada.', 404);
        }
        Response::ok($documento);
    }

    public function abonar(Request $request): void
    {
        $cuerpo = $request->cuerpo();
        foreach (['solicitud_id', 'referencia'] as $campo) {
            if (isset($cuerpo[$campo]) && !is_string($cuerpo[$campo])) {
                throw new ApiException('Los datos del abono no son válidos.', 422);
            }
        }
        $datos = Validator::validar($cuerpo, [
            'solicitud_id' => 'requerido|texto|min:36|max:36',
            'forma_pago_id' => 'requerido|entero|min:1',
            'monto' => 'requerido|decimal|min:0.01|max:999999999999.99',
            'referencia' => 'opcional|texto|max:60',
        ]);
        if (!preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i', $datos['solicitud_id'])
            || round($datos['monto'], 2) != $datos['monto']) {
            throw new ApiException('El identificador o el monto del abono no es válido.', 422);
        }
        $id = (int) $request->parametro('id');
        $hash = hash('sha256', json_encode(['documento_id' => $id, 'datos' => $datos], JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION | JSON_THROW_ON_ERROR));
        $documento = Database::transaccion(function () use ($id, $datos, $hash): array {
            $cuenta = Database::primero(
                "SELECT c.id, c.saldo, c.estado, dv.estado AS estado_documento, dv.caja_id
                 FROM cuentas_por_cobrar c JOIN documentos_venta dv ON dv.id = c.documento_id
                 JOIN tipos_documento td ON td.id = dv.tipo_documento_id
                 WHERE c.documento_id = :id AND td.codigo = 'factura' AND dv.condicion_pago = 'credito'
                 FOR UPDATE",
                ['id' => $id]
            );
            if ($cuenta === null) {
                throw new ApiException('Factura a crédito no encontrada.', 404);
            }
            $previo = Database::primero('SELECT documento_id, usuario_id, solicitud_hash FROM pagos WHERE solicitud_id = :solicitud', [
                'solicitud' => $datos['solicitud_id'],
            ]);
            if ($previo !== null) {
                if ((int) $previo['documento_id'] !== $id || (int) $previo['usuario_id'] !== Auth::id() || $previo['solicitud_hash'] !== $hash) {
                    throw new ApiException('El identificador ya corresponde a otro abono.', 409);
                }
                return $this->obtener($id);
            }
            if ($cuenta['estado_documento'] !== 'emitido' || !in_array($cuenta['estado'], ['pendiente', 'parcial', 'vencida'], true)) {
                throw new ApiException('Esta factura no admite abonos.', 409);
            }
            $saldo = (int) round((float) $cuenta['saldo'] * 100);
            $monto = (int) round($datos['monto'] * 100);
            if ($monto > $saldo) {
                throw new ApiException('El abono no puede superar el saldo pendiente.', 422);
            }
            $forma = Database::primero('SELECT id, requiere_referencia FROM formas_pago WHERE id = :id AND activa = 1', ['id' => $datos['forma_pago_id']]);
            $moneda = Database::primero("SELECT id FROM monedas WHERE codigo = 'USD' AND es_base = 1 AND activa = 1");
            if (!$forma || !$moneda || ((int) $forma['requiere_referencia'] === 1 && !$datos['referencia'])) {
                throw new ApiException('Seleccione una forma de pago activa e indique la referencia requerida.', 422);
            }
            $pagoId = Database::insertar('pagos', [
                'documento_id' => $id, 'forma_pago_id' => $forma['id'], 'moneda_id' => $moneda['id'],
                'monto' => $monto / 100, 'tasa_cambio' => 1, 'monto_base' => $monto / 100,
                'referencia' => $datos['referencia'], 'fecha' => date('Y-m-d H:i:s'),
                'caja_id' => $cuenta['caja_id'], 'usuario_id' => Auth::id(),
                'solicitud_id' => $datos['solicitud_id'], 'solicitud_hash' => $hash,
            ]);
            Contabilidad::pago($pagoId);
            $restante = $saldo - $monto;
            Database::actualizar('cuentas_por_cobrar', ['saldo' => $restante / 100, 'estado' => $restante === 0 ? 'pagada' : 'parcial'], 'id = :id', ['id' => $cuenta['id']]);
            if ($restante === 0) {
                Database::actualizar('documentos_venta', ['estado' => 'pagado'], 'id = :id', ['id' => $id]);
            }
            Database::insertar('bitacora', [
                'usuario_id' => Auth::id(), 'tabla' => 'documentos_venta', 'registro_id' => $id,
                'accion' => 'actualizar', 'datos' => json_encode(['operacion' => 'abono', 'monto_usd' => $monto / 100, 'saldo_usd' => $restante / 100], JSON_UNESCAPED_UNICODE),
            ]);
            return $this->obtener($id);
        });
        Response::creado($documento, 'Abono registrado.');
    }

    private function obtener(int $id): array
    {
        $documento = Database::primero(
            'SELECT dv.id, td.codigo AS tipo, dv.numero, dv.fecha,
                    COALESCE(dv.cliente_nombre, p.nombre) AS cliente_nombre,
                    COALESCE(dv.cliente_documento, CONCAT(p.tipo_documento, \'-\', p.numero_documento)) AS cliente_documento,
                    COALESCE(dv.cliente_direccion, p.direccion) AS cliente_direccion,
                    COALESCE(dv.cliente_telefono, p.telefono) AS cliente_telefono,
                    COALESCE(dv.usuario_nombre, u.nombre_completo) AS usuario_nombre, dv.condicion_pago,
                    dv.subtotal, dv.monto_iva, dv.total, dv.estado, dv.observaciones,
                    dv.numero_control, dv.tasa_ves, dv.tasa_ves_vigente_desde,
                    cxc.saldo, cxc.estado AS estado_cobro, cxc.fecha_vencimiento,
                    c.nombre AS caja, m.codigo AS moneda
             FROM documentos_venta dv JOIN tipos_documento td ON td.id = dv.tipo_documento_id
             JOIN clientes cl ON cl.id = dv.cliente_id JOIN personas p ON p.id = cl.persona_id
             JOIN usuarios u ON u.id = dv.usuario_id JOIN monedas m ON m.id = dv.moneda_id
             LEFT JOIN cajas c ON c.id = dv.caja_id
             LEFT JOIN cuentas_por_cobrar cxc ON cxc.documento_id = dv.id
             WHERE dv.id = :id AND td.codigo IN (\'factura\', \'nota_entrega\', \'presupuesto\')',
            ['id' => $id]
        );
        if ($documento === null) {
            throw new ApiException('Documento no encontrado.', 404);
        }
        $documento['productos'] = Database::consultar(
            'SELECT d.articulo_id, COALESCE(d.codigo, a.codigo) AS codigo, d.descripcion, d.cantidad,
                    d.precio_unitario, d.tasa_iva, d.subtotal, d.monto_iva, d.total
             FROM documento_venta_detalles d LEFT JOIN articulos a ON a.id = d.articulo_id
             WHERE d.documento_id = :id ORDER BY d.id',
            ['id' => $id]
        );
        $documento['pagos'] = Database::consultar(
            'SELECT p.monto, p.monto_base, p.fecha, p.referencia, fp.nombre AS forma_pago, m.codigo AS moneda
             FROM pagos p JOIN formas_pago fp ON fp.id = p.forma_pago_id
             JOIN monedas m ON m.id = p.moneda_id
             WHERE p.documento_id = :id ORDER BY p.id',
            ['id' => $id]
        );
        return $documento;
    }
}
