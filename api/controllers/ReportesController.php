<?php

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\Contabilidad;
use App\Core\Database;
use App\Core\Request;
use App\Core\Response;

final class ReportesController
{
    public function resumen(Request $request): void
    {
        if (Database::primero("SELECT d.id FROM documentos_venta d JOIN monedas m ON m.id=d.moneda_id
            JOIN tipos_documento t ON t.id=d.tipo_documento_id WHERE t.codigo='factura' AND d.estado IN ('emitido','pagado')
            AND YEAR(d.fecha)=YEAR(CURDATE()) AND m.codigo<>'USD' AND d.tasa_cambio<=0 LIMIT 1")) {
            throw new ApiException('Hay una factura sin tasa válida para calcular el resumen en USD.',422);
        }
        Response::ok(Database::primero("SELECT
            COALESCE(SUM(CASE WHEN DATE(d.fecha)=CURDATE() THEN ROUND(IF(m.codigo='USD',d.total,d.total/NULLIF(d.tasa_cambio,0)),2) ELSE 0 END),0) AS dia,
            COALESCE(SUM(CASE WHEN YEAR(d.fecha)=YEAR(CURDATE()) AND MONTH(d.fecha)=MONTH(CURDATE()) THEN ROUND(IF(m.codigo='USD',d.total,d.total/NULLIF(d.tasa_cambio,0)),2) ELSE 0 END),0) AS mes,
            COALESCE(SUM(CASE WHEN YEAR(d.fecha)=YEAR(CURDATE()) THEN ROUND(IF(m.codigo='USD',d.total,d.total/NULLIF(d.tasa_cambio,0)),2) ELSE 0 END),0) AS anio
            FROM documentos_venta d JOIN tipos_documento t ON t.id=d.tipo_documento_id JOIN monedas m ON m.id=d.moneda_id
            WHERE t.codigo='factura' AND d.estado IN ('emitido','pagado')"));
    }

    public function listar(Request $request): void
    {
        [$desde,$hasta]=Contabilidad::rango($request);
        $tipo=$request->query('tipo','documentos');
        if (!is_string($tipo) || !in_array($tipo,['documentos','ventas','cobros','cxc','inventario','compras','financiero'],true)) {
            throw new ApiException('El reporte solicitado no es válido.',422);
        }
        $columnas=[];$resumen=[];$where='1=1';$params=[];
        $col=static fn(string $clave,string $titulo,string $formato='texto'):array=>['clave'=>$clave,'titulo'=>$titulo,'formato'=>$formato];
        if ($tipo==='financiero') {
            $filas=FinanzasController::mayorDatos($desde,$hasta);
            $ingresos=$egresos=0;
            foreach ($filas as $f) {
                if ($f['tipo']==='ingreso') $ingresos+=(int)round(($f['haber']-$f['debe'])*100);
                if ($f['tipo']==='egreso') $egresos+=(int)round(($f['debe']-$f['haber'])*100);
            }
            $resumen=['Ingresos del período (USD)'=>$ingresos/100,'Egresos del período (USD)'=>$egresos/100,'Resultado (USD)'=>($ingresos-$egresos)/100];
            $columnas=[$col('codigo','Cuenta'),$col('nombre','Nombre'),$col('tipo','Tipo'),$col('saldo_inicial','Saldo inicial','moneda'),
                $col('debe','Debe','moneda'),$col('haber','Haber','moneda'),$col('saldo','Saldo deudor / acreedor (-)','moneda')];
            Response::ok(['columnas'=>$columnas,'filas'=>$filas,'resumen'=>$resumen,'paginacion'=>['total'=>count($filas),'pagina'=>1,'paginas'=>1]]);
        }
        $fecha='fecha';
        if ($tipo==='documentos' || $tipo==='ventas') {
            $sql="SELECT d.id,'venta' AS origen,DATE(d.fecha) AS fecha,t.codigo AS tipo,d.numero,
                COALESCE(d.cliente_nombre,p.nombre) AS persona,COALESCE(d.usuario_nombre,u.nombre_completo) AS usuario,
                ROUND(IF(m.codigo='USD',d.total,d.total/NULLIF(d.tasa_cambio,0)),2) AS monto,d.estado
                FROM documentos_venta d JOIN tipos_documento t ON t.id=d.tipo_documento_id JOIN clientes c ON c.id=d.cliente_id
                JOIN personas p ON p.id=c.persona_id JOIN usuarios u ON u.id=d.usuario_id JOIN monedas m ON m.id=d.moneda_id";
            if ($tipo==='ventas') $sql.=" WHERE t.codigo='factura' AND d.estado IN ('emitido','pagado')";
            else $sql.=" UNION ALL SELECT c.id,'constancia',DATE(c.fecha_emision),'constancia',c.numero_referencia,p.nombre,u.nombre_completo,NULL,c.estado
                FROM constancias c JOIN personas p ON p.id=c.solicitante_id JOIN usuarios u ON u.id=c.usuario_id";
            $documento=$request->query('documento','');
            if (!is_string($documento) || !in_array($documento,['','factura','nota_entrega','presupuesto','constancia'],true)) {
                throw new ApiException('El tipo de documento no es válido.',422);
            }
            if ($documento) {$where.=' AND tipo=:documento';$params['documento']=$documento;}
            $columnas=[$col('fecha','Fecha'),$col('tipo','Documento'),$col('numero','Número'),$col('persona','Cliente / solicitante'),
                $col('usuario','Usuario'),$col('monto','Monto USD','moneda'),$col('estado','Estado')];
        } elseif ($tipo==='compras') {
            $sql="SELECT c.id,'compra' AS origen,c.fecha,'compra' AS tipo,c.numero_factura AS numero,p.nombre AS persona,
                u.nombre_completo AS usuario,ROUND(IF(m.codigo='USD',c.total,c.total/NULLIF(c.tasa_cambio,0)),2) AS monto,c.estado FROM compras c
                JOIN proveedores pr ON pr.id=c.proveedor_id JOIN personas p ON p.id=pr.persona_id JOIN usuarios u ON u.id=c.usuario_id
                JOIN monedas m ON m.id=c.moneda_id
                WHERE c.estado='registrada'";
            $columnas=[$col('fecha','Fecha'),$col('numero','Factura'),$col('persona','Proveedor'),$col('usuario','Usuario'),$col('monto','Total USD','moneda')];
        } elseif ($tipo==='cobros') {
            $sql="SELECT p.id,'pago' AS origen,DATE(p.fecha) AS fecha,d.numero,COALESCE(d.cliente_nombre,pe.nombre) AS persona,
                f.nombre AS forma,u.nombre_completo AS usuario,p.monto_base AS monto,p.referencia
                FROM pagos p JOIN documentos_venta d ON d.id=p.documento_id JOIN clientes c ON c.id=d.cliente_id
                JOIN personas pe ON pe.id=c.persona_id JOIN formas_pago f ON f.id=p.forma_pago_id JOIN usuarios u ON u.id=p.usuario_id
                WHERE d.estado IN ('emitido','pagado')";
            $columnas=[$col('fecha','Fecha del cobro'),$col('numero','Factura'),$col('persona','Cliente'),$col('forma','Forma de pago'),
                $col('referencia','Referencia'),$col('usuario','Usuario'),$col('monto','Cobrado USD','moneda')];
        } elseif ($tipo==='cxc') {
            $sql="SELECT c.id,'cxc' AS origen,c.fecha_emision AS fecha,d.numero,COALESCE(d.cliente_nombre,p.nombre) AS persona,
                c.fecha_vencimiento,c.monto_original AS monto,c.saldo,
                CASE WHEN c.saldo>0 AND c.fecha_vencimiento<CURDATE() AND c.estado IN ('pendiente','parcial','vencida')
                     THEN 'vencida' ELSE c.estado END AS estado FROM cuentas_por_cobrar c
                JOIN documentos_venta d ON d.id=c.documento_id JOIN clientes cl ON cl.id=c.cliente_id JOIN personas p ON p.id=cl.persona_id
                WHERE d.estado IN ('emitido','pagado')";
            $columnas=[$col('fecha','Emisión'),$col('numero','Factura'),$col('persona','Cliente'),$col('fecha_vencimiento','Vencimiento'),
                $col('monto','Original USD','moneda'),$col('saldo','Saldo actual USD','moneda'),$col('estado','Estado actual')];
        } else {
            if ($desde || $hasta) throw new ApiException('Inventario muestra existencias actuales. Quite el rango de fechas.',422);
            $sql="SELECT a.id,'articulo' AS origen,a.codigo,a.nombre,a.tipo,a.stock_actual,a.stock_critico AS stock_minimo,
                a.costo_promedio,ROUND(a.stock_actual*a.costo_promedio,2) AS monto
                FROM articulos a WHERE a.activo=1 AND a.maneja_stock=1";
            $fecha='codigo';
            $columnas=[$col('codigo','Código'),$col('nombre','Artículo'),$col('tipo','Tipo'),$col('stock_actual','Existencia','numero'),
                $col('stock_minimo','Mínimo','numero'),$col('costo_promedio','Costo promedio USD','moneda'),$col('monto','Valor actual USD','moneda')];
        }
        if ($desde) {$where.=" AND $fecha>=:desde";$params['desde']=$desde;}
        if ($hasta) {$where.=" AND $fecha<=:hasta";$params['hasta']=$hasta;}
        $buscar=$request->query('buscar','');
        if (!is_string($buscar) || mb_strlen($buscar)>150) throw new ApiException('La búsqueda no es válida.',422);
        if ($buscar!=='') {
            $campo=$tipo==='inventario'?'nombre':'persona';
            $numero=$tipo==='inventario'?'codigo':'numero';
            $where.=" AND ($campo LIKE :buscar1 OR $numero LIKE :buscar2)";
            $params['buscar1']=$params['buscar2']='%'.str_replace(['!','%','_'],['!!','!%','!_'],$buscar).'%';
            $where=str_replace('LIKE :buscar1','LIKE :buscar1 ESCAPE \'!\'',$where);
            $where=str_replace('LIKE :buscar2','LIKE :buscar2 ESCAPE \'!\'',$where);
        }
        $pagina=filter_var($request->query('pagina',1),FILTER_VALIDATE_INT);
        if (!$pagina || $pagina<1) throw new ApiException('La página no es válida.',422);
        $totales=Database::primero("SELECT COUNT(*) AS n,COALESCE(SUM(monto),0) AS monto,
            SUM(CASE WHEN monto IS NULL AND origen<>'constancia' THEN 1 ELSE 0 END) AS invalidos"
            .($tipo==='cxc'?',COALESCE(SUM(saldo),0) AS saldo':'')." FROM ($sql) r WHERE $where",$params);
        $total=(int)$totales['n'];$exportar=$request->query('exportar')==='1';
        if ((int)$totales['invalidos']>0) throw new ApiException('Hay documentos sin tasa válida para calcular el reporte en USD.',422);
        if ($exportar && $total>5000) throw new ApiException('Acote la búsqueda para exportar como máximo 5000 filas.',422);
        $limite=$exportar?5000:20;$offset=$exportar?0:($pagina-1)*20;
        $filas=Database::consultar("SELECT * FROM ($sql) r WHERE $where ORDER BY $fecha DESC,origen,id DESC LIMIT $limite OFFSET $offset",$params);
        $resumen=['Registros'=>$total,'Total USD'=>(float)$totales['monto']];
        if ($tipo==='cxc') $resumen['Saldo actual USD']=(float)$totales['saldo'];
        Response::ok(['columnas'=>$columnas,'filas'=>$filas,'resumen'=>$resumen,
            'paginacion'=>['total'=>$total,'pagina'=>$pagina,'paginas'=>(int)ceil($total/20)]]);
    }
}
