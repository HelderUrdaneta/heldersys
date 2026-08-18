<?php

/**
 * ProveedoresController.php
 *
 * Endpoints para proveedores. Atención a creación desde UI y validaciones de
 * documento y datos de contacto.
 */

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Auth;
use App\Core\Database;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;

final class ProveedoresController
{
    public function listar(): void
    {
        // Devuelve una lista corta de proveedores activos para llenar selects y datalists
        $filas = Database::consultar(
            'SELECT pr.id AS rol_id, p.id AS persona_id, p.tipo_documento, p.numero_documento, CONCAT(p.tipo_documento, "-", p.numero_documento) AS documento, p.nombre, p.telefono, COALESCE((SELECT d.calle FROM direcciones d WHERE d.persona_id = p.id AND d.activo = 1 ORDER BY d.creado_en DESC LIMIT 1), p.direccion) AS direccion FROM proveedores pr JOIN personas p ON p.id = pr.persona_id WHERE pr.activo = 1 ORDER BY p.nombre LIMIT 500'
        );

        Response::ok($filas);
    }
    public function crear(Request $request): void
    {
        if (Auth::usuario() === null) {
            throw new ApiException('Sesión no iniciada o expirada.', 401);
        }

        $datos = Validator::validar($request->cuerpo(), [
            'tipo_documento'   => 'requerido|en:V,E,P,J,G',
            'numero_documento' => 'requerido|texto|max:20',
            'nombre'           => 'requerido|texto|min:3|max:150',
            'telefono'         => 'opcional|texto|max:30',
            'correo'           => 'opcional|correo|max:120',
            'direccion'        => 'opcional|texto|max:255',
            'contacto'         => 'opcional|texto|max:255',
        ]);

        $id = Database::transaccion(function () use ($datos) {
            $personaId = $this->obtenerOCrearPersona($datos);

            $existente = Database::primero('SELECT id FROM proveedores WHERE persona_id = :p', ['p' => $personaId]);
            if ($existente !== null) {
                throw new ApiException('Ya existe un proveedor con ese documento.', 409);
            }

            $provId = Database::insertar('proveedores', [
                'persona_id' => $personaId,
                'contacto'   => $datos['contacto'] ?? null,
            ]);

            Database::insertar('bitacora', [
                'usuario_id'  => Auth::id(),
                'tabla'       => 'proveedores',
                'registro_id' => $provId,
                'accion'      => 'crear',
                'datos'       => json_encode($datos, JSON_UNESCAPED_UNICODE),
            ]);

            return $provId;
        });

        // Devolver la persona asociada con el id del proveedor creado.
        $fila = Database::primero('SELECT p.id AS persona_id, pr.id AS rol_id, p.tipo_documento, p.numero_documento, CONCAT(p.tipo_documento, "-", p.numero_documento) AS documento, p.nombre, p.telefono, p.correo, COALESCE((SELECT d.calle FROM direcciones d WHERE d.persona_id = p.id AND d.activo = 1 ORDER BY d.creado_en DESC LIMIT 1), p.direccion) AS direccion FROM personas p JOIN proveedores pr ON pr.persona_id = p.id WHERE pr.id = :id', ['id' => $id]);

        Response::creado($fila);
    }

    /** Crear o actualizar persona base. Copia la logica usada por ClientesController::obtenerOCrearPersona */
    private function obtenerOCrearPersona(array $datos): int
    {
        // Permitir guiones en RIF/rótulos jurídicos (p.ej. 12345678-9)
        $numero = preg_replace('/[^0-9-]/', '', strtoupper($datos['numero_documento']));

        $persona = Database::primero(
            'SELECT id FROM personas WHERE tipo_documento = :tipo AND numero_documento = :numero',
            ['tipo' => $datos['tipo_documento'], 'numero' => $numero]
        );

        if ($persona !== null) {
            Database::actualizar('personas', [
                'nombre'       => $datos['nombre'],
                'telefono'     => $datos['telefono'] ?? null,
                'correo'       => $datos['correo'] ?? null,
                'direccion'    => $datos['direccion'] ?? null,
            ], 'id = :id', ['id' => $persona['id']]);

            return (int) $persona['id'];
        }

        return Database::insertar('personas', [
            'tipo_documento'   => $datos['tipo_documento'],
            'numero_documento' => $numero,
            'nombre'           => $datos['nombre'],
            'telefono'         => $datos['telefono'] ?? null,
            'correo'           => $datos['correo'] ?? null,
            'direccion'        => $datos['direccion'] ?? null,
        ]);
    }
}
