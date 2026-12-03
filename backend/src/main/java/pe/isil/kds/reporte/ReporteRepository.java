package pe.isil.kds.reporte;

import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Consultas agregadas de los reportes (Sprint 4). Se resuelven en SQL para no cargar entidades a memoria; la
 * lógica de cálculo (promedios, porcentajes, franjas) vive en los servicios y se prueba sin base de datos.
 * Las fechas se agrupan en la zona horaria del servidor (America/Lima), que es la que guardan las columnas.
 */
@Repository
public class ReporteRepository {

    public record DespachoCanalFila(String codigo, String nombre, int slaMinutos, int pedidos, double promedioMin, int dentroSla) {}

    public record PreparacionFila(long platoId, String plato, long estacionId, String estacion, int items,
                                  double realMin, double estandarMin, int dentroEstandar) {
        public PreparacionFila(long platoId, String plato, long estacionId, String estacion, int items,
                               double realMin, double estandarMin) {
            this(platoId, plato, estacionId, estacion, items, realMin, estandarMin,
                    realMin <= estandarMin ? items : 0);
        }
    }

    public record FranjaFila(int dia, int franja, String canalCodigo, String canalNombre, int pedidos) {}

    public record AnulacionFila(long itemId, String codigoPedido, String plato, int cantidad, BigDecimal monto,
                                String motivo, String estadoAlAnular, boolean merma, LocalDateTime fechaHora,
                                String responsable, String autorizadoPor) {}

    /** Fila agregada por cubo analítico (día/turno/canal/fecha) y elemento para cálculo exacto de contraste. */
    public record ContrasteFila(String bucketClave, String bucketEtiqueta, String elementoClave,
                                String elementoNombre, int volumen, double sumaReal,
                                double sumaObjetivo, int cumplen) {}

    private static final String MIN_DESPACHO =
            "EXTRACT(EPOCH FROM (p.fecha_despacho - p.fecha_envio_cocina)) / 60.0";

    private final NamedParameterJdbcTemplate jdbc;

    public ReporteRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** HU028: pedidos despachados por canal con su tiempo promedio y los que cumplieron el SLA vigente al pedir. */
    public List<DespachoCanalFila> despachoPorCanal(LocalDateTime inicio, LocalDateTime fin) {
        String sql = "SELECT c.codigo, c.nombre, c.sla_objetivo_minutos AS sla, COUNT(*) AS pedidos, "
                + "AVG(" + MIN_DESPACHO + ") AS promedio, "
                + "COUNT(*) FILTER (WHERE " + MIN_DESPACHO + " <= COALESCE(p.sla_objetivo_minutos, c.sla_objetivo_minutos)) AS dentro "
                + "FROM pedidos p JOIN canales_venta c ON c.id = p.canal_id "
                + "WHERE p.estado = 'DESPACHADO' AND p.fecha_envio_cocina IS NOT NULL AND p.fecha_despacho IS NOT NULL "
                + "AND p.fecha_despacho >= :inicio AND p.fecha_despacho < :fin "
                + "GROUP BY c.id, c.codigo, c.nombre, c.sla_objetivo_minutos ORDER BY c.nombre";
        return jdbc.query(sql, rango(inicio, fin), (rs, n) -> new DespachoCanalFila(
                rs.getString("codigo"), rs.getString("nombre"), rs.getInt("sla"), rs.getInt("pedidos"),
                rs.getDouble("promedio"), rs.getInt("dentro")));
    }

