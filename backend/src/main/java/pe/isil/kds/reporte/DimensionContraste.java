package pe.isil.kds.reporte;

import java.util.Locale;

/**
 * Dimensiones válidas de contraste analítico para evaluar métricas de cocina y servicio frente a días, turnos,
 * canales, evolución diaria o responsables. Whitelist estricta para prevenir inyección SQL en agrupaciones dinámicas.
 */
public enum DimensionContraste {
    DIA_SEMANA("Día de la semana"),
    TURNO("Turno horario"),
    CANAL("Canal de venta"),
    EVOLUCION_DIARIA("Evolución diaria"),
    RESPONSABLE("Responsable");

    private final String etiqueta;

    DimensionContraste(String etiqueta) {
        this.etiqueta = etiqueta;
    }

    public String etiqueta() {
        return etiqueta;
    }

    /** Convierte el parámetro de consulta validando contra valores permitidos. */
    public static DimensionContraste de(String raw) {
        if (raw == null || raw.isBlank()) {
            return DIA_SEMANA;
        }
        try {
            return DimensionContraste.valueOf(raw.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Dimensión de contraste no válida: '" + raw + "'.");
        }
    }
}
