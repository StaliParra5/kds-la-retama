# Documento de Arquitectura Técnica - Sistema KDS

**Proyecto:** Sistema KDS (Kitchen Display System)  
**Entorno de Operación:** Red Local (On-Premise LAN) sin dependencia de Internet  
**Sprint Actual:** Sprint 1 · Fundación y Comandero  
**Versión:** 1.0.0  

---

## 1. Visión General de la Arquitectura

El sistema KDS sigue el patrón arquitectónico de **Monolito Modular Cliente-Servidor Desplegado en Red Local**. Un único servidor on-premise (mini PC o servidor local) aloja la base de datos PostgreSQL 16 y la aplicación Spring Boot 3 con Java 21, sirviendo las APIs REST, el hub de WebSockets (STOMP) y los recursos web estáticos compilados de React. Las estaciones cliente (terminales de sala, cocina y pase) acceden mediante navegadores web configurados en modo kiosco apuntando a la dirección IP local del servidor.

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                       RED LOCAL DEL RESTAURANTE (LAN)                       │
│                                                                             │
│   ┌────────────────────┐   ┌────────────────────┐   ┌───────────────────┐   │
│   │  PC Sala (Mozo)    │   │  PC Cocina/Estación│   │  PC Admin / Pase  │   │
│   │  (Comandero KDS)   │   │  (Plancha, Fríos)  │   │  (Config & SLA)   │   │
│   └─────────┬──────────┘   └─────────┬──────────┘   └─────────┬─────────┘   │
│             │ HTTP / WS              │ HTTP / WS              │ HTTP / WS   │
│             └────────────────┬───────┴────────┬───────────────┘             │
│                              │                │                             │
│                              ▼                ▼                             │
│       ┌─────────────────────────────────────────────────────────────┐       │
│       │             SERVIDOR KDS (Spring Boot 3 + Java 21)          │       │
│       │                                                             │       │
│       │  ┌────────────────────┐            ┌─────────────────────┐  │       │
│       │  │  Recursos Estáticos│            │   Spring Security   │  │       │
│       │  │  (React Vite Build)│            │   (JWT + PIN Auth)  │  │       │
│       │  └────────────────────┘            └─────────────────────┘  │       │
│       │  ┌────────────────────┐            ┌─────────────────────┐  │       │
│       │  │   Controladores    │            │   Hub WebSocket     │  │       │
│       │  │   REST (API v1)    │            │   (STOMP Broker)    │  │       │
│       │  └──────────┬─────────┘            └─────────────────────┘  │       │
│       │             │ Capa de Negocio                               │       │
│       │             ▼                                               │       │
│       │  ┌───────────────────────────────────────────────────────┐  │       │
│       │  │        Servicios de Dominio & Validaciones            │  │       │
│       │  │   (Catálogos, Comandas, Mesas, Canales, Tiempos)      │  │       │
│       │  └──────────────────────────┬────────────────────────────┘  │       │
│       │                             │ Spring Data JPA               │       │
│       │                             ▼                               │       │
│       │  ┌───────────────────────────────────────────────────────┐  │       │
│       │  │             Migraciones Flyway (V1 / V2)              │  │       │
│       │  └──────────────────────────┬────────────────────────────┘  │       │
│       └─────────────────────────────┼───────────────────────────────┘       │
│                                     ▼                                       │
│       ┌─────────────────────────────────────────────────────────────┐       │
│       │                PostgreSQL 16 (Docker / Local)               │       │
│       └─────────────────────────────────────────────────────────────┘       │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Stack Tecnológico Enterprise

