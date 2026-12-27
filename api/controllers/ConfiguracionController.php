<?php

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Auth;
use App\Core\Database;
use App\Core\ImagenesArticulo;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;

final class ConfiguracionController
{
    public function ver(Request $request): void
    {
        $datos=Database::primero('SELECT * FROM negocio WHERE id=1');
        if (!$datos) throw new ApiException('No está configurado el negocio.',404);
        Response::ok($datos);
    }

    public function guardar(Request $request): void
    {
        $cuerpo=ImagenesArticulo::datos($request);
        foreach (['rif','nombre','representante','direccion','telefono','correo','observaciones'] as $campo) {
            if (isset($cuerpo[$campo]) && !is_string($cuerpo[$campo])) throw new ApiException('Los datos del negocio no son válidos.',422);
        }
        $datos=Validator::validar($cuerpo, ['rif'=>'requerido|texto|max:20','nombre'=>'requerido|texto|max:150',
            'representante'=>'requerido|texto|max:150','direccion'=>'requerido|texto|max:255','telefono'=>'opcional|texto|max:30',
            'correo'=>'opcional|correo|max:120','observaciones'=>'opcional|texto|max:10000']);
        if (!preg_match('/^[VEJGP]-\d{5,12}(?:-\d)?$/i',$datos['rif'])) throw new ApiException('El RIF no tiene un formato válido.',422);
        $adjunta=ImagenesArticulo::adjunta($cuerpo);
        ImagenesArticulo::validarArchivos($adjunta?['logo']:[]);
        ImagenesArticulo::transaccion(function(array &$imagenes) use ($datos,$adjunta): void {
            if (!Database::primero('SELECT id FROM negocio WHERE id=1 FOR UPDATE')) throw new ApiException('No está configurado el negocio.',404);
            if ($adjunta) { $datos['logo']=ImagenesArticulo::guardar('logo'); $imagenes[]=$datos['logo']; }
            Database::actualizar('negocio',$datos,'id=1');
            Database::insertar('bitacora',['usuario_id'=>Auth::id(),'tabla'=>'negocio','registro_id'=>1,'accion'=>'actualizar',
                'datos'=>json_encode($datos,JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)]);
        });
        $this->ver($request);
    }
}
