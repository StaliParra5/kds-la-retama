# Plan de Tareas - Sprint 1: Fundación y Comandero

**Proyecto:** Sistema KDS (Kitchen Display System)  
**Metodología:** Scrum / Spec-Driven Development (SDD)  
**Capacidad Comprometida:** 12.5 días-persona  
**Versión:** 1.0.0  

---

## Estructura de Tareas por Rol y Fase

```
┌────────────────────────────────────────────────────────────────────────┐
│               FASE 0: BOOTSTRAP Y ARQUITECTURA BASE (QA)               │
│      Monorepo + Docker Compose + Flyway + Biome + Vite + Maven         │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
           ┌────────────────────────┴────────────────────────┐
           ▼                                                 ▼
┌──────────────────────────────────────┐  ┌──────────────────────────────────────┐
│  FASE 1: BACKEND CORE (B1 & B2)      │  │  FASE 2: FRONTEND CORE (F1 & F2)     │
│  - B1: Seguridad, JWT & PIN          │  │  - F2: Theme MUI, Layout, Catálogo   │
│  - B2: Estaciones, Mesas, Canales    │  │  - F1: Comandero, Búsqueda, Carrito  │
└──────────────────┬───────────────────┘  └──────────────────┬───────────────────┘
                   │                                         │
                   └────────────────────┬────────────────────┘
                                        ▼
┌────────────────────────────────────────────────────────────────────────┐
│             FASE 3: INTEGRACIÓN, VALIDACIÓN E-2-E Y DEMO               │
│      Empaquetado LAN, verificación DoD, pruebas y puesta en marcha     │
└────────────────────────────────────────────────────────────────────────┘
```

---

## Fase 0: Setup de Infraestructura, Calidad y Monorepo [QA]

- [x] **TASK-001 [IAC] [QA] Inicialización del Monorepo y Estructura de Carpetas**
  - Crear directorios `backend/` y `frontend/`.
  - Configurar `.dockerignore` y `.gitignore` en la raíz y en cada subdirectorio.
  - Configurar `compose.local.yml` con servicio PostgreSQL 16 y red interna.
  - Criterio de Aceptación: `docker compose -f compose.local.yml up -d db` levanta Postgres en puerto 5432 saludable.

- [x] **TASK-002 [QA] Configuración de Calidad Frontend (Biome & TypeScript)**
  - Inicializar proyecto React + Vite + TypeScript en `frontend/` usando `pnpm`.
  - Configurar `biome.json` con linter y formatter (indentación 2 espacios, comillas simples/dobles estandarizadas).
  - Agregar scripts en `package.json`: `"lint": "biome check ."` y `"format": "biome format --write ."`.
  - Criterio de Aceptación: `pnpm lint` ejecuta limpiamente sobre el código base sin errores.

- [x] **TASK-003 [IAC] [QA] Configuración de Maven Multi-etapa y Empaquetado Híbrido**
  - Configurar `pom.xml` en `backend/` con Java 21, Spring Boot 3.3.x y dependencias oficiales.
  - Configurar `frontend-maven-plugin` para compilar el frontend (`pnpm build`) e insertar los estáticos en `src/main/resources/static`.
  - Configurar Dockerfile multi-stage para producción on-premise en mini PC.
  - Criterio de Aceptación: La compilación genera un `.jar` que sirve la API en `/api/**` y el index HTML en `/`.

- [x] **TASK-004 [QA] Configuración de Migraciones Flyway y Sembrado de La Retama**
  - Crear script `V1__init_schema.sql` con DDL completo de todas las tablas de Sprint 1 y 2.
  - Crear script `V2__seed_retama_data.sql` con datos reales de La Retama:
    - 4 roles (`ADMIN`, `MOZO`, `COCINERO`, `EXPEDIDOR`).
    - 4 usuarios demo con passwords y PINs hasheados.
    - 4 estaciones activas (`PLANCHA`, `FRIOS`, `CALIENTES`, `BEBIDAS`).
    - 3 zonas y 15 mesas.
    - 3 canales de venta (`SALON`, `PARA_LLEVAR`, `DELIVERY`) con SLAs (15 min, 15 min, 30 min).
    - 4 categorías y 20+ platos tradicionales con precios y tiempos estándar.
  - Criterio de Aceptación: Al levantar el backend, Flyway ejecuta ambas migraciones sin errores en PostgreSQL.

---

## Fase 1: Backend - Autenticación, Seguridad y Maestros [B1 & B2]

- [x] **TASK-010 [BE] [B1] Implementación de Seguridad Spring Security y JWT (HU001)**
  - Configurar `SecurityFilterChain`, `JwtTokenProvider`, filtro `JwtAuthenticationFilter` y `BCryptPasswordEncoder`.
  - Implementar DTOs y servicio de autenticación para login administrativo (`POST /api/v1/auth/login-admin`).
  - Implementar login rápido por PIN de 4 dígitos para cocina y estaciones (`POST /api/v1/auth/login-pin`).
  - Criterio de Aceptación: Credenciales correctas retornan JWT con claim de rol; credenciales incorrectas retornan 401 Unauthorized.

- [x] **TASK-011 [BE] [B1] Control de Roles y Accesos RBAC (HU002)**
  - Anotar endpoints con `@PreAuthorize("hasRole('ADMIN')")`, `@PreAuthorize("hasAnyRole('MOZO', 'ADMIN')")`, etc.
  - Bloquear acceso a configuración y reportes para usuarios con rol `COCINERO`.
  - Implementar endpoint para listado y gestión de usuarios/roles (`GET /api/v1/usuarios`, `PUT /api/v1/usuarios/{id}/rol`).
  - Criterio de Aceptación: Usuario con rol `COCINERO` recibe 403 Forbidden al consultar `/api/v1/admin/**`.

- [x] **TASK-012 [BE] [B2] Configuración de Estaciones de Cocina (HU004)**
  - Crear entidad `Estacion`, repositorio Spring Data JPA y `EstacionService`.
  - Implementar endpoints REST: `GET /api/v1/estaciones`, `POST /api/v1/estaciones`, `PUT /api/v1/estaciones/{id}`.
  - Validar unicidad del código de estación y obligatoriedad de nombre.
  - Criterio de Aceptación: CRUD completo operativo con pruebas unitarias en `EstacionServiceTest`.

- [x] **TASK-013 [BE] [B2] Configuración de Canales de Venta y SLA (RF-CFG-04)**
  - Crear entidad `CanalVenta`, repositorio y endpoints: `GET /api/v1/canales`, `PUT /api/v1/canales/{id}/sla`.
  - Validar que el SLA sea un número entero estrictamente mayor a 0.
  - Criterio de Aceptación: Actualización exitosa del SLA de canal y persistencia verificable.

- [x] **TASK-014 [BE] [B2] Gestión de Zonas y Mesas de Salón (HU005)**
  - Crear entidades `Zona` y `Mesa` con relación `@ManyToOne`.
  - Implementar endpoints: `GET /api/v1/zonas`, `GET /api/v1/zonas/{id}/mesas`, `POST /api/v1/mesas`.
  - Implementar validación de unicidad de `numero_mesa` por zona.
  - Criterio de Aceptación: Intento de registrar dos mesas con el mismo número en la misma zona retorna 409 Conflict.

- [x] **TASK-015 [BE] [B2] Catálogo de Platos y Tiempo Estándar (HU003 & HU023)**
  - Crear entidades `CategoriaPlato` y `Plato` con relaciones a categoría y estación.
  - Implementar endpoints: `GET /api/v1/platos` (con filtros `categoriaId`, `search`, `disponible`), `POST /api/v1/platos`, `PUT /api/v1/platos/{id}`.
  - Validar que `tiempoEstandarMinutos > 0`, `precio >= 0` y `estacionId != null`.
  - Criterio de Aceptación: Registro de plato sin estación o con tiempo 0 es rechazado con 400 Bad Request.

- [x] **TASK-016 [BE] [B1] Apertura y Registro de Comandas en Sala (HU006)**
  - Crear entidad `Pedido` y `DetallePedido`.
  - Implementar generador de código correlativo correlativo (ej: `CMD-101`).
  - Implementar endpoint `POST /api/v1/pedidos` para apertura de comanda borrador.
  - Validar que si `canal = SALON`, el campo `mesaId` es mandatorio.
  - Criterio de Aceptación: Comanda de salón sin mesa es rechazada; con mesa se guarda en estado `BORRADOR`.

---

## Fase 2: Frontend - UI/UX, Componentes y Flujos de Sala [F1 & F2]

- [x] **TASK-020 [FE] [F2] Configuración del Tema MUI con Design Tokens de KDS Previsualización**
  - Instalar Material UI (`@mui/material`, `@emotion/react`, `@emotion/styled`) y FontAwesome/Lucide.
  - Configurar tema personalizado (`kdsTheme.ts`) con tipografía Inter, paleta Slate/Amber y estilos globales idénticos a los HTML de `KDS_PREVISUALIZACION`.
  - Criterio de Aceptación: Componentes de MUI adoptan automáticamente los colores Slate/Amber y bordes del prototipo.

