package pe.isil.kds.service;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pe.isil.kds.dto.ItemCocinaDto;
import pe.isil.kds.model.DetallePedido;
import pe.isil.kds.model.EstadoItem;
import pe.isil.kds.repository.DetallePedidoRepository;
import pe.isil.kds.repository.PedidoRepository;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * Parte automática del motor de secuenciación (HU022 Esc. 3): cuando llega la hora de disparo de un ítem En espera,
 * registra la transición a "Disparar ahora" con el Sistema como responsable (sin usuario).
 *
 * - El ítem sigue En espera en su estado: "Disparar ahora" es el aviso de que ya puede empezarse sin confirmar nada
 *   (la estación lo muestra al llegar la hora). Lo que se persiste es la transición, una sola vez por ítem
 *   (columna disparado_en), aunque el servidor se reinicie o la tarea corra varias veces.
 * - Un ítem que el cocinero inició antes de su hora (inicio anticipado) ya no está En espera y no se registra.
 * - Los pedidos se bloquean (FOR UPDATE) igual que en los cambios de estado, y se avisa a las pantallas.
 */
@Service
public class DisparoAutomaticoService {

    public static final String ESTADO_DISPARAR_AHORA = "DISPARAR_AHORA";

    private final DetallePedidoRepository detalleRepository;
    private final PedidoRepository pedidoRepository;
    private final TrazabilidadService trazabilidadService;
    private final ApplicationEventPublisher eventPublisher;
    private final ConfiguracionCocinaService configuracionCocina;
    private final Clock reloj;

    public DisparoAutomaticoService(DetallePedidoRepository detalleRepository, PedidoRepository pedidoRepository,
                                    TrazabilidadService trazabilidadService, ApplicationEventPublisher eventPublisher,
                                    ConfiguracionCocinaService configuracionCocina, Clock reloj) {
        this.detalleRepository = detalleRepository;
        this.pedidoRepository = pedidoRepository;
        this.trazabilidadService = trazabilidadService;
        this.eventPublisher = eventPublisher;
        this.configuracionCocina = configuracionCocina;
        this.reloj = reloj;
    }

    /** Revisa cada pocos segundos los ítems cuya hora de disparo ya llegó. Devuelve cuántos registró. */
    @Scheduled(initialDelayString = "${kds.secuenciacion.retraso-inicial-ms:5000}",
            fixedDelayString = "${kds.secuenciacion.intervalo-ms:5000}")
    @Transactional
    public int dispararVencidos() {
        // Si la secuenciación está apagada, evitamos consultar la base periódicamente sin necesidad
        if (!configuracionCocina.secuenciacionActiva()) {
            return 0;
        }
        LocalDateTime ahora = LocalDateTime.now(reloj);
        List<ItemCocinaDto> avisos = new ArrayList<>();
        for (Long pedidoId : detalleRepository.idsPedidosConDisparoVencido(ahora)) {
            // Con el pedido bloqueado se vuelve a leer: otra solicitud pudo iniciar el ítem mientras tanto
            pedidoRepository.bloquearPorId(pedidoId);
            for (DetallePedido item : detalleRepository.findByPedidoId(pedidoId)) {
                if (item.getEstadoItem() != EstadoItem.EN_ESPERA || item.getDisparadoEn() != null
                        || item.getHoraDisparo() == null || item.getHoraDisparo().isAfter(ahora)) {
                    continue;
                }
                item.setDisparadoEn(ahora);
                detalleRepository.save(item);
                trazabilidadService.registrarItem(item, EstadoItem.EN_ESPERA.name(), ESTADO_DISPARAR_AHORA, null,
                        "Hora de disparo alcanzada (motor de secuenciación)");
                avisos.add(ItemCocinaMapper.aDto(item));
            }
        }
        if (!avisos.isEmpty()) {
            eventPublisher.publishEvent(new NotificadorKds.ItemsKdsEvent(NotificadorKds.TipoEvento.ITEM_ACTUALIZADO, avisos));
        }
        return avisos.size();
    }
}
