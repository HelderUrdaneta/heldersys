<?php

namespace App\Core;

final class Inventario
{
    private const NIVELES = ['detal', 'mayor', 'mayor_mayor'];

    public static function proveedorDePersona(int $personaId): int
    {
        $persona = Database::primero(
            'SELECT p.id FROM personas p WHERE p.id = :id AND p.activo = 1
             AND (EXISTS (SELECT 1 FROM clientes c WHERE c.persona_id = p.id AND c.activo = 1)
               OR EXISTS (SELECT 1 FROM proveedores pr WHERE pr.persona_id = p.id AND pr.activo = 1))
             FOR UPDATE',
            ['id' => $personaId]
        );
        if ($persona === null) {
            throw new ApiException('Seleccione un cliente o proveedor activo.', 422);
        }
        $proveedor = Database::primero('SELECT id, activo FROM proveedores WHERE persona_id = :id', ['id' => $personaId]);
        if ($proveedor !== null && !(int) $proveedor['activo']) {
            throw new ApiException('El proveedor está inactivo.', 422);
        }
        return $proveedor !== null
            ? (int) $proveedor['id']
            : Database::insertar('proveedores', ['persona_id' => $personaId]);
    }

    public static function registrarMovimiento(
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

        Database::ejecutar('UPDATE articulos SET stock_actual = :saldo WHERE id = :id', [
            'saldo' => $saldo,
            'id' => $articuloId,
        ]);
    }

    public static function guardarPrecios(int $articuloId, mixed $precios): void
    {
        if (!is_array($precios)) {
            return;
        }

        $niveles = Database::consultar('SELECT id, codigo FROM niveles_precio');
        $mapa = array_column($niveles, 'id', 'codigo');
        foreach (self::NIVELES as $nivel) {
            if (!isset($precios[$nivel]) || !is_numeric($precios[$nivel])) {
                continue;
            }

            Database::ejecutar(
                'INSERT INTO articulo_precios (articulo_id, nivel_precio_id, precio, vigente_desde)
                 VALUES (:a, :n, :p, NOW())
                 ON DUPLICATE KEY UPDATE precio = VALUES(precio)',
                ['a' => $articuloId, 'n' => $mapa[$nivel], 'p' => (float) $precios[$nivel]]
            );
        }
    }
}
