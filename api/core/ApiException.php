<?php

/**
 * ApiException.php
 *
 * Excepción específica para respuestas API con código HTTP y mensaje.
 * Útil para mapear errores del dominio a respuestas JSON con estado adecuado.
 */

namespace App\Core;

class ApiException extends \RuntimeException
{
    /** @var array<string,string> */
    private array $errores;

    public function __construct(string $mensaje, int $codigo = 400, ?\Throwable $previa = null, array $errores = [])
    {
        parent::__construct($mensaje, $codigo, $previa);
        $this->errores = $errores;
    }

    /** @return array<string,string> */
    public function errores(): array
    {
        return $this->errores;
    }
}
