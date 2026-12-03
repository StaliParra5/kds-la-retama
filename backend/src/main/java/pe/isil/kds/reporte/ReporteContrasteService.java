package pe.isil.kds.reporte;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pe.isil.kds.reporte.ReporteDtos.*;
import pe.isil.kds.reporte.ReporteRepository.ContrasteFila;

import java.time.Clock;
import java.time.LocalDate;
import java.util.*;
import java.util.regex.Pattern;

/**
 * Motor analítico de contraste y macro indicadores para los 4 reportes operativos.
 * Calcula comparativas ponderadas (selección vs referencia vs objetivo) sobre buckets por día, turno, canal,
 * evolución diaria o responsable sin cargar entidades JPA en memoria.
 */
@Service
public class ReporteContrasteService {

    private static final int MAX_IDS_SELECCION = 50;
    private static final Pattern PATRON_CODIGO_SEGURO = Pattern.compile("^[A-Za-z0-9_]{1,40}$");

    private static final Map<String, String> ETIQUETA_DIA = Map.of(
            "1", "Lunes", "2", "Martes", "3", "Miércoles", "4", "Jueves",
            "5", "Viernes", "6", "Sábado", "7", "Domingo");
    private static final Map<String, String> ETIQUETA_TURNO = Map.of(
            "MANANA", "Mañana (antes 12h)",
            "ALMUERZO", "Almuerzo (12–16h)",
            "TARDE", "Tarde (16–19h)",
            "NOCHE", "Noche (19h+)");
    private static final List<String> ORDEN_DIAS = List.of("1", "2", "3", "4", "5", "6", "7");
    private static final List<String> ORDEN_TURNOS = List.of("MANANA", "ALMUERZO", "TARDE", "NOCHE");

    private final ReporteRepository repositorio;
    private final Clock reloj;

    public ReporteContrasteService(ReporteRepository repositorio, Clock reloj) {
        this.repositorio = repositorio;
        this.reloj = reloj;
    }

    /** Calcula contraste interactivo validando whitelist de reporte, dimensión e IDs. */
    @Transactional(readOnly = true)
    public ContrasteReporteDto contrastar(String tipoRuta, String desdeTexto, String hastaTexto,
                                          String dimensionTexto, String idsRaw,
                                          Long estacionId, Integer dia) {
        TipoReporteContraste tipo = TipoReporteContraste.deRuta(tipoRuta);
        DimensionContraste dimension = DimensionContraste.de(dimensionTexto);
        if (!tipo.permite(dimension)) {
            throw new IllegalArgumentException(
                    "La dimensión '" + dimension.etiqueta() + "' no aplica al reporte " + tipo.ruta() + ".");
        }
        RangoReporte r = RangoReporte.de(desdeTexto, hastaTexto, LocalDate.now(reloj));
        if (tipo == TipoReporteContraste.FRANJAS && dia != null && (dia < 1 || dia > 7)) {
            throw new IllegalArgumentException("El día de la semana debe estar entre 1 (lunes) y 7 (domingo).");
        }
        Set<String> seleccion = parsearIds(tipo, idsRaw);

        List<ContrasteFila> filas = switch (tipo) {
            case PREPARACION -> repositorio.contrastePreparacion(r.inicio(), r.fin(), estacionId, dimension);
            case DESPACHO_CANAL -> repositorio.contrasteDespacho(r.inicio(), r.fin(), dimension);
            case FRANJAS -> repositorio.contrasteFranjas(r.inicio(), r.fin(), dia, dimension);
            case ANULACIONES -> repositorio.contrasteAnulaciones(r.inicio(), r.fin(), dimension);
        };
        return calcularContraste(tipo, dimension, seleccion, filas);
    }

    /** Construye indicadores macro (día/turno más crítico) para un conjunto de filas base en memoria o BD. */
    static MacroResumen resumenMacroTiempo(int totalRegistros, double sumaReal, double sumaObjetivo, int cumplen,
                                           List<ContrasteFila> porDia, List<ContrasteFila> porTurno) {
        double promReal = totalRegistros > 0 ? redondear(sumaReal / totalRegistros) : 0;
        double promObj = totalRegistros > 0 ? redondear(sumaObjetivo / totalRegistros) : 0;
        double desviacion = promObj > 0 ? redondear((promReal - promObj) / promObj * 100.0) : 0;
        double cumplimiento = totalRegistros > 0 ? redondear(100.0 * cumplen / totalRegistros) : 0;

        String diaCritico = bucketCriticoTiempo(DimensionContraste.DIA_SEMANA, porDia);
        String turnoCritico = bucketCriticoTiempo(DimensionContraste.TURNO, porTurno);
        return new MacroResumen(cumplimiento, promReal, promObj, desviacion, totalRegistros, turnoCritico, diaCritico);
    }

