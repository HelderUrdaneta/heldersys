<?php

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Auth;
use App\Core\Correlativo;
use App\Core\Database;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;

final class ConstanciasController
{
    public function listar(Request $request): void
    {
        $consulta = [];
        foreach (['categoria', 'tipo_codigo', 'texto', 'desde', 'hasta', 'estado'] as $campo) {
            $valor = $request->query($campo);
            if ($valor !== null && !is_string($valor)) {
                throw new ApiException('Los filtros de constancias no son válidos.', 422);
            }
            $consulta[$campo] = $valor;
        }
        $filtros = Validator::validar($consulta, [
            'categoria' => 'opcional|texto|en:comunal,comercial,personal',
            'tipo_codigo' => 'opcional|texto|max:30',
            'texto' => 'opcional|texto|max:150',
            'desde' => 'opcional|texto|min:10|max:10',
            'hasta' => 'opcional|texto|min:10|max:10',
            'estado' => 'opcional|texto|en:emitida,anulada',
        ]);
        $parametros = [];
        $condiciones = ['1 = 1'];
        foreach (['categoria' => 'tc.categoria', 'tipo_codigo' => 'tc.codigo', 'estado' => 'c.estado'] as $campo => $columna) {
            if ($filtros[$campo] !== null) {
                $condiciones[] = "$columna = :$campo";
                $parametros[$campo] = $filtros[$campo];
            }
        }
        foreach (['desde', 'hasta'] as $campo) {
            if ($filtros[$campo] === null) continue;
            $fecha = \DateTimeImmutable::createFromFormat('!Y-m-d', $filtros[$campo]);
            if (!$fecha || $fecha->format('Y-m-d') !== $filtros[$campo]) {
                throw new ApiException('La fecha ' . $campo . ' no es válida.', 422);
            }
        }
        if ($filtros['desde'] !== null && $filtros['hasta'] !== null && $filtros['desde'] > $filtros['hasta']) {
            throw new ApiException('Desde no puede ser posterior a Hasta.', 422);
        }
        if ($filtros['desde'] !== null) {
            $condiciones[] = 'c.fecha_emision >= :desde';
            $parametros['desde'] = $filtros['desde'] . ' 00:00:00';
        }
        if ($filtros['hasta'] !== null) {
            $condiciones[] = 'c.fecha_emision < :hasta';
            $parametros['hasta'] = (new \DateTimeImmutable($filtros['hasta']))->modify('+1 day')->format('Y-m-d 00:00:00');
        }
        $nombre = "COALESCE(JSON_UNQUOTE(JSON_EXTRACT(c.datos_formulario, '$.persona.nombre')), p.nombre)";
        $documento = "COALESCE(JSON_UNQUOTE(JSON_EXTRACT(c.datos_formulario, '$.persona.documento')), CONCAT(p.tipo_documento, '-', p.numero_documento))";
        $organizacion = "COALESCE(JSON_UNQUOTE(JSON_EXTRACT(c.datos_formulario, '$.organizacion.nombre')), po.nombre)";
        if ($filtros['texto'] !== null) {
            $condiciones[] = "(c.numero_referencia LIKE :texto1 OR $nombre LIKE :texto2 OR $documento LIKE :texto3 OR $organizacion LIKE :texto4)";
            foreach (range(1, 4) as $n) $parametros['texto' . $n] = '%' . $filtros['texto'] . '%';
        }
        $joins = 'FROM constancias c JOIN tipos_constancia tc ON tc.id = c.tipo_constancia_id
                  JOIN personas p ON p.id = c.solicitante_id JOIN usuarios u ON u.id = c.usuario_id
                  LEFT JOIN organizaciones o ON o.id = c.organizacion_id LEFT JOIN personas po ON po.id = o.persona_id';
        $where = implode(' AND ', $condiciones);
        $total = (int) Database::primero("SELECT COUNT(*) AS total $joins WHERE $where", $parametros)['total'];
        $pagina = filter_var($request->query('pagina', 1), FILTER_VALIDATE_INT);
        $porPagina = filter_var($request->query('por_pagina', 20), FILTER_VALIDATE_INT);
        if ($pagina === false || $pagina < 1 || $pagina > 1000000 || $porPagina === false || $porPagina < 1 || $porPagina > 100) {
            throw new ApiException('La paginación no es válida.', 422);
        }
        $stmt = Database::conexion()->prepare(
            "SELECT c.id, c.numero_referencia, tc.codigo AS tipo_codigo, tc.nombre AS tipo_nombre,
                    tc.categoria, $nombre AS cliente_nombre, $documento AS cliente_documento,
                    $organizacion AS organizacion_nombre, c.fecha_emision, c.actualizada_en,
                    c.estado, c.version, u.nombre_completo AS usuario_nombre
             $joins WHERE $where ORDER BY c.fecha_emision DESC, c.id DESC LIMIT :limite OFFSET :salto"
        );
        foreach ($parametros as $clave => $valor) $stmt->bindValue(':' . $clave, $valor);
        $stmt->bindValue(':limite', $porPagina, \PDO::PARAM_INT);
        $stmt->bindValue(':salto', ($pagina - 1) * $porPagina, \PDO::PARAM_INT);
        $stmt->execute();
        Response::paginado($stmt->fetchAll(), $total, $pagina, $porPagina);
    }

