<?php

namespace App\Core;

final class Contabilidad
{
    public static function habilitada(): bool
    {
        $fila = Database::primero("SELECT valor FROM parametros WHERE clave='contabilidad_automatica'");
        return $fila !== null && $fila['valor'] === '1';
    }

    public static function centavos(mixed $valor): int
    {
        if ((!is_string($valor) && !is_int($valor) && !is_float($valor))
            || !preg_match('/^\d{1,12}(?:\.\d{1,2})?$/D', (string) $valor)) {
            throw new ApiException('El monto debe ser positivo, con hasta dos decimales y doce enteros.', 422);
        }
        $partes = explode('.', (string) $valor);
        return (int) $partes[0] * 100 + (int) str_pad($partes[1] ?? '', 2, '0');
    }

    public static function fecha(mixed $valor): string
    {
        if (!is_string($valor)) throw new ApiException('La fecha no es válida.', 422);
        $fecha = \DateTimeImmutable::createFromFormat('!Y-m-d', $valor);
        if (!$fecha || $fecha->format('Y-m-d') !== $valor || $valor < '1000-01-01') throw new ApiException('La fecha no es válida.', 422);
        return $valor;
    }

    public static function rango(Request $request): array
    {
        $desde = $request->query('desde');
        $hasta = $request->query('hasta');
        if ($desde !== null && $desde !== '') $desde = self::fecha($desde);
        if ($hasta !== null && $hasta !== '') $hasta = self::fecha($hasta);
        if ($desde && $hasta && $desde > $hasta) throw new ApiException('Desde no puede ser posterior a Hasta.', 422);
        return [$desde ?: null, $hasta ?: null];
    }

    public static function validarLineas(mixed $lineas): array
    {
        if (!is_array($lineas) || count($lineas) < 2 || count($lineas) > 100) {
            throw new ApiException('Agregue entre dos y cien líneas contables.', 422);
        }
        $resultado = []; $debe = $haber = 0;
        foreach ($lineas as $linea) {
            if (!is_array($linea)) throw new ApiException('La línea contable no es válida.', 422);
            $id = filter_var($linea['cuenta_id'] ?? null, FILTER_VALIDATE_INT);
            $d = self::centavos($linea['debe'] ?? 0); $h = self::centavos($linea['haber'] ?? 0);
            if (!$id || $id < 1 || ($d === 0) === ($h === 0)) {
                throw new ApiException('Cada línea requiere una cuenta y un importe solo en Debe o Haber.', 422);
            }
            if (!Database::primero('SELECT id FROM cuentas_contables WHERE id=:id AND activa=1', ['id'=>$id])) {
                throw new ApiException('Una cuenta no está activa o no existe.', 422);
            }
            $debe += $d; $haber += $h;
            $resultado[] = ['cuenta_id'=>$id,'debe'=>$d/100,'haber'=>$h/100];
        }
        if ($debe !== $haber || $debe > 99999999999999) {
            throw new ApiException('El asiento debe estar balanceado y no superar el límite de importe.', 422);
        }
        return $resultado;
    }

    public static function auditar(int $id, string $accion, array $datos): void
    {
        Database::insertar('bitacora', ['usuario_id'=>Auth::id(),'tabla'=>'asientos','registro_id'=>$id,
            'accion'=>$accion,'datos'=>json_encode($datos, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)]);
    }

