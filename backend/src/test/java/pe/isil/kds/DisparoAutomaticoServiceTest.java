package pe.isil.kds;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import pe.isil.kds.model.*;
import pe.isil.kds.repository.DetallePedidoRepository;
import pe.isil.kds.repository.PedidoRepository;
import pe.isil.kds.service.ConfiguracionCocinaService;
import pe.isil.kds.service.DisparoAutomaticoService;
import pe.isil.kds.service.NotificadorKds;
import pe.isil.kds.service.TrazabilidadService;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.*;

/** HU022 Esc. 3: la transición a "Disparar ahora" la registra el Sistema cuando llega la hora de disparo. */
@ExtendWith(MockitoExtension.class)
class DisparoAutomaticoServiceTest {

    private static final ZoneId ZONA = ZoneId.of("America/Lima");
    private static final LocalDateTime AHORA = LocalDateTime.of(2026, 12, 1, 13, 0, 0);

    @Mock
    private DetallePedidoRepository detalleRepository;
    @Mock
    private PedidoRepository pedidoRepository;
    @Mock
    private TrazabilidadService trazabilidadService;
    @Mock
    private ApplicationEventPublisher eventPublisher;
    @Mock
    private ConfiguracionCocinaService configuracionCocina;

    private DisparoAutomaticoService servicio;
    private Pedido pedido;

    @BeforeEach
    void setUp() {
        Clock reloj = Clock.fixed(AHORA.atZone(ZONA).toInstant(), ZONA);
        servicio = new DisparoAutomaticoService(detalleRepository, pedidoRepository, trazabilidadService, eventPublisher, configuracionCocina, reloj);
        lenient().when(configuracionCocina.secuenciacionActiva()).thenReturn(true);
        CanalVenta canal = new CanalVenta();
        canal.setCodigo("PARA_LLEVAR");
        canal.setNombre("Para llevar");
        canal.setSlaObjetivoMinutos(15);
        pedido = new Pedido();
        pedido.setId(7L);
        pedido.setCodigoCorrelativo("CMD-0007");
        pedido.setCanal(canal);
        lenient().when(detalleRepository.idsPedidosConDisparoVencido(AHORA)).thenReturn(List.of(7L));
        lenient().when(detalleRepository.findByPedidoId(7L)).thenAnswer(i -> pedido.getItems());
    }

    private DetallePedido item(long id, EstadoItem estado, LocalDateTime disparo) {
        Estacion estacion = new Estacion();
        estacion.setId(1L);
        estacion.setNombre("Fríos");
        Plato plato = new Plato();
        plato.setNombre("Causa");
        DetallePedido d = new DetallePedido();
        d.setId(id);
        d.setPlato(plato);
        d.setEstacion(estacion);
        d.setCantidad(1);
        d.setEstadoItem(estado);
        d.setHoraDisparo(disparo);
        pedido.addItem(d);
        return d;
    }

    @Test
    @DisplayName("HU022 Esc. 3: al llegar la hora de disparo se registra la transición sin usuario (responsable Sistema)")
    void registraLaTransicionComoSistema() {
        DetallePedido vencido = item(1, EstadoItem.EN_ESPERA, AHORA.minusSeconds(5));

        int registrados = servicio.dispararVencidos();

        assertEquals(1, registrados);
        assertEquals(AHORA, vencido.getDisparadoEn());
        assertEquals(EstadoItem.EN_ESPERA, vencido.getEstadoItem(), "el ítem sigue En espera: solo se registra la transición");
        verify(pedidoRepository).bloquearPorId(7L);
        verify(trazabilidadService).registrarItem(eq(vencido), eq("EN_ESPERA"), eq("DISPARAR_AHORA"), isNull(), any());
        ArgumentCaptor<NotificadorKds.ItemsKdsEvent> aviso = ArgumentCaptor.forClass(NotificadorKds.ItemsKdsEvent.class);
        verify(eventPublisher).publishEvent(aviso.capture());
        assertEquals(NotificadorKds.TipoEvento.ITEM_ACTUALIZADO, aviso.getValue().tipo());
        assertEquals(1, aviso.getValue().items().size());
    }

    @Test
    @DisplayName("Un ítem cuya hora de disparo aún no llegó no se registra")
    void noRegistraLoQueAunNoVence() {
        DetallePedido futuro = item(1, EstadoItem.EN_ESPERA, AHORA.plusMinutes(8));

        assertEquals(0, servicio.dispararVencidos());

        assertNull(futuro.getDisparadoEn());
        verifyNoInteractions(trazabilidadService, eventPublisher);
    }

    @Test
    @DisplayName("La transición se registra una sola vez por ítem aunque la tarea corra otra vez")
    void noRepiteLaTransicion() {
        DetallePedido yaRegistrado = item(1, EstadoItem.EN_ESPERA, AHORA.minusMinutes(1));
        yaRegistrado.setDisparadoEn(AHORA.minusSeconds(30));

        assertEquals(0, servicio.dispararVencidos());

        assertEquals(AHORA.minusSeconds(30), yaRegistrado.getDisparadoEn());
        verifyNoInteractions(trazabilidadService, eventPublisher);
    }

    @Test
    @DisplayName("Un ítem que el cocinero ya inició antes de su hora (inicio anticipado) no se registra")
    void noRegistraUnItemYaIniciado() {
        DetallePedido iniciado = item(1, EstadoItem.EN_PREPARACION, AHORA.minusMinutes(1));

        assertEquals(0, servicio.dispararVencidos());

        assertNull(iniciado.getDisparadoEn());
        verifyNoInteractions(trazabilidadService);
    }

    @Test
    @DisplayName("En un mismo pedido solo se registran los ítems vencidos y se avisa una sola vez")
    void registraSoloLosVencidosDelPedido() {
        DetallePedido a = item(1, EstadoItem.EN_ESPERA, AHORA.minusSeconds(2));
        DetallePedido b = item(2, EstadoItem.EN_ESPERA, AHORA.plusMinutes(3));
        DetallePedido c = item(3, EstadoItem.EN_ESPERA, AHORA.minusMinutes(1));

        assertEquals(2, servicio.dispararVencidos());

        assertNotNull(a.getDisparadoEn());
        assertNull(b.getDisparadoEn());
        assertNotNull(c.getDisparadoEn());
        verify(eventPublisher, times(1)).publishEvent(any(NotificadorKds.ItemsKdsEvent.class));
    }

    @Test
    @DisplayName("Sin ítems vencidos la tarea no consulta pedidos ni avisa")
    void sinVencidosNoHaceNada() {
        when(detalleRepository.idsPedidosConDisparoVencido(AHORA)).thenReturn(List.of());

        assertEquals(0, servicio.dispararVencidos());

        verifyNoInteractions(pedidoRepository, trazabilidadService, eventPublisher);
    }

    @Test
    @DisplayName("Si la secuenciación está desactivada, la tarea programada no consulta la base ni dispara nada")
    void noHaceNadaSiSecuenciacionEstaDesactivada() {
        when(configuracionCocina.secuenciacionActiva()).thenReturn(false);

        assertEquals(0, servicio.dispararVencidos());

        verifyNoInteractions(detalleRepository, pedidoRepository, trazabilidadService, eventPublisher);
    }
}
