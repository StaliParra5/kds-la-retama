package pe.isil.kds.reporte;

import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import pe.isil.kds.reporte.ReporteDtos.*;
import pe.isil.kds.reporte.ReporteRepository.ContrasteFila;

import java.io.ByteArrayInputStream;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

class ReporteContrasteServiceTest {

    @Test
    @DisplayName("Contraste por día de la semana separa platos seleccionados frente al resto de cocina y estándar")
    void contrastePreparacionPorDiaConSeleccion() {
        List<ContrasteFila> filas = List.of(
                // Lunes: Lomo Saltado (id 1) en 12 min (est 10, 1 cumple); Causa (id 2) en 6 min (est 6, 1 cumple)
                new ContrasteFila("1", "1", "1", "Lomo Saltado", 2, 24.0, 20.0, 1),
                new ContrasteFila("1", "1", "2", "Causa Limeña", 2, 12.0, 12.0, 2),
                // Sábado: Lomo Saltado sube a 18 min (0 cumplen); Causa sigue en 6 min (2 cumplen)
                new ContrasteFila("6", "6", "1", "Lomo Saltado", 2, 36.0, 20.0, 0),
                new ContrasteFila("6", "6", "2", "Causa Limeña", 2, 12.0, 12.0, 2));

        ContrasteReporteDto d = ReporteContrasteService.calcularContraste(
                TipoReporteContraste.PREPARACION, DimensionContraste.DIA_SEMANA, Set.of("1"), filas);

        assertFalse(d.sinDatos());
        assertEquals("Lomo Saltado", d.etiquetaSeleccion());
        assertEquals("Resto de cocina", d.etiquetaReferencia());
        assertEquals(7, d.series().size());

        PuntoContraste lunes = d.series().get(0);
        assertEquals("Lunes", lunes.etiqueta());
        assertEquals(12.0, lunes.valorSeleccion());
        assertEquals(6.0, lunes.valorReferencia());
        assertEquals(10.0, lunes.valorObjetivo());
        assertEquals(50.0, lunes.cumplimientoSeleccionPct());

        PuntoContraste sabado = d.series().get(5);
        assertEquals("Sábado", sabado.etiqueta());
        assertEquals(18.0, sabado.valorSeleccion());
        assertEquals(6.0, sabado.valorReferencia());
        assertEquals(0.0, sabado.cumplimientoSeleccionPct());
        // Martes sin registros no cae a 0.0: devuelve null para que el gráfico no trace falsos ceros
        assertNull(d.series().get(1).valorSeleccion());

        // Si se seleccionan todos los elementos (1 y 2), la referencia queda null en vez de 0.0 min y tablaContraste lo exporta sin NPE
        ContrasteReporteDto todoSel = ReporteContrasteService.calcularContraste(
                TipoReporteContraste.PREPARACION, DimensionContraste.DIA_SEMANA, Set.of("1", "2"), filas);
        assertNull(todoSel.series().get(0).valorReferencia());
        assertNull(ReporteContrasteService.tablaContraste(todoSel).filas().get(0).get(3));
        assertNull(ReporteContrasteService.tablaContraste(todoSel).filas().get(1).get(1));

        assertEquals("Sábado", d.resumenEspecial().picoEtiqueta());
        assertEquals(18.0, d.resumenEspecial().picoValor());
        assertEquals("Lunes", d.resumenEspecial().valleEtiqueta());
        assertEquals(6.0, d.resumenEspecial().brechaValor());
    }

    @Test
    @DisplayName("Contraste de franjas y anulaciones en modo conteo calcula participación y porcentaje de merma")
    void contrasteFranjasYAnulaciones() {
        List<ContrasteFila> franjas = List.of(
                new ContrasteFila("ALMUERZO", "ALMUERZO", "26", "26", 10, 10.0, 0.0, 10),
                new ContrasteFila("ALMUERZO", "ALMUERZO", "28", "28", 5, 5.0, 0.0, 5),
                new ContrasteFila("NOCHE", "NOCHE", "40", "40", 5, 5.0, 0.0, 5));

        ContrasteReporteDto cf = ReporteContrasteService.calcularContraste(
                TipoReporteContraste.FRANJAS, DimensionContraste.TURNO, Set.of("26"), franjas);
        PuntoContraste almuerzo = cf.series().get(1);
        assertEquals(10.0, almuerzo.valorSeleccion());
        assertEquals(5.0, almuerzo.valorReferencia());
        assertEquals(66.7, almuerzo.cumplimientoSeleccionPct());

        // Sin selección en franjas, mide participación sobre el total del período (15 de 20 = 75.0 %, nunca 100 % fijo)
        ContrasteReporteDto cfSinSel = ReporteContrasteService.calcularContraste(
                TipoReporteContraste.FRANJAS, DimensionContraste.TURNO, Set.of(), franjas);
        assertEquals(75.0, cfSinSel.series().get(1).cumplimientoSeleccionPct());

        List<ContrasteFila> anul = List.of(
                new ContrasteFila("SALON", "Salón", "PLATO_CON_DEFECTO", "PLATO_CON_DEFECTO", 4, 4.0, 80.0, 3),
                new ContrasteFila("SALON", "Salón", "ERROR_DIGITACION", "ERROR_DIGITACION", 2, 2.0, 20.0, 0));

        ContrasteReporteDto ca = ReporteContrasteService.calcularContraste(
                TipoReporteContraste.ANULACIONES, DimensionContraste.CANAL, Set.of("PLATO_CON_DEFECTO"), anul);
        assertEquals("Salón", ca.series().get(0).etiqueta());
        assertEquals(4.0, ca.series().get(0).valorSeleccion());
        assertEquals(2.0, ca.series().get(0).valorReferencia());
        assertEquals(75.0, ca.series().get(0).cumplimientoSeleccionPct());
    }

