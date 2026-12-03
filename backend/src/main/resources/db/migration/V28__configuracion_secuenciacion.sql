-- ============================================================================
-- V28__configuracion_secuenciacion.sql
-- Permite al administrador activar o desactivar la secuenciación automática de
-- platos en cocina (HU024). Por defecto viene apagada para que todos los platos
-- entren directo como Pendiente (RECIBIDO) sin quedar En espera.
-- ============================================================================

ALTER TABLE configuracion_cocina
    ADD COLUMN secuenciacion_activa BOOLEAN NOT NULL DEFAULT FALSE;
