package pe.isil.kds.reporte;

import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Component;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.math.BigDecimal;
import java.util.List;

/** Genera el .xlsx de un reporte: una hoja con encabezado y las filas tal como se muestran en pantalla. */
@Component
public class ExcelReporteWriter {

    public static final String TIPO_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

    public byte[] escribir(TablaReporte tabla) {
        try (Workbook libro = new XSSFWorkbook(); ByteArrayOutputStream salida = new ByteArrayOutputStream()) {
            Sheet hoja = libro.createSheet(tabla.hoja());
            CellStyle negrita = libro.createCellStyle();
            Font fuente = libro.createFont();
            fuente.setBold(true);
            negrita.setFont(fuente);

            Row encabezado = hoja.createRow(0);
            for (int c = 0; c < tabla.columnas().size(); c++) {
                Cell celda = encabezado.createCell(c);
                celda.setCellValue(tabla.columnas().get(c));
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
            libro.write(salida);
            return salida.toByteArray();
        } catch (IOException e) {
            throw new UncheckedIOException("No se pudo generar el archivo Excel.", e);
        }
    }

    private static void escribirCelda(Cell celda, Object valor) {
        if (valor == null) {
            celda.setBlank();
        } else if (valor instanceof Number n) {
            celda.setCellValue(valor instanceof BigDecimal b ? b.doubleValue() : n.doubleValue());
        } else {
            celda.setCellValue(valor.toString());
        }
    }
}
