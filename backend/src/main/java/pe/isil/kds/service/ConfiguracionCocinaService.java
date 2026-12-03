package pe.isil.kds.service;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pe.isil.kds.dto.ConfiguracionCocinaDto;
import pe.isil.kds.dto.ItemCocinaDto;
import pe.isil.kds.model.ConfiguracionCocina;
import pe.isil.kds.model.DetallePedido;
import pe.isil.kds.model.EstadoItem;
import pe.isil.kds.model.Usuario;
import pe.isil.kds.repository.ConfiguracionCocinaRepository;
import pe.isil.kds.repository.DetallePedidoRepository;
import pe.isil.kds.repository.PedidoRepository;
import pe.isil.kds.repository.UsuarioRepository;

import java.util.ArrayList;
import java.util.List;

/**
 * Configuración de cocina (HU033, HU024). Administra la ventana para deshacer cambios
 * y el interruptor de secuenciación automática; al apagar la secuenciación en servicio,
 * libera de inmediato cualquier ítem retenido en EN_ESPERA hacia RECIBIDO.
 */
@Service
public class ConfiguracionCocinaService {

    private final ConfiguracionCocinaRepository repository;
    private final DetallePedidoRepository detalleRepository;
    private final PedidoRepository pedidoRepository;
    private final UsuarioRepository usuarioRepository;
    private final TrazabilidadService trazabilidadService;
    private final ApplicationEventPublisher eventPublisher;

    public ConfiguracionCocinaService(
            ConfiguracionCocinaRepository repository,
            DetallePedidoRepository detalleRepository,
            PedidoRepository pedidoRepository,
            UsuarioRepository usuarioRepository,
            TrazabilidadService trazabilidadService,
            ApplicationEventPublisher eventPublisher) {
        this.repository = repository;
        this.detalleRepository = detalleRepository;
        this.pedidoRepository = pedidoRepository;
        this.usuarioRepository = usuarioRepository;
        this.trazabilidadService = trazabilidadService;
        this.eventPublisher = eventPublisher;
    }

    @Transactional(readOnly = true)
    public int ventanaRecallSegundos() {
        return repository.findById(ConfiguracionCocina.ID_UNICO)
                .map(ConfiguracionCocina::getVentanaRecallSegundos)
                .orElse(ConfiguracionCocina.VENTANA_RECALL_POR_DEFECTO);
    }

    @Transactional(readOnly = true)
    public boolean secuenciacionActiva() {
        return repository.findById(ConfiguracionCocina.ID_UNICO)
                .map(c -> Boolean.TRUE.equals(c.getSecuenciacionActiva()))
                .orElse(ConfiguracionCocina.SECUENCIACION_POR_DEFECTO);
    }

    @Transactional(readOnly = true)
    public ConfiguracionCocinaDto obtener() {
        ConfiguracionCocina config = repository.findById(ConfiguracionCocina.ID_UNICO)
                .orElseGet(ConfiguracionCocina::new);
        return new ConfiguracionCocinaDto(
                config.getVentanaRecallSegundos(),
                Boolean.TRUE.equals(config.getSecuenciacionActiva()));
    }

    @Transactional
    public ConfiguracionCocinaDto actualizar(ConfiguracionCocinaDto request, String username) {
        if (request == null || (request.getVentanaRecallSegundos() == null && request.getSecuenciacionActiva() == null)) {
            throw new IllegalArgumentException("Debe indicar al menos un parámetro de configuración a actualizar.");
        }
        ConfiguracionCocina configuracion = repository.findById(ConfiguracionCocina.ID_UNICO)
                .orElseGet(ConfiguracionCocina::new);

        if (request.getVentanaRecallSegundos() != null) {
            int ventana = request.getVentanaRecallSegundos();
            if (ventana < ConfiguracionCocina.VENTANA_RECALL_MINIMA
                    || ventana > ConfiguracionCocina.VENTANA_RECALL_MAXIMA) {
                throw new IllegalArgumentException("La ventana para deshacer debe estar entre "
                        + ConfiguracionCocina.VENTANA_RECALL_MINIMA + " y " + ConfiguracionCocina.VENTANA_RECALL_MAXIMA + " segundos.");
            }
            configuracion.setVentanaRecallSegundos(ventana);
        }

        if (request.getSecuenciacionActiva() != null) {
            configuracion.setSecuenciacionActiva(request.getSecuenciacionActiva());
        }

        ConfiguracionCocina guardada = repository.save(configuracion);

        // Si el administrador apaga la sincronización en medio del servicio, liberamos al instante los platos retenidos
        if (Boolean.FALSE.equals(request.getSecuenciacionActiva())) {
            liberarItemsEnEspera(username);
        }

        return new ConfiguracionCocinaDto(
                guardada.getVentanaRecallSegundos(),
                Boolean.TRUE.equals(guardada.getSecuenciacionActiva()));
    }

    private void liberarItemsEnEspera(String username) {
        List<Long> pedidoIds = detalleRepository.idsPedidosEnEspera();
        if (pedidoIds.isEmpty()) {
            return;
        }
        Usuario admin = username != null ? usuarioRepository.findByUsername(username).orElse(null) : null;
        List<ItemCocinaDto> liberados = new ArrayList<>();

        for (Long pedidoId : pedidoIds) {
            // Bloqueamos el pedido para evitar carreras con cocineros tocando un ítem al mismo tiempo
            pedidoRepository.bloquearPorId(pedidoId);
            for (DetallePedido item : detalleRepository.findByPedidoId(pedidoId)) {
                if (item.getEstadoItem() != EstadoItem.EN_ESPERA) {
                    continue;
                }
                item.setEstadoItem(EstadoItem.RECIBIDO);
                item.setHoraDisparo(null);
                item.setDisparadoEn(null);
                detalleRepository.saveAndFlush(item);
                trazabilidadService.registrarItem(item, EstadoItem.EN_ESPERA.name(), EstadoItem.RECIBIDO.name(),
                        admin, "Secuenciación desactivada: plato liberado a Pendiente");
                liberados.add(ItemCocinaMapper.aDto(item));
            }
        }

        if (!liberados.isEmpty()) {
            eventPublisher.publishEvent(new NotificadorKds.ItemsKdsEvent(NotificadorKds.TipoEvento.ITEM_ACTUALIZADO, liberados));
        }
    }
}