    /**
     * HU029: tiempo real de preparación por plato y estación. Por ítem se toma la última pareja En preparación a
     * Listo (un recall genera bucles) y se excluyen los anulados.
     */
    public List<PreparacionFila> preparacion(LocalDateTime inicio, LocalDateTime fin, Long estacionId) {
        String sql = "WITH listos AS ("
                + "  SELECT t.detalle_pedido_id, MAX(t.fecha_hora) AS fin FROM transiciones_estado t "
                + "  WHERE t.estado_destino = 'LISTO' AND t.detalle_pedido_id IS NOT NULL "
                + "  AND t.fecha_hora >= :inicio AND t.fecha_hora < :fin GROUP BY t.detalle_pedido_id), "
                + "pares AS ("
                + "  SELECT l.detalle_pedido_id, l.fin, (SELECT MAX(t2.fecha_hora) FROM transiciones_estado t2 "
                + "    WHERE t2.detalle_pedido_id = l.detalle_pedido_id AND t2.estado_destino = 'EN_PREPARACION' "
                + "    AND t2.fecha_hora <= l.fin) AS inicio FROM listos l) "
                + "SELECT pl.id AS plato_id, pl.nombre AS plato, e.id AS estacion_id, e.nombre AS estacion, COUNT(*) AS items, "
                + "AVG(EXTRACT(EPOCH FROM (pa.fin - pa.inicio)) / 60.0) AS real_min, "
                + "AVG(d.tiempo_estandar_minutos) AS estandar_min, "
                + "COUNT(*) FILTER (WHERE EXTRACT(EPOCH FROM (pa.fin - pa.inicio)) / 60.0 <= d.tiempo_estandar_minutos) AS dentro_estandar "
                + "FROM pares pa JOIN detalles_pedido d ON d.id = pa.detalle_pedido_id "
                + "JOIN platos pl ON pl.id = d.plato_id JOIN estaciones e ON e.id = d.estacion_id "
                + "WHERE pa.inicio IS NOT NULL AND d.estado_item <> 'ANULADO' "
                + "AND (CAST(:estacion AS BIGINT) IS NULL OR e.id = :estacion) "
                + "GROUP BY pl.id, pl.nombre, e.id, e.nombre ORDER BY pl.nombre";
        return jdbc.query(sql, rango(inicio, fin).addValue("estacion", estacionId), (rs, n) -> new PreparacionFila(
                rs.getLong("plato_id"), rs.getString("plato"), rs.getLong("estacion_id"), rs.getString("estacion"),
                rs.getInt("items"), rs.getDouble("real_min"), rs.getDouble("estandar_min"), rs.getInt("dentro_estandar")));
    }

    /** HU035: pedidos no anulados por día de la semana (1 = lunes), franja de 30 min y canal. */
    public List<FranjaFila> franjas(LocalDateTime inicio, LocalDateTime fin, Integer dia) {
        String sql = "SELECT CAST(EXTRACT(ISODOW FROM p.fecha_envio_cocina) AS INT) AS dia, "
                + "CAST(EXTRACT(HOUR FROM p.fecha_envio_cocina) AS INT) * 2 + CAST(EXTRACT(MINUTE FROM p.fecha_envio_cocina) AS INT) / 30 AS franja, "
                + "c.codigo, c.nombre, COUNT(*) AS pedidos "
                + "FROM pedidos p JOIN canales_venta c ON c.id = p.canal_id "
                + "WHERE p.estado <> 'ANULADO' AND p.fecha_envio_cocina >= :inicio AND p.fecha_envio_cocina < :fin "
                + "AND (CAST(:dia AS INT) IS NULL OR CAST(EXTRACT(ISODOW FROM p.fecha_envio_cocina) AS INT) = :dia) "
                + "GROUP BY 1, 2, c.codigo, c.nombre ORDER BY 1, 2, c.nombre";
        return jdbc.query(sql, rango(inicio, fin).addValue("dia", dia), (rs, n) -> new FranjaFila(
                rs.getInt("dia"), rs.getInt("franja"), rs.getString("codigo"), rs.getString("nombre"), rs.getInt("pedidos")));
    }

