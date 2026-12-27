ALTER TABLE pedido_detalles
  ADD COLUMN IF NOT EXISTS presentacion ENUM('unidad','caja','paquete','otro') NULL AFTER cantidad;
