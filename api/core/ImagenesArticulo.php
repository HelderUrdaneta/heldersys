<?php

namespace App\Core;

final class ImagenesArticulo
{
    private const MAX_BYTES = 5 * 1024 * 1024;
    private const DIRECTORIO = __DIR__ . '/../../uploads/articulos/';
    private const TIPOS = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
        'image/gif' => 'gif',
    ];

    public static function datos(Request $request): array
    {
        if (!str_starts_with(strtolower($_SERVER['CONTENT_TYPE'] ?? ''), 'multipart/form-data')) {
            return $request->cuerpo();
        }

        $json = $request->cuerpo('datos');
        if (!is_string($json)) {
            throw new ApiException('No se recibieron los datos. Verifique el límite de tamaño de la solicitud.', 422);
        }
        try {
            $datos = json_decode($json, true, 512, JSON_THROW_ON_ERROR);
        } catch (\JsonException $error) {
            throw new ApiException('Los datos enviados no son JSON válido.', 400, $error);
        }
        if (!is_array($datos)) {
            throw new ApiException('Los datos enviados no son válidos.', 400);
        }
        return $datos;
    }

    public static function validarArchivos(array $esperados): void
    {
        if (array_diff(array_keys($_FILES), $esperados) || array_diff($esperados, array_keys($_FILES))) {
            throw new ApiException('No se recibieron todas las imágenes indicadas. Verifique el límite de archivos y el tamaño de la solicitud.', 422);
        }
    }

    public static function adjunta(array $datos): bool
    {
        if (isset($datos['imagen_adjunta']) && !is_bool($datos['imagen_adjunta'])) {
            throw new ApiException('La indicación de imagen no es válida.', 422);
        }
        return $datos['imagen_adjunta'] ?? false;
    }

    public static function transaccion(callable $operacion): mixed
    {
        $imagenes = [];
        try {
            return Database::transaccion(function () use ($operacion, &$imagenes) {
                return $operacion($imagenes);
            });
        } catch (\Throwable $error) {
            self::limpiar($imagenes);
            throw $error;
        }
    }

    public static function guardar(string $campo): string
    {
        $archivo = $_FILES[$campo];
        if (!is_array($archivo) || !isset($archivo['error'], $archivo['tmp_name']) || !is_int($archivo['error'])
            || !is_string($archivo['tmp_name']) || $archivo['error'] !== UPLOAD_ERR_OK
            || !is_uploaded_file($archivo['tmp_name'])) {
            throw new ApiException('No se pudo recibir la imagen. Verifique su tamaño e intente nuevamente.', 422);
        }
        $tamano = filesize($archivo['tmp_name']);
        if ($tamano === false || $tamano === 0 || $tamano > self::MAX_BYTES) {
            throw new ApiException('La imagen debe contener datos y pesar como máximo 5 MB.', 422);
        }
        $tipo = (new \finfo(FILEINFO_MIME_TYPE))->file($archivo['tmp_name']);
        $medidas = @getimagesize($archivo['tmp_name']);
        if (!is_string($tipo) || !isset(self::TIPOS[$tipo]) || $medidas === false || ($medidas['mime'] ?? '') !== $tipo
            || $medidas[0] < 1 || $medidas[1] < 1 || $medidas[0] > 10000 || $medidas[1] > 10000
            || $medidas[0] * $medidas[1] > 40000000) {
            throw new ApiException('Seleccione una imagen JPEG, PNG, GIF o WebP válida, de hasta 40 megapíxeles.', 422);
        }
        if (!is_dir(self::DIRECTORIO) || !is_file(self::DIRECTORIO . '.htaccess')) {
            throw new ApiException('El directorio protegido de imágenes no está configurado.', 500);
        }
        $nombre = bin2hex(random_bytes(16)) . '.' . self::TIPOS[$tipo];
        if (!move_uploaded_file($archivo['tmp_name'], self::DIRECTORIO . $nombre)) {
            throw new ApiException('No se pudo guardar la imagen en el servidor.', 500);
        }
        return 'uploads/articulos/' . $nombre;
    }

    private static function limpiar(array $rutas): void
    {
        foreach ($rutas as $ruta) {
            if (preg_match('#^uploads/articulos/([a-f0-9]{32}\.(?:jpg|png|webp|gif))$#', $ruta, $m)) {
                $archivo = self::DIRECTORIO . $m[1];
                if (is_file($archivo) && !unlink($archivo)) {
                    error_log('No se pudo eliminar una imagen de artículo tras cancelar el registro: ' . $ruta);
                }
            }
        }
    }
}
