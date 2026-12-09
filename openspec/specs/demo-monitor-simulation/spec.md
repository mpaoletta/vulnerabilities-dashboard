# demo-monitor-simulation Specification

## Purpose

Monitor de CVEs simulado en memoria para la demo: sin portfolio conectado, deriva el inventario del dataset de demo y produce el estado del monitor, las alertas y la búsqueda de paquetes con los mismos tipos que la API, avanzando por etapas que la guía y los controles manuales de la demo pueden fijar.

## Requirements

### Requirement: Fuente del monitor según la fuente de datos
El dashboard SHALL obtener el estado del monitor, las alertas de un repositorio y la búsqueda de paquetes de una
única fuente del monitor. Con un portfolio conectado (`meta.source = 'database'`) la fuente MUST ser la API, sin
cambios respecto de `add-portfolio-cve-monitoring`. Sin portfolio conectado, la fuente MUST ser el monitor
simulado, que trabaja en memoria y no hace ningún pedido de red.

#### Scenario: Demo sin red
- **GIVEN** la app con la fuente demo
- **WHEN** se muestran el Portfolio y la vista de un repositorio
- **THEN** no se hace ningún pedido a `monitor/*` ni a `inventory/*`
- **AND** el estado del monitor y las alertas salen del monitor simulado

#### Scenario: Portfolio conectado
- **GIVEN** un portfolio conectado
- **WHEN** se muestra el Portfolio
- **THEN** el estado del monitor se pide a `GET …/monitor/status`, como antes de este change

### Requirement: Inventario derivado del dataset de demo
El monitor simulado SHALL derivar el inventario de las actualizaciones del plan de dependencias de cada
repositorio del dataset (`plan.levels[].updates[]`). Cada par (paquete, `currentVersion`) es un componente. Los
repositorios que lo tienen son los que lo listan, y `direct` sale de `dependencyType` (`direct` → `true`,
`transitive` → `false`, otro valor o ausente → `null`). Las actualizaciones sin `currentVersion` MUST omitirse.
El inventario MUST ser determinista: el mismo dataset produce siempre el mismo inventario.

#### Scenario: Componente compartido
- **GIVEN** 21 repositorios del dataset con `follow-redirects` en su plan
- **WHEN** se arma el inventario
- **THEN** la búsqueda de `follow-redirects` devuelve sus versiones en uso, cada una con los repositorios que la tienen

#### Scenario: Conteo de componentes
- **WHEN** se pide el estado del monitor simulado
- **THEN** `components` es la cantidad de componentes distintos del inventario, menor que la suma de componentes por repositorio

### Requirement: Paquete protagonista y CVE ficticio
El evento «CVE nuevo» SHALL afectar al paquete del inventario presente en más repositorios (desempate por nombre,
orden alfabético). El identificador de la vulnerabilidad MUST tener el prefijo `DEMO-` (por ejemplo
`DEMO-2026-0001`), MUST NOT tener alias `CVE-*` ni `GHSA-*`, y su URL de aviso MUST ser `null`. Afecta a todas las
versiones en uso de ese paquete, y la versión con fix MUST ser mayor que cualquiera de ellas.

#### Scenario: Id claramente ficticio
- **WHEN** se dispara el evento «CVE nuevo»
- **THEN** cada alerta nueva tiene `vulnerabilityId` con prefijo `DEMO-`, `aliases` vacío y `url` nulo

#### Scenario: Elección del paquete
- **GIVEN** el dataset de demo, donde `follow-redirects` y `lodash` aparecen en 21 repositorios cada uno
- **THEN** el paquete protagonista es `follow-redirects`

### Requirement: Estado base con alertas de fondo
El estado base del monitor simulado SHALL tener una pasada completa y una pasada rápida recientes (no
`stale`), y entre 3 y 6 alertas abiertas de fondo en repositorios distintos. Las alertas de fondo MUST ser de
severidad `MEDIUM` o `HIGH`, MUST NOT ser urgentes ni estar en el catálogo KEV, MUST usar ids con prefijo `DEMO-`
y MUST tener `openedAt` de días anteriores. Ninguna alerta de fondo MUST ser del paquete protagonista. El repositorio
que muestra la guía (el afectado con más componentes) MUST tener una alerta de fondo, para que su panel siga a la
vista después de cerrar el CVE.

#### Scenario: Portfolio al arrancar la demo
- **WHEN** la demo arranca
- **THEN** el estado del monitor informa `urgentAlerts = 0` y entre 3 y 6 `openAlerts`
- **AND** la columna de alertas del Portfolio muestra esas alertas, ninguna en rojo

