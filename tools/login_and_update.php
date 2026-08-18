<?php
function post($url, $data) {
    $opts = ['http' => ['method' => 'POST','header' => "Content-Type: application/json\r\n",'content' => json_encode($data),'ignore_errors'=>true]];
    $ctx = stream_context_create($opts);
    $res = @file_get_contents($url, false, $ctx);
    $code = 0; if (isset($http_response_header) && preg_match('#HTTP/\S+ (\d{3})#', $http_response_header[0], $m)) $code = (int)$m[1];
    return [$code, $res, $http_response_header ?? []];
}

$base = 'http://localhost/heldersys/api';
list($c, $r) = post($base . '/auth/login', ['usuario'=>'Admin','clave'=>'Admin123']);
echo "LOGIN HTTP $c\n";
echo $r . "\n";
if ($c !== 200) exit(1);
$j = json_decode($r, true);
$token = $j['datos']['token'] ?? null;
if (!$token) { echo "No token\n"; exit(1); }

// Now PUT update with Authorization
$opts = ['http' => ['method' => 'PUT','header' => "Content-Type: application/json\r\nAuthorization: Bearer $token\r\n",'content' => json_encode(['documento'=>'C-10000002-2','nombre'=>'Consejo Comunal La Esperanza','direccion'=>'Calle Comercio #22 MOD','telefono'=>'0414-2223333','correo'=>'mod@example.com','parroquia'=>'PARRO_ACTUALIZADA','municipio'=>'MUN_ACTUALIZADO','estado'=>'ESTADO_MOD']),'ignore_errors'=>true]];
$ctx = stream_context_create($opts);
$res2 = @file_get_contents($base . '/organizaciones/10', false, $ctx);
$code2 = 0; if (isset($http_response_header) && preg_match('#HTTP/\S+ (\d{3})#', $http_response_header[0], $m)) $code2 = (int)$m[1];
echo "PUT HTTP $code2\n";
echo $res2 . "\n";
