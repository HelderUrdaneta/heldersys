<?php

/**
 * Validator.php
 *
 * Valida reglas simples para entradas (requerido, texto, entero, correo, etc.).
 * Funcional: cuando un campo falla validación, revisar los mensajes retornados
 * y el mapping de reglas; errores 422 provienen de aquí frecuentemente.
 */

namespace App\Core;

/**
 * Validador simple por reglas: 'requerido|entero|min:1|max:100|en:a,b'
 */
final class Validator
{
    private array $errores = [];
    private array $limpios = [];

    public function __construct(private array $datos)
    {
    }

    /** @param array<string,string> $reglas */
    public static function validar(array $datos, array $reglas): array
    {
        $v = new self($datos);
        foreach ($reglas as $campo => $regla) {
            $v->aplicar($campo, $regla);
        }

        if ($v->errores !== []) {
            throw new ApiException('Datos inválidos.', 422, null, $v->errores);
        }

        return $v->limpios;
    }

    private function aplicar(string $campo, string $regla): void
    {
        $reglas = explode('|', $regla);
        $valor = $this->datos[$campo] ?? null;
        $opcional = in_array('opcional', $reglas, true);

        if ($valor === null || $valor === '') {
            if (in_array('requerido', $reglas, true)) {
                $this->errores[$campo] = 'El campo es obligatorio.';

                return;
            }
            if ($opcional) {
                $this->limpios[$campo] = null;
            }

            return;
        }

        foreach ($reglas as $item) {
            [$nombre, $arg] = array_pad(explode(':', $item, 2), 2, null);

            switch ($nombre) {
                case 'entero':
                    if (filter_var($valor, FILTER_VALIDATE_INT) === false) {
                        $this->errores[$campo] = 'Debe ser un numero entero.';

                        return;
                    }
                    $valor = (int) $valor;
                    break;

                case 'decimal':
                    if (filter_var($valor, FILTER_VALIDATE_FLOAT) === false) {
                        $this->errores[$campo] = 'Debe ser un numero.';

                        return;
                    }
                    $valor = (float) $valor;
                    break;

                case 'texto':
                    $valor = trim((string) $valor);
                    break;

                case 'correo':
                    if (!filter_var($valor, FILTER_VALIDATE_EMAIL)) {
                        $this->errores[$campo] = 'Correo electronico invalido.';

                        return;
                    }
                    break;

                case 'fecha':
                    if (\DateTime::createFromFormat('Y-m-d', (string) $valor) === false) {
                        $this->errores[$campo] = 'Fecha invalida (formato AAAA-MM-DD).';

                        return;
                    }
                    break;

                case 'min':
                    // Solo compara como numero si una regla previa lo casteo (entero/decimal).
                    if (is_int($valor) || is_float($valor) ? $valor < (float) $arg : mb_strlen((string) $valor) < (int) $arg) {
                        $this->errores[$campo] = "Valor minimo: $arg.";

                        return;
                    }
                    break;

                case 'max':
                    if (is_int($valor) || is_float($valor) ? $valor > (float) $arg : mb_strlen((string) $valor) > (int) $arg) {
                        $this->errores[$campo] = "Valor maximo: $arg.";

                        return;
                    }
                    break;

                case 'en':
                    if (!in_array((string) $valor, explode(',', (string) $arg), true)) {
                        $this->errores[$campo] = 'Valor no permitido.';

                        return;
                    }
                    break;

                case 'booleano':
                    $valor = filter_var($valor, FILTER_VALIDATE_BOOL) ? 1 : 0;
                    break;

                case 'arreglo':
                    if (!is_array($valor) || $valor === []) {
                        $this->errores[$campo] = 'Debe contener al menos un elemento.';

                        return;
                    }
                    break;
            }
        }

        $this->limpios[$campo] = $valor;
    }
}
