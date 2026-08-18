<?php

/**
 * Correlativo.php
 *
 * Generador de números correlativos/contador para documentos. Verificar
 * colisiones y concurrencia si las transacciones fallan.
 */

namespace App\Core;

final class Correlativo
{
    /**
     * Reserva el siguiente numero de forma segura. Debe llamarse dentro de una
     * transaccion: bloquea la fila hasta el commit para evitar saltos/duplicados.
     */
    public static function siguiente(string $ambito, string $clave): string
    {
        $pdo = Database::conexion();
        if (!$pdo->inTransaction()) {
            throw new ApiException('Los correlativos deben reservarse dentro de una transaccion.', 500);
        }

        $fila = Database::primero(
            'SELECT id, prefijo, longitud, ultimo_numero FROM correlativos
             WHERE ambito = :ambito AND clave = :clave FOR UPDATE',
            ['ambito' => $ambito, 'clave' => $clave]
        );

        if ($fila === null) {
            throw new ApiException("No existe correlativo para $ambito/$clave.", 500);
        }

        $numero = (int) $fila['ultimo_numero'] + 1;
        Database::ejecutar(
            'UPDATE correlativos SET ultimo_numero = :numero WHERE id = :id',
            ['numero' => $numero, 'id' => $fila['id']]
        );

        return $fila['prefijo'] . str_pad((string) $numero, (int) $fila['longitud'], '0', STR_PAD_LEFT);
    }

    /** Codigo de articulo: P001 para productos, SP001 para servicios. */
    public static function codigoArticulo(string $letraDepartamento, string $tipo): string
    {
        $clave = $tipo === 'servicio' ? 'S' . $letraDepartamento : $letraDepartamento;

        return self::siguiente('articulo', $clave);
    }
}
