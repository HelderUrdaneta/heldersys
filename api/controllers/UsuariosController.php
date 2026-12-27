<?php

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Auth;
use App\Core\Database;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;

final class UsuariosController
{
    public function roles(Request $request): void
    {
        Response::ok(Database::consultar('SELECT id, codigo, nombre FROM roles ORDER BY id'));
    }

    public function listar(Request $request): void
    {
        Response::ok(Database::consultar(
            'SELECT u.id, u.usuario, u.nombre_completo, u.correo, u.telefono, u.activo, u.observaciones,
                    r.codigo AS rol, r.nombre AS rol_nombre
             FROM usuarios u JOIN roles r ON r.id = u.rol_id ORDER BY u.id'
        ));
    }

    private function obtener(int $id): array
    {
        $fila = Database::primero(
            'SELECT u.id, u.usuario, u.nombre_completo, u.correo, u.telefono, u.activo, u.observaciones,
                    r.codigo AS rol, r.nombre AS rol_nombre
             FROM usuarios u JOIN roles r ON r.id = u.rol_id WHERE u.id = :id', ['id' => $id]
        );
        if ($fila === null) throw new ApiException('Usuario no encontrado.', 404);
        return $fila;
    }

    private function id(Request $request): int
    {
        $id = filter_var($request->parametro('id'), FILTER_VALIDATE_INT);
        if ($id === false || $id < 1) throw new ApiException('El identificador del usuario no es válido.', 422);
        return $id;
    }

    private function validar(Request $request, bool $nuevo): array
    {
        $cuerpo = $request->cuerpo();
        foreach (['usuario', 'nombre_completo', 'correo', 'telefono', 'rol', 'observaciones', 'clave'] as $campo) {
            if (isset($cuerpo[$campo]) && !is_string($cuerpo[$campo])) {
                throw new ApiException('Los datos del usuario no son válidos.', 422);
            }
        }
        $datos = Validator::validar($cuerpo, [
            'usuario' => 'requerido|texto|min:3|max:50',
            'nombre_completo' => 'requerido|texto|min:2|max:150',
            'correo' => 'requerido|correo|max:120',
            'telefono' => 'opcional|texto|max:30',
            'rol' => 'requerido|texto|max:30',
            'activo' => 'requerido|entero|en:0,1',
            'observaciones' => 'opcional|texto|max:2000',
        ]);
        if (!preg_match('/^[a-zA-Z0-9_.-]+$/', $datos['usuario'])) {
            throw new ApiException('El usuario solo admite letras, números, guion, punto y guion bajo.', 422);
        }
        $clave = $cuerpo['clave'] ?? '';
        if (($nuevo || $clave !== '') && (mb_strlen($clave) < 8 || strlen($clave) > 72)) {
            throw new ApiException('La contraseña debe tener al menos 8 caracteres y no superar 72 bytes.', 422);
        }
        $rol = Database::primero('SELECT id FROM roles WHERE codigo = :codigo', ['codigo' => $datos['rol']]);
        if ($rol === null) throw new ApiException('El perfil seleccionado no está disponible.', 422);
        $datos['rol_id'] = (int) $rol['id'];
        unset($datos['rol']);
        if ($clave !== '') $datos['password_hash'] = password_hash($clave, PASSWORD_BCRYPT);
        return $datos;
    }

    private function guardar(callable $operacion): mixed
    {
        try {
            return Database::transaccion($operacion);
        } catch (\PDOException $error) {
            if (($error->errorInfo[1] ?? null) === 1062) {
                throw new ApiException('El nombre de usuario o el correo ya están registrados.', 409, $error);
            }
            throw $error;
        }
    }

    private function auditar(int $id, string $accion, array $datos): void
    {
        unset($datos['password_hash']);
        Database::insertar('bitacora', [
            'usuario_id' => Auth::id(), 'tabla' => 'usuarios', 'registro_id' => $id, 'accion' => $accion,
            'datos' => json_encode($datos, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR),
        ]);
    }

    public function crear(Request $request): void
    {
        $datos = $this->validar($request, true);
        $id = $this->guardar(function () use ($datos): int {
            $id = Database::insertar('usuarios', $datos);
            $this->auditar($id, 'crear', $datos);
            return $id;
        });
        Response::creado($this->obtener($id), 'Usuario registrado.');
    }

    private function protegerAdministrador(int $id, int $rolId, int $activo): void
    {
        $administradores = Database::consultar(
            "SELECT u.id, u.rol_id FROM usuarios u JOIN roles r ON r.id = u.rol_id
             WHERE r.codigo = 'administrador' AND u.activo = 1 ORDER BY u.id FOR UPDATE"
        );
        foreach ($administradores as $administrador) {
            if ((int) $administrador['id'] === $id && ($activo !== 1 || $rolId !== (int) $administrador['rol_id'])) {
                if ($id === Auth::id()) throw new ApiException('No puede desactivar su cuenta ni quitar su propio perfil de Administrador.', 422);
                if (count($administradores) === 1) throw new ApiException('Debe conservar al menos un Administrador activo.', 422);
            }
        }
    }

    public function actualizar(Request $request): void
    {
        $id = $this->id($request);
        $datos = $this->validar($request, false);
        $this->guardar(function () use ($id, $datos, $request): void {
            $this->protegerAdministrador($id, $datos['rol_id'], $datos['activo']);
            $anterior = $this->obtener($id);
            Database::actualizar('usuarios', $datos, 'id = :id', ['id' => $id]);
            if (isset($datos['password_hash']) || $anterior['activo'] !== $datos['activo'] || $anterior['rol'] !== $request->cuerpo('rol')) {
                $token = '';
                if ($id === Auth::id() && preg_match('/^Bearer\s+([a-f0-9]{64})$/i', $request->encabezado('Authorization') ?? '', $m)) {
                    $token = hash('sha256', $m[1]);
                }
                Database::ejecutar('DELETE FROM sesiones WHERE usuario_id = :id AND id <> :token', ['id' => $id, 'token' => $token]);
            }
            $this->auditar($id, 'actualizar', $datos + ['cambio_clave' => isset($datos['password_hash'])]);
        });
        Response::ok($this->obtener($id), 'Usuario actualizado.');
    }

    public function desactivar(Request $request): void
    {
        $this->cambiarEstado($request, 0);
    }

    public function activar(Request $request): void
    {
        $this->cambiarEstado($request, 1);
    }

    private function cambiarEstado(Request $request, int $activo): void
    {
        $id = $this->id($request);
        $this->guardar(function () use ($id, $activo): void {
            $fila = $this->obtener($id);
            $rolId = (int) Database::primero('SELECT rol_id FROM usuarios WHERE id = :id', ['id' => $id])['rol_id'];
            $this->protegerAdministrador($id, $rolId, $activo);
            Database::actualizar('usuarios', ['activo' => $activo], 'id = :id', ['id' => $id]);
            if ($activo === 0 || (int) $fila['activo'] !== $activo) {
                Database::ejecutar('DELETE FROM sesiones WHERE usuario_id = :id', ['id' => $id]);
            }
            $this->auditar($id, 'actualizar', ['usuario' => $fila['usuario'], 'activo' => $activo]);
        });
        Response::ok($this->obtener($id), $activo === 1
            ? 'Usuario activado. Puede iniciar sesión con su contraseña actual.'
            : 'Usuario desactivado. Se conserva su historial.');
    }
}