    static MacroResumen resumenMacroConteo(int totalRegistros, double valorSecundarioPct, double promedioSecundario,
                                           List<ContrasteFila> porDia, List<ContrasteFila> porTurno) {
        String diaCritico = bucketCriticoConteo(DimensionContraste.DIA_SEMANA, porDia);
        String turnoCritico = bucketCriticoConteo(DimensionContraste.TURNO, porTurno);
        return new MacroResumen(redondear(valorSecundarioPct), redondear(promedioSecundario), 0, 0,
                totalRegistros, turnoCritico, diaCritico);
    }

    /** Calcula la serie comparativa completa en memoria (testeable sin BD). */
    static ContrasteReporteDto calcularContraste(TipoReporteContraste tipo, DimensionContraste dim,
                                                Set<String> seleccion, List<ContrasteFila> filas) {
        boolean modoConteo = tipo == TipoReporteContraste.FRANJAS || tipo == TipoReporteContraste.ANULACIONES;
        boolean haySeleccion = seleccion != null && !seleccion.isEmpty();

        if (filas.isEmpty()) {
            return new ContrasteReporteDto(tipo.ruta(), dim.name(), dim.etiqueta(),
                    "Sin selección", "Referencia", "Objetivo",
                    modoConteo ? "registros" : "min", true, null, List.of());
        }

        // Agrupa filas preservando el orden natural del bucket (lunes..domingo, mañana..noche o cronológico)
        Map<String, List<ContrasteFila>> porBucket = agruparBucketsOrdenados(dim, filas);
        List<String> nombresSeleccionados = haySeleccion
                ? filas.stream()
                        .filter(f -> seleccion.contains(f.elementoClave()))
                        .map(f -> nombreElemento(tipo, f))
                        .distinct()
                        .sorted()
                        .toList()
                : List.of();

        double totalRealGlobal = filas.stream().mapToDouble(ContrasteFila::sumaReal).sum();
        int totalVolGlobal = filas.stream().mapToInt(ContrasteFila::volumen).sum();
        double promedioGlobal = totalVolGlobal > 0 ? totalRealGlobal / totalVolGlobal : 0;
        double promedioConteoBucket = !porBucket.isEmpty() ? (double) totalVolGlobal / porBucket.size() : 0;

        List<PuntoContraste> series = new ArrayList<>();
        for (Map.Entry<String, List<ContrasteFila>> e : porBucket.entrySet()) {
            String clave = e.getKey();
            // En días/turnos sin actividad la lista viene vacía: se usa la clave para resolver su etiqueta fija.
            String rawEtiqueta = e.getValue().isEmpty() ? clave : e.getValue().get(0).bucketEtiqueta();
            String etiqueta = etiquetaBucket(dim, clave, rawEtiqueta);
            series.add(construirPunto(tipo, modoConteo, haySeleccion, seleccion, clave, etiqueta,
                    e.getValue(), promedioGlobal, promedioConteoBucket, totalVolGlobal));
        }

        boolean sinPuntos = series.stream().allMatch(p -> p.volumenSeleccion() == 0 && p.volumenReferencia() == 0);
        ResumenContraste resumen = construirResumen(tipo, modoConteo, series);
        String etiqSel = describirSeleccion(tipo, haySeleccion, nombresSeleccionados);
        String etiqRef = describirReferencia(tipo, haySeleccion);
        String etiqObj = describirObjetivo(tipo);
        String unidad = !modoConteo ? "min" : (tipo == TipoReporteContraste.FRANJAS ? "pedidos" : "casos");

        return new ContrasteReporteDto(tipo.ruta(), dim.name(), dim.etiqueta(),
                etiqSel, etiqRef, etiqObj, unidad, sinPuntos, resumen, series);
    }

    /** Convierte un ContrasteReporteDto en hoja Excel lista para Apache POI. */
    static TablaReporte tablaContraste(ContrasteReporteDto d) {
        // Arrays.asList admite celdas nulas cuando un día/turno no tuvo actividad, evitando NPE en List.of.
        List<List<Object>> filas = d.series().stream().map(p -> Arrays.<Object>asList(
                p.etiqueta(),
                p.valorSeleccion(),
                p.volumenSeleccion(),
                p.valorReferencia(),
                p.volumenReferencia(),
                p.valorObjetivo(),
                p.cumplimientoSeleccionPct())).toList();
        return new TablaReporte("Contraste", "contraste",
                List.of(d.etiquetaDimension(), d.etiquetaSeleccion(), "Volumen selección",
                        d.etiquetaReferencia(), "Volumen referencia", d.etiquetaObjetivo(), "% referencia"),
                filas);
    }

