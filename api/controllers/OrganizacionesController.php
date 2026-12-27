<?php

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Auth;
use App\Core\Database;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;

final class OrganizacionesController
{
    public function ver(Request $request): void
    {
        Response::ok(self::obtener((int) $request->parametro('id')));
    }

    public static function obtener(int $id): array
    {
        $fila = Database::primero(
            'SELECT o.id, o.tipo, COALESCE((SELECT d2.parroquia FROM direcciones d2 WHERE d2.organizacion_id = o.id AND d2.activo=1 ORDER BY d2.creado_en DESC LIMIT 1), o.parroquia) AS parroquia, COALESCE((SELECT d2.municipio FROM direcciones d2 WHERE d2.organizacion_id = o.id AND d2.activo=1 ORDER BY d2.creado_en DESC LIMIT 1), o.municipio) AS municipio, COALESCE((SELECT d2.estado FROM direcciones d2 WHERE d2.organizacion_id = o.id AND d2.activo=1 ORDER BY d2.creado_en DESC LIMIT 1), o.estado) AS estado, o.representante, o.representante_persona_id, o.observaciones, o.activo, p.id AS persona_id, p.tipo_documento, p.numero_documento, CONCAT(p.tipo_documento, "-", p.numero_documento) AS documento, p.nombre, p.telefono, p.correo, COALESCE((SELECT d.calle FROM direcciones d WHERE d.persona_id = p.id AND d.activo=1 ORDER BY d.creado_en DESC LIMIT 1), p.direccion) AS direccion FROM organizaciones o JOIN personas p ON p.id = o.persona_id WHERE o.id = :id',
            ['id' => $id]
        );
        if ($fila === null) throw new ApiException('Organización no encontrada.', 404);

        // incluir datos básicos del representante persona si existe
        if (!empty($fila['representante_persona_id'])) {
            $fila['representante_persona'] = Database::primero('SELECT id, tipo_documento, numero_documento, CONCAT(tipo_documento, "-", numero_documento) AS documento, nombre, telefono, correo FROM personas WHERE id = :id', ['id' => $fila['representante_persona_id']]);
        } else {
            $fila['representante_persona'] = null;
        }

        // Firmantes
        $firmantes = Database::consultar('SELECT f.id, f.cargo, f.telefono, f.orden, p.id AS persona_id, CONCAT(p.tipo_documento, "-", p.numero_documento) AS documento, p.nombre FROM organizacion_firmantes f LEFT JOIN personas p ON p.id = f.persona_id WHERE f.organizacion_id = :id ORDER BY f.orden', ['id' => $id]);

        // Logos
        $logos = Database::consultar('SELECT id, tipo, ruta FROM organizacion_logos WHERE organizacion_id = :id', ['id' => $id]);

        $fila['firmantes'] = $firmantes;
        $fila['logos'] = $logos;

        return $fila;
    }
    public function crear(Request $request): void
    {
        if (Auth::usuario() === null) {
            throw new ApiException('Sesión no iniciada.', 401);
        }

        $c = $this->validarEntrada($request->cuerpo());

        $id = Database::transaccion(function () use ($c) {
            // Determinar tipo y numero: si el formulario envía separado (tipo_documento + numero_documento)
            // respetamos exactamente lo ingresado en numero_documento (p.ej. 22222222-2).
            if (!empty($c['numero_documento'])) {
                $tipo = strtoupper($c['tipo_documento'] ?? '');
                // Conservar exactamente lo ingresado, solo quitar espacios alrededor
                $numero = trim($c['numero_documento']);
            } elseif (!empty($c['documento'])) {
                // Parse documento combinado: acepta 'J-12345678' o 'C12345678-2'
                $doc = preg_replace('/\s+/', '', strtoupper($c['documento']));
                if (strpos($doc, '-') !== false) {
                    [$tipo, $rest] = explode('-', $doc, 2);
                    $numero = $rest;
                } else {
                    $tipo = substr($doc, 0, 1);
                    $numero = substr($doc, 1);
                }
                // Mantener el formato tal cual (sin eliminar guiones)
                $numero = $numero;
            } else {
                $tipo = strtoupper($c['tipo_documento'] ?? '');
                $numero = '';
            }

            if ($tipo === '' || $numero === '') {
                throw new ApiException('Documento inválido.', 422);
            }

            // Reutilizar o crear persona
            $persona = Database::primero(
                'SELECT id FROM personas WHERE tipo_documento = :tipo AND numero_documento = :numero',
                ['tipo' => $tipo, 'numero' => $numero]
            );

            if ($persona !== null) {
                $personaId = (int) $persona['id'];
                Database::actualizar('personas', [
                    'nombre'    => $c['nombre'],
                    'telefono'  => $c['telefono'] ?? null,
                    'correo'    => $c['correo'] ?? null,
                    'direccion' => $c['direccion'] ?? null,
                ], 'id = :id', ['id' => $personaId]);
            } else {
                $personaId = Database::insertar('personas', [
                    'tipo_documento'   => $tipo,
                    'numero_documento' => $numero,
                    'nombre'           => $c['nombre'],
                    'telefono'         => $c['telefono'] ?? null,
                    'correo'           => $c['correo'] ?? null,
                    'direccion'        => $c['direccion'] ?? null,
                ]);
            }

            // Verificar que no exista ya una organización para esa persona
            $ex = Database::primero('SELECT id FROM organizaciones WHERE persona_id = :p', ['p' => $personaId]);
            if ($ex !== null) {
                throw new ApiException('Ya existe una organización registrada para ese documento.', 409);
            }

            $orgId = Database::insertar('organizaciones', [
                'persona_id' => $personaId,
                'tipo'       => $c['tipo'] ?? 'consejo_comunal',
                'parroquia'  => $c['parroquia'] ?? null,
                'municipio'  => $c['municipio'] ?? null,
                'estado'     => $c['estado'] ?? null,
                // Si se proporciona representante_persona_id preferimos almacenar solo el id
                // y no duplicar el nombre en el campo 'representante'.
                'representante' => (!empty($c['representante_persona_id']) ? null : ($c['representante'] ?? null)),
                'representante_persona_id' => $c['representante_persona_id'] ?? null,
                'observaciones' => $c['observaciones'] ?? null,
            ]);

                // Insertar dirección si se proporcionaron campos de dirección (la UI muestra preferentemente la dirección más reciente en la tabla direcciones)
                $dirToInsert = [];
                if (!empty($c['direccion'])) $dirToInsert['calle'] = $c['direccion'];
                if (!empty($c['parroquia'])) $dirToInsert['parroquia'] = $c['parroquia'];
                if (!empty($c['municipio'])) $dirToInsert['municipio'] = $c['municipio'];
                if (!empty($c['estado'])) $dirToInsert['estado'] = $c['estado'];
                if (!empty($dirToInsert)) {
                    $dirToInsert['organizacion_id'] = $orgId;
                    $dirToInsert['persona_id'] = $personaId;
                    Database::insertar('direcciones', $dirToInsert);
                }

            Database::insertar('bitacora', [
                'usuario_id'  => Auth::id(),
                'tabla'       => 'organizaciones',
                'registro_id' => $orgId,
                'accion'      => 'crear',
                'datos'       => json_encode($c, JSON_UNESCAPED_UNICODE),
            ]);

            return $orgId;
        });

        // Devolver la organización creada con datos completos (incluye parroquia/municipio/estado, firmantes y logos)
        $fila = Database::primero(
            'SELECT o.id, o.tipo, COALESCE((SELECT d2.parroquia FROM direcciones d2 WHERE d2.organizacion_id = o.id AND d2.activo=1 ORDER BY d2.creado_en DESC LIMIT 1), o.parroquia) AS parroquia, COALESCE((SELECT d2.municipio FROM direcciones d2 WHERE d2.organizacion_id = o.id AND d2.activo=1 ORDER BY d2.creado_en DESC LIMIT 1), o.municipio) AS municipio, COALESCE((SELECT d2.estado FROM direcciones d2 WHERE d2.organizacion_id = o.id AND d2.activo=1 ORDER BY d2.creado_en DESC LIMIT 1), o.estado) AS estado, o.representante, o.representante_persona_id, o.observaciones, o.activo, p.id AS persona_id, p.tipo_documento, p.numero_documento, CONCAT(p.tipo_documento, "-", p.numero_documento) AS documento, p.nombre, p.telefono, p.correo, COALESCE((SELECT d.calle FROM direcciones d WHERE d.persona_id = p.id AND d.activo=1 ORDER BY d.creado_en DESC LIMIT 1), p.direccion) AS direccion FROM organizaciones o JOIN personas p ON p.id = o.persona_id WHERE o.id = :id',
            ['id' => $id]
        );

        $fila['firmantes'] = Database::consultar('SELECT f.id, f.cargo, f.telefono, f.orden, p.id AS persona_id, CONCAT(p.tipo_documento, "-", p.numero_documento) AS documento, p.nombre FROM organizacion_firmantes f LEFT JOIN personas p ON p.id = f.persona_id WHERE f.organizacion_id = :id ORDER BY f.orden', ['id' => $id]);
        $fila['logos'] = Database::consultar('SELECT id, tipo, ruta FROM organizacion_logos WHERE organizacion_id = :id', ['id' => $id]);

        // Incluir datos básicos del representante_persona si existe (consistencia con ver() y crear())
        if (!empty($fila['representante_persona_id'])) {
            $fila['representante_persona'] = Database::primero('SELECT id, tipo_documento, numero_documento, CONCAT(tipo_documento, "-", numero_documento) AS documento, nombre, telefono, correo FROM personas WHERE id = :id', ['id' => $fila['representante_persona_id']]);
        } else {
            $fila['representante_persona'] = null;
        }

        // Incluir datos básicos del representante_persona si existe (consistencia con ver() y crear())
        if (!empty($fila['representante_persona_id'])) {
            $fila['representante_persona'] = Database::primero('SELECT id, tipo_documento, numero_documento, CONCAT(tipo_documento, "-", numero_documento) AS documento, nombre, telefono, correo FROM personas WHERE id = :id', ['id' => $fila['representante_persona_id']]);
        } else {
            $fila['representante_persona'] = null;
        }

        if (!empty($fila['representante_persona_id'])) {
            $fila['representante_persona'] = Database::primero('SELECT id, tipo_documento, numero_documento, CONCAT(tipo_documento, "-", numero_documento) AS documento, nombre, telefono, correo FROM personas WHERE id = :id', ['id' => $fila['representante_persona_id']]);
        } else {
            $fila['representante_persona'] = null;
        }

        Response::creado($fila);
    }

