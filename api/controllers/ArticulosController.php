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
use App\Core\ImagenesArticulo;
use App\Core\Inventario;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;

final class ArticulosController
{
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
            "SELECT v_articulos_catalogo.*,
                    (SELECT a.imagen FROM articulos a WHERE a.id = v_articulos_catalogo.id) AS imagen
             FROM v_articulos_catalogo WHERE $condicion ORDER BY codigo LIMIT :limite OFFSET :salto"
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

        $detalle = Database::primero(
            'SELECT a.departamento_id, a.unidad_id, a.tasa_iva_compra, a.costo_promedio,
                    a.proveedor_id, a.imagen, p.id AS proveedor_persona_id, p.nombre AS proveedor_nombre
             FROM articulos a
             LEFT JOIN proveedores pr ON pr.id = a.proveedor_id
             LEFT JOIN personas p ON p.id = pr.persona_id
             WHERE a.id = :id',
            ['id' => $articulo['id']]
        );
        if ($detalle === null) {
            throw new ApiException('Articulo no encontrado.', 404);
        }
        $articulo = array_merge($articulo, $detalle);
        $articulo['codigos_barra'] = array_column(
            Database::consultar('SELECT codigo FROM articulo_codigos_barra WHERE articulo_id = :id ORDER BY id', ['id' => $articulo['id']]),
            'codigo'
        );

