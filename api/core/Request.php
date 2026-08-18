<?php

/**
 * Request.php
 *
 * Encapsula la petición HTTP entrante: query params, ruta y cuerpo JSON.
 * Funcional: validar que Request::cuerpo() devuelva array antes de usarlo; si
 * recibes null o string, revisar Content-Type y el parser JSON.
 */

namespace App\Core;

final class Request
{
    private array $cuerpo;
    private array $parametros = [];

    public function __construct()
    {
        $this->cuerpo = $this->leerCuerpo();
    }

    private function leerCuerpo(): array
    {
        $tipo = $_SERVER['CONTENT_TYPE'] ?? '';

        if (str_contains($tipo, 'application/json')) {
            $bruto = file_get_contents('php://input') ?: '';
            if ($bruto === '') {
                return [];
            }
            $datos = json_decode($bruto, true);
            if (!is_array($datos)) {
                throw new ApiException('El cuerpo de la peticion no es JSON valido.', 400);
            }

            return $datos;
        }

        return $_POST;
    }

    public function metodo(): string
    {
        return strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
    }

    public function ruta(): string
    {
        $uri = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
        $base = rtrim(dirname($_SERVER['SCRIPT_NAME'] ?? ''), '/\\');
        if ($base !== '' && str_starts_with($uri, $base)) {
            $uri = substr($uri, strlen($base));
        }

        return '/' . trim($uri, '/');
    }

    public function cuerpo(?string $clave = null, mixed $porDefecto = null): mixed
    {
        if ($clave === null) {
            return $this->cuerpo;
        }

        return $this->cuerpo[$clave] ?? $porDefecto;
    }

    public function query(string $clave, mixed $porDefecto = null): mixed
    {
        return $_GET[$clave] ?? $porDefecto;
    }

    public function parametro(string $clave, mixed $porDefecto = null): mixed
    {
        return $this->parametros[$clave] ?? $porDefecto;
    }

    public function definirParametros(array $parametros): void
    {
        $this->parametros = $parametros;
    }

    public function encabezado(string $nombre): ?string
    {
        $clave = 'HTTP_' . str_replace('-', '_', strtoupper($nombre));

        return $_SERVER[$clave] ?? $_SERVER['REDIRECT_' . $clave] ?? null;
    }

    public function ip(): ?string
    {
        return $_SERVER['REMOTE_ADDR'] ?? null;
    }
}
