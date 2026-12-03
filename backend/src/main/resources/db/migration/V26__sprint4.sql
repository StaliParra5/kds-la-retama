-- ============================================================================
-- V26__sprint4.sql
-- Sprint 4: pase y despacho por pedido (HU026, HU027), reportes (HU028, HU029, HU035, HU036)
-- y alta de canales (HU050)
-- ============================================================================

-- HU036: motivo estructurado de cada anulación. Hasta ahora solo las mermas (ítems ya iniciados) lo guardaban;
-- las anulaciones de ítems pendientes dejaban el motivo como texto libre en el historial.
ALTER TABLE detalles_pedido ADD COLUMN motivo_anulacion VARCHAR(30)
    CHECK (motivo_anulacion IS NULL OR motivo_anulacion IN
        ('ERROR_DIGITACION', 'CLIENTE_CAMBIO_OPINION', 'CLIENTE_SE_RETIRO', 'DEMORA_EXCESIVA', 'PLATO_CON_DEFECTO', 'OTRO'));

-- Relleno histórico, 1.º desde el texto del historial ("Motivo: <etiqueta>"; el historial solo se lee, es inalterable)
UPDATE detalles_pedido d
SET motivo_anulacion = CASE
        WHEN t.motivo LIKE 'Motivo: Error de digitación%'        THEN 'ERROR_DIGITACION'
        WHEN t.motivo LIKE 'Motivo: Cliente cambió de opinión%'  THEN 'CLIENTE_CAMBIO_OPINION'
        WHEN t.motivo LIKE 'Motivo: Cliente se retiró%'          THEN 'CLIENTE_SE_RETIRO'
        WHEN t.motivo LIKE 'Motivo: Demora excesiva%'            THEN 'DEMORA_EXCESIVA'
        WHEN t.motivo LIKE 'Motivo: Plato con defecto%'          THEN 'PLATO_CON_DEFECTO'
        ELSE 'OTRO'
    END
FROM transiciones_estado t
WHERE t.detalle_pedido_id = d.id
  AND t.estado_destino = 'ANULADO'
  AND d.estado_item = 'ANULADO';

-- 2.º las mermas mandan: guardan el motivo exacto elegido al anular un ítem iniciado
UPDATE detalles_pedido d
SET motivo_anulacion = m.motivo
FROM mermas m
WHERE m.detalle_pedido_id = d.id;

-- Anulados sin rastro del motivo quedan como "Otro"
UPDATE detalles_pedido SET motivo_anulacion = 'OTRO' WHERE estado_item = 'ANULADO' AND motivo_anulacion IS NULL;

-- HU027: instante en que el pedido pasó a Listo (ordena el pase: primero el que más espera) y quién lo despachó
ALTER TABLE pedidos ADD COLUMN fecha_listo TIMESTAMP;
ALTER TABLE pedidos ADD COLUMN despachado_por_id BIGINT REFERENCES usuarios(id);

UPDATE pedidos p
SET fecha_listo = (SELECT MAX(t.fecha_hora)
                   FROM transiciones_estado t
                   WHERE t.pedido_id = p.id AND t.detalle_pedido_id IS NULL AND t.estado_destino = 'LISTO')
WHERE p.estado = 'LISTO';

-- HU028: SLA vigente cuando se registró el pedido. Sin esta foto, editar el SLA de un canal cambiaría el
-- porcentaje de cumplimiento de todo el historial. Nulo = pedido sin foto; el reporte usa el SLA actual del canal.
ALTER TABLE pedidos ADD COLUMN sla_objetivo_minutos INTEGER CHECK (sla_objetivo_minutos > 0);
UPDATE pedidos p SET sla_objetivo_minutos = c.sla_objetivo_minutos FROM canales_venta c WHERE c.id = p.canal_id;

-- HU050: nombre y código únicos sin distinguir mayúsculas (patrón de V10); el código ya era único con mayúsculas
CREATE UNIQUE INDEX ux_canales_venta_codigo_lower ON canales_venta (lower(codigo));
CREATE UNIQUE INDEX ux_canales_venta_nombre_lower ON canales_venta (lower(nombre));

-- Reportes: consultas por rango de fechas
CREATE INDEX idx_transiciones_fecha_hora ON transiciones_estado (fecha_hora);
CREATE INDEX idx_pedidos_fecha_envio_cocina ON pedidos (fecha_envio_cocina);
CREATE INDEX idx_pedidos_fecha_despacho ON pedidos (fecha_despacho);