        Response::ok($articulo);
    }

    public function crear(Request $request): void
    {
        $entrada = ImagenesArticulo::datos($request);
        $adjunta = ImagenesArticulo::adjunta($entrada);
        ImagenesArticulo::validarArchivos($adjunta ? ['imagen'] : []);
        $datos = $this->validarEntrada($entrada);
        if ($datos['tipo'] === 'servicio') {
            if (!isset($entrada['precios']) || !is_array($entrada['precios'])) {
                throw new ApiException('Indique el precio del servicio.', 422);
            }
            $entrada['precios'] = Validator::validar($entrada['precios'], [
                'detal' => 'requerido|decimal|min:0|max:9999999999.9999',
                'mayor' => 'opcional|decimal|min:0|max:9999999999.9999',
                'mayor_mayor' => 'opcional|decimal|min:0|max:9999999999.9999',
            ]);
            foreach ($entrada['precios'] as $precio) {
                if ($precio !== null && round($precio, 4) != $precio) {
                    throw new ApiException('Los precios admiten hasta 4 decimales.', 422);
                }
            }
        }

        $id = ImagenesArticulo::transaccion(function (array &$imagenes) use ($datos, $entrada, $adjunta) {
            $depto = Database::primero(
                'SELECT id, letra FROM departamentos WHERE id = :id AND activo = 1',
                ['id' => $datos['departamento_id']]
            );
            if ($depto === null) {
                throw new ApiException('Departamento invalido.', 422);
            }

            $codigo = Correlativo::codigoArticulo($depto['letra'], $datos['tipo']);
            $esServicio = $datos['tipo'] === 'servicio';
            $proveedorId = $datos['proveedor_persona_id'] !== null
                ? Inventario::proveedorDePersona($datos['proveedor_persona_id'])
                : $datos['proveedor_id'];

            // El sufijo (E) marca visualmente los articulos exentos.
            $nombre = trim($datos['nombre']);
            if (!empty($datos['exento']) && !str_ends_with($nombre, '(E)')) {
                $nombre .= ' (E)';
            }

            $imagen = $datos['imagen'] ?? null;
            if ($adjunta) {
                $imagen = ImagenesArticulo::guardar('imagen');
                $imagenes[] = $imagen;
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
                'proveedor_id'    => $proveedorId,
                'imagen'          => $imagen,
                'maneja_stock'    => $esServicio ? 0 : 1,
            ]);

            Inventario::guardarPrecios($articuloId, $entrada['precios'] ?? []);
            $this->guardarCodigosBarra($articuloId, $entrada['codigos_barra'] ?? []);

            $stockInicial = (float) ($datos['stock_inicial'] ?? 0);
            if (!$esServicio && $stockInicial > 0) {
                Inventario::registrarMovimiento($articuloId, 'entrada', 'inicial', $stockInicial, (float) ($datos['costo'] ?? 0), null);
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

        $entrada = ImagenesArticulo::datos($request);
        $adjunta = ImagenesArticulo::adjunta($entrada);
        ImagenesArticulo::validarArchivos($adjunta ? ['imagen'] : []);
        $datos = $this->validarEntrada($entrada);

        ImagenesArticulo::transaccion(function (array &$imagenes) use ($id, $datos, $entrada, $adjunta) {
            $proveedorId = $datos['proveedor_persona_id'] !== null
                ? Inventario::proveedorDePersona($datos['proveedor_persona_id'])
                : $datos['proveedor_id'];
            $nombre = trim($datos['nombre']);
            if (!empty($datos['exento']) && !str_ends_with($nombre, '(E)')) {
                $nombre .= ' (E)';
            }

            $cambios = [
                'nombre'          => $nombre,
                'descripcion'     => $datos['descripcion'] ?? null,
                'unidad_id'       => $datos['unidad_id'] ?? null,
                'exento'          => $datos['exento'] ?? 0,
                'tasa_iva_compra' => $datos['tasa_iva_compra'] ?? 16,
                'tasa_iva_venta'  => $datos['tasa_iva_venta'] ?? 16,
                'stock_critico'   => $datos['stock_critico'] ?? 0,
                'proveedor_id'    => $proveedorId,
            ];
            if ($adjunta) {
                $cambios['imagen'] = ImagenesArticulo::guardar('imagen');
                $imagenes[] = $cambios['imagen'];
            } elseif (array_key_exists('imagen', $entrada)) {
                $cambios['imagen'] = $datos['imagen'];
            }
            Database::actualizar('articulos', $cambios, 'id = :id', ['id' => $id]);

            Inventario::guardarPrecios($id, $entrada['precios'] ?? []);
            if (isset($entrada['codigos_barra'])) {
                $this->guardarCodigosBarra($id, $entrada['codigos_barra']);
            }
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
            Inventario::registrarMovimiento($id, $tipo, 'ajuste', abs($cantidad), 0, $datos['observacion']);
        });

        Response::ok(Database::primero('SELECT * FROM v_articulos_catalogo WHERE id = :id', ['id' => $id]), 'Stock ajustado.');
    }

    public function alertas(Request $request): void
    {
        Response::ok(Database::consultar('SELECT * FROM v_articulos_catalogo WHERE en_alerta = 1 ORDER BY codigo'));
    }

    private function guardarCodigosBarra(int $articuloId, mixed $codigos): void
    {
        if (!is_array($codigos)) {
            throw new ApiException('Los códigos de barras no son válidos.', 422);
        }

        $limpios = [];
        foreach ($codigos as $codigo) {
            if (!is_string($codigo) || mb_strlen(trim($codigo)) > 50) {
                throw new ApiException('El código de barras no es válido.', 422);
            }
            $codigo = trim($codigo);
            if ($codigo !== '' && !in_array($codigo, $limpios, true)) {
                $existente = Database::primero('SELECT articulo_id FROM articulo_codigos_barra WHERE codigo = :codigo', ['codigo' => $codigo]);
                if ($existente !== null && (int) $existente['articulo_id'] !== $articuloId) {
                    throw new ApiException('El código de barras ya pertenece a otro artículo.', 409);
                }
                $limpios[] = $codigo;
            }
        }
        Database::ejecutar('DELETE FROM articulo_codigos_barra WHERE articulo_id = :id', ['id' => $articuloId]);
        foreach ($limpios as $codigo) {
            Database::ejecutar(
                'INSERT INTO articulo_codigos_barra (articulo_id, codigo) VALUES (:a, :c)',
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
            'proveedor_persona_id' => 'opcional|entero|min:1',
            'imagen'          => 'opcional|texto|max:255',
        ]);
    }
}
