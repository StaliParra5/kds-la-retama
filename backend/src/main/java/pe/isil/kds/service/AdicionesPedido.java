package pe.isil.kds.service;

import pe.isil.kds.model.DetallePedido;
import pe.isil.kds.model.EstadoPedido;
import pe.isil.kds.model.Pedido;
import pe.isil.kds.model.Usuario;
import pe.isil.kds.repository.PedidoRepository;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/**
 * Regla de las adiciones sobre el estado del pedido (HU026 Esc. 4).
 *
 * Una adición es una comanda nueva en la misma atención de mesa (D33, numeroAdicion mayor). Mientras alguna adición
 * posterior siga en cocina (Enviado o En preparación), los pedidos anteriores de esa atención que aún no se despacharon
 * no pueden estar Listos: un pedido Listo vuelve a En preparación al llegar la adición y regresa a Listo cuando la
 * adición está lista (o se anula). Un pedido ya Despachado no se reabre.
 */
final class AdicionesPedido {

    private AdicionesPedido() {}

    /** Si alguna adición posterior de la misma atención sigue en cocina. */
    static boolean hayAdicionPendiente(Pedido pedido, PedidoRepository pedidoRepository) {
        if (pedido.getAtencion() == null) {
            return false;
        }
        return hayAdicionPendiente(pedido, pedidoRepository.findByAtencionIdOrderByCreatedAtAsc(pedido.getAtencion().getId()));
    }

    private static boolean hayAdicionPendiente(Pedido pedido, List<Pedido> deLaAtencion) {
        return deLaAtencion.stream().anyMatch(otro -> numero(otro) > numero(pedido) && enCocina(otro));
    }

    private static int numero(Pedido p) {
        return p.getNumeroAdicion() != null ? p.getNumeroAdicion() : 0;
    }

    private static boolean enCocina(Pedido p) {
        return p.getEstado() == EstadoPedido.ENVIADO || p.getEstado() == EstadoPedido.EN_PREPARACION;
    }

    /**
     * Reevalúa los pedidos anteriores de la atención de la adición {@code referencia}: los que estaban Listos vuelven a
     * En preparación mientras la adición siga en cocina, y los retenidos vuelven a Listo cuando ya no queda ninguna.
     * Se recorren de la adición más reciente a la más antigua, porque cada uno espera a todas las posteriores.
     * Devuelve los avisos de los pedidos cuyo estado cambió.
     */
    static List<NotificadorKds.PedidoKdsEvent> reevaluarAnteriores(Pedido referencia, PedidoRepository pedidoRepository,
                                                                  TrazabilidadService trazabilidad, LocalDateTime ahora,
                                                                  Usuario usuario) {
        List<NotificadorKds.PedidoKdsEvent> avisos = new ArrayList<>();
        if (referencia.getAtencion() == null) {
            return avisos;
        }
        List<Pedido> deLaAtencion = pedidoRepository.findByAtencionIdOrderByCreatedAtAsc(referencia.getAtencion().getId());
        List<Pedido> anteriores = deLaAtencion.stream()
                .filter(p -> numero(p) < numero(referencia))
                .filter(p -> p.getEstado() != EstadoPedido.DESPACHADO && p.getEstado() != EstadoPedido.ANULADO)
                .sorted(Comparator.comparingInt(AdicionesPedido::numero).reversed())
                .toList();
        for (Pedido anterior : anteriores) {
            EstadoPedido antes = anterior.getEstado();
            EstadoPedido nuevo = EstadoPedido.derivar(
                    anterior.getItems().stream().map(DetallePedido::getEstadoItem).toList(),
                    hayAdicionPendiente(anterior, deLaAtencion));
            if (nuevo == antes) {
                continue;
            }
            anterior.setEstado(nuevo);
            anterior.setFechaListo(nuevo == EstadoPedido.LISTO ? ahora : null);
            trazabilidad.registrarPedido(anterior, antes.name(), nuevo.name(), usuario,
                    nuevo == EstadoPedido.LISTO ? "Las adiciones de la mesa ya están listas"
                            : "Adición " + referencia.getCodigoCorrelativo() + " en cocina");
            avisos.add(new NotificadorKds.PedidoKdsEvent(NotificadorKds.TipoEventoPedido.PEDIDO_ACTUALIZADO,
                    anterior.getId(), anterior.getCodigoCorrelativo(), nuevo.name()));
        }
        return avisos;
    }
}
