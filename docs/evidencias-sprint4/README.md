# Evidencias del Sprint 4

Generado por `scripts/e2e/evidencias_sprint4.cjs` el 1/12/2026, 1:47:27 p. m. contra el stack local (PostgreSQL real, backend Spring Boot, frontend en Chrome). Cada fila es una comprobación automática; ✔ = cumplida.

**Resultado: 61 de 61 comprobaciones cumplidas.**

> Nota sobre los datos: los pedidos de HU050, HU024 y HU026/027 conservan sus horas reales. Para los reportes, los pedidos se crearon y despacharon por la API real y luego se desplazaron sus horas en la base local (tres días atrás, con minutos de preparación y despacho distintos), porque el historial real de un restaurante no se puede generar en minutos. En HU024 la hora de disparo del escenario "Disparar ahora" también se adelantó en la base para no esperar 8 minutos.


## HU050 · Crear canales de venta

| | Criterio | Capturas | Dato comprobado |
|---|---|---|---|
| ✔ | Contexto: pantalla de canales con el botón "Nuevo canal" | [01-hu050-canales-lista](01-hu050-canales-lista.png) |  |
| ✔ | Esc. 2 · con el formulario vacío no se puede crear el canal | [02-hu050-esc2-formulario-vacio](02-hu050-esc2-formulario-vacio.png) |  |
| ✔ | Esc. 2 · sin SLA el formulario indica el campo que falta | [03-hu050-esc2-sin-sla](03-hu050-esc2-sin-sla.png) | El SLA es obligatorio y debe estar entre 1 y 180 minutos. |
| ✔ | Esc. 4 · un color parecido al de otro canal advierte y bloquea el alta | [04-hu050-esc4-color-igual-a-otro-canal](04-hu050-esc4-color-igual-a-otro-canal.png) | Es igual o muy parecido al color del canal Rappi. |
| ✔ | Esc. 4 · un color parecido al rojo del semáforo también se advierte | [05-hu050-esc4-color-parecido-al-semaforo](05-hu050-esc4-color-parecido-al-semaforo.png) | Se parece al rojo del semáforo y podría confundirse con el estado del pedido. |
| ✔ | Esc. 4 · con un color que se distingue el formulario permite crear | [06-hu050-esc4-color-valido-vista-previa](06-hu050-esc4-color-valido-vista-previa.png) | color #4d7c0f |
| ✔ | Esc. 3 · un nombre que ya existe (otra capitalización) se rechaza | [07-hu050-esc3-nombre-duplicado](07-hu050-esc3-nombre-duplicado.png) | Ya existe un canal con el nombre 'DELIVERY PROPIO'. |
| ✔ | Esc. 3 · un código que ya existe (otra capitalización) se rechaza | [08-hu050-esc3-codigo-duplicado](08-hu050-esc3-codigo-duplicado.png) | Ya existe un canal con el código 'RAPPI'. |
| ✔ | Esc. 1 · el canal se crea activo y aparece en la lista sin recargar (con su aviso de éxito) | [09-hu050-esc1-alta-exitosa](09-hu050-esc1-alta-exitosa.png) | {"codigo":"PEDIDOSYA_741292","activo":true,"sla":25,"umbral":75,"color":"#4d7c0f"} |
| ✔ | Esc. 5 · el formulario permite marcar el canal como agregador | [10-hu050-esc5-marcar-agregador](10-hu050-esc5-marcar-agregador.png) |  |
| ✔ | Esc. 5 · el agregador queda creado como canal externo | [11-hu050-esc5-agregador-creado](11-hu050-esc5-agregador-creado.png) | externo=true |
| ✔ | Esc. 1 y 5 · el comandero ofrece el canal nuevo y no ofrece el agregador | [12-hu050-comandero-destinos](12-hu050-comandero-destinos.png) | destinos: SALON, PARA_LLEVAR, DELIVERY, PEDIDOSYA_741292 |
| ✔ | Reglas del servidor: canal recibe pedidos, SLA y umbral obligatorios, agregador fuera del comandero, solo ADMIN | [13-hu050-logica-api](13-hu050-logica-api.png) |  |

