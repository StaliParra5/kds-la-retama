package pe.isil.kds.service;

import org.springframework.stereotype.Service;
import pe.isil.kds.model.DetallePedido;
import pe.isil.kds.model.EstadoItem;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.Collection;

/**
 * Motor de secuenciación (HU024): calcula la hora de disparo de cada ítem para que todos los platos de un pedido
 * terminen a la vez.
 *
 * - T = mayor tiempo estándar entre los ítems del pedido; el plato más lento define cuándo termina el pedido.
 * - horaDisparo(i) = envío a cocina + (T - tiempo estándar del ítem i).
 * - El tiempo estándar no se multiplica por la cantidad (Esc. 4): 2 platos de 6 min cuentan 6, no 12.
 * - Un ítem con espera 0 se dispara al instante y queda RECIBIDO; con espera mayor queda EN_ESPERA con su hora (Esc. 1 a 3).
 * - Usa el tiempo estándar copiado en el ítem al pedir, así editar el plato después no cambia pedidos registrados (Esc. 6).
 * - Una adición es un pedido nuevo (D33): se calcula sola, sin tocar los ítems ya iniciados de la comanda original.
 */
@Service
public class SecuenciacionService {

    private final Clock reloj;
    private final ConfiguracionCocinaService configuracionCocina;

    public SecuenciacionService(Clock reloj, ConfiguracionCocinaService configuracionCocina) {
        this.reloj = reloj;
        this.configuracionCocina = configuracionCocina;
    }

    /** Fija estado y hora de disparo de los ítems recién creados; si la secuenciación está apagada, todos entran directo en RECIBIDO. */
    public void secuenciar(Collection<DetallePedido> items, LocalDateTime envioCocina) {
        // Cuando el restaurante desactiva la sincronización, los platos rápidos no esperan al más lento
        if (!configuracionCocina.secuenciacionActiva()) {
            for (DetallePedido item : items) {
                item.setHoraDisparo(null);
                item.setEstadoItem(EstadoItem.RECIBIDO);
            }
            return;
        }
        int mayor = items.stream().mapToInt(SecuenciacionService::tiempoEstandar).max().orElse(0);
        for (DetallePedido item : items) {
            long espera = mayor - tiempoEstandar(item);
            item.setHoraDisparo(envioCocina.plusMinutes(espera));
            item.setEstadoItem(espera > 0 ? EstadoItem.EN_ESPERA : EstadoItem.RECIBIDO);
        }
    }

    public LocalDateTime ahora() {
        return LocalDateTime.now(reloj);
    }

    private static int tiempoEstandar(DetallePedido item) {
        return item.getTiempoEstandarMinutos() != null ? item.getTiempoEstandarMinutos() : 0;
    }
}
