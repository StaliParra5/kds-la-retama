package pe.isil.kds.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pe.isil.kds.dto.ItemCocinaDto;
import pe.isil.kds.dto.PasePedidoDto;
import pe.isil.kds.model.DetallePedido;
import pe.isil.kds.model.EstadoItem;
import pe.isil.kds.model.EstadoPedido;
import pe.isil.kds.model.Pedido;
import pe.isil.kds.repository.PedidoRepository;

import java.time.ZoneId;
import java.util.Comparator;
import java.util.List;

/**
 * Vista de pase (HU027): los pedidos con al menos un ítem listo, completos o no.
 * Orden: primero los completos (los que ya se pueden despachar), el que más espera arriba (HU027 Esc. 5);
 * después los incompletos, por antigüedad de su ingreso a cocina.
 */
@Service
public class PaseService {

    private final PedidoRepository pedidoRepository;

    public PaseService(PedidoRepository pedidoRepository) {
        this.pedidoRepository = pedidoRepository;
    }

    @Transactional(readOnly = true)
    public List<PasePedidoDto> listar() {
        return pedidoRepository.findByEstadoIn(List.of(EstadoPedido.EN_PREPARACION, EstadoPedido.LISTO)).stream()
                .filter(p -> p.getItems().stream().anyMatch(i -> i.getEstadoItem() == EstadoItem.LISTO))
                .sorted(ORDEN)
                .map(PaseService::aDto)
                .toList();
    }

    private static final Comparator<Pedido> ORDEN = Comparator
            .comparing((Pedido p) -> p.getEstado() != EstadoPedido.LISTO)
            .thenComparing(p -> p.getEstado() == EstadoPedido.LISTO && p.getFechaListo() != null
                    ? p.getFechaListo() : p.getFechaEnvioCocina(), Comparator.nullsLast(Comparator.naturalOrder()))
            .thenComparing(Pedido::getId);

    static PasePedidoDto aDto(Pedido pedido) {
        List<DetallePedido> vigentes = pedido.getItems().stream()
                .filter(i -> i.getEstadoItem() != EstadoItem.ANULADO)
                .sorted(Comparator.comparing(DetallePedido::getId))
                .toList();
        int listos = (int) vigentes.stream().filter(i -> i.getEstadoItem() == EstadoItem.LISTO).count();
        boolean completo = pedido.getEstado() == EstadoPedido.LISTO;
        List<ItemCocinaDto> items = vigentes.stream().map(ItemCocinaMapper::aDto).toList();
        return new PasePedidoDto(
                pedido.getId(),
                pedido.getCodigoCorrelativo(),
                pedido.getEstado().name(),
                completo,
                vigentes.size(),
                listos,
                completo && pedido.getFechaListo() != null
                        ? pedido.getFechaListo().atZone(ZoneId.systemDefault()).toInstant().toEpochMilli() : null,
                pedido.getClienteDireccion(),
                items);
    }
}