### 2.1 Backend (Servidor KDS)
- **Lenguaje:** Java 21 (LTS).
- **Framework:** Spring Boot 3.3.x.
- **Módulos Spring:**
  - `spring-boot-starter-web`: Exposición de endpoints RESTful con manejo centralizado de excepciones (`@ControllerAdvice`).
  - `spring-boot-starter-data-jpa` + `Hibernate 6`: Mapeo objeto-relacional optimizado, soporte para consultas tipadas.
  - `spring-boot-starter-security`: Filtros JWT, autenticación dual por credenciales y PIN con `BCryptPasswordEncoder`.
  - `spring-boot-starter-validation`: Bean Validation (JSR-380) para contratos de entrada.
  - `spring-boot-starter-websocket`: Broker de mensajes en memoria con protocolo STOMP (base para Sprints 2-4).
- **Gestión de Base de Datos:** `Flyway Core 10.x` para migraciones versionadas y sembrado inicial.
- **Documentación API:** `springdoc-openapi-starter-webmvc-ui` (Swagger UI en `/swagger-ui.html`).
- **Build Tool:** Apache Maven 3.9+ con `frontend-maven-plugin` para compilar y empaquetar React en el JAR.

### 2.2 Base de Datos
- **Motor:** PostgreSQL 16 Alpine.
- **Conexión:** Pool de conexiones HikariCP optimizado para concurrencia LAN (mínimo 10 conexiones, máximo 30).

### 2.3 Frontend (Cliente Web KDS)
- **Lenguaje & Entorno:** TypeScript 5.x + Node.js 26.x.
- **Package Manager:** `pnpm` (Regla mandatoria del workspace).
- **Framework UI:** React 19 con Vite 6.x.
- **Motor de Estilos:** Tailwind CSS v3 con tokens semánticos del Design System de Stitch (`Culinary Operations Light`): `surface`, `surface-container-*`, `primary`, `secondary`, `error`, `on-surface`, radios y espaciados de alta densidad.
- **Tipografía:** Plus Jakarta Sans (encabezados, badges, KPIs) e Inter (textos, números tabulares, modificadores).
- **Iconografía:** Material Symbols Outlined (iconos estándar de Google para operaciones de cocina).
- **Gestión de Estado & Red:** TanStack React Query (v5) + Axios + React Context para autenticación y notificaciones Toast.
- **Linter & Formatter:** Biome (`biome.json`).

### 2.4 Infraestructura y Despliegue Local
- **Contenedores:** Docker Compose con `postgres:16-alpine` y contenedor de Backend (`eclipse-temurin:21-jdk`).
- **Modo Kiosco:** Navegadores basados en Chromium (Chrome / Edge) en pantalla completa en terminales de sala y cocina.

---

## 3. Architecture Decision Records (ADRs)

### ADR-01: Monorepo Modular con Frontend Servido desde Spring Boot
- **Contexto:** En un restaurante local, el personal no debe gestionar múltiples servicios ni servidores Node.js.
- **Decisión:** Monorepo con carpetas `backend/` y `frontend/`. Durante el desarrollo, Vite corre con hot reload apuntando al proxy `localhost:8080`. En empaquetado final (`mvn clean package`), `frontend-maven-plugin` ejecuta `pnpm run build` y copia los estáticos a `backend/src/main/resources/static/`.
- **Consecuencia:** Se genera un único archivo ejecutable JAR o contenedor Docker autocontenido que sirve frontend y backend en el puerto `8080`.

### ADR-02: Autenticación Dual (PIN de Estación vs Usuario/Contraseña Admin)
- **Contexto:** HU001 exige acceso en menos de 2 segundos para cocineros con PIN de 4 dígitos en estaciones, pero alta seguridad para administradores.
- **Decisión:** Implementar dos flujos de autenticación bajo Spring Security:
  1. `/api/v1/auth/login-admin`: Requiere `username` y `password`, emite JWT con rol `ROLE_ADMIN` o `ROLE_EXPEDIDOR`.
  2. `/api/v1/auth/login-pin`: Requiere `pin` (4 dígitos) y opcionalmente `stationId`, busca usuario asignado y emite JWT con rol `ROLE_COCINERO` o `ROLE_MOZO`.
- **Consecuencia:** Se desacopla la ergonomía táctil rápida del personal de cocina de la seguridad requerida para parametrización.