- [x] **TASK-021 [FE] [F2] Layout Base, Topbar y Navegación por Rol**
  - Implementar componente `KdsHeader` con logo KDS, indicador de estado online, marca de agua de La Retama y selector/badge de usuario activo.
  - Configurar enrutador React Router con rutas protegidas (`/login`, `/comandero`, `/cocina`, `/admin`).
  - Criterio de Aceptación: Redirección automática a la vista correspondiente según el rol del usuario autenticado.

- [x] **TASK-022 [FE] [F2] Pantalla de Login Dual (HU001)**
  - Replicar fielmente el diseño de `01_login_kds.html` con dos pestañas:
    - Pestaña 1: Ingreso Rápido con PIN táctil (teclado numérico 0-9 para cocineros).
    - Pestaña 2: Acceso Administrativo (Usuario y Contraseña con botón mostrar/ocultar).
  - Manejo de estados de carga, credenciales inválidas y guardado del token JWT en `localStorage`.
  - Criterio de Aceptación: Cocinero ingresa con "1234" a cocina; administrador ingresa con credenciales a administración.

- [x] **TASK-023 [FE] [F2] Módulo de Administración: Gestión de Catálogo de Platos (HU003 & HU023)**
  - Replicar la interfaz de `08_admin_productos_kds.html`:
    - Barra superior con breadcrumb "Administración / Productos".
    - Filtros por categoría y estado disponible.
    - Tabla/grilla de platos con categoría, estación y tiempo estándar.
    - Modal/formulario reactivo "+ Nuevo Producto" y edición con validación de campos obligatorios.
  - Criterio de Aceptación: El usuario puede crear un nuevo plato, editar su tiempo estándar y desactivarlo.

- [x] **TASK-024 [FE] [F2] Módulo de Administración: Gestión de Estaciones y Parámetros (HU004 & RF-CFG-04)**
  - Replicar `09_admin_estaciones_kds.html` y `11_configuracion_kds.html`:
    - Tarjetas de estaciones con conteo de platos y estado activo.
    - Modal de edición de estación y configuración de SLA por canal de venta.
    - Selector persistente de estación de trabajo en el almacenamiento local del navegador.
  - Criterio de Aceptación: Cambios en estaciones o SLAs quedan persistidos y reflejados en la UI.

- [x] **TASK-025 [FE] [F1] Pantalla del Comandero: Selección de Canal, Zona y Mesa (HU006)**
  - Replicar la cabecera operativa de `02_comandero_kds.html`:
    - Selector desplegable de Canal de Pedido (Salón, Para Llevar, Delivery).
    - Modal/selector táctil de Mesas por Zona con estado de ocupación.
    - Generación y visualización del código correlativo de comanda.
  - Criterio de Aceptación: Mozo selecciona canal y mesa antes de armar la comanda; advertencia visual si falta mesa en canal salón.

- [x] **TASK-026 [FE] [F1] Pantalla del Comandero: Carta Digital, Búsqueda y Filtros (HU007)**
  - Barra de búsqueda con respuesta en tiempo real (< 500 ms) sobre catálogo completo.
  - Botones de categorías ("Entradas", "Fondos", "Bebidas", "Postres") para filtrado rápido.
  - Tarjetas de platos con nombre, precio (S/ xx), estación e icono de agregar "+".
  - Criterio de Aceptación: Búsqueda instantánea y filtrado fluido sin latencia perceptible.

- [x] **TASK-027 [FE] [F1] Pantalla del Comandero: Carrito de Comanda y Resumen Lateral**
  - Panel lateral de pedido con lista de platos seleccionados, cantidades (+/-), subtotal acumulado.
  - Campo de observaciones/modificadores preliminares.
  - Botón "Cancelar" y botón principal "Abrir / Guardar Comanda".
  - Criterio de Aceptación: El resumen calcula subtotales en tiempo real y permite guardar la comanda borrador.

---

## Fase 3: Integración, Pruebas y Cierre de Sprint 1

- [x] **TASK-030 [FULL] [QA] Integración Extremo a Extremo en Red Local (DoD)**
  - Validar flujo completo: Login -> Selección de Mesa -> Búsqueda de Platos -> Armado de Comanda -> Persistencia en PostgreSQL.
  - Validar empaquetado final: Spring Boot sirviendo el bundle compilado de React en el puerto 8080.
  - Demostración de funcionamiento desconectado de internet (simulación LAN pura).
  - Criterio de Aceptación: Cumplimiento íntegro de la Definition of Done del Sprint 1 ante el Product Owner.

---

## Fase 4: Modernización y Reemplazo UI/UX con Google Stitch (La Retama KDS Prototype)

- [x] **TASK-040 [FE] [UI] Setup de Tailwind CSS con Tokens de Stitch y Desinstalación de MUI**
  - Desinstalar paquetes de MUI (`@mui/material`, `@emotion/*`, etc.) con `pnpm`.
  - Configurar `tailwind.config.js` con la paleta de colores semánticos (`surface`, `surface-container-*`, `primary`, `secondary`, `error`), espaciados `space-*`, radios `rounded-*`, y tipografías `Plus Jakarta Sans` e `Inter`.
  - Importar fuentes oficiales y `Material Symbols Outlined` en `frontend/index.html`.
  - Configurar directivas `@tailwind` y utilidades en `frontend/src/index.css`.
  - Criterio de Aceptación: `pnpm build` compila con Tailwind CSS sin dependencias de MUI.

- [x] **TASK-041 [FE] [UI] Reemplazo de Pantalla de Login (Stitch Screen 01)**
  - Implementar Bento card con efectos sutiles de fondo (glows de ambiente).
  - Pestaña de Ingreso Rápido con PIN táctil (teclado de 12 botones grandes, indicador de dots y feedback táctil).
  - Pestaña de Acceso Administrativo (Usuario y Contraseña con iconos y validación).
  - Indicador de estado de terminal KDS con pulso verde y reloj en vivo.
  - Conexión con endpoints `/api/v1/auth/login-pin` y `/api/v1/auth/login-admin`.
  - Criterio de Aceptación: Login rápido con PIN 1234 y login admin con credenciales redirigen correctamente según rol.

- [x] **TASK-042 [FE] [UI] Barra Superior KDS y Sistema de Notificaciones Toast**
  - Implementar componente `TopAppBar` idéntico a Stitch: Branding "La Retama KDS", estado online, reloj en tiempo real, badge del operador con rol y pestañas contextuales (`/comandero`, `/admin/catalogo`, `/admin`).
  - Implementar `ToastContainer` y `ToastContext` para alertas flotantes no intrusivas en la esquina superior derecha con autocierre.
  - Criterio de Aceptación: Notificaciones visuales inmediatas y navegación fluida entre módulos según rol.

- [x] **TASK-043 [FE] [UI] Reemplazo de Comandero y Toma de Pedidos (Stitch Screen 02)**
  - Sub-header con barra de búsqueda rápida (< 500 ms) y selector de Zonas (Salón Principal, Terraza, Barra) y Canales.
  - Cinta de indicadores en vivo (Mesas Activas, SLA Promedio, Comandas en Preparación).
  - Vista dividida (Split 65% / 35%):
    - Izquierda: Grilla interactiva de mesas con indicadores de estado y selector de platos con fotos, categoría, precio y tiempo.
    - Derecha: Comanda activa con código correlativo único diario sugerido, contador `+`/`-`, modificadores y botón "ENVIAR A COCINA".
  - Criterio de Aceptación: Apertura y envío de comanda persistido exitosamente en PostgreSQL mediante `/api/v1/pedidos`.

- [x] **TASK-044 [FE] [UI] Reemplazo de Catálogo y Rutas de Menú (Stitch Screen 08)**
  - Métricas de catálogo en cabecera: Total de platos, tiempo promedio y cobertura de estaciones.
  - Filtros rápidos por Estación de Cocina (`Parrilla`, `Calientes`, `Fríos`, `Bebidas`) y Categoría.
  - Tabla de datos con elevación Level 1 (Código, Nombre, Categoría, Estación destino con badge, Tiempo SLA, Precio y Estado).
  - Modal / Slide-over drawer para crear/editar plato validando estación obligatoria y tiempoEstándar > 0 (HU003 & HU023).
  - Criterio de Aceptación: Creación y edición de platos conectada con `/api/v1/platos` y `/api/v1/estaciones`.

- [x] **TASK-045 [FE] [UI] Reemplazo de Configuración de Estaciones, Mesas y Canales (HU004, HU005 & HU037)**
  - Gestión interactiva de Canales de Venta con actualización en vivo de SLA en minutos (HU037).
  - Matriz de Estaciones de Cocina activas (HU004) con modal para crear/editar estaciones y vincular PC.
  - Gestión de Zonas y Mesas de Salón (HU005) con validación de unicidad de mesa por zona.
  - Criterio de Aceptación: Todas las entidades administrativas actualizables y persistidas en base de datos.

- [x] **TASK-046 [FULL] [QA] Validación E-2-E, Verificación Biome y Build Maven Híbrido**
  - Ejecución de `pnpm lint` y `pnpm build` sin advertencias ni errores de tipos.
  - Verificación del empaquetado multi-etapa con Maven (`./mvnw clean package -DskipTests=false`).
  - Validación en vivo en navegador de todas las pantallas reemplazadas.