    public function actualizar(Request $request): void
    {
        if (Auth::usuario() === null) {
            throw new ApiException('Sesión no iniciada.', 401);
        }

        $id = (int) $request->parametro('id');
        $org = Database::primero('SELECT * FROM organizaciones WHERE id = :id', ['id' => $id]);
        if ($org === null) throw new ApiException('Organización no encontrada.', 404);

        $c = $this->validarEntrada($request->cuerpo());

        Database::transaccion(function () use ($org, $c, $id) {
            // Actualizar o crear persona asociado
            // Priorizar numero_documento si viene separado desde el formulario (respetar formato ingresado)
            if (!empty($c['numero_documento'])) {
                $tipo = strtoupper($c['tipo_documento'] ?? '');
                $numero = trim($c['numero_documento']);
            } elseif (!empty($c['documento'])) {
                $doc = preg_replace('/\s+/', '', strtoupper($c['documento']));
                if (strpos($doc, '-') !== false) {
                    [$tipo, $rest] = explode('-', $doc, 2);
                    $numero = $rest;
                } else {
                    $tipo = substr($doc, 0, 1);
                    $numero = substr($doc, 1);
                }
                $numero = $numero;
            } else {
                $tipo = strtoupper($c['tipo_documento'] ?? '');
                $numero = '';
            }

            if ($tipo === '' || $numero === '') {
                throw new ApiException('Documento inválido.', 422);
            }

            // Buscar persona existente por documento
            // Evitar que el documento choque con otra persona distinta a la asociada a esta organización
            $duplicado = Database::primero(
                'SELECT id FROM personas WHERE tipo_documento = :t AND numero_documento = :n AND id <> :pid',
                ['t' => $tipo, 'n' => $numero, 'pid' => $org['persona_id']]
            );
            if ($duplicado !== null) {
                throw new ApiException('Ya existe otra persona registrada con ese documento.', 409);
            }

            $persona = Database::primero('SELECT id FROM personas WHERE tipo_documento = :t AND numero_documento = :n', ['t' => $tipo, 'n' => $numero]);
            if ($persona !== null) {
                $personaId = (int) $persona['id'];
                Database::actualizar('personas', [
                    'nombre'    => $c['nombre'],
                    'telefono'  => $c['telefono'] ?? null,
                    'correo'    => $c['correo'] ?? null,
                    'direccion' => $c['direccion'] ?? null,
                ], 'id = :id', ['id' => $personaId]);
            } else {
                $personaId = Database::insertar('personas', [
                    'tipo_documento'   => $tipo,
                    'numero_documento' => $numero,
                    'nombre'           => $c['nombre'],
                    'telefono'         => $c['telefono'] ?? null,
                    'correo'           => $c['correo'] ?? null,
                    'direccion'        => $c['direccion'] ?? null,
                ]);
            }

            // Actualizar organización (incluye representante y observaciones)
            Database::actualizar('organizaciones', [
                'persona_id' => $personaId,
                'tipo'       => $c['tipo'] ?? $org['tipo'],
                'parroquia'  => $c['parroquia'] ?? $org['parroquia'],
                'municipio'  => $c['municipio'] ?? $org['municipio'],
                'estado'     => $c['estado'] ?? $org['estado'],
                // Preferir almacenar solo el id del representante cuando se proporciona.
                'representante' => (!empty($c['representante_persona_id']) ? null : ($c['representante'] ?? $org['representante'] ?? null)),
                'representante_persona_id' => $c['representante_persona_id'] ?? $org['representante_persona_id'] ?? null,
                'observaciones' => $c['observaciones'] ?? $org['observaciones'] ?? null,
            ], 'id = :id', ['id' => $id]);

            // Si el formulario proporcionó datos de dirección/parroquia/municipio/estado,
            // sincronizarlos con la última dirección activa asociada a la organización
            $dirParams = [];
            if (array_key_exists('direccion', $c)) $dirParams['calle'] = $c['direccion'];
            if (array_key_exists('parroquia', $c)) $dirParams['parroquia'] = $c['parroquia'];
            if (array_key_exists('municipio', $c)) $dirParams['municipio'] = $c['municipio'];
            if (array_key_exists('estado', $c)) $dirParams['estado'] = $c['estado'];

            if (!empty($dirParams)) {
                $ultima = Database::primero('SELECT id FROM direcciones WHERE organizacion_id = :id AND activo = 1 ORDER BY creado_en DESC LIMIT 1', ['id' => $id]);
                if ($ultima !== null) {
                    Database::actualizar('direcciones', $dirParams, 'id = :id', ['id' => $ultima['id']]);
                } else {
                    // insertar nueva dirección vinculada a la organización
                    $dirParams['organizacion_id'] = $id;
                    $dirParams['persona_id'] = $personaId ?? null;
                    Database::insertar('direcciones', $dirParams);
                }
            }

            Database::insertar('bitacora', [
                'usuario_id'  => Auth::id(),
                'tabla'       => 'organizaciones',
                'registro_id' => $id,
                'accion'      => 'actualizar',
                'datos'       => json_encode($c, JSON_UNESCAPED_UNICODE),
            ]);
        });

        // Devolver registro completo similar a ver()
        $fila = Database::primero(
            'SELECT o.id, o.tipo, COALESCE((SELECT d2.parroquia FROM direcciones d2 WHERE d2.organizacion_id = o.id AND d2.activo=1 ORDER BY d2.creado_en DESC LIMIT 1), o.parroquia) AS parroquia, COALESCE((SELECT d2.municipio FROM direcciones d2 WHERE d2.organizacion_id = o.id AND d2.activo=1 ORDER BY d2.creado_en DESC LIMIT 1), o.municipio) AS municipio, COALESCE((SELECT d2.estado FROM direcciones d2 WHERE d2.organizacion_id = o.id AND d2.activo=1 ORDER BY d2.creado_en DESC LIMIT 1), o.estado) AS estado, o.representante, o.representante_persona_id, o.observaciones, o.activo, p.id AS persona_id, p.tipo_documento, p.numero_documento, CONCAT(p.tipo_documento, "-", p.numero_documento) AS documento, p.nombre, p.telefono, p.correo, COALESCE((SELECT d.calle FROM direcciones d WHERE d.persona_id = p.id AND d.activo=1 ORDER BY d.creado_en DESC LIMIT 1), p.direccion) AS direccion FROM organizaciones o JOIN personas p ON p.id = o.persona_id WHERE o.id = :id',
            ['id' => $id]
        );

        $fila['firmantes'] = Database::consultar('SELECT f.id, f.cargo, f.telefono, f.orden, p.id AS persona_id, CONCAT(p.tipo_documento, "-", p.numero_documento) AS documento, p.nombre FROM organizacion_firmantes f LEFT JOIN personas p ON p.id = f.persona_id WHERE f.organizacion_id = :id ORDER BY f.orden', ['id' => $id]);
        $fila['logos'] = Database::consultar('SELECT id, tipo, ruta FROM organizacion_logos WHERE organizacion_id = :id', ['id' => $id]);

        Response::ok($fila, 'Organización actualizada.');
    }

