<?php

/**
 * ArticulosController.php
 *
 * CRUD de artículos (inventario). Revisar validaciones de stock y ajustes si
 * aparecen inconsistencias en cantidades o movimientos.
 */

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Auth;
use App\Core\Correlativo;
use App\Core\Database;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;

final class ArticulosController
{
    private const NIVELES = ['detal', 'mayor', 'mayor_mayor'];

    public function listar(Request $request): void
    {
        $where = ['1 = 1'];
        $params = [];

        if (($depto = $request->query('departamento')) !== null && $depto !== '') {
            $where[] = 'departamento = :depto';
            $params['depto'] = strtoupper((string) $depto);
        }
        if (($tipo = $request->query('tipo')) !== null && $tipo !== '') {
            $where[] = 'tipo = :tipo';
            $params['tipo'] = $tipo;
        }
        if (($buscar = trim((string) $request->query('buscar', ''))) !== '') {
            $where[] = '(nombre LIKE :b1 OR codigo LIKE :b2 OR descripcion LIKE :b3)';
            $params['b1'] = "%$buscar%";
            $params['b2'] = "%$buscar%";
            $params['b3'] = "%$buscar%";
        }
        if ((string) $request->query('solo_alerta', '') === '1') {
            $where[] = 'en_alerta = 1';
        }

        $condicion = implode(' AND ', $where);
        $total = (int) (Database::primero("SELECT COUNT(*) AS n FROM v_articulos_catalogo WHERE $condicion", $params)['n'] ?? 0);

        $pagina = max(1, (int) $request->query('pagina', 1));
        $porPagina = min(100, max(1, (int) $request->query('por_pagina', 10)));

        $stmt = Database::conexion()->prepare(
            "SELECT * FROM v_articulos_catalogo WHERE $condicion ORDER BY codigo LIMIT :limite OFFSET :salto"
        );
        foreach ($params as $clave => $valor) {
            $stmt->bindValue(":$clave", $valor);
        }
        $stmt->bindValue(':limite', $porPagina, \PDO::PARAM_INT);
        $stmt->bindValue(':salto', ($pagina - 1) * $porPagina, \PDO::PARAM_INT);
        $stmt->execute();

        Response::paginado($stmt->fetchAll(), $total, $pagina, $porPagina);
    }

    /** Baja lógica: el historial de ventas y el kardex deben conservarse. */
    public function desactivar(Request $request): void
    {
        $id = (int) $request->parametro('id');
        if (Database::ejecutar('UPDATE articulos SET activo = 0 WHERE id = :id', ['id' => $id]) === 0) {
            throw new ApiException('Artículo no encontrado.', 404);
        }

        Database::insertar('bitacora', [
            'usuario_id'  => Auth::id(),
            'tabla'       => 'articulos',
            'registro_id' => $id,
            'accion'      => 'eliminar',
        ]);

        Response::ok(null, 'Artículo desactivado.');
    }

    public function ver(Request $request): void
    {
        $articulo = Database::primero(
            'SELECT * FROM v_articulos_catalogo WHERE id = :id',
            ['id' => (int) $request->parametro('id')]
        );

        if ($articulo === null) {
            throw new ApiException('Articulo no encontrado.', 404);
        }

        $articulo['codigos_barra'] = array_column(
            Database::consultar('SELECT codigo FROM articulo_codigos_barra WHERE articulo_id = :id', ['id' => $articulo['id']]),
            'codigo'
        );

        Response::ok($articulo);
    }