---

## Fase 5: Sprint 2 - Flujo de Comanda hacia Cocina

- [ ] **TASK-050 [FULL] [F1] Cantidades y Modificadores por Ítem (HU008)** — implementado, pendiente de verificar build, pruebas y flujo en vivo
  - [x] Backend: límites de cantidad (1 a 50) y modificadores (máx. 255 caracteres) en `ItemPedidoRequest`; normalización de modificadores en `PedidoService` (Esc. 3).
  - [x] Backend: respuesta 400 de validación con campo `mensaje` legible por el frontend.
  - [x] Frontend: carrito por línea (mismo plato con modificadores distintos en líneas separadas) y actualizaciones inmutables del estado (Esc. 5 y 6).
  - [x] Modificadores predefinidos por plato (Esc. 1, 2 y 4): migración `V16__plato_modificadores.sql` (tabla `plato_modificadores` con datos iniciales de La Retama), `Plato.modificadores` (`@ElementCollection` ordenada), `modificadores` en `GuardarPlatoRequest`/`PlatoDto` (null en la edición conserva, lista vacía quita; sin vacíos, comas ni repetidos, máx. 20 de 60 caracteres). `PedidoService` exige que cada modificador pertenezca al catálogo del plato (se guarda con el nombre del catálogo, sin repetidos); un plato sin catálogo solo admite cantidad; la idempotencia compara modificadores sin importar orden ni mayúsculas.
  - [x] Frontend: `AdminProductosPage` edita los modificadores del plato; el comandero muestra solo los chips del plato (sin texto libre) y, si el administrador quita uno ya elegido, lo marca para retirarlo; un plato sin modificadores indica que solo admite cantidad.
  - [x] Resaltado de cada modificador en la pantalla de cocina (`CocinaPage`, `listaModificadores` en `utils/cocina.ts`).
  - [ ] Verificación: `mvn clean package -B`, `pnpm lint && pnpm build`, despliegue Docker con V16 aplicada y recorrido de los 6 escenarios.

- [x] **TASK-051 [FULL] [B2] Registro del Canal de Origen (HU010)**
  - Backend: rechazo de pedidos con canal inactivo en `PedidoService` (Esc. 4); canal obligatorio ya validado por `@NotNull` y `NOT NULL` (Esc. 1).
  - Backend: canal inmutable en `Pedido` (`updatable = false` + guarda en `setCanal`) con `OperacionNoPermitidaException` mapeada a 409 (Esc. 5).
  - Backend: `PATCH /api/v1/canales/{id}/estado` y `GET /api/v1/canales/todos` (solo Admin); listado de canales activos ordenado; `canalSlaMinutos` en `PedidoResponse` (Esc. 6).
  - Migración `V5__canal_delivery_propio.sql`: el canal `DELIVERY` pasa a llamarse "Delivery propio" (Esc. 3).
  - Frontend: comandero elige Salón por código (no por ID fijo), no envía mesa fuera de Salón y, si el canal elegido se desactiva, avisa y exige elegir otro en vez de cambiarlo en silencio (Esc. 2 a 4).
  - Frontend: interruptor Activo/Inactivo por canal en administración y corrección del SLA mostrado en el aviso de guardado.
  - Criterio de Aceptación: Escenarios 1 a 6 de HU010; pruebas en `PedidoServiceTest` y `CanalServiceTest`.


- [x] **TASK-052 [BE] [B1] Ciclo de Vida del Ítem (HU013)**
  - Enums `EstadoItem` (flujo y transiciones válidas, estados finales) y `EstadoPedido` (derivado del estado de los ítems).
  - `PATCH /api/v1/items/{id}/estado` con `estadoActual` + `estadoDestino`; 409 con el ítem vigente si el estado cambió (Esc. 6), también ante carreras reales detectadas por `@Version`.
  - Roles (D8): cocinero inicia/marca listo solo en la estación vinculada (claim `estacionId` en el JWT del login por PIN; sin estación vinculada no opera); expedidor y admin despachan. El permiso se valida antes que el estado.
  - El pedido se bloquea (`SELECT … FOR UPDATE`) al cambiar un ítem, para que cambios simultáneos en ítems distintos no dejen su estado agregado desactualizado; `fecha_envio_cocina` se registra al crear la comanda.
  - Migración `V6__ciclo_vida_item.sql`: `CHECK` de estados, columna `version`, `hora_disparo`; `BORRADOR` migrado a `ENVIADO`.
  - Notificación por WebSocket tras el commit (`/topic/estacion/{id}`, `/topic/items`) con `NotificadorKds`.
  - Errores: cuerpo ilegible → 400 y ruta inexistente → 404 (antes 500).
  - Criterio de Aceptación: Escenarios 1 a 6 de HU013; `EstadoItemTest`, `CicloVidaItemServiceTest`; smoke de API 17/17 con carreras simultáneas reales (mismo ítem y dos ítems del mismo pedido).

- [x] **TASK-053 [BE] [B1] Trazabilidad de Transiciones (HU022)**
  - `TrazabilidadService` centraliza el registro (pedido e ítems) con usuario responsable (Esc. 1).
  - `GET /api/v1/items/{id}/historial` y `GET /api/v1/pedidos/{id}/historial` (solo Admin, D10) en orden cronológico (Esc. 2).
  - Transiciones sin usuario figuran como "Sistema" (Esc. 3; el motor de secuenciación queda fuera del sprint, D2).
  - Historial de solo inserción: entidad `@Immutable` y triggers (migración V7) que bloquean `UPDATE`, `DELETE` y `TRUNCATE` también por SQL directo; un pedido con historial no se elimina, se anula (Esc. 4 y 5).
  - Hora asignada por el servidor al insertar (`@CreationTimestamp`, no `CURRENT_TIMESTAMP`, que es la hora de inicio de la transacción) y servidor/BD fijados en `America/Lima` (`KDS_ZONA_HORARIA`, `TZ`) para que todas las PCs usen la hora del servidor (Esc. 6).
  - Historial cargado en una consulta (`@EntityGraph`); ítem o pedido inexistente → 404.
  - Criterio de Aceptación: Escenarios 1 a 6 de HU022; `TrazabilidadServiceTest`; smoke de API/BD 11/11.

- [x] **TASK-054 [FULL] [F1] Envío de Comanda a Cocina (HU009)**
  - Registrar la comanda es enviarla (D5): pedido `ENVIADO` con `fecha_envio_cocina`, que el comandero muestra como acuse de recibo con código y hora del servidor (Esc. 1).
  - Idempotencia: `claveIdempotencia` generada por el comandero y restricción `UNIQUE` (migración V8). Un reintento o envíos simultáneos con la misma clave devuelven el mismo pedido (200) sin duplicarlo (Esc. 2 y 5).
  - La clave solo vale para su autor y su mismo contenido; reutilizarla para otra comanda → 409. `GET /api/v1/pedidos/envio/{clave}` permite al autor verificar si un envío llegó.
  - Comandero: sin respuesta o con 5xx/502/504 avisa "Sin confirmación del servidor", bloquea la edición (incluido "Limpiar") y ofrece "Reintentar envío" (misma clave) o "Editar comanda", que primero consulta al servidor y, si el envío llegó, muestra el acuse en vez de duplicarlo (Esc. 2). Clave y envío en curso en `useRef` contra doble pulsación (Esc. 5).
  - Rechazo de platos agotados o dados de baja indicando cuál; el comandero refresca la carta (Esc. 6). Comanda vacía rechazada (Esc. 3). Sin endpoints de edición directa (Esc. 4).
  - Método HTTP no soportado → 405 y conflicto de integridad → 409 (antes 500).
  - Criterio de Aceptación: Escenarios 1 a 6 de HU009; `PedidoServiceTest`; `PedidoControllerTest`; smoke API 19/19 y E2E 11/11 (respuesta perdida y 502 tras registrar el pedido).

- [x] **TASK-055 [BE] [B1] Enrutamiento de Ítems por Estación (HU011)**
  - Al registrar la comanda, cada ítem se publica tras el commit solo en `/topic/estacion/{id}` de su estación, como un único ítem con cantidad y modificadores (Esc. 1 a 3); altas y cambios de estado de pedidos en `/topic/pedidos` con el contrato `{tipo, pedidoId, codigoPedido, estado}` (`NotificadorKds`, ya sin envíos dentro de la transacción; primero el ítem y luego el pedido).
  - `GET /api/v1/estaciones/{id}/cola`: cola activa (Recibido, En espera, En preparación) desde la BD para la pantalla que se conecta tarde; un cocinero solo lee la de su estación (Esc. 4).
  - La estación se fija al pedir: reasignar el plato no mueve ítems ya enviados (Esc. 5).
  - Plato sin estación activa → 400 indicando el plato (Esc. 6). Nota: HU004 impide desactivar desde administración una estación con platos asignados, por lo que el caso solo se da por cambios directos en BD; la validación queda como defensa.
  - Criterio de Aceptación: Escenarios 1 a 6 de HU011; `PedidoServiceTest`, `CocinaServiceTest`; smoke con suscriptores STOMP reales 17/17.

