package pe.isil.kds.repository;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import pe.isil.kds.model.DetallePedido;
import pe.isil.kds.model.EstadoItem;
import java.util.List;
import java.util.Optional;

@Repository
public interface DetallePedidoRepository extends JpaRepository<DetallePedido, Long> {
    List<DetallePedido> findByPedidoId(Long pedidoId);

    @Query("SELECT d.pedido.id FROM DetallePedido d WHERE d.id = :id")
    Optional<Long> findPedidoIdById(@Param("id") Long id);
    // Cola activa de una estación, en orden de llegada a cocina
    // Los ítems hermanos del pedido (para contar los de otras estaciones) se cargan por lotes
    // gracias a hibernate.default_batch_fetch_size, sin multiplicar las filas de la cola
    @EntityGraph(attributePaths = {"pedido", "plato", "estacion"})
    List<DetallePedido> findByEstacionIdAndEstadoItemInOrderByPedidoFechaEnvioCocinaAscIdAsc(Long estacionId, List<EstadoItem> estados);

    // HU022 Esc. 3: pedidos con algún ítem En espera cuya hora de disparo ya llegó y aún no se registró
    @Query("SELECT DISTINCT d.pedido.id FROM DetallePedido d WHERE d.estadoItem = pe.isil.kds.model.EstadoItem.EN_ESPERA "
            + "AND d.disparadoEn IS NULL AND d.horaDisparo <= :ahora ORDER BY d.pedido.id")
    List<Long> idsPedidosConDisparoVencido(@Param("ahora") java.time.LocalDateTime ahora);

    // Al desactivar la secuenciación en pleno servicio, se localizan los pedidos con ítems retenidos para liberarlos
    @Query("SELECT DISTINCT d.pedido.id FROM DetallePedido d WHERE d.estadoItem = pe.isil.kds.model.EstadoItem.EN_ESPERA ORDER BY d.pedido.id")
    List<Long> idsPedidosEnEspera();

    // Ítems de todas las estaciones en un estado (el pase lista los Listos), en orden de llegada a cocina
    @EntityGraph(attributePaths = {"pedido", "plato", "estacion"})
    List<DetallePedido> findByEstadoItemOrderByPedidoFechaEnvioCocinaAscIdAsc(EstadoItem estado);
}
