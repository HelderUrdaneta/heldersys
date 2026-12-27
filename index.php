<?php
/**
 * index.php
 *
 * Interfaz web principal del sistema. Este archivo inyecta la constante
 * window.HELDERSYS_API_BASE para que el frontend resuelva las rutas de la API.
 * Errores frecuentes al abrir la app:
 *  - Acceder mediante file:// en lugar de http://localhost (Apache/XAMPP)
 *  - Extensión pdo_mysql no cargada causa fallo de conexión inicial
 */
// Punto de entrada. Si ves este codigo como texto, la pagina no se abrio por Apache:
// usa http://localhost/heldersys/ (no "file://" ni Live Server).
$baseApi = rtrim(dirname($_SERVER['SCRIPT_NAME']), '/\\') . '/api';

$errorEntorno = null;
if (!extension_loaded('pdo_mysql')) {
    $errorEntorno = 'Falta la extensión pdo_mysql en PHP.';
} else {
    try {
        $cfg = require __DIR__ . '/api/config/config.php';
        new PDO(
            "mysql:host={$cfg['db']['host']};port={$cfg['db']['port']};dbname={$cfg['db']['database']}",
            $cfg['db']['user'],
            $cfg['db']['password']
        );
    } catch (Throwable $e) {
        $errorEntorno = 'No hay conexión con MySQL. Inicia MySQL en el panel de XAMPP y verifica que la base de datos "heldersys" exista.';
    }
}
?>
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Helder Suministros y Soluciones - Todo en un solo lugar</title>
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet">
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/sweetalert2@11.7.32/dist/sweetalert2.min.css">
<link rel="stylesheet" href="style.css">
    <script>
        window.HELDERSYS_API_BASE = <?= json_encode($baseApi, JSON_UNESCAPED_SLASHES) ?>;
    </script>
</head>
<body>
    <!-- Pantalla de inicio de sesión -->
    <div id="login-screen" class="login-screen">
        <div class="login-card">
            <div class="text-center mb-4">
                <img src="images/logo.png" alt="Logo Helder" class="login-logo">
                <h1 class="h4 mt-3 mb-1">Helder Suministros y Soluciones</h1>
                <p class="text-muted small mb-0">Ingresa tus credenciales para continuar</p>
            </div>
            <form id="form-login-usuario" autocomplete="on" novalidate>
                <div class="mb-3">
                    <label for="nombre_usuario" class="form-label">Usuario</label>
                    <div class="input-group">
                        <span class="input-group-text"><i class="fas fa-user"></i></span>
                        <input type="text" class="form-control" id="nombre_usuario" name="username"
                               autocomplete="username" required autofocus>
                    </div>
                </div>
                <div class="mb-3">
                    <label for="contrasena" class="form-label">Contraseña</label>
                    <div class="input-group">
                        <span class="input-group-text"><i class="fas fa-lock"></i></span>
                        <input type="password" class="form-control" id="contrasena" name="password"
                               autocomplete="current-password" required>
                        <button class="btn btn-outline-secondary" type="button" id="ver_contrasena"
                                aria-label="Mostrar u ocultar la contraseña">
                            <i class="fas fa-eye"></i>
                        </button>
                    </div>
                </div>
                <div id="login-error" class="alert alert-danger py-2 d-none" role="alert"></div>
                <?php if ($errorEntorno !== null): ?>
                    <div class="alert alert-warning py-2" role="alert">
                        <i class="fas fa-triangle-exclamation me-1"></i><?= htmlspecialchars($errorEntorno, ENT_QUOTES, 'UTF-8') ?>
                    </div>
                <?php endif; ?>
                <button type="submit" class="btn btn-primary w-100" id="btn_iniciar_sesion"
                        <?= $errorEntorno !== null ? 'disabled' : '' ?>>
                    <i class="fas fa-sign-in-alt me-2"></i>Iniciar Sesión
                </button>
            </form>
        </div>
    </div>

