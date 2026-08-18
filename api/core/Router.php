<?php

/**
 * Router.php
 *
 * Resuelve rutas y aplica middleware/permiso. Errores comunes: rutas no
 * coincidentes (404) o método HTTP inválido (405). Verificar patrón de ruta
 * y parámetros al depurar.
 */

namespace App\Core;

final class Router
{
    /** @var array<string, array<int, array{patron:string, parametros:string[], accion:callable|array, permiso:?string}>> */
    private array $rutas = [];

    public function get(string $ruta, callable|array $accion, ?string $permiso = null): void
    {
        $this->registrar('GET', $ruta, $accion, $permiso);
    }

    public function post(string $ruta, callable|array $accion, ?string $permiso = null): void
    {
        $this->registrar('POST', $ruta, $accion, $permiso);
    }

    public function put(string $ruta, callable|array $accion, ?string $permiso = null): void
    {
        $this->registrar('PUT', $ruta, $accion, $permiso);
    }

    public function delete(string $ruta, callable|array $accion, ?string $permiso = null): void
    {
        $this->registrar('DELETE', $ruta, $accion, $permiso);
    }

    private function registrar(string $metodo, string $ruta, callable|array $accion, ?string $permiso): void
    {
        $parametros = [];
        $patron = preg_replace_callback(
            '#\{(\w+)\}#',
            static function (array $m) use (&$parametros): string {
                $parametros[] = $m[1];

                return '([^/]+)';
            },
            '/' . trim($ruta, '/')
        );

        $this->rutas[$metodo][] = [
            'patron'     => '#^' . $patron . '$#',
            'parametros' => $parametros,
            'accion'     => $accion,
            'permiso'    => $permiso,
        ];
    }

    public function despachar(Request $request): void
    {
        $metodo = $request->metodo();
        $ruta = $request->ruta();

        foreach ($this->rutas[$metodo] ?? [] as $definicion) {
            if (!preg_match($definicion['patron'], $ruta, $coincidencias)) {
                continue;
            }

            array_shift($coincidencias);
            $request->definirParametros(array_combine($definicion['parametros'], $coincidencias) ?: []);

            if ($definicion['permiso'] !== null) {
                Auth::exigirPermiso($definicion['permiso']);
            }

            $accion = $definicion['accion'];
            if (is_array($accion)) {
                [$clase, $metodoClase] = $accion;
                $accion = [new $clase(), $metodoClase];
            }

            $accion($request);

            return;
        }

        throw new ApiException('Recurso no encontrado.', 404);
    }
}
