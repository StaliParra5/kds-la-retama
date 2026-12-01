-- HU022 Esc. 3: el motor de secuenciación registra, una sola vez por ítem, la transición a "Disparar ahora"
-- cuando llega la hora de disparo de un ítem En espera. Esta columna guarda cuándo lo hizo.
ALTER TABLE detalles_pedido ADD COLUMN disparado_en TIMESTAMP;

-- La tarea revisa solo los ítems En espera que aún no se registraron
CREATE INDEX idx_detalles_disparo_pendiente ON detalles_pedido (hora_disparo)
    WHERE estado_item = 'EN_ESPERA' AND disparado_en IS NULL;