- [x] **TASK-056 [FULL] [F1] Pantalla de Estación de Cocina (HU012)**
  - Ruta `/cocina` (`CocinaPage`): ítems pendientes de la estación agrupados por pedido, con código, canal, mesa, minutos desde el envío y semáforo contra el SLA del canal (Esc. 1 a 3); "+N ítems en otras estaciones" de solo lectura (Esc. 4); los Listos salen de la cola (Esc. 5); "Sin pedidos" cuando no hay pendientes (Esc. 6).
  - Estación (D6): la del JWT del cocinero, que el servidor toma de la PC vinculada en HU004; el admin elige cualquiera. El cliente ya no completa la estación con la de la terminal si el servidor no la confirmó.
  - Tiempo real (D7): `@stomp/stompjs` en `src/api/tiempoReal.ts` con reconexión, recarga de la cola al conectar y recargas agrupadas ante ráfagas; si el servidor rechaza el CONNECT vuelve al login y si rechaza la suscripción deja de reintentar y lo informa.
  - Seguridad del WebSocket: JWT en el frame CONNECT/STOMP (`AutenticacionStompInterceptor`) y permisos por tópico (`PermisosSuscripcion`): el cocinero solo su estación, `/topic/items` para expedidor y admin, `/topic/pedidos` para todos; los clientes no envían mensajes. Se elimina el registro duplicado de `/ws` con SockJS.
  - Ingreso por PIN: PIN propio por usuario de prueba (V9: mozo 1234, cocinero 5678, expedidor 9012); un PIN que comparten varios usuarios operativos se rechaza. Cada rol entra a su pantalla (`rutaInicio`) y una ruta sin permiso lo devuelve a ella.
  - Criterio de Aceptación: Escenarios 1 a 6 de HU012; `PermisosSuscripcionTest`, `AutenticacionStompInterceptorTest`, `ItemCocinaMapperTest`, `CocinaServiceTest`, `AuthServiceTest`; smoke `smoke_hu012.cjs` 20/20 con Chrome y STOMP reales.

- [x] **TASK-057 [FULL] [F1] Cambio de Estado con un Toque (HU014)**
  - En `/cocina` cada ítem es un botón: Pendiente → En preparación → Listo, un toque por paso y sin menús (Esc. 1 y 2). El color de la fila y la etiqueta cambian al instante mientras el servidor confirma (Esc. 5); un ítem recién Listo sigue visible unos segundos y luego sale de la cola.
  - Ítem En espera con hora de disparo futura: diálogo "¿Iniciar antes de tiempo?" (Esc. 3). El servidor exige `inicioAnticipado: true` y responde 409 con `codigo: INICIO_ANTICIPADO_REQUERIDO`, que la pantalla convierte en el mismo diálogo aunque el reloj de la tablet difiera; el historial registra el motivo "Inicio anticipado (disparo HH:mm)". Sin hora de disparo (retención manual, D2) no hay confirmación.
  - Tocar un ítem Listo solo informa que el despacho se confirma en el pase (Esc. 4); tocar uno anulado mientras estaba en pantalla recibe 409 con el estado vigente e informa la anulación sin cambiarlo (Esc. 6). Otros conflictos avisan que el ítem cambió en otra pantalla.
  - Criterio de Aceptación: Escenarios 1 a 6 de HU014; `CicloVidaItemServiceTest`; smoke `smoke_hu014.cjs` 20/20 (la anulación se simula en BD hasta HU032).

- [x] **TASK-058 [FULL] [F1] Pantalla de Pase (D9, despacho de HU013)**
  - `GET /api/v1/items/listos` (Expedidor/Admin): ítems Listos de todas las estaciones en orden de llegada, con `itemsPendientesPedido` (ítems del pedido que siguen en cocina).
  - Ruta `/pase` (`PasePage`): Listos agrupados por pedido con semáforo de SLA, aviso "Faltan N en cocina" o "Pedido completo", botón "Despachar" por ítem y "Despachar listos" por pedido (con un único resumen si algo falla). Se actualiza con `/topic/items`.
  - El expedidor entra con su PIN directo al pase; la ruta `/pase` queda permitida en Spring Security como las demás rutas de la SPA.
  - Utilidades comunes de cocina y pase en `src/utils/cocina.ts` y recarga agrupada ante ráfagas en `useRecargaAgrupada`.
  - Criterio de Aceptación: `CocinaServiceTest`, `ItemCocinaMapperTest`; smoke `smoke_hu013_pase.cjs` 14/14.

### Bloque 3: Solicitud del PO (HU039–HU048, decisiones D16–D22)

- [x] **TASK-059 [FULL] [F1] Comandero exclusivo del mozo (HU039, D16)**
  - `POST /api/v1/pedidos` exige el rol Mozo (`@PreAuthorize("hasRole('MOZO')")`): cocina, pase y administración reciben 403.
  - El enlace "Comandero" solo aparece al mozo; la ruta `/comandero` usa `ProtectedRoute` con `exclusiva`, que tampoco deja pasar al ADMIN, y devuelve a cada rol a su inicio.
  - Criterio de Aceptación: Escenarios 1 a 4 de HU039; `PedidoControllerTest`; smoke `smoke_hu039.cjs` 14/14 (`smoke_hu009.sh` ahora comprueba el 403 del admin).

- [x] **TASK-060 [FULL] [B2] Administrar zonas y editar mesas (HU040, HU041, D17)**
  - API Admin: `GET /zonas/todas` (zonas y mesas, incluidas inactivas, con `enAtencion`), `POST`/`PUT /zonas`, `PATCH /zonas/{id}/estado`, `PUT /mesas/{id}`, `PATCH /mesas/{id}/estado`. Las zonas no se eliminan.
  - Reglas: nombre de zona y número de mesa por zona únicos sin distinguir mayúsculas (validación + índices `lower()` en V10); una zona con mesas en atención no se desactiva (409 con las mesas); una mesa en atención no se mueve ni se desactiva, pero sí cambia número o capacidad; no se registran ni mueven mesas a zonas inactivas; capacidad entre 1 y 20. Hasta HU044, "en atención" = mesa con pedido sin terminar.
  - El comandero (`GET /mesas`) solo recibe mesas activas de zonas activas y `POST /pedidos` rechaza mesas o zonas inactivas. Registrar un pedido y desactivar o mover su mesa se serializan con `SELECT ... FOR UPDATE` sobre la fila de la mesa.
  - `AdminMesasPage`: nueva zona, ficha de la zona elegida (editar, desactivar, reactivar), mesas inactivas y en atención marcadas, edición de mesa al tocarla; el número de mesa admite letras (B1).
  - Criterio de Aceptación: Escenarios 1 a 6 de HU040 y HU041; `MesaServiceTest` (19 casos), `PedidoServiceTest`; smoke `smoke_hu040_041.cjs` 28/28.

- [x] **TASK-061 [FULL] [B1] Gestión de mozos (HU042)**
  - API Admin `/api/v1/mozos`: listar, crear (usuario, nombre, apellido, PIN de 4 dígitos), editar nombre y apellido, `PUT /{id}/pin`, `PATCH /{id}/estado`, `DELETE /{id}`. Solo opera sobre usuarios con rol Mozo.
  - Usuario único sin distinguir mayúsculas (también en el login por PIN y con índice `lower(username)` en V11). El PIN no puede coincidir con el de ningún otro usuario, activo o no (el login por PIN rechaza los PIN compartidos; así ni reactivar ni cambiar el rol deja uno repetido); las asignaciones de PIN se serializan con bloqueo de fila y el mensaje no revela de quién es.
  - Revocación de sesiones: desactivar, cambiar el PIN o el rol incrementa `version_sesion` (V12; reemplaza la fecha de V11, que dejaba válido un token del mismo segundo). El token lleva la versión (`ver`) y `VigenciaSesion` rechaza, en HTTP y en STOMP, los tokens con versión anterior o de usuarios inactivos o eliminados.
  - Con pedidos o transiciones registradas no se elimina: 409 con `codigo: MOZO_CON_HISTORIAL` (también si el pedido llega durante el borrado) y la pantalla ofrece desactivarlo.
  - `AdminMozosPage` en `/admin/mozos` (enlace "Mozos" en el menú del admin).
  - Criterio de Aceptación: Escenarios 1 a 8 de HU042; `MozoServiceTest`, `VigenciaSesionTest`; smoke `smoke_hu042.cjs` 28/28.

- [x] **TASK-062 [FULL] [B2] Asignar mozos a zonas (HU043, D18)**
  - Tabla `mozo_zonas` (V13); los mozos existentes conservan todas las zonas activas. `PUT /api/v1/mozos/{id}/zonas` reemplaza la asignación (solo zonas activas; lista vacía = sin zonas).
  - Restrictivo en el servidor: `GET /zonas` y `GET /mesas` entregan al mozo solo sus zonas activas; `POST /pedidos` de salón en una mesa de otra zona responde 403; `GET /pedidos/{id}` y `/pedidos/activos` le muestran solo sus pedidos y los de mesas de sus zonas (uno ajeno responde 404). Sin zonas, el mozo registra pedidos para llevar o delivery.
  - Una zona inactiva ya asignada se conserva al editar la asignación (vuelve a operar al reactivarse); una nueva debe estar activa.
  - `AdminMozosPage`: zonas de cada mozo y diálogo "Zonas" con casillas; el comandero avisa "Sin zonas asignadas", ya no arranca con una mesa fija y recarga mesas y zonas ante un 400/403. Cerrar sesión limpia la caché de consultas para que el siguiente usuario de la terminal no vea datos del anterior.
  - Criterio de Aceptación: Escenarios 1 a 5 de HU043; `MozoServiceTest`, `MesaServiceTest`, `PedidoServiceTest`; smoke `smoke_hu043.cjs` 17/17.

