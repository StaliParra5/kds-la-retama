package pe.isil.kds.reporte;

import java.time.DateTimeException;
import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * Rango de fechas de un reporte (HU028, HU029, HU035, HU036). Las fechas son AAAA-MM-DD e inclusivas; la consulta
 * usa el intervalo semiabierto [desde, hasta + 1 día). Sin fechas se toman los últimos 7 días, hoy incluido.
 */
public record RangoReporte(LocalDate desde, LocalDate hasta) {

    public static final int DIAS_MAXIMOS = 366;
    private static final int DIAS_POR_DEFECTO = 7;

    public static RangoReporte de(String desdeTexto, String hastaTexto, LocalDate hoy) {
        LocalDate hasta = parsear(hastaTexto, "hasta");
        LocalDate desde = parsear(desdeTexto, "desde");
        if (hasta == null) {
            hasta = desde != null && desde.isAfter(hoy) ? desde : hoy;
        }
        if (desde == null) {
            desde = hasta.minusDays(DIAS_POR_DEFECTO - 1);
        }
        // HU028/HU035 Esc. de rango inválido: el inicio no puede ser posterior al fin
        if (desde.isAfter(hasta)) {
            throw new IllegalArgumentException("La fecha de inicio no puede ser posterior a la fecha de fin.");
        }
        if (desde.plusDays(DIAS_MAXIMOS).isBefore(hasta)) {
            throw new IllegalArgumentException("El rango de fechas no puede superar " + DIAS_MAXIMOS + " días.");
        }
        return new RangoReporte(desde, hasta);
    }

    public LocalDateTime inicio() {
        return desde.atStartOfDay();
    }

    /** Límite superior exclusivo: el inicio del día siguiente al último día del rango. */
    public LocalDateTime fin() {
        return hasta.plusDays(1).atStartOfDay();
    }

    private static LocalDate parsear(String texto, String campo) {
        if (texto == null || texto.isBlank()) {
            return null;
        }
        try {
            return LocalDate.parse(texto.trim());
        } catch (DateTimeException e) {
            throw new IllegalArgumentException("La fecha '" + campo + "' debe tener el formato AAAA-MM-DD.");
        }
    }
}