    public function ver(Request $request): void
    {
        Response::ok($this->detalle($this->id($request)));
    }

    private function id(Request $request): int
    {
        $id = filter_var($request->parametro('id'), FILTER_VALIDATE_INT);
        if ($id === false || $id < 1) throw new ApiException('El identificador de la constancia no es válido.', 422);
        return $id;
    }

    private function persona(int $id): array
    {
        $persona = Database::primero(
            "SELECT id, nombre, CONCAT(tipo_documento, '-', numero_documento) AS documento,
                    genero, estado_civil AS estadoCivil, direccion, telefono FROM personas WHERE id = :id",
            ['id' => $id]
        );
        if ($persona === null) throw new ApiException('La persona de la constancia no está disponible.', 404);
        return $persona;
    }

    private function detalle(int $id): array
    {
        $fila = Database::primero(
            'SELECT c.*, tc.codigo AS tipo_codigo, tc.nombre AS tipo_nombre, tc.categoria,
                    u.nombre_completo AS usuario_nombre
             FROM constancias c JOIN tipos_constancia tc ON tc.id = c.tipo_constancia_id
             JOIN usuarios u ON u.id = c.usuario_id WHERE c.id = :id', ['id' => $id]
        );
        if ($fila === null) throw new ApiException('Constancia no encontrada.', 404);
        $fila['tiene_datos_guardados'] = $fila['datos_formulario'] !== null;
        if ($fila['datos_formulario'] !== null) {
            $fila['datos_formulario'] = json_decode($fila['datos_formulario'], true, 32, JSON_THROW_ON_ERROR);
        } else {
            $solicitante = $this->persona((int) $fila['solicitante_id']);
            $referente = Database::primero(
                "SELECT persona_id FROM constancia_participantes WHERE constancia_id = :id AND rol = 'referente' ORDER BY orden, id LIMIT 1",
                ['id' => $id]
            );
            $fila['datos_formulario'] = [
                'campos' => null,
                'persona' => $fila['categoria'] === 'personal' && $referente !== null ? $this->persona((int) $referente['persona_id']) : $solicitante,
                'emisor' => $fila['categoria'] === 'personal' ? $solicitante : null,
                'organizacion' => $fila['organizacion_id'] !== null ? OrganizacionesController::obtener((int) $fila['organizacion_id']) : null,
            ];
        }
        return $fila;
    }

    public function actualizar(Request $request): void
    {
        Auth::exigirPermiso('constancias.ver');
        $id = $this->id($request);
        $version = filter_var($request->cuerpo('version'), FILTER_VALIDATE_INT);
        if ($version === false || $version < 1) throw new ApiException('Indique la versión de la carta que está editando.', 422);
        [$datos, $tipo, $organizacionId, $referenteId, $formulario] = $this->validarDatos($request);
        Database::transaccion(function () use ($id, $version, $datos, $tipo, $organizacionId, $referenteId, $formulario): void {
            $anterior = Database::primero('SELECT * FROM constancias WHERE id = :id FOR UPDATE', ['id' => $id]);
            if ($anterior === null) throw new ApiException('Constancia no encontrada.', 404);
            if ($anterior['estado'] !== 'emitida') throw new ApiException('No se puede editar una constancia anulada.', 409);
            if ((int) $anterior['version'] !== $version) throw new ApiException('La carta fue modificada por otro usuario. Vuelva a abrirla desde la consulta antes de guardar.', 409);
            if ((int) $anterior['tipo_constancia_id'] !== (int) $tipo['id']) throw new ApiException('No se puede cambiar el tipo de una carta ya emitida.', 422);
            $cambios = [
                'solicitante_id' => $datos['solicitante_id'], 'organizacion_id' => $organizacionId,
                'contenido' => $datos['contenido'], 'datos_formulario' => $formulario,
                'version' => $version + 1, 'actualizada_en' => date('Y-m-d H:i:s'),
            ];
            Database::actualizar('constancias', $cambios, 'id = :id', ['id' => $id]);
            Database::ejecutar("DELETE FROM constancia_participantes WHERE constancia_id = :id AND rol = 'referente'", ['id' => $id]);
            if ($referenteId !== null) {
                Database::insertar('constancia_participantes', ['constancia_id' => $id, 'persona_id' => $referenteId, 'rol' => 'referente']);
            }
            Database::insertar('bitacora', [
                'usuario_id' => Auth::id(), 'tabla' => 'constancias', 'registro_id' => $id, 'accion' => 'actualizar',
                'datos' => json_encode(['anterior' => $anterior, 'cambios' => $cambios], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR),
            ]);
        });
        Response::ok($this->detalle($id), 'Carta actualizada. Se conservaron la referencia y la fecha de emisión.');
    }