    private function validarEntrada(array $cuerpo): array
    {
        // Aceptamos 'documento' combinado o tipo+numero separados
        $reglas = [
            'documento' => 'opcional|texto|max:30',
            'tipo_documento' => 'opcional|en:V,E,P,J,G,C',
            'numero_documento' => 'opcional|texto|max:20',
            'representante_persona_id' => 'opcional|entero',
            'nombre' => 'requerido|texto|min:3|max:150',
            'telefono' => 'opcional|texto|max:30',
            'correo' => 'opcional|correo|max:120',
            'direccion' => 'opcional|texto|max:255',
            'tipo' => 'opcional|en:consejo_comunal,empresa',
            'parroquia' => 'opcional|texto|max:120',
            'municipio' => 'opcional|texto|max:120',
            'estado' => 'opcional|texto|max:120',
        ];

        return Validator::validar($cuerpo, $reglas);
    }

    public function listar(Request $request): void
    {
        $pagina = max(1, (int) $request->query('pagina', 1));
        $porPagina = min(100, max(1, (int) $request->query('por_pagina', 20)));
        $buscar = trim((string) $request->query('buscar', ''));
        $tipo = trim((string) $request->query('tipo', ''));

        $where = 'o.activo = 1';
        $params = [];
        if ($tipo !== '') {
            $where .= ' AND o.tipo = :tipo';
            $params['tipo'] = $tipo;
        }
        if ($buscar !== '') {
            $where .= ' AND (p.nombre LIKE :b1 OR p.numero_documento LIKE :b2 OR CONCAT(p.tipo_documento, "-", p.numero_documento) LIKE :b3)';
            $params['b1'] = "%$buscar%";
            $params['b2'] = "%$buscar%";
            $params['b3'] = "%$buscar%";
        }

        $total = (int) (Database::primero("SELECT COUNT(*) AS n FROM organizaciones o JOIN personas p ON p.id = o.persona_id WHERE $where", $params)['n'] ?? 0);

        $sql = "SELECT o.id, o.tipo, p.id AS persona_id, CONCAT(p.tipo_documento, '-', p.numero_documento) AS documento, p.nombre, p.telefono, p.correo, COALESCE((SELECT d.calle FROM direcciones d WHERE d.persona_id = p.id AND d.activo=1 ORDER BY d.creado_en DESC LIMIT 1), p.direccion) AS direccion FROM organizaciones o JOIN personas p ON p.id = o.persona_id WHERE $where ORDER BY p.nombre LIMIT :limite OFFSET :salto";
        $stmt = Database::conexion()->prepare($sql);
        foreach ($params as $k => $v) {
            $stmt->bindValue(":$k", $v);
        }
        $stmt->bindValue(':limite', $porPagina, \PDO::PARAM_INT);
        $stmt->bindValue(':salto', ($pagina - 1) * $porPagina, \PDO::PARAM_INT);
        $stmt->execute();

        Response::paginado($stmt->fetchAll(), $total, $pagina, $porPagina);
    }

