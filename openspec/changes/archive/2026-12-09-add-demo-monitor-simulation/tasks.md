## 1. Infraestructura: fuente del monitor

- [x] 1.1 Definir `MonitorSource` y `DemoMonitorControls` en `src/data/monitor.ts` y envolver las funciones actuales en `apiMonitorSource(connection)` (su `subscribe` no avisa nunca)
- [x] 1.2 Agregar el hook `useMonitorSource()`: la API con `meta.source === 'database'` y conexión, la simulada con la fuente demo
- [x] 1.3 Migrar `useMonitorStatus` a la fuente y re-suscribir al `subscribe` de la fuente
- [x] 1.4 Migrar `MonitorSection`, `PackageSearch` y `AlertsPanel` de `Connection` a `MonitorSource`, sin cambiar el comportamiento conectado
- [x] 1.5 Ajustar `PortfolioView` y `ProjectView` para usar la fuente y no depender de `connection` para mostrar el monitoreo
- [x] 1.6 Correr los tests existentes del monitor conectado (`PortfolioView.test.tsx`, `ProjectView.test.tsx`, `App.review.test.tsx`) y verificar que pasan cambiando sólo el setup

## 2. Monitor simulado

- [x] 2.1 `src/data/demoMonitor.ts`: `buildInventory(dataset)` con purl, ecosistema, `direct` e índice componente → repositorios (memorizado por dataset)
- [x] 2.2 Elegir el paquete protagonista (más repositorios, desempate alfabético) y calcular `fixedVersion`
- [x] 2.3 Generar las 4 alertas de fondo deterministas (`DEMO-2026-01xx`, `HIGH`/`MEDIUM`, `openedAt` de días anteriores)
- [x] 2.4 `snapshot(inventory, stage, now, revealed)`: `MonitorStatus`, alertas por slug (urgentes primero, después por severidad) y búsqueda de componentes
- [x] 2.5 Store en memoria: `setStage` idempotente (`base`, `new-cve`, `kev`, `reviewed` con slug), `reset`, listeners y revelado progresivo con `prefers-reduced-motion`
- [x] 2.6 `rereview(slug)` simulado: 6 ticks de 420 ms y al terminar `reviewed`; cancelar timers al cambiar de etapa o hacer reset
- [x] 2.7 `demoMonitorSource(dataset)` que implementa `MonitorSource` con `demo` presente

## 3. UI de la demo

- [x] 3.1 Controles de la demo en el pie de `MonitorSection` («Simular CVE nuevo» → «Marcar como explotado (KEV)», «Restablecer»), sólo con la fuente simulada
- [x] 3.2 Botón «Re-ejecutar review» simulado como `action` de `AlertsPanel` en la demo, con progreso «Ejecutando review… N%», oculto en la edición review
- [x] 3.3 Que `PackageSearch` acepte un texto pedido por la guía (vía el monitor simulado) y lo ejecute
- [x] 3.4 Marcadores `data-tour`: `monitor`, `col-alerts`, `package-search` (Portfolio) y `alerts` (panel de alertas)

## 4. Guía: acto «Monitoreo continuo»

- [x] 4.1 `TourStep`: `act` hasta 5, campos `monitor`, `packageSearch` y `rereview`; `ACTS` suma `'Acto 5 · el monitoreo'`
- [x] 4.2 Elegir el repo del acto 5 (repo afectado con más componentes, desempate por slug)
- [x] 4.3 Escribir los 9 pasos del acto 5 en `steps.ts`, con textos calculados del monitor simulado y sin mencionar webhook ni Slack; el paso 8 lleva `execution: true`
- [x] 4.4 `useTourEngine`: fijar la etapa al entrar a cada paso (también al retroceder), cargar la búsqueda de paquetes y disparar el re-review simulado
- [x] 4.5 Reset del monitor a `base` al arrancar la guía, en cada vuelta del kiosco y al salir

## 5. Tests

- [x] 5.1 `demoMonitor.test.ts`: inventario determinista, `direct`, omisión sin `currentVersion`, protagonista y desempate
- [x] 5.2 `demoMonitor.test.ts`: conteos por etapa, ida y vuelta `kev` → `new-cve`, `reviewed` sólo en el repo indicado, invariantes de ids `DEMO-`
- [x] 5.3 Test de contrato: claves de `MonitorStatus` y `MonitorAlert` simulados iguales a `src/test/monitor-status.json` y `src/test/monitor-alerts.json`
- [x] 5.4 `PortfolioView.test.tsx` con la fuente demo: columna con alertas de fondo, sin `fetch` a `monitor/*` ni `inventory/*`, «Simular CVE nuevo» con timers falsos, búsqueda de `follow-redirects`, controles ocultos con un portfolio conectado
- [x] 5.5 `ProjectView.test.tsx` con la fuente demo: panel en un repo afectado, oculto sin alertas, urgente tras `kev`, vacío tras el re-review simulado
- [x] 5.6 `steps.test.ts`: actos 0–5 en orden, 30 pasos visibles (27 en la edición review) y etapa declarada en cada paso del acto 5
- [x] 5.7 Test del motor de la guía: retroceder restablece la etapa, y el loop del kiosco y la salida vuelven a `base`
- [x] 5.8 Correr lint (oxlint), typecheck y la suite completa
- [x] 5.9 Revisar a mano el kiosco (`#/tour`) de punta a punta en el navegador