    private static function automatico(string $origen, int $documento, string $clave, string $fecha, string $descripcion, array $importes): void
    {
        if (!self::habilitada()) return;
        Database::consultar('SELECT id FROM cuentas_contables ORDER BY id FOR UPDATE');
        if (Database::primero('SELECT id FROM asientos WHERE clave_origen=:c', ['c'=>$clave])) return;
        $lineas = [];
        foreach ($importes as [$codigo,$debe,$haber]) {
            if ($debe === 0 && $haber === 0) continue;
            $cuenta = Database::primero('SELECT id FROM cuentas_contables WHERE codigo=:c AND activa=1', ['c'=>$codigo]);
            if (!$cuenta) throw new ApiException('Falta la cuenta contable activa '.$codigo.'.', 422);
            $lineas[] = ['cuenta_id'=>(int)$cuenta['id'],'debe'=>$debe/100,'haber'=>$haber/100];
        }
        $lineas = self::validarLineas($lineas);
        if ($origen === 'pago' && Database::primero("SELECT id FROM asientos
            WHERE origen='pago' AND documento_id=:d AND clave_origen IS NULL AND anulado=0", ['d'=>$documento])) {
            throw new ApiException('Hay asientos de cobro históricos sin vínculo al pago. Revise antes de sincronizar; no se duplicaron.',409);
        }
        if ($origen !== 'pago' && !str_starts_with($clave,'costo:')) {
            $anteriores = Database::consultar('SELECT id FROM asientos WHERE origen=:o AND documento_id=:d AND clave_origen IS NULL AND anulado=0',
                ['o'=>$origen,'d'=>$documento]);
            if (count($anteriores) > 1) throw new ApiException('Hay varios asientos históricos para '.$clave.'. Revise antes de sincronizar.', 409);
            if ($anteriores) {
                $id = (int)$anteriores[0]['id'];
                $totales = Database::primero('SELECT SUM(debe) AS debe,SUM(haber) AS haber FROM asiento_detalles WHERE asiento_id=:id', ['id'=>$id]);
                $esperado = array_sum(array_column($lineas,'debe'));
                if (self::centavos($totales['debe'] ?? 0) !== self::centavos($totales['haber'] ?? 0)
                    || self::centavos($totales['debe'] ?? 0) !== (int)round($esperado*100)) {
                    throw new ApiException('El asiento histórico '.$id.' no coincide con '.$clave.'. No se duplicó ni modificó su contenido.', 409);
                }
                Database::actualizar('asientos', ['clave_origen'=>$clave], 'id=:id',['id'=>$id]);
                self::auditar($id,'actualizar',['operacion'=>'vincular_historico','clave_origen'=>$clave]);
                return;
            }
        }
        $id = Database::insertar('asientos', ['fecha'=>self::fecha(substr($fecha,0,10)),
            'tipo'=>str_starts_with($clave,'costo:')?'ajuste':($origen==='compra'?'egreso':'ingreso'),'descripcion'=>$descripcion,
            'origen'=>$origen,'documento_id'=>$documento,'usuario_id'=>Auth::id(),'clave_origen'=>$clave]);
        foreach ($lineas as $linea) Database::insertar('asiento_detalles', ['asiento_id'=>$id]+$linea);
        self::auditar($id,'crear',['clave_origen'=>$clave,'lineas'=>$lineas]);
    }

    public static function venta(int $id): void
    {
        if (!self::habilitada()) return;
        $d = Database::primero("SELECT d.*,m.codigo AS moneda FROM documentos_venta d JOIN tipos_documento t ON t.id=d.tipo_documento_id
            JOIN monedas m ON m.id=d.moneda_id WHERE d.id=:id AND t.codigo='factura' AND d.estado IN ('emitido','pagado')", ['id'=>$id]);
        if (!$d) return;
        if ($d['moneda'] !== 'USD') throw new ApiException('La contabilidad automática requiere facturas en USD.',422);
        $total=self::centavos($d['total']); $iva=self::centavos($d['monto_iva']);
        $costo=Database::primero("SELECT COALESCE(SUM(ROUND(cantidad*costo_unitario,2)),0) AS monto FROM movimientos_inventario
            WHERE origen='venta' AND tipo='salida' AND documento_id=:id",['id'=>$id]);
        $c=self::centavos($costo['monto']);
        self::automatico('venta',$id,'venta:'.$id,$d['fecha'],'Factura '.$d['numero'],
            [['1.1.03',$total,0],['4.1.01',0,$total-$iva],['2.1.02',0,$iva]]);
        if ($c>0) self::automatico('venta',$id,'costo:'.$id,$d['fecha'],'Costo de factura '.$d['numero'],
            [['5.1.01',$c,0],['1.1.04',0,$c]]);
    }

    public static function compra(int $id): void
    {
        if (!self::habilitada()) return;
        $d=Database::primero("SELECT c.*,m.codigo AS moneda FROM compras c JOIN monedas m ON m.id=c.moneda_id WHERE c.id=:id AND c.estado='registrada'",['id'=>$id]);
        if (!$d) return;
        if ($d['moneda'] !== 'USD') throw new ApiException('La contabilidad automática requiere compras en USD.',422);
        $total=self::centavos($d['total']);$iva=self::centavos($d['monto_iva']);
        if ($total===0) return;
        self::automatico('compra',$id,'compra:'.$id,$d['fecha'],'Compra '.$d['numero_factura'],
            [['1.1.04',$total-$iva,0],['1.1.05',$iva,0],['2.1.01',0,$total]]);
    }

    public static function pago(int $id): void
    {
        if (!self::habilitada()) return;
        $p=Database::primero("SELECT p.*,f.codigo AS forma FROM pagos p JOIN formas_pago f ON f.id=p.forma_pago_id WHERE p.id=:id",['id'=>$id]);
        if (!$p) throw new ApiException('Pago no encontrado para contabilizar.',404);
        self::venta((int)$p['documento_id']);
        $m=self::centavos($p['monto_base']);
        if ($m===0) return;
        if (!in_array($p['forma'],['efectivo','debito','credito','pago_movil','transferencia'],true)) {
            throw new ApiException('La forma de pago no tiene una cuenta contable definida.',422);
        }
        self::automatico('pago',(int)$p['documento_id'],'pago:'.$id,$p['fecha'],'Cobro #'.$id,
            [[$p['forma']==='efectivo'?'1.1.01':'1.1.02',$m,0],['1.1.03',0,$m]]);
    }
}