    public function desactivar(Request $request): void
    {
        if (Auth::usuario() === null) {
            throw new ApiException('Sesión no iniciada.', 401);
        }

        $id = (int) $request->parametro('id');
        $filas = Database::ejecutar('UPDATE organizaciones SET activo = 0 WHERE id = :id', ['id' => $id]);
        if ($filas === 0) throw new ApiException('Organización no encontrada.', 404);

        Database::insertar('bitacora', [
            'usuario_id'  => Auth::id(),
            'tabla'       => 'organizaciones',
            'registro_id' => $id,
            'accion'      => 'eliminar',
        ]);

        Response::ok(null, 'Organización desactivada.');
    }

    public function firmantesList(Request $request): void
    {
        $id = (int) $request->parametro('id');
        $rows = Database::consultar('SELECT f.id, f.cargo, f.telefono, f.orden, p.id AS persona_id, CONCAT(p.tipo_documento, "-", p.numero_documento) AS documento, p.nombre FROM organizacion_firmantes f LEFT JOIN personas p ON p.id = f.persona_id WHERE f.organizacion_id = :id ORDER BY f.orden', ['id' => $id]);
        Response::ok($rows);
    }

    public function firmantesReplace(Request $request): void
    {
        if (Auth::usuario() === null) throw new ApiException('Sesión no iniciada.', 401);
        $id = (int) $request->parametro('id');
        $org = Database::primero('SELECT id FROM organizaciones WHERE id = :id', ['id' => $id]);
        if ($org === null) throw new ApiException('Organización no encontrada.', 404);

        $datos = $request->cuerpo();
        if (!is_array($datos)) throw new ApiException('Formato inválido para firmantes.', 422);

        // Registrar intento en bitacora para depuración
        Database::insertar('bitacora', [
            'usuario_id' => Auth::id(),
            'tabla' => 'organizacion_firmantes',
            'registro_id' => $id,
            'accion' => 'replace_attempt',
            'datos' => json_encode($datos, JSON_UNESCAPED_UNICODE),
        ]);

        Database::transaccion(function () use ($id, $datos) {
            Database::ejecutar('DELETE FROM organizacion_firmantes WHERE organizacion_id = :id', ['id' => $id]);
            $orden = 1;
            foreach ($datos as $f) {
                $personaId = $f['persona_id'] ?? null;
                // Si nos envían 'documento' (ej. V-12345678 o 12345678-9), crear/reutilizar persona
                if (empty($personaId) && !empty($f['documento'])) {
                    [$t, $n] = $this->parseDocumentoString($f['documento']);
                    if ($n !== '') {
                        $persona = Database::primero('SELECT id FROM personas WHERE tipo_documento = :t AND numero_documento = :n', ['t' => $t ?: 'V', 'n' => $n]);
                        if ($persona !== null) {
                            $personaId = (int) $persona['id'];
                        } else {
                            $personaId = Database::insertar('personas', [
                                'tipo_documento' => $t ?: 'V',
                                'numero_documento' => $n,
                                'nombre' => $f['nombre'] ?? null,
                                'telefono' => $f['telefono'] ?? null,
                                'correo' => $f['correo'] ?? null,
                            ]);
                        }
                    }
                }

                Database::insertar('organizacion_firmantes', [
                    'organizacion_id' => $id,
                    'persona_id' => $personaId,
                    'cargo' => $f['cargo'] ?? null,
                    'telefono' => $f['telefono'] ?? null,
                    'orden' => $orden++,
                ]);
            }
        });

        Response::ok(null, 'Firmantes actualizados.');
    }

