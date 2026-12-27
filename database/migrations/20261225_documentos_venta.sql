ALTER TABLE documentos_venta
  ADD COLUMN IF NOT EXISTS solicitud_id CHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS solicitud_hash CHAR(64) NULL,
  ADD COLUMN IF NOT EXISTS cliente_nombre VARCHAR(150) NULL,
  ADD COLUMN IF NOT EXISTS cliente_documento VARCHAR(25) NULL,
  ADD COLUMN IF NOT EXISTS cliente_direccion VARCHAR(255) NULL,
  ADD COLUMN IF NOT EXISTS cliente_telefono VARCHAR(30) NULL,
  ADD COLUMN IF NOT EXISTS usuario_nombre VARCHAR(150) NULL,
  ADD UNIQUE KEY IF NOT EXISTS uq_docventa_solicitud (solicitud_id);

ALTER TABLE documento_venta_detalles
  MODIFY articulo_id INT UNSIGNED NULL,
  ADD COLUMN IF NOT EXISTS codigo VARCHAR(15) NULL AFTER articulo_id;