### Requirement: Etapas del monitor simulado
El monitor simulado SHALL avanzar por etapas lineales: `base` → `new-cve` → `kev` → `reviewed`.
- `new-cve`: una pasada rápida (motor `osv`, el nombre que usa la API para osv-scanner) con fecha actual. Abre una
  alerta por cada repositorio que tiene el paquete protagonista, con severidad `HIGH`, no urgente y
  `sources = ['osv']`.
- `kev`: el CVE entra al catálogo CISA KEV. Las alertas del CVE pasan a `knownExploited = true` y quedan urgentes.
- `reviewed`: las alertas del CVE de un repositorio dado se cierran con `closeReason = 'in-review'` y dejan de
  contar como abiertas. Las de los demás repositorios siguen abiertas.

Fijar una etapa MUST ser idempotente y MUST poder hacerse hacia adelante o hacia atrás. Cada cambio de etapa
MUST notificar a las vistas suscriptas, que se actualizan sin recargar el dataset.

#### Scenario: CVE nuevo
- **GIVEN** el estado base
- **WHEN** se fija la etapa `new-cve`
- **THEN** cada repositorio con el paquete protagonista suma una alerta abierta
- **AND** `lastFastScan` pasa a la hora actual

#### Scenario: Escalada KEV
- **GIVEN** la etapa `new-cve`
- **WHEN** se fija la etapa `kev`
- **THEN** las alertas del CVE quedan con `urgent = true` y `knownExploited = true`
- **AND** `urgentAlerts` del estado es igual a la cantidad de repositorios afectados

#### Scenario: Volver atrás
- **GIVEN** la etapa `kev`
- **WHEN** se fija la etapa `new-cve`
- **THEN** las alertas del CVE vuelven a no ser urgentes

### Requirement: Animación de aparición de alertas
Al pasar a la etapa `new-cve`, las alertas del CVE SHALL aparecer en la tabla del Portfolio repositorio por
repositorio, en un lapso total de entre 1 y 3 segundos. Con `prefers-reduced-motion` MUST aparecer todas juntas.

#### Scenario: Movimiento reducido
- **GIVEN** `prefers-reduced-motion: reduce`
- **WHEN** se fija la etapa `new-cve`
- **THEN** todas las alertas del CVE se muestran en el mismo render

### Requirement: Re-ejecución de review simulada
En la demo, «Re-ejecutar review» del panel de alertas de un repositorio SHALL simular el review en memoria
(progreso de pocos segundos, sin confirmación destructiva) y, al terminar, fijar la etapa `reviewed` para ese
repositorio. El dataset de demo MUST NOT cambiar: el plan del repositorio queda igual.

#### Scenario: Cierre por review
- **GIVEN** la etapa `kev` y la vista de un repositorio afectado
- **WHEN** se hace click en «Re-ejecutar review» y la simulación termina
- **THEN** el panel de alertas deja de listar la alerta del CVE
- **AND** el contador de alertas abiertas de ese repositorio en el Portfolio baja en 1

### Requirement: Control manual del monitor en la demo
En modo demo, la sección del monitor del Portfolio SHALL ofrecer un control «Simular CVE nuevo», que lleva el
monitor de `base` a `new-cve`, y después «Marcar como explotado (KEV)», que lo lleva a `kev`. Un control
«Restablecer» MUST volver al estado base. Con un portfolio conectado, ninguno de estos controles MUST mostrarse.

#### Scenario: Disparo manual
- **GIVEN** la demo en estado base
- **WHEN** se hace click en «Simular CVE nuevo»
- **THEN** el monitor pasa a la etapa `new-cve` y el control cambia a «Marcar como explotado (KEV)»

#### Scenario: Restablecer
- **GIVEN** la demo en la etapa `reviewed`
- **WHEN** se hace click en «Restablecer»
- **THEN** el monitor vuelve al estado base, con sólo las alertas de fondo

#### Scenario: Conectado
- **GIVEN** un portfolio conectado
- **THEN** no se muestran «Simular CVE nuevo», «Marcar como explotado (KEV)» ni «Restablecer»

### Requirement: Contrato de tipos con la API
Los objetos del monitor simulado SHALL cumplir los tipos `MonitorStatus`, `MonitorAlert` e `InventoryComponent`
de `src/data/types.ts`, con las mismas reglas que la API: orden de alertas urgentes primero y después por
severidad, `urgent` = `CRITICAL` o `knownExploited`, y `issue = null` (los repositorios de la demo no están en modo
de forja).

#### Scenario: Mismos campos que los fixtures de la API
- **WHEN** se compara una alerta simulada con `src/test/monitor-alerts.json`
- **THEN** tiene el mismo conjunto de claves
