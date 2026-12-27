-- =====================================================================
-- HELDERSYS - Esquema de base de datos normalizado (3FN)
-- Motor: MySQL / MariaDB (XAMPP) - InnoDB - utf8mb4
-- =====================================================================

DROP DATABASE IF EXISTS heldersys;
CREATE DATABASE heldersys
  DEFAULT CHARACTER SET utf8mb4
  DEFAULT COLLATE utf8mb4_unicode_ci;
USE heldersys;

SET FOREIGN_KEY_CHECKS = 1;

-- =====================================================================
-- 1. CONFIGURACION GENERAL
-- =====================================================================

-- Datos del negocio. Fila unica (id = 1).
CREATE TABLE negocio (
  id              TINYINT UNSIGNED NOT NULL PRIMARY KEY DEFAULT 1,
  rif             VARCHAR(20)  NOT NULL,
  nombre          VARCHAR(150) NOT NULL,
  representante   VARCHAR(150) NULL,
  direccion       VARCHAR(255) NULL,
  telefono        VARCHAR(30)  NULL,
  correo          VARCHAR(120) NULL,
  logo            VARCHAR(255) NULL,
  observaciones   TEXT NULL,
  actualizado_en  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT chk_negocio_unico CHECK (id = 1)
) ENGINE=InnoDB;

-- Parametros clave/valor (QR de constancias, pie de pagina, etc.)
CREATE TABLE parametros (
  clave        VARCHAR(60) NOT NULL PRIMARY KEY,
  valor        TEXT NULL,
  descripcion  VARCHAR(255) NULL,
  tipo_dato    ENUM('texto','entero','decimal','booleano','json') NOT NULL DEFAULT 'texto'
) ENGINE=InnoDB;

-- =====================================================================
-- 2. MONEDAS Y TASAS
-- =====================================================================

CREATE TABLE monedas (
  id        TINYINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  codigo    CHAR(3)     NOT NULL,          -- USD, VES, COP
  nombre    VARCHAR(50) NOT NULL,
  simbolo   VARCHAR(6)  NOT NULL,
  es_base   TINYINT(1)  NOT NULL DEFAULT 0,-- solo una moneda base (USD)
  activa    TINYINT(1)  NOT NULL DEFAULT 1,
  UNIQUE KEY uq_monedas_codigo (codigo)
) ENGINE=InnoDB;

-- Historico de tasas respecto a la moneda base. La vigente es MAX(vigente_desde).
CREATE TABLE tasas_cambio (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  moneda_id      TINYINT UNSIGNED NOT NULL,
  tasa           DECIMAL(18,6) NOT NULL,   -- unidades de 'moneda' por 1 unidad base
  vigente_desde  DATETIME(6) NOT NULL,
  usuario_id     INT UNSIGNED NULL,
  UNIQUE KEY uq_tasa_moneda_fecha (moneda_id, vigente_desde),
  KEY idx_tasa_vigencia (moneda_id, vigente_desde DESC),
  CONSTRAINT fk_tasas_moneda FOREIGN KEY (moneda_id) REFERENCES monedas(id)
) ENGINE=InnoDB;

-- =====================================================================
-- 3. SEGURIDAD: ROLES, PERMISOS, USUARIOS
-- =====================================================================

CREATE TABLE roles (
  id          TINYINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  codigo      VARCHAR(30)  NOT NULL,       -- administrador, vendedor, cajero, consulta
  nombre      VARCHAR(60)  NOT NULL,
  descripcion VARCHAR(255) NULL,
  UNIQUE KEY uq_roles_codigo (codigo)
) ENGINE=InnoDB;

CREATE TABLE permisos (
  id          SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  codigo      VARCHAR(60)  NOT NULL,       -- inventario.crear, ventas.facturar, ...
  modulo      VARCHAR(40)  NOT NULL,
  descripcion VARCHAR(255) NULL,
  UNIQUE KEY uq_permisos_codigo (codigo)
) ENGINE=InnoDB;

