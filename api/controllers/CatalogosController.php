<?php

/**
 * CatalogosController.php
 *
 * Expones endpoints para catálogos y tasas. Revisar excepciones y permisos en
 * llamadas POST/PUT que modifican datos.
 */

namespace App\Controllers;

use App\Core\Auth;
use App\Core\ApiException;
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
        if (!is_array($tasas) || $tasas === [] || count($tasas)>2) {
            throw new ApiException('Debe enviar las tasas de VES y/o COP.', 422);
        }
        $validadas=[];
        foreach ($tasas as $item) {
            if (!is_array($item) || !is_string($item['codigo'] ?? null)) throw new ApiException('La tasa no es válida.',422);
            $datos = Validator::validar($item, [
                    'codigo' => 'requerido|texto|max:3',
                    'tasa'   => 'requerido|decimal|min:0.000001|max:999999999999.999999',
                ]);
            $codigo=strtoupper($datos['codigo']);
            if (!in_array($codigo,['VES','COP'],true) || isset($validadas[$codigo]) || round($datos['tasa'],6)!=$datos['tasa']) {
                throw new ApiException('Moneda inválida, repetida o tasa con más de seis decimales.',422);
            }
            $validadas[$codigo]=$datos['tasa'];
        }
        ksort($validadas);
        Database::transaccion(function () use ($validadas) {
            foreach ($validadas as $codigo=>$tasa) {
                $moneda=Database::primero('SELECT id FROM monedas WHERE codigo=:c AND activa=1 FOR UPDATE',['c'=>$codigo]);
                if (!$moneda) throw new ApiException('La moneda no está activa o no existe.',422);
                $ahora=Database::primero('SELECT NOW(6) AS fecha')['fecha'];
                Database::insertar('tasas_cambio',['moneda_id'=>$moneda['id'],'tasa'=>$tasa,'vigente_desde'=>$ahora,'usuario_id'=>Auth::id()]);
                Database::insertar('bitacora',['usuario_id'=>Auth::id(),'tabla'=>'tasas_cambio','registro_id'=>null,'accion'=>'crear',
                    'datos'=>json_encode(['codigo'=>$codigo,'tasa'=>$tasa,'vigente_desde'=>$ahora],JSON_THROW_ON_ERROR)]);
            }
        });

        Response::ok(Database::consultar('SELECT codigo, simbolo, tasa FROM v_tasas_vigentes'), 'Tasas actualizadas.');
    }
}
