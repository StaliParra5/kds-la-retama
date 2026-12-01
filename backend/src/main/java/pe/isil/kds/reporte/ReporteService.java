package pe.isil.kds.reporte;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pe.isil.kds.model.MotivoAnulacion;
import pe.isil.kds.reporte.ReporteDtos.*;
import pe.isil.kds.reporte.ReporteRepository.*;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Reportes del Sprint 4: despacho por canal (HU028), preparación por plato y estación (HU029), distribución por
 * franja horaria (HU035) y anulaciones y mermas (HU036). Las consultas agregadas están en ReporteRepository; aquí
 * van los cálculos, que se prueban sin base de datos.
 *
 * - El rango es AAAA-MM-DD inclusivo, máximo un año; inicio posterior al fin se rechaza (RangoReporte).
 * - Sin registros en el rango, la respuesta lleva sinDatos y un mensaje en lugar de una tabla vacía.
 * - Los reportes no incluyen datos del cliente.
 */
@Service
public class ReporteService {

    // HU029 Esc. 5: un plato se resalta cuando su tiempo real supera al estándar en más de este porcentaje
    public static final double UMBRAL_DESVIACION_PCT = 20.0;
    static final int MINUTOS_FRANJA = 30;

    private final ReporteRepository repositorio;
    private final Clock reloj;

    public ReporteService(ReporteRepository repositorio, Clock reloj) {
        this.repositorio = repositorio;
        this.reloj = reloj;
    }

    private RangoReporte rango(String desde, String hasta) {
        return RangoReporte.de(desde, hasta, LocalDate.now(reloj));
    }

    private static double redondear(double valor) {
        return Math.round(valor * 10.0) / 10.0;
    }

    // ---------------------------------------------------------------- HU028

    @Transactional(readOnly = true)
    public DespachoCanalDto despachoPorCanal(String desdeTexto, String hastaTexto) {
        RangoReporte r = rango(desdeTexto, hastaTexto);
        return calcularDespacho(r, repositorio.despachoPorCanal(r.inicio(), r.fin()));
    }

    static DespachoCanalDto calcularDespacho(RangoReporte r, List<DespachoCanalFila> filas) {
        if (filas.isEmpty()) {
            return new DespachoCanalDto(r.desde(), r.hasta(), true,
                    "No hay pedidos despachados en el rango seleccionado.", 0, 0, 0, List.of());
        }
        List<FilaCanal> canales = filas.stream().map(f -> new FilaCanal(
                f.codigo(), f.nombre(), f.slaMinutos(), f.pedidos(), redondear(f.promedioMin()), f.dentroSla(),
                redondear(100.0 * f.dentroSla() / f.pedidos()))).toList();
        int total = filas.stream().mapToInt(DespachoCanalFila::pedidos).sum();
        int dentro = filas.stream().mapToInt(DespachoCanalFila::dentroSla).sum();
        double promedio = filas.stream().mapToDouble(f -> f.promedioMin() * f.pedidos()).sum() / total;
        return new DespachoCanalDto(r.desde(), r.hasta(), false, null, total, redondear(promedio),
                redondear(100.0 * dentro / total), canales);
    }

    public TablaReporte tabla(DespachoCanalDto d) {
        List<List<Object>> filas = d.canales().stream().map(c -> List.<Object>of(
                c.canalNombre(), c.slaMinutos(), c.pedidos(), c.promedioMin(), c.dentroSla(), c.porcentajeSla())).toList();
        return new TablaReporte("Despacho por canal", "despacho-por-canal",
                List.of("Canal", "SLA (min)", "Pedidos", "Promedio de despacho (min)", "Dentro del SLA", "% dentro del SLA"), filas);
    }

    // ---------------------------------------------------------------- HU029

    @Transactional(readOnly = true)
    public PreparacionDto preparacion(String desdeTexto, String hastaTexto, Long estacionId) {
        RangoReporte r = rango(desdeTexto, hastaTexto);
        return calcularPreparacion(r, repositorio.preparacion(r.inicio(), r.fin(), estacionId));
    }