    private static PuntoContraste construirPunto(TipoReporteContraste tipo, boolean modoConteo, boolean haySeleccion,
                                                 Set<String> seleccion, String clave, String etiqueta,
                                                 List<ContrasteFila> filasBucket, double promedioGlobal,
                                                 double promedioConteoBucket, int totalVolGlobal) {
        int volSel = 0, cumpleSel = 0;
        double realSel = 0, objSel = 0;
        int volRef = 0;
        double realRef = 0, objRef = 0;

        for (ContrasteFila f : filasBucket) {
            boolean esSel = !haySeleccion || seleccion.contains(f.elementoClave());
            if (esSel) {
                volSel += f.volumen();
                realSel += f.sumaReal();
                objSel += f.sumaObjetivo();
                cumpleSel += f.cumplen();
            } else {
                volRef += f.volumen();
                realRef += f.sumaReal();
                objRef += f.sumaObjetivo();
            }
        }

        if (!modoConteo) {
            // Null cuando no hay actividad evita que las gráficas de líneas caigan artificialmente a 0.0 min.
            Double valSel = volSel > 0 ? Double.valueOf(redondear(realSel / volSel)) : null;
            Double valRef = null;
            if (haySeleccion) {
                if (volRef > 0) valRef = redondear(realRef / volRef);
            } else if (promedioGlobal > 0) {
                valRef = redondear(promedioGlobal);
            }
            Double valObj = null;
            if (volSel > 0) {
                valObj = redondear(objSel / volSel);
            } else if (volRef > 0) {
                valObj = redondear(objRef / volRef);
            }
            double pct = volSel > 0 ? redondear(100.0 * cumpleSel / volSel) : 0;
            return new PuntoContraste(clave, etiqueta, valSel, valRef, valObj, volSel, volRef, pct);
        }

        if (tipo == TipoReporteContraste.FRANJAS) {
            double valRef = haySeleccion ? (double) volRef : redondear(promedioConteoBucket);
            double pct = haySeleccion
                    ? ((volSel + volRef) > 0 ? redondear(100.0 * volSel / (volSel + volRef)) : 0)
                    : (totalVolGlobal > 0 ? redondear(100.0 * volSel / totalVolGlobal) : 0);
            int volRefMostrar = haySeleccion ? volRef : (int) Math.round(promedioConteoBucket);
            return new PuntoContraste(clave, etiqueta, (double) volSel, valRef, redondear(promedioConteoBucket),
                    volSel, volRefMostrar, pct);
        }
        // ANULACIONES: con selección contrasta Motivos elegidos vs Otros motivos; sin selección, Casos vs Mermas.
        double valRef = haySeleccion ? (double) volRef : (double) cumpleSel;
        double mermasMostrar = cumpleSel;
        double pctMermas = volSel > 0 ? redondear(100.0 * mermasMostrar / volSel) : 0;
        return new PuntoContraste(clave, etiqueta, (double) volSel, valRef, mermasMostrar,
                volSel, haySeleccion ? volRef : cumpleSel, pctMermas);
    }

    private static ResumenContraste construirResumen(TipoReporteContraste tipo, boolean modoConteo,
                                                     List<PuntoContraste> series) {
        List<PuntoContraste> conDatos = series.stream()
                .filter(p -> p.volumenSeleccion() > 0 && p.valorSeleccion() != null).toList();
        if (conDatos.isEmpty()) {
            return new ResumenContraste("—", 0, "—", 0, 0,
                    "Los elementos seleccionados no registran actividad en el rango elegido.");
        }
        PuntoContraste pico = Collections.max(conDatos, Comparator.comparingDouble(PuntoContraste::valorSeleccion));
        PuntoContraste valle = Collections.min(conDatos, Comparator.comparingDouble(PuntoContraste::valorSeleccion));
        double brecha = redondear(pico.valorSeleccion() - valle.valorSeleccion());

        String hallazgo;
        if (!modoConteo) {
            double objPico = pico.valorObjetivo() != null ? pico.valorObjetivo() : 0;
            double diffObj = objPico > 0 ? redondear(pico.valorSeleccion() - objPico) : 0;
            String signo = diffObj > 0 ? "+" : "";
            hallazgo = String.format(Locale.US, "%s registra el mayor tiempo (%.1f min, %s%.1f min frente al objetivo); brecha de %.1f min respecto a %s.",
                    pico.etiqueta(), pico.valorSeleccion(), signo, diffObj, brecha, valle.etiqueta());
        } else if (tipo == TipoReporteContraste.FRANJAS) {
            hallazgo = String.format(Locale.US, "%s concentra el pico de demanda (%.0f pedidos, %.1f %% de participación); diferencia de %.0f pedidos frente a %s.",
                    pico.etiqueta(), pico.valorSeleccion(), pico.cumplimientoSeleccionPct(), brecha, valle.etiqueta());
        } else {
            hallazgo = String.format(Locale.US, "%s concentra más incidencias (%.0f casos, %.1f %% fueron merma); %.0f casos más que %s.",
                    pico.etiqueta(), pico.valorSeleccion(), pico.cumplimientoSeleccionPct(), brecha, valle.etiqueta());
        }
        return new ResumenContraste(pico.etiqueta(), pico.valorSeleccion(),
                valle.etiqueta(), valle.valorSeleccion(), brecha, hallazgo);
    }

