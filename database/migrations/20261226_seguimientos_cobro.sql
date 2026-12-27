CREATE TABLE IF NOT EXISTS seguimientos_cobro (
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
  CONSTRAINT fk_seg_cuenta FOREIGN KEY (cuenta_id) REFERENCES cuentas_por_cobrar(id) ON DELETE CASCADE,
  CONSTRAINT fk_seg_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
) ENGINE=InnoDB;

ALTER TABLE seguimientos_cobro
  ADD COLUMN IF NOT EXISTS solicitud_id CHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS solicitud_hash CHAR(64) NULL,
  ADD UNIQUE KEY IF NOT EXISTS uq_seguimiento_solicitud (solicitud_id);
