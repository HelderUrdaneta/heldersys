<?php

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Auth;
use App\Core\Correlativo;
use App\Core\Database;
use App\Core\Contabilidad;
use App\Core\ImagenesArticulo;
use App\Core\Inventario;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;

final class ComprasController
{
    public function crear(Request $request): void
    {
        Response::creado($this->registrar(ImagenesArticulo::datos($request)), 'Factura de compra registrada.');
    }

    private function registrar(array $cuerpo): array
    {
        foreach (['numero_factura', 'fecha'] as $campo) {
            if (isset($cuerpo[$campo]) && !is_string($cuerpo[$campo])) {
                throw new ApiException('Los datos de la factura no son válidos.', 422);
            }
        }
        $datos = Validator::validar($cuerpo, [
            'persona_id'     => 'requerido|entero|min:1',
            'numero_factura' => 'requerido|texto|min:1|max:30',
            'fecha'          => 'requerido|texto|min:10|max:10',
        ]);
        $fecha = \DateTimeImmutable::createFromFormat('!Y-m-d', $datos['fecha']);
        if (!$fecha || $fecha->format('Y-m-d') !== $datos['fecha']) {
            throw new ApiException('La fecha de la factura no es válida.', 422);
        }
        if (!isset($cuerpo['productos']) || !is_array($cuerpo['productos']) || $cuerpo['productos'] === []) {
            throw new ApiException('Agregue al menos un producto a la factura.', 422);
        }

        $productos = [];
        $archivosEsperados = [];
        $subtotal = $exento = $iva = 0.0;
        foreach (array_values($cuerpo['productos']) as $indice => $producto) {
            if (!is_array($producto)) {
                throw new ApiException('El producto ' . ($indice + 1) . ' no es válido.', 422);
            }
            foreach (['departamento', 'nombre', 'codigo_barras'] as $campo) {
                if (isset($producto[$campo]) && !is_string($producto[$campo])) {
                    throw new ApiException('Los datos del producto ' . ($indice + 1) . ' no son válidos.', 422);
                }
            }
            if (isset($producto['exento']) && !is_scalar($producto['exento'])) {
                throw new ApiException('La condición de exención no es válida.', 422);
            }
            $item = Validator::validar($producto, [
                'articulo_id'     => 'opcional|entero|min:1',
                'departamento'    => 'opcional|texto|max:1',
                'nombre'          => 'opcional|texto|max:150',
                'cantidad'        => 'requerido|decimal|min:0.001|max:10000000',
                'costo_unitario'  => 'requerido|decimal|min:0|max:100000000',
                'exento'          => 'requerido|en:0,1',
                'tasa_iva_compra' => 'requerido|decimal|min:0|max:100',
                'tasa_iva_venta'  => 'requerido|decimal|min:0|max:100',
                'codigo_barras'   => 'opcional|texto|max:50',
            ]);
            if ($item['articulo_id'] === null && (empty($item['departamento']) || mb_strlen($item['nombre'] ?? '') < 2)) {
                throw new ApiException('Indique el departamento y nombre del producto ' . ($indice + 1) . '.', 422);
            }
            if ($item['articulo_id'] === null && (int) $item['exento'] === 1
                && !str_ends_with($item['nombre'], '(E)') && mb_strlen($item['nombre']) > 146) {
                throw new ApiException('El nombre del producto exento es demasiado largo.', 422);
            }
            $precios = $producto['precios'] ?? null;
            if (!is_array($precios)) {
                throw new ApiException('Indique los precios del producto ' . ($indice + 1) . '.', 422);
            }
            $item['precios'] = Validator::validar($precios, [
                'detal'       => 'requerido|decimal|min:0|max:100000000',
                'mayor'       => 'opcional|decimal|min:0|max:100000000',
                'mayor_mayor' => 'opcional|decimal|min:0|max:100000000',
            ]);
            if (round($item['cantidad'], 3) != $item['cantidad'] || round($item['costo_unitario'], 4) != $item['costo_unitario']
                || round($item['tasa_iva_compra'], 2) != $item['tasa_iva_compra'] || round($item['tasa_iva_venta'], 2) != $item['tasa_iva_venta']) {
                throw new ApiException('La cantidad admite hasta 3 decimales, el costo hasta 4 y los impuestos hasta 2.', 422);
            }
            foreach ($item['precios'] as $precio) {
                if ($precio !== null && round($precio, 4) != $precio) {
                    throw new ApiException('Los precios admiten hasta 4 decimales.', 422);
                }
            }
            $item['exento'] = (int) $item['exento'];
            $item['campo_imagen'] = ImagenesArticulo::adjunta($producto) ? 'imagen_' . $indice : null;
            if ($item['campo_imagen'] !== null) {
                $archivosEsperados[] = $item['campo_imagen'];
            }
            $item['subtotal'] = round($item['cantidad'] * $item['costo_unitario'], 2);
            $item['monto_iva'] = $item['exento'] ? 0.0 : round($item['subtotal'] * $item['tasa_iva_compra'] / 100, 2);
            $item['total'] = $item['subtotal'] + $item['monto_iva'];
            $subtotal += $item['subtotal'];
            $exento += $item['exento'] ? $item['subtotal'] : 0;
            $iva += $item['monto_iva'];
            $productos[] = $item;
        }
        if ($subtotal + $iva > 999999999999.99) {
            throw new ApiException('El total excede el límite permitido.', 422);
        }
        ImagenesArticulo::validarArchivos($archivosEsperados);

        return ImagenesArticulo::transaccion(function (array &$imagenes) use ($datos, $productos, $subtotal, $exento, $iva): array {
            $proveedorId = Inventario::proveedorDePersona($datos['persona_id']);

            if (Database::primero('SELECT id FROM compras WHERE proveedor_id = :proveedor AND numero_factura = :numero', [
                'proveedor' => $proveedorId, 'numero' => $datos['numero_factura'],
            ]) !== null) {
                throw new ApiException('Ya existe una factura con ese número para este proveedor.', 409);
            }
            $monedas = Database::consultar('SELECT id, codigo FROM monedas WHERE es_base = 1 AND activa = 1');
            if (count($monedas) !== 1 || $monedas[0]['codigo'] !== 'USD') {
                throw new ApiException('La factura requiere USD como única moneda base activa.', 422);
            }
            $niveles = Database::consultar("SELECT codigo FROM niveles_precio WHERE codigo IN ('detal','mayor','mayor_mayor')");
            if (count($niveles) !== 3) {
                throw new ApiException('Faltan niveles de precio en la configuración.', 422);
            }
            $compraId = Database::insertar('compras', [
                'proveedor_id' => $proveedorId,
                'numero_factura' => $datos['numero_factura'],
                'fecha' => $datos['fecha'],
                'moneda_id' => $monedas[0]['id'],
                'tasa_cambio' => 1,
                'subtotal' => $subtotal,
                'monto_exento' => $exento,
                'monto_iva' => $iva,
                'total' => $subtotal + $iva,
                'usuario_id' => Auth::id(),
            ]);
            $articulos = [];
            foreach ($productos as $item) {
                $articulo = $this->prepararArticulo($item, $proveedorId);
                $articuloId = (int) $articulo['id'];
                $stock = (float) $articulo['stock_actual'];
                if ($stock < 0) {
                    throw new ApiException('El producto tiene existencias negativas y requiere un ajuste previo.', 422);
                }
                $nuevoCosto = ($stock * (float) $articulo['costo_promedio'] + $item['cantidad'] * $item['costo_unitario']) / ($stock + $item['cantidad']);
                $cambios = [
                    'costo_promedio' => round($nuevoCosto, 4),
                    'tasa_iva_compra' => $item['tasa_iva_compra'],
                    'tasa_iva_venta' => $item['tasa_iva_venta'],
                ];
                if ($item['campo_imagen'] !== null) {
                    $cambios['imagen'] = ImagenesArticulo::guardar($item['campo_imagen']);
                    $imagenes[] = $cambios['imagen'];
                }
                Database::actualizar('articulos', $cambios, 'id = :id', ['id' => $articuloId]);
                Inventario::guardarPrecios($articuloId, $item['precios']);
                if ($item['codigo_barras'] !== null) {
                    $barra = Database::primero('SELECT articulo_id FROM articulo_codigos_barra WHERE codigo = :codigo', ['codigo' => $item['codigo_barras']]);
                    if ($barra !== null && (int) $barra['articulo_id'] !== $articuloId) {
                        throw new ApiException('El código de barras ya pertenece a otro artículo.', 409);
                    }
                    if ($barra === null) {
                        Database::insertar('articulo_codigos_barra', ['articulo_id' => $articuloId, 'codigo' => $item['codigo_barras']]);
                    }
                }
                Database::insertar('compra_detalles', [
                    'compra_id' => $compraId,
                    'articulo_id' => $articuloId,
                    'cantidad' => $item['cantidad'],
                    'costo_unitario' => $item['costo_unitario'],
                    'exento' => $item['exento'],
                    'tasa_iva' => $item['exento'] ? 0 : $item['tasa_iva_compra'],
                    'monto_iva' => $item['monto_iva'],
                    'subtotal' => $item['subtotal'],
                    'total' => $item['total'],
                ]);
                Inventario::registrarMovimiento($articuloId, 'entrada', 'compra', $item['cantidad'], $item['costo_unitario'], null, $compraId);
                $articulos[] = ['id' => $articuloId, 'codigo' => $articulo['codigo']];
            }
            Database::insertar('bitacora', [
                'usuario_id' => Auth::id(),
                'tabla' => 'compras',
                'registro_id' => $compraId,
                'accion' => 'crear',
                'datos' => json_encode(['numero_factura' => $datos['numero_factura'], 'total' => $subtotal + $iva], JSON_UNESCAPED_UNICODE),
            ]);

            Contabilidad::compra($compraId);
            return ['id' => $compraId, 'numero_factura' => $datos['numero_factura'], 'total' => $subtotal + $iva, 'articulos' => $articulos];
        });
    }