    private static Map<String, List<ContrasteFila>> agruparBucketsOrdenados(DimensionContraste dim,
                                                                            List<ContrasteFila> filas) {
        Map<String, List<ContrasteFila>> mapa = new LinkedHashMap<>();
        if (dim == DimensionContraste.DIA_SEMANA) {
            ORDEN_DIAS.forEach(d -> mapa.put(d, new ArrayList<>()));
        } else if (dim == DimensionContraste.TURNO) {
            ORDEN_TURNOS.forEach(t -> mapa.put(t, new ArrayList<>()));
        }
        List<ContrasteFila> ordenadas = dim == DimensionContraste.EVOLUCION_DIARIA
                ? filas.stream().sorted(Comparator.comparing(ContrasteFila::bucketClave)).toList()
                : filas.stream().sorted(Comparator.comparing(ContrasteFila::bucketEtiqueta)).toList();

        for (ContrasteFila f : ordenadas) {
            mapa.computeIfAbsent(f.bucketClave(), k -> new ArrayList<>()).add(f);
        }
        // En dimensiones con orden fijo (Día / Turno), conservamos los días/turnos para contrastar picos y valles
        // pero si ninguno tuvo datos ya fue manejado por filas.isEmpty(). En dinámicas (Canal/Fecha) quedan solo los presentes.
        return mapa;
    }

    private static String bucketCriticoTiempo(DimensionContraste dim, List<ContrasteFila> filas) {
        if (filas == null || filas.isEmpty()) {
            return "Sin datos";
        }
        Map<String, double[]> acum = new LinkedHashMap<>();
        for (ContrasteFila f : filas) {
            double[] a = acum.computeIfAbsent(f.bucketClave(), k -> new double[3]);
            a[0] += f.sumaReal();
            a[1] += f.sumaObjetivo();
            a[2] += f.volumen();
        }
        return acum.entrySet().stream()
                .filter(e -> e.getValue()[2] > 0)
                .max(Comparator.comparingDouble(e -> e.getValue()[0] / e.getValue()[2]))
                .map(e -> {
                    double real = redondear(e.getValue()[0] / e.getValue()[2]);
                    double obj = redondear(e.getValue()[1] / e.getValue()[2]);
                    double pct = obj > 0 ? redondear((real - obj) / obj * 100.0) : 0;
                    String nombre = dim == DimensionContraste.DIA_SEMANA
                            ? ETIQUETA_DIA.getOrDefault(e.getKey(), e.getKey())
                            : ETIQUETA_TURNO_CORTO(e.getKey());
                    String sufijo = obj > 0 ? String.format(Locale.US, "%s%.1f %%", pct > 0 ? "+" : "", pct)
                            : String.format(Locale.US, "%.1f min", real);
                    return nombre + " (" + sufijo + ")";
                }).orElse("Sin datos");
    }

    private static String bucketCriticoConteo(DimensionContraste dim, List<ContrasteFila> filas) {
        if (filas == null || filas.isEmpty()) {
            return "Sin datos";
        }
        Map<String, Integer> acum = new LinkedHashMap<>();
        for (ContrasteFila f : filas) {
            acum.merge(f.bucketClave(), f.volumen(), Integer::sum);
        }
        return acum.entrySet().stream()
                .max(Map.Entry.comparingByValue())
                .map(e -> {
                    String nombre = dim == DimensionContraste.DIA_SEMANA
                            ? ETIQUETA_DIA.getOrDefault(e.getKey(), e.getKey())
                            : ETIQUETA_TURNO_CORTO(e.getKey());
                    return nombre + " (" + e.getValue() + ")";
                }).orElse("Sin datos");
    }

