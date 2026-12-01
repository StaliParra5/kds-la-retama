package pe.isil.kds.reporte;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/** Respuestas de los reportes de Sprint 4. Cada una trae sinDatos y un mensaje para mostrar cuando no hay registros. */
public final class ReporteDtos {

    private ReporteDtos() {}

    // HU028
    public record FilaCanal(String canalCodigo, String canalNombre, int slaMinutos, int pedidos, double promedioMin,
                            int dentroSla, double porcentajeSla) {}

    public record DespachoCanalDto(LocalDate desde, LocalDate hasta, boolean sinDatos, String mensaje,
                                   int totalPedidos, double promedioGlobalMin, double porcentajeSlaGlobal,
                                   List<FilaCanal> canales) {}

    // HU029
    public record FilaPreparacion(long platoId, String plato, long estacionId, String estacion, int items,
                                  double realMin, double estandarMin, double desviacionPct, boolean superaEstandar) {}

    public record FilaEstacion(long estacionId, String estacion, int items, double realMin) {}

    public record PreparacionDto(LocalDate desde, LocalDate hasta, boolean sinDatos, String mensaje,
                                 FilaPreparacion platoMasLento, FilaEstacion estacionMasLenta,
                                 List<FilaPreparacion> platos, List<FilaEstacion> estaciones) {}

    // HU035
    public record ConteoCanal(String canalCodigo, String canalNombre, int pedidos) {}

    public record Franja(int indice, String etiqueta, int pedidos, List<ConteoCanal> porCanal) {}

    public record FranjasDto(LocalDate desde, LocalDate hasta, Integer dia, boolean sinDatos, String mensaje,
                             int totalPedidos, int maximoPedidos, List<Integer> franjasPico, List<Franja> franjas) {}

    // HU036
    public record FilaMotivo(String motivoCodigo, String motivo, int anulaciones, int mermas, int total) {}

    public record FilaCruce(String motivoCodigo, String motivo, String plato, int items) {}

    public record DetalleAnulacion(long itemId, String codigoPedido, String plato, int cantidad, BigDecimal monto,
                                   String motivoCodigo, String motivo, String estadoAlAnular, boolean merma,
                                   LocalDateTime fechaHora, String responsable) {}

    public record AnulacionesDto(LocalDate desde, LocalDate hasta, boolean sinDatos, String mensaje,
                                 int totalAnulaciones, int totalMermas, BigDecimal montoMermas,
                                 List<FilaMotivo> porMotivo, List<FilaCruce> cruce, List<DetalleAnulacion> detalle) {}
}
