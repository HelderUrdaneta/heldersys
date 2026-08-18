<?php
// test_update.php
$path = '/organizaciones/10';
$body = json_encode(['parroquia' => 'PARROQUIA_TEST_456', 'municipio' => 'MUN_TEST2', 'documento' => 'C-10000002-2', 'nombre' => 'Consejo Comunal La Esperanza', 'direccion' => 'Calle Comercio #22', 'telefono' => '0414-5552222', 'correo' => 'laesperanza@consejo.local']);
$url = 'http://localhost/heldersys/api' . $path;
$opts = [
    'http' => [
        'method' => 'PUT',
        'header' => "Content-Type: application/json\r\n",
        'content' => $body,
        'ignore_errors' => true,
        'timeout' => 5,
    ]
];
$ctx = stream_context_create($opts);
$result = @file_get_contents($url, false, $ctx);
if (isset($http_response_header) && preg_match('#HTTP/\S+ (\d{3})#', $http_response_header[0], $m)) $code = (int)$m[1]; else $code = 0;
echo "HTTP $code\n";
echo $result ?: '';
