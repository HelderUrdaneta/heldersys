<?php

/**
 * Response.php
 *
 * Utilidades para enviar respuestas JSON estandarizadas (ok, creado, paginado).
 * Funcional: revisar envoltura de respuesta (exito/mensaje/datos) cuando el
 * frontend espera claves distintas; errores HTTP deben mapearse correctamente.
 */

namespace App\Core;

final class Response
{
    public static function json(mixed $datos, int $estado = 200): void
    {
        http_response_code($estado);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode($datos, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    public static function ok(mixed $datos = null, string $mensaje = ''): void
    {
        self::json(['exito' => true, 'mensaje' => $mensaje, 'datos' => $datos]);
    }

    public static function creado(mixed $datos = null, string $mensaje = 'Registro creado.'): void
    {
        self::json(['exito' => true, 'mensaje' => $mensaje, 'datos' => $datos], 201);
    }

    /** @param array<string,string> $errores */
    public static function error(string $mensaje, int $estado = 400, array $errores = []): void
    {
        self::json(['exito' => false, 'mensaje' => $mensaje, 'errores' => $errores], $estado);
    }

    public static function paginado(array $items, int $total, int $pagina, int $porPagina): void
    {
        self::json([
            'exito' => true,
            'datos' => $items,
            'paginacion' => [
                'total'      => $total,
                'pagina'     => $pagina,
                'por_pagina' => $porPagina,
                'paginas'    => (int) ceil($total / max($porPagina, 1)),
            ],
        ]);
    }
}
