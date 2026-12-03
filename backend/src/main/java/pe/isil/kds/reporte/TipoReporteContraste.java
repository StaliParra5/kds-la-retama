package pe.isil.kds.reporte;

import java.util.Locale;
import java.util.Set;

/**
 * Tipos de reporte habilitados para el contraste analítico y sus dimensiones permitidas.
 */
public enum TipoReporteContraste {
    PREPARACION("preparacion", Set.of(
            DimensionContraste.DIA_SEMANA,
            DimensionContraste.TURNO,
            DimensionContraste.CANAL,
            DimensionContraste.EVOLUCION_DIARIA)),
    DESPACHO_CANAL("despacho-canal", Set.of(
            DimensionContraste.DIA_SEMANA,
            DimensionContraste.TURNO,
            DimensionContraste.EVOLUCION_DIARIA)),
    FRANJAS("franjas", Set.of(
            DimensionContraste.DIA_SEMANA,
            DimensionContraste.CANAL,
            DimensionContraste.EVOLUCION_DIARIA)),
    ANULACIONES("anulaciones", Set.of(
            DimensionContraste.DIA_SEMANA,
            DimensionContraste.TURNO,
            DimensionContraste.CANAL,
            DimensionContraste.RESPONSABLE,
            DimensionContraste.EVOLUCION_DIARIA));

    private final String ruta;
    private final Set<DimensionContraste> dimensionesPermitidas;

    TipoReporteContraste(String ruta, Set<DimensionContraste> dimensionesPermitidas) {
        this.ruta = ruta;
        this.dimensionesPermitidas = dimensionesPermitidas;
    }

    public String ruta() {
        return ruta;
    }

    public boolean permite(DimensionContraste dimension) {
        return dimensionesPermitidas.contains(dimension);
    }

    public static TipoReporteContraste deRuta(String ruta) {
        if (ruta == null || ruta.isBlank()) {
            throw new IllegalArgumentException("El tipo de reporte es obligatorio.");
        }
        String normalizado = ruta.trim().toLowerCase(Locale.ROOT);
        for (TipoReporteContraste t : values()) {
            if (t.ruta.equals(normalizado)) {
                return t;
            }
        }
        throw new IllegalArgumentException("Tipo de reporte no reconocido: '" + ruta + "'.");
    }
}
