package pe.isil.kds.reporte;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import pe.isil.kds.reporte.ReporteDtos.*;

import java.time.LocalDate;
import java.util.List;

/**
 * Reportes operativos del administrador, cada uno con contraste analítico y exportación a Excel.
 * Las fechas son AAAA-MM-DD; sin ellas se toman los últimos 7 días.
 */
@Tag(name = "Reportes", description = "Reportes de despacho, preparación, franjas horarias, anulaciones y contraste")
@RestController
@RequestMapping("/api/v1/reportes")
@PreAuthorize("hasRole('ADMIN')")
public class ReporteController {

    private final ReporteService servicio;
    private final ReporteContrasteService contrasteService;
    private final ExcelReporteWriter excel;

    public ReporteController(ReporteService servicio, ReporteContrasteService contrasteService, ExcelReporteWriter excel) {
        this.servicio = servicio;
        this.contrasteService = contrasteService;
        this.excel = excel;
    }

    @Operation(summary = "Tiempo de despacho por canal y cumplimiento de tiempos objetivo")
    @GetMapping("/despacho-canal")
    public DespachoCanalDto despachoCanal(@RequestParam(required = false) String desde,
                                          @RequestParam(required = false) String hasta) {
        return servicio.despachoPorCanal(desde, hasta);
    }

    @Operation(summary = "Exportar a Excel el reporte de despacho por canal (incluye Contraste si se indica dimensión)")
    @GetMapping("/despacho-canal/exportar")
    public ResponseEntity<byte[]> exportarDespachoCanal(@RequestParam(required = false) String desde,
                                                        @RequestParam(required = false) String hasta,
                                                        @RequestParam(required = false) String dimension,
                                                        @RequestParam(required = false) String ids) {
        DespachoCanalDto d = servicio.despachoPorCanal(desde, hasta);
        return archivo("despacho-canal", servicio.tabla(d), d.desde(), d.hasta(), dimension, ids, null, null);
    }

    @Operation(summary = "Tiempo real de preparación por plato y estación frente al estándar")
    @GetMapping("/preparacion")
    public PreparacionDto preparacion(@RequestParam(required = false) String desde,
                                      @RequestParam(required = false) String hasta,
                                      @RequestParam(required = false) Long estacionId) {
        return servicio.preparacion(desde, hasta, estacionId);
    }

    @Operation(summary = "Exportar a Excel el reporte de preparación (incluye Contraste si se indica dimensión)")
    @GetMapping("/preparacion/exportar")
    public ResponseEntity<byte[]> exportarPreparacion(@RequestParam(required = false) String desde,
                                                      @RequestParam(required = false) String hasta,
                                                      @RequestParam(required = false) Long estacionId,
                                                      @RequestParam(required = false) String dimension,
                                                      @RequestParam(required = false) String ids) {
        PreparacionDto d = servicio.preparacion(desde, hasta, estacionId);
        return archivo("preparacion", servicio.tabla(d), d.desde(), d.hasta(), dimension, ids, estacionId, null);
    }

    @Operation(summary = "Pedidos por franja de 30 minutos, con filtro de día de la semana")
    @GetMapping("/franjas")
    public FranjasDto franjas(@RequestParam(required = false) String desde,
                              @RequestParam(required = false) String hasta,
                              @RequestParam(required = false) Integer dia) {
        return servicio.franjas(desde, hasta, dia);
    }

    @Operation(summary = "Exportar a Excel la distribución por franja horaria")
    @GetMapping("/franjas/exportar")
    public ResponseEntity<byte[]> exportarFranjas(@RequestParam(required = false) String desde,
                                                  @RequestParam(required = false) String hasta,
                                                  @RequestParam(required = false) Integer dia,
                                                  @RequestParam(required = false) String dimension,
                                                  @RequestParam(required = false) String ids) {
        FranjasDto d = servicio.franjas(desde, hasta, dia);
        return archivo("franjas", servicio.tabla(d), d.desde(), d.hasta(), dimension, ids, null, dia);
    }

    @Operation(summary = "Anulaciones y mermas por motivo y plato")
    @GetMapping("/anulaciones")
    public AnulacionesDto anulaciones(@RequestParam(required = false) String desde,
                                      @RequestParam(required = false) String hasta) {
        return servicio.anulaciones(desde, hasta);
    }

    @Operation(summary = "Exportar a Excel el reporte de anulaciones y mermas")
    @GetMapping("/anulaciones/exportar")
    public ResponseEntity<byte[]> exportarAnulaciones(@RequestParam(required = false) String desde,
                                                      @RequestParam(required = false) String hasta,
                                                      @RequestParam(required = false) String dimension,
                                                      @RequestParam(required = false) String ids) {
        AnulacionesDto d = servicio.anulaciones(desde, hasta);
        return archivo("anulaciones", servicio.tabla(d), d.desde(), d.hasta(), dimension, ids, null, null);
    }

    @Operation(summary = "Contraste analítico de los elementos seleccionados frente a día, turno, canal o fecha")
    @GetMapping("/{tipo}/contraste")
    public ContrasteReporteDto contraste(@PathVariable String tipo,
                                         @RequestParam(required = false) String desde,
                                         @RequestParam(required = false) String hasta,
                                         @RequestParam(required = false) String dimension,
                                         @RequestParam(required = false) String ids,
                                         @RequestParam(required = false) Long estacionId,
                                         @RequestParam(required = false) Integer dia) {
        return contrasteService.contrastar(tipo, desde, hasta, dimension, ids, estacionId, dia);
    }

    private ResponseEntity<byte[]> archivo(String tipoRuta, TablaReporte tabla, LocalDate desde, LocalDate hasta,
                                           String dimension, String ids, Long estacionId, Integer dia) {
        String nombre = tabla.archivo() + "_" + desde + "_" + hasta + ".xlsx";
        List<TablaReporte> hojas;
        if (dimension != null && !dimension.isBlank()) {
            ContrasteReporteDto contraste = contrasteService.contrastar(
                    tipoRuta, desde.toString(), hasta.toString(), dimension, ids, estacionId, dia);
            hojas = contraste.sinDatos()
                    ? List.of(tabla)
                    : List.of(tabla, ReporteContrasteService.tablaContraste(contraste));
        } else {
            hojas = List.of(tabla);
        }
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(nombre).build().toString())
                .contentType(MediaType.parseMediaType(ExcelReporteWriter.TIPO_XLSX))
                .body(excel.escribir(hojas));
    }
}
