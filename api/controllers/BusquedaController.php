<?php

/**
 * BusquedaController.php
 *
 * Endpoint de búsqueda unificada (por nombre, documento o RIF). Atención a
 * operaciones LIKE y normalización de textos que pueden ocasionar resultados
 * inesperados si la entrada no se limpia correctamente.
 */

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Auth;
use App\Core\Database;
use App\Core\Request;
use App\Core\Response;

/**
 * Busqueda unificada: un mismo termino consulta nombre, cedula y RIF
 * (con o sin prefijo de letra y con o sin guiones).
 */
final class BusquedaController
{
    private const LIMITE = 15;

    public function buscar(Request $request): void
    {
        if (Auth::usuario() === null) {
            throw new ApiException('Sesión no iniciada o expirada.', 401);
        }

        $tipo = (string) $request->query('tipo', 'cliente');
        $termino = trim((string) $request->query('q', ''));

        if (mb_strlen($termino) < 2) {
            Response::ok([]);
        }

        $resultados = match ($tipo) {
            'cliente'         => $this->personas($termino, 'cliente'),
            'proveedor'       => $this->personas($termino, 'proveedor'),
            'cliente_proveedor' => $this->personas($termino, 'cliente_proveedor'),
            'persona'         => $this->personas($termino, 'todas'),
            'consejo_comunal' => $this->organizaciones($termino, 'consejo_comunal'),
            'empresa'         => $this->organizaciones($termino, 'empresa'),
            'organizacion'    => $this->organizaciones($termino, null),
            'articulo'        => $this->articulos($termino),
            default           => throw new ApiException('Tipo de búsqueda no válido.', 422),
        };

        Response::ok($resultados);
    }

    /**
     * Construye la condicion de coincidencia. Cada ocurrencia necesita su propio
     * marcador porque las consultas preparadas nativas no permiten repetirlos.
     *
     * @return array{0:string,1:array<string,string>}
     */
    private function condicionPersona(string $alias, string $termino): array
    {
        // "V-12.345.678" y "12345678" deben encontrar el mismo registro.
        $soloDigitos = preg_replace('/\D/', '', $termino);
        $texto = '%' . $termino . '%';

        $condiciones = [
            "$alias.nombre LIKE :b_nombre",
            "$alias.numero_documento LIKE :b_doc",
            "CONCAT($alias.tipo_documento, '-', $alias.numero_documento) LIKE :b_full",
        ];
        $params = ['b_nombre' => $texto, 'b_doc' => $texto, 'b_full' => $texto];

        if ($soloDigitos !== '') {
            $condiciones[] = "REPLACE(REPLACE($alias.numero_documento, '-', ''), '.', '') LIKE :b_num";
            $params['b_num'] = '%' . $soloDigitos . '%';
        }

        return ['(' . implode(' OR ', $condiciones) . ')', $params];
    }

    private function personas(string $termino, string $rol): array
    {
        [$condicion, $params] = $this->condicionPersona('p', $termino);

        $join = match ($rol) {
            'cliente'   => 'JOIN clientes r ON r.persona_id = p.id AND r.activo = 1',
            'proveedor' => 'JOIN proveedores r ON r.persona_id = p.id AND r.activo = 1',
            'cliente_proveedor' => 'LEFT JOIN clientes c ON c.persona_id = p.id AND c.activo = 1
                                    LEFT JOIN proveedores pr ON pr.persona_id = p.id AND pr.activo = 1',
            default     => '',
        };
        $columnaId = match ($rol) {
            'todas' => 'NULL',
            'cliente_proveedor' => 'pr.id',
            default => 'r.id',
        };
        $columnasRoles = $rol === 'cliente_proveedor' ? 'c.id AS cliente_id, pr.id AS proveedor_id,' : '';
        $filtroRoles = $rol === 'cliente_proveedor' ? ' AND (c.id IS NOT NULL OR pr.id IS NOT NULL)' : '';

        $sql = "SELECT p.id AS persona_id, $columnaId AS rol_id, $columnasRoles
                   p.tipo_documento, p.numero_documento,
                   CONCAT(p.tipo_documento, '-', p.numero_documento) AS documento,
                   p.nombre, p.telefono, p.correo,
                   COALESCE((SELECT d.calle FROM direcciones d WHERE d.persona_id = p.id AND d.activo = 1 ORDER BY d.creado_en DESC LIMIT 1), p.direccion) AS direccion,
                   p.estado_civil, p.genero
            FROM personas p
            $join
            WHERE p.activo = 1$filtroRoles AND $condicion
            ORDER BY p.nombre
            LIMIT " . self::LIMITE;

        return array_map($this->conEtiqueta(...), Database::consultar($sql, $params));
    }

