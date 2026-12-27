<?php

/**
 * ClientesController.php
 *
 * Manejo de clientes: listar, ver por documento, crear, actualizar y desactivar.
 * Revisar duplicados por documento y la normalización del RIF/CI en entradas.
 */

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Auth;
use App\Core\Database;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;

final class ClientesController
{
    public function listar(Request $request): void
    {
        $pagina = max(1, (int) $request->query('pagina', 1));
        $porPagina = min(100, max(1, (int) $request->query('por_pagina', 20)));
        $buscar = trim((string) $request->query('buscar', ''));

        $where = 'activo = 1';
        $params = [];
        if ($buscar !== '') {
            // Buscar por nombre, número de documento (solo números) o documento formateado (TIPO-numero)
            // Usamos nombres de parámetros distintos para evitar errores de PDO con parámetros repetidos.
            $where .= ' AND (nombre LIKE :b1 OR numero_documento LIKE :b2 OR documento LIKE :b3)';
            $params['b1'] = '%' . $buscar . '%';
            $params['b2'] = '%' . $buscar . '%';
            $params['b3'] = '%' . $buscar . '%';
        }

        $total = (int) (Database::primero("SELECT COUNT(*) AS n FROM v_clientes WHERE $where", $params)['n'] ?? 0);

        $sql = "SELECT * FROM v_clientes WHERE $where ORDER BY nombre LIMIT :limite OFFSET :salto";
        $stmt = Database::conexion()->prepare($sql);
        foreach ($params as $k => $v) {
            $stmt->bindValue(":$k", $v);
        }
        $stmt->bindValue(':limite', $porPagina, \PDO::PARAM_INT);
        $stmt->bindValue(':salto', ($pagina - 1) * $porPagina, \PDO::PARAM_INT);
        $stmt->execute();

        Response::paginado($stmt->fetchAll(), $total, $pagina, $porPagina);
    }

    public function ver(Request $request): void
    {
        $cliente = Database::primero('SELECT * FROM v_clientes WHERE id = :id', ['id' => (int) $request->parametro('id')]);
        if ($cliente === null) {
            throw new ApiException('Cliente no encontrado.', 404);
        }

        Response::ok($cliente);
    }

    /** Busqueda por documento, usada al facturar y al emitir constancias. */
    public function porDocumento(Request $request): void
    {
        $cliente = Database::primero(
            'SELECT * FROM v_clientes WHERE tipo_documento = :tipo AND numero_documento = :numero',
            [
                'tipo'   => strtoupper((string) $request->parametro('tipo')),
                'numero' => preg_replace('/\D/', '', (string) $request->parametro('numero')),
            ]
        );

        if ($cliente === null) {
            throw new ApiException('Cliente no encontrado.', 404);
        }

        Response::ok($cliente);
    }

    public function crear(Request $request): void
    {
        $datos = $this->validarEntrada($request->cuerpo());

        $id = Database::transaccion(function () use ($datos) {
            $personaId = $this->obtenerOCrearPersona($datos);

            $existente = Database::primero('SELECT id FROM clientes WHERE persona_id = :p', ['p' => $personaId]);
            if ($existente !== null) {
                throw new ApiException('Ya existe un cliente con ese documento.', 409);
            }

            $clienteId = Database::insertar('clientes', [
                'persona_id'      => $personaId,
                'limite_credito'  => $datos['limite_credito'] ?? 0,
                'dias_credito'    => $datos['dias_credito'] ?? 0,
                'nivel_precio_id' => $datos['nivel_precio_id'] ?? null,
                'notas'           => $datos['notas'] ?? null,
            ]);

            Database::insertar('bitacora', [
                'usuario_id'  => Auth::id(),
                'tabla'       => 'clientes',
                'registro_id' => $clienteId,
                'accion'      => 'crear',
                'datos'       => json_encode($datos, JSON_UNESCAPED_UNICODE),
            ]);

            return $clienteId;
        });

        Response::creado(Database::primero('SELECT * FROM v_clientes WHERE id = :id', ['id' => $id]));
    }