    /**
     * HU036: ítems anulados en el rango (por la hora de su anulación). Es merma cuando cocina ya lo había
     * iniciado (tiene fila en mermas); si no, es una anulación de un ítem sin iniciar.
     */
    public List<AnulacionFila> anulaciones(LocalDateTime inicio, LocalDateTime fin) {
        // Incluye m.autorizado_por_nombre para transparentar quién aprobó la anulación con merma.
        String sql = "SELECT d.id AS item_id, p.codigo_correlativo, pl.nombre AS plato, d.cantidad, d.subtotal, "
                + "COALESCE(d.motivo_anulacion, 'OTRO') AS motivo, "
                + "COALESCE(m.estado_al_anular, t.estado_origen) AS estado_al_anular, (m.id IS NOT NULL) AS merma, "
                + "t.fecha_hora, COALESCE(m.responsable_nombre, TRIM(u.nombre || ' ' || u.apellido), '') AS responsable, "
                + "m.autorizado_por_nombre "
                + "FROM detalles_pedido d JOIN pedidos p ON p.id = d.pedido_id JOIN platos pl ON pl.id = d.plato_id "
                + "JOIN LATERAL (SELECT tt.fecha_hora, tt.estado_origen, tt.usuario_id FROM transiciones_estado tt "
                + "  WHERE tt.detalle_pedido_id = d.id AND tt.estado_destino = 'ANULADO' "
                + "  ORDER BY tt.fecha_hora DESC, tt.id DESC LIMIT 1) t ON TRUE "
                + "LEFT JOIN usuarios u ON u.id = t.usuario_id LEFT JOIN mermas m ON m.detalle_pedido_id = d.id "
                + "WHERE d.estado_item = 'ANULADO' AND t.fecha_hora >= :inicio AND t.fecha_hora < :fin "
                + "ORDER BY t.fecha_hora DESC, d.id DESC";
        return jdbc.query(sql, rango(inicio, fin), (rs, n) -> new AnulacionFila(
                rs.getLong("item_id"), rs.getString("codigo_correlativo"), rs.getString("plato"), rs.getInt("cantidad"),
                rs.getBigDecimal("subtotal"), rs.getString("motivo"), rs.getString("estado_al_anular"),
                rs.getBoolean("merma"), rs.getTimestamp("fecha_hora").toLocalDateTime(), rs.getString("responsable"),
                rs.getString("autorizado_por_nombre")));
    }

    public List<ContrasteFila> contrastePreparacion(LocalDateTime inicio, LocalDateTime fin,
                                                    Long estacionId, DimensionContraste dim) {
        String bucket = bucketClaveSql(dim, "pa.fin");
        String label = bucketEtiquetaSql(dim, "pa.fin");
        String sql = "WITH listos AS ("
                + "  SELECT t.detalle_pedido_id, MAX(t.fecha_hora) AS fin FROM transiciones_estado t "
                + "  WHERE t.estado_destino = 'LISTO' AND t.detalle_pedido_id IS NOT NULL "
                + "  AND t.fecha_hora >= :inicio AND t.fecha_hora < :fin GROUP BY t.detalle_pedido_id), "
                + "pares AS ("
                + "  SELECT l.detalle_pedido_id, l.fin, (SELECT MAX(t2.fecha_hora) FROM transiciones_estado t2 "
                + "    WHERE t2.detalle_pedido_id = l.detalle_pedido_id AND t2.estado_destino = 'EN_PREPARACION' "
                + "    AND t2.fecha_hora <= l.fin) AS inicio FROM listos l) "
                + "SELECT " + bucket + " AS bucket_clave, " + label + " AS bucket_etiqueta, "
                + "CAST(pl.id AS TEXT) AS elemento_clave, pl.nombre AS elemento_nombre, COUNT(*) AS volumen, "
                + "SUM(EXTRACT(EPOCH FROM (pa.fin - pa.inicio)) / 60.0) AS suma_real, "
                + "SUM(d.tiempo_estandar_minutos) AS suma_obj, "
                + "COUNT(*) FILTER (WHERE EXTRACT(EPOCH FROM (pa.fin - pa.inicio)) / 60.0 <= d.tiempo_estandar_minutos) AS cumplen "
                + "FROM pares pa JOIN detalles_pedido d ON d.id = pa.detalle_pedido_id "
                + "JOIN platos pl ON pl.id = d.plato_id JOIN pedidos p ON p.id = d.pedido_id "
                + "JOIN canales_venta c ON c.id = p.canal_id "
                + "WHERE pa.inicio IS NOT NULL AND d.estado_item <> 'ANULADO' "
                + "AND (CAST(:estacion AS BIGINT) IS NULL OR d.estacion_id = :estacion) "
                + "GROUP BY 1, 2, 3, 4";
        return jdbc.query(sql, rango(inicio, fin).addValue("estacion", estacionId), ReporteRepository::mapearContraste);
    }