## HU024 · Hora de disparo

| | Criterio | Capturas | Dato comprobado |
|---|---|---|---|
| ✔ | Esc. 1 · el plato de 6 min queda En espera con su hora de disparo (+8 min) y cuenta regresiva | [20-hu024-esc1-estacion-del-plato-rapido-en-espera](20-hu024-esc1-estacion-del-plato-rapido-en-espera.png) | Disparo a las 13:53 · en 07:59 · estado EN_ESPERA |
| ✔ | Esc. 1 · el plato de 14 min (el más lento) se dispara al instante: queda Recibido, sin espera | [21-hu024-esc1-estacion-del-plato-lento-inmediato](21-hu024-esc1-estacion-del-plato-lento-inmediato.png) | estado RECIBIDO |
| ✔ | Esc. 5 · el ítem en espera se ve con su cuenta regresiva y esta baja sola, sin recargar | [22a-hu024-esc5-cuenta-regresiva-t0](22a-hu024-esc5-cuenta-regresiva-t0.png)<br>[22b-hu024-esc5-cuenta-regresiva-3s-despues](22b-hu024-esc5-cuenta-regresiva-3s-despues.png) | Disparo a las 13:53 · en 07:56  →  Disparo a las 13:53 · en 07:53 |
| ✔ | Esc. 4 · con cantidad 3 del plato de 6 min la espera sigue siendo 8 min (no 18) | [23-hu024-esc4-cantidad-no-multiplica](23-hu024-esc4-cantidad-no-multiplica.png) | Disparo a las 13:54 · en 07:59 · +8 min con cantidad 3 |
| ✔ | Esc. 2 · un pedido con un solo plato se dispara de inmediato (Recibido, sin espera) | [24-hu024-esc2-plato-unico-inmediato](24-hu024-esc2-plato-unico-inmediato.png) | estado RECIBIDO |
| ✔ | Esc. 3 · con platos del mismo tiempo estándar todos se disparan al instante | [25-hu024-esc3-mismos-tiempos-todos-inmediatos](25-hu024-esc3-mismos-tiempos-todos-inmediatos.png) | RECIBIDO, RECIBIDO |
| ✔ | Regla HU014 Esc. 3 · iniciar un ítem antes de su hora pide confirmar el inicio anticipado | [26-hu024-inicio-anticipado-confirmacion](26-hu024-inicio-anticipado-confirmacion.png) |  |
| ✔ | Esc. 5 · al llegar la hora el ítem pasa a "Disparar ahora" sin recargar (hora adelantada en la base para no esperar 8 min) | [27a-hu024-disparo-cuenta-casi-en-cero](27a-hu024-disparo-cuenta-casi-en-cero.png)<br>[27b-hu024-disparar-ahora](27b-hu024-disparar-ahora.png) |  |
| ✔ | HU022 Esc. 3 · el motor registra "Disparar ahora" con el Sistema como responsable, una sola vez | [27c-hu022-esc3-historial-disparar-ahora-registrado-por-el-sistema](27c-hu022-esc3-historial-disparar-ahora-registrado-por-el-sistema.png) | Sistema; 1 registro(s) |
| ✔ | Esc. 6 · cambiar el tiempo estándar del plato (6 → 11 min) no altera los pedidos ya registrados | — | PUT plato 200; el ítem sigue con estándar 6 |
| ✔ | Resumen de lógica de los escenarios 1, 2, 3, 4 y 6 | [28-hu024-logica-escenarios](28-hu024-logica-escenarios.png) |  |

## HU026 y HU027 · Pedido listo, pase y despacho