- [x] **TASK-063 [FULL] [F2] Abrir la mesa antes del comandero y liberarla (HU044, HU046, D19)**
  - Tabla `atenciones_mesa` (V14) con índice único parcial: una sola atención abierta por mesa. `pedidos.atencion_id` enlaza cada pedido de salón con su atención; las mesas con pedidos en curso al migrar quedan con su atención abierta.
  - API Mozo: `POST /mesas/{id}/atencion` (abre con personas si está libre o devuelve la abierta), `GET /mesas/{id}/atencion` (también Admin) y `POST /mesas/{id}/atencion/liberar` (409 si quedan ítems por despachar; los anulados no cuentan). Abrir, liberar y registrar pedidos bloquean la fila de la mesa.
  - `POST /pedidos` de salón exige la atención abierta (409 `MESA_SIN_ATENCION`); una mesa o zona inactiva responde 409 `MESA_NO_DISPONIBLE` (antes 400), y con esos códigos o un 403 el comandero vuelve a la elección de mesa conservando los platos. "Mesa en atención" (HU040/HU041) pasa a ser "atención abierta" y `/zonas` y `/mesas` marcan cada mesa como libre o en atención.
  - Comandero: `SeleccionDestino` (canal → zona → mesa → personas) antes de la carta; encabezado con mesa, personas y mozo, "Cambiar mesa" (confirma si hay platos sin enviar), "Liberar mesa" y la lista de pedidos de la mesa con el estado de cada ítem.
  - Criterio de Aceptación: Escenarios 1 a 6 de HU044 y 1 a 5 de HU046; `AtencionServiceTest`, `PedidoServiceTest`, `MesaServiceTest`; smoke `smoke_hu044_046.cjs` 28/28.

- [x] **TASK-064 [FULL] [F2] Datos del cliente para llevar (HU045, D20)**
  - `POST /pedidos` con canal Para llevar exige nombre y celular peruano (9 dígitos, empieza en 9); el servidor guarda los datos sin espacios al borde, limita su largo (400 en vez de error de BD), no los guarda en Salón y los considera en la idempotencia. Delivery no cambia.
  - `SeleccionDestino`: Para llevar pide nombre y celular antes de la carta; el comandero muestra al cliente en el encabezado y en el acuse junto al código, y tras enviar vuelve a pedir el siguiente cliente. Cocina y pase muestran el nombre en la tarjeta del pedido (`clienteNombre` en `ItemCocinaDto`).
  - Criterio de Aceptación: Escenarios 1 a 5 de HU045; `PedidoServiceTest`; smoke `smoke_hu045.cjs` 15/15.

- [x] **TASK-065 [FULL] [F1] Semáforo de mesas y Vista de Salón (HU047, HU048, D21, D22)**
  - Tabla `configuracion_semaforo` (V15, fila única, 20/30 por defecto). API Admin `GET`/`PUT /api/v1/salon/semaforo` (amarillo > 0 y rojo > amarillo).
  - `GET /api/v1/salon` (Admin): zonas activas con sus mozos activos y sus mesas; cada mesa trae su estado (LIBRE, VERDE, AMARILLO, ROJO, ATENDIDA), los minutos de espera del pedido pendiente más antiguo desde su envío a cocina, personas, mozo que la abrió y hora de apertura. Atenciones y pedidos se cargan en dos consultas.
  - `AdminSalonPage` en `/admin/salon` (enlace "Salón"): grilla por zona con leyenda de umbrales, filtro por zona, en vivo por `/topic/pedidos` y `/topic/items` más recarga cada 4 s (aperturas y liberaciones); detalle lateral de solo lectura con mozos, personas, tiempos y pedidos con el estado de cada ítem; diálogo "Semáforo".
  - Pruebas de humo: helper `cerrarMesa` en `lib.cjs` para dejar las mesas libres al terminar, también si la prueba falla.
  - Criterio de Aceptación: Escenarios 1 a 4 de HU047 y 1 a 6 de HU048; `SalonServiceTest`; smoke `smoke_hu047_048.cjs` 26/26.

- [x] **TASK-066 [FULL] [F2] Ajustes tras la revisión del Bloque 3 (HU042, HU003, HU044)**
  - HU042: un mozo que abrió mesas sin registrar pedidos ya se puede eliminar (la FK de `atenciones_mesa` daba un 409 engañoso). Se borran las mesas que abrió y liberó sin pedidos y se olvida quién liberó mesas de otros. Cuenta como historial cualquier pedido en mesas que abrió o liberó. Con una mesa abierta responde 409 `MOZO_CON_MESA_ABIERTA` e indica cuál liberar.
  - HU003: el catálogo de platos del admin se pagina de 10 en 10 (primera, última y vecinas de la actual), y vuelve a la primera página al cambiar un filtro.
  - HU044: las personas al abrir una mesa no superan su capacidad (servidor y comandero).
  - Criterio de Aceptación: `MozoServiceTest` y `AtencionServiceTest` (162 tests en verde); smokes `smoke_hu042.cjs`, `smoke_hu044_046.cjs` y el nuevo `smoke_hu003_paginacion.cjs`; las 17 suites en verde.

- [x] **TASK-067 [FULL] [F2] Platos agotados en tiempo real (HU030)**
  - `PlatoService` avisa por `/topic/platos` (tras el commit) al crear, editar o cambiar la disponibilidad de un plato; cualquier usuario autenticado puede suscribirse (`PermisosSuscripcion`).
  - Comandero: escucha `/topic/platos` y recarga la carta (el plato agotado desaparece en menos de 5 s). Si el plato ya estaba en la comanda sin enviar, la línea se marca "Agotado", se avisa al mozo y el envío nuevo queda bloqueado hasta retirarlo; el reintento de un envío sin confirmar sigue permitido (idempotencia).
  - Ya existían: `PATCH /platos/{id}/disponibilidad`, el botón Disponible/Agotado del catálogo, el rechazo del envío con plato agotado (HU009 Esc. 6) y la distinción agotado ≠ dado de baja (`activo`).
  - Criterio de Aceptación: Escenarios 1 a 6 de HU030; `PlatoServiceTest` (166 tests en verde); smoke `smoke_hu030.cjs` 17/17.

---

## Fase 6: Sprint 3 - Tablero y Tiempo Real

- [x] **TASK-070 [FULL] [F1] Cola unificada multicanal (HU016)** — verificada: pruebas manuales de los 6 escenarios y `smoke_hu016.cjs` 18/18
  - Frontend (`CocinaPage`, `utils/cocina.ts`): la cola de la estación ya mezclaba todos los canales (Esc. 1) y llegaba ordenada por el servidor; ahora `agruparPorPedido` ordena también en el cliente por hora de ingreso con desempate por id (Esc. 2 y 3: un pedido nuevo cae en su lugar sin mover a los demás).
  - Filtro por canal (Esc. 5): botones "Todos" y uno por canal con pedidos activos y su cantidad; el filtro se recuerda por estación en `localStorage` (sobrevive al reinicio de la pantalla táctil); si el canal filtrado se queda sin pedidos se muestra "Sin pedidos de X" con "Quitar filtro".
  - Total y desplazamiento (Esc. 6): la barra de la estación queda fija bajo la barra superior y muestra "N pedidos activos" ("X de N" con filtro), de modo que el total sigue visible al desplazar una cola larga. El despacho saca el pedido de la cola (Esc. 4, ya cubierto por HU012/HU013).
  - Pruebas: `CocinaServiceTest` (cola de varios canales en orden de ingreso); smoke `smoke_hu016.cjs`.

- [x] **TASK-071 [FULL] [F1] Actualización en tiempo real del tablero (HU017)** — verificada: `smoke_hu017.cjs` en OK (incluye la anulación de HU032 para el Esc. 4)
  - Ya existía (HU011/HU012, D7): WebSocket STOMP con un tópico por estación, reconexión y recarga al conectar (Esc. 1, 2, 5 y 6).
  - Nuevo: al recibir el aviso de un ítem DESPACHADO o ANULADO, `CocinaPage` lo retira al instante de la cola y de los "recién listos" (antes un ítem recién marcado Listo en esa PC seguía visible unos segundos aunque el expedidor ya lo hubiera despachado) y avisa al cocinero si se anuló un ítem en cola (Esc. 3 y 4).
  - Esc. 4: la pantalla y el servidor propagan el estado ANULADO por el tópico de la estación (`NotificadorKdsTest`); con HU032 el mozo ya puede anular, y `smoke_hu017.cjs` comprueba que el ítem anulado sale de las dos PCs de la estación en ≤ 2 s.
  - Pruebas: `NotificadorKdsTest` (cada ítem solo a su estación y al tópico general, estados finales, aislamiento de fallos); smoke `smoke_hu017.cjs` con Chrome y STOMP reales (≤ 2 s, dos PCs de una estación, estación ajena sin recargar).
  - Ajuste del 2026-11-12 (mozo): el comandero no veía los avances de cocina sin recargar o anular, porque el mozo solo puede escuchar `/topic/pedidos` y ese tópico solo avisaba cuando cambiaba el estado del pedido completo. Ahora `NotificadorKds` avisa por `/topic/pedidos` cada cambio de un ítem (una vez por pedido) y el comandero lo escucha para recargar su mesa y sus pedidos para llevar (agrupando ráfagas), con un respaldo de lectura cada 15 s. Pruebas: `NotificadorKdsTest` y smoke `smoke_hu017_mozo.cjs`.

