package pe.isil.kds.reporte;

import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Component;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.math.BigDecimal;
import java.util.List;

/** Genera el .xlsx de un reporte con soporte multi-hoja y mitigación de inyección de fórmulas Excel. */
@Component
public class ExcelReporteWriter {

    public static final String TIPO_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

    public byte[] escribir(TablaReporte tabla) {
        return escribir(List.of(tabla));
    }

    /** Genera un libro Excel con una o más hojas (e.g. tabla principal + hoja de contraste). */
    public byte[] escribir(List<TablaReporte> tablas) {
        if (tablas == null || tablas.isEmpty()) {
            throw new IllegalArgumentException("Se requiere al menos una tabla para exportar a Excel.");
        }
        try (Workbook libro = new XSSFWorkbook(); ByteArrayOutputStream salida = new ByteArrayOutputStream()) {
            CellStyle negrita = libro.createCellStyle();
            Font fuente = libro.createFont();
            fuente.setBold(true);
            negrita.setFont(fuente);

            for (TablaReporte tabla : tablas) {
                escribirHoja(libro, negrita, tabla);
            }
            libro.write(salida);
            return salida.toByteArray();
        } catch (IOException e) {
            throw new UncheckedIOException("No se pudo generar el archivo Excel.", e);
        }
    }

    private static void escribirHoja(Workbook libro, CellStyle negrita, TablaReporte tabla) {
        Sheet hoja = libro.createSheet(tabla.hoja());
        Row encabezado = hoja.createRow(0);
        for (int c = 0; c < tabla.columnas().size(); c++) {
            Cell celda = encabezado.createCell(c);
            celda.setCellValue(sanitizarTexto(tabla.columnas().get(c)));
            celda.setCellStyle(negrita);
        }
        int fila = 1;
        for (List<Object> valores : tabla.filas()) {
            Row row = hoja.createRow(fila++);
            for (int c = 0; c < valores.size(); c++) {
                escribirCelda(row.createCell(c), valores.get(c));
            }
        }
        for (int c = 0; c < tabla.columnas().size(); c++) {
            hoja.autoSizeColumn(c);
        }
    }

    private static void escribirCelda(Cell celda, Object valor) {
        if (valor == null) {
            celda.setBlank();
        } else if (valor instanceof Number n) {
            celda.setCellValue(valor instanceof BigDecimal b ? b.doubleValue() : n.doubleValue());
        } else {
            celda.setCellValue(sanitizarTexto(valor.toString()));
        }
    }

    /** Neutraliza prefijos de fórmulas (=, +, -, @, TAB, CR, LF o precedidos de espacios) para evitar Excel Injection. */
    static String sanitizarTexto(String texto) {
        if (texto == null || texto.isEmpty()) {
            return "";
        }
        char primero = texto.charAt(0);
        if (primero == '=' || primero == '+' || primero == '-' || primero == '@'
                || primero == '\t' || primero == '\r' || primero == '\n') {
            return "'" + texto;
        }
        String sinEspaciosIniciales = texto.stripLeading();
        if (!sinEspaciosIniciales.isEmpty()) {
            char primerVisible = sinEspaciosIniciales.charAt(0);
            if (primerVisible == '=' || primerVisible == '+' || primerVisible == '-' || primerVisible == '@') {
                return "'" + texto;
            }
        }
        return texto;
    }
}
