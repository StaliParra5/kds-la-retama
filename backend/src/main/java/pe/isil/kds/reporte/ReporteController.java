package pe.isil.kds.reporte;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import pe.isil.kds.reporte.ReporteDtos.*;

import java.time.LocalDate;

/**
 * Reportes del administrador (HU028, HU029, HU035, HU036), cada uno con su exportación a Excel.
 * Las fechas son AAAA-MM-DD; sin ellas se toman los últimos 7 días.
 */
@Tag(name = "Reportes", description = "Reportes de despacho, preparación, franjas horarias y anulaciones")
@RestController
@RequestMapping("/api/v1/reportes")
@PreAuthorize("hasRole('ADMIN')")
public class ReporteController {

    private final ReporteService servicio;
    private final ExcelReporteWriter excel;

    public ReporteController(ReporteService servicio, ExcelReporteWriter excel) {
        this.servicio = servicio;
        this.excel = excel;
    }

    @Operation(summary = "Tiempo de despacho por canal y % dentro del SLA (HU028)")
    @GetMapping("/despacho-canal")
    public DespachoCanalDto despachoCanal(@RequestParam(required = false) String desde,
                                          @RequestParam(required = false) String hasta) {
        return servicio.despachoPorCanal(desde, hasta);
    }

    @Operation(summary = "Exportar a Excel el reporte de despacho por canal (HU028)")
    @GetMapping("/despacho-canal/exportar")
    public ResponseEntity<byte[]> exportarDespachoCanal(@RequestParam(required = false) String desde,
                                                        @RequestParam(required = false) String hasta) {
        DespachoCanalDto d = servicio.despachoPorCanal(desde, hasta);
        return archivo(servicio.tabla(d), d.desde(), d.hasta());
    }

    @Operation(summary = "Tiempo real de preparación por plato y estación frente al estándar (HU029)")
    @GetMapping("/preparacion")
    public PreparacionDto preparacion(@RequestParam(required = false) String desde,
                                      @RequestParam(required = false) String hasta,
                                      @RequestParam(required = false) Long estacionId) {
        return servicio.preparacion(desde, hasta, estacionId);
    }

    @Operation(summary = "Exportar a Excel el reporte de preparación (HU029)")
    @GetMapping("/preparacion/exportar")
    public ResponseEntity<byte[]> exportarPreparacion(@RequestParam(required = false) String desde,
                                                      @RequestParam(required = false) String hasta,
                                                      @RequestParam(required = false) Long estacionId) {
        PreparacionDto d = servicio.preparacion(desde, hasta, estacionId);
        return archivo(servicio.tabla(d), d.desde(), d.hasta());
    }

    @Operation(summary = "Pedidos por franja de 30 minutos, con filtro de día de la semana (HU035)")
    @GetMapping("/franjas")
    public FranjasDto franjas(@RequestParam(required = false) String desde,
                              @RequestParam(required = false) String hasta,
                              @RequestParam(required = false) Integer dia) {
        return servicio.franjas(desde, hasta, dia);
    }

    @Operation(summary = "Exportar a Excel la distribución por franja horaria (HU035)")
    @GetMapping("/franjas/exportar")
    public ResponseEntity<byte[]> exportarFranjas(@RequestParam(required = false) String desde,
                                                  @RequestParam(required = false) String hasta,
                                                  @RequestParam(required = false) Integer dia) {
        FranjasDto d = servicio.franjas(desde, hasta, dia);
        return archivo(servicio.tabla(d), d.desde(), d.hasta());
    }

    @Operation(summary = "Anulaciones y mermas por motivo y plato (HU036)")
    @GetMapping("/anulaciones")
    public AnulacionesDto anulaciones(@RequestParam(required = false) String desde,
                                      @RequestParam(required = false) String hasta) {
        return servicio.anulaciones(desde, hasta);
    }

    @Operation(summary = "Exportar a Excel el reporte de anulaciones y mermas (HU036)")
    @GetMapping("/anulaciones/exportar")
    public ResponseEntity<byte[]> exportarAnulaciones(@RequestParam(required = false) String desde,
                                                      @RequestParam(required = false) String hasta) {
        AnulacionesDto d = servicio.anulaciones(desde, hasta);
        return archivo(servicio.tabla(d), d.desde(), d.hasta());
    }

    private ResponseEntity<byte[]> archivo(TablaReporte tabla, LocalDate desde, LocalDate hasta) {
        String nombre = tabla.archivo() + "_" + desde + "_" + hasta + ".xlsx";
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(nombre).build().toString())
                .contentType(MediaType.parseMediaType(ExcelReporteWriter.TIPO_XLSX))
                .body(excel.escribir(tabla));
    }
}
