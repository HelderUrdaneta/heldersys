ALTER TABLE documentos_venta
  ADD COLUMN IF NOT EXISTS numero_control VARCHAR(30) NULL,
  ADD COLUMN IF NOT EXISTS tasa_ves DECIMAL(18,6) NULL,
  ADD COLUMN IF NOT EXISTS tasa_ves_vigente_desde DATETIME NULL;

CREATE TABLE IF NOT EXISTS pagos (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  documento_id   BIGINT UNSIGNED NOT NULL,
  forma_pago_id  TINYINT UNSIGNED NOT NULL,
  moneda_id      TINYINT UNSIGNED NOT NULL,
  monto          DECIMAL(14,2) NOT NULL,
  tasa_cambio    DECIMAL(18,6) NOT NULL DEFAULT 1,
  monto_base     DECIMAL(14,2) NOT NULL,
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

CREATE TABLE IF NOT EXISTS cuentas_por_cobrar (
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

ALTER TABLE pagos
  ADD COLUMN IF NOT EXISTS solicitud_id CHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS solicitud_hash CHAR(64) NULL,
  ADD UNIQUE KEY IF NOT EXISTS uq_pago_solicitud (solicitud_id);
