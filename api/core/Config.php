<?php

/**
 * Config.php
 *
 * Configuración de la aplicación (DB, rutas, opciones). Errores de conexión a
 * BD suelen originarse por valores erróneos aquí.
 */

namespace App\Core;

final class Config
{
    private static array $valores = [];

    public static function cargar(string $ruta): void
    {
        self::$valores = require $ruta;
    }

    public static function get(string $clave, mixed $porDefecto = null): mixed
    {
        $partes = explode('.', $clave);
        $actual = self::$valores;

        foreach ($partes as $parte) {
            if (!is_array($actual) || !array_key_exists($parte, $actual)) {
                return $porDefecto;
            }
            $actual = $actual[$parte];
        }

        return $actual;
    }
}
