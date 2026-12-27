CREATE TABLE IF NOT EXISTS pedidos_proveedor (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  proveedor_id INT UNSIGNED NOT NULL,
  numero VARCHAR(20) NOT NULL,
  fecha DATE NOT NULL,
  estado ENUM('borrador','enviado','recibido','anulado') NOT NULL DEFAULT 'borrador',
  usuario_id INT UNSIGNED NOT NULL,
  observaciones TEXT NULL,
  UNIQUE KEY uq_pedido_numero (numero),
  CONSTRAINT fk_pedido_proveedor FOREIGN KEY (proveedor_id) REFERENCES proveedores(id),
  CONSTRAINT fk_pedido_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS pedido_detalles (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  pedido_id BIGINT UNSIGNED NOT NULL,
  articulo_id INT UNSIGNED NULL,
  nombre VARCHAR(150) NULL,
  codigo VARCHAR(30) NULL,
  cantidad DECIMAL(14,3) NOT NULL,
  cantidad_recibida DECIMAL(14,3) NOT NULL DEFAULT 0,
  observaciones VARCHAR(255) NULL,
  KEY idx_pd_pedido (pedido_id),
  CONSTRAINT fk_pd_pedido FOREIGN KEY (pedido_id) REFERENCES pedidos_proveedor(id) ON DELETE CASCADE,
  CONSTRAINT fk_pd_articulo FOREIGN KEY (articulo_id) REFERENCES articulos(id)
) ENGINE=InnoDB;

ALTER TABLE pedido_detalles
  MODIFY articulo_id INT UNSIGNED NULL,
  ADD COLUMN IF NOT EXISTS nombre VARCHAR(150) NULL AFTER articulo_id,
  ADD COLUMN IF NOT EXISTS codigo VARCHAR(30) NULL AFTER nombre,
  ADD COLUMN IF NOT EXISTS observaciones VARCHAR(255) NULL AFTER cantidad_recibida;

INSERT INTO correlativos (ambito, clave, prefijo, longitud, ultimo_numero)
VALUES ('pedido_proveedor', 'pedido', 'PD-', 6, 0)
ON DUPLICATE KEY UPDATE id = id;
