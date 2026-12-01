package pe.isil.kds.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Clock;

/**
 * Reloj del servidor inyectable (Sprint 4). Los servicios que calculan horas (hora de disparo, despacho, reportes)
 * lo reciben en lugar de llamar a {@code LocalDateTime.now()}, para probarlos con una hora fija.
 *
 * Usa la zona por defecto de la JVM, que {@code KdsApplication} fija desde KDS_ZONA_HORARIA (America/Lima).
 */
@Configuration
public class ClockConfig {

    @Bean
    public Clock relojServidor() {
        return Clock.systemDefaultZone();
    }
}
