<?php

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Auth;
use App\Core\Database;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;

final class CuentasCobrarController
{
    public function listar(Request $request): void
    {
        $consulta = [];
        foreach (['desde', 'hasta', 'estado', 'q', 'pagina', 'por_pagina'] as $campo) {
            $valor = $request->query($campo);
            if ($valor !== null && !is_string($valor)) {
                throw new ApiException('Los filtros de cobros no son válidos.', 422);
            }
            $consulta[$campo] = $valor;
        }
        $datos = Validator::validar($consulta, [
            'desde' => 'opcional|texto|min:10|max:10',
            'hasta' => 'opcional|texto|min:10|max:10',
            'estado' => 'opcional|texto|en:pendiente,parcial,pagada,vencida,incobrable',
            'q' => 'opcional|texto|max:100',
            'pagina' => 'opcional|entero|min:1|max:1000000',
            'por_pagina' => 'opcional|entero|min:1|max:100',
        ]);
        foreach (['desde', 'hasta'] as $campo) {
            if ($datos[$campo] !== null) $this->validarFecha($datos[$campo]);
        }
        if ($datos['desde'] !== null && $datos['hasta'] !== null && $datos['desde'] > $datos['hasta']) {
            throw new ApiException('La fecha Desde no puede ser posterior a Hasta.', 422);
        }
        $estado = "CASE WHEN c.saldo > 0 AND c.fecha_vencimiento < CURDATE()
                   AND c.estado IN ('pendiente','parcial','vencida') THEN 'vencida' ELSE c.estado END";
        $condiciones = ["td.codigo = 'factura'", "dv.condicion_pago = 'credito'", "dv.estado IN ('emitido','pagado')"];
        $parametros = [];
        if ($datos['desde'] !== null) {
            $condiciones[] = 'c.fecha_emision >= :desde';
            $parametros['desde'] = $datos['desde'];
        }
        if ($datos['hasta'] !== null) {
            $condiciones[] = 'c.fecha_emision <= :hasta';
            $parametros['hasta'] = $datos['hasta'];
        }
        if ($datos['estado'] !== null) {
            $condiciones[] = "($estado) = :estado";
            $parametros['estado'] = $datos['estado'];
        }
        if ($datos['q'] !== null) {
            $condiciones[] = "(dv.numero LIKE :numero OR COALESCE(dv.cliente_nombre,p.nombre) LIKE :cliente)";
            $parametros['numero'] = $parametros['cliente'] = '%' . $datos['q'] . '%';
        }
        $from = 'FROM cuentas_por_cobrar c JOIN documentos_venta dv ON dv.id = c.documento_id
                 JOIN tipos_documento td ON td.id = dv.tipo_documento_id
                 JOIN clientes cl ON cl.id = c.cliente_id JOIN personas p ON p.id = cl.persona_id
                 JOIN usuarios u ON u.id = dv.usuario_id';
        $where = implode(' AND ', $condiciones);
        $total = (int) Database::primero("SELECT COUNT(*) AS n $from WHERE $where", $parametros)['n'];
        $pagina = $datos['pagina'] ?? 1;
        $porPagina = $datos['por_pagina'] ?? 20;
        $stmt = Database::conexion()->prepare(
            "SELECT dv.id, dv.numero, 'factura' AS tipo, dv.estado, dv.condicion_pago,
                    COALESCE(dv.cliente_nombre,p.nombre) AS cliente_nombre,
                    COALESCE(dv.usuario_nombre,u.nombre_completo) AS usuario_nombre,
                    c.fecha_emision, c.fecha_vencimiento, c.monto_original AS total,
                    c.saldo, ($estado) AS estado_cobro,
                    (SELECT MAX(s.fecha) FROM seguimientos_cobro s WHERE s.cuenta_id = c.id) AS ultimo_seguimiento
             $from WHERE $where ORDER BY c.fecha_emision DESC, dv.id DESC LIMIT :limite OFFSET :salto"
        );
        foreach ($parametros as $clave => $valor) $stmt->bindValue(':' . $clave, $valor);
        $stmt->bindValue(':limite', $porPagina, \PDO::PARAM_INT);
        $stmt->bindValue(':salto', ($pagina - 1) * $porPagina, \PDO::PARAM_INT);
        $stmt->execute();
        Response::paginado($stmt->fetchAll(), $total, $pagina, $porPagina);
    }

    public function seguimientos(Request $request): void
    {
        $cuenta = $this->cuenta((int) $request->parametro('id'));
        Response::ok($this->historial((int) $cuenta['id']));
    }