    static PreparacionDto calcularPreparacion(RangoReporte r, List<PreparacionFila> filas) {
        if (filas.isEmpty()) {
            return new PreparacionDto(r.desde(), r.hasta(), true,
                    "No hay platos preparados en el rango seleccionado.", null, null, List.of(), List.of());
        }
        // Más lento primero: el mayor tiempo real encabeza la tabla (Esc. 1)
        List<FilaPreparacion> platos = filas.stream().map(f -> {
            double desviacion = f.estandarMin() > 0 ? (f.realMin() - f.estandarMin()) / f.estandarMin() * 100.0 : 0;
            return new FilaPreparacion(f.platoId(), f.plato(), f.estacionId(), f.estacion(), f.items(),
                    redondear(f.realMin()), redondear(f.estandarMin()), redondear(desviacion),
                    desviacion > UMBRAL_DESVIACION_PCT);
        }).sorted(Comparator.comparingDouble(FilaPreparacion::realMin).reversed()
                .thenComparing(FilaPreparacion::plato)).toList();

        Map<Long, List<PreparacionFila>> porEstacion = filas.stream()
                .collect(Collectors.groupingBy(PreparacionFila::estacionId, LinkedHashMap::new, Collectors.toList()));
        List<FilaEstacion> estaciones = porEstacion.values().stream().map(lista -> {
            int items = lista.stream().mapToInt(PreparacionFila::items).sum();
            double real = lista.stream().mapToDouble(f -> f.realMin() * f.items()).sum() / items;
            return new FilaEstacion(lista.get(0).estacionId(), lista.get(0).estacion(), items, redondear(real));
        }).sorted(Comparator.comparingDouble(FilaEstacion::realMin).reversed()
                .thenComparing(FilaEstacion::estacion)).toList();

        return new PreparacionDto(r.desde(), r.hasta(), false, null, platos.get(0), estaciones.get(0), platos, estaciones);
    }

    public TablaReporte tabla(PreparacionDto d) {
        List<List<Object>> filas = d.platos().stream().map(p -> List.<Object>of(
                p.plato(), p.estacion(), p.items(), p.estandarMin(), p.realMin(), p.desviacionPct(),
                p.superaEstandar() ? "Supera el estándar" : "Dentro del estándar")).toList();
        return new TablaReporte("Preparación", "preparacion-por-plato",
                List.of("Plato", "Estación", "Ítems", "Estándar (min)", "Real promedio (min)", "Desviación (%)", "Estado"), filas);
    }

    // ---------------------------------------------------------------- HU035

    @Transactional(readOnly = true)
    public FranjasDto franjas(String desdeTexto, String hastaTexto, Integer dia) {
        if (dia != null && (dia < 1 || dia > 7)) {
            throw new IllegalArgumentException("El día de la semana debe estar entre 1 (lunes) y 7 (domingo).");
        }
        RangoReporte r = rango(desdeTexto, hastaTexto);
        return calcularFranjas(r, dia, repositorio.franjas(r.inicio(), r.fin(), dia));
    }

    static String etiquetaFranja(int indice) {
        int inicio = indice * MINUTOS_FRANJA;
        int fin = inicio + MINUTOS_FRANJA;
        return String.format("%02d:%02d–%02d:%02d", inicio / 60, inicio % 60, (fin / 60) % 24, fin % 60);
    }

    static FranjasDto calcularFranjas(RangoReporte r, Integer dia, List<FranjaFila> filas) {
        // Esc. 5: las 48 franjas del día aparecen siempre, con 0 cuando no hubo pedidos
        int[] totales = new int[48];
        List<Map<String, ConteoCanal>> canales = new ArrayList<>();
        for (int i = 0; i < 48; i++) {
            canales.add(new LinkedHashMap<>());
        }
        for (FranjaFila f : filas) {
            totales[f.franja()] += f.pedidos();
            canales.get(f.franja()).merge(f.canalCodigo(), new ConteoCanal(f.canalCodigo(), f.canalNombre(), f.pedidos()),
                    (a, b) -> new ConteoCanal(a.canalCodigo(), a.canalNombre(), a.pedidos() + b.pedidos()));
        }
        int maximo = Arrays.stream(totales).max().orElse(0);
        List<Franja> franjas = new ArrayList<>();
        List<Integer> pico = new ArrayList<>();
        for (int i = 0; i < 48; i++) {
            List<ConteoCanal> porCanal = canales.get(i).values().stream()
                    .sorted(Comparator.comparingInt(ConteoCanal::pedidos).reversed().thenComparing(ConteoCanal::canalNombre)).toList();
            franjas.add(new Franja(i, etiquetaFranja(i), totales[i], porCanal));
            if (maximo > 0 && totales[i] == maximo) {
                pico.add(i);
            }
        }
        int total = Arrays.stream(totales).sum();
        boolean sinDatos = total == 0;
        return new FranjasDto(r.desde(), r.hasta(), dia, sinDatos,
                sinDatos ? "No hay pedidos en el rango seleccionado." : null, total, maximo, pico, franjas);
    }