    private static String ETIQUETA_TURNO_CORTO(String clave) {
        return switch (clave) {
            case "MANANA" -> "Mañana";
            case "ALMUERZO" -> "Almuerzo";
            case "TARDE" -> "Tarde";
            case "NOCHE" -> "Noche";
            default -> clave;
        };
    }

    private static String etiquetaBucket(DimensionContraste dim, String clave, String etiquetaSql) {
        return switch (dim) {
            case DIA_SEMANA -> ETIQUETA_DIA.getOrDefault(clave, clave);
            case TURNO -> ETIQUETA_TURNO.getOrDefault(clave, clave);
            default -> etiquetaSql;
        };
    }

    private static String nombreElemento(TipoReporteContraste tipo, ContrasteFila f) {
        if (tipo == TipoReporteContraste.FRANJAS) {
            try {
                return ReporteService.etiquetaFranja(Integer.parseInt(f.elementoClave()));
            } catch (NumberFormatException ignored) {
                return f.elementoClave();
            }
        }
        if (tipo == TipoReporteContraste.ANULACIONES) {
            return ReporteService.etiquetaMotivo(f.elementoClave());
        }
        return f.elementoNombre();
    }

    private static String describirSeleccion(TipoReporteContraste tipo, boolean haySeleccion, List<String> nombres) {
        if (!haySeleccion) {
            return switch (tipo) {
                case PREPARACION -> "Toda la cocina";
                case DESPACHO_CANAL -> "Todos los canales";
                case FRANJAS -> "Franjas seleccionadas";
                case ANULACIONES -> "Total de casos";
            };
        }
        if (nombres.size() == 1) {
            return nombres.get(0);
        }
        if (nombres.size() == 2) {
            return nombres.get(0) + ", " + nombres.get(1);
        }
        return nombres.size() + " seleccionados";
    }

    private static String describirReferencia(TipoReporteContraste tipo, boolean haySeleccion) {
        if (tipo == TipoReporteContraste.ANULACIONES) {
            return haySeleccion ? "Otros motivos" : "Mermas";
        }
        if (tipo == TipoReporteContraste.FRANJAS) {
            return haySeleccion ? "Otras franjas" : "Promedio por bloque";
        }
        return haySeleccion ? "Resto de cocina" : "Promedio del período";
    }

    private static String describirObjetivo(TipoReporteContraste tipo) {
        return switch (tipo) {
            case PREPARACION -> "Estándar";
            case DESPACHO_CANAL -> "Tiempo objetivo";
            case FRANJAS -> "Media de demanda";
            case ANULACIONES -> "Mermas";
        };
    }

    /** Parseo defensivo de IDs seleccionados por ruta evitando valores fuera de tipo o listas masivas. */
    static Set<String> parsearIds(TipoReporteContraste tipo, String idsRaw) {
        if (idsRaw == null || idsRaw.isBlank()) {
            return Set.of();
        }
        String[] partes = idsRaw.split(",", MAX_IDS_SELECCION + 2);
        if (partes.length > MAX_IDS_SELECCION) {
            throw new IllegalArgumentException("Puede contrastar como máximo " + MAX_IDS_SELECCION + " elementos a la vez.");
        }
        Set<String> salida = new LinkedHashSet<>();
        for (String p : partes) {
            String limpio = p.trim();
            if (limpio.isEmpty()) {
                continue;
            }
            switch (tipo) {
                case PREPARACION -> {
                    long id;
                    try {
                        id = Long.parseLong(limpio);
                    } catch (NumberFormatException e) {
                        throw new IllegalArgumentException("El código de plato seleccionado debe ser numérico.");
                    }
                    if (id <= 0) throw new IllegalArgumentException("ID de plato inválido.");
                    salida.add(Long.toString(id));
                }
                case FRANJAS -> {
                    int idx;
                    try {
                        idx = Integer.parseInt(limpio);
                    } catch (NumberFormatException e) {
                        throw new IllegalArgumentException("El índice de franja horaria debe ser numérico.");
                    }
                    if (idx < 0 || idx > 47) throw new IllegalArgumentException("Índice de franja fuera de rango (0–47).");
                    salida.add(Integer.toString(idx));
                }
                case DESPACHO_CANAL, ANULACIONES -> {
                    if (!PATRON_CODIGO_SEGURO.matcher(limpio).matches()) {
                        throw new IllegalArgumentException("Código de selección inválido.");
                    }
                    salida.add(limpio.toUpperCase(Locale.ROOT));
                }
            }
        }
        return salida;
    }

    private static double redondear(double valor) {
        return Math.round(valor * 10.0) / 10.0;
    }
}
