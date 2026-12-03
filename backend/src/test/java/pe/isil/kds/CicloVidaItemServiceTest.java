package pe.isil.kds;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.security.access.AccessDeniedException;
import pe.isil.kds.dto.CambiarEstadoItemRequest;
import pe.isil.kds.dto.ItemCocinaDto;
import pe.isil.kds.exception.EstadoDesactualizadoException;
import pe.isil.kds.exception.OperacionNoPermitidaException;
import pe.isil.kds.model.*;
import pe.isil.kds.repository.DetallePedidoRepository;
import pe.isil.kds.repository.PedidoRepository;
import pe.isil.kds.repository.UsuarioRepository;
import pe.isil.kds.security.SesionKds;
import pe.isil.kds.service.CicloVidaItemService;
import pe.isil.kds.service.ConfiguracionCocinaService;
import pe.isil.kds.service.NotificadorKds;
import pe.isil.kds.service.TrazabilidadService;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CicloVidaItemServiceTest {

    @Mock
    private DetallePedidoRepository detalleRepository;

    @Mock
    private PedidoRepository pedidoRepository;

    @Mock
    private UsuarioRepository usuarioRepository;

    @Mock
    private TrazabilidadService trazabilidadService;

    @Mock
    private ApplicationEventPublisher eventPublisher;

    // HU033: ventana para deshacer (30 s, como la de fábrica)
    @Mock
    private ConfiguracionCocinaService configuracionCocina;

    // Reloj real: el servicio lo recibe por constructor (Mockito inyecta los @Spy por tipo)
    @org.mockito.Spy
    private java.time.Clock reloj = java.time.Clock.systemDefaultZone();

    @InjectMocks
    private CicloVidaItemService service;

    private final SesionKds cocineroPlancha = new SesionKds("cocinero1", "COCINERO", 1L);
    private final SesionKds expedidor = new SesionKds("expedidor1", "EXPEDIDOR", null);
    private final SesionKds admin = new SesionKds("admin", "ADMIN", null);

    private Pedido pedido;
    private DetallePedido lomo;
    private DetallePedido causa;

    @BeforeEach
    void setUp() {
        Estacion plancha = estacion(1L, "Plancha");
        Estacion frios = estacion(2L, "Fríos");

        CanalVenta salon = new CanalVenta();
        salon.setId(1L);
        salon.setCodigo("SALON");
        salon.setNombre("Salón");
        salon.setSlaObjetivoMinutos(15);

        pedido = new Pedido();
        pedido.setCanal(salon);
        pedido.setId(99L);
        pedido.setCodigoCorrelativo("CMD-261103-0001");

        lomo = item(10L, "Lomo Saltado", plancha);
        causa = item(11L, "Causa Limeña", frios);
        pedido.addItem(lomo);
        pedido.addItem(causa);

        lenient().when(detalleRepository.findPedidoIdById(anyLong())).thenReturn(Optional.of(99L));
        lenient().when(pedidoRepository.bloquearPorId(99L)).thenReturn(Optional.of(pedido));
        lenient().when(configuracionCocina.ventanaRecallSegundos()).thenReturn(30);
    }

    @Test
    @DisplayName("HU013: El pedido se bloquea antes de cambiar el estado de uno de sus ítems")
    void cambiarEstado_BloqueaPedido() {
        when(detalleRepository.findById(10L)).thenReturn(Optional.of(lomo));

        service.cambiarEstado(10L, req(EstadoItem.RECIBIDO, EstadoItem.EN_PREPARACION), cocineroPlancha);

        verify(pedidoRepository).bloquearPorId(99L);
    }

    @Test
    @DisplayName("D6/D8: Un cocinero sin estación vinculada no puede cambiar estados")
    void cocineroSinEstacion_Denegado() {
        when(detalleRepository.findById(10L)).thenReturn(Optional.of(lomo));

        assertThrows(AccessDeniedException.class, () -> service.cambiarEstado(10L,
                req(EstadoItem.RECIBIDO, EstadoItem.EN_PREPARACION), new SesionKds("cocinero1", "COCINERO", null)));
        assertSinCambios();
    }

    @Test
    @DisplayName("HU013 Escenario 1: Recibido avanza a En preparación, se registra la transición y se notifica")
    void iniciarPreparacion_Exitoso() {
        when(detalleRepository.findById(10L)).thenReturn(Optional.of(lomo));

        ItemCocinaDto dto = service.cambiarEstado(10L, req(EstadoItem.RECIBIDO, EstadoItem.EN_PREPARACION), cocineroPlancha);

        assertEquals("EN_PREPARACION", dto.getEstado());
        assertEquals(EstadoPedido.EN_PREPARACION, pedido.getEstado());
        verify(detalleRepository).saveAndFlush(lomo);
        verify(trazabilidadService).registrarItem(eq(lomo), eq("RECIBIDO"), eq("EN_PREPARACION"), any(), isNull());
        verify(trazabilidadService).registrarPedido(eq(pedido), eq("ENVIADO"), eq("EN_PREPARACION"), any(), isNull());
        verify(eventPublisher).publishEvent(any(NotificadorKds.ItemsKdsEvent.class));
        // HU012: el ítem informa cuántos ítems tiene el pedido en otras estaciones
        assertEquals(1, dto.getItemsEnOtrasEstaciones());
    }

    @Test
    @DisplayName("HU013 Escenario 2: Recibido → Despachado es rechazado")
    void saltoADespachado_Rechazado() {
        when(detalleRepository.findById(10L)).thenReturn(Optional.of(lomo));

        assertThrows(OperacionNoPermitidaException.class, () ->
                service.cambiarEstado(10L, req(EstadoItem.RECIBIDO, EstadoItem.DESPACHADO), expedidor));
        assertSinCambios();
    }

    @Test
    @DisplayName("HU013 Escenario 4: Listo → En preparación es rechazado")
    void retroceso_Rechazado() {
        lomo.setEstadoItem(EstadoItem.LISTO);
        when(detalleRepository.findById(10L)).thenReturn(Optional.of(lomo));

        assertThrows(OperacionNoPermitidaException.class, () ->
                service.cambiarEstado(10L, req(EstadoItem.LISTO, EstadoItem.EN_PREPARACION), cocineroPlancha));
        assertSinCambios();
    }

    @Test
    @DisplayName("HU013 Escenario 5: Un ítem Despachado no admite cambios")
    void estadoFinal_Rechazado() {
        lomo.setEstadoItem(EstadoItem.DESPACHADO);
        when(detalleRepository.findById(10L)).thenReturn(Optional.of(lomo));

        assertThrows(OperacionNoPermitidaException.class, () ->
                service.cambiarEstado(10L, req(EstadoItem.DESPACHADO, EstadoItem.LISTO), admin));
        assertSinCambios();
    }

    @Test
    @DisplayName("HU013 Escenario 6: Si otro usuario ya cambió el ítem, la segunda solicitud recibe el estado vigente")
    void cambioSimultaneo_SegundaRecibeEstadoActual() {
        lomo.setEstadoItem(EstadoItem.EN_PREPARACION); // la primera solicitud ya se aplicó
        when(detalleRepository.findById(10L)).thenReturn(Optional.of(lomo));

        EstadoDesactualizadoException ex = assertThrows(EstadoDesactualizadoException.class, () ->
                service.cambiarEstado(10L, req(EstadoItem.RECIBIDO, EstadoItem.EN_PREPARACION), cocineroPlancha));

        assertEquals("EN_PREPARACION", ex.getItemActual().getEstado());
        assertSinCambios();
    }

    @Test
    @DisplayName("HU013: La anulación no se hace por esta vía (requiere motivo, HU032)")
    void anular_RequiereFlujoPropio() {
        when(detalleRepository.findById(10L)).thenReturn(Optional.of(lomo));

        assertThrows(OperacionNoPermitidaException.class, () ->
                service.cambiarEstado(10L, req(EstadoItem.RECIBIDO, EstadoItem.ANULADO), cocineroPlancha));
    }

    @Test
    @DisplayName("D8: Un cocinero no puede cambiar ítems de otra estación")
    void cocineroOtraEstacion_Denegado() {
        when(detalleRepository.findById(11L)).thenReturn(Optional.of(causa));

        assertThrows(AccessDeniedException.class, () ->
                service.cambiarEstado(11L, req(EstadoItem.RECIBIDO, EstadoItem.EN_PREPARACION), cocineroPlancha));
        assertSinCambios();
    }

    @Test
    @DisplayName("D8: Solo expedidor o admin despachan; el cocinero no")
    void cocineroNoDespacha() {
        lomo.setEstadoItem(EstadoItem.LISTO);
        when(detalleRepository.findById(10L)).thenReturn(Optional.of(lomo));

        assertThrows(AccessDeniedException.class, () ->
                service.cambiarEstado(10L, req(EstadoItem.LISTO, EstadoItem.DESPACHADO), cocineroPlancha));
    }

    @Test
    @DisplayName("HU013: Al despachar el último ítem vigente el pedido queda Despachado")
    void despacharUltimoItem_PedidoDespachado() {
        lomo.setEstadoItem(EstadoItem.LISTO);
        causa.setEstadoItem(EstadoItem.DESPACHADO);
        pedido.setEstado(EstadoPedido.LISTO);
        when(detalleRepository.findById(10L)).thenReturn(Optional.of(lomo));

        service.cambiarEstado(10L, req(EstadoItem.LISTO, EstadoItem.DESPACHADO), expedidor);

        assertEquals(EstadoPedido.DESPACHADO, pedido.getEstado());
        assertNotNull(pedido.getFechaDespacho());
    }

    @Test
    @DisplayName("HU014 Escenarios 1 y 2: Un toque inicia el ítem y otro lo marca Listo, sin pasos intermedios")
    void unToque_IniciaYLuegoListo() {
        when(detalleRepository.findById(10L)).thenReturn(Optional.of(lomo));

        assertEquals("EN_PREPARACION", service.cambiarEstado(10L, req(EstadoItem.RECIBIDO, EstadoItem.EN_PREPARACION), cocineroPlancha).getEstado());
        assertEquals("LISTO", service.cambiarEstado(10L, req(EstadoItem.EN_PREPARACION, EstadoItem.LISTO), cocineroPlancha).getEstado());
        verify(detalleRepository, times(2)).saveAndFlush(lomo);
    }

    @Test
    @DisplayName("HU014 Escenario 3: Un ítem En espera antes de su hora de disparo exige confirmar el inicio anticipado")
    void enEspera_AntesDeLaHora_PideConfirmacion() {
        lomo.setEstadoItem(EstadoItem.EN_ESPERA);
        lomo.setHoraDisparo(LocalDateTime.now().plusMinutes(10));
        when(detalleRepository.findById(10L)).thenReturn(Optional.of(lomo));

        OperacionNoPermitidaException ex = assertThrows(OperacionNoPermitidaException.class, () ->
                service.cambiarEstado(10L, req(EstadoItem.EN_ESPERA, EstadoItem.EN_PREPARACION), cocineroPlancha));
        assertTrue(ex.getMessage().contains("inicio anticipado"));
        assertEquals(OperacionNoPermitidaException.INICIO_ANTICIPADO_REQUERIDO, ex.getCodigo());
        assertSinCambios();

        CambiarEstadoItemRequest confirmado = req(EstadoItem.EN_ESPERA, EstadoItem.EN_PREPARACION);
        confirmado.setInicioAnticipado(true);
        assertEquals("EN_PREPARACION", service.cambiarEstado(10L, confirmado, cocineroPlancha).getEstado());
        // El adelanto queda registrado como tal en el historial (HU022)
        verify(trazabilidadService).registrarItem(eq(lomo), eq("EN_ESPERA"), eq("EN_PREPARACION"), any(),
                startsWith("Inicio anticipado"));
    }

    @Test
    @DisplayName("HU014 Escenario 3: Llegada la hora de disparo, el ítem En espera se inicia sin confirmación")
    void enEspera_HoraCumplida_SinConfirmacion() {
        lomo.setEstadoItem(EstadoItem.EN_ESPERA);
        lomo.setHoraDisparo(LocalDateTime.now().minusMinutes(1));
        when(detalleRepository.findById(10L)).thenReturn(Optional.of(lomo));

        assertEquals("EN_PREPARACION", service.cambiarEstado(10L, req(EstadoItem.EN_ESPERA, EstadoItem.EN_PREPARACION), cocineroPlancha).getEstado());
    }

    @Test
    @DisplayName("HU014 Escenario 4: El cocinero no cambia un ítem Listo; el despacho se confirma desde el pase")
    void listo_CocineroNoLoCambia() {
        lomo.setEstadoItem(EstadoItem.LISTO);
        when(detalleRepository.findById(10L)).thenReturn(Optional.of(lomo));

        assertThrows(AccessDeniedException.class, () ->
                service.cambiarEstado(10L, req(EstadoItem.LISTO, EstadoItem.DESPACHADO), cocineroPlancha));
        assertThrows(OperacionNoPermitidaException.class, () ->
                service.cambiarEstado(10L, req(EstadoItem.LISTO, EstadoItem.EN_PREPARACION), cocineroPlancha));
        assertEquals(EstadoItem.LISTO, lomo.getEstadoItem());
        assertSinCambios();
    }

    @Test
    @DisplayName("HU014 Escenario 6: Tocar un ítem que fue anulado informa la anulación y no cambia su estado")
    void anuladoEnPantalla_InformaYNoCambia() {
        lomo.setEstadoItem(EstadoItem.ANULADO); // anulado mientras la pantalla mostraba En preparación
        when(detalleRepository.findById(10L)).thenReturn(Optional.of(lomo));

        EstadoDesactualizadoException ex = assertThrows(EstadoDesactualizadoException.class, () ->
                service.cambiarEstado(10L, req(EstadoItem.EN_PREPARACION, EstadoItem.LISTO), cocineroPlancha));

        assertEquals("ANULADO", ex.getItemActual().getEstado());
        assertSinCambios();
    }

    @Test
    @DisplayName("HU033 Escenario 1: Dentro de la ventana, deshacer devuelve el ítem a su estado anterior y queda en el historial")
    void deshacer_DentroDeLaVentana() {
        when(detalleRepository.findById(10L)).thenReturn(Optional.of(lomo));
        service.cambiarEstado(10L, req(EstadoItem.RECIBIDO, EstadoItem.EN_PREPARACION), cocineroPlancha);
        assertEquals(EstadoItem.RECIBIDO, lomo.getEstadoPrevio());
        assertNotNull(lomo.getUltimoCambioEn());
        clearInvocations(trazabilidadService, eventPublisher);

        ItemCocinaDto dto = service.deshacerCambio(10L, EstadoItem.EN_PREPARACION, cocineroPlancha);

        assertEquals("RECIBIDO", dto.getEstado());
        assertNull(lomo.getEstadoPrevio());
        assertNull(lomo.getUltimoCambioEn());
        verify(trazabilidadService).registrarItem(eq(lomo), eq("EN_PREPARACION"), eq("RECIBIDO"), any(),
                eq("Recall: se deshizo el último cambio"));
        verify(eventPublisher).publishEvent(any(NotificadorKds.ItemsKdsEvent.class));
    }

    @Test
    @DisplayName("HU033 Escenario 3: Solo se revierte el último cambio: Listo vuelve a En preparación y no se puede deshacer otra vez")
    void deshacer_SoloElUltimoCambio() {
        when(detalleRepository.findById(10L)).thenReturn(Optional.of(lomo));
        service.cambiarEstado(10L, req(EstadoItem.RECIBIDO, EstadoItem.EN_PREPARACION), cocineroPlancha);
        service.cambiarEstado(10L, req(EstadoItem.EN_PREPARACION, EstadoItem.LISTO), cocineroPlancha);

        assertEquals("EN_PREPARACION", service.deshacerCambio(10L, EstadoItem.LISTO, cocineroPlancha).getEstado());

        OperacionNoPermitidaException ex = assertThrows(OperacionNoPermitidaException.class,
                () -> service.deshacerCambio(10L, EstadoItem.EN_PREPARACION, cocineroPlancha));
        assertEquals(OperacionNoPermitidaException.RECALL_NO_DISPONIBLE, ex.getCodigo());
        assertEquals(EstadoItem.EN_PREPARACION, lomo.getEstadoItem());
    }

    @Test
    @DisplayName("HU033 Escenarios 2 y 4: Fuera de la ventana configurada no se puede deshacer")
    void deshacer_FueraDeLaVentana() {
        lomo.setEstadoItem(EstadoItem.EN_PREPARACION);
        lomo.setEstadoPrevio(EstadoItem.RECIBIDO);
        lomo.setUltimoCambioEn(LocalDateTime.now().minusSeconds(40));
        when(detalleRepository.findById(10L)).thenReturn(Optional.of(lomo));

        OperacionNoPermitidaException ex = assertThrows(OperacionNoPermitidaException.class,
                () -> service.deshacerCambio(10L, EstadoItem.EN_PREPARACION, cocineroPlancha));

        assertEquals(OperacionNoPermitidaException.RECALL_VENCIDO, ex.getCodigo());
        assertTrue(ex.getMessage().contains("30 segundos"), ex.getMessage());
        assertSinCambios();
    }

    @Test
    @DisplayName("HU033 Escenario 5: Un ítem despachado no se puede deshacer, y despachar borra el cambio pendiente")
    void deshacer_Despachado() {
        when(detalleRepository.findById(10L)).thenReturn(Optional.of(lomo));
        lomo.setEstadoItem(EstadoItem.EN_PREPARACION);
        causa.setEstadoItem(EstadoItem.LISTO);
        service.cambiarEstado(10L, req(EstadoItem.EN_PREPARACION, EstadoItem.LISTO), cocineroPlancha);
        service.cambiarEstado(10L, req(EstadoItem.LISTO, EstadoItem.DESPACHADO), expedidor);
        assertNull(lomo.getEstadoPrevio());

        OperacionNoPermitidaException ex = assertThrows(OperacionNoPermitidaException.class,
                () -> service.deshacerCambio(10L, EstadoItem.DESPACHADO, cocineroPlancha));
        assertEquals(OperacionNoPermitidaException.RECALL_NO_DISPONIBLE, ex.getCodigo());
        assertEquals(EstadoItem.DESPACHADO, lomo.getEstadoItem());
    }

    @Test
    @DisplayName("HU033: Solo deshace la cocina de la estación del ítem o el administrador; con estado desactualizado responde 409")
    void deshacer_PermisosYEstadoDesactualizado() {
        lomo.setEstadoItem(EstadoItem.EN_PREPARACION);
        lomo.setEstadoPrevio(EstadoItem.RECIBIDO);
        lomo.setUltimoCambioEn(LocalDateTime.now());
        when(detalleRepository.findById(10L)).thenReturn(Optional.of(lomo));

        assertThrows(AccessDeniedException.class, () -> service.deshacerCambio(10L, EstadoItem.EN_PREPARACION, expedidor));
        assertThrows(AccessDeniedException.class,
                () -> service.deshacerCambio(10L, EstadoItem.EN_PREPARACION, new SesionKds("cocinero2", "COCINERO", 2L)));
        assertThrows(EstadoDesactualizadoException.class, () -> service.deshacerCambio(10L, EstadoItem.LISTO, cocineroPlancha));
        assertSinCambios();

        // El administrador sí puede, y un cocinero de la misma estación (otra pantalla) también
        assertEquals("RECIBIDO", service.deshacerCambio(10L, EstadoItem.EN_PREPARACION, admin).getEstado());
    }

    @Test
    @DisplayName("HU033: Un ítem que salió de En espera vuelve a En espera al deshacer si la secuenciación sigue activa")
    void deshacer_VuelveAEnEspera() {
        when(configuracionCocina.secuenciacionActiva()).thenReturn(true);
        lomo.setEstadoItem(EstadoItem.EN_PREPARACION);
        lomo.setEstadoPrevio(EstadoItem.EN_ESPERA);
        lomo.setUltimoCambioEn(LocalDateTime.now().minusSeconds(5));
        when(detalleRepository.findById(10L)).thenReturn(Optional.of(lomo));

        assertEquals("EN_ESPERA", service.deshacerCambio(10L, EstadoItem.EN_PREPARACION, cocineroPlancha).getEstado());
    }

    @Test
    @DisplayName("Si se desactivó la secuenciación, deshacer un ítem que venía de En espera lo restaura a RECIBIDO")
    void deshacer_VuelveARecibidoSiSecuenciacionSeDesactivo() {
        when(configuracionCocina.secuenciacionActiva()).thenReturn(false);
        lomo.setEstadoItem(EstadoItem.EN_PREPARACION);
        lomo.setEstadoPrevio(EstadoItem.EN_ESPERA);
        lomo.setHoraDisparo(LocalDateTime.now().plusMinutes(5));
        lomo.setUltimoCambioEn(LocalDateTime.now().minusSeconds(5));
        when(detalleRepository.findById(10L)).thenReturn(Optional.of(lomo));

        assertEquals("RECIBIDO", service.deshacerCambio(10L, EstadoItem.EN_PREPARACION, cocineroPlancha).getEstado());
        assertNull(lomo.getHoraDisparo());
    }

    private void assertSinCambios() {
        verify(detalleRepository, never()).saveAndFlush(any());
        verifyNoInteractions(trazabilidadService, eventPublisher);
    }

    private static CambiarEstadoItemRequest req(EstadoItem actual, EstadoItem destino) {
        return new CambiarEstadoItemRequest(actual, destino);
    }

    private static Estacion estacion(Long id, String nombre) {
        Estacion e = new Estacion();
        e.setId(id);
        e.setNombre(nombre);
        return e;
    }

    private static DetallePedido item(Long id, String nombre, Estacion estacion) {
        Plato plato = new Plato();
        plato.setNombre(nombre);
        DetallePedido d = new DetallePedido();
        d.setId(id);
        d.setPlato(plato);
        d.setEstacion(estacion);
        d.setCantidad(1);
        d.setPrecioUnitario(BigDecimal.TEN);
        d.setSubtotal(BigDecimal.TEN);
        d.setTiempoEstandarMinutos(10);
        return d;
    }

    // HU026 / HU027: completitud, fecha de listo y despacho del pedido
    @Test
    @DisplayName("HU026 Esc. 1 y 2: Con un ítem aún en cocina el pedido no pasa a Listo; al marcar el último queda Listo con su hora")
    void ultimoItemListo_PedidoListoConHora() {
        lomo.setEstadoItem(EstadoItem.EN_PREPARACION);
        causa.setEstadoItem(EstadoItem.LISTO);
        pedido.setEstado(EstadoPedido.EN_PREPARACION);
        when(detalleRepository.findById(10L)).thenReturn(Optional.of(lomo));

        service.cambiarEstado(10L, req(EstadoItem.EN_PREPARACION, EstadoItem.LISTO), cocineroPlancha);

        assertEquals(EstadoPedido.LISTO, pedido.getEstado());
        assertNotNull(pedido.getFechaListo());
    }

    @Test
    @DisplayName("HU026 Esc. 5: Si un recall reabre un ítem, el pedido vuelve a En preparación y pierde su hora de listo")
    void recall_ReabrePedido() {
        lomo.setEstadoItem(EstadoItem.LISTO);
        lomo.setEstadoPrevio(EstadoItem.EN_PREPARACION);
        lomo.setUltimoCambioEn(LocalDateTime.now());
        causa.setEstadoItem(EstadoItem.LISTO);
        pedido.setEstado(EstadoPedido.LISTO);
        pedido.setFechaListo(LocalDateTime.now());
        when(detalleRepository.findById(10L)).thenReturn(Optional.of(lomo));

        service.deshacerCambio(10L, EstadoItem.LISTO, cocineroPlancha);

        assertEquals(EstadoPedido.EN_PREPARACION, pedido.getEstado());
        assertNull(pedido.getFechaListo());
    }

    @Test
    @DisplayName("HU027 Esc. 3: Despachar un pedido al que le falta un ítem se rechaza con el código PEDIDO_INCOMPLETO")
    void despacharPedidoIncompleto_Rechaza() {
        lomo.setEstadoItem(EstadoItem.LISTO);
        causa.setEstadoItem(EstadoItem.EN_PREPARACION);
        pedido.setEstado(EstadoPedido.EN_PREPARACION);

        OperacionNoPermitidaException ex = assertThrows(OperacionNoPermitidaException.class,
                () -> service.despacharPedido(99L, expedidor));

        assertEquals(OperacionNoPermitidaException.PEDIDO_INCOMPLETO, ex.getCodigo());
        assertEquals(EstadoItem.LISTO, lomo.getEstadoItem());
        assertNull(pedido.getFechaDespacho());
    }

    @Test
    @DisplayName("HU027 Esc. 3: El despacho ítem por ítem también exige el pedido completo")
    void despacharItemConPedidoIncompleto_Rechaza() {
        lomo.setEstadoItem(EstadoItem.LISTO);
        causa.setEstadoItem(EstadoItem.RECIBIDO);
        when(detalleRepository.findById(10L)).thenReturn(Optional.of(lomo));

        OperacionNoPermitidaException ex = assertThrows(OperacionNoPermitidaException.class,
                () -> service.cambiarEstado(10L, req(EstadoItem.LISTO, EstadoItem.DESPACHADO), expedidor));

        assertEquals(OperacionNoPermitidaException.PEDIDO_INCOMPLETO, ex.getCodigo());
    }

    @Test
    @DisplayName("HU027 Esc. 2 y 4: Confirmar el despacho pasa todos los ítems a Despachado y registra hora y expedidor")
    void despacharPedidoCompleto_RegistraHoraYExpedidor() {
        lomo.setEstadoItem(EstadoItem.LISTO);
        causa.setEstadoItem(EstadoItem.LISTO);
        pedido.setEstado(EstadoPedido.LISTO);
        Usuario usuario = new Usuario();
        usuario.setUsername("expedidor1");
        when(usuarioRepository.findByUsername("expedidor1")).thenReturn(Optional.of(usuario));

        var dtos = service.despacharPedido(99L, expedidor);

        assertEquals(2, dtos.size());
        assertEquals(EstadoItem.DESPACHADO, lomo.getEstadoItem());
        assertEquals(EstadoItem.DESPACHADO, causa.getEstadoItem());
        assertEquals(EstadoPedido.DESPACHADO, pedido.getEstado());
        assertNotNull(pedido.getFechaDespacho());
        assertSame(usuario, pedido.getDespachadoPor());
    }

    @Test
    @DisplayName("HU027: Solo el expedidor o el administrador despachan un pedido; el cocinero no")
    void despacharPedido_CocineroDenegado() {
        assertThrows(AccessDeniedException.class, () -> service.despacharPedido(99L, cocineroPlancha));
    }

    @Test
    @DisplayName("HU026 Esc. 4: un pedido con todo listo no se despacha mientras una adición de la mesa siga en cocina")
    void despacharConAdicionPendiente_Rechaza() {
        lomo.setEstadoItem(EstadoItem.LISTO);
        causa.setEstadoItem(EstadoItem.LISTO);
        AtencionMesa atencion = new AtencionMesa();
        atencion.setId(5L);
        pedido.setAtencion(atencion);
        pedido.setNumeroAdicion(0);
        pedido.setEstado(EstadoPedido.EN_PREPARACION);
        Pedido adicion = new Pedido();
        adicion.setNumeroAdicion(1);
        adicion.setEstado(EstadoPedido.ENVIADO);
        when(pedidoRepository.findByAtencionIdOrderByCreatedAtAsc(5L)).thenReturn(java.util.List.of(pedido, adicion));

        OperacionNoPermitidaException ex = assertThrows(OperacionNoPermitidaException.class,
                () -> service.despacharPedido(99L, expedidor));

        assertEquals(OperacionNoPermitidaException.PEDIDO_INCOMPLETO, ex.getCodigo());
        assertTrue(ex.getMessage().contains("adición"), ex.getMessage());
        assertEquals(EstadoItem.LISTO, lomo.getEstadoItem());
    }

    @Test
    @DisplayName("HU026 Esc. 4: al quedar lista la última adición el pedido original vuelve a Listo")
    void adicionLista_PedidoOriginalVuelveAListo() {
        AtencionMesa atencion = new AtencionMesa();
        atencion.setId(5L);
        pedido.setAtencion(atencion);
        pedido.setNumeroAdicion(0);
        lomo.setEstadoItem(EstadoItem.LISTO);
        causa.setEstadoItem(EstadoItem.LISTO);
        pedido.setEstado(EstadoPedido.EN_PREPARACION);
        Pedido adicion = new Pedido();
        adicion.setId(100L);
        adicion.setCodigoCorrelativo("CMD-ADIC");
        adicion.setAtencion(atencion);
        adicion.setNumeroAdicion(1);
        adicion.setEstado(EstadoPedido.EN_PREPARACION);
        DetallePedido platoAdicion = item(20L, "Tequeños", lomo.getEstacion());
        platoAdicion.setEstadoItem(EstadoItem.EN_PREPARACION);
        adicion.addItem(platoAdicion);
        when(pedidoRepository.findByAtencionIdOrderByCreatedAtAsc(5L)).thenReturn(java.util.List.of(pedido, adicion));

        service.actualizarEstadoPedido(adicion, null);
        assertEquals(EstadoPedido.EN_PREPARACION, pedido.getEstado(), "la adición sigue en cocina");

        platoAdicion.setEstadoItem(EstadoItem.LISTO);
        service.actualizarEstadoPedido(adicion, null);

        assertEquals(EstadoPedido.LISTO, adicion.getEstado());
        assertEquals(EstadoPedido.LISTO, pedido.getEstado());
        assertNotNull(pedido.getFechaListo());
    }
}
