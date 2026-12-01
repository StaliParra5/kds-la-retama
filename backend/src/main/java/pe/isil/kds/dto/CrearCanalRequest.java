package pe.isil.kds.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Alta de un canal de venta (HU050). Las reglas que dependen de otros canales (nombre y código únicos, color
 * distinguible) se validan en el servicio.
 */
public class CrearCanalRequest {

    @NotBlank(message = "El nombre es obligatorio")
    @Size(max = 60, message = "El nombre admite hasta 60 caracteres")
    private String nombre;

    // Letras, números y guion bajo; se guarda en mayúsculas (SALON, PARA_LLEVAR, RAPPI...)
    @NotBlank(message = "El código es obligatorio")
    @Pattern(regexp = "^[A-Za-z0-9_]{2,30}$", message = "El código admite de 2 a 30 letras, números o guion bajo")
    private String codigo;

    // HU050 Esc. 2: el SLA es obligatorio
    @NotNull(message = "El SLA objetivo es obligatorio")
    @Min(value = 1, message = "El SLA objetivo debe ser mayor a 0 minutos")
    @Max(value = 180, message = "El SLA objetivo no puede superar 180 minutos")
    private Integer slaObjetivoMinutos;

    // HU050 Esc. 2 / HU025: el umbral ámbar también es obligatorio
    @NotNull(message = "El umbral ámbar es obligatorio")
    @Min(value = 1, message = "El umbral ámbar debe estar entre 1 % y 99 % del SLA")
    @Max(value = 99, message = "El umbral ámbar debe estar entre 1 % y 99 % del SLA")
    private Integer umbralAmbarPorcentaje;

    @NotBlank(message = "El color es obligatorio")
    @Pattern(regexp = "^#[0-9a-fA-F]{6}$", message = "El color debe tener el formato #RRGGBB")
    private String color;

    @NotBlank(message = "El ícono es obligatorio")
    @Pattern(regexp = "^[a-z0-9_]{1,40}$", message = "El ícono no es válido")
    private String icono;

    // HU050 Esc. 5: agregador (como Rappi), con pedidos por integración y número de orden
    private Boolean externo = false;

    public CrearCanalRequest() {}

    public String getNombre() { return nombre; }
    public void setNombre(String nombre) { this.nombre = nombre; }

    public String getCodigo() { return codigo; }
    public void setCodigo(String codigo) { this.codigo = codigo; }

    public Integer getSlaObjetivoMinutos() { return slaObjetivoMinutos; }
    public void setSlaObjetivoMinutos(Integer slaObjetivoMinutos) { this.slaObjetivoMinutos = slaObjetivoMinutos; }

    public Integer getUmbralAmbarPorcentaje() { return umbralAmbarPorcentaje; }
    public void setUmbralAmbarPorcentaje(Integer umbralAmbarPorcentaje) { this.umbralAmbarPorcentaje = umbralAmbarPorcentaje; }

    public String getColor() { return color; }
    public void setColor(String color) { this.color = color; }

    public String getIcono() { return icono; }
    public void setIcono(String icono) { this.icono = icono; }

    public Boolean getExterno() { return externo; }
    public void setExterno(Boolean externo) { this.externo = externo; }
}