    public function logosList(Request $request): void
    {
        $id = (int) $request->parametro('id');
        $rows = Database::consultar('SELECT id, tipo, ruta FROM organizacion_logos WHERE organizacion_id = :id', ['id' => $id]);
        Response::ok($rows);
    }

    public function logosReplace(Request $request): void
    {
        if (Auth::usuario() === null) throw new ApiException('Sesión no iniciada.', 401);
        $id = (int) $request->parametro('id');
        $org = Database::primero('SELECT id FROM organizaciones WHERE id = :id', ['id' => $id]);
        if ($org === null) throw new ApiException('Organización no encontrada.', 404);

        $datos = $request->cuerpo();
        if (!is_array($datos)) throw new ApiException('Formato inválido para logos.', 422);

        // Registrar intento en bitacora para depuración
        Database::insertar('bitacora', [
            'usuario_id' => Auth::id(),
            'tabla' => 'organizacion_logos',
            'registro_id' => $id,
            'accion' => 'replace_attempt',
            'datos' => json_encode($datos, JSON_UNESCAPED_UNICODE),
        ]);

        Database::transaccion(function () use ($id, $datos) {
            Database::ejecutar('DELETE FROM organizacion_logos WHERE organizacion_id = :id', ['id' => $id]);
            foreach ($datos as $l) {
                if (empty($l['ruta'])) continue;
                Database::insertar('organizacion_logos', [
                    'organizacion_id' => $id,
                    'tipo' => $l['tipo'] ?? 'logo1',
                    'ruta' => $l['ruta'],
                ]);
            }
        });

        Response::ok(null, 'Logos actualizados.');
    }

