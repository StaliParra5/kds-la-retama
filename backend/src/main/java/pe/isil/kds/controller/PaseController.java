package pe.isil.kds.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import pe.isil.kds.dto.ItemCocinaDto;
import pe.isil.kds.dto.PasePedidoDto;
import pe.isil.kds.security.SesionKds;
import pe.isil.kds.service.CicloVidaItemService;
import pe.isil.kds.service.PaseService;

import java.util.List;

/**
 * Vista de pase y despacho por pedido (HU027).
 */
@Tag(name = "Pase", description = "Pedidos por despachar y despacho del pedido completo")
@RestController
@RequestMapping("/api/v1")
public class PaseController {

    private final PaseService paseService;
    private final CicloVidaItemService cicloVidaItemService;

    public PaseController(PaseService paseService, CicloVidaItemService cicloVidaItemService) {
        this.paseService = paseService;
        this.cicloVidaItemService = cicloVidaItemService;
    }

    @Operation(summary = "Pedidos con ítems listos, con todos sus ítems y su completitud; el que más espera primero (HU027, Expedidor/Admin)")
    @PreAuthorize("hasAnyRole('EXPEDIDOR', 'ADMIN')")
    @GetMapping("/pase")
    public ResponseEntity<List<PasePedidoDto>> pase() {
        return ResponseEntity.ok(paseService.listar());
    }

    @Operation(summary = "Despachar un pedido completo: pasa todos sus ítems listos a Despachado (HU027, Expedidor/Admin)")
    @PreAuthorize("hasAnyRole('EXPEDIDOR', 'ADMIN')")
    @PostMapping("/pedidos/{id}/despacho")
    public ResponseEntity<List<ItemCocinaDto>> despachar(@PathVariable Long id, Authentication authentication) {
        return ResponseEntity.ok(cicloVidaItemService.despacharPedido(id, SesionKds.de(authentication)));
    }
}
