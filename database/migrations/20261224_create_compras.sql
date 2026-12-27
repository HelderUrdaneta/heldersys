CREATE TABLE IF NOT EXISTS compras (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  proveedor_id      INT UNSIGNED NOT NULL,
  numero_factura    VARCHAR(30) NOT NULL,
  numero_control    VARCHAR(30) NULL,
  fecha             DATE NOT NULL,
  moneda_id         TINYINT UNSIGNED NOT NULL,
  tasa_cambio       DECIMAL(18,6) NOT NULL DEFAULT 1,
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
  CONSTRAINT fk_compras_moneda FOREIGN KEY (moneda_id) REFERENCES monedas(id),
  CONSTRAINT fk_compras_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS compra_detalles (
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
  CONSTRAINT fk_cd_compra FOREIGN KEY (compra_id) REFERENCES compras(id) ON DELETE CASCADE,
  CONSTRAINT fk_cd_articulo FOREIGN KEY (articulo_id) REFERENCES articulos(id)
) ENGINE=InnoDB;
