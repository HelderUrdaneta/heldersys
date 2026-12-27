ALTER TABLE asientos
  ADD COLUMN IF NOT EXISTS clave_origen VARCHAR(64) NULL,
  ADD COLUMN IF NOT EXISTS solicitud_id CHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS solicitud_hash CHAR(64) NULL,
  ADD COLUMN IF NOT EXISTS version INT UNSIGNED NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS anulado TINYINT(1) NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX IF NOT EXISTS uq_asiento_origen ON asientos (clave_origen);
CREATE UNIQUE INDEX IF NOT EXISTS uq_asiento_solicitud ON asientos (solicitud_id);
INSERT INTO cuentas_contables (codigo,nombre,tipo)
SELECT '1.1.05','IVA crédito fiscal','activo'
WHERE NOT EXISTS (SELECT 1 FROM cuentas_contables WHERE codigo='1.1.05');
INSERT INTO parametros (clave,valor,descripcion,tipo_dato)
SELECT 'contabilidad_automatica','1','Contabilizar ventas, compras y cobros en USD','booleano'
WHERE NOT EXISTS (SELECT 1 FROM parametros WHERE clave='contabilidad_automatica');
ALTER TABLE tasas_cambio MODIFY vigente_desde DATETIME(6) NOT NULL;
ALTER TABLE documentos_venta MODIFY tasa_ves_vigente_desde DATETIME(6) NULL;
CREATE OR REPLACE VIEW v_tasas_vigentes AS
SELECT m.id AS moneda_id,m.codigo,m.simbolo,t.tasa,t.vigente_desde
FROM monedas m JOIN tasas_cambio t ON t.id=(
  SELECT t2.id FROM tasas_cambio t2
  WHERE t2.moneda_id=m.id AND t2.vigente_desde<=NOW(6)
  ORDER BY t2.vigente_desde DESC,t2.id DESC LIMIT 1
);