    public function uploadLogo(Request $request): void
    {
        if (Auth::usuario() === null) throw new ApiException('Sesión no iniciada.', 401);
        $id = (int) $request->parametro('id');
        $org = Database::primero('SELECT id FROM organizaciones WHERE id = :id', ['id' => $id]);
        if ($org === null) throw new ApiException('Organización no encontrada.', 404);

        if (empty($_FILES['file']) || $_FILES['file']['error'] !== UPLOAD_ERR_OK) {
            throw new ApiException('No se recibió archivo válido.', 422);
        }

        $tipo = $_POST['tipo'] ?? 'logo1';

        $origName = basename($_FILES['file']['name']);
        $ext = pathinfo($origName, PATHINFO_EXTENSION);
        $safeName = preg_replace('/[^a-zA-Z0-9-_\.]/', '_', pathinfo($origName, PATHINFO_FILENAME));
        $filename = $safeName . '-' . time() . ($ext ? '.' . $ext : '');

        $uploadDir = __DIR__ . '/../../uploads/organizaciones/' . $id;
        if (!is_dir($uploadDir)) mkdir($uploadDir, 0777, true);

        $dest = $uploadDir . '/' . $filename;
        if (!move_uploaded_file($_FILES['file']['tmp_name'], $dest)) {
            throw new ApiException('No se pudo mover el archivo subido.', 500);
        }

        // Ruta pública relativa desde la raíz del proyecto
        $rutaPublica = '/heldersys/uploads/organizaciones/' . $id . '/' . $filename;

        $logoId = Database::insertar('organizacion_logos', [
            'organizacion_id' => $id,
            'tipo' => $tipo,
            'ruta' => $rutaPublica,
        ]);

        Response::ok(['id' => $logoId, 'ruta' => $rutaPublica, 'tipo' => $tipo]);
    }