<div id="app-container" class="d-none">
    <div class="container-fluid">
    <div class="row flex-nowrap">
            
    <!-- Sidebar -->
    <div class="col-auto px-0">
        <div id="sidebar" class="sidebar d-none d-md-block">
            <div class="sidebar-header">
                <img src="images/logo.png" class="logo" alt="Logo Helder">
            </div>
            <ul class="sidebar-menu">
                <li class="active">
                    <a href="javascript:void(0)" data-page="dashboard">
                        <i class="fas fa-tachometer-alt"></i> Dashboard
                    </a>
                </li>
                <li id="menu-inventario" class="d-none has-submenu">
                    <a href="javascript:void(0)" class="menu-toggle" data-toggle="collapse" data-target="#inventario-submenu">
                        <i class="fas fa-boxes"></i> Inventario <i class="fas fa-chevron-down float-end"></i>
                    </a>
                    <ul id="inventario-submenu" class="sidebar-submenu collapse">
                        <li><a href="javascript:void(0)" data-page="factura_compra"><i class="fas fa-file-invoice"></i> Registrar Factura de Compra</a></li>
                        <li><a href="javascript:void(0)" data-page="registrar_producto"><i class="fas fa-box"></i> Registrar Producto</a></li>
                        <li><a href="javascript:void(0)" data-page="servicio"><i class="fas fa-concierge-bell"></i> Registrar Servicio</a></li>
                        <li><a href="javascript:void(0)" data-page="inventario"><i class="fas fa-search"></i> Consultar/Modificar Inventario</a></li>
                        <li><a href="javascript:void(0)" data-page="pedido_proveedor"><i class="fas fa-clipboard-list"></i> Realizar Pedido a Proveedor</a></li>
                    </ul>
                </li>
                <li class="has-submenu">
                    <a href="javascript:void(0)" class="menu-toggle" data-toggle="collapse" data-target="#ventas-submenu">
                        <i class="fas fa-cash-register"></i> Ventas <i class="fas fa-chevron-down float-end"></i>
                    </a>
                    <ul id="ventas-submenu" class="sidebar-submenu collapse">
                        <li><a href="javascript:void(0)" data-page="nota_entrega"><i class="fas fa-file-alt"></i> Nota de Entrega/Presupuesto</a></li>
                        <li><a href="javascript:void(0)" data-page="factura"><i class="fas fa-file-invoice-dollar"></i> Generar Factura</a></li>
                        <li id="menu-consulta-documentos"><a href="javascript:void(0)" data-page="consulta_documentos"><i class="fas fa-search"></i> Consultar Documentos</a></li>
                        <li><a href="javascript:void(0)" data-page="cuentas_cobrar"><i class="fas fa-hand-holding-usd"></i> Cobrar Factura</a></li>
                    </ul>
                </li>
                <li>
                    <a href="javascript:void(0)" data-page="clientes">
                        <i class="fas fa-users"></i> Clientes
                    </a>
                </li>
                <li class="has-submenu">
                    <a href="javascript:void(0)" class="menu-toggle" data-toggle="collapse" data-target="#constancias-submenu">
                        <i class="fas fa-file-signature"></i> Constancias <i class="fas fa-chevron-down float-end"></i>
                    </a>
                    <ul id="constancias-submenu" class="sidebar-submenu collapse">
                        <li><a href="javascript:void(0)" data-page="constancia_comunal"><i class="fas fa-home"></i> Consejo Comunal</a></li>
                        <li><a href="javascript:void(0)" data-page="constancia_comercial"><i class="fas fa-building"></i> Comerciales</a></li>
                        <li><a href="javascript:void(0)" data-page="constancia_personal"><i class="fas fa-user"></i> Personales</a></li>
                        <li><a href="javascript:void(0)" data-page="consulta_constancias"><i class="fas fa-search"></i> Consultar Cartas Generadas</a></li>
                        <li><a href="javascript:void(0)" data-page="configuracion_constancias"><i class="fas fa-cogs me-2"></i>Configuración de Constancias </a></li>
                    </ul>
                </li>
                <li>
                    <a href="javascript:void(0)" data-page="tareas">
                    <i class="fa-solid fa-list-check"></i> Gestor de Tareas
                    </a>
                </li>
                <li id="menu-configuracion" class="d-none has-submenu">
                    <a href="javascript:void(0)" class="menu-toggle" data-toggle="collapse" data-target="#config-submenu">
                        <i class="fas fa-cog"></i> Configuración <i class="fas fa-chevron-down float-end"></i>
                    </a>
                    <ul id="config-submenu" class="sidebar-submenu collapse">
                        <li><a href="javascript:void(0)" data-page="datos_negocio"><i class="fas fa-store"></i> Datos del Negocio</a></li>
                        <li><a href="javascript:void(0)" data-page="usuarios"><i class="fas fa-user-cog"></i> Gestión de Usuarios</a></li>
                        <li><a href="javascript:void(0)" data-page="monedas"><i class="fas fa-coins"></i> Monedas y Tasas</a></li>
                        <li><a href="javascript:void(0)" data-page="reportes"><i class="fas fa-chart-bar"></i> Consultas y Reportes</a></li>
                        <li><a href="javascript:void(0)" data-page="finanzas"><i class="fas fa-chart-bar"></i> Finanzas</a></li>
                    </ul>    
                </li>
            </ul>
        </div>
        <div id="sidebarOverlay"  class="sidebar-overlay"></div>
    </div>
   
    <!-- Main Content -->
    <div class="col-auto col-md-9 ps-md-2 pt-2">
    <nav class="navbar bg-white mb-4">
        <div class="container-fluid">
            <button class="btn btn-light" id="sidebarToggle">
                <i class="fas fa-bars"></i>
            </button>
            <a class="navbar-brand ms-2" href="#">
                <span class="fs-4">Tasa Cambiaria: </span>
            </a>
            <div class="exchange-header d-flex" id="exchange_header_badges">
                <span class="exchange-pill usd">1.00 USD</span>
                <span class="exchange-pill bs">Bs: <strong id="header_tasa_bs">40.00</strong></span>
                <span class="exchange-pill cop">COP: <strong id="header_tasa_cop">4000</strong></span>
            </div>
            <div class="d-flex align-items-center">
                <div class="dropdown user-dropdown">
                    <a href="javascript:void(0)" class="d-flex align-items-center text-decoration-none dropdown-toggle" id="dropdownUsuario" data-bs-toggle="dropdown" aria-expanded="false">
                        <div class="avatar">
                            <span id="iniciales_usuario">U</span>
                        </div>
                        <span id="nombre_completo">Usuario</span>
                    </a>
                    <ul class="dropdown-menu dropdown-menu-end" aria-labelledby="dropdownUsuario">
                        <li><a class="dropdown-item" href="javascript:void(0)"><i class="fas fa-user me-2"></i> Mi Perfil</a></li>
                        <li><a class="dropdown-item" href="javascript:void(0)" id="abrir_cambiar_clave"><i class="fas fa-key me-2"></i> Cambiar Contraseña</a></li>
                        <li><hr class="dropdown-divider"></li>
                        <li><a class="dropdown-item" href="javascript:void(0)" id="cerrar_sesion"><i class="fas fa-sign-out-alt me-2"></i> Cerrar Sesión</a></li>
                    </ul>
                </div>
            </div>
        </div>
    </nav>  

    <!-- Page Container -->
    <div id="page-container" class="main-content">
        <!-- Documentos -->
        <div id="documentos-page" class="page en-construccion">
            <div class="content-card"><h4>Módulo en construcción o no implementado.</h4></div>
        </div>

        <!-- Datos del Negocio -->
        <div id="datos_negocio-page" class="page">
            <div class="content-card">
                <div class="card-header">
                    <h4 class="mb-0">Datos del Negocio</h4>
                </div>
                <div class="card-body">
                    <form id="form_datos_negocio">
                        <div class="row">
                            <div class="col-md-6">
                                <div class="form-group mb-3">
                                    <label class="form-label required-field">RIF del Negocio</label>
                                    <input type="text" class="form-control" id="rif_negocio" maxlength="20" required>
                                </div>
                                <div class="form-group mb-3">
                                    <label class="form-label required-field">Nombre del Negocio</label>
                                    <input type="text" class="form-control" id="nombre_negocio" maxlength="150" required>
                                </div>
                                <div class="form-group mb-3">
                                    <label class="form-label required-field">Dirección</label>
                                    <textarea class="form-control" id="direccion_negocio" rows="2" maxlength="255" required></textarea>
                                </div>
                                <div class="form-group mb-3">
                                    <label class="form-label required-field">Representante Legal</label>
                                    <input type="text" class="form-control" id="representante_negocio" maxlength="150" required>
                                </div>
                                <div class="form-group mb-3">
                                    <label class="form-label">Teléfono</label>
                                    <input type="text" class="form-control" id="telefono_negocio" maxlength="30">
                                </div>
                                <div class="form-group mb-3">
                                    <label class="form-label">Correo Electrónico</label>
                                    <input type="email" class="form-control" id="correo_negocio" maxlength="120">
                                </div>
                            </div>
                            <div class="col-md-6">
                                <div class="form-group mb-3">
                                    <label class="form-label">Logo del Negocio</label>
                                    <input type="file" class="form-control" id="logo_negocio" accept="image/*">
                                    <img id="preview_logo_negocio" alt="Logo del negocio" hidden style="max-width:180px;max-height:120px" class="mt-2">
                                </div>
                                <div class="form-group mb-3">
                                    <label class="form-label">Descripción / Observaciones</label>
                                    <textarea class="form-control" id="observaciones_negocio" rows="4" maxlength="10000"></textarea>
                                </div>
                            </div>
                        </div>
                        <div class="mt-4 text-end">
                            <button type="submit" class="btn btn-primary" disabled>Guardar Datos</button>
                        </div>
                    </form>
                </div>
            </div>
        </div>

        <!-- Usuarios -->
        <div id="usuarios-page" class="page">
            <div class="content-card">
                <div class="card-header">
                    <h4 class="mb-0">Gestión de Usuarios</h4>
                </div>
                <div class="card-body">
                    <form id="form_usuario">
                        <div class="row">
                            <div class="col-md-4">
                                <div class="form-group mb-3">
                                    <label class="form-label required-field">Nombre de Usuario</label>
                                    <input type="text" class="form-control" id="usuario_nombre" minlength="3" maxlength="50" pattern="[a-zA-Z0-9_.\-]+" required>
                                </div>
                                <div class="form-group mb-3">
                                    <label class="form-label required-field">Nombre Completo</label>
                                    <input type="text" class="form-control" id="usuario_completo" minlength="2" maxlength="150" required>
                                </div>
                                <div class="form-group mb-3">
                                    <label class="form-label required-field">Correo Electrónico</label>
                                    <input type="email" class="form-control" id="usuario_email" maxlength="120" required>
                                </div>
                                <div class="form-group mb-3">
                                    <label class="form-label">Teléfono</label>
                                    <input type="text" class="form-control" id="usuario_telefono" maxlength="30">
                                </div>
                            </div>
                            <div class="col-md-4">
                                <div class="form-group mb-3">
                                    <label class="form-label required-field">Contraseña</label>
                                    <div class="input-group">
                                        <input type="password" class="form-control" id="usuario_contrasena" minlength="8" maxlength="72" autocomplete="new-password" required>
                                        <button class="btn btn-outline-secondary" type="button" id="toggle_contrasena" tabindex="-1">
                                            <i class="fas fa-eye" id="icono_ojo_contrasena"></i>
                                        </button>
                                    </div>
                                </div>
                                <div class="form-group mb-3">
                                    <label class="form-label required-field">Rol</label>
                                    <select class="form-select" id="usuario_rol" required>
                                        <option value="">Seleccione un rol</option>
                                    </select>
                                </div>
                                <div class="form-group mb-3">
                                    <label class="form-label">Estado</label>
                                    <select class="form-select" id="usuario_estado">
                                        <option value="activo">Activo</option>
                                        <option value="inactivo">Inactivo</option>
                                    </select>
                                </div>
                                <div class="form-group mb-3">
                                    <label class="form-label">Observaciones</label>
                                    <textarea class="form-control" id="usuario_observaciones" rows="3" maxlength="2000"></textarea>
                                </div>
                            </div>
                            <div class="col-md-4">
                                <div class="form-group mb-3 text-center">
                                    <label class="form-label">Imagen de Perfil</label>
                                    <div>
                                        <img id="preview_imagen_usuario" src="images/logo.png" alt="Imagen de perfil" style="width:80px;height:80px;border-radius:50%;object-fit:cover;border:1px solid #ccc;">
                                    </div>
                                    <input type="file" class="form-control mt-2" id="imagen_usuario" accept="image/*" disabled>
                                    <small class="text-muted">La carga de imagen de perfil aún no está disponible.</small>
                                </div>
                            </div>
                        </div>
                        <div class="mt-4 text-end">
                            <button type="submit" class="btn btn-primary" id="btn_guardar_usuario" disabled>Guardar Usuario</button>
                            <button type="button" class="btn btn-secondary d-none" id="btn_cancelar_edicion_usuario">Cancelar</button>
                        </div>
                    </form>
                    <hr>
                    <div class="d-flex justify-content-between align-items-center mt-4 mb-2">
                        <h5 class="mb-0">Usuarios Registrados</h5>
                        <button type="button" id="btn_actualizar_usuarios" class="btn btn-outline-secondary btn-sm">Actualizar</button>
                    </div>
                    <div class="table-responsive">
                        <table class="table table-hover">
                            <thead>
                                <tr>
                                    <th>Usuario</th>
                                    <th>Nombre Completo</th>
                                    <th>Correo</th>
                                    <th>Rol</th>
                                    <th>Estado</th>
                                    <th>Acciones</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr><td colspan="6" class="text-center text-muted">Abra esta sección para consultar los usuarios registrados.</td></tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>

        <!-- Dashboard -->
        <div id="dashboard-page" class="page">
            <!-- CAMBIO: ID de bienvenida alineado al modelo de datos relacional -->
            <div class="welcome-section">
                <h2>Bienvenido, <span id="bienvenida_usuario">Usuario</span>!</h2>
                <p>¿Qué deseas hacer hoy?</p>
            </div>
            <!-- FIN CAMBIO -->

            <div class="d-flex justify-content-between align-items-center mb-4">
                <h4>Atajos Personalizados</h4>
                <button class="btn btn-outline-primary btn-sm" id="edit-shortcuts">
                    <i class="fas fa-edit me-1"></i> Editar Atajos
                </button>
            </div>

            <div class="dashboard-shortcuts" id="shortcuts-container">
                <!-- Shortcuts will be added dynamically -->
            </div>

            <div class="row">
                <div class="col-md-6">
                    <div class="content-card">
                        <div class="card-header">
                            <h5 class="mb-0">Actividades Recientes</h5>
                        </div>
                        <ul class="list-group list-group-flush">
                            <li class="list-group-item d-flex justify-content-between align-items-center">
                                <div>
                                    <i class="fas fa-file-invoice-dollar text-success me-2"></i>
                                    <span>Factura #0001 generada</span>
                                </div>
                                <small class="text-muted">Hace 2 horas</small>
                            </li>
                            <li class="list-group-item d-flex justify-content-between align-items-center">
                                <div>
                                    <i class="fas fa-user-plus text-info me-2"></i>
                                    <span>Nuevo cliente registrado</span>
                                </div>
                                <small class="text-muted">Hace 3 horas</small>
                            </li>
                            <li class="list-group-item d-flex justify-content-between align-items-center">
                                <div>
                                    <i class="fas fa-boxes text-warning me-2"></i>
                                    <span>Inventario actualizado</span>
                                </div>
                                <small class="text-muted">Ayer</small>
                            </li>
                        </ul>
                    </div>
                </div>
                <div class="col-md-6">
                    <div class="content-card">
                        <div class="card-header">
                            <h5 class="mb-0">Resumen del Día</h5>
                        </div>
                        <div class="card-body">
                            <div class="row">
                                <div class="col-6 mb-3">
                                    <h6 class="text-muted">Ventas del día</h6>
                                    <h3>$1,250.00</h3>
                                </div>
                                <div class="col-6 mb-3">
                                    <h6 class="text-muted">Facturas emitidas</h6>
                                    <h3>8</h3>
                                </div>
                                <div class="col-6">
                                    <h6 class="text-muted">Nuevos clientes</h6>
                                    <h3>3</h3>
                                </div>
                                <div class="col-6">
                                    <h6 class="text-muted">Constancias generadas</h6>
                                    <h3>5</h3>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <!-- Página de Nota de Entrega / Presupuesto -->
        <div id="nota_entrega-page" class="page">
            <div class="content-card">
                <div class="card-header">
                    <h4 class="mb-0">Generar Nota de Entrega / Presupuesto</h4>
                </div>
                <div class="card-body">
                    <form id="form_nota_entrega">
                        <div class="row mb-4">
                            <!-- Datos del Cliente -->
                            <div class="col-md-6">
                                <h5 class="mb-3">Datos del Cliente</h5>
                                <div class="d-flex mb-3">
                                    <div class="input-group me-2">
                                        <select class="form-select" style="max-width: 80px;" id="tipo_id_cliente_nota">
                                            <option value="V">V</option>
                                            <option value="E">E</option>
                                            <option value="J">J</option>
                                            <option value="P">P</option>
                                        </select>
                                        <input type="text" class="form-control" id="cedula_cliente_nota" placeholder="Nombre, C.I. o RIF">
                                        <button class="btn btn-outline-secondary" type="button" id="buscar_cliente_nota">
                                            <i class="fas fa-search"></i>
                                        </button>
                                    </div>
                                    <button class="btn btn-outline-primary" type="button" id="nuevo_cliente_nota" data-bs-toggle="modal" data-bs-target="#clientModal">
                                        <i class="fas fa-plus"></i> Nuevo
                                    </button>
                                </div>
                                <div class="card p-3 bg-light mb-3">
                                    <div class="mb-2">
                                        <strong>Nombre:</strong> <span id="nombre_cliente_nota">Sin seleccionar</span>
                                    </div>
                                    <div class="mb-2">
                                        <strong>Dirección:</strong> <span id="direccion_cliente_nota">-</span>
                                    </div>
                                    <div class="mb-0">
                                        <strong>Teléfono:</strong> <span id="telefono_cliente_nota">-</span>
                                    </div>
                                </div>
                            </div>
                            <!-- Datos de Nota de Entrega / Presupuesto -->
                            <div class="col-md-6">
                                <h5 class="mb-3">Datos del Documento</h5>
                                <div class="row">
                                    <div class="col-md-6 mb-3">
                                        <label class="form-label">Tipo de Documento</label>
                                        <select class="form-select" id="tipo_documento_nota">
                                            <option value="nota_entrega">Nota de Entrega</option>
                                            <option value="presupuesto">Presupuesto</option>
                                        </select>
                                    </div>
                                    <div class="col-md-6 mb-3">
                                        <label class="form-label">Fecha</label>
                                        <input type="date" class="form-control" id="fecha_nota" required>
                                    </div>
                                    <div class="col-md-6 mb-3">
                                        <label class="form-label">N° de Nota / Presupuesto</label>
                                        <input type="text" class="form-control" id="numero_nota" placeholder="Asignado al finalizar" readonly>
                                    </div>
                                    <div class="col-md-6 mb-3">
                                        <label class="form-label">Caja</label>
                                        <select class="form-select" id="caja_nota" disabled>
                                            <option value="">Cargando cajas...</option>
                                        </select>
                                        <small class="text-danger" id="error_cajas_nota" hidden>No se pudieron cargar las cajas. <button type="button" class="btn btn-link btn-sm p-0" id="reintentar_cajas_nota">Reintentar</button></small>
                                    </div>
                                    <div class="col-md-6 mb-3">
                                        <label class="form-label">Usuario/Vendedor</label>
                                        <input type="text" class="form-control" id="usuario_nota" placeholder="Usuario de la sesión" readonly>
                                    </div>
                                    <div class="col-md-6 mb-3">
                                        <label class="form-label">Tipo de Pago</label>
                                        <div>
                                            <div class="form-check form-check-inline">
                                                <input class="form-check-input" type="radio" name="tipo_pago_nota" id="pago_contado_nota" value="contado" checked>
                                                <label class="form-check-label" for="pago_contado_nota">Contado</label>
                                            </div>
                                            <div class="form-check form-check-inline">
                                                <input class="form-check-input" type="radio" name="tipo_pago_nota" id="pago_credito_nota" value="credito">
                                                <label class="form-check-label" for="pago_credito_nota">Crédito</label>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <hr>
                        <!-- Agregar Productos -->
                        <div class="card mb-3">
                            <div class="card-header">Agregar Producto o Servicio</div>
                            <div class="card-body">
                                <div class="row g-2">
                                    <div class="col-md-4">
                                        <label class="form-label">Producto</label>
                                        <input type="text" class="form-control" id="producto_nota" list="datalist_productos_nota" placeholder="Nombre, código o código de barras">
                                        <datalist id="datalist_productos_nota"></datalist>
                                    </div>
                                    <div class="col-md-2">
                                        <label class="form-label">Cantidad</label>
                                        <input type="number" class="form-control" id="cantidad_nota" min="1" max="10000000" value="1">
                                    </div>
                                    <div class="col-md-2">
                                        <label class="form-label">Precio Unit. (USD)</label>
                                        <input type="number" class="form-control" id="precio_unitario_nota" min="0" max="100000000" step="0.0001">
                                        <small class="text-muted currency-hint" id="hint_precio_unitario_nota">Bs. 0.00 | COP 0</small>
                                    </div>
                                    <div class="col-md-2">
                                        <label class="form-label">IVA (%)</label>
                                        <input type="number" class="form-control" id="iva_nota" min="0" max="100" step="0.01" value="16">
                                    </div>
                                    <div class="col-md-2 d-flex align-items-end">
                                        <button type="button" class="btn btn-success w-100" id="agregar_producto_nota">Agregar</button>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <!-- Tabla de productos agregados -->
                        <div class="table-responsive mb-3">
                            <table class="table table-bordered table-sm">
                                <thead>
                                    <tr>
                                        <th>Producto</th>
                                        <th>Cantidad</th>
                                        <th>Precio Unit. (USD)</th>
                                        <th>IVA (%)</th>
                                        <th>Total</th>
                                        <th>Acciones</th>
                                    </tr>
                                </thead>
                                <tbody id="tbody_productos_nota">
                                    <!-- Productos agregados se mostrarán aquí -->
                                </tbody>
                            </table>
                        </div>
                        <div class="row mt-3">
                            <div class="col-md-6">
                                <div class="form-group mb-3">
                                    <label class="form-label">Observaciones</label>
                                    <textarea class="form-control" id="observaciones_nota" rows="3" maxlength="2000"></textarea>
                                </div>
                            </div>
                            <div class="col-md-6">
                                <div class="card p-3 bg-light">
                                    <div class="d-flex justify-content-between mb-2">
                                        <span>Subtotal:</span>
                                        <span id="subtotal_nota">USD 0,00</span>
                                    </div>
                                    <div class="d-flex justify-content-between mb-2">
                                        <span>IVA:</span>
                                        <span id="iva_total_nota">USD 0,00</span>
                                    </div>
                                    <div class="d-flex justify-content-between fw-bold">
                                        <span>Total:</span>
                                        <span id="total_nota">USD 0,00</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div class="mt-4 text-end">
                            <button type="button" class="btn btn-secondary me-2" title="La opción de borrador aún no está disponible" disabled>Guardar Como Borrador</button>
                            <button type="button" class="btn btn-outline-primary me-2 d-none" id="reimprimir_ultima_nota">Reimprimir último documento</button>
                            <button type="submit" class="btn btn-primary">Generar Nota / Presupuesto</button>
                        </div>
                    </form>
                </div>
            </div>
        </div>

        <div class="modal fade" id="vista_previa_nota_modal" tabindex="-1" aria-labelledby="titulo_vista_previa_nota" aria-hidden="true" data-bs-backdrop="static" data-bs-keyboard="false">
            <div class="modal-dialog modal-xl modal-dialog-scrollable">
                <div class="modal-content">
                    <div class="modal-header">
                        <h5 class="modal-title" id="titulo_vista_previa_nota">Vista previa del documento</h5>
                    </div>
                    <div class="modal-body">
                        <p id="estado_vista_previa_nota" class="text-muted">El documento se guardará al pulsar Imprimir.</p>
                        <iframe id="vista_previa_nota" title="Vista previa del documento" class="w-100 border" style="height: 65vh"></iframe>
                    </div>
                    <div class="modal-footer">
                        <button type="button" class="btn btn-secondary" id="cerrar_vista_previa_nota" data-bs-dismiss="modal">Cerrar</button>
                        <button type="button" class="btn btn-primary" id="imprimir_nota">Imprimir</button>
                    </div>
                </div>
            </div>
        </div>

        <!-- Modal o página: Registrar Factura de Compra -->
        <div id="factura_compra-page" class="page">
        <div class="content-card">
            <h4>Registrar Factura de Compra</h4>
            <form id="form_factura_compra" novalidate>
            <!-- Datos del Proveedor -->
            <div class="row mb-3">
                <div class="col-md-4">
                <label class="form-label">RIF Proveedor</label>
                <div class="input-group">
                    <input type="text" class="form-control" id="rif_proveedor" required>
                    <button type="button" class="btn btn-outline-secondary" id="buscar_proveedor">Buscar</button>
                    <button type="button" class="btn btn-outline-primary" id="btn_nuevo_proveedor_fc" data-bs-toggle="modal" data-bs-target="#clientModal" title="Registrar cliente o negocio"><i class="fas fa-plus"></i></button>
                </div>
                </div>
                <div class="col-md-8" id="datos_proveedor">
                <!-- Aquí se cargan los datos del proveedor si existe, o el formulario para registrar uno nuevo -->
                </div>
            </div>
            <!-- Datos de la Factura -->
            <div class="row mb-3">
                <div class="col-md-4">
                <label class="form-label">N° Factura de Compra</label>
                <input type="text" class="form-control" id="numero_factura_compra" maxlength="30" required>
                </div>
                <div class="col-md-4">
                <label class="form-label">Fecha de Factura</label>
                <input type="date" class="form-control" id="fecha_factura_compra" required>
                </div>
            </div>
            <!-- Agregar Productos -->
            <div class="card mb-3">
                <div class="card-header">Agregar Producto</div>
                <div class="card-body">
                <div class="row g-2">
                    <div class="col-md-2">
                    <label class="form-label">Departamento</label>
                    <select class="form-select" id="fc_departamento_producto">
                        <option value="P">Papelería</option>
                        <option value="D">Deportivo</option>
                        <option value="J">Juguetería</option>
                        <option value="M">Maquillaje</option>
                        <option value="E">Electrónica</option>
                        <option value="R">Ropa</option>
                        <option value="C">Confitería</option>
                        <option value="O">Otros</option>
                    </select>
                    </div>
                    <div class="col-md-2">
                    <label class="form-label">Código</label>
                    <input type="text" class="form-control" id="fc_codigo_producto" placeholder="Al guardar" readonly>
                    </div>
                    <div class="col-md-3">
                    <label class="form-label">Nombre Producto</label>
                    <input type="text" class="form-control" id="fc_nombre_producto" list="datalist_fc_productos" maxlength="170" placeholder="Nombre, código o barras" required>
                    <datalist id="datalist_fc_productos"></datalist>
                    <small class="text-muted">Seleccione un resultado existente o escriba el nombre de un producto nuevo.</small>
                    </div>
                    <div class="col-md-1">
                    <label class="form-label">Cantidad</label>
                    <input type="number" class="form-control" id="fc_cantidad_producto" min="0.001" max="10000000" step="0.001" required>
                    </div>
                    <div class="col-md-2">
                    <label class="form-label">Precio Compra</label>
                    <input type="number" class="form-control" id="fc_precio_compra_producto" min="0" max="100000000" step="0.0001" required>
                    <small class="text-muted currency-hint" id="hint_fc_precio_compra_producto">Bs. 0.00 | COP 0</small>
                    </div>
                    <div class="col-md-2">
                    <label class="form-label">Impuesto Compra</label>
                    <div class="input-group">
                        <input type="number" class="form-control" id="fc_impuesto_compra_producto" min="0" max="100" step="0.01">
                        <span class="input-group-text">%</span>
                        <div class="form-check ms-2">
                        <input class="form-check-input" type="checkbox" id="fc_exento_compra_producto">
                        <label class="form-check-label" for="fc_exento_compra_producto">Exento</label>
                        </div>
                    </div>
                    </div>
                </div>
                <div class="row g-2 mt-2">
                    <div class="col-md-2">
                    <label class="form-label">Precio Detal</label>
                    <input type="number" class="form-control" id="fc_precio_detal_producto" min="0" max="100000000" step="0.0001" required>
                    <small class="text-muted currency-hint" id="hint_fc_precio_detal_producto">Bs. 0.00 | COP 0</small>
                    </div>
                    <div class="col-md-2">
                    <label class="form-label">Precio Mayor</label>
                    <input type="number" class="form-control" id="fc_precio_mayor_producto" min="0" max="100000000" step="0.0001">
                    <small class="text-muted currency-hint" id="hint_fc_precio_mayor_producto">Bs. 0.00 | COP 0</small>
                    </div>
                    <div class="col-md-2">
                    <label class="form-label">Precio Mayor-Mayor</label>
                    <input type="number" class="form-control" id="fc_precio_mmayor_producto" min="0" max="100000000" step="0.0001">
                    <small class="text-muted currency-hint" id="hint_fc_precio_mmayor_producto">Bs. 0.00 | COP 0</small>
                    </div>
                    <div class="col-md-2">
                    <label class="form-label">Código de Barras</label>
                    <input type="text" class="form-control" id="fc_codigo_barras_producto" maxlength="50" placeholder="Ej: 7751234567890">
                    </div>
                    <div class="col-md-2">
                    <label class="form-label">Impuesto Venta</label>
                    <input type="number" class="form-control" id="fc_impuesto_venta_producto" min="0" max="100" step="0.01">
                    </div>
                    <div class="col-md-2 d-flex align-items-end">
                    <button type="button" class="btn btn-success w-100" id="agregar_producto_factura_compra">Agregar Producto</button>
                    </div>
                    <div class="mt-3">
                        <label class="form-label" for="fc_imagen_producto">Imagen del producto (opcional)</label>
                        <input type="file" class="form-control" id="fc_imagen_producto" accept="image/jpeg,image/png,image/webp,image/gif">
                        <small class="text-muted">JPEG, PNG, GIF o WebP; máximo 5 MB. En un producto existente reemplaza la imagen anterior.</small>
                    </div>
                </div>
                </div>
            </div>
            <!-- Tabla de productos agregados -->
            <div class="table-responsive mb-3">
                <table class="table table-bordered table-sm">
                <thead>
                    <tr>
                    <th>Código</th>
                    <th>Nombre</th>
                    <th>Imagen</th>
                    <th>Cantidad</th>
                    <th>Precio Compra</th>
                    <th>Impuesto Compra</th>
                    <th>Precio Detal</th>
                    <th>Precio Mayor</th>
                    <th>Precio Mayor-Mayor</th>
                    <th>Código de Barras</th>
                    <th>Impuesto Venta</th>
                    <th>Acciones</th>
                    </tr>
                </thead>
                <tbody id="tbody_productos_factura_compra">
                    <!-- Productos agregados se mostrarán aquí -->
                </tbody>
                </table>
            </div>
            <!-- Resumen y guardar -->
            <div class="d-flex justify-content-end">
                <button type="submit" class="btn btn-primary" id="guardar_factura_compra">Guardar Factura de Compra</button>
            </div>
            </form>
        </div>
        </div>

        <!-- Página de Inventario -->
        <div id="inventario-page" class="page">
            <div class="content-card">
                <div class="card-header">
                    <h4 class="mb-0">Consulta de Inventario</h4>
                    <div>
                        <button class="btn btn-outline-secondary me-2">
                            <i class="fas fa-file-excel me-1"></i> Exportar a Excel
                        </button>
                        <button class="btn btn-outline-danger">
                            <i class="fas fa-file-pdf me-1"></i> Exportar a PDF
                        </button>
                    </div>
                </div>
                <div class="card-body">
                    <!-- Panel de tasas de cambio -->
                    <div class="row mb-3 align-items-end">
                        <div class="col-md-3">
                            <label class="form-label">Tasa USD → Bs.</label>
                            <input type="number" class="form-control" id="tasa_usd_bs" min="0" step="0.01" value="40.00">
                            <small class="text-muted">Base global: 1 USD = <span id="rel_tasa_bs">40.00</span> Bs.</small>
                        </div>
                        <div class="col-md-3">
                            <label class="form-label">Tasa USD → COP</label>
                            <input type="number" class="form-control" id="tasa_usd_cop" min="0" step="1" value="4000">
                            <small class="text-muted">Base global: 1 USD = <span id="rel_tasa_cop">4000</span> COP</small>
                        </div>
                        <div class="col-md-6 text-end">
                            <button class="btn btn-primary" id="actualizar_tasas">Actualizar Tasas</button>
                        </div>
                    </div>
                    <div class="row mb-4">
                        <div class="col-md-6">
                            <div class="form-search">
                                <input type="text" class="form-control" id="buscar_inventario"
                                       placeholder="Buscar por código, nombre o descripción...">
                                <i class="fas fa-search search-icon"></i>
                            </div>
                        </div>
                        <div class="col-md-3">
                            <select class="form-select" id="filtro_departamento_inventario">
                                <option value="">Todos los departamentos</option>
                            </select>
                            <small class="text-danger" id="error_departamentos_inventario" hidden>No se pudieron cargar los departamentos. <button type="button" class="btn btn-link btn-sm p-0" onclick="Tablas.cargarDepartamentos()">Reintentar</button></small>
                        </div>
                        <div class="col-md-3">
                            <select class="form-select" id="filtro_tipo_inventario">
                                <option value="">Productos y servicios</option>
                                <option value="producto">Solo productos</option>
                                <option value="servicio">Solo servicios</option>
                            </select>
                        </div>
                    </div>
                    <div class="table-responsive">
                        <table class="table table-hover align-middle">
                            <thead>
                                <tr>
                                    <th>Código</th>
                                    <th>Imagen</th>
                                    <th>Nombre</th>
                                    <th>Descripción</th>
                                    <th>Stock</th>
                                    <th>Precio USD</th>
                                    <th>Acciones</th>
                                </tr>
                            </thead>
                            <tbody id="tbody_inventario">
                            </tbody>
                        </table>
                    </div>
                    <nav aria-label="Paginación de inventario">
                        <ul class="pagination justify-content-end" id="paginacion_inventario"></ul>
                    </nav>
                </div>
            </div>
        </div>
        
        <!-- Página de Registro de Producto -->
        <div id="registrar_producto-page" class="page">
            <div class="content-card">
                <div class="card-header">
                    <h4 class="mb-0" id="titulo_form_producto">Registrar Nuevo Producto</h4>
                </div>
                <div class="card-body">
                    <form id="form_producto">
                        <input type="hidden" id="modo_edicion_producto" value="0">
                        <div class="row">
                            <div class="col-md-6">
                                <div class="form-group mb-3">
                                    <label for="categoria_producto" class="form-label required-field">Categoría</label>
                                    <div class="input-group">
                                        <select class="form-select" style="max-width: 100px;" id="categoria_producto">
                                            <option value="P">P - Papelería</option>
                                            <option value="D">D - Deportivo</option>
                                            <option value="J">J - Juguetería</option>
                                            <option value="E">E - Electrónica</option>
                                            <option value="M">M - Maquillaje</option>
                                            <option value="R">R - Ropa</option>
                                            <option value="C">C - Confitería</option>
                                            <option value="O">O - Otros</option>
                                        </select>
                                        <input type="text" class="form-control" id="codigo_producto" placeholder="###" readonly>
                                    </div>
                                    <small class="text-muted">El código se generará automáticamente</small>
                                </div>
                                <div class="form-group mb-3">
                                    <label for="nombre_producto" class="form-label required-field">Nombre del Producto</label>
                                    <input type="text" class="form-control" id="nombre_producto" minlength="2" maxlength="150" required>
                                </div>
                                <div class="form-group mb-3">
                                    <label for="descripcion_producto" class="form-label">Descripción</label>
                                    <textarea class="form-control" id="descripcion_producto" rows="3"></textarea>
                                </div>
                                <div class="row">
                                    <div class="col-md-6">
                                        <div class="form-group mb-3">
                                            <label for="costo_producto" class="form-label required-field">Costo ($)</label>
                                            <input type="number" class="form-control" id="costo_producto" step="0.0001" min="0" required>
                                        </div>
                                    </div>
                                    <div class="col-md-6">
                                        <div class="form-group mb-3">
                                            <label for="precio_detal_producto" class="form-label required-field">Precio Detal (USD)</label>
                                            <input type="number" class="form-control" id="precio_detal_producto" step="0.0001" min="0" required>
                                            <small class="text-muted currency-hint" id="hint_precio_detal_producto">Bs. 0.00 | COP 0</small>
                                        </div>
                                        <div class="form-group mb-3">
                                            <label for="precio_mayor_producto" class="form-label">Precio Mayor (USD)</label>
                                            <input type="number" class="form-control" id="precio_mayor_producto" step="0.0001" min="0">
                                            <small class="text-muted currency-hint" id="hint_precio_mayor_producto">Bs. 0.00 | COP 0</small>
                                        </div>
                                        <div class="form-group mb-3">
                                            <label for="precio_mayor_mayor_producto" class="form-label">Precio Mayor-Mayor (USD)</label>
                                            <input type="number" class="form-control" id="precio_mayor_mayor_producto" step="0.0001" min="0">
                                            <small class="text-muted currency-hint" id="hint_precio_mayor_mayor_producto">Bs. 0.00 | COP 0</small>
                                        </div>
                                    </div>
                                </div>
                            </div>
                            <div class="col-md-6">
                                <div class="form-group mb-3">
                                    <label for="stock_inicial" class="form-label required-field">Stock Inicial</label>
                                    <input type="number" class="form-control" id="stock_inicial" min="0" step="0.001" required>
                                </div>
                                <div class="form-group mb-3">
                                    <label for="proveedor_producto" class="form-label">Proveedor</label>
                                    <input type="text" class="form-control" id="proveedor_producto" list="datalist_proveedores" placeholder="Nombre o RIF del proveedor">
                                    <datalist id="datalist_proveedores"></datalist>
                                </div>
                                <div class="form-group mb-3">
                                    <label for="imagen_producto" class="form-label">Imagen del Producto</label>
                                    <div class="input-group">
                                        <input type="file" class="form-control" id="imagen_producto" accept="image/jpeg,image/png,image/webp,image/gif">
                                        <button type="button" class="btn btn-outline-secondary" id="btn_camera_reg" title="Tomar foto (futuro)" disabled><i class="fas fa-camera"></i></button>
                                    </div>
                                    <small class="text-muted">JPEG, PNG, GIF o WebP; máximo 5 MB.</small>
                                </div>
                                <div class="form-group mb-3">
                                    <label for="codigo_barras" class="form-label">Código de Barras (opcional)</label>
                                    <div class="input-group">
                                        <input type="text" class="form-control" id="codigo_barras" maxlength="50" placeholder="Escanea o escribe el código">
                                        <button type="button" class="btn btn-outline-secondary" id="btn_scan_barcode_reg" title="Escanear código de barras (futuro)"><i class="fas fa-barcode"></i></button>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div class="mt-4 text-end">
                            <button type="button" class="btn btn-secondary me-2" data-page="dashboard">Cancelar</button>
                            <button type="submit" class="btn btn-primary">Guardar Producto</button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
        
        <!-- Página de Clientes -->
        <div id="clientes-page" class="page">
            <div class="content-card">
                <div class="card-header d-flex justify-content-between align-items-center">
                    <h4 class="mb-0">Gestión de Clientes</h4>
                    <a href="#" class="btn btn-primary" data-bs-toggle="modal" data-bs-target="#clientModal" id="enlace-nuevo-cliente">
                        <i class="fas fa-plus me-1"></i> Nuevo Cliente
                    </a>
                </div>
                <div class="card-body">
                    <div class="row mb-4">
                        <div class="row mb-3">
                            <div class="col-md-6">
                                <input type="text" class="form-control" id="buscar_cedula_cliente" placeholder="Buscar por nombre, C.I. o RIF">
                            </div>
                        </div>
                    </div>
                    <div class="table-responsive">
                        <table class="table table-hover" id="tabla_clientes">
                            <thead>
                                <tr>
                                    <th>Cédula/RIF</th>
                                    <th>Nombre</th>
                                    <th>Teléfono</th>
                                    <th>Correo</th>
                                    <th>Acciones</th>
                                </tr>
                            </thead>
                            <tbody id="tbody_clientes">
                            <!-- Las filas de clientes se cargarán dinámicamente aquí -->
                            </tbody>
                        </table>
                    </div>
                    <nav aria-label="Paginación de clientes">
                        <ul class="pagination justify-content-end" id="paginacion_clientes"></ul>
                    </nav>
                </div>
            </div>
        </div>

        <!-- Página de Facturas -->        
        <div id="factura-page" class="page">
            <div class="content-card">
                <div class="card-header">
                    <h4 class="mb-0">Generar Factura</h4>
                </div>
                <div class="card-body">
                    <div class="row mb-4">
                        <div class="col-md-6">
                            <h5 class="mb-3">Datos del Cliente</h5>
                            <div class="d-flex mb-3">
                                <div class="input-group me-2">
                                    <span class="input-group-text"><i class="fas fa-search"></i></span>
                                    <input type="text" class="form-control" id="cedula_cliente_factura"
                                           placeholder="Buscar por nombre, C.I. o RIF">
                                </div>
                                <button class="btn btn-outline-primary" data-bs-toggle="modal" data-bs-target="#clientModal">
                                    <i class="fas fa-plus"></i> Nuevo
                                </button>
                            </div>
                            <div class="card p-3 bg-light">
                                <div class="mb-2">
                                    <strong>Nombre:</strong> <span id="nombre_cliente_factura">Sin seleccionar</span>
                                </div>
                                <div class="mb-2">
                                    <strong>Dirección:</strong> <span id="direccion_cliente_factura">-</span>
                                </div>
                                <div class="mb-0">
                                    <strong>Teléfono:</strong> <span id="telefono_cliente_factura">-</span>
                                </div>
                            </div>
                        </div>
                        <div class="col-md-6">
                            <h5 class="mb-3">Datos de Factura</h5>
                            <div class="row">
                                <div class="col-md-6 mb-3">
                                    <label class="form-label">Fecha</label>
                                    <input type="date" class="form-control" id="fecha_factura_venta">
                                </div>
                                <div class="col-md-6 mb-3">
                                    <label class="form-label">Cargar Documento</label>
                                    <button type="button" class="btn btn-secondary me-2">Cargar Nota de Entrega/Presupuesto</button>
                                </div>
                                <div class="col-md-6 mb-3">
                                    <label class="form-label">N° de Factura</label>
                                    <input type="text" class="form-control" placeholder="Asignado al finalizar" readonly>
                                </div>
                                <div class="col-md-6 mb-3">
                                    <label class="form-label">Caja</label>
                                    <select class="form-select" id="caja_factura_venta" disabled>
                                        <option value="">Cargando cajas...</option>
                                    </select>
                                </div>
                                <div class="form-group mb-3">
                                    <label class="form-label">Tipo de Pago</label>
                                    <div>
                                        <div class="form-check form-check-inline">
                                            <input class="form-check-input" type="radio" name="tipo_pago_factura" id="pago_contado_factura" value="contado" checked>
                                            <label class="form-check-label" for="pago_contado_factura">Contado</label>
                                        </div>
                                        <div class="form-check form-check-inline">
                                            <input class="form-check-input" type="radio" name="tipo_pago_factura" id="pago_credito_factura" value="credito">
                                            <label class="form-check-label" for="pago_credito_factura">Crédito</label>
                                        </div>
                                    </div>
                                </div>
                                <div class="col-md-6 mb-3">
                                    <label class="form-label" for="control_factura_venta">N° de control</label>
                                    <input type="text" class="form-control" id="control_factura_venta" maxlength="30">
                                </div>
                                <div class="col-md-6 mb-3">
                                    <label class="form-label" for="vencimiento_factura_venta">Vencimiento del crédito</label>
                                    <input type="date" class="form-control" id="vencimiento_factura_venta">
                                </div>
                            </div>
                        </div>
                    </div>
                    
                    <hr>
                    
                    <!-- Agregar Productos a la Factura -->
                    <div class="card mb-3">
                        <div class="card-header">Agregar Producto o Servicio</div>
                        <div class="card-body">
                            <div class="row g-2">
                                <div class="col-md-4">
                                    <label class="form-label">Producto</label>
                                    <input type="text" class="form-control" id="producto_factura" list="datalist_productos_factura" placeholder="Nombre, código o código de barras">
                                    <datalist id="datalist_productos_factura"></datalist>
                                </div>
                                <div class="col-md-2">
                                    <label class="form-label">Cantidad</label>
                                    <input type="number" class="form-control" id="cantidad_factura" min="1" value="1">
                                </div>
                                <div class="col-md-2">
                                    <label class="form-label">Precio Unit. (USD)</label>
                                    <input type="number" class="form-control" id="precio_unitario_factura" min="0" step="0.01">
                                    <small class="text-muted currency-hint" id="hint_precio_unitario_factura">Bs. 0.00 | COP 0</small>
                                </div>
                                <div class="col-md-2">
                                    <label class="form-label">IVA (%)</label>
                                    <input type="number" class="form-control" id="iva_factura" min="0" max="100" step="0.01" value="16">
                                </div>
                                <div class="col-md-2 d-flex align-items-end">
                                    <button type="button" class="btn btn-success w-100" id="agregar_producto_factura_venta">Agregar</button>
                                </div>
                            </div>
                        </div>
                    </div>
                    <!-- Tabla de productos agregados -->
                    <div class="table-responsive mb-3">
                        <table class="table table-bordered table-sm">
                            <thead>
                                <tr>
                                    <th>Producto</th>
                                    <th>Cantidad</th>
                                    <th>Precio Unit. (USD)</th>
                                    <th>IVA (%)</th>
                                    <th>Subtotal</th>
                                    <th>Acciones</th>
                                </tr>
                            </thead>
                            <tbody id="tbody_productos_factura_venta">
                                <!-- Productos agregados se mostrarán aquí -->
                            </tbody>
                            <tfoot aria-live="polite">
                                <tr>
                                    <th colspan="4" class="text-end">Subtotal</th>
                                    <td id="subtotal_factura_venta">USD 0,00</td>
                                    <td></td>
                                </tr>
                                <tr>
                                    <th colspan="4" class="text-end">IVA</th>
                                    <td id="iva_total_factura_venta">USD 0,00</td>
                                    <td></td>
                                </tr>
                                <tr>
                                    <th colspan="4" class="text-end">Total</th>
                                    <td id="total_factura_venta" class="fw-bold">USD 0,00</td>
                                    <td></td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>                  
                    <div class="mt-4 text-end">
                        <button type="button" class="btn btn-secondary me-2">Guardar Como Borrador</button>
                        <button type="button" class="btn btn-primary" id="procesar_pago_factura" data-bs-toggle="modal" data-bs-target="#paymentModal">Procesar Pago</button>
                        <button type="button" class="btn btn-primary d-none" id="emitir_factura_credito">Emitir factura a crédito</button>
                    </div>
                </div>
            </div>
        </div>

        <!-- Página de Constancias Comunitarias -->
        <div id="constancia_comunal-page" class="page">
            <div class="content-card">
                <div class="card-header">
                    <h4 class="mb-0">Constancias de Consejo Comunal</h4>
                </div>
                <div class="card-body">
                    <div class="row mb-4">
                        <div class="col-md-6">
                            <div class="form-group mb-3">
                                <label class="form-label required-field" for="tipo_constancia_comunal">Tipo de Constancia</label>
                                <select class="form-select" id="tipo_constancia_comunal">
                                    <option value="">Seleccione el tipo de constancia</option>
                                    <option value="residencia">Constancia de Residencia</option>
                                    <option value="solteria">Carta de Soltería</option>
                                    <option value="concubinato">Carta de Concubinato</option>
                                    <option value="aval">Carta Aval de Bienhechurías / Terreno</option>
                                    <option value="abierta">Constancia Abierta</option>
                                </select>
                            </div>
                            <div class="form-group mb-3">
                                <label class="form-label required-field" for="nombre_consejo_datalist">Nombre del Consejo Comunal</label>
                                <input type="text" class="form-control" id="nombre_consejo_datalist" list="datalist_consejos_comunales" placeholder="Nombre o RIF del consejo comunal" required>
                                <datalist id="datalist_consejos_comunales"></datalist>
                            </div>
                            <div class="form-group mb-3">
                                <label class="form-label">Cliente</label>
                                <div class="d-flex">
                                    <div class="input-group me-2">
                                        <select class="form-select" id="tipo_identificacion_cliente_comunal" style="max-width: 80px;">
                                            <option value="V">V</option>
                                            <option value="E">E</option>
                                            <option value="P">P</option>
                                        </select>
                                        <input type="text" class="form-control" id="cedula_cliente_comunal" placeholder="Nombre, C.I. o RIF">
                                        <button class="btn btn-outline-secondary" id="buscar_cliente_comunal" type="button">
                                            <i class="fas fa-search"></i>
                                        </button>
                                    </div>
                                    <button class="btn btn-outline-primary" id="nuevo_cliente_comunal" data-bs-toggle="modal" data-bs-target="#clientModal">
                                        <i class="fas fa-plus"></i> Nuevo
                                    </button>
                                </div>
                            </div>
                            
                            <div id="datos_constancia_comunal" class="mt-4">
                                <!-- Los campos dinámicos de la constancia se cargarán aquí -->
                            </div>
                            <p class="form-text">Los modelos de residencia, soltería, concubinato y aval requieren confirmar la mayoría de edad. Los logos, ubicación y voceros se toman de la configuración del consejo comunal.</p>
                        </div>
                        <div class="col-md-6">
                            <div class="card p-3 mb-3 bg-light">
                                <h5>Datos del Cliente</h5>
                                <div class="mb-2">
                                    <strong>Nombre:</strong> <span id="nombre_cliente_comunal">Sin seleccionar</span>
                                </div>
                                <div class="mb-2">
                                    <strong>Dirección:</strong> <span id="direccion_cliente_comunal">-</span>
                                </div>
                                <div class="mb-2">
                                    <strong>Teléfono:</strong> <span id="telefono_cliente_comunal">-</span>
                                </div>
                                <div class="mb-0">
                                    <strong>Estado Civil:</strong> <span id="estado_civil_cliente_comunal">-</span>
                                </div>
                                <div class="mb-0">
                                    <strong>Género para redacción:</strong> <span id="genero_cliente_comunal">Sin especificar</span>
                                </div>
                            </div>
                            <div class="card p-3 bg-light">
                                <h5>Datos del Consejo Comunal</h5>
                                <div class="mb-2">
                                    <strong>Nombre:</strong> <span id="nombre_consejo_comunal">Sin seleccionar</span>
                                </div>
                                <div class="mb-2">
                                    <strong>RIF:</strong> <span id="rif_consejo_comunal">-</span>
                                </div>
                                <div class="mb-2">
                                    <strong>Dirección:</strong> <span id="direccion_consejo_comunal">-</span>
                                </div>
                                <div class="mb-0">
                                    <strong>Firmantes:</strong> <span id="firmantes_consejo_comunal">-</span>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div class="mt-4 text-end">
                        <button type="button" class="btn btn-secondary me-2" id="vista_previa_constancia_comunal">Vista Previa</button>
                        <button type="button" class="btn btn-primary" id="generar_constancia_comunal">Generar Constancia</button>
                    </div>
                </div>
            </div>
        </div>

        <div id="consulta_constancias-page" class="page">
            <div class="content-card">
                <div class="card-header"><h4 class="mb-0">Consulta de Cartas Generadas</h4></div>
                <div class="card-body">
                    <form id="form_consulta_constancias" class="row g-3 mb-4">
                        <div class="col-md-3">
                            <label for="filtro_categoria_constancias" class="form-label">Categoría</label>
                            <select id="filtro_categoria_constancias" name="categoria" class="form-select">
                                <option value="">Todas</option><option value="comunal">Consejo Comunal</option>
                                <option value="comercial">Comerciales</option><option value="personal">Personales</option>
                            </select>
                        </div>
                        <div class="col-md-3">
                            <label for="filtro_tipo_constancias" class="form-label">Tipo de carta</label>
                            <select id="filtro_tipo_constancias" name="tipo_codigo" class="form-select"><option value="">Todos</option></select>
                        </div>
                        <div class="col-md-4">
                            <label for="filtro_texto_constancias" class="form-label">Referencia, cliente, cédula o emisor</label>
                            <input id="filtro_texto_constancias" name="texto" class="form-control" maxlength="150">
                        </div>
                        <div class="col-md-2">
                            <label for="filtro_estado_constancias" class="form-label">Estado</label>
                            <select id="filtro_estado_constancias" name="estado" class="form-select">
                                <option value="">Todos</option><option value="emitida">Emitida</option><option value="anulada">Anulada</option>
                            </select>
                        </div>
                        <div class="col-md-3">
                            <label for="filtro_desde_constancias" class="form-label">Emisión desde</label>
                            <input type="date" id="filtro_desde_constancias" name="desde" class="form-control">
                        </div>
                        <div class="col-md-3">
                            <label for="filtro_hasta_constancias" class="form-label">Emisión hasta</label>
                            <input type="date" id="filtro_hasta_constancias" name="hasta" class="form-control">
                        </div>
                        <div class="col-md-6 d-flex align-items-end gap-2">
                            <button type="submit" class="btn btn-primary"><i class="fas fa-search"></i> Consultar</button>
                            <button type="reset" class="btn btn-outline-secondary">Limpiar filtros</button>
                        </div>
                    </form>
                    <p class="text-muted">Editar abre el formulario correspondiente y conserva la referencia y fecha de emisión. Reimprimir no genera otra carta.</p>
                    <div class="table-responsive">
                        <table class="table table-striped table-hover">
                            <thead><tr><th>Referencia</th><th>Categoría</th><th>Tipo</th><th>Cliente</th><th>Emisor</th><th>Fecha</th><th>Usuario</th><th>Estado</th><th>Acciones</th></tr></thead>
                            <tbody id="tbody_constancias"><tr><td colspan="9" class="text-center text-muted">Seleccione los filtros y consulte.</td></tr></tbody>
                        </table>
                    </div>
                    <div class="d-flex justify-content-between align-items-center flex-wrap gap-2">
                        <span id="constancias_resumen" class="text-muted"></span>
                        <nav aria-label="Paginación de cartas"><ul id="paginacion_constancias" class="pagination mb-0"></ul></nav>
                    </div>
                </div>
            </div>
        </div>

        <!-- Página de Registro de Servicio -->
        <div id="servicio-page" class="page">
            <div class="content-card">
                <div class="card-header">
                    <h4 class="mb-0">Registrar Servicio</h4>
                </div>
                <div class="card-body">
                    <form id="form_servicio">
                        <div class="row">
                            <div class="col-md-6">
                                <div class="form-group mb-3">
                                    <label class="form-label required-field">Código del Servicio</label>
                                    <input type="text" class="form-control" id="codigo_servicio" readonly placeholder="Se genera automáticamente">
                                    <small class="text-muted">Ejemplo: SP001</small>
                                </div>
                                <div class="form-group mb-3">
                                    <label class="form-label required-field">Departamento</label>
                                    <select class="form-select" id="departamento_servicio" required>
                                        <option value="">Seleccione</option>
                                    </select>
                                    <small class="text-danger" id="error_departamentos_servicio" hidden>No se pudieron cargar los departamentos. <button type="button" class="btn btn-link btn-sm p-0" onclick="Tablas.cargarDepartamentos()">Reintentar</button></small>
                                </div>
                                <div class="form-group mb-3">
                                    <label class="form-label required-field">Nombre del Servicio</label>
                                    <input type="text" class="form-control" id="nombre_servicio" minlength="2" maxlength="150" required>
                                </div>
                            </div>
                            <div class="col-md-6">
                                <div class="form-group mb-3">
                                    <label class="form-label required-field">Precio Detal (USD)</label>
                                    <input type="number" class="form-control" id="precio_detal_servicio" min="0" max="9999999999.9999" step="0.0001" required>
                                    <small class="text-muted currency-hint" id="hint_precio_detal_servicio">Bs. 0.00 | COP 0</small>
                                </div>
                                <div class="form-group mb-3">
                                    <label class="form-label">Precio Mayor (USD)</label>
                                    <input type="number" class="form-control" id="precio_mayor_servicio" min="0" max="9999999999.9999" step="0.0001">
                                    <small class="text-muted currency-hint" id="hint_precio_mayor_servicio">Bs. 0.00 | COP 0</small>
                                </div>
                                <div class="form-group mb-3">
                                    <label class="form-label">Precio Mayor-Mayor (USD)</label>
                                    <input type="number" class="form-control" id="precio_mayor_mayor_servicio" min="0" max="9999999999.9999" step="0.0001">
                                    <small class="text-muted currency-hint" id="hint_precio_mayor_mayor_servicio">Bs. 0.00 | COP 0</small>
                                </div>
                                <div class="form-group mb-3">
                                    <label class="form-label">Descripción u observaciones</label>
                                    <textarea class="form-control" id="observaciones_servicio" rows="2" maxlength="2000"></textarea>
                                </div>
                            </div>
                        </div>
                        <div class="mt-4 text-end">
                            <button type="button" class="btn btn-secondary me-2" data-page="dashboard">Cancelar</button>
                            <button type="submit" class="btn btn-primary">Guardar Servicio</button>
                        </div>
                    </form>
                </div>
            </div>
        </div>

        <!-- Página de Pedido a Proveedor -->
        <div id="pedido_proveedor-page" class="page">
 
        <!-- Pedido a Proveedor -->
        <div class="content-card">
            <div class="card-header">
                <h4 class="mb-0">Realizar Pedido a Proveedor</h4>
            </div>
            <div class="card-body">
                <form id="form_pedido_proveedor">
                    <div class="row mb-3">
                        <div class="col-md-6">
                            <label class="form-label">Proveedor</label>
                            <div class="input-group">
                                <input type="text" class="form-control" id="buscar_proveedor_pedido" list="datalist_proveedores_pedido" placeholder="Nombre o RIF del proveedor" required>
                                <datalist id="datalist_proveedores_pedido"></datalist>
                                <button class="btn btn-outline-primary" type="button" id="btn_nuevo_proveedor_pedido" data-bs-toggle="modal" data-bs-target="#clientModal" title="Registrar cliente o negocio"><i class="fas fa-plus"></i></button>
                            </div>
                            <div id="datos_proveedor_pedido" class="mt-2">
                                <!-- Datos del proveedor seleccionada se muestran aquí -->
                            </div>
                        </div>
                        <div class="col-md-6">
                            <label class="form-label">Fecha del Pedido</label>
                            <input type="date" class="form-control" id="fecha_pedido" required>
                        </div>
                    </div>
                    <div class="card mb-3">
                        <div class="card-header">Agregar Producto al Pedido</div>
                        <div class="card-body">
                            <div class="row g-2">
                                <div class="col-md-3">
                                    <label class="form-label">Producto</label>
                                    <input type="text" class="form-control" id="producto_pedido" list="datalist_productos_pedido" placeholder="Nombre, código o código de barras" maxlength="150">
                                    <datalist id="datalist_productos_pedido"></datalist>
                                </div>
                                <div class="col-md-2">
                                    <label class="form-label">Cantidad</label>
                                    <input type="number" class="form-control" id="cantidad_pedido" min="0.001" max="10000000" step="0.001" value="1">
                                </div>
                                <div class="col-md-2">
                                    <label class="form-label" for="presentacion_pedido">Presentación</label>
                                    <select class="form-select" id="presentacion_pedido">
                                        <option value="unidad">Unidad</option>
                                        <option value="caja">Caja</option>
                                        <option value="paquete">Paquete</option>
                                        <option value="otro">Otro</option>
                                    </select>
                                </div>
                                <div class="col-md-3">
                                    <label class="form-label">Observaciones</label>
                                    <input type="text" class="form-control" id="observaciones_pedido" maxlength="255">
                                </div>
                                <div class="col-md-2 d-flex align-items-end">
                                    <button type="button" class="btn btn-success w-100" id="agregar_producto_pedido">Agregar</button>
                                    <button type="button" class="btn btn-outline-secondary ms-1 d-none" id="cancelar_edicion_pedido">Cancelar</button>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div class="table-responsive mb-3">
                        <table class="table table-bordered table-sm">
                            <thead>
                                <tr>
                                    <th>Producto</th>
                                    <th>Cantidad</th>
                                    <th>Presentación</th>
                                    <th>Observaciones</th>
                                    <th>Acciones</th>
                                </tr>
                            </thead>
                            <tbody id="tbody_productos_pedido">
                                <!-- Productos agregados se mostrarán aquí -->
                            </tbody>
                        </table>
                    </div>
                    <div class="d-flex justify-content-end gap-2">
                        <button type="button" class="btn btn-outline-primary d-none" id="descargar_ultimo_pedido">Descargar último pedido</button>
                        <button type="submit" class="btn btn-primary" id="generar_pdf_pedido">Guardar y descargar PDF</button>
                    </div>
                </form>
            </div>
        </div>
        </div>

        <!-- Página de Consulta de Documentos -->
        <div id="consulta_documentos-page" class="page">
            <div class="content-card">
                <div class="card-header d-flex justify-content-between align-items-center">
                    <h4 class="mb-0">Consulta de Documentos de Ventas</h4>
                </div>
                <div class="card-body">
                    <!-- Filtros -->
                    <form class="row g-3 mb-3" id="filtro_documentos_form">
                        <div class="col-md-3">
                            <label class="form-label">Desde</label>
                            <input type="date" class="form-control" id="filtro_doc_desde">
                        </div>
                        <div class="col-md-3">
                            <label class="form-label">Hasta</label>
                            <input type="date" class="form-control" id="filtro_doc_hasta">
                        </div>
                        <div class="col-md-3">
                            <label class="form-label">Tipo</label>
                            <select class="form-select" id="filtro_doc_tipo">
                                <option value="">Todos</option>
                                <option value="factura">Factura</option>
                                <option value="nota_entrega">Nota de Entrega</option>
                                <option value="presupuesto">Presupuesto</option>
                            </select>
                        </div>
                        <div class="col-md-3 d-flex align-items-end">
                            <button type="submit" class="btn btn-primary w-100"><i class="fas fa-search me-1"></i> Consultar</button>
                        </div>
                    </form>
                    <!-- Tabla de documentos -->
                    <div class="table-responsive">
                        <table class="table table-hover align-middle">
                            <thead>
                                <tr>
                                    <th>Tipo</th>
                                    <th>Número</th>
                                    <th>Cliente</th>
                                    <th>Usuario</th>
                                    <th>Fecha</th>
                                    <th>Hora</th>
                                    <th>Monto</th>
                                    <th>Pago</th>
                                    <th>Acciones</th>
                                </tr>
                            </thead>
                            <tbody id="tbody_documentos_ventas">
                                <tr><td colspan="9" class="text-center text-muted py-4">Consulta los documentos para ver resultados.</td></tr>
                            </tbody>
                        </table>
                    </div>
                    <div class="d-flex justify-content-between align-items-center">
                        <small id="documentos_ventas_resumen" class="text-muted"></small>
                        <nav aria-label="Paginación de documentos de venta">
                            <ul id="paginacion_documentos_ventas" class="pagination pagination-sm mb-0"></ul>
                        </nav>
                    </div>
                </div>
            </div>
        </div>    

        <!-- Página de Cuentas por Cobrar -->
        <div id="cuentas_cobrar-page" class="page">
            <div class="content-card">
                <div class="card-header d-flex justify-content-between align-items-center">
                    <h4 class="mb-0">Cuentas por Cobrar</h4>
                    <button type="button" class="btn btn-outline-primary" id="btn_actualizar_cobros"><i class="fas fa-sync"></i> Actualizar</button>
                </div>
                <div class="card-body">
                    <div class="alert alert-info">Las facturas a crédito se incorporan automáticamente. Abra el detalle para registrar abonos en USD; el estado pasa a pagada al cancelar el saldo.</div>
                    <!-- Filtros -->
                    <form class="row g-3 mb-3" id="filtro_cobros_form">
                        <div class="col-md-2">
                            <label class="form-label" for="filtro_cobro_desde">Emisión desde</label>
                            <input type="date" class="form-control" id="filtro_cobro_desde">
                        </div>
                        <div class="col-md-2">
                            <label class="form-label" for="filtro_cobro_hasta">Emisión hasta</label>
                            <input type="date" class="form-control" id="filtro_cobro_hasta">
                        </div>
                        <div class="col-md-2">
                            <label class="form-label" for="filtro_cobro_estatus">Estado de cobro</label>
                            <select class="form-select" id="filtro_cobro_estatus">
                                <option value="">Todos</option>
                                <option value="pendiente">Pendiente</option>
                                <option value="parcial">Pago parcial</option>
                                <option value="pagada">Pagada</option>
                                <option value="vencida">Vencida</option>
                                <option value="incobrable">Incobrable</option>
                            </select>
                        </div>
                        <div class="col-md-3">
                            <label class="form-label" for="filtro_cobro_busqueda">Factura o cliente</label>
                            <input type="search" class="form-control" id="filtro_cobro_busqueda" maxlength="100">
                        </div>
                        <div class="col-md-3 d-flex align-items-end">
                            <button type="submit" class="btn btn-primary w-100"><i class="fas fa-search me-1"></i> Filtrar</button>
                        </div>
                    </form>
                    <!-- Tabla de facturas pendientes -->
                    <div class="table-responsive">
                        <table class="table table-hover align-middle">
                            <thead>
                                <tr>
                                    <th>Tipo</th>
                                    <th>Número</th>
                                    <th>Cliente</th>
                                    <th>Usuario</th>
                                    <th>Fecha</th>
                                    <th>Vencimiento</th>
                                    <th>Total USD</th>
                                    <th>Saldo USD</th>
                                    <th>Estatus</th>
                                    <th>Seguimiento</th>
                                    <th>Acciones</th>
                                </tr>
                            </thead>
                            <tbody id="tbody_cuentas_cobrar">
                                <!-- Facturas dinámicas -->
                            </tbody>
                        </table>
                    </div>
                    <div id="cobros_resumen" class="text-muted small" aria-live="polite"></div>
                    <nav aria-label="Paginación de cuentas por cobrar">
                        <ul class="pagination justify-content-end" id="paginacion_cobros"></ul>
                    </nav>
                </div>
            </div>
        </div>

        <!-- Página de Tareas -->
        <div id="tareas-page" class="page">
            <div class="content-card">
                <div class="card-header d-flex justify-content-between align-items-center">
                    <h4 class="mb-0">Gestor de Tareas</h4>
                    <button class="btn btn-success" id="btn_nueva_tarea"><i class="fas fa-plus"></i> Nueva Tarea</button>
                </div>
                <div class="card-body">
                    <div class="row" id="kanban-board">
                        <div class="col-md-4">
                            <div class="kanban-column" data-status="pendiente">
                                <div class="kanban-column-header editable" contenteditable="true">Pendiente</div>
                                <div class="kanban-tasks" id="kanban-pendiente"></div>
                            </div>
                        </div>
                        <div class="col-md-4">
                            <div class="kanban-column" data-status="en_progreso">
                                <div class="kanban-column-header editable" contenteditable="true">En Progreso</div>
                                <div class="kanban-tasks" id="kanban-en_progreso"></div>
                            </div>
                        </div>
                        <div class="col-md-4">
                            <div class="kanban-column" data-status="completada">
                                <div class="kanban-column-header editable" contenteditable="true">Completada</div>
                                <div class="kanban-tasks" id="kanban-completada"></div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <!-- Modal Nueva/Editar Tarea -->
        <div class="modal fade" id="modalTarea" tabindex="-1" aria-labelledby="modalTareaLabel" aria-hidden="true">
        <div class="modal-dialog">
            <form class="modal-content" id="form_tarea">
            <div class="modal-header">
                <h5 class="modal-title" id="modalTareaLabel">Nueva Tarea</h5>
                <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
            </div>
            <div class="modal-body">
                <div class="mb-3">
                <label class="form-label">Nombre de la Tarea</label>
                <input type="text" class="form-control" id="tarea_nombre" required>
                </div>
                <div class="mb-3">
                <label class="form-label">Detalle</label>
                <textarea class="form-control" id="tarea_detalle" rows="2"></textarea>
                </div>
                <div class="mb-3">
                <label class="form-label">Fecha Límite</label>
                <input type="date" class="form-control" id="tarea_fecha_limite">
                </div>
                <div class="mb-3">
                <label class="form-label">Asignar a</label>
                <select class="form-select" id="tarea_asignados" multiple>
                    <!-- Usuarios dinámicos -->
                </select>
                </div>
            </div>
            <div class="modal-footer">
                <button type="submit" class="btn btn-primary">Guardar</button>
                <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
            </div>
            </form>
        </div>
        </div>

        <!-- Página de Configuración de Constancias (SOLO UNA VEZ, DENTRO DEL CONTENEDOR PRINCIPAL) -->
        <div id="configuracion_constancias-page" class="page">
            <div class="content-card">
                <div class="card-header">
                    <h4 class="mb-0">Configuración de Constancias</h4>
                </div>
                <div class="card-body">
                    <ul class="nav nav-tabs mb-4" id="configTabs" role="tablist">
                        <li class="nav-item" role="presentation">
                            <button class="nav-link active" id="comercio-tab" data-bs-toggle="tab" data-bs-target="#comercio-config" type="button" role="tab" aria-controls="comercio-config" aria-selected="true">Registrar Comercio</button>
                        </li>
                        <li class="nav-item" role="presentation">
                            <button class="nav-link" id="consejo-tab" data-bs-toggle="tab" data-bs-target="#consejo-config" type="button" role="tab" aria-controls="consejo-config" aria-selected="false">Registrar/Modificar Consejo Comunal</button>
                        </li>
                        <li class="nav-item" role="presentation">
                            <button class="nav-link" id="consultar-emisores-tab" data-bs-toggle="tab" data-bs-target="#consultar-emisores" type="button" role="tab" aria-controls="consultar-emisores" aria-selected="false">Consultar Comercios/Consejos</button>
                        </li>
                    </ul>
                    <div class="tab-content" id="configTabsContent">
                        <!-- Registrar Comercio -->
                        <div class="tab-pane fade show active" id="comercio-config" role="tabpanel" aria-labelledby="comercio-tab">
                            <!-- Buscador de Comercio para Modificar -->
                            <form id="form_buscar_comercio" class="mb-3" onsubmit="return false;">
                                <div class="row align-items-end">
                                    <div class="col-12">
                                        <label class="form-label" for="buscar_comercio">Buscar comercio registrado</label>
                                        <input type="text" class="form-control" id="buscar_comercio"
                                               list="datalist_buscar_comercio"
                                               placeholder="Escriba el nombre o el RIF y elija de la lista">
                                        <datalist id="datalist_buscar_comercio"></datalist>
                                        <div class="form-text">Los resultados aparecen mientras escribe.</div>
                                    </div>
                                </div>
                            </form>
                            <form id="form_comercio">
                                <div class="row">
                                    <div class="col-md-6">
                                        <div class="form-group mb-3">
                                            <label class="form-label required-field">RIF del Comercio</label>
                                            <div class="input-group">
                                                <select class="form-select" id="tipo_rif_comercio" style="max-width:120px;">
                                                    <option value="V">V</option>
                                                    <option value="E">E</option>
                                                    <option value="P">P</option>
                                                    <option value="J">J</option>
                                                    <option value="G">G</option>
                                                </select>
                                                <input type="text" class="form-control" id="rif_comercio" required placeholder="Número sin letra o con guion">
                                            </div>
                                        </div>
                                        <div class="form-group mb-3">
                                            <label class="form-label required-field">Nombre del Comercio</label>
                                            <input type="text" class="form-control" id="nombre_comercio" required>
                                        </div>
                                        <div class="form-group mb-3">
                                            <label class="form-label">Correo</label>
                                            <input type="email" class="form-control" id="correo_comercio">
                                        </div>
                                        <div class="form-group mb-3">
                                            <label class="form-label">Parroquia</label>
                                            <input type="text" class="form-control" id="parroquia_comercio">
                                        </div>
                                        <div class="form-group mb-3">
                                            <label class="form-label">Municipio</label>
                                            <input type="text" class="form-control" id="municipio_comercio">
                                        </div>
                                        <div class="form-group mb-3">
                                            <label class="form-label">Estado</label>
                                            <input type="text" class="form-control" id="estado_comercio">
                                        </div>
                                        <div class="form-group mb-3">
                                            <label class="form-label required-field">Dirección</label>
                                            <textarea class="form-control" id="direccion_comercio" rows="2" required></textarea>
                                        </div>
                                        <div class="form-group mb-3">
                                            <label class="form-label required-field">Representante Legal (Datos Cliente)</label>
                                            <div class="input-group mb-2">
                                                <span class="input-group-text"><i class="fas fa-search"></i></span>
                                                <input type="text" class="form-control" id="representante_comercio" list="datalist_representante_comercio" placeholder="Buscar persona por nombre, C.I. o RIF" required>
                                                <datalist id="datalist_representante_comercio"></datalist>
                                                <button class="btn btn-outline-primary" type="button" id="btn_nuevo_representante_comercio" data-bs-toggle="modal" data-bs-target="#clientModal" title="Registrar nuevo cliente"><i class="fas fa-plus"></i></button>
                                            </div>
                                            <input type="hidden" id="representante_persona_id_comercio">
                                            <div class="row g-2 mt-2">
                                                <div class="col-6">
                                                    <input type="text" class="form-control" id="cedula_representante_comercio" placeholder="Cédula / RIF del representante">
                                                </div>
                                                <div class="col-6">
                                                    <!-- Teléfono del representante: solo lectura, proviene de la tabla personas -->
                                                    <input type="text" readonly class="form-control" id="telefono_representante_comercio" placeholder="Teléfono (auto)" title="Este teléfono se carga automáticamente desde el registro de la persona seleccionada">
                                                </div>
                                            </div>
                                            <div class="form-text">Seleccione un cliente si corresponde, o escriba el nombre del representante.</div>
                                        </div>
                                        <div class="form-group mb-3">
                                            <label class="form-label">Teléfono 1</label>
                                            <input type="text" class="form-control" id="telefono1_comercio">
                                        </div>
                                    </div>
                                    <div class="col-md-6">
                                        <div class="form-group mb-3">
                                            <label class="form-label">Logo 1</label>
                                            <input type="file" class="form-control" id="logo1_comercio" accept="image/*">
                                        </div>
                                        <div class="form-group mb-3">
                                            <label class="form-label">Logo 2</label>
                                            <input type="file" class="form-control" id="logo2_comercio" accept="image/*">
                                        </div>
                                        <div class="form-group mb-3">
                                            <label class="form-label">Logo de Fondo</label>
                                            <input type="file" class="form-control" id="logo_fondo_comercio" accept="image/*">
                                        </div>
                                        <div class="form-group mb-3">
                                            <label class="form-label required-field">Firmante 1 (Datos Cliente)</label>
                                            <div class="input-group mb-2">
                                                <span class="input-group-text"><i class="fas fa-search"></i></span>
                                                <input type="text" class="form-control" id="buscar_firmante1_comercio"
                                                       list="datalist_firmante1_comercio"
                                                       placeholder="Buscar cliente por nombre, C.I. o RIF">
                                                <datalist id="datalist_firmante1_comercio"></datalist>
                                                <button class="btn btn-outline-primary" type="button" id="btn_nuevo_firmante1_comercio" data-bs-toggle="modal" data-bs-target="#clientModal" title="Registrar nuevo cliente"><i class="fas fa-plus"></i></button>
                                            </div>
                                            <input type="text" class="form-control mb-2" id="cargo_firmante1_comercio" placeholder="Cargo del Firmante 1" required>
                                            <input type="text" class="form-control mb-2" id="cedula_firmante1_comercio" placeholder="Cédula de Identidad" required>
                                            <input type="text" class="form-control" id="telefono_firmante1_comercio" placeholder="Teléfono" required>
                                        </div>
                                        <div class="form-group mb-3">
                                            <label class="form-label">Firmante 2 (Datos Cliente)</label>
                                            <div class="input-group mb-2">
                                                <span class="input-group-text"><i class="fas fa-search"></i></span>
                                                <input type="text" class="form-control" id="buscar_firmante2_comercio"
                                                       list="datalist_firmante2_comercio"
                                                       placeholder="Buscar cliente por nombre, C.I. o RIF">
                                                <datalist id="datalist_firmante2_comercio"></datalist>
                                                <button class="btn btn-outline-primary" type="button" id="btn_nuevo_firmante2_comercio" data-bs-toggle="modal" data-bs-target="#clientModal" title="Registrar nuevo cliente"><i class="fas fa-plus"></i></button>
                                            </div>
                                            <input type="text" class="form-control mb-2" id="cargo_firmante2_comercio" placeholder="Cargo del Firmante 2">
                                            <input type="text" class="form-control mb-2" id="cedula_firmante2_comercio" placeholder="Cédula de Identidad">
                                            <input type="text" class="form-control" id="telefono_firmante2_comercio" placeholder="Teléfono">
                                        </div>
                                    </div>
                                </div>
                                <div class="mt-4 text-end">
                                    <button type="submit" class="btn btn-primary">Guardar Comercio</button>
                                </div>
                            </form>
                        </div>
                        <!-- Consultar Emisores -->
                        <div class="tab-pane fade" id="consultar-emisores" role="tabpanel" aria-labelledby="consultar-emisores-tab">
                            <div class="mb-3 row g-2 align-items-end">
                                <div class="col-md-6">
                                    <label class="form-label">Buscar por nombre o RIF</label>
                                    <input type="text" class="form-control" id="buscar_organizacion" placeholder="Escriba y espere...">
                                </div>
                                <div class="col-md-3">
                                    <label class="form-label">Tipo</label>
                                    <select class="form-select" id="filtro_tipo_organizacion">
                                        <option value="">Todos</option>
                                        <option value="empresa">Comercios</option>
                                        <option value="consejo_comunal">Consejos Comunales</option>
                                    </select>
                                </div>
                                <div class="col-md-3 text-end">
                                    <button class="btn btn-secondary" id="btn_refrescar_organizaciones">Refrescar</button>
                                </div>
                            </div>
                            <div class="table-responsive">
                                <table class="table table-hover" id="tabla_organizaciones">
                                    <thead>
                                        <tr>
                                            <th>Tipo</th>
                                            <th>Documento</th>
                                            <th>Nombre</th>
                                            <th>Teléfono</th>
                                            <th>Correo</th>
                                            <th>Dirección</th>
                                            <th>Acciones</th>
                                        </tr>
                                    </thead>
                                    <tbody id="tbody_organizaciones"></tbody>
                                </table>
                            </div>
                            <nav aria-label="Paginación de organizaciones">
                                <ul class="pagination justify-content-end" id="paginacion_organizaciones"></ul>
                            </nav>
                        </div>
                        <!-- Registrar/Modificar Consejo Comunal -->
                        <div class="tab-pane fade" id="consejo-config" role="tabpanel" aria-labelledby="consejo-tab">
                            <!-- Buscador de Consejo Comunal para Modificar -->
                            <form id="form_buscar_consejo" class="mb-3" onsubmit="return false;">
                                <div class="row align-items-end">
                                    <div class="col-12">
                                        <label class="form-label" for="buscar_consejo">Buscar consejo comunal registrado</label>
                                        <input type="text" class="form-control" id="buscar_consejo"
                                               list="datalist_buscar_consejo"
                                               placeholder="Escriba el nombre o el RIF y elija de la lista">
                                        <datalist id="datalist_buscar_consejo"></datalist>
                                        <div class="form-text">Los resultados aparecen mientras escribe.</div>
                                    </div>
                                </div>
                            </form>
                            <form id="form_consejo">
                                <div class="row">
                                    <div class="col-md-6">
                                        <div class="form-group mb-3">
                                            <label class="form-label required-field">RIF del Consejo Comunal</label>
                                            <div class="input-group">
                                                <select class="form-select" id="tipo_rif_consejo" style="max-width:120px;">
                                                    <option value="C" selected>C</option>
                                                    <option value="J">J</option>
                                                </select>
                                                <input type="text" class="form-control" id="rif_consejo" required placeholder="Número sin letra o con guion">
                                            </div>
                                        </div>
                                        <div class="form-group mb-3">
                                            <label class="form-label required-field">Nombre del Consejo Comunal</label>
                                            <input type="text" class="form-control" id="nombre_consejo" required>
                                        </div>
                                        <div class="form-group mb-3">
                                            <label class="form-label">Correo</label>
                                            <input type="email" class="form-control" id="correo_consejo">
                                        </div>
                                        <div class="form-group mb-3">
                                            <label class="form-label">Parroquia</label>
                                            <input type="text" class="form-control" id="parroquia_consejo">
                                        </div>
                                        <div class="form-group mb-3">
                                            <label class="form-label">Municipio</label>
                                            <input type="text" class="form-control" id="municipio_consejo">
                                        </div>
                                        <div class="form-group mb-3">
                                            <label class="form-label">Estado</label>
                                            <input type="text" class="form-control" id="estado_consejo">
                                        </div>
                                        <div class="form-group mb-3">
                                            <label class="form-label required-field">Dirección</label>
                                            <textarea class="form-control" id="direccion_consejo" rows="2" required></textarea>
                                        </div>
                                        <div class="form-group mb-3">
                                            <label class="form-label required-field">Representante Legal (Datos Cliente)</label>
                                                <div class="input-group mb-2">
                                                    <span class="input-group-text"><i class="fas fa-search"></i></span>
                                                    <input type="text" class="form-control" id="representante_consejo" list="datalist_representante_consejo" placeholder="Buscar persona por nombre, C.I. o RIF" required>
                                                    <datalist id="datalist_representante_consejo"></datalist>
                                                    <button class="btn btn-outline-primary" type="button" id="btn_nuevo_representante_consejo" data-bs-toggle="modal" data-bs-target="#clientModal" title="Registrar nuevo cliente"><i class="fas fa-plus"></i></button>
                                                </div>
                                                <input type="hidden" id="representante_persona_id_consejo">
                                                    <div class="row g-2 mt-2">
                                                        <div class="col-6">
                                                            <input type="text" class="form-control" id="cedula_representante_consejo" placeholder="Cédula / RIF del representante">
                                                        </div>
                                                        <div class="col-6">
                                                            <!-- Teléfono del representante: campo de solo lectura, se carga desde la tabla personas -->
                                                            <input type="text" readonly class="form-control" id="telefono_representante_consejo" placeholder="Teléfono (auto)" title="Este teléfono se carga automáticamente desde el registro de la persona seleccionada">
                                                        </div>
                                                    </div>
                                                <div class="form-text">Seleccione un cliente si corresponde, o escriba el nombre del representante.</div>
                                        </div>
                                        <div class="form-group mb-3">
                                            <label class="form-label">Teléfono</label>
                                            <input type="text" class="form-control" id="telefono_consejo">
                                        </div>
                                    </div>
                                    <div class="col-md-6">
                                        <div class="form-group mb-3">
                                            <label class="form-label">Logo 1</label>
                                            <input type="file" class="form-control" id="logo1_consejo" accept="image/*">
                                        </div>
                                        <div class="form-group mb-3">
                                            <label class="form-label">Logo 2</label>
                                            <input type="file" class="form-control" id="logo2_consejo" accept="image/*">
                                        </div>
                                        <div class="form-group mb-3">
                                            <label class="form-label">Logo de Fondo</label>
                                            <input type="file" class="form-control" id="logo_fondo_consejo" accept="image/*">
                                        </div>
                                        <div class="form-group mb-3">
                                            <label class="form-label required-field">Firmante 1 (Datos Cliente)</label>
                                            <div class="input-group mb-2">
                                                <span class="input-group-text"><i class="fas fa-search"></i></span>
                                                <input type="text" class="form-control" id="buscar_firmante1_consejo"
                                                       list="datalist_firmante1_consejo"
                                                       placeholder="Buscar cliente por nombre, C.I. o RIF">
                                                <datalist id="datalist_firmante1_consejo"></datalist>
                                                <button class="btn btn-outline-primary" type="button" id="btn_nuevo_firmante1_consejo" data-bs-toggle="modal" data-bs-target="#clientModal" title="Registrar nuevo cliente"><i class="fas fa-plus"></i></button>
                                            </div>
                                            <input type="text" class="form-control mb-2" id="cargo_firmante1_consejo" placeholder="Cargo del Firmante 1" required>
                                            <input type="text" class="form-control mb-2" id="cedula_firmante1_consejo" placeholder="Cédula de Identidad" required>
                                            <input type="text" class="form-control" id="telefono_firmante1_consejo" placeholder="Teléfono" required>
                                        </div>
                                        <div class="form-group mb-3">
                                            <label class="form-label required-field">Firmante 2 (Datos Cliente)</label>
                                            <div class="input-group mb-2">
                                                <span class="input-group-text"><i class="fas fa-search"></i></span>
                                                <input type="text" class="form-control" id="buscar_firmante2_consejo"
                                                       list="datalist_firmante2_consejo"
                                                       placeholder="Buscar cliente por nombre, C.I. o RIF">
                                                <datalist id="datalist_firmante2_consejo"></datalist>
                                                <button class="btn btn-outline-primary" type="button" id="btn_nuevo_firmante2_consejo" data-bs-toggle="modal" data-bs-target="#clientModal" title="Registrar nuevo cliente"><i class="fas fa-plus"></i></button>
                                            </div>
                                            <input type="text" class="form-control mb-2" id="cargo_firmante2_consejo" placeholder="Cargo del Firmante 2" required>
                                            <input type="text" class="form-control mb-2" id="cedula_firmante2_consejo" placeholder="Cédula de Identidad" required>
                                            <input type="text" class="form-control" id="telefono_firmante2_consejo" placeholder="Teléfono" required>
                                        </div>
                                        <div class="form-group mb-3">
                                            <label class="form-label required-field">Firmante 3 (Datos Cliente)</label>
                                            <div class="input-group mb-2">
                                                <span class="input-group-text"><i class="fas fa-search"></i></span>
                                                <input type="text" class="form-control" id="buscar_firmante3_consejo"
                                                       list="datalist_firmante3_consejo"
                                                       placeholder="Buscar cliente por nombre, C.I. o RIF">
                                                <datalist id="datalist_firmante3_consejo"></datalist>
                                                <button class="btn btn-outline-primary" type="button" id="btn_nuevo_firmante3_consejo" data-bs-toggle="modal" data-bs-target="#clientModal" title="Registrar nuevo cliente"><i class="fas fa-plus"></i></button>
                                            </div>
                                            <input type="text" class="form-control mb-2" id="cargo_firmante3_consejo" placeholder="Cargo del Firmante 3" required>
                                            <input type="text" class="form-control mb-2" id="cedula_firmante3_consejo" placeholder="Cédula de Identidad" required>
                                            <input type="text" class="form-control" id="telefono_firmante3_consejo" placeholder="Teléfono" required>
                                        </div>
                                        <div class="form-group mb-3">
                                            <label class="form-label">Firmante 4 (No Obligado)</label>
                                            <div class="input-group mb-2">
                                                <span class="input-group-text"><i class="fas fa-search"></i></span>
                                                <input type="text" class="form-control" id="buscar_firmante4_consejo"
                                                       list="datalist_firmante4_consejo"
                                                       placeholder="Buscar cliente por nombre, C.I. o RIF">
                                                <datalist id="datalist_firmante4_consejo"></datalist>
                                                <button class="btn btn-outline-primary" type="button" id="btn_nuevo_firmante4_consejo" data-bs-toggle="modal" data-bs-target="#clientModal" title="Registrar nuevo cliente"><i class="fas fa-plus"></i></button>
                                            </div>
                                            <input type="text" class="form-control mb-2" id="cargo_firmante4_consejo" placeholder="Cargo del Firmante 4">
                                            <input type="text" class="form-control mb-2" id="cedula_firmante4_consejo" placeholder="Cédula de Identidad">
                                            <input type="text" class="form-control" id="telefono_firmante4_consejo" placeholder="Teléfono">
                                        </div>
                                        <div class="form-group mb-3">
                                            <label class="form-label">Firmante 5 (No Obligado)</label>
                                            <div class="input-group mb-2">
                                                <span class="input-group-text"><i class="fas fa-search"></i></span>
                                                <input type="text" class="form-control" id="buscar_firmante5_consejo"
                                                       list="datalist_firmante5_consejo"
                                                       placeholder="Buscar cliente por nombre, C.I. o RIF">
                                                <datalist id="datalist_firmante5_consejo"></datalist>
                                                <button class="btn btn-outline-primary" type="button" id="btn_nuevo_firmante5_consejo" data-bs-toggle="modal" data-bs-target="#clientModal" title="Registrar nuevo cliente"><i class="fas fa-plus"></i></button>
                                            </div>
                                            <input type="text" class="form-control mb-2" id="cargo_firmante5_consejo" placeholder="Cargo del Firmante 5">
                                            <input type="text" class="form-control mb-2" id="cedula_firmante5_consejo" placeholder="Cédula de Identidad">
                                            <input type="text" class="form-control" id="telefono_firmante5_consejo" placeholder="Teléfono">
                                        </div>
                                    </div>
                                </div>
                                <div class="mt-4 text-end">
                                    <button type="submit" class="btn btn-primary">Guardar Consejo Comunal</button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <!-- Página de Constancias Comerciales -->
        <div id="constancia_comercial-page" class="page">
            <div class="content-card">
            <div class="card-header">
                <h4 class="mb-0">Constancias Comerciales</h4>
                </div>
                <div class="card-body">
                    <div class="row mb-4">
                        <div class="col-md-6">
                            <div class="form-group mb-3">
                                <label class="form-label required-field">Tipo de Constancia</label>
                                <select class="form-select" id="tipo_constancia_comercial">
                                    <option value="">Seleccione el tipo de constancia</option>
                                    <option value="comercial">Constancia Comercial</option>
                                    <option value="trabajo">Constancia de Trabajo</option>
                                    <option value="referencia">Referencia Comercial</option>
                                </select>
                            </div>
                                <div class="form-group mb-3">
                                    <label class="form-label required-field">Nombre de la Empresa</label>
                                    <input type="text" class="form-control" id="nombre_empresa_datalist" list="datalist_empresas_comerciales" placeholder="Nombre o RIF de la empresa" required>
                                    <datalist id="datalist_empresas_comerciales"></datalist>
                                </div>
                            <div class="form-group mb-3">
                                <label class="form-label">Cliente</label>
                                <div class="d-flex">
                                    <div class="input-group me-2">
                                        <select class="form-select" id="tipo_identificacion_cliente_comercial" style="max-width: 80px;">
                                            <option value="V">V</option>
                                            <option value="E">E</option>
                                            <option value="P">P</option>
                                        </select>
                                        <input type="text" class="form-control" id="cedula_cliente_comercial" placeholder="Nombre, C.I. o RIF">
                                        <button class="btn btn-outline-secondary" id="buscar_cliente_comercial" type="button">
                                            <i class="fas fa-search"></i>
                                        </button>
                                    </div>
                                    <button class="btn btn-outline-primary" id="nuevo_cliente_comercial" data-bs-toggle="modal" data-bs-target="#clientModal">
                                        <i class="fas fa-plus"></i> Nuevo
                                    </button>
                                </div>
                            </div>
                            <div id="datos_constancia_comercial" class="mt-4">
                                <!-- Los campos dinámicos de la constancia comercial se cargarán aquí -->
                            </div>
                        </div>
                        <div class="col-md-6">
                            <div class="card p-3 mb-3 bg-light">
                                <h5>Datos del Cliente</h5>
                                <div class="mb-2">
                                    <strong>Nombre:</strong> <span id="nombre_cliente_comercial">Sin seleccionar</span>
                                </div>
                                <div class="mb-2">
                                    <strong>Dirección:</strong> <span id="direccion_cliente_comercial">-</span>
                                </div>
                                <div class="mb-2">
                                    <strong>Teléfono:</strong> <span id="telefono_cliente_comercial">-</span>
                                </div>
                                <div class="mb-0">
                                    <strong>Estado Civil:</strong> <span id="estado_civil_cliente_comercial">-</span>
                                </div>
                                <div class="mb-0">
                                    <strong>Género para redacción:</strong> <span id="genero_cliente_comercial">Sin especificar</span>
                                </div>
                            </div>
                            <div class="card p-3 bg-light">
                                <h5>Datos de la Empresa</h5>
                                <div class="mb-2">
                                    <strong>Nombre:</strong> <span id="nombre_empresa_comercial">Sin seleccionar</span>
                                </div>
                                <div class="mb-2">
                                    <strong>RIF:</strong> <span id="rif_empresa_comercial">-</span>
                                </div>
                                <div class="mb-2">
                                    <strong>Dirección:</strong> <span id="direccion_empresa_comercial">-</span>
                                </div>
                                <div class="mb-0">
                                    <strong>Firmantes:</strong> <span id="firmantes_empresa_comercial">-</span>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div class="mt-4 text-end">
                        <button type="button" class="btn btn-secondary me-2" id="vista_previa_constancia_comercial">Vista Previa</button>
                        <button type="button" class="btn btn-primary" id="generar_constancia_comercial">Generar Constancia</button>
                    </div>
                </div>
            </div>
        </div>
                        
        <!-- Página de Constancias Personales -->
        <div id="constancia_personal-page" class="page">
            <div class="content-card">
                <div class="card-header">
                    <h4 class="mb-0">Constancias Personales</h4>
                </div>
                <div class="card-body">
                    <div class="row mb-4">
                        <div class="col-md-6">
                            <div class="form-group mb-3">
                                <label class="form-label required-field">Tipo de Constancia</label>
                                <select class="form-select" id="tipo_constancia_personal">
                                    <option value="">Seleccione el tipo de constancia</option>
                                    <option value="personal">Constancia Personal</option>
                                    <option value="buena_conducta">Constancia de Buena Conducta</option>
                                    <option value="trabajo">Constancia de Trabajo</option>
                                </select>
                            </div>
                            <div class="form-group mb-3">
                                <label class="form-label">Cliente emisor o recomendante</label>
                                <div class="d-flex">
                                    <div class="input-group me-2">
                                        <select class="form-select" id="tipo_identificacion_cliente_personal" style="max-width: 80px;">
                                            <option value="V">V</option>
                                            <option value="E">E</option>
                                            <option value="P">P</option>
                                        </select>
                                        <input type="text" class="form-control" id="cedula_cliente_personal1" placeholder="Nombre, C.I. o RIF">
                                        <button class="btn btn-outline-secondary" id="buscar_cliente_personal1" type="button">
                                            <i class="fas fa-search"></i>
                                        </button>
                                    </div>
                                    <button class="btn btn-outline-primary" id="nuevo_cliente_personal1" data-bs-toggle="modal" data-bs-target="#clientModal">
                                        <i class="fas fa-plus"></i> Nuevo
                                    </button>
                                </div>
                                <div class="form-group mb-3">
                                <label class="form-label">Cliente receptor o recomendado</label>
                                <div class="d-flex">
                                    <div class="input-group me-2">
                                        <select class="form-select" id="tipo_identificacion_cliente_personal2" style="max-width: 80px;">
                                            <option value="V">V</option>
                                            <option value="E">E</option>
                                            <option value="P">P</option>
                                        </select>
                                        <input type="text" class="form-control" id="cedula_cliente_personal2" placeholder="Nombre, C.I. o RIF">
                                        <button class="btn btn-outline-secondary" id="buscar_cliente_personal2" type="button">
                                            <i class="fas fa-search"></i>
                                        </button>
                                    </div>
                                    <button class="btn btn-outline-primary" id="nuevo_cliente_personal2" data-bs-toggle="modal" data-bs-target="#clientModal">
                                        <i class="fas fa-plus"></i> Nuevo
                                    </button>
                                </div>
                            </div>
                            <div id="datos_constancia_personal" class="mt-4">
                                <!-- Los campos dinámicos de la constancia personal se cargarán aquí -->
                            </div>
                        </div>
                        
                        <div class="row mb-4">
                            <div class="col-md-6">
                                <div class="card p-3 mb-3 bg-light">
                                    <h5>Datos del Cliente Emisor</h5>
                                    <div class="mb-2">
                                        <strong>Nombre:</strong> <span id="nombre_cliente_personal_emisor">Sin seleccionar</span>
                                    </div>
                                    <div class="mb-2">
                                        <strong>Dirección:</strong> <span id="direccion_cliente_personal_emisor">-</span>
                                    </div>
                                    <div class="mb-2">
                                        <strong>Teléfono:</strong> <span id="telefono_cliente_personal_emisor">-</span>
                                    </div>
                                    <div class="mb-0">
                                        <strong>Estado Civil:</strong> <span id="estado_civil_cliente_personal_emisor">-</span>
                                    </div>
                                    <div class="mb-0">
                                        <strong>Género para redacción:</strong> <span id="genero_cliente_personal_emisor">Sin especificar</span>
                                    </div>
                                </div>
                            </div>
                            <div class="col-md-6">
                                <div class="card p-3 mb-3 bg-light">
                                    <h5>Datos del Cliente Receptor</h5>
                                    <div class="mb-2">
                                        <strong>Nombre:</strong> <span id="nombre_cliente_personal_receptor">Sin seleccionar</span>
                                    </div>
                                    <div class="mb-2">
                                        <strong>Dirección:</strong> <span id="direccion_cliente_personal_receptor">-</span>
                                    </div>
                                    <div class="mb-2">
                                        <strong>Teléfono:</strong> <span id="telefono_cliente_personal_receptor">-</span>
                                    </div>
                                    <div class="mb-0">
                                        <strong>Estado Civil:</strong> <span id="estado_civil_cliente_personal_receptor">-</span>
                                    </div>
                                    <div class="mb-0">
                                        <strong>Género para redacción:</strong> <span id="genero_cliente_personal_receptor">Sin especificar</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div class="mt-4 text-end">
                        <button type="button" class="btn btn-secondary me-2" id="vista_previa_constancia_personal">Vista Previa</button>
                        <button type="button" class="btn btn-primary" id="generar_constancia_personal">Generar Constancia</button>
                    </div>
                </div>
            </div>
        </div>
        </div>
                      
        <!-- Página de Monedas -->
        <div id="monedas-page" class="page">
            <div class="content-card">
                <div class="card-header d-flex justify-content-between align-items-center">
                    <h4 class="mb-0">Configuración Global de Monedas</h4>
                </div>
                <div class="card-body">
                    <form id="form_monedas_global" class="row g-3">
                        <div class="col-md-4">
                            <label class="form-label">Moneda base del sistema</label>
                            <input type="text" class="form-control" value="USD (Dólar)" readonly>
                            <small class="text-muted">Todas las operaciones se calculan en USD y se convierten a otras monedas.</small>
                        </div>
                        <div class="col-md-4">
                            <label class="form-label">Tasa USD → Bs.</label>
                            <input type="number" class="form-control" id="cfg_tasa_usd_bs" min="0" step="0.01" value="40.00">
                            <small class="text-muted">1 USD = <span id="cfg_rel_tasa_bs">40.00</span> Bs.</small>
                        </div>
                        <div class="col-md-4">
                            <label class="form-label">Tasa USD → COP</label>
                            <input type="number" class="form-control" id="cfg_tasa_usd_cop" min="0" step="1" value="4000">
                            <small class="text-muted">1 USD = <span id="cfg_rel_tasa_cop">4000</span> COP</small>
                        </div>
                        <div class="col-12 text-end">
                            <button type="button" class="btn btn-primary" id="actualizar_tasas_global">Guardar Tasas Globales</button>
                        </div>
                    </form>
                </div>
            </div>
        </div>

        <!-- Página de Reportes -->
        <div id="reportes-page" class="page">
            <div class="content-card">
                <div class="card-header d-flex justify-content-between align-items-center">
                    <h4 class="mb-0">Consultas y Reportes</h4>
                    <div><button type="button" id="exportar_reporte_csv" class="btn btn-outline-success" disabled>Exportar CSV</button>
                        <button type="button" id="exportar_reporte_pdf" class="btn btn-outline-danger" disabled>Imprimir / PDF</button></div>
                </div>
                <div class="card-body">
                    <!-- Filtros -->
                    <form id="form_filtros_reportes" class="row g-3 mb-4">
                        <div class="col-md-4">
                            <label class="form-label">Reporte</label>
                            <select id="reporte_tipo" class="form-select">
                                <option value="documentos">Documentos de ventas y cartas</option>
                                <option value="ventas">Ventas facturadas</option>
                                <option value="cobros">Cobros recibidos</option>
                                <option value="cxc">Cuentas por cobrar</option>
                                <option value="inventario">Inventario actual</option>
                                <option value="compras">Compras a proveedores</option>
                                <option value="financiero">Resumen financiero por cuenta</option>
                            </select>
                        </div>
                        <div class="col-md-4"><label class="form-label">Cliente, proveedor, artículo o número</label>
                            <input id="reporte_buscar" class="form-control" maxlength="150"></div>
                        <div class="col-md-3">
                            <label class="form-label">Desde</label>
                            <input type="date" class="form-control" id="filtro_fecha_desde">
                        </div>
                        <div class="col-md-3">
                            <label class="form-label">Hasta</label>
                            <input type="date" class="form-control" id="filtro_fecha_hasta">
                        </div>
                        <div class="col-md-3">
                            <label class="form-label">Tipo de Documento</label>
                            <select class="form-select" id="filtro_tipo_documento">
                                <option value="">Todos</option>
                                <option value="factura">Factura</option>
                                <option value="nota_entrega">Nota de Entrega</option>
                                <option value="presupuesto">Presupuesto</option>
                                <option value="constancia">Constancia</option>
                            </select>
                        </div>
                        <div class="col-md-3 d-flex align-items-end">
                            <button type="submit" class="btn btn-primary w-100"><i class="fas fa-search me-1"></i> Consultar</button>
                        </div>
                    </form>
                    <div id="reportes_error" class="alert alert-danger" hidden></div>
                    <div id="reportes_resumen" class="alert alert-info" hidden></div>
                    <small class="text-muted d-block mb-2">Montos en USD. Presupuestos y notas de entrega no son ventas facturadas.
                        Cuentas por cobrar muestra saldo actual de las facturas del rango; inventario muestra existencias actuales.</small>
                    <!-- Tabla de resultados -->
                    <div class="table-responsive mb-4">
                        <table class="table table-hover align-middle">
                            <thead id="thead_reportes"></thead>
                            <tbody id="tbody_reportes">
                                <tr><td>Abra la sección para consultar los registros.</td></tr>
                            </tbody>
                        </table>
                    </div>
                    <div id="paginacion_reportes" class="d-flex gap-2 mb-3"></div>
                    <!-- Reportes financieros -->
                    <div class="row mb-4">
                        <div class="col-md-4">
                            <div class="card text-center">
                                <div class="card-header">Facturado hoy</div>
                                <div class="card-body">
                                    <h3 id="reporte_total_dia">—</h3>
                                    <small class="text-muted">Facturas vigentes, USD</small>
                                </div>
                            </div>
                        </div>
                        <div class="col-md-4">
                            <div class="card text-center">
                                <div class="card-header">Facturado este mes</div>
                                <div class="card-body">
                                    <h3 id="reporte_total_mes">—</h3>
                                    <small class="text-muted">Facturas vigentes, USD</small>
                                </div>
                            </div>
                        </div>
                        <div class="col-md-4">
                            <div class="card text-center">
                                <div class="card-header">Facturado este año</div>
                                <div class="card-body">
                                    <h3 id="reporte_total_anio">—</h3>
                                    <small class="text-muted">Facturas vigentes, USD</small>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

        </div>

        <!-- Pagina de Finanzas-->
        <div id="finanzas-page" class="page">
            <div class="content-card">
                <div class="card-header d-flex justify-content-between align-items-center">
                    <h4 class="mb-0">Libro Diario</h4>
                    <div><button type="button" id="sincronizar_finanzas" class="btn btn-outline-primary">Sincronizar históricos</button>
                    <button type="button" class="btn btn-outline-danger" id="exportar_diario_pdf" disabled><i class="fas fa-file-pdf"></i> Imprimir / PDF</button></div>
                </div>
                <div class="card-body">
                    <div id="finanzas_error" class="alert alert-danger" hidden></div>
                    <p class="text-muted">Partida doble en USD. Los automáticos de ventas, compras y cobros no se editan ni eliminan.
                        Corregir o anular registros manuales conserva auditoría. Una compra no implica pago al proveedor.</p>
                    <!-- Filtros -->
                    <form class="row g-3 mb-3" id="filtro_diario_form">
                        <div class="col-md-3">
                            <label class="form-label">Desde</label>
                            <input type="date" class="form-control" id="filtro_diario_desde">
                        </div>
                        <div class="col-md-3">
                            <label class="form-label">Hasta</label>
                            <input type="date" class="form-control" id="filtro_diario_hasta">
                        </div>
                        <div class="col-md-3 d-flex align-items-end">
                            <button type="submit" class="btn btn-primary w-100"><i class="fas fa-search me-1"></i> Filtrar</button>
                        </div>
                    </form>
                    <!-- Formulario de asiento -->
                    <form class="row g-3 mb-4" id="form_asiento">
                        <div id="asiento_edicion" class="alert alert-info" hidden></div>
                        <div class="col-md-2">
                            <label class="form-label">Fecha</label>
                            <input type="date" class="form-control" id="asiento_fecha" required>
                        </div>
                        <div class="col-md-2">
                            <label class="form-label">Tipo</label>
                            <select class="form-select" id="asiento_tipo" required>
                                <option value="ingreso">Ingreso</option>
                                <option value="egreso">Egreso</option>
                                <option value="transferencia">Transferencia</option>
                                <option value="ajuste">Ajuste</option>
                            </select>
                        </div>
                        <div class="col-md-4">
                            <label class="form-label">Descripción</label>
                            <input type="text" class="form-control" id="asiento_descripcion" minlength="2" maxlength="255" required>
                        </div>
                        <div class="col-12 table-responsive"><table class="table"><thead><tr><th>Cuenta</th><th>Debe USD</th><th>Haber USD</th><th></th></tr></thead>
                            <tbody id="asiento_lineas"></tbody></table></div>
                        <div class="col-12"><button type="button" id="agregar_linea_asiento" class="btn btn-outline-secondary">Agregar línea</button>
                            <button type="submit" id="guardar_asiento" class="btn btn-success" disabled>Registrar asiento</button>
                            <button type="button" id="cancelar_asiento" class="btn btn-secondary" hidden>Cancelar edición</button></div>
                    </form>
                    <!-- Tabla libro diario -->
                    <div class="table-responsive mb-4">
                        <table class="table table-hover align-middle">
                            <thead>
                                <tr>
                                    <th>#</th>
                                    <th>Fecha</th>
                                    <th>Usuario</th>
                                    <th>Tipo</th>
                                    <th>Descripción</th>
                                    <th>Debe USD</th>
                                    <th>Haber USD</th>
                                    <th>Acciones</th>
                                </tr>
                            </thead>
                            <tbody id="tbody_libro_diario">
                                <!-- Asientos dinámicos -->
                            </tbody>
                        </table>
                    </div>
                    <div id="paginacion_diario" class="d-flex gap-2"></div>
                </div>
            </div>

            <div class="content-card mt-4">
                <div class="card-header d-flex justify-content-between align-items-center">
                    <h4 class="mb-0">Libro Mayor</h4>
                    <button type="button" class="btn btn-outline-danger" id="exportar_mayor_pdf" disabled><i class="fas fa-file-pdf"></i> Imprimir / PDF</button>
                </div>
                <div class="card-body">
                    <!-- Filtros -->
                    <form class="row g-3 mb-3" id="filtro_mayor_form">
                        <div class="col-md-3">
                            <label class="form-label">Desde</label>
                            <input type="date" class="form-control" id="filtro_mayor_desde">
                        </div>
                        <div class="col-md-3">
                            <label class="form-label">Hasta</label>
                            <input type="date" class="form-control" id="filtro_mayor_hasta">
                        </div>
                        <div class="col-md-3 d-flex align-items-end">
                            <button type="submit" class="btn btn-primary w-100"><i class="fas fa-search me-1"></i> Filtrar</button>
                        </div>
                    </form>
                    <!-- Resumen libro mayor -->
                    <div class="table-responsive">
                        <table class="table table-bordered align-middle">
                            <thead>
                                <tr>
                                    <th>Cuenta</th><th>Nombre</th><th>Saldo inicial</th><th>Debe</th><th>Haber</th><th>Saldo deudor / acreedor (-)</th>
                                </tr>
                            </thead>
                            <tbody id="tbody_libro_mayor"><tr><td colspan="6">Abra Finanzas para consultar.</td></tr></tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div> 
    </div>