    public function crearSeguimiento(Request $request): void
    {
        $cuerpo = $request->cuerpo();
        foreach (['solicitud_id', 'fecha', 'observacion', 'nuevo_plazo'] as $campo) {
            if (isset($cuerpo[$campo]) && !is_string($cuerpo[$campo])) {
                throw new ApiException('Los datos del seguimiento no son válidos.', 422);
            }
        }
        $datos = Validator::validar($cuerpo, [
            'solicitud_id' => 'requerido|texto|min:36|max:36',
            'fecha' => 'requerido|texto|min:10|max:10',
            'observacion' => 'requerido|texto|min:1|max:5000',
            'nuevo_plazo' => 'opcional|texto|min:10|max:10',
        ]);
        if (!preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i', $datos['solicitud_id'])) {
            throw new ApiException('El identificador del seguimiento no es válido.', 422);
        }
        $this->validarFecha($datos['fecha']);
        if ($datos['nuevo_plazo'] !== null) {
            $this->validarFecha($datos['nuevo_plazo']);
            if ($datos['nuevo_plazo'] < $datos['fecha']) {
                throw new ApiException('La promesa de pago no puede ser anterior al seguimiento.', 422);
            }
        }
        $id = (int) $request->parametro('id');
        $hash = hash('sha256', json_encode(['documento_id' => $id, 'datos' => $datos], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR));
        $historial = Database::transaccion(function () use ($id, $datos, $hash): array {
            $cuenta = $this->cuenta($id, true);
            $previo = Database::primero('SELECT cuenta_id,usuario_id,solicitud_hash FROM seguimientos_cobro WHERE solicitud_id = :solicitud', [
                'solicitud' => $datos['solicitud_id'],
            ]);
            if ($previo !== null) {
                if ((int) $previo['cuenta_id'] !== (int) $cuenta['id'] || (int) $previo['usuario_id'] !== Auth::id() || $previo['solicitud_hash'] !== $hash) {
                    throw new ApiException('El identificador corresponde a otro seguimiento.', 409);
                }
                return $this->historial((int) $cuenta['id']);
            }
            if ($cuenta['estado_documento'] !== 'emitido' || !in_array($cuenta['estado'], ['pendiente', 'parcial', 'vencida'], true) || (float) $cuenta['saldo'] <= 0) {
                throw new ApiException('Esta factura no admite nuevos seguimientos de cobro.', 409);
            }
            if ($datos['fecha'] < $cuenta['fecha_emision']) {
                throw new ApiException('El seguimiento no puede ser anterior a la emisión.', 422);
            }
            Database::insertar('seguimientos_cobro', [
                'cuenta_id' => $cuenta['id'], 'fecha' => $datos['fecha'] . ' 00:00:00',
                'observacion' => $datos['observacion'], 'nuevo_plazo' => $datos['nuevo_plazo'],
                'usuario_id' => Auth::id(), 'solicitud_id' => $datos['solicitud_id'], 'solicitud_hash' => $hash,
            ]);
            Database::insertar('bitacora', [
                'usuario_id' => Auth::id(), 'tabla' => 'cuentas_por_cobrar', 'registro_id' => $cuenta['id'],
                'accion' => 'actualizar', 'datos' => json_encode(['operacion' => 'seguimiento', 'documento_id' => $id], JSON_THROW_ON_ERROR),
            ]);
            return $this->historial((int) $cuenta['id']);
        });
        Response::creado($historial, 'Seguimiento registrado.');
    }

    private function cuenta(int $documentoId, bool $bloquear = false): array
    {
        $cuenta = Database::primero(
            "SELECT c.id,c.estado,c.saldo,c.fecha_emision,dv.estado AS estado_documento
             FROM cuentas_por_cobrar c JOIN documentos_venta dv ON dv.id = c.documento_id
             JOIN tipos_documento td ON td.id = dv.tipo_documento_id
             WHERE c.documento_id = :id AND td.codigo = 'factura' AND dv.condicion_pago = 'credito'"
             . ($bloquear ? ' FOR UPDATE' : ''),
            ['id' => $documentoId]
        );
        if ($cuenta === null) throw new ApiException('Factura a crédito no encontrada.', 404);
        return $cuenta;
    }

    private function historial(int $cuentaId): array
    {
        return Database::consultar(
            'SELECT s.id,s.fecha,s.observacion,s.nuevo_plazo,u.nombre_completo AS usuario_nombre
             FROM seguimientos_cobro s JOIN usuarios u ON u.id = s.usuario_id
             WHERE s.cuenta_id = :id ORDER BY s.fecha DESC,s.id DESC',
            ['id' => $cuentaId]
        );
    }

    private function validarFecha(string $valor): void
    {
        $fecha = \DateTimeImmutable::createFromFormat('!Y-m-d', $valor);
        if (!$fecha || $fecha->format('Y-m-d') !== $valor) {
            throw new ApiException('La fecha debe ser válida y tener formato AAAA-MM-DD.', 422);
        }
    }
}