    public TablaReporte tabla(FranjasDto d) {
        List<List<Object>> filas = d.franjas().stream().map(f -> List.<Object>of(
                f.etiqueta(), f.pedidos(),
                f.porCanal().stream().map(c -> c.canalNombre() + ": " + c.pedidos()).collect(Collectors.joining(", ")))).toList();
        return new TablaReporte("Franjas horarias", "pedidos-por-franja",
                List.of("Franja", "Pedidos", "Por canal"), filas);
    }

    // ---------------------------------------------------------------- HU036

    @Transactional(readOnly = true)
    public AnulacionesDto anulaciones(String desdeTexto, String hastaTexto) {
        RangoReporte r = rango(desdeTexto, hastaTexto);
        return calcularAnulaciones(r, repositorio.anulaciones(r.inicio(), r.fin()));
    }

    static String etiquetaMotivo(String codigo) {
        try {
            return MotivoAnulacion.valueOf(codigo).etiqueta();
        } catch (IllegalArgumentException e) {
            return MotivoAnulacion.OTRO.etiqueta();
        }
    }

    static AnulacionesDto calcularAnulaciones(RangoReporte r, List<AnulacionFila> filas) {
        if (filas.isEmpty()) {
            return new AnulacionesDto(r.desde(), r.hasta(), true,
                    "No hay anulaciones ni mermas en el rango seleccionado.", 0, 0, BigDecimal.ZERO,
                    List.of(), List.of(), List.of());
        }
        // Esc. 3: merma es un ítem que cocina ya había iniciado; anulación, uno sin iniciar
        Map<String, int[]> porMotivo = new LinkedHashMap<>();
        Map<String, Integer> cruce = new LinkedHashMap<>();
        BigDecimal montoMermas = BigDecimal.ZERO;
        int mermas = 0;
        for (AnulacionFila f : filas) {
            int[] c = porMotivo.computeIfAbsent(f.motivo(), k -> new int[2]);
            c[f.merma() ? 1 : 0]++;
            cruce.merge(f.motivo() + "|" + f.plato(), 1, Integer::sum);
            if (f.merma()) {
                mermas++;
                montoMermas = montoMermas.add(f.monto());
            }
        }
        // Esc. 2: los motivos más frecuentes primero
        List<FilaMotivo> motivos = porMotivo.entrySet().stream()
                .map(e -> new FilaMotivo(e.getKey(), etiquetaMotivo(e.getKey()), e.getValue()[0], e.getValue()[1],
                        e.getValue()[0] + e.getValue()[1]))
                .sorted(Comparator.comparingInt(FilaMotivo::total).reversed().thenComparing(FilaMotivo::motivo)).toList();
        // Esc. 1: cruce motivo y plato, el más frecuente primero
        List<FilaCruce> cruces = cruce.entrySet().stream().map(e -> {
            String[] partes = e.getKey().split("\\|", 2);
            return new FilaCruce(partes[0], etiquetaMotivo(partes[0]), partes[1], e.getValue());
        }).sorted(Comparator.comparingInt(FilaCruce::items).reversed().thenComparing(FilaCruce::motivo)
                .thenComparing(FilaCruce::plato)).toList();
        // Esc. 5: detalle por ítem (plato, responsable, estado del ítem y hora)
        List<DetalleAnulacion> detalle = filas.stream().map(f -> new DetalleAnulacion(f.itemId(), f.codigoPedido(),
                f.plato(), f.cantidad(), f.monto(), f.motivo(), etiquetaMotivo(f.motivo()), f.estadoAlAnular(), f.merma(),
                f.fechaHora(), f.responsable())).toList();
        return new AnulacionesDto(r.desde(), r.hasta(), false, null, filas.size() - mermas, mermas, montoMermas,
                motivos, cruces, detalle);
    }

    public TablaReporte tabla(AnulacionesDto d) {
        List<List<Object>> filas = d.detalle().stream().map(x -> List.<Object>of(
                x.fechaHora().toString().replace('T', ' '), x.codigoPedido(), x.plato(), x.cantidad(), x.motivo(),
                x.merma() ? "Merma" : "Anulación", x.estadoAlAnular(), x.responsable(), x.monto())).toList();
        return new TablaReporte("Anulaciones y mermas", "anulaciones-y-mermas",
                List.of("Fecha y hora", "Pedido", "Plato", "Cantidad", "Motivo", "Tipo", "Estado al anular", "Responsable", "Monto"), filas);
    }
}
