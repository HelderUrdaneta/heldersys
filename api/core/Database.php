<?php

/**
 * Database.php
 *
 * Abstracción para acceso a la base de datos usando PDO.
 * Funcional: centraliza conexiones, consultas simples y transacciones.
 * Puntos a chequear en errores:
 *  - revisa DSN en Config si hay problemas de conexión
 *  - asegurar que los placeholders y tipos sean correctos para evitar errores de binding
 */

namespace App\Core;

use PDO;
use PDOException;

final class Database
{
    private static ?PDO $conexion = null;

    public static function conexion(): PDO
    {
        if (self::$conexion instanceof PDO) {
            return self::$conexion;
        }

        $cfg = Config::get('db');
        $dsn = sprintf(
            'mysql:host=%s;port=%d;dbname=%s;charset=%s',
            $cfg['host'],
            $cfg['port'],
            $cfg['database'],
            $cfg['charset']
        );

        try {
            self::$conexion = new PDO($dsn, $cfg['user'], $cfg['password'], [
                PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES   => false,
                PDO::ATTR_STRINGIFY_FETCHES  => false,
            ]);
        } catch (PDOException $e) {
            throw new ApiException('No se pudo conectar a la base de datos.', 500, $e);
        }

        return self::$conexion;
    }

    /** @param array<string,mixed> $params */
    public static function consultar(string $sql, array $params = []): array
    {
        $stmt = self::conexion()->prepare($sql);
        $stmt->execute($params);

        return $stmt->fetchAll();
    }

    /** @param array<string,mixed> $params */
    public static function primero(string $sql, array $params = []): ?array
    {
        $stmt = self::conexion()->prepare($sql);
        $stmt->execute($params);
        $fila = $stmt->fetch();

        return $fila === false ? null : $fila;
    }

    /** @param array<string,mixed> $params */
    public static function ejecutar(string $sql, array $params = []): int
    {
        $stmt = self::conexion()->prepare($sql);
        $stmt->execute($params);

        return $stmt->rowCount();
    }

    /** @param array<string,mixed> $datos */
    public static function insertar(string $tabla, array $datos): int
    {
        $columnas = array_keys($datos);
        $sql = sprintf(
            'INSERT INTO `%s` (%s) VALUES (%s)',
            $tabla,
            implode(', ', array_map(static fn ($c) => "`$c`", $columnas)),
            implode(', ', array_map(static fn ($c) => ":$c", $columnas))
        );
        self::ejecutar($sql, $datos);

        return (int) self::conexion()->lastInsertId();
    }

    /** @param array<string,mixed> $datos */
    public static function actualizar(string $tabla, array $datos, string $where, array $params = []): int
    {
        $sets = implode(', ', array_map(static fn ($c) => "`$c` = :$c", array_keys($datos)));

        return self::ejecutar("UPDATE `$tabla` SET $sets WHERE $where", $datos + $params);
    }

    public static function transaccion(callable $callback): mixed
    {
        $pdo = self::conexion();
        $pdo->beginTransaction();
        try {
            $resultado = $callback($pdo);
            $pdo->commit();

            return $resultado;
        } catch (\Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }
    }
}