    public function crear(Request $request): void
    {
        $datos = $this->validarEntrada($request->cuerpo());

        $id = Database::transaccion(function () use ($datos, $request) {
            $depto = Database::primero(
                'SELECT id, letra FROM departamentos WHERE id = :id AND activo = 1',
                ['id' => $datos['departamento_id']]
            );
            if ($depto === null) {
                throw new ApiException('Departamento invalido.', 422);
            }

            $codigo = Correlativo::codigoArticulo($depto['letra'], $datos['tipo']);
            $esServicio = $datos['tipo'] === 'servicio';

            // El sufijo (E) marca visualmente los articulos exentos.
            $nombre = trim($datos['nombre']);
            if (!empty($datos['exento']) && !str_ends_with($nombre, '(E)')) {
                $nombre .= ' (E)';
            }

            $articuloId = Database::insertar('articulos', [
                'tipo'            => $datos['tipo'],
                'codigo'          => $codigo,
                'departamento_id' => $depto['id'],
                'nombre'          => $nombre,
                'descripcion'     => $datos['descripcion'] ?? null,
                'unidad_id'       => $datos['unidad_id'] ?? null,
                'exento'          => $datos['exento'] ?? 0,
                'tasa_iva_compra' => $datos['tasa_iva_compra'] ?? 16,
                'tasa_iva_venta'  => $datos['tasa_iva_venta'] ?? 16,
                'costo_promedio'  => $datos['costo'] ?? 0,
                'stock_actual'    => 0,
                'stock_critico'   => $datos['stock_critico'] ?? 0,
                'proveedor_id'    => $datos['proveedor_id'] ?? null,
                'imagen'          => $datos['imagen'] ?? null,
                'maneja_stock'    => $esServicio ? 0 : 1,
            ]);

            $this->guardarPrecios($articuloId, $request->cuerpo('precios', []));
            $this->guardarCodigosBarra($articuloId, $request->cuerpo('codigos_barra', []));

            $stockInicial = (float) ($datos['stock_inicial'] ?? 0);
            if (!$esServicio && $stockInicial > 0) {
                $this->registrarMovimiento($articuloId, 'entrada', 'inicial', $stockInicial, (float) ($datos['costo'] ?? 0), null);
            }

            return $articuloId;
        });

        Response::creado(Database::primero('SELECT * FROM v_articulos_catalogo WHERE id = :id', ['id' => $id]));
    }

    public function actualizar(Request $request): void
    {
        $id = (int) $request->parametro('id');
        if (Database::primero('SELECT id FROM articulos WHERE id = :id', ['id' => $id]) === null) {
            throw new ApiException('Articulo no encontrado.', 404);
        }

        $datos = $this->validarEntrada($request->cuerpo());

        Database::transaccion(function () use ($id, $datos, $request) {
            $nombre = trim($datos['nombre']);
            if (!empty($datos['exento']) && !str_ends_with($nombre, '(E)')) {
                $nombre .= ' (E)';
            }

            Database::actualizar('articulos', [
                'nombre'          => $nombre,
                'descripcion'     => $datos['descripcion'] ?? null,
                'unidad_id'       => $datos['unidad_id'] ?? null,
                'exento'          => $datos['exento'] ?? 0,
                'tasa_iva_compra' => $datos['tasa_iva_compra'] ?? 16,
                'tasa_iva_venta'  => $datos['tasa_iva_venta'] ?? 16,
                'stock_critico'   => $datos['stock_critico'] ?? 0,
                'proveedor_id'    => $datos['proveedor_id'] ?? null,
                'imagen'          => $datos['imagen'] ?? null,
            ], 'id = :id', ['id' => $id]);

            $this->guardarPrecios($id, $request->cuerpo('precios', []));
            $this->guardarCodigosBarra($id, $request->cuerpo('codigos_barra', []));
        });

        Response::ok(Database::primero('SELECT * FROM v_articulos_catalogo WHERE id = :id', ['id' => $id]), 'Articulo actualizado.');
    }

    public function ajustarStock(Request $request): void
    {
        $id = (int) $request->parametro('id');
        $datos = Validator::validar($request->cuerpo(), [
            'cantidad'    => 'requerido|decimal',
            'observacion' => 'requerido|texto|max:255',
        ]);

        Database::transaccion(function () use ($id, $datos) {
            $cantidad = (float) $datos['cantidad'];
            $tipo = $cantidad >= 0 ? 'entrada' : 'salida';
            $this->registrarMovimiento($id, $tipo, 'ajuste', abs($cantidad), 0, $datos['observacion']);
        });

        Response::ok(Database::primero('SELECT * FROM v_articulos_catalogo WHERE id = :id', ['id' => $id]), 'Stock ajustado.');
    }