- [x] **TASK-072 [FULL] [F2] Anular ítem con motivo (HU032)** — verificada: tests de Java del build y `smoke_hu032.cjs` en OK
  - Backend: migración `V17__mermas.sql` (tabla `mermas`, solo inserción, con foto de nombres y monto, índice por fecha); `MotivoAnulacion` (lista fija D12); `AnulacionItemService` con `POST /api/v1/items/{id}/anulacion` (mozo y admin, D8) y `GET /api/v1/items/motivos-anulacion`; `MermaService` y `GET /api/v1/mermas?desde=&hasta=` (solo admin, D10) con totales.
  - Reglas: motivo obligatorio (Esc. 3); despachado o ya anulado se rechaza con 409 (Esc. 4); el cliente envía el estado que ve y si cambió recibe 409 con el estado vigente (de él depende la merma); En preparación o Listo registra merma, Recibido o En espera no (Esc. 1 y 2); el mozo solo anula pedidos suyos o de sus zonas (HU043); el pedido se bloquea (FOR UPDATE) y al anular el último ítem vigente queda ANULADO y sale de las colas (Esc. 6); el total del pedido descuenta lo anulado; el historial guarda motivo y responsable.
  - Aviso en cocina (Esc. 5): el evento del ítem anulado lleva su motivo; `CocinaPage` muestra un aviso fijo "Anulado en preparación · deje de prepararlo" hasta que el cocinero pulsa "Entendido" (si el ítem no se había iniciado basta un aviso breve).
  - Frontend: `components/comandero/AnulacionItem.tsx` (botón Anular por ítem vigente y diálogo con motivo obligatorio que avisa si habrá merma) usado en "Pedidos en esta mesa" y en el nuevo panel "Mis pedidos para llevar y delivery" del comandero.
  - Pruebas: `AnulacionItemServiceTest`, `MermaServiceTest`, `AnularItemRequestValidationTest`; smoke `smoke_hu032.cjs` (API real y pantalla de estación); `smoke_hu017.cjs` cubre el Esc. 4 de HU017.

- [ ] **TASK-073 [FULL] [F2] Recibir pedidos de canales externos (HU019)** — implementado, pendiente de verificar build, pruebas y flujo en vivo
  - Backend: migración `V18__pedidos_externos.sql` (canal `externo` en `canales_venta` con Rappi, `numero_orden_externo` en `pedidos` con su índice, cuenta de servicio `integracion` inactiva y sin credenciales); `PedidoExternoRequest`/`PedidoExternoResponse`; `PedidoExternoService` (valida el payload completo, resuelve canal y platos por código `PLT-001` con `CodigoPlato`, y reutiliza `PedidoService.registrarComanda(..., externo=true)`); `IntegracionController` en `POST /api/v1/integracion/pedidos`.
  - Seguridad: `IntegracionApiKeyFilter` valida `X-Api-Key` (`KDS_INTEGRACION_API_KEY`) en tiempo constante, rechaza con 401 sin clave configurada, ausente o incorrecta (también a un admin con JWT) y no registra nada; la ruta solo admite el rol `INTEGRACION` (`SecurityConfig`). Un canal agregador no se puede usar desde el comandero del mozo.
  - Esc. 1 a 6: identificador interno en la respuesta, errores que nombran cada campo, canal inválido o inactivo, plato desconocido con su ítem, enrutamiento igual al del comandero y acceso sin clave rechazado. Especificación del payload en `specs/kds/integracion-pedidos-externos.md`.
  - Pruebas: `PedidoExternoServiceTest`, `IntegracionApiKeyFilterTest`, `CodigoPlatoTest`, casos nuevos en `PedidoServiceTest` y `PedidoControllerTest`; smoke `smoke_hu019.cjs`.

- [ ] **TASK-074 [FULL] [F2] Registrar pedido externo manual (HU020)** — implementado, pendiente de verificar build, pruebas y flujo en vivo
  - Backend: `POST /api/v1/pedidos/externo` solo para el expedidor (`PedidoController`), con la misma ruta de registro y la misma idempotencia que el comandero; `CrearPedidoRequest.numeroOrdenExterno`; Rappi exige el número de orden y no guarda celular ni dirección; Delivery propio (WhatsApp o teléfono) exige nombre, celular de 9 dígitos y dirección; Para llevar exige nombre y celular y nunca guarda dirección; Salón no se admite. El administrador también puede registrar de forma provisional.
  - Frontend: `PedidoExternoPage` en `/pase/externo` (canal obligatorio, datos según el canal sin textos "obligatorio", celular limitado a 9 dígitos con aviso rojo "Complete los 9 dígitos" bajo el campo, Rappi sin celular ni dirección, Para llevar sin dirección, búsqueda y categorías de platos, cantidades y modificadores del plato, avisos de lo que falta y envío con clave de reintento) con acceso desde el pase; el número de orden se muestra en la tarjeta de cocina y del pase (`ItemCocinaDto.numeroOrdenExterno`); el comandero del mozo ya no ofrece los canales de agregador.
  - Pruebas: casos nuevos en `PedidoServiceTest` y `PedidoControllerTest`; smoke `smoke_hu020.cjs` (API y pantalla, registro en menos de 60 s).
  - D32 (anulación de pedidos externos): migración `V19__pedidos_registro_externo.sql` (`pedidos.registro_externo`), `GET /pedidos/externos/recientes` (expedidor y administrador, últimas 24 horas, sin N+1), el expedidor puede anular ítems solo de pedidos externos (`AnulacionItemService`, `ItemController`) y pestañas **Registrar | Recientes (n)** en `PedidoExternoPage` con el diálogo de motivo de HU032. Pruebas: `AnulacionItemServiceTest`, `PedidoServiceTest`, `PedidoControllerTest` y `smoke_hu020.cjs`.

- [x] **TASK-075 [FULL] [F2] Tarjeta de pedido completa (HU021)** — verificada: build en verde, `smoke_hu021.cjs` en OK y prueba manual; D33 validada por el equipo
  - Backend: migración `V20__numero_adicion.sql` (`pedidos.numero_adicion`: 0 la comanda original de la atención, 1, 2... las adiciones; numera las existentes); `PedidoService` numera cada comanda de salón con la mesa bloqueada; `ItemCocinaDto` suma `zonaNombre`, `numeroAdicion` y `envioCocinaEpochMs` (envío a cocina como instante absoluto); `RelojController` en `GET /api/v1/reloj` (hora del servidor, sin caché).
  - Frontend: `api/reloj.ts` mide el desfase de la PC con el servidor (al abrir y cada 5 min); `components/cocina/Cronometro.tsx` avanza cada segundo (mm:ss) con la hora del servidor y conserva el semáforo del canal; `CocinaPage` muestra código, canal, destino (zona y mesa en salón, cliente en para llevar o delivery), ítems con modificadores, cronómetro, marca "Adición n" en la cabecera y en cada ítem, y nombres largos que se parten sin cortarse.
  - Pruebas: `ItemCocinaMapperTest` y `PedidoServiceTest` (numeración de adiciones); smoke `smoke_hu021.cjs` (incluye una segunda pantalla con el reloj 7 min adelantado).

- [x] **TASK-076 [FULL] [F2] Descartar pedidos externos duplicados (HU034)** — verificada: build en verde, `smoke_hu034.cjs` 13/13 y prueba manual
  - Un pedido externo se identifica por canal y número de orden. El punto de integración resuelve primero el reenvío (`PedidoService.resolverReenvioExterno`): con los mismos ítems responde 200 con el identificador existente sin crear nada ni avisar a cocina; con otros ítems responde 409 `PEDIDO_EXTERNO_CONFLICTO` sin tocar el original. El registro manual del expedidor con un número ya existente responde 409 `PEDIDO_EXTERNO_DUPLICADO` con el código del pedido. El mismo número en otro canal es otro pedido.
  - Concurrencia: se bloquea la fila del canal (`CanalVentaRepository.bloquearPorId`) solo cuando hay número de orden, así los reenvíos simultáneos se atienden de a uno; los pedidos del comandero no esperan.
  - Pruebas: `PedidoServiceTest`, `PedidoExternoServiceTest`; smoke `smoke_hu034.cjs` (incluye cinco reenvíos simultáneos).

