## Why

El monitoreo continuo de CVEs (`add-portfolio-cve-monitoring`, archivado el 2026-11-24) es uno de los diferenciales
del producto: detecta vulnerabilidades nuevas en las dependencias de todo el portfolio sin clones y sin volver a
ejecutar reviews. Hoy no se puede mostrar en una demo: ese change dejó como non-goal que «el modo demo del dashboard
no muestra alertas», y todas sus vistas exigen un portfolio conectado. Para presentarlo hay que levantar un tenant
real con el monitor corriendo, algo que no sirve frente a un cliente.

## What Changes

- **Monitor simulado en la demo.** Sin portfolio conectado, el dashboard usa un monitor simulado en memoria. Deriva
  el inventario (componente → repositorios) del plan de dependencias del dataset de demo y produce el estado del
  monitor, las alertas y la búsqueda de paquetes con los mismos tipos que la API.
- **Estado base con alertas de fondo.** La demo arranca con el monitoreo activo (pasada completa y pasada rápida
  recientes) y con pocas alertas viejas, ninguna urgente.
- **Evento «CVE nuevo».** Una pasada rápida simulada detecta un CVE ficticio (`DEMO-2026-0001`, nunca un id real)
  en un paquete compartido por muchos repositorios. Las alertas se encienden en la tabla del portfolio, repositorio
  por repositorio.
- **Escalada por CISA KEV.** Un segundo evento simulado marca el CVE como explotado activamente y las alertas pasan
  a urgentes.
- **Cierre por review.** En la demo, «Re-ejecutar review» del panel de alertas simula el review y cierra las
  alertas del repositorio con motivo `in-review`.
- **Control manual.** En modo demo, un control «Simular CVE nuevo» dispara el evento siguiente y otro restablece el
  estado base.
- **Acto nuevo en la guía: «Monitoreo continuo».** Muestra el estado del monitor, qué datos salen del entorno, el
  evento, la búsqueda de paquetes, el panel de alertas, la escalada y el cierre. Cierra con el principio «el monitor
  detecta y avisa, no corrige». El kiosco restablece el estado base en cada vuelta.
- **Reversión de un non-goal.** Este change revierte el non-goal «el modo demo del dashboard no muestra alertas» de
  `add-portfolio-cve-monitoring`.
- Sin cambios: la API, el dataset de demo (`GET /dataset`) y el comportamiento con un portfolio conectado. No hay
  webhook ni mensaje de Slack simulado.

## Capabilities

### New Capabilities
- `demo-monitor-simulation`: monitor simulado de la demo. Inventario derivado del dataset, estado base con alertas
  de fondo, eventos (CVE nuevo, escalada KEV, cierre por review), restablecimiento y control manual.

### Modified Capabilities
- `guided-tour`: el guion suma el acto «Monitoreo continuo» y deja de tener 21 pasos visibles. El kiosco
  restablece el monitor simulado al empezar cada vuelta.
- `portfolio-view`: en la demo se muestran el estado del monitor, la columna y el filtro de alertas y la búsqueda
  de paquetes, alimentados por el monitor simulado.
- `project-view`: en la demo se muestra el panel de alertas, con «Re-ejecutar review» simulado.

## Impact

- `src/data/monitor.ts`: una fuente del monitor con 2 implementaciones, la real (API) y la simulada. Los
  componentes dejan de recibir una `Connection` y reciben la fuente.
- Módulo nuevo `src/data/demoMonitor.ts` (más su test) con el inventario derivado, los eventos y el estado.
- `src/domain/monitor.ts`: helpers compartidos, si hace falta.
- `src/views/portfolio/`: `PortfolioView.tsx`, `MonitorSection.tsx`, `PackageSearch.tsx` y `useMonitorStatus.ts`.
- `src/views/project/`: `AlertsPanel.tsx` y `ProjectView.tsx`.
- `src/tour/steps.ts` y la orquestación del kiosco (`src/tour/`): acto nuevo y reset por vuelta.
- Diseño: no hay sección del handoff (`docs/design_handoff_remediacion_dashboard`) para el monitoreo. Se reutilizan
  los componentes que ya implementó `add-portfolio-cve-monitoring` y el estilo de placas y burbujas de la guía.
- Sin dependencias nuevas.
