<?php

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Auth;
use App\Core\Contabilidad;
use App\Core\Database;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;

final class FinanzasController
{
    public function cuentas(Request $request): void
    {
        Response::ok(Database::consultar('SELECT id,codigo,nombre,tipo FROM cuentas_contables WHERE activa=1 ORDER BY codigo'));
    }

    public function diario(Request $request): void
    {
        [$desde,$hasta]=Contabilidad::rango($request);
        $where='a.anulado=0'; $params=[];
        if ($desde) { $where.=' AND a.fecha>=:desde';$params['desde']=$desde; }
        if ($hasta) { $where.=' AND a.fecha<=:hasta';$params['hasta']=$hasta; }
        $pagina=filter_var($request->query('pagina',1),FILTER_VALIDATE_INT);
        if (!$pagina || $pagina<1) throw new ApiException('La página no es válida.',422);
        $total=(int)Database::primero("SELECT COUNT(*) AS n FROM asientos a WHERE $where",$params)['n'];
        $exportar=$request->query('exportar')==='1';
        if ($exportar && $total>5000) throw new ApiException('Acote las fechas para exportar como máximo 5000 asientos.',422);
        $limite=$exportar?5000:20;$offset=$exportar?0:($pagina-1)*20;
        $filas=Database::consultar("SELECT a.*,u.nombre_completo AS usuario,
            COALESCE(SUM(d.debe),0) AS debe,COALESCE(SUM(d.haber),0) AS haber
            FROM asientos a JOIN usuarios u ON u.id=a.usuario_id LEFT JOIN asiento_detalles d ON d.asiento_id=a.id
            WHERE $where GROUP BY a.id ORDER BY a.fecha DESC,a.id DESC LIMIT $limite OFFSET $offset",$params);
        foreach ($filas as &$fila) $fila['lineas']=Database::consultar('SELECT d.cuenta_id,c.codigo,c.nombre,d.debe,d.haber
            FROM asiento_detalles d JOIN cuentas_contables c ON c.id=d.cuenta_id WHERE d.asiento_id=:id ORDER BY d.id',['id'=>$fila['id']]);
        unset($fila);
        Response::ok(['filas'=>$filas,'paginacion'=>['total'=>$total,'pagina'=>$pagina,'paginas'=>(int)ceil($total/20)]]);
    }

    public static function mayorDatos(?string $desde, ?string $hasta): array
    {
        $where='a.anulado=0';$params=[];
        if ($hasta) {$where.=' AND a.fecha<=:hasta';$params['hasta']=$hasta;}
        $rows=Database::consultar("SELECT c.id,c.codigo,c.nombre,c.tipo,a.fecha,d.debe,d.haber
            FROM asiento_detalles d JOIN asientos a ON a.id=d.asiento_id JOIN cuentas_contables c ON c.id=d.cuenta_id
            WHERE $where ORDER BY c.codigo,a.fecha,a.id,d.id",$params);
        $cuentas=[];
        foreach ($rows as $r) {
            $id=$r['id'];
            if (!isset($cuentas[$id])) $cuentas[$id]=['id'=>$id,'codigo'=>$r['codigo'],'nombre'=>$r['nombre'],'tipo'=>$r['tipo'],
                'saldo_inicial'=>0,'debe'=>0,'haber'=>0,'saldo'=>0];
            $d=Contabilidad::centavos($r['debe']);$h=Contabilidad::centavos($r['haber']);
            if ($desde && $r['fecha']<$desde) $cuentas[$id]['saldo_inicial']+=$d-$h;
            else {$cuentas[$id]['debe']+=$d;$cuentas[$id]['haber']+=$h;}
        }
        foreach ($cuentas as &$c) {
            $c['saldo']=$c['saldo_inicial']+$c['debe']-$c['haber'];
            foreach (['saldo_inicial','debe','haber','saldo'] as $k) $c[$k]/=100;
        }
        unset($c);
        return array_values($cuentas);
    }

    public function mayor(Request $request): void
    {
        [$desde,$hasta]=Contabilidad::rango($request);
        Response::ok(self::mayorDatos($desde,$hasta));
    }

    private function validar(Request $request): array
    {
        $cuerpo=$request->cuerpo();
        if (!is_string($cuerpo['descripcion'] ?? null) || !is_string($cuerpo['tipo'] ?? null)) {
            throw new ApiException('La descripción y el tipo no son válidos.',422);
        }
        $datos=Validator::validar($cuerpo,['descripcion'=>'requerido|texto|min:2|max:255',
            'tipo'=>'requerido|texto|en:ingreso,egreso,transferencia,ajuste']);
        $datos['fecha']=Contabilidad::fecha($cuerpo['fecha'] ?? null);
        $datos['lineas']=Contabilidad::validarLineas($cuerpo['lineas'] ?? null);
        return $datos;
    }

    public function crear(Request $request): void
    {
        $datos=$this->validar($request);
        $solicitud=$request->cuerpo('solicitud_id');
        if (!is_string($solicitud) || !preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i',$solicitud)) {
            throw new ApiException('El identificador de solicitud no es válido.',422);
        }
        $hash=hash('sha256',json_encode($datos,JSON_THROW_ON_ERROR));
        $id=Database::transaccion(function() use ($datos,$solicitud,$hash): int {
            Database::consultar('SELECT id FROM cuentas_contables ORDER BY id FOR UPDATE');
            $previo=Database::primero('SELECT id,usuario_id,solicitud_hash FROM asientos WHERE solicitud_id=:s',['s'=>$solicitud]);
            if ($previo) {
                if ((int)$previo['usuario_id']!==Auth::id() || $previo['solicitud_hash']!==$hash) throw new ApiException('La solicitud corresponde a otro asiento.',409);
                return (int)$previo['id'];
            }
            $lineas=$datos['lineas'];unset($datos['lineas']);
            $id=Database::insertar('asientos',$datos+['usuario_id'=>Auth::id(),'origen'=>'manual','solicitud_id'=>$solicitud,'solicitud_hash'=>$hash]);
            foreach ($lineas as $l) Database::insertar('asiento_detalles',['asiento_id'=>$id]+$l);
            Contabilidad::auditar($id,'crear',$datos+['lineas'=>$lineas]);
            return $id;
        });
        Response::creado(['id'=>$id],'Asiento registrado.');
    }

    private function manual(Request $request): array
    {
        $id=filter_var($request->parametro('id'),FILTER_VALIDATE_INT);
        if (!$id || $id<1) throw new ApiException('Identificador no válido.',422);
        $fila=Database::primero('SELECT * FROM asientos WHERE id=:id FOR UPDATE',['id'=>$id]);
        if (!$fila) throw new ApiException('Asiento no encontrado.',404);
        if ($fila['origen']!=='manual' || $fila['anulado']) throw new ApiException('Solo puede corregir o anular asientos manuales vigentes.',409);
        $version=filter_var($request->cuerpo('version'),FILTER_VALIDATE_INT);
        if ($version!==(int)$fila['version']) throw new ApiException('El asiento cambió; actualice la consulta.',409);
        return $fila;
    }

    public function actualizar(Request $request): void
    {
        $datos=$this->validar($request);
        Database::transaccion(function() use ($request,$datos): void {
            $fila=$this->manual($request);
            $antes=Database::consultar('SELECT cuenta_id,debe,haber FROM asiento_detalles WHERE asiento_id=:id',['id'=>$fila['id']]);
            $lineas=$datos['lineas'];unset($datos['lineas']);
            Database::actualizar('asientos',$datos+['version'=>(int)$fila['version']+1],'id=:id',['id'=>$fila['id']]);
            Database::ejecutar('DELETE FROM asiento_detalles WHERE asiento_id=:id',['id'=>$fila['id']]);
            foreach ($lineas as $l) Database::insertar('asiento_detalles',['asiento_id'=>$fila['id']]+$l);
            Contabilidad::auditar((int)$fila['id'],'actualizar',['antes'=>$fila+['lineas'=>$antes],'despues'=>$datos+['lineas'=>$lineas]]);
        });
        Response::ok(null,'Asiento corregido.');
    }

    public function anular(Request $request): void
    {
        Database::transaccion(function() use ($request): void {
            $fila=$this->manual($request);
            Database::actualizar('asientos',['anulado'=>1,'version'=>(int)$fila['version']+1],'id=:id',['id'=>$fila['id']]);
            Contabilidad::auditar((int)$fila['id'],'anular',$fila);
        });
        Response::ok(null,'Asiento anulado; se conserva el historial.');
    }

    public function sincronizar(Request $request): void
    {
        if (!Contabilidad::habilitada()) throw new ApiException('Aplique la migración de Finanzas antes de sincronizar.',409);
        $resultado=Database::transaccion(function(): array {
            $antes=(int)Database::primero('SELECT COUNT(*) AS n FROM asientos')['n'];
            foreach (Database::consultar("SELECT d.id FROM documentos_venta d JOIN tipos_documento t ON t.id=d.tipo_documento_id
                WHERE t.codigo='factura' AND d.estado IN ('emitido','pagado') ORDER BY d.id") as $d) Contabilidad::venta((int)$d['id']);
            foreach (Database::consultar("SELECT id FROM compras WHERE estado='registrada' ORDER BY id") as $d) Contabilidad::compra((int)$d['id']);
            foreach (Database::consultar("SELECT p.id FROM pagos p JOIN documentos_venta d ON d.id=p.documento_id
                WHERE d.estado IN ('emitido','pagado') ORDER BY p.id") as $d) Contabilidad::pago((int)$d['id']);
            return ['creados'=>(int)Database::primero('SELECT COUNT(*) AS n FROM asientos')['n']-$antes];
        });
        Response::ok($resultado,'Documentos sincronizados sin duplicar asientos.');
    }
}
