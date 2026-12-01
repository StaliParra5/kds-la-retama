package pe.isil.kds.dto;

import java.util.List;

/**
 * Pedido tal como lo ve el expedidor en el pase (HU027): todos sus ítems vigentes con su estado, para resaltar
 * los que faltan, y la hora en que quedó completo. Los datos del destino (mesa, zona, cliente, canal, orden del
 * agregador) viajan en cada ítem; la dirección de entrega solo la necesita el pase.
 */
public record PasePedidoDto(
        Long pedidoId,
        String codigoPedido,
        String estadoPedido,
        boolean completo,
        int itemsVigentes,
        int itemsListos,
        // HU027 Esc. 5: instante en que el pedido quedó completo; null mientras le falten ítems
        Long fechaListoEpochMs,
        // HU027 Esc. 6: dirección de un delivery propio
        String clienteDireccion,
        // HU026 Esc. 4: ítems de adiciones posteriores de la mesa que siguen en cocina; con ellos el pedido no está completo
        int itemsAdicionPendientes,
        List<ItemCocinaDto> items) {}
