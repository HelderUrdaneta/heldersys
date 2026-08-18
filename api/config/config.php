<?php
return [
    'db' => [
        'host'     => '127.0.0.1',
        'port'     => 3306,
        'database' => 'heldersys',
        'user'     => 'root',
        'password' => '',
        'charset'  => 'utf8mb4',
    ],
    'app' => [
        'debug'           => true,
        'zona_horaria'    => 'America/Caracas',
        'sesion_minutos'  => 480,
        'cors_origenes'   => ['http://localhost', 'http://localhost:3000'],
    ],
];