    public function actualizar(Request $request): void
    {
        $id = (int) $request->parametro('id');
        $cliente = Database::primero('SELECT * FROM clientes WHERE id = :id', ['id' => $id]);
        if ($cliente === null) {
            throw new ApiException('Cliente no encontrado.', 404);
        }

        $datos = $this->validarEntrada($request->cuerpo());
        $cuerpo = $request->cuerpo();

        // El modal de edición no envía los datos de crédito: hay que conservarlos.
        $conservar = static fn (string $clave, mixed $actual): mixed =>
            array_key_exists($clave, $cuerpo) ? ($datos[$clave] ?? null) : $actual;

        Database::transaccion(function () use ($cliente, $datos, $id, $conservar) {
            $numero = preg_replace('/\D/', '', $datos['numero_documento']);

            // El documento puede corregirse, pero no puede chocar con otra persona.
            $duplicado = Database::primero(
                'SELECT id FROM personas
                 WHERE tipo_documento = :tipo AND numero_documento = :numero AND id <> :id',
                ['tipo' => $datos['tipo_documento'], 'numero' => $numero, 'id' => $cliente['persona_id']]
            );
            if ($duplicado !== null) {
                throw new ApiException('Ya existe otra persona registrada con ese documento.', 409);
            }

            Database::actualizar('personas', [
                'tipo_documento'   => $datos['tipo_documento'],
                'numero_documento' => $numero,
                'nombre'           => $datos['nombre'],
                'telefono'         => $datos['telefono'] ?? null,
                'correo'           => $datos['correo'] ?? null,
                'direccion'        => $datos['direccion'] ?? null,
                'estado_civil'     => $datos['estado_civil'] ?? null,
                'genero'           => $datos['genero'] ?? null,
            ], 'id = :pid', ['pid' => $cliente['persona_id']]);

            Database::actualizar('clientes', [
                'limite_credito'  => $conservar('limite_credito', $cliente['limite_credito']),
                'dias_credito'    => $conservar('dias_credito', $cliente['dias_credito']),
                'nivel_precio_id' => $conservar('nivel_precio_id', $cliente['nivel_precio_id']),
                'notas'           => $conservar('notas', $cliente['notas']),
            ], 'id = :cid', ['cid' => $id]);

            Database::insertar('bitacora', [
                'usuario_id'  => Auth::id(),
                'tabla'       => 'clientes',
                'registro_id' => $id,
                'accion'      => 'actualizar',
                'datos'       => json_encode($datos, JSON_UNESCAPED_UNICODE),
            ]);
        });

        Response::ok(Database::primero('SELECT * FROM v_clientes WHERE id = :id', ['id' => $id]), 'Cliente actualizado.');
    }

    /** Baja logica: el historico de facturas debe conservarse. */
    public function desactivar(Request $request): void
    {
        $id = (int) $request->parametro('id');
        $filas = Database::ejecutar('UPDATE clientes SET activo = 0 WHERE id = :id', ['id' => $id]);
        if ($filas === 0) {
            throw new ApiException('Cliente no encontrado.', 404);
        }

        Database::insertar('bitacora', [
            'usuario_id'  => Auth::id(),
            'tabla'       => 'clientes',
            'registro_id' => $id,
            'accion'      => 'eliminar',
        ]);

        Response::ok(null, 'Cliente desactivado.');
    }

    private function validarEntrada(array $cuerpo): array
    {
        return Validator::validar($cuerpo, [
            'tipo_documento'   => 'requerido|en:V,E,P,J,G,C',
            'numero_documento' => 'requerido|texto|max:20',
            'nombre'           => 'requerido|texto|min:3|max:150',
            'telefono'         => 'opcional|texto|max:30',
            'correo'           => 'opcional|correo|max:120',
            'direccion'        => 'opcional|texto|max:255',
            'estado_civil'     => 'opcional|en:soltero,casado,divorciado,viudo,concubinato',
            'genero'           => 'opcional|en:femenino,masculino',
            'limite_credito'   => 'opcional|decimal|min:0',
            'dias_credito'     => 'opcional|entero|min:0|max:365',
            'nivel_precio_id'  => 'opcional|entero|min:1',
            'notas'            => 'opcional|texto|max:1000',
        ]);
    }

    /** Reutiliza la persona si ya existe (puede ser proveedor o firmante). */
    private function obtenerOCrearPersona(array $datos): int
    {
        $numero = preg_replace('/\D/', '', $datos['numero_documento']);

        $persona = Database::primero(
            'SELECT id FROM personas WHERE tipo_documento = :tipo AND numero_documento = :numero',
            ['tipo' => $datos['tipo_documento'], 'numero' => $numero]
        );

        if ($persona !== null) {
            $actualizar = [
                'nombre'       => $datos['nombre'],
                'telefono'     => $datos['telefono'] ?? null,
                'correo'       => $datos['correo'] ?? null,
                'direccion'    => $datos['direccion'] ?? null,
                'estado_civil' => $datos['estado_civil'] ?? null,
            ];
            if ($datos['genero'] !== null) {
                $actualizar['genero'] = $datos['genero'];
            }

            Database::actualizar('personas', $actualizar, 'id = :id', ['id' => $persona['id']]);

            return (int) $persona['id'];
        }

        return Database::insertar('personas', [
            'tipo_documento'   => $datos['tipo_documento'],
            'numero_documento' => $numero,
            'nombre'           => $datos['nombre'],
            'telefono'         => $datos['telefono'] ?? null,
            'correo'           => $datos['correo'] ?? null,
            'direccion'        => $datos['direccion'] ?? null,
            'estado_civil'     => $datos['estado_civil'] ?? null,
            'genero'           => $datos['genero'] ?? null,
        ]);
    }
}