| | Criterio | Capturas | Dato comprobado |
|---|---|---|---|
| ✔ | Contexto: el pase sin pedidos listos | [30-hu027-pase-vacio](30-hu027-pase-vacio.png) |  |
| ✔ | HU027 Esc. 1 · el pase muestra el pedido con "1 de 2 listos", resalta el ítem que falta y bloquea el despacho | [31-hu027-esc1-pedido-incompleto-item-faltante](31-hu027-esc1-pedido-incompleto-item-faltante.png)<br>[31b-hu027-esc1-pase-completo](31b-hu027-esc1-pase-completo.png) | hourglass_top 1 de 2 listos · faltan 1 |
| ✔ | HU027 Esc. 3 y HU026 Esc. 1 · no se despacha un pedido incompleto y este sigue En preparación | [32-hu027-esc3-logica-despacho-incompleto](32-hu027-esc3-logica-despacho-incompleto.png) |  |
| ✔ | HU026 Esc. 2 y 6 · al quedar todos los ítems listos el pedido pasa a Listo y se destaca en el pase sin recargar | [33-hu026-esc2-pedido-completo-listo](33-hu026-esc2-pedido-completo-listo.png) | estado LISTO; listo a las 1:46:26 p. m. |
| ✔ | HU027 Esc. 5 · el pedido que lleva más tiempo completo aparece primero | [34-hu027-esc5-orden-por-espera-y-esc6-destinos](34-hu027-esc5-orden-por-espera-y-esc6-destinos.png) | orden del pase: CMD-261201-0007 → CMD-261201-0008 → CMD-261201-0009 → CMD-261201-0010 |
| ✔ | HU027 Esc. 6 · cada pedido muestra su destino: para llevar (cliente), delivery (cliente y dirección), salón (zona y mesa) y Rappi (número de orden) | [35-hu027-esc6-destino-delivery](35-hu027-esc6-destino-delivery.png)<br>[36-hu027-esc6-destino-salon-zona-y-mesa](36-hu027-esc6-destino-salon-zona-y-mesa.png)<br>[37-hu027-esc6-destino-rappi-numero-de-orden](37-hu027-esc6-destino-rappi-numero-de-orden.png) | salón: Terraza · Mesa 13 |
| ✔ | HU026 Esc. 5 · si un ítem vuelve a preparación (recall) el pedido deja de estar completo y no se puede despachar | [38-hu026-esc5-recall-reabre-el-pedido](38-hu026-esc5-recall-reabre-el-pedido.png) | estado EN_PREPARACION; 1 de 2 listos |
| ✔ | HU026 Esc. 4 · al agregar un ítem a un pedido Listo, el pedido vuelve a En preparación y no se puede despachar hasta que la adición esté lista | [39-hu026-esc4-pedido-listo-vuelve-a-en-preparacion-por-la-adicion](39-hu026-esc4-pedido-listo-vuelve-a-en-preparacion-por-la-adicion.png)<br>[39a-hu026-esc4-pase-con-el-pedido-retenido](39a-hu026-esc4-pase-con-el-pedido-retenido.png)<br>[39b-hu026-esc4-la-adicion-es-un-pedido-aparte-en-cocina](39b-hu026-esc4-la-adicion-es-un-pedido-aparte-en-cocina.png)<br>[39c-hu026-esc4-logica-pedido-retenido](39c-hu026-esc4-logica-pedido-retenido.png) | hourglass_top Esperando la adición de la mesa (1 ítem en cocina) |
| ✔ | HU026 Esc. 4 · cuando la adición queda lista, el pedido original vuelve a Listo y ambos se pueden despachar | [39d-hu026-esc4-adicion-lista-el-pedido-vuelve-a-listo](39d-hu026-esc4-adicion-lista-el-pedido-vuelve-a-listo.png)<br>[39e-hu026-esc4-logica-adicion-lista](39e-hu026-esc4-logica-adicion-lista.png) | original LISTO |
| ✔ | HU027 Esc. 2 · "Confirmar despacho" pide confirmación antes de registrar la salida | [40-hu027-esc2-confirmar-despacho](40-hu027-esc2-confirmar-despacho.png) |  |
| ✔ | HU027 Esc. 2 y 4 · al confirmar, todos los ítems quedan Despachados, el pedido registra hora y expedidor, y sale del pase | [41-hu027-esc4-pedido-despachado-sale-del-pase](41-hu027-esc4-pedido-despachado-sale-del-pase.png)<br>[42-hu027-esc2-logica-registro-despacho](42-hu027-esc2-logica-registro-despacho.png) | expedidor1 · 2026-12-01 13:46:40 |