- [x] **TASK-077 [FULL] [F2] Autorizar la anulación de ítems iniciados (HU049, D36)** — verificada: build en verde y smokes de HU032, HU020 y HU017 en OK
  - Backend: migración `V21__merma_autorizacion.sql` (`mermas.autorizado_por_id` y `autorizado_por_nombre`); `MotivoAnulacion` con motivos por estado; `AnularItemRequest.autorizacion` (usuario y contraseña, nunca registrada); `AnulacionItemService` valida un administrador activo con BCrypt y limita a 5 intentos fallidos en 5 min por usuario; `AutorizacionAdminException` responde 403 con código (nunca 401, para no cerrar la sesión del mozo); `GET /items/motivos-anulacion?estado=`; `MermaDto.autorizadoPor`.
  - Frontend: `AnulacionItem.tsx` pide los motivos del estado del ítem y, si ya se inició y quien anula no es administrador, los campos de usuario y contraseña del administrador.
  - Pruebas: `AnulacionItemServiceTest` (autorización requerida, incorrecta, bloqueo, expedidor, administrador, motivos por estado); smokes `smoke_hu032.cjs`, `smoke_hu017.cjs` y `smoke_hu020.cjs` actualizados.
  - Ajuste del 2026-11-18: la autorización usa una **clave de autorización** (PIN de 6 dígitos) propia de cada administrador, distinta de su contraseña. Migración `V23__clave_autorizacion.sql`; `CuentaService` y `CuentaController` (`GET/PUT /api/v1/cuenta/clave-autorizacion`, confirma con la contraseña); pantalla `AdminMiClavePage` en `/admin/mi-clave` con acceso "Mi clave" en el menú; el diálogo de anulación pide la clave. Pruebas: `CuentaServiceTest`, `AnulacionItemServiceTest`; `lib.cjs` configura la clave de prueba 246810.

- [x] **TASK-078 [FULL] [F2] Identificar el canal visualmente (HU015, D37)** — verificada: build en verde, `smoke_hu015.cjs` en OK y lectura a 1,5 m
  - Backend: migración `V22__canal_apariencia_umbral.sql` (color, icono y umbral ámbar en `canales_venta`, con la apariencia inicial); `ColorCanal` (contraste con blanco, distancia al semáforo y a otros canales); `PUT /api/v1/canales/{id}/apariencia`; `CanalDto` e `ItemCocinaDto` con color e ícono; revisión del color al reactivar un canal.
  - Frontend: `components/cocina/CanalFranja.tsx` (franja con color, ícono y nombre; comentario del logo de Rappi), usada en `CocinaPage` y `PasePage`; `utils/canal.ts` (lista provisional de íconos y las mismas reglas de color); `AdminCanalesPage` con color, ícono y vista previa.
  - Pruebas: `ColorCanalTest`, `CanalServiceTest`, `ItemCocinaMapperTest`; smoke `smoke_hu015.cjs`.

- [x] **TASK-079 [FULL] [F2] Semáforo por SLA (HU025, D38)** — verificada: build en verde, `smoke_hu025.cjs` en OK y prueba manual
  - Backend: umbral ámbar por canal en `PUT /api/v1/canales/{id}/sla` (1 a 99 %); `NotificadorKds.CanalKdsEvent` publica `/topic/canales` ante cualquier cambio de canal (permitido a todos en `PermisosSuscripcion`).
  - Frontend: `nivelSemaforo` y `claseSemaforo` con umbral (`utils/cocina.ts`); `components/cocina/TarjetaSemaforo.tsx` (borde de la tarjeta con el semáforo, revisado cada segundo con la hora del servidor); `Cronometro` con umbral; `CocinaPage` y `PasePage` escuchan `/topic/canales`; `AdminCanalesPage` edita el umbral.
  - Pruebas: `CanalServiceTest`, `PermisosSuscripcionTest`; smoke `smoke_hu025.cjs` (dura poco más de 1 minuto).
  - Ajuste D39 (2026-11-18): un solo semáforo para Salón. Migración `V24__salon_semaforo_unico.sql` (`canales_venta.umbral_ambar_minutos`, Salón toma los minutos de `configuracion_semaforo`); `SalonService.actualizarSemaforo` copia los minutos al canal Salón y avisa; `CanalService` rechaza cambiar el SLA de Salón; `ItemCocinaDto.canalAmbarMinutos` (minuto ámbar resuelto en el servidor); `AdminCanalesPage` muestra un aviso con enlace a Salón. Pruebas: `SalonServiceTest`, `CanalServiceTest`, `ItemCocinaMapperTest` y el caso de Salón en `smoke_hu025.cjs`.

- [x] **TASK-080 [FULL] [F2] Deshacer el último cambio de estado (HU033, D41)** — verificada: build en verde, `smoke_hu033.cjs` en OK y prueba manual
  - Backend: migración `V25__recall.sql` (`configuracion_cocina.ventana_recall_segundos` y `detalles_pedido.estado_previo` / `ultimo_cambio_en`); `ConfiguracionCocina`, `ConfiguracionCocinaRepository`, `ConfiguracionCocinaService` y `ConfiguracionCocinaController` (`GET/PUT /api/v1/configuracion/cocina`); `CicloVidaItemService.deshacerCambio` y `POST /api/v1/items/{id}/recall` (`DeshacerCambioRequest`); códigos `RECALL_NO_DISPONIBLE` y `RECALL_VENCIDO`; `ItemCocinaDto.estadoPrevio` y `ultimoCambioEpochMs`.
  - Frontend: `components/cocina/BotonDeshacer.tsx` (tiempo restante debajo del botón), `CocinaPage` (deshacer y ítem Listo visible toda la ventana), `components/cocina/VentanaRecallConfig.tsx` en `AdminEstacionesPage`.
  - Pruebas: `CicloVidaItemServiceTest`, `ConfiguracionCocinaServiceTest`; smoke `smoke_hu033.cjs`.

- [x] **TASK-081 [FULL] [F2] Indicador de conexión y reconexión automática (HU038, D42)** — verificada: build en verde, `smoke_hu038.cjs` en OK y prueba manual
  - Backend: `WebSocketConfig` con latidos STOMP cada 1,5 s (planificador propio del broker simple).
  - Frontend: `api/tiempoReal.ts` (latidos 1,5 s, cierre inmediato ante falla, evento `offline`, reintento cada 3 s); `components/common/IndicadorConexion.tsx` (insignia "En vivo / Sin conexión con el servidor / Conectado", reemplaza la anterior de estación y pase y se agrega al comandero); `CocinaPage` bloquea iniciar, listo y deshacer sin conexión.
  - Pruebas: smoke `smoke_hu038.cjs` (modo sin conexión de Chrome en las tres vistas).

- [x] **TASK-082 [FULL] [F2] Operar sin internet (HU018, D43)** — verificada: build en verde, `smoke_hu018.cjs` en OK, F12 sin recursos externos, operación con el internet de la PC apagado y caída de internet simulada con `KDS_INTERNET_URL` con un celular por IP
  - Frontend: fuentes e íconos locales en `main.tsx` (`@fontsource/inter`, `@fontsource/plus-jakarta-sans`, `material-symbols`); `index.html` sin enlaces a Google; `components/common/IndicadorInternet.tsx` ("Sin internet") en `CocinaPage` y `PasePage`, y aviso en `PedidoExternoPage`; las tres escuchan `/topic/sistema`.
  - Backend: `EstadoInternetService` (comprobación cada 10 s, caída tras 2 fallas), `SistemaController` (`GET /api/v1/sistema/estado`), `ProgramacionConfig` (`@EnableScheduling`), `EstadoSistemaDto`, `/topic/sistema` en `PermisosSuscripcion`, propiedades `kds.internet.*` en `application.yml`.
  - Pruebas: `EstadoInternetServiceTest`, `PermisosSuscripcionTest`; smoke `smoke_hu018.cjs` (bloquea en Chrome todo lo externo y reinicia el contenedor del servidor).

## Fase 7: Sprint 4 - Secuenciación, Pase y Reportes

- [x] **TASK-083 [FULL] [F2] Fundaciones del Sprint 4** — verificada: build y 322 tests en verde, migración V26 aplicada por Flyway en una base nueva
  - Backend: migración `V26__sprint4.sql` (motivo de anulación por ítem con relleno de lo histórico, `pedidos.fecha_listo`, `despachado_por_id`, SLA guardado en el pedido, índices únicos de canal y de reportes); `ClockConfig` (reloj inyectable en `PedidoService` y `CicloVidaItemService`); Apache POI.
  - Frontend: Recharts, `components/common/Modal.tsx` compartido, `components/reportes/*`, `utils/descarga.ts`, paleta de gráficos en `kdsTheme`, menú "Reportes" en `TopAppBar`.

- [x] **TASK-084 [FULL] [F2] Crear canales de venta (HU050)** — verificada: `CanalServiceTest`, `smoke_hu050.cjs` y `smoke_sprint4_pantallas.cjs` en OK
  - Backend: `POST /api/v1/canales` (`CrearCanalRequest`, `CanalService.crear`): nombre y código únicos sin distinguir mayúsculas, SLA y umbral obligatorios, color distinguible (`ColorCanal`), agregador opcional.
  - Frontend: botón "Nuevo canal" y formulario con vista previa en `AdminCanalesPage`.

