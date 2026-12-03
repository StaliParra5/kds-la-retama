package pe.isil.kds.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import pe.isil.kds.model.*;
import pe.isil.kds.repository.PedidoRepository;

import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.*;

/** HU026 Esc. 4: una adición pendiente de la mesa retiene a los pedidos anteriores en preparación. */
@ExtendWith(MockitoExtension.class)
class AdicionesPedidoTest {

    private static final LocalDateTime AHORA = LocalDateTime.of(2026, 12, 1, 13, 0);

    @Mock
    private PedidoRepository pedidoRepository;

    @Mock
    private TrazabilidadService trazabilidad;

    private AtencionMesa atencion;
    private Pedido original;
    private Pedido adicion;

    @BeforeEach
    void setUp() {
        atencion = new AtencionMesa();
        atencion.setId(5L);
        original = pedido(1L, "CMD-0001", 0, EstadoPedido.LISTO, EstadoItem.LISTO);
        original.setFechaListo(AHORA.minusMinutes(3));
        adicion = pedido(2L, "CMD-0002", 1, EstadoPedido.ENVIADO, EstadoItem.RECIBIDO);
        lenient().when(pedidoRepository.findByAtencionIdOrderByCreatedAtAsc(5L)).thenReturn(List.of(original, adicion));
    }

    private Pedido pedido(Long id, String codigo, int numeroAdicion, EstadoPedido estado, EstadoItem estadoItem) {
        Pedido p = new Pedido();
        p.setId(id);
        p.setCodigoCorrelativo(codigo);
        p.setNumeroAdicion(numeroAdicion);
        p.setEstado(estado);
        p.setAtencion(atencion);
        DetallePedido d = new DetallePedido();
        d.setEstadoItem(estadoItem);
        p.addItem(d);
        return p;
    }

    @Test
    @DisplayName("HU026 Esc. 4: al llegar una adición, el pedido Listo vuelve a En preparación y pierde su hora de listo")
    void adicionReabrePedidoListo() {
        var avisos = AdicionesPedido.reevaluarAnteriores(adicion, pedidoRepository, trazabilidad, AHORA, null);

        assertEquals(EstadoPedido.EN_PREPARACION, original.getEstado());
        assertNull(original.getFechaListo());
        assertEquals(1, avisos.size());
        assertEquals("EN_PREPARACION", avisos.get(0).estado());
        verify(trazabilidad).registrarPedido(eq(original), eq("LISTO"), eq("EN_PREPARACION"), isNull(), any());
    }

    @Test
    @DisplayName("HU026 Esc. 4: cuando la adición queda lista, el pedido vuelve a Listo con una hora nueva")
    void adicionListaDevuelveElPedidoAListo() {
        original.setEstado(EstadoPedido.EN_PREPARACION);
        original.setFechaListo(null);
        adicion.setEstado(EstadoPedido.LISTO);

        var avisos = AdicionesPedido.reevaluarAnteriores(adicion, pedidoRepository, trazabilidad, AHORA, null);

        assertEquals(EstadoPedido.LISTO, original.getEstado());
        assertEquals(AHORA, original.getFechaListo());
        assertEquals("LISTO", avisos.get(0).estado());
    }

    @Test
    @DisplayName("HU026 Esc. 4: una adición anulada no retiene el pedido")
    void adicionAnuladaNoRetiene() {
        original.setEstado(EstadoPedido.EN_PREPARACION);
        adicion.setEstado(EstadoPedido.ANULADO);

        AdicionesPedido.reevaluarAnteriores(adicion, pedidoRepository, trazabilidad, AHORA, null);

        assertEquals(EstadoPedido.LISTO, original.getEstado());
    }

    @Test
    @DisplayName("Un pedido ya Despachado no se reabre cuando llega una adición")
    void despachadoNoSeReabre() {
        original.setEstado(EstadoPedido.DESPACHADO);

        var avisos = AdicionesPedido.reevaluarAnteriores(adicion, pedidoRepository, trazabilidad, AHORA, null);

        assertEquals(EstadoPedido.DESPACHADO, original.getEstado());
        assertTrue(avisos.isEmpty());
        verifyNoInteractions(trazabilidad);
    }

    @Test
    @DisplayName("Con dos adiciones, el pedido original espera a las dos")
    void esperaATodasLasAdiciones() {
        Pedido segunda = pedido(3L, "CMD-0003", 2, EstadoPedido.ENVIADO, EstadoItem.RECIBIDO);
        when(pedidoRepository.findByAtencionIdOrderByCreatedAtAsc(5L)).thenReturn(List.of(original, adicion, segunda));
        adicion.setEstado(EstadoPedido.LISTO);
        original.setEstado(EstadoPedido.EN_PREPARACION);

        AdicionesPedido.reevaluarAnteriores(adicion, pedidoRepository, trazabilidad, AHORA, null);

        // la primera adición ya está lista, pero la segunda sigue en cocina: el original sigue retenido
        assertEquals(EstadoPedido.EN_PREPARACION, original.getEstado());
    }

    @Test
    @DisplayName("Un pedido sin atención de mesa (para llevar, delivery) no se ve afectado")
    void sinAtencionNoCambia() {
        Pedido suelto = pedido(9L, "CMD-0009", 0, EstadoPedido.LISTO, EstadoItem.LISTO);
        suelto.setAtencion(null);

        assertFalse(AdicionesPedido.hayAdicionPendiente(suelto, pedidoRepository));
        assertTrue(AdicionesPedido.reevaluarAnteriores(suelto, pedidoRepository, trazabilidad, AHORA, null).isEmpty());
    }

    @Test
    @DisplayName("hayAdicionPendiente: solo cuenta las adiciones posteriores que siguen en cocina")
    void hayAdicionPendiente() {
        assertTrue(AdicionesPedido.hayAdicionPendiente(original, pedidoRepository));
        assertFalse(AdicionesPedido.hayAdicionPendiente(adicion, pedidoRepository), "la adición no espera a sí misma ni al original");
        adicion.setEstado(EstadoPedido.LISTO);
        assertFalse(AdicionesPedido.hayAdicionPendiente(original, pedidoRepository));
    }
}
