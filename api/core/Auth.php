<?php

/**
 * Auth.php
 *
 * Manejador de autenticación y permisos. Revisar tokens/sesiones si aparecen
 * 401/403; las rutas que requieren permisos fallarán aquí.
 */

namespace App\Core;

final class Auth
{
    private static ?array $usuario = null;

    /** Token en claro que envia el cliente; en BD se guarda solo su hash. */
    public static function iniciarSesion(string $usuario, string $clave, ?string $ip, ?string $agente): array
    {
        $fila = Database::primero(
            'SELECT u.id, u.usuario, u.nombre_completo, u.correo, u.password_hash, u.activo,
                    u.rol_id, r.codigo AS rol
             FROM usuarios u
             JOIN roles r ON r.id = u.rol_id
             WHERE u.usuario = :usuario',
            ['usuario' => $usuario]
        );

        // Mensaje generico: no revela si el usuario existe.
        if ($fila === null || !password_verify($clave, $fila['password_hash'])) {
            throw new ApiException('Usuario o contraseña incorrectos.', 401);
        }

        if ((int) $fila['activo'] !== 1) {
            throw new ApiException('El usuario está inactivo.', 403);
        }

        $token = bin2hex(random_bytes(32));
        $minutos = (int) Config::get('app.sesion_minutos', 480);

        Database::insertar('sesiones', [
            'id'         => hash('sha256', $token),
            'usuario_id' => $fila['id'],
            'ip'         => $ip !== null ? inet_pton($ip) : null,
            'user_agent' => $agente !== null ? substr($agente, 0, 255) : null,
            'creada_en'  => date('Y-m-d H:i:s'),
            'expira_en'  => date('Y-m-d H:i:s', time() + $minutos * 60),
        ]);

        Database::ejecutar('UPDATE usuarios SET ultimo_acceso = NOW() WHERE id = :id', ['id' => $fila['id']]);
        Database::insertar('bitacora', [
            'usuario_id' => $fila['id'],
            'tabla'      => 'usuarios',
            'registro_id'=> $fila['id'],
            'accion'     => 'login',
            'ip'         => $ip !== null ? inet_pton($ip) : null,
        ]);

        unset($fila['password_hash']);

        return [
            'token'    => $token,
            'usuario'  => $fila,
            'permisos' => self::permisosDeRol((int) $fila['rol_id']),
        ];
    }

    public static function cerrarSesion(string $token): void
    {
        Database::ejecutar('DELETE FROM sesiones WHERE id = :id', ['id' => hash('sha256', $token)]);
    }

    public static function autenticar(Request $request): ?array
    {
        $encabezado = $request->encabezado('Authorization') ?? '';
        if (!preg_match('/^Bearer\s+([a-f0-9]{64})$/i', $encabezado, $m)) {
            return null;
        }

        $fila = Database::primero(
            'SELECT u.id, u.usuario, u.nombre_completo, u.correo, u.rol_id, r.codigo AS rol
             FROM sesiones s
             JOIN usuarios u ON u.id = s.usuario_id
             JOIN roles r ON r.id = u.rol_id
             WHERE s.id = :id AND s.expira_en > NOW() AND u.activo = 1',
            ['id' => hash('sha256', $m[1])]
        );

        if ($fila !== null) {
            $fila['permisos'] = self::permisosDeRol((int) $fila['rol_id']);
            self::$usuario = $fila;
        }

        return self::$usuario;
    }

    public static function usuario(): ?array
    {
        return self::$usuario;
    }

    public static function id(): int
    {
        return (int) (self::$usuario['id'] ?? 0);
    }

    public static function exigirPermiso(string $permiso): void
    {
        if (self::$usuario === null) {
            throw new ApiException('Sesión no iniciada o expirada.', 401);
        }

        if (!in_array($permiso, self::$usuario['permisos'], true)) {
            throw new ApiException('No tiene permiso para esta acción.', 403);
        }
    }

    /** @return string[] */
    private static function permisosDeRol(int $rolId): array
    {
        $filas = Database::consultar(
            'SELECT p.codigo FROM rol_permiso rp
             JOIN permisos p ON p.id = rp.permiso_id
             WHERE rp.rol_id = :rol',
            ['rol' => $rolId]
        );

        return array_column($filas, 'codigo');
    }
}