    public List<ContrasteFila> contrasteDespacho(LocalDateTime inicio, LocalDateTime fin, DimensionContraste dim) {
        String bucket = bucketClaveSql(dim, "p.fecha_despacho");
        String label = bucketEtiquetaSql(dim, "p.fecha_despacho");
        String sql = "SELECT " + bucket + " AS bucket_clave, " + label + " AS bucket_etiqueta, "
                + "c.codigo AS elemento_clave, c.nombre AS elemento_nombre, COUNT(*) AS volumen, "
                + "SUM(" + MIN_DESPACHO + ") AS suma_real, "
                + "SUM(COALESCE(p.sla_objetivo_minutos, c.sla_objetivo_minutos)) AS suma_obj, "
                + "COUNT(*) FILTER (WHERE " + MIN_DESPACHO + " <= COALESCE(p.sla_objetivo_minutos, c.sla_objetivo_minutos)) AS cumplen "
                + "FROM pedidos p JOIN canales_venta c ON c.id = p.canal_id "
                + "WHERE p.estado = 'DESPACHADO' AND p.fecha_envio_cocina IS NOT NULL AND p.fecha_despacho IS NOT NULL "
                + "AND p.fecha_despacho >= :inicio AND p.fecha_despacho < :fin "
                + "GROUP BY 1, 2, 3, 4";
        return jdbc.query(sql, rango(inicio, fin), ReporteRepository::mapearContraste);
    }

    public List<ContrasteFila> contrasteFranjas(LocalDateTime inicio, LocalDateTime fin, Integer dia, DimensionContraste dim) {
        String bucket = bucketClaveSql(dim, "p.fecha_envio_cocina");
        String label = bucketEtiquetaSql(dim, "p.fecha_envio_cocina");
        String slotExpr = "CAST(CAST(EXTRACT(HOUR FROM p.fecha_envio_cocina) AS INT) * 2 "
                + "+ CAST(EXTRACT(MINUTE FROM p.fecha_envio_cocina) AS INT) / 30 AS TEXT)";
        String sql = "SELECT " + bucket + " AS bucket_clave, " + label + " AS bucket_etiqueta, "
                + slotExpr + " AS elemento_clave, " + slotExpr + " AS elemento_nombre, COUNT(*) AS volumen, "
                + "CAST(COUNT(*) AS DOUBLE PRECISION) AS suma_real, 0.0 AS suma_obj, COUNT(*) AS cumplen "
                + "FROM pedidos p JOIN canales_venta c ON c.id = p.canal_id "
                + "WHERE p.estado <> 'ANULADO' AND p.fecha_envio_cocina >= :inicio AND p.fecha_envio_cocina < :fin "
                + "AND (CAST(:dia AS INT) IS NULL OR CAST(EXTRACT(ISODOW FROM p.fecha_envio_cocina) AS INT) = :dia) "
                + "GROUP BY 1, 2, 3, 4";
        return jdbc.query(sql, rango(inicio, fin).addValue("dia", dia), ReporteRepository::mapearContraste);
    }

