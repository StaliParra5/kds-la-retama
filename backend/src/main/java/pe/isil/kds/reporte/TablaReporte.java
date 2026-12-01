package pe.isil.kds.reporte;

import java.util.List;

/** Tabla de un reporte: la misma que se ve en pantalla se escribe en el Excel (columnas y valores idénticos). */
public record TablaReporte(String hoja, String archivo, List<String> columnas, List<List<Object>> filas) {}
