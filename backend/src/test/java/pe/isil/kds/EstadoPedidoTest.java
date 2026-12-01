package pe.isil.kds;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import pe.isil.kds.model.EstadoItem;
import pe.isil.kds.model.EstadoPedido;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

class EstadoPedidoTest {

    @Test
    @DisplayName("HU026 Esc. 1: Con un ítem aún en preparación el pedido sigue En preparación")
    void faltaUnItem_EnPreparacion() {
        assertEquals(EstadoPedido.EN_PREPARACION, EstadoPedido.derivar(
                List.of(EstadoItem.LISTO, EstadoItem.LISTO, EstadoItem.EN_PREPARACION)));
    }

    @Test
    @DisplayName("HU026 Esc. 2: Cuando todos los ítems vigentes están listos el pedido pasa a Listo")
    void todosListos_Listo() {
        assertEquals(EstadoPedido.LISTO, EstadoPedido.derivar(List.of(EstadoItem.LISTO, EstadoItem.LISTO)));
    }

    @Test
    @DisplayName("HU026 Esc. 3: Un ítem anulado no cuenta para la completitud")
    void anuladoNoCuenta() {
        assertEquals(EstadoPedido.LISTO, EstadoPedido.derivar(List.of(EstadoItem.LISTO, EstadoItem.ANULADO)));
    }

    @Test
    @DisplayName("HU026: Una mezcla de listos y despachados cuenta como Listo")
    void mezclaListoYDespachado() {
        assertEquals(EstadoPedido.LISTO, EstadoPedido.derivar(List.of(EstadoItem.LISTO, EstadoItem.DESPACHADO)));
    }

    @Test
    @DisplayName("HU026 Esc. 5: Un ítem que vuelve a preparación (recall) reabre el pedido listo")
    void recallReabre() {
        assertEquals(EstadoPedido.EN_PREPARACION, EstadoPedido.derivar(
                List.of(EstadoItem.LISTO, EstadoItem.EN_PREPARACION)));
    }

    @Test
    @DisplayName("HU026 Esc. 4: con una adición pendiente de la mesa el pedido con todo listo sigue En preparación")
    void adicionPendienteRetieneElPedido() {
        assertEquals(EstadoPedido.EN_PREPARACION, EstadoPedido.derivar(
                List.of(EstadoItem.LISTO, EstadoItem.LISTO), true));
        assertEquals(EstadoPedido.LISTO, EstadoPedido.derivar(List.of(EstadoItem.LISTO, EstadoItem.LISTO), false));
    }

    @Test
    @DisplayName("La adición pendiente no cambia el estado de un pedido ya despachado ni de uno con ítems en cocina")
    void adicionPendienteNoAfectaOtrosEstados() {
        assertEquals(EstadoPedido.DESPACHADO, EstadoPedido.derivar(List.of(EstadoItem.DESPACHADO), true));
        assertEquals(EstadoPedido.EN_PREPARACION, EstadoPedido.derivar(List.of(EstadoItem.LISTO, EstadoItem.EN_PREPARACION), true));
    }
}