CREATE TABLE rol_permiso (
  rol_id     TINYINT UNSIGNED  NOT NULL,
  permiso_id SMALLINT UNSIGNED NOT NULL,
  PRIMARY KEY (rol_id, permiso_id),
  CONSTRAINT fk_rp_rol     FOREIGN KEY (rol_id)     REFERENCES roles(id)    ON DELETE CASCADE,
  CONSTRAINT fk_rp_permiso FOREIGN KEY (permiso_id) REFERENCES permisos(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE usuarios (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  usuario        VARCHAR(50)  NOT NULL,
  nombre_completo VARCHAR(150) NOT NULL,
  correo         VARCHAR(120) NULL,
  telefono       VARCHAR(30)  NULL,
  password_hash  VARCHAR(255) NOT NULL,    -- password_hash() de PHP
  rol_id         TINYINT UNSIGNED NOT NULL,
  imagen         VARCHAR(255) NULL,
  observaciones  TEXT NULL,
  activo         TINYINT(1) NOT NULL DEFAULT 1,
  ultimo_acceso  DATETIME NULL,
  creado_en      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_usuarios_usuario (usuario),
  UNIQUE KEY uq_usuarios_correo (correo),
  CONSTRAINT fk_usuarios_rol FOREIGN KEY (rol_id) REFERENCES roles(id)
) ENGINE=InnoDB;

ALTER TABLE tasas_cambio
  ADD CONSTRAINT fk_tasas_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id);

CREATE TABLE sesiones (
  id            CHAR(64) NOT NULL PRIMARY KEY,   -- token aleatorio hasheado
  usuario_id    INT UNSIGNED NOT NULL,
  ip            VARBINARY(16) NULL,
  user_agent    VARCHAR(255) NULL,
  creada_en     DATETIME NOT NULL,
  expira_en     DATETIME NOT NULL,
  KEY idx_sesiones_usuario (usuario_id),
  CONSTRAINT fk_sesiones_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- =====================================================================
-- 4. TERCEROS: PERSONAS -> CLIENTES / PROVEEDORES / ORGANIZACIONES
--    Identidad unica (tipo + numero) para no duplicar a quien es
--    cliente, firmante y proveedor a la vez.
-- =====================================================================

CREATE TABLE personas (
  id               INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  tipo_documento   ENUM('V','E','P','J','G') NOT NULL,  -- V/E/P natural, J/G juridica
  numero_documento VARCHAR(20)  NOT NULL,
  nombre           VARCHAR(150) NOT NULL,
  telefono         VARCHAR(30)  NULL,
  correo           VARCHAR(120) NULL,
  direccion        VARCHAR(255) NULL,
  estado_civil     ENUM('soltero','casado','divorciado','viudo','concubinato') NULL,
  genero           ENUM('femenino','masculino') NULL,
  es_juridica      TINYINT(1) GENERATED ALWAYS AS (tipo_documento IN ('J','G')) STORED,
  activo           TINYINT(1) NOT NULL DEFAULT 1,
  creado_en        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_personas_documento (tipo_documento, numero_documento),
  KEY idx_personas_nombre (nombre)
) ENGINE=InnoDB;

CREATE TABLE clientes (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  persona_id     INT UNSIGNED NOT NULL,
  limite_credito DECIMAL(14,2) NOT NULL DEFAULT 0,
  dias_credito   SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  nivel_precio_id TINYINT UNSIGNED NULL,   -- nivel por defecto del cliente
  notas          TEXT NULL,
  activo         TINYINT(1) NOT NULL DEFAULT 1,
  creado_en      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_clientes_persona (persona_id),
  CONSTRAINT fk_clientes_persona FOREIGN KEY (persona_id) REFERENCES personas(id)
) ENGINE=InnoDB;

CREATE TABLE proveedores (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  persona_id  INT UNSIGNED NOT NULL,
  contacto    VARCHAR(150) NULL,
  notas       TEXT NULL,
  activo      TINYINT(1) NOT NULL DEFAULT 1,
  creado_en   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_proveedores_persona (persona_id),
  CONSTRAINT fk_proveedores_persona FOREIGN KEY (persona_id) REFERENCES personas(id)
) ENGINE=InnoDB;

-- Consejos comunales y empresas que emiten/avalan constancias.
CREATE TABLE organizaciones (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  persona_id  INT UNSIGNED NOT NULL,       -- RIF y datos base viven en personas
  tipo        ENUM('consejo_comunal','empresa') NOT NULL,
  parroquia   VARCHAR(120) NULL,
  municipio   VARCHAR(120) NULL,
  estado      VARCHAR(120) NULL,
  activo      TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY uq_organizaciones_persona (persona_id),
  CONSTRAINT fk_organizaciones_persona FOREIGN KEY (persona_id) REFERENCES personas(id)
) ENGINE=InnoDB;

-- =====================================================================
-- 5. INVENTARIO
-- =====================================================================

CREATE TABLE departamentos (
  id      TINYINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  letra   CHAR(1)     NOT NULL,            -- P, D, J, M, E, R, C, O
  nombre  VARCHAR(60) NOT NULL,
  activo  TINYINT(1)  NOT NULL DEFAULT 1,
  UNIQUE KEY uq_departamentos_letra (letra)
) ENGINE=InnoDB;

CREATE TABLE unidades_medida (
  id     TINYINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  codigo VARCHAR(10) NOT NULL,             -- UND, CAJA, RESMA, KG
  nombre VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_unidades_codigo (codigo)
) ENGINE=InnoDB;

CREATE TABLE niveles_precio (
  id      TINYINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  codigo  VARCHAR(20) NOT NULL,            -- detal, mayor, mayor_mayor
  nombre  VARCHAR(40) NOT NULL,
  orden   TINYINT UNSIGNED NOT NULL DEFAULT 1,
  UNIQUE KEY uq_niveles_codigo (codigo)
) ENGINE=InnoDB;

ALTER TABLE clientes
  ADD CONSTRAINT fk_clientes_nivel FOREIGN KEY (nivel_precio_id) REFERENCES niveles_precio(id);

-- Productos y servicios comparten catalogo (mismo comportamiento en ventas).
CREATE TABLE articulos (
  id                 INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  tipo               ENUM('producto','servicio') NOT NULL DEFAULT 'producto',
  codigo             VARCHAR(15)  NOT NULL, -- P001 / SP001 (generado por correlativo de depto)
  departamento_id    TINYINT UNSIGNED NOT NULL,
  nombre             VARCHAR(150) NOT NULL,
  descripcion        TEXT NULL,
  unidad_id          TINYINT UNSIGNED NULL,
  exento             TINYINT(1)   NOT NULL DEFAULT 0,
  tasa_iva_compra    DECIMAL(5,2) NOT NULL DEFAULT 16.00,
  tasa_iva_venta     DECIMAL(5,2) NOT NULL DEFAULT 16.00,
  costo_promedio     DECIMAL(14,4) NOT NULL DEFAULT 0,   -- en moneda base (USD)
  stock_actual       DECIMAL(14,3) NOT NULL DEFAULT 0,   -- cache de movimientos_inventario
  stock_critico      DECIMAL(14,3) NOT NULL DEFAULT 0,
  proveedor_id       INT UNSIGNED NULL,                  -- proveedor habitual
  imagen             VARCHAR(255) NULL,
  maneja_stock       TINYINT(1) NOT NULL DEFAULT 1,      -- 0 para servicios
  activo             TINYINT(1) NOT NULL DEFAULT 1,
  creado_en          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_articulos_codigo (codigo),
  KEY idx_articulos_departamento (departamento_id),
  KEY idx_articulos_nombre (nombre),
  KEY idx_articulos_stock_critico (stock_actual, stock_critico),
  CONSTRAINT fk_articulos_depto     FOREIGN KEY (departamento_id) REFERENCES departamentos(id),
  CONSTRAINT fk_articulos_unidad    FOREIGN KEY (unidad_id)       REFERENCES unidades_medida(id),
  CONSTRAINT fk_articulos_proveedor FOREIGN KEY (proveedor_id)    REFERENCES proveedores(id)
) ENGINE=InnoDB;

-- Un articulo puede tener varios codigos de barras (presentaciones/lotes).
CREATE TABLE articulo_codigos_barra (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  articulo_id INT UNSIGNED NOT NULL,
  codigo      VARCHAR(50) NOT NULL,
  UNIQUE KEY uq_codbarra (codigo),
  KEY idx_codbarra_articulo (articulo_id),
  CONSTRAINT fk_codbarra_articulo FOREIGN KEY (articulo_id) REFERENCES articulos(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Precios por nivel. Evita columnas repetidas (detal/mayor/mayor_mayor).
CREATE TABLE articulo_precios (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  articulo_id     INT UNSIGNED NOT NULL,
  nivel_precio_id TINYINT UNSIGNED NOT NULL,
  precio          DECIMAL(14,4) NOT NULL,  -- en moneda base (USD), sin IVA
  vigente_desde   DATETIME NOT NULL,
  UNIQUE KEY uq_precio_vigencia (articulo_id, nivel_precio_id, vigente_desde),
  KEY idx_precio_actual (articulo_id, nivel_precio_id, vigente_desde DESC),
  CONSTRAINT fk_precio_articulo FOREIGN KEY (articulo_id)     REFERENCES articulos(id) ON DELETE CASCADE,
  CONSTRAINT fk_precio_nivel    FOREIGN KEY (nivel_precio_id) REFERENCES niveles_precio(id)
) ENGINE=InnoDB;

-- Kardex: fuente de verdad del stock.
CREATE TABLE movimientos_inventario (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  articulo_id     INT UNSIGNED NOT NULL,
  fecha           DATETIME NOT NULL,
  tipo            ENUM('entrada','salida','ajuste') NOT NULL,
  origen          ENUM('compra','venta','devolucion','ajuste','inicial') NOT NULL,
  documento_id    BIGINT UNSIGNED NULL,    -- id del documento de origen
  cantidad        DECIMAL(14,3) NOT NULL,  -- siempre positiva; el signo lo da 'tipo'
  costo_unitario  DECIMAL(14,4) NOT NULL DEFAULT 0,
  saldo_resultante DECIMAL(14,3) NOT NULL,
  usuario_id      INT UNSIGNED NULL,
  observacion     VARCHAR(255) NULL,
  KEY idx_mov_articulo_fecha (articulo_id, fecha),
  KEY idx_mov_origen (origen, documento_id),
  CONSTRAINT fk_mov_articulo FOREIGN KEY (articulo_id) REFERENCES articulos(id),
  CONSTRAINT fk_mov_usuario  FOREIGN KEY (usuario_id)  REFERENCES usuarios(id)
) ENGINE=InnoDB;

-- =====================================================================
-- 6. COMPRAS Y PEDIDOS A PROVEEDOR
-- =====================================================================

CREATE TABLE compras (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  proveedor_id      INT UNSIGNED NOT NULL,
  numero_factura    VARCHAR(30) NOT NULL,  -- numero impreso del proveedor
  numero_control    VARCHAR(30) NULL,
  fecha             DATE NOT NULL,
  moneda_id         TINYINT UNSIGNED NOT NULL,
  tasa_cambio       DECIMAL(18,6) NOT NULL DEFAULT 1, -- a moneda base
  subtotal          DECIMAL(14,2) NOT NULL DEFAULT 0,
  monto_exento      DECIMAL(14,2) NOT NULL DEFAULT 0,
  monto_iva         DECIMAL(14,2) NOT NULL DEFAULT 0,
  total             DECIMAL(14,2) NOT NULL DEFAULT 0,
  estado            ENUM('borrador','registrada','anulada') NOT NULL DEFAULT 'registrada',
  usuario_id        INT UNSIGNED NOT NULL,
  observaciones     TEXT NULL,
  creado_en         TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_compra_proveedor_numero (proveedor_id, numero_factura),
  KEY idx_compras_fecha (fecha),
  CONSTRAINT fk_compras_proveedor FOREIGN KEY (proveedor_id) REFERENCES proveedores(id),
  CONSTRAINT fk_compras_moneda    FOREIGN KEY (moneda_id)    REFERENCES monedas(id),
  CONSTRAINT fk_compras_usuario   FOREIGN KEY (usuario_id)   REFERENCES usuarios(id)
) ENGINE=InnoDB;

CREATE TABLE compra_detalles (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  compra_id      BIGINT UNSIGNED NOT NULL,
  articulo_id    INT UNSIGNED NOT NULL,
  cantidad       DECIMAL(14,3) NOT NULL,
  costo_unitario DECIMAL(14,4) NOT NULL,
  exento         TINYINT(1) NOT NULL DEFAULT 0,
  tasa_iva       DECIMAL(5,2) NOT NULL DEFAULT 0,
  monto_iva      DECIMAL(14,2) NOT NULL DEFAULT 0,
  subtotal       DECIMAL(14,2) NOT NULL,
  total          DECIMAL(14,2) NOT NULL,
  KEY idx_cd_compra (compra_id),
  KEY idx_cd_articulo (articulo_id),
  CONSTRAINT fk_cd_compra   FOREIGN KEY (compra_id)   REFERENCES compras(id) ON DELETE CASCADE,
  CONSTRAINT fk_cd_articulo FOREIGN KEY (articulo_id) REFERENCES articulos(id)
) ENGINE=InnoDB;

CREATE TABLE pedidos_proveedor (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  proveedor_id INT UNSIGNED NOT NULL,
  numero       VARCHAR(20) NOT NULL,
  fecha        DATE NOT NULL,
  estado       ENUM('borrador','enviado','recibido','anulado') NOT NULL DEFAULT 'borrador',
  usuario_id   INT UNSIGNED NOT NULL,
  observaciones TEXT NULL,
  UNIQUE KEY uq_pedido_numero (numero),
  CONSTRAINT fk_pedido_proveedor FOREIGN KEY (proveedor_id) REFERENCES proveedores(id),
  CONSTRAINT fk_pedido_usuario   FOREIGN KEY (usuario_id)   REFERENCES usuarios(id)
) ENGINE=InnoDB;

CREATE TABLE pedido_detalles (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  pedido_id   BIGINT UNSIGNED NOT NULL,
  articulo_id INT UNSIGNED NULL,
  nombre      VARCHAR(150) NULL,
  codigo      VARCHAR(30) NULL,
  cantidad    DECIMAL(14,3) NOT NULL,
  presentacion ENUM('unidad','caja','paquete','otro') NULL,
  cantidad_recibida DECIMAL(14,3) NOT NULL DEFAULT 0,
  observaciones VARCHAR(255) NULL,
  KEY idx_pd_pedido (pedido_id),
  CONSTRAINT fk_pd_pedido   FOREIGN KEY (pedido_id)   REFERENCES pedidos_proveedor(id) ON DELETE CASCADE,
  CONSTRAINT fk_pd_articulo FOREIGN KEY (articulo_id) REFERENCES articulos(id)
) ENGINE=InnoDB;

-- =====================================================================
-- 7. VENTAS
-- =====================================================================

CREATE TABLE cajas (
  id      TINYINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  codigo  VARCHAR(20)  NOT NULL,
  nombre  VARCHAR(60)  NOT NULL,           -- Estacion de Trabajo, Caja Administrativa
  activa  TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY uq_cajas_codigo (codigo)
) ENGINE=InnoDB;

CREATE TABLE tipos_documento (
  id             TINYINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  codigo         VARCHAR(20) NOT NULL,     -- factura, nota_entrega, presupuesto
  nombre         VARCHAR(60) NOT NULL,
  afecta_stock   TINYINT(1) NOT NULL DEFAULT 1,
  numeracion_al_pagar TINYINT(1) NOT NULL DEFAULT 0, -- factura: numero al cobrar
  UNIQUE KEY uq_tipodoc_codigo (codigo)
) ENGINE=InnoDB;

-- Correlativos centralizados (facturas, notas, presupuestos, constancias,
-- y codigos de articulo por departamento).
CREATE TABLE correlativos (
  id             SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  ambito         VARCHAR(30) NOT NULL,     -- documento_venta, articulo, constancia
  clave          VARCHAR(30) NOT NULL,     -- factura | P | S-P | comunal ...
  prefijo        VARCHAR(10) NOT NULL DEFAULT '',
  longitud       TINYINT UNSIGNED NOT NULL DEFAULT 6,
  ultimo_numero  INT UNSIGNED NOT NULL DEFAULT 0,
  UNIQUE KEY uq_correlativo (ambito, clave)
) ENGINE=InnoDB;

CREATE TABLE documentos_venta (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  tipo_documento_id  TINYINT UNSIGNED NOT NULL,
  numero             VARCHAR(20) NULL,     -- NULL mientras no se asigna correlativo
  cliente_id         INT UNSIGNED NOT NULL,
  fecha              DATETIME NOT NULL,
  caja_id            TINYINT UNSIGNED NULL,
  usuario_id         INT UNSIGNED NOT NULL,
  nivel_precio_id    TINYINT UNSIGNED NOT NULL,
  condicion_pago     ENUM('contado','credito') NOT NULL DEFAULT 'contado',
  moneda_id          TINYINT UNSIGNED NOT NULL,   -- moneda de emision
  tasa_cambio        DECIMAL(18,6) NOT NULL DEFAULT 1,
  subtotal           DECIMAL(14,2) NOT NULL DEFAULT 0,
  monto_exento       DECIMAL(14,2) NOT NULL DEFAULT 0,
  descuento          DECIMAL(14,2) NOT NULL DEFAULT 0,
  monto_iva          DECIMAL(14,2) NOT NULL DEFAULT 0,
  total              DECIMAL(14,2) NOT NULL DEFAULT 0,
  estado             ENUM('borrador','emitido','pagado','anulado') NOT NULL DEFAULT 'borrador',
  documento_origen_id BIGINT UNSIGNED NULL, -- presupuesto/nota convertida a factura
  observaciones      TEXT NULL,
  solicitud_id       CHAR(36) NULL,
  solicitud_hash     CHAR(64) NULL,
  cliente_nombre     VARCHAR(150) NULL,
  cliente_documento  VARCHAR(25) NULL,
  cliente_direccion  VARCHAR(255) NULL,
  cliente_telefono   VARCHAR(30) NULL,
  usuario_nombre     VARCHAR(150) NULL,
  numero_control     VARCHAR(30) NULL,
  tasa_ves           DECIMAL(18,6) NULL,
  tasa_ves_vigente_desde DATETIME(6) NULL,
  creado_en          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_docventa_numero (tipo_documento_id, numero),
  UNIQUE KEY uq_docventa_solicitud (solicitud_id),
  KEY idx_docventa_cliente (cliente_id),
  KEY idx_docventa_fecha (fecha),
  KEY idx_docventa_estado (estado),
  CONSTRAINT fk_dv_tipo    FOREIGN KEY (tipo_documento_id)  REFERENCES tipos_documento(id),
  CONSTRAINT fk_dv_cliente FOREIGN KEY (cliente_id)         REFERENCES clientes(id),
  CONSTRAINT fk_dv_caja    FOREIGN KEY (caja_id)            REFERENCES cajas(id),
  CONSTRAINT fk_dv_usuario FOREIGN KEY (usuario_id)         REFERENCES usuarios(id),
  CONSTRAINT fk_dv_nivel   FOREIGN KEY (nivel_precio_id)    REFERENCES niveles_precio(id),
  CONSTRAINT fk_dv_moneda  FOREIGN KEY (moneda_id)          REFERENCES monedas(id),
  CONSTRAINT fk_dv_origen  FOREIGN KEY (documento_origen_id) REFERENCES documentos_venta(id)
) ENGINE=InnoDB;

CREATE TABLE documento_venta_detalles (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  documento_id   BIGINT UNSIGNED NOT NULL,
  articulo_id    INT UNSIGNED NULL,
  codigo         VARCHAR(15) NULL,
  descripcion    VARCHAR(200) NOT NULL,    -- copia historica del nombre
  cantidad       DECIMAL(14,3) NOT NULL,
  precio_unitario DECIMAL(14,4) NOT NULL,  -- copia historica del precio
  descuento      DECIMAL(14,2) NOT NULL DEFAULT 0,
  exento         TINYINT(1) NOT NULL DEFAULT 0,
  tasa_iva       DECIMAL(5,2) NOT NULL DEFAULT 0,
  monto_iva      DECIMAL(14,2) NOT NULL DEFAULT 0,
  subtotal       DECIMAL(14,2) NOT NULL,
  total          DECIMAL(14,2) NOT NULL,
  KEY idx_dvd_documento (documento_id),
  KEY idx_dvd_articulo (articulo_id),
  CONSTRAINT fk_dvd_documento FOREIGN KEY (documento_id) REFERENCES documentos_venta(id) ON DELETE CASCADE,
  CONSTRAINT fk_dvd_articulo  FOREIGN KEY (articulo_id)  REFERENCES articulos(id)
) ENGINE=InnoDB;

CREATE TABLE formas_pago (
  id     TINYINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  codigo VARCHAR(25) NOT NULL,             -- efectivo, debito, credito, pago_movil, transferencia
  nombre VARCHAR(50) NOT NULL,
  requiere_referencia TINYINT(1) NOT NULL DEFAULT 0,
  activa TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY uq_formapago_codigo (codigo)
) ENGINE=InnoDB;

-- Un documento admite varios pagos (pago mixto y abonos a credito).
CREATE TABLE pagos (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  documento_id   BIGINT UNSIGNED NOT NULL,
  forma_pago_id  TINYINT UNSIGNED NOT NULL,
  moneda_id      TINYINT UNSIGNED NOT NULL,
  monto          DECIMAL(14,2) NOT NULL,   -- en la moneda del pago
  tasa_cambio    DECIMAL(18,6) NOT NULL DEFAULT 1,
  monto_base     DECIMAL(14,2) NOT NULL,   -- equivalente en moneda base
  referencia     VARCHAR(60) NULL,
  fecha          DATETIME NOT NULL,
  caja_id        TINYINT UNSIGNED NULL,
  usuario_id     INT UNSIGNED NOT NULL,
  solicitud_id   CHAR(36) NULL,
  solicitud_hash CHAR(64) NULL,
  UNIQUE KEY uq_pago_solicitud (solicitud_id),
  KEY idx_pagos_documento (documento_id),
  KEY idx_pagos_fecha (fecha),
  CONSTRAINT fk_pagos_documento FOREIGN KEY (documento_id)  REFERENCES documentos_venta(id),
  CONSTRAINT fk_pagos_forma     FOREIGN KEY (forma_pago_id) REFERENCES formas_pago(id),
  CONSTRAINT fk_pagos_moneda    FOREIGN KEY (moneda_id)     REFERENCES monedas(id),
  CONSTRAINT fk_pagos_caja      FOREIGN KEY (caja_id)       REFERENCES cajas(id),
  CONSTRAINT fk_pagos_usuario   FOREIGN KEY (usuario_id)    REFERENCES usuarios(id)
) ENGINE=InnoDB;

-- Cuentas por cobrar: una fila por factura a credito.
CREATE TABLE cuentas_por_cobrar (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  documento_id      BIGINT UNSIGNED NOT NULL,
  cliente_id        INT UNSIGNED NOT NULL,
  monto_original    DECIMAL(14,2) NOT NULL,
  saldo             DECIMAL(14,2) NOT NULL,
  fecha_emision     DATE NOT NULL,
  fecha_vencimiento DATE NOT NULL,
  estado            ENUM('pendiente','parcial','pagada','vencida','incobrable') NOT NULL DEFAULT 'pendiente',
  UNIQUE KEY uq_cxc_documento (documento_id),
  KEY idx_cxc_cliente_estado (cliente_id, estado),
  CONSTRAINT fk_cxc_documento FOREIGN KEY (documento_id) REFERENCES documentos_venta(id),
  CONSTRAINT fk_cxc_cliente   FOREIGN KEY (cliente_id)   REFERENCES clientes(id)
) ENGINE=InnoDB;

CREATE TABLE seguimientos_cobro (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  cuenta_id    BIGINT UNSIGNED NOT NULL,
  fecha        DATETIME NOT NULL,
  observacion  TEXT NOT NULL,
  nuevo_plazo  DATE NULL,
  usuario_id   INT UNSIGNED NOT NULL,
  solicitud_id CHAR(36) NULL,
  solicitud_hash CHAR(64) NULL,
  UNIQUE KEY uq_seguimiento_solicitud (solicitud_id),
  KEY idx_seg_cuenta (cuenta_id),
  CONSTRAINT fk_seg_cuenta  FOREIGN KEY (cuenta_id)  REFERENCES cuentas_por_cobrar(id) ON DELETE CASCADE,
  CONSTRAINT fk_seg_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
) ENGINE=InnoDB;

-- =====================================================================
-- 8. CONSTANCIAS
-- =====================================================================

CREATE TABLE tipos_constancia (
  id        TINYINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  codigo    VARCHAR(30) NOT NULL,          -- residencia, solteria, concubinato...
  nombre    VARCHAR(80) NOT NULL,
  categoria ENUM('comunal','comercial','personal') NOT NULL,
  max_firmantes TINYINT UNSIGNED NOT NULL DEFAULT 5,
  plantilla TEXT NULL,                     -- cuerpo con marcadores {{cliente}}, {{fecha}}
  activo    TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY uq_tipoconst_codigo (codigo)
) ENGINE=InnoDB;

CREATE TABLE constancias (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  numero_referencia  VARCHAR(20) NOT NULL,
  tipo_constancia_id TINYINT UNSIGNED NOT NULL,
  solicitante_id     INT UNSIGNED NOT NULL,   -- personas
  organizacion_id    INT UNSIGNED NULL,       -- consejo comunal o empresa
  fecha_emision      DATETIME NOT NULL,
  contenido          TEXT NULL,               -- texto final renderizado
  datos_formulario   MEDIUMTEXT NULL,           -- campos y datos de impresión al emitir
  version            INT UNSIGNED NOT NULL DEFAULT 1,
  actualizada_en     DATETIME NULL,
  estado             ENUM('emitida','anulada') NOT NULL DEFAULT 'emitida',
  usuario_id         INT UNSIGNED NOT NULL,
  UNIQUE KEY uq_constancia_ref (numero_referencia),
  KEY idx_constancia_solicitante (solicitante_id),
  KEY idx_constancia_fecha (fecha_emision),
  CONSTRAINT fk_const_tipo         FOREIGN KEY (tipo_constancia_id) REFERENCES tipos_constancia(id),
  CONSTRAINT fk_const_solicitante  FOREIGN KEY (solicitante_id)     REFERENCES personas(id),
  CONSTRAINT fk_const_organizacion FOREIGN KEY (organizacion_id)    REFERENCES organizaciones(id),
  CONSTRAINT fk_const_usuario      FOREIGN KEY (usuario_id)         REFERENCES usuarios(id)
) ENGINE=InnoDB;

-- Firmantes, testigos y referentes: una sola tabla con rol.
CREATE TABLE constancia_participantes (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  constancia_id BIGINT UNSIGNED NOT NULL,
  persona_id    INT UNSIGNED NOT NULL,
  rol           ENUM('firmante','referente','testigo') NOT NULL DEFAULT 'firmante',
  cargo         VARCHAR(80) NULL,
  telefono      VARCHAR(30) NULL,
  orden         TINYINT UNSIGNED NOT NULL DEFAULT 1,
  UNIQUE KEY uq_participante (constancia_id, persona_id, rol),
  CONSTRAINT fk_part_constancia FOREIGN KEY (constancia_id) REFERENCES constancias(id) ON DELETE CASCADE,
  CONSTRAINT fk_part_persona    FOREIGN KEY (persona_id)    REFERENCES personas(id)
) ENGINE=InnoDB;

-- =====================================================================
-- 9. FINANZAS (partida doble simplificada)
-- =====================================================================

CREATE TABLE cuentas_contables (
  id       SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  codigo   VARCHAR(20) NOT NULL,
  nombre   VARCHAR(100) NOT NULL,
  tipo     ENUM('activo','pasivo','patrimonio','ingreso','egreso') NOT NULL,
  padre_id SMALLINT UNSIGNED NULL,
  activa   TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY uq_cuenta_codigo (codigo),
  CONSTRAINT fk_cuenta_padre FOREIGN KEY (padre_id) REFERENCES cuentas_contables(id)
) ENGINE=InnoDB;

CREATE TABLE asientos (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  fecha       DATE NOT NULL,
  tipo        ENUM('ingreso','egreso','transferencia','ajuste') NOT NULL,
  descripcion VARCHAR(255) NOT NULL,
  origen      ENUM('manual','venta','compra','pago') NOT NULL DEFAULT 'manual',
  documento_id BIGINT UNSIGNED NULL,
  usuario_id  INT UNSIGNED NOT NULL,
  creado_en   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  clave_origen VARCHAR(64) NULL,
  solicitud_id CHAR(36) NULL,
  solicitud_hash CHAR(64) NULL,
  version INT UNSIGNED NOT NULL DEFAULT 1,
  anulado TINYINT(1) NOT NULL DEFAULT 0,
  UNIQUE KEY uq_asiento_origen (clave_origen),
  UNIQUE KEY uq_asiento_solicitud (solicitud_id),
  KEY idx_asiento_fecha (fecha),
  CONSTRAINT fk_asiento_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
) ENGINE=InnoDB;

CREATE TABLE asiento_detalles (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  asiento_id BIGINT UNSIGNED NOT NULL,
  cuenta_id  SMALLINT UNSIGNED NOT NULL,
  debe       DECIMAL(14,2) NOT NULL DEFAULT 0,
  haber      DECIMAL(14,2) NOT NULL DEFAULT 0,
  KEY idx_ad_asiento (asiento_id),
  KEY idx_ad_cuenta (cuenta_id),
  CONSTRAINT fk_ad_asiento FOREIGN KEY (asiento_id) REFERENCES asientos(id) ON DELETE CASCADE,
  CONSTRAINT fk_ad_cuenta  FOREIGN KEY (cuenta_id)  REFERENCES cuentas_contables(id)
) ENGINE=InnoDB;

-- =====================================================================
-- 10. TAREAS Y AUDITORIA
-- =====================================================================

CREATE TABLE tareas (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nombre        VARCHAR(150) NOT NULL,
  descripcion   TEXT NULL,
  fecha_limite  DATE NULL,
  estado        ENUM('pendiente','en_progreso','completada') NOT NULL DEFAULT 'pendiente',
  asignado_a    INT UNSIGNED NULL,
  creado_por    INT UNSIGNED NOT NULL,
  creado_en     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completada_en DATETIME NULL,
  KEY idx_tareas_estado (estado),
  CONSTRAINT fk_tareas_asignado FOREIGN KEY (asignado_a) REFERENCES usuarios(id),
  CONSTRAINT fk_tareas_creador  FOREIGN KEY (creado_por) REFERENCES usuarios(id)
) ENGINE=InnoDB;

CREATE TABLE bitacora (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  usuario_id  INT UNSIGNED NULL,
  tabla       VARCHAR(60) NOT NULL,
  registro_id BIGINT UNSIGNED NULL,
  accion      ENUM('crear','actualizar','eliminar','login','logout','anular') NOT NULL,
  datos       JSON NULL,
  ip          VARBINARY(16) NULL,
  fecha       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_bitacora_tabla (tabla, registro_id),
  KEY idx_bitacora_fecha (fecha),
  CONSTRAINT fk_bitacora_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
) ENGINE=InnoDB;

-- =====================================================================
-- 11. VISTAS DE APOYO
-- =====================================================================

-- Tasa vigente por moneda.
CREATE OR REPLACE VIEW v_tasas_vigentes AS
SELECT m.id AS moneda_id, m.codigo, m.simbolo, t.tasa, t.vigente_desde
FROM monedas m
JOIN tasas_cambio t ON t.id = (
  SELECT t2.id FROM tasas_cambio t2
  WHERE t2.moneda_id = m.id AND t2.vigente_desde <= NOW(6)
  ORDER BY t2.vigente_desde DESC, t2.id DESC LIMIT 1
);

-- Precio vigente por articulo y nivel.
CREATE OR REPLACE VIEW v_precios_vigentes AS
SELECT p.articulo_id, p.nivel_precio_id, n.codigo AS nivel, p.precio, p.vigente_desde
FROM articulo_precios p
JOIN niveles_precio n ON n.id = p.nivel_precio_id
WHERE p.id = (
  SELECT p2.id FROM articulo_precios p2
  WHERE p2.articulo_id = p.articulo_id
    AND p2.nivel_precio_id = p.nivel_precio_id
    AND p2.vigente_desde <= NOW()
  ORDER BY p2.vigente_desde DESC, p2.id DESC LIMIT 1
);

-- Catalogo listo para pantallas de inventario y venta.
CREATE OR REPLACE VIEW v_articulos_catalogo AS
SELECT a.id, a.tipo, a.codigo, d.letra AS departamento, d.nombre AS departamento_nombre,
       a.nombre, a.descripcion, a.exento, a.tasa_iva_venta,
       a.stock_actual, a.stock_critico,
       (a.maneja_stock = 1 AND a.stock_actual <= a.stock_critico) AS en_alerta,
       MAX(CASE WHEN pv.nivel = 'detal'       THEN pv.precio END) AS precio_detal,
       MAX(CASE WHEN pv.nivel = 'mayor'       THEN pv.precio END) AS precio_mayor,
       MAX(CASE WHEN pv.nivel = 'mayor_mayor' THEN pv.precio END) AS precio_mayor_mayor
FROM articulos a
JOIN departamentos d ON d.id = a.departamento_id
LEFT JOIN v_precios_vigentes pv ON pv.articulo_id = a.id
WHERE a.activo = 1
GROUP BY a.id;

-- Clientes con sus datos de identidad.
CREATE OR REPLACE VIEW v_clientes AS
SELECT c.id, c.persona_id, p.tipo_documento, p.numero_documento,
       CONCAT(p.tipo_documento, '-', p.numero_documento) AS documento,
       p.nombre, p.telefono, p.correo, p.direccion, p.estado_civil, p.genero,
       c.limite_credito, c.dias_credito, c.nivel_precio_id, c.notas, c.activo
FROM clientes c
JOIN personas p ON p.id = c.persona_id;