    public function crear(Request $request): void
    {
        [$datos, $tipo, $organizacionId, $referenteId, $formulario] = $this->validarDatos($request);
        $resultado = Database::transaccion(function () use ($datos, $tipo, $organizacionId, $referenteId, $formulario): array {
            $referencia = Correlativo::siguiente('constancia', $datos['categoria']);
            $fecha = date('Y-m-d H:i:s');
            $id = Database::insertar('constancias', [
                'numero_referencia' => $referencia, 'tipo_constancia_id' => $tipo['id'],
                'solicitante_id' => $datos['solicitante_id'], 'organizacion_id' => $organizacionId,
                'fecha_emision' => $fecha, 'contenido' => $datos['contenido'], 'datos_formulario' => $formulario,
                'usuario_id' => Auth::id(),
            ]);
            if ($referenteId !== null) {
                Database::insertar('constancia_participantes', ['constancia_id' => $id, 'persona_id' => $referenteId, 'rol' => 'referente']);
            }
            Database::insertar('bitacora', [
                'usuario_id' => Auth::id(), 'tabla' => 'constancias', 'registro_id' => $id, 'accion' => 'crear',
                'datos' => json_encode(['numero_referencia' => $referencia, 'tipo_codigo' => $datos['tipo_codigo'], 'categoria' => $datos['categoria']], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR),
            ]);
            return ['id' => $id, 'numero_referencia' => $referencia, 'fecha_emision' => $fecha, 'version' => 1];
        });
        Response::creado($resultado, 'Constancia registrada.');
    }

    private function validarDatos(Request $request): array
    {
        foreach (['categoria', 'tipo_codigo', 'contenido'] as $campo) {
            if (isset($request->cuerpo()[$campo]) && !is_string($request->cuerpo()[$campo])) {
                throw new ApiException('Los datos de la constancia no son válidos.', 422);
            }
        }
        $datos = Validator::validar($request->cuerpo(), [
            'categoria'      => 'requerido|en:comunal,comercial,personal',
            'tipo_codigo'    => 'requerido|texto|max:30',
            'solicitante_id' => 'requerido|entero|min:1',
            'organizacion_id'=> 'opcional|entero|min:1',
            'referente_id'   => 'opcional|entero|min:1',
            'contenido'      => 'requerido|texto|min:20|max:10000',
        ]);

        $tipo = Database::primero(
            'SELECT id FROM tipos_constancia
             WHERE codigo = :codigo AND categoria = :categoria AND activo = 1',
            ['codigo' => $datos['tipo_codigo'], 'categoria' => $datos['categoria']]
        );
        if ($tipo === null) {
            throw new ApiException('El tipo de constancia no está configurado.', 422);
        }

        $solicitante = Database::primero(
            'SELECT id FROM personas WHERE id = :id AND activo = 1',
            ['id' => $datos['solicitante_id']]
        );
        if ($solicitante === null) {
            throw new ApiException('La persona solicitante no está disponible.', 422);
        }

        $organizacionId = $datos['organizacion_id'] ?? null;
        if ($datos['categoria'] === 'personal') {
            if ($organizacionId !== null) {
                throw new ApiException('Las constancias personales no deben asociarse a una organización.', 422);
            }
        } else {
            $tipoOrganizacion = $datos['categoria'] === 'comunal' ? 'consejo_comunal' : 'empresa';
            $organizacion = Database::primero(
                'SELECT id FROM organizaciones
                 WHERE id = :id AND tipo = :tipo AND activo = 1',
                ['id' => $organizacionId, 'tipo' => $tipoOrganizacion]
            );
            if ($organizacion === null) {
                throw new ApiException('Seleccione una organización emisora válida.', 422);
            }
        }

        $referenteId = $datos['referente_id'] ?? null;
        if ($referenteId !== null) {
            $referente = Database::primero(
                'SELECT id FROM personas WHERE id = :id AND activo = 1',
                ['id' => $referenteId]
            );
            if ($referente === null) {
                throw new ApiException('La persona referente no está disponible.', 422);
            }
        }

        if ($datos['categoria'] === 'personal' && $referenteId === null) {
            throw new ApiException('Seleccione la persona receptora de la constancia.', 422);
        }
        $formulario = $request->cuerpo('datos_formulario');
        if ($formulario !== null) {
            $formulario = $this->validarFormulario($formulario, $datos['categoria'], (int) $datos['solicitante_id'], $organizacionId, $referenteId);
        }
        return [$datos, $tipo, $organizacionId, $referenteId, $formulario];
    }

