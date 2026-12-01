package pe.isil.kds.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import pe.isil.kds.model.EstadoPedido;
import pe.isil.kds.model.Pedido;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface PedidoRepository extends JpaRepository<Pedido, Long> {
    Optional<Pedido> findByCodigoCorrelativo(String codigoCorrelativo);

    Optional<Pedido> findByClaveIdempotencia(String claveIdempotencia);

    // SELECT ... FOR UPDATE: serializa los cambios de estado de los ítems de un mismo pedido
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM Pedido p WHERE p.id = :id")
    Optional<Pedido> bloquearPorId(@Param("id") Long id);
    List<Pedido> findByEstado(EstadoPedido estado);

    // HU020/HU032: pedidos externos recientes con sus ítems, canal y autor en una sola consulta (sin N+1)
    @org.springframework.data.jpa.repository.EntityGraph(attributePaths = {"items", "canal", "usuario"})
    List<Pedido> findByRegistroExternoTrueAndCreatedAtGreaterThanEqualOrderByCreatedAtDesc(LocalDateTime desde);
    // HU027: pedidos del pase con sus ítems, canal y mesa en una sola consulta
    @org.springframework.data.jpa.repository.EntityGraph(attributePaths = {"items", "canal", "mesa"})
    List<Pedido> findByEstadoIn(java.util.Collection<EstadoPedido> estados);

    List<Pedido> findByEstadoInOrderByCreatedAtAsc(List<EstadoPedido> estados);

    boolean existsByUsuarioId(Long usuarioId);

    // HU042: pedidos (de cualquier mozo) en mesas que el mozo abrió o liberó
    @Query("SELECT COUNT(p) > 0 FROM Pedido p JOIN p.atencion a LEFT JOIN a.liberadaPor lp "
            + "WHERE a.mozo.id = :mozoId OR lp.id = :mozoId")
    boolean existsEnAtencionesDelMozo(@Param("mozoId") Long mozoId);

    List<Pedido> findByAtencionIdOrderByCreatedAtAsc(Long atencionId);

    // HU021 Esc. 4: cuántas comandas tiene ya la atención, para numerar la adición (sin cargarlas a memoria)
    long countByAtencionId(Long atencionId);

    // HU034: pedido externo ya recibido con ese número de orden en el canal (el más antiguo si hubiera varios)
    Optional<Pedido> findFirstByCanalIdAndNumeroOrdenExternoOrderByIdAsc(Long canalId, String numeroOrdenExterno);

    // Vista de salón (HU048): pedidos de varias atenciones con sus ítems en una sola consulta
    @org.springframework.data.jpa.repository.EntityGraph(attributePaths = {"items", "atencion"})
    List<Pedido> findByAtencionIdIn(java.util.Collection<Long> atencionIds);

    @Query("SELECT DISTINCT p.usuario.id FROM Pedido p WHERE p.usuario.id IN :ids")
    List<Long> idsUsuariosConPedidos(@Param("ids") List<Long> ids);

    @Query("SELECT COUNT(p) FROM Pedido p WHERE p.createdAt >= :desde")
    long countPedidosDesde(LocalDateTime desde);

    // Consulta nativa atómica contra la secuencia PostgreSQL para evitar race-conditions en concurrencia alta
    @Query(value = "SELECT nextval('seq_pedido_correlativo')", nativeQuery = true)
    Long obtenerSiguienteValorSecuencia();
}
