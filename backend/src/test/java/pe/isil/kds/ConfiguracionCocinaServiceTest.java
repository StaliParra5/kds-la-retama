package pe.isil.kds;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import pe.isil.kds.dto.ConfiguracionCocinaDto;
import pe.isil.kds.model.CanalVenta;
import pe.isil.kds.model.ConfiguracionCocina;
import pe.isil.kds.model.DetallePedido;
import pe.isil.kds.model.Estacion;
import pe.isil.kds.model.EstadoItem;
import pe.isil.kds.model.Pedido;
import pe.isil.kds.model.Plato;
import pe.isil.kds.model.Rol;
import pe.isil.kds.model.Usuario;
import pe.isil.kds.repository.ConfiguracionCocinaRepository;
import pe.isil.kds.repository.DetallePedidoRepository;
import pe.isil.kds.repository.PedidoRepository;
import pe.isil.kds.repository.UsuarioRepository;
import pe.isil.kds.service.ConfiguracionCocinaService;
import pe.isil.kds.service.NotificadorKds;
import pe.isil.kds.service.TrazabilidadService;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

/**
 * HU033 Escenario 4 (ventana de recall) y HU024 (interruptor de secuenciación en cocina).
 */
@ExtendWith(MockitoExtension.class)
class ConfiguracionCocinaServiceTest {

    @Mock
    private ConfiguracionCocinaRepository repository;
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

    @InjectMocks
    private ConfiguracionCocinaService service;

    @Test
    @DisplayName("Sin configuración guardada se usan 30 segundos y secuenciación desactivada por defecto")
    void porDefecto() {
        when(repository.findById(ConfiguracionCocina.ID_UNICO)).thenReturn(Optional.empty());

        assertEquals(30, service.ventanaRecallSegundos());
        assertFalse(service.secuenciacionActiva());
    }

    @Test
    @DisplayName("El administrador fija la ventana dentro del rango permitido sin alterar la secuenciación")
    void actualizarSoloVentana() {
        ConfiguracionCocina actual = new ConfiguracionCocina();
        actual.setSecuenciacionActiva(true);
        when(repository.findById(ConfiguracionCocina.ID_UNICO)).thenReturn(Optional.of(actual));
        when(repository.save(any(ConfiguracionCocina.class))).thenAnswer(i -> i.getArgument(0));

        ConfiguracionCocinaDto res = service.actualizar(new ConfiguracionCocinaDto(45, null), "admin");

        assertEquals(45, res.getVentanaRecallSegundos());
        assertTrue(res.getSecuenciacionActiva());
        verify(repository).save(any(ConfiguracionCocina.class));
        verifyNoInteractions(detalleRepository);
    }

    @Test
    @DisplayName("Fuera de 5 a 120 segundos o petición vacía se rechaza y no se guarda")
    void fueraDeRango() {
        for (Integer valor : new Integer[] {0, 4, 121, -10}) {
            assertThrows(IllegalArgumentException.class,
                    () -> service.actualizar(new ConfiguracionCocinaDto(valor, null), "admin"), String.valueOf(valor));
        }
        assertThrows(IllegalArgumentException.class, () -> service.actualizar(new ConfiguracionCocinaDto(null, null), "admin"));
        assertThrows(IllegalArgumentException.class, () -> service.actualizar(null, "admin"));
        verify(repository, never()).save(any());
    }

    @Test
    @DisplayName("Activar secuenciación la guarda sin consultar ni tocar pedidos existentes")
    void activarSecuenciacion() {
        when(repository.findById(ConfiguracionCocina.ID_UNICO)).thenReturn(Optional.of(new ConfiguracionCocina()));
        when(repository.save(any(ConfiguracionCocina.class))).thenAnswer(i -> i.getArgument(0));

        ConfiguracionCocinaDto res = service.actualizar(new ConfiguracionCocinaDto(null, true), "admin");

        assertTrue(res.getSecuenciacionActiva());
        assertEquals(30, res.getVentanaRecallSegundos());
        verify(detalleRepository, never()).idsPedidosEnEspera();
    }

