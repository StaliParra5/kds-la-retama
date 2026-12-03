package pe.isil.kds.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import pe.isil.kds.dto.ConfiguracionCocinaDto;
import pe.isil.kds.service.ConfiguracionCocinaService;

/**
 * Configuración de cocina (HU033 y HU024). La consulta es para cualquier usuario con sesión (cocina lee
 * la ventana de "Deshacer"); modificar la ventana o la sincronización automática requiere rol ADMIN.
 */
@Tag(name = "Configuración de cocina", description = "Ventana para deshacer cambios de estado y sincronización de platos")
@RestController
@RequestMapping("/api/v1/configuracion/cocina")
public class ConfiguracionCocinaController {

    private final ConfiguracionCocinaService service;

    public ConfiguracionCocinaController(ConfiguracionCocinaService service) {
        this.service = service;
    }

    @Operation(summary = "Consultar ventana de deshacer (HU033) y estado de secuenciación en cocina (HU024)")
    @GetMapping
    public ResponseEntity<ConfiguracionCocinaDto> obtener() {
        return ResponseEntity.ok(service.obtener());
    }

    @Operation(summary = "Actualizar ventana de deshacer (5–120 s) y/o activar o desactivar la secuenciación automática (Admin)")
    @PreAuthorize("hasRole('ADMIN')")
    @PutMapping
    public ResponseEntity<ConfiguracionCocinaDto> actualizar(
            @Valid @RequestBody ConfiguracionCocinaDto request,
            Authentication authentication) {
        // Se pasa la identidad del admin para auditar en historial si apaga la secuenciación y libera ítems
        String username = authentication != null ? authentication.getName() : null;
        return ResponseEntity.ok(service.actualizar(request, username));
    }
}
