package pe.isil.kds.reporte;

import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import pe.isil.kds.reporte.ReporteDtos.*;
import pe.isil.kds.reporte.ReporteRepository.*;

import java.io.ByteArrayInputStream;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class ReporteServiceTest {

    private static final LocalDate HOY = LocalDate.of(2026, 12, 1);
    private static final RangoReporte RANGO = new RangoReporte(HOY.minusDays(6), HOY);

    // ---- Rango (HU028 y HU035)

    @Test
    @DisplayName("HU028 Esc. 4: Una fecha de inicio posterior a la de fin se rechaza con un mensaje claro")
    void rangoInvalido() {
        IllegalArgumentException e = assertThrows(IllegalArgumentException.class,
                () -> RangoReporte.de("2026-12-05", "2026-12-01", HOY));
        assertTrue(e.getMessage().contains("inicio"), e.getMessage());
    }

    @Test
    @DisplayName("Sin fechas se toman los últimos 7 días y el fin del rango es el inicio del día siguiente")
    void rangoPorDefecto() {
        RangoReporte r = RangoReporte.de(null, null, HOY);
        assertEquals(HOY.minusDays(6), r.desde());
        assertEquals(HOY, r.hasta());
        assertEquals(HOY.plusDays(1).atStartOfDay(), r.fin());
    }

    @Test
    @DisplayName("Un rango de más de un año o una fecha mal escrita se rechazan")
    void rangoDemasiadoLargoOMalFormato() {
        assertThrows(IllegalArgumentException.class, () -> RangoReporte.de("2024-01-01", "2026-01-01", HOY));
        assertThrows(IllegalArgumentException.class, () -> RangoReporte.de("01/12/2026", null, HOY));
    }

    // ---- HU028

    @Test
    @DisplayName("HU028 Esc. 1 y 3: Promedio de despacho y % dentro del SLA por canal")
    void despachoPorCanal() {
        DespachoCanalDto d = ReporteService.calcularDespacho(RANGO, List.of(
                new DespachoCanalFila("SALON", "Salón", 20, 10, 14.25, 8),
                new DespachoCanalFila("DELIVERY", "Delivery propio", 30, 5, 41.0, 2)));

        assertFalse(d.sinDatos());
        assertEquals(15, d.totalPedidos());
        FilaCanal salon = d.canales().get(0);
        assertEquals(14.3, salon.promedioMin());
        assertEquals(80.0, salon.porcentajeSla());
        assertEquals(40.0, d.canales().get(1).porcentajeSla());
        // Promedio global ponderado por pedidos: (14.25*10 + 41*5) / 15 = 23.2
        assertEquals(23.2, d.promedioGlobalMin());
        assertEquals(66.7, d.porcentajeSlaGlobal());
    }

    @Test
    @DisplayName("HU028 Esc. 2: Sin pedidos despachados se informa que no hay datos")
    void despachoSinDatos() {
        DespachoCanalDto d = ReporteService.calcularDespacho(RANGO, List.of());
        assertTrue(d.sinDatos());
        assertNotNull(d.mensaje());
        assertTrue(d.canales().isEmpty());
    }

    // ---- HU029

    @Test
    @DisplayName("HU029 Esc. 1, 2 y 5: El plato más lento va primero y se resalta si supera el estándar en más de 20 %")
    void preparacion() {
        PreparacionDto d = ReporteService.calcularPreparacion(RANGO, List.of(
                new PreparacionFila(1, "Lomo saltado", 1, "Plancha", 4, 15.0, 10.0),
                new PreparacionFila(2, "Causa", 2, "Fríos", 6, 6.0, 5.0),
                new PreparacionFila(3, "Ceviche", 2, "Fríos", 2, 12.0, 10.0)));

        assertEquals("Lomo saltado", d.platoMasLento().plato());
        assertTrue(d.platoMasLento().superaEstandar());
        assertEquals(50.0, d.platoMasLento().desviacionPct());
        // 20 % exacto no se resalta (la regla es "más de 20 %")
        FilaPreparacion ceviche = d.platos().stream().filter(p -> p.plato().equals("Ceviche")).findFirst().orElseThrow();
        assertFalse(ceviche.superaEstandar());
        assertEquals("Plancha", d.estacionMasLenta().estacion());
        assertNotNull(d.macro());
        // (4*15 + 6*6 + 2*12) / 12 = 120 / 12 = 10.0; (4*10 + 6*5 + 2*10) / 12 = 90 / 12 = 7.5
        assertEquals(10.0, d.macro().promedioReal());
        assertEquals(7.5, d.macro().promedioObjetivo());
        assertEquals(33.3, d.macro().desviacionPct());
    }

    @Test
    @DisplayName("HU029 Esc. 6: Sin platos preparados se informa que no hay datos")
    void preparacionSinDatos() {
        PreparacionDto d = ReporteService.calcularPreparacion(RANGO, List.of());
        assertTrue(d.sinDatos());
        assertNull(d.platoMasLento());
    }

    // ---- HU035

    @Test
    @DisplayName("HU035 Esc. 1, 3 y 5: Siempre 48 franjas de 30 min, las vacías en 0, la pico marcada y el detalle por canal")
    void franjas() {
        // franja 26 = 13:00–13:30
        FranjasDto d = ReporteService.calcularFranjas(RANGO, null, List.of(
                new FranjaFila(1, 26, "SALON", "Salón", 7),
                new FranjaFila(2, 26, "SALON", "Salón", 3),
                new FranjaFila(1, 26, "DELIVERY", "Delivery propio", 2),
                new FranjaFila(1, 40, "SALON", "Salón", 4)));

        assertEquals(48, d.franjas().size());
        assertEquals(16, d.totalPedidos());
        assertEquals(12, d.franjas().get(26).pedidos());
        assertEquals("13:00–13:30", d.franjas().get(26).etiqueta());
        assertEquals(List.of(26), d.franjasPico());
        assertEquals(0, d.franjas().get(0).pedidos());
        assertEquals("Salón", d.franjas().get(26).porCanal().get(0).canalNombre());
        assertEquals(10, d.franjas().get(26).porCanal().get(0).pedidos());
        assertEquals("23:30–00:00", d.franjas().get(47).etiqueta());
    }

    @Test
    @DisplayName("HU035: Sin pedidos se informa que no hay datos y no hay franja pico")
    void franjasSinDatos() {
        FranjasDto d = ReporteService.calcularFranjas(RANGO, 3, List.of());
        assertTrue(d.sinDatos());
        assertTrue(d.franjasPico().isEmpty());
        assertEquals(48, d.franjas().size());
    }

    // ---- HU036

    private static AnulacionFila anulacion(long id, String plato, String motivo, boolean merma) {
        return new AnulacionFila(id, "CMD-" + id, plato, 1, new BigDecimal("20.00"), motivo,
                merma ? "EN_PREPARACION" : "RECIBIDO", merma, LocalDateTime.of(2026, 12, 1, 13, 0), "Ana Mozo",
                merma ? "Administrador Sistema" : null);
    }

    @Test
    @DisplayName("HU036 Esc. 1 a 3: Motivos por frecuencia, cruce con el plato y separación entre anulación y merma")
    void anulaciones() {
        AnulacionesDto d = ReporteService.calcularAnulaciones(RANGO, List.of(
                anulacion(1, "Lomo saltado", "ERROR_DIGITACION", false),
                anulacion(2, "Lomo saltado", "ERROR_DIGITACION", false),
                anulacion(3, "Causa", "PLATO_CON_DEFECTO", true),
                anulacion(4, "Lomo saltado", "PLATO_CON_DEFECTO", true),
                anulacion(5, "Lomo saltado", "ERROR_DIGITACION", false)));

        assertEquals(3, d.totalAnulaciones());
        assertEquals(2, d.totalMermas());
        assertEquals(new BigDecimal("40.00"), d.montoMermas());
        FilaMotivo primero = d.porMotivo().get(0);
        assertEquals("Error de digitación", primero.motivo());
        assertEquals(3, primero.total());
        assertEquals(0, primero.mermas());
        FilaCruce top = d.cruce().get(0);
        assertEquals("Lomo saltado", top.plato());
        assertEquals(3, top.items());
        assertEquals(5, d.detalle().size());
        // Verifica trazabilidad de autorización: "No requirió" sin merma y nombre del administrador con merma.
        assertEquals("No requirió", d.detalle().get(0).autorizadoPor());
        assertEquals("Administrador Sistema", d.detalle().get(2).autorizadoPor());
    }

    @Test
    @DisplayName("HU036 Esc. 4: Sin anulaciones en el rango se informa que no hay datos")
    void anulacionesSinDatos() {
        AnulacionesDto d = ReporteService.calcularAnulaciones(RANGO, List.of());
        assertTrue(d.sinDatos());
        assertEquals(BigDecimal.ZERO, d.montoMermas());
    }

    // ---- Excel (Esc. 6 de HU028, HU029, HU035, HU036)

    @Test
    @DisplayName("El Excel tiene las mismas columnas y valores que la tabla de la pantalla")
    void excelCoincideConLaTabla() throws Exception {
        ReporteService servicio = new ReporteService(null, java.time.Clock.systemDefaultZone());
        DespachoCanalDto d = ReporteService.calcularDespacho(RANGO, List.of(
                new DespachoCanalFila("SALON", "Salón", 20, 10, 14.25, 8)));
        TablaReporte tabla = servicio.tabla(d);

        byte[] bytes = new ExcelReporteWriter().escribir(tabla);

        try (Workbook libro = new XSSFWorkbook(new ByteArrayInputStream(bytes))) {
            Sheet hoja = libro.getSheetAt(0);
            assertEquals(tabla.columnas().size(), hoja.getRow(0).getLastCellNum());
            assertEquals("Canal", hoja.getRow(0).getCell(0).getStringCellValue());
            assertEquals("Salón", hoja.getRow(1).getCell(0).getStringCellValue());
            assertEquals(10, hoja.getRow(1).getCell(2).getNumericCellValue());
            assertEquals(80.0, hoja.getRow(1).getCell(5).getNumericCellValue());
            assertEquals(2, hoja.getPhysicalNumberOfRows());
        }

        // Verifica que Excel de franjas omita las filas en 0 y Anulaciones incluya "Autorizado por" formalizado.
        FranjasDto franjas = ReporteService.calcularFranjas(RANGO, null, List.of(
                new FranjaFila(1, 26, "SALON", "Salón", 4)));
        TablaReporte tablaFranjas = servicio.tabla(franjas);
        assertEquals(1, tablaFranjas.filas().size());

        AnulacionesDto anulaciones = ReporteService.calcularAnulaciones(RANGO, List.of(
                anulacion(10, "Lomo saltado", "ERROR_DIGITACION", false),
                anulacion(11, "Causa", "PLATO_CON_DEFECTO", true)));
        TablaReporte tablaAnul = servicio.tabla(anulaciones);
        assertTrue(tablaAnul.columnas().contains("Solicitado por"));
        assertTrue(tablaAnul.columnas().contains("Autorizado por"));
        assertEquals("Pendiente", tablaAnul.filas().get(0).get(6));
        assertEquals("No requirió", tablaAnul.filas().get(0).get(8));
        assertEquals("En preparación", tablaAnul.filas().get(1).get(6));
        assertEquals("Administrador Sistema", tablaAnul.filas().get(1).get(8));
    }
}
