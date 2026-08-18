<?php

/**
 * AuthController.php
 *
 * Login/logout y gestión de perfil. Errores de sesión y permisos deben
 * investigarse aquí (tokens, expiración, encabezados Authorization).
 */

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Auth;
use App\Core\Database;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;

final class AuthController
{
    public function login(Request $request): void
    {
        $datos = Validator::validar($request->cuerpo(), [
            'usuario' => 'requerido|texto|max:50',
            'clave'   => 'requerido|max:100',
        ]);

        $sesion = Auth::iniciarSesion(
            $datos['usuario'],
            $datos['clave'],
            $request->ip(),
            $request->encabezado('User-Agent')
        );

        Response::ok($sesion, 'Sesión iniciada.');
    }

    public function logout(Request $request): void
    {
        $encabezado = $request->encabezado('Authorization') ?? '';
        if (preg_match('/^Bearer\s+([a-f0-9]{64})$/i', $encabezado, $m)) {
            Auth::cerrarSesion($m[1]);
        }

        Response::ok(null, 'Sesión cerrada.');
    }

    public function perfil(Request $request): void
    {
        $usuario = Auth::usuario();
        if ($usuario === null) {
            throw new ApiException('Sesión no iniciada o expirada.', 401);
        }

        Response::ok($usuario);
    }

    public function cambiarClave(Request $request): void
    {
        $usuario = Auth::usuario();
        if ($usuario === null) {
            throw new ApiException('Sesión no iniciada o expirada.', 401);
        }

        $datos = Validator::validar($request->cuerpo(), [
            'clave_actual' => 'requerido|max:100',
            'clave_nueva'  => 'requerido|min:8|max:100',
        ]);

        $fila = Database::primero('SELECT password_hash FROM usuarios WHERE id = :id', ['id' => $usuario['id']]);
        if (!password_verify($datos['clave_actual'], $fila['password_hash'])) {
            throw new ApiException('La contraseña actual no es correcta.', 403);
        }

        if ($datos['clave_actual'] === $datos['clave_nueva']) {
            throw new ApiException('La nueva contraseña debe ser distinta de la actual.', 422);
        }

        Database::ejecutar(
            'UPDATE usuarios SET password_hash = :hash WHERE id = :id',
            ['hash' => password_hash($datos['clave_nueva'], PASSWORD_BCRYPT), 'id' => $usuario['id']]
        );

        // Cerrar las demas sesiones del usuario tras cambiar la clave.
        $tokenActual = '';
        if (preg_match('/^Bearer\s+([a-f0-9]{64})$/i', $request->encabezado('Authorization') ?? '', $m)) {
            $tokenActual = hash('sha256', $m[1]);
        }
        Database::ejecutar(
            'DELETE FROM sesiones WHERE usuario_id = :id AND id <> :token',
            ['id' => $usuario['id'], 'token' => $tokenActual]
        );

        Database::insertar('bitacora', [
            'usuario_id'  => $usuario['id'],
            'tabla'       => 'usuarios',
            'registro_id' => $usuario['id'],
            'accion'      => 'actualizar',
            'datos'       => json_encode(['evento' => 'cambio_contrasena'], JSON_UNESCAPED_UNICODE),
        ]);

        Response::ok(null, 'Contraseña actualizada.');
    }
}
