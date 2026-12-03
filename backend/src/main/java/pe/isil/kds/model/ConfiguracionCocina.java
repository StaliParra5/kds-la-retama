package pe.isil.kds.model;

import jakarta.persistence.*;

/**
 * Configuración de cocina (HU033, HU024): una sola fila con la ventana para deshacer
 * cambios en cocina y el interruptor para activar/desactivar la secuenciación automática.
 */
@Entity
@Table(name = "configuracion_cocina")
public class ConfiguracionCocina {

    public static final short ID_UNICO = 1;
    public static final int VENTANA_RECALL_POR_DEFECTO = 30;
    public static final int VENTANA_RECALL_MINIMA = 5;
    public static final int VENTANA_RECALL_MAXIMA = 120;
    // Por defecto la secuenciación viene apagada: todo plato entra directo como Pendiente (RECIBIDO)
    public static final boolean SECUENCIACION_POR_DEFECTO = false;

    @Id
    private Short id = ID_UNICO;

    @Column(name = "ventana_recall_segundos", nullable = false)
    private Integer ventanaRecallSegundos = VENTANA_RECALL_POR_DEFECTO;

    // Si es true, los platos rápidos esperan con hora de disparo; si es false, entran directos a cocina
    @Column(name = "secuenciacion_activa", nullable = false)
    private Boolean secuenciacionActiva = SECUENCIACION_POR_DEFECTO;

    public ConfiguracionCocina() {}

    public Short getId() { return id; }
    public void setId(Short id) { this.id = id; }

    public Integer getVentanaRecallSegundos() { return ventanaRecallSegundos; }
    public void setVentanaRecallSegundos(Integer ventanaRecallSegundos) { this.ventanaRecallSegundos = ventanaRecallSegundos; }

    public Boolean getSecuenciacionActiva() { return secuenciacionActiva; }
    public void setSecuenciacionActiva(Boolean secuenciacionActiva) { this.secuenciacionActiva = secuenciacionActiva; }
}
