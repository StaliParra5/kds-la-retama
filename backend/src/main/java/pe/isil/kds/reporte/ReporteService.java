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
        List<DespachoCanalFila> filas = repositorio.despachoPorCanal(r.inicio(), r.fin());
        DespachoCanalDto base = calcularDespacho(r, filas);
        if (base.sinDatos()) {
            return base;
        }
        List<ContrasteFila> porDia = repositorio.contrasteDespacho(r.inicio(), r.fin(), DimensionContraste.DIA_SEMANA);
        List<ContrasteFila> porTurno = repositorio.contrasteDespacho(r.inicio(), r.fin(), DimensionContraste.TURNO);
        double sumaReal = filas.stream().mapToDouble(f -> f.promedioMin() * f.pedidos()).sum();
        // Usa el objetivo histórico guardado en cada pedido (porDia) para mantener coherencia con dentroSla y contraste.
        double sumaObj = porDia.stream().mapToDouble(ContrasteFila::sumaObjetivo).sum();
        int cumplen = filas.stream().mapToInt(DespachoCanalFila::dentroSla).sum();
        MacroResumen macro = ReporteContrasteService.resumenMacroTiempo(base.totalPedidos(), sumaReal, sumaObj, cumplen, porDia, porTurno);
        return new DespachoCanalDto(base.desde(), base.hasta(), false, null, base.totalPedidos(),
                base.promedioGlobalMin(), base.porcentajeSlaGlobal(), base.canales(), macro);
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
        // Lenguaje gastronómico formal en lugar de siglas técnicas ("SLA") para exportación a gerencia.
        return new TablaReporte("Despacho por canal", "despacho-por-canal",
                List.of("Canal", "Tiempo objetivo (min)", "Pedidos", "Promedio de despacho (min)", "A tiempo", "% a tiempo"), filas);
    }

    // ---------------------------------------------------------------- HU029

    @Transactional(readOnly = true)
    public PreparacionDto preparacion(String desdeTexto, String hastaTexto, Long estacionId) {
        RangoReporte r = rango(desdeTexto, hastaTexto);
        List<PreparacionFila> filas = repositorio.preparacion(r.inicio(), r.fin(), estacionId);
        PreparacionDto base = calcularPreparacion(r, filas);
        if (base.sinDatos()) {
            return base;
        }
        List<ContrasteFila> porDia = repositorio.contrastePreparacion(r.inicio(), r.fin(), estacionId, DimensionContraste.DIA_SEMANA);
        List<ContrasteFila> porTurno = repositorio.contrastePreparacion(r.inicio(), r.fin(), estacionId, DimensionContraste.TURNO);
        int totalPlatos = filas.stream().mapToInt(PreparacionFila::items).sum();
        double sumaReal = filas.stream().mapToDouble(f -> f.realMin() * f.items()).sum();
        double sumaObj = filas.stream().mapToDouble(f -> f.estandarMin() * f.items()).sum();
        int cumplen = filas.stream().mapToInt(PreparacionFila::dentroEstandar).sum();
        MacroResumen macro = ReporteContrasteService.resumenMacroTiempo(totalPlatos, sumaReal, sumaObj, cumplen, porDia, porTurno);
        return new PreparacionDto(base.desde(), base.hasta(), false, null, base.platoMasLento(),
                base.estacionMasLenta(), base.platos(), base.estaciones(), macro);
    }

    static PreparacionDto calcularPreparacion(RangoReporte r, List<PreparacionFila> filas) {
        if (filas.isEmpty()) {
            return new PreparacionDto(r.desde(), r.hasta(), true,
                    "No hay platos preparados en el rango seleccionado.", null, null, List.of(), List.of());
        }
        // Prioriza los platos con mayor porcentaje de desviación para evidenciar cuellos de botella arriba de la tabla.
        List<FilaPreparacion> platos = filas.stream().map(f -> {
            double desviacion = f.estandarMin() > 0 ? (f.realMin() - f.estandarMin()) / f.estandarMin() * 100.0 : 0;
            return new FilaPreparacion(f.platoId(), f.plato(), f.estacionId(), f.estacion(), f.items(),
                    redondear(f.realMin()), redondear(f.estandarMin()), redondear(desviacion),
                    desviacion > UMBRAL_DESVIACION_PCT, f.dentroEstandar());
        }).sorted(Comparator.comparingDouble(FilaPreparacion::desviacionPct).reversed()
                .thenComparing(Comparator.comparingDouble(FilaPreparacion::realMin).reversed())
                .thenComparing(FilaPreparacion::plato)).toList();

        Map<Long, List<PreparacionFila>> porEstacion = filas.stream()
                .collect(Collectors.groupingBy(PreparacionFila::estacionId, LinkedHashMap::new, Collectors.toList()));
        List<FilaEstacion> estaciones = porEstacion.values().stream().map(lista -> {
            int items = lista.stream().mapToInt(PreparacionFila::items).sum();
            double real = lista.stream().mapToDouble(f -> f.realMin() * f.items()).sum() / items;
            return new FilaEstacion(lista.get(0).estacionId(), lista.get(0).estacion(), items, redondear(real));
        }).sorted(Comparator.comparingDouble(FilaEstacion::realMin).reversed()
                .thenComparing(FilaEstacion::estacion)).toList();

        int totalItems = filas.stream().mapToInt(PreparacionFila::items).sum();
        double sumaReal = filas.stream().mapToDouble(f -> f.realMin() * f.items()).sum();
        double sumaObj = filas.stream().mapToDouble(f -> f.estandarMin() * f.items()).sum();
        int cumplen = filas.stream().mapToInt(PreparacionFila::dentroEstandar).sum();
        MacroResumen macroFallback = ReporteContrasteService.resumenMacroTiempo(totalItems, sumaReal, sumaObj, cumplen, List.of(), List.of());
        return new PreparacionDto(r.desde(), r.hasta(), false, null, platos.get(0), estaciones.get(0), platos, estaciones, macroFallback);
    }

    public TablaReporte tabla(PreparacionDto d) {
        List<List<Object>> filas = d.platos().stream().map(p -> List.<Object>of(
                p.plato(), p.estacion(), p.items(), p.estandarMin(), p.realMin(), p.desviacionPct(),
                p.superaEstandar() ? "Supera el estándar" : "Dentro del estándar")).toList();
        // Usa "Platos" en lugar del tecnicismo "Ítems" en los encabezados exportados.
        return new TablaReporte("Preparación", "preparacion-por-plato",
                List.of("Plato", "Estación", "Platos", "Estándar (min)", "Real promedio (min)", "Desviación (%)", "Estado"), filas);
    }

    // ---------------------------------------------------------------- HU035

    @Transactional(readOnly = true)
    public FranjasDto franjas(String desdeTexto, String hastaTexto, Integer dia) {
        if (dia != null && (dia < 1 || dia > 7)) {
            throw new IllegalArgumentException("El día de la semana debe estar entre 1 (lunes) y 7 (domingo).");
        }
        RangoReporte r = rango(desdeTexto, hastaTexto);
        FranjasDto base = calcularFranjas(r, dia, repositorio.franjas(r.inicio(), r.fin(), dia));
        if (base.sinDatos()) {
            return base;
        }
        List<ContrasteFila> porDia = repositorio.contrasteFranjas(r.inicio(), r.fin(), dia, DimensionContraste.DIA_SEMANA);
        List<ContrasteFila> porTurno = repositorio.contrasteFranjas(r.inicio(), r.fin(), dia, DimensionContraste.TURNO);
        long activas = base.franjas().stream().filter(f -> f.pedidos() > 0).count();
        double promFranja = activas > 0 ? (double) base.totalPedidos() / activas : 0;
        double pctPico = base.totalPedidos() > 0 ? (double) base.maximoPedidos() * 100.0 / base.totalPedidos() : 0;
        MacroResumen macro = ReporteContrasteService.resumenMacroConteo(base.totalPedidos(), pctPico, promFranja, porDia, porTurno);
        return new FranjasDto(base.desde(), base.hasta(), base.dia(), false, null,
                base.totalPedidos(), base.maximoPedidos(), base.franjasPico(), base.franjas(), macro);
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
        // Excluye franjas sin movimiento del Excel para evitar filas vacías redundantes manteniendo las 48 en el gráfico.
        List<List<Object>> filas = d.franjas().stream()
                .filter(f -> f.pedidos() > 0)
                .map(f -> List.<Object>of(
                        f.etiqueta(), f.pedidos(),
                        f.porCanal().stream().map(c -> c.canalNombre() + ": " + c.pedidos()).collect(Collectors.joining(", "))))
                .toList();
        return new TablaReporte("Franjas horarias", "pedidos-por-franja",
                List.of("Franja", "Pedidos", "Por canal"), filas);
    }

    // ---------------------------------------------------------------- HU036

    @Transactional(readOnly = true)
    public AnulacionesDto anulaciones(String desdeTexto, String hastaTexto) {
        RangoReporte r = rango(desdeTexto, hastaTexto);
        AnulacionesDto base = calcularAnulaciones(r, repositorio.anulaciones(r.inicio(), r.fin()));
        if (base.sinDatos()) {
            return base;
        }
        List<ContrasteFila> porDia = repositorio.contrasteAnulaciones(r.inicio(), r.fin(), DimensionContraste.DIA_SEMANA);
        List<ContrasteFila> porTurno = repositorio.contrasteAnulaciones(r.inicio(), r.fin(), DimensionContraste.TURNO);
        int totalCasos = base.totalAnulaciones() + base.totalMermas();
        double pctMerma = totalCasos > 0 ? (double) base.totalMermas() * 100.0 / totalCasos : 0;
        MacroResumen macro = ReporteContrasteService.resumenMacroConteo(totalCasos, pctMerma, base.montoMermas().doubleValue(), porDia, porTurno);
        return new AnulacionesDto(base.desde(), base.hasta(), false, null, base.totalAnulaciones(),
                base.totalMermas(), base.montoMermas(), base.porMotivo(), base.cruce(), base.detalle(), macro);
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
        // Detalle por plato: diferencia explícitamente quién solicitó la anulación y quién la autorizó.
        List<DetalleAnulacion> detalle = filas.stream().map(f -> {
            String autorizadoPor = f.merma()
                    ? (f.autorizadoPor() != null && !f.autorizadoPor().isBlank() ? f.autorizadoPor() : "No registrado")
                    : "No requirió";
            return new DetalleAnulacion(f.itemId(), f.codigoPedido(), f.plato(), f.cantidad(), f.monto(),
                    f.motivo(), etiquetaMotivo(f.motivo()), f.estadoAlAnular(), f.merma(), f.fechaHora(),
                    f.responsable(), autorizadoPor);
        }).toList();
        return new AnulacionesDto(r.desde(), r.hasta(), false, null, filas.size() - mermas, mermas, montoMermas,
                motivos, cruces, detalle);
    }

    /** Traduce los códigos internos de estado de cocina al lenguaje formal de sala/cocina para exportación. */
    private static String etiquetaEstadoPlato(String estado) {
        if (estado == null) {
            return "—";
        }
        return switch (estado) {
            case "RECIBIDO" -> "Pendiente";
            case "EN_ESPERA" -> "En espera";
            case "EN_PREPARACION" -> "En preparación";
            case "LISTO" -> "Listo";
            case "DESPACHADO" -> "Despachado";
            case "ANULADO" -> "Anulado";
            default -> estado;
        };
    }

    public TablaReporte tabla(AnulacionesDto d) {
        List<List<Object>> filas = d.detalle().stream().map(x -> List.<Object>of(
                x.fechaHora().toString().replace('T', ' '), x.codigoPedido(), x.plato(), x.cantidad(), x.motivo(),
                x.merma() ? "Merma" : "Anulación", etiquetaEstadoPlato(x.estadoAlAnular()),
                x.responsable(), x.autorizadoPor(), x.monto())).toList();
        return new TablaReporte("Anulaciones y mermas", "anulaciones-y-mermas",
                List.of("Fecha y hora", "Pedido", "Plato", "Cantidad", "Motivo", "Tipo",
                        "Estado al anular", "Solicitado por", "Autorizado por", "Monto"),
                filas);
    }
}