    /**
     * Endpoint de depuración: revisa la consistencia de relaciones entre organizaciones, personas y direcciones
     */
    public function debugRelations(Request $request): void
    {
        if (Auth::usuario() === null) throw new ApiException('Sesión no iniciada.', 401);
        $id = (int) $request->parametro('id');

        $org = Database::primero('SELECT id, persona_id, parroquia, municipio, estado FROM organizaciones WHERE id = :id', ['id' => $id]);
        if ($org === null) throw new ApiException('Organización no encontrada.', 404);

        $persona = Database::primero('SELECT id, tipo_documento, numero_documento, nombre FROM personas WHERE id = :id', ['id' => $org['persona_id']]);

        $dirsByOrg = Database::consultar('SELECT id, persona_id, calle, parroquia, municipio, estado, activo, creado_en FROM direcciones WHERE organizacion_id = :id', ['id' => $id]);
        $dirsByPersona = [];
        if ($org['persona_id']) {
            $dirsByPersona = Database::consultar('SELECT id, organizacion_id, calle, parroquia, municipio, estado, activo, creado_en FROM direcciones WHERE persona_id = :pid', ['pid' => $org['persona_id']]);
        }

        // Construir checks
        $checks = [];
        $checks[] = [
            'name' => 'org_found',
            'ok' => true,
            'note' => 'Organización encontrada.'
        ];

        $checks[] = [
            'name' => 'persona_associated',
            'ok' => $persona !== null,
            'note' => $persona ? 'Persona asociada encontrada.' : 'No existe persona asociada (persona_id en organizaciones es nulo o inexistente).'
        ];

        $checks[] = [
            'name' => 'direcciones_for_org_count',
            'ok' => count($dirsByOrg) >= 0,
            'value' => count($dirsByOrg),
            'note' => 'Cantidad de direcciones con organizacion_id = ' . count($dirsByOrg)
        ];

        // Direcciones que referencian persona distinta a la de la organización
        $mismatch = [];
        foreach ($dirsByOrg as $d) {
            if (!empty($d['persona_id']) && $org['persona_id'] && $d['persona_id'] != $org['persona_id']) {
                $mismatch[] = $d;
            }
        }
        $checks[] = [
            'name' => 'direcciones_persona_mismatch',
            'ok' => count($mismatch) === 0,
            'value' => count($mismatch),
            'items' => $mismatch,
            'note' => 'Direcciones para la organización que apuntan a otra persona.'
        ];

        // Direcciones por persona
        $checks[] = [
            'name' => 'direcciones_for_persona_count',
            'ok' => true,
            'value' => count($dirsByPersona),
            'note' => 'Cantidad de direcciones con persona_id = ' . ($org['persona_id'] ?? 'NULL')
        ];

        // Comparar si la organización tiene parroquia/municipio/estado y si hay direcciones con esos datos
        $dirHasLocation = false;
        foreach ($dirsByOrg as $d) {
            if (!empty($d['parroquia']) || !empty($d['municipio']) || !empty($d['estado'])) {
                $dirHasLocation = true;
                break;
            }
        }
        $checks[] = [
            'name' => 'org_has_location_fields',
            'ok' => !empty($org['parroquia']) || !empty($org['municipio']) || !empty($org['estado']),
            'value' => ['org_parroquia' => $org['parroquia'], 'org_municipio' => $org['municipio'], 'org_estado' => $org['estado']],
            'note' => 'Campos parroquia/municipio/estado en organizaciones.'
        ];
        $checks[] = [
            'name' => 'direcciones_have_location',
            'ok' => $dirHasLocation,
            'note' => 'Alguna dirección asociada a la organización tiene parroquia/municipio/estado.'
        ];

        $result = [
            'org' => $org,
            'persona' => $persona,
            'direcciones_by_organizacion' => $dirsByOrg,
            'direcciones_by_persona' => $dirsByPersona,
            'checks' => $checks,
        ];

        Response::ok($result);
    }

    /**
     * Parse a raw documento string into [tipo, numero].
     * Preserves hyphens in the numero part.
     */
    private function parseDocumentoString(string $raw): array
    {
        $s = trim(strtoupper($raw));
        $s = preg_replace('/\s+/', '', $s);
        if ($s === '') return ['', ''];
        if (strpos($s, '-') !== false) {
            [$a, $b] = explode('-', $s, 2);
            if (preg_match('/^[A-Z]$/', $a)) return [$a, $b];
            // Otherwise assume entire string is numero
            return ['', $s];
        }
        if (preg_match('/^[A-Z]/', $s)) {
            return [substr($s, 0, 1), substr($s, 1)];
        }
        return ['', $s];
    }
}