    private function prepararArticulo(array $item, int $proveedorId): array
    {
        if ($item['articulo_id'] !== null) {
            $articulo = Database::primero(
                "SELECT id, codigo, stock_actual, costo_promedio FROM articulos
                 WHERE id = :id AND activo = 1 AND tipo = 'producto' AND maneja_stock = 1 FOR UPDATE",
                ['id' => $item['articulo_id']]
            );
            if ($articulo === null) {
                throw new ApiException('El producto seleccionado no está disponible.', 422);
            }
            return $articulo;
        }
        $depto = Database::primero('SELECT id, letra FROM departamentos WHERE letra = :letra AND activo = 1', ['letra' => $item['departamento']]);
        if ($depto === null) {
            throw new ApiException('El departamento del producto no es válido.', 422);
        }
        $codigo = Correlativo::codigoArticulo($depto['letra'], 'producto');
        $nombre = $item['nombre'];
        if ($item['exento'] && !str_ends_with($nombre, '(E)')) {
            $nombre .= ' (E)';
        }
        $id = Database::insertar('articulos', [
            'tipo' => 'producto', 'codigo' => $codigo, 'departamento_id' => $depto['id'],
            'nombre' => $nombre, 'exento' => $item['exento'], 'tasa_iva_compra' => $item['tasa_iva_compra'],
            'tasa_iva_venta' => $item['tasa_iva_venta'], 'costo_promedio' => 0,
            'stock_actual' => 0, 'proveedor_id' => $proveedorId, 'maneja_stock' => 1,
        ]);
        return ['id' => $id, 'codigo' => $codigo, 'stock_actual' => 0, 'costo_promedio' => 0];
    }
}
