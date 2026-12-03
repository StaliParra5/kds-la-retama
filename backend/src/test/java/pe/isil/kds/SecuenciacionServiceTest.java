package pe.isil.kds;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import pe.isil.kds.model.DetallePedido;
import pe.isil.kds.model.EstadoItem;
import pe.isil.kds.service.ConfiguracionCocinaService;
import pe.isil.kds.service.SecuenciacionService;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SecuenciacionServiceTest {

    private static final LocalDateTime ENVIO = LocalDateTime.of(2026, 12, 1, 13, 0);

    @Mock
    private ConfiguracionCocinaService configuracionCocina;

    private SecuenciacionService servicio;

    @BeforeEach
    void setUp() {
        servicio = new SecuenciacionService(Clock.systemDefaultZone(), configuracionCocina);
        // Los escenarios clásicos de HU024 aplican cuando la opción está encendida
        when(configuracionCocina.secuenciacionActiva()).thenReturn(true);
    }

    private DetallePedido item(int tiempo, int cantidad) {
        DetallePedido d = new DetallePedido();
        d.setTiempoEstandarMinutos(tiempo);
        d.setCantidad(cantidad);
        return d;
    }

    @Test
    @DisplayName("HU024 Esc. 1: Con platos de 4 y 14 min, el de 4 min se dispara 10 min después y el de 14 al instante")
    void platosDeDistintoTiempo() {
        DetallePedido rapido = item(4, 1);
        DetallePedido lento = item(14, 1);

        servicio.secuenciar(List.of(rapido, lento), ENVIO);

        assertEquals(ENVIO.plusMinutes(10), rapido.getHoraDisparo());
        assertEquals(EstadoItem.EN_ESPERA, rapido.getEstadoItem());
        assertEquals(ENVIO, lento.getHoraDisparo());
        assertEquals(EstadoItem.RECIBIDO, lento.getEstadoItem());
    }

    @Test
    @DisplayName("HU024 Esc. 2: Un pedido con un solo plato se dispara de inmediato")
    void platoUnico() {
        DetallePedido unico = item(9, 1);

        servicio.secuenciar(List.of(unico), ENVIO);

        assertEquals(ENVIO, unico.getHoraDisparo());
        assertEquals(EstadoItem.RECIBIDO, unico.getEstadoItem());
    }

    @Test
    @DisplayName("HU024 Esc. 3: Si todos los platos tienen el mismo tiempo, todos se disparan al instante")
    void mismosTiempos() {
        List<DetallePedido> items = List.of(item(8, 1), item(8, 2), item(8, 1));

        servicio.secuenciar(items, ENVIO);

        items.forEach(i -> {
            assertEquals(ENVIO, i.getHoraDisparo());
            assertEquals(EstadoItem.RECIBIDO, i.getEstadoItem());
        });
    }

    @Test
    @DisplayName("HU024 Esc. 4: La cantidad no multiplica el tiempo estándar")
    void cantidadNoMultiplica() {
        DetallePedido dos = item(6, 2);
        DetallePedido lento = item(10, 1);

        servicio.secuenciar(List.of(dos, lento), ENVIO);

        // espera = 10 - 6 = 4 (con la cantidad multiplicada sería 10 - 12 < 0)
        assertEquals(ENVIO.plusMinutes(4), dos.getHoraDisparo());
        assertEquals(EstadoItem.EN_ESPERA, dos.getEstadoItem());
    }

    @Test
    @DisplayName("Secuenciación desactivada: los platos rápidos no esperan al lento y entran directo en RECIBIDO")
    void desactivada_todosEntranComoRecibidoSinHoraDisparo() {
        when(configuracionCocina.secuenciacionActiva()).thenReturn(false);
        DetallePedido rapido = item(4, 1);
        DetallePedido lento = item(14, 1);

        servicio.secuenciar(List.of(rapido, lento), ENVIO);

        assertEquals(EstadoItem.RECIBIDO, rapido.getEstadoItem());
        assertNull(rapido.getHoraDisparo());
        assertEquals(EstadoItem.RECIBIDO, lento.getEstadoItem());
        assertNull(lento.getHoraDisparo());
    }
}