    @Test
    @DisplayName("Validación estricta rechaza dimensiones no permitidas, tipos desconocidos o IDs inválidos")
    void validacionesSeguridadWhitelist() {
        assertThrows(IllegalArgumentException.class, () -> TipoReporteContraste.deRuta("hack;drop"));
        assertThrows(IllegalArgumentException.class, () -> DimensionContraste.de("DROP_TABLE"));
        assertFalse(TipoReporteContraste.PREPARACION.permite(DimensionContraste.RESPONSABLE));
        assertTrue(TipoReporteContraste.ANULACIONES.permite(DimensionContraste.RESPONSABLE));

        IllegalArgumentException nfe = assertThrows(IllegalArgumentException.class,
                () -> ReporteContrasteService.parsearIds(TipoReporteContraste.PREPARACION, "1 OR 1=1"));
        assertTrue(nfe.getMessage().contains("numérico"));
        assertThrows(IllegalArgumentException.class,
                () -> ReporteContrasteService.parsearIds(TipoReporteContraste.FRANJAS, "48"));
        assertThrows(IllegalArgumentException.class,
                () -> ReporteContrasteService.parsearIds(TipoReporteContraste.DESPACHO_CANAL, "SALON;DROP"));
        assertEquals(Set.of("1", "3"),
                ReporteContrasteService.parsearIds(TipoReporteContraste.PREPARACION, " 1 , 3 "));
    }

    @Test
    @DisplayName("Macro resumen tiempo identifica día y turno críticos con ponderación exacta")
    void resumenMacroIdentificaDiaYTurnoCritico() {
        List<ContrasteFila> dias = List.of(
                new ContrasteFila("1", "1", "1", "Plato A", 4, 40.0, 40.0, 4),
                new ContrasteFila("6", "6", "1", "Plato A", 4, 60.0, 40.0, 0));
        List<ContrasteFila> turnos = List.of(
                new ContrasteFila("MANANA", "MANANA", "1", "Plato A", 2, 18.0, 20.0, 2),
                new ContrasteFila("ALMUERZO", "ALMUERZO", "1", "Plato A", 6, 82.0, 60.0, 2));

        MacroResumen macro = ReporteContrasteService.resumenMacroTiempo(8, 100.0, 80.0, 4, dias, turnos);
        assertEquals(50.0, macro.cumplimientoPct());
        assertEquals(12.5, macro.promedioReal());
        assertEquals(10.0, macro.promedioObjetivo());
        assertEquals(25.0, macro.desviacionPct());
        assertTrue(macro.diaCritico().startsWith("Sábado"));
        assertTrue(macro.turnoCritico().startsWith("Almuerzo"));
    }

    @Test
    @DisplayName("Excel multi-hoja exporta tabla + Contraste y neutraliza prefijos de fórmulas peligrosas")
    void excelMultiHojaYSanitizacionFormulas() throws Exception {
        assertEquals("'=CMD|'/C calc'!A0", ExcelReporteWriter.sanitizarTexto("=CMD|'/C calc'!A0"));
        assertEquals("'  =1+1", ExcelReporteWriter.sanitizarTexto("  =1+1"));
        assertEquals("'+SUM(1,2)", ExcelReporteWriter.sanitizarTexto("+SUM(1,2)"));
        assertEquals("Lomo Saltado", ExcelReporteWriter.sanitizarTexto("Lomo Saltado"));

        TablaReporte principal = new TablaReporte("Preparación", "prep",
                List.of("Plato", "Minutos"), List.of(List.of("=1+1", 12.5)));
        TablaReporte contraste = new TablaReporte("Contraste", "contraste",
                List.of("Día", "Selección"), List.of(List.of("Sábado", 16.0)));

        byte[] bytes = new ExcelReporteWriter().escribir(List.of(principal, contraste));
        try (Workbook wb = new XSSFWorkbook(new ByteArrayInputStream(bytes))) {
            assertEquals(2, wb.getNumberOfSheets());
            assertEquals("Preparación", wb.getSheetAt(0).getSheetName());
            assertEquals("Contraste", wb.getSheetAt(1).getSheetName());
            assertEquals("'=1+1", wb.getSheetAt(0).getRow(1).getCell(0).getStringCellValue());
            assertEquals("Sábado", wb.getSheetAt(1).getRow(1).getCell(0).getStringCellValue());
        }
    }
}