    private function validarFormulario(mixed $formulario, string $categoria, int $solicitanteId, ?int $organizacionId, ?int $referenteId): string
    {
        if (!is_array($formulario) || !array_key_exists('campos', $formulario)
            || ($formulario['campos'] !== null && !is_array($formulario['campos']))) {
            throw new ApiException('Los campos guardados de la carta no son válidos.', 422);
        }
        $campos = $formulario['campos'];
        if ($campos !== null) {
            if (count($campos) > 64) throw new ApiException('La carta contiene demasiados campos.', 422);
            foreach ($campos as $clave => $valor) {
                if (!is_string($clave) || !preg_match('/^[a-z_]+$/', $clave) || !is_string($valor) || mb_strlen($valor) > 10000) {
                    throw new ApiException('Un campo guardado de la carta no es válido.', 422);
                }
            }
        }
        $persona = $this->validarPersona($formulario['persona'] ?? null, $categoria === 'personal' ? $referenteId : $solicitanteId);
        $emisor = $categoria === 'personal' ? $this->validarPersona($formulario['emisor'] ?? null, $solicitanteId) : null;
        $organizacion = null;
        if ($categoria !== 'personal') {
            $origen = $formulario['organizacion'] ?? null;
            if (!is_array($origen) || filter_var($origen['id'] ?? null, FILTER_VALIDATE_INT) !== $organizacionId) {
                throw new ApiException('La organización guardada no coincide con la carta.', 422);
            }
            $organizacion = ['id' => $organizacionId] + $this->textos($origen, ['nombre', 'documento', 'direccion', 'telefono', 'parroquia', 'municipio', 'estado']);
            foreach (['firmantes' => ['nombre', 'documento', 'cargo', 'telefono'], 'logos' => ['tipo', 'ruta']] as $lista => $claves) {
                $items = $origen[$lista] ?? [];
                if (!is_array($items) || count($items) > ($lista === 'firmantes' ? 5 : 100)) {
                    throw new ApiException('Los ' . $lista . ' de la carta no son válidos.', 422);
                }
                $organizacion[$lista] = [];
                foreach ($items as $item) {
                    if (!is_array($item)) throw new ApiException('Un registro de ' . $lista . ' no es válido.', 422);
                    $organizacion[$lista][] = $this->textos($item, $claves);
                }
            }
        }
        $json = json_encode(['campos' => $campos, 'persona' => $persona, 'emisor' => $emisor, 'organizacion' => $organizacion], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
        if (strlen($json) > 150000) throw new ApiException('Los datos guardados de la carta exceden el tamaño permitido.', 422);
        return $json;
    }

    private function validarPersona(mixed $persona, ?int $id): array
    {
        if (!is_array($persona) || filter_var($persona['id'] ?? null, FILTER_VALIDATE_INT) !== $id) {
            throw new ApiException('La persona guardada no coincide con la carta.', 422);
        }
        return ['id' => $id] + $this->textos($persona, ['nombre', 'documento', 'genero', 'estadoCivil', 'direccion', 'telefono']);
    }

    private function textos(array $datos, array $claves): array
    {
        $salida = [];
        foreach ($claves as $clave) {
            $valor = $datos[$clave] ?? '';
            if (!is_string($valor) || mb_strlen($valor) > 2000) {
                throw new ApiException('El dato ' . $clave . ' de impresión no es válido.', 422);
            }
            $salida[$clave] = $valor;
        }
        return $salida;
    }
}