</div>


</div>
<div class="row flex-nowrap">
    <div class="qr-footer mt-4">
            <div>
                <img src="images/heldersqr.png" class="qr-code" alt="QR Code">
            </div>
            <div>
                <p class="mb-1">Realizado en Helder Suministros y Soluciones</p>
                <p class="mb-0 text-muted">Todo en un solo lugar</p>
            </div>
    </div>
</div>
</div>
</div>


    <!-- Floating Help Button -->
    <div class="floating-help">
        <button class="btn btn-info" id="help-button">
            <i class="fas fa-question"></i>
        </button>
    </div>

    <!-- Client Modal -->
    <div class="modal fade" id="clientModal" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog modal-lg">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title">Registrar Nuevo Cliente</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                </div>
                <div class="modal-body">
                    <form id="cliente-form">
                        <div class="row">
                            <div class="col-md-6">
                                <div class="form-group mb-3">
                                    <label class="form-label required-field">Tipo de Identificación</label>
                                    <select class="form-select" id="tipo_id_cliente" required>
                                        <option value="V">V - Venezolano</option>
                                        <option value="E">E - Extranjero</option>
                                        <option value="P">P - Pasaporte</option>
                                        <option value="J">J - Jurídico</option>
                                        <option value="G">G - Gobierno</option>
                                        <option value="C">C - Consejo Comunal</option>
                                    </select>
                                </div>
                                
                                <div class="form-group mb-3">
                                    <label class="form-label required-field">Número de Cédula/RIF</label>
                                    <input type="text" class="form-control" id="numero_id_cliente" required>
                                </div>
                                
                                <div class="form-group mb-3">
                                    <label class="form-label required-field">Nombres y Apellidos / Razón Social</label>
                                    <input type="text" class="form-control" id="nombre_cliente" required>
                                </div>
                                
                                <div class="form-group mb-3">
                                    <label class="form-label">Dirección</label>
                                    <textarea class="form-control" id="direccion_cliente" rows="3"></textarea>
                                </div>
                            </div>
                            
                            <div class="col-md-6">
                                <div class="form-group mb-3">
                                    <label class="form-label">Teléfono</label>
                                    <input type="tel" class="form-control" id="telefono_cliente">
                                </div>
                                
                                <div class="form-group mb-3">
                                    <label class="form-label">Correo Electrónico</label>
                                    <input type="email" class="form-control" id="correo_cliente">
                                </div>
                                
                                <div class="form-group mb-3">
                                    <label class="form-label">Estado Civil</label>
                                    <select class="form-select" id="estado_cliente">
                                        <option value="">Seleccionar</option>
                                        <option value="soltero">Soltero(a)</option>
                                        <option value="casado">Casado(a)</option>
                                        <option value="divorciado">Divorciado(a)</option>
                                        <option value="viudo">Viudo(a)</option>
                                        <option value="concubinato">Concubinato</option>
                                        <option value="">No Aplica</option>
                                    </select>
                                </div>

                                <fieldset class="form-group mb-3">
                                    <legend class="form-label fs-6">Género para redacción (opcional)</legend>
                                    <div class="form-check form-check-inline">
                                        <input class="form-check-input" type="radio" name="genero_cliente" id="genero_cliente_femenino" value="femenino">
                                        <label class="form-check-label" for="genero_cliente_femenino">Femenino</label>
                                    </div>
                                    <div class="form-check form-check-inline">
                                        <input class="form-check-input" type="radio" name="genero_cliente" id="genero_cliente_masculino" value="masculino">
                                        <label class="form-check-label" for="genero_cliente_masculino">Masculino</label>
                                    </div>
                                    <div class="form-check form-check-inline">
                                        <input class="form-check-input" type="radio" name="genero_cliente" id="genero_cliente_sin_especificar" value="" checked>
                                        <label class="form-check-label" for="genero_cliente_sin_especificar">Sin especificar</label>
                                    </div>
                                </fieldset>
                                
                                <div class="form-group mb-3">
                                    <label class="form-label">Notas Adicionales</label>
                                    <textarea class="form-control" id="notas_cliente" rows="3"></textarea>
                                </div>
                            </div>
                        </div>
                    </form>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
                    <button type="button" class="btn btn-primary">Guardar Cliente</button>
                </div>
            </div>
        </div>
    </div>

    <!-- Modal Detalle Organización -->
    <div class="modal fade" id="modalOrganizacionDetalle" tabindex="-1" aria-labelledby="modalOrganizacionDetalleLabel" aria-hidden="true">
        <div class="modal-dialog modal-lg">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title" id="modalOrganizacionDetalleLabel">Detalle de Organización</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Cerrar"></button>
                </div>
                <div class="modal-body">
                    <ul class="list-group list-group-flush">
                        <li class="list-group-item"><strong>Tipo:</strong> <span id="org_det_tipo"></span></li>
                        <li class="list-group-item"><strong>Documento:</strong> <span id="org_det_documento"></span></li>
                        <li class="list-group-item"><strong>Nombre / Razón Social:</strong> <span id="org_det_nombre"></span></li>
                        <li class="list-group-item"><strong>Teléfono:</strong> <span id="org_det_telefono"></span></li>
                        <li class="list-group-item"><strong>Correo:</strong> <span id="org_det_correo"></span></li>
                        <li class="list-group-item"><strong>Dirección:</strong> <span id="org_det_direccion"></span></li>
                        <li class="list-group-item"><strong>Parroquia:</strong> <span id="org_det_parroquia"></span></li>
                        <li class="list-group-item"><strong>Municipio:</strong> <span id="org_det_municipio"></span></li>
                        <li class="list-group-item"><strong>Estado:</strong> <span id="org_det_estado"></span></li>
                        <li class="list-group-item"><strong>Representante Legal:</strong> <span id="org_det_representante"></span></li>
                        <li class="list-group-item"><strong>Firmantes:</strong> <div id="org_det_firmantes"></div></li>
                        <li class="list-group-item"><strong>Logos:</strong> <div id="org_det_logos" style="display:flex;gap:8px;align-items:center"></div></li>
                        <li class="list-group-item"><strong>Activo:</strong> <span id="org_det_activo"></span></li>
                        <li class="list-group-item"><strong>Observaciones:</strong> <div id="org_det_observaciones"></div></li>
                    </ul>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cerrar</button>
                    <button type="button" class="btn btn-primary" id="btn_editar_organizacion_modal">Editar</button>
                </div>
            </div>
        </div>
    </div>

    <!-- Modal Detalle Documento -->
    <div class="modal fade" id="modalDetalleDocumento" tabindex="-1" aria-labelledby="modalDetalleDocumentoLabel" aria-hidden="true">
        <div class="modal-dialog modal-lg">
            <div class="modal-content">
            <div class="modal-header">
                <h5 class="modal-title" id="modalDetalleDocumentoLabel">Detalle del Documento</h5>
                <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
            </div>
            <div class="modal-body" id="detalle_documento_body">
                <!-- Detalle dinámico -->
            </div>
            <form id="form_abono_factura" class="px-3 pb-3 d-none">
                <h6>Registrar abono en USD</h6>
                <div class="row g-2 align-items-end">
                    <div class="col-md-3">
                        <label class="form-label" for="abono_monto">Monto USD</label>
                        <input type="number" class="form-control" id="abono_monto" min="0.01" step="0.01" required>
                    </div>
                    <div class="col-md-3">
                        <label class="form-label" for="abono_forma">Forma de pago</label>
                        <select class="form-select" id="abono_forma" required></select>
                    </div>
                    <div class="col-md-4">
                        <label class="form-label" for="abono_referencia">Referencia</label>
                        <input type="text" class="form-control" id="abono_referencia" maxlength="60">
                    </div>
                    <div class="col-md-2">
                        <button type="submit" class="btn btn-success w-100" id="guardar_abono">Abonar</button>
                    </div>
                </div>
            </form>
            <div class="modal-footer">
                <button type="button" class="btn btn-outline-primary" id="btn_reimprimir_documento"><i class="fas fa-print me-1"></i> Reimprimir Documento</button>
                <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cerrar</button>
            </div>
            </div>
        </div>
    </div>

    <!-- Modal Nuevo Proveedor (Factura de Compra) -->
    <div class="modal fade" id="proveedorModal" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title">Agregar Proveedor</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                </div>
                <div class="modal-body">
                    <form id="form_proveedor">
                        <div class="mb-3">
                            <label class="form-label required-field">RIF</label>
                            <input type="text" class="form-control" id="proveedor_rif" required>
                        </div>
                        <div class="mb-3">
                            <label class="form-label required-field">Nombre / Razón Social</label>
                            <input type="text" class="form-control" id="proveedor_nombre" required>
                        </div>
                        <div class="mb-3">
                            <label class="form-label">Teléfono</label>
                            <input type="text" class="form-control" id="proveedor_telefono">
                        </div>
                        <div class="mb-3">
                            <label class="form-label">Dirección</label>
                            <textarea class="form-control" id="proveedor_direccion" rows="2"></textarea>
                        </div>
                    </form>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
                    <button type="button" class="btn btn-primary" id="guardar_proveedor">Guardar Proveedor</button>
                </div>
            </div>
        </div>
    </div>
    

    <!-- Modal Seguimiento Cobro -->
    <div class="modal fade" id="modalSeguimientoCobro" tabindex="-1" aria-labelledby="modalSeguimientoCobroLabel" aria-hidden="true">
    <div class="modal-dialog">
        <form class="modal-content" id="form_seguimiento_cobro">
        <div class="modal-header">
            <h5 class="modal-title" id="modalSeguimientoCobroLabel">Seguimiento de Cobro</h5>
            <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
        </div>
        <div class="modal-body">
            <input type="hidden" id="seguimiento_documento_id">
            <div id="seguimiento_factura" class="mb-3 fw-bold"></div>
            <div id="seguimiento_historial" class="mb-3" aria-live="polite"></div>
            <fieldset id="seguimiento_campos">
            <div class="mb-3">
            <label class="form-label" for="seguimiento_fecha">Fecha de Llamada/Seguimiento</label>
            <input type="date" class="form-control" id="seguimiento_fecha" required>
            </div>
            <div class="mb-3">
            <label class="form-label" for="seguimiento_observaciones">Observaciones</label>
            <textarea class="form-control" id="seguimiento_observaciones" rows="2" maxlength="5000" required></textarea>
            </div>
            <div class="mb-3">
            <label class="form-label" for="seguimiento_nuevo_plazo">Promesa de pago (opcional)</label>
            <input type="date" class="form-control" id="seguimiento_nuevo_plazo">
            <small class="text-muted">Se registra en el historial sin cambiar el vencimiento original.</small>
            </div>
            </fieldset>
        </div>
        <div class="modal-footer">
            <button type="submit" class="btn btn-primary" id="guardar_seguimiento_cobro">Guardar Seguimiento</button>
            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
        </div>
        </form>
    </div>
    </div>
    
    <!-- Modal: Detalle de Cliente -->
    <div class="modal fade" id="detalleClienteModal" tabindex="-1" aria-labelledby="detalleClienteModalLabel" aria-hidden="true">
            <div class="modal-dialog modal-dialog-centered">
                <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title" id="detalleClienteModalLabel">Detalle del Cliente</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Cerrar"></button>
                </div>
                <div class="modal-body">
                    <ul class="list-group list-group-flush">
                    <li class="list-group-item"><strong>Nombre:</strong> <span id="detalle_cliente_nombre"></span></li>
                    <li class="list-group-item"><strong>Cédula/RIF:</strong> <span id="detalle_cliente_cedula"></span></li>
                    <li class="list-group-item"><strong>Teléfono:</strong> <span id="detalle_cliente_telefono"></span></li>
                    <li class="list-group-item"><strong>Correo:</strong> <span id="detalle_cliente_correo"></span></li>
                    <li class="list-group-item"><strong>Estado Civil:</strong> <span id="detalle_cliente_estado"></span></li>
                    <li class="list-group-item"><strong>Dirección:</strong> <span id="detalle_cliente_direccion"></span></li>
                    </ul>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cerrar</button>
                </div>
                </div>
            </div>
    </div>

    <!-- Modal: Editar Cliente -->
    <div class="modal fade" id="editarClienteModal" tabindex="-1" aria-labelledby="editarClienteModalLabel" aria-hidden="true">
    <div class="modal-dialog modal-lg">
        <div class="modal-content">
        <form id="formEditarCliente">
            <div class="modal-header">
            <h5 class="modal-title" id="editarClienteModalLabel">Editar Cliente</h5>
            <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Cerrar"></button>
            </div>
            <div class="modal-body">
            <div class="row">
                <div class="col-md-6">
                <div class="form-group mb-3">
                    <label class="form-label required-field">Tipo de Identificación</label>
                    <select class="form-select" id="edit_cliente_tipo" required>
                    <option value="V">V - Venezolano</option>
                    <option value="E">E - Extranjero</option>
                    <option value="P">P - Pasaporte</option>
                    <option value="J">J - Jurídico</option>
                    <option value="G">G - Gobierno</option>
                    </select>
                </div>
                <div class="form-group mb-3">
                    <label class="form-label required-field">Número de Cédula/RIF</label>
                    <input type="text" class="form-control" id="edit_cliente_cedula" required>
                </div>
                <div class="form-group mb-3">
                    <label class="form-label required-field">Nombres y Apellidos / Razón Social</label>
                    <input type="text" class="form-control" id="edit_cliente_nombre" required>
                </div>
                <div class="form-group mb-3">
                    <label class="form-label">Dirección</label>
                    <textarea class="form-control" id="edit_cliente_direccion" rows="3"></textarea>
                </div>
                </div>
                <div class="col-md-6">
                <div class="form-group mb-3">
                    <label class="form-label">Teléfono</label>
                    <input type="tel" class="form-control" id="edit_cliente_telefono">
                </div>
                <div class="form-group mb-3">
                    <label class="form-label">Correo Electrónico</label>
                    <input type="email" class="form-control" id="edit_cliente_correo">
                </div>
                <div class="form-group mb-3">
                    <label class="form-label">Estado Civil</label>
                    <select class="form-select" id="edit_cliente_estado">
                    <option value="">Seleccionar</option>
                    <option value="soltero">Soltero(a)</option>
                    <option value="casado">Casado(a)</option>
                    <option value="divorciado">Divorciado(a)</option>
                    <option value="viudo">Viudo(a)</option>
                    <option value="concubinato">Concubinato</option>
                    </select>
                </div>
                <fieldset class="form-group mb-3">
                    <legend class="form-label fs-6">Género para redacción (opcional)</legend>
                    <div class="form-check form-check-inline">
                        <input class="form-check-input" type="radio" name="edit_genero_cliente" id="edit_genero_cliente_femenino" value="femenino">
                        <label class="form-check-label" for="edit_genero_cliente_femenino">Femenino</label>
                    </div>
                    <div class="form-check form-check-inline">
                        <input class="form-check-input" type="radio" name="edit_genero_cliente" id="edit_genero_cliente_masculino" value="masculino">
                        <label class="form-check-label" for="edit_genero_cliente_masculino">Masculino</label>
                    </div>
                    <div class="form-check form-check-inline">
                        <input class="form-check-input" type="radio" name="edit_genero_cliente" id="edit_genero_cliente_sin_especificar" value="" checked>
                        <label class="form-check-label" for="edit_genero_cliente_sin_especificar">Sin especificar</label>
                    </div>
                </fieldset>
                <div class="form-group mb-3">
                    <label class="form-label">Notas Adicionales</label>
                    <textarea class="form-control" id="edit_cliente_notas" rows="3"></textarea>
                </div>
                </div>
            </div>
            </div>
            <div class="modal-footer">
            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
            <button type="submit" class="btn btn-primary">Guardar Cambios</button>
            </div>
        </form>
        </div>
    </div>
    </div>

    <div class="modal fade" id="detalleConstanciaModal" tabindex="-1" aria-labelledby="detalleConstanciaModalLabel" aria-hidden="true">
        <div class="modal-dialog modal-lg modal-dialog-scrollable">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 id="detalleConstanciaModalLabel" class="modal-title">Detalle de la Carta</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Cerrar"></button>
                </div>
                <div class="modal-body">
                    <p id="detalle_constancia_datos"></p>
                    <p id="detalle_constancia_aviso" class="text-muted"></p>
                    <div id="detalle_constancia_contenido" style="white-space:pre-wrap"></div>
                </div>
                <div class="modal-footer">
                    <button type="button" id="editar_constancia_consulta" class="btn btn-outline-primary">Editar en formulario</button>
                    <button type="button" id="reimprimir_constancia_consulta" class="btn btn-primary"><i class="fas fa-print"></i> Reimprimir</button>
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cerrar</button>
                </div>
            </div>
        </div>
    </div>

    <!-- Modal Detalle Producto/Servicio -->
    <div class="modal fade" id="detalleProductoModal" tabindex="-1" aria-labelledby="detalleProductoModalLabel" aria-hidden="true">
        <div class="modal-dialog modal-lg">
            <div class="modal-content">
            <div class="modal-header">
                <h5 class="modal-title" id="detalleProductoModalLabel">Detalle del Producto</h5>
                <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Cerrar"></button>
            </div>
            <div class="modal-body">
                <div class="row">
                <div class="col-md-4 text-center">
                    <img id="detalle_img" alt="Imagen producto" class="img-fluid mb-3" style="max-height:180px;" hidden>
                </div>
                <div class="col-md-8">
                    <ul class="list-group list-group-flush">
                    <li class="list-group-item"><strong>Nombre:</strong> <span id="detalle_nombre"></span></li>
                    <li class="list-group-item"><strong>Descripción:</strong> <span id="detalle_descripcion"></span></li>
                    <li class="list-group-item"><strong>Código:</strong> <span id="detalle_codigo"></span></li>
                    <li class="list-group-item"><strong>Stock:</strong> <span id="detalle_stock"></span></li>
                    <li class="list-group-item"><strong>Proveedor:</strong> <span id="detalle_proveedor"></span></li>
                    <li class="list-group-item"><strong>Categoría:</strong> <span id="detalle_categoria"></span></li>
                    <li class="list-group-item"><strong>Código de Barras:</strong> <span id="detalle_barras"></span></li>
                    <li class="list-group-item"><strong>Observaciones:</strong> <span id="detalle_observaciones"></span></li>
                    </ul>
                    <div class="mt-3">
                    <h6>Precios</h6>
                    <div class="row text-dark">
                        <div class="col-4"><strong>Detal:</strong>
                        <div id="detalle_precio_detal_usd"></div>
                        <div id="detalle_precio_detal_bs"></div>
                        <div id="detalle_precio_detal_cop"></div>
                        </div>
                        <div class="col-4"><strong>Mayor:</strong>
                        <div id="detalle_precio_mayor_usd"></div>
                        <div id="detalle_precio_mayor_bs"></div>
                        <div id="detalle_precio_mayor_cop"></div>
                        </div>
                        <div class="col-4"><strong>Mayor-Mayor:</strong>
                        <div id="detalle_precio_mmayor_usd"></div>
                        <div id="detalle_precio_mmayor_bs"></div>
                        <div id="detalle_precio_mmayor_cop"></div>
                        </div>
                    </div>
                    </div>
                </div>
                </div>
            </div>
            <div class="modal-footer">
                <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cerrar</button>
            </div>
            </div>
        </div>
    </div>
    
    
    <!-- Modal Editar Producto/Servicio -->
    <div class="modal fade" id="editarProductoModal" tabindex="-1" aria-labelledby="editarProductoModalLabel" aria-hidden="true">
        <div class="modal-dialog modal-lg">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title" id="editarProductoModalLabel">Editar Producto / Servicio</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Cerrar"></button>
                </div>
                <div class="modal-body" style="color:#222;">
                    <form id="form_editar_producto">
                        <div class="row">
                            <div class="col-md-6">

                                <div class="mb-3">
                                    <label class="form-label">Código</label>
                                    <input type="text" class="form-control" id="edit_codigo_producto" readonly>
                                </div>
                                <div class="mb-3">
                                    <label class="form-label">Nombre</label>
                                    <input type="text" class="form-control" id="edit_nombre_producto" minlength="2" maxlength="150" required>
                                </div>
                                <div class="mb-3">
                                    <label class="form-label">Descripción</label>
                                    <textarea class="form-control" id="edit_descripcion_producto" rows="2"></textarea>
                                </div>
                                <div class="mb-3">
                                    <label class="form-label">Stock</label>
                                    <input type="number" class="form-control" id="edit_stock_producto" min="0" readonly>
                                </div>
                                <div class="mb-3">
                                    <label class="form-label">Proveedor</label>
                                    <input type="text" class="form-control" id="edit_proveedor_producto" list="datalist_edit_proveedores">
                                    <datalist id="datalist_edit_proveedores"></datalist>
                                </div>
                                <div class="mb-3">
                                    <label class="form-label">Categoría</label>
                                    <input type="text" class="form-control" id="edit_categoria_producto" readonly>
                                </div>
                                <div class="mb-3">
                                    <label class="form-label">Código de Barras</label>
                                    <div class="input-group">
                                        <input type="text" class="form-control" id="edit_barras_producto" maxlength="50" placeholder="Escanea o escribe el código">
                                        <button type="button" class="btn btn-outline-secondary" id="btn_scan_barcode_edit" title="Escanear código de barras (futuro)"><i class="fas fa-barcode"></i></button>
                                    </div>
                                </div>
                            </div>
                            <div class="col-md-6">
                                <div class="mb-3">
                                    <label class="form-label">Precio Detal ($)</label>
                                    <input type="number" class="form-control" id="edit_precio_detal_producto" step="0.0001" min="0">
                                </div>
                                <div class="mb-3">
                                    <label class="form-label">Precio Mayor ($)</label>
                                    <input type="number" class="form-control" id="edit_precio_mayor_producto" step="0.0001" min="0">
                                </div>
                                <div class="mb-3">
                                    <label class="form-label">Precio Mayor-Mayor ($)</label>
                                    <input type="number" class="form-control" id="edit_precio_mmayor_producto" step="0.0001" min="0">
                                </div>
                                <div class="mb-3">
                                    <label class="form-label">Observaciones</label>
                                    <textarea class="form-control" id="edit_observaciones_producto" rows="2" disabled></textarea>
                                    <small class="text-muted">Las observaciones aún no están disponibles.</small>
                                </div>
                                <!-- Imagen Preview y Selector -->
                                <div class="form-group mb-3 text-center">
                                    <img id="edit_img_preview" alt="Imagen del producto" style="max-width: 200px; max-height: 200px; margin: 0 auto 10px; border-radius: 8px; border: 1px solid #ddd; object-fit: cover;" hidden>
                                    <div class="input-group mt-2">
                                        <input type="file" class="form-control" id="edit_img_producto" accept="image/jpeg,image/png,image/webp,image/gif">
                                        <button type="button" class="btn btn-outline-secondary" id="btn_camera_edit" title="Tomar foto (futuro)" disabled><i class="fas fa-camera"></i></button>
                                    </div>
                                    <small class="text-muted">JPEG, PNG, GIF o WebP; máximo 5 MB. Sin seleccionar un archivo se conserva la imagen actual.</small>
                                    <input type="hidden" id="edit_img_url_producto">
                                </div>
                            </div>
                        </div>
                        <div class="text-end">
                            <button type="button" class="btn btn-secondary me-2" data-bs-dismiss="modal">Cancelar</button>
                            <button type="submit" class="btn btn-primary">Guardar Cambios</button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    </div>


    <!-- Add Product to Invoice Modal -->
    <div class="modal fade" id="addProductModal" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title">Agregar Producto o Servicio</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                </div>
                <div class="modal-body">
                    <div class="form-group mb-3">
                        <label class="form-label">Buscar</label>
                        <div class="form-search">
                            <input type="text" class="form-control" placeholder="Código o nombre del producto">
                            <i class="fas fa-search search-icon"></i>
                        </div>
                    </div>
                    
                    <div class="table-responsive mt-3">
                        <table class="table table-hover">
                            <thead>
                                <tr>
                                    <th>Código</th>
                                    <th>Descripción</th>
                                    <th>Precio</th>
                                    <th>Stock</th>
                                    <th>Acción</th>
                                </tr>
                            </thead>
                                <tbody id="tbody_productos_catalogo_factura">
        <!-- Aquí solo se mostrarán los productos agregados dinámicamente -->
                                </tbody>
                        </table>
                    </div>
                    
                    <div class="form-group mt-3">
                        <label class="form-label">Cantidad</label>
                        <input type="number" class="form-control" value="1" min="1">
                    </div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
                    <button type="button" class="btn btn-primary">Agregar</button>
                </div>
            </div>
        </div>
    </div>


    <!-- Payment Modal -->
    <div class="modal fade" id="paymentModal" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog modal-lg">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title">Procesar Pago</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                </div>
                <div class="modal-body">
                    <div class="row">
                        <div class="col-md-6">
                            <div class="form-group mb-3">
                                <label class="form-label">Total a Pagar</label>
                                <input type="text" class="form-control form-control-lg bg-light" value="$8.70" readonly>
                            </div>
                            
                            <div class="form-group mb-3">
                                <label class="form-label">Tipo de Pago</label>
                                <div class="form-check mb-2">
                                    <input class="form-check-input" type="radio" name="paymentType" id="payment-full" checked>
                                    <label class="form-check-label" for="payment-full">
                                        Pago Completo
                                    </label>
                                </div>
                                <div class="form-check">
                                    <input class="form-check-input" type="radio" name="paymentType" id="payment-credit">
                                    <label class="form-check-label" for="payment-credit">
                                        Crédito
                                    </label>
                                </div>
                            </div>
                            
                            <div id="credit-options" class="d-none">
                                <div class="form-group mb-3">
                                    <label class="form-label">Monto Inicial</label>
                                    <input type="number" class="form-control" placeholder="0.00">
                                </div>
                                
                                <div class="form-group mb-3">
                                    <label class="form-label">Fecha de Vencimiento</label>
                                    <input type="date" class="form-control">
                                </div>
                            </div>
                        </div>
                        
                        <div class="col-md-6">
                            <h5>Métodos de Pago</h5>
                            <div class="form-group mb-3">
                                <label class="form-label">Efectivo</label>
                                <input type="number" class="form-control payment-method" placeholder="0.00">
                            </div>
                            
                            <div class="form-group mb-3">
                                <label class="form-label">Transferencia Bancaria</label>
                                <input type="number" class="form-control payment-method" placeholder="0.00">
                            </div>
                            
                            <div class="form-group mb-3">
                                <label class="form-label">Pago Móvil</label>
                                <input type="number" class="form-control payment-method" placeholder="0.00">
                            </div>
                            
                            <div class="form-group mb-3">
                                <label class="form-label">Punto de Venta</label>
                                <input type="number" class="form-control payment-method" placeholder="0.00">
                            </div>
                            
                            <div class="form-group mb-3">
                                <label class="form-label">Vuelto</label>
                                <input type="text" class="form-control bg-light" value="$0.00" readonly>
                            </div>
                        </div>
                    </div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
                    <button type="button" class="btn btn-primary">Finalizar Venta</button>
                </div>
            </div>
        </div>
    </div>

    <!-- Edit Shortcuts Modal -->
    <div class="modal fade" id="editShortcutsModal" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog modal-lg">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title">Personalizar Atajos</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                </div>
                <div class="modal-body">
                    <p>Selecciona los atajos que deseas mostrar en tu dashboard:</p>
                    <div class="shortcuts-grid" id="shortcuts-options-container"></div>
                    <small class="text-muted d-block mt-2">Los cambios se guardan por usuario en este navegador.</small>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
                    <button type="button" class="btn btn-primary" id="save-shortcuts-btn">Guardar Atajos</button>
                </div>
            </div>
        </div>
    </div>

    <!-- Modal Editar Asiento -->
    <div class="modal fade" id="modalEditarAsiento" tabindex="-1" aria-labelledby="modalEditarAsientoLabel" aria-hidden="true">
    <div class="modal-dialog">
        <form class="modal-content" id="form_editar_asiento">
        <div class="modal-header">
            <h5 class="modal-title" id="modalEditarAsientoLabel">Editar Asiento</h5>
            <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
        </div>
        <div class="modal-body">
            <input type="hidden" id="editar_numero_asiento">
            <div class="mb-3">
            <label class="form-label">Fecha</label>
            <input type="date" class="form-control" id="editar_asiento_fecha" required>
            </div>
            <div class="mb-3">
            <label class="form-label">Tipo</label>
            <select class="form-select" id="editar_asiento_tipo" required>
                <option value="DEBITO">Débito</option>
                <option value="CREDITO">Crédito</option>
            </select>
            </div>
            <div class="mb-3">
            <label class="form-label">Descripción</label>
            <input type="text" class="form-control" id="editar_asiento_descripcion" required>
            </div>
            <div class="mb-3">
            <label class="form-label">Monto</label>
            <input type="number" class="form-control" id="editar_asiento_monto" min="0.01" step="0.01" required>
            </div>
        </div>
        <div class="modal-footer">
            <button type="submit" class="btn btn-primary">Guardar Cambios</button>
            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
        </div>
        </form>
    </div>
    </div>

    <!-- Loading Overlay -->
    <div id="loading-overlay" class="loading-overlay d-none">
        <div class="loader"></div>
        <p class="mt-3">Cargando, por favor espere...</p>
    </div>

    <!-- Cambio de contraseña -->
    <div class="modal fade" id="modalCambiarClave" tabindex="-1" aria-labelledby="tituloCambiarClave" aria-hidden="true">
        <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title" id="tituloCambiarClave"><i class="fas fa-key me-2"></i>Cambiar Contraseña</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Cerrar"></button>
                </div>
                <form id="form_cambiar_clave" novalidate>
                    <div class="modal-body">
                        <div class="mb-3">
                            <label for="clave_actual" class="form-label">Contraseña actual</label>
                            <input type="password" class="form-control" id="clave_actual"
                                   autocomplete="current-password" required>
                        </div>
                        <div class="mb-3">
                            <label for="clave_nueva" class="form-label">Nueva contraseña</label>
                            <input type="password" class="form-control" id="clave_nueva"
                                   autocomplete="new-password" minlength="8" required>
                            <div class="form-text">Mínimo 8 caracteres.</div>
                        </div>
                        <div class="mb-3">
                            <label for="clave_confirmar" class="form-label">Confirmar nueva contraseña</label>
                            <input type="password" class="form-control" id="clave_confirmar"
                                   autocomplete="new-password" minlength="8" required>
                        </div>
                        <div id="clave-error" class="alert alert-danger py-2 d-none" role="alert"></div>
                    </div>
                    <div class="modal-footer">
                        <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
                        <button type="submit" class="btn btn-primary" id="btn_guardar_clave">Guardar</button>
                    </div>
                </form>
            </div>
        </div>
    </div>


    <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/js/bootstrap.bundle.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/sweetalert2@11.7.32/dist/sweetalert2.all.min.js"></script>
    <?php $v = 'v=20260815.1'; ?>
    <script src="js/vendor/jspdf.umd.min.js"></script>
    <script src="js/api.js?v=<?= filemtime(__DIR__ . DIRECTORY_SEPARATOR . 'js' . DIRECTORY_SEPARATOR . 'api.js') ?>"></script>
    <script src="js/buscador.js?<?= $v ?>"></script>
    <script src="js/tablas.js?v=<?= filemtime(__DIR__ . DIRECTORY_SEPARATOR . 'js' . DIRECTORY_SEPARATOR . 'tablas.js') ?>"></script>
    <script src="js/script.js?v=<?= filemtime(__DIR__ . DIRECTORY_SEPARATOR . 'js' . DIRECTORY_SEPARATOR . 'script.js') ?>"></script>
    <script src="js/configuracion.js?v=<?= filemtime(__DIR__ . DIRECTORY_SEPARATOR . 'js' . DIRECTORY_SEPARATOR . 'configuracion.js') ?>"></script>

    </body>
</html>