package pe.isil.kds.reporte;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/** Respuestas de los reportes operativos y analíticos. Cada una trae sinDatos y macro indicadores medibles. */
public final class ReporteDtos {

    private ReporteDtos() {}

    /** Indicadores macro agregados (cumplimiento real, promedio objetivo, día y turno más críticos). */
    public record MacroResumen(double cumplimientoPct, double promedioReal, double promedioObjetivo,
                               double desviacionPct, int totalRegistros, String turnoCritico, String diaCritico) {}

    // HU028
    public record FilaCanal(String canalCodigo, String canalNombre, int slaMinutos, int pedidos, double promedioMin,
                            int dentroSla, double porcentajeSla) {}

    public record DespachoCanalDto(LocalDate desde, LocalDate hasta, boolean sinDatos, String mensaje,
                                   int totalPedidos, double promedioGlobalMin, double porcentajeSlaGlobal,
                                   List<FilaCanal> canales, MacroResumen macro) {
        public DespachoCanalDto(LocalDate desde, LocalDate hasta, boolean sinDatos, String mensaje,
                                int totalPedidos, double promedioGlobalMin, double porcentajeSlaGlobal,
                                List<FilaCanal> canales) {
            this(desde, hasta, sinDatos, mensaje, totalPedidos, promedioGlobalMin, porcentajeSlaGlobal, canales, null);
        }
    }

    // HU029
    public record FilaPreparacion(long platoId, String plato, long estacionId, String estacion, int items,
                                  double realMin, double estandarMin, double desviacionPct, boolean superaEstandar,
                                  int dentroEstandar) {
        public FilaPreparacion(long platoId, String plato, long estacionId, String estacion, int items,
                               double realMin, double estandarMin, double desviacionPct, boolean superaEstandar) {
            this(platoId, plato, estacionId, estacion, items, realMin, estandarMin, desviacionPct, superaEstandar,
                    realMin <= estandarMin ? items : 0);
        }
    }

    public record FilaEstacion(long estacionId, String estacion, int items, double realMin) {}

    public record PreparacionDto(LocalDate desde, LocalDate hasta, boolean sinDatos, String mensaje,
                                 FilaPreparacion platoMasLento, FilaEstacion estacionMasLenta,
                                 List<FilaPreparacion> platos, List<FilaEstacion> estaciones, MacroResumen macro) {
        public PreparacionDto(LocalDate desde, LocalDate hasta, boolean sinDatos, String mensaje,
                              FilaPreparacion platoMasLento, FilaEstacion estacionMasLenta,
                              List<FilaPreparacion> platos, List<FilaEstacion> estaciones) {
            this(desde, hasta, sinDatos, mensaje, platoMasLento, estacionMasLenta, platos, estaciones, null);
        }
    }

    // HU035
    public record ConteoCanal(String canalCodigo, String canalNombre, int pedidos) {}

    public record Franja(int indice, String etiqueta, int pedidos, List<ConteoCanal> porCanal) {}

    public record FranjasDto(LocalDate desde, LocalDate hasta, Integer dia, boolean sinDatos, String mensaje,
                             int totalPedidos, int maximoPedidos, List<Integer> franjasPico, List<Franja> franjas,
                             MacroResumen macro) {
        public FranjasDto(LocalDate desde, LocalDate hasta, Integer dia, boolean sinDatos, String mensaje,
                          int totalPedidos, int maximoPedidos, List<Integer> franjasPico, List<Franja> franjas) {
            this(desde, hasta, dia, sinDatos, mensaje, totalPedidos, maximoPedidos, franjasPico, franjas, null);
        }
    }

    // HU036
    public record FilaMotivo(String motivoCodigo, String motivo, int anulaciones, int mermas, int total) {}

    public record FilaCruce(String motivoCodigo, String motivo, String plato, int items) {}

    public record DetalleAnulacion(long itemId, String codigoPedido, String plato, int cantidad, BigDecimal monto,
                                   String motivoCodigo, String motivo, String estadoAlAnular, boolean merma,
                                   LocalDateTime fechaHora, String responsable,
                                   // Quien autorizó la merma en cocina; "No requirió" cuando aún no iniciaba.
                                   String autorizadoPor) {}

    public record AnulacionesDto(LocalDate desde, LocalDate hasta, boolean sinDatos, String mensaje,
                                 int totalAnulaciones, int totalMermas, BigDecimal montoMermas,
                                 List<FilaMotivo> porMotivo, List<FilaCruce> cruce, List<DetalleAnulacion> detalle,
                                 MacroResumen macro) {
        public AnulacionesDto(LocalDate desde, LocalDate hasta, boolean sinDatos, String mensaje,
                              int totalAnulaciones, int totalMermas, BigDecimal montoMermas,
                              List<FilaMotivo> porMotivo, List<FilaCruce> cruce, List<DetalleAnulacion> detalle) {
            this(desde, hasta, sinDatos, mensaje, totalAnulaciones, totalMermas, montoMermas, porMotivo, cruce,
                    detalle, null);
        }
    }

    // Contraste analítico (Sprint 5)
    public record ResumenContraste(String picoEtiqueta, double picoValor, String valleEtiqueta, double valleValor,
                                   double brechaValor, String hallazgoPrincipal) {}

    public record PuntoContraste(String clave, String etiqueta, Double valorSeleccion, Double valorReferencia,
                                 Double valorObjetivo, int volumenSeleccion, int volumenReferencia,
                                 double cumplimientoSeleccionPct) {}

    public record ContrasteReporteDto(String tipo, String dimension, String etiquetaDimension,
                                      String etiquetaSeleccion, String etiquetaReferencia, String etiquetaObjetivo,
                                      String unidad, boolean sinDatos, ResumenContraste resumenEspecial,
                                      List<PuntoContraste> series) {}
}