    @Test
    @DisplayName("Desactivar secuenciación en servicio libera al instante los ítems En espera a Pendiente")
    void desactivarSecuenciacionLiberaItemsEnEspera() {
        ConfiguracionCocina actual = new ConfiguracionCocina();
        actual.setSecuenciacionActiva(true);
        when(repository.findById(ConfiguracionCocina.ID_UNICO)).thenReturn(Optional.of(actual));
        when(repository.save(any(ConfiguracionCocina.class))).thenAnswer(i -> i.getArgument(0));

        Rol rolAdmin = new Rol();
        rolAdmin.setCodigo("ADMIN");
        Usuario admin = new Usuario();
        admin.setUsername("admin");
        admin.setNombre("Administrador");
        admin.setApellido("Sistema");
        admin.setRol(rolAdmin);

        CanalVenta canal = new CanalVenta();
        canal.setCodigo("PARA_LLEVAR");
        canal.setNombre("Para Llevar");
        canal.setSlaObjetivoMinutos(15);

        Pedido pedido = new Pedido();
        pedido.setId(7L);
        pedido.setCodigoCorrelativo("CMD-0007");
        pedido.setCanal(canal);

        Estacion bebidas = new Estacion();
        bebidas.setId(4L);
        bebidas.setNombre("Bebidas");
        Plato chicha = new Plato();
        chicha.setNombre("Chicha Morada");

        DetallePedido enEspera = new DetallePedido();
        enEspera.setId(101L);
        enEspera.setPlato(chicha);
        enEspera.setEstacion(bebidas);
        enEspera.setCantidad(1);
        enEspera.setEstadoItem(EstadoItem.EN_ESPERA);
        enEspera.setHoraDisparo(LocalDateTime.now().plusMinutes(8));
        enEspera.setDisparadoEn(LocalDateTime.now());
        pedido.addItem(enEspera);

        DetallePedido yaIniciado = new DetallePedido();
        yaIniciado.setId(102L);
        yaIniciado.setPlato(chicha);
        yaIniciado.setEstacion(bebidas);
        yaIniciado.setCantidad(1);
        yaIniciado.setEstadoItem(EstadoItem.EN_PREPARACION);
        pedido.addItem(yaIniciado);

        when(detalleRepository.idsPedidosEnEspera()).thenReturn(List.of(7L));
        when(usuarioRepository.findByUsername("admin")).thenReturn(Optional.of(admin));
        when(detalleRepository.findByPedidoId(7L)).thenReturn(pedido.getItems());

        ConfiguracionCocinaDto res = service.actualizar(new ConfiguracionCocinaDto(null, false), "admin");

        assertFalse(res.getSecuenciacionActiva());
        assertEquals(EstadoItem.RECIBIDO, enEspera.getEstadoItem());
        assertNull(enEspera.getHoraDisparo());
        assertNull(enEspera.getDisparadoEn());
        assertEquals(EstadoItem.EN_PREPARACION, yaIniciado.getEstadoItem());

        verify(pedidoRepository).bloquearPorId(7L);
        verify(detalleRepository).saveAndFlush(enEspera);
        verify(trazabilidadService).registrarItem(eq(enEspera), eq("EN_ESPERA"), eq("RECIBIDO"), eq(admin), any());

        ArgumentCaptor<NotificadorKds.ItemsKdsEvent> evento = ArgumentCaptor.forClass(NotificadorKds.ItemsKdsEvent.class);
        verify(eventPublisher).publishEvent(evento.capture());
        assertEquals(NotificadorKds.TipoEvento.ITEM_ACTUALIZADO, evento.getValue().tipo());
        assertEquals(1, evento.getValue().items().size());
        assertEquals(101L, evento.getValue().items().get(0).getId());
        assertEquals("RECIBIDO", evento.getValue().items().get(0).getEstado());
    }
}