### ADR-03: Migración de MUI a Tailwind CSS con Design Tokens de Google Stitch
- **Contexto:** Los prototipos interactivos del proyecto Stitch `11881567410534928871` ("La Retama KDS Prototype") utilizan clases semánticas de Tailwind CSS, fuentes tipográficas Plus Jakarta Sans/Inter y Material Symbols. MUI añade sobrecarga innecesaria en el bundle para terminales embebidas de cocina.
- **Decisión:** Reemplazar Material-UI completamente por Tailwind CSS v3, configurando el tema extendido con la paleta cromática, espaciados táctiles y tipografías exactas de Google Stitch.
- **Consecuencia:** Rendimiento de renderizado instantáneo en pantallas táctiles de cocina, reducción del peso del bundle JS en más del 65% y fidelidad visual 1:1 con el diseño aprobado.

### ADR-04: Migraciones Flyway con Datos de 'La Retama'
- **Contexto:** El proyecto debe ser demostrable de inmediato con platos típicos peruanos, tiempos y estaciones reales.
- **Decisión:** Separar migraciones en:
  - `V1__init_schema.sql`: Creación de tablas, claves foráneas, restricciones de unicidad e índices.
  - `V2__seed_retama_data.sql`: Carga de usuarios de prueba, estaciones (Plancha, Fríos, Frituras, Bebidas), canales (Salón, Para Llevar, Delivery con SLA) y más de 20 platos iniciales con tiempos estándar.
- **Consecuencia:** Base de datos reproducible al 100% en cualquier máquina sin pasos manuales.

---

## 4. Design System y Especificación UI/UX

### 4.1 Paleta Cromática Semántica
- **Fondo General:** Slate 50 (`#f8fafc`).
- **Superficie de Tarjetas:** White (`#ffffff`) con bordes Slate 200 (`#e2e8f0`).
- **Texto Principal:** Slate 900 (`#0f172a`).
- **Texto Secundario:** Slate 500 (`#64748b`).
- **Color de Acento Primario:** Amber 600 (`#d97706`), hover Amber 700 (`#b45309`).
- **Éxito / Listo:** Emerald 600 (`#059669`), fondo Emerald 50 (`#ecfdf5`).
- **Peligro / Cancelado:** Rose 600 (`#e11d48`), fondo Rose 50 (`#fff1f2`).
- **Alerta / En Espera:** Amber 500 (`#f59e0b`), fondo Amber 50 (`#fffbeb`).

### 4.2 Matriz de los 5 Estados de UI
1. **Loaded (Estado Nominal):** Renderizado completo de la grilla de platos, tarjetas con badges y precios.
2. **Skeleton (Carga Inicial):** Marcadores de posición de pulso suave en tarjetas de platos y categorías durante la obtención de datos.
3. **Empty (Sin Datos):** Mensaje visual ilustrado cuando no hay platos en una categoría seleccionada o el carrito está vacío.
4. **Error:** Banner amigable con botón de reintento ante fallos de conexión o validaciones de backend.
5. **Interactive:** Respuestas táctiles inmediatas (ripple effect, elevación sutil de tarjeta y conteo numérico instantáneo).

---

## 5. Estrategia de Calidad, Testing y Pre-commits

- **Frontend:** Configuración de `biome.json` con reglas estrictas de linting y formateo para TypeScript/React.
- **Backend:** Compilación con flags estrictos en Maven (`-Werror` opcional en CI), pruebas unitarias con JUnit 5 + Mockito en capa de servicio y pruebas de integración con `@SpringBootTest` para endpoints clave.
- **Pipeline CI (GitHub Actions):** Flujo de verificación automática en cada pull request:
  1. `frontend-check`: Verificación de sintaxis y tipos (`tsc --noEmit`, `biome check`).
  2. `backend-check`: Compilación con Maven y ejecución de tests unitarios de Spring Boot.

---

