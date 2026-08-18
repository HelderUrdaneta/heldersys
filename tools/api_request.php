<?php
if ($argc < 4) { echo "Uso: php api_request.php <METHOD> <PATH> <JSON_BODY>\nEj: php api_request.php PUT /organizaciones/10 '{"parroquia":"Nueva"}'\n"; exit(1); }
$method = strtoupper($argv[1]);
$path = $argv[2];
$body = $argv[3];
$url = 'http://localhost/heldersys/api' . $path;
$opts = [
    'http' => [
        'method' => $method,
        'header' => "Content-Type: application/json\r\n",
        'content' => $body,
        'ignore_errors' => true,
        'timeout' => 5,
    ]
];
$ctx = stream_context_create($opts);
$result = @file_get_contents($url, false, $ctx);
$code = 0;
if (isset($http_response_header) && preg_match('#HTTP/\S+ (\d{3})#', $http_response_header[0], $m)) $code = (int)$m[1];
echo "HTTP $code\n";
echo $result ?: '';