## HU028 · Despacho por canal

| | Criterio | Capturas | Dato comprobado |
|---|---|---|---|
| ✔ | Esc. 1 y 3 · promedio de despacho y % dentro del SLA por canal (comparado con el cálculo manual de los datos) | [50-hu028-esc1-3-reporte-despacho-por-canal](50-hu028-esc1-3-reporte-despacho-por-canal.png) | Para llevar, de hace 3 días a ayer (solo pedidos sembrados): promedio 8.3 min (esperado 8.3), 86.7 % en SLA (esperado 86.7) |
| ✔ | Esc. 6 · el Excel exportado tiene las mismas columnas y valores que la pantalla | [51-hu028-esc6-excel-despacho-por-canal](51-hu028-esc6-excel-despacho-por-canal.png) | 3758 bytes; columnas: Canal / SLA (min) / Pedidos / Promedio de despacho (min) / Dentro del SLA / % dentro del SLA |
| ✔ | Esc. 2 · un rango sin pedidos despachados informa que no hay datos | [52-hu028-esc2-sin-datos](52-hu028-esc2-sin-datos.png) |  |
| ✔ | Esc. 4 · una fecha de inicio posterior a la de fin muestra el aviso y no consulta | [53-hu028-esc4-rango-invalido](53-hu028-esc4-rango-invalido.png) |  |
| ✔ | Esc. 4 · el servidor también rechaza el rango inválido (400) | — | 400 La fecha de inicio no puede ser posterior a la fecha de fin. |
| ✔ | Esc. 5 · solo se cuentan pedidos despachados (los anulados y los activos no entran) | — | reporte 31 = base 31 |

## HU029 · Preparación por plato y estación

| | Criterio | Capturas | Dato comprobado |
|---|---|---|---|
| ✔ | Esc. 1 · se informa el plato y la estación más lentos | [60-hu029-esc1-plato-y-estacion-mas-lentos](60-hu029-esc1-plato-y-estacion-mas-lentos.png) | plato más lento: Lomo Saltado (17 min); estación más lenta: Calientes |
| ✔ | Esc. 2 y 3 · tiempo real (de En preparación a Listo) frente al estándar, comparado con lo sembrado | — | Lomo Saltado: real 17 min, estándar 12 min, 3 ítems (sembrado: 17 min reales) |
| ✔ | Esc. 5 · se resalta el plato cuyo tiempo real supera al estándar en más de 20 %; el que no, no | [61-hu029-esc5-platos-resaltados-por-superar-el-20-por-ciento](61-hu029-esc5-platos-resaltados-por-superar-el-20-por-ciento.png) | resaltados: Lomo Saltado, Papa a la Huancaína · Lomo Saltado 41.7% · Arroz con Mariscos -7.1% · Tallarín Saltado Criollo 13.6% · Ají de Gallina 5% · Tequeños Criollos -8.3% · Papa a la Huancaína 40% · Causa Limeña -18.7% |
| ✔ | Esc. 4 · el filtro por estación muestra solo los platos de esa estación | [62-hu029-esc4-filtro-por-estacion-plancha](62-hu029-esc4-filtro-por-estacion-plancha.png) | filas: Plancha, Plancha, Plancha |
| ✔ | Esc. 6 · un rango sin platos preparados informa que no hay datos | [63-hu029-esc6-sin-datos](63-hu029-esc6-sin-datos.png) |  |
| ✔ | Exportación a Excel · mismas columnas y valores que la tabla | [64-hu029-excel-preparacion](64-hu029-excel-preparacion.png) | 4135 bytes |

## HU035 · Pedidos por franja horaria