    private function organizaciones(string $termino, ?string $tipo): array
    {
        [$condicion, $params] = $this->condicionPersona('p', $termino);

        $filtroTipo = '';
        if ($tipo !== null) {
            $filtroTipo = ' AND o.tipo = :tipo';
            $params['tipo'] = $tipo;
        }

        $sql = "SELECT o.id, o.tipo,
                   COALESCE((SELECT d2.parroquia FROM direcciones d2 WHERE d2.organizacion_id = o.id AND d2.activo = 1 ORDER BY d2.creado_en DESC LIMIT 1), o.parroquia) AS parroquia,
                   COALESCE((SELECT d2.municipio FROM direcciones d2 WHERE d2.organizacion_id = o.id AND d2.activo = 1 ORDER BY d2.creado_en DESC LIMIT 1), o.municipio) AS municipio,
                   COALESCE((SELECT d2.estado FROM direcciones d2 WHERE d2.organizacion_id = o.id AND d2.activo = 1 ORDER BY d2.creado_en DESC LIMIT 1), o.estado) AS estado,
                   p.id AS persona_id, p.tipo_documento, p.numero_documento,
                   CONCAT(p.tipo_documento, '-', p.numero_documento) AS documento,
                   p.nombre, p.telefono, p.correo,
                   COALESCE((SELECT d.calle FROM direcciones d WHERE d.persona_id = p.id AND d.activo = 1 ORDER BY d.creado_en DESC LIMIT 1), p.direccion) AS direccion
            FROM organizaciones o
            JOIN personas p ON p.id = o.persona_id
            WHERE o.activo = 1$filtroTipo AND $condicion
            ORDER BY p.nombre
            LIMIT " . self::LIMITE;

        return array_map($this->conEtiqueta(...), Database::consultar($sql, $params));
    }

    private function articulos(string $termino): array
    {
        $patron = '%' . $termino . '%';

        $sql = 'SELECT a.id, a.codigo, a.tipo, a.nombre, a.descripcion, a.exento,
                       a.tasa_iva_compra, a.tasa_iva_venta, a.costo_promedio, d.letra AS departamento,
                       a.stock_actual, a.maneja_stock, a.unidad_id,
                       (SELECT cb1.codigo FROM articulo_codigos_barra cb1 WHERE cb1.articulo_id = a.id ORDER BY cb1.id LIMIT 1) AS codigo_barras,
                       MAX(CASE WHEN n.codigo = \'detal\'       THEN pv.precio END) AS precio_detal,
                       MAX(CASE WHEN n.codigo = \'mayor\'       THEN pv.precio END) AS precio_mayor,
                       MAX(CASE WHEN n.codigo = \'mayor_mayor\' THEN pv.precio END) AS precio_mayor_mayor
                FROM articulos a
                JOIN departamentos d ON d.id = a.departamento_id
                LEFT JOIN v_precios_vigentes pv ON pv.articulo_id = a.id
                LEFT JOIN niveles_precio n ON n.id = pv.nivel_precio_id
                LEFT JOIN articulo_codigos_barra cb ON cb.articulo_id = a.id
                WHERE a.activo = 1
                  AND (a.nombre LIKE :b_nombre OR a.codigo LIKE :b_codigo OR cb.codigo LIKE :b_barra)
                GROUP BY a.id
                ORDER BY a.nombre
                LIMIT ' . self::LIMITE;

        $filas = Database::consultar($sql, [
            'b_nombre' => $patron,
            'b_codigo' => $patron,
            'b_barra'  => $patron,
        ]);

        return array_map(static function (array $fila): array {
            $fila['etiqueta'] = $fila['codigo'] . ' - ' . $fila['nombre'];

            return $fila;
        }, $filas);
    }

    /** Etiqueta lista para mostrar en el datalist. */
    private function conEtiqueta(array $fila): array
    {
        $fila['etiqueta'] = $fila['documento'] . ' - ' . $fila['nombre'];

        return $fila;
    }
}