## 6. Arquitectura de Evolución Analítica y Sidebar Admin (Sprint 5)

### ADR-05: Navegación Dual (`AdminSidebar` Izquierda vs `TopAppBar` Operativa)
- **Contexto:** Las pantallas administrativas crecieron (Salón, Catálogo, Estaciones, Mesas, Mozos, Canales, Configuración, Mi clave y 4 Reportes), saturando la barra superior horizontal. En contraste, las pantallas táctiles de salón y cocina (`/comandero`, `/cocina`, `/pase`) requieren el 100 % del ancho horizontal para tarjetas y comandas.
- **Decisión:** Introducir un componente contenedor `AdminLayout` con barra lateral izquierda fija (`AdminSidebar`, ~240 px en escritorio `lg+` y menú deslizable en tablet/móvil) para todas las rutas `/admin/*`, manteniendo `TopAppBar` exclusivamente en vistas operativas.
- **Consecuencia:** Mayor espacio vertical útil en tablas y gráficos analíticos, agrupación clara por categorías (`Reportes`, `Salón y Menú`, `Sistema`) y acceso inmediato sin submenús superpuestos sobre controles de fecha o reloj.

### ADR-06: Tablero Analítico de 3 Zonas con Cajita de Contraste (`Preparación` y Reportes)
- **Contexto:** Las vistas previas de reportes (en especial `Preparación por plato y estación`) ordenaban los datos alfabéticamente y apilaban todos los platos en un único gráfico, ocultando cuellos de botella críticos y sin cruzar los resultados contra día de la semana, turno horario o canal de venta.
- **Decisión:** Estandarizar los 4 reportes administrativos bajo una arquitectura visual de 3 zonas sobre el diseño *Culinary Operations Light* (`kdsThemeTokens`), manteniendo lenguaje formal gastronómico:
  1. **Cabecera y Macro KPIs:** Rango de fechas (`Desde` / `Hasta`), filtros del reporte, botón `Exportar a Excel` y 4 tarjetas de indicadores macro medibles (`% dentro del objetivo`, `Promedio real vs objetivo`, `Turno más crítico`, `Día más crítico` / `Volumen total`).
  2. **Columna Izquierda (Tabla Seleccionable):** Lista compacta ordenada por criticidad/desviación descendente con casillas de selección múltiple (`seleccionados[]`) e insignias semafóricas (`A tiempo`, `En alerta`, `Crítico`).
  3. **Columna Derecha Apilada:**
     - **Superior:** Gráfica principal enfocada (ej. `Top 10 platos con mayor desviación` con opción `Ver todos`) para evitar solapamiento de etiquetas.
     - **Media ("Cajita de Contraste"):** Selector tipo píldoras para elegir la dimensión de contraste (`Por día de semana`, `Por turno horario`, `Por canal de venta`, `Evolución diaria`, y `Por responsable` en Anulaciones) junto con el indicador de los elementos seleccionados en la tabla.
     - **Inferior:** Gráfica dual comparativa (`Seleccionado(s)` vs `Resto / Referencia` vs `Objetivo`) + tarjetas de hallazgos medibles (brechas, picos y variaciones reales).

### 6.1 Matriz de los 5 Estados en Paneles Analíticos
1. **Loaded:** Tabla ordenada, gráfica enfocada y contraste sincronizado.
2. **Skeleton:** Esqueletos proporcionales para KPIs, filas de tabla y bloques de gráfica (evitando saltos de diseño).
3. **Empty:** Estado ilustrado cuando el rango o filtro de estación no arroja registros, o cuando la selección requiere datos válidos (con CTA para limpiar filtros).
4. **Error:** Alerta descriptiva en lenguaje de usuario con botón `Reintentar` (`refetch`).
5. **Interactive:** Selección/deselección de filas en tiempo real con resaltado accesible (`focus-visible`, ARIA `aria-pressed` / checkboxes) y cambio instantáneo de dimensión en la cajita de contraste con caché en React Query.