| | Criterio | Capturas | Dato comprobado |
|---|---|---|---|
| ✔ | Esc. 1 · se identifican las horas pico (franja con más pedidos marcada en el gráfico y la tabla, igual que el cálculo directo en la base) | [70-hu035-esc1-horas-pico](70-hu035-esc1-horas-pico.png) | pico: 13:30–14:00 con 14 pedidos |
| ✔ | Esc. 5 · las 48 franjas de 30 min aparecen siempre, las vacías con 0 | — | 48 franjas; vacías: 42 |
| ✔ | Esc. 3 · al elegir una franja se ve el conteo de pedidos por canal | [71-hu035-esc3-detalle-por-canal-de-la-franja](71-hu035-esc3-detalle-por-canal-de-la-franja.png) | FRANJA 13:00–13:30 Para Llevar 8 Delivery propio 3 Rappi 1 |
| ✔ | Esc. 2 · el filtro por día de la semana (Lunes) muestra solo los pedidos de ese día | [72-hu035-esc2-filtro-por-dia](72-hu035-esc2-filtro-por-dia.png) | Lunes: 10 pedidos (base: 10) de 35 en total |
| ✔ | Esc. 6 · los pedidos anulados no se cuentan | — | reporte 35 = pedidos no anulados en la base 35 (anulados: 0) |
| ✔ | Esc. 4 · una fecha de inicio posterior a la de fin muestra el aviso | [73-hu035-esc4-rango-invalido](73-hu035-esc4-rango-invalido.png) |  |
| ✔ | Exportación a Excel · las 48 franjas con sus pedidos | [74-hu035-excel-franjas](74-hu035-excel-franjas.png) | 4528 bytes |

## HU036 · Anulaciones y mermas

| | Criterio | Capturas | Dato comprobado |
|---|---|---|---|
| ✔ | Esc. 1 y 2 · motivos ordenados por frecuencia y cruzados con el plato (el más frecuente primero) | [80-hu036-esc1-2-motivos-por-frecuencia-y-cruce-con-plato](80-hu036-esc1-2-motivos-por-frecuencia-y-cruce-con-plato.png) | motivos: Error de digitación 3 · Cliente se retiró 2 · Plato con defecto 2 · Cliente cambió de opinión 1 · Demora excesiva 1 |
| ✔ | Esc. 3 · se distingue la anulación (ítem sin iniciar) de la merma (ítem ya iniciado) con su pérdida en soles | — | anulaciones 5 (sembradas 5) · mermas 4 (sembradas 4) · pérdida S/ 124 |
| ✔ | Esc. 5 · al elegir un motivo se ve el detalle: plato, responsable, estado del ítem y hora | [81-hu036-esc5-detalle-del-motivo-plato-con-defecto](81-hu036-esc5-detalle-del-motivo-plato-con-defecto.png) | 29/11/2026, 13:37:00 / CMD-261201-0034 / 1× Lomo Saltado / Merma / EN_PREPARACION / Angie Valencia / S/ 32.00  //  28/11/2026, 19:57:00 / CMD-261201-0035 / 1× Lomo Saltado / Merma / EN_PREPARACION / Angie Valencia / S/ 3 |
| ✔ | Esc. 4 · un rango sin anulaciones informa que no hay datos | [82-hu036-esc4-sin-datos](82-hu036-esc4-sin-datos.png) |  |
| ✔ | Esc. 4 · el filtro de fechas acota el resultado (un solo día trae menos que la semana) | — | semana: 9 · primer día del rango: 0 · hoy: 0 |
| ✔ | Esc. 6 · el Excel tiene las mismas columnas y valores que el detalle de la pantalla | [83-hu036-esc6-excel-anulaciones-y-mermas](83-hu036-esc6-excel-anulaciones-y-mermas.png) | 4288 bytes; 9 filas |

## Menú de reportes

| | Criterio | Capturas | Dato comprobado |
|---|---|---|---|
| ✔ | El menú "Reportes" de la barra es visible (no queda tapado por el reloj) y lista los cuatro reportes | [90-menu-reportes-en-la-barra](90-menu-reportes-en-la-barra.png) | local_shipping
Despacho por canal · timer
Preparación por plato · schedule
Pedidos por franja · delete_sweep
Anulaciones y mermas · botón hasta x=1114 (reloj desde x=1151) |