    public function alertas(Request $request): void
    {
        Response::ok(Database::consultar('SELECT * FROM v_articulos_catalogo WHERE en_alerta = 1 ORDER BY codigo'));
    }

    private function registrarMovimiento(
        int $articuloId,
        string $tipo,
        string $origen,
        float $cantidad,
        float $costo,
        ?string $observacion,
        ?int $documentoId = null
    ): void {
        $articulo = Database::primero('SELECT stock_actual FROM articulos WHERE id = :id FOR UPDATE', ['id' => $articuloId]);
        if ($articulo === null) {
            throw new ApiException('Articulo no encontrado.', 404);
        }

        $saldo = (float) $articulo['stock_actual'] + ($tipo === 'salida' ? -$cantidad : $cantidad);
        if ($saldo < 0) {
            throw new ApiException('Stock insuficiente para la operacion.', 409);
        }

        Database::insertar('movimientos_inventario', [
            'articulo_id'      => $articuloId,
            'fecha'            => date('Y-m-d H:i:s'),
            'tipo'             => $tipo,
            'origen'           => $origen,
            'documento_id'     => $documentoId,
            'cantidad'         => $cantidad,
            'costo_unitario'   => $costo,
            'saldo_resultante' => $saldo,
            'usuario_id'       => Auth::id() ?: null,
            'observacion'      => $observacion,
        ]);

        Database::ejecutar(
            'UPDATE articulos SET stock_actual = :saldo WHERE id = :id',
            ['saldo' => $saldo, 'id' => $articuloId]
        );
    }

    /** Historifica precios: inserta una nueva vigencia en lugar de sobrescribir. */
    private function guardarPrecios(int $articuloId, mixed $precios): void
    {
        if (!is_array($precios)) {
            return;
        }

        $niveles = Database::consultar('SELECT id, codigo FROM niveles_precio');
        $mapa = array_column($niveles, 'id', 'codigo');
        $ahora = date('Y-m-d H:i:s');

        foreach (self::NIVELES as $nivel) {
            if (!isset($precios[$nivel]) || !is_numeric($precios[$nivel])) {
                continue;
            }

            Database::ejecutar(
                'INSERT INTO articulo_precios (articulo_id, nivel_precio_id, precio, vigente_desde)
                 VALUES (:a, :n, :p, :f)
                 ON DUPLICATE KEY UPDATE precio = VALUES(precio)',
                ['a' => $articuloId, 'n' => $mapa[$nivel], 'p' => (float) $precios[$nivel], 'f' => $ahora]
            );
        }
    }

    private function guardarCodigosBarra(int $articuloId, mixed $codigos): void
    {
        if (!is_array($codigos)) {
            return;
        }

        Database::ejecutar('DELETE FROM articulo_codigos_barra WHERE articulo_id = :id', ['id' => $articuloId]);
        foreach (array_filter(array_map('trim', $codigos)) as $codigo) {
            Database::ejecutar(
                'INSERT IGNORE INTO articulo_codigos_barra (articulo_id, codigo) VALUES (:a, :c)',
                ['a' => $articuloId, 'c' => $codigo]
            );
        }
    }

    private function validarEntrada(array $cuerpo): array
    {
        return Validator::validar($cuerpo, [
            'tipo'            => 'requerido|en:producto,servicio',
            'departamento_id' => 'requerido|entero|min:1',
            'nombre'          => 'requerido|texto|min:2|max:150',
            'descripcion'     => 'opcional|texto|max:2000',
            'unidad_id'       => 'opcional|entero|min:1',
            'exento'          => 'opcional|booleano',
            'tasa_iva_compra' => 'opcional|decimal|min:0|max:100',
            'tasa_iva_venta'  => 'opcional|decimal|min:0|max:100',
            'costo'           => 'opcional|decimal|min:0',
            'stock_inicial'   => 'opcional|decimal|min:0',
            'stock_critico'   => 'opcional|decimal|min:0',
            'proveedor_id'    => 'opcional|entero|min:1',
            'imagen'          => 'opcional|texto|max:255',
        ]);
    }
}