- [x] **TASK-085 [FULL] [F2] Hora de disparo de los ítems (HU024, D44)** — verificada: `SecuenciacionServiceTest`, `smoke_hu024.cjs` y cuenta regresiva en `smoke_sprint4_pantallas.cjs`
  - Backend: `SecuenciacionService` (se aplica al registrar el pedido); `horaDisparoEpochMs` en `ItemCocinaDto`; `horaDisparo` y `fechaDespacho` en `PedidoResponse`.
  - Frontend: `components/cocina/CuentaRegresiva.tsx` en `CocinaPage`.

- [x] **TASK-086 [FULL] [F2] Pedido listo y despacho por pedido (HU026, HU027, D45)** — verificada: `EstadoPedidoTest`, `CicloVidaItemServiceTest`, `smoke_hu026_027.cjs` y `smoke_hu013_pase.cjs` en OK
  - Backend: `fecha_listo` al completarse el pedido; `GET /api/v1/pase` (`PaseService`, `PasePedidoDto`); `POST /api/v1/pedidos/{id}/despacho`; el despacho ítem por ítem exige el pedido completo (`PEDIDO_INCOMPLETO`).
  - Frontend: `PasePage` reescrita (todos los ítems, barra de completitud, confirmación de despacho).

- [x] **TASK-087 [FULL] [F2] Reportes con exportación a Excel (HU028, HU029, HU035, HU036)** — verificada: `ReporteServiceTest`, `smoke_reportes.cjs` (consultas contra PostgreSQL real) y `smoke_sprint4_pantallas.cjs` en OK
  - Backend: paquete `reporte` (`ReporteController`, `ReporteService`, `ReporteRepository` con SQL agregado, `ExcelReporteWriter`, `RangoReporte`); cuatro endpoints bajo `/api/v1/reportes` con su `/exportar`.
  - Frontend: `AdminReporteDespachoPage`, `AdminReportePreparacionPage`, `AdminReporteFranjasPage`, `AdminReporteAnulacionesPage` con gráficos Recharts.
  - Pendiente de validar con el PO: interpretación de HU026 Esc. 4 (adición como pedido aparte, D45) y de HU022 Esc. 3 (sin scheduler, D44).
  - Ajuste de HU038 (Sprint 4): `api/tiempoReal.ts` cierra el socket al recibir el evento `offline` del navegador. Antes el aviso pasaba a "Sin conexión" pero un socket que sobrevivía a la caída nunca se cerraba y el aviso quedaba pegado aunque la red volviera; ahora el reintento automático lo restaura y recarga el estado. `smoke_hu038.cjs` dejó de ser inestable (5 de 5 corridas y suite completa en OK).
  - Evidencias (2026-12-01): `scripts/e2e/evidencias_sprint4.cjs` recorre todos los flujos del Sprint 4 en Chrome y contra la API y guarda 63 capturas con su índice en `docs/evidencias-sprint4/` (59 de 59 comprobaciones cumplidas). Al revisarlas se corrigieron dos defectos de interfaz: el botón "Reportes" quedaba tapado por el reloj a 1440 px (el submenú ahora va fuera del contenedor con desplazamiento y el indicador LAN solo se muestra desde 1536 px) y las etiquetas del gráfico de preparación se montaban sobre su leyenda.
  - Ajuste de HU026 Esc. 4 (2026-12-01): una adición pendiente de la mesa devuelve a En preparación al pedido Listo (D45). Backend: `EstadoPedido.derivar(..., adicionPendiente)`, `AdicionesPedido` (reevalúa los pedidos anteriores de la atención al crear la adición y al cambiar su estado), validación de despacho y `itemsAdicionPendientes` en `GET /pase`. Frontend: el pase indica "Esperando la adición de la mesa". Pruebas: `AdicionesPedidoTest`, `EstadoPedidoTest`, `CicloVidaItemServiceTest`, `smoke_hu026_027.cjs` y las evidencias.
  - Ajuste de HU022 Esc. 3 (2026-12-01): `DisparoAutomaticoService` (tarea programada) registra la transición a "Disparar ahora" con el Sistema como responsable al llegar la hora de disparo; migración `V27__disparo_automatico.sql` (`detalles_pedido.disparado_en` e índice parcial). Pruebas: `DisparoAutomaticoServiceTest`, `smoke_hu024.cjs` y las evidencias (captura del historial).

---

## Fase 8: Sprint 5 — UX Admin con Sidebar Izquierda, Macro KPIs y Contraste Analítico

- [x] **TASK-088 [FE] Navegación Admin en barra lateral izquierda (`AdminLayout` y `AdminSidebar`)**
  - Crear `frontend/src/components/common/AdminSidebar.tsx` y `AdminLayout.tsx` con menú lateral izquierdo fijo en escritorio (`240px`) y cajón colapsable en pantallas pequeñas, manteniendo lenguaje gastronómico formal (`Reportes`, `Salón y Menú`, `Sistema`) y el usuario/cierre de sesión abajo.
  - Migrar todas las páginas `/admin/*` (`AdminSalonPage`, `AdminProductosPage`, `AdminEstacionesPage`, `AdminMesasPage`, `AdminMozosPage`, `AdminCanalesPage`, `AdminConfiguracionPage`, `AdminMiClavePage` y `LayoutReporte`) para usar `AdminLayout`, preservando `TopAppBar` intacta en `/comandero`, `/cocina`, `/pase` y `/pase/externo`.

- [x] **TASK-089 [BE] Macro KPIs y ordenamiento por criticidad en `ReporteRepository` y `ReporteService`**
  - Añadir agregaciones SQL y cálculo en servicio de `MacroPreparacionDto` (`cumplimientoPct`, `promedioRealMin`, `promedioEstandarMin`, `totalPlatos`, `diaCritico`, `turnoCritico`) y su equivalente macro en `DespachoCanalDto`, `FranjasDto` y `AnulacionesDto`.
  - Ordenar por defecto `preparacion` por mayor desviación porcentual descendente para destacar de inmediato los cuellos de botella.

- [x] **TASK-090 [BE] Motor y endpoint de Contraste Analítico (`GET /api/v1/reportes/{tipo}/contraste`)**
  - Definir `DimensionContraste` (`DIA_SEMANA`, `TURNO`, `CANAL`, `EVOLUCION_DIARIA`, `RESPONSABLE`) y DTO `ContrasteReporteDto`.
  - Implementar consultas parametrizadas en `ReporteRepository` y agregación comparativa (`seleccion` vs `referencia` vs `objetivo`, hallazgo y brecha pico/valle) en `ReporteService` para los 4 reportes.
  - Exponer `contraste(...)` en `ReporteController` con validación de fechas y dimensiones permitidas.

- [x] **TASK-091 [BE] Exportación Excel multi-hoja (Tabla principal + Hoja de Contraste)**
  - Extender `ExcelReporteWriter` para soportar múltiples `TablaReporte` en un mismo libro `.xlsx` cuando el usuario exporta con una dimensión de contraste y/o selección activa (`?dimension=&ids=`).

- [x] **TASK-092 [FE] Refactor UX de 3 zonas y Contraste en `/admin/reportes/preparacion`**
  - Implementar en `AdminReportePreparacionPage` + componente reutilizable `PanelContrasteReporte`:
    - Strip superior de 4 Macro KPIs (`% dentro del estándar`, `Real vs estándar`, `Turno crítico`, `Día crítico`).
    - Tabla izquierda con selección por checkbox (multi-selección, botón "Limpiar selección") y semáforo visual de desviación.
    - Arriba a la derecha: gráfica enfocada en Top 10 platos críticos con botón `Ver todos` / `Ver Top 10` y barras limpias sin solapamiento.
    - Caja intermedia de filtros de contraste (`Por día de semana`, `Por turno horario`, `Por canal`, `Evolución diaria`) + indicador de platos seleccionados.
    - Abajo a la derecha: gráfica comparativa dual + tarjetas de hallazgos reales y medibles, cubriendo los 5 estados UI (`Loaded`, `Skeleton`, `Empty`, `Error`, `Interactive`).

- [x] **TASK-093 [FE] Extensión del tablero de 3 zonas y Contraste a los otros 3 reportes**
  - Adaptar `AdminReporteDespachoPage`, `AdminReporteFranjasPage` y `AdminReporteAnulacionesPage` al patrón de tabla seleccionable + gráfica principal + cajita de contraste + gráfica/métricas especiales y exportación Excel con el contraste activo.

- [x] **TASK-094 [QA] Pruebas unitarias, Biome check y verificación en vivo Docker**
  - Añadir cobertura JUnit 5 en `ReporteServiceTest` y `ExcelReporteWriterTest` para macros, contraste por dimensiones (`DIA_SEMANA`, `TURNO`, `CANAL`, `EVOLUCION_DIARIA`) y libro multi-hoja.
  - Validar `tsc -b`, `biome check`, `mvn clean package -B`, reconstruir contenedores en `compose.local.yml`, revisar logs en vivo y ejecutar verificación E2E contra datos reales.