    public List<ContrasteFila> contrasteAnulaciones(LocalDateTime inicio, LocalDateTime fin, DimensionContraste dim) {
        String bucket = bucketClaveSql(dim, "t.fecha_hora");
        String label = bucketEtiquetaSql(dim, "t.fecha_hora");
        String sql = "SELECT " + bucket + " AS bucket_clave, " + label + " AS bucket_etiqueta, "
                + "COALESCE(d.motivo_anulacion, 'OTRO') AS elemento_clave, "
                + "COALESCE(d.motivo_anulacion, 'OTRO') AS elemento_nombre, COUNT(*) AS volumen, "
                + "CAST(COUNT(*) AS DOUBLE PRECISION) AS suma_real, "
                + "COALESCE(SUM(d.subtotal), 0)::DOUBLE PRECISION AS suma_obj, "
                + "COUNT(*) FILTER (WHERE m.id IS NOT NULL) AS cumplen "
                + "FROM detalles_pedido d JOIN pedidos p ON p.id = d.pedido_id "
                + "JOIN canales_venta c ON c.id = p.canal_id "
                + "JOIN LATERAL (SELECT tt.fecha_hora, tt.usuario_id FROM transiciones_estado tt "
                + "  WHERE tt.detalle_pedido_id = d.id AND tt.estado_destino = 'ANULADO' "
                + "  ORDER BY tt.fecha_hora DESC, tt.id DESC LIMIT 1) t ON TRUE "
                + "LEFT JOIN usuarios u ON u.id = t.usuario_id LEFT JOIN mermas m ON m.detalle_pedido_id = d.id "
                + "WHERE d.estado_item = 'ANULADO' AND t.fecha_hora >= :inicio AND t.fecha_hora < :fin "
                + "GROUP BY 1, 2, 3, 4";
        return jdbc.query(sql, rango(inicio, fin), ReporteRepository::mapearContraste);
    }

    private static ContrasteFila mapearContraste(java.sql.ResultSet rs, int rowNum) throws java.sql.SQLException {
        return new ContrasteFila(
                rs.getString("bucket_clave"), rs.getString("bucket_etiqueta"),
                rs.getString("elemento_clave"), rs.getString("elemento_nombre"),
                rs.getInt("volumen"), rs.getDouble("suma_real"),
                rs.getDouble("suma_obj"), rs.getInt("cumplen"));
    }

    /** Construye expresiones SQL estáticas seguras según la dimensión whitelisteada. */
    private static String bucketClaveSql(DimensionContraste dim, String ts) {
        return switch (dim) {
            case DIA_SEMANA -> "CAST(CAST(EXTRACT(ISODOW FROM " + ts + ") AS INT) AS TEXT)";
            case TURNO -> "CASE WHEN EXTRACT(HOUR FROM " + ts + ") < 12 THEN 'MANANA' "
                    + "WHEN EXTRACT(HOUR FROM " + ts + ") < 16 THEN 'ALMUERZO' "
                    + "WHEN EXTRACT(HOUR FROM " + ts + ") < 19 THEN 'TARDE' ELSE 'NOCHE' END";
            case CANAL -> "c.codigo";
            case EVOLUCION_DIARIA -> "TO_CHAR(" + ts + ", 'YYYY-MM-DD')";
            case RESPONSABLE -> "COALESCE(NULLIF(TRIM(m.responsable_nombre), ''), "
                    + "NULLIF(TRIM(u.nombre || ' ' || u.apellido), ''), 'Sin registro')";
        };
    }

    private static String bucketEtiquetaSql(DimensionContraste dim, String ts) {
        return switch (dim) {
            case CANAL -> "c.nombre";
            case EVOLUCION_DIARIA -> "TO_CHAR(" + ts + ", 'DD/MM')";
            default -> bucketClaveSql(dim, ts);
        };
    }

    private static MapSqlParameterSource rango(LocalDateTime inicio, LocalDateTime fin) {
        return new MapSqlParameterSource()
                .addValue("inicio", Timestamp.valueOf(inicio))
                .addValue("fin", Timestamp.valueOf(fin));
    }
}
