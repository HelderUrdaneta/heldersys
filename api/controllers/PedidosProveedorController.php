<?php

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Auth;
use App\Core\Correlativo;
use App\Core\Database;
use App\Core\Inventario;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;

final class PedidosProveedorController
{
    public function crear(Request $request): void
    {
        $cuerpo = $request->cuerpo();
        if (!isset($cuerpo['fecha']) || !is_string($cuerpo['fecha'])) {
            throw new ApiException('La fecha del pedido no es válida.', 422);
        }
        $datos = Validator::validar($cuerpo, [
            'persona_id' => 'requerido|entero|min:1',
            'fecha' => 'requerido|texto|min:10|max:10',
        ]);
        $fecha = \DateTimeImmutable::createFromFormat('!Y-m-d', $datos['fecha']);
        if (!$fecha || $fecha->format('Y-m-d') !== $datos['fecha']) {
            throw new ApiException('La fecha del pedido no es válida.', 422);
        }
        if (!isset($cuerpo['productos']) || !is_array($cuerpo['productos']) || $cuerpo['productos'] === []) {
            throw new ApiException('Agregue al menos un producto al pedido.', 422);
        }
        if (count($cuerpo['productos']) > 500) {
            throw new ApiException('El pedido admite hasta 500 productos.', 422);
        }
        $productos = [];
        foreach (array_values($cuerpo['productos']) as $indice => $producto) {
            if (!is_array($producto)
                || (isset($producto['nombre']) && !is_string($producto['nombre']))
                || (isset($producto['presentacion']) && !is_string($producto['presentacion']))
                || (isset($producto['observaciones']) && !is_string($producto['observaciones']))) {
                throw new ApiException('Los datos del producto ' . ($indice + 1) . ' no son válidos.', 422);
            }
            $item = Validator::validar($producto, [
                'articulo_id' => 'opcional|entero|min:1',
                'nombre' => 'opcional|texto|min:1|max:150',
                'cantidad' => 'requerido|decimal|min:0.001|max:10000000',
                'presentacion' => 'opcional|texto|en:unidad,caja,paquete,otro',
                'observaciones' => 'opcional|texto|max:255',
            ]);
            if ($item['articulo_id'] === null && $item['nombre'] === null) {
                throw new ApiException('Indique el nombre del producto ' . ($indice + 1) . '.', 422);
            }
            if (round($item['cantidad'], 3) != $item['cantidad']) {
                throw new ApiException('La cantidad admite hasta tres decimales.', 422);
            }
            $productos[] = $item;
        }

        $pedido = Database::transaccion(function () use ($datos, $productos): array {
            $proveedorId = Inventario::proveedorDePersona($datos['persona_id']);
            $numero = Correlativo::siguiente('pedido_proveedor', 'pedido');
            $pedidoId = Database::insertar('pedidos_proveedor', [
                'proveedor_id' => $proveedorId,
                'numero' => $numero,
                'fecha' => $datos['fecha'],
                'estado' => 'borrador',
                'usuario_id' => Auth::id(),
            ]);
            foreach ($productos as $item) {
                $articulo = null;
                if ($item['articulo_id'] !== null) {
                    $articulo = Database::primero(
                        "SELECT id, codigo, nombre FROM articulos WHERE id = :id AND activo = 1 AND tipo = 'producto' FOR UPDATE",
                        ['id' => $item['articulo_id']]
                    );
                    if ($articulo === null) {
                        throw new ApiException('Uno de los productos seleccionados ya no está disponible.', 422);
                    }
                }
                Database::insertar('pedido_detalles', [
                    'pedido_id' => $pedidoId,
                    'articulo_id' => $articulo['id'] ?? null,
                    'nombre' => $articulo['nombre'] ?? $item['nombre'],
                    'codigo' => $articulo['codigo'] ?? null,
                    'cantidad' => $item['cantidad'],
                    'presentacion' => $item['presentacion'],
                    'observaciones' => $item['observaciones'],
                ]);
            }
            Database::insertar('bitacora', [
                'usuario_id' => Auth::id(),
                'tabla' => 'pedidos_proveedor',
                'registro_id' => $pedidoId,
                'accion' => 'crear',
                'datos' => json_encode(['numero' => $numero], JSON_UNESCAPED_UNICODE),
            ]);
            return $this->obtener($pedidoId);
        });
        Response::creado($pedido, 'Pedido guardado.');
    }

    public function ver(Request $request): void
    {
        Response::ok($this->obtener((int) $request->parametro('id')));
    }

    private function obtener(int $id): array
    {
        $pedido = Database::primero(
            "SELECT pe.id, pe.numero, pe.fecha, pe.estado, p.nombre AS proveedor_nombre,
                    CONCAT(p.tipo_documento, '-', p.numero_documento) AS proveedor_documento,
                    p.telefono AS proveedor_telefono, p.correo AS proveedor_correo,
                    COALESCE((SELECT d.calle FROM direcciones d WHERE d.persona_id = p.id AND d.activo = 1 ORDER BY d.creado_en DESC LIMIT 1), p.direccion) AS proveedor_direccion
             FROM pedidos_proveedor pe
             JOIN proveedores pr ON pr.id = pe.proveedor_id
             JOIN personas p ON p.id = pr.persona_id
             WHERE pe.id = :id",
            ['id' => $id]
        );
        if ($pedido === null) {
            throw new ApiException('Pedido no encontrado.', 404);
        }
        $pedido['productos'] = Database::consultar(
            'SELECT pd.articulo_id, COALESCE(pd.nombre, a.nombre) AS nombre, COALESCE(pd.codigo, a.codigo) AS codigo,
                    pd.cantidad, pd.presentacion, pd.observaciones
             FROM pedido_detalles pd LEFT JOIN articulos a ON a.id = pd.articulo_id
             WHERE pd.pedido_id = :id ORDER BY pd.id',
            ['id' => $id]
        );
        return $pedido;
    }
}
