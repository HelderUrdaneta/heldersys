<?php

namespace App\Core {
    final class RespuestaConfiguracion extends \RuntimeException
    {
        public function __construct(public mixed $datos) { parent::__construct(); }
    }
    final class Response
    {
        public static function ok(mixed $datos=null,string $mensaje=''): void { throw new RespuestaConfiguracion($datos); }
        public static function creado(mixed $datos=null,string $mensaje=''): void { throw new RespuestaConfiguracion($datos); }
        public static function paginado(array $items,int $total,int $pagina,int $porPagina): void { throw new RespuestaConfiguracion($items); }
    }
}
namespace {
    use App\Core\ApiException;
    use App\Core\Auth;
    use App\Core\Config;
    use App\Core\Database;
    use App\Core\Request;
    use App\Core\RespuestaConfiguracion;

    $raiz=dirname(__DIR__);
    spl_autoload_register(static function(string $clase) use ($raiz): void {
        if (!str_starts_with($clase,'App\\')) return;
        $partes=explode('\\',$clase);
        require_once $raiz.DIRECTORY_SEPARATOR.'api'.DIRECTORY_SEPARATOR.
            ($partes[1]==='Core'?'core':'controllers').DIRECTORY_SEPARATOR.$partes[2].'.php';
    });
    function comprobar(bool $condicion,string $mensaje): void { if (!$condicion) throw new \RuntimeException($mensaje); }
    function peticion(string $metodo,string $ruta,array $datos=[],array $query=[]): mixed
    {
        static $router;
        if (!$router) { $router=new \App\Core\Router(); require dirname(__DIR__).DIRECTORY_SEPARATOR.'api'.DIRECTORY_SEPARATOR.'routes.php'; }
        $_SERVER['CONTENT_TYPE']='';$_SERVER['REQUEST_METHOD']=$metodo;$_SERVER['REQUEST_URI']=$ruta;$_SERVER['SCRIPT_NAME']='/index.php';
        $_POST=$datos;$_GET=$query;$_FILES=[];
        try { $router->despachar(new Request()); }
        catch (RespuestaConfiguracion $r) { return $r->datos; }
        throw new \RuntimeException('No se recibió respuesta.');
    }
    function rechazar(callable $accion,int $codigo): void
    {
        try { $accion(); } catch(ApiException $e) { comprobar($e->getCode()===$codigo,$e->getMessage()); return; }
        throw new \RuntimeException('No se rechazó la operación inválida.');
    }
    $cfg=require $raiz.DIRECTORY_SEPARATOR.'api'.DIRECTORY_SEPARATOR.'config'.DIRECTORY_SEPARATOR.'config.php';
    $db=$cfg['db'];$nombre='heldersys_test_config_'.bin2hex(random_bytes(6));
    $p=new \PDO(sprintf('mysql:host=%s;port=%d;charset=%s',$db['host'],$db['port'],$db['charset']),$db['user'],$db['password'],
        [\PDO::ATTR_ERRMODE=>\PDO::ERRMODE_EXCEPTION,\PDO::MYSQL_ATTR_MULTI_STATEMENTS=>true]);
    $creada=false;
    try {
        $p->exec("CREATE DATABASE `$nombre` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
        $creada=true;$p->exec("USE `$nombre`");
        $s=file_get_contents($raiz.DIRECTORY_SEPARATOR.'database'.DIRECTORY_SEPARATOR.'01_schema.sql');
        $s=preg_replace('/DROP DATABASE IF EXISTS heldersys;\s*CREATE DATABASE heldersys\s+DEFAULT CHARACTER SET utf8mb4\s+DEFAULT COLLATE utf8mb4_unicode_ci;\s*USE heldersys;/i','',$s,1,$n);
        comprobar($n===1,'El esquema no se aisló.');$p->exec($s);
        $s=file_get_contents($raiz.DIRECTORY_SEPARATOR.'database'.DIRECTORY_SEPARATOR.'02_seed.sql');
        $s=preg_replace('/^USE heldersys;\s*$/mi','',$s,1,$n);comprobar($n===1,'La carga no se aisló.');$p->exec($s);
        $s=file_get_contents($raiz.DIRECTORY_SEPARATOR.'database'.DIRECTORY_SEPARATOR.'migrations'.DIRECTORY_SEPARATOR.'20261227_configuracion_finanzas.sql');
        $p->exec($s);$p->exec($s);
        $p->exec("CREATE TABLE direcciones (id INT AUTO_INCREMENT PRIMARY KEY,persona_id INT,calle VARCHAR(255),activo TINYINT DEFAULT 1,creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
            INSERT INTO personas (tipo_documento,numero_documento,nombre) VALUES ('V','11111111','Persona de prueba');
            INSERT INTO clientes (persona_id) VALUES (1);
            INSERT INTO proveedores (persona_id) VALUES (1);
            INSERT INTO articulos (codigo,departamento_id,nombre,costo_promedio,stock_actual) VALUES ('TEST1',1,'Artículo de prueba',1,10)");
        $cfg['db']['database']=$nombre;
        (new \ReflectionProperty(Config::class,'valores'))->setValue(null,$cfg);
        $auth=new \ReflectionProperty(Auth::class,'usuario');
        $auth->setValue(null,['id'=>1,'nombre_completo'=>'Administrador','permisos'=>['config.gestionar','finanzas.ver','finanzas.gestionar',
            'reportes.ver','ventas.crear','ventas.ver','ventas.cobrar','inventario.gestionar']]);
        $negocio=peticion('GET','/configuracion/negocio');
        $datos=['rif'=>'J-12345678-9','nombre'=>'Negocio de prueba','representante'=>'Representante de prueba','direccion'=>'Dirección de prueba',
            'correo'=>'negocio@example.test','telefono'=>'0000-0000000','observaciones'=>'Observación'];
        comprobar(peticion('POST','/configuracion/negocio',$datos)['nombre']===$datos['nombre'],'No persistió el negocio.');
        rechazar(fn()=>peticion('POST','/configuracion/negocio',array_replace($datos,['rif'=>'incorrecto'])),422);
        rechazar(fn()=>peticion('POST','/configuracion/negocio',array_replace($datos,['imagen_adjunta'=>true])),422);
        $tasasAntes=(int)$p->query('SELECT COUNT(*) FROM tasas_cambio')->fetchColumn();
        peticion('POST','/tasas',['tasas'=>[['codigo'=>'VES','tasa'=>'41.123456'],['codigo'=>'COP','tasa'=>'4100']]]);
        peticion('POST','/tasas',['tasas'=>[['codigo'=>'VES','tasa'=>'42']]]);
        comprobar((int)$p->query('SELECT COUNT(*) FROM tasas_cambio')->fetchColumn()===$tasasAntes+3,'Se sobrescribió el historial de tasas.');
        $tasas=peticion('GET','/tasas');
        comprobar((float)array_values(array_filter($tasas,fn($t)=>$t['codigo']==='VES'))[0]['tasa']===42.0,'No se aplicó la última tasa.');
        rechazar(fn()=>peticion('POST','/tasas',['tasas'=>[['codigo'=>'EUR','tasa'=>2]]]),422);
        rechazar(fn()=>peticion('POST','/tasas',['tasas'=>[['codigo'=>'VES','tasa'=>1],['codigo'=>'VES','tasa'=>2]]]),422);
        $factura=['solicitud_id'=>'11111111-1111-4111-8111-111111111111','tipo'=>'factura','condicion_pago'=>'credito','cliente_id'=>1,'caja_id'=>1,
            'fecha'=>'2026-12-26','fecha_vencimiento'=>'2027-01-26','numero_control'=>'CTRL-001',
            'productos'=>[['articulo_id'=>1,'cantidad'=>2,'precio_unitario'=>10,'iva'=>16]]];
        $venta=peticion('POST','/documentos-venta',$factura);
        $id=(int)$venta['id'];
        comprobar((int)$p->query("SELECT COUNT(*) FROM asientos WHERE clave_origen='venta:$id'")->fetchColumn()===1,'No se contabilizó la venta.');
        peticion('POST','/documentos-venta',$factura);
        $abono=['solicitud_id'=>'22222222-2222-4222-8222-222222222222','forma_pago_id'=>1,'monto'=>10];
        peticion('POST',"/documentos-venta/$id/abonos",$abono);
        peticion('POST',"/documentos-venta/$id/abonos",$abono);
        comprobar((int)$p->query("SELECT COUNT(*) FROM asientos WHERE origen='pago'")->fetchColumn()===1,'El cobro se duplicó o no se contabilizó.');
        $compra=['persona_id'=>1,'numero_factura'=>'COMPRA-1','fecha'=>'2026-12-26','productos'=>[
            ['articulo_id'=>1,'cantidad'=>1,'costo_unitario'=>5,'exento'=>0,'tasa_iva_compra'=>16,'tasa_iva_venta'=>16,
                'precios'=>['detal'=>10,'mayor'=>null,'mayor_mayor'=>null]]]];
        peticion('POST','/compras',$compra);
        comprobar((int)$p->query("SELECT COUNT(*) FROM asientos WHERE origen='compra'")->fetchColumn()===1,'No se contabilizó la compra.');
        comprobar((float)$p->query("SELECT SUM(d.haber) FROM asiento_detalles d JOIN cuentas_contables c ON c.id=d.cuenta_id
            JOIN asientos a ON a.id=d.asiento_id WHERE a.origen='compra' AND c.codigo='2.1.01'")->fetchColumn()===5.8,'La compra no generó cuentas por pagar.');
        $cuentas=peticion('GET','/finanzas/cuentas');
        $caja=(int)array_values(array_filter($cuentas,fn($c)=>$c['codigo']==='1.1.01'))[0]['id'];
        $capital=(int)array_values(array_filter($cuentas,fn($c)=>$c['codigo']==='3.1.01'))[0]['id'];
        $manual=['solicitud_id'=>'33333333-3333-4333-8333-333333333333','fecha'=>'2026-01-01','tipo'=>'ajuste','descripcion'=>'Apertura de prueba',
            'lineas'=>[['cuenta_id'=>$caja,'debe'=>'100.01','haber'=>0],['cuenta_id'=>$capital,'debe'=>0,'haber'=>'100.01']]];
        $m=peticion('POST','/finanzas/asientos',$manual);
        comprobar(peticion('POST','/finanzas/asientos',$manual)['id']===$m['id'],'El asiento manual se duplicó.');
        rechazar(fn()=>peticion('POST','/finanzas/asientos',array_replace($manual,['lineas'=>[['cuenta_id'=>$caja,'debe'=>10,'haber'=>0],['cuenta_id'=>$capital,'debe'=>0,'haber'=>9]]])),422);
        rechazar(fn()=>peticion('POST','/finanzas/asientos',array_replace($manual,['lineas'=>[['cuenta_id'=>$caja,'debe'=>'1.001','haber'=>0],['cuenta_id'=>$capital,'debe'=>0,'haber'=>'1.001']]])),422);
        $mayor=peticion('GET','/finanzas/mayor',[],['desde'=>'2026-12-26','hasta'=>'9999-12-31']);
        $c=array_values(array_filter($mayor,fn($c)=>$c['codigo']==='1.1.01'))[0];
        comprobar((float)$c['saldo_inicial']===100.01 && (float)$c['debe']===10.0 && (float)$c['saldo']===110.01,
            'Saldo inicial o movimientos del mayor incorrectos: '.json_encode($c));
        $edit=array_replace($manual,['version'=>1,'descripcion'=>'Apertura corregida']);
        peticion('PUT','/finanzas/asientos/'.$m['id'],$edit);
        rechazar(fn()=>peticion('PUT','/finanzas/asientos/'.$m['id'],$edit),409);
        rechazar(fn()=>peticion('POST','/finanzas/asientos/1/anular',['version'=>1]),409);
        peticion('POST','/finanzas/asientos/'.$m['id'].'/anular',['version'=>2]);
        comprobar((int)$p->query('SELECT anulado FROM asientos WHERE id='.$m['id'])->fetchColumn()===1,'No se conservó el asiento anulado.');
        $antes=(int)$p->query('SELECT COUNT(*) FROM asientos')->fetchColumn();
        comprobar(peticion('POST','/finanzas/sincronizar')['creados']===0,'Sincronizar duplicó asientos.');
        $p->exec("UPDATE asientos SET clave_origen=NULL WHERE clave_origen='venta:$id'");
        comprobar(peticion('POST','/finanzas/sincronizar')['creados']===0,'No se vinculó el asiento histórico existente.');
        comprobar((int)$p->query('SELECT COUNT(*) FROM asientos')->fetchColumn()===$antes,'Se alteró el historial.');
        $pagoHistorico=$p->query("SELECT id,clave_origen FROM asientos WHERE origen='pago'")->fetch(\PDO::FETCH_ASSOC);
        $p->exec('UPDATE asientos SET clave_origen=NULL WHERE id='.(int)$pagoHistorico['id']);
        rechazar(fn()=>peticion('POST','/finanzas/sincronizar'),409);
        comprobar((int)$p->query('SELECT COUNT(*) FROM asientos')->fetchColumn()===$antes,'Se duplicó un cobro histórico sin vínculo.');
        $p->exec('UPDATE asientos SET clave_origen='.$p->quote($pagoHistorico['clave_origen']).' WHERE id='.(int)$pagoHistorico['id']);
        foreach (['documentos','ventas','cobros','cxc','inventario','compras','financiero'] as $tipo) {
            $reporte=peticion('GET','/reportes',[],['tipo'=>$tipo]);
            comprobar(isset($reporte['columnas'],$reporte['filas'],$reporte['resumen'],$reporte['paginacion']) && count($reporte['filas'])>0,'Reporte vacío o incorrecto: '.$tipo);
        }
        $p->exec("UPDATE documentos_venta SET tasa_cambio=40 WHERE id=$id");
        $r=peticion('GET','/reportes',[],['tipo'=>'ventas','desde'=>'2026-12-26','hasta'=>'2026-12-26']);
        comprobar((float)$r['resumen']['Total USD']===23.2,'Las ventas no corresponden a las facturas.');
        comprobar((float)peticion('GET','/reportes',[],['tipo'=>'documentos'])['resumen']['Total USD']===23.2,'Los documentos reconvirtieron USD.');
        $p->exec("UPDATE documentos_venta SET fecha=CURDATE() WHERE id=$id");
        foreach (peticion('GET','/reportes/resumen') as $totalPeriodo) {
            comprobar((float)$totalPeriodo===23.2,'El resumen convirtió nuevamente una factura en USD.');
        }
        $p->exec("UPDATE documentos_venta SET fecha='2026-12-26' WHERE id=$id");
        $p->exec('UPDATE compras SET tasa_cambio=40');
        comprobar((float)peticion('GET','/reportes',[],['tipo'=>'compras'])['resumen']['Total USD']===5.8,'Las compras reconvirtieron USD.');
        $ves=(int)$p->query("SELECT id FROM monedas WHERE codigo='VES'")->fetchColumn();
        $p->exec("UPDATE documentos_venta SET moneda_id=$ves,total=928 WHERE id=$id");
        comprobar((float)peticion('GET','/reportes',[],['tipo'=>'ventas'])['resumen']['Total USD']===23.2,'La conversión extranjera no respeta unidades por USD.');
        $p->exec("UPDATE documentos_venta SET total=1,fecha=CURDATE() WHERE id=$id");
        comprobar((float)peticion('GET','/reportes',[],['tipo'=>'ventas'])['resumen']['Total USD']===0.03
            && (float)peticion('GET','/reportes/resumen')['dia']===0.03,'El resumen no respeta el redondeo del documento.');
        $p->exec("UPDATE documentos_venta SET tasa_cambio=0 WHERE id=$id");
        rechazar(fn()=>peticion('GET','/reportes',[],['tipo'=>'ventas']),422);
        rechazar(fn()=>peticion('GET','/reportes/resumen'),422);
        $p->exec("UPDATE documentos_venta SET moneda_id=1,total=23.2,tasa_cambio=40,fecha='2026-12-26' WHERE id=$id");
        comprobar((float)peticion('GET','/reportes',[],['tipo'=>'cobros'])['resumen']['Total USD']===10.0,'Se mezcló lo facturado con lo cobrado.');
        comprobar((float)peticion('GET','/reportes',[],['tipo'=>'cxc'])['resumen']['Saldo actual USD']===13.2,'Saldo de cartera incorrecto.');
        rechazar(fn()=>peticion('GET','/reportes',[],['tipo'=>'inventario','desde'=>'2026-01-01']),422);
        rechazar(fn()=>peticion('GET','/reportes',[],['desde'=>'2026-02-30']),422);
        rechazar(fn()=>peticion('GET','/finanzas/diario',[],['desde'=>'2026-12-27','hasta'=>'2026-12-26']),422);
        rechazar(fn()=>peticion('POST','/finanzas/asientos',array_replace($manual,['fecha'=>'0000-01-01'])),422);
        comprobar(peticion('GET','/reportes',[],['tipo'=>'ventas','buscar'=>'%'])['paginacion']['total']===0,'La búsqueda interpreta comodines.');
        $totales=$p->query('SELECT SUM(debe) AS d,SUM(haber) AS h FROM asiento_detalles')->fetch(\PDO::FETCH_ASSOC);
        comprobar($totales['d']===$totales['h'],'Los asientos no están balanceados.');
        $auth->setValue(null,['id'=>1,'permisos'=>[]]);
        foreach (['/configuracion/negocio','/reportes','/finanzas/diario','/finanzas/mayor'] as $ruta) rechazar(fn()=>peticion('GET',$ruta),403);
        rechazar(fn()=>peticion('POST','/finanzas/sincronizar'),403);
        echo "Configuración, tasas históricas, ventas/compras/cobros automáticos, manuales, mayor, reportes y permisos: correctos.\n";
    } finally { if ($creada) $p->exec("DROP DATABASE `$nombre`"); }
}
