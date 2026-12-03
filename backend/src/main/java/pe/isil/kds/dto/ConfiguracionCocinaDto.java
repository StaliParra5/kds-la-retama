package pe.isil.kds.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

/**
 * Configuración de cocina (HU033 y HU024): ventana en segundos para deshacer cambios
 * e interruptor para activar o desactivar la secuenciación automática de platos.
 */
public class ConfiguracionCocinaDto {

    // Sin @NotNull para permitir actualizaciones parciales (p. ej. cambiar solo secuenciacionActiva)
    @Min(value = 5, message = "La ventana para deshacer debe ser de al menos 5 segundos")
    @Max(value = 120, message = "La ventana para deshacer no puede pasar de 120 segundos")
    private Integer ventanaRecallSegundos;

    private Boolean secuenciacionActiva;

    public ConfiguracionCocinaDto() {}

    public ConfiguracionCocinaDto(Integer ventanaRecallSegundos) {
        this.ventanaRecallSegundos = ventanaRecallSegundos;
    }

    public ConfiguracionCocinaDto(Integer ventanaRecallSegundos, Boolean secuenciacionActiva) {
        this.ventanaRecallSegundos = ventanaRecallSegundos;
        this.secuenciacionActiva = secuenciacionActiva;
    }

    public Integer getVentanaRecallSegundos() { return ventanaRecallSegundos; }
    public void setVentanaRecallSegundos(Integer ventanaRecallSegundos) { this.ventanaRecallSegundos = ventanaRecallSegundos; }

    public Boolean getSecuenciacionActiva() { return secuenciacionActiva; }
    public void setSecuenciacionActiva(Boolean secuenciacionActiva) { this.secuenciacionActiva = secuenciacionActiva; }
}
