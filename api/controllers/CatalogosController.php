<?php

/**
 * CatalogosController.php
 *
 * Expones endpoints para catálogos y tasas. Revisar excepciones y permisos en
 * llamadas POST/PUT que modifican datos.
 */

namespace App\Controllers;

use App\Core\Auth;
use App\Core\Database;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;

final class CatalogosController
{
    /** Todos los catalogos que el frontend necesita al iniciar. */
    public function todos(Request $request): void
    {
        Response::ok([
            'departamentos'    => Database::consultar('SELECT id, letra, nombre FROM departamentos WHERE activo = 1 ORDER BY letra'),
            'unidades'         => Database::consultar('SELECT id, codigo, nombre FROM unidades_medida ORDER BY nombre'),
            'niveles_precio'   => Database::consultar('SELECT id, codigo, nombre FROM niveles_precio ORDER BY orden'),
            'cajas'            => Database::consultar('SELECT id, codigo, nombre FROM cajas WHERE activa = 1'),
            'formas_pago'      => Database::consultar('SELECT id, codigo, nombre, requiere_referencia FROM formas_pago WHERE activa = 1'),
            'tipos_documento'  => Database::consultar('SELECT id, codigo, nombre FROM tipos_documento'),
            'tipos_constancia' => Database::consultar('SELECT id, codigo, nombre, categoria, max_firmantes FROM tipos_constancia WHERE activo = 1'),
            'monedas'          => Database::consultar('SELECT id, codigo, nombre, simbolo, es_base FROM monedas WHERE activa = 1'),
            'tasas'            => Database::consultar('SELECT codigo, simbolo, tasa FROM v_tasas_vigentes'),
            'negocio'          => Database::primero('SELECT rif, nombre, direccion, telefono, correo, logo FROM negocio WHERE id = 1'),
        ]);
    }

    public function tasas(Request $request): void
    {
        Response::ok(Database::consultar('SELECT moneda_id, codigo, simbolo, tasa, vigente_desde FROM v_tasas_vigentes'));
    }

    /** Nueva vigencia por moneda; conserva el historico para reimprimir documentos. */
    public function guardarTasas(Request $request): void
    {
        $tasas = $request->cuerpo('tasas');
        if (!is_array($tasas) || $tasas === []) {
            Response::error('Debe enviar al menos una tasa.', 422);
        }

        Database::transaccion(function () use ($tasas) {
            $ahora = date('Y-m-d H:i:s');
            foreach ($tasas as $item) {
                $datos = Validator::validar((array) $item, [
                    'codigo' => 'requerido|texto|max:3',
                    'tasa'   => 'requerido|decimal|min:0.000001',
                ]);

                $moneda = Database::primero('SELECT id FROM monedas WHERE codigo = :c', ['c' => strtoupper($datos['codigo'])]);
                if ($moneda === null) {
                    continue;
                }

                Database::ejecutar(
                    'INSERT INTO tasas_cambio (moneda_id, tasa, vigente_desde, usuario_id)
                     VALUES (:m, :t, :f, :u)
                     ON DUPLICATE KEY UPDATE tasa = VALUES(tasa), usuario_id = VALUES(usuario_id)',
                    ['m' => $moneda['id'], 't' => $datos['tasa'], 'f' => $ahora, 'u' => Auth::id() ?: null]
                );
            }
        });

        Response::ok(Database::consultar('SELECT codigo, simbolo, tasa FROM v_tasas_vigentes'), 'Tasas actualizadas.');
    }
}
